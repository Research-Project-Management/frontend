'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { SyncService } from '../clients/search-state.client';
import {
  mapBackendItem,
  hasExplicitUserStateInPayload,
  preserveMappedItemFlags,
  setMappedItemMeta,
} from '@/features/library/domain/metadata/mapper';
import type { Item } from '@/features/library/types/core.types';
import {
  itemKeys,
  libraryKeys,
  collectionKeys,
  tagKeys,
  noteKeys,
  normalizeSpaceId,
} from '@/features/library/sdk/query-keys';
import {
  patchItemAcrossScopeCaches,
  preserveCachedUserReadingState,
  removeItemsFromScopeCaches,
  resolveCachedItemFromScope,
} from './cache-patcher.queries';
import {
  asRecord,
  getErrorCode,
  getErrorMessage,
  getErrorStatus,
  getNumberField,
  getStringField,
  isRecord,
  toSafeString,
} from '@/features/library/domain/type-guards';

function hasSyncVersionAdvanced(currentSeq: string, nextVersion: string): boolean {
  if (!nextVersion || nextVersion === currentSeq || nextVersion === '0') {
    return false;
  }
  if (/^\d+$/.test(currentSeq) && /^\d+$/.test(nextVersion)) {
    return BigInt(nextVersion) > BigInt(currentSeq);
  }
  return nextVersion !== currentSeq;
}

interface DeltaChangeRecord {
  raw: Record<string, unknown>;
  entityType: string;
  action: string;
  rawData: Record<string, unknown>;
  itemId: string;
  version?: number;
}

interface DeltaSyncBatchContext {
  queryClient: ReturnType<typeof useQueryClient>;
  effectiveSpaceId: string;
  deletedItemIds: string[];
  patchedCount: number;
  abortedForMutation: boolean;
  hasCreatedItems: boolean;
  shouldInvalidateCollections: boolean;
  shouldInvalidateTags: boolean;
  shouldInvalidateSavedSearches: boolean;
  shouldInvalidateAnnotations: boolean;
  shouldInvalidateAllAttachments: boolean;
  shouldInvalidateAllRelations: boolean;
  shouldInvalidateAllNotes: boolean;
  annotationAttachmentIdsToInvalidate: Set<string>;
  noteItemIdsToInvalidate: Set<string>;
  attachmentItemIdsToInvalidate: Set<string>;
  relationItemIdsToInvalidate: Set<string>;
  patchedItemIdsToInvalidate: Set<string>;
}

const handleCollectionChange = (change: DeltaChangeRecord, ctx: DeltaSyncBatchContext) => {
  ctx.shouldInvalidateCollections = true;
  if (change.entityType === 'collectionitem' || change.entityType === 'item_collection') {
    ctx.hasCreatedItems = true;
  }
};

const handleTagChange = (change: DeltaChangeRecord, ctx: DeltaSyncBatchContext) => {
  ctx.shouldInvalidateTags = true;
  if (change.entityType === 'itemtag' || change.entityType === 'item_tag') {
    ctx.hasCreatedItems = true;
  }
};

const handleSavedSearchChange = (_change: DeltaChangeRecord, ctx: DeltaSyncBatchContext) => {
  ctx.shouldInvalidateSavedSearches = true;
};

const handleAnnotationChange = (change: DeltaChangeRecord, ctx: DeltaSyncBatchContext) => {
  const nestedData = asRecord(change.raw.data);
  const attachmentId =
    getStringField(nestedData, 'attachmentId') ??
    getStringField(change.rawData, 'attachmentId') ??
    getStringField(change.raw, 'attachmentId') ??
    '';
  if (attachmentId) {
    ctx.annotationAttachmentIdsToInvalidate.add(attachmentId);
  } else {
    ctx.shouldInvalidateAnnotations = true;
  }
};

const handleAttachmentChange = (change: DeltaChangeRecord, ctx: DeltaSyncBatchContext) => {
  const parentItemId = toSafeString(change.rawData.itemId ?? change.raw.itemId, '');
  if (parentItemId) {
    ctx.attachmentItemIdsToInvalidate.add(parentItemId);
  } else {
    ctx.shouldInvalidateAllAttachments = true;
  }
};

const handleRelationChange = (change: DeltaChangeRecord, ctx: DeltaSyncBatchContext) => {
  const parentItemId = toSafeString(change.rawData.itemId ?? change.raw.itemId, '');
  if (parentItemId) {
    ctx.relationItemIdsToInvalidate.add(parentItemId);
  } else {
    ctx.shouldInvalidateAllRelations = true;
  }
};

const handleNoteChange = (change: DeltaChangeRecord, ctx: DeltaSyncBatchContext) => {
  const parentItemId = toSafeString(change.rawData.itemId ?? change.raw.itemId, '');
  if (parentItemId) {
    ctx.noteItemIdsToInvalidate.add(parentItemId);
  } else {
    ctx.shouldInvalidateAllNotes = true;
  }
};

function normalizeSyncReadStatus(raw?: string): Item['readStatus'] | undefined {
  if (!raw) return undefined;
  const lower = raw.trim().toLowerCase();
  if (lower === 'unread' || lower === 'reading' || lower === 'completed' || lower === 'read') {
    return lower;
  }
  return undefined;
}

const handleStateChange = (change: DeltaChangeRecord, ctx: DeltaSyncBatchContext) => {
  const rawEntityId = change.itemId || '';
  const fallbackStateId = rawEntityId.includes(':')
    ? rawEntityId.split(':').pop()
    : rawEntityId;
  const stateItemId =
    toSafeString(change.rawData.itemId ?? change.raw.itemId, '') ||
    fallbackStateId ||
    '';
  if (!stateItemId) return;

  if (ctx.queryClient.isMutating() > 0) {
    ctx.abortedForMutation = true;
    return;
  }

  const readStatusRaw =
    typeof change.rawData.readStatus === 'string'
      ? change.rawData.readStatus
      : undefined;
  const isStarred =
    typeof change.rawData.isStarred === 'boolean'
      ? change.rawData.isStarred
      : undefined;
  const rating =
    typeof change.rawData.rating === 'number'
      ? change.rawData.rating
      : undefined;
  const currentPage =
    typeof change.rawData.currentPage === 'number'
      ? change.rawData.currentPage
      : undefined;
  const lastReadAt =
    typeof change.rawData.lastReadAt === 'string'
      ? change.rawData.lastReadAt
      : undefined;
  const lastOpenedAt =
    typeof change.rawData.lastOpenedAt === 'string'
      ? change.rawData.lastOpenedAt
      : undefined;

  const normalizedStatus = normalizeSyncReadStatus(readStatusRaw);

  const patch: Partial<Item> = {
    id: stateItemId,
    ...(isStarred !== undefined ? { isStarred } : {}),
    ...(normalizedStatus !== undefined
      ? {
          readStatus: normalizedStatus,
          isRead: normalizedStatus === 'completed',
        }
      : {}),
    ...(rating !== undefined ? { rating } : {}),
    ...(currentPage !== undefined
      ? { currentPage, lastReadPage: currentPage }
      : {}),
    ...(lastReadAt !== undefined ? { lastReadAt } : {}),
    ...(lastOpenedAt !== undefined ? { lastOpenedAt } : {}),
  };

  setMappedItemMeta(patch, { hasExplicitUserState: true });
  patchItemAcrossScopeCaches(
    ctx.queryClient,
    ctx.effectiveSpaceId,
    stateItemId,
    patch,
  );
  ctx.patchedItemIdsToInvalidate.add(stateItemId);
  ctx.patchedCount++;
};

const handleItemChange = (change: DeltaChangeRecord, ctx: DeltaSyncBatchContext) => {
  const { itemId, action, rawData, version } = change;
  if (!itemId) return;

  if (
    action === 'DELETE' ||
    action === 'DELETED' ||
    action === 'PURGE' ||
    action === 'PURGED' ||
    Boolean(rawData.deletedAt)
  ) {
    ctx.deletedItemIds.push(itemId);
    return;
  }

  if (
    action === 'CREATE' ||
    action === 'CREATED' ||
    action === 'RESTORE' ||
    action === 'RESTORED'
  ) {
    ctx.hasCreatedItems = true;
  }
  const mapped = mapBackendItem(rawData);
  const existingCached = resolveCachedItemFromScope(
    ctx.queryClient,
    ctx.effectiveSpaceId,
    itemId,
  );
  const rawHasExplicitState = hasExplicitUserStateInPayload(rawData);
  const shouldPreserveExistingUserState = Boolean(
    existingCached && (!rawHasExplicitState || ctx.effectiveSpaceId !== 'user'),
  );
  const hasExplicitCollections =
    'collections' in rawData || 'collectionIds' in rawData || 'collectionItems' in rawData;
  const hasExplicitTags = 'tags' in rawData || 'itemTags' in rawData || 'keywords' in rawData;
  const hasExplicitAttachments = 'attachments' in rawData || 'files' in rawData;
  const hasExplicitNotes = 'notes' in rawData || 'notesList' in rawData;

  const patch: Partial<Item> = {
    ...mapped,
    id: itemId,
    ...(typeof version === 'number' ? { version } : {}),
    ...(existingCached && !hasExplicitCollections
      ? {
          collectionIds: existingCached.collectionIds,
        }
      : {}),
    ...(existingCached && !hasExplicitTags ? { tags: existingCached.tags } : {}),
    ...(existingCached && !hasExplicitAttachments
      ? {
          attachments: existingCached.attachments,
          ...(existingCached.fileUrl !== undefined ? { fileUrl: existingCached.fileUrl } : {}),
          ...(existingCached.fileId !== undefined ? { fileId: existingCached.fileId } : {}),
          ...(existingCached.hasFile !== undefined ? { hasFile: existingCached.hasFile } : {}),
        }
      : {}),
    ...(existingCached && !hasExplicitNotes ? { notes: existingCached.notes } : {}),
  };
  if (shouldPreserveExistingUserState && existingCached) {
    preserveCachedUserReadingState(patch, existingCached, mapped);
  }
  preserveMappedItemFlags(mapped, patch);
  if (shouldPreserveExistingUserState || !rawHasExplicitState) {
    setMappedItemMeta(patch, { hasExplicitUserState: false });
  }
  if (ctx.queryClient.isMutating() > 0) {
    ctx.abortedForMutation = true;
    return;
  }
  patchItemAcrossScopeCaches(ctx.queryClient, ctx.effectiveSpaceId, itemId, patch);
  ctx.patchedItemIdsToInvalidate.add(itemId);
  ctx.patchedCount++;
};

const DELTA_ENTITY_HANDLERS: Record<
  string,
  (change: DeltaChangeRecord, ctx: DeltaSyncBatchContext) => void
> = {
  collection: handleCollectionChange,
  collectionitem: handleCollectionChange,
  item_collection: handleCollectionChange,
  tag: handleTagChange,
  itemtag: handleTagChange,
  item_tag: handleTagChange,
  saved_search: handleSavedSearchChange,
  savedsearch: handleSavedSearchChange,
  annotation: handleAnnotationChange,
  attachment: handleAttachmentChange,
  relation: handleRelationChange,
  note: handleNoteChange,
  state: handleStateChange,
  item: handleItemChange,
  userpublication: handleItemChange,
};

/**
 * Lightweight CDC Delta Sync Hook for Library Scopes.
 *
 * Tracks monotonic sync sequence (`lastSyncSeqRef`) per `effectiveSpaceId`, polls
 * `SyncService.getVersion(effectiveSpaceId)` on window focus / interval, and when
 * the remote version advances, pulls incremental changes via `SyncService.getChanges`
 * to patch updated/created items and remove deleted items in the TanStack Query cache.
 */
interface DeltaSyncCursorRefs {
  lastScopeRef: MutableRefObject<string>;
  lastSyncSeqRef: MutableRefObject<string | null>;
}

function isDeltaSyncCursorRefs(val: unknown): val is DeltaSyncCursorRefs {
  return isRecord(val) && isRecord(val.lastScopeRef) && isRecord(val.lastSyncSeqRef);
}

async function executeLibraryDeltaSync(
  queryClient: QueryClient,
  effectiveSpaceId: string,
  { lastScopeRef, lastSyncSeqRef }: DeltaSyncCursorRefs,
) {
      if (lastScopeRef.current !== effectiveSpaceId) {
        lastScopeRef.current = effectiveSpaceId;
        lastSyncSeqRef.current = null;
      }

      const readCachedSyncVersion = () => {
        const cachedSync = queryClient.getQueryData<{
          version?: string;
          spaceId?: string;
        }>(libraryKeys.syncVersion(effectiveSpaceId));
        return cachedSync?.version && cachedSync.version !== '0'
          ? cachedSync.version
          : null;
      };

      if (lastSyncSeqRef.current === null) {
        const initialCachedVersion = readCachedSyncVersion();
        if (initialCachedVersion) {
          lastSyncSeqRef.current = initialCachedVersion;
        }
      }

      const bootstrapQueries = queryClient.getQueriesData({
        queryKey: libraryKeys.bootstrap(effectiveSpaceId).slice(0, 3),
      });
      const isBootstrapping = bootstrapQueries.some(([key]) => {
        const state = queryClient.getQueryState(key);
        return state?.fetchStatus === 'fetching' && state?.status === 'pending';
      });
      if (isBootstrapping && lastSyncSeqRef.current === null) {
        const bootstrapVersion = readCachedSyncVersion() ?? '0';
        if (bootstrapVersion !== '0') {
          lastSyncSeqRef.current = bootstrapVersion;
        }
        return {
          version: bootstrapVersion,
          spaceId: effectiveSpaceId,
          syncedCount: 0,
        };
      }

      const versionRes = await SyncService.getVersion(effectiveSpaceId);
      const remoteVersion = versionRes?.version ?? '0';

      if (lastSyncSeqRef.current === null) {
        const postBootstrapVersion = readCachedSyncVersion();
        if (postBootstrapVersion) {
          lastSyncSeqRef.current = postBootstrapVersion;
        } else {
          lastSyncSeqRef.current = remoteVersion;
          return {
            version: remoteVersion,
            spaceId: effectiveSpaceId,
            syncedCount: 0,
          };
        }
      }

      if (!hasSyncVersionAdvanced(lastSyncSeqRef.current, remoteVersion)) {
        return {
          version: remoteVersion,
          spaceId: effectiveSpaceId,
          syncedCount: 0,
        };
      }

      if (queryClient.isMutating() > 0) {
        return {
          version: lastSyncSeqRef.current,
          spaceId: effectiveSpaceId,
          syncedCount: 0,
          deferredForMutation: true,
        };
      }

      const invalidateFullSyncScopeCaches = () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) }),
          queryClient.invalidateQueries({ queryKey: collectionKeys.all(effectiveSpaceId) }),
          queryClient.invalidateQueries({ queryKey: tagKeys.list(effectiveSpaceId) }),
          queryClient.invalidateQueries({ queryKey: itemKeys.counts(effectiveSpaceId) }),
          queryClient.invalidateQueries({ queryKey: libraryKeys.savedSearches(effectiveSpaceId) }),
        ]);

      let currentSince = lastSyncSeqRef.current;
      const batchCtx: DeltaSyncBatchContext = {
        queryClient,
        effectiveSpaceId,
        deletedItemIds: [],
        patchedCount: 0,
        abortedForMutation: false,
        hasCreatedItems: false,
        shouldInvalidateCollections: false,
        shouldInvalidateTags: false,
        shouldInvalidateSavedSearches: false,
        shouldInvalidateAnnotations: false,
        shouldInvalidateAllAttachments: false,
        shouldInvalidateAllRelations: false,
        shouldInvalidateAllNotes: false,
        annotationAttachmentIdsToInvalidate: new Set<string>(),
        noteItemIdsToInvalidate: new Set<string>(),
        attachmentItemIdsToInvalidate: new Set<string>(),
        relationItemIdsToInvalidate: new Set<string>(),
        patchedItemIdsToInvalidate: new Set<string>(),
      };
      let pagesFetched = 0;
      const MAX_SYNC_PAGES = 10;
      let hasMore = true;

      while (hasMore && pagesFetched < MAX_SYNC_PAGES) {
        pagesFetched++;
        let changesRes: {
          since?: string;
          nextCursor?: string | null;
          nextSince?: string | null;
          count?: number;
          compacted?: boolean;
          hasMore?: boolean;
          fullSyncRequired?: boolean;
          changes?: Array<Record<string, unknown>>;
        };
        try {
          changesRes = await SyncService.getChanges(effectiveSpaceId, {
            since: currentSince,
            limit: 100,
          });
        } catch (err: unknown) {
          const nestedResp = isRecord(err) ? asRecord(err.response) : null;
          const errStatus = getErrorStatus(err) ?? getNumberField(nestedResp, 'status');
          const errCode = getErrorCode(err);
          const errMessage = getErrorMessage(err);
          const is410 =
            errStatus === 410 ||
            errCode === 'SYNC_RESET_REQUIRED' ||
            errMessage.includes('SYNC_RESET_REQUIRED');
          if (is410) {
            lastSyncSeqRef.current = remoteVersion;
            await invalidateFullSyncScopeCaches();
            return {
              version: remoteVersion,
              spaceId: effectiveSpaceId,
              syncedCount: 0,
              fullSync: true,
            };
          }
          throw err;
        }
        if (changesRes?.fullSyncRequired) {
          lastSyncSeqRef.current = remoteVersion;
          await invalidateFullSyncScopeCaches();
          return {
            version: remoteVersion,
            spaceId: effectiveSpaceId,
            syncedCount: 0,
            fullSync: true,
          };
        }

        if (queryClient.isMutating() > 0) {
          batchCtx.abortedForMutation = true;
          break;
        }

        const changes = Array.isArray(changesRes?.changes) ? changesRes.changes : [];
        if (changes.length === 0) {
          const emptyPageCursor =
            changesRes?.nextCursor || changesRes?.nextSince || null;
          if (
            changesRes?.hasMore &&
            emptyPageCursor &&
            emptyPageCursor !== currentSince
          ) {
            currentSince = emptyPageCursor;
            continue;
          }
          hasMore = false;
          break;
        }

        for (const change of changes) {
          if (!change || typeof change !== 'object') continue;
          const entityType = toSafeString(
            change.entityType ?? change.type,
            'Item',
          ).toLowerCase();
          const action = toSafeString(
            change.action ?? change.operation,
            'UPDATE',
          ).toUpperCase();
          const rawData = asRecord(change.data) ?? asRecord(change.item) ?? change;
          const itemId = toSafeString(
            change.entityId ?? change.itemId ?? rawData.id ?? change.id,
            '',
          );

          const handler = DELTA_ENTITY_HANDLERS[entityType];
          if (handler) {
            handler(
              {
                raw: change,
                entityType,
                action,
                rawData,
                itemId,
                version: typeof change.version === 'number' ? change.version : undefined,
              },
              batchCtx,
            );
            if (batchCtx.abortedForMutation) {
              break;
            }
          } else {
            batchCtx.hasCreatedItems = true;
          }
        }

        if (batchCtx.abortedForMutation) {
          break;
        }

        const lastChangeSeq = changes[changes.length - 1]?.seq;
        const seqStr = toSafeString(lastChangeSeq, '');
        const nextCursor =
          changesRes?.nextCursor ||
          changesRes?.nextSince ||
          (seqStr ? seqStr : null);

        hasMore = Boolean(changesRes?.hasMore && nextCursor && nextCursor !== currentSince);
        if (hasMore && nextCursor) {
          currentSince = nextCursor;
        } else {
          hasMore = false;
          break;
        }
      }

      if (batchCtx.deletedItemIds.length > 0) {
        removeItemsFromScopeCaches(queryClient, effectiveSpaceId, batchCtx.deletedItemIds);
      }

      if (batchCtx.abortedForMutation) {
        lastSyncSeqRef.current = currentSince;
        return {
          version: currentSince,
          spaceId: effectiveSpaceId,
          syncedCount: batchCtx.patchedCount + batchCtx.deletedItemIds.length,
          deferredForMutation: true,
        };
      }

      const settledSyncVersion = hasMore ? currentSince : remoteVersion;
      lastSyncSeqRef.current = settledSyncVersion;

      const postSyncInvalidations: Promise<unknown>[] = [
        queryClient.invalidateQueries({
          queryKey: itemKeys.counts(effectiveSpaceId),
        }),
      ];
      if (batchCtx.hasCreatedItems) {
        postSyncInvalidations.push(
          queryClient.invalidateQueries({
            queryKey: itemKeys.all(effectiveSpaceId),
            refetchType: 'active',
          }),
        );
      } else {
        for (const patchedItemId of batchCtx.patchedItemIdsToInvalidate) {
          postSyncInvalidations.push(
            queryClient.invalidateQueries({
              queryKey: itemKeys.byId(effectiveSpaceId, patchedItemId),
              refetchType: 'active',
            }),
          );
        }
        if (batchCtx.patchedCount > 0 || batchCtx.deletedItemIds.length > 0) {
          postSyncInvalidations.push(
            queryClient.invalidateQueries({
              queryKey: itemKeys.trash(effectiveSpaceId),
              refetchType: 'active',
            }),
          );
        }
      }
      if (batchCtx.shouldInvalidateCollections) {
        postSyncInvalidations.push(
          queryClient.invalidateQueries({
            queryKey: collectionKeys.all(effectiveSpaceId),
          }),
        );
      }
      if (batchCtx.shouldInvalidateTags) {
        postSyncInvalidations.push(
          queryClient.invalidateQueries({
            queryKey: tagKeys.list(effectiveSpaceId),
          }),
        );
      }
      if (
        batchCtx.shouldInvalidateSavedSearches ||
        batchCtx.hasCreatedItems ||
        batchCtx.patchedCount > 0 ||
        batchCtx.deletedItemIds.length > 0 ||
        batchCtx.shouldInvalidateCollections ||
        batchCtx.shouldInvalidateTags
      ) {
        postSyncInvalidations.push(
          queryClient.invalidateQueries({
            queryKey: libraryKeys.savedSearches(effectiveSpaceId),
          }),
        );
      }
      if (batchCtx.shouldInvalidateAnnotations) {
        postSyncInvalidations.push(
          queryClient.invalidateQueries({
            queryKey: libraryKeys.annotationsAll(effectiveSpaceId),
          }),
        );
      } else {
        for (const attachmentId of batchCtx.annotationAttachmentIdsToInvalidate) {
          postSyncInvalidations.push(
            queryClient.invalidateQueries({
              queryKey: libraryKeys.annotations(effectiveSpaceId, attachmentId),
            }),
          );
        }
      }
      if (batchCtx.shouldInvalidateAllAttachments) {
        postSyncInvalidations.push(
          queryClient.invalidateQueries({
            queryKey: libraryKeys.attachmentsAll(effectiveSpaceId),
          }),
        );
      }
      for (const parentItemId of batchCtx.attachmentItemIdsToInvalidate) {
        if (!batchCtx.shouldInvalidateAllAttachments) {
          postSyncInvalidations.push(
            queryClient.invalidateQueries({
              queryKey: libraryKeys.attachments(effectiveSpaceId, parentItemId),
            }),
          );
        }
        postSyncInvalidations.push(
          queryClient.invalidateQueries({
            queryKey: itemKeys.byId(effectiveSpaceId, parentItemId),
            refetchType: 'active',
          }),
        );
      }
      if (batchCtx.shouldInvalidateAllRelations) {
        postSyncInvalidations.push(
          queryClient.invalidateQueries({
            queryKey: libraryKeys.relationsAll(effectiveSpaceId),
          }),
        );
      } else {
        for (const parentItemId of batchCtx.relationItemIdsToInvalidate) {
          postSyncInvalidations.push(
            queryClient.invalidateQueries({
              queryKey: libraryKeys.relations(effectiveSpaceId, parentItemId),
            }),
          );
        }
      }
      if (batchCtx.shouldInvalidateAllNotes) {
        postSyncInvalidations.push(
          queryClient.invalidateQueries({
            queryKey: noteKeys.all(effectiveSpaceId),
          }),
        );
      } else {
        for (const parentItemId of batchCtx.noteItemIdsToInvalidate) {
          postSyncInvalidations.push(
            queryClient.invalidateQueries({
              queryKey: noteKeys.list(effectiveSpaceId, parentItemId),
            }),
          );
        }
      }
      await Promise.all(postSyncInvalidations);

      return {
        version: settledSyncVersion,
        spaceId: effectiveSpaceId,
        syncedCount: batchCtx.patchedCount + batchCtx.deletedItemIds.length,
      };
}

export function useLibraryDeltaSync(
  spaceId?: string,
  options?: { enabled?: boolean; refetchInterval?: number | false },
) {
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  const lastSyncSeqRef = useRef<string | null>(null);
  const lastScopeRef = useRef<string>(effectiveSpaceId);

  useEffect(() => {
    if (lastScopeRef.current !== effectiveSpaceId) {
      lastScopeRef.current = effectiveSpaceId;
      lastSyncSeqRef.current = null;
    }
  }, [effectiveSpaceId]);

  const baseInterval = options?.refetchInterval;
  const resolvedRefetchInterval =
    baseInterval === false
      ? false
      : typeof baseInterval === 'number'
        ? baseInterval
        : () => Math.floor(30_000 * (0.85 + Math.random() * 0.3));

  return useQuery({
    queryKey: libraryKeys.syncVersion(effectiveSpaceId),
    enabled: options?.enabled ?? true,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    refetchInterval: resolvedRefetchInterval,
    staleTime: 10_000,
    meta: { syncRefs: { lastScopeRef, lastSyncSeqRef } satisfies DeltaSyncCursorRefs },
    queryFn: ({ client, meta }) => {
      const syncRefs: DeltaSyncCursorRefs = isDeltaSyncCursorRefs(meta?.syncRefs)
        ? meta.syncRefs
        : { lastScopeRef: { current: effectiveSpaceId }, lastSyncSeqRef: { current: null } };
      return executeLibraryDeltaSync(client, effectiveSpaceId, syncRefs);
    },
  });
}
