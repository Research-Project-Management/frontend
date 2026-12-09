'use client';

import React, { useState } from 'react';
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
import { Button } from '@/shared/components/ui/button';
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
  EvalSampleRow,
  HistogramPayload,
  MediaStepItem,
  RunEvaluationRecord,
} from '../../types/evaluation.types';

const CURVE_CHART_CONFIG: ChartConfig = {
  y: { label: 'Score', color: 'var(--primary)' },
};

const HIST_CHART_CONFIG: ChartConfig = {
  count: { label: 'Count', color: 'var(--primary)' },
};

export function ConfusionMatrixCard({ item }: { item: RunEvaluationRecord }) {
  const summary = item.payload.summary as ConfusionMatrixSummary | undefined;
  const labels = summary?.labels ?? (item.payload.labels as string[] | undefined) ?? [];
  const matrix = summary?.matrix ?? (item.payload.matrix as number[][] | undefined) ?? [];
  if (labels.length === 0 || matrix.length === 0) return null;

  const maxCell = Math.max(
    1,
    ...matrix.flatMap((row) => row.map((v) => Number(v) || 0)),
  );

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
                  const val = Number(matrix[rIdx]?.[cIdx] ?? 0);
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
  const points = (item.payload.points as DiagnosticCurvePoint[] | undefined) ?? [];
  if (points.length === 0) return null;
  const auc = typeof item.payload.auc === 'number' ? item.payload.auc : null;
  const ece = typeof item.payload.ece === 'number' ? item.payload.ece : null;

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
    bin: edges[idx] !== undefined ? Number(edges[idx]).toFixed(2) : String(idx),
    count: Number(cnt) || 0,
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
  const items = (item.payload.items as MediaStepItem[] | undefined) ?? [];
  if (items.length === 0) return null;

  return (
    <div className="rounded-md border border-border bg-card p-2.5 space-y-2">
      <div className="text-11 font-mono font-medium text-foreground truncate">
        {`${item.key} · Step ${item.step}`}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {items.slice(0, 6).map((media, idx) => {
          const src = media.dataUri || media.url;
          return (
            <div
              key={`${item.id}:${idx}`}
              className="rounded-sm border border-border bg-muted/20 p-1.5 space-y-1 text-11"
            >
              {src && media.mimeType.startsWith('image/') && (
                <img
                  src={src}
                  alt={media.caption ?? `Step ${item.step} sample ${idx + 1}`}
                  className="w-full h-24 object-contain rounded-xs bg-background"
                />
              )}
              {src && media.mimeType.startsWith('audio/') && (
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

function toSampleText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

function normalizeEvalSampleRows(payload: Record<string, unknown>): EvalSampleRow[] {
  const rawList = Array.isArray(payload.rows)
    ? payload.rows
    : Array.isArray(payload.samples)
      ? payload.samples
      : [];
  const seenIds = new Set<string>();
  const normalized: EvalSampleRow[] = [];

  for (let idx = 0; idx < rawList.length; idx += 1) {
    const entry = rawList[idx];
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    const rawId = raw.sampleId ?? raw.id ?? raw.sample_id ?? raw.sampleKey;
    const fallbackId = `sample_${idx + 1}`;
    const baseId =
      typeof rawId === 'string' || typeof rawId === 'number'
        ? String(rawId).trim() || fallbackId
        : fallbackId;
    let sampleId = baseId;
    if (seenIds.has(sampleId)) {
      sampleId = `${baseId}#${idx + 1}`;
      while (seenIds.has(sampleId)) {
        sampleId = `${sampleId}_`;
      }
    }
    seenIds.add(sampleId);

    normalized.push({
      sampleId,
      input: toSampleText(raw.input ?? raw.prompt ?? raw.question),
      target: toSampleText(raw.target ?? raw.groundTruth ?? raw.expected),
      prediction: toSampleText(raw.prediction ?? raw.output ?? raw.predicted),
      score: typeof raw.score === 'number' && Number.isFinite(raw.score) ? raw.score : undefined,
      loss: typeof raw.loss === 'number' && Number.isFinite(raw.loss) ? raw.loss : undefined,
      correct: typeof raw.correct === 'boolean' ? raw.correct : undefined,
      slice: typeof raw.slice === 'string' && raw.slice.trim() ? raw.slice.trim() : undefined,
    });
  }

  return normalized;
}

function isSampleCorrect(row: EvalSampleRow): boolean {
  return typeof row.correct === 'boolean'
    ? row.correct
    : row.prediction.trim() === row.target.trim();
}

export function EvalSamplesCard({ item }: { item: RunEvaluationRecord }) {
  const rows = normalizeEvalSampleRows(item.payload);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [expandedSampleId, setExpandedSampleId] = useState<string | null>(null);
  if (rows.length === 0) return null;

  const visible = onlyErrors ? rows.filter((r) => !isSampleCorrect(r)) : rows;

  return (
    <div className="rounded-md border border-border bg-card p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2 text-11">
        <span className="font-mono font-medium text-foreground truncate">
          {`${item.key} (${rows.length} samples)`}
        </span>
        <Button
          type="button"
          variant="outline"
          size="xs"
          aria-pressed={onlyErrors}
          onClick={() => setOnlyErrors((v) => !v)}
          className={cn(
            'h-5 px-1.5 text-10 cursor-pointer shrink-0',
            onlyErrors && 'border-foreground/30 bg-muted text-foreground font-medium',
          )}
        >
          Errors only
        </Button>
      </div>

      <div className="max-h-80 overflow-y-auto divide-y divide-border/60 text-11">
        {visible.slice(0, 30).map((r) => {
          const ok = isSampleCorrect(r);
          const isOpen = expandedSampleId === r.sampleId;
          return (
            <button
              key={r.sampleId}
              type="button"
              aria-expanded={isOpen}
              onClick={() =>
                setExpandedSampleId((prev) => (prev === r.sampleId ? null : r.sampleId))
              }
              className="block w-full text-left py-2 px-1 rounded-sm hover:bg-muted/50 space-y-1 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <div className="flex items-center justify-between gap-1 font-mono text-10">
                <span className="text-muted-foreground truncate">
                  {r.sampleId}
                  {r.slice ? ` · [${r.slice}]` : ''}
                </span>
                <span className={cn('shrink-0', ok ? 'text-success' : 'text-destructive')}>
                  {ok ? 'Match' : 'Mismatch'}
                </span>
              </div>
              <div
                className={cn(
                  'text-foreground',
                  isOpen ? 'whitespace-pre-wrap break-words' : 'truncate',
                )}
              >
                {r.input}
              </div>
              {isOpen ? (
                <div className="space-y-1 pt-0.5 font-mono text-10">
                  <div className="rounded-xs bg-muted/40 px-1.5 py-1 text-foreground whitespace-pre-wrap break-words">
                    <span className="text-muted-foreground">GT: </span>
                    {r.target}
                  </div>
                  <div className="rounded-xs bg-muted/40 px-1.5 py-1 text-foreground whitespace-pre-wrap break-words">
                    <span className="text-muted-foreground">Pred: </span>
                    {r.prediction}
                  </div>
                </div>
              ) : (
                <div className="font-mono text-10 text-muted-foreground truncate">
                  {`GT: ${r.target} · Pred: ${r.prediction}`}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
