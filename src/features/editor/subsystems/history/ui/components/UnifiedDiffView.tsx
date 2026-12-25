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

type FlatDiffRow =
  | { readonly kind: 'hunk-header'; readonly key: string; readonly hunk: DiffHunk }
  | { readonly kind: 'diff-line'; readonly key: string; readonly line: DiffLine };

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

const DiffLineRow = React.memo(function DiffLineRow({ line }: { line: DiffLine }) {
  const isAdded = line.type === 'added';
  const isDeleted = line.type === 'deleted';

  return (
    <div
      className={cn(
        'flex items-start px-2 py-0.5 leading-5 font-mono transition-colors',
        isAdded && 'bg-success/10 text-foreground',
        isDeleted && 'bg-destructive/10 text-foreground',
        !isAdded && !isDeleted && 'text-muted-foreground hover:bg-muted/30',
      )}
    >
      <div className="flex select-none text-12 text-foreground/75 w-16 shrink-0 justify-between pr-3 font-mono">
        <span className="w-7 text-right">{line.oldLineNumber || ''}</span>
        <span className="w-7 text-right">{line.newLineNumber || ''}</span>
      </div>

      <span
        className={cn(
          'w-4 select-none shrink-0 font-semibold',
          isAdded && 'text-success',
          isDeleted && 'text-destructive',
        )}
      >
        {isAdded ? '+' : isDeleted ? '-' : ' '}
      </span>

      <div className="flex-1 whitespace-pre-wrap break-all font-mono">
        {line.words && line.words.length > 0 && line.words.some((w) => w.type === 'unchanged')
          ? line.words.map((w, wIdx) => (
              <span
                key={wIdx}
                className={cn(
                  w.type === 'added' &&
                    'bg-success/20 text-foreground font-medium px-0.5 rounded-sm',
                  w.type === 'deleted' && 'bg-destructive/20 text-foreground px-0.5 rounded-sm',
                )}
              >
                {w.text}
              </span>
            ))
          : line.text || ' '}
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
  const flatRows = useMemo<FlatDiffRow[]>(() => {
    if (!fileDiff.hunks || fileDiff.hunks.length === 0) return [];
    const rows: FlatDiffRow[] = [];
    fileDiff.hunks.forEach((hunk, hIdx) => {
      if (hIdx > 0) {
        rows.push({ kind: 'hunk-header', key: `hunk-${hIdx}`, hunk });
      }
      hunk.lines.forEach((line, lIdx) => {
        rows.push({ kind: 'diff-line', key: `line-${hIdx}-${lIdx}`, line });
      });
    });
    return rows;
  }, [fileDiff.hunks]);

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
      className="h-full w-full overflow-y-auto py-2 bg-background font-mono text-13 select-text cursor-text"
    >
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
                className={row.kind === 'diff-line' ? 'border-b border-border/20' : undefined}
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
                  <DiffLineRow line={row.line} />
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
              <div key={row.key} className="border-b border-border/20">
                <DiffLineRow line={row.line} />
              </div>
            ),
          )}
        </div>
      ) : (
        fileDiff.hunks.map((hunk: DiffHunk, hIdx: number) => (
          <div key={hIdx} className="border-b last:border-b-0">
            {hIdx > 0 && <DiffHunkHeader hunk={hunk} />}
            <div className="divide-y divide-border/20">
              {hunk.lines.map((line: DiffLine, lIdx: number) => (
                <DiffLineRow key={lIdx} line={line} />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
});
