'use client';

import Link from 'next/link';
import { ChevronRight, Diamond } from 'lucide-react';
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
      aria-label="Milestones"
      className="space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-15 font-semibold tracking-tight text-foreground">
          Milestones
        </h3>
        <Link
          href={`/projects/${projectId}/milestones`}
          className="text-12 font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          View all
        </Link>
      </div>

      {milestones.length === 0 ? (
        <p className="text-12 text-muted-foreground">
          No active milestones yet.
        </p>
      ) : (
        <div className="rounded-lg border border-border bg-card divide-y divide-border/60 overflow-hidden">
          {milestones.map((milestone) => {
            const overdue = isOverdue(milestone.targetDate);
            const progress = milestone.totalWorkItems
              ? Math.round((milestone.completedWorkItems / milestone.totalWorkItems) * 100)
              : 0;

            return (
              <Link
                key={milestone.id}
                href={`/projects/${projectId}/milestones`}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/40 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Diamond
                    className="size-3.5 text-muted-foreground shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-13 font-medium text-foreground">
                      {milestone.name}
                    </p>
                    <p className="mt-0.5 text-12 text-muted-foreground">
                      <span className={overdue ? 'text-destructive font-medium' : undefined}>
                        {overdue ? `Overdue · ${formatDate(milestone.targetDate)}` : formatDate(milestone.targetDate)}
                      </span>
                      <span>
                        {' '}· {milestone.completedWorkItems}/{milestone.totalWorkItems} work items
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="hidden sm:flex items-center gap-2">
                    <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <span
                      className={
                        overdue
                          ? 'w-8 text-right text-12 tabular-nums text-destructive font-medium'
                          : 'w-8 text-right text-12 tabular-nums text-muted-foreground'
                      }
                    >
                      {progress}%
                    </span>
                  </div>
                  <ChevronRight
                    className="size-4 text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
