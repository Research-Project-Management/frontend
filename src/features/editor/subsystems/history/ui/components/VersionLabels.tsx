'use client';

import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import type { VersionLabelItem } from '@/features/editor/domain/types/history.types';

export interface VersionLabelsProps {
  version: number;
  labels?: VersionLabelItem[];
  isAdding: boolean;
  isSubmitting?: boolean;
  canManageLabels?: boolean;
  onAdd: (version: number, label: string) => Promise<unknown> | void;
  onDelete: (labelId: string) => void;
  onCancelAdd: () => void;
}

export function VersionLabels({
  version,
  labels,
  isAdding,
  isSubmitting = false,
  canManageLabels = true,
  onAdd,
  onDelete,
  onCancelAdd,
}: VersionLabelsProps) {
  const [labelText, setLabelText] = useState('');

  const handleSubmit = async () => {
    const trimmed = labelText.trim();
    if (!trimmed || isSubmitting) return;
    let added = false;
    try {
      added = await Promise.resolve(onAdd(version, trimmed)).then(() => true);
    } catch (_err) {
      // Mutation error toast is surfaced by useHistoryActions; keep user input intact
    }
    if (added) {
      setLabelText('');
      onCancelAdd();
    }
  };

  const handleCancel = () => {
    setLabelText('');
    onCancelAdd();
  };

  return (
    <>
      {labels && labels.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1.5">
          {labels.map((lbl) => (
            <span
              key={lbl.id || lbl.label}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-10 font-medium bg-muted text-foreground border border-border rounded-sm"
            >
              <span>{lbl.label}</span>
              {canManageLabels && (
                <Button variant="ghost"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(lbl.id);
                  }}
                  className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit hover:bg-transparent whitespace-normal hover:text-destructive transition-colors ml-0.5 cursor-pointer"
                  title="Remove label"
                  aria-label={`Remove label ${lbl.label}`}
                >
                  <X className="size-2.5" />
                </Button>
              )}
            </span>
          ))}
        </div>
      )}

      {isAdding && (
        <div
          className="flex items-center gap-1 mt-2 pt-2 border-t border-border/60"
          onClick={(e) => e.stopPropagation()}
        >
          <Input
            value={labelText}
            onChange={(e) => setLabelText(e.target.value)}
            aria-label="Label name"
            placeholder="Label name..."
            className="h-6 text-11 px-2"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSubmit();
              } else if (e.key === 'Escape') {
                handleCancel();
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            className="h-6 px-2 text-10"
            disabled={!labelText.trim() || isSubmitting}
            onClick={() => void handleSubmit()}
            aria-label="Save label"
          >
            <Check className="size-3" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-10"
            onClick={handleCancel}
            aria-label="Cancel adding label"
          >
            <X className="size-3" />
          </Button>
        </div>
      )}
    </>
  );
}
