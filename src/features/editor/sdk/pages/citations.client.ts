/**
 * citations.client.ts
 *
 * Canonical Citations & Bibliography SDK client (4 endpoints).
 */

import { contractGetPath, contractPostPath } from '@/shared/lib/contract-api';
import { resolveSdkSpaceId } from './scope-port';
import type { BibEntryDto } from './types/search-export.types';

export interface ListCitationsResponse {
  items: BibEntryDto[];
  total: number;
}

export interface BibMutationResponse {
  filePath: string;
  docId?: string;
  entries: BibEntryDto[];
  conflicts: string[];
}

export const citations = {
  list: async (
    spaceId: string,
    query = '',
    limit = 500,
    pageId?: string,
    offset = 0,
  ): Promise<ListCitationsResponse> => {
    const resolvedSpaceId = resolveSdkSpaceId(spaceId);
    if (!resolvedSpaceId) return { items: [], total: 0 };
    try {
      return await contractGetPath('/api/v1/spaces/{spaceId}/pages/citations', { spaceId: resolvedSpaceId } as never, {
        params: { limit, offset: offset > 0 ? Math.floor(offset) : undefined, query: query.trim() || undefined, pageId: pageId?.trim() || undefined },
        silent: true,
      }) as ListCitationsResponse;
    } catch {
      return { items: [], total: 0 };
    }
  },

  upsertEntries: async (
    projectId: string,
    dto: {
      entries?: ReadonlyArray<object>;
      rawBibtex?: string;
      targetBibFile?: string;
      pageId?: string;
    },
  ): Promise<BibMutationResponse> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/citations/entries', { spaceId: resolveSdkSpaceId(projectId) } as never, dto as never) as BibMutationResponse;
  },

  resolve: async (
    projectId: string,
    identifier: string,
    targetBibFile?: string,
    pageId?: string,
  ): Promise<BibMutationResponse> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/citations/resolve', { spaceId: resolveSdkSpaceId(projectId) } as never, {
        identifier,
        ...(targetBibFile ? { targetBibFile } : {}),
        ...(pageId ? { pageId } : {}),
      } as never) as BibMutationResponse;
  },

  syncLibrary: async (
    projectId: string,
    dto: { collectionId: string; targetBibFile?: string; pageId?: string },
  ): Promise<BibMutationResponse> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/citations/sync-library', { spaceId: resolveSdkSpaceId(projectId) } as never, dto as never) as BibMutationResponse;
  },
};
