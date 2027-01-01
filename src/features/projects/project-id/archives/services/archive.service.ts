import {
  contractDeletePath,
  contractGetPath,
  contractPostPath,
} from '@/shared/lib/contract-api';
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
    spaceId: string,
    query: FetchProjectArchivesParams = {},
    signal?: AbortSignal,
  ): Promise<ProjectScopedArchivesResponse> => {
    const params: Record<string, string | number> = {
      limit: query.limit ?? ARCHIVE_PAGE_LIMIT,
    };
    if (query.type) params.type = query.type;
    if (query.search && query.search.trim()) params.search = query.search.trim();
    if (query.cursor) params.cursor = query.cursor;

    return contractGetPath<
      '/api/v1/spaces/{spaceId}/work-items/archives',
      ProjectScopedArchivesResponse
    >(
      '/api/v1/spaces/{spaceId}/work-items/archives',
      { spaceId },
      { params, signal },
    );
  },

  archiveItems: (
    spaceId: string,
    payload: { workItemIds: string[] },
  ): Promise<{
    success: boolean;
    archivedWorkItems: number;
    message: string;
  }> =>
    contractPostPath('/api/v1/spaces/{spaceId}/work-items/archives', { spaceId }, payload),

  archiveWorkItems: (
    spaceId: string,
    workItemIds: string[],
  ): Promise<{
    success: boolean;
    archivedWorkItems: number;
    message: string;
  }> =>
    contractPostPath('/api/v1/spaces/{spaceId}/work-items/archives', { spaceId }, { workItemIds }),

  restoreItems: (
    spaceId: string,
    payload: { workItemIds: string[] },
  ): Promise<{
    success: boolean;
    restoredWorkItems: number;
    message: string;
  }> =>
    contractPostPath(
      '/api/v1/spaces/{spaceId}/work-items/archives/restore',
      { spaceId },
      payload,
    ),

  deleteItems: (
    spaceId: string,
    payload: { workItemIds: string[] },
  ): Promise<{
    kind: 'delete';
    success: boolean;
    deletedWorkItems: number;
    message: string;
  }> =>
    contractDeletePath(
      '/api/v1/spaces/{spaceId}/work-items/archives',
      { spaceId },
      payload,
    ),

  getTrash: (spaceId: string, search?: string) =>
    contractGetPath<
      '/api/v1/spaces/{spaceId}/work-items/trash',
      { workItems: import('../types/archive.types').ArchivedWorkItem[] }
    >(
      '/api/v1/spaces/{spaceId}/work-items/trash',
      { spaceId },
      { params: search ? { search } : undefined },
    ),

  restoreTrash: (spaceId: string, workItemIds: string[]) =>
    contractPostPath<
      '/api/v1/spaces/{spaceId}/work-items/trash/restore',
      { restoredWorkItems: number; message: string }
    >(
      '/api/v1/spaces/{spaceId}/work-items/trash/restore',
      { spaceId },
      { workItemIds },
    ),
};
