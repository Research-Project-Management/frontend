'use client';

import React, { useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import type { ParamMap } from '../../types/common.types';
import { type KeyValueRowEntry, KeyValueRowsField } from '../modals/KeyValueRowsField';
import { parseScalarParamValue } from '../modals/LogRunModal';

interface ParamsSectionProps {
  hyperparameters: ParamMap;
  editable?: boolean;
  onSaveHyperparameters?: (params: Record<string, string | number | boolean>) => void;
}

export function ParamsSection({
  hyperparameters,
  editable = false,
  onSaveHyperparameters,
}: ParamsSectionProps) {
  const entries = useMemo(
    () => Object.entries(hyperparameters ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    [hyperparameters],
  );

  const [isEditing, setIsEditing] = useState(false);
  const [rows, setRows] = useState<KeyValueRowEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const startEditing = () => {
    setError(null);
    setRows(
      entries.length > 0
        ? entries.map(([key, val]) => ({ key, value: val === null ? '' : String(val) }))
        : [{ key: '', value: '' }],
    );
    setIsEditing(true);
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
    setIsEditing(false);
    setError(null);
  };

  if (isEditing) {
    return (
      <div className="space-y-2">
        <KeyValueRowsField
          label="Hyperparameters"
          addLabel="Add param"
          keyPlaceholder="Param"
          valuePlaceholder="Value"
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
    );
  }

  return (
    <div className="space-y-1.5">
      {editable && onSaveHyperparameters && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={startEditing}
            aria-label="Edit hyperparameters"
            className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-11 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <Pencil className="size-3" strokeWidth={1.5} />
            <span>{entries.length > 0 ? 'Edit' : 'Add'}</span>
          </button>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="text-12 text-muted-foreground">No hyperparameters logged.</p>
      ) : (
        <div className="space-y-1">
          {entries.map(([key, value]) => (
            <div
              key={key}
              className="grid grid-cols-[1fr_auto] items-center gap-3 py-0.5 text-12 font-mono"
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
