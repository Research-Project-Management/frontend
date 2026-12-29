/**
 * review.client.ts
 *
 * Review & track changes, inline comment threads, and suggestions sub-APIs.
 */

import { contractGetPath, contractPostPath, contractPatchPath, contractDeletePath } from '@/shared/lib/contract-api';
import { getSdkPageScopeState, resolveSdkSpaceId } from './scope-port';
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

export const comments = {
  getComments: async (docId: string, status?: string, scopeId?: string): Promise<PageComment[]> => {
    if (!docId) return [];
    try {
      const data = await contractGetPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/comments', { spaceId: resolveSdkSpaceId(scopeId), docId } as never, { params: { status }, silent: true }) as { comments: PageComment[] };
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
      const data = await contractGetPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/comments', { spaceId: resolveSdkSpaceId(options?.scopeId), docId } as never, { params: { status: options?.status, cursor: options?.cursor ?? undefined, limit: options?.limit ?? 20 }, silent: true }) as {
        comments: PageComment[];
        nextCursor?: string | null;
        hasMore?: boolean;
      };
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
    const data = await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/comments', { spaceId: resolveSdkSpaceId(payload.spaceId), docId } as never, {
      ...payload,
      spaceId: resolveReviewScope(payload.spaceId),
    } as never) as { comment: PageComment };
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
    const data = await contractPatchPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/comments/{commentId}', { spaceId: resolveSdkSpaceId(scopeId), docId, commentId } as never, body as never) as { comment: PageComment };
    return data.comment;
  },

  deleteComment: async (docId: string, commentId: string, scopeId?: string): Promise<void> => {
    await contractDeletePath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/comments/{commentId}', { spaceId: resolveSdkSpaceId(scopeId), docId, commentId } as never);
  },

  deleteReply: async (docId: string, commentId: string, replyId: string, scopeId?: string): Promise<PageComment> => {
    const data = await contractDeletePath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/comments/{commentId}/replies/{replyId}', { spaceId: resolveSdkSpaceId(scopeId), docId, commentId, replyId } as never) as { comment: PageComment };
    return data.comment;
  },

  addReply: async (docId: string, commentId: string, content: string, scopeId?: string): Promise<PageComment> => {
    const data = await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/comments/{commentId}/replies', { spaceId: resolveSdkSpaceId(scopeId), docId, commentId } as never, { content, spaceId: resolveReviewScope(scopeId) } as never) as { comment: PageComment };
    return data.comment;
  },

  updateReply: async (
    docId: string,
    commentId: string,
    replyId: string,
    content: string,
    scopeId?: string,
  ): Promise<PageComment> => {
    const data = await contractPatchPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/comments/{commentId}/replies/{replyId}', { spaceId: resolveSdkSpaceId(scopeId), docId, commentId, replyId } as never, { content, spaceId: resolveReviewScope(scopeId) } as never) as { comment: PageComment };
    return data.comment;
  },

  resolveComment: async (docId: string, commentId: string, resolved: boolean, scopeId?: string): Promise<PageComment> => {
    const data = await contractPatchPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/comments/{commentId}/resolve', { spaceId: resolveSdkSpaceId(scopeId), docId, commentId } as never, { resolved, spaceId: resolveReviewScope(scopeId) } as never) as { comment: PageComment };
    return data.comment;
  },
};

export const suggestions = {
  getSuggestions: async (docId: string, status?: SuggestionStatus, scopeId?: string): Promise<PageSuggestion[]> => {
    if (!docId) return [];
    try {
      const data = await contractGetPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/suggestions', { spaceId: resolveSdkSpaceId(scopeId), docId } as never, { params: { status }, silent: true }) as { suggestions: PageSuggestion[] };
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
      ? await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/suggestions', { spaceId: resolveSdkSpaceId(payload.spaceId), docId: pageId } as never, scopedBody as never, {
            ...(Object.keys(resolvedHeaders).length > 0 ? { headers: resolvedHeaders } : {}),
            ...(resolvedIdempotencyKey ? { idempotencyKey: resolvedIdempotencyKey } : {}),
            ...(silent !== undefined ? { silent } : {}),
          }) as { suggestion: PageSuggestion }
      : await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/suggestions', { spaceId: resolveSdkSpaceId(payload.spaceId), docId: pageId } as never, scopedBody as never) as { suggestion: PageSuggestion };
    return data.suggestion;
  },

  acceptSuggestion: async (
    docId: string,
    suggestionId: string,
    scopeId?: string,
  ): Promise<{ ok: boolean; suggestion: PageSuggestion; page: Page }> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/suggestions/{suggestionId}/accept', { spaceId: resolveSdkSpaceId(scopeId), docId, suggestionId } as never, { spaceId: resolveReviewScope(scopeId) } as never) as { ok: boolean; suggestion: PageSuggestion; page: Page };
  },

  rejectSuggestion: async (
    docId: string,
    suggestionId: string,
    scopeId?: string,
  ): Promise<{ ok: boolean; suggestion: PageSuggestion }> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/suggestions/{suggestionId}/reject', { spaceId: resolveSdkSpaceId(scopeId), docId, suggestionId } as never, { spaceId: resolveReviewScope(scopeId) } as never) as { ok: boolean; suggestion: PageSuggestion };
  },

  acceptAllSuggestions: async (
    docId: string,
    scopeId?: string,
  ): Promise<{ ok: boolean; acceptedCount: number; page?: Page }> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/suggestions/batch-resolve', { spaceId: resolveSdkSpaceId(scopeId), docId } as never, { action: 'accept', spaceId: resolveReviewScope(scopeId) } as never) as { ok: boolean; acceptedCount: number; page?: Page };
  },

  rejectAllSuggestions: async (docId: string, scopeId?: string): Promise<{ ok: boolean; rejectedCount: number }> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/suggestions/batch-resolve', { spaceId: resolveSdkSpaceId(scopeId), docId } as never, { action: 'reject', spaceId: resolveReviewScope(scopeId) } as never) as { ok: boolean; rejectedCount: number };
  },

  acceptSelectedSuggestions: async (
    docId: string,
    suggestionIds: string[],
    scopeId?: string,
  ): Promise<{ ok: boolean; acceptedCount: number; page?: Page }> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/suggestions/batch-resolve', { spaceId: resolveSdkSpaceId(scopeId), docId } as never, { action: 'accept', suggestionIds, spaceId: resolveReviewScope(scopeId) } as never) as { ok: boolean; acceptedCount: number; page?: Page };
  },

  rejectSelectedSuggestions: async (
    docId: string,
    suggestionIds: string[],
    scopeId?: string,
  ): Promise<{ ok: boolean; rejectedCount: number }> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/suggestions/batch-resolve', { spaceId: resolveSdkSpaceId(scopeId), docId } as never, { action: 'reject', suggestionIds, spaceId: resolveReviewScope(scopeId) } as never) as { ok: boolean; rejectedCount: number };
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
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/suggestions/batch-resolve', { spaceId: resolveSdkSpaceId(scopeId), docId } as never, {
      ...payload,
      spaceId: resolveReviewScope(scopeId),
    } as never) as {
      ok: boolean;
      action: 'accept' | 'reject';
      resolvedCount: number;
      acceptedCount: number;
      rejectedCount: number;
      page?: Page;
    };
  },
};

export const review = {
  getReviewStatus: async (spaceId: string, docId: string): Promise<ReviewStatusResponse> => {
    return await contractGetPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/review-status', { spaceId: resolveSdkSpaceId(spaceId), docId } as never) as ReviewStatusResponse;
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
    try {
      return await contractGetPath('/api/v1/spaces/{spaceId}/pages/review-overview', { spaceId: resolveSdkSpaceId(spaceId) } as never, { params: { pageId }, silent: true }) as ProjectReviewOverviewResponseDto;
    } catch {
      return null;
    }
  },

  updateReviewStatus: async (
    spaceId: string,
    docId: string,
    payload: { status: ReviewStatus; notes?: string; deadline?: string },
  ): Promise<ReviewStatusResponse> => {
    return await contractPostPath('/api/v1/spaces/{spaceId}/pages/docs/{docId}/review-status', { spaceId: resolveSdkSpaceId(spaceId), docId } as never, { ...payload, spaceId: resolveReviewScope(spaceId) } as never) as ReviewStatusResponse;
  },
};
