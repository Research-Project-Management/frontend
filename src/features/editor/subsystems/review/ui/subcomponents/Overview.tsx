'use client';

/**
 * Overview.tsx
 *
 * Cohesive multi-file overview views for the Review sidebar:
 * - OverviewView: Project-wide comments & suggestions aggregated across files
 * - OverviewFileGroup: Collapsible per-file group of review items
 */

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, Loader2 } from 'lucide-react';
import { usePageStore } from '@/features/editor/core';
import { pagesService } from '@/features/editor/core/sdk';
import { usePageComments } from '../../hooks/useComments';
import {
  usePageSuggestions,
  useAcceptSuggestion,
  useRejectSuggestion,
} from '../../hooks/useSuggestions';
import type { MentionMember } from '@/features/editor/domain/collaboration/mention';
import type { PageComment } from '@/features/editor/domain/types/comment.types';
import type { PageSuggestion } from '@/features/editor/domain/types/suggestion.types';
import { CommentCard } from './Comments';
import { SuggestionCard } from './Suggestions';
import { EmptyReviewState } from './Nav';
import { Button } from '@/shared/components/ui/button';

const EMPTY_COMMENTS: readonly PageComment[] = Object.freeze([]);
const EMPTY_SUGGESTIONS: readonly PageSuggestion[] = Object.freeze([]);

function countVisibleItemsForFile(
  comments: readonly PageComment[],
  suggestions: readonly PageSuggestion[],
  showResolved: boolean,
): number {
  let count = 0;
  if (showResolved) {
    count += comments.length + suggestions.length;
    return count;
  }
  for (const c of comments) {
    if (c.status === 'open') count++;
  }
  for (const s of suggestions) {
    if (s.status === 'pending') count++;
  }
  return count;
}

interface OverviewFileGroupProps {
  file: { id: string; title: string };
  currentUserId?: string;
  projectId?: string;
  showResolved: boolean;
  onNavigateToFile: (fileId: string, line?: number) => void;
  onToggleResolveComment?: (pageId: string, commentId: string, resolved: boolean, projectId?: string) => void;
  onDeleteComment?: (pageId: string, commentId: string, projectId?: string) => void;
  onDeleteReply?: (pageId: string, commentId: string, replyId: string, projectId?: string) => void;
  resolvingCommentId?: string | null;
  deletingReplyId?: string | null;
  members: MentionMember[];
  membersMap?: Map<string, MentionMember>;
  onCountReport?: (fileId: string, visibleCount: number, resolvedCount: number) => void;
  preloadedComments?: readonly PageComment[];
  preloadedSuggestions?: readonly PageSuggestion[];
  isPreloadedLoading?: boolean;
}

const OverviewFileGroup = React.memo(function OverviewFileGroup({
  file,
  currentUserId,
  projectId,
  showResolved,
  onNavigateToFile,
  onToggleResolveComment,
  onDeleteComment,
  onDeleteReply,
  resolvingCommentId = null,
  deletingReplyId = null,
  members,
  membersMap,
  onCountReport,
  preloadedComments,
  preloadedSuggestions,
  isPreloadedLoading,
}: OverviewFileGroupProps) {
  const hasPreloaded =
    Boolean(isPreloadedLoading) ||
    (preloadedComments !== undefined && preloadedSuggestions !== undefined);
  const { data: fetchedComments, isLoading: isCommentsLoading } = usePageComments(
    hasPreloaded ? '' : file.id,
  );
  const { data: fetchedSuggestions, isLoading: isSuggestionsLoading } = usePageSuggestions(
    hasPreloaded ? '' : file.id,
  );
  const comments = preloadedComments ?? fetchedComments ?? EMPTY_COMMENTS;
  const suggestions = preloadedSuggestions ?? fetchedSuggestions ?? EMPTY_SUGGESTIONS;
  const isLoading = hasPreloaded
    ? Boolean(isPreloadedLoading)
    : isCommentsLoading || isSuggestionsLoading;
  const acceptMutation = useAcceptSuggestion();
  const rejectMutation = useRejectSuggestion();
  const acceptMutate = acceptMutation.mutate;
  const rejectMutate = rejectMutation.mutate;
  const acceptingId = acceptMutation.isPending ? (acceptMutation.variables?.suggestionId ?? null) : null;
  const rejectingId = rejectMutation.isPending ? (rejectMutation.variables?.suggestionId ?? null) : null;

  const handleNavigateLine = useCallback(
    (line: number) => onNavigateToFile(file.id, line),
    [file.id, onNavigateToFile],
  );
  const handleAccept = useCallback(
    (suggId: string) => acceptMutate({ pageId: file.id, suggestionId: suggId }),
    [file.id, acceptMutate],
  );
  const handleReject = useCallback(
    (suggId: string) => rejectMutate({ pageId: file.id, suggestionId: suggId }),
    [file.id, rejectMutate],
  );

  const openComments = useMemo(
    () => comments.filter((c: PageComment) => c.status === 'open'),
    [comments],
  );
  const resolvedComments = useMemo(
    () => comments.filter((c: PageComment) => c.status === 'resolved'),
    [comments],
  );
  const pendingSuggestions = useMemo(
    () => suggestions.filter((s: PageSuggestion) => s.status === 'pending'),
    [suggestions],
  );

  const fileResolvedCount = resolvedComments.length;
  const visibleComments = showResolved ? comments : openComments;
  const visibleSuggestions = showResolved ? suggestions : pendingSuggestions;
  const totalVisibleCount = visibleComments.length + visibleSuggestions.length;

  useEffect(() => {
    onCountReport?.(file.id, totalVisibleCount, fileResolvedCount);
  }, [file.id, totalVisibleCount, fileResolvedCount, onCountReport]);

  if (isLoading) {
    return (
      <div className="border-b border-border px-3.5 py-2.5 flex items-center justify-between text-xs text-muted-foreground">
        <span className="truncate">{file.title}</span>
        <Loader2 className="size-3 animate-spin motion-reduce:animate-none text-muted-foreground" />
      </div>
    );
  }

  if (totalVisibleCount === 0) {
    return null;
  }

  return (
    <section className="py-1">
      <Button variant="ghost"
        type="button"
        aria-label={`Jump to file ${file.title}`}
        onClick={() => onNavigateToFile(file.id)}
        className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-3 group sticky top-0 z-10 w-full flex items-center gap-1.5 px-3 py-1.5 bg-background/95 backdrop-blur-xs hover:bg-muted/50 cursor-pointer transition-colors text-left outline-none focus-visible:ring-1 focus-visible:ring-border min-w-0"
      >
        <FileText
          className="size-3.5 text-muted-foreground group-hover:text-foreground shrink-0 transition-colors"
          strokeWidth={1.5}
        />
        <span className="text-12 font-mono font-medium text-muted-foreground group-hover:text-foreground truncate transition-colors min-w-0 flex-1">
          {file.title}
        </span>
      </Button>

      <div className="flex flex-col gap-2 px-3 pt-1 pb-2.5">
        {visibleSuggestions.map((s: PageSuggestion) => (
          <SuggestionCard
            key={s.id}
            suggestion={s}
            onNavigate={handleNavigateLine}
            onAccept={handleAccept}
            onReject={handleReject}
            isAccepting={acceptingId === s.id}
            isRejecting={rejectingId === s.id}
            membersMap={membersMap}
          />
        ))}

        {visibleComments.map((comment: PageComment) => (
          <CommentCard
            key={comment.id}
            comment={comment}
            pageId={file.id}
            projectId={projectId}
            currentUserId={currentUserId}
            onNavigate={comment.line != null ? handleNavigateLine : undefined}
            onToggleResolve={onToggleResolveComment}
            onDeleteComment={onDeleteComment}
            onDeleteReply={onDeleteReply}
            isResolving={resolvingCommentId === comment.id}
            deletingReplyId={deletingReplyId}
            members={members}
            membersMap={membersMap}
          />
        ))}
      </div>
    </section>
  );
});

export interface OverviewViewProps {
  files: Array<{ id: string; title: string }>;
  currentUserId?: string;
  projectId?: string;
  showResolved: boolean;
  onNavigateToFile: (fileId: string, line?: number) => void;
  onToggleResolveComment?: (pageId: string, commentId: string, resolved: boolean, projectId?: string) => void;
  onDeleteComment?: (pageId: string, commentId: string, projectId?: string) => void;
  onDeleteReply?: (pageId: string, commentId: string, replyId: string, projectId?: string) => void;
  resolvingCommentId?: string | null;
  deletingReplyId?: string | null;
  members: MentionMember[];
  membersMap?: Map<string, MentionMember>;
  onOverviewResolvedCount?: (count: number) => void;
}

export function OverviewView({
  files,
  currentUserId,
  projectId,
  showResolved,
  onNavigateToFile,
  onToggleResolveComment,
  onDeleteComment,
  onDeleteReply,
  resolvingCommentId,
  deletingReplyId,
  members,
  membersMap,
  onOverviewResolvedCount,
}: OverviewViewProps) {
  const [fileCounts, setFileCounts] = useState<Record<string, { visible: number; resolved: number }>>({});
  const rootPageId = usePageStore((s) => s.rootPageId);
  const overviewTargetId = rootPageId || projectId || '';
  const isPageScope = Boolean(rootPageId);

  const { data: overviewData, isLoading: isOverviewLoading } = useQuery({
    queryKey: ['review-overview', overviewTargetId, isPageScope ? 'page' : 'project'],
    queryFn: () =>
      pagesService.review.getProjectOverview(overviewTargetId, {
        isPageScope,
      }),
    enabled: Boolean(overviewTargetId),
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });

  const overviewByDocId = useMemo(() => {
    if (!overviewData?.files) return null;
    const map = new Map<
      string,
      { comments: readonly PageComment[]; suggestions: readonly PageSuggestion[] }
    >();
    for (const f of overviewData.files) {
      map.set(f.docId, {
        comments: f.comments ? (f.comments) : EMPTY_COMMENTS,
        suggestions: f.suggestions ? (f.suggestions) : EMPTY_SUGGESTIONS,
      });
    }
    return map;
  }, [overviewData]);

  const handleCountReport = useCallback((fileId: string, visible: number, resolved: number) => {
    setFileCounts((prev) => {
      if (prev[fileId]?.visible === visible && prev[fileId]?.resolved === resolved) {
        return prev;
      }
      return { ...prev, [fileId]: { visible, resolved } };
    });
  }, []);

  const totalResolved = useMemo(() => {
    if (overviewData?.files) {
      let count = 0;
      for (const f of overviewData.files) {
        const list = (f.comments as readonly PageComment[] | undefined) ?? EMPTY_COMMENTS;
        for (const c of list) {
          if (c.status === 'resolved') count++;
        }
      }
      return count;
    }
    return Object.values(fileCounts).reduce((acc, curr) => acc + curr.resolved, 0);
  }, [overviewData, fileCounts]);

  useEffect(() => {
    onOverviewResolvedCount?.(totalResolved);
  }, [totalResolved, onOverviewResolvedCount]);

  const isLoadingPreloaded = Boolean(overviewTargetId) && isOverviewLoading;

  const filesToRender = useMemo(() => {
    if (!overviewByDocId || isLoadingPreloaded) return files;
    return files.filter((file) => {
      const preloaded = overviewByDocId.get(file.id);
      if (!preloaded) return false;
      return (
        countVisibleItemsForFile(preloaded.comments, preloaded.suggestions, showResolved) > 0
      );
    });
  }, [files, overviewByDocId, isLoadingPreloaded, showResolved]);

  const isAllLoadedAndEmpty = useMemo(() => {
    if (files.length === 0) return true;
    if (isLoadingPreloaded) return false;
    if (overviewByDocId) {
      return filesToRender.length === 0;
    }
    const allReported = files.every((f) => fileCounts[f.id] !== undefined);
    if (!allReported) return false;
    const reportedVisible = files.reduce((sum, f) => sum + (fileCounts[f.id]?.visible ?? 0), 0);
    return reportedVisible === 0;
  }, [files, isLoadingPreloaded, overviewByDocId, filesToRender.length, fileCounts]);

  if (files.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto min-h-0 p-3 flex items-center justify-center">
        <EmptyReviewState />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto min-h-0 sidebar-scrollbar divide-y divide-border/60">
      {isAllLoadedAndEmpty && (
        <div className="h-full p-3 border-b-0 flex items-center justify-center">
          {totalResolved > 0 && !showResolved ? (
            <EmptyReviewState
              title="No open comments or suggestions"
              subtitle="All comments and suggestions have been resolved."
            />
          ) : (
            <EmptyReviewState />
          )}
        </div>
      )}
      {filesToRender.map((file) => {
        const preloaded = overviewByDocId?.get(file.id);
        return (
          <OverviewFileGroup
            key={file.id}
            file={file}
            currentUserId={currentUserId}
            projectId={projectId}
            showResolved={showResolved}
            onNavigateToFile={onNavigateToFile}
            onToggleResolveComment={onToggleResolveComment}
            onDeleteComment={onDeleteComment}
            onDeleteReply={onDeleteReply}
            resolvingCommentId={resolvingCommentId}
            deletingReplyId={deletingReplyId}
            members={members}
            membersMap={membersMap}
            onCountReport={overviewByDocId ? undefined : handleCountReport}
            preloadedComments={
              overviewByDocId ? (preloaded?.comments ?? EMPTY_COMMENTS) : undefined
            }
            preloadedSuggestions={
              overviewByDocId ? (preloaded?.suggestions ?? EMPTY_SUGGESTIONS) : undefined
            }
            isPreloadedLoading={isLoadingPreloaded}
          />
        );
      })}
    </div>
  );
}
