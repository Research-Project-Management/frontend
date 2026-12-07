'use client';

import React, { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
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
import { ArtifactLineageGraph } from './ArtifactLineageGraph';
import { LinkArtifactModal } from './LinkArtifactModal';

const KIND_ICON_MAP: Record<ArtifactKind, LucideIcon> = {
  dataset: Database,
  checkpoint: Cpu,
  notebook: FileCode2,
  output: FileOutput,
};

interface ArtifactViewProps {
  spaceId: string | null;
  canEdit: boolean;
  kind: ArtifactKind | null;
  stage: ArtifactStage | null;
}

export function ArtifactView({
  spaceId,
  canEdit,
  kind,
  stage,
}: ArtifactViewProps) {
  const { visibleArtifacts, availableRuns, isLoading, isError, error } =
    useArtifactsCoordinator(spaceId, { kind, stage });
  const { updateStage, deleteArtifact, isDeleting, downloadArtifact } =
    useArtifactMutationsCoordinator(spaceId);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const [lineageTargetId, setLineageTargetId] = useState<string | null>(null);
  const [expandedGraphId, setExpandedGraphId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(
    null,
  );

  const activeLineageArtifact: ArtifactItem | null =
    visibleArtifacts.find((a) => a.id === lineageTargetId) ?? null;

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={8} variant="work-items" />;
  }

  if (isError) {
    return (
      <PlaneErrorState
        title="Unable to load artifacts"
        description="An error occurred while loading versioned datasets and checkpoints."
        error={error instanceof Error ? error : new Error('Failed to load artifacts')}
      />
    );
  }

  if (visibleArtifacts.length === 0) {
    return (
      <PlaneEmptyState
        variant="experiments"
        title="No versioned artifacts"
        description="Upload or register datasets, model checkpoints, or output bundles with content-addressed SHA-256 digests."
      />
    );
  }

  return (
    <div className="h-full overflow-auto">
      <table className="w-full min-w-[720px] border-collapse text-left text-13">
        <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
          <tr className="h-8">
            <th scope="col" className="w-8 pl-2" aria-label="Expand lineage" />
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
            const linkCount = art.runLinks?.length ?? art._count?.runLinks ?? 0;
            const isExpanded = expandedGraphId === art.id;
            return (
              <React.Fragment key={art.id}>
                <tr className="group h-8 hover:bg-muted">
                  <td className="pl-2.5 text-muted-foreground">
                    <button
                      type="button"
                      aria-label={isExpanded ? 'Hide lineage graph' : 'Show lineage graph'}
                      onClick={() =>
                        setExpandedGraphId((prev) => (prev === art.id ? null : art.id))
                      }
                      className="size-6 inline-flex items-center justify-center rounded-sm hover:bg-background cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="size-3.5 shrink-0" strokeWidth={1.5} />
                      ) : (
                        <ChevronRight className="size-3.5 shrink-0" strokeWidth={1.5} />
                      )}
                    </button>
                  </td>
                  <td className="px-3 font-normal text-foreground truncate max-w-[260px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <KindIcon className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                    <span className="truncate" title={art.description || art.name}>
                      {art.name}
                    </span>
                    {art.format && (
                      <span className="font-mono text-11 text-muted-foreground shrink-0">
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
                  <span
                    className={cn(
                      'inline-flex items-center h-5 px-1.5 rounded-sm border text-11 font-medium',
                      art.stage === 'production'
                        ? 'border-success/30 bg-success/10 text-success'
                        : art.stage === 'staging'
                          ? 'border-warning/30 bg-warning/10 text-warning'
                          : 'border-border bg-muted text-muted-foreground',
                    )}
                  >
                    {ARTIFACT_STAGE_LABELS[art.stage]}
                  </span>
                </td>

                <td className="px-3 font-mono tabular-nums text-12 text-muted-foreground">
                  {formatBytes(art.sizeBytes)}
                </td>

                <td className="px-3">
                  {art.sha256 ? (
                    <ArchivalTag value={art.sha256.slice(0, 12)} borderless={false} />
                  ) : (
                    <span className="text-muted-foreground text-12">—</span>
                  )}
                </td>

                <td className="px-3 text-right font-mono tabular-nums text-12 text-foreground">
                  {canEdit ? (
                    <button
                      type="button"
                      aria-label={`Manage run lineage for ${art.name}`}
                      onClick={() => setLineageTargetId(art.id)}
                      className="relative inline-flex items-center rounded px-1.5 py-0.5 text-12 hover:bg-background hover:underline underline-offset-2 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 md:before:hidden"
                    >
                      {linkCount}
                    </button>
                  ) : (
                    <span>{linkCount}</span>
                  )}
                </td>

                <td className="w-11 px-1.5 text-right">
                  {(canEdit || art.fileNodeId) && (
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Actions for ${art.name}`}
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
                              onClick={() => setPendingDelete({ id: art.id, name: art.name })}
                              className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none"
                            >
                              <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                              <span>Delete artifact</span>
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </td>
              </tr>
              {isExpanded && (
                <tr>
                  <td colSpan={9} className="px-6 py-2.5 bg-muted/10">
                    <ArtifactLineageGraph
                      artifact={art}
                      onSelectRun={(rid) => {
                        setActiveRunId(rid);
                        setInspectorOpen(true);
                        setActiveView('all-runs');
                      }}
                    />
                  </td>
                </tr>
              )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>

      <LinkArtifactModal
        artifact={activeLineageArtifact}
        onClose={() => setLineageTargetId(null)}
        spaceId={spaceId}
        runs={availableRuns}
      />

      <ConfirmDeleteDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete artifact"
        description="This permanently removes the artifact record and its run lineage links."
        itemName={pendingDelete?.name}
        confirmLabel="Delete artifact"
        loadingLabel="Deleting..."
        isLoading={isDeleting}
        icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.5} />}
        onConfirm={async () => {
          if (!pendingDelete) return;
          await deleteArtifact(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
