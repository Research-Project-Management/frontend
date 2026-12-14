'use client';

import React, { useMemo, useState } from 'react';
import { Brush, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { Button } from '@/shared/components/ui/button';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/shared/components/ui/chart';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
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
      row[safeKey] = pt.value;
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
          <Button
            type="button"
            variant="outline"
            size="xs"
            aria-pressed={zoomEnabled}
            onClick={() => setZoomEnabled((v) => !v)}
            className={cn(
              'text-11 cursor-pointer',
              zoomEnabled && 'border-primary/40 bg-primary/10 text-primary',
            )}
          >
            Brush Zoom
          </Button>

          {onMaxPointsChange && (
            <Tabs
              value={String(maxPoints)}
              onValueChange={(val) => onMaxPointsChange(Number(val))}
            >
              <TabsList aria-label="Curve resolution" className="h-6 p-0.5 rounded-md">
                {POINT_BUCKETS.map((bucket) => (
                  <TabsTrigger
                    key={bucket}
                    value={String(bucket)}
                    className="h-5 px-2 font-mono tabular-nums text-11 rounded-sm shadow-none cursor-pointer"
                  >
                    {bucket}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
        </div>
      </div>

      <div className={cn('grid grid-cols-1 gap-3', preparedCharts.length > 1 && 'md:grid-cols-2')}>
        {preparedCharts.map(({ chart, rows, config, positiveOnly }) => {
          const isLog = Boolean(logKeys[chart.metricKey]) && positiveOnly;

          return (
            <div
              key={chart.metricKey}
              className="min-w-0 rounded-md border border-border bg-background p-3 space-y-2"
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
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      aria-pressed={isLog}
                      onClick={() =>
                        setLogKeys((prev) => ({
                          ...prev,
                          [chart.metricKey]: !prev[chart.metricKey],
                        }))
                      }
                      className={cn(
                        'h-5 px-1.5 font-sans text-10 cursor-pointer',
                        isLog && 'border-primary/40 bg-primary/10 text-primary',
                      )}
                    >
                      Log
                    </Button>
                  )}
                  {onExportFigure && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => onExportFigure(chart.metricKey)}
                      className="h-5 px-1.5 font-sans text-10 cursor-pointer"
                    >
                      Export PGF/SVG
                    </Button>
                  )}
                </div>
              </div>

              <ChartContainer
                config={config}
                className={zoomEnabled && rows.length > 16 ? 'h-60 w-full' : 'h-52 w-full'}
              >
                <LineChart
                  syncId="exp-compare-step"
                  data={rows}
                  margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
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
                    domain={isLog ? ['dataMin', 'dataMax'] : ['auto', 'auto']}
                    width={50}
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
                        dot={runSeries.points.length <= 1 ? { r: 3 } : false}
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
