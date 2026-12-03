'use client';

import React, { memo, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { updateAiByokSettings } from '@/features/settings/services/profile.service';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { parseAiStreamError } from '../../engine/notify';

export interface StreamErrorCardProps {
  error: Error;
  onRetry: () => void;
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

export const StreamErrorCard = memo(function StreamErrorCard({
  error,
  onRetry,
  compact = false,
  disabled = false,
  className,
}: StreamErrorCardProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isSwitching, setIsSwitching] = useState(false);
  const parsed = useMemo(() => parseAiStreamError(error), [error]);

  const handleFallbackToDefault = async () => {
    setIsSwitching(true);
    try {
      const updated = await updateAiByokSettings({ enabled: false });
      queryClient.setQueryData(['user', 'settings'], updated);
      toast.success('Switched to default AI', { id: 'ai-byok-fallback' });
      onRetry();
    } catch {
      toast.error('Could not switch to default AI. Update in Settings.', {
        id: 'ai-byok-fallback',
      });
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-background text-foreground',
        compact
          ? 'max-w-[min(96%,65ch)] px-3 py-2.5'
          : 'w-full px-4 py-3',
        className,
      )}
    >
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
            'text-muted-foreground mt-0.5',
            compact ? 'text-11 leading-snug' : 'text-12 leading-relaxed',
          )}
        >
          {parsed.description}
        </p>
      </div>

      {parsed.kind === 'byok' ? (
        <div className="flex items-center gap-2 shrink-0 sm:self-center">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || isSwitching}
            onClick={() => router.push('/settings/ai')}
            className="h-7 px-2.5 text-12 font-medium rounded-md cursor-pointer"
          >
            Settings
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={disabled || isSwitching}
            onClick={() => void handleFallbackToDefault()}
            className="h-7 px-2.5 text-12 font-medium rounded-md bg-ai text-ai-foreground hover:bg-ai-hover cursor-pointer"
          >
            {isSwitching ? 'Switching…' : 'Use default'}
          </Button>
        </div>
      ) : (
        parsed.retryable && (
          <div className="flex items-center shrink-0 sm:self-center">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={onRetry}
              className="h-7 px-2.5 text-12 font-medium rounded-md cursor-pointer"
            >
              Retry
            </Button>
          </div>
        )
      )}
    </div>
  );
});
