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
  const effectiveSpaceId = normalizeSpaceId(spaceId);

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
        effectiveSpaceId,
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
          effectiveSpaceId,
          variables.primaryItemId,
          data.primaryItem,
        );
      }
      const deletedIds =
        Array.isArray(data?.softDeletedItemIds) && data.softDeletedItemIds.length > 0
          ? data.softDeletedItemIds
          : variables.duplicateItemIds;
      removeItemsFromScopeCaches(queryClient, effectiveSpaceId, deletedIds);
      notifyDraftCacheCleared(variables.primaryItemId);
      void invalidateLibraryCatalogDependencies(queryClient, effectiveSpaceId, {
        itemId: variables.primaryItemId,
        itemsList: true,
        counts: true,
        tags: true,
        collections: true,
        smartCollections: true,
      });
      void queryClient.invalidateQueries({ queryKey: itemKeys.trash(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.duplicates(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.integrity(effectiveSpaceId) });
      const count = data.mergedCount ?? 0;
      if (count === 0) {
        toast.info('No duplicates were merged', {
          description: 'The selected records did not produce a merge.',
          id: 'library-merge',
        });
      } else {
        toast.success('Duplicates merged', {
          description: `Consolidated ${count} duplicate record${count === 1 ? '' : 's'} into master. Notes and citations preserved.`,
          id: 'library-merge',
        });
      }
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
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useMutation({
    mutationFn: (
      merges: Array<{
        primaryItemId: string;
        duplicateItemIds: string[];
        fieldSelections?: Record<string, string>;
      }>,
    ) => CurationService.mergeDuplicatesBatch(effectiveSpaceId, merges),
    onSuccess: (data, variables) => {
      const allDeletedIds = new Set<string>();
      (data?.results ?? []).forEach((res) => {
        if (res.primaryItem) {
          patchItemAcrossScopeCaches(
            queryClient,
            effectiveSpaceId,
            res.primaryItem.id,
            res.primaryItem,
          );
        }
        (res.softDeletedItemIds ?? []).forEach((id) => allDeletedIds.add(id));
      });
      if (allDeletedIds.size === 0) {
        variables.forEach((m) => m.duplicateItemIds.forEach((id) => allDeletedIds.add(id)));
      }
      if (allDeletedIds.size > 0) {
        removeItemsFromScopeCaches(queryClient, effectiveSpaceId, Array.from(allDeletedIds));
      }
      void invalidateLibraryCatalogDependencies(queryClient, effectiveSpaceId, {
        itemsList: true,
        counts: true,
        tags: true,
        collections: true,
        smartCollections: true,
      });
      void queryClient.invalidateQueries({ queryKey: itemKeys.trash(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.duplicates(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: curationKeys.integrity(effectiveSpaceId) });
      const groupsCount = data?.mergedGroups ?? data?.results?.length ?? 0;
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
      } else if (groupsCount === 0) {
        toast.info('No duplicate groups were merged', {
          description: 'The selected groups did not produce a merge.',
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
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useMutation({
    mutationFn: (itemIds: string[]) =>
      CurationService.dismissDuplicates(effectiveSpaceId, itemIds),
    onSuccess: (_data, itemIds) => {
      if (Array.isArray(itemIds) && itemIds.length > 0) {
        notifyDraftCacheCleared(itemIds[0]);
      } else {
        notifyDraftCacheCleared();
      }
      void queryClient.invalidateQueries({ queryKey: curationKeys.duplicates(effectiveSpaceId) });
      void queryClient.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) });
    },
  });
}

const invalidateRetraction = (qc: QueryClient, spaceId?: string) => {
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  void qc.invalidateQueries({ queryKey: retractionKeys.all(effectiveSpaceId) });
  void qc.invalidateQueries({ queryKey: itemKeys.all(effectiveSpaceId) });
  void qc.invalidateQueries({ queryKey: itemKeys.counts(effectiveSpaceId) });
};

export function useRetractedItems(spaceId?: string, enabled = true) {
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useQuery({
    queryKey: retractionKeys.items(effectiveSpaceId),
    queryFn: () => RetractionService.getRetractedItems(effectiveSpaceId),
    enabled,
    staleTime: 1000 * 60 * 60,
  });
}

export function useRetraction(spaceId?: string, options?: { includeItems?: boolean }) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  const statsQuery = useQuery({
    queryKey: retractionKeys.stats(effectiveSpaceId),
    queryFn: () => RetractionService.getStats(effectiveSpaceId),
    enabled: true,
    staleTime: 1000 * 60 * 60,
  });
  const itemsQuery = useRetractedItems(
    effectiveSpaceId,
    (options?.includeItems ?? true) && Boolean(effectiveSpaceId),
  );
  const checkItemMutation = useMutation({
    mutationFn: (itemId: string) => RetractionService.checkItem(effectiveSpaceId, itemId),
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
    mutationFn: (itemIds?: string[]) => RetractionService.checkLibrary(effectiveSpaceId, itemIds),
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
      RetractionService.flagItem(effectiveSpaceId, itemId, data),
    onSuccess: () => {
      invalidateRetraction(queryClient, spaceId);
      toast.warning('Item flagged as retracted', { id: 'retraction-flag' });
    },
    onError: (err: Error) => toast.error('Failed to flag item', { description: err.message, id: 'retraction-flag' }),
  });
  const unflagMutation = useMutation({
    mutationFn: (itemId: string) => RetractionService.unflagItem(effectiveSpaceId, itemId),
    onSuccess: () => {
      invalidateRetraction(queryClient, spaceId);
      toast.success('Retraction flag removed', { id: 'retraction-flag' });
    },
    onError: (err: Error) => toast.error('Failed to remove flag', { description: err.message, id: 'retraction-flag' }),
  });
  const syncLibraryMutation = useMutation({
    mutationFn: (syncOptions?: { maxDays?: number; limit?: number }) =>
      RetractionService.syncLibrary(effectiveSpaceId, syncOptions),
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

