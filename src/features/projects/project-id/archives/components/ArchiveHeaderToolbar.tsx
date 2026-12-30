'use client';

import React from 'react';
import {
  Archive,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { cn } from '@/shared/lib/utils';

export interface ArchiveHeaderToolbarProps {
  totalCount: number;
  searchInput: string;
  priorityFilter: string | null;
  selectedCount: number;
  isMutating: boolean;
  canMoveToTrash?: boolean;
  onSearchChange: (value: string) => void;
  onPriorityFilterChange: (priority: string | null) => void;
  onClearSelection: () => void;
  onBulkRestore: () => void;
  onBulkDelete: () => void;
}

export function ArchiveHeaderToolbar({
  totalCount,
  selectedCount,
  isMutating,
  canMoveToTrash = true,
  onClearSelection,
  onBulkRestore,
  onBulkDelete,
}: ArchiveHeaderToolbarProps) {
  return (
    <header
      className="h-11 border-b border-border px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 bg-background shrink-0 text-13 w-full min-w-0 sticky top-0 z-20"
      style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
    >
      <div className="flex items-center gap-2 min-w-0 shrink-0">
        <Archive className="size-4 text-foreground shrink-0" />
        <h1 className="text-13 font-semibold tracking-tight text-foreground truncate">
          Archives
        </h1>
        {totalCount > 0 && (
          <span className="px-1.5 py-0.5 rounded text-11 font-mono font-medium text-muted-foreground bg-muted shrink-0 tabular-nums">
            {totalCount}
          </span>
        )}
      </div>

      <div className={cn('flex items-center gap-1.5 sm:gap-2 min-w-0 ml-auto')}>
        {selectedCount > 0 && (
          <>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                onClick={onClearSelection}
                aria-label="Clear selection"
                variant="ghost"
                size="sm"
                className="h-7 px-2 gap-1.5 text-12 font-medium text-foreground hover:bg-muted cursor-pointer"
              >
                <Checkbox
                  checked="indeterminate"
                  tabIndex={-1}
                  aria-hidden="true"
                  className="pointer-events-none"
                />
                <span className="font-mono text-11 tabular-nums">
                  {selectedCount} selected
                </span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isMutating}
                onClick={onBulkRestore}
                className="h-7 px-2 text-12 font-medium text-foreground hover:bg-muted gap-1.5 cursor-pointer"
              >
                <RotateCcw className="size-3.5 shrink-0" />
                <span className="hidden sm:inline">Restore</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isMutating || !canMoveToTrash}
                onClick={onBulkDelete}
                className="h-7 px-2 text-12 font-medium text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5 cursor-pointer"
              >
                <Trash2 className="size-3.5 shrink-0" />
                <span className="hidden sm:inline">Move to trash</span>
              </Button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
