'use client';

/**
 * Comments.tsx
 *
 * High-scale comment thread cards for the Review sidebar:
 * - CommentCard: zero-form/zero-mutation mount cost on tab open; mounts `<ReplyForm>`
 *   and `<CommentEditForm>` lazily only when the user interacts with a specific card.
 * - ReplyRow: memoized individual reply entry.
 */

import React, { useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  MoreVertical,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/shared/components/ui/dropdown-menu';
import type { PageComment, CommentReply } from '@/features/editor/domain/types/comment.types';
import type { MentionMember } from '@/features/editor/domain/collaboration/mention';
import { MentionRenderer } from './Badges';
import { formatReviewDate, resolveAuthorDisplay } from '@/features/editor/domain/collaboration/author-display';
import {
  CommentEditForm,
  NewCommentForm,
  ReplyForm,
  type NewCommentFormProps,
  type ReplyFormProps,
} from './CommentForms';
import { Button } from '@/shared/components/ui/button';

export { NewCommentForm, ReplyForm, type NewCommentFormProps, type ReplyFormProps };

interface ReplyRowProps {
  reply: CommentReply;
  commentId: string;
  pageId: string;
  projectId?: string;
  currentUserId?: string;
  onDeleteReply?: (pageId: string, commentId: string, replyId: string, projectId?: string) => void;
  isPending?: boolean;
  membersMap?: Map<string, MentionMember>;
}

const ReplyRow = React.memo(function ReplyRow({
  reply,
  commentId,
  pageId,
  projectId,
  currentUserId,
  onDeleteReply,
  isPending = false,
  membersMap,
}: ReplyRowProps) {
  const isAuthor = Boolean(
    currentUserId && (currentUserId === reply.author?.id || reply.userId === currentUserId),
  );

  const authorDisplay = useMemo(
    () => resolveAuthorDisplay(reply.author, membersMap, reply.userId),
    [reply, membersMap],
  );

  return (
    <div className="group flex flex-col py-1 text-xs">
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="size-2 rounded-full shrink-0"
            style={{ backgroundColor: authorDisplay.color }}
          />
          <span className="font-semibold text-foreground truncate text-12 leading-normal">
            {authorDisplay.name}
          </span>
          <span className="text-11 font-mono text-muted-foreground">
            {formatReviewDate(reply.createdAt)}
          </span>
        </div>
        {isAuthor && onDeleteReply && (
          <Button variant="ghost"
            type="button"
            onClick={() => onDeleteReply(pageId, commentId, reply.id, projectId)}
            disabled={isPending}
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0.5 text-inherit hover:bg-transparent whitespace-normal opacity-60 sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm transition-opacity text-muted-foreground hover:text-destructive p-0.5 cursor-pointer relative after:absolute after:-inset-1.5 after:content-['']"
            title="Delete reply"
            aria-label="Delete reply"
          >
            <Trash2 className="size-3" />
          </Button>
        )}
      </div>
      <div className="text-foreground text-xs mt-1 pl-3.5 whitespace-pre-wrap break-words">
        <MentionRenderer content={reply.content} />
      </div>
    </div>
  );
});

const REVIEW_CARD_CONTAINMENT_STYLE: React.CSSProperties = {
  contentVisibility: 'auto',
  containIntrinsicSize: 'auto 140px',
};

export interface CommentCardProps {
  comment: PageComment;
  pageId: string;
  projectId?: string;
  currentUserId?: string;
  onNavigate?: (line: number) => void;
  onToggleResolve?: (pageId: string, commentId: string, resolved: boolean, projectId?: string) => void;
  onDeleteComment?: (pageId: string, commentId: string, projectId?: string) => void;
  onDeleteReply?: (pageId: string, commentId: string, replyId: string, projectId?: string) => void;
  isResolving?: boolean;
  deletingReplyId?: string | null;
  isHighlighted?: boolean;
  members?: MentionMember[];
  membersMap?: Map<string, MentionMember>;
}

export const CommentCard = React.memo(function CommentCard({
  comment,
  pageId,
  projectId,
  currentUserId,
  onNavigate,
  onToggleResolve,
  onDeleteComment,
  onDeleteReply,
  isResolving = false,
  deletingReplyId = null,
  isHighlighted = false,
  members = [],
  membersMap,
}: CommentCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isReplyOpen, setIsReplyOpen] = useState(false);

  const authorId = comment.author?.id || comment.authorId || comment.createdById || comment.userId;
  const isAuthor = Boolean(currentUserId && authorId === currentUserId);

  const authorDisplay = useMemo(
    () => resolveAuthorDisplay(comment.author, membersMap, authorId),
    [comment.author, membersMap, authorId],
  );

  const isResolved = comment.status === 'resolved';
  const replies = comment.replies ?? [];
  const hasReplies = replies.length > 0;
  const [showAllReplies, setShowAllReplies] = useState(false);
  const COLLAPSE_THRESHOLD = 3;
  const hiddenRepliesCount =
    !showAllReplies && replies.length > COLLAPSE_THRESHOLD
      ? replies.length - 2
      : 0;
  const displayedReplies =
    hiddenRepliesCount > 0 ? replies.slice(replies.length - 2) : replies;

  const handleToggleStatus = () => {
    onToggleResolve?.(pageId, comment.id, !isResolved, projectId);
  };

  const handleDelete = () => {
    onDeleteComment?.(pageId, comment.id, projectId);
  };

  return (
    <div
      id={`comment-${comment.id}`}
      style={REVIEW_CARD_CONTAINMENT_STYLE}
      onClick={(e) => {
        if (comment.line == null || !onNavigate) return;
        if (
          e.target instanceof Element &&
          e.target.closest('button, input, textarea, a, [role="menuitem"]')
        ) {
          return;
        }
        onNavigate(comment.line);
      }}
      className={cn(
        'rounded-md border p-3 bg-card text-card-foreground mb-2.5 transition-colors duration-150',
        comment.line != null && onNavigate && 'cursor-pointer',
        isHighlighted
          ? 'border-primary ring-1 ring-primary/40'
          : 'border-border hover:border-border/80',
        isResolved && 'opacity-70',
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="size-2.5 rounded-full shrink-0"
            style={{ backgroundColor: authorDisplay.color }}
          />
          <span className="text-13 font-medium text-foreground truncate">
            {authorDisplay.name}
          </span>
          {isResolved && (
            <span className="text-10 font-medium px-1.5 py-0.5 rounded-sm bg-muted text-muted-foreground border border-border/50">
              Resolved
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {onToggleResolve && (
            <Button variant="ghost"
              type="button"
              onClick={handleToggleStatus}
              disabled={isResolving}
              title={isResolved ? 'Reopen comment' : 'Resolve comment'}
              aria-label={isResolved ? 'Reopen comment' : 'Resolve comment'}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-1 text-inherit whitespace-normal p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer relative after:absolute after:-inset-1.5 after:content-['']"
            >
              {isResolving && (
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              )}
              {!isResolving && isResolved && <RotateCcw className="size-3.5" />}
              {!isResolving && !isResolved && <Check className="size-3.5" />}
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost"
                type="button"
                aria-label="Comment options"
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-1 text-inherit whitespace-normal p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer relative after:absolute after:-inset-1.5 after:content-['']"
              >
                <MoreVertical className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-36 bg-popover border-border text-popover-foreground"
            >
              {comment.line != null && (
                <DropdownMenuItem
                  onClick={() => onNavigate?.(comment.line!)}
                  className="text-xs hover:bg-muted cursor-pointer"
                >
                  Jump to line {comment.line}
                </DropdownMenuItem>
              )}
              {isAuthor && (
                <>
                  <DropdownMenuItem
                    onClick={() => setIsEditing(true)}
                    className="text-xs hover:bg-muted cursor-pointer"
                  >
                    Edit comment
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleDelete}
                    className="text-xs text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                  >
                    Delete comment
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="text-12 font-mono text-muted-foreground mt-0.5 leading-normal">
        {formatReviewDate(comment.createdAt)}
      </div>

      {isEditing ? (
        <CommentEditForm
          commentId={comment.id}
          pageId={pageId}
          projectId={projectId}
          initialContent={comment.content}
          members={members}
          onCancel={() => setIsEditing(false)}
          onSaved={() => setIsEditing(false)}
        />
      ) : (
        <div className="text-13 text-foreground mt-1.5 font-normal leading-relaxed whitespace-pre-wrap break-words">
          <MentionRenderer content={comment.content} />
        </div>
      )}

      {hasReplies && (
        <div className="mt-2.5 pt-2 border-t border-border space-y-2">
          {hiddenRepliesCount > 0 && (
            <Button variant="ghost"
              type="button"
              onClick={() => setShowAllReplies(true)}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit hover:bg-transparent whitespace-normal text-11 font-medium text-primary hover:underline cursor-pointer"
            >
              Show {hiddenRepliesCount} earlier {hiddenRepliesCount === 1 ? 'reply' : 'replies'}
            </Button>
          )}
          {showAllReplies && replies.length > COLLAPSE_THRESHOLD && (
            <Button variant="ghost"
              type="button"
              onClick={() => setShowAllReplies(false)}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit hover:bg-transparent whitespace-normal text-11 font-medium text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Hide earlier replies
            </Button>
          )}
          {displayedReplies.map((reply: CommentReply) => (
            <ReplyRow
              key={reply.id}
              reply={reply}
              commentId={comment.id}
              pageId={pageId}
              projectId={projectId}
              currentUserId={currentUserId}
              onDeleteReply={onDeleteReply}
              isPending={deletingReplyId === reply.id}
              membersMap={membersMap}
            />
          ))}
        </div>
      )}

      {!isResolved &&
        (isReplyOpen ? (
          <ReplyForm
            commentId={comment.id}
            pageId={pageId}
            projectId={projectId}
            autoFocus
            onCancel={() => setIsReplyOpen(false)}
          />
        ) : (
          <Button variant="ghost"
            type="button"
            onClick={() => setIsReplyOpen(true)}
            onFocus={() => setIsReplyOpen(true)}
            aria-label="Reply to comment"
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 text-inherit justify-start whitespace-normal hover:bg-background mt-2.5 flex w-full h-8 items-center px-2.5 rounded-md border border-input bg-background text-xs text-muted-foreground hover:border-border hover:text-foreground transition-colors cursor-text text-left"
          >
            Reply...
          </Button>
        ))}
    </div>
  );
});
