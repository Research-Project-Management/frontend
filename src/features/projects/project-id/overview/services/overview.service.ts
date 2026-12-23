import { apiDelete, apiGet, apiPatch, apiPost } from '@/shared/lib/api';
import type {
  ProjectActivityFeedResponse,
  ProjectOverview,
} from '../types/overview.types';

export interface OverviewLinkItem {
  id: string;
  title: string;
  url: string;
  createdAt: string;
}

export interface OverviewAttachmentItem {
  id: string;
  filename: string;
  url: string;
  size: number;
  mimeType: string;
  createdAt: string;
}

export interface OverviewResourcesResponse {
  links: OverviewLinkItem[];
  attachments: OverviewAttachmentItem[];
}

export const overviewKeys = {
  all: (projectId: string) => ['project-overview', projectId] as const,
  activities: (projectId: string) =>
    ['project-overview-activities', projectId] as const,
  resources: (projectId: string) =>
    ['project-overview-resources', projectId] as const,
  layout: (projectId: string) =>
    ['project-overview-layout', projectId] as const,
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

  getResources: (projectId: string, signal?: AbortSignal) =>
    apiGet<OverviewResourcesResponse>(
      `/api/v1/spaces/${projectId}/overview/resources`,
      { signal },
    ),

  addLink: (projectId: string, payload: { title: string; url: string }) =>
    apiPost<OverviewLinkItem>(
      `/api/v1/spaces/${projectId}/overview/links`,
      payload,
    ),

  addAttachment: (
    projectId: string,
    payload: { filename: string; url: string; size?: number; mimeType?: string },
  ) =>
    apiPost<OverviewAttachmentItem>(
      `/api/v1/spaces/${projectId}/overview/attachments`,
      payload,
    ),

  removeResource: (projectId: string, resourceId: string) =>
    apiDelete(`/api/v1/spaces/${projectId}/overview/resources/${resourceId}`),

  getLayout: (projectId: string, signal?: AbortSignal) =>
    apiGet<{ layout: string[] }>(`/api/v1/spaces/${projectId}/overview/layout`, {
      signal,
    }),

  updateLayout: (projectId: string, layout: string[]) =>
    apiPatch<{ layout: string[] }>(
      `/api/v1/spaces/${projectId}/overview/layout`,
      { layout },
    ),
};
