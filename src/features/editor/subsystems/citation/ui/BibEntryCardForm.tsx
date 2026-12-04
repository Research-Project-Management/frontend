'use client';

/**
 * BibEntryCardForm.tsx
 *
 * Expanded 10-field form grid for `BibVisualEditor`, bound to the active entry's
 * local draft state so spaces, `--`, `{...}`, and caret position are preserved.
 */

import React from 'react';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import type { BibFormEntry } from '@/features/editor/domain/latex/bib-parser';

export const BIB_ENTRY_TYPES = [
  'article',
  'inproceedings',
  'book',
  'incollection',
  'inbook',
  'phdthesis',
  'mastersthesis',
  'techreport',
  'misc',
  'online',
  'unpublished',
] as const;

export interface EntryDraftState {
  readonly entryIndex: number;
  readonly entryId: string;
  readonly type: string;
  readonly key: string;
  readonly fields: Record<string, string>;
}

export interface BibEntryCardFormProps {
  readonly index: number;
  readonly rawEntry: BibFormEntry;
  readonly entry: BibFormEntry;
  readonly readOnly: boolean;
  readonly onUpdateDraft: (
    index: number,
    baseEntry: BibFormEntry,
    updater: (cur: EntryDraftState) => EntryDraftState,
    immediate?: boolean,
  ) => void;
  readonly onFieldBlur: () => void;
}

export function BibEntryCardForm({
  index,
  rawEntry,
  entry,
  readOnly,
  onUpdateDraft,
  onFieldBlur,
}: BibEntryCardFormProps) {
  const venueConfig: { field: string; label: string } = (() => {
    switch (entry.type) {
      case 'inproceedings':
      case 'incollection':
        return { field: 'booktitle', label: 'Booktitle / conference' };
      case 'book':
      case 'inbook':
        return { field: 'publisher', label: 'Publisher' };
      case 'phdthesis':
      case 'mastersthesis':
        return { field: 'school', label: 'School / university' };
      case 'techreport':
        return { field: 'institution', label: 'Institution' };
      default:
        return { field: 'journal', label: 'Journal' };
    }
  })();

  return (
    <div className="px-3.5 pb-3.5 pt-2.5 border-t border-border bg-canvas/50 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-12">
      <div className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">Entry type</span>
        <Select
          value={entry.type}
          disabled={readOnly}
          onValueChange={(nextType) => {
            onUpdateDraft(
              index,
              rawEntry,
              (cur) => ({ ...cur, type: nextType }),
              true,
            );
            onFieldBlur();
          }}
        >
          <SelectTrigger className="h-8 text-12 bg-background border-border">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="shadow-overlay">
            {!BIB_ENTRY_TYPES.includes(entry.type as (typeof BIB_ENTRY_TYPES)[number]) && (
              <SelectItem value={entry.type} className="text-12">
                {entry.type}
              </SelectItem>
            )}
            {BIB_ENTRY_TYPES.map((t) => (
              <SelectItem key={t} value={t} className="text-12">
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">Citation key</span>
        <Input
          type="text"
          value={entry.key}
          disabled={readOnly}
          onChange={(e) =>
            onUpdateDraft(index, rawEntry, (cur) => ({
              ...cur,
              key: e.target.value,
            }))
          }
          onBlur={onFieldBlur}
          className="h-8 font-mono text-12 bg-background border-border"
        />
      </label>

      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className="text-11 font-medium text-muted-foreground">Title</span>
        <Input
          type="text"
          value={entry.fields.title ?? ''}
          disabled={readOnly}
          onChange={(e) =>
            onUpdateDraft(index, rawEntry, (cur) => ({
              ...cur,
              fields: { ...cur.fields, title: e.target.value },
            }))
          }
          onBlur={onFieldBlur}
          placeholder="Paper or book title"
          className="h-8 text-12 bg-background border-border"
        />
      </label>

      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className="text-11 font-medium text-muted-foreground">Authors</span>
        <Input
          type="text"
          value={entry.fields.author ?? ''}
          disabled={readOnly}
          onChange={(e) =>
            onUpdateDraft(index, rawEntry, (cur) => ({
              ...cur,
              fields: { ...cur.fields, author: e.target.value },
            }))
          }
          onBlur={onFieldBlur}
          placeholder="Last, First and Last, First"
          className="h-8 text-12 bg-background border-border"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">
          {venueConfig.label}
        </span>
        <Input
          type="text"
          value={entry.fields[venueConfig.field] ?? ''}
          disabled={readOnly}
          onChange={(e) =>
            onUpdateDraft(index, rawEntry, (cur) => ({
              ...cur,
              fields: { ...cur.fields, [venueConfig.field]: e.target.value },
            }))
          }
          onBlur={onFieldBlur}
          className="h-8 text-12 bg-background border-border"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">Year</span>
        <Input
          type="text"
          value={entry.fields.year ?? ''}
          disabled={readOnly}
          onChange={(e) =>
            onUpdateDraft(index, rawEntry, (cur) => ({
              ...cur,
              fields: { ...cur.fields, year: e.target.value },
            }))
          }
          onBlur={onFieldBlur}
          placeholder="2025"
          className="h-8 font-mono text-12 bg-background border-border"
        />
      </label>

      <div className="grid grid-cols-3 gap-2 sm:col-span-2">
        <label className="flex flex-col gap-1">
          <span className="text-11 font-medium text-muted-foreground">Volume</span>
          <Input
            type="text"
            value={entry.fields.volume ?? ''}
            disabled={readOnly}
            onChange={(e) =>
              onUpdateDraft(index, rawEntry, (cur) => ({
                ...cur,
                fields: { ...cur.fields, volume: e.target.value },
              }))
            }
            onBlur={onFieldBlur}
            className="h-8 text-12 bg-background border-border"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-11 font-medium text-muted-foreground">Number</span>
          <Input
            type="text"
            value={entry.fields.number ?? ''}
            disabled={readOnly}
            onChange={(e) =>
              onUpdateDraft(index, rawEntry, (cur) => ({
                ...cur,
                fields: { ...cur.fields, number: e.target.value },
              }))
            }
            onBlur={onFieldBlur}
            className="h-8 text-12 bg-background border-border"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-11 font-medium text-muted-foreground">Pages</span>
          <Input
            type="text"
            value={entry.fields.pages ?? ''}
            disabled={readOnly}
            onChange={(e) =>
              onUpdateDraft(index, rawEntry, (cur) => ({
                ...cur,
                fields: { ...cur.fields, pages: e.target.value },
              }))
            }
            onBlur={onFieldBlur}
            placeholder="1--12"
            className="h-8 font-mono text-12 bg-background border-border"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">DOI</span>
        <Input
          type="text"
          value={entry.fields.doi ?? ''}
          disabled={readOnly}
          onChange={(e) =>
            onUpdateDraft(index, rawEntry, (cur) => ({
              ...cur,
              fields: { ...cur.fields, doi: e.target.value },
            }))
          }
          onBlur={onFieldBlur}
          placeholder="10.1000/xyz123"
          className="h-8 font-mono text-12 bg-background border-border"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">URL</span>
        <Input
          type="text"
          value={entry.fields.url ?? ''}
          disabled={readOnly}
          onChange={(e) =>
            onUpdateDraft(index, rawEntry, (cur) => ({
              ...cur,
              fields: { ...cur.fields, url: e.target.value },
            }))
          }
          onBlur={onFieldBlur}
          placeholder="https://..."
          className="h-8 font-mono text-12 bg-background border-border"
        />
      </label>
    </div>
  );
}
