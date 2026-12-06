'use client';

import React from 'react';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import type { RunLogItem } from '../../types/run.types';

interface LogsSectionProps {
  logs: RunLogItem[];
  isLoading: boolean;
}

export function LogsSection({ logs, isLoading }: LogsSectionProps) {
  if (isLoading) {
    return (
      <div className="space-y-1.5">
        <Skeleton className="h-3.5 w-full rounded-sm" />
        <Skeleton className="h-3.5 w-5/6 rounded-sm" />
        <Skeleton className="h-3.5 w-4/6 rounded-sm" />
      </div>
    );
  }

  if (logs.length === 0) {
    return <p className="text-12 text-muted-foreground">No console logs recorded.</p>;
  }

  return (
    <div className="max-h-60 overflow-y-auto rounded-md bg-muted/40 p-2.5 font-mono text-11 space-y-1">
      {logs.map((entry) => {
        const lvl = entry.level?.toLowerCase() ?? 'info';
        const isErr = lvl === 'error' || lvl === 'fatal';
        const isWarn = lvl === 'warn' || lvl === 'warning';
        return (
          <div key={entry.id} className="leading-relaxed break-words">
            <span
              className={cn(
                'uppercase mr-1.5',
                isErr
                  ? 'text-destructive'
                  : isWarn
                    ? 'text-warning'
                    : 'text-muted-foreground',
              )}
            >
              {entry.level}
            </span>
            <span className="text-foreground whitespace-pre-wrap">{entry.message}</span>
          </div>
        );
      })}
    </div>
  );
}
