'use client';

/**
 * BibEntryCardForm.tsx
 *
 * Expanded 10-field form grid for `BibVisualEditor`, bound to the active entry's
 * local draft state so spaces, `--`, `{...}`, and caret position are preserved.
 */

import React from 'react';
import { cn } from '@/shared/lib/utils';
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
    <div className="px-3.5 pb-3.5 pt-2 border-t border-border bg-canvas/50 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">Entry type</span>
        <select
          value={entry.type}
          disabled={readOnly}
          onChange={(e) =>
            onUpdateDraft(
              index,
              rawEntry,
              (cur) => ({ ...cur, type: e.target.value }),
              true,
            )
          }
          onBlur={onFieldBlur}
          className="h-7 px-2 rounded-md border border-border bg-surface text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        >
          {!BIB_ENTRY_TYPES.includes(entry.type as (typeof BIB_ENTRY_TYPES)[number]) && (
            <option value={entry.type}>{entry.type}</option>
          )}
          {BIB_ENTRY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">Citation key</span>
        <input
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
          className="h-7 px-2 rounded-md border border-border bg-surface font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        />
      </label>

      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className="text-11 font-medium text-muted-foreground">Title</span>
        <input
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
          className="h-7 px-2 rounded-md border border-border bg-surface text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        />
      </label>

      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className="text-11 font-medium text-muted-foreground">Authors</span>
        <input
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
          className="h-7 px-2 rounded-md border border-border bg-surface text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">
          {venueConfig.label}
        </span>
        <input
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
          className="h-7 px-2 rounded-md border border-border bg-surface text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">Year</span>
        <input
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
          className="h-7 px-2 rounded-md border border-border bg-surface font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        />
      </label>

      <div className="grid grid-cols-3 gap-2 sm:col-span-2">
        <label className="flex flex-col gap-1">
          <span className="text-11 font-medium text-muted-foreground">Volume</span>
          <input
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
            className="h-7 px-2 rounded-md border border-border bg-surface text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-11 font-medium text-muted-foreground">Number</span>
          <input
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
            className="h-7 px-2 rounded-md border border-border bg-surface text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-11 font-medium text-muted-foreground">Pages</span>
          <input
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
            className="h-7 px-2 rounded-md border border-border bg-surface font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">DOI</span>
        <input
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
          className="h-7 px-2 rounded-md border border-border bg-surface font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-11 font-medium text-muted-foreground">URL</span>
        <input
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
          className={cn(
            'h-7 px-2 rounded-md border border-border bg-surface font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring',
          )}
        />
      </label>
    </div>
  );
}
