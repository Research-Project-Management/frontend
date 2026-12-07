'use client';

import React, { useMemo, useState } from 'react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import {
  buildMetricSeriesViewModel,
  formatMetricValue,
  formatShortDate,
} from '../../core/view-models/run.vm';
import type { MetricMap } from '../../types/common.types';
import type { MetricPointItem } from '../../types/run.types';
import { type KeyValueRowEntry, KeyValueRowsField } from '../modals/KeyValueRowsField';
import { MetricCurveChart } from './MetricCurveChart';

interface MetricsSectionProps {
  summaryMetrics: MetricMap;
  editedMetricKeys?: Record<string, string>;
  metricPoints: MetricPointItem[];
  isLoadingSeries: boolean;
  editable?: boolean;
  isEditingSummary?: boolean;
  onEditingSummaryChange?: (open: boolean) => void;
  isLoggingStep?: boolean;
  onLoggingStepChange?: (open: boolean) => void;
  onSaveSummaryMetrics?: (metrics: Record<string, number>) => void;
  onAppendMetricPoint?: (point: { key: string; step: number; value: number }) => Promise<unknown>;
  isAppendingPoint?: boolean;
}

export function MetricsSection({
  summaryMetrics,
  editedMetricKeys = {},
  metricPoints,
  isLoadingSeries,
  editable = false,
  isEditingSummary: controlledEditing,
  onEditingSummaryChange,
  isLoggingStep = false,
  onLoggingStepChange,
  onSaveSummaryMetrics,
  onAppendMetricPoint,
  isAppendingPoint = false,
}: MetricsSectionProps) {
  const summaryEntries = useMemo(
    () => Object.entries(summaryMetrics ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    [summaryMetrics],
  );
  const seriesList = useMemo(
    () => buildMetricSeriesViewModel(metricPoints),
    [metricPoints],
  );

  const [internalEditing, setInternalEditing] = useState(false);
  const isEditing = controlledEditing ?? internalEditing;
  const setIsEditing = (next: boolean) => {
    setInternalEditing(next);
    onEditingSummaryChange?.(next);
  };
  const [rows, setRows] = useState<KeyValueRowEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [prevEditing, setPrevEditing] = useState(false);

  if (isEditing !== prevEditing) {
    setPrevEditing(isEditing);
    if (isEditing) {
      setError(null);
      setRows(
        summaryEntries.length > 0
          ? summaryEntries.map(([key, val]) => ({ key, value: String(val) }))
          : [{ key: '', value: '' }],
      );
    }
  }

  const [stepKey, setStepKey] = useState('');
  const [stepNum, setStepNum] = useState('');
  const [stepVal, setStepVal] = useState('');
  const [stepErr, setStepErr] = useState<string | null>(null);
  const [prevLoggingStep, setPrevLoggingStep] = useState(false);

  if (isLoggingStep !== prevLoggingStep) {
    setPrevLoggingStep(isLoggingStep);
    if (isLoggingStep) {
      setStepKey((cur) => cur || summaryEntries[0]?.[0] || '');
      setStepErr(null);
    }
  }

  const canEditSummary = Boolean(editable && onSaveSummaryMetrics);

  const handleLogStep = async () => {
    if (!onAppendMetricPoint) return;
    const cleanKey = stepKey.trim();
    const parsedStep = Number.parseInt(stepNum.trim(), 10);
    const parsedVal = Number(stepVal.trim());
    if (!cleanKey) {
      setStepErr('Metric key is required.');
      return;
    }
    if (!Number.isInteger(parsedStep) || parsedStep < 0) {
      setStepErr('Step must be a non-negative integer.');
      return;
    }
    if (stepVal.trim() === '' || !Number.isFinite(parsedVal)) {
      setStepErr('Value must be a finite number.');
      return;
    }
    setStepErr(null);
    await onAppendMetricPoint({ key: cleanKey, step: parsedStep, value: parsedVal });
    setStepVal('');
    setStepNum(String(parsedStep + 1));
  };

  const startEditing = () => {
    if (!editable || !onSaveSummaryMetrics) return;
    setIsEditing(true);
  };

  const handleSave = () => {
    if (!onSaveSummaryMetrics) return;
    const next: Record<string, number> = {};
    for (const row of rows) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (!k && !v) continue;
      if (!k) {
        setError('Metric name is required.');
        return;
      }
      const num = Number(v);
      if (v === '' || !Number.isFinite(num)) {
        setError(`Metric "${k}" must be a finite number.`);
        return;
      }
      next[k] = num;
    }
    onSaveSummaryMetrics(next);
    setIsEditing(false);
    setError(null);
  };

  return (
    <div className="space-y-2.5">
      {isEditing ? (
        <div className="space-y-2">
          <KeyValueRowsField
            label="Summary"
            addLabel="Add metric"
            keyPlaceholder="Metric"
            valuePlaceholder="0.0000"
            numericValues
            compact
            rows={rows}
            onChange={setRows}
          />
          {error && (
            <p role="alert" className="text-11 text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setIsEditing(false)}
              className="text-11 cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="xs"
              onClick={handleSave}
              className="text-11 cursor-pointer"
            >
              Save
            </Button>
          </div>
        </div>
      ) : summaryEntries.length === 0 ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-12 text-muted-foreground">No metrics recorded.</p>
          {canEditSummary && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={startEditing}
              className="text-11 cursor-pointer"
            >
              Add
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-0.5">
          {summaryEntries.map(([key, val]) => {
            const editedAt = editedMetricKeys[key];
            return (
              <div
                key={key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1.5 py-1 text-12 font-mono tabular-nums"
              >
                <span className="truncate text-muted-foreground" title={key}>
                  {key}
                </span>
                <div className="inline-flex items-center gap-1.5">
                  {editedAt && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge
                          variant="outline"
                          className="h-4 px-1 font-sans text-10 font-normal text-muted-foreground cursor-default"
                        >
                          edited manually
                        </Badge>
                      </TooltipTrigger>
                      <TooltipContent>
                        {`Edited manually on ${formatShortDate(editedAt)}`}
                      </TooltipContent>
                    </Tooltip>
                  )}
                  <span className="font-medium text-foreground">{formatMetricValue(val)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isLoggingStep && editable && (
        <div className="space-y-1.5 rounded-md border border-border bg-muted/20 p-2">
          <Input
            value={stepKey}
            onChange={(e) => setStepKey(e.target.value)}
            placeholder="Metric key (e.g. loss)"
            aria-label="Step metric key"
            className="h-7 w-full min-w-0 px-2 text-11 font-mono bg-background border-border rounded-md"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <Input
              value={stepNum}
              onChange={(e) => setStepNum(e.target.value)}
              placeholder="Step (0)"
              inputMode="numeric"
              aria-label="Step index"
              className="h-7 w-full min-w-0 px-2 text-11 font-mono bg-background border-border rounded-md"
            />
            <Input
              value={stepVal}
              onChange={(e) => setStepVal(e.target.value)}
              placeholder="Value (0.00)"
              inputMode="decimal"
              aria-label="Step metric value"
              className="h-7 w-full min-w-0 px-2 text-11 font-mono bg-background border-border rounded-md"
            />
          </div>
          {stepErr && (
            <p role="alert" className="text-11 text-destructive">
              {stepErr}
            </p>
          )}
          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => onLoggingStepChange?.(false)}
              className="text-11 cursor-pointer"
            >
              Close
            </Button>
            <Button
              type="button"
              size="xs"
              disabled={isAppendingPoint}
              onClick={() => void handleLogStep()}
              className="text-11 cursor-pointer"
            >
              {isAppendingPoint ? 'Saving...' : 'Append'}
            </Button>
          </div>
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
