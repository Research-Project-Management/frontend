'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Loader2 } from 'lucide-react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { itemKeys } from '@/features/projects/project-id/work-items/hooks/use-query';
import { workItemApi } from '@/features/projects/project-id/work-items/services/item.service';
import { ArchiveHeaderToolbar } from '../components/ArchiveHeaderToolbar';
import { ArchivedWorkItemModal } from '../components/ArchivedWorkItemModal';
import {
  ArchivedPageRow,
  ArchivedWorkItemRow,
} from '../components/ArchiveRowItem';
import { useProjectArchives } from '../hooks/use-project-archives';
import type {
  ArchivedWorkItem,
  ProjectArchiveTab,
} from '../types/archive.types';

export function ProjectArchivesPage() {
  const params = useParams<{ projectId?: string }>();
  const projectId = params?.projectId || '';
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<ProjectArchiveTab>('work-items');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [singleDeleteId, setSingleDeleteId] = useState<string | null>(null);
  const [activeWorkItem, setActiveWorkItem] = useState<ArchivedWorkItem | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [activeTab, debouncedSearch, priorityFilter, projectId]);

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

  const filteredWorkItems = useMemo(() => {
    if (!priorityFilter) return workItems;
    return workItems.filter(
      (item) => (item.priority || 'none').toLowerCase() === priorityFilter,
    );
  }, [workItems, priorityFilter]);

  const isMutating = isRestoring || isDeleting;
  const activeRows = activeTab === 'work-items' ? filteredWorkItems : pages;

  const rowVirtualizer = useVirtualizer({
    count: hasNextPage ? activeRows.length + 1 : activeRows.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 40,
    overscan: 10,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();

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

  const handleToggleRow = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allLoadedSelected =
    activeRows.length > 0 && selectedIds.size === activeRows.length;

  const handleToggleAll = () => {
    if (allLoadedSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(activeRows.map((row) => row.id)));
    }
  };

  const buildPayload = useCallback(
    (ids: string[]) =>
      activeTab === 'work-items' ? { workItemIds: ids } : { pageIds: ids },
    [activeTab],
  );

  const handleBulkRestore = () => {
    if (selectedIds.size === 0) return;
    restoreItems(buildPayload(Array.from(selectedIds)), {
      onSuccess: () => setSelectedIds(new Set()),
    });
  };

  const handleConfirmDelete = () => {
    const targetIds = singleDeleteId ? [singleDeleteId] : Array.from(selectedIds);
    if (targetIds.length === 0) return;
    deleteItems(buildPayload(targetIds), {
      onSuccess: () => {
        if (singleDeleteId) {
          setSelectedIds((prev) => {
            if (!prev.has(singleDeleteId)) return prev;
            const next = new Set(prev);
            next.delete(singleDeleteId);
            return next;
          });
          setSingleDeleteId(null);
        } else {
          setSelectedIds(new Set());
        }
        setDeleteDialogOpen(false);
      },
    });
  };

  const handleRestoreSingle = useCallback(
    (id: string) => {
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
    },
    [buildPayload, restoreItems],
  );

  const handleRequestSingleDelete = useCallback((id: string) => {
    setSingleDeleteId(id);
    setDeleteDialogOpen(true);
  }, []);

  const handlePrefetchWorkItem = useCallback(
    (id: string) => {
      void queryClient.prefetchQuery({
        queryKey: itemKeys.detail(id),
        queryFn: async () => {
          const res = await workItemApi.items.getById(id);
          return res.workItem;
        },
        staleTime: 30_000,
      });
    },
    [queryClient],
  );

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden select-none">
      <ArchiveHeaderToolbar
        activeTab={activeTab}
        tabCounts={tabCounts}
        searchInput={searchInput}
        priorityFilter={priorityFilter}
        selectedCount={selectedIds.size}
        isMutating={isMutating}
        onTabChange={handleTabChange}
        onSearchChange={setSearchInput}
        onPriorityFilterChange={setPriorityFilter}
        onClearSelection={() => setSelectedIds(new Set())}
        onBulkRestore={handleBulkRestore}
        onBulkDelete={() => setDeleteDialogOpen(true)}
      />

      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto min-h-0">
        {isLoading ? (
          <div className="p-4 sm:p-6">
            <WorkspaceRowListSkeleton rows={8} />
          </div>
        ) : isError ? (
          <div className="p-8">
            <WorkspaceErrorState
              title="Failed to load project archives"
              description={error?.message || 'An unexpected error occurred.'}
            />
          </div>
        ) : activeRows.length === 0 ? (
          <div className="p-12">
            <WorkspaceEmptyState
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
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 pl-[0.2rem] pr-4 sm:pr-6 h-9 border-b border-border bg-background/95 backdrop-blur-xs text-11 font-medium text-muted-foreground">
              <div className="flex items-center gap-[0.2rem] min-w-0 flex-1">
                <Checkbox
                  checked={allLoadedSelected}
                  onCheckedChange={handleToggleAll}
                  aria-label="Select all loaded archived items"
                />
                <span>
                  {activeTab === 'work-items' ? 'Work item' : 'Page'}
                </span>
              </div>

              {activeTab === 'work-items' ? (
                <div className="flex items-center gap-3 shrink-0">
                  <span className="hidden md:block w-[96px]">State</span>
                  <span className="hidden sm:block w-[82px]">Priority</span>
                  <span className="hidden sm:block w-10 text-center">Assignee</span>
                  <span className="w-[88px] text-right">Archived</span>
                  <span className="w-7" aria-hidden="true" />
                </div>
              ) : (
                <div className="flex items-center gap-3 shrink-0">
                  <span className="hidden md:block w-44">Path</span>
                  <span className="w-[88px] text-right">Archived</span>
                  <span className="w-7" aria-hidden="true" />
                </div>
              )}
            </div>

            <div
              className="relative w-full"
              style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
            >
              {virtualItems.map((virtualRow) => {
                const isLoaderRow = virtualRow.index >= activeRows.length;
                const rowStyle: React.CSSProperties = {
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                };

                if (isLoaderRow) {
                  return (
                    <div
                      key="archive-loader-row"
                      style={rowStyle}
                      className="flex items-center justify-center gap-2 text-12 text-muted-foreground"
                    >
                      <Loader2 className="size-3.5 animate-spin shrink-0" />
                      <span>Loading more...</span>
                    </div>
                  );
                }

                if (activeTab === 'work-items') {
                  const item = filteredWorkItems[virtualRow.index];
                  if (!item) return null;
                  return (
                    <ArchivedWorkItemRow
                      key={item.id}
                      item={item}
                      isSelected={selectedIds.has(item.id)}
                      isMutating={isMutating}
                      style={rowStyle}
                      onToggleSelect={handleToggleRow}
                      onOpenItem={setActiveWorkItem}
                      onPrefetchItem={handlePrefetchWorkItem}
                      onRestore={handleRestoreSingle}
                      onRequestDelete={handleRequestSingleDelete}
                    />
                  );
                }

                const page = pages[virtualRow.index];
                if (!page) return null;
                return (
                  <ArchivedPageRow
                    key={page.id}
                    projectId={projectId}
                    page={page}
                    isSelected={selectedIds.has(page.id)}
                    isMutating={isMutating}
                    style={rowStyle}
                    onToggleSelect={handleToggleRow}
                    onRestore={handleRestoreSingle}
                    onRequestDelete={handleRequestSingleDelete}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>

      <ArchivedWorkItemModal
        projectId={projectId}
        archivedItem={activeWorkItem}
        open={Boolean(activeWorkItem)}
        onOpenChange={(open) => {
          if (!open) setActiveWorkItem(null);
        }}
        onRestore={handleRestoreSingle}
        onRequestDelete={handleRequestSingleDelete}
      />

      <ConfirmDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          setDeleteDialogOpen(open);
          if (!open) setSingleDeleteId(null);
        }}
        title={`Permanently delete ${singleDeleteId ? 1 : selectedIds.size} item(s)?`}
        description="This action cannot be undone. Selected archived items will be permanently removed."
        confirmLabel={`Delete ${singleDeleteId ? 1 : selectedIds.size} item(s)`}
        loadingLabel="Deleting..."
        variant="destructive"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default ProjectArchivesPage;
