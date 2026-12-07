'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  MoreVertical,
  Trash2,
} from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { PlaneEmptyState } from '@/shared/components/ui/PlaneEmptyState';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import type { ExperimentItem } from '../../../types/group.types';
import {
  useSweepDetailCoordinator,
  useSweepsCoordinator,
} from '../core/sweep.coordinator';
import {
  formatMetricValue,
  formatShortDate,
  SWEEP_METHOD_LABELS,
} from '../core/sweep.vm';
import type { SweepMethod } from '../types/sweep.types';
import { SweepVisualAnalytics } from './SweepVisualAnalytics';

function SweepExpandedAnalysis({
  spaceId,
  sweepId,
  canEdit,
}: {
  spaceId: string | null;
  sweepId: string;
  canEdit: boolean;
}) {
  const {
    analysis,
    isLoading,
    askNextTrial,
    isAskingTrial,
    updateSweep,
    isUpdatingSweep,
  } = useSweepDetailCoordinator(spaceId, sweepId);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const selectAllRuns = useExperimentsUIStore((s) => s.selectAllRuns);

  if (isLoading) {
    return (
      <div className="px-8 py-3 text-12 text-muted-foreground bg-muted/20">
        Analyzing trial parameter correlations...
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="px-8 py-3 text-12 text-muted-foreground bg-muted/20">
        No trial analysis available yet. Log runs linked to this sweep to compute parameter importance.
      </div>
    );
  }

  const trialIds = (analysis.sweep?.runs ?? []).map((r) => r.id).filter(Boolean);
  const sweepStatus = analysis.sweep?.status ?? 'active';
  const maxTrials = analysis.sweep?.maxTrials ?? null;
  const budgetReached =
    typeof maxTrials === 'number' && maxTrials > 0 && analysis.trialCount >= maxTrials;

  return (
    <div className="px-8 py-3 bg-muted/20 space-y-2 text-12">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {analysis.bestRun ? (
            <div>
              Best trial:{' '}
              <button
                type="button"
                onClick={() => {
                  setActiveRunId(analysis.bestRun?.id ?? null);
                  setInspectorOpen(true);
                  setActiveView('all-runs');
                }}
                className="font-medium text-foreground hover:underline underline-offset-2 cursor-pointer"
              >
                {analysis.bestRun.name}
              </button>{' '}
              (
              <span className="font-mono tabular-nums text-foreground">
                {formatMetricValue(analysis.bestRun.objectiveValue)}
              </span>
              )
            </div>
          ) : (
            <span className="text-muted-foreground">No completed trials yet.</span>
          )}
          {maxTrials && (
            <span className="inline-flex h-5 items-center rounded-sm border border-border bg-background px-1.5 font-mono tabular-nums text-10 text-muted-foreground">
              Budget: {analysis.trialCount}/{maxTrials}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {typeof analysis.prunedCount === 'number' && analysis.prunedCount > 0 && (
            <span className="inline-flex h-6 items-center rounded-sm border border-border bg-background px-2 font-mono tabular-nums text-11 text-muted-foreground">
              Pruned: {analysis.prunedCount}
            </span>
          )}
          {canEdit && sweepStatus !== 'completed' && (
            <button
              type="button"
              disabled={isUpdatingSweep}
              onClick={() =>
                void updateSweep({
                  status: sweepStatus === 'paused' ? 'active' : 'paused',
                })
              }
              className="inline-flex h-6 items-center rounded-md border border-border bg-background px-2 text-11 font-medium text-foreground hover:bg-muted cursor-pointer transition-colors"
            >
              {sweepStatus === 'paused' ? 'Resume' : 'Pause'}
            </button>
          )}
          {canEdit &&
            sweepStatus === 'active' &&
            !budgetReached &&
            analysis.searchSpace &&
            Object.keys(analysis.searchSpace).length > 0 && (
              <button
                type="button"
                disabled={isAskingTrial}
                onClick={() => {
                  void askNextTrial().then((res) => {
                    if (res?.runId) {
                      setActiveRunId(res.runId);
                      setInspectorOpen(true);
                    }
                  });
                }}
                className="inline-flex h-6 items-center rounded-md border border-border bg-background px-2 text-11 font-medium text-foreground hover:bg-muted cursor-pointer transition-colors disabled:opacity-60"
              >
                {isAskingTrial ? 'Suggesting...' : 'Suggest trial'}
              </button>
            )}
            {trialIds.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  selectAllRuns(trialIds);
                  setActiveView('compare-runs');
                }}
                className="inline-flex h-6 items-center rounded-md border border-border bg-background px-2 text-11 font-medium text-foreground hover:bg-muted cursor-pointer transition-colors"
              >
                Compare trials
              </button>
            )}
        </div>
      </div>

      {analysis.parameterImportance && analysis.parameterImportance.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-11 text-muted-foreground mr-0.5">Importance</span>
          {analysis.parameterImportance.map((item) => (
            <span
              key={item.key}
              className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-background px-2 py-0.5 font-mono tabular-nums text-11"
            >
              <span className="text-muted-foreground">{item.key}</span>
              <span className="text-foreground">
                {item.correlation > 0 ? `+${item.correlation.toFixed(2)}` : item.correlation.toFixed(2)}
              </span>
            </span>
          ))}
        </div>
      )}

      <SweepVisualAnalytics
        runs={analysis.sweep?.runs ?? []}
        objectiveKey={analysis.sweep?.objectiveKey ?? 'objective'}
        objectiveDirection={analysis.sweep?.objectiveDirection ?? 'maximize'}
        paretoIds={analysis.paretoOptimalRunIds}
        onSelectRun={(rid) => {
          setActiveRunId(rid);
          setInspectorOpen(true);
          setActiveView('all-runs');
        }}
      />
    </div>
  );
}

interface SweepViewProps {
  spaceId: string | null;
  groups: ExperimentItem[];
  method: SweepMethod | null;
  canEdit?: boolean;
}

export function SweepView({ spaceId, groups, method, canEdit = false }: SweepViewProps) {
  const [expandedSweepId, setExpandedSweepId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(
    null,
  );
  const { visibleSweeps, isLoading, isError, error, deleteSweep, isDeleting } =
    useSweepsCoordinator(spaceId, method);
  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={8} variant="work-items" />;
  }

  if (isError) {
    return (
      <PlaneErrorState
        title="Unable to load sweeps"
        description="An error occurred while loading hyperparameter sweeps."
        error={error instanceof Error ? error : new Error('Failed to load sweeps')}
      />
    );
  }

  if (visibleSweeps.length === 0) {
    return (
      <PlaneEmptyState
        variant="experiments"
        title="No hyperparameter sweeps"
        description="Create a sweep to track Bayesian, grid, or random search trials against an objective metric."
      />
    );
  }

  return (
    <div className="h-full overflow-auto">
      <table className="w-full min-w-[680px] border-collapse text-left text-13">
        <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
          <tr className="h-8">
            <th scope="col" className="w-8 pl-2" aria-label="Expand sweep" />
            <th scope="col" className="px-3 font-medium">Sweep</th>
            <th scope="col" className="px-3 font-medium">Group</th>
            <th scope="col" className="px-3 font-medium">Method</th>
            <th scope="col" className="px-3 font-medium">Objective</th>
            <th scope="col" className="px-3 text-right font-medium">Trials</th>
            <th scope="col" className="px-3 text-right font-medium">Created</th>
            {canEdit && <th scope="col" className="w-11 px-1" aria-label="Actions" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {visibleSweeps.map((sw) => {
            const isExpanded = expandedSweepId === sw.id;
            const grp = groupMap.get(sw.experimentId);
            const toggleRow = () =>
              setExpandedSweepId((prev) => (prev === sw.id ? null : sw.id));

            return (
              <React.Fragment key={sw.id}>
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
                  <td className="px-3 text-foreground truncate">{sw.name}</td>
                  <td className="px-3 text-13 text-muted-foreground truncate">
                    {grp?.name ?? '—'}
                  </td>
                  <td className="px-3">
                    <span className="inline-flex items-center h-5 px-1.5 rounded-sm border border-border bg-muted/50 text-11 font-medium text-foreground">
                      {SWEEP_METHOD_LABELS[sw.method]}
                    </span>
                  </td>
                  <td className="px-3 font-mono text-12 text-foreground">
                    <span
                      title={
                        sw.objectiveDirection === 'maximize'
                          ? 'Maximize objective'
                          : 'Minimize objective'
                      }
                      className="inline-flex items-center gap-1"
                    >
                      <span>{sw.objectiveKey}</span>
                      {sw.objectiveDirection === 'maximize' ? (
                        <ArrowUpRight
                          className="size-3.5 text-muted-foreground shrink-0"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <ArrowDownRight
                          className="size-3.5 text-muted-foreground shrink-0"
                          strokeWidth={1.5}
                        />
                      )}
                    </span>
                  </td>
                  <td className="px-3 text-right font-mono tabular-nums text-12 text-foreground">
                    {sw._count?.runs ?? 0}
                  </td>
                  <td className="px-3 text-right tabular-nums text-12 text-muted-foreground">
                    {formatShortDate(sw.createdAt)}
                  </td>
                  {canEdit && (
                    <td
                      className="w-11 px-1.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Actions for ${sw.name}`}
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
                          className="min-w-[11rem] w-max p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-raised-200 select-none"
                        >
                          <DropdownMenuItem
                            onClick={() => setPendingDelete({ id: sw.id, name: sw.name })}
                            className="h-8 gap-2.5 px-2.5 text-12 font-normal whitespace-nowrap cursor-pointer text-destructive focus:text-destructive hover:bg-destructive/10 focus:bg-destructive/10 rounded-md outline-none"
                          >
                            <Trash2 className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                            <span>Delete sweep</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  )}
                </tr>
                {isExpanded && (
                  <tr>
                    <td colSpan={canEdit ? 8 : 7} className="p-0">
                      <SweepExpandedAnalysis
                        spaceId={spaceId}
                        sweepId={sw.id}
                        canEdit={canEdit}
                      />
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
        title="Delete sweep"
        description="Trial runs remain intact, but this sweep configuration and optimization history will be permanently removed."
        itemName={pendingDelete?.name}
        confirmLabel="Delete sweep"
        loadingLabel="Deleting..."
        isLoading={isDeleting}
        icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.5} />}
        onConfirm={async () => {
          if (!pendingDelete) return;
          await deleteSweep(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
