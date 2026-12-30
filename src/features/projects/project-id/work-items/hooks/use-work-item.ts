'use client';

import { useState, useMemo, useCallback } from 'react';
import type {
  Project,
  ProjectMember,
  Priority,
  Label,
} from '@/features/projects/project-id/work-items/types/item.types';
import { normalizeStates, resolveItemId } from '@/features/projects/project-id/work-items/utils/item';
import { isPersonalSpaceId } from '@/shared/lib/space-scope';

// Re-export all sub-hooks and schemas
export * from './use-query';
export * from './use-crud';
export * from './use-form';

import {
  useInfiniteProjectItems,
  useProjectDetails,
  useProjectStates,
  useLabelsQuery,
} from './use-query';
import {
  useCreateItem,
  useUpdateItem,
  useDeleteItem,
  useDuplicateItem,
  useBulkUpdate,
  useReorderItem,
  useCreateSubItem,
} from './use-crud';

// ── Composite Project Work-Item Hook (useProject) ───────────────────────────

import type {
  UseProjectOptions,
  UseItemSelectionOptions,
} from '@/features/projects/project-id/work-items/types/item.types';

export type { UseProjectOptions, UseItemSelectionOptions };

export function useItemSelection(options: UseItemSelectionOptions = {}) {
  const { initialSelectedIds = [], onSelectionChange } = options;
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const toggleSelect = useCallback(
    (id: string) => {
      setSelectedIds((prev) => {
        const next = prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id];
        onSelectionChange?.(next);
        return next;
      });
    },
    [onSelectionChange],
  );

  const selectAll = useCallback(
    (allIds: string[]) => {
      setSelectedIds((prev) => {
        if (allIds.length === 0) {
          onSelectionChange?.([]);
          return [];
        }
        const areAllSelected = allIds.every((id) => prev.includes(id));
        const next = areAllSelected
          ? prev.filter((id) => !allIds.includes(id))
          : Array.from(new Set([...prev, ...allIds]));
        onSelectionChange?.(next);
        return next;
      });
    },
    [onSelectionChange],
  );

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
    onSelectionChange?.([]);
  }, [onSelectionChange]);

  const isSelected = useCallback(
    (id: string) => selectedSet.has(id),
    [selectedSet],
  );

  return {
    selectedIds,
    selectedSet,
    toggleSelect,
    selectAll,
    clearSelection,
    isSelected,
    selectedCount: selectedIds.length,
    hasSelection: selectedIds.length > 0,
  };
}

export function useProject({ projectId, params }: UseProjectOptions) {
  const itemsQ = useInfiniteProjectItems(projectId, params);
  const detailsQ = useProjectDetails(projectId);
  const statesQ = useProjectStates(projectId);
  const labelsQ = useLabelsQuery(projectId, 'work_item');

  const createMut = useCreateItem();
  const updateMut = useUpdateItem();
  const deleteMut = useDeleteItem();
  const duplicateMut = useDuplicateItem();
  const bulkMut = useBulkUpdate();
  const reorderMut = useReorderItem();
  const subItemMut = useCreateSubItem();

  const items = itemsQ.items;
  const project = useMemo(() => {
    const projectData = detailsQ.data;
    if (!projectData) return undefined;
    return ('project' in projectData && projectData.project ? projectData.project : projectData) as Project | undefined;
  }, [detailsQ.data]);

  const projectColumns = (project as { workItemColumns?: unknown[] } | undefined)?.workItemColumns;
  const columns = useMemo(() => {
    if (Array.isArray(statesQ.data) && statesQ.data.length > 0) {
      return normalizeStates(statesQ.data);
    }
    if (Array.isArray(projectColumns) && projectColumns.length > 0) return normalizeStates(projectColumns);
    return [];
  }, [statesQ.data, projectColumns]);
  const members = useMemo(() => (project?.members ?? []) as ProjectMember[], [project?.members]);
  const labels = useMemo(() => (labelsQ.data ?? []) as Label[], [labelsQ.data]);

  const labelMap = useMemo(() => {
    return new Map(labels.map((label) => [label.id, { id: label.id, name: label.name, color: label.color || '#94a3b8' }]));
  }, [labels]);
  const isSaving = updateMut.isPending || createMut.isPending;
  const isDeleting = deleteMut.isPending;
  const isBulkUpdating = bulkMut.isPending;
  const isLoading = itemsQ.isLoading;
  const isError = itemsQ.isError || detailsQ.isError;
  const error = itemsQ.error || detailsQ.error;

  const state = useMemo(
    () => ({
      items,
      workItems: items,
      columns,
      project,
      members,
      labels,
      labelMap,
      status: {
        isLoading,
        isError,
        isSaving,
        isDeleting,
        isBulkUpdating,
        error,
      },
      isLoading,
      isError,
      error,
      isSaving,
      isDeleting,
      isBulkUpdating,
      hasNextPage: itemsQ.hasNextPage,
      isFetchingNextPage: itemsQ.isFetchingNextPage,
    }),
    [items, columns, project, members, labels, labelMap, isLoading, isError, isSaving, isDeleting, isBulkUpdating, error, itemsQ.hasNextPage, itemsQ.isFetchingNextPage]
  );

  const createMutAsync = createMut.mutateAsync;
  const updateMutAsync = updateMut.mutateAsync;
  const deleteMutAsync = deleteMut.mutateAsync;
  const duplicateMutAsync = duplicateMut.mutateAsync;
  const bulkMutAsync = bulkMut.mutateAsync;
  const reorderMutAsync = reorderMut.mutateAsync;
  const subItemMutAsync = subItemMut.mutateAsync;
  const refetchItems = itemsQ.refetch;
  const refetchDetails = detailsQ.refetch;

  const createAction = useCallback((payload: Parameters<typeof createMutAsync>[0]) => createMutAsync(payload), [createMutAsync]);
  const updateAction = useCallback((payload: Parameters<typeof updateMutAsync>[0]) => updateMutAsync(payload), [updateMutAsync]);
  const deleteAction = useCallback((target: { id?: string; itemId?: string; workItemId?: string; projectId?: string }) => {
    const tid = resolveItemId(target);
    return deleteMutAsync({
      id: tid,
      itemId: tid,
      workItemId: tid,
      projectId: target.projectId,
    });
  }, [deleteMutAsync]);

  const duplicateAction = useCallback(
    (target: { id?: string; itemId?: string; workItemId?: string; projectId?: string }) => {
      const tid = resolveItemId(target);
      return duplicateMutAsync({ projectId: target.projectId || projectId, id: tid, itemId: tid, workItemId: tid });
    },
    [duplicateMutAsync, projectId],
  );

  const moveAction = useCallback(
    (moveInput: { id?: string; itemId?: string; workItemId?: string; columnId: string; projectId?: string }) => {
      const tid = resolveItemId(moveInput);
      return updateMutAsync({
        projectId: moveInput.projectId || projectId,
        id: tid,
        itemId: tid,
        workItemId: tid,
        columnId: moveInput.columnId,
      });
    },
    [updateMutAsync, projectId],
  );

  const reorderAction = useCallback(
    (reorderInput: { id?: string; itemId?: string; workItemId?: string; rank: number; columnId?: string; projectId?: string }) => {
      const tid = resolveItemId(reorderInput);
      return reorderMutAsync({
        spaceId: reorderInput.projectId || projectId,
        id: tid,
        itemId: tid,
        workItemId: tid,
        columnId: reorderInput.columnId,
        rank: reorderInput.rank,
      });
    },
    [reorderMutAsync, projectId],
  );

  const createSubItemAction = useCallback(
    (subItemInput: { id?: string; itemId?: string; workItemId?: string; title: string; columnId?: string; priority?: Priority }) => {
      const tid = resolveItemId(subItemInput);
      return subItemMutAsync({
        id: tid,
        itemId: tid,
        workItemId: tid,
        title: subItemInput.title,
        columnId: subItemInput.columnId,
        priority: subItemInput.priority,
      });
    },
    [subItemMutAsync],
  );

  const bulkAction = useCallback((payload: Parameters<typeof bulkMutAsync>[0]) => bulkMutAsync(payload), [bulkMutAsync]);

  const refetchAction = useCallback(() => {
    refetchItems();
    if (!isPersonalSpaceId(projectId)) {
      refetchDetails();
    }
  }, [refetchItems, refetchDetails, projectId]);

  const assignItemsToDateAction = useCallback(
    (itemIds: string[], dueDate: string, quiet = false, startDate?: string | null) => {
      if (itemIds.length === 0) return;
      const data: Record<string, unknown> = { dueDate };
      if (startDate !== undefined) data.startDate = startDate;
      bulkMutAsync({
        workItemIds: itemIds,
        data,
        spaceId: projectId,
        quiet,
        successMessage:
          itemIds.length === 1
            ? 'Work item added to calendar'
            : `${itemIds.length} work items added to calendar`,
      }).catch(() => {
        // Error toast and rollback are handled by useBulkUpdate
      });
    },
    [bulkMutAsync, projectId],
  );

  const actions = useMemo(
    () => ({
      create: createAction,
      update: updateAction,
      delete: deleteAction,
      duplicate: duplicateAction,
      move: moveAction,
      reorder: reorderAction,
      createSubItem: createSubItemAction,
      bulk: bulkAction,
      refetch: refetchAction,

      // Domain Work Item Actions
      createWorkItem: createAction,
      updateWorkItem: updateAction,
      moveWorkItem: moveAction,
      deleteWorkItem: deleteAction,
      deleteItem: deleteAction,
      duplicateWorkItem: duplicateAction,
      reorderWorkItem: reorderAction,
      createSubWorkItem: createSubItemAction,
      assignItemsToDate: assignItemsToDateAction,
      fetchNextPage: itemsQ.fetchNextPage,
    }),
    [
      createAction,
      updateAction,
      deleteAction,
      duplicateAction,
      moveAction,
      reorderAction,
      createSubItemAction,
      bulkAction,
      refetchAction,
      assignItemsToDateAction,
      itemsQ.fetchNextPage,
    ]
  );

  return { state, actions };
}

export default useProject;
