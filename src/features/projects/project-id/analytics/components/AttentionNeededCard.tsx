'use client';

import React from 'react';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';
import type { AttentionWorkItem } from '../types/analytics.types';

interface AttentionNeededCardProps {
  projectId: string;
  items: readonly AttentionWorkItem[];
}

export function AttentionNeededCard({
  projectId,
  items,
}: AttentionNeededCardProps) {
  return (
    <section
      aria-label="Attention needed"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-13 font-semibold tracking-tight text-foreground">
          Attention needed
        </h2>
        <Link
          href={`/projects/${projectId}/work-items`}
          className="text-11 font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          View all
        </Link>
      </div>

      {!items || items.length === 0 ? (
        <p className="py-10 text-center text-12 text-muted-foreground">
          No overdue or blocked items
        </p>
      ) : (
        <div className="divide-y divide-border/60">
          {items.map((item) => (
            <Link
              key={item.id}
              href={`/projects/${projectId}/work-items?itemId=${item.id}`}
              className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3 group outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  {item.identifier && (
                    <span className="font-mono text-11 text-muted-foreground shrink-0">
                      {item.identifier}
                    </span>
                  )}
                  <span className="text-13 font-medium text-foreground group-hover:text-primary transition-colors truncate">
                    {item.title}
                  </span>
                </div>
                {item.assigneeName && (
                  <p className="text-11 text-muted-foreground truncate mt-0.5">
                    {item.assigneeName}
                  </p>
                )}
              </div>

              <span
                className={cn(
                  'text-11 font-medium tabular-nums shrink-0',
                  item.reason === 'overdue'
                    ? 'text-destructive'
                    : 'text-muted-foreground',
                )}
              >
                {item.reason === 'overdue'
                  ? item.daysOverdue && item.daysOverdue > 0
                    ? `${item.daysOverdue}d overdue`
                    : 'Due today'
                  : 'Blocked'}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
