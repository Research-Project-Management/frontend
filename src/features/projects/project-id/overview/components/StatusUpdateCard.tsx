'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { cn, formatRelativeTime } from '@/shared/lib/utils';
import type {
  OverviewStatusUpdate,
  ProjectUpdateStatus,
} from '../types/overview.types';

const STATUS_META: Record<
  ProjectUpdateStatus,
  { label: string; dotClass: string }
> = {
  on_track: { label: 'On track', dotClass: 'bg-success' },
  at_risk: { label: 'At risk', dotClass: 'bg-warning' },
  off_track: { label: 'Off track', dotClass: 'bg-destructive' },
  paused: { label: 'Paused', dotClass: 'bg-muted-foreground' },
  completed: { label: 'Completed', dotClass: 'bg-primary' },
};

const STATUS_OPTIONS: readonly ProjectUpdateStatus[] = [
  'on_track',
  'at_risk',
  'off_track',
  'paused',
  'completed',
];

interface StatusUpdateCardProps {
  latestUpdate: OverviewStatusUpdate | null;
  canEdit: boolean;
  isCreating: boolean;
  isDeleting: boolean;
  onCreate: (input: {
    status: ProjectUpdateStatus;
    message: string;
  }) => Promise<unknown>;
  onDelete: (updateId: string) => Promise<unknown>;
}

export function StatusUpdateCard({
  latestUpdate,
  canEdit,
  isCreating,
  isDeleting,
  onCreate,
  onDelete,
}: StatusUpdateCardProps) {
  const [composing, setComposing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [status, setStatus] = useState<ProjectUpdateStatus>('on_track');
  const [message, setMessage] = useState('');

  const handleSubmit = async () => {
    if (!message.trim()) return;
    try {
      await onCreate({ status, message: message.trim() });
      setMessage('');
      setComposing(false);
      toast.success('Status update posted');
    } catch (_err) {
      // Surface concise failure toast if status update fails
      toast.error('Could not post status update');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await onDelete(id);
      setConfirmDeleteOpen(false);
      toast.success('Status update removed');
    } catch (_err) {
      // Surface concise failure toast if delete fails
      toast.error('Could not remove status update');
    }
  };

  return (
    <section
      aria-label="Latest status update"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-13 font-semibold tracking-tight text-foreground">
          Status update
        </h2>
        {canEdit && !composing && (
          <button
            type="button"
            onClick={() => setComposing(true)}
            aria-label="Post status update"
            title="Post status update"
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <Plus className="size-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}
      </div>

      {composing && (
        <div className="rounded-md border border-border bg-background transition-colors focus-within:border-foreground/30">
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && message.trim() && !isCreating) {
                e.preventDefault();
                void handleSubmit();
              } else if (e.key === 'Escape' && !isCreating) {
                setComposing(false);
              }
            }}
            rows={3}
            placeholder="Write a status update..."
            aria-label="Status update message"
            className="w-full bg-transparent px-3 pt-2.5 pb-2 text-13 text-foreground placeholder:text-muted-foreground outline-none resize-none"
          />

          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-t border-border/60">
            <Select
              value={status}
              onValueChange={(value) => setStatus(value as ProjectUpdateStatus)}
              disabled={isCreating}
            >
              <SelectTrigger
                size="sm"
                aria-label="Project status"
                className="h-7 w-auto gap-1.5 border-border/80 bg-transparent px-2 text-12 font-medium shadow-none hover:bg-muted/50 cursor-pointer"
              >
                <SelectValue>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={cn('size-1.5 rounded-full shrink-0', STATUS_META[status].dotClass)}
                      aria-hidden="true"
                    />
                    <span>{STATUS_META[status].label}</span>
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start">
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt} value={opt} className="text-12 py-1.5">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={cn('size-1.5 rounded-full shrink-0', STATUS_META[opt].dotClass)}
                        aria-hidden="true"
                      />
                      <span>{STATUS_META[opt].label}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isCreating}
                onClick={() => setComposing(false)}
                className="h-7 px-2.5 rounded-md text-12 font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isCreating || !message.trim()}
                onClick={() => void handleSubmit()}
                className="h-7 px-3 rounded-md bg-primary text-primary-foreground text-12 font-medium hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isCreating ? 'Posting…' : 'Post'}
              </button>
            </div>
          </div>
        </div>
      )}

      {latestUpdate ? (
        <div
          className={cn(
            'group space-y-1.5',
            composing && 'pt-3 border-t border-border/60',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-12 min-w-0">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <span
                  className={cn(
                    'size-2 rounded-full shrink-0',
                    STATUS_META[latestUpdate.status].dotClass,
                  )}
                  aria-hidden="true"
                />
                <span>{STATUS_META[latestUpdate.status].label}</span>
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="text-muted-foreground truncate">
                {latestUpdate.author.name}
              </span>
              <span className="text-11 text-muted-foreground tabular-nums shrink-0">
                {formatRelativeTime(latestUpdate.createdAt)}
              </span>
            </div>

            {canEdit && (
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label="Delete status update"
                className="p-1 rounded text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100 hover:text-destructive transition-all cursor-pointer"
              >
                <Trash2 className="size-3.5 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="text-13 text-foreground leading-relaxed whitespace-pre-wrap">
            {latestUpdate.message}
          </p>

          <ConfirmDeleteDialog
            open={confirmDeleteOpen}
            onOpenChange={setConfirmDeleteOpen}
            title="Delete status update"
            description="This status update will be permanently removed."
            confirmLabel="Delete"
            loadingLabel="Deleting..."
            isLoading={isDeleting}
            variant="destructive"
            onConfirm={() => void handleDelete(latestUpdate.id)}
          />
        </div>
      ) : (
        !composing && (
          <p className="text-12 text-muted-foreground">
            No status updates posted yet.
          </p>
        )
      )}
    </section>
  );
}
