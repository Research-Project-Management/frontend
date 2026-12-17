import { useMemo } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ARCHIVE_PAGE_LIMIT,
  ProjectArchiveService,
  projectArchiveKeys,
} from '../services/archive.service';
import type {
  ArchivedWorkItem,
  ProjectArchiveTab,
} from '../types/archive.types';

/**
 * O(N) merge + O(1) Map deduplication across infinite pages.
 */
function mergeUniqueById<T extends { id: string }>(pages: T[][]): T[] {
  const seen = new Map<string, T>();
  for (const list of pages) {
    for (const item of list) {
      seen.set(item.id, item);
    }
  }
  return Array.from(seen.values());
}

export function useProjectArchives(
  projectId: string,
  activeTab: ProjectArchiveTab,
  search = '',
) {
  const queryClient = useQueryClient();
  const normalizedSearch = search.trim();

  const query = useInfiniteQuery({
    queryKey: projectArchiveKeys.tab(projectId, activeTab, normalizedSearch),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      ProjectArchiveService.getProjectArchives(
        projectId,
        {
          type: activeTab,
          search: normalizedSearch || undefined,
          cursor: pageParam,
          limit: ARCHIVE_PAGE_LIMIT,
        },
        signal,
      ),
    getNextPageParam: (lastPage) => {
      const slice = lastPage.pagination?.workItems;
      return slice?.hasMore && slice.nextCursor ? slice.nextCursor : undefined;
    },
    enabled: Boolean(projectId),
    staleTime: 20_000,
  });

  const workItems = useMemo<ArchivedWorkItem[]>(() => {
    if (!query.data?.pages) return [];
    return mergeUniqueById(query.data.pages.map((p) => p.workItems ?? []));
  }, [query.data]);

  const counts = query.data?.pages[0]?.counts ?? { workItems: 0, total: 0 };

  const invalidateAfterMutation = () => {
    void queryClient.invalidateQueries({
      queryKey: projectArchiveKeys.all(projectId),
    });
    void queryClient.invalidateQueries({ queryKey: ['work-items'] });
  };

  const restoreMutation = useMutation({
    mutationFn: (payload: { workItemIds: string[] }) =>
      ProjectArchiveService.restoreItems(projectId, payload),
    onSuccess: (res) => {
      invalidateAfterMutation();
      toast.success(res.message || 'Restored from archives');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to restore archived items');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (payload: { workItemIds: string[] }) =>
      ProjectArchiveService.deleteItems(projectId, payload),
    onSuccess: (res) => {
      invalidateAfterMutation();
      toast.success(res.message || 'Moved to Work Item Trash');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to delete archived items');
    },
  });

  return {
    workItems,
    counts,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error as Error | null,
    hasNextPage: Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
    restoreItems: restoreMutation.mutate,
    isRestoring: restoreMutation.isPending,
    deleteItems: deleteMutation.mutate,
    isDeleting: deleteMutation.isPending,
  };
}
