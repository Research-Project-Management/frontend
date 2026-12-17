'use client';

import { useEffect, useRef } from 'react';
import type { Socket } from 'socket.io-client';
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { NAMESPACES } from '@/shared/realtime/config';
import { socketPool } from '@/shared/realtime/socket-pool';
import { workItemApi } from '@/features/projects/project-id/work-items/services/item.service';
import {
  acquireWorkItemsLeaderLock,
  broadcastWorkItemDeleted,
  broadcastWorkItemsMutation,
  subscribeWorkItemsCrossTab,
} from '@/features/projects/project-id/work-items/utils/cross-tab';
import type {
  Item,
  UseRealtimeItemsOptions,
} from '@/features/projects/project-id/work-items/types/item.types';

export type { UseRealtimeItemsOptions };

export const WORK_ITEMS_SOCKET_EVENTS = {
  JOIN: 'work-items:join',
  LEAVE: 'work-items:leave',
  CREATED: 'work-item:created',
  UPDATED: 'work-item:updated',
  DELETED: 'work-item:deleted',
  BULK_UPDATED: 'work-item:bulk_updated',
  BULK_DELETED: 'work-item:bulk_deleted',
  STATE_CHANGED: 'work-item:state_changed',
  STATE_UPDATED: 'state:updated',
  COMMENT_CREATED: 'comment:created',
  COMMENT_UPDATED: 'comment:updated',
  COMMENT_DELETED: 'comment:deleted',
  ATTACHMENT_CREATED: 'attachment:created',
  ATTACHMENT_DELETED: 'attachment:deleted',
  ACCESS_REVOKED: 'work-items:access_revoked',
} as const;

interface WorkItemSocketPayload {
  spaceId?: string;
  workItemId?: string;
  entityId?: string;
  entityType?: string;
  verb?: string;
}

type CachedProjectItems =
  | Item[]
  | InfiniteData<Item[]>
  | { items?: Item[]; workItems?: Item[] };

function mapCachedItems(
  old: CachedProjectItems | undefined,
  transform: (items: Item[]) => Item[],
): CachedProjectItems | undefined {
  if (!old) return old;
  if (Array.isArray(old)) {
    return transform(old);
  }
  if ('pages' in old && Array.isArray(old.pages)) {
    return {
      ...old,
      pages: old.pages.map((page) => transform(page)),
    };
  }
  return {
    ...old,
    ...('items' in old && Array.isArray(old.items) ? { items: transform(old.items) } : {}),
    ...('workItems' in old && Array.isArray(old.workItems) ? { workItems: transform(old.workItems) } : {}),
  };
}

export function useRealtimeItems({
  projectId,
  enabled = true,
  onWorkItemDeleted,
  onStateReordered,
}: UseRealtimeItemsOptions) {
  const queryClient = useQueryClient();
  const callbacksRef = useRef({
    onWorkItemDeleted,
    onStateReordered,
  });

  useEffect(() => {
    callbacksRef.current = {
      onWorkItemDeleted,
      onStateReordered,
    };
  }, [onWorkItemDeleted, onStateReordered]);

  useEffect(() => {
    if (!enabled || !projectId || typeof window === 'undefined') return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingInvalidateStates = false;
    let pendingFullActiveRefetch = false;
    const pendingTargetIds = new Set<string>();
    const pendingPatchIds = new Set<string>();
    let needsRefreshOnVisible = false;
    let disposed = false;

    const removeIdsInPlace = (deletedIds: string[]) => {
      if (deletedIds.length === 0) return;
      const deletedSet = new Set(deletedIds);
      const pruneItems = (list: Item[]): Item[] =>
        list
          .filter((item) => !deletedSet.has(item.id))
          .map((item) => {
            const raw = item as Item & {
              childWorkItems?: Item[];
              subItems?: Item[];
              childWorkItemCount?: number;
            };
            const hasChildren =
              Array.isArray(raw.childWorkItems) || Array.isArray(raw.subItems);
            if (!hasChildren) return item;
            const nextChildWorkItems = Array.isArray(raw.childWorkItems)
              ? pruneItems(raw.childWorkItems)
              : undefined;
            const nextSubItems = Array.isArray(raw.subItems)
              ? pruneItems(raw.subItems)
              : undefined;
            const nextCount = nextChildWorkItems
              ? nextChildWorkItems.length
              : nextSubItems
                ? nextSubItems.length
                : raw.childWorkItemCount;
            return {
              ...item,
              ...(nextChildWorkItems ? { childWorkItems: nextChildWorkItems } : {}),
              ...(nextSubItems ? { subItems: nextSubItems } : {}),
              ...(typeof raw.childWorkItemCount === 'number' && nextCount !== undefined
                ? { childWorkItemCount: nextCount }
                : {}),
            };
          });
      queryClient.setQueriesData<CachedProjectItems>(
        { queryKey: ['work-items', projectId] },
        (old) => mapCachedItems(old, pruneItems),
      );
      for (const deletedId of deletedIds) {
        queryClient.removeQueries({ queryKey: ['work-item', deletedId] });
      }
      queryClient.invalidateQueries({
        queryKey: ['project-state-counts', projectId],
        refetchType: 'active',
      });
    };

    const removeItemInPlace = (deletedId: string) => removeIdsInPlace([deletedId]);

    const patchItemInPlace = (updated: Item) => {
      queryClient.setQueriesData<CachedProjectItems>(
        { queryKey: ['work-items', projectId] },
        (old) =>
          mapCachedItems(old, (list) =>
            list.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
          ),
      );
      queryClient.setQueryData(['work-item', updated.id], updated);
    };

    const shouldInvalidateProjectStates = (
      payload: WorkItemSocketPayload | undefined,
      forceStateInvalidation: boolean,
    ): boolean => {
      if (forceStateInvalidation) return true;
      if (!payload?.verb) return false;
      if (payload.entityType === 'project') return true;
      const verb = payload.verb.toLowerCase();
      return (
        verb.includes('state') ||
        verb.includes('column') ||
        verb.includes('delete') ||
        verb.includes('create') ||
        verb.includes('archive') ||
        verb.includes('restore') ||
        verb.includes('transition')
      );
    };

    const flushInvalidations = () => {
      const invalidateStates = pendingInvalidateStates;
      const needsFullRefetch = pendingFullActiveRefetch;
      const targetIds = Array.from(pendingTargetIds);
      const patchIds = Array.from(pendingPatchIds);
      pendingInvalidateStates = false;
      pendingFullActiveRefetch = false;
      pendingTargetIds.clear();
      pendingPatchIds.clear();
      needsRefreshOnVisible = false;

      if (needsFullRefetch || patchIds.length > 3) {
        queryClient.invalidateQueries({
          queryKey: ['work-items', projectId],
          refetchType: 'active',
        });
      } else if (patchIds.length > 0) {
        // Fetch only the mutated item(s) and patch pages in-place to avoid
        // sequential refetch storms across all loaded infinite-query pages.
        void Promise.all(
          patchIds.map(async (id) => {
            try {
              const { workItem } = await workItemApi.items.getById(id);
              if (!disposed && workItem && typeof workItem === 'object' && 'id' in workItem) {
                patchItemInPlace(workItem as Item);
              }
            } catch (_err) {
              // Fallback to active-only invalidation if single-item fetch fails
              if (!disposed) {
                queryClient.invalidateQueries({
                  queryKey: ['work-items', projectId],
                  refetchType: 'active',
                });
              }
            }
          }),
        );
      }

      if (invalidateStates) {
        queryClient.invalidateQueries({
          queryKey: ['project-states', projectId],
          refetchType: 'active',
        });
        queryClient.invalidateQueries({
          queryKey: ['project-state-counts', projectId],
          refetchType: 'active',
        });
      }

      for (const id of targetIds) {
        queryClient.invalidateQueries({ queryKey: ['comments', id], refetchType: 'active' });
        queryClient.invalidateQueries({
          queryKey: ['work-item-comments', id],
          refetchType: 'active',
        });
        queryClient.invalidateQueries({
          queryKey: ['work-item-activity', id],
          refetchType: 'active',
        });
      }
    };

    const scheduleInvalidation = (
      payload: WorkItemSocketPayload | undefined,
      options: { forceStateInvalidation?: boolean; requiresFullRefetch?: boolean } = {},
    ) => {
      if (payload?.spaceId && payload.spaceId !== projectId) {
        return;
      }

      if (shouldInvalidateProjectStates(payload, Boolean(options.forceStateInvalidation))) {
        pendingInvalidateStates = true;
      }

      const targetId = payload?.workItemId || payload?.entityId;
      if (targetId && targetId !== projectId) {
        pendingTargetIds.add(targetId);
        if (!options.requiresFullRefetch) {
          pendingPatchIds.add(targetId);
        }
      } else {
        pendingFullActiveRefetch = true;
      }

      if (options.requiresFullRefetch) {
        pendingFullActiveRefetch = true;
      }

      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }

      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        if (typeof document !== 'undefined' && document.hidden) {
          needsRefreshOnVisible = true;
          return;
        }
        flushInvalidations();
      }, 300);
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden && needsRefreshOnVisible) {
        flushInvalidations();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    const unsubscribeCrossTab = subscribeWorkItemsCrossTab(projectId, (event) => {
      if (event.type === 'ITEM_DELETED') {
        removeItemInPlace(event.workItemId);
        callbacksRef.current.onWorkItemDeleted?.(event.workItemId);
        return;
      }
      scheduleInvalidation(
        { spaceId: event.projectId, workItemId: event.type === 'ITEM_MUTATED' ? event.workItemId : undefined },
        { requiresFullRefetch: event.type === 'INVALIDATE_PROJECT' || !('workItemId' in event && event.workItemId) },
      );
    });

    // Only the leader tab holds the Socket.IO room subscription for this project;
    // follower tabs receive updates via BroadcastChannel.
    let activeSocket: Socket | null = null;
    let detachSocketListeners: (() => void) | null = null;

    const attachLeaderSocket = () => {
      if (disposed || activeSocket) return;
      const socket: Socket = socketPool.acquire(NAMESPACES.WORK_ITEMS);
      activeSocket = socket;

      const joinProjectRoom = () => {
        socket.emit(WORK_ITEMS_SOCKET_EVENTS.JOIN, { spaceId: projectId });
      };

      const handleCreated = (payload?: WorkItemSocketPayload) => {
        if (payload?.spaceId && payload.spaceId !== projectId) return;
        scheduleInvalidation(payload, {
          forceStateInvalidation: true,
          requiresFullRefetch: true,
        });
        broadcastWorkItemsMutation(projectId);
      };

      const handleUpdated = (payload?: WorkItemSocketPayload) => {
        if (payload?.spaceId && payload.spaceId !== projectId) return;
        const targetId = payload?.workItemId || payload?.entityId;
        scheduleInvalidation(payload, {
          forceStateInvalidation: !targetId,
          requiresFullRefetch: !targetId,
        });
        broadcastWorkItemsMutation(projectId, targetId);
      };

      const handleDeleted = (payload?: WorkItemSocketPayload) => {
        if (payload?.spaceId && payload.spaceId !== projectId) return;
        const deletedId = payload?.workItemId || payload?.entityId;
        if (deletedId && deletedId !== projectId) {
          removeItemInPlace(deletedId);
          broadcastWorkItemDeleted(projectId, deletedId);
          callbacksRef.current.onWorkItemDeleted?.(deletedId);
        } else {
          scheduleInvalidation(payload, {
            forceStateInvalidation: true,
            requiresFullRefetch: true,
          });
          broadcastWorkItemsMutation(projectId);
        }
      };

      const handleStateChanged = (payload?: WorkItemSocketPayload) => {
        if (payload?.spaceId && payload.spaceId !== projectId) return;
        const targetId = payload?.workItemId || payload?.entityId;
        scheduleInvalidation(payload, {
          forceStateInvalidation: true,
          requiresFullRefetch: !targetId,
        });
        broadcastWorkItemsMutation(projectId, targetId);
      };

      const handleStateUpdated = (payload?: WorkItemSocketPayload) => {
        if (payload?.spaceId && payload.spaceId !== projectId) return;
        scheduleInvalidation(payload, {
          forceStateInvalidation: true,
          requiresFullRefetch: true,
        });
        broadcastWorkItemsMutation(projectId);
        callbacksRef.current.onStateReordered?.();
      };

      const handleAccessRevoked = (payload?: { spaceId?: string }) => {
        if (payload?.spaceId && payload.spaceId !== projectId) return;
        if (debounceTimer) {
          clearTimeout(debounceTimer);
          debounceTimer = null;
        }
        pendingInvalidateStates = false;
        pendingFullActiveRefetch = false;
        pendingTargetIds.clear();
        pendingPatchIds.clear();
        if (socket.connected) {
          socket.emit(WORK_ITEMS_SOCKET_EVENTS.LEAVE, { spaceId: projectId });
        }
        queryClient.invalidateQueries({
          queryKey: ['work-items', projectId],
          refetchType: 'active',
        });
      };

      const handleBulkUpdated = (payload?: WorkItemSocketPayload) => {
        if (payload?.spaceId && payload.spaceId !== projectId) return;
        scheduleInvalidation(payload, {
          forceStateInvalidation: true,
          requiresFullRefetch: true,
        });
        broadcastWorkItemsMutation(projectId);
      };

      const handleBulkDeleted = (
        payload?: WorkItemSocketPayload & { itemIds?: string[]; workItemIds?: string[] },
      ) => {
        if (payload?.spaceId && payload.spaceId !== projectId) return;
        const rawIds = payload?.itemIds ?? payload?.workItemIds;
        const ids = Array.isArray(rawIds)
          ? rawIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
          : [];
        if (ids.length > 0) {
          removeIdsInPlace(ids);
          for (const id of ids) {
            broadcastWorkItemDeleted(projectId, id);
            callbacksRef.current.onWorkItemDeleted?.(id);
          }
        } else {
          scheduleInvalidation(payload, {
            forceStateInvalidation: true,
            requiresFullRefetch: true,
          });
          broadcastWorkItemsMutation(projectId);
        }
      };

      const handleCommentOrAttachmentEvent = (payload?: WorkItemSocketPayload) => {
        if (payload?.spaceId && payload.spaceId !== projectId) return;
        const targetId = payload?.workItemId || payload?.entityId;
        if (targetId && targetId !== projectId) {
          queryClient.invalidateQueries({
            queryKey: ['work-items', targetId, 'attachments'],
            refetchType: 'active',
          });
        }
        scheduleInvalidation(payload, { requiresFullRefetch: !targetId });
      };

      socket.on('connect', joinProjectRoom);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.CREATED, handleCreated);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.UPDATED, handleUpdated);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.DELETED, handleDeleted);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.BULK_UPDATED, handleBulkUpdated);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.BULK_DELETED, handleBulkDeleted);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.STATE_CHANGED, handleStateChanged);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.STATE_UPDATED, handleStateUpdated);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.COMMENT_CREATED, handleCommentOrAttachmentEvent);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.COMMENT_UPDATED, handleCommentOrAttachmentEvent);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.COMMENT_DELETED, handleCommentOrAttachmentEvent);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.ATTACHMENT_CREATED, handleCommentOrAttachmentEvent);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.ATTACHMENT_DELETED, handleCommentOrAttachmentEvent);
      socket.on(WORK_ITEMS_SOCKET_EVENTS.ACCESS_REVOKED, handleAccessRevoked);

      if (socket.connected) {
        joinProjectRoom();
      }

      detachSocketListeners = () => {
        socket.off('connect', joinProjectRoom);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.CREATED, handleCreated);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.UPDATED, handleUpdated);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.DELETED, handleDeleted);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.BULK_UPDATED, handleBulkUpdated);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.BULK_DELETED, handleBulkDeleted);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.STATE_CHANGED, handleStateChanged);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.STATE_UPDATED, handleStateUpdated);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.COMMENT_CREATED, handleCommentOrAttachmentEvent);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.COMMENT_UPDATED, handleCommentOrAttachmentEvent);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.COMMENT_DELETED, handleCommentOrAttachmentEvent);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.ATTACHMENT_CREATED, handleCommentOrAttachmentEvent);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.ATTACHMENT_DELETED, handleCommentOrAttachmentEvent);
        socket.off(WORK_ITEMS_SOCKET_EVENTS.ACCESS_REVOKED, handleAccessRevoked);
        if (socket.connected) {
          socket.emit(WORK_ITEMS_SOCKET_EVENTS.LEAVE, { spaceId: projectId });
        }
        socketPool.release(NAMESPACES.WORK_ITEMS);
        activeSocket = null;
      };
    };

    const releaseLeaderLock = acquireWorkItemsLeaderLock(projectId, (isLeader) => {
      if (isLeader) {
        attachLeaderSocket();
      } else {
        detachSocketListeners?.();
        detachSocketListeners = null;
      }
    });

    return () => {
      disposed = true;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      unsubscribeCrossTab();
      releaseLeaderLock();
      detachSocketListeners?.();
      detachSocketListeners = null;
    };
  }, [projectId, enabled, queryClient]);
}
