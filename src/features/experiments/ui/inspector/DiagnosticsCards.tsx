'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/shared/components/ui/badge';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/shared/components/ui/chart';
import { cn } from '@/shared/lib/utils';
import type {
  ConfusionMatrixSummary,
  DiagnosticCurvePoint,
  HistogramPayload,
  MediaStepItem,
  RunEvaluationRecord,
} from '../../types/evaluation.types';

export { EvalSamplesCard } from './EvalSamplesCard';

const CURVE_CHART_CONFIG: ChartConfig = {
  y: { label: 'Score', color: 'var(--primary)' },
};

const HIST_CHART_CONFIG: ChartConfig = {
  count: { label: 'Count', color: 'var(--primary)' },
};

function isPlainRec(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function toStringList(val: unknown): string[] {
  return Array.isArray(val) ? val.filter((v): v is string => typeof v === 'string') : [];
}

function toNumberMatrix(val: unknown): number[][] {
  if (!Array.isArray(val)) return [];
  const rows: number[][] = [];
  for (const row of val) {
    if (!Array.isArray(row)) {
      rows.push([]);
      continue;
    }
    rows.push(
      row.map((cell) => (typeof cell === 'number' && Number.isFinite(cell) ? cell : 0)),
    );
  }
  return rows;
}

function parseConfusionSummary(raw: unknown): ConfusionMatrixSummary | null {
  if (!isPlainRec(raw)) return null;
  const accuracy = typeof raw.accuracy === 'number' && Number.isFinite(raw.accuracy) ? raw.accuracy : null;
  const macroF1 = typeof raw.macroF1 === 'number' && Number.isFinite(raw.macroF1) ? raw.macroF1 : null;
  if (accuracy === null || macroF1 === null) return null;
  return {
    labels: toStringList(raw.labels),
    matrix: toNumberMatrix(raw.matrix),
    accuracy,
    macroF1,
    perClass: [],
  };
}

function parseCurvePoints(raw: unknown): DiagnosticCurvePoint[] {
  if (!Array.isArray(raw)) return [];
  const pts: DiagnosticCurvePoint[] = [];
  for (const item of raw) {
    if (!isPlainRec(item)) continue;
    if (typeof item.x === 'number' && Number.isFinite(item.x) && typeof item.y === 'number' && Number.isFinite(item.y)) {
      pts.push({
        x: item.x,
        y: item.y,
        threshold: typeof item.threshold === 'number' ? item.threshold : undefined,
        count: typeof item.count === 'number' ? item.count : undefined,
      });
    }
  }
  return pts;
}

function parseMediaItems(raw: unknown): MediaStepItem[] {
  if (!Array.isArray(raw)) return [];
  const list: MediaStepItem[] = [];
  for (const entry of raw) {
    if (!isPlainRec(entry)) continue;
    list.push({
      artifactId: typeof entry.artifactId === 'string' ? entry.artifactId : undefined,
      url: typeof entry.url === 'string' ? entry.url : undefined,
      dataUri: typeof entry.dataUri === 'string' ? entry.dataUri : undefined,
      mimeType: typeof entry.mimeType === 'string' ? entry.mimeType : '',
      caption: typeof entry.caption === 'string' ? entry.caption : undefined,
      target: typeof entry.target === 'string' ? entry.target : undefined,
      predicted: typeof entry.predicted === 'string' ? entry.predicted : undefined,
      score: typeof entry.score === 'number' ? entry.score : undefined,
    });
  }
  return list;
}

export function ConfusionMatrixCard({ item }: { item: RunEvaluationRecord }) {
  const summary = parseConfusionSummary(item.payload.summary);
  const rawSummary = isPlainRec(item.payload.summary) ? item.payload.summary : null;
  const labels =
    summary && summary.labels.length > 0
      ? summary.labels
      : rawSummary && Array.isArray(rawSummary.labels)
        ? toStringList(rawSummary.labels)
        : toStringList(item.payload.labels);
  const matrix =
    summary && summary.matrix.length > 0
      ? summary.matrix
      : rawSummary && Array.isArray(rawSummary.matrix)
        ? toNumberMatrix(rawSummary.matrix)
        : toNumberMatrix(item.payload.matrix);
  if (labels.length === 0 || matrix.length === 0) return null;

  let maxCell = 1;
  for (const row of matrix) {
    for (const val of row) {
      if (Number.isFinite(val) && val > maxCell) maxCell = val;
    }
  }

  return (
    <div className="rounded-md border border-border bg-card p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2 text-11">
        <span className="font-mono font-medium text-foreground truncate">
          {item.key}
        </span>
        {summary && (
          <span className="font-mono text-muted-foreground tabular-nums shrink-0">
            {`Acc ${(summary.accuracy * 100).toFixed(1)}% · F1 ${summary.macroF1.toFixed(3)}`}
          </span>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-11 font-mono tabular-nums">
          <thead>
            <tr>
              <th className="p-1 text-left text-10 text-muted-foreground font-normal">
                True \ Pred
              </th>
              {labels.map((lbl) => (
                <th key={lbl} className="p-1 text-center font-medium text-foreground">
                  {lbl}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((rowLbl, rIdx) => (
              <tr key={rowLbl}>
                <td className="p-1 font-medium text-foreground">{rowLbl}</td>
                {labels.map((colLbl, cIdx) => {
                  const val = matrix[rIdx]?.[cIdx] ?? 0;
                  const intensity = Math.min(0.32, (val / maxCell) * 0.32);
                  return (
                    <td
                      key={`${rowLbl}:${colLbl}`}
                      style={{
                        backgroundColor: `color-mix(in oklab, var(--primary) ${Math.round(intensity * 100)}%, transparent)`,
                      }}
                      className="p-1.5 text-center border border-border/60 text-foreground"
                    >
                      {Number.isInteger(val) ? val : val.toFixed(2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DiagnosticCurveCard({ item }: { item: RunEvaluationRecord }) {
  const points = parseCurvePoints(item.payload.points);
  if (points.length === 0) return null;
  const auc = typeof item.payload.auc === 'number' && Number.isFinite(item.payload.auc) ? item.payload.auc : null;
  const ece = typeof item.payload.ece === 'number' && Number.isFinite(item.payload.ece) ? item.payload.ece : null;

  return (
    <div className="rounded-md border border-border bg-card p-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-11">
        <span className="font-mono font-medium text-foreground truncate">
          {`${item.key} (${item.kind.replace('_', ' ')})`}
        </span>
        <span className="font-mono text-muted-foreground tabular-nums shrink-0">
          {auc !== null ? `AUC ${auc.toFixed(4)}` : ece !== null ? `ECE ${ece.toFixed(4)}` : ''}
        </span>
      </div>
      <ChartContainer config={CURVE_CHART_CONFIG} className="h-36 w-full">
        <LineChart data={points} margin={{ top: 4, right: 6, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 4" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="x"
            type="number"
            domain={[0, 1]}
            tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            dataKey="y"
            type="number"
            domain={[0, 1]}
            width={40}
            tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
            tickLine={false}
            axisLine={false}
          />
          <ChartTooltip
            cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
            content={<ChartTooltipContent />}
          />
          <Line
            type="monotone"
            dataKey="y"
            stroke="var(--color-y)"
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ChartContainer>
    </div>
  );
}

export function HistogramCard({ item }: { item: RunEvaluationRecord }) {
  const counts = Array.isArray(item.payload.counts)
    ? item.payload.counts.map((v) => Number(v) || 0)
    : [];
  const edges = Array.isArray(item.payload.binEdges)
    ? item.payload.binEdges.map((v) => Number(v) || 0)
    : [];
  if (counts.length === 0) return null;

  const bars = counts.map((cnt, idx) => ({
    bin: edges[idx] !== undefined ? edges[idx].toFixed(2) : String(idx),
    count: cnt || 0,
  }));
  const rawHealth = item.payload.gradientHealth;
  const health: HistogramPayload['gradientHealth'] =
    rawHealth === 'vanishing' || rawHealth === 'exploding' || rawHealth === 'healthy'
      ? rawHealth
      : 'healthy';

  return (
    <div className="rounded-md border border-border bg-card p-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-11">
        <span className="font-mono font-medium text-foreground truncate">
          {item.key}
        </span>
        <Badge
          variant={health === 'healthy' ? 'secondary' : 'outline'}
          className={cn(
            'text-10 shrink-0',
            health !== 'healthy' &&
              'border-destructive/40 bg-destructive/10 text-destructive',
          )}
        >
          {health === 'exploding'
            ? 'Exploding norm'
            : health === 'vanishing'
              ? 'Vanishing norm'
              : 'Healthy'}
        </Badge>
      </div>
      <ChartContainer config={HIST_CHART_CONFIG} className="h-32 w-full">
        <BarChart data={bars} margin={{ top: 4, right: 6, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="2 4" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="bin"
            tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            width={40}
            tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }}
            tickLine={false}
            axisLine={false}
          />
          <ChartTooltip
            cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
            content={<ChartTooltipContent />}
          />
          <Bar
            dataKey="count"
            fill="var(--color-count)"
            radius={[2, 2, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ChartContainer>
    </div>
  );
}

export function MediaStepCard({ item }: { item: RunEvaluationRecord }) {
  const items = parseMediaItems(item.payload.items);
  if (items.length === 0) return null;

  return (
    <div className="rounded-md border border-border bg-card p-2.5 space-y-2">
      <div className="text-11 font-mono font-medium text-foreground truncate">
        {`${item.key} · Step ${item.step}`}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {items.slice(0, 6).map((media, idx) => {
          const src = media.dataUri || media.url;
          const mime = typeof media.mimeType === 'string' ? media.mimeType : '';
          return (
            <div
              key={`${item.id}:${idx}`}
              className="rounded-sm border border-border bg-muted/20 p-1.5 space-y-1 text-11"
            >
              {src && mime.startsWith('image/') && (
                <img
                  src={src}
                  alt={media.caption ?? `Step ${item.step} sample ${idx + 1}`}
                  className="w-full h-24 object-contain rounded-xs bg-background"
                />
              )}
              {src && mime.startsWith('audio/') && (
                <audio controls src={src} className="w-full h-7" />
              )}
              {(media.predicted || media.target || media.caption) && (
                <div className="font-mono text-10 text-muted-foreground truncate">
                  {media.predicted
                    ? `Pred: ${media.predicted}${media.target ? ` / GT: ${media.target}` : ''}`
                    : media.caption}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
