'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Archive, FileCode2, FileText, MoreVertical, ShieldCheck, Trash2, X } from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { Progress } from '@/shared/components/ui/progress';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import type { ExperimentRunItem } from '../../../types/run.types';
import { useCapsulesCoordinator } from '../core/repro.coordinator';
import { formatShortDate } from '../core/repro.vm';
import { CapsuleAttestationBar } from './CapsuleAttestationBar';
import { CapsuleBundlePreview } from './CapsuleBundlePreview';

interface CapsuleViewProps {
  spaceId: string | null;
  runs: ExperimentRunItem[];
  canEdit?: boolean;
}

export function CapsuleView({ spaceId, runs, canEdit = false }: CapsuleViewProps) {
  const selectedId = useExperimentsUIStore((s) => s.selectedDetailId);
  const setSelectedId = useExperimentsUIStore((s) => s.setSelectedDetailId);
  const [attestFormOpen, setAttestFormOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const {
    visibleCapsules, isLoading, isError, error,
    downloadCapsuleFile, isDownloadingBundle, deleteCapsule, isDeleting,
  } = useCapsulesCoordinator(spaceId);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const searchQuery = useExperimentsUIStore((s) => s.viewSearchQuery);
  const runMap = useMemo(() => new Map(runs.map((r) => [r.id, r])), [runs]);

  const selectedCapsule = useMemo(
    () => visibleCapsules.find((c) => c.id === selectedId) ?? null,
    [visibleCapsules, selectedId],
  );

  useEffect(() => {
    if (!selectedCapsule || pendingDelete) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      setSelectedId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCapsule, pendingDelete, setSelectedId]);

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={8} variant="work-items" />;
  }

  if (isError) {
    return (
      <WorkspaceErrorState
        title="Unable to load capsules"
        description="An error occurred while loading reproducibility capsules."
        error={error instanceof Error ? error : new Error('Failed to load capsules')}
      />
    );
  }

  if (visibleCapsules.length === 0) {
    if (searchQuery.trim()) {
      return (
        <WorkspaceEmptyState
          variant="search"
          title="No matching capsules"
          description="No reproducibility capsules match your current search query."
        />
      );
    }
    return (
      <WorkspaceEmptyState
        variant="experiments"
        title="No reproducibility capsules"
        description="Package an experiment run with its Git commit, container image, Python, and CUDA runtime into an auditable capsule."
      />
    );
  }

  const selectedLinkedRun = selectedCapsule ? runMap.get(selectedCapsule.runId) : undefined;
  const selectedRunLabel =
    selectedLinkedRun?.name ?? selectedCapsule?.manifest?.run?.name ?? null;

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row overflow-hidden">
      {/* Master Table */}
      <div
        className={cn(
          'overflow-auto',
          selectedCapsule
            ? 'shrink-0 max-h-[38%] lg:max-h-none lg:flex-1 lg:min-w-0 border-b lg:border-b-0 border-border'
            : 'flex-1 min-h-0',
        )}
      >
        <table className="w-full min-w-[600px] border-collapse text-left text-13">
          <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
            <tr className="h-8">
              <th scope="col" className="px-3 font-medium">Capsule</th>
              <th scope="col" className="px-3 font-medium">Source Run</th>
              <th scope="col" className="px-3 font-medium">Environment</th>
              <th scope="col" className="px-3 font-medium">Git Commit</th>
              <th scope="col" className="px-3 font-medium">Completeness</th>
              <th scope="col" className="px-3 text-right font-medium">Created</th>
              <th scope="col" className="w-11 px-1" aria-label="Actions" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {visibleCapsules.map((cap) => {
              const isSelected = selectedCapsule?.id === cap.id;
              const score = cap.manifest?.completeness?.score ?? 0;
              const boundedScore = Math.min(100, Math.max(0, score));
              const missing = cap.manifest?.completeness?.missing ?? [];
              const linkedRun = runMap.get(cap.runId);
              const toggleRow = () => {
                setAttestFormOpen(false);
                setSelectedId((prev) => (prev === cap.id ? null : cap.id));
              };

              return (
                <tr
                  key={cap.id}
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={toggleRow}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleRow();
                    }
                  }}
                  className={cn(
                    'group h-8 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
                    isSelected
                      ? 'bg-primary/10 ring-1 ring-inset ring-primary/30 font-medium'
                      : 'hover:bg-muted',
                  )}
                >
                  <td
                    title={cap.name}
                    className="px-3 font-medium text-foreground truncate max-w-[240px]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{cap.name}</span>
                      {cap.verificationStatus === 'verified' && (
                        <Badge variant="completed" className="h-4 px-1 text-10 shrink-0">
                          Verified
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td
                    className="px-3 text-12 text-foreground truncate max-w-[190px]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button variant="ghost"
                      type="button"
                      title={linkedRun?.name ?? cap.manifest?.run?.name ?? undefined}
                      onClick={() => {
                        setActiveRunId(cap.runId);
                        setInspectorOpen(true);
                        setActiveView('all-runs');
                      }}
                      className="block max-w-full truncate text-left text-foreground hover:underline underline-offset-2 cursor-pointer h-auto px-0 py-0 has-[>svg]:px-0 gap-0 rounded-none font-normal text-[length:inherit] justify-start hover:bg-transparent"
                    >
                      {linkedRun?.name ?? cap.manifest?.run?.name ?? '—'}
                    </Button>
                  </td>
                  <td className="px-3 font-mono text-11 text-muted-foreground truncate max-w-[260px]">
                    {[
                      cap.baseImage,
                      cap.pythonVersion ? `py${cap.pythonVersion}` : null,
                      cap.cudaVersion ? `cuda${cap.cudaVersion}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </td>
                  <td className="px-3" onClick={(e) => e.stopPropagation()}>
                    {cap.gitCommit ? (
                      <ArchivalTag value={cap.gitCommit} borderless={false}>{cap.gitCommit.slice(0, 8)}</ArchivalTag>
                    ) : (
                      <span className="text-muted-foreground text-12">—</span>
                    )}
                  </td>
                  <td className="px-3">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div
                          tabIndex={0}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-2 py-1 rounded-xs outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-default"
                        >
                          <Progress
                            value={boundedScore}
                            aria-label={`Manifest completeness for ${cap.name}`}
                            className={cn(
                              'h-1.5 w-16',
                              boundedScore >= 80
                                ? '[&>[data-slot=progress-indicator]]:bg-success'
                                : boundedScore >= 50
                                  ? '[&>[data-slot=progress-indicator]]:bg-warning'
                                  : '[&>[data-slot=progress-indicator]]:bg-muted-foreground',
                            )}
                          />
                          <span className="tabular-nums text-11 text-muted-foreground">
                            {boundedScore}%
                          </span>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        {missing.length > 0
                          ? `Missing: ${missing.join(', ')}`
                          : 'Complete environment manifest'}
                      </TooltipContent>
                    </Tooltip>
                  </td>
                  <td className="px-3 text-right tabular-nums text-12 text-muted-foreground">
                    {formatShortDate(cap.createdAt)}
                  </td>
                  <td className="w-11 px-1.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-xs"
                          type="button"
                          aria-label={`Actions for ${cap.name}`}
                          className="relative inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-background border border-transparent hover:border-border data-[state=open]:bg-background data-[state=open]:border-border data-[state=open]:text-foreground opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100 transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
                        >
                          <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        sideOffset={4}
                        collisionPadding={12}
                        onCloseAutoFocus={(e) => e.preventDefault()}
                        className="min-w-[13rem] w-max p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-raised-200 select-none space-y-0.5"
                      >
                        <DropdownMenuItem
                          onClick={() => void downloadCapsuleFile(cap, 'archive', linkedRun?.name)}
                          className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none"
                        >
                          <Archive className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                          <span>Download .zip bundle</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => void downloadCapsuleFile(cap, 'manifest', linkedRun?.name)}
                          className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none"
                        >
                          <FileCode2 className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                          <span>Download capsule.json</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => void downloadCapsuleFile(cap, 'readme', linkedRun?.name)}
                          className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none"
                        >
                          <FileText className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                          <span>Download README.md</span>
                        </DropdownMenuItem>
                        {canEdit && (
                          <>
                            <DropdownMenuSeparator className="my-1" />
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => setPendingDelete({ id: cap.id, name: cap.name })}
                              className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer rounded-md outline-none"
                            >
                              <Trash2 className="size-3.5 shrink-0" strokeWidth={1.5} />
                              <span>Delete capsule</span>
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Full-Height Side-by-Side Detail Workspace */}
      {selectedCapsule && (
        <aside
          aria-label={`Capsule inspector for ${selectedCapsule.name}`}
          className="w-full lg:w-[54%] xl:w-[56%] lg:min-w-[460px] shrink-0 lg:border-l border-border flex flex-1 lg:flex-initial lg:h-full min-h-0 flex-col overflow-hidden bg-background"
        >
          <div className="h-10 shrink-0 px-3 border-b border-border bg-background flex items-center justify-between gap-2 select-none">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-13 font-semibold text-foreground truncate">
                {selectedCapsule.name}
              </span>
              {selectedRunLabel && (
                <Badge
                  asChild
                  variant="outline"
                  className="hidden md:inline-flex h-5 bg-muted/40 text-11 font-normal text-muted-foreground hover:text-foreground hover:bg-muted max-w-[180px] cursor-pointer"
                >
                  <Button variant="ghost" className="h-auto px-0 py-0 has-[>svg]:px-0 gap-0 rounded-none font-[weight:inherit] text-[length:inherit] whitespace-normal text-inherit hover:bg-transparent"
                    type="button"
                    onClick={() => {
                      setActiveRunId(selectedCapsule.runId);
                      setInspectorOpen(true);
                      setActiveView('all-runs');
                    }}
                  >
                    <span className="truncate">Run: {selectedRunLabel}</span>
                  </Button>
                </Badge>
              )}
              {selectedCapsule.gitCommit && (
                <span className="hidden xl:inline-flex shrink-0">
                  <ArchivalTag
                    value={
                      selectedCapsule.manifest?.code?.gitBranch
                        ? `${selectedCapsule.manifest.code.gitBranch}@${selectedCapsule.gitCommit.slice(0, 8)}`
                        : selectedCapsule.gitCommit.slice(0, 8)
                    }
                    borderless={false}
                  />
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canEdit &&
                (selectedCapsule.verificationStatus ?? 'unverified') === 'unverified' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAttestFormOpen((v) => !v)}
                    className="text-12 cursor-pointer"
                  >
                    <ShieldCheck className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                    <span>{attestFormOpen ? 'Cancel' : 'Verify'}</span>
                  </Button>
                )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDownloadingBundle}
                onClick={() =>
                  void downloadCapsuleFile(
                    selectedCapsule,
                    'archive',
                    selectedLinkedRun?.name,
                  )
                }
                className="text-12 cursor-pointer"
              >
                <Archive className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                <span>{isDownloadingBundle ? 'Downloading...' : 'Download .zip'}</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setSelectedId(null)}
                aria-label="Close capsule details"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-4 shrink-0" strokeWidth={1.5} />
              </Button>
            </div>
          </div>

          <CapsuleAttestationBar
            key={`attest:${selectedCapsule.id}`}
            spaceId={spaceId}
            capsule={selectedCapsule}
            canEdit={canEdit}
            open={attestFormOpen}
            onOpenChange={setAttestFormOpen}
          />

          <div className="flex-1 min-h-0 overflow-hidden">
            <CapsuleBundlePreview
              key={selectedCapsule.id}
              spaceId={spaceId}
              capsuleId={selectedCapsule.id}
            />
          </div>
        </aside>
      )}

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete capsule"
        description="This packaged reproducibility capsule and its manifest snapshot will be permanently deleted."
        itemName={pendingDelete?.name}
        isLoading={isDeleting}
        onConfirm={async () => {
          if (!pendingDelete) return;
          const targetId = pendingDelete.id;
          try {
            await deleteCapsule(targetId);
            if (selectedId === targetId) setSelectedId(null);
          } catch (_err) {
            setPendingDelete(null);
            return;
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
