'use client';

import React, { useMemo, useState } from 'react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { formatShortDate } from '../../core/view-models/run.vm';
import type { ParamMap } from '../../types/common.types';
import { type KeyValueRowEntry, KeyValueRowsField } from '../modals/KeyValueRowsField';
import { parseScalarParamValue } from '../modals/LogRunModal';

interface ParamsSectionProps {
  hyperparameters: ParamMap;
  editedParamKeys?: Record<string, string>;
  editable?: boolean;
  isEditing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  onSaveHyperparameters?: (params: Record<string, string | number | boolean>) => void;
}

export function ParamsSection({
  hyperparameters,
  editedParamKeys = {},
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
  const [prevEditing, setPrevEditing] = useState(false);

  if (isEditing !== prevEditing) {
    setPrevEditing(isEditing);
    if (isEditing) {
      setError(null);
      setRows(
        entries.length > 0
          ? entries.map(([key, val]) => ({ key, value: val === null ? '' : String(val) }))
          : [{ key: '', value: '' }],
      );
    }
  }

  const canEditParams = Boolean(editable && onSaveHyperparameters);

  const startEditing = () => {
    if (!canEditParams) return;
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
            onClick={() => setEditing(false)}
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
    );
  }

  return (
    <div className="space-y-1">
      {entries.length === 0 ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-12 text-muted-foreground">No hyperparameters logged.</p>
          {canEditParams && (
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
          {entries.map(([key, value]) => {
            const editedAt = editedParamKeys[key];
            return (
              <div
                key={key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md px-1.5 py-1 text-12 font-mono"
              >
                <span className="text-muted-foreground truncate" title={key}>
                  {key}
                </span>
                <div className="inline-flex items-center gap-1.5 min-w-0">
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
                  <span className="text-foreground truncate max-w-[140px]" title={String(value)}>
                    {value === null ? 'null' : String(value)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
