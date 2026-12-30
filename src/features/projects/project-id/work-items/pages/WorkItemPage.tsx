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
import { ErrorState } from '@/shared/components/ui/ErrorState';
import {
  WorkspaceRowListSkeleton,
  WorkspaceBoardSkeleton,
} from '@/shared/components/layout/WorkspaceSkeleton';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { getCanonicalSpaceId } from '@/shared/lib/space-scope';
import { WorkItemsIcon } from '@/shared/components/icons';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import { WorkItemPageView } from './WorkItemPageView';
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
    spaceId?: string;
  };
  const resolvedSpaceId =
    propSpaceId || params.spaceId || getCanonicalSpaceId() || '';
  const projectId = resolvedSpaceId;
  const isReadOnly = propIsReadOnly ?? false;
  const [serverQueryParams, setServerQueryParams] = useState<Record<string, string | string[]>>({});
  const { state: projectState, actions: projectActions } = useProject({
    projectId: resolvedSpaceId,
    params: serverQueryParams,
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
    isError,
    error,
  } = projectState;
  const allItems = projectItems || EMPTY_ITEMS;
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
          data,
          spaceId: projectId,
        })
        .then(() => {
          handleClearSelection();
        })
        .catch((_err) => {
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
      { workItemIds: selectedIds, spaceId: projectId },
      { onSuccess: handleClearSelection }
    );
  }, [selectedIds, bulkDeleteMutation, projectId, handleClearSelection]);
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
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams, allItems, isLoading, projectId]);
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
    } catch (_err) { // The mutation layer owns the toast/error presentation.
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
    } catch (_err) { // The mutation layer owns the toast/error presentation.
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
    <WorkItemPageView
      projectId={projectId}
      project={project}
      displayItems={displayItems}
      allItems={allItems}
      labels={labels}
      labelMap={labelMap}
      viewMode={viewMode}
      setViewMode={setViewMode}
      setModal={setModal}
      columns={columns}
      selectedColumnIds={selectedColumnIds}
      setSelectedColumnIds={setSelectedColumnIds}
      toggleColumnFilter={toggleColumnFilter}
      assignees={assignees}
      members={members}
      selectedAssigneeIds={selectedAssigneeIds}
      setSelectedAssigneeIds={setSelectedAssigneeIds}
      toggleAssigneeFilter={toggleAssigneeFilter}
      selectedPriorities={selectedPriorities}
      togglePriorityFilter={togglePriorityFilter}
      removePriorityFilter={removePriorityFilter}
      dueDateFilter={dueDateFilter}
      setDueDateFilter={setDueDateFilter}
      clearAllFilters={clearAllFilters}
      totalActiveFilters={totalActiveFilters}
      filters={filters}
      toggleFilterItem={toggleFilterItem}
      removeFilterItem={removeFilterItem}
      displayOptions={displayOptions}
      setDisplayOptions={setDisplayOptions}
      displayOpen={displayOpen}
      setDisplayOpen={setDisplayOpen}
      isLoading={isLoading}
      isReadOnly={isReadOnly}
      removeColumnFilter={removeColumnFilter}
      removeAssigneeFilter={removeAssigneeFilter}
      removeDueDateFilter={removeDueDateFilter}
      itemsByColumnId={itemsByColumnId}
      activeFilteredItems={activeFilteredItems}
      visibleColumns={visibleColumns}
      currentUser={currentUser}
      selectedIds={selectedIds}
      handleToggleSelect={handleToggleSelect}
      handleSelectAll={handleSelectAll}
      handleOpenAddDialog={handleOpenAddDialog}
      handleOpenEditDialog={handleOpenEditDialog}
      handleDeleteCard={handleDeleteCard}
      handleDuplicateCard={handleDuplicateCard}
      handleMoveCard={handleMoveCard}
      handleReorderCard={handleReorderCard}
      handleQuickUpdateItem={handleQuickUpdateItem}
      handleQuickUpdateItemFromCard={handleQuickUpdateItemFromCard}
      handleAssignExistingItemsToDate={handleAssignExistingItemsToDate}
      updateDisplayProperty={updateDisplayProperty}
      isProjectEmpty={isProjectEmpty}
      isError={isError}
      error={error}
      onRetry={projectActions.refetch}
      projectState={projectState}
      bulkDeleteMutation={bulkDeleteMutation}
      handleClearSelection={handleClearSelection}
      handleBulkUpdateState={handleBulkUpdateState}
      handleBulkUpdatePriority={handleBulkUpdatePriority}
      handleBulkUpdateAssignee={handleBulkUpdateAssignee}
      handleBulkUpdateDueDate={handleBulkUpdateDueDate}
      handleBulkAddLabel={handleBulkAddLabel}
      handleBulkDelete={handleBulkDelete}
      activeModal={activeModal}
      closeModal={closeModal}
      handleCreateItem={handleCreateItem}
      handleSaveCard={handleSaveCard}
      handleItemDeleteConfirm={handleItemDeleteConfirm}
    />
  );
}
export const Page = WorkItemPage;
export default WorkItemPage;
