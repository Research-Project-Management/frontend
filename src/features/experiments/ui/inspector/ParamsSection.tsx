'use client';

import React, { useMemo, useState } from 'react';
import type { ParamMap } from '../../types/common.types';
import { type KeyValueRowEntry, KeyValueRowsField } from '../modals/KeyValueRowsField';
import { parseScalarParamValue } from '../modals/LogRunModal';

interface ParamsSectionProps {
  hyperparameters: ParamMap;
  editable?: boolean;
  isEditing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  onSaveHyperparameters?: (params: Record<string, string | number | boolean>) => void;
}

export function ParamsSection({
  hyperparameters,
  editable = false,
  isEditing: controlledEditing,
  onEditingChange,
  onSaveHyperparameters,
}: ParamsSectionProps) {
  const entries = useMemo(
    () => Object.entries(hyperparameters ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    [hyperparameters],
  );

  const [internalEditing, setInternalEditing] = useState(false);
  const isEditing = controlledEditing ?? internalEditing;
  const setEditing = (next: boolean) => {
    setInternalEditing(next);
    onEditingChange?.(next);
  };

  const [rows, setRows] = useState<KeyValueRowEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const startEditing = () => {
    if (!editable || !onSaveHyperparameters) return;
    setError(null);
    setRows(
      entries.length > 0
        ? entries.map(([key, val]) => ({ key, value: val === null ? '' : String(val) }))
        : [{ key: '', value: '' }],
    );
    setEditing(true);
  };

  const handleSave = () => {
    if (!onSaveHyperparameters) return;
    const next: Record<string, string | number | boolean> = {};
    for (const row of rows) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (!k && !v) continue;
      if (!k) {
        setError('Parameter name is required.');
        return;
      }
      next[k] = parseScalarParamValue(v);
    }
    onSaveHyperparameters(next);
    setEditing(false);
    setError(null);
  };

  if (isEditing) {
    return (
      <div className="space-y-2">
        <KeyValueRowsField
          label="Parameters"
          addLabel="Add parameter"
          keyPlaceholder="Parameter"
          valuePlaceholder="Value"
          rows={rowListOrInitial(rows, entries)}
          onChange={setRows}
        />
        {error && <p className="text-11 text-destructive">{error}</p>}
        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setEditing(false)}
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
    );
  }

  return (
    <div className="space-y-1">
      {entries.length === 0 ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-12 text-muted-foreground">No hyperparameters logged.</p>
          {editable && onSaveHyperparameters && (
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
          {entries.map(([key, value]) => (
            <div
              key={key}
              role={editable && onSaveHyperparameters ? 'button' : undefined}
              tabIndex={editable && onSaveHyperparameters ? 0 : undefined}
              onClick={startEditing}
              onKeyDown={(e) => {
                if (editable && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  startEditing();
                }
              }}
              className="grid grid-cols-[1fr_auto] items-center gap-3 rounded-md px-1.5 py-1 text-12 font-mono hover:bg-muted/60 cursor-pointer"
            >
              <span className="text-muted-foreground truncate">{key}</span>
              <span className="text-foreground truncate max-w-[160px]" title={String(value)}>
                {value === null ? 'null' : String(value)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function rowListOrInitial(
  rows: KeyValueRowEntry[],
  entries: Array<[string, string | number | boolean | null]>,
): KeyValueRowEntry[] {
  if (rows.length > 0) return rows;
  if (entries.length > 0) {
    return entries.map(([key, val]) => ({ key, value: val === null ? '' : String(val) }));
  }
  return [{ key: '', value: '' }];
}
