'use client';

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  pagesService,
  type ReviewStatus,
} from '@/features/editor/core/sdk';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { cn } from '@/shared/lib/utils';

const REVIEW_STATUS_META: Record<
  ReviewStatus,
  { label: string; dotClass: string }
> = {
  draft: {
    label: 'Draft',
    dotClass: 'bg-muted-foreground',
  },
  in_review: {
    label: 'In review',
    dotClass: 'bg-warning',
  },
  changes_requested: {
    label: 'Changes requested',
    dotClass: 'bg-destructive',
  },
  approved: {
    label: 'Approved',
    dotClass: 'bg-success',
  },
  submitted: {
    label: 'Submitted',
    dotClass: 'bg-primary',
  },
  locked: {
    label: 'Locked',
    dotClass: 'bg-foreground',
  },
};

const REVIEW_TRANSITIONS: Record<ReviewStatus, readonly ReviewStatus[]> = {
  draft: ['in_review'],
  in_review: ['changes_requested', 'approved', 'draft'],
  changes_requested: ['in_review', 'draft'],
  approved: ['submitted', 'in_review', 'draft'],
  submitted: ['locked', 'in_review', 'draft'],
  locked: ['draft'],
};

function isReviewStatus(val: string): val is ReviewStatus {
  return Object.prototype.hasOwnProperty.call(REVIEW_STATUS_META, val);
}

export interface ReviewStatusBarProps {
  docId?: string | null;
  spaceId?: string | null;
  disabled?: boolean;
}

export const ReviewStatusBar = React.memo(function ReviewStatusBar({
  docId,
  spaceId,
  disabled = false,
}: ReviewStatusBarProps) {
  const queryClient = useQueryClient();
  const targetDocId = docId?.trim() || '';
  const targetSpaceId = spaceId?.trim() || 'personal';

  const { data, isLoading } = useQuery({
    queryKey: ['page-review-status', targetDocId],
    queryFn: () => pagesService.review.getReviewStatus(targetSpaceId, targetDocId),
    enabled: Boolean(targetDocId),
    staleTime: 30_000,
  });

  const currentStatus: ReviewStatus = data?.review?.status ?? 'draft';
  const roundNumber = data?.review?.roundNumber ?? 1;

  const allowedOptions = React.useMemo(() => {
    const transitions = REVIEW_TRANSITIONS[currentStatus] ?? [];
    const seen = new Set<ReviewStatus>([currentStatus, ...transitions]);
    return Array.from(seen);
  }, [currentStatus]);

  const statusMutation = useMutation({
    mutationFn: (nextStatus: ReviewStatus) =>
      pagesService.review.updateReviewStatus(targetSpaceId, targetDocId, {
        status: nextStatus,
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(['page-review-status', targetDocId], res);
      void queryClient.invalidateQueries({ queryKey: ['page-review-status'] });
      void queryClient.invalidateQueries({ queryKey: ['review-overview'] });
      const label = REVIEW_STATUS_META[res.review.status]?.label ?? res.review.status;
      toast.success(`Review status set to ${label.toLowerCase()}`, {
        id: 'review-status-update',
      });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not update review status', {
        id: 'review-status-update',
      });
    },
  });

  if (!targetDocId) return null;

  const meta = REVIEW_STATUS_META[currentStatus] ?? REVIEW_STATUS_META.draft;

  return (
    <div className="flex items-center justify-between gap-2 border-b border-border bg-surface/60 px-3 py-1.5 shrink-0">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="text-11 font-medium text-muted-foreground truncate">
          Stage
        </span>
        {roundNumber > 1 && (
          <span className="rounded-sm bg-muted px-1.5 py-0.5 text-10 font-medium text-muted-foreground tabular-nums">
            R{roundNumber}
          </span>
        )}
      </div>

      <Select
        value={currentStatus}
        disabled={disabled || isLoading || statusMutation.isPending}
        onValueChange={(val) => {
          if (isReviewStatus(val) && val !== currentStatus) {
            statusMutation.mutate(val);
          }
        }}
      >
        <SelectTrigger
          aria-label="Page review status"
          className="h-7 w-auto min-w-[144px] max-w-[180px] gap-1.5 rounded-md border-border bg-background px-2 text-12 font-medium text-foreground shadow-none focus:ring-1 focus:ring-ring"
        >
          <span className="flex items-center gap-1.5 truncate">
            {statusMutation.isPending ? (
              <Loader2 className="size-3 animate-spin text-muted-foreground shrink-0" strokeWidth={1.5} />
            ) : (
              <span
                className={cn('size-1.5 rounded-full shrink-0', meta.dotClass)}
                aria-hidden="true"
              />
            )}
            <SelectValue />
          </span>
        </SelectTrigger>
        <SelectContent align="end">
          {allowedOptions.map((opt) => {
            const optMeta = REVIEW_STATUS_META[opt];
            return (
              <SelectItem key={opt} value={opt} className="text-12">
                <span className="flex items-center gap-2">
                  <span
                    className={cn('size-1.5 rounded-full shrink-0', optMeta.dotClass)}
                    aria-hidden="true"
                  />
                  <span>{optMeta.label}</span>
                </span>
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
    </div>
  );
});
