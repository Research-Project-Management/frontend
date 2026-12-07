'use client';

import React, { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/shared/components/ui/chart';
import { cn } from '@/shared/lib/utils';
import { formatMetricValue } from '../../core/view-models/run.vm';
import type { MetricSeriesSummary } from '../../types/run.types';

interface MetricCurveChartProps {
  series: MetricSeriesSummary;
}

const EMPTY_POINTS: MetricSeriesSummary['points'] = [];

export const MetricCurveChart = React.memo(function MetricCurveChart({
  series,
}: MetricCurveChartProps) {
  const [logScale, setLogScale] = useState(false);
  const points = series.points ?? EMPTY_POINTS;

  const canUseLog = useMemo(
    () => points.length > 0 && points.every((p) => p.value > 0),
    [points],
  );
  const effectiveLog = logScale && canUseLog;

  const chartConfig = useMemo<ChartConfig>(
    () => ({
      value: {
        label: series.key,
        color: 'var(--primary)',
      },
    }),
    [series.key],
  );

  const chartData = useMemo(
    () =>
      points.map((pt) => ({
        step: pt.step,
        value: Number(pt.value.toFixed(6)),
      })),
    [points],
  );

  if (chartData.length === 0) return null;

  return (
    <div className="rounded-md border border-border bg-card px-2.5 py-2 text-11 font-mono tabular-nums">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="font-medium text-foreground truncate">{series.key}</span>
        <div className="flex items-center gap-2 shrink-0">
          {canUseLog && (
            <button
              type="button"
              onClick={() => setLogScale((v) => !v)}
              aria-pressed={effectiveLog}
              className={cn(
                'h-4 rounded-xs border px-1 font-sans text-10 cursor-pointer transition-colors',
                effectiveLog
                  ? 'border-primary/40 bg-primary/10 text-primary font-medium'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              Log
            </button>
          )}
          <span className="text-foreground">{formatMetricValue(series.latest)}</span>
        </div>
      </div>

      <ChartContainer config={chartConfig} className="h-24 w-full">
        <LineChart
          syncId="exp-inspector-step"
          data={chartData}
          margin={{ top: 4, right: 6, left: -22, bottom: 0 }}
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
            scale={effectiveLog ? 'log' : 'auto'}
            domain={['auto', 'auto']}
            width={44}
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
          <Line
            type="monotone"
            dataKey="value"
            stroke="var(--color-value)"
            strokeWidth={1.5}
            dot={chartData.length <= 20 ? { r: 2, fill: 'var(--color-value)' } : false}
            activeDot={{ r: 3.5 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ChartContainer>

      <div className="mt-1 flex items-center justify-between text-muted-foreground">
        <span>min {formatMetricValue(series.min)}</span>
        <span>max {formatMetricValue(series.max)}</span>
      </div>
    </div>
  );
});
