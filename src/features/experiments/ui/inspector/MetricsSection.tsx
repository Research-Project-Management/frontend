'use client';

import React, { useMemo, useState } from 'react';
import { Input } from '@/shared/components/ui/input';
import { Skeleton } from '@/shared/components/ui/skeleton';
import {
  buildMetricSeriesViewModel,
  formatMetricValue,
} from '../../core/view-models/run.vm';
import type { MetricMap } from '../../types/common.types';
import type { MetricPointItem } from '../../types/run.types';
import { type KeyValueRowEntry, KeyValueRowsField } from '../modals/KeyValueRowsField';
import { MetricCurveChart } from './MetricCurveChart';

interface MetricsSectionProps {
  summaryMetrics: MetricMap;
  metricPoints: MetricPointItem[];
  isLoadingSeries: boolean;
  editable?: boolean;
  isLoggingStep?: boolean;
  onLoggingStepChange?: (open: boolean) => void;
  onSaveSummaryMetrics?: (metrics: Record<string, number>) => void;
  onAppendMetricPoint?: (point: { key: string; step: number; value: number }) => Promise<unknown>;
  isAppendingPoint?: boolean;
}

export function MetricsSection({
  summaryMetrics,
  metricPoints,
  isLoadingSeries,
  editable = false,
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

  const [isEditing, setIsEditing] = useState(false);
  const [rows, setRows] = useState<KeyValueRowEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [stepKey, setStepKey] = useState('');
  const [stepNum, setStepNum] = useState('');
  const [stepVal, setStepVal] = useState('');
  const [stepErr, setStepErr] = useState<string | null>(null);

  const handleLogStep = async () => {
    if (!onAppendMetricPoint) return;
    const cleanKey = stepKey.trim() || summaryEntries[0]?.[0] || '';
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
    setError(null);
    setRows(
      summaryEntries.length > 0
        ? summaryEntries.map(([key, val]) => ({ key, value: String(val) }))
        : [{ key: '', value: '' }],
    );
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
            rows={rows}
            onChange={setRows}
          />
          {error && <p className="text-11 text-destructive">{error}</p>}
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="h-6 rounded-md px-2 text-11 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="h-6 rounded-md bg-primary px-2.5 text-11 font-medium text-primary-foreground hover:bg-primary/90 cursor-pointer transition-colors"
            >
              Save
            </button>
          </div>
        </div>
      ) : summaryEntries.length === 0 ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-12 text-muted-foreground">No metrics recorded.</p>
          {editable && onSaveSummaryMetrics && (
            <button
              type="button"
              onClick={startEditing}
              className="h-6 rounded-md px-1.5 text-11 font-medium text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors"
            >
              Add
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-0.5">
          {summaryEntries.map(([key, val]) => (
            <div
              key={key}
              role={editable && onSaveSummaryMetrics ? 'button' : undefined}
              tabIndex={editable && onSaveSummaryMetrics ? 0 : undefined}
              onClick={startEditing}
              onKeyDown={(e) => {
                if (editable && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  startEditing();
                }
              }}
              className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-md px-1.5 py-1 text-12 font-mono tabular-nums hover:bg-muted/60 cursor-pointer"
            >
              <span className="truncate text-muted-foreground">{key}</span>
              <span className="font-medium text-foreground">{formatMetricValue(val)}</span>
            </div>
          ))}
        </div>
      )}

      {isLoggingStep && editable && (
        <div className="space-y-1.5 rounded-md border border-border bg-muted/20 p-2">
          <div className="grid grid-cols-[1fr_64px_84px] gap-1.5">
            <Input
              value={stepKey || summaryEntries[0]?.[0] || ''}
              onChange={(e) => setStepKey(e.target.value)}
              placeholder="loss"
              aria-label="Step metric key"
              className="h-7 text-11 font-mono bg-background border-border rounded-md"
            />
            <Input
              value={stepNum}
              onChange={(e) => setStepNum(e.target.value)}
              placeholder="step"
              aria-label="Step index"
              className="h-7 text-11 font-mono bg-background border-border rounded-md"
            />
            <Input
              value={stepVal}
              onChange={(e) => setStepVal(e.target.value)}
              placeholder="0.00"
              aria-label="Step metric value"
              className="h-7 text-11 font-mono bg-background border-border rounded-md"
            />
          </div>
          {stepErr && <p className="text-11 text-destructive">{stepErr}</p>}
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => onLoggingStepChange?.(false)}
              className="h-6 rounded-md px-2 text-11 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              disabled={isAppendingPoint}
              onClick={() => void handleLogStep()}
              className="h-6 rounded-md bg-primary px-2.5 text-11 font-medium text-primary-foreground hover:bg-primary/90 cursor-pointer transition-colors"
            >
              {isAppendingPoint ? 'Saving...' : 'Append'}
            </button>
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
