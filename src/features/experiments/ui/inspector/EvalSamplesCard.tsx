'use client';

import React, { useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type {
  EvalSampleRow,
  RunEvaluationRecord,
} from '../../types/evaluation.types';

const VIRTUAL_EVAL_SAMPLE_THRESHOLD = 30;
const EVAL_SAMPLE_ESTIMATE_HEIGHT = 64;

function toSampleText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  return JSON.stringify(value) ?? '';
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeEvalSampleRows(
  payload: Record<string, unknown>,
): EvalSampleRow[] {
  const rawList: unknown[] = Array.isArray(payload.rows)
    ? payload.rows
    : Array.isArray(payload.samples)
      ? payload.samples
      : [];
  const seenIds = new Set<string>();
  const normalized: EvalSampleRow[] = [];

  for (let idx = 0; idx < rawList.length; idx += 1) {
    const raw = rawList[idx];
    if (!isPlainRecord(raw)) continue;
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
      score:
        typeof raw.score === 'number' && Number.isFinite(raw.score)
          ? raw.score
          : undefined,
      loss:
        typeof raw.loss === 'number' && Number.isFinite(raw.loss)
          ? raw.loss
          : undefined,
      correct: typeof raw.correct === 'boolean' ? raw.correct : undefined,
      slice:
        typeof raw.slice === 'string' && raw.slice.trim()
          ? raw.slice.trim()
          : undefined,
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
  const scrollParentRef = useRef<HTMLDivElement | null>(null);

  const visible = onlyErrors ? rows.filter((r) => !isSampleCorrect(r)) : rows;
  const isVirtualized = visible.length >= VIRTUAL_EVAL_SAMPLE_THRESHOLD;

  const rowVirtualizer = useVirtualizer({
    count: isVirtualized ? visible.length : 0,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => EVAL_SAMPLE_ESTIMATE_HEIGHT,
    overscan: 8,
    enabled: isVirtualized,
  });

  if (rows.length === 0) return null;

  const virtualItems = isVirtualized ? rowVirtualizer.getVirtualItems() : [];
  const useVirtualSlice = isVirtualized && virtualItems.length > 0;

  const renderSampleButton = (r: EvalSampleRow) => {
    const ok = isSampleCorrect(r);
    const isOpen = expandedSampleId === r.sampleId;
    return (
      <Button variant="ghost"
        key={r.sampleId}
        type="button"
        aria-expanded={isOpen}
        onClick={() =>
          setExpandedSampleId((prev) =>
            prev === r.sampleId ? null : r.sampleId,
          )
        }
        className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-1 block w-full text-left py-2 px-1 rounded-sm hover:bg-muted/50 space-y-1 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <div className="flex items-center justify-between gap-1 font-mono text-10">
          <span className="text-muted-foreground truncate">
            {r.sampleId}
            {r.slice ? ` · [${r.slice}]` : ''}
          </span>
          <span
            className={cn(
              'shrink-0',
              ok ? 'text-success' : 'text-destructive',
            )}
          >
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
      </Button>
    );
  };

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
            onlyErrors &&
              'border-foreground/30 bg-muted text-foreground font-medium',
          )}
        >
          Errors only
        </Button>
      </div>

      <div ref={scrollParentRef} className="max-h-80 overflow-y-auto text-11">
        {!useVirtualSlice ? (
          <div className="divide-y divide-border/60">
            {(isVirtualized
              ? visible.slice(0, VIRTUAL_EVAL_SAMPLE_THRESHOLD)
              : visible
            ).map((r) => renderSampleButton(r))}
          </div>
        ) : (
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualItems.map((vRow) => {
              const r = visible[vRow.index];
              if (!r) return null;
              return (
                <div
                  key={r.sampleId}
                  data-index={vRow.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${vRow.start}px)`,
                  }}
                  className="border-b border-border/60 last:border-b-0"
                >
                  {renderSampleButton(r)}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
