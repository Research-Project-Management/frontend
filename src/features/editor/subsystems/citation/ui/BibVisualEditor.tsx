'use client';

/**
 * BibVisualEditor.tsx
 *
 * Visual Form Editor for `.bib` files.
 *
 * Collaboration & Typing Invariants:
 * 1. Local draft map (`draft`) preserves spaces (`"Deep "`), `--`, `{...}`, and caret position
 *    during active typing with 0ms keystroke latency even on 1,000-entry `.bib` files.
 * 2. Commits on debounced pause (`400ms`) or `onBlur` using `replaceBibEntryInSource` to splice
 *    ONLY `[entry.rawStart, entry.rawEnd)` — never running `bibtex-tidy` over co-authors' entries!
 * 3. Full-file `formatBibtexContent` (`bibtex-tidy`) runs strictly on explicit "Format" button clicks.
 */

import React, { useMemo, useState, useCallback, useRef, useEffect } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import {
  appendBibEntryToSource,
  deleteBibEntryInSource,
  formatBibtexContent,
  parseBibDocument,
  replaceBibEntryInSource,
  serializeBibEntry,
  type BibFormEntry,
} from '@/features/editor/domain/latex/bib-parser';
import { BibEntryCardForm, type EntryDraftState } from './BibEntryCardForm';
import { Button } from '@/shared/components/ui/button';

const DRAFT_COMMIT_DEBOUNCE_MS = 400;

function cleanBibDisplayText(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/\\LaTeX\b/g, 'LaTeX')
    .replace(/\\TeX\b/g, 'TeX')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface BibVisualEditorProps {
  value: string;
  readOnly?: boolean;
  onChange: (nextBibtex: string) => void;
}

export function BibVisualEditor({
  value,
  readOnly = false,
  onChange,
}: BibVisualEditorProps) {
  const parsedDoc = useMemo(() => parseBibDocument(value), [value]);
  const [expandedId, setExpandedId] = useState<string | null>(
    () => parsedDoc.entries[0]?.id ?? null,
  );
  const [draft, setDraft] = useState<EntryDraftState | null>(null);

  const valueRef = useRef(value);
  const parsedDocRef = useRef(parsedDoc);
  const draftRef = useRef<EntryDraftState | null>(draft);
  useEffect(() => {
    valueRef.current = value;
    parsedDocRef.current = parsedDoc;
    draftRef.current = draft;
  }, [value, parsedDoc, draft]);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPendingTimer = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const flushDraftToSource = useCallback(
    (draftSnapshot: EntryDraftState | null, clearDraftAfterFlush: boolean): string => {
      clearPendingTimer();
      const latestValue = valueRef.current;
      if (readOnly || !draftSnapshot) {
        if (clearDraftAfterFlush) setDraft(null);
        return latestValue;
      }

      const latestParsed = parsedDocRef.current;
      const targetEntry =
        latestParsed.entries.find((e) => e.id === draftSnapshot.entryId) ??
        latestParsed.entries[draftSnapshot.entryIndex];

      if (!targetEntry) {
        if (clearDraftAfterFlush) setDraft(null);
        return latestValue;
      }

      const updatedFormEntry: BibFormEntry = {
        ...targetEntry,
        type: draftSnapshot.type,
        key: draftSnapshot.key,
        fields: draftSnapshot.fields,
      };
      const serializedBlock = serializeBibEntry(updatedFormEntry);
      const nextSource = replaceBibEntryInSource(
        latestValue,
        targetEntry.id,
        serializedBlock,
        latestParsed,
      );

      const resolvedEntryIdx = latestParsed.entries.indexOf(targetEntry);
      const nextComputedId =
        resolvedEntryIdx >= 0
          ? `bib-${resolvedEntryIdx}-${(draftSnapshot.key || '').trim() || 'entry'}`
          : draftSnapshot.entryId;

      if (nextComputedId !== draftSnapshot.entryId) {
        setExpandedId((prev) => (prev === draftSnapshot.entryId ? nextComputedId : prev));
        if (!clearDraftAfterFlush) {
          setDraft((prev) =>
            prev && prev.entryId === draftSnapshot.entryId
              ? { ...prev, entryId: nextComputedId }
              : prev,
          );
        }
      }

      if (clearDraftAfterFlush) {
        setDraft(null);
      }

      if (nextSource !== latestValue) {
        valueRef.current = nextSource;
        onChange(nextSource);
      }
      return nextSource;
    },
    [clearPendingTimer, onChange, readOnly],
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, []);

  const scheduleDraftUpdate = useCallback(
    (
      index: number,
      baseEntry: BibFormEntry,
      updater: (cur: EntryDraftState) => EntryDraftState,
      immediate = false,
    ) => {
      if (readOnly) return;

      if (draftRef.current && draftRef.current.entryId !== baseEntry.id) {
        flushDraftToSource(draftRef.current, true);
      }

      const seed: EntryDraftState =
        draftRef.current && draftRef.current.entryId === baseEntry.id
          ? draftRef.current
          : {
              entryIndex: index,
              entryId: baseEntry.id,
              type: baseEntry.type,
              key: baseEntry.key,
              fields: { ...baseEntry.fields },
            };

      const nextDraft = updater(seed);
      draftRef.current = nextDraft;
      setDraft(nextDraft);

      clearPendingTimer();
      if (immediate) {
        flushDraftToSource(nextDraft, false);
      } else {
        debounceTimerRef.current = setTimeout(() => {
          debounceTimerRef.current = null;
          flushDraftToSource(draftRef.current, false);
        }, DRAFT_COMMIT_DEBOUNCE_MS);
      }
    },
    [clearPendingTimer, flushDraftToSource, readOnly],
  );

  const handleFieldBlur = useCallback(() => {
    if (draftRef.current) {
      flushDraftToSource(draftRef.current, true);
    }
  }, [flushDraftToSource]);

  const handleToggleExpand = useCallback(
    (targetId: string, isCurrentlyExpanded: boolean) => {
      if (draftRef.current) {
        flushDraftToSource(draftRef.current, true);
      }
      setExpandedId(isCurrentlyExpanded ? null : targetId);
    },
    [flushDraftToSource],
  );

  const handleAddEntry = useCallback(() => {
    if (readOnly) return;
    const baseSource = flushDraftToSource(draftRef.current, true);
    const currentParsed = parseBibDocument(baseSource);
    const baseKey = `ref${new Date().getFullYear()}`;
    const existingKeys = new Set(currentParsed.entries.map((e) => e.key));
    let key = baseKey;
    let suffix = 1;
    while (existingKeys.has(key)) {
      key = `${baseKey}_${suffix++}`;
    }
    const newEntry: BibFormEntry = {
      id: `bib-${currentParsed.entries.length}-${key}`,
      type: 'article',
      key,
      fields: {
        title: '',
        author: '',
        year: String(new Date().getFullYear()),
        journal: '',
      },
    };
    const nextSource = appendBibEntryToSource(baseSource, serializeBibEntry(newEntry));
    onChange(nextSource);
    setExpandedId(newEntry.id);
  }, [flushDraftToSource, onChange, readOnly]);

  const handleDeleteEntry = useCallback(
    (entry: BibFormEntry, e: React.MouseEvent) => {
      e.stopPropagation();
      if (readOnly) return;
      if (draftRef.current?.entryId === entry.id) {
        clearPendingTimer();
        draftRef.current = null;
        setDraft(null);
      } else if (draftRef.current) {
        flushDraftToSource(draftRef.current, true);
      }
      const latestSource = valueRef.current;
      const nextSource = deleteBibEntryInSource(latestSource, entry.id);
      if (nextSource !== latestSource) {
        onChange(nextSource);
      }
    },
    [clearPendingTimer, flushDraftToSource, onChange, readOnly],
  );

  const handleFormatAll = useCallback(() => {
    if (readOnly) return;
    const flushedSource = flushDraftToSource(draftRef.current, true);
    const formatted = formatBibtexContent(flushedSource);
    if (formatted !== flushedSource) {
      onChange(formatted);
    }
  }, [flushDraftToSource, onChange, readOnly]);

  const entriesWithIndex = useMemo(() => {
    return parsedDoc.entries.map((entry, index) => {
      const effectiveEntry: BibFormEntry =
        draft && draft.entryId === entry.id
          ? { ...entry, type: draft.type, key: draft.key, fields: draft.fields }
          : entry;
      return { rawEntry: entry, entry: effectiveEntry, index };
    });
  }, [parsedDoc.entries, draft]);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-canvas text-foreground overflow-hidden">
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {!readOnly && (
          <div className="flex items-center justify-end gap-1.5">
            <Button variant="outline"
              type="button"
              onClick={handleFormatAll}
              className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal inline-flex items-center h-7 px-2.5 rounded-md border border-border bg-surface hover:bg-muted text-12 font-medium text-foreground transition-colors cursor-pointer"
              title="Format & Tidy BibTeX"
            >
              <span>Format</span>
            </Button>
            <Button
              type="button"
              onClick={handleAddEntry}
              className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-12 font-medium transition-colors cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>Add entry</span>
            </Button>
          </div>
        )}

        {entriesWithIndex.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center border border-dashed border-border rounded-lg bg-surface/40">
            <p className="text-12 text-muted-foreground">
              No BibTeX entries in this file yet.
            </p>
            {!readOnly && (
              <Button
                type="button"
                onClick={handleAddEntry}
                className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-3 whitespace-normal mt-3 inline-flex items-center gap-1 h-7 px-3 rounded-md bg-primary text-primary-foreground text-12 font-medium cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>Add first entry</span>
              </Button>
            )}
          </div>
        ) : (
          entriesWithIndex.map(({ rawEntry, entry, index }) => {
            const isExpanded = expandedId === rawEntry.id;
            const displayTitle = cleanBibDisplayText(entry.fields.title) || 'Untitled';
            const displayAuthor = cleanBibDisplayText(entry.fields.author);
            return (
              <div
                key={rawEntry.id}
                className="rounded-md border border-border bg-surface overflow-hidden"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handleToggleExpand(rawEntry.id, isExpanded)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleExpand(rawEntry.id, isExpanded);
                    }
                  }}
                  className="group flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-muted/40 cursor-pointer select-none"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {isExpanded ? (
                      <ChevronDown className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
                    ) : (
                      <ChevronRight className="size-3.5 text-muted-foreground shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-13 font-medium text-foreground truncate leading-snug">
                        {displayTitle}
                      </p>
                      <p className="text-11 text-muted-foreground truncate mt-0.5">
                        <span className="font-mono">{entry.key}</span>
                        {' · '}
                        <span>@{entry.type}</span>
                        {displayAuthor && ` · ${displayAuthor}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {entry.fields.year && (
                      <span className="text-12 text-muted-foreground tabular-nums">
                        {entry.fields.year}
                      </span>
                    )}
                    {!readOnly && (
                      <Button variant="ghost"
                        type="button"
                        onClick={(e) => handleDeleteEntry(rawEntry, e)}
                        aria-label={`Delete ${entry.key}`}
                        className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-1 text-inherit whitespace-normal p-1 rounded hover:bg-destructive/15 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <BibEntryCardForm
                    index={index}
                    rawEntry={rawEntry}
                    entry={entry}
                    readOnly={readOnly}
                    onUpdateDraft={scheduleDraftUpdate}
                    onFieldBlur={handleFieldBlur}
                  />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
