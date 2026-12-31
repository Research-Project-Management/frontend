'use client';

/**
 * UnifiedDiffView.tsx
 *
 * Unified single-column diff hunk viewer with line numbers, word-level token highlight,
 * and `@tanstack/react-virtual` row virtualization for large diffs (>= 80 rows).
 */

import React, { useMemo, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type {
  ProjectFileDiff,
  DiffHunk,
  DiffLine,
} from '@/features/editor/domain/types/history.types';

const HISTORY_DIFF_VIRTUAL_ROW_THRESHOLD = 80;

type InlineToken = {
  readonly type: 'unchanged' | 'added' | 'deleted';
  readonly text: string;
};

type InlineDiffRowData =
  | {
      readonly kind: 'unchanged' | 'added' | 'deleted';
      readonly lineNumber?: number;
      readonly text: string;
    }
  | {
      readonly kind: 'modified';
      readonly lineNumber?: number;
      readonly tokens: InlineToken[];
    };

type FlatDiffRow =
  | { readonly kind: 'hunk-header'; readonly key: string; readonly hunk: DiffHunk }
  | { readonly kind: 'diff-line'; readonly key: string; readonly row: InlineDiffRowData };

/**
 * Computes a minimal inline diff (common prefix + common suffix) between
 * an old line and a new line so edits render inline like Overleaf Track Changes.
 */
function computeInlineTokens(oldText: string, newText: string): InlineToken[] {
  if (oldText === newText) {
    return [{ type: 'unchanged', text: newText }];
  }

  let prefixLen = 0;
  const minLen = Math.min(oldText.length, newText.length);
  while (prefixLen < minLen && oldText[prefixLen] === newText[prefixLen]) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  const maxSuffix = minLen - prefixLen;
  while (
    suffixLen < maxSuffix &&
    oldText[oldText.length - 1 - suffixLen] === newText[newText.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }

  const tokens: InlineToken[] = [];
  if (prefixLen > 0) {
    tokens.push({ type: 'unchanged', text: oldText.slice(0, prefixLen) });
  }
  const deletedPart = oldText.slice(prefixLen, oldText.length - suffixLen);
  const addedPart = newText.slice(prefixLen, newText.length - suffixLen);
  if (deletedPart) {
    tokens.push({ type: 'deleted', text: deletedPart });
  }
  if (addedPart) {
    tokens.push({ type: 'added', text: addedPart });
  }
  if (suffixLen > 0) {
    tokens.push({ type: 'unchanged', text: oldText.slice(oldText.length - suffixLen) });
  }
  return tokens;
}

/**
 * Pairs adjacent deleted + added lines into single inline-modified rows
 * (Overleaf-style), while keeping pure additions and pure deletions intact.
 */
function buildInlineRows(lines: DiffLine[]): InlineDiffRowData[] {
  const result: InlineDiffRowData[] = [];
  let i = 0;

  while (i < lines.length) {
    const current = lines[i];
    if (!current) {
      i += 1;
      continue;
    }

    if (current.type === 'deleted') {
      const deletedRun: DiffLine[] = [];
      while (i < lines.length && lines[i]?.type === 'deleted') {
        deletedRun.push(lines[i]!);
        i += 1;
      }
      const addedRun: DiffLine[] = [];
      while (i < lines.length && lines[i]?.type === 'added') {
        addedRun.push(lines[i]!);
        i += 1;
      }

      const pairCount = Math.min(deletedRun.length, addedRun.length);
      for (let p = 0; p < pairCount; p += 1) {
        const del = deletedRun[p]!;
        const add = addedRun[p]!;
        result.push({
          kind: 'modified',
          lineNumber: add.newLineNumber ?? del.oldLineNumber,
          tokens: computeInlineTokens(del.text, add.text),
        });
      }
      for (let p = pairCount; p < deletedRun.length; p += 1) {
        const del = deletedRun[p]!;
        result.push({
          kind: 'deleted',
          lineNumber: del.oldLineNumber,
          text: del.text,
        });
      }
      for (let p = pairCount; p < addedRun.length; p += 1) {
        const add = addedRun[p]!;
        result.push({
          kind: 'added',
          lineNumber: add.newLineNumber,
          text: add.text,
        });
      }
      continue;
    }

    if (current.type === 'added') {
      result.push({
        kind: 'added',
        lineNumber: current.newLineNumber,
        text: current.text,
      });
    } else {
      result.push({
        kind: 'unchanged',
        lineNumber: current.newLineNumber ?? current.oldLineNumber,
        text: current.text,
      });
    }
    i += 1;
  }

  return result;
}

function formatHunkRange(hunk: DiffHunk): string {
  if (hunk.newLineCount > 0) {
    const start = hunk.newStartLine;
    const end = start + hunk.newLineCount - 1;
    return end > start ? `Lines ${start}–${end}` : `Line ${start}`;
  }
  const start = hunk.oldStartLine;
  const end = hunk.oldLineCount > 0 ? start + hunk.oldLineCount - 1 : start;
  return end > start ? `Lines ${start}–${end}` : `Line ${start}`;
}

export interface DiffHunkHeaderProps {
  hunk: DiffHunk;
  className?: string;
}

export const DiffHunkHeader = React.memo(function DiffHunkHeader({
  hunk,
  className,
}: DiffHunkHeaderProps) {
  return (
    <div
      className={cn(
        'bg-muted/70 px-3 py-1 text-muted-foreground font-medium text-12 flex items-center justify-between select-none border-y first:border-t-0',
        className,
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span>{formatHunkRange(hunk)}</span>
        {hunk.header && <span className="text-foreground/70 truncate max-w-xs">{hunk.header}</span>}
      </div>
    </div>
  );
});

const DiffLineRow = React.memo(function DiffLineRow({ row }: { row: InlineDiffRowData }) {
  const isAdded = row.kind === 'added';
  const isDeleted = row.kind === 'deleted';
  const isModified = row.kind === 'modified';

  const hasDeletedToken =
    isModified && row.tokens.some((t) => t.type === 'deleted');
  const hasAddedToken =
    isModified && row.tokens.some((t) => t.type === 'added');

  const barClass =
    isAdded || hasAddedToken
      ? 'border-l-2 border-success'
      : isDeleted || hasDeletedToken
        ? 'border-l-2 border-destructive'
        : 'border-l-2 border-transparent';

  return (
    <div className="flex items-stretch leading-5 font-mono transition-colors">
      <span className="w-10 shrink-0 select-none text-right pr-2.5 pl-1.5 py-0.5 text-12 font-mono tabular-nums text-muted-foreground">
        {row.lineNumber ?? ''}
      </span>

      <div
        className={cn(
          'flex-1 min-w-0 pl-2.5 pr-3 py-0.5 whitespace-pre-wrap break-all font-mono text-13',
          barClass,
          (isAdded || isDeleted || isModified)
            ? 'bg-muted/40 text-foreground'
            : 'text-foreground hover:bg-muted/25',
        )}
      >
        {isModified ? (
          row.tokens.map((token, idx) => (
            <span
              key={idx}
              className={cn(
                token.type === 'deleted' &&
                  'text-destructive line-through decoration-destructive/75 bg-destructive/10 rounded-xs',
                token.type === 'added' &&
                  'text-success bg-success/15 rounded-xs',
              )}
            >
              {token.text}
            </span>
          ))
        ) : isDeleted ? (
          <span className="text-destructive line-through decoration-destructive/75">
            {row.text || ' '}
          </span>
        ) : (
          row.text || ' '
        )}
      </div>
    </div>
  );
});

export interface UnifiedDiffViewProps {
  fileDiff: ProjectFileDiff;
}

export const UnifiedDiffView = React.memo(function UnifiedDiffView({
  fileDiff,
}: UnifiedDiffViewProps) {
  const inlineHunks = useMemo(
    () =>
      (fileDiff.hunks ?? []).map((hunk) => ({
        hunk,
        rows: buildInlineRows(hunk.lines),
      })),
    [fileDiff.hunks],
  );

  const flatRows = useMemo<FlatDiffRow[]>(() => {
    if (inlineHunks.length === 0) return [];
    const rows: FlatDiffRow[] = [];
    inlineHunks.forEach(({ hunk, rows: hunkRows }, hIdx) => {
      if (hIdx > 0) {
        rows.push({ kind: 'hunk-header', key: `hunk-${hIdx}`, hunk });
      }
      hunkRows.forEach((row, lIdx) => {
        rows.push({ kind: 'diff-line', key: `line-${hIdx}-${lIdx}`, row });
      });
    });
    return rows;
  }, [inlineHunks]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const shouldVirtualize = flatRows.length >= HISTORY_DIFF_VIRTUAL_ROW_THRESHOLD;
  const rowVirtualizer = useVirtualizer({
    count: flatRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (idx) => (flatRows[idx]?.kind === 'hunk-header' ? 28 : 24),
    overscan: 15,
    enabled: shouldVirtualize,
  });

  if (!fileDiff.hunks || fileDiff.hunks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-muted-foreground text-sm">
        <AlertCircle className="size-6 mb-2 opacity-50" />
        <p>No content differences for this file.</p>
      </div>
    );
  }

  const virtualItems = shouldVirtualize ? rowVirtualizer.getVirtualItems() : [];

  return (
    <div
      ref={scrollRef}
      className="h-full w-full overflow-y-auto bg-background font-mono text-13 select-text cursor-text"
    >
      <div className="relative min-h-full">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-muted/50"
        />
        <div className="relative">
          {shouldVirtualize && virtualItems.length > 0 ? (
            <div
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {virtualItems.map((virtualRow) => {
                const row = flatRows[virtualRow.index];
                if (!row) return null;
                return (
                  <div
                    key={row.key}
                    data-index={virtualRow.index}
                    ref={(el) => rowVirtualizer.measureElement(el)}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                  >
                    {row.kind === 'hunk-header' ? (
                      <DiffHunkHeader hunk={row.hunk} />
                    ) : (
                      <DiffLineRow row={row.row} />
                    )}
                  </div>
                );
              })}
            </div>
          ) : shouldVirtualize ? (
            <div>
              {flatRows.slice(0, HISTORY_DIFF_VIRTUAL_ROW_THRESHOLD).map((row) =>
                row.kind === 'hunk-header' ? (
                  <DiffHunkHeader key={row.key} hunk={row.hunk} />
                ) : (
                  <DiffLineRow key={row.key} row={row.row} />
                ),
              )}
            </div>
          ) : (
            inlineHunks.map(({ hunk, rows: hunkRows }, hIdx) => (
              <div key={hIdx}>
                {hIdx > 0 && <DiffHunkHeader hunk={hunk} />}
                <div>
                  {hunkRows.map((row, lIdx) => (
                    <DiffLineRow key={lIdx} row={row} />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
});
