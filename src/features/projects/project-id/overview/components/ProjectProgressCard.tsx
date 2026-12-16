'use client';

import Link from 'next/link';
import { Beaker, CheckCircle2, Flag, ListTodo } from 'lucide-react';
import type { ProjectOverview } from '../types/overview.types';

interface ProjectProgressCardProps {
  projectId: string;
  overview: ProjectOverview;
}

export function ProjectProgressCard({
  projectId,
  overview,
}: ProjectProgressCardProps) {
  const items = [
    {
      label: 'Work items',
      value: overview.workItems.total,
      detail: `${overview.workItems.completed} completed${overview.workItems.overdue ? ` · ${overview.workItems.overdue} overdue` : ''}`,
      href: `/projects/${projectId}/work-items`,
      icon: ListTodo,
    },
    {
      label: 'Milestones',
      value: overview.milestones.total,
      detail: `${overview.milestones.completed} completed${overview.milestones.overdue ? ` · ${overview.milestones.overdue} overdue` : ''}`,
      href: `/projects/${projectId}/milestones`,
      icon: Flag,
    },
    {
      label: 'Experiments',
      value: overview.experiments.total,
      detail: `${overview.experiments.runs} runs${overview.experiments.failedRuns ? ` · ${overview.experiments.failedRuns} failed` : ''}`,
      href: `/projects/${projectId}/experiments`,
      icon: Beaker,
    },
  ] as const;

  return (
    <section
      aria-label="Project progress"
      className="rounded-md border border-border bg-card p-4"
    >
      <div className="flex items-center gap-2 mb-3">
        <CheckCircle2 className="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 className="text-13 font-semibold tracking-tight text-foreground">
          Project progress
        </h2>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border/60">
        {items.map(({ label, value, detail, href, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            className="py-2 sm:px-3 first:pt-0 last:pb-0 sm:first:pl-0 sm:last:pr-0 group"
          >
            <div className="flex items-center gap-2 text-muted-foreground">
              <Icon className="size-3.5" aria-hidden="true" />
              <span className="text-11">{label}</span>
            </div>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground group-hover:text-primary transition-colors">
              {value}
            </p>
            <p className="text-11 text-muted-foreground">{detail}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
