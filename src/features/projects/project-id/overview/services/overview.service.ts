import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import type {
  ProjectActivityFeedResponse,
  ProjectOverview,
  ProjectUpdateStatus,
} from '../types/overview.types';

export const overviewKeys = {
  all: (projectId: string) => ['project-overview', projectId] as const,
  activities: (projectId: string) =>
    ['project-overview-activities', projectId] as const,
};

export const OverviewService = {
  getOverview: (projectId: string, signal?: AbortSignal) =>
    apiGet<ProjectOverview>(`/api/v1/projects/${projectId}/overview`, {
      signal,
    }),

  getRecentActivities: (
    projectId: string,
    limit = 10,
    signal?: AbortSignal,
  ) =>
    apiGet<ProjectActivityFeedResponse>(
      `/api/v1/projects/${projectId}/activities`,
      { params: { limit }, signal },
    ),

  updateDescription: (projectId: string, description: string) =>
    apiPatch(`/api/v1/projects/${projectId}`, { description }),

  createStatusUpdate: (
    projectId: string,
    input: { status: ProjectUpdateStatus; message: string },
  ) => apiPost(`/api/v1/projects/${projectId}/status-updates`, input),

  deleteStatusUpdate: (projectId: string, updateId: string) =>
    apiDelete(`/api/v1/projects/${projectId}/status-updates/${updateId}`),
};
