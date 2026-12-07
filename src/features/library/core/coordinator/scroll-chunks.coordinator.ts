'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  libraryKeys,
  normalizeSpaceId,
  savedSearchKeys,
} from '@/features/library/sdk/query-keys';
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

function extractCachedPageInfo(
  cached: unknown,
): { items: Item[]; total?: number } | undefined {
  if (!cached || typeof cached !== 'object') return undefined;
  const rec = cached as {
    items?: unknown;
    total?: unknown;
    meta?: { totalCount?: unknown } | null;
  };
  if (!Array.isArray(rec.items)) return undefined;
  const total =
    typeof rec.meta?.totalCount === 'number'
      ? rec.meta.totalCount
      : typeof rec.total === 'number'
        ? rec.total
        : undefined;
  return { items: rec.items as Item[], total };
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

  const accumulatedStateRef = useRef<{
    filterKey: string;
    itemsByPage: Map<number, Item[]>;
    knownTotalCount: number;
  }>({ filterKey: '', itemsByPage: new Map(), knownTotalCount: 0 });

  useEffect(() => {
    if (activePage <= 1) return;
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
    const isSameFilter = accumulatedStateRef.current.filterKey === filterKey;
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

    const prevMap = accumulatedStateRef.current.itemsByPage;
    const nextMap = new Map<number, Item[]>();
    let removedDelta = 0;

    for (let p = 1; p < activePage; p += 1) {
      const pageKey = isSavedSearchView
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

    const prevKnown = accumulatedStateRef.current.knownTotalCount;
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
    };
  }, [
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
    accumulatedStateRef.current = {
      filterKey: syncedSnapshot.filterKey,
      itemsByPage: syncedSnapshot.itemsByPage,
      knownTotalCount: syncedSnapshot.knownTotalCount,
    };
  }, [syncedSnapshot]);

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
