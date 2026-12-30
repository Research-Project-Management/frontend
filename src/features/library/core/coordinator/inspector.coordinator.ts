'use client';

import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { toast } from 'sonner';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import {
  useLibraryCommandStore,
  buildInverseMetadataPatch,
  createUpdateItemMetadataCommand,
} from '@/features/library/core/manager/command.manager';
import {
  useLibraryItemDetailQuery,
  useUpdateLibraryItemMutation,
  useLibraryCacheSynchronizer,
  mergeCachedItemWithPatch,
} from '@/features/library/sdk/queries/catalog.queries';
import {
  prefetchReaderBootstrap,
  prefetchReaderDocumentBlob,
  buildPdfBlobCacheKey,
} from '@/features/library/subsystems/reader/sdk/reader.queries';
import { getItemFileUrl } from '@/features/library/domain/identifiers';
import { documentStorage } from '@/features/library/subsystems/reader/core/reader-storage.adapter';
import { useCollections } from '@/features/library/sdk/queries/collections.queries';
import {
  normalizeTags,
  getAssignedCollectionIds,
} from '@/features/library/domain/metadata/mapper';
import {
  getBibliographicSchema,
  resolveBibliographicField,
  buildBibliographicFieldPatch,
} from '@/features/library/domain/metadata/schema';
import { getCollectionAncestorPath } from '@/features/library/domain/collection-tree';
import type {
  Item,
  Collection,
  CreateCollectionDto,
} from '@/features/library/types/core.types';

export {
  getCollectionAncestorPath,
  getBibliographicSchema,
  resolveBibliographicField,
  buildBibliographicFieldPatch,
};

interface UseInspectorItemResolverParams {
  propItem?: Item | null;
  spaceId?: string;
  canEdit?: boolean;
  needsFullDetail?: boolean;
}

interface UseInspectorItemResolverResult {
  effectiveItem: Item | null;
  targetScope: string;
  isLoading: boolean;
  effectiveCanEdit: boolean;
  isItemInTrash: boolean;
  attachmentCount: number;
  noteCount: number;
  tagsList: string[];
  itemCollectionIds: string[];
  handleUpdateItem: (
    payload: Partial<Item>,
    options?: { silent?: boolean; skipHistory?: boolean },
  ) => void;
}

export function useInspectorItemResolver({
  propItem,
  spaceId,
  canEdit = true,
  needsFullDetail = false,
}: UseInspectorItemResolverParams = {}): UseInspectorItemResolverResult {
  const activeItemId = useLibraryUIStore((s) => s.activeItemId);
  const targetScope = spaceId || 'user';
  const incomingItem = propItem || null;

  const targetItemId = incomingItem?.id || activeItemId || undefined;
  const { queryClient, resolveCachedItem } = useLibraryCacheSynchronizer(targetScope);
  const cachedListItem = useMemo(
    () => resolveCachedItem(targetItemId, targetScope),
    [resolveCachedItem, targetItemId, targetScope],
  );

  const hasCachedCoreMetadata = Boolean(
    cachedListItem &&
      cachedListItem.title !== undefined &&
      Array.isArray(cachedListItem.contributors) &&
      cachedListItem.abstractNote !== undefined &&
      cachedListItem.extraFields !== undefined,
  );
  const shouldFetchFullDetail = Boolean(
    !incomingItem && targetItemId && (needsFullDetail || !hasCachedCoreMetadata),
  );

  // Settle on the selected row before fetching full detail so rapid row
  // switching does not fire a request (and re-render burst) per click.
  const [settledItemId, setSettledItemId] = useState<string | undefined>(targetItemId);
  useEffect(() => {
    const timer = setTimeout(() => setSettledItemId(targetItemId), 200);
    return () => clearTimeout(timer);
  }, [targetItemId]);
  const detailReady = settledItemId === targetItemId || !cachedListItem;

  const { data: queriedItem, isLoading } = useLibraryItemDetailQuery(
    targetScope,
    targetItemId,
    { enabled: shouldFetchFullDetail && detailReady },
  );

  const [lastKnownActiveItem, setLastKnownActiveItem] = useState<Item | null>(null);
  const fresherQueriedOrCached =
    queriedItem && (!targetItemId || queriedItem.id === targetItemId)
      ? queriedItem
      : cachedListItem && (!targetItemId || cachedListItem.id === targetItemId)
        ? cachedListItem
        : null;

  const candidateActiveItem = !activeItemId
    ? null
    : queriedItem && queriedItem.id === activeItemId
      ? queriedItem
      : cachedListItem && cachedListItem.id === activeItemId
        ? cachedListItem
        : !isLoading && !queriedItem && !cachedListItem
          ? null
          : lastKnownActiveItem && lastKnownActiveItem.id === activeItemId
            ? lastKnownActiveItem
            : null;

  if (candidateActiveItem !== lastKnownActiveItem) {
    setLastKnownActiveItem(candidateActiveItem);
  }

  const effectiveItem =
    incomingItem &&
    fresherQueriedOrCached &&
    fresherQueriedOrCached.id === incomingItem.id &&
    (fresherQueriedOrCached.version ?? 0) >= (incomingItem.version ?? 0)
      ? fresherQueriedOrCached
      : incomingItem ||
        fresherQueriedOrCached ||
        (activeItemId && lastKnownActiveItem?.id === activeItemId ? lastKnownActiveItem : null);

  const isItemInTrash = Boolean(effectiveItem?.deletedAt);
  const effectiveCanEdit = canEdit && !isItemInTrash;

  // Smart Hover/Selection Prefetch (Zero-Wait First Open):
  // When user clicks a row in the Library Table to inspect its metadata, wait 250ms
  // (to ignore rapid keyboard arrow scrolling) then prefetch Reader Bootstrap metadata
  // and warm Tier-1 RAM from Tier-4 OPFS if the PDF was previously cached on disk.
  useEffect(() => {
    if (incomingItem || !effectiveItem?.id || isItemInTrash) return undefined;
    const itemId = effectiveItem.id;
    const timer = setTimeout(() => {
      void prefetchReaderBootstrap(queryClient, targetScope, itemId);
      const candidatePdfUrl = getItemFileUrl(effectiveItem, targetScope);
      if (candidatePdfUrl) {
        const cacheKey = buildPdfBlobCacheKey(candidatePdfUrl, targetScope);
        void documentStorage.has(cacheKey).then((isCachedOnDisk: boolean) => {
          if (isCachedOnDisk) {
            void prefetchReaderDocumentBlob(candidatePdfUrl, { spaceId: targetScope });
          }
        });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
    };
  }, [incomingItem, effectiveItem, isItemInTrash, queryClient, targetScope]);

  const attachmentCount =
    Array.isArray(effectiveItem?.attachments) && effectiveItem.attachments.length > 0
      ? effectiveItem.attachments.length
      : (effectiveItem?.attachmentCount ?? 0);
  const noteCount =
    Array.isArray(effectiveItem?.notes) && effectiveItem.notes.length > 0
      ? effectiveItem.notes.length
      : (effectiveItem?.noteCount ?? effectiveItem?.notesCount ?? 0);

  const tagsList = useMemo(() => normalizeTags(effectiveItem), [effectiveItem]);

  const itemCollectionIds = useMemo(
    () => getAssignedCollectionIds(effectiveItem),
    [effectiveItem],
  );

  const updateMutation = useUpdateLibraryItemMutation(targetScope);
  const latestVersionRef = useRef<Map<string, number>>(new Map());
  const latestItemSnapshotRef = useRef<Map<string, Item>>(new Map());
  const pendingMutationPromiseRef = useRef<Map<string, Promise<unknown>>>(new Map());

  useEffect(() => {
    if (!effectiveItem?.id) return;
    const snapMap = latestItemSnapshotRef.current;
    const verMap = latestVersionRef.current;
    if (
      !pendingMutationPromiseRef.current.has(effectiveItem.id) ||
      !snapMap.has(effectiveItem.id)
    ) {
      if (snapMap.size >= 32 && !snapMap.has(effectiveItem.id)) {
        const oldestKey = snapMap.keys().next().value;
        if (oldestKey !== undefined && !pendingMutationPromiseRef.current.has(oldestKey)) {
          snapMap.delete(oldestKey);
          verMap.delete(oldestKey);
        }
      }
      snapMap.set(effectiveItem.id, effectiveItem);
    }
    if (typeof effectiveItem.version === 'number') {
      const tracked = verMap.get(effectiveItem.id);
      if (tracked === undefined || effectiveItem.version > tracked) {
        verMap.set(effectiveItem.id, effectiveItem.version);
      }
    }
  }, [effectiveItem]);

  const enqueueItemPatch = useCallback(
    (
      itemIdToPatch: string,
      patch: Partial<Item>,
      fallbackVersion?: number,
      isSilent = false,
      onPatchPrepared?: (prePatchSnapshot: Item | undefined) => void,
    ): Promise<unknown> => {
      const prevPromise = pendingMutationPromiseRef.current.get(itemIdToPatch) ?? Promise.resolve();
      const nextPromise = prevPromise
        .catch(() => undefined)
        .then(async () => {
          const prePatchSnapshot = latestItemSnapshotRef.current.get(itemIdToPatch);
          onPatchPrepared?.(prePatchSnapshot);
          if (prePatchSnapshot) {
            latestItemSnapshotRef.current.set(
              itemIdToPatch,
              mergeCachedItemWithPatch(prePatchSnapshot, patch),
            );
          }

          const trackedVersion = latestVersionRef.current.get(itemIdToPatch);
          const expectedVersion =
            typeof trackedVersion === 'number' && typeof fallbackVersion === 'number'
              ? Math.max(trackedVersion, fallbackVersion)
              : typeof trackedVersion === 'number'
                ? trackedVersion
                : typeof fallbackVersion === 'number'
                  ? fallbackVersion
                  : undefined;

          try {
            const res = await updateMutation.mutateAsync({
              itemId: itemIdToPatch,
              data: patch,
              expectedVersion,
              silent: isSilent,
            });

            const returnedItem =
              res && typeof res === 'object' && 'item' in res && res.item
                ? (res.item as Partial<Item>)
                : (res as Partial<Item> | undefined);

            if (typeof returnedItem?.version === 'number') {
              latestVersionRef.current.set(itemIdToPatch, returnedItem.version);
            } else if (typeof expectedVersion === 'number') {
              latestVersionRef.current.set(itemIdToPatch, expectedVersion + 1);
            }
            if (returnedItem && typeof returnedItem === 'object') {
              const snap = latestItemSnapshotRef.current.get(itemIdToPatch);
              if (snap) {
                latestItemSnapshotRef.current.set(
                  itemIdToPatch,
                  mergeCachedItemWithPatch(snap, returnedItem),
                );
              }
            }
            return res;
          } catch (err) {
            if (prePatchSnapshot) {
              latestItemSnapshotRef.current.set(itemIdToPatch, prePatchSnapshot);
            } else {
              latestItemSnapshotRef.current.delete(itemIdToPatch);
            }
            latestVersionRef.current.delete(itemIdToPatch);
            throw err;
          }
        })
        .finally(() => {
          if (pendingMutationPromiseRef.current.get(itemIdToPatch) === nextPromise) {
            pendingMutationPromiseRef.current.delete(itemIdToPatch);
          }
        });

      pendingMutationPromiseRef.current.set(itemIdToPatch, nextPromise);
      return nextPromise;
    },
    [updateMutation],
  );

  const handleUpdateItem = useCallback(
    (
      payload: Partial<Item>,
      options?: { silent?: boolean; skipHistory?: boolean },
    ): Promise<unknown> => {
      if (!effectiveItem || !effectiveCanEdit) return Promise.resolve();
      const itemId = effectiveItem.id;
      const fallbackVersion = payload.version ?? effectiveItem.version;
      const isSilent =
        options?.silent !== undefined ? options.silent : payload.silent;
      const skipHistory = Boolean(options?.skipHistory);

      if (!latestItemSnapshotRef.current.has(itemId)) {
        latestItemSnapshotRef.current.set(itemId, effectiveItem);
      }
      if (
        typeof effectiveItem.version === 'number' &&
        !latestVersionRef.current.has(itemId)
      ) {
        latestVersionRef.current.set(itemId, effectiveItem.version);
      }

      let preparedInversePatch = buildInverseMetadataPatch(
        latestItemSnapshotRef.current.get(itemId) ?? effectiveItem,
        payload,
      );
      let preparedTitle = (
        latestItemSnapshotRef.current.get(itemId) ?? effectiveItem
      ).title;

      return enqueueItemPatch(
        itemId,
        payload,
        fallbackVersion,
        isSilent,
        (prePatchSnapshot) => {
          const baseSnapshot = prePatchSnapshot ?? effectiveItem;
          preparedInversePatch = buildInverseMetadataPatch(baseSnapshot, payload);
          preparedTitle = baseSnapshot.title;
        },
      )
        .then((res) => {
          if (!skipHistory) {
            const command = createUpdateItemMetadataCommand({
              itemId,
              description: preparedTitle
                ? `Updated "${preparedTitle}"`
                : 'Updated item metadata',
              forwardPatch: payload,
              inversePatch: preparedInversePatch,
              applyPatch: (targetId, patch) =>
                enqueueItemPatch(targetId, patch, undefined, true),
            });
            useLibraryCommandStore
              .getState()
              .pushExecutedCommand(command, { silentToast: true });
          }
          return res;
        })
        .catch((err) => {
          if (options?.skipHistory) {
            throw err;
          }
          return undefined;
        });
    },
    [effectiveItem, effectiveCanEdit, enqueueItemPatch],
  );

  return {
    effectiveItem,
    targetScope,
    isLoading,
    isItemInTrash,
    effectiveCanEdit,
    attachmentCount,
    noteCount,
    tagsList,
    itemCollectionIds,
    handleUpdateItem,
  };
}

/**
 * Shared coordinator hook for item collection assignment state & undoable toggle/remove.
 */
export function useItemCollectionsManager(
  item: Item,
  effectiveSpaceId: string,
  canEdit: boolean,
  externalCollections?: Collection[],
  externalCreateCollection?: (
    data: CreateCollectionDto & { spaceId?: string },
  ) => Promise<unknown>,
  onUpdateItem?: (
    payload: Partial<Item>,
    options?: { silent?: boolean; skipHistory?: boolean },
  ) => Promise<unknown> | void,
) {
  const updateItemMutation = useUpdateLibraryItemMutation(effectiveSpaceId);
  const updateItem = useCallback(
    (
      itemId: string,
      data: Partial<Item>,
      options?: { expectedVersion?: number; silent?: boolean },
    ) => {
      if (onUpdateItem && itemId === item.id) {
        return Promise.resolve(
          onUpdateItem(data, {
            silent: options?.silent ?? true,
            skipHistory: true,
          }),
        );
      }
      return updateItemMutation.mutateAsync({
        itemId,
        data,
        expectedVersion: options?.expectedVersion,
        silent: options?.silent ?? true,
      });
    },
    [onUpdateItem, item.id, updateItemMutation],
  );
  const {
    collections: queriedCollections,
    createCollection: queriedCreateCollection,
  } = useCollections({
    spaceId: effectiveSpaceId,
    enabled: externalCollections === undefined,
  });
  const collections = externalCollections ?? queriedCollections;
  const createCollection =
    externalCreateCollection ?? queriedCreateCollection;
  const pushExecutedCommand = useLibraryCommandStore((s) => s.pushExecutedCommand);
  const undoCommand = useLibraryCommandStore((s) => s.undo);

  const colMap = useMemo(() => {
    const map = new Map<string, Collection>();
    collections.forEach((c: Collection) => map.set(c.id, c));
    (item.collections || []).forEach((c) => {
      if (c?.id && !map.has(c.id)) {
        map.set(c.id, {
          id: c.id,
          name: c.name || 'Collection',
          color: c.color,
          icon: c.icon,
          parentId: 'parentId' in c && typeof c.parentId === 'string' ? c.parentId : null,
        });
      }
    });
    return map;
  }, [collections, item.collections]);

  const collectionSearchIndex = useMemo(() => {
    const pathMemo = new Map<string, string>();
    const index = new Map<
      string,
      { path: string; lowerPath: string; lowerName: string }
    >();
    colMap.forEach((col, id) => {
      const path = getCollectionAncestorPath(id, colMap, pathMemo);
      index.set(id, {
        path,
        lowerPath: path.toLowerCase(),
        lowerName: (col.name || '').toLowerCase(),
      });
    });
    return index;
  }, [colMap]);

  const assignedCollectionIdsSet = useMemo(
    () => new Set<string>(getAssignedCollectionIds(item)),
    [item],
  );

  const handleToggleCollection = useCallback(
    async (targetColId: string) => {
      if (!item.id || !canEdit) return;
      const isAssigned = assignedCollectionIdsSet.has(targetColId);
      const prevIds = Array.from(assignedCollectionIdsSet);
      const remainingIds = isAssigned
        ? prevIds.filter((id) => id !== targetColId)
        : [...prevIds, targetColId];

      const targetItemId = item.id;
      const targetCol = colMap.get(targetColId);
      const colName = targetCol?.name || 'Collection';
      const commandDescription = isAssigned
        ? `Removed from "${colName}"`
        : `Added to "${colName}"`;

      const command = createUpdateItemMetadataCommand({
        itemId: targetItemId,
        description: commandDescription,
        forwardPatch: { collectionIds: remainingIds },
        inversePatch: { collectionIds: prevIds },
        applyPatch: (id, patch) => updateItem(id, patch, { silent: true }),
      });

      try {
        await updateItem(
          targetItemId,
          {
            collectionIds: remainingIds,
          },
          { expectedVersion: item.version },
        );

        pushExecutedCommand(command, { silentToast: true });

        const undoAction = {
          label: 'Undo',
          onClick: () => {
            void undoCommand(command.id);
          },
        };

        if (isAssigned) {
          const remainingCount = remainingIds.length;
          const description =
            remainingCount === 0
              ? 'Item is now in Unfiled Items (remains safely in your library).'
              : `Item remains in ${remainingCount} other ${remainingCount === 1 ? 'collection' : 'collections'}.`;

          toast.success(`Removed from "${colName}"`, {
            description,
            id: 'col-assign',
            duration: 3000,
            action: undoAction,
          });
        } else {
          toast.success(`Added to "${colName}"`, {
            id: 'col-assign',
            action: undoAction,
          });
        }
      } catch (err: unknown) {
        toast.error(`Failed to update "${colName}"`, {
          description: err instanceof Error ? err.message : 'Please try again.',
          id: 'col-assign',
        });
      }
    },
    [
      item.id,
      item.version,
      assignedCollectionIdsSet,
      canEdit,
      updateItem,
      colMap,
      pushExecutedCommand,
      undoCommand,
    ],
  );

  return {
    collections,
    colMap,
    collectionSearchIndex,
    assignedCollectionIdsSet,
    updateItem,
    createCollection,
    handleToggleCollection,
    pushExecutedCommand,
  };
}

export type ItemCollectionsManagerState = ReturnType<typeof useItemCollectionsManager>;
