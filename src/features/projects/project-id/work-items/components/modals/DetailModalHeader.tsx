'use client';

import React from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  Copy,
  Link2,
  Loader2,
  MoreHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import type { Column } from '@/features/projects/project-id/work-items/types/item.types';

export interface DetailModalHeaderProps {
  columns: Column[];
  columnId: string;
  onColumnChange: (nextColumnId: string) => void;
  isArchived: boolean;
  isAutosaving: boolean;
  copiedLink: boolean;
  onCopyLink: () => void;
  isReadOnly: boolean;
  onDuplicate?: () => void;
  canArchive: boolean;
  onArchiveItem: () => void;
  onRestoreItem: () => void;
  onDelete?: () => void;
  onClose: () => void;
}

export function DetailModalHeader({
  columns,
  columnId,
  onColumnChange,
  isArchived,
  isAutosaving,
  copiedLink,
  onCopyLink,
  isReadOnly,
  onDuplicate,
  canArchive,
  onArchiveItem,
  onRestoreItem,
  onDelete,
  onClose,
}: DetailModalHeaderProps) {
  const activeColumn = columns.find((c) => c.id === columnId) ?? columns[0];

  return (
    <div className="flex items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 h-12 border-b border-border bg-background shrink-0">
      <div className="flex items-center gap-2 min-w-0 overflow-hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild disabled={isReadOnly || isArchived || columns.length === 0}>
            <Button
              type="button"
              aria-label="Change column"
              variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-medium text-foreground transition-colors cursor-pointer shrink-0 outline-none disabled:opacity-60 disabled:cursor-default"
            >
              <span
                className="size-2 rounded-full shrink-0"
                style={{ backgroundColor: activeColumn?.color || 'var(--state-unstarted)' }}
              />
              <span className="truncate max-w-[160px]">
                {activeColumn?.title || activeColumn?.name || 'Backlog'}
              </span>
              {!isArchived && !isReadOnly && (
                <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48 p-1">
            {columns.map((col) => {
              const isSelected = col.id === activeColumn?.id;
              return (
                <DropdownMenuItem
                  key={col.id}
                  onClick={() => onColumnChange(col.id)}
                  className="flex items-center justify-between gap-2 text-12 cursor-pointer rounded-md"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: col.color || 'var(--state-unstarted)' }}
                    />
                    <span className="truncate">{col.title || col.name}</span>
                  </span>
                  {isSelected && <Check className="size-3.5 shrink-0" />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>

        {isArchived && (
          <span className="px-1.5 py-0.5 rounded-sm text-11 font-medium bg-muted text-muted-foreground border border-border shrink-0">
            Archived
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {isAutosaving && (
          <span className="inline-flex items-center gap-1 px-2 text-11 text-muted-foreground select-none">
            <Loader2 className="size-3 animate-spin shrink-0" />
            <span className="hidden sm:inline">Saving...</span>
          </span>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer outline-none shrink-0 focus-visible:ring-1 focus-visible:ring-ring"
              aria-label="More actions"
            >
              <MoreHorizontal className="size-4 shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-44 rounded-md border border-border p-1 z-100 bg-popover shadow-overlay"
          >
            <DropdownMenuItem
              onClick={onCopyLink}
              className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
            >
              {copiedLink ? (
                <Check className="mr-2 size-3.5 shrink-0 text-foreground" />
              ) : (
                <Link2 className="mr-2 size-3.5 shrink-0 text-foreground" />
              )}
              <span>{copiedLink ? 'Copied link' : 'Copy link'}</span>
            </DropdownMenuItem>

            {!isReadOnly && !isArchived && onDuplicate && (
              <DropdownMenuItem
                onClick={onDuplicate}
                className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
              >
                <Copy className="mr-2 size-3.5 shrink-0 text-foreground" />
                <span>Duplicate</span>
              </DropdownMenuItem>
            )}

            {canArchive && (
              <DropdownMenuItem
                onClick={isArchived ? onRestoreItem : onArchiveItem}
                className="rounded-md py-1.5 text-12 text-foreground cursor-pointer"
              >
                {isArchived ? (
                  <>
                    <ArchiveRestore className="mr-2 size-3.5 shrink-0 text-foreground" />
                    <span>Restore</span>
                  </>
                ) : (
                  <>
                    <Archive className="mr-2 size-3.5 shrink-0 text-foreground" />
                    <span>Archive</span>
                  </>
                )}
              </DropdownMenuItem>
            )}

            {!isReadOnly && onDelete && (
              <>
                <DropdownMenuSeparator className="my-1" />
                <DropdownMenuItem
                  onClick={onDelete}
                  className="rounded-md py-1.5 text-12 text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer"
                >
                  <Trash2 className="mr-2 size-3.5 shrink-0 text-destructive" />
                  <span>Delete</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0 focus-visible:ring-1 focus-visible:ring-ring"
          onClick={onClose}
          title="Close (Esc)"
          aria-label="Close details"
        >
          <X className="size-4 shrink-0" />
        </Button>
      </div>
    </div>
  );
}
