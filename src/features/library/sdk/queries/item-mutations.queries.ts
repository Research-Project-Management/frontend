'use client';

import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { sdkNotify as toast } from '@/features/library/sdk/ports';
import { ItemsService } from '../clients/items.client';
import { StateService } from '../clients/search-state.client';
import { getMappedItemMeta, hasExplicitUserStateInPayload, preserveMappedItemFlags, setMappedItemMeta } from '@/features/library/domain/metadata/mapper';
import type { Item, CreateItemDto, UpdateItemDto } from '@/features/library/types/core.types';
import { itemKeys, libraryKeys, invalidateCollections, normalizeSpaceId } from '@/features/library/sdk/query-keys';
import { mergeCachedItemWithPatch, preserveCachedUserReadingState, patchItemAcrossScopeCaches, resolveCachedItemFromScope, chunkUniqueIds, invalidateLibraryCatalogDependencies, isMetadataOnlyPatch } from './cache-patcher.queries';
import { isItemStarred } from '@/features/library/domain/system-views.policy';
import { isVersionConflictError } from './conflict.utils';

export function resolveCachedItemVersion(
  queryClient: QueryClient,
  effectiveSpaceId: string,
  itemId: string,
  explicitVersion?: number,
  dtoVersion?: number,
): number | undefined {
  if (typeof explicitVersion === 'number') return explicitVersion;
  if (typeof dtoVersion === 'number') return dtoVersion;

  const cached = resolveCachedItemFromScope(queryClient, effectiveSpaceId, itemId);
  return typeof cached?.version === 'number' ? cached.version : undefined;
}

function buildServerSuccessCachePatch(
  serverItem: Partial<Item> | undefined,
  rawData: Partial<UpdateItemDto>,
  existingCached: Item | null | undefined,
): Partial<Item> {
  const patchData: Partial<Item> = {
    ...rawData,
    ...(serverItem && typeof serverItem === 'object' ? serverItem : {}),
  };

  if (serverItem && typeof serverItem === 'object') {
    preserveMappedItemFlags(serverItem, patchData);
    const serverMeta = getMappedItemMeta(serverItem);
    setMappedItemMeta(patchData, {
      isFullBackendItem: serverMeta?.isFullBackendItem ?? true,
      hasExplicitUserState: Boolean(serverMeta?.hasExplicitUserState),
    });
  }

  const serverHasExplicitState = hasExplicitUserStateInPayload(
    serverItem as Record<string, unknown> | undefined,
  );
  const inputHasExplicitState = hasExplicitUserStateInPayload(
    rawData as Record<string, unknown>,
  );

  if (existingCached && !serverHasExplicitState && !inputHasExplicitState) {
    preserveCachedUserReadingState(
      patchData as Record<string, unknown>,
      existingCached,
      serverItem,
    );
    setMappedItemMeta(patchData, { hasExplicitUserState: false });
  }

  return patchData;
}

export function useUpdateLibraryItemMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  const mutationKey = ['update-item', effectiveSpaceId];

  return useMutation({
    mutationKey,
    mutationFn: async ({
      itemId,
      data,
      expectedVersion,
    }: {
      itemId: string;
      data: UpdateItemDto;
      expectedVersion?: number;
      silent?: boolean;
    }) => {
      const { silent: _silent, ...updateData } = data;
      const cached = resolveCachedItemFromScope(queryClient, effectiveSpaceId, itemId);
      const cachedVersion = cached?.version;
      const resolvedVersion =
        expectedVersion ??
        updateData.version ??
        (typeof cachedVersion === 'number'
          ? cachedVersion
          : resolveCachedItemVersion(queryClient, effectiveSpaceId, itemId));
      return ItemsService.update(effectiveSpaceId, itemId, updateData, resolvedVersion);
    },
    onMutate: async ({ itemId, data }) => {
      if (!itemId) return undefined;
      await Promise.all([
        queryClient.cancelQueries({ queryKey: itemKeys.all(effectiveSpaceId) }),
        queryClient.cancelQueries({ queryKey: itemKeys.byId(effectiveSpaceId, itemId) }),
      ]);

      const previousDetail = queryClient.getQueryData(
        itemKeys.byId(effectiveSpaceId, itemId),
      );
      const previousItemSnapshot = resolveCachedItemFromScope(
        queryClient,
        effectiveSpaceId,
        itemId,
      );

      const { silent: _silent, ...optimisticPatch } = data;
      patchItemAcrossScopeCaches(
        queryClient,
        effectiveSpaceId,
        itemId,
        (old) => {
          const merged = mergeCachedItemWithPatch(old, optimisticPatch as Partial<Item>);
          merged.version = old.version;
          return merged;
        },
        {
          membershipPatch: optimisticPatch,
          forceSkipMembershipInvalidation: true,
          baseItem: previousItemSnapshot,
        },
      );

      return { previousDetail, previousItemSnapshot };
    },
    onSuccess: (updatedItem, variables) => {
      const targetId = variables.itemId;
      const { silent: _silent, ...rawData } = variables.data || {};
      const serverItem =
        updatedItem && typeof updatedItem === 'object' && 'item' in updatedItem && updatedItem.item
          ? (updatedItem.item as Partial<Item>)
          : (updatedItem as Partial<Item> | undefined);

      if (targetId) {
        const existingCached = resolveCachedItemFromScope(
          queryClient,
          effectiveSpaceId,
          targetId,
        );
        const patchData = buildServerSuccessCachePatch(
          serverItem,
          rawData,
          existingCached,
        );
        patchItemAcrossScopeCaches(queryClient, effectiveSpaceId, targetId, patchData, {
          membershipPatch: rawData,
          baseItem: existingCached,
        });
      }

      const isLastInFlightMutation = queryClient.isMutating({ mutationKey }) <= 1;
      if (rawData.tags !== undefined && isLastInFlightMutation) {
        queryClient.invalidateQueries({ queryKey: libraryKeys.tags(effectiveSpaceId) });
      }
      if (
        (rawData.collectionIds !== undefined ||
          (rawData as Record<string, unknown>).collectionId !== undefined) &&
        isLastInFlightMutation
      ) {
        invalidateCollections(queryClient, effectiveSpaceId);
      }

      const isMetadataOnly = isMetadataOnlyPatch(rawData);
      const isSilent =
        variables.silent !== undefined
          ? Boolean(variables.silent)
          : variables.data?.silent !== undefined
            ? Boolean(variables.data.silent)
            : isMetadataOnly;

      if (!isSilent) {
        toast.success('Item updated', { id: 'item-update' });
      }
    },
    onError: (err: Error, variables, context) => {
      const targetId = variables?.itemId;
      if (targetId) {
        if (context?.previousDetail !== undefined) {
          queryClient.setQueryData(
            itemKeys.byId(effectiveSpaceId, targetId),
            context.previousDetail,
          );
        } else {
          queryClient.removeQueries({
            queryKey: itemKeys.byId(effectiveSpaceId, targetId),
            exact: true,
          });
        }
      }
      if (targetId && context?.previousItemSnapshot) {
        patchItemAcrossScopeCaches(
          queryClient,
          effectiveSpaceId,
          targetId,
          context.previousItemSnapshot,
        );
      }
      if (!variables?.silent && !variables?.data?.silent) {
        if (isVersionConflictError(err)) {
          toast.error('Item modified elsewhere — synced latest version', {
            description: 'Your edit conflicted with a newer version. Please review and try again.',
            id: 'item-update',
          });
        } else {
          toast.error('Failed to update item', {
            description: err.message || 'Please try again.',
            id: 'item-update',
          });
        }
      }
    },
    onSettled: (data, _error, variables) => {
      const targetId = variables?.itemId;
      // Only refetch byId on error or when the server did not return the updated item;
      // otherwise onSuccess already patched the authoritative item & version in-place.
      const hasAuthoritativeItem =
        !_error && Boolean(data && typeof data === 'object' && ('id' in data || 'item' in data));
      if (targetId && !hasAuthoritativeItem) {
        queryClient.invalidateQueries({
          queryKey: itemKeys.byId(effectiveSpaceId, targetId),
          refetchType: 'active',
        });
      }
      const { silent: _silent, ...rawData } = variables?.data || {};
      const shouldInvalidateListsAndCounts =
        Boolean(_error) || !isMetadataOnlyPatch(rawData);
      if (shouldInvalidateListsAndCounts && queryClient.isMutating({ mutationKey }) <= 1) {
        queryClient.invalidateQueries({
          queryKey: itemKeys.all(effectiveSpaceId),
        });
        queryClient.invalidateQueries({
          queryKey: itemKeys.counts(effectiveSpaceId),
        });
      }
    },
  });
}

export function useToggleStarItemMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  const mutationKey = ['toggle-star-item', effectiveSpaceId];

  return useMutation({
    mutationKey,
    mutationFn: async ({ id, isStarred }: { id: string; isStarred: boolean }) => {
      return StateService.updateState(effectiveSpaceId, id, { isStarred });
    },
    onMutate: async ({ id, isStarred }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: itemKeys.all(effectiveSpaceId) }),
        queryClient.cancelQueries({ queryKey: itemKeys.byId(effectiveSpaceId, id) }),
        queryClient.cancelQueries({ queryKey: itemKeys.state(effectiveSpaceId, id) }),
      ]);

      const previousItem = queryClient.getQueryData(
        itemKeys.byId(effectiveSpaceId, id),
      );
      const previousState = queryClient.getQueryData(
        itemKeys.state(effectiveSpaceId, id),
      );
      const cachedItem = resolveCachedItemFromScope(queryClient, effectiveSpaceId, id);
      const previousIsStarred = cachedItem?.isStarred ?? !isStarred;

      patchItemAcrossScopeCaches(
        queryClient,
        effectiveSpaceId,
        id,
        { isStarred },
        { forceSkipMembershipInvalidation: true, skipBroadcast: true },
      );

      queryClient.setQueryData(
        itemKeys.state(effectiveSpaceId, id),
        (old: unknown) => {
          const s = old as Record<string, unknown> | undefined;
          if (!s) return { isStarred };
          return { ...s, isStarred };
        },
      );

      return { previousIsStarred, previousItem, previousState };
    },
    onError: (err: Error, variables, context) => {
      const rollbackStarred = context?.previousIsStarred ?? !variables.isStarred;
      patchItemAcrossScopeCaches(queryClient, effectiveSpaceId, variables.id, {
        isStarred: rollbackStarred,
      });
      if (context?.previousState !== undefined) {
        queryClient.setQueryData(
          itemKeys.state(effectiveSpaceId, variables.id),
          context.previousState,
        );
      }
      toast.error('Action failed', {
        description: err?.message || 'Please try again.',
        id: 'item-star-toggle',
      });
    },
    onSuccess: (updated, variables) => {
      const serverStarred =
        updated &&
        typeof updated === 'object' &&
        'isStarred' in updated &&
        typeof (updated as { isStarred?: unknown }).isStarred === 'boolean'
          ? (updated as { isStarred: boolean }).isStarred
          : variables.isStarred;
      patchItemAcrossScopeCaches(queryClient, effectiveSpaceId, variables.id, {
        isStarred: serverStarred,
      });
      toast.success(
        serverStarred ? 'Added to Starred' : 'Removed from Starred',
        {
          id: 'item-star-toggle',
        },
      );
    },
    onSettled: (_data, _error, variables) => {
      if (variables?.id) {
        queryClient.invalidateQueries({
          queryKey: itemKeys.byId(effectiveSpaceId, variables.id),
        });
        queryClient.invalidateQueries({
          queryKey: itemKeys.state(effectiveSpaceId, variables.id),
        });
      }
      queryClient.invalidateQueries({
        queryKey: itemKeys.all(effectiveSpaceId),
        refetchType: 'active',
      });
      queryClient.invalidateQueries({ queryKey: itemKeys.counts(effectiveSpaceId) });
    },
  });
}

export function useImportFromUserMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: async (
      input: string[] | { projectId?: string; spaceId?: string; itemIds: string[] },
    ): Promise<{ success: boolean; importedCount: number }> => {
      const rawIds = Array.isArray(input) ? input : input.itemIds;
      const targetProject = Array.isArray(input)
        ? effectiveSpaceId
        : normalizeSpaceId(input.projectId || input.spaceId || effectiveSpaceId);
      const chunks = chunkUniqueIds(rawIds, 100);
      if (chunks.length === 0) return { success: true, importedCount: 0 };
      const results = await Promise.all(
        chunks.map((chunk) => ItemsService.importFromUser(targetProject, chunk)),
      );
      const totalImported = results.reduce(
        (sum, res, idx) => sum + (res?.importedCount ?? chunks[idx].length),
        0,
      );
      return { success: true, importedCount: totalImported };
    },
    onSettled: (_res, _err, input) => {
      const targetProject = Array.isArray(input)
        ? effectiveSpaceId
        : normalizeSpaceId(input.projectId || input.spaceId || effectiveSpaceId);
      queryClient.invalidateQueries({ queryKey: itemKeys.all(targetProject) });
      queryClient.invalidateQueries({ queryKey: itemKeys.counts(targetProject) });
      invalidateCollections(queryClient, targetProject);
    },
  });
}

type CreateLibraryItemMutationInput =
  | (Partial<Item> & Partial<CreateItemDto> & { collectionId?: string; silent?: boolean })
  | {
      collectionId?: string;
      silent?: boolean;
      data: (Partial<Item> & Partial<CreateItemDto> & { silent?: boolean }) | Record<string, unknown>;
    };

export function useCreateLibraryItemMutation(
  spaceId?: string,
  defaultCollectionId?: string,
) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: (input: CreateLibraryItemMutationInput) => {
      const hasNestedData =
        input &&
        typeof input === 'object' &&
        'data' in input &&
        input.data &&
        typeof input.data === 'object';
      const collectionId =
        (input as { collectionId?: string })?.collectionId ||
        defaultCollectionId ||
        '';
      const rawPayload = hasNestedData
        ? (input as { data: Record<string, unknown> }).data
        : (input as Record<string, unknown>);
      const { silent: _silent, collectionId: _cid, ...payload } = rawPayload;
      return ItemsService.create(effectiveSpaceId, collectionId, payload as CreateItemDto);
    },
    onSuccess: (newItem, variables) => {
      const targetCollection =
        newItem?.collectionIds?.[0] ||
        (variables as { collectionId?: string })?.collectionId ||
        defaultCollectionId;
      if (targetCollection) {
        queryClient.invalidateQueries({
          queryKey: itemKeys.byCollection(effectiveSpaceId, targetCollection),
        });
      }
      invalidateLibraryCatalogDependencies(queryClient, effectiveSpaceId, {
        itemsList: true,
        tags: true,
        collections: true,
        counts: true,
      });
      const isSilent = Boolean(
        (variables as { silent?: boolean })?.silent ||
          ((variables as { data?: { silent?: boolean } })?.data?.silent),
      );
      if (!isSilent) {
        toast.success('Document added', {
          description: 'Added to your library.',
          id: 'library-item-create',
        });
      }
    },
    onError: (error: Error | { message?: string }, variables) => {
      const isSilent = Boolean(
        (variables as { silent?: boolean })?.silent ||
          ((variables as { data?: { silent?: boolean } })?.data?.silent),
      );
      if (!isSilent) {
        toast.error('Failed to add document', {
          description: error?.message || 'Please check your inputs and try again.',
          id: 'library-item-create',
        });
      }
    },
  });
}

export function useReResolveItemMetadataMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: ({
      itemId,
      attachOaPdf = true,
      forceRefresh = false,
    }: {
      itemId: string;
      attachOaPdf?: boolean;
      forceRefresh?: boolean;
    }) => ItemsService.reResolve(effectiveSpaceId, itemId, { attachOaPdf, forceRefresh }),
    onSuccess: (res, variables) => {
      if (res?.item?.id) {
        patchItemAcrossScopeCaches(
          queryClient,
          effectiveSpaceId,
          variables.itemId,
          res.item,
        );
      }
      invalidateLibraryCatalogDependencies(queryClient, effectiveSpaceId, {
        itemId: variables.itemId,
        itemsList: true,
        counts: true,
      });
      if (res?.success === false) {
        toast.warning('Could not resolve metadata from academic mirrors', {
          description:
            res.message ||
            'No matching authoritative record was found for this item.',
          id: 'item-re-resolve',
        });
        return;
      }
      const updatedCount = Array.isArray(res?.updatedFields)
        ? res.updatedFields.length
        : 0;
      if (res?.oaPdfAttached) {
        toast.success('Metadata refreshed & Open Access PDF attached', {
          description:
            updatedCount > 0
              ? `Updated ${updatedCount} field${updatedCount === 1 ? '' : 's'} and linked Open Access PDF.`
              : 'Open Access PDF was discovered and attached to this item.',
          id: 'item-re-resolve',
        });
      } else if (updatedCount === 0 && res?.message) {
        toast.info('Metadata is already up to date', {
          description: res.message,
          id: 'item-re-resolve',
        });
      } else {
        toast.success('Metadata refreshed from academic mirrors', {
          ...(updatedCount > 0
            ? {
                description: `Updated ${updatedCount} field${updatedCount === 1 ? '' : 's'}.`,
              }
            : {}),
          id: 'item-re-resolve',
        });
      }
    },
    onError: (err: Error) => {
      toast.error('Could not re-resolve metadata', {
        description: err.message || 'Make sure the item has a DOI, PMID, or arXiv ID.',
        id: 'item-re-resolve',
      });
    },
  });
}

export function useSetMyPublicationMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: ({
      itemId,
      isMyPublication,
      options,
    }: {
      itemId: string;
      isMyPublication: boolean;
      options?: {
        contributorId?: string | null;
        isPublic?: boolean;
        openAccessLicense?: string | null;
        includeAttachments?: boolean;
        includeNotes?: boolean;
        authorshipConfirmed?: boolean;
      };
    }) => ItemsService.setMyPublication(effectiveSpaceId, itemId, isMyPublication, options),
    onSuccess: (_updated, variables) => {
      patchItemAcrossScopeCaches(queryClient, effectiveSpaceId, variables.itemId, {
        isMyPublication: variables.isMyPublication,
      });
      invalidateLibraryCatalogDependencies(queryClient, effectiveSpaceId, {
        itemId: variables.itemId,
        itemsList: true,
        counts: true,
      });
      toast.success(
        variables.isMyPublication
          ? 'Added to My Publications'
          : 'Removed from My Publications',
        { id: 'item-my-publication' },
      );
    },
    onError: (err: Error) => {
      toast.error('Failed to update My Publications status', {
        description: err.message || 'Please try again.',
        id: 'item-my-publication',
      });
    },
  });
}

export { isItemStarred };
