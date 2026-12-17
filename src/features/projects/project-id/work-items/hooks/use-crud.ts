'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { copyToClipboard } from '@/shared/lib/utils';
import { apiPost } from '@/shared/lib/api';
import { workItemApi } from '@/features/projects/project-id/work-items/services/item.service';
import type {
  Item,
  CreateItemInput,
  UpdateItemInput,
  ReorderItemInput,
  BulkUpdateItemInput,
  CreateSubItemInput,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  createItemSchema,
  updateItemSchema,
  reorderItemSchema,
  bulkUpdateItemSchema,
} from '@/features/projects/project-id/work-items/types/item.types';
import { resolveItemId } from '@/features/projects/project-id/work-items/utils/item';
import { extractWorkItemFromResponse } from '@/features/projects/project-id/work-items/domain/work-item.domain';
import { invalidateItemRelatedQueries } from './use-query';
import { broadcastWorkItemsMutation } from '@/features/projects/project-id/work-items/utils/cross-tab';

export const WORK_ITEM_TOAST_IDS = {
  action: 'work-item-action',
  bulk: 'work-item-bulk',
  reorder: 'work-item-reorder',
  assignment: 'work-item-assignment',
  attachment: 'work-item-attachment',
  upload: 'work-item-upload',
  comment: 'work-item-comment',
  relation: 'work-item-relation',
  clipboard: 'work-item-clipboard',
  info: 'work-item-info',
} as const;

export type WorkItemToastScope = keyof typeof WORK_ITEM_TOAST_IDS;

function resolveErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (typeof error === 'string' && error.trim()) {
    return error;
  }
  return fallback;
}

export const itemToast = {
  success: (message: string, scope: WorkItemToastScope = 'action') => {
    toast.success(message, { id: WORK_ITEM_TOAST_IDS[scope] });
  },
  error: (error: unknown, fallback: string, scope: WorkItemToastScope = 'action') => {
    toast.error(resolveErrorMessage(error, fallback), { id: WORK_ITEM_TOAST_IDS[scope] });
  },
  info: (message: string, scope: WorkItemToastScope = 'info') => {
    toast.info(message, { id: WORK_ITEM_TOAST_IDS[scope] });
  },
  dismiss: (scope: WorkItemToastScope) => {
    toast.dismiss(WORK_ITEM_TOAST_IDS[scope]);
  },
};

type ProjectItemsCache =
  | Item[]
  | ({ items?: Item[]; workItems?: Item[]; pages?: Item[][]; pageParams?: unknown[] } & Record<
      string,
      unknown
    >);

function applyOptimisticItemsUpdate(
  old: ProjectItemsCache | undefined,
  updater: (items: Item[]) => Item[],
): ProjectItemsCache | undefined {
  if (!old) return old;
  if (Array.isArray(old)) {
    return updater(old);
  }
  if (Array.isArray(old.pages)) {
    if (old.pages.length <= 1) {
      return {
        ...old,
        pages: [updater(old.pages[0] ?? [])],
      };
    }
    const pageSizes = old.pages.map((p) => p.length);
    const updatedFlat = updater(old.pages.flat());
    const nextPages: Item[][] = [];
    let offset = 0;
    for (let i = 0; i < pageSizes.length; i++) {
      if (i === pageSizes.length - 1) {
        nextPages.push(updatedFlat.slice(offset));
      } else {
        const size = pageSizes[i] ?? 0;
        nextPages.push(updatedFlat.slice(offset, offset + size));
        offset += size;
      }
    }
    return {
      ...old,
      pages: nextPages,
    };
  }
  return {
    ...old,
    ...(Array.isArray(old.items) ? { items: updater(old.items) } : {}),
    ...(Array.isArray(old.workItems) ? { workItems: updater(old.workItems) } : {}),
  };
}

interface OptimisticWorkItemMutationConfig<TVars, TResult> {
  mutationFn: (vars: TVars) => Promise<TResult>;
  getUpdater: (vars: TVars) => ((items: Item[]) => Item[]) | null;
  getProjectId?: (vars: TVars) => string | undefined;
  errorMessage: string;
  toastScope: WorkItemToastScope;
  onSuccess?: (data: TResult, vars: TVars) => void;
  onApprovalRequired?: (
    data: TResult,
    vars: TVars,
    context: { previousQueries?: Array<[readonly unknown[], ProjectItemsCache | undefined]> } | undefined,
  ) => void;
}

function useOptimisticWorkItemMutation<TVars, TResult>({
  mutationFn,
  getUpdater,
  getProjectId,
  errorMessage,
  toastScope,
  onSuccess,
  onApprovalRequired,
}: OptimisticWorkItemMutationConfig<TVars, TResult>) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ['work-items-optimistic'],
    scope: { id: 'work-items-optimistic' },
    mutationFn,
    onMutate: async (vars: TVars) => {
      const updater = getUpdater(vars);
      if (!updater) return;

      const projectId = getProjectId?.(vars);
      const workItemsKey = projectId ? (['work-items', projectId] as const) : (['work-items'] as const);

      await Promise.all([
        queryClient.cancelQueries({ queryKey: workItemsKey }),
        queryClient.cancelQueries({ queryKey: ['your-work'] }),
      ]);

      const previousQueries = queryClient.getQueriesData<ProjectItemsCache>({
        queryKey: workItemsKey,
      });

      queryClient.setQueriesData<ProjectItemsCache>({ queryKey: workItemsKey }, (old) =>
        applyOptimisticItemsUpdate(old, updater),
      );

      return { previousQueries };
    },
    onError: (error: Error, _vars, context) => {
      if (context?.previousQueries) {
        context.previousQueries.forEach(([queryKey, data]) => {
          queryClient.setQueryData(queryKey, data);
        });
      }
      itemToast.error(error, errorMessage, toastScope);
    },
    onSuccess: (data, vars, context) => {
      if (
        onApprovalRequired &&
        typeof data === 'object' &&
        data !== null &&
        'requiresApproval' in data &&
        data.requiresApproval === true
      ) {
        onApprovalRequired(data, vars, context);
        return;
      }
      onSuccess?.(data, vars);
    },
    onSettled: (_data, _error, variables) => {
      if (queryClient.isMutating({ mutationKey: ['work-items-optimistic'] }) <= 1) {
        const projectId = getProjectId?.(variables);
        invalidateItemRelatedQueries(queryClient, projectId);
        queryClient.invalidateQueries({ queryKey: ['your-work'] });
        broadcastWorkItemsMutation(projectId);
      }
    },
  });
}

// ── CRUD Mutations ──────────────────────────────────────────────────────────

export const useCreateItem = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateItemInput & { projectId: string }) => {
      const parsed = createItemSchema.safeParse(input);
      if (!parsed.success) {
        const errorMsg = parsed.error.issues[0]?.message || 'Invalid work item data';
        throw new Error(errorMsg);
      }
      const { experimentRuns: _experimentRuns, ...createPayload } = input;
      return workItemApi.items.create(createPayload);
    },
    onSuccess: async (res, variables) => {
      const created = extractWorkItemFromResponse(res);
      const createdId = created ? resolveItemId(created) : undefined;
      if (created && variables?.projectId) {
        queryClient.setQueriesData<ProjectItemsCache>(
          { queryKey: ['work-items', variables.projectId] },
          (old) =>
            applyOptimisticItemsUpdate(old, (list) => {
              if (createdId && list.some((i) => resolveItemId(i) === createdId)) {
                return list.map((i) => (resolveItemId(i) === createdId ? { ...i, ...created } : i));
              }
              return [...list, created];
            }),
        );
      }
      if (createdId && variables?.projectId && variables.experimentRuns?.length) {
        const results = await Promise.allSettled(
          variables.experimentRuns.map((run) =>
            apiPost(
              `/api/v1/spaces/${encodeURIComponent(variables.projectId)}/experiments/work-item-links`,
              {
                workItemId: createdId,
                entityId: run.id,
                title: run.name,
              },
            ),
          ),
        );
        if (results.some((r) => r.status === 'rejected')) {
          toast.error('Some selected lab runs failed to link', { id: 'wi-exp-link-err' });
        }
        void queryClient.invalidateQueries({
          queryKey: ['work-item-exp-links', variables.projectId, createdId],
        });
      }
      itemToast.success('Work item created', 'action');
    },
    onError: (error: Error) => itemToast.error(error, 'Failed to create work item', 'action'),
    onSettled: (_data, _error, variables) => {
      invalidateItemRelatedQueries(queryClient, variables?.projectId);
      queryClient.invalidateQueries({ queryKey: ['your-work'] });
    },
  });
};

function applySingleItemPatch(
  item: Item,
  data: { id?: string; itemId?: string; workItemId?: string; projectId?: string } & UpdateItemInput,
  formattedDueDate: string | null | undefined,
  formattedStartDate: string | undefined,
): Item {
  let nextAssignee = typeof data.assignee === 'object' ? data.assignee : item.assignee;
  let nextAssignees = item.assignees;
  let nextAssigneeIds = item.assigneeIds;
  let nextAssigneeId = item.assigneeId;

  if (Array.isArray(data.assigneeIds)) {
    nextAssigneeIds = data.assigneeIds;
    nextAssigneeId = data.assigneeIds[0] ?? null;
    if (data.assigneeIds.length === 0) {
      nextAssignee = null;
      nextAssignees = [];
    } else if (Array.isArray(item.assignees)) {
      const idSet = new Set(data.assigneeIds);
      const filtered = item.assignees.filter((a) => idSet.has(String(a.id || '')));
      // Clear partial assignees array if new IDs were added so resolveAssignees resolves all from project members
      nextAssignees = filtered.length === data.assigneeIds.length ? filtered : [];
      if (nextAssignee && !idSet.has(String(nextAssignee.id || ''))) {
        nextAssignee = undefined;
      }
    }
  } else if (data.assigneeId !== undefined) {
    nextAssigneeId = data.assigneeId;
    if (data.assigneeId === null) {
      nextAssignee = null;
      nextAssignees = [];
      nextAssigneeIds = [];
    } else if (typeof data.assigneeId === 'string') {
      nextAssigneeIds = [data.assigneeId];
      if (typeof data.assignee !== 'object') {
        if (nextAssignee && String(nextAssignee.id || '') !== data.assigneeId) {
          nextAssignee = undefined;
        }
        nextAssignees = [];
      }
    }
  }

  const { attachments: nextAttachments, ...safeData } = data;
  return {
    ...item,
    ...safeData,
    ...(nextAttachments && !Array.isArray(nextAttachments)
      ? { attachments: nextAttachments }
      : {}),
    assignee: nextAssignee,
    assignees: nextAssignees,
    assigneeIds: nextAssigneeIds,
    assigneeId: nextAssigneeId,
    ...(data.columnId && {
      columnId: data.columnId,
      stateId: data.columnId,
      ...(item.state && typeof item.state === 'object' && item.state.id !== data.columnId
        ? { state: undefined }
        : {}),
    }),
    ...(data.priority && { priority: data.priority }),
    ...(formattedDueDate !== undefined && { dueDate: formattedDueDate }),
    ...(formattedStartDate !== undefined && { startDate: formattedStartDate }),
  };
}

export const useUpdateItem = () => {
  const queryClient = useQueryClient();
  return useOptimisticWorkItemMutation({
    mutationFn: (
      data: { id?: string; itemId?: string; workItemId?: string; projectId?: string } & UpdateItemInput,
    ) => {
      const parsed = updateItemSchema.safeParse(data);
      if (!parsed.success) {
        const errorMsg = parsed.error.issues[0]?.message || 'Invalid work item update';
        throw new Error(errorMsg);
      }
      return workItemApi.items.update(data);
    },
    getUpdater: (data) => {
      const targetId = (data.id || data.itemId || data.workItemId) ?? '';
      if (!targetId) return null;

      const rawDueDate: unknown = data.dueDate;
      const formattedDueDate =
        rawDueDate instanceof Date ? rawDueDate.toISOString() : data.dueDate;
      const rawStartDate = (data as { startDate?: unknown }).startDate;
      const formattedStartDate =
        rawStartDate instanceof Date
          ? rawStartDate.toISOString()
          : typeof rawStartDate === 'string'
          ? rawStartDate
          : undefined;

      return (list: Item[]) =>
        list.map((item) => {
          let nextItem = item;
          if (resolveItemId(item) === targetId) {
            nextItem = applySingleItemPatch(item, data, formattedDueDate, formattedStartDate);
          }
          const hasMatchingSub =
            (Array.isArray(nextItem.subItems) &&
              nextItem.subItems.some((s) => resolveItemId(s) === targetId)) ||
            (Array.isArray(nextItem.childWorkItems) &&
              nextItem.childWorkItems.some((s) => resolveItemId(s) === targetId));

          if (hasMatchingSub) {
            const patchSubEntry = <T extends { id: string; title: string; completed: boolean; columnId: string }>(s: T): T => ({
              ...s,
              ...(data.title !== undefined && { title: data.title }),
              ...(data.completed !== undefined && { completed: data.completed }),
              ...(data.columnId !== undefined && { columnId: data.columnId }),
            });
            nextItem = {
              ...nextItem,
              ...(Array.isArray(nextItem.subItems)
                ? {
                    subItems: nextItem.subItems.map((s) =>
                      resolveItemId(s) === targetId ? patchSubEntry(s) : s,
                    ),
                  }
                : {}),
              ...(Array.isArray(nextItem.childWorkItems)
                ? {
                    childWorkItems: nextItem.childWorkItems.map((s) =>
                      resolveItemId(s) === targetId ? patchSubEntry(s) : s,
                    ),
                  }
                : {}),
            };
          }
          return nextItem;
        });
    },
    getProjectId: (vars) => vars?.projectId,
    errorMessage: 'Failed to update work item',
    toastScope: 'action',
    onSuccess: (res, vars) => {
      const targetId = (vars.id || vars.itemId || vars.workItemId) ?? '';
      const serverItem = (res as { workItem?: Item } | undefined)?.workItem;
      if (targetId && serverItem) {
        queryClient.setQueriesData<ProjectItemsCache>({ queryKey: ['work-items'] }, (old) =>
          applyOptimisticItemsUpdate(old, (list) =>
            list.map((item) =>
              resolveItemId(item) === targetId ? { ...item, ...serverItem } : item,
            ),
          ),
        );
      }
      if (targetId) {
        queryClient.invalidateQueries({ queryKey: ['work-item-activity', targetId] });
        if (vars.attachments !== undefined) {
          queryClient.invalidateQueries({ queryKey: ['work-items', targetId, 'attachments'] });
        }
      }
    },
    onApprovalRequired: (_res, vars, context) => {
      context?.previousQueries?.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey, data);
      });
      const projectId = vars.projectId;
      toast.info('Transition submitted for review', {
        id: WORK_ITEM_TOAST_IDS.action,
        action: projectId
          ? {
              label: 'Open Review',
              onClick: () => {
                window.location.assign(`/projects/${encodeURIComponent(projectId)}/review`);
              },
            }
          : undefined,
      });
    },
  });
};

export const useDeleteItem = () =>
  useOptimisticWorkItemMutation({
    mutationFn: ({
      id,
      workItemId,
    }: {
      id?: string;
      itemId?: string;
      workItemId?: string;
      projectId?: string;
    }) => workItemApi.items.delete((id || workItemId) ?? ''),
    getUpdater: ({ id, workItemId }) => {
      const targetId = (id || workItemId) ?? '';
      if (!targetId) return null;
      return (list: Item[]) =>
        list
          .filter((item) => resolveItemId(item) !== targetId)
          .map((item) => {
            const hasSub =
              (Array.isArray(item.subItems) &&
                item.subItems.some((s) => resolveItemId(s) === targetId)) ||
              (Array.isArray(item.childWorkItems) &&
                item.childWorkItems.some((s) => resolveItemId(s) === targetId));
            if (!hasSub) return item;
            return {
              ...item,
              ...(Array.isArray(item.subItems)
                ? {
                    subItems: item.subItems.filter(
                      (s) => resolveItemId(s) !== targetId,
                    ),
                  }
                : {}),
              ...(Array.isArray(item.childWorkItems)
                ? {
                    childWorkItems: item.childWorkItems.filter(
                      (s) => resolveItemId(s) !== targetId,
                    ),
                  }
                : {}),
            };
          });
    },
    getProjectId: (vars) => vars?.projectId,
    errorMessage: 'Failed to delete work item',
    toastScope: 'action',
    onSuccess: () => {
      itemToast.success('Work item deleted', 'action');
    },
  });

export const useDuplicateItem = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id?: string; itemId?: string; workItemId?: string; projectId: string }) =>
      workItemApi.items.duplicate({
        id: vars.id || vars.workItemId || vars.itemId,
        workItemId: vars.id || vars.workItemId || vars.itemId,
        itemId: vars.id || vars.workItemId || vars.itemId,
        projectId: vars.projectId,
      }),
    onSuccess: (res, variables) => {
      const duplicated = extractWorkItemFromResponse(res);
      if (duplicated && variables?.projectId) {
        const dupId = resolveItemId(duplicated);
        queryClient.setQueriesData<ProjectItemsCache>(
          { queryKey: ['work-items', variables.projectId] },
          (old) =>
            applyOptimisticItemsUpdate(old, (list) => {
              if (dupId && list.some((i) => resolveItemId(i) === dupId)) {
                return list.map((i) => (resolveItemId(i) === dupId ? { ...i, ...duplicated } : i));
              }
              return [...list, duplicated];
            }),
        );
      }
      itemToast.success('Work item duplicated', 'action');
    },
    onError: (error: Error) => itemToast.error(error, 'Failed to duplicate work item', 'action'),
    onSettled: (_data, _error, variables) => {
      invalidateItemRelatedQueries(queryClient, variables?.projectId);
      queryClient.invalidateQueries({ queryKey: ['your-work'] });
    },
  });
};

export type BulkUpdateVariables = BulkUpdateItemInput & {
  quiet?: boolean;
  successMessage?: string;
};

export const useBulkUpdate = () =>
  useOptimisticWorkItemMutation({
    mutationFn: (vars: BulkUpdateVariables) => {
      const { quiet: _quiet, successMessage: _successMessage, ...payload } = vars;
      const parsed = bulkUpdateItemSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message || 'Invalid bulk update data');
      }
      return workItemApi.items.bulkUpdate(payload);
    },
    getUpdater: (vars) => {
      const targetIds = new Set(vars.ids || vars.itemIds || vars.workItemIds || []);
      if (targetIds.size === 0) return null;
      const patch = vars.data || {};
      const { addLabel, removeLabel, clearLabels, ...restPatch } = patch;
      return (list: Item[]) =>
        list.map((item) => {
          if (targetIds.has(resolveItemId(item))) {
            let nextLabels = Array.isArray(item.labels) ? [...item.labels] : [];
            if (clearLabels) {
              nextLabels = [];
            }
            if (removeLabel) {
              nextLabels = nextLabels.filter((l) => l !== removeLabel);
            }
            if (addLabel && !nextLabels.includes(addLabel)) {
              nextLabels.push(addLabel);
            }

            let nextAssignee = typeof patch.assignee === 'object' ? patch.assignee : item.assignee;
            let nextAssignees = item.assignees;
            let nextAssigneeIds = item.assigneeIds;
            let nextAssigneeId = item.assigneeId;

            if (patch.assigneeId !== undefined) {
              nextAssigneeId = patch.assigneeId;
              if (patch.assigneeId === null) {
                nextAssignee = null;
                nextAssignees = [];
                nextAssigneeIds = [];
              } else if (typeof patch.assigneeId === 'string') {
                nextAssigneeIds = [patch.assigneeId];
                nextAssignees = [];
                if (typeof patch.assignee !== 'object') {
                  nextAssignee = undefined;
                }
              }
            }

            const { attachments: nextAttachments, ...safeRestPatch } = restPatch;
            return {
              ...item,
              ...safeRestPatch,
              ...(nextAttachments && !Array.isArray(nextAttachments)
                ? { attachments: nextAttachments }
                : {}),
              labels: nextLabels,
              assignee: nextAssignee,
              assignees: nextAssignees,
              assigneeIds: nextAssigneeIds,
              assigneeId: nextAssigneeId,
              ...(patch.columnId && {
                columnId: patch.columnId,
                stateId: patch.columnId,
                ...(item.state && typeof item.state === 'object' && item.state.id !== patch.columnId
                  ? { state: undefined }
                  : {}),
              }),
            };
          }
          return item;
        });
    },
    getProjectId: (vars) => (vars as { spaceId?: string } | undefined)?.spaceId,
    errorMessage: 'Failed to update work items',
    toastScope: 'bulk',
    onSuccess: (_data, vars) => {
      if (vars.quiet) {
        itemToast.dismiss('bulk');
        return;
      }
      if (vars.successMessage) {
        itemToast.success(vars.successMessage, 'bulk');
        return;
      }
      const count = vars.ids?.length || vars.itemIds?.length || vars.workItemIds?.length || 0;
      itemToast.success(count > 0 ? `Updated ${count} items` : 'Work items updated', 'bulk');
    },
  });

export const useBulkDelete = () =>
  useOptimisticWorkItemMutation({
    mutationFn: ({
      ids,
      itemIds,
      workItemIds,
      spaceId,
    }: {
      ids?: string[];
      itemIds?: string[];
      workItemIds?: string[];
      spaceId?: string;
    }) =>
      workItemApi.items.bulkDelete({
        ids: ids || itemIds || workItemIds,
        itemIds: ids || itemIds || workItemIds,
        workItemIds: ids || itemIds || workItemIds,
        spaceId,
      }),
    getUpdater: ({ ids, itemIds, workItemIds }) => {
      const targetIds = new Set(ids || itemIds || workItemIds || []);
      if (targetIds.size === 0) return null;
      return (list: Item[]) =>
        list
          .filter((item) => !targetIds.has(resolveItemId(item)))
          .map((item) => ({
            ...item,
            ...(Array.isArray(item.subItems)
              ? {
                  subItems: item.subItems.filter(
                    (s) => !targetIds.has(resolveItemId(s)),
                  ),
                }
              : {}),
            ...(Array.isArray(item.childWorkItems)
              ? {
                  childWorkItems: item.childWorkItems.filter(
                    (s) => !targetIds.has(resolveItemId(s)),
                  ),
                }
              : {}),
          }));
    },
    getProjectId: (vars) => vars?.spaceId,
    errorMessage: 'Failed to delete work items',
    toastScope: 'bulk',
    onSuccess: () => {
      itemToast.success('Work items deleted', 'bulk');
    },
  });

export const useCreateSubItem = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      itemId,
      workItemId,
      projectId: _projectId,
      ...data
    }: {
      id?: string;
      itemId?: string;
      workItemId?: string;
      projectId?: string;
    } & CreateSubItemInput) => {
      const targetId = (id || itemId || workItemId) ?? '';
      return workItemApi.items.createChild(targetId, data);
    },
    onSuccess: (res, variables) => {
      const parentId = (variables.id || variables.itemId || variables.workItemId) ?? '';
      const createdSub = (res as { subItem?: Item; workItem?: Item } | undefined)?.subItem
        ?? (res as { subItem?: Item; workItem?: Item } | undefined)?.workItem;
      if (parentId && createdSub) {
        const subId = resolveItemId(createdSub);
        queryClient.setQueriesData<ProjectItemsCache>({ queryKey: ['work-items'] }, (old) =>
          applyOptimisticItemsUpdate(old, (list) => {
            const updatedList = list.map((item) => {
              if (resolveItemId(item) === parentId) {
                const prevSubs = Array.isArray(item.subItems) ? item.subItems : [];
                const prevChildren = Array.isArray(item.childWorkItems) ? item.childWorkItems : [];
                const alreadyInSubs = prevSubs.some(
                  (s) => resolveItemId(s) === subId,
                );
                const alreadyInChildren = prevChildren.some((s) => resolveItemId(s) === subId);
                const subEntry = {
                  id: subId,
                  title: createdSub.title,
                  completed: Boolean(createdSub.completed),
                  columnId: createdSub.columnId,
                  rank: typeof createdSub.rank === 'number' ? createdSub.rank : prevSubs.length,
                };
                return {
                  ...item,
                  subItems: alreadyInSubs ? prevSubs : [...prevSubs, subEntry],
                  childWorkItems: alreadyInChildren ? prevChildren : [...prevChildren, subEntry],
                };
              }
              return item;
            });
            if (subId && !updatedList.some((i) => resolveItemId(i) === subId)) {
              return [
                ...updatedList,
                {
                  ...createdSub,
                  parentId,
                  parentWorkItemId: parentId,
                  parentItemId: parentId,
                },
              ];
            }
            return updatedList;
          }),
        );
      }
      if (parentId) {
        queryClient.invalidateQueries({ queryKey: ['work-item-activity', parentId] });
      }
      // Sub-item appears immediately in the list; no success toast needed
    },
    onError: (error: Error) => itemToast.error(error, 'Failed to create sub-item', 'action'),
    onSettled: (_data, _error, variables) => {
      invalidateItemRelatedQueries(queryClient, (variables as { projectId?: string } | undefined)?.projectId);
      queryClient.invalidateQueries({ queryKey: ['work-items'] });
    },
  });
};

export const useConvertSubItemToRoot = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      itemId,
      workItemId,
      projectId: _projectId,
    }: {
      id?: string;
      itemId?: string;
      workItemId?: string;
      projectId?: string;
    }) => {
      const targetId = (id || itemId || workItemId) ?? '';
      return workItemApi.items.convertToRoot(targetId);
    },
    onSuccess: (res, variables) => {
      const targetId = (variables.id || variables.itemId || variables.workItemId) ?? '';
      const serverItem = (res as { workItem?: Item } | undefined)?.workItem;
      if (targetId) {
        queryClient.setQueriesData<ProjectItemsCache>({ queryKey: ['work-items'] }, (old) =>
          applyOptimisticItemsUpdate(old, (list) =>
            list.map((item) => {
              if (resolveItemId(item) === targetId) {
                return {
                  ...item,
                  ...(serverItem ?? {}),
                  parentId: null,
                  parentWorkItemId: null,
                  parentItemId: null,
                };
              }
              const hasSub =
                (Array.isArray(item.subItems) &&
                  item.subItems.some((s) => resolveItemId(s) === targetId)) ||
                (Array.isArray(item.childWorkItems) &&
                  item.childWorkItems.some((s) => resolveItemId(s) === targetId));
              if (!hasSub) return item;
              return {
                ...item,
                ...(Array.isArray(item.subItems)
                  ? {
                      subItems: item.subItems.filter(
                        (s) => resolveItemId(s) !== targetId,
                      ),
                    }
                  : {}),
                ...(Array.isArray(item.childWorkItems)
                  ? {
                      childWorkItems: item.childWorkItems.filter(
                        (s) => resolveItemId(s) !== targetId,
                      ),
                    }
                  : {}),
              };
            }),
          ),
        );
        queryClient.invalidateQueries({ queryKey: ['work-item-activity', targetId] });
      }
      itemToast.success('Converted to top-level item', 'action');
    },
    onError: (error: Error) => itemToast.error(error, 'Failed to convert to top-level item', 'action'),
    onSettled: (_data, _error, variables) => {
      invalidateItemRelatedQueries(queryClient, (variables as { projectId?: string } | undefined)?.projectId);
      queryClient.invalidateQueries({ queryKey: ['work-items'] });
    },
  });
};

export const useReorderItem = () =>
  useOptimisticWorkItemMutation({
    mutationFn: (vars: ReorderItemInput) => {
      const parsed = reorderItemSchema.safeParse(vars);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message || 'Invalid reorder data');
      }
      return workItemApi.items.reorder(vars);
    },
    getUpdater: (vars) => {
      const targetId = (vars.workItemId || vars.id) ?? '';
      if (!targetId) return null;
      return (list: Item[]) => {
        const movingItem = list.find((item) => resolveItemId(item) === targetId);
        if (!movingItem) return list;
        const targetColumn = vars.columnId || movingItem.columnId;
        const columnPeers = list
          .filter(
            (item) =>
              resolveItemId(item) !== targetId &&
              (item.columnId || item.stateId || item.state?.id) === targetColumn,
          )
          .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));

        const updatedMovingItem: Item = {
          ...movingItem,
          ...(targetColumn && {
            columnId: targetColumn,
            stateId: targetColumn,
            ...(movingItem.state &&
            typeof movingItem.state === 'object' &&
            movingItem.state.id !== targetColumn
              ? { state: undefined }
              : {}),
          }),
        };

        const rawTargetIndex = typeof vars.rank === 'number' ? vars.rank : columnPeers.length;
        const clampedIndex = Math.max(0, Math.min(rawTargetIndex, columnPeers.length));
        columnPeers.splice(clampedIndex, 0, updatedMovingItem);

        const nextRanks = new Map<string, number>();
        columnPeers.forEach((peer, idx) => {
          nextRanks.set(resolveItemId(peer), idx);
        });

        return list.map((item) => {
          const itemId = resolveItemId(item);
          if (itemId === targetId) {
            return {
              ...updatedMovingItem,
              rank: nextRanks.get(itemId) ?? clampedIndex,
            };
          }
          if (nextRanks.has(itemId)) {
            return {
              ...item,
              rank: nextRanks.get(itemId)!,
            };
          }
          return item;
        });
      };
    },
    getProjectId: (vars) => (vars as { spaceId?: string } | undefined)?.spaceId,
    errorMessage: 'Failed to reorder work item',
    toastScope: 'reorder',
  });

export const useSubItemNotification = () => {
  const notifySubItemAdded = useCallback((_count: number = 1) => {
    // Sub-items appear immediately in the list; no success toast needed
  }, []);
  return { notifySubItemAdded };
};

export const useCopyItemText = () => {
  return useCallback((itemOrText: Partial<Item> | string, message?: string) => {
    let text = '';
    if (typeof itemOrText === 'string') {
      text = itemOrText;
    } else if (itemOrText && typeof itemOrText === 'object') {
      text = `${itemOrText.identifier ? `[${itemOrText.identifier}] ` : ''}${itemOrText.title || ''}`;
    }
    if (!text.trim()) return;
    void copyToClipboard(text).then((ok) => {
      if (ok) {
        itemToast.success(message || 'Copied to clipboard', 'clipboard');
      } else {
        itemToast.error('Could not copy to clipboard', 'clipboard');
      }
    });
  }, []);
};

