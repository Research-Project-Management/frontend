'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import {
  libraryKeys,
  normalizeSpaceId,
  savedSearchKeys,
} from '@/features/library/sdk/query-keys';
import { isRecord, asRecord, getNumberField } from '@/features/library/domain/type-guards';
import { mapBackendItem } from '@/features/library/domain/metadata/mapper';
import type { Item } from '@/features/library/types/core.types';

interface UseAccumulatedScrollChunksParams {
  filterKey: string;
  activePage: number;
  pageItems: Item[];
  rawServerTotal: number | undefined;
  serverHasNextPage: boolean;
  spaceId: string | undefined;
  isSavedSearchView: boolean;
  savedSearchId?: string | null;
  savedSearchSortBy?: string;
  savedSearchSortOrder?: string;
  queryParams: Record<string, unknown>;
  pageSize: number;
}

interface UseAccumulatedScrollChunksResult {
  items: Item[];
  baseTotalCount: number;
  hasEarlierItems: boolean;
}

function isAlreadyItem(val: unknown): val is Item {
  return isRecord(val) && typeof val.id === 'string' && typeof val.title === 'string' && Array.isArray(val.authors);
}

function extractCachedPageInfo(
  cached: unknown,
): { items: Item[]; total?: number } | undefined {
  if (!isRecord(cached)) return undefined;
  if (!Array.isArray(cached.items)) return undefined;
  const meta = asRecord(cached.meta);
  const total = getNumberField(meta, 'totalCount') ?? getNumberField(cached, 'total');
  const items: Item[] = cached.items.map((raw: unknown) =>
    isAlreadyItem(raw) ? raw : isRecord(raw) ? mapBackendItem(raw) : mapBackendItem(null),
  );
  return { items, total };
}

/**
 * Synchronizes earlier scroll chunks (`1..activePage - 1`) with live TanStack Query cache
 * updates so starring, editing, moving, or deleting an item on an earlier chunk immediately
 * updates the rendered row and shrinks `baseTotalCount` when items are removed.
 */
export function useAccumulatedScrollChunks({
  filterKey,
  activePage,
  pageItems,
  rawServerTotal,
  serverHasNextPage,
  spaceId,
  isSavedSearchView,
  savedSearchId,
  savedSearchSortBy,
  savedSearchSortOrder,
  queryParams,
  pageSize,
}: UseAccumulatedScrollChunksParams): UseAccumulatedScrollChunksResult {
  const queryClient = useQueryClient();
  const targetScope = normalizeSpaceId(spaceId);
  const [cacheRevision, setCacheRevision] = useState(0);
  const refetchedUnderfilledSigRef = useRef<Set<string>>(new Set());

  const [accumulatedState, setAccumulatedState] = useState<{
    filterKey: string;
    itemsByPage: Map<number, Item[]>;
    knownTotalCount: number;
  }>(() => ({ filterKey: '', itemsByPage: new Map(), knownTotalCount: 0 }));

  useEffect(() => {
    if (activePage <= 1) return undefined;
    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' && event.type !== 'removed') return;
      const key = event.query.queryKey;
      if (!Array.isArray(key) || key[0] !== 'library') return;
      if (key[1] === 'items' || key[1] === 'saved-searches' || key[1] === 'counts') {
        setCacheRevision((rev) => rev + 1);
      }
    });
  }, [activePage, queryClient]);

  const syncedSnapshot = useMemo(() => {
    if (cacheRevision < 0) {
      return { filterKey, itemsByPage: new Map<number, Item[]>(), knownTotalCount: 0 };
    }
    const isSameFilter = accumulatedState.filterKey === filterKey;
    if (!isSameFilter || activePage <= 1) {
      const nextMap = new Map<number, Item[]>();
      nextMap.set(1, pageItems);
      const nextKnownTotal =
        typeof rawServerTotal === 'number' && rawServerTotal >= 0
          ? rawServerTotal
          : pageItems.length;
      return {
        filterKey,
        itemsByPage: nextMap,
        knownTotalCount: nextKnownTotal,
      };
    }

    const prevMap = accumulatedState.itemsByPage;
    const nextMap = new Map<number, Item[]>();
    const underfilledEarlierPages: Array<{ sig: string; queryKey: QueryKey }> = [];
    let removedDelta = 0;

    for (let p = 1; p < activePage; p += 1) {
      const pageKey: QueryKey = isSavedSearchView
        ? savedSearchKeys.results(targetScope, savedSearchId || '', {
            page: p,
            limit: pageSize,
            sortBy: savedSearchSortBy,
            sortOrder: savedSearchSortOrder,
          })
        : libraryKeys.items(targetScope, { ...queryParams, page: p });

      const cachedInfo = extractCachedPageInfo(queryClient.getQueryData(pageKey));
      const fallbackPrev = prevMap.get(p) ?? [];
      if (cachedInfo) {
        if (fallbackPrev.length > cachedInfo.items.length) {
          removedDelta += fallbackPrev.length - cachedInfo.items.length;
        }
        if (cachedInfo.items.length < pageSize) {
          underfilledEarlierPages.push({
            sig: `${targetScope}::${filterKey}::p=${p}::len=${cachedInfo.items.length}`,
            queryKey: pageKey,
          });
        }
        nextMap.set(p, cachedInfo.items);
      } else {
        nextMap.set(p, fallbackPrev);
      }
    }

    const prevActiveList = prevMap.get(activePage);
    if (prevActiveList && prevActiveList.length > pageItems.length) {
      removedDelta += prevActiveList.length - pageItems.length;
    }
    nextMap.set(activePage, pageItems);

    const seen = new Set<string>();
    const combined: Item[] = [];
    for (let p = 1; p <= activePage; p += 1) {
      const list = p === activePage ? pageItems : (nextMap.get(p) ?? []);
      for (const it of list) {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          combined.push(it);
        }
      }
    }

    const prevKnown = accumulatedState.knownTotalCount;
    let nextKnownTotal: number;
    if (typeof rawServerTotal === 'number') {
      nextKnownTotal = rawServerTotal;
    } else if (!serverHasNextPage) {
      nextKnownTotal = combined.length;
    } else {
      nextKnownTotal = Math.max(combined.length + 1, prevKnown - removedDelta);
    }

    return {
      filterKey,
      itemsByPage: nextMap,
      knownTotalCount: nextKnownTotal,
      combined,
      underfilledEarlierPages,
    };
  }, [
    accumulatedState,
    activePage,
    cacheRevision,
    filterKey,
    isSavedSearchView,
    pageItems,
    pageSize,
    queryClient,
    queryParams,
    rawServerTotal,
    savedSearchId,
    savedSearchSortBy,
    savedSearchSortOrder,
    serverHasNextPage,
    targetScope,
  ]);

  useEffect(() => {
    if (
      activePage <= 1 ||
      !('underfilledEarlierPages' in syncedSnapshot) ||
      !Array.isArray(syncedSnapshot.underfilledEarlierPages)
    ) {
      return;
    }
    for (const entry of syncedSnapshot.underfilledEarlierPages) {
      if (refetchedUnderfilledSigRef.current.has(entry.sig)) continue;
      if (refetchedUnderfilledSigRef.current.size > 200) {
        refetchedUnderfilledSigRef.current.clear();
      }
      refetchedUnderfilledSigRef.current.add(entry.sig);
      void queryClient.refetchQueries({ queryKey: entry.queryKey, type: 'all' });
    }
  }, [activePage, queryClient, syncedSnapshot]);

  const mapsDiffer = (a: Map<number, Item[]>, b: Map<number, Item[]>): boolean => {
    if (a.size !== b.size) return true;
    for (const [k, v] of a.entries()) {
      if (b.get(k) !== v) return true;
    }
    return false;
  };

  if (
    accumulatedState.filterKey !== syncedSnapshot.filterKey ||
    accumulatedState.knownTotalCount !== syncedSnapshot.knownTotalCount ||
    mapsDiffer(accumulatedState.itemsByPage, syncedSnapshot.itemsByPage)
  ) {
    setAccumulatedState({
      filterKey: syncedSnapshot.filterKey,
      itemsByPage: syncedSnapshot.itemsByPage,
      knownTotalCount: syncedSnapshot.knownTotalCount,
    });
  }

  const items = useMemo(() => {
    if (activePage <= 1) return pageItems;
    if ('combined' in syncedSnapshot && Array.isArray(syncedSnapshot.combined)) {
      return syncedSnapshot.combined;
    }
    return pageItems;
  }, [activePage, pageItems, syncedSnapshot]);

  const hasEarlierItems = useMemo(() => {
    if (activePage <= 1) return false;
    for (let p = 1; p < activePage; p += 1) {
      const list = syncedSnapshot.itemsByPage.get(p);
      if (list && list.length > 0) return true;
    }
    return false;
  }, [activePage, syncedSnapshot.itemsByPage]);

  const baseTotalCount = useMemo(() => {
    if (typeof rawServerTotal === 'number') {
      return Math.max(rawServerTotal, items.length);
    }
    if (!serverHasNextPage) {
      return items.length;
    }
    return Math.max(syncedSnapshot.knownTotalCount, items.length + 1);
  }, [items.length, rawServerTotal, serverHasNextPage, syncedSnapshot.knownTotalCount]);

  return {
    items,
    baseTotalCount,
    hasEarlierItems,
  };
}
