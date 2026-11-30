'use client';

/**
 * BibVisualEditor.tsx
 *
 * Overleaf-parity Visual Editor (Form View) for `.bib` files.
 *
 * Collaboration & Typing Invariants:
 * 1. Local draft map (`draft`) preserves spaces (`"Deep "`), `--`, `{...}`, and caret position
 *    during active typing with 0ms keystroke latency even on 1,000-entry `.bib` files.
 * 2. Commits on debounced pause (`400ms`) or `onBlur` using `replaceBibEntryInSource` to splice
 *    ONLY `[entry.rawStart, entry.rawEnd)` — never running `bibtex-tidy` over co-authors' entries!
 * 3. Full-file `formatBibtexContent` (`bibtex-tidy`) runs strictly on explicit "Format" button clicks.
 */

import React, { useMemo, useState, useCallback, useRef, useEffect } from 'react';
import { AlignLeft, ChevronDown, ChevronRight, Plus, Search, Trash2 } from 'lucide-react';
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

const DRAFT_COMMIT_DEBOUNCE_MS = 400;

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
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(
    () => parsedDoc.entries[0]?.id ?? null,
  );
  const [draft, setDraft] = useState<EntryDraftState | null>(null);

  const valueRef = useRef(value);
  valueRef.current = value;
  const parsedDocRef = useRef(parsedDoc);
  parsedDocRef.current = parsedDoc;
  const draftRef = useRef<EntryDraftState | null>(draft);
  draftRef.current = draft;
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

  const filteredWithIndex = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parsedDoc.entries
      .map((entry, index) => {
        const effectiveEntry: BibFormEntry =
          draft && (draft.entryId === entry.id || draft.entryIndex === index)
            ? { ...entry, type: draft.type, key: draft.key, fields: draft.fields }
            : entry;
        return { rawEntry: entry, entry: effectiveEntry, index };
      })
      .filter(({ entry }) => {
        if (!q) return true;
        return (
          entry.key.toLowerCase().includes(q) ||
          entry.type.toLowerCase().includes(q) ||
          (entry.fields.title ?? '').toLowerCase().includes(q) ||
          (entry.fields.author ?? '').toLowerCase().includes(q) ||
          (entry.fields.year ?? '').toLowerCase().includes(q)
        );
      });
  }, [parsedDoc.entries, draft, searchQuery]);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-canvas text-foreground overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-border bg-surface shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
            Bibliography ({parsedDoc.entries.length})
          </span>
          <div className="relative flex-1 max-w-xs">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Filter bibliography entries"
              placeholder="Filter by key, author, title..."
              className="w-full h-7 pl-8 pr-2.5 rounded-md border border-border bg-canvas text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!readOnly && (
            <>
              <button
                type="button"
                onClick={handleFormatAll}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-border bg-canvas hover:bg-muted text-xs font-medium text-foreground transition-colors cursor-pointer"
                title="Format & Tidy BibTeX"
              >
                <AlignLeft className="size-3.5 text-muted-foreground" />
                <span>Format</span>
              </button>
              <button
                type="button"
                onClick={handleAddEntry}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium transition-colors cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>Add entry</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {filteredWithIndex.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center border border-dashed border-border rounded-lg bg-surface/40">
            <p className="text-xs text-muted-foreground">
              {parsedDoc.entries.length === 0
                ? 'No BibTeX entries in this file yet.'
                : 'No entries match your filter.'}
            </p>
            {!readOnly && parsedDoc.entries.length === 0 && (
              <button
                type="button"
                onClick={handleAddEntry}
                className="mt-3 inline-flex items-center gap-1 h-7 px-3 rounded-md bg-primary text-primary-foreground text-xs font-medium cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>Add first entry</span>
              </button>
            )}
          </div>
        ) : (
          filteredWithIndex.map(({ rawEntry, entry, index }) => {
            const isExpanded = expandedId === rawEntry.id;
            return (
              <div
                key={`bib-card-${index}`}
                className="rounded-md border border-border bg-surface overflow-hidden"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handleToggleExpand(rawEntry.id, isExpanded)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleExpand(rawEntry.id, isExpanded);
                    }
                  }}
                  className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/40 cursor-pointer select-none"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {isExpanded ? (
                      <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-muted text-11 font-mono text-muted-foreground shrink-0">
                      @{entry.type}
                    </span>
                    <span className="font-mono text-xs font-semibold text-foreground shrink-0">
                      {entry.key}
                    </span>
                    <span className="text-xs text-muted-foreground truncate">
                      {entry.fields.title || 'Untitled'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {entry.fields.year && (
                      <span className="text-11 text-muted-foreground font-mono">
                        {entry.fields.year}
                      </span>
                    )}
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={(e) => handleDeleteEntry(rawEntry, e)}
                        aria-label={`Delete ${entry.key}`}
                        className="p-1 rounded hover:bg-destructive/15 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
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
