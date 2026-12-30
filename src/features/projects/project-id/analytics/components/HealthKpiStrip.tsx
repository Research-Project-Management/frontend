'use client';

import React from 'react';
import Link from 'next/link';
import type {
  ProjectHealthMetrics,
  StateGroupCountItem,
} from '../types/analytics.types';

interface HealthKpiStripProps {
  projectId: string;
  health: ProjectHealthMetrics;
  byStateGroup?: readonly StateGroupCountItem[];
}

export function HealthKpiStrip({
  projectId,
  health,
  byStateGroup = [],
}: HealthKpiStripProps) {
  const getCount = (group: string) => {
    const row = byStateGroup.find((g) => g.group === group);
    return row ? row.count : '—';
  };

  const cells = [
    { label: 'Total Work items', value: health.totalItems },
    { label: 'Started Work items', value: getCount('started') },
    { label: 'Backlog Work items', value: getCount('backlog') },
    { label: 'Unstarted Work items', value: getCount('unstarted') },
    { label: 'Completed Work items', value: health.completedItems },
  ];

  return (
    <section
      aria-label="Work items summary"
      className="space-y-4 pb-6 border-b border-border/60"
    >
      <h2 className="text-16 font-semibold tracking-tight text-foreground">
        Work items
      </h2>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6">
        {cells.map((cell) => (
          <Link
            key={cell.label}
            href={`/spaces/${projectId}/work-items`}
            className="min-w-0 outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-sm group"
          >
            <p className="text-12 text-muted-foreground group-hover:text-foreground transition-colors">
              {cell.label}
            </p>
            <p className="mt-1.5 text-20 font-semibold tabular-nums text-foreground">
              {cell.value}
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
