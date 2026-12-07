'use client';

import React from 'react';
import { formatMetricValue } from '../../core/view-models/run.vm';
import type { MetricSeriesSummary } from '../../types/run.types';

interface MetricCurveChartProps {
  series: MetricSeriesSummary;
}

const WIDTH = 280;
const HEIGHT = 92;
const PAD_X = 8;
const PAD_Y = 10;

export const MetricCurveChart = React.memo(function MetricCurveChart({
  series,
}: MetricCurveChartProps) {
  const points = series.points ?? [];
  if (points.length === 0) return null;

  const minStep = points[0]?.step ?? 0;
  const maxStep = points[points.length - 1]?.step ?? 1;
  const stepSpan = Math.max(1, maxStep - minStep);
  const valSpan = series.max - series.min === 0 ? 1 : series.max - series.min;

  const coords = points.map((pt) => {
    const x = PAD_X + ((pt.step - minStep) / stepSpan) * (WIDTH - PAD_X * 2);
    const y =
      HEIGHT - PAD_Y - ((pt.value - series.min) / valSpan) * (HEIGHT - PAD_Y * 2);
    return { x, y, step: pt.step, value: pt.value };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  return (
    <div className="rounded-md border border-border bg-card px-2.5 py-2 text-11 font-mono tabular-nums">
      <div className="mb-1 flex items-center justify-between">
        <span className="font-medium text-foreground">{series.key}</span>
        <span className="text-foreground">{formatMetricValue(series.latest)}</span>
      </div>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Metric curve for ${series.key}`}
        className="h-20 w-full overflow-visible"
      >
        <line
          x1={PAD_X}
          y1={PAD_Y}
          x2={WIDTH - PAD_X}
          y2={PAD_Y}
          className="stroke-border"
          strokeDasharray="2 2"
          strokeWidth={1}
        />
        <line
          x1={PAD_X}
          y1={HEIGHT - PAD_Y}
          x2={WIDTH - PAD_X}
          y2={HEIGHT - PAD_Y}
          className="stroke-border"
          strokeWidth={1}
        />
        {coords.length > 1 && (
          <polyline
            fill="none"
            points={polyline}
            className="stroke-primary"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {coords.length <= 24 ? (
          coords.map((c) => (
            <circle
              key={`${c.step}-${c.value}`}
              cx={c.x}
              cy={c.y}
              r={2}
              className="fill-primary"
            >
              <title>{`step ${c.step}: ${c.value}`}</title>
            </circle>
          ))
        ) : (
          coords[coords.length - 1] && (
            <circle
              cx={coords[coords.length - 1].x}
              cy={coords[coords.length - 1].y}
              r={2.5}
              className="fill-primary"
            >
              <title>{`step ${coords[coords.length - 1].step}: ${coords[coords.length - 1].value}`}</title>
            </circle>
          )
        )}
      </svg>

      <div className="mt-1 flex items-center justify-between text-muted-foreground">
        <span>min {formatMetricValue(series.min)}</span>
        <span>max {formatMetricValue(series.max)}</span>
      </div>
    </div>
  );
});
