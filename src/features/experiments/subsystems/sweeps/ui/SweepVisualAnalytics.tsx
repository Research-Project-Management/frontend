'use client';

import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  Scatter,
  XAxis,
  YAxis,
} from 'recharts';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/shared/components/ui/chart';
import type { MetricDirection, SweepTrialRunItem } from '../types/sweep.types';

interface SweepVisualAnalyticsProps {
  runs: SweepTrialRunItem[];
  objectiveKey: string;
  objectiveDirection: MetricDirection;
  paretoIds?: string[];
  onSelectRun?: (runId: string) => void;
}

const CONVERGENCE_CONFIG: ChartConfig = {
  bestEnvelope: { label: 'Running Best', color: 'var(--primary)' },
  trialValue: { label: 'Trial Value', color: 'var(--success)' },
};

export function SweepVisualAnalytics({
  runs,
  objectiveKey,
  objectiveDirection,
  paretoIds = [],
  onSelectRun,
}: SweepVisualAnalyticsProps) {
  const [hoveredRunId, setHoveredRunId] = useState<string | null>(null);
  const [topOnly, setTopOnly] = useState(false);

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

  const convergenceData = useMemo(() => {
    if (validTrials.length === 0) return [];
    const rows: Array<{
      trialIndex: number;
      runId: string;
      runName: string;
      trialValue: number;
      bestEnvelope: number;
    }> = [];
    let curBest = validTrials[0].summaryMetrics![objectiveKey];
    for (let idx = 0; idx < validTrials.length; idx += 1) {
      const trial = validTrials[idx];
      const val = trial.summaryMetrics![objectiveKey];
      if (objectiveDirection === 'minimize' ? val < curBest : val > curBest) {
        curBest = val;
      }
      rows.push({
        trialIndex: idx + 1,
        runId: trial.id,
        runName: trial.name,
        trialValue: Number(val.toFixed(6)),
        bestEnvelope: Number(curBest.toFixed(6)),
      });
    }
    return rows;
  }, [validTrials, objectiveKey, objectiveDirection]);

  if (validTrials.length < 2) {
    return null;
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

  const paretoSet = useMemo(() => new Set(paretoIds), [paretoIds]);
  const latestBest = convergenceData[convergenceData.length - 1]?.bestEnvelope ?? 0;

  const displayedParallelTrials = useMemo(() => {
    if (!topOnly) return validTrials;
    if (paretoSet.size > 0) {
      return validTrials.filter((t) => paretoSet.has(t.id));
    }
    const sorted = [...validTrials].sort((a, b) => {
      const va = a.summaryMetrics?.[objectiveKey] ?? 0;
      const vb = b.summaryMetrics?.[objectiveKey] ?? 0;
      return objectiveDirection === 'minimize' ? va - vb : vb - va;
    });
    return sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.25)));
  }, [topOnly, validTrials, paretoSet, objectiveKey, objectiveDirection]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
      {/* 1. Recharts Optimization Convergence History */}
      <div className="rounded-md border border-border bg-background p-2.5 space-y-1">
        <div className="flex items-center justify-between text-11 text-muted-foreground">
          <span className="font-medium text-foreground">Optimization Convergence</span>
          <span className="font-mono tabular-nums">
            Best: {latestBest.toFixed(4)}
          </span>
        </div>
        <ChartContainer config={CONVERGENCE_CONFIG} className="h-32 w-full">
          <ComposedChart
            data={convergenceData}
            margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
            onClick={(state) => {
              const activeIdx =
                typeof state?.activeTooltipIndex === 'number'
                  ? state.activeTooltipIndex
                  : -1;
              const picked = convergenceData[activeIdx];
              if (picked) onSelectRun?.(picked.runId);
            }}
          >
            <CartesianGrid
              strokeDasharray="2 4"
              stroke="var(--border)"
              vertical={false}
            />
            <XAxis
              dataKey="trialIndex"
              tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              domain={['auto', 'auto']}
              width={44}
              tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
              tickLine={false}
              axisLine={false}
            />
            <ChartTooltip
              cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
              content={
                <ChartTooltipContent
                  labelFormatter={(lbl) => `Trial #${lbl}`}
                />
              }
            />
            <Line
              type="stepAfter"
              dataKey="bestEnvelope"
              name="Running Best"
              stroke="var(--color-bestEnvelope)"
              strokeWidth={1.75}
              dot={false}
              isAnimationActive={false}
            />
            <Scatter
              dataKey="trialValue"
              name={objectiveKey}
              fill="var(--color-trialValue)"
              isAnimationActive={false}
            />
          </ComposedChart>
        </ChartContainer>
      </div>

      {/* 2. Parallel Coordinates Multi-Axis Plot */}
      {axisBounds.length >= 2 && (
        <div className="rounded-md border border-border bg-background p-2.5 space-y-1">
          <div className="flex items-center justify-between text-11 text-muted-foreground">
            <span className="font-medium text-foreground">Parallel Coordinates</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={topOnly}
                onClick={() => setTopOnly((v) => !v)}
                className="h-4 rounded-xs border border-border bg-muted/40 px-1.5 text-10 font-medium text-foreground hover:bg-muted cursor-pointer"
              >
                {topOnly ? 'Top / Pareto only' : 'All trials'}
              </button>
              <span className="font-mono">{displayedParallelTrials.length}/{validTrials.length}</span>
            </div>
          </div>
          <svg
            viewBox="0 0 380 118"
            className="w-full h-32 select-none"
            role="img"
            aria-label="Sweep parallel coordinates plot"
          >
            {displayedParallelTrials.map((trial) => {
              const pts = axisBounds.map((ax, idx) => {
                const raw = ax.isObj
                  ? trial.summaryMetrics?.[ax.key]
                  : (trial.hyperparameters?.[ax.key] as number | undefined);
                const norm =
                  typeof raw === 'number' && ax.max > ax.min
                    ? (raw - ax.min) / (ax.max - ax.min)
                    : 0.5;
                const x = 28 + (idx / Math.max(1, axisBounds.length - 1)) * 324;
                const y = 98 - norm * 72;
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
                >
                  <title>{trial.name}</title>
                </polyline>
              );
            })}

            {axisBounds.map((ax, idx) => {
              const x = 28 + (idx / Math.max(1, axisBounds.length - 1)) * 324;
              return (
                <g key={ax.key}>
                  <line
                    x1={x}
                    y1={22}
                    x2={x}
                    y2={102}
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
