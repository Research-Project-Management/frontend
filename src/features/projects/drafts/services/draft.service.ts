import { contractDeletePath, contractGetPath, contractPostPath, contractPutPath } from '@/shared/lib/contract-api';
import type { ApiSchema } from '@/shared/lib/typed-api';
import type {
  WorkItemDraft,
  CreateDraftInput,
  UpdateDraftInput,
  PublishDraftInput,
  PublishDraftResponse,
  DraftQueryFilter,
  DraftListResponse,
} from '../types/draft.types';

export const DraftService = {
  getMyDrafts: async (filter?: DraftQueryFilter): Promise<DraftListResponse> => {
    const params: Record<string, string> = {};
    if (filter?.spaceId && filter.spaceId !== 'all') {
      params.spaceId = filter.spaceId;
    }
    if (filter?.search && filter.search.trim()) {
      params.search = filter.search.trim();
    }
    if (filter?.page) {
      params.page = String(filter.page);
    }
    if (filter?.limit) {
      params.limit = String(filter.limit);
    }
    if (filter?.forceEmpty) {
      params.forceEmpty = filter.forceEmpty;
    }
    if (filter?.forceError) {
      params.forceError = filter.forceError;
    }

    const res = await contractGetPath<'/api/v1/work-items/drafts', DraftListResponse>(
      '/api/v1/work-items/drafts',
      {},
      { params },
    );
    return res;
  },

  getDraft: async (id: string): Promise<WorkItemDraft> => {
    const res = await contractGetPath<'/api/v1/work-items/drafts/{id}', WorkItemDraft>(
      '/api/v1/work-items/drafts/{id}',
      { id },
    );
    return res;
  },

  createDraft: async (input: CreateDraftInput): Promise<WorkItemDraft> => {
    const payload = Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined),
    ) as ApiSchema<'CreateDraftDto'>;
    const res = await contractPostPath<'/api/v1/work-items/drafts', WorkItemDraft>(
      '/api/v1/work-items/drafts',
      {},
      payload,
    );
    return res;
  },

  updateDraft: async (id: string, input: UpdateDraftInput): Promise<WorkItemDraft> => {
    const payload = Object.fromEntries(
      Object.entries(input).filter(([, value]) => value !== undefined),
    ) as ApiSchema<'UpdateDraftDto'>;
    const res = await contractPutPath<'/api/v1/work-items/drafts/{id}', WorkItemDraft>(
      '/api/v1/work-items/drafts/{id}',
      { id },
      payload,
    );
    return res;
  },

  deleteDraft: async (id: string): Promise<{ success: boolean; id: string }> => {
    const res = await contractDeletePath<'/api/v1/work-items/drafts/{id}', { success: boolean; id: string }>(
      '/api/v1/work-items/drafts/{id}',
      { id },
    );
    return res;
  },

  publishDraft: async (
    id: string,
    input: PublishDraftInput,
  ): Promise<PublishDraftResponse> => {
    const res = await contractPostPath<'/api/v1/work-items/drafts/{id}/publish', PublishDraftResponse>(
      '/api/v1/work-items/drafts/{id}/publish',
      { id },
      input,
    );
    return res;
  },

  duplicateDraft: async (id: string): Promise<WorkItemDraft> => {
    const res = await contractPostPath<'/api/v1/work-items/drafts/{id}/duplicate', WorkItemDraft>(
      '/api/v1/work-items/drafts/{id}/duplicate',
      { id },
      undefined,
    );
    return res;
  },
};
