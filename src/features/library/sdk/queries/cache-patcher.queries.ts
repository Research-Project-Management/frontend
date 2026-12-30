import { useCallback, useEffect } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { multiTabBus } from '@/shared/lib/multi-tab';
import { getNavigationPrefetchPort, getBinaryCachePort } from '@/features/library/sdk/ports';
import type { Item } from '@/features/library/types/core.types';
import { getMappedItemMeta, setMappedItemMeta } from '@/features/library/domain/metadata/mapper';
import type { InvalidationClient } from '@/features/library/types/ingestion.types';
import {
  itemKeys,
  tagKeys,
  savedSearchKeys,
  annotationKeys,
  invalidateCollections,
  normalizeSpaceId,
} from '@/features/library/sdk/query-keys';
import { resolveAllItemAttachmentUrls } from '@/features/library/domain/identifiers';
import { getNumberField, isRecord } from '@/features/library/domain/type-guards';
import { warmViewerPool } from '@/features/library/subsystems/reader/domain/tab-pool';
import {
  isTrashQueryKey, doesItemMatchQueryFilter, MEMBERSHIP_MUTATION_KEYS,
  doesPatchAffectMembership, isMetadataOnlyPatch, hasMembershipFieldsChanged,
} from '@/features/library/domain/system-views.policy';

type ReaderResourceCleanupHandler = (
  itemIds: Iterable<string>,
  options?: { spaceId?: string; candidateUrls?: Iterable<string | null | undefined> },
) => void;
let readerResourceCleanupHandler: ReaderResourceCleanupHandler | null = null;
export function registerReaderResourceCleanupHandler(handler: ReaderResourceCleanupHandler): void {
  readerResourceCleanupHandler = handler;
}

export {
  isTrashQueryKey,
  doesItemMatchQueryFilter,
  MEMBERSHIP_MUTATION_KEYS,
  doesPatchAffectMembership,
  isMetadataOnlyPatch,
  hasMembershipFieldsChanged,
};

export type { InvalidationClient };
export function chunkUniqueIds(ids: readonly string[], chunkSize = 100): string[][] {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return [];
  const safeChunkSize = Math.max(1, chunkSize);
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += safeChunkSize) {
    chunks.push(unique.slice(i, i + safeChunkSize));
  }
  return chunks;
}

function isCachedItem(val: unknown): val is Item {
  return isRecord(val) && typeof val.id === 'string';
}

function isItemLikeRecord(val: unknown): val is Item {
  return isRecord(val);
}

function assertIsItem(_val: unknown): asserts _val is Item {}

function toPartialAsItem(val: Partial<Item> & { id: string }): Item {
  assertIsItem(val);
  return val;
}

export function extractItemFromCacheData(data: unknown, itemId: string): Item | undefined {
  if (!data || !itemId) return undefined;
  if (Array.isArray(data)) {
    return data.find((it: unknown): it is Item => isCachedItem(it) && it.id === itemId);
  }
  if (!isRecord(data)) return undefined;
  const recordData: Record<string, unknown> = data;
  if (isCachedItem(recordData.item) && recordData.item.id === itemId) {
    return recordData.item;
  }
  if (isCachedItem(data) && data.id === itemId) {
    return data;
  }
  if (Array.isArray(recordData.items)) {
    const found = recordData.items.find(
      (it: unknown): it is Item => isCachedItem(it) && it.id === itemId,
    );
    if (found) return found;
  }
  if (Array.isArray(recordData.pages)) {
    for (const page of recordData.pages) {
      if (isRecord(page) && Array.isArray(page.items)) {
        const found = page.items.find(
          (it: unknown): it is Item => isCachedItem(it) && it.id === itemId,
        );
        if (found) return found;
      }
    }
  }
  return undefined;
}

function hasFullBackendItemFlag(patch?: Partial<Item> | Record<string, unknown> | null): boolean {
  if (!patch || typeof patch !== "object") return false;
  return getMappedItemMeta(patch)?.isFullBackendItem === true;
}

function stripNullOrUndefinedKeys(record?: Record<string, unknown> | null): Record<string, unknown> {
  if (!record || typeof record !== "object") return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    if (v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

function stripUndefinedKeys(record?: Record<string, unknown> | null): Record<string, unknown> {
  if (!record || typeof record !== "object") return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

const IDENTIFIER_FIELD_TO_TYPES: Record<string, readonly string[]> = {
  doi: ["doi"],
  isbn: ["isbn"],
  issn: ["issn"],
  pmid: ["pmid"],
  pmcid: ["pmcid"],
  arxivid: ["arxiv", "arxivid", "archiveid"],
  archiveid: ["arxiv", "arxivid", "archiveid"],
};

/**
 * Preserves cached user-reading-state fields (`isStarred`, `isRead`, `readStatus`,
 * `rating`, `lastReadAt`, `lastOpenedAt`, `currentPage`, `lastReadPage`, `scrollPosition`,
 * `readProgress`, `readingProgress`) on a target cache patch when the incoming payload
 * does not explicitly carry user reading state.
 */
export function preserveCachedUserReadingState(
  target: Partial<Item> | Record<string, unknown>,
  existing: Item,
  sourcePayload?: unknown,
): void {
  const targetVal: unknown = target;
  if (!isRecord(targetVal)) return;
  const src: Record<string, unknown> = isRecord(sourcePayload) ? sourcePayload : targetVal;
  targetVal.isStarred = existing.isStarred ?? src.isStarred ?? false;
  targetVal.isRead = existing.isRead ?? src.isRead ?? false;
  targetVal.readStatus = existing.readStatus ?? src.readStatus ?? 'unread';
  targetVal.rating = existing.rating ?? src.rating ?? 0;
  if (existing.lastReadAt !== undefined) targetVal.lastReadAt = existing.lastReadAt;
  if (existing.lastOpenedAt !== undefined) targetVal.lastOpenedAt = existing.lastOpenedAt;
  if (existing.currentPage !== undefined) targetVal.currentPage = existing.currentPage;
  if (existing.lastReadPage !== undefined) targetVal.lastReadPage = existing.lastReadPage;
  if (existing.scrollPosition !== undefined) targetVal.scrollPosition = existing.scrollPosition;
  if (existing.readProgress !== undefined) targetVal.readProgress = existing.readProgress;
  const existingVal: unknown = existing;
  const readingProgress = getNumberField(existingVal, 'readingProgress');
  if (readingProgress !== undefined) targetVal.readingProgress = readingProgress;
}

/**
 * Merges a partial item patch onto an existing cached Item while preserving user-state fields
 * (`isStarred`, `isRead`, `readStatus`, `rating`, `lastReadAt`) when `patch` came
 * from `mapBackendItem(raw)` without explicit user-state data (`_hasExplicitUserState === false`),
 * and cleanly merging `extraFields` and `metadata` (or replacing them on full backend responses).
 */
export function mergeCachedItemWithPatch(current: Item, patch: Partial<Item>): Item {
  const patchMeta = getMappedItemMeta(patch);
  const currentMeta = getMappedItemMeta(current);
  const preserveUserState = patchMeta?.hasExplicitUserState === false;

  const isFullBackendReplace = hasFullBackendItemFlag(patch);

  const rawMergedExtraFields = isFullBackendReplace
    ? patch.extraFields && typeof patch.extraFields === "object"
      ? { ...patch.extraFields }
      : {}
    : patch.extraFields && typeof patch.extraFields === "object"
      ? {
          ...(current.extraFields && typeof current.extraFields === "object"
            ? current.extraFields
            : {}),
          ...patch.extraFields,
        }
      : current.extraFields;

  const mergedExtraFields =
    rawMergedExtraFields && typeof rawMergedExtraFields === "object"
      ? isFullBackendReplace
        ? stripNullOrUndefinedKeys(rawMergedExtraFields)
        : stripUndefinedKeys(rawMergedExtraFields)
      : rawMergedExtraFields;

  const rawMergedMetadata = isFullBackendReplace
    ? patch.metadata !== undefined
      ? patch.metadata
      : undefined
    : patch.metadata && typeof patch.metadata === "object"
      ? {
          ...(current.metadata && typeof current.metadata === "object"
            ? current.metadata
            : {}),
          ...patch.metadata,
        }
      : current.metadata;

  let mergedMetadata = rawMergedMetadata;
  if (mergedMetadata && typeof mergedMetadata === "object" && !Array.isArray(mergedMetadata)) {
    const cleanedMeta = stripNullOrUndefinedKeys(mergedMetadata);
    if (isRecord(cleanedMeta.extraFields)) {
      cleanedMeta.extraFields = stripNullOrUndefinedKeys(cleanedMeta.extraFields);
    }
    mergedMetadata = cleanedMeta;
  }

  const baseRecord: Item = isFullBackendReplace
    ? toPartialAsItem({ ...patch, id: patch.id || current.id })
    : { ...current, ...patch };

  const mergedResult: Item = {
    ...baseRecord,
    ...(mergedExtraFields !== undefined ? { extraFields: mergedExtraFields } : {}),
    ...(mergedMetadata !== undefined ? { metadata: mergedMetadata } : {}),
  };

  if (preserveUserState) {
    preserveCachedUserReadingState(mergedResult, current, patch);
  }

  if (!("identifiers" in patch) && Array.isArray(mergedResult.identifiers) && mergedResult.identifiers.length > 0) {
    const clearedIdTypes = new Set<string>();
    const patchRec: Record<string, unknown> = isRecord(patch) ? patch : {};
    const patchEf = isRecord(patch.extraFields) ? patch.extraFields : undefined;
    for (const k of Object.keys(patchRec)) {
      if (patchRec[k] === "" || patchRec[k] === null) {
        const types = IDENTIFIER_FIELD_TO_TYPES[k.toLowerCase()];
        if (types) types.forEach((t) => clearedIdTypes.add(t));
      }
    }
    if (patchEf) {
      for (const k of Object.keys(patchEf)) {
        if (patchEf[k] === "" || patchEf[k] === null) {
          const types = IDENTIFIER_FIELD_TO_TYPES[k.toLowerCase()];
          if (types) types.forEach((t) => clearedIdTypes.add(t));
        }
      }
    }
    if (clearedIdTypes.size > 0) {
      mergedResult.identifiers = mergedResult.identifiers.filter((entry) => {
        const entryType =
          entry && typeof entry === "object" && typeof entry.type === "string"
            ? entry.type.trim().toLowerCase()
            : "";
        return !clearedIdTypes.has(entryType);
      });
    }
  }

  const isFullResult = hasFullBackendItemFlag(patch) || hasFullBackendItemFlag(current);
  const explicitUserStateFlag =
    patchMeta?.hasExplicitUserState !== undefined
      ? patchMeta.hasExplicitUserState
      : currentMeta?.hasExplicitUserState;

  if (isFullResult || explicitUserStateFlag !== undefined) {
    setMappedItemMeta(mergedResult, {
      ...(isFullResult ? { isFullBackendItem: true } : {}),
      ...(explicitUserStateFlag !== undefined
        ? { hasExplicitUserState: explicitUserStateFlag }
        : {}),
    });
  }

  return mergedResult;
}

/**
 * Safely patch an item inside TanStack Query cache across all formats:
 * - Paginated list: { items: Item[], ... }
 * - Infinite query: { pages: [{ items: Item[] }], pageParams: [] }
 * - Raw array: Item[]
 */
export function patchItemInCacheData(
  oldData: unknown,
  targetId: string,
  patchOrUpdater: Partial<Item> | ((item: Item) => Item),
): unknown {
  if (!oldData || typeof oldData !== 'object') return oldData;

  const patchItemsArray = (items: Item[]): Item[] => {
    const idx = items.findIndex((it) => it.id === targetId);
    if (idx === -1) return items; // Structural sharing: preserve reference when targetId is absent
    const current = items[idx];
    const updated =
      typeof patchOrUpdater === 'function'
        ? patchOrUpdater(current)
        : mergeCachedItemWithPatch(current, patchOrUpdater);
    if (updated === current) return items;
    const next = items.slice();
    next[idx] = updated;
    return next;
  };

  const data = oldData as {
    items?: Item[];
    pages?: Array<{ items?: Item[] }>;
  };

  if (Array.isArray(data.items)) {
    const nextItems = patchItemsArray(data.items);
    if (nextItems === data.items) return oldData;
    return {
      ...data,
      items: nextItems,
    };
  }

  if (Array.isArray(data.pages)) {
    let anyPageMutated = false;
    const nextPages = data.pages.map((page) => {
      if (!page || !Array.isArray(page.items)) return page;
      const nextItems = patchItemsArray(page.items);
      if (nextItems === page.items) return page;
      anyPageMutated = true;
      return {
        ...page,
        items: nextItems,
      };
    });
    if (!anyPageMutated) return oldData;
    return {
      ...data,
      pages: nextPages,
    };
  }

  if (Array.isArray(oldData)) {
    const items = oldData.filter(isCachedItem);
    return items.length === oldData.length ? patchItemsArray(items) : oldData;
  }

  return oldData;
}

/**
 * Safely patch single item detail cache (Item or { item: Item })
 */
export function patchSingleItemCache(
  oldData: unknown,
  patchOrUpdater: Partial<Item> | ((item: Item) => Item),
): unknown {
  if (!isRecord(oldData)) return oldData;
  if ('item' in oldData && isItemLikeRecord(oldData.item)) {
    const currentItem = oldData.item;
    const updatedItem =
      typeof patchOrUpdater === 'function'
        ? patchOrUpdater(currentItem)
        : mergeCachedItemWithPatch(currentItem, patchOrUpdater);
    return {
      ...oldData,
      item: updatedItem,
    };
  }
  if (!isItemLikeRecord(oldData)) return oldData;
  return typeof patchOrUpdater === 'function'
    ? patchOrUpdater(oldData)
    : mergeCachedItemWithPatch(oldData, patchOrUpdater);
}

/**
 * Deterministically patches both the item detail cache and all active item list caches
 * within a given spaceId, while maintaining Trash and filtered list cache integrity.
 */
export function patchItemAcrossScopeCaches(
  queryClient: QueryClient,
  spaceId: string,
  itemId: string,
  patch: Partial<Item> | ((item: Item) => Item),
  options?: {
    membershipPatch?: Record<string, unknown>;
    forceSkipMembershipInvalidation?: boolean;
    baseItem?: Item | null;
    skipBroadcast?: boolean;
  },
): void {
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  const oldItem =
    options?.baseItem !== undefined
      ? options.baseItem
      : resolveCachedItemFromScope(queryClient, effectiveSpaceId, itemId);
  const resolvedUpdatedItem: Item = oldItem
    ? typeof patch === 'function'
      ? patch(oldItem)
      : mergeCachedItemWithPatch(oldItem, patch)
    : typeof patch === 'function'
      ? patch(toPartialAsItem({ id: itemId }))
      : toPartialAsItem({ id: itemId, ...patch });

  queryClient.setQueryData(
    itemKeys.byId(effectiveSpaceId, itemId),
    (old: unknown) => patchSingleItemCache(old, patch),
  );

  const isActiveItem = !resolvedUpdatedItem.deletedAt;
  const isMetadataOnly = options?.membershipPatch
    ? isMetadataOnlyPatch(options.membershipPatch)
    : typeof patch === 'object' && patch !== null
      ? isMetadataOnlyPatch(patch)
      : false;

  const membershipChanged =
    !isMetadataOnly &&
    !options?.forceSkipMembershipInvalidation &&
    hasMembershipFieldsChanged(oldItem, resolvedUpdatedItem, options?.membershipPatch);
  const targetIdSet = new Set([itemId]);

  const listQueries = queryClient.getQueriesData({
    queryKey: itemKeys.all(effectiveSpaceId),
    predicate: (query) => query.queryKey[3] !== 'detail',
  });

  for (const [queryKey, queryData] of listQueries) {
    if (queryData === undefined) continue;

    // 1. If item is active (!deletedAt) and this is a Trash cache, evict the restored item from Trash!
    if (isActiveItem && isTrashQueryKey(queryKey)) {
      const nextData = removeItemsFromCacheData(queryData, targetIdSet);
      if (nextData !== queryData) {
        queryClient.setQueryData(queryKey, nextData);
      }
      continue;
    }

    // 2. Check filtered list queries when membership-affecting fields changed
    const rawParams = isRecord(queryKey[3]) ? queryKey[3] : undefined;

    if (rawParams && !doesItemMatchQueryFilter(resolvedUpdatedItem, rawParams)) {
      const nextData = removeItemsFromCacheData(queryData, targetIdSet);
      if (nextData !== queryData) {
        queryClient.setQueryData(queryKey, nextData);
      }
      continue;
    }

    const nextData = patchItemInCacheData(queryData, itemId, patch);
    if (nextData !== queryData) {
      queryClient.setQueryData(queryKey, nextData);
    }
  }

  if (membershipChanged) {
    void queryClient.invalidateQueries({
      queryKey: itemKeys.all(effectiveSpaceId),
      refetchType: 'active',
    });
    void queryClient.invalidateQueries({
      queryKey: itemKeys.counts(effectiveSpaceId),
      refetchType: 'active',
    });
    void invalidateCollections(queryClient, effectiveSpaceId);
  }

  if (!options?.skipBroadcast && isRecord(patch)) {
    multiTabBus.publish({
      type: 'LIBRARY_ITEM_PATCHED',
      spaceId: effectiveSpaceId,
      itemId,
      patch,
    });
  }
}

/**
 * Safely remove one or more items from paginated/infinite/array list cache data.
 */
export function removeItemsFromCacheData(
  oldData: unknown,
  targetIds: ReadonlySet<string>,
): unknown {
  if (!oldData || typeof oldData !== 'object' || targetIds.size === 0) return oldData;

  const filterItemsArray = (items: Item[]): Item[] => {
    const next = items.filter((it) => !targetIds.has(it.id));
    return next.length === items.length ? items : next;
  };

  const data = oldData as {
    items?: Item[];
    total?: number;
    pages?: Array<{ items?: Item[] }>;
  };

  if (Array.isArray(data.items)) {
    const nextItems = filterItemsArray(data.items);
    if (nextItems === data.items) return oldData;
    const removedCount = data.items.length - nextItems.length;
    return {
      ...data,
      items: nextItems,
      ...(typeof data.total === 'number'
        ? { total: Math.max(0, data.total - removedCount) }
        : {}),
    };
  }

  if (Array.isArray(data.pages)) {
    let anyPageMutated = false;
    let removedCount = 0;
    const nextPages = data.pages.map((page) => {
      if (!page || !Array.isArray(page.items)) return page;
      const nextItems = filterItemsArray(page.items);
      if (nextItems === page.items) return page;
      anyPageMutated = true;
      removedCount += page.items.length - nextItems.length;
      return {
        ...page,
        items: nextItems,
      };
    });
    if (!anyPageMutated) return oldData;
    return {
      ...data,
      pages: nextPages,
      ...(typeof data.total === 'number'
        ? { total: Math.max(0, data.total - removedCount) }
        : {}),
    };
  }

  if (Array.isArray(oldData)) {
    const items = oldData.filter(isCachedItem);
    return items.length === oldData.length ? filterItemsArray(items) : oldData;
  }

  return oldData;
}

/**
 * Deterministically removes deleted/purged items from both the item detail cache
 * and all active item list caches within a given spaceId.
 * Soft-deleted items are NOT evicted from `itemKeys.trash(spaceId)`; instead,
 * the trash cache is invalidated so opening Trash displays newly deleted items.
 */
export function removeItemsFromScopeCaches(
  queryClient: QueryClient,
  spaceId: string,
  itemIds: string | string[],
  options?: { permanent?: boolean; skipBroadcast?: boolean },
): void {
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  const ids = Array.isArray(itemIds) ? itemIds : [itemIds];
  const idSet = new Set(ids.filter(Boolean));
  if (idSet.size === 0) return;

  const candidateUrls: string[] = [];
  for (const id of idSet) {
    const cached = resolveCachedItemFromScope(queryClient, effectiveSpaceId, id);
    if (cached) {
      candidateUrls.push(...resolveAllItemAttachmentUrls(cached, effectiveSpaceId));
    }
    queryClient.setQueryData(itemKeys.byId(effectiveSpaceId, id), null);
    queryClient.removeQueries({ queryKey: itemKeys.byId(effectiveSpaceId, id), exact: true });
  }

  for (const id of idSet) {
    warmViewerPool.delete(id);
  }
  if (readerResourceCleanupHandler) {
    readerResourceCleanupHandler(idSet, { spaceId: effectiveSpaceId, candidateUrls });
  } else {
    for (const url of candidateUrls) {
      if (url) void getBinaryCachePort().invalidateBlobCache?.(url, { spaceId: effectiveSpaceId });
    }
  }

  queryClient.setQueriesData(
    {
      queryKey: itemKeys.all(effectiveSpaceId),
      predicate: (query) =>
        query.queryKey[3] !== 'detail' &&
        (Boolean(options?.permanent) || !isTrashQueryKey(query.queryKey)),
    },
    (old) => removeItemsFromCacheData(old, idSet),
  );

  void queryClient.invalidateQueries({ queryKey: itemKeys.trash(effectiveSpaceId) });
  void queryClient.invalidateQueries({ queryKey: itemKeys.counts(effectiveSpaceId) });
  void invalidateCollections(queryClient, effectiveSpaceId);

  if (!options?.skipBroadcast) {
    multiTabBus.publish({
      type: 'LIBRARY_ITEMS_DELETED',
      spaceId: effectiveSpaceId,
      itemIds: Array.from(idSet),
      permanent: options?.permanent,
    });
  }
}

/**
 * Reusable post-mutation invalidation helper that normalizes spaceId and
 * invalidates requested catalog key families (item detail, items list, counts, collections, tags).
 */
export function invalidateLibraryCatalogDependencies(
  queryClient: InvalidationClient,
  spaceId?: string,
  options: {
    itemId?: string;
    collections?: boolean;
    smartCollections?: boolean;
    tags?: boolean;
    counts?: boolean;
    itemsList?: boolean;
    skipBroadcast?: boolean;
  } = {},
): Promise<unknown[]> {
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  const {
    itemId,
    collections = false,
    smartCollections = false,
    tags = false,
    counts = false,
    itemsList = true,
    skipBroadcast = false,
  } = options;

  const tasks: Array<Promise<unknown>> = [];
  if (itemId) tasks.push(Promise.resolve(queryClient.invalidateQueries({ queryKey: itemKeys.byId(effectiveSpaceId, itemId) })));
  if (itemsList) tasks.push(Promise.resolve(queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) })));
  if (counts && !collections) tasks.push(Promise.resolve(queryClient.invalidateQueries({ queryKey: itemKeys.counts(effectiveSpaceId) })));
  if (collections) tasks.push(Promise.resolve(invalidateCollections(queryClient, effectiveSpaceId)));
  if (smartCollections) tasks.push(Promise.resolve(queryClient.invalidateQueries({ queryKey: savedSearchKeys.all(effectiveSpaceId) })));
  if (tags) tasks.push(Promise.resolve(queryClient.invalidateQueries({ queryKey: tagKeys.list(effectiveSpaceId) })));

  if (!skipBroadcast) {
    multiTabBus.publish({
      type: 'LIBRARY_SCOPE_INVALIDATED',
      spaceId: effectiveSpaceId,
      itemId,
      collections,
      smartCollections,
      tags,
      counts,
      itemsList,
    });
  }

  return Promise.all(tasks);
}

/**
 * Invalidates all item, trash, count, and collection queries for a library scope.
 */
export async function invalidateLibraryScopeCatalog(
  queryClient: InvalidationClient,
  spaceId: string,
  options?: { skipBroadcast?: boolean },
): Promise<void> {
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) }),
    queryClient.invalidateQueries({ queryKey: itemKeys.trash(effectiveSpaceId) }),
    invalidateCollections(queryClient, effectiveSpaceId),
  ]);
  if (!options?.skipBroadcast) {
    multiTabBus.publish({
      type: 'LIBRARY_SCOPE_INVALIDATED',
      spaceId: effectiveSpaceId,
      collections: true,
      counts: true,
      itemsList: true,
    });
  }
}

/**
 * Builds a Map of all cached items in a given scope from both detail and list queries.
 */
export function getCachedItemsMapFromScope(queryClient: QueryClient, spaceId?: string): Map<string, Item> {
  const map = new Map<string, Item>();
  const addItems = (list: unknown[]) => {
    for (const it of list) {
      if (isCachedItem(it) && it.id) map.set(it.id, it);
    }
  };
  for (const [, data] of queryClient.getQueriesData({ queryKey: itemKeys.all(normalizeSpaceId(spaceId)) })) {
    if (!data) continue;
    if (Array.isArray(data)) {
      addItems(data);
      continue;
    }
    if (!isRecord(data)) continue;
    const recData: Record<string, unknown> = data;
    if (isCachedItem(data) && data.id) map.set(data.id, data);
    else if (isCachedItem(recData.item) && recData.item.id) map.set(recData.item.id, recData.item);
    else if (Array.isArray(recData.items)) addItems(recData.items);
    else if (Array.isArray(recData.pages)) {
      for (const p of recData.pages) {
        if (isRecord(p) && Array.isArray(p.items)) addItems(p.items);
      }
    }
  }
  return map;
}

/**
 * Multi-tier synchronous cache lookup (direct byId cache -> list query scanning)
 * to resolve an item immediately without network flicker.
 */
export function resolveCachedItemFromScope(
  queryClient: QueryClient,
  spaceId: string,
  itemId?: string,
): Item | null {
  if (!itemId) return null;
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  const directCached = queryClient.getQueryData(itemKeys.byId(effectiveSpaceId, itemId));
  const directFound = extractItemFromCacheData(directCached, itemId);
  if (directFound) return directFound;

  const queries = queryClient.getQueriesData({ queryKey: itemKeys.all(effectiveSpaceId) });
  for (const [, data] of queries) {
    const found = extractItemFromCacheData(data, itemId);
    if (found) return found;
  }
  return null;
}

/**
 * Registers a cross-tab BroadcastChannel listener on the given `QueryClient`
 * so mutations performed in Tab 1 (deleting papers, editing metadata, adding annotations,
 * updating collections) immediately patch or invalidate Tab 2's cache even with
 * `refetchOnWindowFocus: false`.
 */
const registeredQueryClientSyncs = new WeakMap<
  QueryClient,
  { refCount: number; unsubscribe: () => void }
>();

export function registerMultiTabQueryCacheSync(queryClient: QueryClient): () => void {
  const existing = registeredQueryClientSyncs.get(queryClient);
  if (existing) {
    existing.refCount += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      existing.refCount -= 1;
      if (existing.refCount <= 0) {
        registeredQueryClientSyncs.delete(queryClient);
        existing.unsubscribe();
      }
    };
  }

  const unsubscribe = multiTabBus.subscribe((event) => {
    if (event.type === 'LIBRARY_ITEMS_DELETED') {
      removeItemsFromScopeCaches(queryClient, event.spaceId, event.itemIds, {
        permanent: event.permanent,
        skipBroadcast: true,
      });
    } else if (event.type === 'LIBRARY_ITEM_PATCHED') {
      patchItemAcrossScopeCaches(
        queryClient,
        event.spaceId,
        event.itemId,
        event.patch,
        { skipBroadcast: true },
      );
    } else if (event.type === 'LIBRARY_SCOPE_INVALIDATED') {
      void invalidateLibraryCatalogDependencies(queryClient, event.spaceId, {
        itemId: event.itemId,
        collections: event.collections,
        smartCollections: event.smartCollections,
        tags: event.tags,
        counts: event.counts,
        itemsList: event.itemsList,
        skipBroadcast: true,
      });
    } else if (event.type === 'READER_ANNOTATIONS_CHANGED') {
      void queryClient.invalidateQueries({
        queryKey: annotationKeys.byAttachment(event.spaceId, event.attachmentId),
      });
    }
  });

  const entry = { refCount: 1, unsubscribe };
  registeredQueryClientSyncs.set(queryClient, entry);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    entry.refCount -= 1;
    if (entry.refCount <= 0) {
      registeredQueryClientSyncs.delete(queryClient);
      entry.unsubscribe();
    }
  };
}

/**
 * Centralized React Hook for Library Cache Synchronization & Multi-Tier Resolution.
 * Eliminates scattered useQueryClient() + itemKeys.* calls across UI components.
 */
export function useLibraryCacheSynchronizer(defaultSpaceId?: string) {
  const queryClient = useQueryClient();
  const baseScope = normalizeSpaceId(defaultSpaceId);

  useEffect(() => {
    return registerMultiTabQueryCacheSync(queryClient);
  }, [queryClient]);

  const invalidateScopeItemsAndCounts = useCallback(
    async (overrideSpaceId?: string, options?: { includeCollections?: boolean }) => {
      const scope = overrideSpaceId ? normalizeSpaceId(overrideSpaceId) : baseScope;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: itemKeys.all(scope) }),
        queryClient.invalidateQueries({ queryKey: itemKeys.counts(scope) }),
        options?.includeCollections ? invalidateCollections(queryClient, scope) : Promise.resolve(),
      ]);
    },
    [queryClient, baseScope],
  );

  const invalidateItemById = useCallback(
    async (itemId: string, overrideSpaceId?: string) => {
      const scope = overrideSpaceId ? normalizeSpaceId(overrideSpaceId) : baseScope;
      await queryClient.invalidateQueries({ queryKey: itemKeys.byId(scope, itemId) });
    },
    [queryClient, baseScope],
  );

  const syncConvertedOrPatchedItem = useCallback(
    (itemId: string, updatedItem?: Item, overrideSpaceId?: string) => {
      const scope = overrideSpaceId ? normalizeSpaceId(overrideSpaceId) : baseScope;
      if (updatedItem?.id) {
        patchItemAcrossScopeCaches(queryClient, scope, updatedItem.id, updatedItem);
      }
      void queryClient.invalidateQueries({ queryKey: itemKeys.byId(scope, itemId) });
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(scope) });
    },
    [queryClient, baseScope],
  );

  const resolveCachedItem = useCallback(
    (itemId?: string, overrideSpaceId?: string) => {
      const scope = overrideSpaceId ? normalizeSpaceId(overrideSpaceId) : baseScope;
      return resolveCachedItemFromScope(queryClient, scope, itemId);
    },
    [queryClient, baseScope],
  );

  const prefetchCollection = useCallback(
    (collectionId: string, overrideProjectId?: string | null) => {
      getNavigationPrefetchPort().prefetchLibraryCollection(
        queryClient,
        overrideProjectId || undefined,
        collectionId,
      );
    },
    [queryClient],
  );

  const prefetchProjectSpace = useCallback(
    (spaceId: string) => {
      getNavigationPrefetchPort().prefetchLibrarySpaceScope(queryClient, spaceId);
    },
    [queryClient],
  );

  return {
    queryClient,
    invalidateScopeItemsAndCounts,
    invalidateItemById,
    syncConvertedOrPatchedItem,
    resolveCachedItem,
    prefetchCollection,
    prefetchProjectSpace,
  };
}
