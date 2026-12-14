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
import { Button } from '@/shared/components/ui/button';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/shared/components/ui/chart';
import { formatMetricValue } from '../core/sweep.vm';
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

function formatCompactMetric(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs > 0 && abs < 1e-3) {
    return value.toExponential(1);
  }
  return formatMetricValue(value);
}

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
      [...runs]
        .filter((r) => {
          const v = r.summaryMetrics?.[objectiveKey];
          return typeof v === 'number' && Number.isFinite(v);
        })
        .sort(
          (a, b) =>
            new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime(),
        ),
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
        trialValue: val,
        bestEnvelope: curBest,
      });
    }
    return rows;
  }, [validTrials, objectiveKey, objectiveDirection]);

  const paretoSet = useMemo(() => new Set(paretoIds), [paretoIds]);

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

  if (validTrials.length < 2) {
    return (
      <div className="rounded-md border border-dashed border-border bg-card/60 px-4 py-5 text-center text-12 text-muted-foreground">
        Record at least 2 trials with <code className="font-mono text-11">{objectiveKey}</code> to render convergence and parallel coordinate charts.
      </div>
    );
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

  const latestBest = convergenceData[convergenceData.length - 1]?.bestEnvelope ?? 0;

  return (
    <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
      {/* 1. Optimization Convergence History */}
      <div className="min-w-0 rounded-md border border-border bg-card p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2 text-12">
          <span className="font-medium text-foreground">Optimization Convergence</span>
          <span className="font-mono text-11 text-muted-foreground tabular-nums">
            Best:{' '}
            <span className="text-foreground font-medium">
              {formatCompactMetric(latestBest)}
            </span>
          </span>
        </div>
        <ChartContainer config={CONVERGENCE_CONFIG} className="h-56 w-full">
          <ComposedChart
            data={convergenceData}
            margin={{ top: 8, right: 10, left: 0, bottom: 2 }}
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
              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              domain={['auto', 'auto']}
              width={52}
              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
              tickFormatter={(v: number) => formatCompactMetric(v)}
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
        <div className="min-w-0 rounded-md border border-border bg-card p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-12">
            <span className="font-medium text-foreground">Parallel Coordinates</span>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="xs"
                aria-pressed={topOnly}
                onClick={() => setTopOnly((v) => !v)}
                className="text-11 cursor-pointer"
              >
                {topOnly ? 'Top / Pareto only' : 'All trials'}
              </Button>
              <span className="font-mono text-11 text-muted-foreground tabular-nums">
                {displayedParallelTrials.length}/{validTrials.length}
              </span>
            </div>
          </div>

          <svg
            viewBox="0 0 560 208"
            className="w-full h-56 select-none"
            role="img"
            aria-label="Sweep parallel coordinates plot"
          >
            {displayedParallelTrials.map((trial) => {
              const commands: string[] = [];
              let startedSegment = false;
              axisBounds.forEach((ax, idx) => {
                const raw = ax.isObj
                  ? trial.summaryMetrics?.[ax.key]
                  : trial.hyperparameters?.[ax.key];
                if (typeof raw !== 'number' || !Number.isFinite(raw)) {
                  startedSegment = false;
                  return;
                }
                const span = ax.max - ax.min;
                const flip = ax.isObj && objectiveDirection === 'minimize';
                const norm =
                  span > 0
                    ? flip
                      ? (ax.max - raw) / span
                      : (raw - ax.min) / span
                    : 0.5;
                const x = 42 + (idx / Math.max(1, axisBounds.length - 1)) * 476;
                const y = 176 - norm * 136;
                commands.push(`${startedSegment ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)}`);
                startedSegment = true;
              });
              if (commands.length === 0) return null;
              const active = hoveredRunId === trial.id;
              return (
                <path
                  key={trial.id}
                  fill="none"
                  d={commands.join(' ')}
                  strokeWidth={active ? '2.4' : '1.35'}
                  onMouseEnter={() => setHoveredRunId(trial.id)}
                  onMouseLeave={() => setHoveredRunId(null)}
                  onClick={() => onSelectRun?.(trial.id)}
                  className={
                    active
                      ? 'stroke-primary cursor-pointer'
                      : paretoSet.has(trial.id)
                        ? 'stroke-success/80 cursor-pointer'
                        : 'stroke-muted-foreground/45 hover:stroke-primary cursor-pointer'
                  }
                >
                  <title>{trial.name}</title>
                </path>
              );
            })}

            {axisBounds.map((ax, idx) => {
              const x = 42 + (idx / Math.max(1, axisBounds.length - 1)) * 476;
              const isFirst = idx === 0;
              const isLast = idx === axisBounds.length - 1;
              const labelX = isFirst ? Math.max(8, x - 20) : isLast ? Math.min(552, x + 20) : x;
              const anchor = isFirst ? 'start' : isLast ? 'end' : 'middle';
              const invertObj = ax.isObj && objectiveDirection === 'minimize';
              const topBound = invertObj ? ax.min : ax.max;
              const bottomBound = invertObj ? ax.max : ax.min;
              return (
                <g key={ax.key}>
                  <line
                    x1={x}
                    y1={36}
                    x2={x}
                    y2={180}
                    className="stroke-border"
                    strokeWidth="1"
                  />
                  <text
                    x={labelX}
                    y={18}
                    textAnchor={anchor}
                    className={
                      ax.isObj
                        ? 'fill-primary font-mono text-[11px] font-semibold'
                        : 'fill-foreground font-mono text-[11px] font-medium'
                    }
                  >
                    {ax.key.length > 16 ? `${ax.key.slice(0, 15)}…` : ax.key}
                  </text>
                  <text
                    x={x}
                    y={31}
                    textAnchor="middle"
                    className="fill-muted-foreground font-mono text-[10px]"
                  >
                    {formatCompactMetric(topBound)}
                  </text>
                  <text
                    x={x}
                    y={196}
                    textAnchor="middle"
                    className="fill-muted-foreground font-mono text-[10px]"
                  >
                    {formatCompactMetric(bottomBound)}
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
