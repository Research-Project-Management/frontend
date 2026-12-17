'use client';

import React, { useMemo, useRef, useState } from 'react';
import { MinusCircle } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { formatShortDate } from '../../core/view-models/run.vm';
import type { ParamMap, ScalarValue } from '../../types/common.types';
import { parseScalarParamValue } from '../modals/KeyValueRowsField';

import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
interface ParamsSectionProps {
  hyperparameters: ParamMap;
  editedParamKeys?: Record<string, string>;
  editable?: boolean;
  isAdding?: boolean;
  onAddingChange?: (open: boolean) => void;
  onSaveHyperparameters?: (params: Record<string, ScalarValue>) => void;
}

function buildNextParams(
  current: ParamMap,
  mutator: (draft: Record<string, ScalarValue>) => void,
): Record<string, ScalarValue> {
  const draft: Record<string, ScalarValue> = {};
  for (const [k, v] of Object.entries(current ?? {})) {
    if (v !== undefined) {
      draft[k] = v;
    }
  }
  mutator(draft);
  return draft;
}

interface ParamRowProps {
  paramKey: string;
  value: ScalarValue;
  editedAt?: string;
  editable: boolean;
  onRenameKey: (oldKey: string, newKey: string) => void;
  onCommitValue: (key: string, nextValue: string | number | boolean) => void;
  onRemove: (key: string) => void;
}

function ParamRow({
  paramKey,
  value,
  editedAt,
  editable,
  onRenameKey,
  onCommitValue,
  onRemove,
}: ParamRowProps) {
  const displayValue = value === null ? 'null' : String(value);
  const [isEditingKey, setIsEditingKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState(paramKey);
  const [prevKey, setPrevKey] = useState(paramKey);
  const skipKeyBlurRef = useRef(false);

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(displayValue);
  const [prevValue, setPrevValue] = useState(displayValue);
  const skipBlurRef = useRef(false);

  if (prevKey !== paramKey) {
    setPrevKey(paramKey);
    if (!isEditingKey) {
      setKeyDraft(paramKey);
    }
  }

  if (prevValue !== displayValue) {
    setPrevValue(displayValue);
    if (!isEditing) {
      setDraft(displayValue);
    }
  }

  const commitKey = () => {
    if (skipKeyBlurRef.current) {
      skipKeyBlurRef.current = false;
      return;
    }
    setIsEditingKey(false);
    const trimmed = keyDraft.trim();
    if (trimmed && trimmed !== paramKey) {
      onRenameKey(paramKey, trimmed);
    } else {
      setKeyDraft(paramKey);
    }
  };

  const commit = () => {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    setIsEditing(false);
    const trimmed = draft.trim();
    const parsed = parseScalarParamValue(trimmed);
    if (parsed !== value) {
      onCommitValue(paramKey, parsed);
    } else {
      setDraft(displayValue);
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
          aria-label={`Edit parameter name ${paramKey}`}
          onChange={(e) => setKeyDraft(e.target.value)}
          onBlur={commitKey}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitKey();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              skipKeyBlurRef.current = true;
              setKeyDraft(paramKey);
              setIsEditingKey(false);
            }
          }}
          className="h-6 w-full min-w-0 rounded-sm border border-primary bg-background px-1.5 font-sans text-12 text-foreground outline-none ring-1 ring-ring"
        />
      ) : editable ? (
        <Button variant="ghost"
          type="button"
          title={paramKey}
          onClick={() => {
            setKeyDraft(paramKey);
            setIsEditingKey(true);
          }}
          className="w-full min-w-0 text-left font-sans text-muted-foreground hover:text-foreground truncate cursor-text rounded-sm px-1 -mx-1 py-0.5 outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors h-auto has-[>svg]:px-1 gap-0 font-normal text-[length:inherit] justify-start hover:bg-transparent"
        >
          {paramKey}
        </Button>
      ) : (
        <span title={paramKey} className="font-sans text-muted-foreground truncate cursor-default">
          {paramKey}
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
            value={draft}
            aria-label={`Edit parameter ${paramKey}`}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                skipBlurRef.current = true;
                setDraft(displayValue);
                setIsEditing(false);
              }
            }}
            className="h-6 w-32 rounded-sm border border-primary bg-background px-1.5 text-right font-mono tabular-nums text-12 text-foreground outline-none ring-1 ring-ring"
          />
        ) : editable ? (
          <Button variant="ghost"
            type="button"
            title={displayValue}
            onClick={() => {
              setDraft(displayValue);
              setIsEditing(true);
            }}
            className="font-mono tabular-nums text-foreground truncate max-w-[160px] cursor-text hover:bg-muted/70 rounded-sm px-1 -mx-1 py-0.5 outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors h-auto has-[>svg]:px-1 gap-0 font-normal text-[length:inherit]"
          >
            {displayValue}
          </Button>
        ) : (
          <span
            title={displayValue}
            className="font-mono tabular-nums text-foreground truncate max-w-[160px] cursor-default"
          >
            {displayValue}
          </span>
        )}

        {editable && !(isEditing || isEditingKey) && (
          <Button variant="ghost" size="icon-xs"
            type="button"
            aria-label={`Remove parameter ${paramKey}`}
            onClick={() => onRemove(paramKey)}
            className="hidden group-hover:flex group-focus-within:flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring p-0"
          >
            <MinusCircle className="size-3.5 shrink-0" strokeWidth={1.5} />
          </Button>
        )}
      </div>
    </div>
  );
}

export function ParamsSection({
  hyperparameters,
  editedParamKeys = {},
  editable = false,
  isAdding: controlledAdding,
  onAddingChange,
  onSaveHyperparameters,
}: ParamsSectionProps) {
  const entries = useMemo(
    () => Object.entries(hyperparameters ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    [hyperparameters],
  );

  const [internalAdding, setInternalAdding] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const skipBlurRef = useRef(false);
  const newValueInputRef = useRef<HTMLInputElement>(null);

  const canEditParams = Boolean(editable && onSaveHyperparameters);
  const isAdding = canEditParams && (controlledAdding ?? internalAdding);

  const setAdding = (next: boolean) => {
    setInternalAdding(next);
    onAddingChange?.(next);
  };

  const handleRenameKey = (oldKey: string, newKeyName: string) => {
    if (
      !onSaveHyperparameters ||
      !newKeyName ||
      newKeyName === oldKey ||
      Object.hasOwn(hyperparameters ?? {}, newKeyName)
    ) {
      return;
    }
    onSaveHyperparameters(
      buildNextParams(hyperparameters, (draft) => {
        const existingVal = draft[oldKey];
        delete draft[oldKey];
        if (existingVal !== undefined) {
          draft[newKeyName] = existingVal;
        }
      }),
    );
  };

  const handleCommitValue = (key: string, nextValue: string | number | boolean) => {
    if (!onSaveHyperparameters) return;
    onSaveHyperparameters(
      buildNextParams(hyperparameters, (draft) => {
        draft[key] = nextValue;
      }),
    );
  };

  const handleRemove = (key: string) => {
    if (!onSaveHyperparameters) return;
    onSaveHyperparameters(
      buildNextParams(hyperparameters, (draft) => {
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
    if (cleanKey && onSaveHyperparameters) {
      const parsedVal = parseScalarParamValue(newValue.trim());
      onSaveHyperparameters(
        buildNextParams(hyperparameters, (draft) => {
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

  if (entries.length === 0 && !isAdding) {
    return <p className="px-1.5 text-12 text-muted-foreground">No hyperparameters logged.</p>;
  }

  return (
    <div className="space-y-0.5">
      {entries.map(([key, value]) => (
        <ParamRow
          key={key}
          paramKey={key}
          value={value}
          editedAt={editedParamKeys[key]}
          editable={canEditParams}
          onRenameKey={handleRenameKey}
          onCommitValue={handleCommitValue}
          onRemove={handleRemove}
        />
      ))}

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
            placeholder="Parameter"
            aria-label="New parameter name"
            className="h-7 flex-1 min-w-0 rounded-md border border-border bg-background px-2 font-sans text-12 text-foreground placeholder:text-muted-foreground outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-ring"
          />
          <Input
            ref={newValueInputRef}
            type="text"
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
            placeholder="Value"
            aria-label="New parameter value"
            className="h-7 w-24 rounded-md border border-border bg-background px-2 text-right font-mono tabular-nums text-12 text-foreground placeholder:font-sans placeholder:text-muted-foreground outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-ring"
          />
          <Button variant="ghost" size="icon-xs"
            type="button"
            aria-label="Cancel adding parameter"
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
    </div>
  );
}
