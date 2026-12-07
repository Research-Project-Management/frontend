'use client';

import React, { useMemo, useState } from 'react';
import { Brush, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/shared/components/ui/chart';
import { cn } from '@/shared/lib/utils';
import { formatMetricValue } from '../core/compare.vm';
import type { OverlayChartModel } from '../types/compare.types';

const POINT_BUCKETS = [200, 500, 1000] as const;

const SERIES_PALETTE: ReadonlyArray<{
  cssColor: string;
  dotClass: string;
  dashArray?: string;
}> = [
  { cssColor: 'var(--primary)', dotClass: 'bg-primary' },
  { cssColor: 'var(--success)', dotClass: 'bg-success', dashArray: '4 2' },
  { cssColor: 'var(--warning)', dotClass: 'bg-warning', dashArray: '2 2' },
  { cssColor: 'var(--destructive)', dotClass: 'bg-destructive', dashArray: '6 2 2 2' },
  { cssColor: 'var(--foreground)', dotClass: 'bg-foreground', dashArray: '3 3' },
];

interface MultiRunCurveOverlayProps {
  charts: OverlayChartModel[];
  maxPoints?: number;
  onMaxPointsChange?: (next: number) => void;
  onExportFigure?: (metricKey: string) => void;
}

function buildMergedStepRows(
  chart: OverlayChartModel,
): Array<Record<string, number | undefined>> {
  const byStep = new Map<number, Record<string, number | undefined>>();
  for (const runSeries of chart.series) {
    const safeKey = `run_${runSeries.runId}`;
    for (const pt of runSeries.points) {
      let row = byStep.get(pt.step);
      if (!row) {
        row = { step: pt.step };
        byStep.set(pt.step, row);
      }
      row[safeKey] = Number(pt.value.toFixed(6));
    }
  }
  return Array.from(byStep.values()).sort(
    (a, b) => (a.step ?? 0) - (b.step ?? 0),
  );
}

export function MultiRunCurveOverlay({
  charts,
  maxPoints = 500,
  onMaxPointsChange,
  onExportFigure,
}: MultiRunCurveOverlayProps) {
  const [logKeys, setLogKeys] = useState<Record<string, boolean>>({});
  const [zoomEnabled, setZoomEnabled] = useState(false);

  const preparedCharts = useMemo(
    () =>
      charts.map((chart) => {
        const rows = buildMergedStepRows(chart);
        const config: ChartConfig = {};
        let positiveOnly = chart.series.length > 0;

        chart.series.forEach((s, idx) => {
          const style = SERIES_PALETTE[idx % SERIES_PALETTE.length];
          config[`run_${s.runId}`] = {
            label: s.runName,
            color: style.cssColor,
          };
          if (s.points.some((p) => p.value <= 0)) {
            positiveOnly = false;
          }
        });

        return { chart, rows, config, positiveOnly };
      }),
    [charts],
  );

  if (preparedCharts.length === 0) return null;

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap select-none">
        <h2 className="text-13 font-semibold text-foreground tracking-tight">
          Step Curves
        </h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={zoomEnabled}
            onClick={() => setZoomEnabled((v) => !v)}
            className={cn(
              'h-6 rounded-md border px-2 text-11 font-medium cursor-pointer transition-colors',
              zoomEnabled
                ? 'border-primary/40 bg-primary/10 text-primary'
                : 'border-border bg-background text-muted-foreground hover:text-foreground',
            )}
          >
            Brush Zoom
          </button>

          {onMaxPointsChange && (
            <div
              role="group"
              aria-label="Curve resolution"
              className="inline-flex items-center gap-0.5 rounded-md border border-border bg-muted p-0.5"
            >
              {POINT_BUCKETS.map((bucket) => (
                <button
                  key={bucket}
                  type="button"
                  aria-pressed={maxPoints === bucket}
                  onClick={() => onMaxPointsChange(bucket)}
                  className={cn(
                    'h-5 rounded-sm px-2 font-mono tabular-nums text-11 cursor-pointer transition-colors',
                    maxPoints === bucket
                      ? 'bg-background font-medium text-foreground border border-border-subtle'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {bucket}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {preparedCharts.map(({ chart, rows, config, positiveOnly }) => {
          const isLog = Boolean(logKeys[chart.metricKey]) && positiveOnly;

          return (
            <div
              key={chart.metricKey}
              className="rounded-md border border-border bg-background p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-12 font-mono">
                <span className="font-medium text-foreground truncate">
                  {chart.metricKey}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-11 text-muted-foreground tabular-nums">
                    steps {chart.minStep}–{chart.maxStep}
                  </span>
                  {positiveOnly && (
                    <button
                      type="button"
                      aria-pressed={isLog}
                      onClick={() =>
                        setLogKeys((prev) => ({
                          ...prev,
                          [chart.metricKey]: !prev[chart.metricKey],
                        }))
                      }
                      className={cn(
                        'h-5 rounded-xs border px-1.5 font-sans text-10 font-medium cursor-pointer transition-colors',
                        isLog
                          ? 'border-primary/40 bg-primary/10 text-primary'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground',
                      )}
                    >
                      Log
                    </button>
                  )}
                  {onExportFigure && (
                    <button
                      type="button"
                      onClick={() => onExportFigure(chart.metricKey)}
                      className="h-5 rounded-xs border border-border bg-muted/40 px-1.5 font-sans text-10 font-medium text-foreground hover:bg-muted cursor-pointer"
                    >
                      Export PGF/SVG
                    </button>
                  )}
                </div>
              </div>

              <ChartContainer
                config={config}
                className={zoomEnabled && rows.length > 16 ? 'h-40 w-full' : 'h-32 w-full'}
              >
                <LineChart
                  syncId="exp-compare-step"
                  data={rows}
                  margin={{ top: 4, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="2 4"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="step"
                    type="number"
                    domain={['dataMin', 'dataMax']}
                    tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    scale={isLog ? 'log' : 'auto'}
                    domain={['auto', 'auto']}
                    width={46}
                    tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
                    tickFormatter={(v: number) => formatMetricValue(v)}
                    tickLine={false}
                    axisLine={false}
                  />
                  <ChartTooltip
                    cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
                    content={
                      <ChartTooltipContent
                        labelFormatter={(lbl) => `Step ${lbl}`}
                      />
                    }
                  />
                  {chart.series.map((runSeries, idx) => {
                    const style = SERIES_PALETTE[idx % SERIES_PALETTE.length];
                    const dataKey = `run_${runSeries.runId}`;
                    return (
                      <Line
                        key={runSeries.runId}
                        type="monotone"
                        dataKey={dataKey}
                        name={runSeries.runName}
                        stroke={`var(--color-${dataKey})`}
                        strokeWidth={1.6}
                        strokeDasharray={style.dashArray}
                        connectNulls
                        dot={false}
                        activeDot={{ r: 3.5 }}
                        isAnimationActive={false}
                      />
                    );
                  })}
                  {zoomEnabled && rows.length > 16 && (
                    <Brush
                      dataKey="step"
                      height={16}
                      stroke="var(--border)"
                      fill="var(--muted)"
                      travellerWidth={6}
                    />
                  )}
                </LineChart>
              </ChartContainer>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-11 font-mono">
                {chart.series.map((runSeries, idx) => {
                  const style = SERIES_PALETTE[idx % SERIES_PALETTE.length];
                  return (
                    <span key={runSeries.runId} className="inline-flex items-center gap-1.5">
                      <span className={`size-2 rounded-full shrink-0 ${style.dotClass}`} />
                      <span className="text-muted-foreground truncate max-w-[120px]">
                        {runSeries.runName}
                      </span>
                      <span className="text-foreground tabular-nums">
                        {formatMetricValue(runSeries.lastValue)}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
