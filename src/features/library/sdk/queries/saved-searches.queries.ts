'use client';

import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { sdkNotify as toast } from '@/features/library/sdk/ports';
import {
  SavedSearchesService,
  type CreateSavedSearchInput,
  type UpdateSavedSearchInput,
  type SavedSearchConditionGroup,
} from '../clients/saved-searches.client';
import type { SavedSearchScopeOptions } from '@/features/library/types/core.types';
import {
  savedSearchKeys,
  normalizeSpaceId,
  waitForBootstrapCache,
} from '@/features/library/sdk/query-keys';

export { savedSearchKeys };

// SAVED SEARCHES QUERY HOOKS

const invalidateSavedSearches = (qc: QueryClient, spaceId?: string) => {
  void qc.invalidateQueries({ queryKey: savedSearchKeys.all(normalizeSpaceId(spaceId)) });
};

type WrappedSavedSearchPreviewArgs = {
  conditions: SavedSearchConditionGroup;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  scopeOptions?: SavedSearchScopeOptions;
  spaceId?: string;
  targetScope?: string;
};

function isWrappedSavedSearchPreviewArgs(
  args: SavedSearchConditionGroup | WrappedSavedSearchPreviewArgs,
): args is WrappedSavedSearchPreviewArgs {
  return !Array.isArray(args.conditions);
}

export function useSavedSearches(
  spaceId?: string,
  options?: { enabled?: boolean },
) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  const savedSearchesQuery = useQuery({
    queryKey: savedSearchKeys.all(effectiveSpaceId),
    queryFn: async ({ client, queryKey }) => {
      const seeded = await waitForBootstrapCache<Awaited<ReturnType<typeof SavedSearchesService.getAll>>>(
        client,
        effectiveSpaceId,
        queryKey,
      );
      if (seeded !== undefined) return seeded;
      return SavedSearchesService.getAll(effectiveSpaceId);
    },
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60,
  });

  const createMutation = useMutation({
    mutationFn: async (data: CreateSavedSearchInput) => {
      const targetScope = normalizeSpaceId(data.targetScope || data.scope || effectiveSpaceId);
      const created = await SavedSearchesService.create(targetScope, data);
      return { created, targetScope };
    },
    onSuccess: ({ targetScope }, variables) => {
      invalidateSavedSearches(queryClient, targetScope);
      if (targetScope !== effectiveSpaceId) {
        invalidateSavedSearches(queryClient, effectiveSpaceId);
      }
      const varScope = variables.targetScope ? normalizeSpaceId(variables.targetScope) : undefined;
      if (varScope && varScope !== effectiveSpaceId && varScope !== targetScope) {
        invalidateSavedSearches(queryClient, varScope);
      }
      toast.success('Smart collection created', { id: 'saved-search-mutation' });
    },
    onError: (err: Error) => {
      toast.error('Failed to create smart collection', {
        description: err.message || 'Please check your conditions and try again.',
        id: 'saved-search-mutation',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      data,
      sourceSpaceId,
    }: {
      id: string;
      data: UpdateSavedSearchInput;
      sourceSpaceId?: string;
    }) => {
      const requestSpaceId = normalizeSpaceId(sourceSpaceId || effectiveSpaceId);
      const targetScope = normalizeSpaceId(data.targetScope || data.scope || requestSpaceId);
      const updated = await SavedSearchesService.update(requestSpaceId, id, data);
      return { updated, requestSpaceId, targetScope };
    },
    onSuccess: ({ requestSpaceId, targetScope }, variables) => {
      invalidateSavedSearches(queryClient, effectiveSpaceId);
      void queryClient.invalidateQueries({
        queryKey: savedSearchKeys.byId(effectiveSpaceId, variables.id),
      });
      if (requestSpaceId && requestSpaceId !== effectiveSpaceId) {
        invalidateSavedSearches(queryClient, requestSpaceId);
        void queryClient.invalidateQueries({
          queryKey: savedSearchKeys.byId(requestSpaceId, variables.id),
        });
      }
      if (targetScope && targetScope !== effectiveSpaceId && targetScope !== requestSpaceId) {
        invalidateSavedSearches(queryClient, targetScope);
        void queryClient.invalidateQueries({
          queryKey: savedSearchKeys.byId(targetScope, variables.id),
        });
      }
      const varTargetScope = variables.data.targetScope || variables.data.scope;
      if (varTargetScope && varTargetScope !== effectiveSpaceId && varTargetScope !== targetScope) {
        invalidateSavedSearches(queryClient, varTargetScope);
        void queryClient.invalidateQueries({
          queryKey: savedSearchKeys.byId(varTargetScope, variables.id),
        });
      }
      toast.success('Smart collection updated', { id: 'saved-search-mutation' });
    },
    onError: (err: Error) => {
      toast.error('Failed to update smart collection', {
        description: err.message,
        id: 'saved-search-mutation',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => SavedSearchesService.delete(effectiveSpaceId, id),
    onSuccess: () => {
      invalidateSavedSearches(queryClient, effectiveSpaceId);
      toast.success('Smart collection deleted', { id: 'saved-search-mutation' });
    },
    onError: (err: Error) => {
      toast.error('Failed to delete smart collection', {
        description: err.message,
        id: 'saved-search-mutation',
      });
    },
  });

  const previewMutation = useMutation({
    mutationFn: (args: SavedSearchConditionGroup | WrappedSavedSearchPreviewArgs) => {
      if (isWrappedSavedSearchPreviewArgs(args)) {
        const previewScope = normalizeSpaceId(args.targetScope || args.spaceId || effectiveSpaceId);
        return SavedSearchesService.preview(previewScope, args.conditions, {
          sortBy: args.sortBy,
          sortOrder: args.sortOrder,
          scopeOptions: args.scopeOptions,
        });
      }
      return SavedSearchesService.preview(effectiveSpaceId, args);
    },
  });

  return {
    savedSearches: savedSearchesQuery.data || [],
    isLoading: savedSearchesQuery.isLoading,
    isError: savedSearchesQuery.isError,
    error: savedSearchesQuery.error,
    createSavedSearch: createMutation.mutateAsync,
    updateSavedSearch: updateMutation.mutateAsync,
    deleteSavedSearch: deleteMutation.mutateAsync,
    previewConditions: previewMutation.mutateAsync,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
    refetch: savedSearchesQuery.refetch,
  };
}

export function useSavedSearchResults(
  spaceId: string | undefined,
  id: string | null,
  params?: {
    limit?: number;
    page?: number;
    cursor?: string;
    sortBy?: string;
    sortOrder?: string;
  },
) {
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useQuery({
    queryKey: savedSearchKeys.results(effectiveSpaceId, id || '', params),
    queryFn: () => {
      if (!id) return null;
      return SavedSearchesService.getResults(effectiveSpaceId, id, params);
    },
    enabled: Boolean(id && effectiveSpaceId),
    placeholderData: (previousData) => previousData,
    gcTime: 5 * 60 * 1000,
  });
}

// RELATIONS QUERY HOOKS
