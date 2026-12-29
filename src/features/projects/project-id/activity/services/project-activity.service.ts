import { contractGetPath } from '@/shared/lib/contract-api';
import type { ProjectActivityFeedResponse } from '@/features/projects/project-id/overview/types/overview.types';

export interface ProjectActivityFilters {
  page?: number;
  limit?: number;
  entityType?: string;
  entityTypes?: string[];
  actorId?: string;
  actorIds?: string[];
  from?: string;
  to?: string;
}

export const projectActivityKeys = {
  all: (projectId: string) => ['project-activity', projectId] as const,
  feed: (projectId: string, filters: ProjectActivityFilters) =>
    ['project-activity', projectId, 'feed', filters] as const,
};

export const ProjectActivityService = {
  getFeed: (
    projectId: string,
    filters: ProjectActivityFilters = {},
    signal?: AbortSignal,
  ) => {
    const params: Record<string, string | number> = {};
    if (filters.page !== undefined) params.page = filters.page;
    if (filters.limit !== undefined) params.limit = filters.limit;
    if (filters.entityTypes && filters.entityTypes.length > 0) {
      params.entityTypes = filters.entityTypes.join(',');
    } else if (filters.entityType && filters.entityType !== 'all') {
      params.entityType = filters.entityType;
    }
    if (filters.actorIds && filters.actorIds.length > 0) {
      params.actorIds = filters.actorIds.join(',');
    } else if (filters.actorId && filters.actorId !== 'all') {
      params.actorId = filters.actorId;
    }
    if (filters.from) params.from = filters.from;
    if (filters.to) params.to = filters.to;

    return contractGetPath<'/api/v1/spaces/{spaceId}/activities', ProjectActivityFeedResponse>(
      '/api/v1/spaces/{spaceId}/activities',
      { spaceId: projectId },
      { params, signal },
    );
  },
};
