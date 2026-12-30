'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { sdkNotify as toast } from '@/features/library/sdk/ports';
import { ItemsService } from '../clients/items.client';
import type { Item } from '@/features/library/types/core.types';
import {
  itemKeys,
  curationKeys,
  invalidateCollections,
  normalizeSpaceId,
  waitForBootstrapCache,
} from '@/features/library/sdk/query-keys';
import {
  chunkUniqueIds,
  invalidateLibraryCatalogDependencies,
  removeItemsFromScopeCaches,
} from './cache-patcher.queries';

// ── Trash & Bulk Item Lifecycle Queries ──────────────────────────────────────

interface BulkMutationOutcome {
  succeededIds: string[];
  failedIds: string[];
  requestedCount: number;
}

function collectChunkOutcome(
  chunk: string[],
  res: { succeededIds?: unknown; failedIds?: unknown; count?: number } | null | undefined,
): { succeededIds: string[]; failedIds: string[] } {
  const explicitFailed = Array.isArray(res?.failedIds)
    ? res.failedIds.filter((id): id is string => typeof id === 'string' && Boolean(id))
    : [];
  const explicitSucceeded = Array.isArray(res?.succeededIds)
    ? res.succeededIds.filter((id): id is string => typeof id === 'string' && Boolean(id))
    : null;
  if (explicitSucceeded) {
    return { succeededIds: explicitSucceeded, failedIds: explicitFailed };
  }
  if (explicitFailed.length > 0) {
    const failedSet = new Set(explicitFailed);
    return {
      succeededIds: chunk.filter((id) => !failedSet.has(id)),
      failedIds: explicitFailed,
    };
  }
  return { succeededIds: chunk, failedIds: [] };
}

async function runChunkedBulkItemMutation(
  rawIdsInput: string[] | string,
  mutateSingle: (id: string) => Promise<unknown>,
  mutateBulk: (ids: string[]) => Promise<{ succeededIds?: unknown; failedIds?: unknown; count?: number } | undefined>,
): Promise<BulkMutationOutcome> {
  const rawIds = Array.isArray(rawIdsInput) ? rawIdsInput : [rawIdsInput];
  const uniqueIds = Array.from(new Set(rawIds.filter(Boolean)));
  const chunks = chunkUniqueIds(uniqueIds, 100);
  if (chunks.length === 0) {
    return { succeededIds: [], failedIds: [], requestedCount: 0 };
  }
  const succeededIds: string[] = [];
  const failedIds: string[] = [];
  if (chunks.length === 1 && chunks[0].length === 1) {
    await mutateSingle(chunks[0][0]);
    succeededIds.push(chunks[0][0]);
    return { succeededIds, failedIds, requestedCount: 1 };
  }
  const results = await Promise.all(chunks.map((chunk) => mutateBulk(chunk)));
  chunks.forEach((chunk, idx) => {
    const outcome = collectChunkOutcome(chunk, results[idx]);
    succeededIds.push(...outcome.succeededIds);
    failedIds.push(...outcome.failedIds);
  });
  return {
    succeededIds: Array.from(new Set(succeededIds)),
    failedIds: Array.from(new Set(failedIds)),
    requestedCount: uniqueIds.length,
  };
}

export function useTrash(
  spaceId: string = 'user',
  options?: { enabled?: boolean },
) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  const trashQuery = useQuery({
    queryKey: itemKeys.trash(effectiveSpaceId),
    queryFn: async ({ client, queryKey, signal }) => {
      const seeded = await waitForBootstrapCache<
        Awaited<ReturnType<typeof ItemsService.getAll>>
      >(client, effectiveSpaceId, queryKey);
      if (seeded !== undefined) return seeded;
      return ItemsService.getAll(effectiveSpaceId, { view: 'trash' }, { signal });
    },
    enabled: (options?.enabled ?? true) && Boolean(spaceId),
    select: (data): Item[] => {
      if (Array.isArray(data?.items)) return data.items;
      if (Array.isArray(data)) return data as Item[];
      return [];
    },
  });

  const trashItems: Item[] = trashQuery.data ?? [];

  const restoreMutation = useMutation({
    mutationFn: (itemId: string) => ItemsService.restore(effectiveSpaceId, itemId),
    onSuccess: () => {
      toast.success('Item restored', {
        description: 'Item has been returned to your library.',
        id: 'trash-mutation-toast',
      });
      void invalidateLibraryCatalogDependencies(queryClient, effectiveSpaceId, {
        itemsList: true,
        collections: true,
        tags: true,
        counts: true,
      });
    },
    onError: (err: Error) => {
      toast.error('Failed to restore item', {
        description: err.message || 'Please try again.',
        id: 'trash-mutation-toast',
      });
    },
  });

  const emptyTrashMutation = useMutation({
    mutationFn: async (items: Item[]): Promise<{ count: number; purgedIds: string[] }> => {
      const purgeIdsBatch = async (ids: string[]) => {
        const chunks = chunkUniqueIds(ids, 100);
        if (chunks.length === 0) return { count: 0, purgedIds: [] as string[] };
        const results = await Promise.all(
          chunks.map((chunk) => ItemsService.bulkPurge(effectiveSpaceId, chunk)),
        );
        const purgedIds: string[] = [];
        const count = results.reduce((sum, res, idx) => {
          const outcome = collectChunkOutcome(chunks[idx], res);
          purgedIds.push(...outcome.succeededIds);
          return sum + (res?.count ?? outcome.succeededIds.length);
        }, 0);
        return { count, purgedIds: Array.from(new Set(purgedIds)) };
      };

      const initialIds = Array.from(new Set(items.map((item) => item.id).filter(Boolean)));

      if (typeof ItemsService.emptyTrash === 'function') {
        const readStringArrayProp = (obj: object | undefined | null, key: string): string[] | null => {
          if (!obj) return null;
          const entry = Object.entries(obj).find(([k]) => k === key);
          if (!entry || !Array.isArray(entry[1])) return null;
          return entry[1].filter((id): id is string => typeof id === 'string' && Boolean(id));
        };

        let atomicRes: Awaited<ReturnType<typeof ItemsService.emptyTrash>> | null = null;
        try {
          atomicRes = await ItemsService.emptyTrash(effectiveSpaceId);
        } catch (_err) {
          // Fallback to paginated bulkPurge pass if backend /items/trash is unavailable
        }
        if (atomicRes) {
          const purgedCount = atomicRes.purgedCount ?? atomicRes.count ?? 0;
          const atomicPurgedIds =
            readStringArrayProp(atomicRes, 'purgedIds') ??
            readStringArrayProp(atomicRes, 'succeededIds') ??
            [];
          const failedIds = Array.isArray(atomicRes.failedIds)
            ? atomicRes.failedIds.filter(Boolean)
            : [];
          if (failedIds.length > 0) {
            const fallback = await purgeIdsBatch(failedIds);
            return {
              count: purgedCount + fallback.count,
              purgedIds: Array.from(new Set([...atomicPurgedIds, ...fallback.purgedIds])),
            };
          }
          if (typeof atomicRes.purgedCount === 'number') {
            return {
              // A zero is an authoritative result. Never infer a purge from the
              // request size when the server explicitly reports no changes.
              count: purgedCount,
              purgedIds: atomicPurgedIds,
            };
          }
        }
      }

      if (initialIds.length > 0) {
        return purgeIdsBatch(initialIds);
      }

      const collectedIds: string[] = [];
      const seen = new Set<string>();
      for (let page = 1; page <= 50; page += 1) {
        const res = await ItemsService.getAll(effectiveSpaceId, {
          view: 'trash',
          limit: 200,
          page,
        });
        const pageItems = Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res)
            ? (res as Item[])
            : [];
        const newIds = pageItems
          .map((item) => item.id)
          .filter((id): id is string => Boolean(id) && !seen.has(id));
        if (newIds.length === 0) break;
        for (const id of newIds) seen.add(id);
        collectedIds.push(...newIds);
        if (pageItems.length < 200) break;
      }
      return purgeIdsBatch(collectedIds);
    },
    onSuccess: ({ count, purgedIds }) => {
      if (purgedIds.length > 0) {
        removeItemsFromScopeCaches(queryClient, effectiveSpaceId, purgedIds, { permanent: true });
      }
      if (count === 0) {
        toast.info('Trash is already empty', {
          description: 'No items were permanently removed.',
          id: 'trash-mutation-toast',
        });
      } else {
        toast.success('Trash emptied', {
          description: `Permanently removed ${count} item${count === 1 ? '' : 's'}.`,
          id: 'trash-mutation-toast',
        });
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: itemKeys.trash(effectiveSpaceId) });
      void invalidateCollections(queryClient, effectiveSpaceId);
    },
    onError: (err: Error) => {
      toast.error('Failed to empty trash', {
        description: err.message || 'Please try again.',
        id: 'trash-mutation-toast',
      });
    },
  });

  return {
    trashItems,
    isLoading: trashQuery.isLoading,
    isError: trashQuery.isError,
    error: trashQuery.error,
    isRestoring: restoreMutation.isPending,
    refetch: trashQuery.refetch,
    restoreItem: restoreMutation.mutateAsync,
    emptyTrash: () => emptyTrashMutation.mutateAsync(trashItems),
  };
}

export function useDeleteLibraryItemsMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: (itemIds: string[] | string) =>
      runChunkedBulkItemMutation(
        itemIds,
        (id) => ItemsService.delete(effectiveSpaceId, id),
        (chunk) => ItemsService.bulkTrash(effectiveSpaceId, chunk),
      ),
    onSuccess: ({ succeededIds, failedIds }) => {
      if (succeededIds.length > 0) {
        removeItemsFromScopeCaches(queryClient, effectiveSpaceId, succeededIds);
      }
      if (failedIds.length > 0 && succeededIds.length === 0) {
        toast.error(`Failed to move ${failedIds.length} item(s) to trash`, { id: 'item-delete' });
      } else if (failedIds.length > 0) {
        toast.warning(
          `Moved ${succeededIds.length} item(s) to trash; ${failedIds.length} could not be moved`,
          { id: 'item-delete' },
        );
      } else if (succeededIds.length === 0) {
        toast.info('No items moved to trash', { id: 'item-delete' });
      } else {
        toast.success(
          succeededIds.length === 1
            ? 'Item moved to trash'
            : `Moved ${succeededIds.length} items to trash`,
          { id: 'item-delete' },
        );
      }
    },
    onSettled: () => {
      void invalidateLibraryCatalogDependencies(queryClient, effectiveSpaceId, {
        itemsList: true,
        collections: true,
        tags: true,
        counts: true,
        smartCollections: true,
      });
      void queryClient.invalidateQueries({ queryKey: itemKeys.trash(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.duplicates(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.integrity(effectiveSpaceId) });
    },
    onError: (err: Error) => {
      toast.error('Failed to delete items', {
        description: err.message || 'Please try again.',
        id: 'item-delete',
      });
    },
  });
}

export function useBatchRestoreItemsMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: (itemIds: string[] | string) =>
      runChunkedBulkItemMutation(
        itemIds,
        (id) => ItemsService.restore(effectiveSpaceId, id),
        (chunk) => ItemsService.bulkRestore(effectiveSpaceId, chunk),
      ),
    onSuccess: ({ succeededIds, failedIds }) => {
      if (failedIds.length > 0 && succeededIds.length === 0) {
        toast.error(`Failed to restore ${failedIds.length} item(s)`, { id: 'item-restore' });
      } else if (failedIds.length > 0) {
        toast.warning(
          `Restored ${succeededIds.length} item(s); ${failedIds.length} could not be restored`,
          { id: 'item-restore' },
        );
      } else if (succeededIds.length === 0) {
        toast.info('No items restored', { id: 'item-restore' });
      } else {
        toast.success(
          `Restored ${succeededIds.length} ${succeededIds.length === 1 ? 'item' : 'items'}`,
          { id: 'item-restore' },
        );
      }
    },
    onSettled: () => {
      void invalidateLibraryCatalogDependencies(queryClient, effectiveSpaceId, {
        itemsList: true,
        collections: true,
        tags: true,
        counts: true,
        smartCollections: true,
      });
      void queryClient.invalidateQueries({ queryKey: itemKeys.trash(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.duplicates(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.integrity(effectiveSpaceId) });
    },
    onError: (err: Error) => {
      toast.error('Failed to restore items', {
        description: err.message || 'Please try again.',
        id: 'item-restore',
      });
    },
  });
}

export function useBatchPurgeItemsMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: async (itemIds: string[] | string): Promise<BulkMutationOutcome> => {
      const rawIds = Array.isArray(itemIds) ? itemIds : [itemIds];
      const uniqueIds = Array.from(new Set(rawIds.filter(Boolean)));
      const chunks = chunkUniqueIds(uniqueIds, 100);
      if (chunks.length === 0) return { succeededIds: [], failedIds: [], requestedCount: 0 };
      const results = await Promise.all(
        chunks.map((chunk) => ItemsService.bulkPurge(effectiveSpaceId, chunk)),
      );
      const succeededIds: string[] = [];
      const failedIds: string[] = [];
      chunks.forEach((chunk, idx) => {
        const outcome = collectChunkOutcome(chunk, results[idx]);
        succeededIds.push(...outcome.succeededIds);
        failedIds.push(...outcome.failedIds);
      });
      return {
        succeededIds: Array.from(new Set(succeededIds)),
        failedIds: Array.from(new Set(failedIds)),
        requestedCount: uniqueIds.length,
      };
    },
    onSuccess: ({ succeededIds, failedIds }) => {
      if (succeededIds.length > 0) {
        removeItemsFromScopeCaches(queryClient, effectiveSpaceId, succeededIds, { permanent: true });
      }
      if (failedIds.length > 0 && succeededIds.length === 0) {
        toast.error(`Failed to permanently delete ${failedIds.length} item(s)`, { id: 'item-purge' });
      } else if (failedIds.length > 0) {
        toast.warning(
          `Permanently deleted ${succeededIds.length} item(s); ${failedIds.length} failed`,
          { id: 'item-purge' },
        );
      } else if (succeededIds.length === 0) {
        toast.info('No items permanently deleted', { id: 'item-purge' });
      } else {
        toast.success(
          `Permanently deleted ${succeededIds.length} ${succeededIds.length === 1 ? 'item' : 'items'}`,
          { id: 'item-purge' },
        );
      }
    },
    onSettled: () => {
      void invalidateLibraryCatalogDependencies(queryClient, effectiveSpaceId, {
        itemsList: true,
        collections: true,
        tags: true,
        counts: true,
        smartCollections: true,
      });
      void queryClient.invalidateQueries({ queryKey: itemKeys.trash(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.duplicates(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.integrity(effectiveSpaceId) });
    },
    onError: (err: Error) => {
      toast.error('Failed to permanently delete items', {
        description: err.message || 'Please try again.',
        id: 'item-purge',
      });
    },
  });
}

// ── Tags Query Hooks ─────────────────────────────────────────────────────────
