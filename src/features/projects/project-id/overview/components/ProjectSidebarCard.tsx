'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@/shared/components/ui/avatar';
import type {
  OverviewMember,
  OverviewProjectInfo,
} from '../types/overview.types';

interface ProjectSidebarCardProps {
  project: OverviewProjectInfo;
  members: readonly OverviewMember[];
}

export function ProjectSidebarCard({
  project,
  members,
}: ProjectSidebarCardProps) {
  const params = useParams<{ spaceId?: string }>();
  const settingsSpaceId = params?.spaceId || project.id;
  return (
    <aside aria-label="Project details" className="space-y-4">
      {/* Details */}
      <div className="p-4 space-y-3">
        <h2 className="text-13 font-semibold tracking-tight text-foreground">
          Details
        </h2>

        <dl className="space-y-2 text-12">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">Identifier</dt>
            <dd className="font-mono text-11 font-medium text-foreground">
              {project.identifier}
            </dd>
          </div>
          {project.institution && (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Institution</dt>
              <dd className="text-foreground truncate max-w-[180px]">
                {project.institution}
              </dd>
            </div>
          )}
          {project.state && (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Research state</dt>
              <dd className="flex items-center gap-1.5 text-foreground truncate max-w-[180px]">
                <span
                  className="size-2 rounded-full shrink-0"
                  style={{ backgroundColor: project.state.color }}
                  aria-hidden="true"
                />
                <span className="truncate">{project.state.name}</span>
              </dd>
            </div>
          )}
          {project.startDate && (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Start date</dt>
              <dd className="text-foreground tabular-nums">
                {project.startDate}
              </dd>
            </div>
          )}
          {project.targetDate && (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted-foreground">Target date</dt>
              <dd className="text-foreground tabular-nums">
                {project.targetDate}
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">Created</dt>
            <dd className="text-foreground tabular-nums">
              {project?.createdAt?.slice(0, 10) ?? '—'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Contributors */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-13 font-semibold tracking-tight text-foreground">
            Contributors ({members.length})
          </h2>
          <Link
            href={`/spaces/${settingsSpaceId}/settings/members`}
            className="text-11 font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Manage
          </Link>
        </div>

        {members.length === 0 ? (
          <p className="text-12 text-muted-foreground">No members</p>
        ) : (
          <div className="space-y-2">
            <div className="divide-y divide-border/60">
              {members.slice(0, 5).map((m) => (
                <div
                  key={m.userId}
                  className="py-2 first:pt-0.5 last:pb-0 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar className="size-6 shrink-0">
                      {m.avatarUrl && (
                        <AvatarImage src={m.avatarUrl} alt={m.name} />
                      )}
                      <AvatarFallback className="text-10">
                        {(m.name || 'M').slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-12 font-medium text-foreground truncate">
                      {m.name}
                    </span>
                  </div>
                  <span className="text-11 text-muted-foreground capitalize shrink-0">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
            {members.length > 5 && (
              <Link
                href={`/spaces/${settingsSpaceId}/settings/members`}
                className="block pt-1 text-11 font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                +{members.length - 5} more · View all {members.length}
              </Link>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
