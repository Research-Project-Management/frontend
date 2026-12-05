'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { sdkNotify as toast, notifyDraftCacheCleared } from '@/features/library/sdk/ports';
import { CurationService, RetractionService } from '@/features/library/subsystems/curation/sdk/curation.client';
import type { FlagRetractionInput } from '@/features/library/types/core.types';
import {
  itemKeys,
  curationKeys,
  retractionKeys,
  normalizeSpaceId,
} from '@/features/library/sdk/query-keys';
import {
  invalidateLibraryCatalogDependencies,
  patchItemAcrossScopeCaches,
  removeItemsFromScopeCaches,
  getCachedItemsMapFromScope,
} from '@/features/library/sdk/queries/cache-patcher.queries';

export { curationKeys, retractionKeys };

export function useDuplicateGroups(
  spaceId?: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: curationKeys.duplicates(spaceId),
    queryFn: ({ client }) =>
      CurationService.getDuplicates(spaceId, {
        cachedItemsById: getCachedItemsMapFromScope(client, spaceId),
      }),
    enabled: options?.enabled ?? true,
    gcTime: 3 * 60 * 1000,
  });
}

export function useMergeDuplicates(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveScope = normalizeSpaceId(spaceId);

  return useMutation({
    mutationFn: ({
      primaryItemId,
      duplicateItemIds,
      overrides,
    }: {
      primaryItemId: string;
      duplicateItemIds: string[];
      overrides?: Record<string, unknown>;
    }) => {
      return CurationService.mergeDuplicates(
        effectiveScope,
        primaryItemId,
        duplicateItemIds,
        overrides,
      );
    },
    onSuccess: (
      data: Awaited<ReturnType<typeof CurationService.mergeDuplicates>>,
      variables,
    ) => {
      if (data?.primaryItem) {
        patchItemAcrossScopeCaches(
          queryClient,
          effectiveScope,
          variables.primaryItemId,
          data.primaryItem as Record<string, unknown>,
        );
      }
      const deletedIds =
        Array.isArray(data?.softDeletedItemIds) && data.softDeletedItemIds.length > 0
          ? data.softDeletedItemIds
          : variables.duplicateItemIds;
      removeItemsFromScopeCaches(queryClient, effectiveScope, deletedIds);
      notifyDraftCacheCleared(variables.primaryItemId);
      void invalidateLibraryCatalogDependencies(queryClient, effectiveScope, {
        itemId: variables.primaryItemId,
        itemsList: true,
        counts: true,
        tags: true,
        collections: true,
        smartCollections: true,
      });
      void queryClient.invalidateQueries({ queryKey: itemKeys.trash(effectiveScope) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.duplicates(effectiveScope) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.integrity(effectiveScope) });
      const count = data.mergedCount ?? 1;
      toast.success('Duplicates merged', {
        description: `Consolidated ${count} duplicate record(s) into master. Notes and citations preserved.`,
        id: 'library-merge',
      });
    },
    onError: (error: Error) => {
      toast.error('Merge failed', {
        description: error.message || 'Unable to consolidate duplicate records.',
        id: 'library-merge',
      });
    },
  });
}

export function useBatchMergeDuplicates(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveScope = normalizeSpaceId(spaceId);
  return useMutation({
    mutationFn: (
      merges: Array<{
        primaryItemId: string;
        duplicateItemIds: string[];
        fieldSelections?: Record<string, string>;
      }>,
    ) => CurationService.mergeDuplicatesBatch(effectiveScope, merges),
    onSuccess: (data, variables) => {
      const allDeletedIds = new Set<string>();
      (data?.results ?? []).forEach((res) => {
        if (res.primaryItem) {
          patchItemAcrossScopeCaches(
            queryClient,
            effectiveScope,
            res.primaryItem.id,
            res.primaryItem as Record<string, unknown>,
          );
        }
        (res.softDeletedItemIds ?? []).forEach((id) => allDeletedIds.add(id));
      });
      if (allDeletedIds.size === 0) {
        variables.forEach((m) => m.duplicateItemIds.forEach((id) => allDeletedIds.add(id)));
      }
      if (allDeletedIds.size > 0) {
        removeItemsFromScopeCaches(queryClient, effectiveScope, Array.from(allDeletedIds));
      }
      void invalidateLibraryCatalogDependencies(queryClient, effectiveScope, {
        itemsList: true,
        counts: true,
        tags: true,
        collections: true,
        smartCollections: true,
      });
      void queryClient.invalidateQueries({ queryKey: itemKeys.trash(effectiveScope) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.duplicates(effectiveScope) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.integrity(effectiveScope) });
      const groupsCount = data?.mergedGroups ?? variables.length;
      const failedCount = data?.failedGroups?.length ?? 0;
      if (failedCount > 0 && groupsCount > 0) {
        toast.warning('Partial duplicate merge completed', {
          description: `Consolidated ${groupsCount} group(s), ${failedCount} group(s) could not be merged.`,
          id: 'library-merge',
        });
      } else if (failedCount > 0 && groupsCount === 0) {
        toast.error('Batch merge failed', {
          description: data?.failedGroups?.[0]?.error || 'Unable to consolidate selected duplicate groups.',
          id: 'library-merge',
        });
      } else {
        toast.success('Duplicate groups merged', {
          description: `Consolidated ${groupsCount} duplicate group(s). Notes and citations preserved.`,
          id: 'library-merge',
        });
      }
    },
  });
}


export function useDismissDuplicatesMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveScope = normalizeSpaceId(spaceId);
  return useMutation({
    mutationFn: (itemIds: string[]) =>
      CurationService.dismissDuplicates(effectiveScope, itemIds),
    onSuccess: (_data, itemIds) => {
      if (Array.isArray(itemIds) && itemIds.length > 0) {
        notifyDraftCacheCleared(itemIds[0]);
      } else {
        notifyDraftCacheCleared();
      }
      queryClient.invalidateQueries({ queryKey: curationKeys.duplicates(effectiveScope) });
      queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveScope) });
    },
  });
}

const invalidateRetraction = (qc: QueryClient, spaceId?: string) => {
  const effectiveScope = normalizeSpaceId(spaceId);
  qc.invalidateQueries({ queryKey: retractionKeys.all(effectiveScope) });
  qc.invalidateQueries({ queryKey: itemKeys.all(effectiveScope) });
  qc.invalidateQueries({ queryKey: itemKeys.counts(effectiveScope) });
};

export function useRetractedItems(spaceId?: string, enabled = true) {
  const effectiveScope = normalizeSpaceId(spaceId);
  return useQuery({
    queryKey: retractionKeys.items(effectiveScope),
    queryFn: () => RetractionService.getRetractedItems(effectiveScope),
    enabled,
    staleTime: 1000 * 60 * 60,
  });
}

export function useRetraction(spaceId?: string, options?: { includeItems?: boolean }) {
  const queryClient = useQueryClient();
  const effectiveScope = normalizeSpaceId(spaceId);
  const statsQuery = useQuery({
    queryKey: retractionKeys.stats(effectiveScope),
    queryFn: () => RetractionService.getStats(effectiveScope),
    enabled: true,
    staleTime: 1000 * 60 * 60,
  });
  const itemsQuery = useRetractedItems(
    effectiveScope,
    (options?.includeItems ?? true) && Boolean(effectiveScope),
  );
  const checkItemMutation = useMutation({
    mutationFn: (itemId: string) => RetractionService.checkItem(effectiveScope, itemId),
    onSuccess: (data) => {
      invalidateRetraction(queryClient, spaceId);
      if (data.status === 'unknown') {
        toast.info('Could not verify this item', {
          description: 'Retraction status needs a DOI or PMID, or the lookup was unavailable. The stored status was not changed.',
          id: 'retraction-check',
        });
      } else if (data.isRetracted) {
        toast.error('Retraction detected', {
          description: `This publication was flagged as ${data.nature || 'retracted'}.`,
          id: 'retraction-check',
        });
      } else {
        toast.success('Retraction check complete', {
          description: 'No retraction notices found for this item.',
          id: 'retraction-check',
        });
      }
    },
    onError: (err: Error) => toast.error('Check failed', { description: err.message, id: 'retraction-check' }),
  });
  const checkLibraryMutation = useMutation({
    mutationFn: (itemIds?: string[]) => RetractionService.checkLibrary(effectiveScope, itemIds),
    onSuccess: (res) => {
      invalidateRetraction(queryClient, spaceId);
      if (res.newlyRetracted > 0) {
        toast.warning(`Scan completed: ${res.newlyRetracted} retracted item(s) found`, {
          description: `Scanned ${res.scanned} publications in this library.`,
          id: 'retraction-scan',
        });
      } else {
        toast.success(`Scan completed: All ${res.scanned} publications clear`, {
          description: 'No new retracted items detected.',
          id: 'retraction-scan',
        });
      }
    },
    onError: (err: Error) => toast.error('Library scan failed', { description: err.message, id: 'retraction-scan' }),
  });
  const flagMutation = useMutation({
    mutationFn: ({ itemId, data }: { itemId: string; data: FlagRetractionInput }) =>
      RetractionService.flagItem(effectiveScope, itemId, data),
    onSuccess: () => {
      invalidateRetraction(queryClient, spaceId);
      toast.warning('Item flagged as retracted', { id: 'retraction-flag' });
    },
    onError: (err: Error) => toast.error('Failed to flag item', { description: err.message, id: 'retraction-flag' }),
  });
  const unflagMutation = useMutation({
    mutationFn: (itemId: string) => RetractionService.unflagItem(effectiveScope, itemId),
    onSuccess: () => {
      invalidateRetraction(queryClient, spaceId);
      toast.success('Retraction flag removed', { id: 'retraction-flag' });
    },
    onError: (err: Error) => toast.error('Failed to remove flag', { description: err.message, id: 'retraction-flag' }),
  });
  const syncLibraryMutation = useMutation({
    mutationFn: (syncOptions?: { maxDays?: number; limit?: number }) =>
      RetractionService.syncLibrary(effectiveScope, syncOptions),
    onSuccess: (res) => {
      invalidateRetraction(queryClient, spaceId);
      if (res.newlyRetracted > 0) {
        toast.warning(`Retraction sync: ${res.newlyRetracted} retracted item(s) found`, {
          description: `Scanned ${res.scanned} publications in this library.`,
          id: 'retraction-sync',
        });
      } else {
        toast.success(`Retraction sync complete: ${res.scanned} publications verified`, {
          id: 'retraction-sync',
        });
      }
    },
    onError: (err: Error) =>
      toast.error('Retraction sync failed', { description: err.message, id: 'retraction-sync' }),
  });
  return {
    stats: statsQuery.data,
    retractedItems: itemsQuery.data || [],
    checkItem: checkItemMutation.mutateAsync,
    checkLibrary: checkLibraryMutation.mutateAsync,
    syncLibrary: syncLibraryMutation.mutateAsync,
    flagItem: flagMutation.mutateAsync,
    unflagItem: unflagMutation.mutateAsync,
    isCheckingItem: checkItemMutation.isPending,
    isCheckingLibrary: checkLibraryMutation.isPending,
    isUnflagging: unflagMutation.isPending,
  };
}

