'use client';

import Link from 'next/link';
import { ArrowRight, CalendarDays, Flag } from 'lucide-react';
import type { OverviewMilestoneFocus } from '../types/overview.types';

interface MilestoneFocusCardProps {
  projectId: string;
  milestones: readonly OverviewMilestoneFocus[];
}

function isOverdue(targetDate: string | null): boolean {
  return Boolean(targetDate && new Date(`${targetDate}T23:59:59`) < new Date());
}

function formatDate(targetDate: string | null): string {
  if (!targetDate) return 'No target date';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${targetDate}T00:00:00`));
}

export function MilestoneFocusCard({
  projectId,
  milestones,
}: MilestoneFocusCardProps) {
  return (
    <section
      aria-label="Milestone focus"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flag className="size-4 text-muted-foreground" aria-hidden="true" />
          <h2 className="text-13 font-semibold tracking-tight text-foreground">
            Milestone focus
          </h2>
        </div>
        <Link
          href={`/projects/${projectId}/milestones`}
          className="text-11 font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {milestones.length === 0 ? (
        <p className="text-12 text-muted-foreground">
          No active milestones yet.
        </p>
      ) : (
        <div className="divide-y divide-border/60">
          {milestones.map((milestone) => {
            const overdue = isOverdue(milestone.targetDate);
            const progress = milestone.totalWorkItems
              ? Math.round((milestone.completedWorkItems / milestone.totalWorkItems) * 100)
              : 0;

            return (
              <Link
                key={milestone.id}
                href={`/projects/${projectId}/milestones`}
                className="block py-2 first:pt-0 last:pb-0 rounded-sm outline-none focus-visible:ring-1 focus-visible:ring-primary"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0 truncate text-12 font-medium text-foreground">
                    {milestone.name}
                  </span>
                  <span className={overdue ? 'text-11 text-destructive' : 'text-11 text-muted-foreground'}>
                    {progress}%
                  </span>
                </div>
                <div className="mt-1.5 h-1 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-11 text-muted-foreground">
                  <CalendarDays className="size-3" aria-hidden="true" />
                  <span className={overdue ? 'text-destructive' : undefined}>
                    {overdue ? `Overdue · ${formatDate(milestone.targetDate)}` : formatDate(milestone.targetDate)}
                  </span>
                  <span>· {milestone.completedWorkItems}/{milestone.totalWorkItems} work items</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
