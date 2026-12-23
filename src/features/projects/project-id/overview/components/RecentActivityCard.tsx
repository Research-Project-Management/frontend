'use client';

import React from 'react';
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
  activities,
  isLoading,
}: RecentActivityCardProps) {
  return (
    <section aria-label="Activity" className="space-y-3">
      <h3 className="text-13 font-semibold tracking-tight text-foreground pb-2.5 border-b border-border/60">
        Activity
      </h3>

      {isLoading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-7 w-full rounded-sm" />
          ))}
        </div>
      ) : activities.length === 0 ? (
        <p className="py-4 text-12 text-muted-foreground">
          No activity yet.
        </p>
      ) : (
        <div className="space-y-3">
          {activities.map((act) => {
            const name =
              act.actor?.name || act.actor?.profile?.name || 'Team member';
            const avatar =
              act.actor?.avatar || act.actor?.profile?.avatar || undefined;
            const initials = name.slice(0, 2).toUpperCase();

            return (
              <div
                key={act.id}
                className="flex items-center gap-2.5 text-13 leading-snug"
              >
                <Avatar className="size-6 shrink-0">
                  {avatar && <AvatarImage src={avatar} alt={name} />}
                  <AvatarFallback className="text-[10px]">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <p className="min-w-0 text-foreground">
                  <span className="font-medium">{name}</span>{' '}
                  <span className="text-muted-foreground">
                    {describeProjectActivityEvent(act)}
                  </span>
                  <span className="text-muted-foreground">
                    {' '}• {formatRelativeTime(act.createdAt)}
                  </span>
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
