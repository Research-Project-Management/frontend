'use client';

import { Input } from '@/shared/components/ui/input';
import React, { memo, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  HelpCircle,
  Loader2,
  X,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type {
  ClarificationQuestion,
  FluxMessage,
  HitlDecision,
} from '../../types/message';

export interface ActiveClarificationState {
  interruptId: string;
  questions: readonly ClarificationQuestion[];
  status: 'pending' | 'submitting';
}

export function findActiveClarification(
  messages: readonly FluxMessage[],
): ActiveClarificationState | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg.role !== 'assistant' || !msg.parts.length) continue;
    for (let j = msg.parts.length - 1; j >= 0; j -= 1) {
      const part = msg.parts[j];
      if (part.type !== 'hitl') continue;
      if (part.status !== 'pending' && part.status !== 'submitting') continue;
      const primary = part.interrupts[0];
      if (
        part.interrupts.length === 1 &&
        primary?.kind === 'clarification' &&
        primary.questions?.length
      ) {
        return {
          interruptId: primary.id || part.interruptId,
          questions: primary.questions,
          status: part.status,
        };
      }
    }
  }
  return null;
}

const RECOMMENDED_RE = /\s*\(recommended\)\s*/i;

function parseOptionDisplay(label: string, description?: string) {
  const isRecommended =
    RECOMMENDED_RE.test(label) ||
    Boolean(description && RECOMMENDED_RE.test(description));
  return {
    isRecommended,
    cleanLabel: label.replace(RECOMMENDED_RE, ' ').trim(),
    cleanDescription: description
      ? description.replace(RECOMMENDED_RE, ' ').trim()
      : undefined,
  };
}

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
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedById, setSelectedById] = useState<Record<string, string[]>>({});
  const [customById, setCustomById] = useState<Record<string, string>>({});
  const [collapsed, setCollapsed] = useState(false);
  const customInputRef = useRef<HTMLInputElement | null>(null);

  const isPending = status === 'pending';
  const isSubmitting = status === 'submitting';
  const isApproved = status === 'approved';
  const canAct = (isPending || isSubmitting) && Boolean(onResume);

  const totalSteps = questions.length;
  const safeStep = Math.min(stepIndex, Math.max(0, totalSteps - 1));
  const currentQuestion = questions[safeStep];

  const isLastStep = safeStep >= totalSteps - 1;
  const chosen = currentQuestion ? (selectedById[currentQuestion.id] ?? []) : [];
  const customVal = currentQuestion ? (customById[currentQuestion.id] ?? '') : '';
  const options = currentQuestion?.options ?? [];
  const otherIndex = options.length + 1;

  const toggleOption = (q: ClarificationQuestion, label: string) => {
    setSelectedById((prev) => {
      const current = prev[q.id] ?? [];
      if (q.multiSelect) {
        const next = current.includes(label)
          ? current.filter((x) => x !== label)
          : [...current, label];
        return { ...prev, [q.id]: next };
      }
      const next = current.includes(label) ? [] : [label];
      if (next.length > 0) {
        setCustomById((prevCustom) =>
          prevCustom[q.id] ? { ...prevCustom, [q.id]: '' } : prevCustom,
        );
      }
      return { ...prev, [q.id]: next };
    });
  };

  const hasCurrentAnswer =
    chosen.length > 0 || Boolean(customVal.trim());

  const hasAnyAnswer = questions.some(
    (q) =>
      (selectedById[q.id]?.length ?? 0) > 0 ||
      Boolean(customById[q.id]?.trim()),
  );

  const handleSubmit = () => {
    if (!onResume || isSubmitting) return;
    if (!isLastStep) {
      setStepIndex((idx) => Math.min(totalSteps - 1, idx + 1));
      return;
    }
    if (!hasAnyAnswer) return;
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

  const handleSkip = () => {
    if (!onResume || isSubmitting) return;
    void onResume([
      {
        interruptId,
        decision: 'approve',
        editedArgs: { answers: [] },
      },
    ]);
  };

  const primaryDisabled =
    isSubmitting || (isLastStep ? !hasAnyAnswer : !hasCurrentAnswer);

  useEffect(() => {
    if (isApproved || !currentQuestion || !canAct || isSubmitting || collapsed) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === 'Escape') {
        e.preventDefault();
        setCollapsed(true);
        return;
      }
      if (isTyping) return;
      if (e.key === 'Enter' && !e.shiftKey) {
        if (!primaryDisabled) {
          e.preventDefault();
          handleSubmit();
        }
        return;
      }
      if (/^[1-9]$/.test(e.key)) {
        const idx = Number(e.key);
        if (idx >= 1 && idx <= options.length) {
          e.preventDefault();
          const opt = options[idx - 1];
          if (opt) toggleOption(currentQuestion, opt.label);
        } else if (idx === otherIndex && options.length > 0) {
          e.preventDefault();
          customInputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  if (isApproved) {
    return (
      <div
        role="status"
        className="rounded-md border border-border bg-background px-3 py-2 text-12 text-muted-foreground flex items-center gap-2"
      >
        <Check className="size-3.5 text-success shrink-0" aria-hidden="true" />
        <span className="truncate">
          {questions.map((q) => q.question).join(' · ')}
        </span>
      </div>
    );
  }

  if (!currentQuestion) return null;

  return (
    <div
      role="region"
      aria-label="Clarification questions"
      className="rounded-md border border-border bg-background overflow-hidden"
    >
      <div className={cn(compact ? 'px-3 py-2.5 space-y-2.5' : 'px-4 py-3.5 space-y-3')}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            <HelpCircle
              className="size-4 text-muted-foreground shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p
              className={cn(
                'min-w-0 font-semibold text-foreground leading-snug',
                compact ? 'text-13' : 'text-14',
              )}
            >
              {currentQuestion.question}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button variant="ghost" size="icon-xs"
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expand question' : 'Collapse question'}
              className="size-6 inline-flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {collapsed ? (
                <ChevronUp className="size-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-3.5" aria-hidden="true" />
              )}
            </Button>

            {canAct && (
              <Button variant="ghost" size="icon-xs"
                type="button"
                disabled={isSubmitting}
                onClick={handleSkip}
                aria-label="Skip clarification"
                className="size-6 inline-flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>

        {!collapsed && (
          <div className="space-y-1">
          {options.map((opt, optIdx) => {
            const active = chosen.includes(opt.label);
            const { isRecommended, cleanLabel, cleanDescription } =
              parseOptionDisplay(opt.label, opt.description);
            return (
              <Button variant="ghost"
                key={opt.label}
                type="button"
                disabled={!canAct || isSubmitting}
                aria-pressed={active}
                onClick={() => toggleOption(currentQuestion, opt.label)}
                className={cn(
                  'h-auto justify-start font-normal whitespace-normal text-[length:inherit] w-full flex items-start gap-2.5 px-2.5 py-2 rounded-md text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  active
                    ? 'bg-ai/10 text-foreground hover:bg-ai/10'
                    : 'bg-transparent text-foreground hover:bg-muted/60',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-5 rounded-sm border font-mono text-11 tabular-nums flex items-center justify-center shrink-0 mt-0.5 transition-colors',
                    active
                      ? 'border-ai bg-ai text-ai-foreground font-medium'
                      : 'border-border bg-muted/40 text-muted-foreground',
                  )}
                >
                  {optIdx + 1}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block text-13 font-medium text-foreground leading-snug">
                    {isRecommended ? `(Recommended) ${cleanLabel}` : cleanLabel}
                  </span>
                  {cleanDescription && (
                    <span className="block text-12 text-muted-foreground leading-snug mt-0.5">
                      {cleanDescription}
                    </span>
                  )}
                </span>
              </Button>
            );
          })}

          {canAct && (
            <div
              className={cn(
                'flex items-center gap-2.5 px-2.5 py-1.5 rounded-md transition-colors',
                options.length === 0
                  ? 'border border-border bg-background focus-within:border-ai'
                  : customVal.trim()
                    ? 'bg-ai/10'
                    : 'bg-transparent hover:bg-muted/40',
              )}
            >
              {options.length > 0 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-5 rounded-sm border font-mono text-11 tabular-nums flex items-center justify-center shrink-0 transition-colors',
                    customVal.trim()
                      ? 'border-ai bg-ai text-ai-foreground font-medium'
                      : 'border-border bg-muted/40 text-muted-foreground',
                  )}
                >
                  {otherIndex}
                </span>
              )}
              <Input
                ref={customInputRef}
                type="text"
                aria-label={`Custom answer for ${currentQuestion.question}`}
                value={customVal}
                disabled={isSubmitting}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomById((prev) => ({
                    ...prev,
                    [currentQuestion.id]: val,
                  }));
                  if (!currentQuestion.multiSelect && val.trim()) {
                    setSelectedById((prev) =>
                      prev[currentQuestion.id]?.length
                        ? { ...prev, [currentQuestion.id]: [] }
                        : prev,
                    );
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                placeholder={
                  options.length > 0
                    ? 'Other (write your answer)'
                    : 'Type your answer…'
                }
                className="rounded-none border-0 px-0 py-0 shadow-none focus-visible:ring-0 w-full h-7 bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none"
              />
            </div>
          )}
          </div>
        )}
      </div>

      {canAct && !collapsed && (
        <div
          className={cn(
            'flex items-center justify-between gap-2 bg-background',
            compact ? 'px-3 pb-2.5 pt-0.5' : 'px-4 pb-3 pt-0.5',
          )}
        >
          <div className="flex items-center gap-2">
            {totalSteps > 1 && (
              <div className="flex items-center gap-1 text-11 text-muted-foreground">
                <Button variant="ghost" size="icon-xs"
                  type="button"
                  disabled={safeStep === 0 || isSubmitting}
                  onClick={() => setStepIndex((idx) => Math.max(0, idx - 1))}
                  aria-label="Previous question"
                  className="size-5 p-0 inline-flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                </Button>
                <span className="font-mono tabular-nums px-0.5">
                  {safeStep + 1} / {totalSteps}
                </span>
                <Button variant="ghost" size="icon-xs"
                  type="button"
                  disabled={isLastStep || isSubmitting}
                  onClick={() =>
                    setStepIndex((idx) => Math.min(totalSteps - 1, idx + 1))
                  }
                  aria-label="Next question"
                  className="size-5 p-0 inline-flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            )}
            {currentQuestion.multiSelect && (
              <span className="text-11 text-muted-foreground">
                Select one or more
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isSubmitting}
              onClick={handleSkip}
              className="h-8 px-3 text-13 font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-md cursor-pointer"
            >
              Skip
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={primaryDisabled}
              onClick={handleSubmit}
              className="h-8 px-3 text-13 font-medium bg-ai text-ai-foreground hover:bg-ai-hover rounded-md shadow-none cursor-pointer disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
            >
              {isSubmitting && (
                <Loader2 className="size-3.5 mr-1.5 animate-spin motion-reduce:animate-none" />
              )}
              {isLastStep ? 'Submit' : 'Continue'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
});
