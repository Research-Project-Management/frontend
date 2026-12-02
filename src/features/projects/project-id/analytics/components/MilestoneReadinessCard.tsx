'use client';

import React from 'react';
import Link from 'next/link';
import { cn } from '@/shared/lib/utils';
import type { MilestoneReadinessItem } from '../types/analytics.types';

function formatDaysRemaining(days: number | null): string {
  if (days === null) return 'No due date';
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Due today';
  return `${days}d left`;
}

interface MilestoneReadinessCardProps {
  projectId: string;
  milestones: readonly MilestoneReadinessItem[];
}

export function MilestoneReadinessCard({
  projectId,
  milestones,
}: MilestoneReadinessCardProps) {
  const visibleMilestones = milestones.slice(0, 4);

  return (
    <section
      aria-label="Milestones"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-13 font-semibold tracking-tight text-foreground">
          Milestones
        </h2>
        <Link
          href={`/projects/${projectId}/milestones`}
          className="text-11 font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          View all
        </Link>
      </div>

      {!visibleMilestones || visibleMilestones.length === 0 ? (
        <p className="py-10 text-center text-12 text-muted-foreground">
          No active milestones
        </p>
      ) : (
        <div className="divide-y divide-border/60">
          {visibleMilestones.map((ms) => {
            const isOverdue = ms.healthStatus === 'overdue';
            return (
              <div
                key={ms.id}
                className="py-3 first:pt-1 last:pb-0 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-13 font-medium text-foreground truncate">
                    {ms.title}
                  </span>
                  <span
                    className={cn(
                      'text-11 tabular-nums shrink-0',
                      isOverdue
                        ? 'text-destructive font-medium'
                        : 'text-muted-foreground',
                    )}
                  >
                    {formatDaysRemaining(ms.daysRemaining)}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-colors duration-200"
                      style={{ width: `${Math.min(100, ms.completionRate)}%` }}
                    />
                  </div>
                  <span className="text-11 text-muted-foreground tabular-nums shrink-0 w-10 text-right">
                    {ms.completionRate}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
