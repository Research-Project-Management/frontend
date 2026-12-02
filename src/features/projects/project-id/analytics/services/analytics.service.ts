import { apiGet } from '@/shared/lib/api';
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
    apiGet<ProjectAnalyticsSummary>(
      `/api/v1/projects/${projectId}/analytics/summary`,
      { signal },
    ),

  getThroughput: (
    projectId: string,
    range: ThroughputRange = '30d',
    granularity?: ThroughputGranularity,
    signal?: AbortSignal,
  ) =>
    apiGet<ProjectThroughputSeries>(
      `/api/v1/projects/${projectId}/analytics/throughput`,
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
    apiGet<ProjectAnalyticsBreakdown>(
      `/api/v1/projects/${projectId}/analytics/breakdown`,
      {
        params: milestoneId ? { milestoneId } : undefined,
        signal,
      },
    ),

  getWeeklyReport: (projectId: string, days = 7, signal?: AbortSignal) =>
    apiGet<WeeklyProgressReport>(
      `/api/v1/projects/${projectId}/analytics/report`,
      { params: { days }, signal },
    ),
};
