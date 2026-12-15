import { apiGet } from '@/shared/lib/api';
import type {
  ProjectActivityFeedResponse,
  ProjectOverview,
} from '../types/overview.types';

export const overviewKeys = {
  all: (projectId: string) => ['project-overview', projectId] as const,
  activities: (projectId: string) =>
    ['project-overview-activities', projectId] as const,
};

export const OverviewService = {
  getOverview: (projectId: string, signal?: AbortSignal) =>
    apiGet<ProjectOverview>(`/api/v1/spaces/${projectId}/overview`, {
      signal,
    }),

  getRecentActivities: (
    projectId: string,
    limit = 10,
    signal?: AbortSignal,
  ) =>
    apiGet<ProjectActivityFeedResponse>(
      `/api/v1/spaces/${projectId}/activities`,
      { params: { limit }, signal },
    ),

};
