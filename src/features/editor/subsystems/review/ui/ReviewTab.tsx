'use client';

import React from 'react';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { useEffectiveSessionMode } from '@/features/editor/core/store/editor.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import { useReviewState } from '../hooks/useReviewState';
import {
  useDeleteComment,
  useDeleteReply,
  useInfiniteResolvedComments,
  useResolveComment,
} from '../hooks/useComments';
import {
  ReviewHeader,
  ReviewBottomNav,
  EmptyReviewState,
} from './subcomponents/Nav';
import {
  CommentCard,
  NewCommentForm,
} from './subcomponents/Comments';
import {
  SuggestionCard,
  SuggestionBulkActions,
} from './subcomponents/Suggestions';
import { OverviewView } from './subcomponents/Overview';
import { ReviewStatusBar } from './subcomponents/ReviewStatusBar';

export const ReviewTab = React.memo(function ReviewTab({ onClose }: { onClose?: () => void }) {
  const effectiveSession = useEffectiveSessionMode();
  const isReadOnly = isEffectiveSessionReadOnly(effectiveSession);
  const isStatusLocked =
    effectiveSession.mode === 'viewing' &&
    effectiveSession.lockReason === 'server-revoked';
  const {
    pageId,
    rootPageId,
    projectId,
    currentFileName,
    user,
    scope,
    setScope,
    showResolved,
    activeResolvedCount,
    highlightId,
    showAddForm,
    setShowAddForm,
    commentLine,
    commentLineEnd,
    mentionMembers,
    membersMap,
    comments,
    visibleComments,
    visibleSuggestions,
    pendingSuggestions,
    totalVisibleItems,
    totalAllItems,
    allProjectFiles,
    isCommentsLoading,
    isSuggestionsLoading,
    isCommentsError,
    isSuggestionsError,
    commentsError,
    suggestionsError,
    acceptAllMutation,
    rejectAllMutation,
    pendingSuggestionId,
    pendingSuggestionAction,
    handleAcceptSuggestion,
    handleRejectSuggestion,
    handleNavigateToLine,
    handleNavigateToFileAndLine,
    setOverviewResolvedCount,
  } = useReviewState();

  const resolveCommentMutation = useResolveComment();
  const deleteCommentMutation = useDeleteComment();
  const deleteReplyMutation = useDeleteReply();
  const resolveCommentMutate = resolveCommentMutation.mutate;
  const deleteCommentMutate = deleteCommentMutation.mutate;
  const deleteReplyMutate = deleteReplyMutation.mutate;

  const resolvingCommentId = resolveCommentMutation.isPending
    ? (resolveCommentMutation.variables?.commentId ?? null)
    : null;
  const deletingReplyId = deleteReplyMutation.isPending
    ? (deleteReplyMutation.variables?.replyId ?? null)
    : null;

  const handleToggleResolveComment = React.useCallback(
    (targetPageId: string, commentId: string, resolved: boolean, targetProjectId?: string) => {
      resolveCommentMutate({
        pageId: targetPageId,
        commentId,
        resolved,
        projectId: targetProjectId,
      });
    },
    [resolveCommentMutate],
  );

  const handleDeleteCommentCard = React.useCallback(
    (targetPageId: string, commentId: string, targetProjectId?: string) => {
      deleteCommentMutate({ pageId: targetPageId, commentId, projectId: targetProjectId });
    },
    [deleteCommentMutate],
  );

  const handleDeleteReplyCard = React.useCallback(
    (targetPageId: string, commentId: string, replyId: string, targetProjectId?: string) => {
      deleteReplyMutate({ pageId: targetPageId, commentId, replyId, projectId: targetProjectId });
    },
    [deleteReplyMutate],
  );

  const [resolvedPopoverOpen, setResolvedPopoverOpen] = React.useState(false);
  const resolvedInfiniteQuery = useInfiniteResolvedComments(
    pageId ?? null,
    resolvedPopoverOpen,
    20,
  );
  const resolvedComments = React.useMemo(() => {
    const pages = resolvedInfiniteQuery.data?.pages;
    if (pages && pages.length > 0) {
      return pages.flatMap((p) => p.comments);
    }
    return comments.filter((c) => c.status === 'resolved');
  }, [resolvedInfiniteQuery.data?.pages, comments]);

  const fileNamesById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const f of allProjectFiles) {
      if (f.id && f.title) map.set(f.id, f.title);
    }
    if (pageId && currentFileName && !map.has(pageId)) {
      map.set(pageId, currentFileName);
    }
    return map;
  }, [allProjectFiles, pageId, currentFileName]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-background text-foreground select-none">
      {/* ── Top Header ── */}
      <ReviewHeader
        activeResolvedCount={activeResolvedCount}
        resolvedComments={resolvedComments}
        hasMoreResolved={resolvedInfiniteQuery.hasNextPage}
        isLoadingMoreResolved={resolvedInfiniteQuery.isFetchingNextPage}
        onLoadMoreResolved={() => {
          void resolvedInfiniteQuery.fetchNextPage();
        }}
        onResolvedPopoverOpenChange={setResolvedPopoverOpen}
        currentFileName={currentFileName}
        currentUserId={user?.id}
        scope={scope}
        fileNamesById={fileNamesById}
        onReopenComment={(commentId) => {
          if (pageId) {
            resolveCommentMutate({
              pageId,
              commentId,
              resolved: false,
              projectId,
            });
          }
        }}
        onDeleteComment={(commentId) => {
          if (pageId) {
            deleteCommentMutate({ pageId, commentId, projectId });
          }
        }}
        onClose={onClose}
      />

      <ReviewStatusBar
        docId={rootPageId || pageId}
        spaceId={projectId}
        disabled={isStatusLocked}
      />

      {/* ── Content View Area ── */}
      {isCommentsError || isSuggestionsError ? (
        <div className="flex-1 overflow-y-auto p-4 flex flex-col items-center justify-center">
          <WorkspaceErrorState
            isCompact
            title="Unable to load reviews"
            description="An issue occurred while loading comments and suggestions."
            error={commentsError || suggestionsError || new Error('Review data load failed')}
          />
        </div>
      ) : scope === 'current' ? (
        <div className="flex flex-1 flex-col overflow-hidden min-h-0">
          {/* Bulk Actions for Pending Suggestions */}
          {!isReadOnly && (
            <SuggestionBulkActions
              count={pendingSuggestions.length}
              onRejectAll={() => {
                if (pageId) {
                  rejectAllMutation.mutate({ pageId });
                }
              }}
              onAcceptAll={() => {
                if (pageId) {
                  acceptAllMutation.mutate({ pageId });
                }
              }}
              isRejecting={rejectAllMutation.isPending}
              isAccepting={acceptAllMutation.isPending}
            />
          )}

          {/* Add comment form */}
          {showAddForm && pageId && (
            <NewCommentForm
              pageId={pageId}
              projectId={projectId}
              initialLine={commentLine}
              initialLineEnd={commentLineEnd}
              members={mentionMembers}
              onClose={() => setShowAddForm(false)}
            />
          )}

          {/* Main Feed */}
          <div className="flex-1 overflow-y-auto min-h-0 p-3">
            {isCommentsLoading || isSuggestionsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-md border border-border/60 bg-card space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Skeleton className="size-5 rounded-full shrink-0" />
                        <Skeleton className="h-3.5 w-24 rounded-sm" />
                      </div>
                      <Skeleton className="h-3 w-10 rounded-sm" />
                    </div>
                    <Skeleton className="h-3.5 w-full rounded-sm" />
                    <Skeleton className="h-3.5 w-2/3 rounded-sm" />
                  </div>
                ))}
              </div>
            ) : totalAllItems === 0 ? (
              showAddForm ? null : <EmptyReviewState />
            ) : totalVisibleItems === 0 ? (
              <EmptyReviewState
                title="No open comments or suggestions"
                subtitle="All comments and suggestions have been resolved."
              />
            ) : (
              <div className="flex flex-col">
                {/* Suggestions (Track Changes) */}
                {visibleSuggestions.map((s) => (
                  <SuggestionCard
                    key={s.id}
                    suggestion={s}
                    onNavigate={handleNavigateToLine}
                    onAccept={handleAcceptSuggestion}
                    onReject={handleRejectSuggestion}
                    isAccepting={pendingSuggestionAction === 'accept' && pendingSuggestionId === s.id}
                    isRejecting={pendingSuggestionAction === 'reject' && pendingSuggestionId === s.id}
                    isHighlighted={highlightId === s.id}
                    membersMap={membersMap}
                  />
                ))}

                {/* Comments */}
                <div className="flex flex-col">
                  {visibleComments.map((comment) => (
                    <CommentCard
                      key={comment.id}
                      comment={comment}
                      pageId={pageId!}
                      projectId={projectId}
                      currentUserId={user?.id}
                      onNavigate={comment.line != null ? handleNavigateToLine : undefined}
                      onToggleResolve={handleToggleResolveComment}
                      onDeleteComment={handleDeleteCommentCard}
                      onDeleteReply={handleDeleteReplyCard}
                      isResolving={resolvingCommentId === comment.id}
                      deletingReplyId={deletingReplyId}
                      isHighlighted={highlightId === comment.id}
                      members={mentionMembers}
                      membersMap={membersMap}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ── Scope: Overview View ── */
        <OverviewView
          files={allProjectFiles}
          currentUserId={user?.id}
          projectId={projectId}
          showResolved={showResolved}
          onNavigateToFile={handleNavigateToFileAndLine}
          onToggleResolveComment={handleToggleResolveComment}
          onDeleteComment={handleDeleteCommentCard}
          onDeleteReply={handleDeleteReplyCard}
          resolvingCommentId={resolvingCommentId}
          deletingReplyId={deletingReplyId}
          members={mentionMembers}
          membersMap={membersMap}
          onOverviewResolvedCount={setOverviewResolvedCount}
        />
      )}

      {/* ── Bottom Navigation Tabs: Current file vs Overview ── */}
      <ReviewBottomNav scope={scope} onScopeChange={setScope} />
    </div>
  );
});
