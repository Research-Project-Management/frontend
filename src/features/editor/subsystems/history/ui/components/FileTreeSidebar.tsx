'use client';

import React from 'react';
import { FileText } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { toErrorProp } from '@/features/editor/domain/utils/type-guards';
import { cn } from '@/shared/lib/utils';

export interface FileTreeItem {
  path: string;
  status?: 'added' | 'modified' | 'deleted' | 'renamed' | 'unchanged';
  additions?: number;
  deletions?: number;
  isChanged?: boolean;
}

export interface FileTreeSidebarProps {
  files: FileTreeItem[];
  activeFilePath: string | null;
  onSelectFile: (path: string) => void;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

const FILE_SKELETON_WIDTHS = ['w-28', 'w-36', 'w-24', 'w-32', 'w-20', 'w-28'];

export function FileTreeSidebar({
  files,
  activeFilePath,
  onSelectFile,
  isLoading = false,
  error,
  onRetry,
}: FileTreeSidebarProps) {
  return (
    <aside
      aria-label="Snapshot files"
      className="w-full lg:w-64 lg:border-r border-border h-full flex flex-col bg-surface shrink-0 overflow-hidden select-none"
    >
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto px-2 pt-1 pb-2 space-y-0.5 sidebar-scrollbar">
        {isLoading ? (
          <div className="space-y-1 p-0.5">
            {FILE_SKELETON_WIDTHS.map((widthClass, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 px-2 py-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Skeleton className="size-3.5 rounded-sm shrink-0" />
                  <Skeleton className={cn('h-3.5 rounded-sm', widthClass)} />
                </div>
                <Skeleton className="h-3 w-7 rounded-sm shrink-0" />
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState
            isCompact
            title="Failed to load files"
            description="Could not load snapshot files."
            error={toErrorProp(error)}
            action={
              onRetry ? (
                <Button size="sm" variant="outline" onClick={onRetry} className="h-7 text-xs cursor-pointer">
                  Try again
                </Button>
              ) : undefined
            }
          />
        ) : files.length === 0 ? (
          <EmptyState
            isCompact
            variant="document"
            title="No files in version"
            description="This version does not contain any files."
          />
        ) : (
          files.map((file) => {
            const isActive = file.path === activeFilePath;
            const isDeleted = file.status === 'deleted';
            return (
              <Button variant="ghost"
                key={file.path}
                type="button"
                onClick={() => onSelectFile(file.path)}
                title={file.path}
                className={cn(
                  'h-8 px-2 py-0 gap-2 rounded-md text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2 w-full flex items-center justify-between text-left text-xs transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border',
                  isActive
                    ? 'bg-muted text-foreground font-medium'
                    : 'text-foreground/85 hover:bg-muted/60 hover:text-foreground',
                  isDeleted && !isActive && 'text-destructive',
                )}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileText
                    className={cn(
                      'size-3.5 shrink-0',
                      isDeleted ? 'text-destructive' : 'text-muted-foreground',
                      isActive && !isDeleted && 'text-foreground',
                    )}
                    strokeWidth={1.5}
                  />
                  <span
                    className={cn(
                      'font-mono truncate',
                      isDeleted && 'line-through decoration-destructive/60',
                    )}
                  >
                    {file.path.replace(/^\//, '')}
                  </span>
                </div>

                {file.isChanged && (
                  <span
                    className={cn(
                      'shrink-0 px-1.5 py-0.5 rounded text-12 font-medium leading-none border',
                      isDeleted
                        ? 'bg-destructive/10 text-destructive border-destructive/20'
                        : file.status === 'added'
                          ? 'bg-success/10 text-success border-success/20'
                          : 'bg-background text-foreground border-border',
                    )}
                  >
                    {isDeleted
                      ? 'Deleted'
                      : file.status === 'added'
                        ? 'Added'
                        : file.status === 'renamed'
                          ? 'Renamed'
                          : 'Edited'}
                  </span>
                )}
              </Button>
            );
          })
        )}
      </div>
    </aside>
  );
}
