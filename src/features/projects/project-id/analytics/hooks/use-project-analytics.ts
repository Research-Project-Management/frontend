'use client';

import { useQuery } from '@tanstack/react-query';
import { AnalyticsService, analyticsKeys } from '../services/analytics.service';
import type { ThroughputRange } from '../types/analytics.types';

export function useProjectAnalytics(
  projectId: string,
  range: ThroughputRange = '30d',
  milestoneId?: string | null,
) {
  const enabled = Boolean(projectId);

  const summaryQuery = useQuery({
    queryKey: analyticsKeys.summary(projectId),
    queryFn: ({ signal }) => AnalyticsService.getSummary(projectId, signal),
    enabled,
    staleTime: 60_000,
  });

  const throughputQuery = useQuery({
    queryKey: analyticsKeys.throughput(projectId, range),
    queryFn: ({ signal }) =>
      AnalyticsService.getThroughput(projectId, range, undefined, signal),
    enabled,
    staleTime: 60_000,
  });

  const breakdownQuery = useQuery({
    queryKey: analyticsKeys.breakdown(projectId, milestoneId),
    queryFn: ({ signal }) =>
      AnalyticsService.getBreakdown(projectId, milestoneId, signal),
    enabled,
    staleTime: 60_000,
  });

  return {
    summary: summaryQuery.data,
    throughput: throughputQuery.data,
    breakdown: breakdownQuery.data,
    isLoadingSummary: summaryQuery.isLoading,
    isLoadingThroughput: throughputQuery.isLoading,
    isLoadingBreakdown: breakdownQuery.isLoading,
    isError:
      summaryQuery.isError || throughputQuery.isError || breakdownQuery.isError,
    error:
      (summaryQuery.error ?? throughputQuery.error ?? breakdownQuery.error) as
        | Error
        | null,
    refetchAll: () => {
      void summaryQuery.refetch();
      void throughputQuery.refetch();
      void breakdownQuery.refetch();
    },
  };
}
