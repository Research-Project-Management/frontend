/**
 * search.client.ts
 *
 * Full-text project search and atomic batch replace sub-API.
 */

import { apiPost } from '@/shared/lib/api';
import { PAGES_API_BASE } from './base';
import type {
  SearchOptions,
  SearchResultResponse,
  BatchReplaceOptions,
  BatchReplaceResultResponse,
} from './types/search-export.types';

export const search = {
  search: async (
    projectId: string,
    query: string,
    options: SearchOptions = {},
  ): Promise<SearchResultResponse> => {
    const cleanProjectId = projectId?.trim();
    const spaceSegment =
      !cleanProjectId || cleanProjectId === 'personal' ? 'personal' : cleanProjectId;
    return apiPost<SearchResultResponse>(
      `${PAGES_API_BASE}/spaces/${encodeURIComponent(spaceSegment)}/search`,
      {
        query,
        ...options,
      },
    );
  },

  batchReplace: async (
    projectId: string,
    query: string,
    replaceWith: string,
    options: BatchReplaceOptions = {},
  ): Promise<BatchReplaceResultResponse> => {
    const cleanProjectId = projectId?.trim();
    const spaceSegment =
      !cleanProjectId || cleanProjectId === 'personal' ? 'personal' : cleanProjectId;
    return apiPost<BatchReplaceResultResponse>(
      `${PAGES_API_BASE}/spaces/${encodeURIComponent(spaceSegment)}/replace`,
      {
        query,
        replaceWith,
        ...options,
      },
    );
  },
};
