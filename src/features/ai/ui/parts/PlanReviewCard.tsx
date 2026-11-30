'use client';

import React, { memo, useState } from 'react';
import { Check, ClipboardList, Loader2, MessageSquare, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type { HitlDecision } from '../../types/message';

export interface PlanReviewCardProps {
  interruptId: string;
  plan: string;
  status: 'pending' | 'submitting' | 'approved' | 'rejected';
  onResume?: (decisions: HitlDecision[]) => void | Promise<void>;
  compact?: boolean;
}

export const PlanReviewCard = memo(function PlanReviewCard({
  interruptId,
  plan,
  status,
  onResume,
  compact = false,
}: PlanReviewCardProps) {
  const [feedback, setFeedback] = useState('');
  const [showFeedback, setShowFeedback] = useState(false);

  const isPending = status === 'pending';
  const isSubmitting = status === 'submitting';
  const canAct = (isPending || isSubmitting) && Boolean(onResume);

  const handleApprove = () => {
    if (!onResume) return;
    void onResume([
      {
        interruptId,
        decision: 'approve',
        editedArgs: { approved: true },
      },
    ]);
  };

  const handleRequestRevision = () => {
    if (!onResume) return;
    const trimmed = feedback.trim();
    void onResume([
      {
        interruptId,
        decision: 'reject',
        reason: trimmed || 'Revise plan',
        editedArgs: { approved: false, feedback: trimmed || 'Revise plan' },
      },
    ]);
  };

  return (
    <div
      role="region"
      aria-label="Execution plan review"
      className={cn(
        'rounded-lg border border-border bg-card',
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-3',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-12 font-semibold text-foreground">
          <ClipboardList className="size-4 text-ai shrink-0" aria-hidden="true" />
          <span>Proposed Plan</span>
        </div>
        <span className="text-11 text-muted-foreground">
          {status === 'approved'
            ? 'Approved'
            : status === 'rejected'
              ? 'Revision requested'
              : isSubmitting
                ? 'Submitting…'
                : 'Review required'}
        </span>
      </div>

      <pre className="whitespace-pre-wrap font-sans text-12 leading-relaxed text-foreground/90 bg-muted/40 rounded-md p-2.5 max-h-72 overflow-y-auto border border-border/60">
        {plan}
      </pre>

      {canAct && showFeedback && (
        <textarea
          aria-label="Plan revision feedback"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="What should be changed in this plan?"
          rows={2}
          className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-12 text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-ai"
        />
      )}

      {canAct && (
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {showFeedback ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSubmitting}
              onClick={handleRequestRevision}
              className="h-7 text-11 relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
            >
              <X className="size-3.5 mr-1" />
              Send feedback
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setShowFeedback(true)}
              className="h-7 text-11 relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
            >
              <MessageSquare className="size-3.5 mr-1" />
              Keep planning
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={isSubmitting}
            onClick={handleApprove}
            className="h-7 text-11 bg-ai text-ai-foreground hover:bg-ai-hover relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
          >
            {isSubmitting ? (
              <Loader2 className="size-3.5 mr-1 animate-spin" />
            ) : (
              <Check className="size-3.5 mr-1" />
            )}
            Approve plan
          </Button>
        </div>
      )}
    </div>
  );
});
