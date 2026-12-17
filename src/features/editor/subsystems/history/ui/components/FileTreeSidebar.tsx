'use client';

import React from 'react';
import { FileText } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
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
      <div className="flex items-center justify-between px-3 py-2 border-b border-border shrink-0">
        <span className="text-xs font-semibold text-foreground tracking-tight">
          Files
        </span>
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto p-1.5 space-y-0.5 sidebar-scrollbar">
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
          <WorkspaceErrorState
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
          <WorkspaceEmptyState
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
                  'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left text-xs transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border',
                  isActive
                    ? 'bg-muted text-foreground font-medium'
                    : 'text-foreground/85 hover:bg-muted/60 hover:text-foreground',
                  isDeleted && !isActive && 'text-destructive/80',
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
                  <div className="flex items-center gap-1 shrink-0 font-mono text-10">
                    {isDeleted ? (
                      <span className="text-destructive font-medium">del</span>
                    ) : file.status === 'added' && !file.additions ? (
                      <span className="text-success font-medium">new</span>
                    ) : (
                      <>
                        {typeof file.additions === 'number' && file.additions > 0 && (
                          <span className="text-success">+{file.additions}</span>
                        )}
                        {typeof file.deletions === 'number' && file.deletions > 0 && (
                          <span className="text-destructive">-{file.deletions}</span>
                        )}
                        {!file.additions && !file.deletions && (
                          <span className="size-1.5 rounded-full bg-primary" title="Edited" />
                        )}
                      </>
                    )}
                  </div>
                )}
              </Button>
            );
          })
        )}
      </div>
    </aside>
  );
}
