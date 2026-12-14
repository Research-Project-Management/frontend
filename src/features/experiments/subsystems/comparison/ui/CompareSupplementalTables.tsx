'use client';

import React from 'react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { formatMetricValue } from '../core/compare.vm';
import type {
  CompareRunRow,
  PageSyncItem,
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

export function ComparePageProvenanceBanner({
  syncs,
  onOpenExportModal,
  onOpenExportFigureModal,
}: {
  syncs: PageSyncItem[];
  onOpenExportModal?: () => void;
  onOpenExportFigureModal?: () => void;
}) {
  if (syncs.length === 0) return null;

  return (
    <section className="rounded-md border border-border bg-muted/20 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-12 font-semibold text-foreground">
          Synced Page Tables &amp; Figures
        </span>
        <div className="flex items-center gap-1.5">
          {onOpenExportFigureModal && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={onOpenExportFigureModal}
              className="text-11 cursor-pointer"
            >
              Export Figure
            </Button>
          )}
          {onOpenExportModal && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={onOpenExportModal}
              className="text-11 cursor-pointer"
            >
              Sync LaTeX
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-1">
        {syncs.map((item) => {
          const isUpToDate = item.driftStatus === 'up_to_date';
          const kind =
            item.artifactType === 'macros'
              ? 'macros'
              : item.artifactType === 'figure'
                ? 'figure'
                : 'table';
          return (
            <div
              key={item.id}
              className="flex items-center justify-between flex-wrap gap-2 rounded-sm border border-border bg-background px-2.5 py-1.5 text-11"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Badge variant="outline" className="bg-muted/40 font-mono text-10 font-normal text-muted-foreground">
                  {kind}
                </Badge>
                <span className="font-mono font-medium text-foreground truncate">
                  {item.targetPath}
                </span>
                <span className="font-mono text-muted-foreground">
                  ({`\\ref{${item.tableLabel}}`})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">{item.driftSummary}</span>
                <Badge
                  variant={isUpToDate ? 'completed' : 'started'}
                  className="font-mono text-10"
                >
                  {isUpToDate ? 'synced' : item.driftStatus.replaceAll('_', ' ')}
                </Badge>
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
                  <tr key={grp.groupKey} className="h-8 hover:bg-muted">
                    <td
                      title={cfgSummary}
                      className="px-3 font-mono text-foreground truncate max-w-[260px]"
                    >
                      {cfgSummary}
                    </td>
                    <td className="px-3 text-right font-mono tabular-nums text-muted-foreground">
                      n={grp.n}
                    </td>
                    {metricKeys.map((key) => {
                      const st = grp.metrics[key];
                      const sig = grp.significance?.[key];
                      const badgeLabel = !sig
                        ? null
                        : sig.significanceTier === 'insufficient_seeds'
                          ? 'n<3'
                          : sig.isSignificant
                            ? (sig.adjustedSignificanceTier ?? sig.significanceTier)
                            : sig.significanceTier === 'ns'
                              ? 'ns'
                              : null;
                      const tooltipDetail = !sig
                        ? null
                        : sig.significanceTier === 'insufficient_seeds'
                          ? 'Requires n ≥ 3 seeds in both baseline and candidate'
                          : [
                              sig.pValue !== undefined && sig.pValue !== null
                                ? `p=${sig.pValue.toFixed(4)}`
                                : null,
                              sig.adjustedPValue !== undefined && sig.adjustedPValue !== null
                                ? `Holm p=${sig.adjustedPValue.toFixed(4)}`
                                : null,
                              typeof sig.hedgesG === 'number'
                                ? `Hedges' g=${sig.hedgesG.toFixed(2)}`
                                : null,
                              sig.ci95Low !== undefined && sig.ci95High !== undefined
                                ? `95% CI [${sig.ci95Low}, ${sig.ci95High}]`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ');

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
                              {badgeLabel && tooltipDetail && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Badge
                                      tabIndex={0}
                                      variant={sig?.isSignificant ? 'completed' : 'outline'}
                                      className="px-1 py-0 text-10 cursor-default outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                    >
                                      {badgeLabel}
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent>{tooltipDetail}</TooltipContent>
                                </Tooltip>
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
                  <th
                    key={row.runId}
                    title={row.name}
                    className="px-3 font-mono font-medium max-w-[220px] truncate"
                  >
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
                  <td title={diff.key} className="px-3 font-mono font-medium text-foreground max-w-[220px] truncate">
                    <span>{diff.key}</span>
                    {diff.differs && (
                      <span className="ml-2 text-10 font-mono text-warning">diff</span>
                    )}
                  </td>
                  {rows.map((row) => {
                    const cellText =
                      diff.values[row.runId] !== undefined && diff.values[row.runId] !== null
                        ? String(diff.values[row.runId])
                        : '—';
                    return (
                      <td
                        key={row.runId}
                        title={cellText}
                        className="px-3 font-mono text-foreground max-w-[220px] truncate"
                      >
                        {cellText}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
