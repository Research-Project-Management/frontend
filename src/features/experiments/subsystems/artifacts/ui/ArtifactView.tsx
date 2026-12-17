'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileCode2,
  FileOutput,
  GitBranch,
  MoreVertical,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Badge } from '@/shared/components/ui/badge';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import {
  useArtifactMutationsCoordinator,
  useArtifactsCoordinator,
} from '../core/artifact.coordinator';
import {
  ARTIFACT_KIND_LABELS,
  ARTIFACT_STAGE_LABELS,
  formatBytes,
} from '../core/artifact.vm';
import type {
  ArtifactItem,
  ArtifactKind,
  ArtifactStage,
} from '../types/artifact.types';
import { ArtifactDetailPanel } from './ArtifactDetailPanel';
import { LinkArtifactModal } from './LinkArtifactModal';

import { Button } from '@/shared/components/ui/button';
const KIND_ICON_MAP: Record<ArtifactKind, LucideIcon> = {
  dataset: Database,
  checkpoint: Cpu,
  notebook: FileCode2,
  output: FileOutput,
};

interface ArtifactViewProps {
  spaceId: string | null;
  canEdit: boolean;
  kind?: ArtifactKind | null;
  stage?: ArtifactStage | null;
}

export function ArtifactView({
  spaceId,
  canEdit,
  kind,
  stage,
}: ArtifactViewProps) {
  const storeKind = useExperimentsUIStore((s) => s.artifactKind);
  const storeStage = useExperimentsUIStore((s) => s.artifactStage);
  const effectiveKind = kind !== undefined ? kind : storeKind;
  const effectiveStage = stage !== undefined ? stage : storeStage;
  const selectedArtifactId = useExperimentsUIStore((s) => s.selectedDetailId);
  const setSelectedArtifactId = useExperimentsUIStore((s) => s.setSelectedDetailId);

  const { visibleArtifacts, availableRuns, isLoading, isError, error } =
    useArtifactsCoordinator(spaceId, { kind: effectiveKind, stage: effectiveStage });
  const { updateStage, deleteArtifact, isDeleting, downloadArtifact } =
    useArtifactMutationsCoordinator(spaceId);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const searchQuery = useExperimentsUIStore((s) => s.viewSearchQuery);
  const [lineageTargetId, setLineageTargetId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(
    null,
  );

  const activeLineageArtifact: ArtifactItem | null =
    visibleArtifacts.find((a) => a.id === lineageTargetId) ?? null;

  const selectedArtifact = useMemo(
    () => visibleArtifacts.find((a) => a.id === selectedArtifactId) ?? null,
    [visibleArtifacts, selectedArtifactId],
  );

  useEffect(() => {
    if (!selectedArtifact || lineageTargetId || pendingDelete) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      setSelectedArtifactId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedArtifact, lineageTargetId, pendingDelete, setSelectedArtifactId]);

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={8} variant="work-items" />;
  }

  if (isError) {
    return (
      <WorkspaceErrorState
        title="Unable to load artifacts"
        description="An error occurred while loading versioned datasets and checkpoints."
        error={error instanceof Error ? error : new Error('Failed to load artifacts')}
      />
    );
  }

  if (visibleArtifacts.length === 0) {
    if (Boolean(searchQuery.trim()) || effectiveKind !== null || effectiveStage !== null) {
      return (
        <WorkspaceEmptyState
          variant="search"
          title="No matching artifacts"
          description="No artifacts match your current search or filter criteria."
        />
      );
    }
    return (
      <WorkspaceEmptyState
        variant="experiments"
        title="No versioned artifacts"
        description="Upload or register datasets, model checkpoints, or output bundles with content-addressed SHA-256 digests."
      />
    );
  }

  const openRunInInspector = (rid: string) => {
    setActiveRunId(rid);
    setInspectorOpen(true);
    setActiveView('all-runs');
  };

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row overflow-hidden">
      {/* Master Table */}
      <div
        className={cn(
          'overflow-auto',
          selectedArtifact
            ? 'shrink-0 max-h-[40%] lg:max-h-none lg:flex-1 lg:min-w-0 border-b lg:border-b-0 border-border'
            : 'flex-1 min-h-0',
        )}
      >
        <table className="w-full min-w-[600px] border-collapse text-left text-13">
          <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
            <tr className="h-8">
              <th scope="col" className="px-3 font-medium">Artifact</th>
              <th scope="col" className="px-3 font-medium">Kind</th>
              <th scope="col" className="px-3 font-medium">Version</th>
              <th scope="col" className="px-3 font-medium">Stage</th>
              <th scope="col" className="px-3 font-medium">Size</th>
              <th scope="col" className="px-3 font-medium">SHA-256</th>
              <th scope="col" className="px-3 text-right font-medium">Lineage</th>
              <th scope="col" className="w-11 px-1" aria-label="Actions" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {visibleArtifacts.map((art) => {
              const KindIcon = KIND_ICON_MAP[art.kind];
              const { _count: artCounts } = art;
              const linkCount = art.runLinks?.length ?? artCounts?.runLinks ?? 0;
              const isSelected = selectedArtifact?.id === art.id;
              const toggleRow = () =>
                setSelectedArtifactId((prev) => (prev === art.id ? null : art.id));

              return (
                <tr
                  key={art.id}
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
                  <td className="px-3 font-medium text-foreground truncate max-w-[260px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <KindIcon className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                      <span className="truncate" title={art.description || art.name}>
                        {art.name}
                      </span>
                      {art.format && (
                        <span className="font-mono text-11 font-normal text-muted-foreground shrink-0">
                          .{art.format.replace(/^\./, '')}
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-3 text-12 text-muted-foreground">
                    {ARTIFACT_KIND_LABELS[art.kind]}
                  </td>

                  <td className="px-3 font-mono text-12 text-foreground">
                    {art.version.startsWith('v') ? art.version : `v${art.version}`}
                  </td>

                  <td className="px-3">
                    <Badge
                      variant={
                        art.stage === 'production'
                          ? 'completed'
                          : art.stage === 'staging'
                            ? 'started'
                            : 'secondary'
                      }
                      className="h-5 text-11"
                    >
                      {ARTIFACT_STAGE_LABELS[art.stage]}
                    </Badge>
                  </td>

                  <td className="px-3 font-mono tabular-nums text-12 text-muted-foreground">
                    {formatBytes(art.sizeBytes)}
                  </td>

                  <td className="px-3" onClick={(e) => e.stopPropagation()}>
                    {art.sha256 ? (
                      <ArchivalTag value={art.sha256} borderless={false}>
                        {art.sha256.slice(0, 12)}
                      </ArchivalTag>
                    ) : (
                      <span className="text-muted-foreground text-12">—</span>
                    )}
                  </td>

                  <td
                    className="px-3 text-right font-mono tabular-nums text-12 text-foreground"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {canEdit ? (
                      <Button variant="ghost"
                        type="button"
                        aria-label={`Manage run lineage for ${art.name}`}
                        onClick={() => setLineageTargetId(art.id)}
                        className="relative inline-flex items-center rounded px-1.5 py-0.5 text-12 hover:bg-background hover:underline underline-offset-2 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 md:before:hidden h-auto has-[>svg]:px-1.5 gap-0 font-normal whitespace-normal text-inherit"
                      >
                        {linkCount}
                      </Button>
                    ) : (
                      <span>{linkCount}</span>
                    )}
                  </td>

                  <td className="w-11 px-1.5 text-right" onClick={(e) => e.stopPropagation()}>
                    {(canEdit || art.fileNodeId) && (
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-xs"
                            type="button"
                            aria-label={`Actions for ${art.name}`}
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
                          className="min-w-[13rem] w-max max-w-xs p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-raised-200 select-none space-y-0.5"
                        >
                          {art.fileNodeId && (
                            <DropdownMenuItem
                              onClick={() => downloadArtifact(art.id)}
                              className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none"
                            >
                              <Download className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                              <span>Download file</span>
                            </DropdownMenuItem>
                          )}
                          {canEdit && (
                            <>
                              <DropdownMenuItem
                                onClick={() => setLineageTargetId(art.id)}
                                className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none"
                              >
                                <GitBranch className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                                <span>Run lineage...</span>
                              </DropdownMenuItem>
                              {art.stage !== 'production' && (
                                <DropdownMenuItem
                                  onClick={() => updateStage({ id: art.id, stage: 'production' })}
                                  className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none"
                                >
                                  <CheckCircle2 className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                                  <span>Promote to Production</span>
                                </DropdownMenuItem>
                              )}
                              {art.stage !== 'archived' && (
                                <DropdownMenuItem
                                  onClick={() => updateStage({ id: art.id, stage: 'archived' })}
                                  className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-foreground rounded-md hover:bg-muted focus:bg-muted outline-none"
                                >
                                  <Archive className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                                  <span>Archive</span>
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator className="my-1" />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => setPendingDelete({ id: art.id, name: art.name })}
                                className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer rounded-md outline-none"
                              >
                                <Trash2 className="size-3.5 shrink-0" strokeWidth={1.5} />
                                <span>Delete artifact</span>
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Full-Height Artifact Detail & Lineage Workspace */}
      {selectedArtifact && (
        <ArtifactDetailPanel
          key={selectedArtifact.id}
          artifact={selectedArtifact}
          icon={KIND_ICON_MAP[selectedArtifact.kind]}
          onSelectRun={openRunInInspector}
          onClose={() => setSelectedArtifactId(null)}
        />
      )}

      <LinkArtifactModal
        artifact={activeLineageArtifact}
        runs={availableRuns}
        spaceId={spaceId}
        onClose={() => setLineageTargetId(null)}
      />

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete artifact"
        description="This versioned artifact record and its run lineage links will be permanently removed."
        itemName={pendingDelete?.name}
        isLoading={isDeleting}
        onConfirm={async () => {
          if (!pendingDelete) return;
          const targetId = pendingDelete.id;
          try {
            await deleteArtifact(targetId);
            if (selectedArtifactId === targetId) setSelectedArtifactId(null);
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
