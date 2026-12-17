'use client';

import React from 'react';
import Link from 'next/link';
import { buildExperimentsHref } from '@/shared/lib/experiments-routes';
import type {
  MilestoneReadinessItem,
  ProjectHealthMetrics,
  ResearchAssetsMetrics,
} from '../types/analytics.types';

interface HealthKpiStripProps {
  projectId: string;
  health: ProjectHealthMetrics;
  assets: ResearchAssetsMetrics;
  milestones: readonly MilestoneReadinessItem[];
}

export function HealthKpiStrip({
  projectId,
  health,
  assets,
  milestones,
}: HealthKpiStripProps) {
  const nextMilestone =
    milestones.find((m) => m.healthStatus !== 'completed') ?? milestones[0];

  const nextMilestoneDue =
    nextMilestone?.daysRemaining === null || nextMilestone === undefined
      ? null
      : nextMilestone.daysRemaining < 0
        ? `${Math.abs(nextMilestone.daysRemaining)}d overdue`
        : nextMilestone.daysRemaining === 0
          ? 'Due today'
          : `${nextMilestone.daysRemaining}d left`;

  const cells = [
    {
      label: 'Tasks',
      href: `/projects/${projectId}/work-items`,
      value: `${health.completionRate}%`,
      meta: `${health.completedItems}/${health.totalItems}`,
      alert:
        health.overdueItems > 0 ? `${health.overdueItems} overdue` : null,
    },
    {
      label: 'Next milestone',
      href: `/projects/${projectId}/milestones`,
      value: nextMilestone ? `${nextMilestone.completionRate}%` : '—',
      meta: nextMilestone ? nextMilestone.title : 'No milestones',
      alert:
        nextMilestone && nextMilestone.healthStatus === 'overdue'
          ? nextMilestoneDue
          : null,
      secondaryDue:
        nextMilestone && nextMilestone.healthStatus !== 'overdue'
          ? nextMilestoneDue
          : null,
    },
    {
      label: 'Pages',
      href: `/projects/${projectId}/writing`,
      value: String(assets?.pagesCount ?? 0),
      meta:
        (assets?.openReviewComments ?? 0) > 0
          ? `${assets?.openReviewComments ?? 0} open reviews`
          : 'Total pages',
      alert: null,
    },
    {
      label: 'Library',
      href: `/library`,
      value: String(assets?.libraryItemsCount ?? 0),
      meta:
        (assets?.annotationsCount ?? 0) > 0
          ? `${assets.annotationsCount} annotations`
          : 'Items',
      alert: null,
    },
    {
      label: 'Experiments',
      href: buildExperimentsHref({ spaceId: projectId }),
      value: String(assets?.experimentRunsCount ?? 0),
      meta:
        (assets?.verifiedCapsulesCount ?? 0) > 0
          ? `${assets.verifiedCapsulesCount} verified capsules`
          : 'Total runs',
      alert: null,
    },
  ];

  return (
    <section
      aria-label="Research assets summary"
      className="rounded-md border border-border bg-card grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-border overflow-hidden"
    >
      {cells.map((cell) => (
        <Link
          key={cell.label}
          href={cell.href}
          className="px-4 py-3.5 transition-colors hover:bg-muted/30 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-12 text-muted-foreground">{cell.label}</p>
            {cell.alert ? (
              <span className="text-11 font-medium text-destructive tabular-nums shrink-0">
                {cell.alert}
              </span>
            ) : cell.secondaryDue ? (
              <span className="text-11 text-muted-foreground tabular-nums shrink-0">
                {cell.secondaryDue}
              </span>
            ) : null}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 min-w-0">
            <span className="text-24 font-semibold tracking-tight leading-none tabular-nums text-foreground shrink-0">
              {cell.value}
            </span>
            <span className="text-11 text-muted-foreground truncate">
              {cell.meta}
            </span>
          </div>
        </Link>
      ))}
    </section>
  );
}
