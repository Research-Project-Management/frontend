import {
  type Item,
  type PaginatedItemsResponse,
  type CursorPaginationMeta,
  type ItemQueryParams,
  type RelatedItem,
  type ItemTypesResponse,
  type ReaderBootstrapResponse,
  type TypeConversionPreview,
  normalizeRelationType,
} from '@/features/library/types/core.types';
import type { DocumentFulltext } from '@/features/library/subsystems/reader/types/reader.types';
import {
  asRecord,
  getArrayField,
  getBooleanField,
  getNumberField,
  getStringField,
  isRecord,
} from '@/features/library/domain/type-guards';
import {
  libraryClient,
  resolveLibraryUrl,
  getCatalogUrl,
  sanitizeItemPayload,
  unwrapItemResponse,
  getItemFileUrl,
  mapBackendItem,
} from './http.client';
import { fetchPdfBlob } from '@/features/library/subsystems/reader/sdk/pdf-blob.client';
import { isProjectSpaceId } from '@/shared/lib/space-scope';

// 7. RelationsService
export const RelationsService = {
  getRelated: (spaceId: string | undefined, itemId: string) =>
    libraryClient.get<{ relatedItems?: RelatedItem[]; total?: number }>(
      getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/relations`),
    ).then((res) => {
      const items = (res?.relatedItems ?? []).map((rel) => ({
        ...rel,
        relationType: normalizeRelationType(rel?.relationType),
      }));
      return {
        relatedItems: items,
        total: res?.total ?? items.length,
      };
    }),

  link: (
    spaceId: string | undefined,
    itemId: string,
    targetItemId: string | string[],
    relationType: string = 'related',
  ) => {
    const normalizedRelationType = normalizeRelationType(relationType);
    const payload = Array.isArray(targetItemId)
      ? { targetItemIds: targetItemId, relationType: normalizedRelationType }
      : { targetItemId, relationType: normalizedRelationType };
    return libraryClient.post<{ message: string; relationType?: string; totalLinked?: number }>(
      getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/relations`),
      payload,
    );
  },

  unlink: (spaceId: string | undefined, itemId: string, targetItemId: string, _relationType?: string) =>
    libraryClient.delete<{ message: string }>(
      getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/relations/${encodeURIComponent(targetItemId)}`),
    ),
};


export type { ItemTypesResponse, ReaderBootstrapResponse };

interface LibraryBootstrapResponse {
  spaceType: 'personal' | 'project';
  spaceId: string;
  counts?: {
    total: number;
    unfiled: number;
    starred: number;
    trash: number;
    itemTypes?: Record<string, number>;
    byItemType?: Record<string, number>;
    role?: import('@/features/library/types/core.types').ProjectRole;
    yourRole?: import('@/features/library/types/core.types').ProjectRole;
    permissions?: Partial<import('@/features/library/types/core.types').LibraryPermissions> | string[];
    effectivePermissions?: string[];
    permissionOverrides?: Record<string, boolean>;
  };
  collections?: import('@/features/library/types/core.types').Collection[];
  savedSearches?: import('@/features/library/types/core.types').SavedSearch[];
  tags?: import('./http.client').TagWithCount[];
  degraded?: boolean;
  degradedBranches?: string[];
  syncVersion?: {
    version: string;
    spaceType: 'personal' | 'project';
    spaceId: string;
  };
  itemTypes?: Record<string, unknown>;
  feedSubscriptions?: import('@/features/library/subsystems/feeds/sdk/feeds.client').FeedSubscriptionResponse[];
  items?: Item[];
  meta?: CursorPaginationMeta;
  pagination?: CursorPaginationMeta;
}

function joinQueryList(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === 'string').join(',');
  }
  return typeof value === 'string' ? value : undefined;
}

function formatCatalogQueryParams(
  params: unknown,
): Record<string, string | number | boolean | null | undefined> | undefined {
  if (!isRecord(params)) return undefined;
  const out: Record<string, string | number | boolean | null | undefined> = {};
  for (const [key, val] of Object.entries(params)) {
    if (
      val === undefined ||
      val === null ||
      typeof val === 'string' ||
      typeof val === 'number' ||
      typeof val === 'boolean'
    ) {
      out[key] = val;
    }
  }
  const collectionIds = joinQueryList(params.collectionIds);
  if (collectionIds !== undefined) out.collectionIds = collectionIds;
  const fields = joinQueryList(params.fields);
  if (fields !== undefined) out.fields = fields;
  const tag = joinQueryList(params.tag) || joinQueryList(params.tags);
  if (tag !== undefined) out.tag = tag;
  return out;
}

function extractCursorMeta(raw: unknown): CursorPaginationMeta | undefined {
  if (!isRecord(raw)) return undefined;
  const totalCount = getNumberField(raw, 'totalCount');
  const pageSize = getNumberField(raw, 'pageSize');
  const hasMore = getBooleanField(raw, 'hasMore');
  const hasNextPage = getBooleanField(raw, 'hasNextPage');
  const nextCursor = raw.nextCursor === null ? null : getStringField(raw, 'nextCursor');
  const prevCursor = raw.prevCursor === null ? null : getStringField(raw, 'prevCursor');
  const cursor = raw.cursor === null ? null : getStringField(raw, 'cursor');
  return {
    ...(totalCount !== undefined ? { totalCount } : {}),
    ...(pageSize !== undefined ? { pageSize } : {}),
    ...(hasMore !== undefined ? { hasMore } : {}),
    ...(hasNextPage !== undefined ? { hasNextPage } : {}),
    ...(nextCursor !== undefined ? { nextCursor } : {}),
    ...(prevCursor !== undefined ? { prevCursor } : {}),
    ...(cursor !== undefined ? { cursor } : {}),
  };
}

function isWrappedFulltext(
  val: DocumentFulltext | { data: DocumentFulltext },
): val is { data: DocumentFulltext } {
  return 'data' in val && isRecord(val.data);
}

// 1. ItemsService
export const ItemsService = {
  getReaderBootstrap: (
    spaceId: string | undefined,
    itemId: string,
    attachmentId?: string,
    options?: { signal?: AbortSignal },
  ) =>
    libraryClient
      .get<ReaderBootstrapResponse>(
        getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/reader-bootstrap`),
        {
          ...(attachmentId ? { params: { attachmentId } } : {}),
          signal: options?.signal,
        },
        spaceId,
      )
      .then((res) => {
        if (!res || typeof res !== 'object') return res;
        const mappedItem = res.item ? unwrapItemResponse(res.item) : res.item;
        if (mappedItem && res.readingState) {
          (mappedItem as Record<string, unknown>).readingState = res.readingState;
        }
        const normalizedRelations = Array.isArray(res.relations)
          ? res.relations.map((rel) => ({
              ...rel,
              relationType: normalizeRelationType(rel?.relationType),
            }))
          : [];
        return {
          ...res,
          item: mappedItem,
          relations: normalizedRelations,
        };
      }),

  getBootstrap: (
    spaceId?: string,
    params?: ItemQueryParams & { includeItems?: boolean },
    options?: { signal?: AbortSignal },
  ) => {
    const formattedParams = formatCatalogQueryParams(params);
    return libraryClient
      .get<LibraryBootstrapResponse>(
        resolveLibraryUrl('catalog', '/bootstrap', spaceId),
        {
          params: formattedParams,
          signal: options?.signal,
        },
        spaceId,
      )
      .then((res) => {
        if (!res || typeof res !== 'object') return res;
        const rawItems: Item[] = Array.isArray(res.items) ? res.items : [];
        return {
          ...res,
          items: Array.isArray(res.items) ? rawItems.map((it) => mapBackendItem(it)) : undefined,
        };
      });
  },

  importFromUser: async (targetSpaceId: string, itemIds: string[]) => {
    // Legacy callers may still provide the personal UUID, but importing from
    // Personal into Personal is invalid. Validate semantic scope instead of
    // comparing only with the `user` route alias.
    if (!isProjectSpaceId(targetSpaceId)) {
      throw new Error('A project space is required for importing from Personal Library');
    }
    const uniqueIds = Array.from(new Set(itemIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { success: true, importedCount: 0 };
    }
    const url = resolveLibraryUrl('catalog', '/items/import', targetSpaceId);
    const BATCH_LIMIT = 100;
    if (uniqueIds.length <= BATCH_LIMIT) {
      return libraryClient.post<{ success: boolean; importedCount: number }>(url, {
        itemIds: uniqueIds,
      });
    }
    let importedCount = 0;
    for (let i = 0; i < uniqueIds.length; i += BATCH_LIMIT) {
      const batch = uniqueIds.slice(i, i + BATCH_LIMIT);
      const res = await libraryClient.post<{ success: boolean; importedCount: number }>(
        url,
        { itemIds: batch },
      );
      importedCount += res?.importedCount ?? batch.length;
    }
    return { success: true, importedCount };
  },

  getCounts: (spaceId?: string) =>
    libraryClient.get<{
      total: number;
      unfiled: number;
      starred: number;
      trash: number;
      itemTypes?: Record<string, number>;
      byItemType?: Record<string, number>;
      role?: import('@/features/library/types/core.types').ProjectRole;
      yourRole?: import('@/features/library/types/core.types').ProjectRole;
      permissions?: Partial<import('@/features/library/types/core.types').LibraryPermissions> | string[];
      effectivePermissions?: string[];
      permissionOverrides?: Record<string, boolean>;
    }>(getCatalogUrl(spaceId, 'counts')),

  getAll: (
    spaceId?: string,
    params?: (ItemQueryParams & { cursor?: string; fields?: readonly string[] | string[] | string }) | {
      view?: string;
      search?: string;
      collectionId?: string;
      tagId?: string;
      limit?: number;
      cursor?: string;
      fields?: readonly string[] | string[] | string;
      [key: string]: unknown;
    },
    options?: { signal?: AbortSignal },
  ) => {
    const formattedParams = formatCatalogQueryParams(params);
    return libraryClient.get<PaginatedItemsResponse & { pagination?: CursorPaginationMeta }>(
      getCatalogUrl(spaceId),
      {
        params: formattedParams,
        signal: options?.signal,
      },
    ).then((res) => {
      const rawItems: Item[] = Array.isArray(res)
        ? res
        : res?.items || [];
      const items = rawItems.map((it) => mapBackendItem(it));
      const meta = extractCursorMeta(res?.meta) ?? res?.pagination;
      const total =
        meta?.totalCount ??
        res?.total ??
        items.length;
      const hasNextPage = Boolean(meta?.hasNextPage ?? meta?.hasMore);
      const nextCursor = meta?.nextCursor ?? meta?.cursor ?? null;
      return {
        items,
        total,
        meta,
        pagination: meta,
        hasNextPage,
        nextCursor,
      };
    });
  },

  getById: (spaceId: string | undefined, itemId: string) =>
    libraryClient.get<Item | { item?: Item }>(
      getCatalogUrl(spaceId, encodeURIComponent(itemId)),
    ).then(unwrapItemResponse),

  getByCollection: (spaceId: string | undefined, collectionId: string, search?: string) =>
    libraryClient.get<Record<string, unknown> | Item[]>(
      getCatalogUrl(spaceId),
      { params: { collectionId, ...(search ? { search } : {}) } },
    ).then((res) => {
      const rawList = Array.isArray(res)
        ? res
        : getArrayField(res, 'items') ?? getArrayField(res, 'data') ?? [];
      const items = rawList.map((it) => mapBackendItem(asRecord(it)));
      return {
        collection: isRecord(res) ? res.collection : undefined,
        items,
      };
    }),

  create: (
    spaceId: string | undefined,
    collectionId: string,
    data: Partial<Item> | Record<string, unknown>,
  ): Promise<Item> => {
    const payload = sanitizeItemPayload(data);
    if (collectionId) {
      payload.collectionId = collectionId;
    }
    return libraryClient.post<Record<string, unknown>>(
      getCatalogUrl(spaceId),
      payload,
    ).then(unwrapItemResponse);
  },

  update: async (
    spaceId: string | undefined,
    itemId: string,
    data: Partial<Item> | Record<string, unknown>,
    expectedVersion?: number,
  ): Promise<Item> => {
    const payload = sanitizeItemPayload(data);
    const resolvedVersion =
      expectedVersion ??
      getNumberField(data, 'expectedVersion') ??
      getNumberField(data, 'version');
    if (resolvedVersion !== undefined) {
      payload.expectedVersion = resolvedVersion;
    }
    const url = getCatalogUrl(spaceId, encodeURIComponent(itemId));
    const res = await libraryClient.patch<Record<string, unknown>>(url, payload);
    return unwrapItemResponse(res);
  },

  delete: (spaceId: string | undefined, itemId: string) =>
    libraryClient.delete(
      getCatalogUrl(spaceId, encodeURIComponent(itemId)),
    ),

  restore: (spaceId: string | undefined, itemId: string, expectedVersion?: number) => {
    const versionQuery = expectedVersion !== undefined
      ? `?expectedVersion=${encodeURIComponent(String(expectedVersion))}`
      : '';
    return libraryClient.post<Record<string, unknown>>(
      getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/restore${versionQuery}`),
      {},
    ).then((res) => {
      const item = unwrapItemResponse(res);
      return { success: true, item };
    });
  },

  emptyTrash: (spaceId: string | undefined) =>
    libraryClient
      .delete<{
        success?: boolean;
        count?: number;
        purgedCount?: number;
        succeededIds?: string[];
        failedIds?: string[];
      }>(getCatalogUrl(spaceId, 'trash'))
      .then((res) => {
        const succeededIds = res?.succeededIds ?? [];
        const count = res?.purgedCount ?? res?.count ?? succeededIds.length;
        return {
          success: res?.success ?? true,
          count,
          purgedCount: count,
          succeededIds,
          failedIds: res?.failedIds ?? [],
        };
      }),

  bulkPurge: (spaceId: string | undefined, itemIds: string[]) =>
    libraryClient
      .post<{
        success?: boolean;
        count?: number;
        purgedCount?: number;
        purgedIds?: string[];
        succeededIds?: string[];
        failedIds?: string[];
      }>(getCatalogUrl(spaceId, 'bulk-purge'), { itemIds })
      .then((res) => {
        const succeededIds = res?.succeededIds ?? res?.purgedIds ?? [];
        const failedIds = res?.failedIds ?? [];
        const count = res?.count ?? res?.purgedCount ?? succeededIds.length;
        return {
          success: res?.success ?? (failedIds.length === 0 && (count > 0 || itemIds.length === 0)),
          count,
          purgedCount: count,
          purgedIds: succeededIds,
          succeededIds,
          failedIds,
        };
      }),

  bulkTrash: (spaceId: string | undefined, itemIds: string[]) =>
    libraryClient
      .post<{
        success?: boolean;
        count?: number;
        trashedCount?: number;
        trashedIds?: string[];
        succeededIds?: string[];
        failedIds?: string[];
      }>(getCatalogUrl(spaceId, 'bulk-trash'), { itemIds })
      .then((res) => {
        const succeededIds = res?.succeededIds ?? res?.trashedIds ?? [];
        const failedIds = res?.failedIds ?? [];
        const count = res?.count ?? res?.trashedCount ?? succeededIds.length;
        return {
          success: res?.success ?? (failedIds.length === 0 && (count > 0 || itemIds.length === 0)),
          count,
          trashedCount: count,
          trashedIds: succeededIds,
          succeededIds,
          failedIds,
        };
      }),

  bulkRestore: (spaceId: string | undefined, itemIds: string[]) =>
    libraryClient
      .post<{
        success?: boolean;
        count?: number;
        restoredCount?: number;
        restoredIds?: string[];
        succeededIds?: string[];
        failedIds?: string[];
      }>(getCatalogUrl(spaceId, 'bulk-restore'), { itemIds })
      .then((res) => {
        const succeededIds = res?.succeededIds ?? res?.restoredIds ?? [];
        const failedIds = res?.failedIds ?? [];
        const count = res?.count ?? res?.restoredCount ?? succeededIds.length;
        return {
          success: res?.success ?? (failedIds.length === 0 && (count > 0 || itemIds.length === 0)),
          count,
          restoredCount: count,
          restoredIds: succeededIds,
          succeededIds,
          failedIds,
        };
      }),

  reResolve: (
    spaceId: string | undefined,
    itemId: string,
    options?: { attachOaPdf?: boolean; forceRefresh?: boolean },
  ) =>
    libraryClient
      .post<{
        success?: boolean;
        message?: string;
        updatedFields?: string[];
        oaPdfAttached?: boolean;
        oaPdfUrl?: string;
        item?: Item;
        data?: Item;
      }>(
        getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/re-resolve`),
        { attachOaPdf: true, ...options },
      )
      .then((res) => ({
        ...res,
        item:
          res?.item || res?.data
            ? unwrapItemResponse(res.item || res.data)
            : undefined,
      })),

  getItemTypes: (spaceId?: string) =>
    libraryClient.get<ItemTypesResponse>(
      resolveLibraryUrl('catalog', '/types', spaceId),
      { rawEnvelope: true },
      spaceId,
    ),

  previewConvertType: (
    spaceId: string | undefined,
    itemId: string,
    targetType: string,
    retainUnmappedInExtra: boolean = true,
  ) =>
    libraryClient.post<
      | { success?: boolean; preview?: TypeConversionPreview; data?: TypeConversionPreview }
      | TypeConversionPreview
    >(
      getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/convert-type/preview`),
      { targetType, retainUnmappedInExtra },
    ),

  convertType: (
    spaceId: string | undefined,
    itemId: string,
    targetType: string,
    expectedVersion?: number,
    retainUnmappedInExtra: boolean = true,
  ) =>
    libraryClient.post<{ success: boolean; item?: Item; conversionReport: unknown }>(
      getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/convert-type`),
      { targetType, expectedVersion, retainUnmappedInExtra },
    ).then((res) => ({
      success: res?.success ?? true,
      item: unwrapItemResponse(res?.item || res),
      conversionReport: res?.conversionReport,
    })),

  getFulltext: (
    spaceId: string | undefined,
    itemId: string,
    attachmentId?: string,
  ): Promise<DocumentFulltext | null> =>
    libraryClient
      .get<DocumentFulltext | { data: DocumentFulltext } | null>(
        // Fulltext is owned by the catalog bounded context. Keep the route
        // explicit so a future reader host cannot silently receive a 404.
        resolveLibraryUrl('catalog', '/items', spaceId, `${encodeURIComponent(itemId)}/fulltext`),
        attachmentId ? { params: { attachmentId } } : undefined,
      )
      .then((res) => {
        if (!res) return null;
        if (isWrappedFulltext(res)) return res.data;
        return res;
      })
      .catch(() => null),

  getItemFileUrl,

  fetchPdfBlob,

  setMyPublication: (
    spaceId: string | undefined,
    itemId: string,
    isMyPublication: boolean,
    options?: {
      contributorId?: string | null;
      isPublic?: boolean;
      openAccessLicense?: string | null;
      includeAttachments?: boolean;
      includeNotes?: boolean;
      authorshipConfirmed?: boolean;
    },
  ) =>
    isMyPublication
      ? libraryClient.post<{ success: boolean; data: Item; item: Item }>(
          getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/my-publication`),
          options || {},
        ).then((res) => unwrapItemResponse(res?.item || res?.data || res))
      : libraryClient.delete<{ success: boolean; data: Item; item: Item }>(
          getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/my-publication`),
        ).then((res) => unwrapItemResponse(res?.item || res?.data || res)),

  getMetadataSources: (spaceId: string | undefined, itemId: string) =>
    libraryClient.get<Record<string, unknown>>(
      getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/metadata-sources`),
    ),

  reindex: (spaceId: string | undefined, itemId: string) =>
    libraryClient.post<{ success: boolean; queued?: boolean }>(
      getCatalogUrl(spaceId, `${encodeURIComponent(itemId)}/reindex`),
      {},
    ),
};

