'use client';

import React from 'react';
import Link from 'next/link';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@/shared/components/ui/avatar';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { formatRelativeTime } from '@/shared/lib/utils';
import type { ProjectActivityEvent } from '../types/overview.types';

export function describeProjectActivityEvent(ev: ProjectActivityEvent): string {
  if (ev.entityType === 'experiment') {
    const label = ev.newValue ? ` "${ev.newValue}"` : '';
    if (ev.verb === 'logged_run') return `logged experiment run${label}`;
    if (ev.verb === 'froze_run') return `froze camera-ready run${label}`;
    if (ev.verb === 'verified_capsule') return `verified reproducibility capsule${label}`;
    if (ev.verb === 'created') return `created experiment${label}`;
  }
  const entity = ev.entityType.replace(/_/g, ' ');
  if (ev.verb === 'created') return `created a ${entity}`;
  if (ev.verb === 'deleted') return `deleted a ${entity}`;
  if (ev.field && ev.newValue) {
    return ev.oldValue
      ? `changed ${ev.field} from "${ev.oldValue}" to "${ev.newValue}"`
      : `set ${ev.field} to "${ev.newValue}"`;
  }
  return `${ev.verb.replace(/_/g, ' ')} ${entity}`;
}

interface RecentActivityCardProps {
  projectId?: string;
  activities: readonly ProjectActivityEvent[];
  isLoading: boolean;
}

export function RecentActivityCard({
  projectId,
  activities,
  isLoading,
}: RecentActivityCardProps) {
  return (
    <section
      aria-label="Recent activity"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-13 font-semibold tracking-tight text-foreground">
          Recent activity
        </h2>
        {projectId && (
          <Link
            href={`/projects/${projectId}/activity`}
            className="text-11 font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            View all
          </Link>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-8 w-full rounded-sm" />
          ))}
        </div>
      ) : activities.length === 0 ? (
        <p className="py-6 text-center text-12 text-muted-foreground">
          No recent activity
        </p>
      ) : (
        <div className="divide-y divide-border/60">
          {activities.map((act) => {
            const name =
              act.actor?.name || act.actor?.profile?.name || 'Team member';
            const avatar =
              act.actor?.avatar || act.actor?.profile?.avatar || undefined;
            return (
              <div
                key={act.id}
                className="py-2.5 first:pt-1 last:pb-0 flex items-start gap-2.5 text-12"
              >
                <Avatar className="size-6 shrink-0 mt-0.5">
                  {avatar && <AvatarImage src={avatar} alt={name} />}
                  <AvatarFallback className="text-10">
                    {(name || 'M').slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="text-foreground leading-snug">
                    <span className="font-medium mr-1.5">{name}</span>
                    <span className="text-muted-foreground">
                      {describeProjectActivityEvent(act)}
                    </span>
                  </p>
                  <span className="text-11 text-muted-foreground tabular-nums mt-0.5 block">
                    {formatRelativeTime(act.createdAt)}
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
