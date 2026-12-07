'use client';

import React, { useMemo, useState } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  MoreVertical,
  Trash2,
} from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { PlaneEmptyState } from '@/shared/components/ui/PlaneEmptyState';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import type { ExperimentRunItem } from '../../../types/run.types';
import { useCapsulesCoordinator } from '../core/repro.coordinator';
import { formatShortDate } from '../core/repro.vm';
import { CapsuleBundlePreview } from './CapsuleBundlePreview';

interface CapsuleViewProps {
  spaceId: string | null;
  runs: ExperimentRunItem[];
  canEdit?: boolean;
}

export function CapsuleView({ spaceId, runs, canEdit = false }: CapsuleViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(
    null,
  );
  const {
    visibleCapsules,
    isLoading,
    isError,
    error,
    downloadCapsuleFile,
    deleteCapsule,
    isDeleting,
  } = useCapsulesCoordinator(spaceId);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const runMap = useMemo(() => new Map(runs.map((r) => [r.id, r])), [runs]);

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={8} variant="work-items" />;
  }

  if (isError) {
    return (
      <PlaneErrorState
        title="Unable to load capsules"
        description="An error occurred while loading reproducibility capsules."
        error={error instanceof Error ? error : new Error('Failed to load capsules')}
      />
    );
  }

  if (visibleCapsules.length === 0) {
    return (
      <PlaneEmptyState
        variant="experiments"
        title="No reproducibility capsules"
        description="Package an experiment run with its Git commit, container image, Python, and CUDA runtime into an auditable capsule."
      />
    );
  }

  return (
    <div className="h-full overflow-auto">
      <table className="w-full min-w-[720px] border-collapse text-left text-13">
        <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
          <tr className="h-8">
            <th scope="col" className="w-8 pl-2" aria-label="Expand capsule" />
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
            const isExpanded = expandedId === cap.id;
            const score = cap.manifest?.completeness?.score ?? 0;
            const boundedScore = Math.min(100, Math.max(0, score));
            const missing = cap.manifest?.completeness?.missing ?? [];
            const linkedRun = runMap.get(cap.runId);
            const params = cap.manifest?.run?.hyperparameters ?? {};
            const metrics = cap.manifest?.run?.summaryMetrics ?? {};
            const artifacts = Array.isArray(cap.manifest?.artifacts)
              ? cap.manifest.artifacts
              : [];
            const toggleRow = () =>
              setExpandedId((prev) => (prev === cap.id ? null : cap.id));

            return (
              <React.Fragment key={cap.id}>
                <tr
                  tabIndex={0}
                  aria-expanded={isExpanded}
                  onClick={toggleRow}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleRow();
                    }
                  }}
                  className={cn(
                    'group h-8 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
                    isExpanded ? 'bg-muted/60 font-medium' : 'hover:bg-muted',
                  )}
                >
                  <td className="pl-2.5 text-muted-foreground">
                    {isExpanded ? (
                      <ChevronDown className="size-3.5 shrink-0" strokeWidth={1.5} />
                    ) : (
                      <ChevronRight className="size-3.5 shrink-0" strokeWidth={1.5} />
                    )}
                  </td>
                  <td className="px-3 font-medium text-foreground truncate max-w-[220px]">
                    {cap.name}
                  </td>
                  <td
                    className="px-3 text-12 text-foreground truncate max-w-[180px]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRunId(cap.runId);
                        setInspectorOpen(true);
                        setActiveView('all-runs');
                      }}
                      className="truncate text-left text-foreground hover:underline underline-offset-2 cursor-pointer"
                    >
                      {linkedRun?.name ?? cap.manifest?.run?.name ?? '—'}
                    </button>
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
                  <td className="px-3">
                    {cap.gitCommit ? (
                      <ArchivalTag value={cap.gitCommit.slice(0, 8)} borderless={false} />
                    ) : (
                      <span className="text-muted-foreground text-12">—</span>
                    )}
                  </td>
                  <td className="px-3">
                    <div className="inline-flex items-center gap-1.5">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div
                            tabIndex={0}
                            role="progressbar"
                            aria-label={`Manifest completeness for ${cap.name}`}
                            aria-valuenow={boundedScore}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-2 py-1 rounded-xs outline-none focus-visible:ring-1 focus-visible:ring-ring cursor-default"
                          >
                            <div className="h-1.5 w-16 rounded-full bg-muted overflow-hidden">
                              <div
                                style={{ width: `${boundedScore}%` }}
                                className={cn(
                                  'h-full transition-[width] duration-200 ease-out',
                                  boundedScore >= 80
                                    ? 'bg-success'
                                    : boundedScore >= 50
                                      ? 'bg-warning'
                                      : 'bg-muted-foreground',
                                )}
                              />
                            </div>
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
                    </div>
                  </td>
                  <td className="px-3 text-right tabular-nums text-12 text-muted-foreground">
                    {formatShortDate(cap.createdAt)}
                  </td>
                  <td className="w-11 px-1.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Actions for ${cap.name}`}
                          className="relative inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-background border border-transparent hover:border-border data-[state=open]:bg-background data-[state=open]:border-border data-[state=open]:text-foreground opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100 transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
                        >
                          <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
                        </button>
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
                              onClick={() => setPendingDelete({ id: cap.id, name: cap.name })}
                              className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none"
                            >
                              <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                              <span>Delete capsule</span>
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>

                {isExpanded && (
                  <tr>
                    <td colSpan={8} className="p-0">
                      <div className="px-8 py-3 bg-muted/20 grid grid-cols-1 md:grid-cols-3 gap-4 text-12">
                        <div className="space-y-1">
                          <p className="text-11 font-medium text-muted-foreground">
                            Runtime Environment
                          </p>
                          <div className="rounded-md bg-background p-2.5 font-mono text-11 space-y-1">
                            <div>Image: {cap.baseImage ?? 'unspecified'}</div>
                            <div>Digest: {cap.dockerDigest ?? 'unspecified'}</div>
                            <div>
                              Branch/SHA: {cap.manifest?.code?.gitBranch ?? '—'} /{' '}
                              {cap.gitCommit ?? 'unspecified'}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <p className="text-11 font-medium text-muted-foreground">
                            Frozen Config
                          </p>
                          <div className="rounded-md bg-background p-2.5 font-mono text-11 space-y-1 max-h-28 overflow-y-auto">
                            {Object.entries(metrics).map(([k, v]) => (
                              <div key={`m-${k}`} className="flex justify-between gap-2">
                                <span className="text-muted-foreground">metric.{k}</span>
                                <span className="text-foreground">{String(v)}</span>
                              </div>
                            ))}
                            {Object.entries(params).map(([k, v]) => (
                              <div key={`p-${k}`} className="flex justify-between gap-2">
                                <span className="text-muted-foreground">param.{k}</span>
                                <span className="text-foreground">{String(v)}</span>
                              </div>
                            ))}
                            {Object.keys(metrics).length === 0 &&
                              Object.keys(params).length === 0 && (
                                <span className="text-muted-foreground">No frozen metrics/params</span>
                              )}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <p className="text-11 font-medium text-muted-foreground">
                            Audited Artifacts
                          </p>
                          <div className="rounded-md bg-background p-2.5 font-mono text-11 space-y-1 max-h-28 overflow-y-auto">
                            {artifacts.length === 0 ? (
                              <span className="text-muted-foreground">No linked artifacts</span>
                            ) : (
                              artifacts.map((art, i) => (
                                <div key={i} className="truncate">
                                  {String(art.name ?? 'artifact')} ({String(art.role ?? 'ref')}) ·{' '}
                                  <span className="text-muted-foreground">
                                    {typeof art.sha256 === 'string'
                                      ? art.sha256.slice(0, 10)
                                      : 'no-sha'}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                        <div className="md:col-span-3">
                          <CapsuleBundlePreview spaceId={spaceId} capsuleId={cap.id} />
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete capsule"
        description="This permanently removes the packaged reproducibility manifest. The source run remains intact."
        itemName={pendingDelete?.name}
        confirmLabel="Delete capsule"
        loadingLabel="Deleting..."
        isLoading={isDeleting}
        icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.5} />}
        onConfirm={async () => {
          if (!pendingDelete) return;
          await deleteCapsule(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
