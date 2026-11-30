'use client';

import React from 'react';
import { cn } from '@/shared/lib/utils';

export function CompanionHero({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center select-none pointer-events-none',
        compact ? 'py-2 gap-1.5' : 'py-3 gap-2',
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center rounded-lg border border-border bg-ai/10 text-ai',
          compact ? 'size-10' : 'size-12',
        )}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={compact ? 'size-5' : 'size-6'}
        >
          <path d="M5 4h14v4H9v4h8v4H9v4H5V4Z" />
        </svg>
      </div>
      <div className="space-y-0.5 px-2">
        <p
          className={cn(
            'font-semibold tracking-tight text-foreground',
            compact ? 'text-12' : 'text-14',
          )}
        >
          Flux AI
        </p>
        <p className="text-11 text-muted-foreground">
          {compact
            ? 'Citation-backed paper analysis'
            : 'Grounded in your project, library, and manuscripts'}
        </p>
      </div>
    </div>
  );
}

export default CompanionHero;
