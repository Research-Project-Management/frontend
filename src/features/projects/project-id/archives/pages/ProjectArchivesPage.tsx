'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Loader2 } from 'lucide-react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { itemKeys } from '@/features/projects/project-id/work-items/hooks/use-query';
import { workItemApi } from '@/features/projects/project-id/work-items/services/item.service';
import { ArchiveHeaderToolbar } from '../components/ArchiveHeaderToolbar';
import { ArchivedWorkItemModal } from '../components/ArchivedWorkItemModal';
import {
  ArchivedWorkItemRow,
} from '../components/ArchiveRowItem';
import { useProjectArchives } from '../hooks/use-project-archives';
import { useProjectDetails } from '@/features/projects/shell/hooks/use-project';
import { isPersonalSpaceId, resolveCanonicalSpaceId } from '@/shared/lib/space-scope';
import { hasProjectPermission, PROJECT_PERMISSION } from '@/features/projects/shell/utils/project-permission.util';
import type {
  ArchivedWorkItem,
} from '../types/archive.types';

export function ProjectArchivesPage({ spaceId }: { spaceId?: string } = {}) {
  const params = useParams<{ spaceId?: string }>();
  const projectId = resolveCanonicalSpaceId(spaceId || params?.spaceId);
  const isPersonalSpace = isPersonalSpaceId(projectId);
  const { permissions } = useProjectDetails(isPersonalSpace ? '' : projectId);
  const canMoveToTrash = isPersonalSpace || hasProjectPermission(
    permissions,
    PROJECT_PERMISSION.PROJECT_MANAGE_SETTINGS,
  );
  const queryClient = useQueryClient();

  const activeTab = 'work-items' as const;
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
  const activeRows = filteredWorkItems;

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
    (ids: string[]) => ({ workItemIds: ids }),
    [],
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
        totalCount={counts.workItems}
        searchInput={searchInput}
        priorityFilter={priorityFilter}
        selectedCount={selectedIds.size}
        isMutating={isMutating}
        canMoveToTrash={canMoveToTrash}
        onSearchChange={setSearchInput}
        onPriorityFilterChange={setPriorityFilter}
        onClearSelection={() => setSelectedIds(new Set())}
        onBulkRestore={handleBulkRestore}
        onBulkDelete={() => {
          if (canMoveToTrash) setDeleteDialogOpen(true);
        }}
      />

      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto min-h-0">
        {isLoading ? (
          <div className="p-4 sm:p-6">
            <WorkspaceRowListSkeleton rows={8} />
          </div>
        ) : isError ? (
          <div className="p-8">
            <ErrorState
              title="Failed to load project archives"
              description={error?.message || 'An unexpected error occurred.'}
            />
          </div>
        ) : activeRows.length === 0 ? (
          <div className="flex h-full min-h-[50vh] items-center justify-center p-6">
            <EmptyState
              title={
                debouncedSearch
                  ? 'No matching archived items'
                  : 'No archived work items'
              }
              description={
                debouncedSearch
                  ? 'Try adjusting your search query.'
                  : 'Archived work items will appear here and can be restored anytime.'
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
                <span>Work item</span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="hidden md:block w-[96px]">State</span>
                <span className="hidden sm:block w-[82px]">Priority</span>
                <span className="hidden sm:block w-10 text-center">Assignee</span>
                <span className="w-[88px] text-right">Archived</span>
                <span className="w-7" aria-hidden="true" />
              </div>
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

                return null;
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
        title={`Move ${singleDeleteId ? 1 : selectedIds.size} item(s) to trash?`}
        description="The selected work items will move to Work Item Trash and can be restored later."
        confirmLabel={`Move ${singleDeleteId ? 1 : selectedIds.size} item(s) to trash`}
        loadingLabel="Moving..."
        variant="destructive"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default ProjectArchivesPage;
