'use client';

import { useMemo } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  OverviewService,
  overviewKeys,
} from '@/features/projects/project-id/overview/services/overview.service';
import {
  ProjectActivityService,
  projectActivityKeys,
  type ProjectActivityFilters,
} from '../services/project-activity.service';

export function useProjectActivity(
  projectId: string,
  filters: ProjectActivityFilters,
) {
  const enabled = Boolean(projectId);

  const feedQuery = useInfiniteQuery({
    queryKey: projectActivityKeys.feed(projectId, filters),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      ProjectActivityService.getFeed(
        projectId,
        { ...filters, page: pageParam },
        signal,
      ),
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
    enabled,
    staleTime: 30_000,
  });

  const overviewQuery = useQuery({
    queryKey: overviewKeys.all(projectId),
    queryFn: ({ signal }) => OverviewService.getOverview(projectId, signal),
    enabled,
    staleTime: 60_000,
  });

  const items = useMemo(
    () => feedQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [feedQuery.data],
  );
  const total = feedQuery.data?.pages[0]?.total ?? 0;

  return {
    items,
    total,
    members: overviewQuery.data?.members ?? [],
    isLoading: feedQuery.isLoading,
    isFetching: feedQuery.isFetching,
    isFetchingNextPage: feedQuery.isFetchingNextPage,
    hasNextPage: feedQuery.hasNextPage,
    fetchNextPage: feedQuery.fetchNextPage,
    isError: feedQuery.isError,
    error: feedQuery.error as Error | null,
    refetch: () => {
      void feedQuery.refetch();
    },
  };
}
