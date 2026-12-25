import React, { useMemo, useRef } from 'react';
import { useElementVirtualizer } from '@/features/editor/core';
import { Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { toErrorProp } from '@/features/editor/domain/utils/type-guards';
import type { ProjectSnapshotDetail } from '@/features/editor/domain/types/history.types';

const HISTORY_VIRTUAL_LINE_THRESHOLD = 80;

function findSnapshotFile(
  files: ProjectSnapshotDetail['files'] | undefined,
  filePath: string | null,
) {
  if (!files || !filePath) return undefined;
  return files[filePath] || files[`/${filePath}`] || files[filePath.replace(/^\//, '')];
}

function getSnapshotContent(
  entry: ProjectSnapshotDetail['files'][string] | undefined,
): string {
  if (!entry) return '';
  return typeof entry === 'string'
    ? entry
    : entry.content ?? (entry.lines ? entry.lines.join('\n') : '');
}

interface SnapshotFileViewProps {
  snapshot: ProjectSnapshotDetail | null | undefined;
  isLoading: boolean;
  error?: unknown;
  onRetry?: () => void;
  activeFile: string | null;
  version: number | null;
  versionLabel?: string | null;
  isRestoring: boolean;
  confirmRestore: boolean;
  onConfirmRestoreChange: (confirm: boolean) => void;
  onRestoreFile: (version: number) => void;
  canRestoreFile?: boolean;
}

const SNAPSHOT_LINE_WIDTHS = [
  '62%', '44%', '78%', '30%', '56%', '84%', '38%', '68%',
  '24%', '74%', '50%', '34%', '66%', '48%', '72%', '40%',
];

export function SnapshotFileView({
  snapshot,
  isLoading,
  error,
  onRetry,
  activeFile,
  version,
  versionLabel,
  isRestoring,
  confirmRestore,
  onConfirmRestoreChange,
  onRestoreFile,
  canRestoreFile = true,
}: SnapshotFileViewProps) {
  const fileEntry = findSnapshotFile(snapshot?.files, activeFile);
  const lines = useMemo(
    () => (activeFile && fileEntry ? getSnapshotContent(fileEntry).split('\n') : []),
    [activeFile, fileEntry],
  );

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const shouldVirtualize =
    !isLoading &&
    !error &&
    Boolean(activeFile && fileEntry) &&
    lines.length >= HISTORY_VIRTUAL_LINE_THRESHOLD;

  const rowVirtualizer = useElementVirtualizer({
    count: lines.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 24,
    overscan: 15,
    enabled: shouldVirtualize,
  });

  if (isLoading) {
    return (
      <main className="flex-1 flex flex-col overflow-hidden bg-background min-w-0">
        <div className="h-9 flex items-center justify-between px-3 bg-background border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <Skeleton className="size-3.5 rounded-sm shrink-0" />
            <Skeleton className="h-3.5 w-36 rounded-sm" />
            <Skeleton className="h-4 w-8 rounded-sm" />
          </div>
          <Skeleton className="h-7 w-28 rounded-md" />
        </div>
        <div className="flex-1 overflow-hidden p-4 space-y-2">
          {SNAPSHOT_LINE_WIDTHS.map((width, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <Skeleton className="h-3 w-7 rounded-sm shrink-0 opacity-60" />
              <Skeleton className="h-3.5 rounded-sm" style={{ width }} />
            </div>
          ))}
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex-1 flex flex-col overflow-hidden bg-background min-w-0">
        <ErrorState
          title="Failed to load snapshot"
          description={
            versionLabel
              ? `Could not load snapshot from ${versionLabel}.`
              : 'Could not load snapshot.'
          }
          error={toErrorProp(error)}
          action={
            onRetry ? (
              <Button size="sm" variant="outline" onClick={onRetry} className="h-8 text-xs cursor-pointer">
                Try again
              </Button>
            ) : undefined
          }
        />
      </main>
    );
  }

  if (!activeFile || !fileEntry) {
    return (
      <main className="flex-1 flex flex-col overflow-hidden bg-background min-w-0">
        <EmptyState
          variant="document"
          title="Select a file to inspect"
          description={
            versionLabel
              ? `Choose a file from the left tree to view its content from ${versionLabel}.`
              : 'Choose a version and file to inspect its snapshot.'
          }
        />
      </main>
    );
  }

  const virtualItems = shouldVirtualize ? rowVirtualizer.getVirtualItems() : [];

  return (
    <main className="flex-1 flex flex-col overflow-hidden bg-background min-w-0">
      <div className="h-9 flex items-center justify-end px-3 bg-background border-b border-border text-xs shrink-0 select-none gap-2 overflow-x-auto scrollbar-none">
        {version != null && canRestoreFile && (
          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant={confirmRestore ? 'destructive' : 'ghost'}
              size={confirmRestore ? 'sm' : 'icon'}
              title="Restore this version"
              aria-label={
                confirmRestore
                  ? `Confirm restore ${activeFile.split('/').pop() || 'file'}`
                  : 'Restore this version'
              }
              className={
                confirmRestore
                  ? 'h-7 px-2.5 text-xs gap-1.5 cursor-pointer font-medium'
                  : 'size-7 text-muted-foreground hover:text-foreground cursor-pointer'
              }
              disabled={isRestoring}
              onClick={() => {
                if (confirmRestore) {
                  onRestoreFile(version);
                } else {
                  onConfirmRestoreChange(true);
                }
              }}
            >
              {isRestoring ? (
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <RotateCcw className="size-3.5" />
              )}
              {confirmRestore && (
                <span>
                  Confirm restore {activeFile.split('/').pop() || 'file'}
                </span>
              )}
            </Button>
            {confirmRestore && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs cursor-pointer"
                onClick={() => onConfirmRestoreChange(false)}
              >
                Cancel
              </Button>
            )}
          </div>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-auto bg-background">
        {shouldVirtualize && virtualItems.length > 0 ? (
          <div
            className="font-mono text-xs leading-5"
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualItems.map((virtualRow) => {
              const lineText = lines[virtualRow.index] ?? '';
              return (
                <div
                  key={virtualRow.index}
                  data-index={virtualRow.index}
                  ref={(el) => rowVirtualizer.measureElement(el)}
                  className="flex items-start hover:bg-muted/30"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  <span className="w-12 shrink-0 select-none text-right pr-3 pl-2 py-0.5 text-muted-foreground/60 border-r border-border/50">
                    {virtualRow.index + 1}
                  </span>
                  <span className="flex-1 min-w-0 px-3 py-0.5 whitespace-pre-wrap break-words text-foreground">
                    {lineText || ' '}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <table className="w-full border-collapse font-mono text-xs leading-5">
            <tbody>
              {(shouldVirtualize ? lines.slice(0, HISTORY_VIRTUAL_LINE_THRESHOLD) : lines).map(
                (lineText, idx) => (
                  <tr key={idx} className="hover:bg-muted/30">
                    <td className="w-12 select-none text-right pr-3 pl-2 py-0.5 text-muted-foreground/60 border-r border-border/50 align-top">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-0.5 whitespace-pre-wrap break-words text-foreground">
                      {lineText || ' '}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
