'use client';

/**
 * CommentForms.tsx
 *
 * Lazily-mounted form components for Review comments:
 * - ReplyForm: mounted on-demand when replying to a specific CommentCard
 * - CommentEditForm: mounted on-demand when editing an existing comment
 * - NewCommentForm: full comment composer with @mention autocomplete
 */

import React, { useEffect, useState } from 'react';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import {
  useAddReply,
  useCreateComment,
  useUpdateComment,
} from '../../hooks/useComments';
import type { CreateReplyInput, CreateCommentInput } from '@/features/editor/domain/types/comment.types';
import { createReplySchema, createCommentSchema } from '@/features/editor/domain/types/comment.types';
import type { MentionMember } from '@/features/editor/domain/collaboration/mention';
import { MentionTextarea } from './MentionInput';
import { useDocumentCollaborationStore } from '@/features/editor/core/store/collaboration.store';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

export interface ReplyFormProps {
  commentId: string;
  pageId: string;
  projectId?: string;
  autoFocus?: boolean;
  onCancel?: () => void;
}

export const ReplyForm = React.memo(function ReplyForm({
  commentId,
  pageId,
  projectId,
  autoFocus = false,
  onCancel,
}: ReplyFormProps) {
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting, errors },
  } = useForm<CreateReplyInput>({
    resolver: zodResolver(createReplySchema),
    defaultValues: {
      content: '',
      projectId,
    },
    mode: 'onSubmit',
  });

  const addReplyMutation = useAddReply();

  const onSubmit = (data: CreateReplyInput) => {
    const trimmed = data.content?.trim();
    if (!trimmed) return;
    addReplyMutation.mutate(
      { pageId, commentId, content: trimmed, projectId },
      {
        onSuccess: () => {
          reset({ content: '', projectId });
          onCancel?.();
        },
      },
    );
  };

  const isPending = isSubmitting || addReplyMutation.isPending;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="relative mt-2.5">
      <Controller
        name="content"
        control={control}
        render={({ field }) => (
          <Input
            {...field}
            type="text"
            autoFocus={autoFocus}
            aria-label="Reply to comment"
            placeholder="Reply..."
            disabled={isPending}
            onBlur={(e) => {
              field.onBlur();
              if (!e.currentTarget.value.trim() && !isPending) {
                onCancel?.();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !isPending) {
                e.preventDefault();
                reset({ content: '', projectId });
                onCancel?.();
                return;
              }
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleSubmit(onSubmit)();
              }
            }}
            className="px-0 py-0 text-[length:inherit] w-full h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-border transition-colors disabled:opacity-50"
          />
        )}
      />
      {errors.content?.message && (
        <span className="block mt-1 text-11 text-destructive">
          {errors.content.message}
        </span>
      )}
    </form>
  );
});

export interface CommentEditFormProps {
  commentId: string;
  pageId: string;
  projectId?: string;
  initialContent: string;
  members: MentionMember[];
  onCancel: () => void;
  onSaved: () => void;
}

export const CommentEditForm = React.memo(function CommentEditForm({
  commentId,
  pageId,
  projectId,
  initialContent,
  members,
  onCancel,
  onSaved,
}: CommentEditFormProps) {
  const [editContent, setEditContent] = useState(initialContent);
  const updateMutation = useUpdateComment();

  return (
    <div className="mt-2 space-y-1.5">
      <MentionTextarea
        value={editContent}
        onChange={setEditContent}
        members={members}
        rows={2}
        className="w-full text-xs p-2 rounded-md border border-input bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-border resize-y"
        autoFocus
      />
      <div className="flex items-center justify-end gap-1.5">
        <Button variant="outline"
          type="button"
          onClick={onCancel}
          className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal h-6 min-h-[26px] px-2.5 text-11 rounded-sm border border-border text-muted-foreground hover:text-foreground cursor-pointer relative after:absolute after:-inset-1 after:content-['']"
        >
          Cancel
        </Button>
        <Button
          type="button"
          disabled={updateMutation.isPending || !editContent.trim()}
          onClick={() => {
            const trimmed = editContent.trim();
            if (!trimmed) return;
            updateMutation.mutate(
              { pageId, commentId, content: trimmed, projectId },
              { onSuccess: onSaved },
            );
          }}
          className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-3 whitespace-normal disabled:pointer-events-auto h-6 min-h-[26px] px-3 text-11 rounded-sm bg-primary text-primary-foreground font-medium hover:bg-primary/90 cursor-pointer disabled:opacity-50 relative after:absolute after:-inset-1 after:content-['']"
        >
          {updateMutation.isPending ? 'Saving...' : 'Save'}
        </Button>
      </div>
    </div>
  );
});

export interface NewCommentFormProps {
  pageId: string;
  projectId?: string;
  initialLine?: number | null;
  initialLineEnd?: number | null;
  members: MentionMember[];
  onClose: () => void;
  onSuccess?: () => void;
}

export function NewCommentForm({
  pageId,
  projectId,
  initialLine,
  initialLineEnd,
  members,
  onClose,
  onSuccess,
}: NewCommentFormProps) {
  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting, errors },
  } = useForm<CreateCommentInput>({
    resolver: zodResolver(createCommentSchema),
    defaultValues: {
      content: '',
      line: initialLine ?? null,
      lineEnd: initialLineEnd ?? null,
      projectId,
      pageId,
    },
    mode: 'onSubmit',
  });

  const content = useWatch({ control, name: 'content' }) || '';
  const createMutation = useCreateComment();

  const handlePost = (data: CreateCommentInput) => {
    const trimmed = data.content?.trim();
    if (!trimmed || !pageId) return;

    createMutation.mutate(
      {
        pageId,
        content: trimmed,
        line: data.line ?? undefined,
        lineEnd: data.lineEnd ?? undefined,
        projectId: projectId || undefined,
      },
      {
        onSuccess: () => {
          reset();
          onSuccess?.();
          onClose();
        },
      },
    );
  };

  const isPending = isSubmitting || createMutation.isPending;

  useEffect(() => {
    useDocumentCollaborationStore.getState().setActiveDraftComment(
      initialLine != null
        ? { startLine: initialLine, endLine: initialLineEnd ?? initialLine }
        : null,
    );
    return () => {
      useDocumentCollaborationStore.getState().setActiveDraftComment(null);
    };
  }, [initialLine, initialLineEnd]);

  return (
    <div className="mx-3 mt-3 rounded-md border border-border bg-card p-3">
      <form onSubmit={handleSubmit(handlePost)} className="flex flex-col gap-2.5">
        <Controller
          name="content"
          control={control}
          render={({ field }) => (
            <MentionTextarea
              value={field.value || ''}
              onChange={field.onChange}
              members={members}
              placeholder="Comment or @ mention someone"
              rows={3}
              autoFocus
              disabled={isPending}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void handleSubmit(handlePost)();
                }
              }}
              className="bg-background text-foreground border border-input focus:border-input focus:ring-0 focus-visible:ring-0 focus-visible:outline-none shadow-none text-xs rounded-md"
            />
          )}
        />

        {errors.content?.message && (
          <span className="text-11 text-destructive">
            {errors.content.message}
          </span>
        )}

        <div className="flex items-center justify-end gap-1.5 pt-0.5">
          <Button variant="ghost"
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 text-inherit whitespace-normal h-7 px-2.5 rounded-md text-11 font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={isPending || !content.trim()}
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-3 whitespace-normal disabled:pointer-events-auto flex items-center gap-1.5 h-7 rounded-md bg-primary px-3 text-11 font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-45 cursor-pointer transition-colors"
          >
            {isPending && (
              <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />
            )}
            Comment
          </Button>
        </div>
      </form>
    </div>
  );
}
