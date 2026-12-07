'use client';

import React from 'react';
import { cn } from '@/shared/lib/utils';
import { formatMetricValue } from '../core/compare.vm';
import type {
  CompareRunRow,
  ManuscriptSyncItem,
  ParamDiffRow,
  SeedGroupItem,
} from '../types/compare.types';

interface CompareSupplementalTablesProps {
  seedGroups: SeedGroupItem[];
  metricKeys: string[];
  rows: CompareRunRow[];
  paramDiffs: ParamDiffRow[];
  diffsOnly: boolean;
}

export function CompareManuscriptProvenanceBanner({
  syncs,
  onOpenExportModal,
  onOpenExportFigureModal,
}: {
  syncs: ManuscriptSyncItem[];
  onOpenExportModal?: () => void;
  onOpenExportFigureModal?: () => void;
}) {
  if (syncs.length === 0) return null;

  return (
    <section className="rounded-md border border-border bg-muted/20 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-12 font-semibold text-foreground">
          Manuscript Tables &amp; Figures
        </span>
        <div className="flex items-center gap-1.5">
          {onOpenExportFigureModal && (
            <button
              type="button"
              onClick={onOpenExportFigureModal}
              className="h-6 rounded-md border border-border bg-background px-2 text-11 font-medium text-foreground hover:bg-muted cursor-pointer transition-colors"
            >
              Export Figure
            </button>
          )}
          {onOpenExportModal && (
            <button
              type="button"
              onClick={onOpenExportModal}
              className="h-6 rounded-md border border-border bg-background px-2 text-11 font-medium text-foreground hover:bg-muted cursor-pointer transition-colors"
            >
              Sync LaTeX
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1">
        {syncs.map((item) => {
          const isUpToDate = item.driftStatus === 'up_to_date';
          const kind = item.artifactType === 'figure' ? 'figure' : 'table';
          return (
            <div
              key={item.id}
              className="flex items-center justify-between flex-wrap gap-2 rounded-sm border border-border bg-background px-2.5 py-1.5 text-11"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded-sm border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-10 text-muted-foreground">
                  {kind}
                </span>
                <span className="font-mono font-medium text-foreground truncate">
                  {item.targetPath}
                </span>
                <span className="font-mono text-muted-foreground">
                  ({`\\ref{${item.tableLabel}}`})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">{item.driftSummary}</span>
                <span
                  className={cn(
                    'rounded-sm border px-1.5 py-0.5 font-mono text-10',
                    isUpToDate
                      ? 'border-success/35 bg-success/10 text-success'
                      : 'border-warning/40 bg-warning/10 text-warning',
                  )}
                >
                  {isUpToDate ? 'synced' : item.driftStatus.replaceAll('_', ' ')}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function CompareSeedGroupsTable({
  seedGroups,
  metricKeys,
}: {
  seedGroups: SeedGroupItem[];
  metricKeys: string[];
}) {
  if (seedGroups.length === 0 || metricKeys.length === 0) return null;

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2 select-none">
        <h2 className="text-13 font-semibold text-foreground tracking-tight">
          Seed Aggregation
        </h2>
      </div>
      <div className="overflow-x-auto rounded-md border border-border bg-background">
        <table className="w-full border-collapse text-left text-12">
          <thead className="border-b border-border bg-muted/40 text-foreground select-none">
            <tr className="h-8">
              <th className="px-3 font-medium">Configuration</th>
              <th className="px-3 text-right font-mono font-medium">Seeds</th>
              {metricKeys.map((key) => (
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
                <tr key={grp.groupKey} className="h-9 hover:bg-muted">
                  <td className="px-3 font-mono text-foreground truncate max-w-[260px]">
                    {cfgSummary}
                  </td>
                  <td className="px-3 text-right font-mono tabular-nums text-muted-foreground">
                    n={grp.n}
                  </td>
                  {metricKeys.map((key) => {
                    const st = grp.metrics[key];
                    const sig = grp.significance?.[key];
                    return (
                      <td
                        key={key}
                        className="px-3 text-right font-mono tabular-nums text-foreground whitespace-nowrap"
                      >
                        {st ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span>
                              {formatMetricValue(st.mean)} ± {formatMetricValue(st.std)}
                            </span>
                            {sig && sig.significanceTier === 'insufficient_seeds' && (
                              <span
                                title="Require n >= 3 seeds in both baseline and candidate to claim statistical significance"
                                className="rounded-sm border border-border bg-muted px-1 py-0.5 text-10 text-muted-foreground"
                              >
                                n&lt;3
                              </span>
                            )}
                            {sig && sig.isSignificant && (
                              <span
                                title={`p=${sig.pValue?.toFixed(4) ?? '--'} · p_adj(Holm)=${sig.adjustedPValue?.toFixed(4) ?? '--'} · Hedges g=${sig.hedgesG ?? '--'} · 95% CI [${sig.ci95Low ?? '--'}, ${sig.ci95High ?? '--'}]`}
                                className="rounded-sm border border-success/40 bg-success/10 px-1 py-0.5 text-10 text-success"
                              >
                                {sig.adjustedSignificanceTier ?? sig.significanceTier}
                              </span>
                            )}
                            {sig && typeof sig.hedgesG === 'number' && (
                              <span
                                title="Hedges' g standardized small-sample effect size"
                                className="rounded-sm border border-border bg-muted/40 px-1 py-0.5 text-10 text-muted-foreground"
                              >
                                g={sig.hedgesG.toFixed(2)}
                              </span>
                            )}
                            {sig && sig.significanceTier === 'ns' && (
                              <span
                                title={`Not significant (p=${sig.pValue?.toFixed(4) ?? '--'})`}
                                className="rounded-sm border border-border bg-muted/50 px-1 py-0.5 text-10 text-muted-foreground"
                              >
                                ns
                              </span>
                            )}
                          </div>
                        ) : (
                          '—'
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
    </section>
  );
}

export function CompareParamMatrixTable({
  rows,
  paramDiffs,
  diffsOnly,
}: Pick<CompareSupplementalTablesProps, 'rows' | 'paramDiffs' | 'diffsOnly'>) {
  return (
    <section className="space-y-2">
      <h2 className="text-13 font-semibold text-foreground tracking-tight select-none">
        Hyperparameters
      </h2>

      {paramDiffs.length === 0 ? (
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
                {rows.map((row) => (
                  <th key={row.runId} className="px-3 font-mono font-medium">
                    {row.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {paramDiffs.map((diff) => (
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
                  {rows.map((row) => (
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
  );
}
