'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { useParams, useRouter, useSearchParams, usePathname } from 'next/navigation';
import Topbar from '@/features/projects/project-id/work-items/components/layout/Topbar';
import { FilterPillsBar } from '@/features/projects/project-id/work-items/components/filters/FilterPillsBar';
import { BulkActionBar } from '@/features/projects/project-id/work-items/components/layout/BulkActionBar';
import {
  Modals,
  ModalState,
} from '@/features/projects/project-id/work-items/components/layout/Modals';
import { ViewContainer } from '@/features/projects/project-id/work-items/components/layout/ViewContainer';
import {
  useProject,
  useBulkDelete,
  useItemSelection,
} from '@/features/projects/project-id/work-items/hooks/use-work-item';
import {
  useBulkArchive,
  useBulkRestore,
  useArchivedItems,
} from '@/features/projects/project-id/work-items/hooks/use-archive';
import { useGrouping } from '@/features/projects/project-id/work-items/hooks/use-grouping';
import {
  ItemHelpers,
  resolveStateId,
  buildGroupMoveUpdates,
  getItemBucketKeys,
} from '@/features/projects/project-id/work-items/utils/item';
import { useTopbar } from '@/features/projects/project-id/work-items/hooks/use-topbar';
import { useRealtimeItems } from '@/features/projects/project-id/work-items/hooks/use-realtime';
import type {
  Item,
  ItemMutationInput,
  Priority,
} from '@/features/projects/project-id/work-items/types/item.types';
import { Button } from '@/shared/components/ui/button';
import {
  WorkspaceRowListSkeleton,
  WorkspaceBoardSkeleton,
} from '@/shared/components/layout/WorkspaceSkeleton';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { Archive } from 'lucide-react';
import { WorkItemsIcon } from '@/shared/components/icons';

export interface WorkItemPageProps {
  isReadOnly?: boolean;
}

const EMPTY_ITEMS: Item[] = [];

export function WorkItemPage({
  isReadOnly: propIsReadOnly,
}: WorkItemPageProps = {}) {
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const searchParams = useSearchParams();
  const params = useParams() as {
    projectId?: string;
  };
  const projectId = params.projectId || '';
  const isReadOnly = propIsReadOnly ?? false;

  // ── 1. Data Domain Layer (useProject) ──────────────────────────────────────
  const { state: projectState, actions: projectActions } = useProject({
    projectId,
  });

  useRealtimeItems({ projectId, enabled: Boolean(projectId) });

  const {
    items: projectItems,
    columns,
    project,
    members,
    labels,
    labelMap,
    isLoading,
  } = projectState;
  const allItems = projectItems || EMPTY_ITEMS;

  // ── 2. Multi-select & Bulk Operations ──────────────────────────────────────
  const bulkDeleteMutation = useBulkDelete();
  const bulkArchiveMutation = useBulkArchive();
  const bulkRestoreMutation = useBulkRestore();
  const [showArchived, setShowArchived] = useState(false);
  const { data: archivedItems = EMPTY_ITEMS } = useArchivedItems(showArchived ? projectId : '');

  const displayItems = useMemo(() => {
    return showArchived ? archivedItems : allItems;
  }, [showArchived, archivedItems, allItems]);

  const {
    selectedIds,
    toggleSelect: handleToggleSelect,
    selectAll: handleSelectAll,
    clearSelection: handleClearSelection,
  } = useItemSelection();

  const handleBulkUpdate = useCallback(
    (data: Record<string, unknown>) => {
      if (selectedIds.length === 0) return;
      projectActions
        .bulk({
          workItemIds: selectedIds,
          ids: selectedIds,
          data,
          projectId,
        })
        .then(() => {
          handleClearSelection();
        })
        .catch(() => {
          // Handled by bulk mutation hook
        });
    },
    [selectedIds, projectId, projectActions, handleClearSelection]
  );

  const handleBulkUpdateState = useCallback((columnId: string) => handleBulkUpdate({ columnId }), [handleBulkUpdate]);
  const handleBulkUpdatePriority = useCallback((priority: Priority) => handleBulkUpdate({ priority }), [handleBulkUpdate]);
  const handleBulkUpdateAssignee = useCallback((assigneeId: string | null) => handleBulkUpdate({ assigneeId }), [handleBulkUpdate]);
  const handleBulkUpdateDueDate = useCallback((dueDate: string | null) => handleBulkUpdate({ dueDate }), [handleBulkUpdate]);
  const handleBulkAddLabel = useCallback((labelId: string) => handleBulkUpdate({ addLabel: labelId }), [handleBulkUpdate]);
  const handleBulkRemoveLabel = useCallback((labelId: string) => handleBulkUpdate({ removeLabel: labelId }), [handleBulkUpdate]);
  const handleBulkClearLabels = useCallback(() => handleBulkUpdate({ clearLabels: true }), [handleBulkUpdate]);

  const handleBulkDelete = useCallback(() => {
    if (selectedIds.length === 0) return;
    bulkDeleteMutation.mutate(
      { workItemIds: selectedIds, ids: selectedIds, projectId },
      { onSuccess: handleClearSelection }
    );
  }, [selectedIds, bulkDeleteMutation, projectId, handleClearSelection]);

  const handleBulkArchive = useCallback(() => {
    if (selectedIds.length === 0) return;
    bulkArchiveMutation.mutate(
      { workItemIds: selectedIds, ids: selectedIds, projectId },
      { onSuccess: handleClearSelection }
    );
  }, [selectedIds, bulkArchiveMutation, projectId, handleClearSelection]);

  const handleBulkRestore = useCallback(() => {
    if (selectedIds.length === 0) return;
    bulkRestoreMutation.mutate(
      { workItemIds: selectedIds, ids: selectedIds, projectId },
      { onSuccess: handleClearSelection }
    );
  }, [selectedIds, bulkRestoreMutation, projectId, handleClearSelection]);

  // ── 3. View & Filter Presentation Layer (useTopbar) ────────────────────────
  const { state: topbarState, actions: topbarActions } = useTopbar({
    items: displayItems,
    columns,
    members,
  });

  const {
    viewMode,
    selectedColumnIds,
    selectedAssigneeIds,
    selectedPriorities,
    dueDateFilter,
    displayOptions,
    displayOpen,
    analyticsOpen,
    totalActiveFilters,
    filteredItems,
    assignees,
    filters,
  } = topbarState;

  const activeFilteredItems: Item[] = useMemo(
    () => filteredItems || EMPTY_ITEMS,
    [filteredItems]
  );

  const {
    setViewMode,
    setSelectedColumnIds,
    setSelectedAssigneeIds,
    toggleColumnFilter,
    toggleAssigneeFilter,
    togglePriorityFilter,
    setDueDateFilter,
    removeColumnFilter,
    removeAssigneeFilter,
    removePriorityFilter,
    removeDueDateFilter,
    clearAllFilters,
    toggleFilterItem,
    removeFilterItem,
    setDisplayOptions,
    updateDisplayProperty,
    setDisplayOpen,
    setAnalyticsOpen,
  } = topbarActions;

  // ── 4. Dynamic GroupBy & Column Bucketing Adapter ───────────────────────────
  const {
    effectiveGroupBy,
    itemsByColumnId,
    visibleColumns,
  } = useGrouping({
    items: activeFilteredItems,
    columns,
    members,
    labels,
    labelMap,
    viewMode,
    displayOptions,
  });

  // ── 5. Unified Modal State & Keyboard Shortcuts ────────────────────────────
  const [modal, setModal] = useState<ModalState>({ type: 'idle' });
  const closeModal = useCallback(() => setModal({ type: 'idle' }), []);
  const pathname = usePathname();

  const activeModal = useMemo<ModalState>(() => {
    if (modal.type !== 'detail' || !modal.item?.id) return modal;
    const liveItem =
      allItems.find((i) => i.id === modal.item.id) ||
      archivedItems.find((i) => i.id === modal.item.id);
    if (!liveItem) return modal;
    return {
      ...modal,
      item: {
        ...modal.item,
        ...liveItem,
      },
    };
  }, [modal, allItems, archivedItems]);

  useEffect(() => {
    const handleOpenModal = () => {
      const defaultCol = columns.find((c) => c.isDefault) || columns[0];
      const defaultColumnId = defaultCol ? resolveStateId(defaultCol) : 'backlog';
      setModal({
        type: 'create',
        initialData: {
          columnId: defaultColumnId,
          title: '',
          assigneeId: null,
        },
      });
    };

    if (searchParams.get('action') === 'new' && columns.length > 0) {
      handleOpenModal();
      router.replace(pathname);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'c' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !['input', 'textarea'].includes((e.target as HTMLElement)?.tagName?.toLowerCase() || '') &&
        !(e.target as HTMLElement)?.isContentEditable
      ) {
        e.preventDefault();
        handleOpenModal();
      }
    };

    window.addEventListener('open-new-work-item-modal', handleOpenModal);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('open-new-work-item-modal', handleOpenModal);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [columns, searchParams, pathname, router]);

  // Deep link auto-open via ?itemId= or ?item=
  useEffect(() => {
    const requestedItemId = searchParams.get('itemId') || searchParams.get('item');
    if (!requestedItemId || allItems.length === 0) return;

    const matchedItem = allItems.find(
      (item) =>
        item.id === requestedItemId ||
        (item.identifier && item.identifier.toLowerCase() === requestedItemId.toLowerCase())
    );

    if (matchedItem) {
      setModal({ type: 'detail', item: matchedItem });
    }
  }, [searchParams, allItems]);

  // ── 6. Action Handlers ─────────────────────────────────────────────────────
  const handleOpenAddDialog = useCallback((
    columnIdOrOptions: string | { columnId?: string; title?: string; dueDate?: string; lane?: { subGroupBy?: string; laneId?: string } },
    titleArg?: string,
    extraArg?: string | { subGroupBy?: string; laneId?: string },
  ) => {
    let targetColumnId = typeof columnIdOrOptions === 'string' ? columnIdOrOptions : (columnIdOrOptions?.columnId || '');
    const title = typeof columnIdOrOptions === 'object' ? columnIdOrOptions.title : titleArg;
    const dueDate = typeof columnIdOrOptions === 'object' ? columnIdOrOptions.dueDate : (typeof extraArg === 'string' ? extraArg : undefined);
    const swimlaneData = typeof columnIdOrOptions === 'object' ? columnIdOrOptions.lane : (typeof extraArg === 'object' ? extraArg : undefined);

    const defaultCol = columns.find((c) => c.isDefault) || columns[0];
    const defaultColumnId = defaultCol ? resolveStateId(defaultCol) : 'backlog';
    if (!targetColumnId) targetColumnId = defaultColumnId;

    let targetPriority: Priority = 'none';
    let targetAssigneeId: string | null = null;
    let targetLabels: string[] | undefined;

    if (effectiveGroupBy === 'priority') {
      targetPriority = (targetColumnId === 'none' ? 'none' : targetColumnId) as Priority;
      targetColumnId = defaultColumnId;
    } else if (effectiveGroupBy === 'assignee') {
      targetAssigneeId = targetColumnId === '__unassigned__' ? null : targetColumnId;
      targetColumnId = defaultColumnId;
    } else if (effectiveGroupBy === 'labels') {
      targetLabels = targetColumnId === '__no_label__' ? [] : [targetColumnId];
      targetColumnId = defaultColumnId;
    } else if (effectiveGroupBy === 'createdBy') {
      targetColumnId = defaultColumnId;
    }

    if (swimlaneData?.subGroupBy && swimlaneData?.laneId) {
      if (swimlaneData.subGroupBy === 'priority') {
        targetPriority = (swimlaneData.laneId === 'none' ? 'none' : swimlaneData.laneId) as Priority;
      } else if (swimlaneData.subGroupBy === 'assignee') {
        targetAssigneeId = swimlaneData.laneId === '__unassigned__' ? null : swimlaneData.laneId;
      } else if (swimlaneData.subGroupBy === 'labels') {
        targetLabels = swimlaneData.laneId === '__no_label__' ? [] : [swimlaneData.laneId];
      }
    }

    const trimmedTitle = title?.trim();
    if (trimmedTitle) {
      if (projectState.isSaving) return;
      projectActions.create({
        projectId,
        columnId: targetColumnId,
        title: trimmedTitle,
        dueDate,
        assigneeId: targetAssigneeId,
        priority: targetPriority,
        ...(targetLabels !== undefined ? { labels: targetLabels } : {}),
      });
      return;
    }

    setModal({
      type: 'create',
      initialData: {
        columnId: targetColumnId,
        title: '',
        dueDate,
        assigneeId: targetAssigneeId,
        priority: targetPriority,
        ...(targetLabels !== undefined ? { labels: targetLabels } : {}),
      },
    });
  }, [columns, effectiveGroupBy, projectState.isSaving, projectActions, projectId]);

  const handleOpenEditDialog = useCallback((card: Item) => {
    setModal({ type: 'detail', item: card });
  }, []);

  const handleMoveCard = useCallback((
    workItemId: string,
    newColumnId: string,
    laneData?: { subGroupBy?: string; laneId?: string },
    sourceColumnId?: string,
  ) => {
    if (!workItemId || !newColumnId) return;

    const targetItem = displayItems.find((i) => i.id === workItemId);
    const updates = buildGroupMoveUpdates(
      effectiveGroupBy,
      newColumnId,
      laneData,
      targetItem,
      sourceColumnId,
    );
    if (!updates) return;

    if (effectiveGroupBy !== 'state' || Object.keys(updates).length > 1) {
      projectActions.update({
        id: workItemId,
        projectId,
        ...updates,
      });
    } else {
      projectActions.move({
        id: workItemId,
        columnId: newColumnId,
        projectId,
      });
    }
  }, [effectiveGroupBy, projectActions, projectId, displayItems]);

  const handleReorderCard = useCallback((
    workItemId: string,
    newColumnId: string,
    rank: number,
    sourceColumnId?: string,
  ) => {
    if (!workItemId) return;

    const targetItem = displayItems.find((i) => i.id === workItemId);

    if (effectiveGroupBy === 'none') {
      if (targetItem) {
        projectActions.reorder({
          id: workItemId,
          columnId: targetItem.columnId,
          rank,
          projectId,
        });
      }
      return;
    }

    if (effectiveGroupBy !== 'state') {
      const currentBuckets = targetItem ? getItemBucketKeys(targetItem, effectiveGroupBy, labelMap) : [];
      const effectiveSource = sourceColumnId || currentBuckets[0] || '';
      if (targetItem && effectiveSource === newColumnId) {
        // Same-group reorder: preserve rank ordering via reorder endpoint
        projectActions.reorder({
          id: workItemId,
          columnId: targetItem.columnId,
          rank,
          projectId,
        });
        return;
      }

      const updates = buildGroupMoveUpdates(
        effectiveGroupBy,
        newColumnId,
        undefined,
        targetItem,
        effectiveSource,
      );
      if (updates) {
        projectActions.update({
          id: workItemId,
          projectId,
          rank,
          ...updates,
        });
        return;
      }
    }

    projectActions.reorder({
      id: workItemId,
      columnId: newColumnId,
      rank,
      projectId,
    });
  }, [effectiveGroupBy, projectActions, projectId, displayItems, labelMap]);

  const handleCreateItem = useCallback(async (formData: ItemMutationInput & { createMore?: boolean }) => {
    if (!formData.title?.trim()) return;

    const { createMore, ...restData } = formData;
    const targetProjectId = formData.projectId || projectId;
    const defaultCol = columns.find((c) => c.isDefault) || columns[0];
    const defaultColumnId = defaultCol ? resolveStateId(defaultCol) : 'backlog';
    const payload = {
      ...restData,
      columnId: formData.columnId || defaultColumnId,
      title: formData.title.trim(),
      projectId: targetProjectId,
    };

    try {
      const result = (await projectActions.create(payload)) as {
        subItem?: Item;
        workItem?: Item;
        item?: Item;
      } & Partial<Item>;
      const createdItem = result?.subItem || result?.workItem || result?.item || (result?.id ? (result as Item) : undefined);
      if (createMore) {
        setModal({
          type: 'create',
          initialData: { columnId: formData.columnId },
        });
      } else if (createdItem?.id && targetProjectId === projectId) {
        setModal({ type: 'detail', item: createdItem });
      } else {
        closeModal();
      }
    } catch {
      // Error handled by mutation hook
    }
  }, [columns, projectId, projectActions, closeModal]);

  const handleSaveCard = useCallback(async (formData: ItemMutationInput, explicitItemId?: string) => {
    const resolvedId =
      explicitItemId ||
      (activeModal.type === 'detail' && activeModal.item.id ? activeModal.item.id : undefined);
    if (!resolvedId) return;
    if (!formData.title?.trim()) return;

    const payload = {
      ...formData,
      title: formData.title.trim(),
      projectId,
      id: resolvedId,
    };

    try {
      await projectActions.update(payload);
    } catch (_err) {
      // Error handled by mutation hook
    }
  }, [activeModal, projectId, projectActions]);

  const handleDeleteCard = useCallback((targetCard?: Item) => {
    const itemToDelete =
      targetCard?.id
        ? targetCard
        : activeModal.type === 'detail' && activeModal.item.id
          ? activeModal.item
          : undefined;
    if (itemToDelete?.id) {
      setModal({ type: 'delete', item: itemToDelete });
    }
  }, [activeModal]);

  const handleItemDeleteConfirm = useCallback(() => {
    if (modal.type === 'delete' && modal.item?.id) {
      projectActions.delete({ id: modal.item.id, projectId }).then(() => {
        closeModal();
      });
    }
  }, [modal, projectActions, projectId, closeModal]);

  const handleDuplicateCard = useCallback((card: Item) => {
    projectActions.duplicate({ projectId, id: card.id });
  }, [projectActions, projectId]);

  const handleJoinCard = useCallback((card: Item) => {
    if (!currentUser?.id) return;
    const existingIds = ItemHelpers.resolveAssigneeIds(card);
    if (existingIds.includes(currentUser.id)) return;
    const nextIds = [...existingIds, currentUser.id];

    projectActions.update({
      id: card.id,
      projectId,
      assigneeIds: nextIds,
      assigneeId: nextIds[0] ?? currentUser.id,
    });
  }, [currentUser?.id, projectActions, projectId]);

  const handleLeaveCard = useCallback((card: Item) => {
    if (!currentUser?.id) return;
    const existingIds = ItemHelpers.resolveAssigneeIds(card);
    if (!existingIds.includes(currentUser.id)) return;
    const nextIds = existingIds.filter((id) => id !== currentUser.id);

    projectActions.update({
      id: card.id,
      projectId,
      assigneeIds: nextIds,
      assigneeId: nextIds[0] ?? null,
    });
  }, [currentUser?.id, projectActions, projectId]);

  const handleAssignExistingItemsToDate = useCallback((
    itemIds: string[],
    dueDate: string,
    quiet = false,
    startDate?: string | null,
  ) => {
    projectActions.assignItemsToDate(itemIds, dueDate, quiet, startDate);
  }, [projectActions]);

  const handleQuickUpdateItem = useCallback(
    (itemId: string, data: Partial<Item>) => {
      projectActions.update({ id: itemId, projectId, ...data });
    },
    [projectActions, projectId],
  );

  const handleQuickUpdateItemFromCard = useCallback((item: { id: string } & Partial<Item>) => {
    handleQuickUpdateItem(item.id, item);
  }, [handleQuickUpdateItem]);

  const isProjectEmpty = displayItems.length === 0 && !isLoading && !showArchived;
  const isArchivedEmpty = showArchived && displayItems.length === 0 && !isLoading;

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 bg-background">
      {/* Topbar Filter & Navigation */}
      <Topbar
        projectId={projectId}
        project={project}
        projectModules={(project as { modules?: string[] } | undefined)?.modules}
        showArchived={showArchived}
        onToggleArchived={() => setShowArchived((prev) => !prev)}
        title={showArchived ? 'Archived items' : 'Work Items'}
        Icon={showArchived ? Archive : WorkItemsIcon}
        count={displayItems.length}
        viewMode={viewMode}
        onViewChange={setViewMode}
        columns={columns}
        selectedColumnIds={selectedColumnIds}
        onColumnFilterChange={setSelectedColumnIds}
        onToggleColumn={toggleColumnFilter}
        assignees={assignees}
        members={members}
        selectedAssigneeIds={selectedAssigneeIds}
        onAssigneeFilterChange={setSelectedAssigneeIds}
        onToggleAssignee={toggleAssigneeFilter}
        selectedPriorities={selectedPriorities}
        onTogglePriority={togglePriorityFilter}
        dueDateFilter={dueDateFilter}
        onDueDateFilterChange={setDueDateFilter}
        onClearAllFilters={clearAllFilters}
        totalActiveFilters={totalActiveFilters}
        filters={filters}
        onToggleFilter={toggleFilterItem}
        onRemoveFilter={removeFilterItem}
        displayOptions={displayOptions}
        onDisplayOptionsChange={setDisplayOptions}
        onPropertyToggle={updateDisplayProperty}
        displayOpen={displayOpen}
        onDisplayOpenChange={setDisplayOpen}
        onOpenAnalytics={() => setAnalyticsOpen(true)}
        onAddItem={() => setModal({ type: 'create' })}
        isLoading={isLoading}
        isReadOnly={isReadOnly}
      />

      {/* Archived Notice Banner */}
      {showArchived && (
        <div className="flex items-center justify-between px-4 py-2 bg-muted/60 border-b border-border text-xs text-foreground shrink-0 animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <Archive className="size-4 shrink-0 text-foreground" />
            <span>
              <span className="font-semibold">Archived Mode:</span> You are viewing archived work items. They are excluded from active boards and views.
            </span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowArchived(false)}
            className="h-6 px-2 text-xs font-medium hover:bg-muted text-foreground relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
          >
            Back to active items
          </Button>
        </div>
      )}

      {/* Filter Active Pills Bar */}
      <FilterPillsBar
        columns={columns}
        selectedColumnIds={selectedColumnIds}
        onRemoveColumn={removeColumnFilter}
        assignees={assignees}
        selectedAssigneeIds={selectedAssigneeIds}
        onRemoveAssignee={removeAssigneeFilter}
        selectedPriorities={selectedPriorities}
        onRemovePriority={removePriorityFilter}
        dueDateFilter={dueDateFilter}
        onRemoveDueDate={removeDueDateFilter}
        onClearAll={clearAllFilters}
        totalFiltersCount={totalActiveFilters}
        filters={filters}
        onToggleFilter={toggleFilterItem}
        onRemoveFilter={removeFilterItem}
        items={allItems}
      />

      {/* Main View Area Container */}
      <div className="flex-1 flex flex-col min-h-0 relative">
        {isLoading ? (
          viewMode === 'list' || viewMode === 'table' ? (
            <WorkspaceRowListSkeleton variant="work-items" rows={10} />
          ) : (
            <WorkspaceBoardSkeleton columns={4} />
          )
        ) : (
          <ViewContainer
            viewMode={viewMode}
            isArchivedEmpty={isArchivedEmpty}
            isProjectEmpty={isProjectEmpty}
            hasActiveFilters={totalActiveFilters > 0 || Boolean(filters?.search?.trim())}
            onClearAllFilters={clearAllFilters}
            onDisableArchived={() => setShowArchived(false)}
            onCreateItemFromEmpty={() => {
              const defaultCol = columns.find((c) => c.isDefault) || columns[0];
              handleOpenAddDialog(defaultCol ? resolveStateId(defaultCol) : '');
            }}
            isReadOnly={isReadOnly}
            projectId={projectId}
            activeFilteredItems={activeFilteredItems}
            itemsByColumnId={itemsByColumnId}
            visibleColumns={visibleColumns}
            columns={columns}
            displayOptions={displayOptions}
            currentUserId={currentUser?.id}
            members={members}
            labels={labels}
            labelMap={labelMap}
            selectedIds={selectedIds}
            onToggleSelect={handleToggleSelect}
            onSelectAll={(ids) => handleSelectAll(ids || [])}
            onOpenAddDialog={handleOpenAddDialog}
            onOpenEditDialog={handleOpenEditDialog}
            onDeleteItem={handleDeleteCard}
            onDuplicateItem={handleDuplicateCard}
            onJoinItem={handleJoinCard}
            onLeaveItem={handleLeaveCard}
            onMoveItem={handleMoveCard}
            onReorderItem={handleReorderCard}
            onQuickUpdateItem={handleQuickUpdateItem}
            onQuickUpdateItemFromCard={handleQuickUpdateItemFromCard}
            onAssignExistingItemsToDate={handleAssignExistingItemsToDate}
            updateDisplayProperty={updateDisplayProperty}
            onDisplayOptionsChange={setDisplayOptions}
          />
        )}
      </div>

      {/* Floating Bulk Actions Bar */}
      <BulkActionBar
        selectedIds={selectedIds}
        totalCount={displayItems.length}
        columns={columns}
        members={members}
        labels={labels}
        onClearSelection={handleClearSelection}
        onUpdateState={handleBulkUpdateState}
        onUpdatePriority={handleBulkUpdatePriority}
        onUpdateAssignee={handleBulkUpdateAssignee}
        onUpdateDueDate={handleBulkUpdateDueDate}
        onAddLabel={handleBulkAddLabel}
        onRemoveLabel={handleBulkRemoveLabel}
        onClearLabels={handleBulkClearLabels}
        onDeleteSelected={handleBulkDelete}
        onArchiveSelected={handleBulkArchive}
        onRestoreSelected={handleBulkRestore}
        isArchivedView={showArchived}
        isUpdating={
          projectState.isBulkUpdating ||
          bulkDeleteMutation.isPending ||
          bulkArchiveMutation.isPending ||
          bulkRestoreMutation.isPending
        }
      />

      {/* Modals & Dialogs Container */}
      <Modals
        modal={activeModal}
        onCloseModal={closeModal}
        onSelectItem={handleOpenEditDialog}
        columns={columns}
        members={members}
        project={project}
        projectId={projectId}
        allItems={allItems}
        isSaving={projectState.isSaving}
        isDeleting={projectState.status.isDeleting}
        isReadOnly={isReadOnly}
        onCreateItem={handleCreateItem}
        onSaveItem={handleSaveCard}
        onDeleteItem={handleDeleteCard}
        onConfirmDelete={handleItemDeleteConfirm}
        onDuplicateItem={() => {
          if (activeModal.type === 'detail' && activeModal.item.id) {
            handleDuplicateCard(activeModal.item);
          }
        }}
        isAnalyticsOpen={analyticsOpen}
        onCloseAnalytics={() => setAnalyticsOpen(false)}
        analyticsItems={activeFilteredItems}
        analyticsAssignees={assignees}
      />
    </div>
  );
}

export const Page = WorkItemPage;
export default WorkItemPage;
