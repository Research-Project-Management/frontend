'use client';

import React, { useEffect, useState, useRef, useMemo } from "react";
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { Textarea } from '@/shared/components/ui/textarea';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import { SmilePlus } from "lucide-react";
import { cn } from "@/shared/lib/utils";

const URL_REGEX = /(https?:\/\/[^\s]+)/g;
const TOKEN_REGEX = /(@\[[^\]]+\]\([^)]+\)|`[^`]+`)/g;
const MENTION_MATCH = /^@\[([^\]]+)\]\(([^)]+)\)$/;

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderFormattedText(text: string, prefix: string) {
  if (!text) return null;
  const parts = text.split(TOKEN_REGEX);
  return parts.map((part, idx) => {
    if (!part) return null;
    const mentionMatch = part.match(MENTION_MATCH);
    if (mentionMatch) {
      const name = mentionMatch[1];
      return (
        <span
          key={`${prefix}-mention-${idx}`}
          className="inline-flex items-center px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium text-11 align-baseline mx-0.5"
        >
          @{name}
        </span>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${prefix}-code-${idx}`}
          className="px-1 py-0.5 rounded bg-muted font-mono text-11 text-foreground border border-border/50 mx-0.5"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={`${prefix}-txt-${idx}`}>{part}</span>;
  });
}

function renderCommentContent(
  content: string,
  attachmentLinks: Array<{ name: string; url: string }> = []
) {
  const nameToUrl = new Map(
    attachmentLinks
      .filter((item) => item?.name && item?.url)
      .map((item) => [item.name, item.url])
  );

  const attachmentNames = Array.from(nameToUrl.keys()).sort((a, b) => b.length - a.length);
  const attachmentRegex =
    attachmentNames.length > 0
      ? new RegExp(`(${attachmentNames.map(escapeRegExp).join("|")})`, "g")
      : null;
  const lines = content.split("\n");

  return lines.map((line, lineIndex) => {
    const segments = attachmentRegex ? line.split(attachmentRegex) : [line];

    return (
      <span key={`line-${lineIndex}`}>
        {segments.map((segment, segmentIndex) => {
          const matchedAttachmentUrl = nameToUrl.get(segment);
          if (matchedAttachmentUrl) {
            return (
              <a
                key={`file-${lineIndex}-${segmentIndex}`}
                href={matchedAttachmentUrl}
                target="_blank"
                rel="noreferrer"
                className="text-foreground underline decoration-foreground decoration-1 underline-offset-2 hover:text-foreground font-medium"
              >
                {segment}
              </a>
            );
          }

          return segment.split(URL_REGEX).map((part, urlIndex) => {
            if (/^https?:\/\/\S+$/.test(part)) {
              return (
                <a
                  key={`url-${lineIndex}-${segmentIndex}-${urlIndex}`}
                  href={part}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline decoration-primary decoration-1 underline-offset-2 hover:underline"
                >
                  {part}
                </a>
              );
            }

            return (
              <React.Fragment key={`fmt-${lineIndex}-${segmentIndex}-${urlIndex}`}>
                {renderFormattedText(part, `p-${lineIndex}-${segmentIndex}-${urlIndex}`)}
              </React.Fragment>
            );
          });
        })}
        {lineIndex < lines.length - 1 ? <br /> : null}
      </span>
    );
  });
}

import type {
  ActivityEntry,
  ActivitiesProps,
  ActivityTab,
} from '@/features/projects/project-id/work-items/types/item.types';

export type {
  ActivityEntry,
  ActivitiesProps,
  ActivityTab,
};

export function Activities({
  commentText,
  setCommentText,
  commentTextareaRef: passedRef,
  onSaveComment,
  onUpdateComment,
  onDeleteComment,
  onReactComment,
  attachmentLinks = [],
  commentFocusToken = 0,
  commentCaretPosition = 0,
  onCommentCaretChange,
  canComment = true,
  isSavingComment = false,
  isUpdatingComment = false,
  showDetailActivity: _showDetailActivity,
  setShowDetailActivity: _setShowDetailActivity,
  activityLoading = false,
  activityError = false,
  activities,
  isReadOnly = false,
}: ActivitiesProps) {
  const [activeTab, setActiveTab] = useState<ActivityTab>("all");
  const [showCommentActions, setShowCommentActions] = useState(false);
  const [isCommentSubmitRequested, setIsCommentSubmitRequested] = useState(false);
  const [isEditCommentSubmitRequested, setIsEditCommentSubmitRequested] = useState(false);
  const [editSubmittingCommentId, setEditSubmittingCommentId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [deleteCommentId, setDeleteCommentId] = useState<string | null>(null);
  const [reactionPickerCommentId, setReactionPickerCommentId] = useState<string | null>(null);
  const [isDeleteCommentRunning, setIsDeleteCommentRunning] = useState(false);
  const localTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const commentTextareaRef = passedRef ?? localTextareaRef;
  const lastHandledFocusTokenRef = useRef(commentFocusToken);
  const hasObservedEditUpdatePendingRef = useRef(false);

  const reactionOptions = ["👍", "❤️", "😆", "😮", "😢", "😡"];

  const filteredActivities = useMemo(() => {
    if (activeTab === "all") return activities;
    if (activeTab === "comments") return activities.filter((a) => a.kind === "comment");
    if (activeTab === "activity" || activeTab === "history") {
      return activities.filter((a) => a.kind !== "comment");
    }
    return activities;
  }, [activities, activeTab]);

  const commentCount = useMemo(() => {
    return activities.filter((a) => a.kind === "comment").length;
  }, [activities]);

  const activityCount = useMemo(() => {
    return activities.filter((a) => a.kind !== "comment").length;
  }, [activities]);

  const handleSaveComment = () => {
    const trimmedComment = commentText.trim();
    if (!trimmedComment || isSavingComment) return;
    setIsCommentSubmitRequested(true);
    onSaveComment(trimmedComment);
  };

  const handleCancelComment = () => {
    setCommentText("");
    setShowCommentActions(false);
    onCommentCaretChange?.(0);
  };

  const handleStartEditComment = (commentId: string, content: string) => {
    hasObservedEditUpdatePendingRef.current = false;
    setIsEditCommentSubmitRequested(false);
    setEditSubmittingCommentId(null);
    setEditingCommentId(commentId);
    setEditingCommentText(content);
  };

  const handleSaveEditedComment = () => {
    const trimmedComment = editingCommentText.trim();
    if (!editingCommentId || !trimmedComment || isUpdatingComment) return;

    hasObservedEditUpdatePendingRef.current = false;
    setIsEditCommentSubmitRequested(true);
    setEditSubmittingCommentId(editingCommentId);
    onUpdateComment(editingCommentId, trimmedComment);
  };

  const handleCancelEditComment = () => {
    if (isUpdatingComment && isEditCommentSubmitRequested) return;
    hasObservedEditUpdatePendingRef.current = false;
    setIsEditCommentSubmitRequested(false);
    setEditSubmittingCommentId(null);
    setEditingCommentId(null);
    setEditingCommentText("");
  };

  const handleConfirmDeleteComment = () => {
    if (!deleteCommentId || isDeleteCommentRunning) return;
    setIsDeleteCommentRunning(true);
    onDeleteComment(deleteCommentId);
    setReactionPickerCommentId((current) => (current === deleteCommentId ? null : current));
    if (editingCommentId === deleteCommentId) {
      handleCancelEditComment();
    }
    setDeleteCommentId(null);
    setIsDeleteCommentRunning(false);
  };

  const handlePickReaction = (commentId: string, emoji: string) => {
    onReactComment(commentId, emoji);
    setReactionPickerCommentId(null);
  };

  useEffect(() => {
    if (!canComment || !commentTextareaRef.current) return;
    if (commentFocusToken === lastHandledFocusTokenRef.current) return;

    lastHandledFocusTokenRef.current = commentFocusToken;
    commentTextareaRef.current.focus();
    const clamped = Math.max(0, Math.min(commentCaretPosition, commentTextareaRef.current.value.length));
    commentTextareaRef.current.setSelectionRange(clamped, clamped);
  }, [commentFocusToken, canComment, commentCaretPosition, commentTextareaRef]);

  useEffect(() => {
    if (!isCommentSubmitRequested || isSavingComment) return;
    setCommentText("");
    setShowCommentActions(false);
    setIsCommentSubmitRequested(false);
    onCommentCaretChange?.(0);
  }, [isCommentSubmitRequested, isSavingComment, onCommentCaretChange, setCommentText]);

  useEffect(() => {
    if (!isEditCommentSubmitRequested) {
      hasObservedEditUpdatePendingRef.current = false;
      return;
    }

    if (isUpdatingComment) {
      hasObservedEditUpdatePendingRef.current = true;
      return;
    }

    if (!hasObservedEditUpdatePendingRef.current) return;

    setEditingCommentId(null);
    setEditingCommentText("");
    setIsEditCommentSubmitRequested(false);
    setEditSubmittingCommentId(null);
  }, [isEditCommentSubmitRequested, isUpdatingComment]);

  const effectiveTab = activeTab === "history" ? "activity" : activeTab;
  const showCommentComposer = effectiveTab !== "activity";
  const isComposerExpanded = showCommentActions || Boolean(commentText.trim());
  const tabTriggerClass =
    "h-6 px-2.5 py-0.5 rounded-md text-11 border-0 shadow-none bg-transparent text-muted-foreground font-normal hover:text-foreground hover:bg-muted/50 data-[state=active]:bg-muted data-[state=active]:text-foreground data-[state=active]:font-medium dark:data-[state=active]:bg-muted dark:data-[state=active]:border-transparent cursor-pointer gap-1";

  return (
    <div className="w-full flex flex-col space-y-3">
      {/* Filter Tabs Header (frameless pills: active = muted pill, inactive = plain text) */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span className="text-12 font-medium text-foreground tracking-tight">Activity</span>
        <Tabs
          value={effectiveTab}
          onValueChange={(value) => setActiveTab(value as ActivityTab)}
        >
          <TabsList className="h-7 p-0 bg-transparent gap-1 rounded-none border-0 shadow-none">
            <TabsTrigger value="all" className={tabTriggerClass}>
              All
            </TabsTrigger>
            <TabsTrigger value="comments" className={tabTriggerClass}>
              <span>Comments</span>
              {commentCount > 0 && (
                <span className="text-10 text-muted-foreground font-mono tabular-nums">{commentCount}</span>
              )}
            </TabsTrigger>
            <TabsTrigger value="activity" className={tabTriggerClass}>
              <span>Updates</span>
              {activityCount > 0 && (
                <span className="text-10 text-muted-foreground font-mono tabular-nums">{activityCount}</span>
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Write Comment Box (shown only on All & Comments tabs, omitted on Updates) */}
      {showCommentComposer && (
        <div className="space-y-2">
          <Textarea
            ref={commentTextareaRef as React.Ref<HTMLTextAreaElement>}
            value={commentText}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                handleSaveComment();
              } else if (e.key === "Escape" && !commentText.trim()) {
                setShowCommentActions(false);
              }
            }}
            onChange={(e) => {
              if (!canComment) return;
              setCommentText(e.target.value);
              onCommentCaretChange?.(e.target.selectionStart ?? e.target.value.length);
              setShowCommentActions(true);
            }}
            onSelect={(e) => {
              if (!canComment) return;
              onCommentCaretChange?.(e.currentTarget.selectionStart ?? 0);
              setShowCommentActions(true);
            }}
            onFocus={(e) => {
              if (!canComment) return;
              onCommentCaretChange?.(e.currentTarget.selectionStart ?? e.currentTarget.value.length);
              setShowCommentActions(true);
            }}
            onBlur={(e) => {
              if (!canComment) return;
              const nextFocused = e.relatedTarget as HTMLElement | null;
              if (nextFocused?.closest("[data-comment-actions='true']")) return;
              if (!commentText.trim()) {
                setShowCommentActions(false);
              }
            }}
            placeholder={canComment ? "Leave a comment..." : "Save card before commenting"}
            disabled={!canComment || isReadOnly}
            className={cn(
              "rounded-md border border-border bg-surface/40 focus:bg-background px-3 py-2 text-13 text-foreground placeholder:text-muted-foreground shadow-none focus-visible:ring-1 focus-visible:ring-ring resize-none transition-[min-height,background-color,border-color] duration-150 leading-relaxed",
              isComposerExpanded ? "min-h-[76px]" : "min-h-[38px]",
              (!canComment || isReadOnly) && "cursor-not-allowed bg-muted"
            )}
            rows={isComposerExpanded ? 3 : 1}
          />

          {canComment && !isReadOnly && (showCommentActions || Boolean(commentText.trim())) ? (
            <div
              className="flex items-center gap-1.5 justify-end"
              data-comment-actions="true"
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 px-3 text-13 font-medium text-foreground hover:bg-muted rounded-md shadow-none cursor-pointer relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
                onClick={handleCancelComment}
                disabled={isSavingComment}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground hover:bg-primary-hover"
                onClick={handleSaveComment}
                disabled={!commentText.trim() || isSavingComment}
              >
                {isSavingComment ? (
                  <span className="inline-block size-3 animate-spin motion-reduce:animate-none rounded-full border-2 border-background border-t-transparent mr-1" />
                ) : null}
                Comment
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {/* Activity Timeline List */}
      <div className="space-y-3 pt-1">
        {activityLoading ? (
          <div className="space-y-2.5 py-1">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-start gap-2.5">
                <Skeleton className="size-6 rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-48 rounded-sm" />
                  <Skeleton className="h-3 w-24 rounded-sm opacity-60" />
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {activityError ? (
          <PlaneErrorState
            isCompact
            title="Unable to load activity"
            description="Could not load activity for this work item."
          />
        ) : null}

        {filteredActivities.length > 0 ? (
          <div className="space-y-2 max-h-[480px] overflow-y-auto pr-0.5">
            {filteredActivities.map((item) => {
              const isComment = item.kind === "comment";
              const isEditing = editingCommentId === item.id;
              const isSubmittingEdit =
                isUpdatingComment &&
                isEditCommentSubmitRequested &&
                editSubmittingCommentId === item.id;

              if (!isComment) {
                return (
                  <div key={item.id} className="flex items-center gap-2 py-1 text-12">
                    <Avatar className="size-5 shrink-0">
                      <AvatarImage src={item.avatarUrl || undefined} />
                      <AvatarFallback className="bg-muted text-10 font-medium text-muted-foreground">
                        {item.authorInitials}
                      </AvatarFallback>
                    </Avatar>
                    <p className="min-w-0 flex-1 truncate text-muted-foreground">
                      <span className="font-medium text-foreground">{item.author}</span>{' '}
                      <span>{item.content}</span>
                    </p>
                    <span className="text-11 text-muted-foreground/80 shrink-0 tabular-nums">
                      {item.timestamp}
                    </span>
                  </div>
                );
              }

              return (
                <div key={item.id} className="flex items-start gap-2.5 py-1 text-xs">
                  <Avatar className="size-6 shrink-0 mt-0.5">
                    <AvatarImage src={item.avatarUrl || undefined} />
                    <AvatarFallback className="bg-muted text-11 font-semibold text-foreground">
                      {item.authorInitials}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-semibold text-foreground truncate">{item.author}</span>
                      <span className="text-11 text-muted-foreground">{item.timestamp}</span>
                    </div>

                    {isEditing ? (
                      <div className="space-y-1.5">
                        <Textarea
                          value={editingCommentText}
                          onChange={(e) => setEditingCommentText(e.target.value)}
                          className="min-h-[50px] rounded-md border border-border bg-card p-2 text-13 text-foreground placeholder:text-muted-foreground shadow-none resize-none focus-visible:ring-1 focus-visible:ring-ring"
                          disabled={isSubmittingEdit}
                          autoFocus
                        />
                        <div className="flex items-center gap-1.5 justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2.5 text-12 font-medium text-foreground hover:bg-muted rounded-md shadow-none cursor-pointer relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
                            onClick={handleCancelEditComment}
                            disabled={isSubmittingEdit}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-3 text-12 font-medium rounded-md shadow-none cursor-pointer relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring bg-primary text-primary-foreground hover:bg-primary-hover"
                            onClick={handleSaveEditedComment}
                            disabled={!editingCommentText.trim() || isSubmittingEdit}
                          >
                            {isSubmittingEdit ? (
                              <span className="inline-block size-2.5 animate-spin motion-reduce:animate-none rounded-full border-2 border-background border-t-transparent mr-1" />
                            ) : null}
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="rounded-md border border-border/80 bg-surface/60 px-3 py-2 text-13 leading-relaxed text-foreground shadow-none whitespace-pre-wrap break-words">
                          {renderCommentContent(item.content, attachmentLinks)}
                        </div>
                        {item.reactionEmoji ? (
                          <div className="inline-flex items-center rounded-md border border-border bg-background px-1.5 py-0.5 text-11">
                            {item.reactionEmoji}
                          </div>
                        ) : null}

                        <div className="relative inline-flex items-center gap-1.5 text-11 text-muted-foreground">
                          <Popover
                            open={reactionPickerCommentId === item.id}
                            onOpenChange={(nextOpen) =>
                              setReactionPickerCommentId(nextOpen ? item.id : null)
                            }
                          >
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                disabled={isReadOnly}
                                className={cn(
                                  "inline-flex size-5 items-center justify-center rounded-md text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring relative before:absolute before:-inset-2 md:before:hidden",
                                  isReadOnly ? "cursor-not-allowed opacity-30" : "hover:bg-muted cursor-pointer"
                                )}
                                aria-label="Open reaction picker"
                                title="Open reaction picker"
                              >
                                <SmilePlus className="size-3" />
                              </button>
                            </PopoverTrigger>
                            <PopoverContent
                              side="top"
                              align="start"
                              sideOffset={4}
                              className="w-auto p-1 flex items-center gap-0.5 rounded-md border border-border bg-popover text-popover-foreground shadow-overlay"
                            >
                              {reactionOptions.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  className="flex size-7 items-center justify-center rounded-md text-base transition-colors hover:bg-muted cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                  onClick={() => handlePickReaction(item.id, emoji)}
                                  aria-label={`Pick reaction ${emoji}`}
                                >
                                  {emoji}
                                </button>
                              ))}
                            </PopoverContent>
                          </Popover>

                          {!isReadOnly && (item.permissions?.canEdit ?? false) ? (
                            <button
                              type="button"
                              className="hover:text-foreground cursor-pointer transition-colors relative before:absolute before:-inset-1.5 md:before:hidden"
                              onClick={() => handleStartEditComment(item.id, item.content)}
                            >
                              Edit
                            </button>
                          ) : null}
                          {!isReadOnly && (item.permissions?.canDelete ?? false) ? (
                            <>
                              {(item.permissions?.canEdit ?? false) && <span>·</span>}
                              <button
                                type="button"
                                className="hover:text-destructive cursor-pointer transition-colors relative before:absolute before:-inset-1.5 md:before:hidden"
                                onClick={() => setDeleteCommentId(item.id)}
                              >
                                Delete
                              </button>
                            </>
                          ) : null}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : canComment ? (
          <div className="py-4 text-center text-12 text-muted-foreground">
            No {activeTab === "comments" ? "comments" : activeTab === "activity" ? "updates" : "activity"} yet
          </div>
        ) : null}
      </div>

      <ConfirmDeleteDialog
        open={Boolean(deleteCommentId)}
        onOpenChange={(open) => {
          if (!open) setDeleteCommentId(null);
        }}
        title="Delete comment?"
        description="This comment will be removed and cannot be recovered."
        confirmLabel="Delete"
        isLoading={isDeleteCommentRunning}
        onConfirm={handleConfirmDeleteComment}
      />
    </div>
  );
}

export default Activities;
