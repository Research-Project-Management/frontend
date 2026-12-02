'use client';

import React, { memo, useMemo } from 'react';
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
  onDismiss: _onDismiss,
  compact = false,
  disabled = false,
  className,
}: StreamErrorCardProps) {
  const parsed = useMemo(() => parseAiStreamError(error), [error]);

  const isWarning = parsed.tone === 'warning';

  return (
    <div
      role="alert"
      className={cn(
        'flex items-start sm:items-center justify-between gap-3 rounded-lg border text-foreground',
        isWarning
          ? 'border-warning/25 bg-warning/[0.05]'
          : 'border-destructive/20 bg-destructive/[0.04]',
        compact
          ? 'max-w-[min(96%,65ch)] px-3 py-2'
          : 'w-full px-3.5 py-2.5',
        className,
      )}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <span
          className={cn(
            'size-1.5 rounded-full shrink-0 mt-2',
            isWarning ? 'bg-warning' : 'bg-destructive',
          )}
          aria-hidden="true"
        />

        <div className="min-w-0 flex-1">
          <span
            className={cn(
              'font-medium text-foreground leading-snug block',
              compact ? 'text-12' : 'text-13',
            )}
          >
            {parsed.title}
          </span>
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

      {parsed.kind !== 'forbidden' && (
        <div className="flex items-center shrink-0 self-center">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={onRetry}
            className={cn(
              'h-7 px-2.5 text-12 font-medium cursor-pointer relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden',
              isWarning
                ? 'text-warning hover:text-warning hover:bg-warning/10'
                : 'text-destructive hover:text-destructive hover:bg-destructive/10',
            )}
          >
            Retry
          </Button>
        </div>
      )}
    </div>
  );
});
