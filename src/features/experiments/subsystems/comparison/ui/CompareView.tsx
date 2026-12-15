'use client';

import React, { useMemo, useState } from 'react';
import { Award, Flag } from 'lucide-react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { extractManualEditProvenance } from '../../../core/view-models/run.vm';
import type { ExperimentRunItem } from '../../../types/run.types';
import { RunStatusGlyph } from '../../../ui/runs/RunStatusGlyph';
import { useCompareRunsCoordinator } from '../core/compare.coordinator';
import {
  extractOverlaySeries,
  filterCompareView,
} from '../core/compare.vm';
import type { CompareMetricDirection } from '../types/compare.types';
import { CompareAdvancedStatsPanel } from './CompareAdvancedStatsPanel';
import { CompareMetricMatrixTable } from './CompareMetricMatrixTable';
import { CompareRunTray } from './CompareRunTray';
import { CompareSampleDiffPanel } from './CompareSampleDiffPanel';
import {
  ComparePageProvenanceBanner,
  CompareParamMatrixTable,
  CompareSeedGroupsTable,
} from './CompareSupplementalTables';
import { MultiRunCurveOverlay } from './MultiRunCurveOverlay';

interface CompareViewProps {
  spaceId: string | null;
  isProject?: boolean;
  availableRuns: ExperimentRunItem[];
  diffsOnly?: boolean;
}

export function CompareView({
  spaceId,
  isProject = false,
  availableRuns,
  diffsOnly,
}: CompareViewProps) {
  const storeDiffsOnly = useExperimentsUIStore((s) => s.compareDiffsOnly);
  const effectiveDiffsOnly = diffsOnly !== undefined ? diffsOnly : storeDiffsOnly;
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

  const editedMetricsByRunId = useMemo(() => {
    const map: Record<string, Record<string, string>> = {};
    for (const r of availableRuns) {
      const { editedMetricKeys } = extractManualEditProvenance(r.systemMetadata);
      if (Object.keys(editedMetricKeys).length > 0) {
        map[r.id] = editedMetricKeys;
      }
    }
    return map;
  }, [availableRuns]);

  const activeObjectives = useMemo(() => {
    if (excludedObjectives.length === 0) return undefined;
    const kept = knownMetricKeys.filter((k) => !excludedObjectives.includes(k));
    return kept.length >= 2 ? kept : undefined;
  }, [excludedObjectives, knownMetricKeys]);

  const openModal = useExperimentsUIStore((s) => s.openModal);
  const compareRunIdsFromStore = useExperimentsUIStore((s) => s.compareRunIds);
  const effectiveBaselineOverride =
    baselineOverrideId && compareRunIdsFromStore.includes(baselineOverrideId)
      ? baselineOverrideId
      : '';
  const {
    selectedRunIds,
    searchQuery,
    data,
    metricsMatrix,
    pageSyncs,
    isLoading,
    isError,
    error,
  } = useCompareRunsCoordinator(spaceId, isProject, {
      baselineRunId: effectiveBaselineOverride || undefined,
      metricDirections: directionOverrides,
      objectiveKeys: activeObjectives,
      maxPoints,
    });
  const toggleCompareRun = useExperimentsUIStore((s) => s.toggleCompareRun);

  const visibleCandidateRuns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return availableRuns;
    return availableRuns.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.experiment?.name ?? '').toLowerCase().includes(q) ||
        (r.device ?? '').toLowerCase().includes(q),
    );
  }, [availableRuns, searchQuery]);

  const filtered = useMemo(
    () =>
      data ? filterCompareView(data, { query: searchQuery, diffsOnly: effectiveDiffsOnly }) : null,
    [data, searchQuery, effectiveDiffsOnly],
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
        <WorkspaceEmptyState
          variant="experiments"
          title="Need at least two runs to compare"
          description="Log at least two experiment runs to evaluate metric deltas and hyperparameter diffs."
        />
      );
    }

    const focusCandidateRow = (nextIndex: number) => {
      if (typeof document === 'undefined') return;
      const el = document.querySelector<HTMLElement>(
        `tr[data-compare-picker-row="${nextIndex}"]`,
      );
      el?.focus();
    };

    return (
      <div className="flex h-full flex-col overflow-hidden">
        <CompareRunTray
          spaceId={spaceId}
          availableRuns={availableRuns}
          comparedIds={selectedRunIds}
        />
        <div className="flex-1 min-h-0 overflow-auto">
          <table
            role="grid"
            aria-label="Select runs to compare"
            className="w-full text-left border-collapse text-13"
          >
            <thead className="sticky top-0 z-10 border-b border-border bg-background text-12 font-medium text-foreground select-none">
              <tr className="h-8">
                <th className="w-9 px-2.5" aria-label="Select run to compare" />
                <th className="px-3 font-medium">Select 2 or more runs to compare</th>
                <th className="px-3 font-medium">Status</th>
                <th className="px-3 font-medium">Group</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {visibleCandidateRuns.map((run, idx) => {
                const checked = selectedRunIds.includes(run.id);
                return (
                  <tr
                    key={run.id}
                    data-compare-picker-row={idx}
                    tabIndex={idx === 0 ? 0 : -1}
                    aria-selected={checked}
                    onClick={() => toggleCompareRun(run.id)}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault();
                        toggleCompareRun(run.id);
                      } else if (e.key === 'ArrowDown' || e.key === 'j') {
                        e.preventDefault();
                        focusCandidateRow(Math.min(visibleCandidateRuns.length - 1, idx + 1));
                      } else if (e.key === 'ArrowUp' || e.key === 'k') {
                        e.preventDefault();
                        focusCandidateRow(Math.max(0, idx - 1));
                      }
                    }}
                    className={cn(
                      'h-8 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
                      checked
                        ? 'bg-primary/10 ring-1 ring-inset ring-primary/30 font-medium'
                        : 'hover:bg-muted',
                    )}
                  >
                    <td className="px-2.5">
                      <Checkbox
                        checked={checked}
                        tabIndex={-1}
                        aria-label={`Include ${run.name} in comparison`}
                        className="size-3.5 border-border data-[state=checked]:border-primary pointer-events-none"
                      />
                    </td>
                    <td title={run.name} className="px-3 text-foreground truncate max-w-[300px]">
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
                    <td className="px-3 whitespace-nowrap">
                      <RunStatusGlyph status={run.status} />
                    </td>
                    <td
                      title={run.experiment?.name ?? undefined}
                      className="px-3 text-13 text-muted-foreground truncate max-w-[220px]"
                    >
                      {run.experiment?.name ?? '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={8} variant="work-items" />;
  }

  if (isError || !data || !filtered) {
    return (
      <WorkspaceErrorState
        title="Unable to compute comparison"
        description="Failed to calculate metric deltas across selected runs."
        error={error instanceof Error ? error : new Error('Comparison failed')}
      />
    );
  }

  const seedGroups = data.seedGroups ?? [];
  const multiObjective = data.rows.length >= 3 && filtered.metricKeys.length >= 2;

  const flipDirection = (key: string, current: CompareMetricDirection) => {
    setDirectionOverrides((prev) => ({
      ...prev,
      [key]: current === 'minimize' ? 'maximize' : 'minimize',
    }));
  };

  const toggleParetoObjective = (key: string) => {
    setExcludedObjectives((prev) => {
      if (prev.includes(key)) {
        return prev.filter((k) => k !== key);
      }
      const remaining = data.metricKeys.filter((k) => k !== key && !prev.includes(k));
      if (remaining.length < 2) {
        return prev;
      }
      return [...prev, key];
    });
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <CompareRunTray
        spaceId={spaceId}
        availableRuns={availableRuns}
        comparedIds={selectedRunIds}
      />

      <div className="flex-1 min-h-0 overflow-auto p-4 space-y-6">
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
                value={effectiveBaselineOverride || data.baselineRunId || data.rows[0]?.runId || ''}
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
                  className="max-w-[min(22rem,calc(100vw-2rem))] bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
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
            <CompareMetricMatrixTable
              rows={data.rows}
              metricKeys={filtered.metricKeys}
              directions={filtered.directions}
              bestByMetric={filtered.bestByMetric}
              excludedObjectives={excludedObjectives}
              multiObjective={multiObjective}
              editedMetricsByRunId={editedMetricsByRunId}
              onFlipDirection={flipDirection}
              onToggleParetoObjective={toggleParetoObjective}
            />
          )}
        </section>

        <ComparePageProvenanceBanner
          syncs={pageSyncs}
          onOpenExportModal={() =>
            openModal('export-latex', {
              runIds: selectedRunIds,
              metricDirections: filtered.directions,
            })
          }
          onOpenExportFigureModal={() =>
            openModal('export-figure', {
              runIds: selectedRunIds,
              metricKeys: filtered.metricKeys,
            })
          }
        />

        <CompareParamMatrixTable
          rows={data.rows}
          paramDiffs={filtered.paramDiffs}
          diffsOnly={effectiveDiffsOnly}
        />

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

        <CompareSampleDiffPanel
          spaceId={spaceId}
          rows={data.rows}
          baselineRunId={effectiveBaselineOverride || data.baselineRunId || null}
        />

        <CompareSeedGroupsTable seedGroups={seedGroups} metricKeys={filtered.metricKeys} />

        <CompareAdvancedStatsPanel
          spaceId={spaceId}
          runIds={selectedRunIds}
          metricKeys={filtered.metricKeys}
          directions={filtered.directions}
        />
      </div>
    </div>
  );
}
