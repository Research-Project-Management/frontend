'use client';

import { useEffect } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { getNumberField, getStringField, isRecord } from '@/features/library/domain/type-guards';
import { ItemsService, type ItemTypesResponse } from '../clients/items.client';
import { SearchService } from '../clients/search-state.client';
import type {
  Item, Collection, CursorPaginationMeta, ItemQueryParams, SearchFacets,
} from '@/features/library/types/core.types';
import { hydrateBibliographicSchema } from '@/features/library/domain/metadata/schema';
import { ALL_ITEM_TYPES_FLAT } from '@/features/library/domain/metadata/item-type-mappings';
import { getDescendantCollectionIds } from '@/features/library/domain/collection-tree';
import {
  itemKeys, libraryKeys, collectionKeys, tagKeys, noteKeys, savedSearchKeys, relationKeys, feedKeys,
  invalidateCollections, normalizeSpaceId, prepareBootstrapScope, registerBootstrapPromise, waitForBootstrapCache,
  getReaderBootstrapScope,
} from '@/features/library/sdk/query-keys';
import { notifyServerFeedsHydrated } from '@/features/library/sdk/ports';
import { isApiError } from '@/shared/types/api.types';
import { mapServerFeedSubscriptions } from '@/features/library/subsystems/feeds/domain/feed-parser';
import {
  resolveCachedItemVersion, useUpdateLibraryItemMutation, useToggleStarItemMutation,
  useImportFromUserMutation, useCreateLibraryItemMutation, useReResolveItemMetadataMutation,
  useSetMyPublicationMutation,
} from './item-mutations.queries';
import {
  chunkUniqueIds, extractItemFromCacheData, mergeCachedItemWithPatch, patchItemInCacheData,
  patchSingleItemCache, patchItemAcrossScopeCaches, removeItemsFromCacheData, removeItemsFromScopeCaches,
  invalidateLibraryCatalogDependencies, invalidateLibraryScopeCatalog, resolveCachedItemFromScope,
  useLibraryCacheSynchronizer,
} from './cache-patcher.queries';

export {
  type ItemTypesResponse,
  itemKeys, collectionKeys, tagKeys, noteKeys, savedSearchKeys, relationKeys, invalidateCollections,
  normalizeSpaceId,
  chunkUniqueIds, extractItemFromCacheData, mergeCachedItemWithPatch, patchItemInCacheData,
  patchSingleItemCache, patchItemAcrossScopeCaches, removeItemsFromCacheData, removeItemsFromScopeCaches,
  invalidateLibraryCatalogDependencies, invalidateLibraryScopeCatalog, resolveCachedItemFromScope,
  useLibraryCacheSynchronizer,
};

export function fetchLibraryItemById(spaceId: string | undefined, itemId: string) {
  return ItemsService.getById(spaceId, itemId);
}

function derivePlaceholderItems(
  queryClient: QueryClient,
  targetScope: string | undefined,
  params: ItemQueryParams | undefined,
): LibraryItemsQueryResult | undefined {
  if (params?.search || params?.view === 'trash') return undefined;

  const listQueries = queryClient.getQueriesData<LibraryItemsQueryResult>({
    queryKey: itemKeys.all(targetScope),
  });
  for (const [key, listData] of listQueries) {
    if (!Array.isArray(listData?.items)) continue;
    const keyParams = Array.isArray(key) && isRecord(key[3]) ? key[3] : undefined;
    if (keyParams?.collectionId || keyParams?.view || keyParams?.search) continue;

    let filtered: Item[] | undefined;
    if (params?.collectionId) {
      const includeSub = params.includeSubcollections !== false;
      const cachedColsData = queryClient.getQueryData<Collection[] | { collections?: Collection[] }>(
        collectionKeys.all(targetScope),
      );
      const cachedCols = Array.isArray(cachedColsData) ? cachedColsData : (cachedColsData?.collections ?? []);
      const targetColIds = new Set(
        includeSub && cachedCols.length > 0
          ? getDescendantCollectionIds(cachedCols, params.collectionId)
          : [params.collectionId],
      );
      filtered = listData.items.filter((it) => it.collectionIds?.some((cid) => targetColIds.has(cid)));
    } else if (params?.view === 'starred') {
      filtered = listData.items.filter((it) => it.isStarred);
    } else if (params?.view === 'unfiled') {
      filtered = listData.items.filter((it) => !it.collectionIds || it.collectionIds.length === 0);
    } else if (!params?.collectionId && !params?.view) {
      filtered = listData.items;
    }

    if (filtered && !listData.hasNextPage) {
      return {
        items: filtered,
        total: filtered.length,
        meta: null,
        hasNextPage: false,
        nextCursor: null,
      };
    }
  }
  return undefined;
}

interface BootstrapSeedEntry {
  params?: ItemQueryParams;
  includeItems: boolean;
}

const bootstrapSeedsByClient = new WeakMap<object, Map<string, BootstrapSeedEntry>>();

function resolveBootstrapSeed(
  queryClient: QueryClient,
  targetScope: string,
  itemParams: ItemQueryParams | undefined,
  includeItems: boolean,
): BootstrapSeedEntry {
  let scopeMap = bootstrapSeedsByClient.get(queryClient);
  if (!scopeMap) {
    scopeMap = new Map<string, BootstrapSeedEntry>();
    bootstrapSeedsByClient.set(queryClient, scopeMap);
  }
  const existing = scopeMap.get(targetScope);
  const candidateIncludeItems = existing ? existing.includeItems : includeItems;
  const bootstrapKey = libraryKeys.bootstrap(targetScope, {
    includeItems: candidateIncludeItems,
  });
  const hasCachedBootstrap = queryClient.getQueryData(bootstrapKey) !== undefined;
  if (!existing || !hasCachedBootstrap) {
    const next: BootstrapSeedEntry = { params: itemParams, includeItems };
    scopeMap.set(targetScope, next);
    return next;
  }
  return existing;
}

// ITEMS QUERY HOOKS

export function useLibraryBootstrapQuery(
  spaceId?: string,
  itemParams?: ItemQueryParams,
  options?: { enabled?: boolean; includeItems?: boolean },
) {
  const queryClient = useQueryClient();
  const targetScope = normalizeSpaceId(spaceId);
  const includeItems = options?.includeItems ?? true;
  const isEnabled = options?.enabled ?? true;

  const { includeItems: seedIncludeItems } = resolveBootstrapSeed(
    queryClient,
    targetScope,
    itemParams,
    includeItems,
  );
  const effectiveBootstrapKey = libraryKeys.bootstrap(targetScope, {
    includeItems: seedIncludeItems,
  });

  if (isEnabled && queryClient.getQueryData(effectiveBootstrapKey) === undefined) {
    prepareBootstrapScope(queryClient, targetScope);
  }

  return useQuery({
    queryKey: libraryKeys.bootstrap(targetScope, {
      includeItems: seedIncludeItems,
    }),
    enabled: isEnabled,
    refetchOnWindowFocus: false,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    queryFn: ({ client, signal }) => {
      const initialSeedParams = bootstrapSeedsByClient.get(client)?.get(targetScope)?.params;
      return registerBootstrapPromise(
        client,
        targetScope,
        (async () => {
          const res = await ItemsService.getBootstrap(
            targetScope,
            {
              ...(seedIncludeItems ? initialSeedParams : {}),
              includeItems: seedIncludeItems,
            },
            { signal },
          );
          if (!res || typeof res !== 'object') return res;

          if (res.counts) {
            client.setQueryData(itemKeys.counts(targetScope), res.counts);
          }
          if (Array.isArray(res.collections)) {
            client.setQueryData(collectionKeys.all(targetScope), res.collections);
          }
          if (Array.isArray(res.savedSearches)) {
            client.setQueryData(savedSearchKeys.all(targetScope), res.savedSearches);
          }
          if (Array.isArray(res.tags)) {
            client.setQueryData(tagKeys.list(targetScope), res.tags);
          }
          if (res.itemTypes && typeof res.itemTypes === 'object') {
            hydrateBibliographicSchema(res.itemTypes);
            client.setQueryData(itemKeys.types(targetScope), res.itemTypes);
          }
          if (res.syncVersion && typeof res.syncVersion === 'object') {
            const incomingVersion = res.syncVersion.version ?? '0';
            const existingSync = client.getQueryData<{ version?: string }>(
              libraryKeys.syncVersion(targetScope),
            );
            const existingVersion = existingSync?.version ?? '0';
            const shouldAdvance =
              !existingSync?.version ||
              existingVersion === '0' ||
              (/^\d+$/.test(existingVersion) &&
                /^\d+$/.test(incomingVersion) &&
                BigInt(incomingVersion) >= BigInt(existingVersion));
            if (shouldAdvance) {
              client.setQueryData(libraryKeys.syncVersion(targetScope), {
                version: incomingVersion,
                spaceId: targetScope,
                syncedCount: 0,
              });
            }
          }
          if (Array.isArray(res.feedSubscriptions)) {
            const mappedFeeds = mapServerFeedSubscriptions(res.feedSubscriptions);
            notifyServerFeedsHydrated(mappedFeeds, targetScope);
            client.setQueryData(feedKeys.subscriptions(targetScope), mappedFeeds);
          }
          if (seedIncludeItems && Array.isArray(res.items)) {
            const items: Item[] = res.items;
            const metaPayload: CursorPaginationMeta | null = res.meta ?? res.pagination ?? null;
            const total = metaPayload?.totalCount ?? items.length;
            const hasNextPage = Boolean(metaPayload?.hasNextPage);
            const nextCursor = metaPayload?.nextCursor || metaPayload?.cursor || null;
            client.setQueryData<LibraryItemsQueryResult>(
              libraryKeys.items(targetScope, initialSeedParams),
              {
                items,
                total,
                meta: metaPayload,
                hasNextPage,
                nextCursor,
              },
            );
            if (initialSeedParams?.view === 'trash' && !initialSeedParams?.search) {
              client.setQueryData(itemKeys.trash(targetScope), {
                items,
                meta: metaPayload,
                pagination: metaPayload,
              });
            }
          }

          return res;
        })(),
      );
    },
  });
}

export function useLibraryCountsQuery(
  spaceId?: string,
  options?: { enabled?: boolean },
) {
  const targetScope = normalizeSpaceId(spaceId);
  return useQuery({
    queryKey: itemKeys.counts(targetScope),
    queryFn: async ({ client, queryKey }) => {
      const seeded =
        (await waitForBootstrapCache<Awaited<ReturnType<typeof ItemsService.getCounts>>>(
          client,
          targetScope,
          queryKey,
        )) ??
        (await waitForBootstrapCache<Awaited<ReturnType<typeof ItemsService.getCounts>>>(
          client,
          getReaderBootstrapScope(targetScope),
          queryKey,
        ));
      if (seeded !== undefined) return seeded;
      return ItemsService.getCounts(targetScope);
    },
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60,
  });
}

const EMPTY_VIEW_ITEMS: Item[] = [];

function selectViewItemsPayload(data: { items?: Item[]; meta?: CursorPaginationMeta | null; total?: number } | null | undefined) {
  const items: Item[] = data?.items && data.items.length > 0 ? data.items : EMPTY_VIEW_ITEMS;
  const meta = data?.meta || null;
  const total: number =
    meta?.totalCount ??
    data?.total ??
    items.length;
  return { items, meta, total, hasNextPage: meta?.hasNextPage ?? false, nextCursor: meta?.cursor };
}

export function useViewItems(
  spaceId?: string,
  view: 'all' | 'recent' | 'unfiled' | 'trash' | 'my-publications' | 'publications' = 'all',
  searchOrOptions?:
    | string
    | {
        search?: string;
        collectionId?: string;
        checkInSpaceId?: string;
        enabled?: boolean;
        limit?: number;
      },
  options?: { enabled?: boolean; limit?: number },
) {
  const targetScope = normalizeSpaceId(spaceId);
  const search = typeof searchOrOptions === 'string' ? searchOrOptions : searchOrOptions?.search;
  const collectionId = typeof searchOrOptions === 'object' ? searchOrOptions?.collectionId : undefined;
  const checkInSpaceId =
    typeof searchOrOptions === 'object' ? searchOrOptions?.checkInSpaceId : undefined;
  const enabled =
    (typeof searchOrOptions === 'object' ? searchOrOptions?.enabled : options?.enabled) ?? true;
  const limit =
    typeof searchOrOptions === 'object' ? searchOrOptions?.limit : options?.limit;
  return useQuery({
    queryKey:
      collectionId || checkInSpaceId || limit !== undefined
        ? [
            ...itemKeys.byView(targetScope, view, search),
            {
              ...(collectionId ? { collectionId } : {}),
              ...(checkInSpaceId ? { checkInSpaceId } : {}),
              ...(limit !== undefined ? { limit } : {}),
            },
          ]
        : itemKeys.byView(targetScope, view, search),
    queryFn: async ({ signal }) => {
      const trimmedSearch = search?.trim() || undefined;
      const shouldUseDedicatedSearchEngine =
        Boolean(trimmedSearch) &&
        !checkInSpaceId &&
        view !== 'trash' &&
        view !== 'recent';
      if (shouldUseDedicatedSearchEngine && trimmedSearch) {
        const mappedView =
          view === 'publications' ? 'my-publications' : view;
        const searchResponse = await SearchService.search(
          {
            query: trimmedSearch,
            view: mappedView,
            ...(collectionId ? { collectionId } : {}),
            ...(limit ? { limit } : {}),
            includeFacets: false,
          },
          targetScope,
          { signal },
        );
        const hasNextPage = Boolean(searchResponse.meta?.hasNextPage);
        const nextCursor =
          searchResponse.nextCursor ?? searchResponse.meta?.cursor ?? null;
        const resolvedTotal =
          searchResponse.meta?.totalCount ??
          searchResponse.total ??
          searchResponse.items.length;
        return {
          items: searchResponse.items,
          total: resolvedTotal,
          meta: {
            totalCount: resolvedTotal,
            hasNextPage,
            cursor: nextCursor,
            nextCursor,
          } satisfies CursorPaginationMeta,
        };
      }

      return ItemsService.getAll(
        targetScope,
        {
          view,
          search: trimmedSearch,
          ...(collectionId ? { collectionId } : {}),
          ...(checkInSpaceId ? { checkInSpaceId } : {}),
          ...(limit ? { limit } : {}),
        },
        { signal },
      );
    },
    enabled,
    gcTime: 5 * 60 * 1000,
    placeholderData: (previousData) => previousData,
    select: selectViewItemsPayload,
  });
}

interface UseItemsOptions {
  spaceId?: string;
  collectionId?: string;
  itemId?: string;
  limit?: number;
  enabled?: boolean;
}

export function useItems(optionsOrScope: string | UseItemsOptions = {}) {
  const options = typeof optionsOrScope === 'string' ? { spaceId: optionsOrScope } : optionsOrScope;
  const { spaceId, collectionId, itemId, limit } = options;
  const targetScope = normalizeSpaceId(spaceId);
  const activeItemId = itemId || '';
  const effectiveLimit = limit ?? 200;

  const shouldFetchAllByDefault = !activeItemId && !collectionId;
  const allItemsQuery = useQuery({
    queryKey: [...itemKeys.all(targetScope), 'all-list', { limit: effectiveLimit }] as const,
    queryFn: ({ signal }) =>
      ItemsService.getAll(targetScope, { limit: effectiveLimit }, { signal }),
    enabled: options.enabled ?? shouldFetchAllByDefault,
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    select: (data) => {
      if (!data) return { items: EMPTY_VIEW_ITEMS, meta: null, hasNextPage: false };
      const items: Item[] = data.items || [];
      const meta = data.meta || null;
      return { items, meta, hasNextPage: Boolean(meta?.hasNextPage) };
    },
  });

  const itemByIdQuery = useQuery({
    queryKey: itemKeys.byId(targetScope, activeItemId),
    queryFn: () => ItemsService.getById(targetScope, activeItemId),
    enabled: (options.enabled ?? true) && Boolean(activeItemId),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
  });

  const collectionItemsQuery = useQuery({
    queryKey: itemKeys.byCollection(targetScope, collectionId || ''),
    queryFn: () => ItemsService.getByCollection(targetScope, collectionId || ''),
    enabled: (options.enabled ?? true) && Boolean(collectionId),
    staleTime: 30 * 1000,
    gcTime: 5 * 60 * 1000,
    select: (data) => data?.items || [],
  });

  return {
    items: allItemsQuery.data?.items || [],
    meta: allItemsQuery.data?.meta || null,
    item: itemByIdQuery.data || null,
    collectionItems: collectionItemsQuery.data || [],
    isLoading:
      allItemsQuery.isLoading ||
      itemByIdQuery.isLoading ||
      collectionItemsQuery.isLoading,
    isLoadingAll: allItemsQuery.isLoading,
    isLoadingCollection: collectionItemsQuery.isLoading,
    isError:
      allItemsQuery.isError ||
      itemByIdQuery.isError ||
      collectionItemsQuery.isError,
    error:
      allItemsQuery.error ||
      itemByIdQuery.error ||
      collectionItemsQuery.error,
    refetch: allItemsQuery.refetch,
  };
}

export function useItemTypes(
  spaceIdOrOptions?: string | { spaceId?: string; enabled?: boolean },
) {
  const rawSid =
    typeof spaceIdOrOptions === 'string'
      ? spaceIdOrOptions
      : (spaceIdOrOptions?.spaceId || '');
  const sid = normalizeSpaceId(rawSid);
  const enabled =
    typeof spaceIdOrOptions === 'object' ? (spaceIdOrOptions?.enabled ?? true) : true;

  const { data, isLoading, isError, error } = useQuery({
    queryKey: itemKeys.types(sid),
    queryFn: async ({ client, queryKey }) => {
      const seeded = await waitForBootstrapCache<ItemTypesResponse>(client, sid, queryKey);
      if (seeded !== undefined) return seeded;
      const res = await ItemsService.getItemTypes(sid);
      if (res) {
        hydrateBibliographicSchema(res);
      }
      return res;
    },
    enabled,
    staleTime: 1000 * 60 * 60,
  });

  const rawTypes = Array.isArray(data)
    ? data
    : (data?.itemTypes || data?.data || []);

  // Architectural Separation:
  // - Backend is the Single Source of Truth for item types.
  // - Frontend only activates static ALL_ITEM_TYPES_FLAT fallback when Backend query fails (isError).
  const isFallback = isError && rawTypes.length === 0;
  const types = rawTypes.length > 0
    ? rawTypes
    : isFallback
      ? ALL_ITEM_TYPES_FLAT.map((t) => ({
          itemType: t.value,
          label: t.label,
          isBibliographic: true,
        }))
      : [];

  return {
    types,
    isLoading,
    isError,
    error,
  };
}

interface LibraryItemsQueryResult {
  items: Item[];
  total: number;
  meta: CursorPaginationMeta | null;
  hasNextPage: boolean;
  nextCursor?: string | null;
  facets?: SearchFacets;
}

function shouldFallbackFromLibrarySearch(error: unknown): boolean {
  if (!isApiError(error)) return false;
  return error.statusCode === 0 || error.statusCode === 408 ||
    error.statusCode === 502 || error.statusCode === 503 || error.statusCode === 504;
}

export function useLibrarySearchFacetsQuery(
  spaceId?: string,
  searchQuery?: string,
  collectionId?: string,
  searchMode?: 'title_creator_year' | 'fields_tags' | 'everything',
) {
  const targetScope = normalizeSpaceId(spaceId);
  const trimmedSearch = (searchQuery ?? '').trim();
  const effectiveSearchMode = searchMode || 'everything';
  const facetKey = libraryKeys.searchFacets(targetScope, {
    q: trimmedSearch,
    collectionId: collectionId || '',
    searchMode: effectiveSearchMode,
  });
  return useQuery<SearchFacets | null>({
    queryKey: facetKey,
    enabled: trimmedSearch.length > 0,
    staleTime: 1000 * 60,
    gcTime: 5 * 60 * 1000,
    queryFn: async ({ signal }) => {
      const res = await SearchService.search(
        {
          query: trimmedSearch,
          searchMode: effectiveSearchMode,
          collectionId,
          limit: 1,
          includeFacets: true,
        },
        targetScope,
        { signal },
      );
      return res?.facets ?? null;
    },
  });
}

export function useLibraryItemsQuery(
  spaceId?: string,
  params?: ItemQueryParams,
  options?: { enabled?: boolean },
) {
  const queryClient = useQueryClient();
  const targetScope = normalizeSpaceId(spaceId);
  return useQuery({
    queryKey: libraryKeys.items(targetScope, params),
    enabled: options?.enabled ?? true,
    queryFn: async ({ client, queryKey, signal }): Promise<LibraryItemsQueryResult> => {
      const seeded = await waitForBootstrapCache<LibraryItemsQueryResult>(
        client,
        targetScope,
        queryKey,
      );
      if (seeded !== undefined) return seeded;

      const trimmedSearch = params?.search?.trim() || '';
      const shouldUseFtsSearch =
        trimmedSearch.length > 0 &&
        params?.view !== 'trash' &&
        params?.view !== 'recent' &&
        !params?.checkInSpaceId &&
        !params?.smartFilter;

      if (shouldUseFtsSearch) {
        try {
          const effectiveItemType = params?.itemType ?? getStringField(params, 'type');
          const effectiveSortBy = params?.sortBy ?? getStringField(params, 'orderBy');
          const rawOrderDir = getStringField(params, 'orderDirection');
          const effectiveSortOrder =
            params?.sortOrder ??
            (rawOrderDir === 'asc' || rawOrderDir === 'desc' ? rawOrderDir : undefined);

          const searchRes = await SearchService.search(
            {
              query: trimmedSearch,
              searchMode: params?.searchMode,
              view: params?.view,
              collectionId: params?.collectionId,
              includeSubcollections: params?.includeSubcollections,
              tag: params?.tag,
              itemType: effectiveItemType,
              yearFrom: params?.fromYear,
              yearTo: params?.toYear,
              hasFile: params?.hasFile,
              hasNotes: params?.hasNotes,
              readStatus: params?.readStatus,
              sortBy: effectiveSortBy,
              sortOrder: effectiveSortOrder, page: params?.page, limit: params?.limit, cursor: params?.cursor, includeFacets: true,
            },
            targetScope,
            { signal },
          );
          const items: Item[] = searchRes?.items || [];
          const meta = (searchRes?.meta || null) as CursorPaginationMeta | null;
          const total = meta?.totalCount ?? searchRes?.total ?? items.length;
          const hasNextPage = Boolean(meta?.hasNextPage);
          const nextCursor = searchRes?.nextCursor || meta?.cursor || null;

          if (searchRes?.facets) {
            client.setQueryData(
              libraryKeys.searchFacets(targetScope, {
                q: trimmedSearch,
                collectionId: params?.collectionId || '',
                searchMode: params?.searchMode || 'everything',
              }),
              searchRes.facets,
            );
          }

          return { items, total, meta, hasNextPage, nextCursor, facets: searchRes?.facets };
        } catch (err: unknown) {
          if (
            signal?.aborted ||
            (err instanceof Error && err.name === 'AbortError')
          ) {
            throw err;
          }
          if (!shouldFallbackFromLibrarySearch(err)) throw err;
          // Graceful fallback to catalog ItemsService.getAll if /search is unavailable.
        }
      }

      const res = await ItemsService.getAll(targetScope, params, { signal });
      const items: Item[] = res?.items || [];
      const meta = res?.meta || null;
      const hasNextPage = Boolean(meta?.hasNextPage);
      const nextCursor = meta?.nextCursor || meta?.cursor || null;

      let resolvedTotal = meta?.totalCount;
      if (typeof resolvedTotal !== 'number' && (params?.page ?? 1) > 1) {
        const page1Cache = client.getQueryData<LibraryItemsQueryResult>(
          libraryKeys.items(targetScope, { ...params, page: 1 }),
        );
        if (typeof page1Cache?.total === 'number' && page1Cache.total > 0) {
          resolvedTotal = page1Cache.total;
        }
      }
      const currentPage = params?.page ?? 1;
      const currentLimit = params?.limit ?? 200;
      const minKnownCount = hasNextPage
        ? currentPage * currentLimit + 1
        : (currentPage - 1) * currentLimit + items.length;
      const total = Math.max(resolvedTotal ?? res?.total ?? items.length, minKnownCount);

      return { items, total, meta, hasNextPage, nextCursor };
    },
    placeholderData: (previousData) =>
      previousData ?? derivePlaceholderItems(queryClient, targetScope, params),
    staleTime: 1000 * 30,
    gcTime: 5 * 60 * 1000,
  });
}

export function usePrefetchNextLibraryItemsPage(options: {
  spaceId?: string;
  queryParams?: ItemQueryParams;
  activePage: number;
  baseTotalCount: number;
  enabled: boolean;
}) {
  const queryClient = useQueryClient();
  const { spaceId, queryParams, activePage, baseTotalCount, enabled } = options;
  useEffect(() => {
    if (!enabled) return;
    const targetScope = normalizeSpaceId(spaceId);
    const nextParams = { ...queryParams, page: activePage + 1 };
    void queryClient.prefetchQuery({
      queryKey: libraryKeys.items(targetScope, nextParams),
      meta: { baseTotalCount },
      queryFn: async ({ signal, meta: queryMeta }) => {
        const fallbackTotalCount = getNumberField(queryMeta, 'baseTotalCount');
        const trimmedSearch = nextParams?.search?.trim();
        const shouldUseFtsSearch =
          Boolean(trimmedSearch) &&
          nextParams?.view !== 'trash' &&
          nextParams?.view !== 'recent' &&
          !nextParams?.checkInSpaceId &&
          !nextParams?.smartFilter;

        if (shouldUseFtsSearch && trimmedSearch) {
          const effectiveItemType = nextParams?.itemType ?? getStringField(nextParams, 'type');
          const effectiveSortBy = nextParams?.sortBy ?? getStringField(nextParams, 'orderBy');
          const rawOrderDir = getStringField(nextParams, 'orderDirection');
          const effectiveSortOrder =
            nextParams?.sortOrder ??
            (rawOrderDir === 'asc' || rawOrderDir === 'desc' ? rawOrderDir : undefined);
          const searchRes = await SearchService.search(
            {
              query: trimmedSearch,
              searchMode: nextParams?.searchMode,
              view: nextParams?.view,
              collectionId: nextParams?.collectionId,
              includeSubcollections: nextParams?.includeSubcollections,
              tag: nextParams?.tag,
              itemType: effectiveItemType,
              yearFrom: nextParams?.fromYear,
              yearTo: nextParams?.toYear,
              hasFile: nextParams?.hasFile,
              hasNotes: nextParams?.hasNotes,
              readStatus: nextParams?.readStatus,
              sortBy: effectiveSortBy,
              sortOrder: effectiveSortOrder,
              page: nextParams?.page,
              limit: nextParams?.limit,
              cursor: nextParams?.cursor,
              includeFacets: true,
            },
            targetScope,
            { signal },
          );
          const nextItems: Item[] = searchRes?.items || [];
          const meta = (searchRes?.meta || null) as CursorPaginationMeta | null;
          const total = meta?.totalCount ?? searchRes?.total ?? nextItems.length;
          const hasNextPage = Boolean(meta?.hasNextPage);
          return {
            items: nextItems,
            total,
            meta,
            hasNextPage,
            nextCursor: searchRes?.nextCursor || meta?.cursor || null,
            facets: searchRes?.facets,
          };
        }

        const res = await ItemsService.getAll(targetScope, nextParams, { signal });
        const nextItems: Item[] = res?.items || [];
        const meta = res?.meta || null;
        const hasNextPage = Boolean(meta?.hasNextPage);
        const currentPage = nextParams.page ?? 1;
        const currentLimit = nextParams.limit ?? 200;
        const minKnownCount = hasNextPage
          ? currentPage * currentLimit + 1
          : (currentPage - 1) * currentLimit + nextItems.length;
        const total = Math.max(
          meta?.totalCount ?? fallbackTotalCount ?? res?.total ?? nextItems.length,
          minKnownCount,
        );
        return {
          items: nextItems,
          total,
          meta,
          hasNextPage,
          nextCursor: meta?.nextCursor || meta?.cursor || null,
        };
      },
      staleTime: 30_000,
    });
  }, [enabled, spaceId, queryParams, activePage, baseTotalCount, queryClient]);
}

export function useLibraryItemDetailQuery(
  spaceId: string | undefined, itemId: string | undefined, options?: { enabled?: boolean },
) {
  const targetScope = normalizeSpaceId(spaceId);
  return useQuery<Item>({
    queryKey: itemKeys.byId(targetScope, itemId || ''),
    queryFn: () => ItemsService.getById(targetScope, itemId || ''),
    enabled: Boolean(itemId) && (options?.enabled ?? true),
    staleTime: 60_000,
  });
}

export {
  resolveCachedItemVersion, useUpdateLibraryItemMutation, useToggleStarItemMutation,
  useImportFromUserMutation, useCreateLibraryItemMutation, useReResolveItemMetadataMutation,
  useSetMyPublicationMutation,
};
export {
  useDeleteLibraryItemsMutation, useBatchRestoreItemsMutation, useBatchPurgeItemsMutation,
} from './trash.queries';
