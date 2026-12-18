import { apiGet, apiPut } from '@/shared/lib/api';
import { pagesService } from '@/features/editor/sdk/pages.service';
import type {
  Page,
  PageStatus,
  CreatePageInput,
  CreatePageResponse,
} from '../types/page.types';
import { getNeedsReviewPageIds } from '../utils/review-overview';

export const PageService = {
  list: (spaceId: string, status?: string, search?: string): Promise<Page[]> =>
    pagesService.docs.listSpacePages<Page>(spaceId, status, search),

  create: async (input: CreatePageInput): Promise<CreatePageResponse> =>
    pagesService.docs.createSpacePage<Page>(input),

  delete: (pageId: string) => pagesService.docs.delete(pageId),

  getTrash: (spaceId: string): Promise<Page[]> =>
    pagesService.docs.getTrash<Page>(spaceId),

  restore: async (pageId: string) => {
    const page = await pagesService.docs.restore<Page>(pageId);
    return { success: true, page };
  },

  purge: (pageId: string) => pagesService.docs.purge(pageId),

  duplicate: (pageId: string) => pagesService.docs.duplicatePage<Page>(pageId),

  update: (
    pageId: string,
    data: {
      title?: string;
      status?: PageStatus;
      description?: string;
      compiler?: 'pdflatex' | 'xelatex' | 'lualatex' | 'latex';
      texlive?: string;
      spellLang?: string;
      rootDocId?: string;
    },
  ) => pagesService.docs.updateMetadata<Page>(pageId, data),

  replaceLabels: (spaceId: string, pageId: string, labelIds: string[]) =>
    pagesService.docs.replaceLabels(spaceId, pageId, labelIds),

  importZip: (spaceId: string, file: File) =>
    pagesService.export.importZip(spaceId, file),

  convertDocument: (
    spaceId: string,
    file: File,
    options: { format: 'docx' | 'md' },
  ) => pagesService.export.convertDocument(spaceId, file, options),

  importGithubRepo: (input: {
    spaceId: string;
    repoFullName: string;
    branch: string;
  }) => pagesService.git.importGithubRepo(input),

  getStarredIds: async (spaceId: string): Promise<string[]> => {
    const res = await apiGet<{ pageIds?: string[] }>(
      `/api/v1/pages/spaces/${encodeURIComponent(spaceId)}/stars`,
    );
    return Array.isArray(res?.pageIds) ? res.pageIds : [];
  },

  setStar: (spaceId: string, pageId: string, isStarred: boolean) =>
    apiPut<{ pageId: string; isStarred: boolean }>(
      `/api/v1/pages/spaces/${encodeURIComponent(spaceId)}/docs/${encodeURIComponent(pageId)}/star`,
      { isStarred },
    ),

  getPinnedIds: async (spaceId: string): Promise<string[]> => {
    const res = await apiGet<{ pageIds?: string[] }>(
      `/api/v1/pages/spaces/${encodeURIComponent(spaceId)}/pins`,
    );
    return Array.isArray(res?.pageIds) ? res.pageIds : [];
  },

  setPin: (spaceId: string, pageId: string, isPinned: boolean) =>
    apiPut<{ pageId: string; isPinned: boolean }>(
      `/api/v1/pages/spaces/${encodeURIComponent(spaceId)}/docs/${encodeURIComponent(pageId)}/pin`,
      { isPinned },
    ),

  getReviewOverview: async (
    spaceId: string,
  ): Promise<{ needsReviewPageIds: string[]; totalCount: number }> => {
    const res = await apiGet<{
      files?: Array<{
        id?: string;
        pageId?: string;
        unresolvedComments?: number;
        unresolvedCount?: number;
        openSuggestions?: number;
        reviewStatus?: string;
        status?: string;
        counts?: {
          openCommentsCount?: number;
          pendingSuggestionsCount?: number;
        };
      }>;
      pages?: Array<{
        pageId?: string;
        id?: string;
        unresolvedCount?: number;
        reviewStatus?: string;
        status?: string;
        counts?: { openCommentsCount?: number; pendingSuggestionsCount?: number };
      }>;
      items?: Array<{
        pageId?: string;
        id?: string;
        unresolvedCount?: number;
        reviewStatus?: string;
        status?: string;
        counts?: { openCommentsCount?: number; pendingSuggestionsCount?: number };
      }>;
    }>(`/api/v1/pages/spaces/${encodeURIComponent(spaceId)}/review-overview`);
    const rows = res?.files ?? res?.pages ?? res?.items ?? [];
    const ids = getNeedsReviewPageIds(rows);
    return { needsReviewPageIds: ids, totalCount: ids.length };
  },
};
