'use client';

import React, { useMemo, useState } from 'react';
import { Folder, Library, Loader2, Search, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { cleanText, formatAuthors } from '@/features/library/core/view-models/library.view-model';
import type { Collection, Item } from '@/features/library/types/core.types';
import { cn } from '@/shared/lib/utils';
import { Input } from '@/shared/components/ui/input';

interface RelatedSelectItemsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isLinking: boolean;
  collections: Collection[];
  collectionCounts: Record<string, number>;
  selectedCollectionFilter: string;
  onSelectCollectionFilter: (collectionId: string) => void;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  availableItems: Item[];
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  selectedTargetIds: ReadonlySet<string>;
  onToggleSelect: (id: string) => void;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

export function RelatedSelectItemsDialog({
  open,
  onOpenChange,
  isLinking,
  collections,
  collectionCounts,
  selectedCollectionFilter,
  onSelectCollectionFilter,
  searchQuery,
  onSearchQueryChange,
  availableItems,
  hasMore,
  isLoadingMore,
  onLoadMore,
  selectedTargetIds,
  onToggleSelect,
  onConfirm,
  onCancel,
}: RelatedSelectItemsDialogProps) {
  const [collectionSearch, setCollectionSearch] = useState('');

  const filteredCollections = useMemo(() => {
    const q = collectionSearch.trim().toLowerCase();
    if (!q) return collections;
    return collections.filter((col) => col.name.toLowerCase().includes(q));
  }, [collections, collectionSearch]);

  const handleDialogKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && selectedTargetIds.size > 0 && !isLinking) {
      if (e.target instanceof Element && e.target.tagName === 'TEXTAREA') return;
      e.preventDefault();
      void onConfirm();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (isLinking) return;
        if (!v) setCollectionSearch('');
        onOpenChange(v);
      }}
    >
      <DialogContent
        onKeyDown={handleDialogKeyDown}
        className="sm:max-w-[760px] w-full sm:w-[92vw] h-[85vh] sm:h-[540px] max-h-[85vh] bg-background text-foreground p-0 gap-0 border border-border rounded-xl shadow-raised-200 overflow-hidden flex flex-col"
      >
        <DialogHeader className="px-5 py-3 border-b border-border bg-background shrink-0 flex flex-row items-center justify-between">
          <DialogTitle className="text-14 font-semibold text-foreground tracking-tight">
            Select Items
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 flex flex-col sm:flex-row min-h-0 overflow-hidden">
          {/* Left Sidebar: Library & Collections */}
          <div className="w-full sm:w-52 shrink-0 border-b sm:border-b-0 sm:border-r border-border bg-muted/15 flex flex-col min-h-0 select-none">
            {collections.length > 6 && (
              <div className="px-2 pt-2 pb-1 hidden sm:block">
                <div className="flex items-center gap-1.5 px-2 h-7 rounded-md border border-border bg-background">
                  <Search className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
                  <Input
                    type="text"
                    value={collectionSearch}
                    onChange={(e) => setCollectionSearch(e.target.value)}
                    placeholder="Filter collections..."
                    aria-label="Filter collections"
                    className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 bg-transparent text-11 text-foreground placeholder:text-muted-foreground outline-none border-none"
                  />
                  {collectionSearch && (
                    <Button variant="ghost"
                      type="button"
                      onClick={() => setCollectionSearch('')}
                      aria-label="Clear collection filter"
                      className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-4 flex items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="size-3" strokeWidth={1.5} />
                    </Button>
                  )}
                </div>
              </div>
            )}

            <div
              role="navigation"
              aria-label="Collections filter"
              className="flex-1 overflow-x-auto sm:overflow-y-auto p-2 gap-0.5 flex flex-row sm:flex-col thin-scrollbar shrink-0"
            >
              <Button variant="ghost"
                type="button"
                aria-pressed={selectedCollectionFilter === 'all'}
                onClick={() => onSelectCollectionFilter('all')}
                className={cn(
                  'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'text-left px-2.5 py-1.5 rounded-md text-12 flex items-center justify-between gap-2 cursor-pointer transition-colors select-none shrink-0 sm:shrink sm:w-full',
                  selectedCollectionFilter === 'all'
                    ? 'bg-muted text-foreground font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50 font-normal',
                )}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1 truncate">
                  <Library className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                  <span className="truncate">My Library</span>
                </div>
                {collectionCounts.all > 0 && (
                  <span className="text-11 font-mono text-muted-foreground tabular-nums shrink-0 ml-1">
                    {collectionCounts.all}
                  </span>
                )}
              </Button>

              {filteredCollections.map((col) => {
                const isSelected = selectedCollectionFilter === col.id;
                const count = collectionCounts[col.id] || 0;

                return (
                  <Button variant="ghost"
                    key={col.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectCollectionFilter(col.id)}
                    aria-label={`${col.name} (${count} items)`}
                    className={cn(
                      'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'text-left px-2.5 py-1.5 rounded-md text-12 flex items-center justify-between gap-2 cursor-pointer transition-colors select-none shrink-0 sm:shrink sm:w-full',
                      isSelected
                        ? 'bg-muted text-foreground font-medium'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50 font-normal',
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1 truncate">
                      <Folder className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                      <span className="truncate">{col.name}</span>
                    </div>
                    {count > 0 && (
                      <span className="text-11 font-mono text-muted-foreground tabular-nums shrink-0 ml-1">
                        {count}
                      </span>
                    )}
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Right Main Panel: Search Bar + References List */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-background">
            <div className="h-10 px-3.5 flex items-center gap-2 border-b border-border bg-background shrink-0">
              <Search
                className="size-3.5 text-muted-foreground shrink-0 pointer-events-none"
                strokeWidth={1.5}
              />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Search items by title, author, year..."
                aria-label="Search references"
                className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none border-none h-full"
              />
              {searchQuery && (
                <Button variant="ghost"
                  type="button"
                  onClick={() => onSearchQueryChange('')}
                  className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-5 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer transition-colors rounded"
                  aria-label="Clear search"
                >
                  <X className="size-3" strokeWidth={1.5} />
                </Button>
              )}
            </div>

            <div
              role="region"
              aria-label="Available references list"
              aria-live="polite"
              className="flex-1 overflow-y-auto px-2.5 py-2 min-h-0 thin-scrollbar"
            >
              {availableItems.length === 0 ? (
                <WorkspaceEmptyState
                  isCompact
                  variant="citations"
                  title="No references available"
                  description={
                    searchQuery || selectedCollectionFilter !== 'all'
                      ? 'No items match your search in this collection.'
                      : 'All available items in this collection are already linked.'
                  }
                  action={
                    searchQuery || selectedCollectionFilter !== 'all' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          onSearchQueryChange('');
                          onSelectCollectionFilter('all');
                        }}
                        className="h-7 text-12"
                      >
                        Reset filters
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="space-y-0.5">
                  {availableItems.map((targetItem) => {
                    const isChecked = selectedTargetIds.has(targetItem.id);
                    const cleanTitle = cleanText(targetItem.title) || 'Untitled Reference';
                    const rawAuthors =
                      targetItem.authors && targetItem.authors.length > 0
                        ? targetItem.authors
                        : targetItem.creators;
                    const authorSummary = rawAuthors ? formatAuthors(rawAuthors, 2) : '';
                    const displayAuthors =
                      authorSummary && authorSummary !== '—' ? authorSummary : '';

                    return (
                      <label
                        key={targetItem.id}
                        className={cn(
                          'group w-full text-left px-2.5 py-1.5 rounded-md flex items-center gap-3 cursor-pointer transition-colors duration-150 select-none',
                          isChecked
                            ? 'bg-muted text-foreground'
                            : 'hover:bg-muted/50 text-foreground',
                        )}
                      >
                        <div className="shrink-0 flex items-center">
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => onToggleSelect(targetItem.id)}
                            className="size-4 rounded border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                            aria-label={`Select ${cleanTitle}`}
                          />
                        </div>

                        <div className="min-w-0 flex-1 flex flex-col justify-center">
                          <p
                            className={cn(
                              'text-13 leading-snug truncate',
                              isChecked ? 'font-medium text-foreground' : 'font-normal text-foreground',
                            )}
                            title={cleanTitle}
                          >
                            {cleanTitle}
                          </p>
                          {displayAuthors && (
                            <p
                              className="text-11 text-muted-foreground truncate leading-tight mt-0.5 font-normal"
                              title={displayAuthors}
                            >
                              {displayAuthors}
                            </p>
                          )}
                        </div>

                        {targetItem.year ? (
                          <span className="shrink-0 text-12 font-mono text-muted-foreground tabular-nums select-none pl-2">
                            {targetItem.year}
                          </span>
                        ) : null}
                      </label>
                    );
                  })}

                  {hasMore && (
                    <div className="pt-2 pb-1 flex justify-center">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isLoadingMore}
                        onClick={onLoadMore}
                        className="h-7 px-3 text-11 gap-1.5 cursor-pointer"
                      >
                        {isLoadingMore && <Loader2 className="size-3 animate-spin shrink-0" />}
                        <span>{isLoadingMore ? 'Loading more...' : 'Load more references'}</span>
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-2.5 border-t border-border bg-background flex items-center justify-between gap-2 shrink-0 select-none">
          <div className="text-12 text-muted-foreground">
            {selectedTargetIds.size > 0 ? (
              <span className="font-medium text-foreground">
                {selectedTargetIds.size} {selectedTargetIds.size === 1 ? 'item' : 'items'} selected
              </span>
            ) : (
              <span className="text-11 text-muted-foreground/75">
                {availableItems.length} {availableItems.length === 1 ? 'reference' : 'references'} available
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={isLinking}
              className="h-8 px-3 text-12 font-medium rounded-md border-border bg-background hover:bg-muted text-foreground transition-colors cursor-pointer shadow-none"
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="default"
              disabled={selectedTargetIds.size === 0 || isLinking}
              onClick={() => void onConfirm()}
              className="h-8 px-4 text-12 font-medium rounded-md cursor-pointer shadow-none flex items-center gap-1.5"
            >
              {isLinking && <Loader2 className="size-3.5 animate-spin shrink-0" strokeWidth={1.5} />}
              <span>
                {isLinking
                  ? 'Linking...'
                  : selectedTargetIds.size > 0
                    ? `Link ${selectedTargetIds.size} ${selectedTargetIds.size === 1 ? 'Reference' : 'References'}`
                    : 'Link References'}
              </span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
