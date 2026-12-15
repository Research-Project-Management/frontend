'use client';

import { useQuery } from '@tanstack/react-query';
import { OverviewService, overviewKeys } from '../services/overview.service';

export function useProjectOverview(projectId: string) {
  const enabled = Boolean(projectId);

  const overviewQuery = useQuery({
    queryKey: overviewKeys.all(projectId),
    queryFn: ({ signal }) => OverviewService.getOverview(projectId, signal),
    enabled,
    staleTime: 60_000,
  });

  const activitiesQuery = useQuery({
    queryKey: overviewKeys.activities(projectId),
    queryFn: ({ signal }) =>
      OverviewService.getRecentActivities(projectId, 10, signal),
    enabled,
    staleTime: 30_000,
  });

  return {
    overview: overviewQuery.data,
    activities: activitiesQuery.data?.items ?? [],
    isLoading: overviewQuery.isLoading,
    isLoadingActivities: activitiesQuery.isLoading,
    isError: overviewQuery.isError,
    error: overviewQuery.error as Error | null,
    refetch: () => {
      void overviewQuery.refetch();
      void activitiesQuery.refetch();
    },
  };
}
