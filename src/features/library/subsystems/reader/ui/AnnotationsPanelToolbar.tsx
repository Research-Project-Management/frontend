'use client';

import React from 'react';
import {
  X,
  Loader2,
  Search,
  Check,
  FileText,
  Download,
  User,
  ArrowUpDown,
  Filter,
  Trash2,
} from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

export interface AnnotationsPanelToolbarProps {
  paperId: string;
  annotationsCount: number;
  filteredCount: number;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  availableAuthors: string[];
  authorFilter: string;
  onAuthorFilterChange: (author: string) => void;
  typeFilter: string;
  onTypeFilterChange: (type: string) => void;
  sortBy: 'position' | 'newest' | 'oldest' | 'color';
  onSortByChange: (sort: 'position' | 'newest' | 'oldest' | 'color') => void;
  selectedIds: Set<string>;
  isImporting: boolean;
  isExtracting: boolean;
  onImportExternal?: () => Promise<unknown> | void;
  onBatchAddToNote?: (targetIds?: string[]) => void;
  onExtractNotes?: (itemId: string) => Promise<unknown> | void;
}

export function AnnotationsPanelToolbar({
  paperId,
  annotationsCount,
  filteredCount,
  searchQuery,
  onSearchQueryChange,
  availableAuthors,
  authorFilter,
  onAuthorFilterChange,
  typeFilter,
  onTypeFilterChange,
  sortBy,
  onSortByChange,
  selectedIds,
  isImporting,
  isExtracting,
  onImportExternal,
  onBatchAddToNote,
  onExtractNotes,
}: AnnotationsPanelToolbarProps) {
  return (
    <div className="border-b border-border p-2 bg-background space-y-1.5 shrink-0">
      <div className="flex items-center gap-1">
        <div className="relative flex-1 flex items-center min-w-0">
          <Search
            className="absolute left-2.5 size-3.5 text-foreground pointer-events-none shrink-0"
            strokeWidth={1.5}
          />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search highlights..."
            className="py-0 h-7 w-full rounded-md border border-border bg-background pl-8 pr-7 text-11 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors font-sans"
          />
          {searchQuery && (
            <Button variant="ghost"
              type="button"
              onClick={() => onSearchQueryChange('')}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted absolute right-1.5 flex size-4 items-center justify-center text-foreground hover:bg-muted rounded cursor-pointer transition-colors"
              aria-label="Clear search"
            >
              <X className="size-3 text-foreground" strokeWidth={1.5} />
            </Button>
          )}
        </div>

        {onImportExternal && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost"
                type="button"
                onClick={() => void onImportExternal()}
                disabled={isImporting}
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-background size-7 flex items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted active:bg-muted/80 disabled:opacity-50 disabled:pointer-events-none cursor-pointer transition-colors shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-primary"
                aria-label="Import embedded annotations"
              >
                {isImporting ? (
                  <Loader2
                    className="size-3.5 animate-spin text-foreground shrink-0"
                    strokeWidth={1.5}
                  />
                ) : (
                  <Download className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={4} className="text-11">
              Import embedded annotations from PDF
            </TooltipContent>
          </Tooltip>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost"
              type="button"
              onClick={() => {
                if (selectedIds.size > 0 && onBatchAddToNote) {
                  onBatchAddToNote(Array.from(selectedIds));
                } else if (onExtractNotes) {
                  void onExtractNotes(paperId);
                }
              }}
              disabled={isExtracting || annotationsCount === 0}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-background size-7 flex items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted active:bg-muted/80 disabled:opacity-50 disabled:pointer-events-none cursor-pointer transition-colors shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-primary"
              aria-label={
                selectedIds.size > 0
                  ? `Add ${selectedIds.size} selected highlights to Note`
                  : 'Extract all highlights into a Literature Note'
              }
            >
              {isExtracting ? (
                <Loader2
                  className="size-3.5 animate-spin text-foreground shrink-0"
                  strokeWidth={1.5}
                />
              ) : (
                <FileText className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={4} className="text-11">
            {selectedIds.size > 0
              ? `Add ${selectedIds.size} selected highlights to Note`
              : 'Add all highlights to Notes'}
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="flex items-center justify-between gap-1 text-10 text-muted-foreground px-0.5">
        <span>
          {filteredCount} of {annotationsCount} highlight
          {annotationsCount !== 1 ? 's' : ''}
        </span>

        <div className="flex items-center gap-1">
          {availableAuthors.length > 1 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost"
                  type="button"
                  className={cn(
                    'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1.5 text-inherit hover:bg-transparent hover:bg-background', 'h-5 px-1.5 flex items-center gap-1 rounded text-10 font-sans border border-border bg-background text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary',
                    authorFilter !== 'all' && 'bg-muted font-medium',
                  )}
                >
                  <User className="size-2.5 text-foreground shrink-0" strokeWidth={1.5} />
                  <span>{authorFilter === 'all' ? 'All' : 'Author'}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-32 text-xs p-1 bg-popover border border-border shadow-raised-200 rounded-md z-50 font-sans"
              >
                <DropdownMenuItem
                  onClick={() => onAuthorFilterChange('all')}
                  className="cursor-pointer text-11 flex items-center justify-between text-foreground"
                >
                  <span>All Authors</span>
                  {authorFilter === 'all' && (
                    <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                  )}
                </DropdownMenuItem>
                {availableAuthors.map((aid) => (
                  <DropdownMenuItem
                    key={aid}
                    onClick={() => onAuthorFilterChange(aid)}
                    className="cursor-pointer text-11 flex items-center justify-between font-mono text-foreground"
                  >
                    <span className="truncate max-w-[90px]">{aid.slice(0, 8)}</span>
                    {authorFilter === aid && (
                      <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost"
                    type="button"
                    className={cn(
                      'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted', 'size-5 flex items-center justify-center rounded text-10 font-sans text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary',
                      typeFilter !== 'all' && 'bg-muted font-medium',
                    )}
                    aria-label="Filter by annotation type"
                  >
                    <Filter className="size-3 text-foreground shrink-0" strokeWidth={1.5} />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={6} className="text-11">
                Filter by type
              </TooltipContent>
            </Tooltip>
            <DropdownMenuContent
              align="end"
              className="w-36 text-xs p-1 bg-popover border border-border shadow-raised-200 rounded-lg z-50 font-sans"
            >
              {(
                [
                  ['all', 'All Types'],
                  ['highlight', 'Highlights'],
                  ['underline', 'Underlines'],
                  ['note', 'Sticky Notes'],
                  ['rect', 'Area / Image'],
                  ['ink', 'Freehand Ink'],
                  ['text', 'Text Notes'],
                ] as const
              ).map(([val, label]) => (
                <DropdownMenuItem
                  key={val}
                  onClick={() => onTypeFilterChange(val)}
                  className="cursor-pointer text-11 flex items-center justify-between text-foreground"
                >
                  <span>{label}</span>
                  {typeFilter === val && (
                    <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost"
                    type="button"
                    className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-5 flex items-center justify-center text-10 font-sans text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary"
                    aria-label="Sort annotations"
                  >
                    <ArrowUpDown className="size-3 text-foreground shrink-0" strokeWidth={1.5} />
                  </Button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={6} className="text-11">
                Sort annotations
              </TooltipContent>
            </Tooltip>
            <DropdownMenuContent
              align="end"
              className="w-36 text-xs p-1 bg-popover border border-border shadow-raised-200 rounded-lg z-50 font-sans"
            >
              {(
                [
                  ['position', 'Document Order'],
                  ['newest', 'Newest First'],
                  ['oldest', 'Oldest First'],
                  ['color', 'By Color'],
                ] as const
              ).map(([val, label]) => (
                <DropdownMenuItem
                  key={val}
                  onClick={() => onSortByChange(val)}
                  className="cursor-pointer text-11 flex items-center justify-between text-foreground"
                >
                  <span>{label}</span>
                  {sortBy === val && (
                    <Check className="size-3 text-primary shrink-0" strokeWidth={1.5} />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}

export function AnnotationsSelectionBar({
  selectedIds,
  onBatchAddToNote,
  onBatchDelete,
  onClearSelection,
}: {
  selectedIds: Set<string>;
  onBatchAddToNote?: (targetIds?: string[]) => void;
  onBatchDelete?: (targetIds?: string[]) => Promise<void>;
  onClearSelection: () => void;
}) {
  if (selectedIds.size <= 1) return null;

  return (
    <div className="flex items-center justify-between px-2.5 py-1.5 bg-muted/60 border-b border-border text-11 text-foreground shrink-0 gap-2">
      <div className="flex items-center gap-1.5 font-medium shrink-0">
        <span className="flex size-4 items-center justify-center rounded bg-primary text-10 font-semibold tabular-nums text-primary-foreground">
          {selectedIds.size}
        </span>
        <span>selected</span>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap justify-end">
        {onBatchAddToNote && (
          <Button variant="ghost"
            type="button"
            onClick={() => onBatchAddToNote(Array.from(selectedIds))}
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1.5 text-inherit hover:bg-transparent hover:bg-background h-6 px-1.5 rounded text-10 font-medium text-foreground hover:bg-background border border-border transition-colors flex items-center gap-1 cursor-pointer"
          >
            <FileText className="size-3 shrink-0" strokeWidth={1.5} />
            <span>Add to Note</span>
          </Button>
        )}

        {onBatchDelete && (
          <Button variant="ghost"
            type="button"
            onClick={() => void onBatchDelete(Array.from(selectedIds))}
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1.5 text-inherit hover:bg-transparent hover:bg-destructive/10 h-6 px-1.5 rounded text-10 font-medium text-destructive hover:bg-destructive/10 border border-destructive/20 transition-colors flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="size-3 shrink-0 text-destructive" strokeWidth={1.5} />
            <span>Delete</span>
          </Button>
        )}

        <Button variant="ghost"
          type="button"
          onClick={onClearSelection}
          className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent text-10 text-muted-foreground hover:text-foreground hover:underline cursor-pointer ml-0.5"
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
