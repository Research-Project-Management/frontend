'use client';

import React, { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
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
): Partial<Item> | undefined {
  if (fetchedItem) return fetchedItem;
  if (!initialWorkItem) return undefined;
  return {
    id: initialWorkItem.id,
    identifier: initialWorkItem.identifier,
    title: initialWorkItem.title,
    columnId: initialWorkItem.columnId,
    priority: initialWorkItem.priority,
    dueDate: initialWorkItem.dueDate,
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
}

export function ItemDetailModal({
  workItemId,
  projectId,
  initialWorkItem,
  open,
  onOpenChange,
}: ItemDetailModalProps) {
  const queryClient = useQueryClient();

  const { data: projectWorkItems } = useProjectItems(projectId);
  const { data: projectDetails } = useProjectDetails(projectId);

  const updateWorkItemMutation = useUpdateItem();
  const deleteWorkItemMutation = useDeleteItem();
  const duplicateWorkItemMutation = useDuplicateItem();

  const rawItems = Array.isArray(projectWorkItems)
    ? projectWorkItems
    : (projectWorkItems?.workItems || projectWorkItems?.items || []);
  const fetchedWorkItem = (rawItems as Item[]).find((t) => t.id === workItemId);
  const modalItem = toModalItem(fetchedWorkItem, initialWorkItem);
  const resolvedProject = extractProjectFromResponse(projectDetails) ?? undefined;
  const pDetails = projectDetails as (typeof projectDetails & { workItemColumns?: Array<{ id: string; name: string; [key: string]: unknown }>; members?: Array<{ id?: string; userId?: string; [key: string]: unknown }> }) | undefined;
  const rawColumns = projectWorkItems?.columns && projectWorkItems.columns.length > 0
    ? projectWorkItems.columns
    : Array.isArray(pDetails?.workItemColumns)
      ? pDetails.workItemColumns
      : DEFAULT_STATES;
  const columns = normalizeStates(rawColumns);
  const members = pDetails?.members || [];

  const invalidateWorkspaceData = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['your-work'] });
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

  const handleDelete = useCallback(() => {
    deleteWorkItemMutation.mutate(
      { workItemId, id: workItemId, projectId },
      {
        onSuccess: () => {
          invalidateWorkspaceData();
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
    <DetailModal
      open={open}
      onOpenChange={onOpenChange}
      item={modalItem}
      columns={columns}
      members={members}
      project={resolvedProject}
      onSave={handleSave}
      onDelete={handleDelete}
      onDuplicate={handleDuplicate}
    />
  );
}

export default ItemDetailModal;
