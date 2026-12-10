'use client';

import React, { useMemo, useRef, useState } from 'react';
import { MinusCircle } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import {
  buildMetricSeriesViewModel,
  formatMetricValue,
  formatShortDate,
} from '../../core/view-models/run.vm';
import type { MetricMap } from '../../types/common.types';
import type { MetricPointItem } from '../../types/run.types';
import { MetricCurveChart } from './MetricCurveChart';

interface MetricsSectionProps {
  summaryMetrics: MetricMap;
  editedMetricKeys?: Record<string, string>;
  metricPoints: MetricPointItem[];
  isLoadingSeries: boolean;
  editable?: boolean;
  isAdding?: boolean;
  onAddingChange?: (open: boolean) => void;
  onSaveSummaryMetrics?: (metrics: Record<string, number>) => void;
}

function buildNextMetrics(
  current: MetricMap,
  mutator: (draft: Record<string, number>) => void,
): Record<string, number> {
  const draft: Record<string, number> = {};
  for (const [k, v] of Object.entries(current ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      draft[k] = v;
    }
  }
  mutator(draft);
  return draft;
}

interface MetricRowProps {
  metricKey: string;
  value: number;
  editedAt?: string;
  editable: boolean;
  onRenameKey: (oldKey: string, newKey: string) => void;
  onCommitValue: (key: string, nextValue: number) => void;
  onRemove: (key: string) => void;
}

function MetricRow({
  metricKey,
  value,
  editedAt,
  editable,
  onRenameKey,
  onCommitValue,
  onRemove,
}: MetricRowProps) {
  const formatted = formatMetricValue(value);
  const rawString = String(value);

  const [isEditingKey, setIsEditingKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState(metricKey);
  const [prevKey, setPrevKey] = useState(metricKey);
  const skipKeyBlurRef = useRef(false);

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(rawString);
  const [prevValue, setPrevValue] = useState(rawString);
  const skipBlurRef = useRef(false);

  if (prevKey !== metricKey) {
    setPrevKey(metricKey);
    setKeyDraft(metricKey);
  }

  if (prevValue !== rawString) {
    setPrevValue(rawString);
    setDraft(rawString);
  }

  const commitKey = () => {
    if (skipKeyBlurRef.current) {
      skipKeyBlurRef.current = false;
      return;
    }
    setIsEditingKey(false);
    const trimmed = keyDraft.trim();
    if (trimmed && trimmed !== metricKey) {
      onRenameKey(metricKey, trimmed);
    } else {
      setKeyDraft(metricKey);
    }
  };

  const commit = () => {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    setIsEditing(false);
    const trimmed = draft.trim();
    const parsed = Number(trimmed);
    if (trimmed !== '' && Number.isFinite(parsed) && parsed !== value) {
      onCommitValue(metricKey, parsed);
    } else {
      setDraft(rawString);
    }
  };

  return (
    <div
      className={cn(
        'group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1.5 min-h-[26px] py-0.5 text-12 transition-colors',
        (isEditing || isEditingKey) && editable ? 'bg-muted/60' : 'hover:bg-muted/40',
      )}
    >
      {isEditingKey && editable ? (
        <input
          autoFocus
          type="text"
          value={keyDraft}
          aria-label={`Edit metric name ${metricKey}`}
          onChange={(e) => setKeyDraft(e.target.value)}
          onBlur={commitKey}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitKey();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              skipKeyBlurRef.current = true;
              setKeyDraft(metricKey);
              setIsEditingKey(false);
            }
          }}
          className="w-full min-w-0 bg-transparent font-sans text-12 text-foreground px-0 py-0.5 border-none outline-none ring-0 leading-snug"
        />
      ) : (
        <span
          title={metricKey}
          onClick={() => {
            if (editable) {
              setKeyDraft(metricKey);
              setIsEditingKey(true);
            }
          }}
          className={cn(
            'font-sans truncate text-muted-foreground',
            editable
              ? 'cursor-text hover:text-foreground hover:bg-muted/60 rounded px-1 -mx-1 py-0.5 transition-colors'
              : 'cursor-default',
          )}
        >
          {metricKey}
        </span>
      )}

      <div className="inline-flex items-center gap-1.5 min-w-0 justify-end">
        {editedAt && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge
                variant="outline"
                className="h-4 px-1 font-sans text-10 font-normal text-muted-foreground cursor-default shrink-0"
              >
                edited manually
              </Badge>
            </TooltipTrigger>
            <TooltipContent>
              {`Edited manually on ${formatShortDate(editedAt)}`}
            </TooltipContent>
          </Tooltip>
        )}

        {isEditing && editable ? (
          <input
            autoFocus
            type="text"
            inputMode="decimal"
            value={draft}
            aria-label={`Edit metric ${metricKey}`}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                skipBlurRef.current = true;
                setDraft(rawString);
                setIsEditing(false);
              }
            }}
            className="w-24 bg-transparent font-mono tabular-nums font-medium text-12 text-foreground text-right px-0 py-0.5 border-none outline-none ring-0 leading-snug"
          />
        ) : (
          <span
            title={rawString}
            onClick={() => {
              if (editable) {
                setDraft(rawString);
                setIsEditing(true);
              }
            }}
            className={cn(
              'font-mono tabular-nums font-medium text-foreground',
              editable
                ? 'cursor-text hover:bg-muted/60 rounded px-1 -mx-1 py-0.5 transition-colors'
                : 'cursor-default',
            )}
          >
            {formatted}
          </span>
        )}

        {editable && (
          <button
            type="button"
            tabIndex={isEditing || isEditingKey ? -1 : 0}
            aria-hidden={isEditing || isEditingKey}
            aria-label={`Remove metric ${metricKey}`}
            onClick={() => onRemove(metricKey)}
            className={cn(
              'size-5 shrink-0 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted transition-opacity cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
              isEditing || isEditingKey
                ? 'invisible pointer-events-none'
                : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
            )}
          >
            <MinusCircle className="size-3.5 shrink-0" strokeWidth={1.5} />
          </button>
        )}
      </div>
    </div>
  );
}

export function MetricsSection({
  summaryMetrics,
  editedMetricKeys = {},
  metricPoints,
  isLoadingSeries,
  editable = false,
  isAdding: controlledAdding,
  onAddingChange,
  onSaveSummaryMetrics,
}: MetricsSectionProps) {
  const summaryEntries = useMemo(
    () => Object.entries(summaryMetrics ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    [summaryMetrics],
  );
  const seriesList = useMemo(
    () => buildMetricSeriesViewModel(metricPoints),
    [metricPoints],
  );

  const [internalAdding, setInternalAdding] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const skipBlurRef = useRef(false);

  const canEditSummary = Boolean(editable && onSaveSummaryMetrics);
  const isAdding = Boolean(canEditSummary && (controlledAdding ?? internalAdding));

  const setAdding = (next: boolean) => {
    setInternalAdding(next);
    onAddingChange?.(next);
  };

  const handleRenameKey = (oldKey: string, newKeyName: string) => {
    if (!onSaveSummaryMetrics || !newKeyName || newKeyName === oldKey) return;
    onSaveSummaryMetrics(
      buildNextMetrics(summaryMetrics, (draft) => {
        const existingVal = draft[oldKey];
        delete draft[oldKey];
        if (existingVal !== undefined) {
          draft[newKeyName] = existingVal;
        }
      }),
    );
  };

  const handleCommitValue = (key: string, nextValue: number) => {
    if (!onSaveSummaryMetrics) return;
    onSaveSummaryMetrics(
      buildNextMetrics(summaryMetrics, (draft) => {
        draft[key] = nextValue;
      }),
    );
  };

  const handleRemove = (key: string) => {
    if (!onSaveSummaryMetrics) return;
    onSaveSummaryMetrics(
      buildNextMetrics(summaryMetrics, (draft) => {
        delete draft[key];
      }),
    );
  };

  const commitNew = () => {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    const cleanKey = newKey.trim();
    const trimmedVal = newValue.trim();
    const parsedVal = Number(trimmedVal);
    if (cleanKey && trimmedVal !== '' && Number.isFinite(parsedVal) && onSaveSummaryMetrics) {
      onSaveSummaryMetrics(
        buildNextMetrics(summaryMetrics, (draft) => {
          draft[cleanKey] = parsedVal;
        }),
      );
    }
    setNewKey('');
    setNewValue('');
    setAdding(false);
  };

  const cancelNew = () => {
    skipBlurRef.current = true;
    setNewKey('');
    setNewValue('');
    setAdding(false);
  };

  return (
    <div className="space-y-2">
      {summaryEntries.length === 0 && !isAdding ? (
        <p className="px-1.5 text-12 text-muted-foreground">No metrics recorded.</p>
      ) : (
        <div className="space-y-0.5">
          {summaryEntries.map(([key, val]) => (
            <MetricRow
              key={key}
              metricKey={key}
              value={val}
              editedAt={editedMetricKeys[key]}
              editable={canEditSummary}
              onRenameKey={handleRenameKey}
              onCommitValue={handleCommitValue}
              onRemove={handleRemove}
            />
          ))}
        </div>
      )}

      {isAdding && (
        <div
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              commitNew();
            }
          }}
          className="flex items-center gap-1.5 px-1.5 min-h-[26px] py-0.5 rounded-md bg-muted/60"
        >
          <input
            autoFocus
            type="text"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitNew();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelNew();
              }
            }}
            placeholder="Metric"
            aria-label="New metric name"
            className="flex-1 min-w-0 bg-transparent text-12 text-foreground placeholder:text-muted-foreground px-1 py-0.5 border-none outline-none ring-0 leading-snug font-sans"
          />
          <input
            type="text"
            inputMode="decimal"
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitNew();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelNew();
              }
            }}
            placeholder="0.00"
            aria-label="New metric value"
            className="w-24 bg-transparent font-mono tabular-nums text-12 text-foreground placeholder:font-sans placeholder:text-muted-foreground px-1 py-0.5 border-none outline-none ring-0 text-right leading-snug"
          />
          <button
            type="button"
            aria-label="Cancel adding metric"
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            onClick={cancelNew}
            className="size-5 shrink-0 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <MinusCircle className="size-3.5 shrink-0" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {isLoadingSeries ? (
        <div className="space-y-1.5 pt-1">
          <Skeleton className="h-4 w-32 rounded-sm" />
          <Skeleton className="h-20 w-full rounded-sm" />
        </div>
      ) : (
        seriesList.length > 0 && (
          <div className="space-y-2 pt-1">
            {seriesList.map((s) => (
              <MetricCurveChart key={s.key} series={s} />
            ))}
          </div>
        )
      )}
    </div>
  );
}
