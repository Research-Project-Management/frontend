import {
  contractDeletePath,
  contractGetPath,
  contractPatchPath,
  contractPostPath,
} from '@/shared/lib/contract-api';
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
    contractGetPath<'/api/v1/spaces/{spaceId}/overview', ProjectOverview>(
      '/api/v1/spaces/{spaceId}/overview', { spaceId: projectId }, { signal },
    ),

  getRecentActivities: (
    projectId: string,
    limit = 10,
    signal?: AbortSignal,
  ) =>
    contractGetPath<'/api/v1/spaces/{spaceId}/activities', ProjectActivityFeedResponse>(
      '/api/v1/spaces/{spaceId}/activities', { spaceId: projectId },
      { params: { limit }, signal },
    ),

  getResources: (projectId: string, signal?: AbortSignal) =>
    contractGetPath<'/api/v1/spaces/{spaceId}/overview/resources', OverviewResourcesResponse>(
      '/api/v1/spaces/{spaceId}/overview/resources', { spaceId: projectId }, { signal },
    ),

  addLink: (projectId: string, payload: { title: string; url: string }) =>
    contractPostPath<'/api/v1/spaces/{spaceId}/overview/links', OverviewLinkItem>(
      '/api/v1/spaces/{spaceId}/overview/links', { spaceId: projectId }, payload,
    ),

  addAttachment: (
    projectId: string,
    payload: { filename: string; url: string; size?: number; mimeType?: string },
  ) =>
    contractPostPath<'/api/v1/spaces/{spaceId}/overview/attachments', OverviewAttachmentItem>(
      '/api/v1/spaces/{spaceId}/overview/attachments', { spaceId: projectId }, payload,
    ),

  removeResource: (projectId: string, resourceId: string) =>
    contractDeletePath('/api/v1/spaces/{spaceId}/overview/resources/{resourceId}', {
      spaceId: projectId,
      resourceId,
    }),

  getLayout: (projectId: string, signal?: AbortSignal) =>
    contractGetPath<'/api/v1/spaces/{spaceId}/overview/layout', { layout: string[] }>(
      '/api/v1/spaces/{spaceId}/overview/layout', { spaceId: projectId }, { signal },
    ),

  updateLayout: (projectId: string, layout: string[]) =>
    contractPatchPath<'/api/v1/spaces/{spaceId}/overview/layout', { layout: string[] }>(
      '/api/v1/spaces/{spaceId}/overview/layout', { spaceId: projectId }, { layout },
    ),
};
