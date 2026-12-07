'use client';

import React, { useMemo, useState } from 'react';
import type { MetricDirection, SweepTrialRunItem } from '../types/sweep.types';

interface SweepVisualAnalyticsProps {
  runs: SweepTrialRunItem[];
  objectiveKey: string;
  objectiveDirection: MetricDirection;
  paretoIds?: string[];
  onSelectRun?: (runId: string) => void;
}

export function SweepVisualAnalytics({
  runs,
  objectiveKey,
  objectiveDirection,
  paretoIds = [],
  onSelectRun,
}: SweepVisualAnalyticsProps) {
  const [hoveredRunId, setHoveredRunId] = useState<string | null>(null);

  const validTrials = useMemo(
    () =>
      runs.filter((r) => {
        const v = r.summaryMetrics?.[objectiveKey];
        return typeof v === 'number' && Number.isFinite(v);
      }),
    [runs, objectiveKey],
  );

  const numericParamKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const r of validTrials) {
      for (const [k, v] of Object.entries(r.hyperparameters ?? {})) {
        if (typeof v === 'number' && Number.isFinite(v)) keys.add(k);
      }
    }
    return Array.from(keys).slice(0, 5);
  }, [validTrials]);

  if (validTrials.length < 2) {
    return null;
  }

  const objVals = validTrials.map((r) => r.summaryMetrics![objectiveKey]);
  const minObj = Math.min(...objVals);
  const maxObj = Math.max(...objVals);
  const spanObj = Math.max(1e-9, maxObj - minObj);

  // Build running best envelope
  const runningBest: number[] = [];
  let curBest = objVals[0];
  for (const v of objVals) {
    if (objectiveDirection === 'minimize' ? v < curBest : v > curBest) {
      curBest = v;
    }
    runningBest.push(curBest);
  }

  const axes = [...numericParamKeys, objectiveKey];
  const axisBounds = axes.map((key, idx) => {
    const isObj = idx === axes.length - 1;
    const vals = validTrials
      .map((r) => (isObj ? r.summaryMetrics?.[key] : (r.hyperparameters?.[key] as number)))
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    return {
      key,
      isObj,
      min: vals.length > 0 ? Math.min(...vals) : 0,
      max: vals.length > 0 ? Math.max(...vals) : 1,
    };
  });

  const paretoSet = new Set(paretoIds);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
      {/* 1. Optimization Convergence History */}
      <div className="rounded-md border border-border bg-background p-2.5 space-y-1">
        <div className="flex items-center justify-between text-11 text-muted-foreground">
          <span className="font-medium text-foreground">Optimization Convergence</span>
          <span className="font-mono tabular-nums">
            Best: {runningBest[runningBest.length - 1].toFixed(4)}
          </span>
        </div>
        <svg
          viewBox="0 0 360 110"
          className="w-full h-28 select-none"
          role="img"
          aria-label="Sweep convergence history"
        >
          {/* Running best step curve */}
          <polyline
            fill="none"
            className="stroke-primary"
            strokeWidth="1.75"
            points={runningBest
              .map((val, i) => {
                const x = 18 + (i / Math.max(1, validTrials.length - 1)) * 324;
                const y = 94 - ((val - minObj) / spanObj) * 76;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ')}
          />
          {validTrials.map((trial, i) => {
            const val = trial.summaryMetrics![objectiveKey];
            const x = 18 + (i / Math.max(1, validTrials.length - 1)) * 324;
            const y = 94 - ((val - minObj) / spanObj) * 76;
            const isPareto = paretoSet.has(trial.id);
            return (
              <circle
                key={trial.id}
                cx={x}
                cy={y}
                r={hoveredRunId === trial.id ? 4.5 : isPareto ? 3.5 : 2.5}
                onMouseEnter={() => setHoveredRunId(trial.id)}
                onMouseLeave={() => setHoveredRunId(null)}
                onClick={() => onSelectRun?.(trial.id)}
                className={
                  isPareto
                    ? 'fill-success stroke-background cursor-pointer'
                    : 'fill-primary/70 cursor-pointer'
                }
              >
                <title>{`${trial.name}: ${objectiveKey}=${val}`}</title>
              </circle>
            );
          })}
        </svg>
      </div>

      {/* 2. Parallel Coordinates Plot */}
      {axisBounds.length >= 2 && (
        <div className="rounded-md border border-border bg-background p-2.5 space-y-1">
          <div className="flex items-center justify-between text-11 text-muted-foreground">
            <span className="font-medium text-foreground">Parallel Coordinates</span>
            <span className="font-mono">{validTrials.length} completed trials</span>
          </div>
          <svg
            viewBox="0 0 380 110"
            className="w-full h-28 select-none"
            role="img"
            aria-label="Sweep parallel coordinates plot"
          >
            {validTrials.map((trial) => {
              const pts = axisBounds.map((ax, idx) => {
                const raw = ax.isObj
                  ? trial.summaryMetrics?.[ax.key]
                  : (trial.hyperparameters?.[ax.key] as number | undefined);
                const norm =
                  typeof raw === 'number' && ax.max > ax.min
                    ? (raw - ax.min) / (ax.max - ax.min)
                    : 0.5;
                const x = 28 + (idx / Math.max(1, axisBounds.length - 1)) * 324;
                const y = 92 - norm * 68;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              });
              const active = hoveredRunId === trial.id;
              return (
                <polyline
                  key={trial.id}
                  fill="none"
                  points={pts.join(' ')}
                  strokeWidth={active ? '2.2' : '1.2'}
                  onMouseEnter={() => setHoveredRunId(trial.id)}
                  onMouseLeave={() => setHoveredRunId(null)}
                  onClick={() => onSelectRun?.(trial.id)}
                  className={
                    active
                      ? 'stroke-primary cursor-pointer'
                      : paretoSet.has(trial.id)
                        ? 'stroke-success/75 cursor-pointer'
                        : 'stroke-muted-foreground/45 hover:stroke-primary cursor-pointer'
                  }
                />
              );
            })}

            {axisBounds.map((ax, idx) => {
              const x = 28 + (idx / Math.max(1, axisBounds.length - 1)) * 324;
              return (
                <g key={ax.key}>
                  <line
                    x1={x}
                    y1={20}
                    x2={x}
                    y2={94}
                    className="stroke-border"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y={13}
                    textAnchor="middle"
                    className={
                      ax.isObj
                        ? 'fill-primary font-mono text-[9px] font-semibold'
                        : 'fill-muted-foreground font-mono text-[9px]'
                    }
                  >
                    {ax.key.length > 10 ? `${ax.key.slice(0, 9)}…` : ax.key}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
