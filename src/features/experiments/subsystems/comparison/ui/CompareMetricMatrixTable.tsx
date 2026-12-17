'use client';

import React, { useMemo, useState } from 'react';
import {
  type ColumnDef,
  columnResizingFeature,
  columnSizingFeature,
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  type SortingState,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { ArrowDownRight, ArrowUpDown, ArrowUpRight, Award, Flag } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import {
  formatMetricDelta,
  formatMetricValue,
  isDeltaImprovement,
} from '../core/compare.vm';
import type {
  CompareMetricDirection,
  CompareRunRow,
} from '../types/compare.types';

import { Button } from '@/shared/components/ui/button';
const compareTableFeatures = tableFeatures({
  rowSortingFeature,
  columnSizingFeature,
  columnResizingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
  },
});

type CompareFeatures = typeof compareTableFeatures;

const columnHelper = createColumnHelper<CompareFeatures, CompareRunRow>();

interface CompareMetricMatrixTableProps {
  rows: CompareRunRow[];
  metricKeys: string[];
  directions: Record<string, CompareMetricDirection>;
  bestByMetric: Record<string, number | undefined>;
  excludedObjectives: string[];
  multiObjective: boolean;
  editedMetricsByRunId?: Record<string, Record<string, string>>;
  onFlipDirection: (key: string, current: CompareMetricDirection) => void;
  onToggleParetoObjective: (key: string) => void;
}

function buildCompareColumns(
  params: Omit<CompareMetricMatrixTableProps, 'rows'>,
): ColumnDef<CompareFeatures, CompareRunRow>[] {
  const {
    metricKeys,
    directions,
    bestByMetric,
    excludedObjectives,
    multiObjective,
    editedMetricsByRunId = {},
    onFlipDirection,
    onToggleParetoObjective,
  } = params;

  const runCol = columnHelper.accessor((r) => r.name, {
    id: 'name',
    size: 240,
    minSize: 160,
    header: ({ column }) => (
      <Button variant="ghost"
        type="button"
        onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        className="inline-flex items-center gap-1 rounded-sm px-1 py-0.5 font-medium text-foreground hover:bg-background cursor-pointer h-auto has-[>svg]:px-1 text-[length:inherit] whitespace-normal"
      >
        <span>Run</span>
        <ArrowUpDown className="size-3 text-muted-foreground" strokeWidth={1.5} />
      </Button>
    ),
    cell: ({ row }) => {
      const r = row.original;
      const singleAblation =
        r.ablationFactor &&
        r.ablationFactor !== 'baseline' &&
        r.ablationFactor !== 'multi_factor' &&
        r.ablationFactor !== 'identical'
          ? r.ablationFactor
          : null;
      return (
        <div className="flex items-center gap-1.5 min-w-0">
          <span title={r.name} className="truncate font-medium text-foreground">
            {r.name}
          </span>
          {r.isBaseline && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  aria-label="Baseline reference"
                  className="inline-flex shrink-0 cursor-default outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs"
                >
                  <Flag className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                </span>
              </TooltipTrigger>
              <TooltipContent>Baseline reference</TooltipContent>
            </Tooltip>
          )}
          {r.isSota && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  aria-label="SOTA benchmark"
                  className="inline-flex shrink-0 cursor-default outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs"
                >
                  <Award className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                </span>
              </TooltipTrigger>
              <TooltipContent>SOTA benchmark</TooltipContent>
            </Tooltip>
          )}
          {multiObjective && r.isParetoOptimal && (
            <Badge variant="secondary" className="h-5 text-11 font-normal shrink-0">
              Pareto
            </Badge>
          )}
          {singleAblation && (
            <Badge
              variant="outline"
              title={`Δ ${singleAblation}`}
              className="h-5 max-w-[112px] bg-background font-mono text-10 font-normal text-muted-foreground shrink-0"
            >
              <span className="truncate">Δ {singleAblation}</span>
            </Badge>
          )}
        </div>
      );
    },
  });

  const metricCols = metricKeys.map((key) => {
    const dir = directions[key] ?? 'maximize';
    const inPareto = !excludedObjectives.includes(key);
    return columnHelper.accessor(
      (r) => {
        const val = r.metrics[key];
        return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
      },
      {
        id: `metric:${key}`,
        size: 148,
        minSize: 112,
        sortUndefined: 'last',
        header: ({ column }) => (
          <div className="inline-flex items-center justify-end gap-1 w-full">
            <Button variant="ghost"
              type="button"
              onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
              title="Sort by metric column"
              className="inline-flex items-center gap-0.5 rounded-sm px-1 py-0.5 hover:bg-background cursor-pointer font-mono font-medium h-auto has-[>svg]:px-1 text-[length:inherit] whitespace-normal text-inherit"
            >
              <span>{key}</span>
              <ArrowUpDown className="size-2.5 text-muted-foreground" strokeWidth={1.5} />
            </Button>
            <Button variant="ghost"
              type="button"
              onClick={() => onFlipDirection(key, dir)}
              title={
                dir === 'minimize'
                  ? 'Lower is better (click to switch to maximize)'
                  : 'Higher is better (click to switch to minimize)'
              }
              className="inline-flex items-center rounded-sm p-0.5 hover:bg-background cursor-pointer h-auto has-[>svg]:px-0.5 gap-0 font-normal text-[length:inherit] whitespace-normal text-inherit"
            >
              {dir === 'minimize' ? (
                <ArrowDownRight className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
              ) : (
                <ArrowUpRight className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
              )}
            </Button>
            {multiObjective && (
              <Button variant="ghost"
                type="button"
                onClick={() => onToggleParetoObjective(key)}
                title={
                  inPareto
                    ? 'Included in Pareto frontier (click to exclude)'
                    : 'Excluded from Pareto frontier (click to include)'
                }
                className={cn(
                  'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-1', 'inline-flex h-4 items-center rounded-xs px-1 text-10 font-mono cursor-pointer border',
                  inPareto
                    ? 'border-border bg-background text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                P
              </Button>
            )}
          </div>
        ),
        cell: ({ row }) => {
          const r = row.original;
          const val = r.metrics[key];
          const delta = r.deltas[key];
          const deltaLabel = formatMetricDelta(delta);
          const improved = isDeltaImprovement(delta, dir);
          const cell = r.cells?.[key];
          const isBest =
            cell?.isBest ??
            (typeof val === 'number' &&
              bestByMetric[key] !== undefined &&
              Math.abs(val - bestByMetric[key]) < 1e-9);
          const isSecondBest = cell?.isSecondBest ?? false;
          const manualEditedAt = editedMetricsByRunId[r.runId]?.[key];

          return (
            <div className="inline-flex items-center justify-end gap-1 w-full text-right font-mono tabular-nums text-12 whitespace-nowrap">
              {manualEditedAt && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Badge
                      variant="outline"
                      className="h-4 px-1 font-sans text-10 font-normal text-muted-foreground cursor-default shrink-0"
                    >
                      edited manually
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>
                    Metric value was edited manually
                  </TooltipContent>
                </Tooltip>
              )}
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
              {deltaLabel && !r.isBaseline && (
                <span
                  aria-label={
                    improved === true
                      ? `Improved by ${deltaLabel}`
                      : improved === false
                        ? `Regressed by ${deltaLabel}`
                        : `Delta ${deltaLabel}`
                  }
                  className={cn(
                    'ml-0.5 text-11',
                    improved === true
                      ? 'text-success'
                      : improved === false
                        ? 'text-destructive'
                        : 'text-muted-foreground',
                  )}
                >
                  ({improved === true ? '↑ ' : improved === false ? '↓ ' : ''}{deltaLabel})
                </span>
              )}
            </div>
          );
        },
      },
    );
  });

  return columnHelper.columns([runCol, ...metricCols]);
}

export function CompareMetricMatrixTable({
  rows,
  metricKeys,
  directions,
  bestByMetric,
  excludedObjectives,
  multiObjective,
  editedMetricsByRunId,
  onFlipDirection,
  onToggleParetoObjective,
}: CompareMetricMatrixTableProps) {
  const [sorting, setSorting] = useState<SortingState>([]);

  const columns = useMemo(
    () =>
      buildCompareColumns({
        metricKeys,
        directions,
        bestByMetric,
        excludedObjectives,
        multiObjective,
        editedMetricsByRunId,
        onFlipDirection,
        onToggleParetoObjective,
      }),
    [
      metricKeys,
      directions,
      excludedObjectives,
      multiObjective,
      bestByMetric,
      editedMetricsByRunId,
      onFlipDirection,
      onToggleParetoObjective,
    ],
  );

  const table = useTable({
    features: compareTableFeatures,
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    columnResizeMode: 'onChange',
  });

  return (
    <div className="overflow-x-auto rounded-md border border-border bg-background">
      <table className="w-full border-collapse text-left text-13">
        <thead className="border-b border-border bg-muted/40 text-12 text-foreground select-none">
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id} className="h-8">
              {headerGroup.headers.map((header, idx) => (
                <th
                  key={header.id}
                  style={{
                    width: header.getSize(),
                    minWidth: header.getSize(),
                    maxWidth: idx === 0 ? Math.max(header.getSize(), 300) : undefined,
                  }}
                  className={cn(
                    'relative px-3',
                    idx === 0
                      ? 'sticky left-0 z-10 bg-muted/95 border-r border-border/60 overflow-hidden'
                      : 'text-right',
                  )}
                >
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  {header.column.getCanResize() && (
                    <div
                      onMouseDown={header.getResizeHandler()}
                      onTouchStart={header.getResizeHandler()}
                      className="absolute right-0 top-0 h-full w-1 cursor-col-resize select-none touch-none hover:bg-primary/40"
                    />
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y divide-border/60">
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} className="group h-8 hover:bg-muted">
              {row.getAllCells().map((cell, idx) => (
                <td
                  key={cell.id}
                  style={{
                    width: cell.column.getSize(),
                    minWidth: cell.column.getSize(),
                    maxWidth: idx === 0 ? Math.max(cell.column.getSize(), 300) : undefined,
                  }}
                  className={cn(
                    'px-3 whitespace-nowrap',
                    idx === 0 &&
                      'sticky left-0 z-10 bg-background group-hover:bg-muted border-r border-border/60 overflow-hidden',
                  )}
                >
                  <table.FlexRender cell={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
