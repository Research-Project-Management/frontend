'use client';

import React from 'react';
import { Check, ListFilter, Loader2, Search, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Input } from '@/shared/components/ui/input';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import type { Item } from '@/features/library/types/core.types';

export type ImportPersonalSortBy =
  | 'default'
  | 'year-desc'
  | 'year-asc'
  | 'title-asc'
  | 'author-asc';

export interface IndexedPersonalItemMeta {
  titleLower: string;
  authorText: string;
  isAlreadyInProject: boolean;
}

interface ImportPersonalListPaneProps {
  search: string;
  onSearchChange: (val: string) => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  isLoading: boolean;
  items: Item[];
  indexedMeta: ReadonlyMap<string, IndexedPersonalItemMeta>;
  activeItemId: string | null;
  selectedIdsSet: ReadonlySet<string>;
  selectableCount: number;
  isAllSelectableSelected: boolean;
  sortBy: ImportPersonalSortBy;
  onSortChange: (sort: ImportPersonalSortBy) => void;
  onToggleSelectAll: () => void;
  onFocusItem: (item: Item) => void;
  onToggleCheck: (id: string, isAlreadyInProject: boolean) => void;
  onQuickImportItem: (item: Item, isAlreadyInProject: boolean) => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  remainingCount?: number;
  onLoadMore?: () => void;
}

const SORT_OPTIONS: Array<{ id: ImportPersonalSortBy; label: string }> = [
  { id: 'default', label: 'Default' },
  { id: 'year-desc', label: 'Year (Newest)' },
  { id: 'year-asc', label: 'Year (Oldest)' },
  { id: 'title-asc', label: 'Title (A-Z)' },
  { id: 'author-asc', label: 'Author (A-Z)' },
];

export function ImportPersonalListPane({
  search,
  onSearchChange,
  onKeyDown,
  searchInputRef,
  isLoading,
  items,
  indexedMeta,
  activeItemId,
  selectedIdsSet,
  selectableCount,
  isAllSelectableSelected,
  sortBy,
  onSortChange,
  onToggleSelectAll,
  onFocusItem,
  onToggleCheck,
  onQuickImportItem,
  hasMore = false,
  isLoadingMore = false,
  remainingCount = 0,
  onLoadMore,
}: ImportPersonalListPaneProps) {
  return (
    <div className="w-full flex-1 flex flex-col min-h-0 bg-background h-full overflow-hidden">
      {/* Search Header with Sort Icon Button — matching CitationPickerListPane */}
      <div className="px-4 py-2 shrink-0 flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            ref={searchInputRef}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={onKeyDown}
            aria-label="Search references"
            placeholder="Search references..."
            className="pl-8 pr-7 h-8 text-xs bg-background border-border text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:border-border focus:outline-none shadow-none rounded-md"
          />
          {search && (
            <Button variant="ghost"
              type="button"
              onClick={() => {
                onSearchChange('');
                searchInputRef.current?.focus();
              }}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0.5 text-inherit hover:bg-transparent hover:bg-muted absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer after:absolute after:-inset-1.5 after:content-['']"
              aria-label="Clear search"
            >
              <X className="size-3" />
            </Button>
          )}
        </div>

        {selectableCount > 1 && (
          <Button variant="ghost"
            type="button"
            onClick={onToggleSelectAll}
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent hover:bg-background h-8 px-2.5 shrink-0 flex items-center justify-center rounded-md border border-border bg-background text-11 font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border whitespace-nowrap"
          >
            {isAllSelectableSelected ? 'Clear' : 'Select all'}
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost"
              type="button"
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-background size-8 shrink-0 flex items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border"
              title="Sort references"
              aria-label="Sort references"
            >
              <ListFilter className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44 text-xs">
            <DropdownMenuLabel className="text-11 font-medium text-muted-foreground px-2 py-1">
              Sort by
            </DropdownMenuLabel>
            {SORT_OPTIONS.map((opt) => (
              <DropdownMenuItem
                key={opt.id}
                onClick={() => onSortChange(opt.id)}
                className="flex items-center justify-between text-xs cursor-pointer"
              >
                <span>{opt.label}</span>
                {sortBy === opt.id && <Check className="size-3.5 text-primary" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Reference Cards Stream */}
      <div
        role="listbox"
        aria-label="Personal library references"
        aria-activedescendant={activeItemId ? `personal-ref-${activeItemId}` : undefined}
        className="flex-1 min-h-0 overflow-y-auto px-4 py-2 flex flex-col sidebar-scrollbar"
      >
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {items.length} references found
        </div>

        {isLoading && (
          <div className="space-y-2 py-1">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="p-3 rounded-md border border-border/60 bg-card space-y-2"
              >
                <Skeleton className="h-3.5 w-3/4 rounded-sm" />
                <div className="flex items-center gap-2">
                  <Skeleton className="h-3 w-28 rounded-sm" />
                  <Skeleton className="h-3 w-12 rounded-sm" />
                </div>
                <Skeleton className="h-3 w-1/2 rounded-sm opacity-70" />
              </div>
            ))}
          </div>
        )}

        {!isLoading && items.length === 0 && (
          <div className="h-full flex-1 flex items-center justify-center px-4">
            <WorkspaceEmptyState
              variant={search.trim() ? 'search' : 'citations'}
              isCompact
              title="No references found"
              description={
                search.trim()
                  ? `No papers match "${search.trim()}". Try searching by author, title or DOI.`
                  : 'No references found in this collection.'
              }
            />
          </div>
        )}

        {!isLoading && items.length > 0 && (
          <div className="space-y-1">
            {items.map((item, idx) => {
              const meta = indexedMeta.get(item.id);
              const isAlreadyInProject = Boolean(meta?.isAlreadyInProject);
              const authorText = meta?.authorText || '';
              const isFocused = activeItemId === item.id;
              const isChecked = selectedIdsSet.has(item.id);
              const venue = item.publicationTitle || item.publisher || '';
              const metaLine = [authorText, item.year ? String(item.year) : '', venue]
                .filter(Boolean)
                .join(' · ');

              return (
                <div
                  key={item.id}
                  id={`personal-ref-${item.id}`}
                  role="option"
                  tabIndex={0}
                  data-index={idx}
                  aria-selected={isFocused}
                  aria-checked={isChecked}
                  onClick={() => onFocusItem(item)}
                  onDoubleClick={() => onQuickImportItem(item, isAlreadyInProject)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onQuickImportItem(item, isAlreadyInProject);
                    } else if (e.key === ' ') {
                      e.preventDefault();
                      onToggleCheck(item.id, isAlreadyInProject);
                    }
                  }}
                  className={cn(
                    'group flex flex-col gap-1 p-2.5 rounded-md cursor-pointer transition-colors border text-left select-none outline-none focus-visible:ring-1 focus-visible:ring-border',
                    isFocused
                      ? 'bg-muted border-border text-foreground'
                      : isChecked
                        ? 'bg-muted/50 border-transparent text-foreground'
                        : 'border-transparent hover:bg-muted/60 text-foreground',
                    isAlreadyInProject && 'opacity-65',
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <Checkbox
                      checked={isChecked}
                      disabled={isAlreadyInProject}
                      onCheckedChange={() => onToggleCheck(item.id, isAlreadyInProject)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Select ${item.title || 'Untitled Reference'}`}
                      className="size-3.5 mt-0.5 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-13 font-medium line-clamp-2 leading-snug text-foreground">
                          {item.title || 'Untitled Reference'}
                        </p>
                        {isAlreadyInProject && (
                          <span className="shrink-0 rounded-sm border border-border/60 bg-muted/60 px-1.5 py-0.5 text-10 font-medium text-muted-foreground leading-none mt-0.5">
                            Added
                          </span>
                        )}
                      </div>

                      {metaLine && (
                        <p className="text-12 text-muted-foreground truncate leading-normal pt-0.5">
                          {metaLine}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {hasMore && onLoadMore && (
              <div className="pt-2 pb-1 flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isLoadingMore}
                  onClick={onLoadMore}
                  className="h-8 px-3 text-11 gap-1.5 cursor-pointer"
                >
                  {isLoadingMore && (
                    <Loader2 className="size-3.5 animate-spin shrink-0" />
                  )}
                  <span>
                    {isLoadingMore
                      ? 'Loading more references...'
                      : remainingCount > 0
                        ? `Load more references (${remainingCount} remaining)`
                        : 'Load more references'}
                  </span>
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
