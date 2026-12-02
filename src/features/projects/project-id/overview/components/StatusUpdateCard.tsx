'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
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
            className="inline-flex items-center gap-1 text-11 font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <Plus className="size-3 shrink-0" aria-hidden="true" />
            <span>Post update</span>
          </button>
        )}
      </div>

      {composing && (
        <div className="rounded-md border border-border bg-muted/20 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setStatus(opt)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2 py-1 rounded-sm border text-11 font-medium transition-colors cursor-pointer',
                  status === opt
                    ? 'border-foreground/40 bg-background text-foreground'
                    : 'border-border bg-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <span
                  className={cn('size-1.5 rounded-full', STATUS_META[opt].dotClass)}
                  aria-hidden="true"
                />
                <span>{STATUS_META[opt].label}</span>
              </button>
            ))}
          </div>

          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            placeholder="Share a brief qualitative update on project progress or blockers..."
            className="w-full rounded-md border border-border bg-background p-2 text-13 text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-primary resize-none"
          />

          <div className="flex items-center justify-end gap-2">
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
              className="h-7 px-3 rounded-md bg-primary text-primary-foreground text-12 font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isCreating ? 'Posting…' : 'Post'}
            </button>
          </div>
        </div>
      )}

      {latestUpdate ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-12">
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
              <span className="text-muted-foreground">
                {latestUpdate.author.name}
              </span>
              <span className="text-11 text-muted-foreground tabular-nums">
                {formatRelativeTime(latestUpdate.createdAt)}
              </span>
            </div>

            {canEdit && (
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label="Delete status update"
                className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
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
