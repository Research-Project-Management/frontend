'use client';

import React, { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { PlaneEmptyState } from '@/shared/components/ui/PlaneEmptyState';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import type { ExperimentRunItem } from '../../../types/run.types';
import { RunStatusGlyph } from '../../../ui/runs/RunStatusGlyph';
import { useCompareRunsCoordinator } from '../core/compare.coordinator';
import {
  extractOverlaySeries,
  filterCompareView,
  formatMetricDelta,
  formatMetricValue,
  isDeltaImprovement,
} from '../core/compare.vm';
import { MultiRunCurveOverlay } from './MultiRunCurveOverlay';

interface CompareViewProps {
  spaceId: string | null;
  availableRuns: ExperimentRunItem[];
  diffsOnly: boolean;
}

export function CompareView({
  spaceId,
  availableRuns,
  diffsOnly,
}: CompareViewProps) {
  const { selectedRunIds, searchQuery, data, metricsMatrix, isLoading, isError, error } =
    useCompareRunsCoordinator(spaceId);
  const toggleSelectRun = useExperimentsUIStore((s) => s.toggleSelectRun);

  const filtered = useMemo(
    () => (data ? filterCompareView(data, { query: searchQuery, diffsOnly }) : null),
    [data, searchQuery, diffsOnly],
  );

  const overlayCharts = useMemo(() => {
    if (!data || !metricsMatrix) return [];
    const nameMap: Record<string, string> = {};
    for (const r of data.rows) {
      nameMap[r.runId] = r.name;
    }
    return extractOverlaySeries(metricsMatrix, nameMap);
  }, [data, metricsMatrix]);

  if (selectedRunIds.length < 2) {
    if (availableRuns.length < 2) {
      return (
        <PlaneEmptyState
          variant="experiments"
          title="Need at least two runs to compare"
          description="Log at least two experiment runs to evaluate metric deltas and hyperparameter diffs."
        />
      );
    }

    return (
      <div className="h-full overflow-auto">
        <table className="w-full text-left border-collapse text-13">
          <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
            <tr className="h-8">
              <th className="w-9 px-2.5" aria-label="Select run to compare" />
              <th className="px-3 font-medium">Select runs to compare</th>
              <th className="px-3 font-medium">Status</th>
              <th className="px-4 font-medium">Group</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {availableRuns.map((run) => {
              const checked = selectedRunIds.includes(run.id);
              return (
                <tr
                  key={run.id}
                  onClick={() => toggleSelectRun(run.id)}
                  className={cn(
                    'h-8 cursor-pointer',
                    checked
                      ? 'bg-primary/10 ring-1 ring-inset ring-primary/30 font-medium'
                      : 'hover:bg-muted',
                  )}
                >
                  <td className="px-2.5">
                    <Checkbox
                      checked={checked}
                      tabIndex={-1}
                      className="size-3.5 border-border data-[state=checked]:border-primary pointer-events-none"
                    />
                  </td>
                  <td className="px-3 text-foreground truncate">
                    <span>{run.name}</span>
                    {run.isBaseline && (
                      <span className="ml-2 text-11 text-muted-foreground">(Baseline)</span>
                    )}
                  </td>
                  <td className="px-3">
                    <RunStatusGlyph status={run.status} />
                  </td>
                  <td className="px-4 text-13 text-muted-foreground truncate">
                    {run.experiment?.name ?? '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={8} variant="work-items" />;
  }

  if (isError || !data || !filtered) {
    return (
      <PlaneErrorState
        title="Unable to compute comparison"
        description="Failed to calculate metric deltas across selected runs."
        error={error instanceof Error ? error : new Error('Comparison failed')}
      />
    );
  }

  const seedGroups = data.seedGroups ?? [];
  const multiObjective = filtered.metricKeys.length >= 2;

  return (
    <div className="flex h-full flex-col overflow-auto p-4 space-y-6">
      <section className="space-y-2">
        <div className="flex items-center gap-2 select-none">
          <h2 className="text-13 font-semibold text-foreground tracking-tight">
            Summary Metrics
          </h2>
          {data.baselineRunId && (
            <span className="text-12 text-muted-foreground">· Relative to Baseline</span>
          )}
        </div>

        {filtered.metricKeys.length === 0 ? (
          <p className="text-12 text-muted-foreground">
            No summary metrics recorded on the selected runs.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border bg-background">
            <table className="w-full border-collapse text-left text-13">
              <thead className="border-b border-border bg-muted/40 text-12 text-foreground select-none">
                <tr className="h-8">
                  <th className="px-3 font-medium">Run</th>
                  {filtered.metricKeys.map((key) => {
                    const dir = filtered.directions[key] ?? 'maximize';
                    return (
                      <th key={key} className="px-3 text-right font-mono font-medium">
                        <span
                          title={dir === 'minimize' ? 'Lower is better' : 'Higher is better'}
                          className="inline-flex items-center justify-end gap-1"
                        >
                          <span>{key}</span>
                          {dir === 'minimize' ? (
                            <ArrowDownRight
                              className="size-3 text-muted-foreground shrink-0"
                              strokeWidth={1.5}
                            />
                          ) : (
                            <ArrowUpRight
                              className="size-3 text-muted-foreground shrink-0"
                              strokeWidth={1.5}
                            />
                          )}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {data.rows.map((row) => {
                  const singleAblation =
                    row.ablationFactor &&
                    row.ablationFactor !== 'baseline' &&
                    row.ablationFactor !== 'multi_factor' &&
                    row.ablationFactor !== 'identical'
                      ? row.ablationFactor
                      : null;

                  return (
                    <tr key={row.runId} className="h-8 hover:bg-muted">
                      <td className="px-3 font-medium text-foreground whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{row.name}</span>
                          {row.isBaseline && (
                            <span className="inline-flex items-center h-5 px-1.5 rounded-sm border border-border bg-muted text-11 font-medium text-foreground">
                              Baseline
                            </span>
                          )}
                          {row.isSota && (
                            <span className="inline-flex items-center h-5 px-1.5 rounded-sm border border-primary/25 bg-primary/10 text-11 font-medium text-primary">
                              SOTA
                            </span>
                          )}
                          {multiObjective && row.isParetoOptimal && (
                            <span className="inline-flex items-center h-5 px-1.5 rounded-sm border border-success/30 bg-success/10 text-11 font-medium text-success">
                              Pareto
                            </span>
                          )}
                          {singleAblation && (
                            <span className="inline-flex items-center h-5 px-1.5 rounded-sm border border-border bg-background font-mono text-10 text-muted-foreground">
                              Δ {singleAblation}
                            </span>
                          )}
                        </div>
                      </td>

                      {filtered.metricKeys.map((key) => {
                        const val = row.metrics[key];
                        const delta = row.deltas[key];
                        const deltaLabel = formatMetricDelta(delta);
                        const dir = filtered.directions[key] ?? 'maximize';
                        const improved = isDeltaImprovement(delta, dir);
                        const cell = row.cells?.[key];
                        const isBest =
                          cell?.isBest ??
                          (typeof val === 'number' &&
                            filtered.bestByMetric[key] !== undefined &&
                            Math.abs(val - filtered.bestByMetric[key]) < 1e-9);
                        const isSecondBest = cell?.isSecondBest ?? false;

                        return (
                          <td
                            key={key}
                            className="px-3 text-right font-mono tabular-nums text-12 whitespace-nowrap"
                          >
                            <span
                              className={cn(
                                isBest
                                  ? 'font-semibold text-foreground'
                                  : isSecondBest
                                    ? 'underline decoration-muted-foreground underline-offset-2 text-foreground'
                                    : 'text-foreground',
                              )}
                            >
                              {formatMetricValue(val)}
                            </span>
                            {deltaLabel && !row.isBaseline && (
                              <span
                                className={cn(
                                  'ml-1.5 text-11',
                                  improved === true
                                    ? 'text-success'
                                    : improved === false
                                      ? 'text-destructive'
                                      : 'text-muted-foreground',
                                )}
                              >
                                ({deltaLabel})
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {seedGroups.length > 0 && filtered.metricKeys.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-13 font-semibold text-foreground tracking-tight select-none">
            Multi-Seed Aggregation (mean ± std)
          </h2>
          <div className="overflow-x-auto rounded-md border border-border bg-background">
            <table className="w-full border-collapse text-left text-12">
              <thead className="border-b border-border bg-muted/40 text-foreground select-none">
                <tr className="h-8">
                  <th className="px-3 font-medium">Configuration</th>
                  <th className="px-3 text-right font-mono font-medium">Seeds</th>
                  {filtered.metricKeys.map((key) => (
                    <th key={key} className="px-3 text-right font-mono font-medium">
                      {key}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {seedGroups.map((grp) => {
                  const cfgSummary =
                    Object.entries(grp.hyperparameters)
                      .map(([k, v]) => `${k}=${String(v)}`)
                      .join(', ') || 'default';
                  return (
                    <tr key={grp.groupKey} className="h-8 hover:bg-muted">
                      <td className="px-3 font-mono text-foreground truncate max-w-[280px]">
                        {cfgSummary}
                      </td>
                      <td className="px-3 text-right font-mono tabular-nums text-muted-foreground">
                        n={grp.n}
                      </td>
                      {filtered.metricKeys.map((key) => {
                        const st = grp.metrics[key];
                        return (
                          <td
                            key={key}
                            className="px-3 text-right font-mono tabular-nums text-foreground whitespace-nowrap"
                          >
                            {st
                              ? `${formatMetricValue(st.mean)} ± ${formatMetricValue(st.std)}`
                              : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <MultiRunCurveOverlay charts={overlayCharts} />

      <section className="space-y-2">
        <h2 className="text-13 font-semibold text-foreground tracking-tight select-none">
          Hyperparameter Matrix
        </h2>

        {filtered.paramDiffs.length === 0 ? (
          <p className="text-12 text-muted-foreground">
            {diffsOnly
              ? 'All hyperparameters match across the selected runs.'
              : 'No hyperparameters logged on the selected runs.'}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border bg-background">
            <table className="w-full border-collapse text-left text-12">
              <thead className="border-b border-border bg-muted/40 text-foreground select-none">
                <tr className="h-8">
                  <th className="px-3 font-medium w-48">Parameter</th>
                  {data.rows.map((row) => (
                    <th key={row.runId} className="px-3 font-mono font-medium">
                      {row.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filtered.paramDiffs.map((diff) => (
                  <tr
                    key={diff.key}
                    className={cn(
                      'h-8',
                      diff.differs ? 'bg-warning/5 hover:bg-warning/10' : 'hover:bg-muted',
                    )}
                  >
                    <td className="px-3 font-mono font-medium text-foreground">
                      <span>{diff.key}</span>
                      {diff.differs && (
                        <span className="ml-2 text-10 font-mono text-warning">diff</span>
                      )}
                    </td>
                    {data.rows.map((row) => (
                      <td key={row.runId} className="px-3 font-mono text-foreground">
                        {diff.values[row.runId] !== undefined && diff.values[row.runId] !== null
                          ? String(diff.values[row.runId])
                          : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
