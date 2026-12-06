'use client';

import React, { useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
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
  onSaveSummaryMetrics?: (metrics: Record<string, number>) => void;
}

export function MetricsSection({
  summaryMetrics,
  metricPoints,
  isLoadingSeries,
  editable = false,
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

  const [isEditing, setIsEditing] = useState(false);
  const [rows, setRows] = useState<KeyValueRowEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const startEditing = () => {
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
    <div className="space-y-3">
      {isEditing ? (
        <div className="space-y-2">
          <KeyValueRowsField
            label="Summary Metrics"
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
              className="h-6 rounded-sm px-2 text-11 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="h-6 rounded-sm bg-primary px-2.5 text-11 font-medium text-primary-foreground hover:bg-primary/90 cursor-pointer"
            >
              Save
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <span className="text-11 font-medium text-muted-foreground">Summary</span>
            {editable && onSaveSummaryMetrics && (
              <button
                type="button"
                onClick={startEditing}
                aria-label="Edit summary metrics"
                className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-11 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <Pencil className="size-3" strokeWidth={1.5} />
                <span>{summaryEntries.length > 0 ? 'Edit' : 'Add'}</span>
              </button>
            )}
          </div>

          {summaryEntries.length === 0 ? (
            <p className="text-12 text-muted-foreground">No summary metrics recorded.</p>
          ) : (
            <div className="space-y-1">
              {summaryEntries.map(([key, val]) => (
                <div
                  key={key}
                  className="grid grid-cols-[1fr_auto] items-center gap-2 py-0.5 text-12 font-mono tabular-nums"
                >
                  <span className="truncate text-muted-foreground">{key}</span>
                  <span className="font-medium text-foreground">{formatMetricValue(val)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {isLoadingSeries ? (
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-32 rounded-sm" />
          <Skeleton className="h-20 w-full rounded-sm" />
        </div>
      ) : seriesList.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-11 font-medium text-muted-foreground">Time-series curves</p>
          <div className="space-y-2">
            {seriesList.map((s) => (
              <MetricCurveChart key={s.key} series={s} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
