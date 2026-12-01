'use client';

import React, { memo, useMemo } from 'react';
import {
  AlertCircle,
  Clock,
  KeyRound,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { parseAiStreamError } from '../../engine/notify';

export interface StreamErrorCardProps {
  error: Error;
  onRetry: () => void;
  onDismiss?: () => void;
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

export const StreamErrorCard = memo(function StreamErrorCard({
  error,
  onRetry,
  onDismiss,
  compact = false,
  disabled = false,
  className,
}: StreamErrorCardProps) {
  const parsed = useMemo(() => parseAiStreamError(error), [error]);

  const Icon =
    parsed.kind === 'forbidden'
      ? ShieldAlert
      : parsed.kind === 'auth'
        ? KeyRound
        : parsed.kind === 'rate-limit'
          ? Clock
          : AlertCircle;

  const isWarning = parsed.tone === 'warning';

  return (
    <div
      role="alert"
      className={cn(
        'flex items-start sm:items-center justify-between gap-3 rounded-md border border-border bg-card text-foreground',
        compact
          ? 'max-w-[min(96%,65ch)] px-3 py-2.5'
          : 'w-full px-3.5 py-3',
        className,
      )}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <div
          className={cn(
            'rounded-sm border flex items-center justify-center shrink-0 mt-px',
            compact ? 'size-6' : 'size-7',
            isWarning
              ? 'bg-warning/10 border-warning/25 text-warning'
              : 'bg-destructive/10 border-destructive/25 text-destructive',
          )}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={cn(
                'font-medium text-foreground leading-snug',
                compact ? 'text-12' : 'text-13',
              )}
            >
              {parsed.title}
            </span>
            {parsed.codeLabel && (
              <span className="font-mono text-11 text-muted-foreground bg-background border border-border rounded-[3px] px-1.5 py-px leading-tight tabular-nums select-all">
                HTTP {parsed.codeLabel}
              </span>
            )}
          </div>
          <p
            className={cn(
              'text-muted-foreground mt-0.5 line-clamp-2',
              compact ? 'text-11 leading-snug' : 'text-12 leading-relaxed',
            )}
          >
            {parsed.description}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0 self-center">
        {parsed.kind !== 'forbidden' && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={onRetry}
            className={cn(
              'bg-background hover:bg-muted border-border text-foreground font-medium cursor-pointer relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden',
              compact
                ? 'h-7 px-2.5 has-[>svg]:px-2.5 text-12 gap-1.5'
                : 'h-8 px-3 has-[>svg]:px-3 text-12 gap-1.5',
            )}
          >
            <RotateCcw
              className="size-3.5 text-foreground shrink-0"
              aria-hidden="true"
            />
            <span>Retry</span>
          </Button>
        )}

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            title="Dismiss"
            className={cn(
              'inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden',
              compact ? 'size-7' : 'size-8',
            )}
          >
            <X className="size-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
});
