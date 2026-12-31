'use client';

import React, { useMemo } from 'react';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { toErrorProp } from '@/features/editor/domain/utils/type-guards';
import type { ProjectDiffResponse } from '@/features/editor/domain/types/history.types';
import { UnifiedDiffView } from './UnifiedDiffView';

export interface DiffPaneProps {
  diffData: ProjectDiffResponse | null | undefined;
  isLoadingDiff: boolean;
  error?: unknown;
  onRetry?: () => void;
  activeFilePath: string | null;
  selectedBaseVersion: number | null;
  selectedTargetVersion: number | null;
  onRestoreSingleFile: (version?: number) => void;
  isRestoringSingleFile?: boolean;
  confirmingFileRestore: boolean;
  setConfirmingFileRestore: (confirming: boolean) => void;
  canRestoreFile?: boolean;
}

const DIFF_LINE_WIDTHS = [
  '58%',
  '72%',
  '40%',
  '82%',
  '64%',
  '32%',
  '76%',
  '54%',
  '68%',
  '36%',
  '80%',
  '48%',
  '60%',
  '42%',
];

export function DiffPane({
  diffData,
  isLoadingDiff,
  error,
  onRetry,
  activeFilePath,
  selectedBaseVersion,
  selectedTargetVersion,
}: DiffPaneProps) {
  const activeFileDiff = useMemo(() => {
    if (!diffData?.files || diffData.files.length === 0) return null;
    if (activeFilePath) {
      const normalizedActive = activeFilePath.replace(/^\/+/, '');
      const match = diffData.files.find(
        (f) => f.path.replace(/^\/+/, '') === normalizedActive,
      );
      if (match) return match;
    }
    return diffData.files[0] || null;
  }, [diffData, activeFilePath]);

  if (isLoadingDiff) {
    return (
      <main className="flex-1 flex flex-col overflow-hidden bg-background min-w-0">
        <div className="flex-1 overflow-hidden p-4 space-y-2">
          {DIFF_LINE_WIDTHS.map((width, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <Skeleton className="h-3 w-7 rounded-sm shrink-0 opacity-60" />
              <Skeleton className="h-3 w-7 rounded-sm shrink-0 opacity-40" />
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
          title="Failed to load diff"
          description="Could not compute differences between the selected versions."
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

  if (!diffData || diffData.files.length === 0) {
    return (
      <main className="flex-1 flex flex-col overflow-hidden bg-background min-w-0">
        <EmptyState
          variant="document"
          title="No differences detected"
          description={
            selectedTargetVersion != null && selectedBaseVersion != null
              ? 'The selected versions have identical files.'
              : 'Select two versions to compare changes.'
          }
        />
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col overflow-hidden bg-background min-w-0">
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Diff Viewer Area */}
        <div className="flex-1 overflow-hidden min-h-0">
          {!activeFileDiff ? (
            <EmptyState
              isCompact
              variant="document"
              title="No file selected"
              description="Select a file from the left tree to view changes."
            />
          ) : (
            <UnifiedDiffView fileDiff={activeFileDiff} />
          )}
        </div>
      </div>
    </main>
  );
}
