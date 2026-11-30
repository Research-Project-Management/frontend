'use client';

import React, { memo, useState } from 'react';
import { Check, HelpCircle, Loader2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type {
  ClarificationQuestion,
  HitlDecision,
} from '../../types/message';

export interface ClarificationCardProps {
  interruptId: string;
  questions: readonly ClarificationQuestion[];
  status: 'pending' | 'submitting' | 'approved' | 'rejected';
  onResume?: (decisions: HitlDecision[]) => void | Promise<void>;
  compact?: boolean;
}

export const ClarificationCard = memo(function ClarificationCard({
  interruptId,
  questions,
  status,
  onResume,
  compact = false,
}: ClarificationCardProps) {
  const [selectedById, setSelectedById] = useState<Record<string, string[]>>({});
  const [customById, setCustomById] = useState<Record<string, string>>({});

  const isPending = status === 'pending';
  const isSubmitting = status === 'submitting';
  const canAct = (isPending || isSubmitting) && Boolean(onResume);

  const toggleOption = (q: ClarificationQuestion, label: string) => {
    setSelectedById((prev) => {
      const current = prev[q.id] ?? [];
      if (q.multiSelect) {
        const next = current.includes(label)
          ? current.filter((x) => x !== label)
          : [...current, label];
        return { ...prev, [q.id]: next };
      }
      return { ...prev, [q.id]: current.includes(label) ? [] : [label] };
    });
  };

  const handleSubmit = () => {
    if (!onResume) return;
    const answers = questions.map((q) => ({
      id: q.id,
      selected: selectedById[q.id] ?? [],
      ...(customById[q.id]?.trim() ? { custom: customById[q.id].trim() } : {}),
    }));
    void onResume([
      {
        interruptId,
        decision: 'approve',
        editedArgs: { answers },
      },
    ]);
  };

  return (
    <div
      role="region"
      aria-label="Clarification questions"
      className={cn(
        'rounded-lg border border-border bg-card',
        compact ? 'p-2.5 space-y-2.5' : 'p-3.5 space-y-3',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-12 font-semibold text-foreground">
          <HelpCircle className="size-4 text-ai shrink-0" aria-hidden="true" />
          <span>Quick clarification</span>
        </div>
        <span className="text-11 text-muted-foreground">
          {status === 'approved'
            ? 'Answered'
            : isSubmitting
              ? 'Sending…'
              : 'Choose or type'}
        </span>
      </div>

      <div className="space-y-3">
        {questions.map((q) => {
          const chosen = selectedById[q.id] ?? [];
          return (
            <div key={q.id} className="space-y-1.5">
              {q.header && (
                <p className="text-10 font-medium uppercase tracking-wide text-muted-foreground">
                  {q.header}
                </p>
              )}
              <p className="text-12 font-medium text-foreground">{q.question}</p>
              {q.options && q.options.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {q.options.map((opt) => {
                    const active = chosen.includes(opt.label);
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        disabled={!canAct || isSubmitting}
                        aria-pressed={active}
                        onClick={() => toggleOption(q, opt.label)}
                        className={cn(
                          'relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden px-2.5 py-1 rounded-md border text-11 text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed outline-none focus-visible:ring-1 focus-visible:ring-ai',
                          active
                            ? 'border-ai bg-ai/10 text-ai font-medium'
                            : 'border-border bg-background text-foreground hover:bg-muted',
                        )}
                      >
                        <span>{opt.label}</span>
                        {opt.description && (
                          <span className="block text-10 text-muted-foreground font-normal">
                            {opt.description}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
              {canAct && (
                <input
                  type="text"
                  aria-label={`Custom answer for ${q.question}`}
                  value={customById[q.id] ?? ''}
                  onChange={(e) =>
                    setCustomById((prev) => ({ ...prev, [q.id]: e.target.value }))
                  }
                  placeholder="Or enter a custom answer…"
                  className="w-full h-8 rounded-md border border-border bg-background px-2.5 text-11 text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-1 focus-visible:ring-ai"
                />
              )}
            </div>
          );
        })}
      </div>

      {canAct && (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            disabled={isSubmitting}
            onClick={handleSubmit}
            className="h-7 text-11 bg-ai text-ai-foreground hover:bg-ai-hover relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
          >
            {isSubmitting ? (
              <Loader2 className="size-3.5 mr-1 animate-spin" />
            ) : (
              <Check className="size-3.5 mr-1" />
            )}
            Continue
          </Button>
        </div>
      )}
    </div>
  );
});
