'use client';

import React from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { cn } from '@/shared/lib/utils';

export interface KeyValueRowEntry {
  key: string;
  value: string;
}

export function parseScalarParamValue(raw: string): string | number | boolean {
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return trimmed;
}

export function buildRunKeyValueMaps(
  metrics: KeyValueRowEntry[],
  params: KeyValueRowEntry[],
):
  | {
      summaryMetrics: Record<string, number>;
      hyperparameters: Record<string, string | number | boolean>;
      error: null;
    }
  | { error: string } {
  const summaryMetrics: Record<string, number> = {};
  for (const row of metrics) {
    const k = row.key.trim();
    const v = row.value.trim();
    if (!k && !v) continue;
    if (!k) return { error: 'Each metric row requires a metric name.' };
    const num = Number(v);
    if (v === '' || !Number.isFinite(num)) {
      return { error: `Metric "${k}" must be a valid number.` };
    }
    summaryMetrics[k] = num;
  }

  const hyperparameters: Record<string, string | number | boolean> = {};
  for (const row of params) {
    const k = row.key.trim();
    const v = row.value.trim();
    if (!k && !v) continue;
    if (!k) return { error: 'Each parameter row requires a parameter name.' };
    hyperparameters[k] = parseScalarParamValue(v);
  }

  return { summaryMetrics, hyperparameters, error: null };
}

interface KeyValueRowsFieldProps {
  label: string;
  addLabel: string;
  keyPlaceholder: string;
  valuePlaceholder: string;
  numericValues?: boolean;
  compact?: boolean;
  rows: KeyValueRowEntry[];
  onChange: (next: KeyValueRowEntry[]) => void;
}

export function KeyValueRowsField({
  label,
  addLabel,
  keyPlaceholder,
  valuePlaceholder,
  numericValues = false,
  compact = false,
  rows,
  onChange,
}: KeyValueRowsFieldProps) {
  const appendRow = () => onChange([...rows, { key: '', value: '' }]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className={cn('font-medium text-foreground', compact ? 'text-11' : 'text-12')}>
          {label}
        </Label>
        {rows.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={appendRow}
            className="text-11 cursor-pointer"
          >
            <Plus className="size-3" strokeWidth={1.75} />
            {addLabel}
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <Button
          type="button"
          variant="ghost"
          onClick={appendRow}
          className={cn(
            'w-full justify-center gap-1.5 rounded-md border border-dashed border-border bg-muted/20 text-muted-foreground hover:bg-muted/50 hover:text-foreground cursor-pointer font-normal',
            compact ? 'h-7 text-11' : 'h-8 text-12',
          )}
        >
          <Plus className="size-3.5" strokeWidth={1.75} />
          {addLabel}
        </Button>
      ) : (
        <div className="space-y-1.5">
          {rows.map((row, idx) => (
            <div
              key={idx}
              className={cn(
                'grid items-center gap-1.5',
                compact
                  ? 'grid-cols-[minmax(0,1fr)_82px_24px]'
                  : 'grid-cols-[minmax(0,1fr)_120px_28px]',
              )}
            >
              <Input
                value={row.key}
                onChange={(e) =>
                  onChange(
                    rows.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item)),
                  )
                }
                placeholder={keyPlaceholder}
                aria-label={`${label} key ${idx + 1}`}
                className={cn(
                  'min-w-0 font-mono bg-background border-border rounded-md',
                  compact ? 'h-7 px-2 text-11' : 'h-8 text-12',
                )}
              />
              <Input
                value={row.value}
                onChange={(e) =>
                  onChange(
                    rows.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                  )
                }
                placeholder={valuePlaceholder}
                inputMode={numericValues ? 'decimal' : undefined}
                aria-label={`${label} value ${idx + 1}`}
                className={cn(
                  'min-w-0 font-mono tabular-nums bg-background border-border rounded-md',
                  compact ? 'h-7 px-2 text-11' : 'h-8 text-12',
                )}
              />
              <Button
                type="button"
                variant="ghost"
                size={compact ? 'icon-xs' : 'icon-sm'}
                aria-label={`Remove ${label} row ${idx + 1}`}
                onClick={() => onChange(rows.filter((_, i) => i !== idx))}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" strokeWidth={1.5} />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
