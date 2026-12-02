import { apiFetch, apiGet, apiPost } from '@/shared/lib/api';
import type {
  ProjectArchiveTab,
  ProjectScopedArchivesResponse,
} from '../types/archive.types';

export const ARCHIVE_PAGE_LIMIT = 50;

export const projectArchiveKeys = {
  all: (projectId: string) => ['project-archives', projectId] as const,
  tab: (projectId: string, tab: ProjectArchiveTab, search: string) =>
    ['project-archives', projectId, tab, search] as const,
};

export interface FetchProjectArchivesParams {
  type?: ProjectArchiveTab | 'all';
  search?: string;
  cursor?: string;
  limit?: number;
}

export const ProjectArchiveService = {
  getProjectArchives: (
    projectId: string,
    query: FetchProjectArchivesParams = {},
    signal?: AbortSignal,
  ): Promise<ProjectScopedArchivesResponse> => {
    const params: Record<string, string | number> = {
      limit: query.limit ?? ARCHIVE_PAGE_LIMIT,
    };
    if (query.type) params.type = query.type;
    if (query.search && query.search.trim()) params.search = query.search.trim();
    if (query.cursor) params.cursor = query.cursor;

    return apiGet<ProjectScopedArchivesResponse>(
      `/api/v1/projects/${projectId}/archives`,
      { params, signal },
    );
  },

  archiveItems: (
    projectId: string,
    payload: { workItemIds?: string[]; pageIds?: string[] },
  ): Promise<{
    success: boolean;
    archivedWorkItems: number;
    archivedPages: number;
    message: string;
  }> =>
    apiPost(`/api/v1/projects/${projectId}/archives`, payload),

  archiveWorkItems: (
    projectId: string,
    workItemIds: string[],
  ): Promise<{
    success: boolean;
    archivedWorkItems: number;
    message: string;
  }> =>
    apiPost(`/api/v1/projects/${projectId}/archives`, { workItemIds }),

  restoreItems: (
    projectId: string,
    payload: { workItemIds?: string[]; pageIds?: string[] },
  ): Promise<{
    success: boolean;
    restoredWorkItems: number;
    restoredPages: number;
    message: string;
  }> =>
    apiPost(`/api/v1/projects/${projectId}/archives/restore`, payload),

  deleteItems: (
    projectId: string,
    payload: { workItemIds?: string[]; pageIds?: string[] },
  ): Promise<{
    success: boolean;
    deletedWorkItems: number;
    deletedPages: number;
    message: string;
  }> =>
    apiFetch(`/api/v1/projects/${projectId}/archives`, 'DELETE', payload),
};
