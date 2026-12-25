/**
 * review.client.ts
 *
 * Review & track changes, inline comment threads, and suggestions sub-APIs.
 */

import { apiGet, apiPost, apiPatch, apiDelete } from '@/shared/lib/api';
import { PAGES_API_BASE } from './base';
import { buildSpaceDocUrl, getSdkPageScopeState } from './scope-port';
import type {
  ReviewStatus,
  ReviewRoundInfo,
  ReviewStatusResponse,
  ProjectReviewOverviewResponseDto,
  ProjectReviewFileOverviewDto,
  CreateSuggestionPayload,
} from './types/review.types';
import type { Page } from '@/features/editor/domain/types/core.types';
import type { PageComment } from '@/features/editor/domain/types/comment.types';
import type { PageSuggestion, SuggestionStatus } from '@/features/editor/domain/types/suggestion.types';

export type {
  ReviewStatus,
  ReviewRoundInfo,
  ReviewStatusResponse,
  ProjectReviewOverviewResponseDto,
  ProjectReviewFileOverviewDto,
};

function resolveReviewScope(explicitScopeId?: string | null): string {
  const explicit = explicitScopeId?.trim();
  if (explicit) return explicit;
  const scope = getSdkPageScopeState();
  return scope?.projectId?.trim() || scope?.spaceId?.trim() || 'personal';
}

function buildQuery(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export const comments = {
  getComments: async (docId: string, status?: string, scopeId?: string): Promise<PageComment[]> => {
    if (!docId) return [];
    try {
      const query = buildQuery({ status });
      const data = await apiGet<{ comments: PageComment[] }>(
        buildSpaceDocUrl(PAGES_API_BASE, docId, `/comments${query}`, scopeId),
        { silent: true },
      );
      return data.comments || [];
    } catch {
      return [];
    }
  },

  getCommentsPage: async (
    docId: string,
    options?: { status?: string; cursor?: string | null; limit?: number; scopeId?: string },
  ): Promise<{
    comments: PageComment[];
    nextCursor: string | null;
    hasMore: boolean;
  }> => {
    if (!docId) return { comments: [], nextCursor: null, hasMore: false };
    try {
      const params = new URLSearchParams();
      if (options?.status) params.set('status', options.status);
      if (options?.cursor) params.set('cursor', options.cursor);
      params.set('limit', String(options?.limit ?? 20));
        const data = await apiGet<{
        comments: PageComment[];
        nextCursor?: string | null;
        hasMore?: boolean;
      }>(buildSpaceDocUrl(PAGES_API_BASE, docId, `/comments?${params.toString()}`, options?.scopeId), { silent: true });
      return {
        comments: data.comments || [],
        nextCursor: data.nextCursor ?? null,
        hasMore: Boolean(data.hasMore),
      };
    } catch {
      return { comments: [], nextCursor: null, hasMore: false };
    }
  },

  createComment: async (
    docId: string,
    payload: {
      content: string;
      line?: number;
      lineEnd?: number;
      anchorStart?: string;
      anchorEnd?: string;
      baseDocRev?: number;
      spaceId?: string;
    },
  ): Promise<PageComment> => {
    const data = await apiPost<{ comment: PageComment }>(buildSpaceDocUrl(PAGES_API_BASE, docId, '/comments'), {
      ...payload,
      spaceId: resolveReviewScope(payload.spaceId),
    });
    return data.comment;
  },

  updateComment: async (
    docId: string,
    commentId: string,
    payload: { content?: string; status?: 'open' | 'resolved' } | string,
    scopeId?: string,
  ): Promise<PageComment> => {
    const body = {
      ...(typeof payload === 'string' ? { content: payload } : payload),
      spaceId: resolveReviewScope(scopeId),
    };
    const data = await apiPatch<{ comment: PageComment }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, `/comments/${commentId}`),
      body,
    );
    return data.comment;
  },

  deleteComment: async (docId: string, commentId: string, scopeId?: string): Promise<void> => {
    await apiDelete(buildSpaceDocUrl(PAGES_API_BASE, docId, `/comments/${commentId}`, scopeId));
  },

  deleteReply: async (docId: string, commentId: string, replyId: string, scopeId?: string): Promise<PageComment> => {
    const data = await apiDelete<{ comment: PageComment }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, `/comments/${commentId}/replies/${replyId}`, scopeId),
    );
    return data.comment;
  },

  addReply: async (docId: string, commentId: string, content: string, scopeId?: string): Promise<PageComment> => {
    const data = await apiPost<{ comment: PageComment }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, `/comments/${commentId}/replies`),
      { content, spaceId: resolveReviewScope(scopeId) },
    );
    return data.comment;
  },

  updateReply: async (
    docId: string,
    commentId: string,
    replyId: string,
    content: string,
    scopeId?: string,
  ): Promise<PageComment> => {
    const data = await apiPatch<{ comment: PageComment }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, `/comments/${commentId}/replies/${replyId}`),
      { content, spaceId: resolveReviewScope(scopeId) },
    );
    return data.comment;
  },

  resolveComment: async (docId: string, commentId: string, resolved: boolean, scopeId?: string): Promise<PageComment> => {
    const data = await apiPatch<{ comment: PageComment }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, `/comments/${commentId}/resolve`),
      { resolved, spaceId: resolveReviewScope(scopeId) },
    );
    return data.comment;
  },
};

export const suggestions = {
  getSuggestions: async (docId: string, status?: SuggestionStatus, scopeId?: string): Promise<PageSuggestion[]> => {
    if (!docId) return [];
    try {
      const queryStr = buildQuery({ status });
      const data = await apiGet<{ suggestions: PageSuggestion[] }>(
        buildSpaceDocUrl(PAGES_API_BASE, docId, `/suggestions${queryStr}`, scopeId),
        { silent: true },
      );
      return data.suggestions || [];
    } catch {
      return [];
    }
  },

  createSuggestion: async (payload: CreateSuggestionPayload): Promise<PageSuggestion> => {
    const {
      pageId,
      idempotencyKey,
      silent,
      headers,
      ...body
    } = payload;
    const scopedBody = { ...body, spaceId: resolveReviewScope(payload.spaceId) };
    const resolvedHeaders: Record<string, string> = {
      ...(headers ?? {}),
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    };
    const resolvedIdempotencyKey =
      idempotencyKey || resolvedHeaders['Idempotency-Key'] || resolvedHeaders['idempotency-key'];
    const hasRequestOptions =
      Object.keys(resolvedHeaders).length > 0 || silent !== undefined || Boolean(resolvedIdempotencyKey);
    const data = hasRequestOptions
      ? await apiPost<{ suggestion: PageSuggestion }>(
          buildSpaceDocUrl(PAGES_API_BASE, pageId, '/suggestions'),
          scopedBody,
          {
            ...(Object.keys(resolvedHeaders).length > 0 ? { headers: resolvedHeaders } : {}),
            ...(resolvedIdempotencyKey ? { idempotencyKey: resolvedIdempotencyKey } : {}),
            ...(silent !== undefined ? { silent } : {}),
          },
        )
      : await apiPost<{ suggestion: PageSuggestion }>(
          buildSpaceDocUrl(PAGES_API_BASE, pageId, '/suggestions'),
          scopedBody,
        );
    return data.suggestion;
  },

  acceptSuggestion: async (
    docId: string,
    suggestionId: string,
    scopeId?: string,
  ): Promise<{ ok: boolean; suggestion: PageSuggestion; page: Page }> => {
    return await apiPost<{ ok: boolean; suggestion: PageSuggestion; page: Page }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, `/suggestions/${suggestionId}/accept`),
      { spaceId: resolveReviewScope(scopeId) },
    );
  },

  rejectSuggestion: async (
    docId: string,
    suggestionId: string,
    scopeId?: string,
  ): Promise<{ ok: boolean; suggestion: PageSuggestion }> => {
    return await apiPost<{ ok: boolean; suggestion: PageSuggestion }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, `/suggestions/${suggestionId}/reject`),
      { spaceId: resolveReviewScope(scopeId) },
    );
  },

  acceptAllSuggestions: async (
    docId: string,
    scopeId?: string,
  ): Promise<{ ok: boolean; acceptedCount: number; page?: Page }> => {
    return await apiPost<{ ok: boolean; acceptedCount: number; page?: Page }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, '/suggestions/batch-resolve'),
      { action: 'accept', spaceId: resolveReviewScope(scopeId) },
    );
  },

  rejectAllSuggestions: async (docId: string, scopeId?: string): Promise<{ ok: boolean; rejectedCount: number }> => {
    return await apiPost<{ ok: boolean; rejectedCount: number }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, '/suggestions/batch-resolve'),
      { action: 'reject', spaceId: resolveReviewScope(scopeId) },
    );
  },

  acceptSelectedSuggestions: async (
    docId: string,
    suggestionIds: string[],
    scopeId?: string,
  ): Promise<{ ok: boolean; acceptedCount: number; page?: Page }> => {
    return await apiPost<{ ok: boolean; acceptedCount: number; page?: Page }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, '/suggestions/batch-resolve'),
      { action: 'accept', suggestionIds, spaceId: resolveReviewScope(scopeId) },
    );
  },

  rejectSelectedSuggestions: async (
    docId: string,
    suggestionIds: string[],
    scopeId?: string,
  ): Promise<{ ok: boolean; rejectedCount: number }> => {
    return await apiPost<{ ok: boolean; rejectedCount: number }>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, '/suggestions/batch-resolve'),
      { action: 'reject', suggestionIds, spaceId: resolveReviewScope(scopeId) },
    );
  },

  batchResolve: async (
    docId: string,
    payload: { action: 'accept' | 'reject'; suggestionIds?: string[] },
    scopeId?: string,
  ): Promise<{
    ok: boolean;
    action: 'accept' | 'reject';
    resolvedCount: number;
    acceptedCount: number;
    rejectedCount: number;
    page?: Page;
  }> => {
    return await apiPost(buildSpaceDocUrl(PAGES_API_BASE, docId, '/suggestions/batch-resolve'), {
      ...payload,
      spaceId: resolveReviewScope(scopeId),
    });
  },
};

export const review = {
  getReviewStatus: async (spaceId: string, docId: string): Promise<ReviewStatusResponse> => {
    return await apiGet<ReviewStatusResponse>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, '/review-status', spaceId),
    );
  },

  getProjectOverview: async (
    targetId: string,
    options?: { isPageScope?: boolean; pageId?: string },
  ): Promise<ProjectReviewOverviewResponseDto | null> => {
    if (!targetId) return null;
    const scope = getSdkPageScopeState();
    const storeSpaceId =
      scope?.projectId?.trim() ||
      scope?.spaceId?.trim() ||
      'personal';
    const spaceId = options?.isPageScope ? storeSpaceId : targetId;
    const pageId = options?.isPageScope
      ? (options.pageId?.trim() || targetId)
      : options?.pageId?.trim();
    const qs = pageId ? `?pageId=${encodeURIComponent(pageId)}` : '';
    try {
      return await apiGet<ProjectReviewOverviewResponseDto>(
        `${PAGES_API_BASE}/spaces/${encodeURIComponent(spaceId)}/review-overview${qs}`,
        { silent: true },
      );
    } catch {
      return null;
    }
  },

  updateReviewStatus: async (
    spaceId: string,
    docId: string,
    payload: { status: ReviewStatus; notes?: string; deadline?: string },
  ): Promise<ReviewStatusResponse> => {
    return await apiPost<ReviewStatusResponse>(
      buildSpaceDocUrl(PAGES_API_BASE, docId, '/review-status'),
      { ...payload, spaceId: resolveReviewScope(spaceId) },
    );
  },
};
