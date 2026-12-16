'use client';

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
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
  fetchWorkItemById,
} from '@/features/projects/project-id/work-items/hooks/use-work-item';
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
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import {
  WorkspaceRowListSkeleton,
  WorkspaceBoardSkeleton,
} from '@/shared/components/layout/WorkspaceSkeleton';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { Archive } from 'lucide-react';
import { WorkItemsIcon } from '@/shared/components/icons';
import { APP_EVENTS, onAppEvent } from '@/config/events';

export interface WorkItemPageProps {
  spaceId?: string;
  isReadOnly?: boolean;
}

const EMPTY_ITEMS: Item[] = [];

export function WorkItemPage({
  spaceId: propSpaceId,
  isReadOnly: propIsReadOnly,
}: WorkItemPageProps = {}) {
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const searchParams = useSearchParams();
  const params = useParams() as {
    projectId?: string;
  };
  const projectId = propSpaceId || params.projectId || '';
  const isReadOnly = propIsReadOnly ?? false;

  // ── 1. Data Domain Layer (useProject) ──────────────────────────────────────
  const [serverQueryParams, setServerQueryParams] = useState<Record<string, string | string[]>>({});
  const { state: projectState, actions: projectActions } = useProject({
    projectId,
    params: serverQueryParams,
  });

  useRealtimeItems({ projectId, enabled: Boolean(projectId) && projectId !== 'personal' });

  const {
    items: projectItems,
    columns,
    project,
    members,
    labels,
    labelMap,
    isLoading,
    isError,
    error,
  } = projectState;
  const allItems = projectItems || EMPTY_ITEMS;

  // ── 2. Multi-select & Bulk Operations ──────────────────────────────────────
  const bulkDeleteMutation = useBulkDelete();
  const displayItems = allItems;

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
          spaceId: projectId,
        })
        .then(() => {
          handleClearSelection();
        })
        .catch((_err) => {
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

  const handleBulkDelete = useCallback(() => {
    if (selectedIds.length === 0) return;
    bulkDeleteMutation.mutate(
      { workItemIds: selectedIds, ids: selectedIds, spaceId: projectId },
      { onSuccess: handleClearSelection }
    );
  }, [selectedIds, bulkDeleteMutation, projectId, handleClearSelection]);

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
    totalActiveFilters,
    filteredItems,
    assignees,
    filters,
    serverQueryParams: nextServerQueryParams,
  } = topbarState;

  useEffect(() => {
    const nextSerialized = JSON.stringify(nextServerQueryParams);
    const hasSearch = Boolean(nextServerQueryParams.search);
    const delayMs = hasSearch ? 250 : 0;

    const timer = window.setTimeout(() => {
      setServerQueryParams((prev) =>
        JSON.stringify(prev) === nextSerialized ? prev : nextServerQueryParams,
      );
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [nextServerQueryParams]);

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
  const modalRef = useRef<ModalState>(modal);
  modalRef.current = modal;
  const handledDeepLinkIdRef = useRef<string | null>(null);
  const pathname = usePathname();
  const closeModal = useCallback(() => {
    setModal({ type: 'idle' });
    if (searchParams.has('itemId') || searchParams.has('item')) {
      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.delete('itemId');
      nextParams.delete('item');
      const qs = nextParams.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
  }, [searchParams, router, pathname]);

  const activeModal = useMemo<ModalState>(() => {
    if (modal.type !== 'detail' || !modal.item?.id) return modal;
    const liveItem = allItems.find((i) => i.id === modal.item.id);
    if (!liveItem) return modal;
    return {
      ...modal,
      item: {
        ...modal.item,
        ...liveItem,
      },
    };
  }, [modal, allItems]);

  useEffect(() => {
    if (isReadOnly) return undefined;
    const handleOpenModal = () => {
      if (modalRef.current.type !== 'idle') return;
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

    if (searchParams.get('create') === '1' && columns.length > 0) {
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
        if (modalRef.current.type !== 'idle') return;
        e.preventDefault();
        handleOpenModal();
      }
    };

    const offOpenModal = onAppEvent(APP_EVENTS.OPEN_NEW_WORK_ITEM_MODAL, handleOpenModal);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      offOpenModal();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [columns, isReadOnly, searchParams, pathname, router]);

  // Deep link auto-open via ?itemId= or ?item=
  useEffect(() => {
    const requestedItemId = searchParams.get('itemId') || searchParams.get('item');
    if (!requestedItemId) {
      handledDeepLinkIdRef.current = null;
      return undefined;
    }
    if (handledDeepLinkIdRef.current === requestedItemId) return undefined;

    const matchedItem = allItems.find(
      (item) =>
        item.id === requestedItemId ||
        (item.identifier && item.identifier.toLowerCase() === requestedItemId.toLowerCase())
    );

    if (matchedItem) {
      handledDeepLinkIdRef.current = requestedItemId;
      setModal({ type: 'detail', item: matchedItem });
      return undefined;
    }
    if (isLoading || !projectId) return undefined;

    let cancelled = false;
    handledDeepLinkIdRef.current = requestedItemId;
    void fetchWorkItemById(requestedItemId)
      .then((item) => {
        if (!cancelled && item) setModal({ type: 'detail', item });
      })
      .catch((_err) => {
        // Ignore deep-link lookup failure when item does not exist or access is denied
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams, allItems, isLoading, projectId]);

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
    laneData?: { subGroupBy?: string; laneId?: string; sourceLaneId?: string },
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
    const targetProjectId = formData.spaceId || projectId;
    const defaultCol = columns.find((c) => c.isDefault) || columns[0];
    const defaultColumnId = defaultCol ? resolveStateId(defaultCol) : 'backlog';
    const payload = {
      ...restData,
      columnId: formData.columnId || defaultColumnId,
      title: formData.title.trim(),
      projectId: targetProjectId,
    };

    let result: ({ subItem?: Item; workItem?: Item; item?: Item } & Partial<Item>) | undefined;
    try {
      result = (await projectActions.create(payload)) as {
        subItem?: Item;
        workItem?: Item;
      } & Partial<Item>;
    } catch (_err) {
      // Error handled by mutation hook
      return;
    }
    const createdItem = result?.subItem || result?.workItem || (result?.id ? (result as Item) : undefined);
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

  const isProjectEmpty = displayItems.length === 0 && !isLoading;

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 overflow-hidden bg-background">
      {/* Topbar Filter & Navigation */}
      <Topbar
        projectId={projectId}
        project={project}
        projectModules={(project as { modules?: string[] } | undefined)?.modules}
        title="Work Items"
        Icon={WorkItemsIcon}
        count={displayItems.length}
        items={allItems}
        labels={labels}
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
        onAddItem={() => setModal({ type: 'create' })}
        isLoading={isLoading}
        isReadOnly={isReadOnly}
      />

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
        labels={labels}
      />

      {/* Main View Area Container */}
      <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden relative">
        {isLoading ? (
          viewMode === 'list' || viewMode === 'table' ? (
            <WorkspaceRowListSkeleton variant="work-items" rows={10} />
          ) : (
            <WorkspaceBoardSkeleton columns={4} />
          )
        ) : isError && allItems.length === 0 ? (
          <WorkspaceErrorState
            title="Unable to load work items"
            error={error}
            action={
              <Button variant="outline" size="sm" onClick={() => projectActions.refetch()}>
                Retry
              </Button>
            }
          />
        ) : (
          <ViewContainer
            viewMode={viewMode}
            isArchivedEmpty={false}
            isProjectEmpty={isProjectEmpty}
            hasActiveFilters={totalActiveFilters > 0 || Boolean(filters?.search?.trim())}
            onClearAllFilters={clearAllFilters}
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
        projectId={projectId}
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
        onDeleteSelected={handleBulkDelete}
        isUpdating={projectState.isBulkUpdating || bulkDeleteMutation.isPending}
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
      />
    </div>
  );
}

export const Page = WorkItemPage;
export default WorkItemPage;
