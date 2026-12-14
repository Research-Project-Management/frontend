'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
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

  const feedQuery = useQuery({
    queryKey: projectActivityKeys.feed(projectId, filters),
    queryFn: ({ signal }) =>
      ProjectActivityService.getFeed(projectId, filters, signal),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const overviewQuery = useQuery({
    queryKey: overviewKeys.all(projectId),
    queryFn: ({ signal }) => OverviewService.getOverview(projectId, signal),
    enabled,
    staleTime: 60_000,
  });

  return {
    feed: feedQuery.data,
    members: overviewQuery.data?.members ?? [],
    isLoading: feedQuery.isLoading,
    isFetching: feedQuery.isFetching,
    isError: feedQuery.isError,
    error: feedQuery.error as Error | null,
    refetch: () => {
      void feedQuery.refetch();
    },
  };
}
