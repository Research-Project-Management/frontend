'use client';

import React from 'react';
import { formatMetricValue } from '../core/compare.vm';
import type { OverlayChartModel } from '../types/compare.types';

const SERIES_STYLES: ReadonlyArray<{
  strokeClass: string;
  dotClass: string;
  dashArray?: string;
}> = [
  { strokeClass: 'text-primary', dotClass: 'bg-primary' },
  { strokeClass: 'text-success', dotClass: 'bg-success', dashArray: '4 2' },
  { strokeClass: 'text-warning', dotClass: 'bg-warning', dashArray: '2 2' },
  { strokeClass: 'text-destructive', dotClass: 'bg-destructive', dashArray: '6 2 2 2' },
  { strokeClass: 'text-foreground', dotClass: 'bg-foreground', dashArray: '3 3' },
];

interface MultiRunCurveOverlayProps {
  charts: OverlayChartModel[];
}

export function MultiRunCurveOverlay({ charts }: MultiRunCurveOverlayProps) {
  if (charts.length === 0) return null;

  const width = 360;
  const height = 104;
  const padX = 8;
  const padY = 10;

  return (
    <section className="space-y-2">
      <h2 className="text-13 font-semibold text-foreground tracking-tight select-none">
        Step Convergence Overlay
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {charts.map((chart) => {
          const stepSpan = Math.max(1, chart.maxStep - chart.minStep);
          const valSpan = chart.maxVal - chart.minVal;

          return (
            <div
              key={chart.metricKey}
              className="rounded-md border border-border bg-background p-3 space-y-2"
            >
              <div className="flex items-center justify-between text-12 font-mono">
                <span className="font-medium text-foreground">{chart.metricKey}</span>
                <span className="text-11 text-muted-foreground tabular-nums">
                  steps {chart.minStep}–{chart.maxStep} · [{formatMetricValue(chart.minVal)},{' '}
                  {formatMetricValue(chart.maxVal)}]
                </span>
              </div>

              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-24 overflow-visible"
                role="img"
                aria-label={`Multi-run convergence overlay for ${chart.metricKey}`}
              >
                <line
                  x1={padX}
                  y1={height - padY}
                  x2={width - padX}
                  y2={height - padY}
                  stroke="currentColor"
                  strokeOpacity={0.12}
                  strokeWidth={1}
                />
                {chart.series.map((runSeries, idx) => {
                  const style = SERIES_STYLES[idx % SERIES_STYLES.length];
                  const coords = runSeries.points.map((pt) => {
                    const x =
                      chart.maxStep === chart.minStep
                        ? width / 2
                        : padX + ((pt.step - chart.minStep) / stepSpan) * (width - padX * 2);
                    const y =
                      valSpan === 0
                        ? height / 2
                        : height -
                          padY -
                          ((pt.value - chart.minVal) / valSpan) * (height - padY * 2);
                    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
                  });

                  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
                  const last = coords[coords.length - 1];

                  return (
                    <g key={runSeries.runId} className={style.strokeClass}>
                      {coords.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.5}
                          strokeDasharray={style.dashArray}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={polyline}
                        />
                      )}
                      {last && <circle cx={last.x} cy={last.y} r={2.5} fill="currentColor" />}
                    </g>
                  );
                })}
              </svg>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-11 font-mono">
                {chart.series.map((runSeries, idx) => {
                  const style = SERIES_STYLES[idx % SERIES_STYLES.length];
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
