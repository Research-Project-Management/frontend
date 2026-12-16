'use client';

import { CheckCircle2, CircleAlert, Clock3 } from 'lucide-react';
import type { OverviewStatusUpdate } from '../types/overview.types';

interface ProjectStatusCardProps {
  update: OverviewStatusUpdate | null;
}

const STATUS_META = {
  on_track: { label: 'On track', icon: CheckCircle2, className: 'text-success' },
  at_risk: { label: 'At risk', icon: CircleAlert, className: 'text-warning' },
  off_track: { label: 'Off track', icon: CircleAlert, className: 'text-destructive' },
} as const;

export function ProjectStatusCard({ update }: ProjectStatusCardProps) {
  const meta = update ? STATUS_META[update.status as keyof typeof STATUS_META] : null;
  const Icon = meta?.icon ?? Clock3;

  return (
    <section
      aria-label="Latest project update"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className={`size-4 ${meta?.className ?? 'text-muted-foreground'}`} aria-hidden="true" />
          <h2 className="text-13 font-semibold tracking-tight text-foreground">
            Latest project update
          </h2>
        </div>
        {meta && <span className={`text-11 font-medium ${meta.className}`}>{meta.label}</span>}
      </div>

      {update ? (
        <div className="space-y-1.5">
          <p className="text-12 text-foreground leading-relaxed">{update.message}</p>
          <p className="text-11 text-muted-foreground">
            {update.author.name} · {new Intl.DateTimeFormat('en-US', {
              dateStyle: 'medium',
            }).format(new Date(update.createdAt))}
          </p>
        </div>
      ) : (
        <p className="text-12 text-muted-foreground">
          No project update has been posted yet.
        </p>
      )}
    </section>
  );
}
