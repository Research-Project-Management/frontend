import { contractGetPath } from '@/shared/lib/contract-api';
import type {
  ProjectAnalyticsBreakdown,
  ProjectAnalyticsSummary,
  ProjectThroughputSeries,
  ThroughputGranularity,
  ThroughputRange,
  WeeklyProgressReport,
} from '../types/analytics.types';

export const analyticsKeys = {
  all: (projectId: string) => ['project-analytics', projectId] as const,
  summary: (projectId: string) =>
    ['project-analytics', projectId, 'summary'] as const,
  throughput: (
    projectId: string,
    range: ThroughputRange,
    granularity?: ThroughputGranularity,
  ) =>
    [
      'project-analytics',
      projectId,
      'throughput',
      range,
      granularity ?? 'auto',
    ] as const,
  breakdown: (projectId: string, milestoneId?: string | null) =>
    [
      'project-analytics',
      projectId,
      'breakdown',
      milestoneId ?? 'all',
    ] as const,
};

export const AnalyticsService = {
  getSummary: (projectId: string, signal?: AbortSignal) =>
    contractGetPath<'/api/v1/spaces/{spaceId}/analytics/summary', ProjectAnalyticsSummary>(
      '/api/v1/spaces/{spaceId}/analytics/summary',
      { spaceId: projectId },
      { signal },
    ),

  getThroughput: (
    projectId: string,
    range: ThroughputRange = '30d',
    granularity?: ThroughputGranularity,
    signal?: AbortSignal,
  ) =>
    contractGetPath<'/api/v1/spaces/{spaceId}/analytics/throughput', ProjectThroughputSeries>(
      '/api/v1/spaces/{spaceId}/analytics/throughput',
      { spaceId: projectId },
      {
        params: {
          range,
          ...(granularity ? { granularity } : {}),
        },
        signal,
      },
    ),

  getBreakdown: (
    projectId: string,
    milestoneId?: string | null,
    signal?: AbortSignal,
  ) =>
    contractGetPath<'/api/v1/spaces/{spaceId}/analytics/breakdown', ProjectAnalyticsBreakdown>(
      '/api/v1/spaces/{spaceId}/analytics/breakdown',
      { spaceId: projectId },
      {
        params: milestoneId ? { milestoneId } : undefined,
        signal,
      },
    ),

  getWeeklyReport: (projectId: string, days = 7, signal?: AbortSignal) =>
    contractGetPath<'/api/v1/spaces/{spaceId}/analytics/report', WeeklyProgressReport>(
      '/api/v1/spaces/{spaceId}/analytics/report',
      { spaceId: projectId },
      { params: { days }, signal },
    ),
};
