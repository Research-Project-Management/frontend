'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams } from 'next/navigation';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Archive,
  RotateCcw,
  Search,
  FileText,
  Trash2,
  Loader2,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { PlaneEmptyState } from '@/shared/components/ui/PlaneEmptyState';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import { useProjectArchives } from '../hooks/use-project-archives';
import {
  PROJECT_ARCHIVE_TABS,
  type ProjectArchiveTab,
} from '../types/archive.types';
import { cn } from '@/shared/lib/utils';

function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ProjectArchivesPage() {
  const params = useParams<{ projectId?: string }>();
  const projectId = params?.projectId || '';

  const [activeTab, setActiveTab] = useState<ProjectArchiveTab>('work-items');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Debounce server-side search (300ms) to avoid hammering DB under high concurrency
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const {
    workItems,
    pages,
    counts,
    isLoading,
    isError,
    error,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    restoreItems,
    isRestoring,
    deleteItems,
    isDeleting,
  } = useProjectArchives(projectId, activeTab, debouncedSearch);

  const isMutating = isRestoring || isDeleting;
  const activeRows = activeTab === 'work-items' ? workItems : pages;

  // Virtualized O(1) DOM windowing via @tanstack/react-virtual
  const rowVirtualizer = useVirtualizer({
    count: hasNextPage ? activeRows.length + 1 : activeRows.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 40,
    overscan: 10,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();

  // Auto-fetch next keyset cursor page when scrolling near the bottom (no "Load more" button)
  useEffect(() => {
    const lastItem = virtualItems[virtualItems.length - 1];
    if (!lastItem) return;
    if (
      lastItem.index >= activeRows.length - 8 &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      void fetchNextPage();
    }
  }, [
    virtualItems,
    activeRows.length,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  ]);

  const tabCounts = useMemo<Record<ProjectArchiveTab, number>>(
    () => ({
      'work-items': counts.workItems,
      pages: counts.pages,
    }),
    [counts.workItems, counts.pages],
  );

  const handleTabChange = (nextTab: ProjectArchiveTab) => {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    setSelectedIds(new Set());
  };

  const handleToggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allLoadedSelected =
    activeRows.length > 0 && selectedIds.size === activeRows.length;

  const handleToggleAll = () => {
    if (allLoadedSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(activeRows.map((row) => row.id)));
    }
  };

  const buildPayload = (ids: string[]) =>
    activeTab === 'work-items' ? { workItemIds: ids } : { pageIds: ids };

  const handleBulkRestore = () => {
    if (selectedIds.size === 0) return;
    restoreItems(buildPayload(Array.from(selectedIds)), {
      onSuccess: () => setSelectedIds(new Set()),
    });
  };

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return;
    deleteItems(buildPayload(Array.from(selectedIds)), {
      onSuccess: () => {
        setSelectedIds(new Set());
        setDeleteDialogOpen(false);
      },
    });
  };

  const handleRestoreSingle = (id: string) => {
    restoreItems(buildPayload([id]), {
      onSuccess: () => {
        setSelectedIds((prev) => {
          if (!prev.has(id)) return prev;
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      },
    });
  };

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden select-none">
      {/* 1. Top Header (matching Your Work) */}
      <header
        className="flex items-center justify-between gap-2 px-4 sm:px-6 h-11 border-b border-border bg-background sticky top-0 z-20 shrink-0 min-w-0"
        style={{ paddingLeft: 'max(1rem, var(--header-offset, 0px))' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Archive className="size-4 text-foreground shrink-0" />
          <h1 className="text-13 font-semibold text-foreground tracking-tight truncate">
            Archives
          </h1>
          {counts.total > 0 && (
            <span className="text-11 font-mono tabular-nums px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
              {counts.total}
            </span>
          )}
        </div>

        {/* Debounced Server-Side Search */}
        <div className="relative flex items-center shrink-0">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            aria-label="Search project archives"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search archives..."
            className="h-7 w-48 sm:w-64 pl-8 pr-2.5 rounded-md border border-border bg-background text-12 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors"
          />
        </div>
      </header>

      {/* 2. Sub-Navigation Toolbar (matching Your Work NavigationBar) */}
      <nav
        aria-label="Archive categories"
        className="flex items-center justify-between gap-2 border-b border-border px-4 sm:px-6 bg-background shrink-0 h-10 min-h-10 overflow-x-auto no-scrollbar"
      >
        <div className="flex items-center gap-1 h-full">
          {PROJECT_ARCHIVE_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            const count = tabCounts[tab.key];
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabChange(tab.key)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative flex h-full items-center gap-2 px-3.5 text-13 font-medium transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0',
                  isActive
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span>{tab.label}</span>
                {count > 0 && (
                  <span
                    className={cn(
                      'text-11 px-1.5 py-0.5 rounded-full font-medium leading-none tabular-nums',
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {count}
                  </span>
                )}
                {isActive && (
                  <div className="absolute -bottom-[1px] left-0 right-0 h-[2px] bg-primary" />
                )}
              </button>
            );
          })}
        </div>

        {/* Inline Selection Actions (when >= 1 row selected) */}
        {selectedIds.size > 0 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              aria-label="Clear selection"
              className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted text-12 font-medium text-foreground cursor-pointer transition-colors"
            >
              <Checkbox
                checked="indeterminate"
                tabIndex={-1}
                aria-hidden="true"
                className="pointer-events-none"
              />
              <span className="font-mono text-11 tabular-nums">
                {selectedIds.size} selected
              </span>
            </button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isMutating}
              onClick={handleBulkRestore}
              className="h-7 px-2.5 text-12 font-medium text-foreground hover:bg-muted gap-1.5 cursor-pointer"
            >
              <RotateCcw className="size-3.5 shrink-0" />
              <span>Restore</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isMutating}
              onClick={() => setDeleteDialogOpen(true)}
              className="h-7 px-2.5 text-12 font-medium text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5 cursor-pointer"
            >
              <Trash2 className="size-3.5 shrink-0" />
              <span>Delete</span>
            </Button>
          </div>
        )}
      </nav>

      {/* 3. Virtualized Infinite-Scroll List Body */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto min-h-0"
      >
        {isLoading ? (
          <div className="p-4 sm:p-6">
            <WorkspaceRowListSkeleton rows={8} />
          </div>
        ) : isError ? (
          <div className="p-8">
            <PlaneErrorState
              title="Failed to load project archives"
              description={error?.message || 'An unexpected error occurred.'}
            />
          </div>
        ) : activeRows.length === 0 ? (
          <div className="p-12">
            <PlaneEmptyState
              title={
                debouncedSearch
                  ? 'No matching archived items'
                  : activeTab === 'work-items'
                    ? 'No archived work items'
                    : 'No archived pages'
              }
              description={
                debouncedSearch
                  ? 'Try adjusting your search query.'
                  : activeTab === 'work-items'
                    ? 'Archived work items will appear here and can be restored anytime.'
                    : 'Archived pages will appear here and can be restored anytime.'
              }
            />
          </div>
        ) : (
          <div>
            {/* Sticky Select-all header row */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6 h-9 border-b border-border bg-background/95 backdrop-blur-xs text-11 font-medium text-muted-foreground">
              <div className="flex items-center gap-3 min-w-0">
                <Checkbox
                  checked={allLoadedSelected}
                  onCheckedChange={handleToggleAll}
                  aria-label="Select all loaded archived items"
                />
                <span>
                  {activeTab === 'work-items' ? 'Work item' : 'Page'}
                </span>
              </div>
              <span>Archived</span>
            </div>

            {/* Virtualized Row Window (O(1) DOM nodes for 3,000+ records) */}
            <div
              className="relative w-full"
              style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
            >
              {virtualItems.map((virtualRow) => {
                const isLoaderRow = virtualRow.index >= activeRows.length;

                if (isLoaderRow) {
                  return (
                    <div
                      key="archive-loader-row"
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      className="flex items-center justify-center gap-2 text-12 text-muted-foreground"
                    >
                      <Loader2 className="size-3.5 animate-spin shrink-0" />
                      <span>Loading more...</span>
                    </div>
                  );
                }

                if (activeTab === 'work-items') {
                  const item = workItems[virtualRow.index];
                  if (!item) return null;
                  const isSelected = selectedIds.has(item.id);

                  return (
                    <div
                      key={item.id}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      className={cn(
                        'group flex items-center justify-between gap-3 px-4 sm:px-6 border-b border-border transition-colors text-13',
                        isSelected
                          ? 'bg-primary/10'
                          : 'bg-background hover:bg-muted/50',
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => handleToggleRow(item.id)}
                          aria-label={`Select ${item.identifier || item.title}`}
                        />
                        {item.identifier && (
                          <span className="font-mono text-12 text-muted-foreground tabular-nums shrink-0">
                            {item.identifier}
                          </span>
                        )}
                        <span className="truncate text-foreground font-normal">
                          {item.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-11 font-mono tabular-nums text-muted-foreground">
                          {formatShortDate(item.archivedAt || item.updatedAt)}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isMutating}
                          onClick={() => handleRestoreSingle(item.id)}
                          className="h-6 px-2 text-11 font-medium gap-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer shadow-none"
                        >
                          <RotateCcw className="size-3 shrink-0" />
                          <span>Restore</span>
                        </Button>
                      </div>
                    </div>
                  );
                }

                const page = pages[virtualRow.index];
                if (!page) return null;
                const isSelected = selectedIds.has(page.id);

                return (
                  <div
                    key={page.id}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                    className={cn(
                      'group flex items-center justify-between gap-3 px-4 sm:px-6 border-b border-border transition-colors text-13',
                      isSelected
                        ? 'bg-primary/10'
                        : 'bg-background hover:bg-muted/50',
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => handleToggleRow(page.id)}
                        aria-label={`Select ${page.title}`}
                      />
                      <FileText className="size-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate text-foreground font-normal">
                        {page.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-11 font-mono tabular-nums text-muted-foreground">
                        {formatShortDate(page.updatedAt)}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => handleRestoreSingle(page.id)}
                        className="h-6 px-2 text-11 font-medium gap-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer shadow-none"
                      >
                        <RotateCcw className="size-3 shrink-0" />
                        <span>Restore</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <ConfirmDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title={`Permanently delete ${selectedIds.size} item(s)?`}
        description="This action cannot be undone. Selected archived items will be permanently removed."
        confirmLabel={`Delete ${selectedIds.size} item(s)`}
        loadingLabel="Deleting..."
        variant="destructive"
        isLoading={isDeleting}
        onConfirm={handleBulkDelete}
      />
    </div>
  );
}
