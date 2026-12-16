'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { ProjectOverview } from '../types/overview.types';

interface ProjectAttentionCardProps {
  projectId: string;
  overview: ProjectOverview;
}

interface AttentionItem {
  label: string;
  detail: string;
  href: string;
}

export function ProjectAttentionCard({
  projectId,
  overview,
}: ProjectAttentionCardProps) {
  const items: AttentionItem[] = [];

  if (overview.workItems.overdue > 0) {
    items.push({
      label: `${overview.workItems.overdue} overdue work item${overview.workItems.overdue === 1 ? '' : 's'}`,
      detail: 'Review due dates and unblock the next piece of work.',
      href: `/projects/${projectId}/work-items`,
    });
  }

  if (overview.milestones.overdue > 0) {
    items.push({
      label: `${overview.milestones.overdue} overdue milestone${overview.milestones.overdue === 1 ? '' : 's'}`,
      detail: 'Reassess the target date or the work assigned to it.',
      href: `/projects/${projectId}/milestones`,
    });
  }

  if (overview.experiments.failedRuns > 0) {
    items.push({
      label: `${overview.experiments.failedRuns} failed experiment run${overview.experiments.failedRuns === 1 ? '' : 's'}`,
      detail: 'Inspect the run result and decide whether to retry or document it.',
      href: `/projects/${projectId}/experiments`,
    });
  }

  return (
    <section
      aria-label="Project attention"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex items-center gap-2">
        {items.length > 0 ? (
          <AlertTriangle className="size-4 text-warning" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
        )}
        <h2 className="text-13 font-semibold tracking-tight text-foreground">
          {items.length > 0 ? 'Needs attention' : 'Project health'}
        </h2>
      </div>

      {items.length === 0 ? (
        <p className="text-12 text-muted-foreground">
          No overdue work or failed experiment runs detected.
        </p>
      ) : (
        <div className="divide-y divide-border/60">
          {items.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="group flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 rounded-sm outline-none focus-visible:ring-1 focus-visible:ring-primary"
            >
              <span className="min-w-0">
                <span className="block text-12 font-medium text-foreground group-hover:text-primary transition-colors">
                  {item.label}
                </span>
                <span className="block mt-0.5 text-11 text-muted-foreground">
                  {item.detail}
                </span>
              </span>
              <ArrowRight
                className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary transition-colors"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
