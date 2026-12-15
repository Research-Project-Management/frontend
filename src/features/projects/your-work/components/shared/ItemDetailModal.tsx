'use client';

import React, { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { DetailModal } from '@/features/projects/project-id/work-items/components/modals/DetailModal';
import {
  useProjectItems,
  useUpdateItem,
  useDeleteItem,
  useDuplicateItem,
} from '@/features/projects/project-id/work-items/hooks/use-work-item';
import {
  DEFAULT_STATES,
  type ItemMutationInput,
  type Item,
} from '@/features/projects/project-id/work-items/types/item.types';
import { normalizeStates } from '@/features/projects/project-id/work-items/utils/item';
import { extractProjectFromResponse } from '@/features/projects/project-id/work-items/domain/work-item.domain';
import type { YourWorkItem } from '../../schemas/your-work.schema';
import { useProjectDetails } from '@/features/projects/shell/hooks/use-project';

function toModalItem(
  fetchedItem: Item | undefined,
  initialWorkItem: Item | YourWorkItem | null | undefined,
  projectId: string,
): Partial<Item> | undefined {
  if (fetchedItem) return fetchedItem;
  if (!initialWorkItem) return undefined;
  const resolvedProjId =
    typeof initialWorkItem.projectId === 'string' && initialWorkItem.projectId
      ? initialWorkItem.projectId
      : projectId;
  return {
    id: initialWorkItem.id,
    projectId: resolvedProjId,
    identifier: initialWorkItem.identifier,
    title: initialWorkItem.title,
    columnId: initialWorkItem.columnId,
    priority: initialWorkItem.priority,
    startDate: 'startDate' in initialWorkItem ? (initialWorkItem.startDate ?? undefined) : undefined,
    dueDate: initialWorkItem.dueDate,
    milestoneId: 'milestoneId' in initialWorkItem ? (initialWorkItem.milestoneId ?? undefined) : undefined,
    assigneeId: initialWorkItem.assigneeId ?? undefined,
    authorId: initialWorkItem.authorId ?? undefined,
    description: initialWorkItem.description ?? undefined,
    sequenceNumber: initialWorkItem.sequenceNumber,
    completed: initialWorkItem.completed,
    createdAt: initialWorkItem.createdAt,
    updatedAt: initialWorkItem.updatedAt,
  };
}

export interface ItemDetailModalProps {
  workItemId: string;
  projectId: string;
  initialWorkItem?: Item | YourWorkItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectItem?: (item: Item) => void;
  isReadOnly?: boolean;
}

export function ItemDetailModal({
  workItemId,
  projectId,
  initialWorkItem,
  open,
  onOpenChange,
  onSelectItem,
  isReadOnly,
}: ItemDetailModalProps) {
  const queryClient = useQueryClient();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const { data: projectWorkItems } = useProjectItems(projectId);
  const { data: projectDetails } = useProjectDetails(projectId);

  const updateWorkItemMutation = useUpdateItem();
  const deleteWorkItemMutation = useDeleteItem();
  const duplicateWorkItemMutation = useDuplicateItem();

  const rawItems = Array.isArray(projectWorkItems)
    ? projectWorkItems
    : (projectWorkItems?.workItems || projectWorkItems?.items || []);
  const fetchedWorkItem = (rawItems as Item[]).find((t) => t.id === workItemId);
  const modalItem = toModalItem(fetchedWorkItem, initialWorkItem, projectId);
  const resolvedProject = extractProjectFromResponse(projectDetails) ?? undefined;
  const pDetails = projectDetails as (typeof projectDetails & { yourRole?: string; workItemColumns?: Array<{ id: string; name: string; [key: string]: unknown }>; members?: Array<{ id?: string; userId?: string; [key: string]: unknown }> }) | undefined;
  const effectiveReadOnly = isReadOnly ?? (pDetails?.yourRole === 'reviewer');
  const rawColumns = projectWorkItems?.columns && projectWorkItems.columns.length > 0
    ? projectWorkItems.columns
    : Array.isArray(pDetails?.workItemColumns)
      ? pDetails.workItemColumns
      : DEFAULT_STATES;
  const columns = normalizeStates(rawColumns);
  const members = pDetails?.members || [];

  const invalidateWorkspaceData = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['your-work'] });
    queryClient.invalidateQueries({ queryKey: ['personal-work-items'] });
    queryClient.invalidateQueries({ queryKey: ['work-items', projectId] });
    queryClient.invalidateQueries({ queryKey: ['work-item', workItemId] });
  }, [queryClient, projectId, workItemId]);

  const handleSave = useCallback((data: ItemMutationInput) => {
    updateWorkItemMutation.mutate(
      {
        workItemId,
        id: workItemId,
        projectId,
        ...data,
      },
      {
        onSuccess: () => {
          invalidateWorkspaceData();
        },
      },
    );
  }, [updateWorkItemMutation, workItemId, projectId, invalidateWorkspaceData]);

  const handleConfirmDelete = useCallback(() => {
    deleteWorkItemMutation.mutate(
      { workItemId, id: workItemId, projectId },
      {
        onSuccess: () => {
          invalidateWorkspaceData();
          setConfirmDeleteOpen(false);
          onOpenChange(false);
        },
      },
    );
  }, [deleteWorkItemMutation, workItemId, projectId, invalidateWorkspaceData, onOpenChange]);

  const handleDuplicate = useCallback(() => {
    duplicateWorkItemMutation.mutate(
      { workItemId, id: workItemId, projectId },
      {
        onSuccess: () => {
          invalidateWorkspaceData();
        },
      },
    );
  }, [duplicateWorkItemMutation, workItemId, projectId, invalidateWorkspaceData]);

  if (!modalItem) return null;

  return (
    <>
      <DetailModal
        open={open}
        onOpenChange={onOpenChange}
        item={modalItem}
        columns={columns}
        members={members}
        project={resolvedProject}
        availableItems={rawItems as Item[]}
        onSelectItem={onSelectItem}
        isReadOnly={effectiveReadOnly}
        onSave={handleSave}
        onDelete={effectiveReadOnly ? undefined : () => setConfirmDeleteOpen(true)}
        onDuplicate={effectiveReadOnly ? undefined : handleDuplicate}
      />

      <ConfirmDeleteDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Delete work item"
        description="This work item will be permanently removed. This action cannot be undone."
        itemName={modalItem.title || modalItem.identifier}
        confirmLabel="Delete work item"
        loadingLabel="Deleting..."
        onConfirm={handleConfirmDelete}
        isLoading={deleteWorkItemMutation.isPending}
        variant="destructive"
      />
    </>
  );
}

export default ItemDetailModal;
