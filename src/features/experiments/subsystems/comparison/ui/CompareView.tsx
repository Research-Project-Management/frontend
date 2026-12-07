'use client';

import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Award, Flag } from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { PlaneEmptyState } from '@/shared/components/ui/PlaneEmptyState';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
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
import type { CompareMetricDirection } from '../types/compare.types';
import {
  CompareManuscriptProvenanceBanner,
  CompareParamMatrixTable,
  CompareSeedGroupsTable,
} from './CompareSupplementalTables';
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
  const [directionOverrides, setDirectionOverrides] = useState<
    Record<string, CompareMetricDirection>
  >({});
  const [baselineOverrideId, setBaselineOverrideId] = useState<string>('');
  const [excludedObjectives, setExcludedObjectives] = useState<string[]>([]);
  const [maxPoints, setMaxPoints] = useState<number>(500);

  const knownMetricKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const r of availableRuns) {
      for (const k of Object.keys(r.summaryMetrics ?? {})) keys.add(k);
    }
    return Array.from(keys);
  }, [availableRuns]);

  const activeObjectives = useMemo(() => {
    if (excludedObjectives.length === 0) return undefined;
    const kept = knownMetricKeys.filter((k) => !excludedObjectives.includes(k));
    return kept.length >= 2 ? kept : undefined;
  }, [excludedObjectives, knownMetricKeys]);

  const openModal = useExperimentsUIStore((s) => s.openModal);
  const {
    selectedRunIds,
    searchQuery,
    data,
    metricsMatrix,
    manuscriptSyncs,
    isLoading,
    isError,
    error,
  } = useCompareRunsCoordinator(spaceId, false, {
      baselineRunId: baselineOverrideId || undefined,
      metricDirections: directionOverrides,
      objectiveKeys: activeObjectives,
      maxPoints,
    });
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
              <th className="px-3 font-medium">Group</th>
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
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{run.name}</span>
                      {run.isBaseline && (
                        <Flag className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
                      )}
                      {run.isSota && (
                        <Award className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
                      )}
                    </div>
                  </td>
                  <td className="px-3">
                    <RunStatusGlyph status={run.status} />
                  </td>
                  <td className="px-3 text-13 text-muted-foreground truncate">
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

  const flipDirection = (key: string, current: CompareMetricDirection) => {
    setDirectionOverrides((prev) => ({
      ...prev,
      [key]: current === 'minimize' ? 'maximize' : 'minimize',
    }));
  };

  const toggleParetoObjective = (key: string) => {
    setExcludedObjectives((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  return (
    <div className="flex h-full flex-col overflow-auto p-4 space-y-6">
      <section className="space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2 select-none">
          <div className="flex items-center gap-2">
            <h2 className="text-13 font-semibold text-foreground tracking-tight">
              Summary Metrics
            </h2>
            {data.baselineRunId && (
              <span className="text-12 text-muted-foreground">· vs. Baseline</span>
            )}
          </div>

          <div className="flex items-center gap-2 text-12">
            <span className="text-muted-foreground">Baseline</span>
            <Select
              value={baselineOverrideId || data.baselineRunId || data.rows[0]?.runId || ''}
              onValueChange={setBaselineOverrideId}
            >
              <SelectTrigger
                size="sm"
                aria-label="Reference baseline run"
                className="data-[size=sm]:h-7 w-44 text-12 bg-background border-border rounded-md cursor-pointer"
              >
                <SelectValue placeholder="Auto baseline" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                align="end"
                className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
              >
                {data.rows.map((r) => (
                  <SelectItem key={r.runId} value={r.runId} className="text-12 py-1 px-2">
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
                    const inPareto = !excludedObjectives.includes(key);
                    return (
                      <th key={key} className="px-3 text-right font-mono font-medium">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => flipDirection(key, dir)}
                            title={
                              dir === 'minimize'
                                ? 'Lower is better (click to switch to maximize)'
                                : 'Higher is better (click to switch to minimize)'
                            }
                            className="inline-flex items-center gap-0.5 rounded-sm px-1 py-0.5 hover:bg-background cursor-pointer"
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
                          </button>
                          {multiObjective && (
                            <button
                              type="button"
                              onClick={() => toggleParetoObjective(key)}
                              title={
                                inPareto
                                  ? 'Included in Pareto frontier (click to exclude)'
                                  : 'Excluded from Pareto frontier (click to include)'
                              }
                              className={cn(
                                'inline-flex h-4 items-center rounded-xs px-1 text-10 font-mono cursor-pointer border',
                                inPareto
                                  ? 'border-border bg-background text-foreground'
                                  : 'border-transparent text-muted-foreground/50 hover:text-muted-foreground',
                              )}
                            >
                              P
                            </button>
                          )}
                        </div>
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
                            <span title="Baseline reference">
                              <Flag className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                            </span>
                          )}
                          {row.isSota && (
                            <span title="SOTA benchmark">
                              <Award className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                            </span>
                          )}
                          {multiObjective && row.isParetoOptimal && (
                            <span className="inline-flex items-center h-5 px-1.5 rounded-sm border border-border bg-muted/50 text-11 font-normal text-muted-foreground">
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

      <CompareManuscriptProvenanceBanner
        syncs={manuscriptSyncs}
        onOpenExportModal={() => openModal('export-latex', { runIds: selectedRunIds })}
        onOpenExportFigureModal={() =>
          openModal('export-figure', {
            runIds: selectedRunIds,
            metricKeys: filtered.metricKeys,
          })
        }
      />

      <CompareSeedGroupsTable seedGroups={seedGroups} metricKeys={filtered.metricKeys} />

      <MultiRunCurveOverlay
        charts={overlayCharts}
        maxPoints={maxPoints}
        onMaxPointsChange={setMaxPoints}
        onExportFigure={(metricKey) =>
          openModal('export-figure', {
            runIds: selectedRunIds,
            metricKeys: [metricKey],
          })
        }
      />

      <CompareParamMatrixTable
        rows={data.rows}
        paramDiffs={filtered.paramDiffs}
        diffsOnly={diffsOnly}
      />
    </div>
  );
}
