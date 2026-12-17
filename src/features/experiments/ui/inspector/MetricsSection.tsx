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

import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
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
    if (!isEditingKey) {
      setKeyDraft(metricKey);
    }
  }

  if (prevValue !== rawString) {
    setPrevValue(rawString);
    if (!isEditing) {
      setDraft(rawString);
    }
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
        'group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1.5 min-h-7 py-0.5 text-12 transition-colors',
        !(isEditing || isEditingKey) && 'hover:bg-muted/50',
      )}
    >
      {isEditingKey && editable ? (
        <Input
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
          className="h-6 w-full min-w-0 rounded-sm border border-primary bg-background px-1.5 font-sans text-12 text-foreground outline-none ring-1 ring-ring"
        />
      ) : editable ? (
        <Button variant="ghost"
          type="button"
          title={metricKey}
          onClick={() => {
            setKeyDraft(metricKey);
            setIsEditingKey(true);
          }}
          className="w-full min-w-0 text-left font-sans truncate text-muted-foreground hover:text-foreground cursor-text rounded-sm px-1 -mx-1 py-0.5 outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors h-auto has-[>svg]:px-1 gap-0 font-normal text-[length:inherit] justify-start hover:bg-transparent"
        >
          {metricKey}
        </Button>
      ) : (
        <span title={metricKey} className="font-sans truncate text-muted-foreground cursor-default">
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
          <Input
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
            className="h-6 w-28 rounded-sm border border-primary bg-background px-1.5 text-right font-mono tabular-nums font-medium text-12 text-foreground outline-none ring-1 ring-ring"
          />
        ) : editable ? (
          <Button variant="ghost"
            type="button"
            title={rawString}
            onClick={() => {
              setDraft(rawString);
              setIsEditing(true);
            }}
            className="font-mono tabular-nums font-medium text-foreground cursor-text hover:bg-muted/70 rounded-sm px-1 -mx-1 py-0.5 outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors h-auto has-[>svg]:px-1 gap-0 text-[length:inherit] whitespace-normal"
          >
            {formatted}
          </Button>
        ) : (
          <span title={rawString} className="font-mono tabular-nums font-medium text-foreground cursor-default">
            {formatted}
          </span>
        )}

        {editable && !(isEditing || isEditingKey) && (
          <Button variant="ghost" size="icon-xs"
            type="button"
            aria-label={`Remove metric ${metricKey}`}
            onClick={() => onRemove(metricKey)}
            className="hidden group-hover:flex group-focus-within:flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring p-0"
          >
            <MinusCircle className="size-3.5 shrink-0" strokeWidth={1.5} />
          </Button>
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
  const newValueInputRef = useRef<HTMLInputElement>(null);

  const canEditSummary = Boolean(editable && onSaveSummaryMetrics);
  const isAdding = canEditSummary && (controlledAdding ?? internalAdding);

  const setAdding = (next: boolean) => {
    setInternalAdding(next);
    onAddingChange?.(next);
  };

  const handleRenameKey = (oldKey: string, newKeyName: string) => {
    if (
      !onSaveSummaryMetrics ||
      !newKeyName ||
      newKeyName === oldKey ||
      Object.hasOwn(summaryMetrics ?? {}, newKeyName)
    ) {
      return;
    }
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
            if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {
              commitNew();
            }
          }}
          className="flex items-center gap-1.5 px-1.5 py-1 rounded-md"
        >
          <Input
            autoFocus
            type="text"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (newKey.trim()) {
                  newValueInputRef.current?.focus();
                } else {
                  commitNew();
                }
              } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelNew();
              }
            }}
            placeholder="Metric"
            aria-label="New metric name"
            className="h-7 flex-1 min-w-0 rounded-md border border-border bg-background px-2 font-sans text-12 text-foreground placeholder:text-muted-foreground outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-ring"
          />
          <Input
            ref={newValueInputRef}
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
            className="h-7 w-24 rounded-md border border-border bg-background px-2 text-right font-mono tabular-nums text-12 text-foreground placeholder:font-sans placeholder:text-muted-foreground outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-ring"
          />
          <Button variant="ghost" size="icon-xs"
            type="button"
            aria-label="Cancel adding metric"
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            onClick={cancelNew}
            className="size-6 shrink-0 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <MinusCircle className="size-3.5 shrink-0" strokeWidth={1.5} />
          </Button>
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
