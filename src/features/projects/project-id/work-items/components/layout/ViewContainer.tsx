'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { EmptyState } from '@/features/projects/project-id/work-items/components/views/EmptyState';
import { BoardView } from '@/features/projects/project-id/work-items/components/views/BoardView';
import {
  WorkspaceRowListSkeleton,
  WorkspaceViewTransition,
} from '@/shared/components/layout/WorkspaceSkeleton';

const ViewFallback = () => <WorkspaceRowListSkeleton variant="work-items" rows={10} />;

const ListView = dynamic(
  () => import('@/features/projects/project-id/work-items/components/views/ListView').then((m) => m.ListView),
  { ssr: false, loading: ViewFallback }
);
const TableView = dynamic(
  () => import('@/features/projects/project-id/work-items/components/views/TableView').then((m) => m.TableView),
  { ssr: false, loading: ViewFallback }
);
const CalendarView = dynamic(
  () => import('@/features/projects/project-id/work-items/components/views/CalendarView').then((m) => m.CalendarView),
  { ssr: false, loading: ViewFallback }
);
const TimelineView = dynamic(
  () => import('@/features/projects/project-id/work-items/components/views/TimelineView').then((m) => m.TimelineView),
  { ssr: false, loading: ViewFallback }
);

import type { ViewContainerProps } from '@/features/projects/project-id/work-items/types/item.types';
import { Button } from "@/shared/components/ui/button";

export type { ViewContainerProps };

export function ViewContainer({
  viewMode,
  isArchivedEmpty,
  isProjectEmpty,
  hasActiveFilters = false,
  hasNextPage = false,
  isFetchingNextPage = false,
  onLoadMore,
  onClearAllFilters,
  onDisableArchived,
  onCreateItemFromEmpty,
  isReadOnly,
  projectId,
  activeFilteredItems,
  itemsByColumnId,
  visibleColumns,
  columns,
  displayOptions,
  currentUserId,
  members,
  labels,
  labelMap,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onOpenAddDialog,
  onOpenEditDialog,
  onDeleteItem,
  onDuplicateItem,
  onMoveItem,
  onReorderItem,
  onQuickUpdateItem,
  onQuickUpdateItemFromCard,
  onAssignExistingItemsToDate,
  updateDisplayProperty,
  onDisplayOptionsChange,
}: ViewContainerProps) {
  if (isArchivedEmpty) {
    return (
      <WorkspaceEmptyState
        variant="archive"
        title="No archived work items"
        description="Archived work items appear here so active views stay focused."
        action={{
          label: 'Back to active items',
          onClick: onDisableArchived,
        }}
        className="flex-1 min-h-[400px]"
      />
    );
  }

  if (isProjectEmpty && viewMode !== 'calendar') {
    return (
      <EmptyState
        onCreateItem={onCreateItemFromEmpty}
        isReadOnly={isReadOnly}
      />
    );
  }

  if (hasActiveFilters && activeFilteredItems.length === 0 && viewMode !== 'calendar') {
    return (
      <EmptyState
        hasFilters={true}
        onClearFilters={onClearAllFilters}
        isReadOnly={isReadOnly}
      />
    );
  }

  return (
    <WorkspaceViewTransition className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden">
      {viewMode === 'list' && (
        <ListView
          items={activeFilteredItems}
          projectId={projectId}
          itemsByColumnId={itemsByColumnId}
          columns={visibleColumns}
          projectStates={columns}
          labelMap={labelMap}
          currentUserId={currentUserId}
          onAddItem={onOpenAddDialog}
          onEditItem={onOpenEditDialog}
          onDeleteItem={onDeleteItem}
          onDuplicateItem={onDuplicateItem}
          onMoveItem={onMoveItem}
          onReorderItem={onReorderItem}
          onUpdateItem={onQuickUpdateItem}
          isReadOnly={isReadOnly}
          selectedIds={selectedIds}
          onToggleSelect={onToggleSelect}
          onSelectAll={onSelectAll}
          displayOptions={displayOptions}
          members={members}
        />
      )}
      {viewMode === 'calendar' && (
        <CalendarView
          items={activeFilteredItems}
          columns={columns}
          projectId={projectId}
          members={members}
          displayOptions={displayOptions}
          onAddItem={onOpenAddDialog}
          onOpenItemDetail={onOpenEditDialog}
          onAssignExistingItems={onAssignExistingItemsToDate}
          onUpdateItem={onQuickUpdateItem}
          isReadOnly={isReadOnly}
        />
      )}
      {viewMode === 'table' && (
        <TableView
          items={activeFilteredItems}
          itemsByColumnId={itemsByColumnId}
          columns={visibleColumns}
          projectStates={columns}
          displayOptions={displayOptions}
          currentUserId={currentUserId}
          projectId={projectId}
          members={members}
          labels={labels}
          labelMap={labelMap}
          onAddItem={onOpenAddDialog}
          onEditItem={onOpenEditDialog}
          onDeleteItem={onDeleteItem}
          onDuplicateItem={onDuplicateItem}
          onMoveItem={onMoveItem}
          onUpdateItem={onQuickUpdateItemFromCard}
          selectedIds={selectedIds}
          onToggleSelect={onToggleSelect}
          onSelectAll={onSelectAll}
          isReadOnly={isReadOnly}
          onToggleDisplayProperty={updateDisplayProperty}
          onUpdateSort={
            onDisplayOptionsChange
              ? (orderBy, orderDirection) =>
                  onDisplayOptionsChange({
                    ...displayOptions,
                    orderBy,
                    orderDirection,
                  })
              : undefined
          }
        />
      )}
      {viewMode === 'timeline' && (
        <TimelineView
          items={activeFilteredItems}
          columns={columns}
          projectStates={columns}
          displayOptions={displayOptions}
          currentUserId={currentUserId}
          projectId={projectId}
          members={members}
          labels={labels}
          labelMap={labelMap}
          onAddItem={onOpenAddDialog}
          onEditItem={onOpenEditDialog}
          onDeleteItem={onDeleteItem}
          onDuplicateItem={onDuplicateItem}
          onMoveItem={onMoveItem}
          onReorderItem={onReorderItem}
          onUpdateItem={onQuickUpdateItem}
          selectedIds={selectedIds}
          onToggleSelect={onToggleSelect}
          isReadOnly={isReadOnly}
        />
      )}
      {(viewMode === 'board' || !['list', 'calendar', 'table', 'timeline'].includes(viewMode)) && (
        <BoardView
          items={activeFilteredItems}
          itemsByColumnId={itemsByColumnId}
          columns={visibleColumns}
          projectStates={columns}
          labelMap={labelMap}
          currentUserId={currentUserId}
          members={members}
          onAddItem={onOpenAddDialog}
          onEditItem={onOpenEditDialog}
          onDeleteItem={onDeleteItem}
          onDuplicateItem={onDuplicateItem}
          onMoveItem={onMoveItem}
          onReorderItem={onReorderItem}
          isReadOnly={isReadOnly}
          displayOptions={displayOptions}
          selectedIds={selectedIds}
          onToggleSelect={onToggleSelect}
          onUpdateItem={onQuickUpdateItem}
        />
      )}
      {hasNextPage && onLoadMore && (
        <div className="shrink-0 flex items-center justify-center border-t border-border bg-background/95 px-4 py-2">
          <Button
            type="button"
            onClick={onLoadMore}
            disabled={isFetchingNextPage}
            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-3 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-2 rounded-md border border-border bg-muted/50 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            {isFetchingNextPage ? 'Loading more work items...' : 'Load more work items'}
          </Button>
        </div>
      )}
    </WorkspaceViewTransition>
  );
}
