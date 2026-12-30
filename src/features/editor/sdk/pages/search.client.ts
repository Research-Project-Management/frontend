/**
 * search.client.ts
 *
 * Full-text project search and atomic batch replace sub-API.
 */

import { contractPostPath } from '@/shared/lib/contract-api';
import { resolveSdkSpaceId } from './scope-port';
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
    const spaceId = resolveSdkSpaceId(projectId);
    return contractPostPath('/api/v1/spaces/{spaceId}/pages/search', { spaceId } as never, {
        query,
        ...options,
      } as never) as Promise<SearchResultResponse>;
  },

  batchReplace: async (
    projectId: string,
    query: string,
    replaceWith: string,
    options: BatchReplaceOptions = {},
  ): Promise<BatchReplaceResultResponse> => {
    const spaceId = resolveSdkSpaceId(projectId);
    return contractPostPath('/api/v1/spaces/{spaceId}/pages/replace', { spaceId } as never, {
        query,
        replaceWith,
        ...options,
      } as never) as Promise<BatchReplaceResultResponse>;
  },
};
