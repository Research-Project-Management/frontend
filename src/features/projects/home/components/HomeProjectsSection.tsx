'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Plus, ArrowRight } from 'lucide-react';
import { Section } from './layouts/section';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { ProjectAvatar } from '@/shared/components/icons';
import { useProjectsQuery } from '@/features/projects/shell/hooks/use-project';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { APP_EVENTS, emitAppEvent } from '@/config/events';

const emptySubscribe = () => () => {};

export default function HomeProjectsSection() {
  const hasMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const { projects = [], isLoading } = useProjectsQuery();
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.isArchived),
    [projects],
  );

  const actionButton = (
    <Button
      type="button"
      onClick={() => emitAppEvent(APP_EVENTS.OPEN_CREATE_PROJECT)}
      variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start relative flex items-center gap-1.5 text-12 font-medium text-primary hover:underline transition-colors cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring touch-manipulation sm:after:hidden after:absolute after:-inset-1.5 after:content-['']"
    >
      <Plus className="size-3.5 text-primary shrink-0" />
      <span>New project</span>
    </Button>
  );

  return (
    <Section title="Projects" action={actionButton}>
      {!hasMounted || isLoading ? (
        <div className="grid grid-cols-1 @sm:grid-cols-2 @2xl:grid-cols-3 gap-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-[68px] rounded-md border border-border bg-card p-3.5 flex items-center gap-3"
            >
              <Skeleton className="size-9 rounded-md shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <Skeleton className="h-3.5 w-28 rounded-sm" />
                <Skeleton className="h-2.5 w-16 rounded-sm" />
              </div>
            </div>
          ))}
        </div>
      ) : activeProjects.length === 0 ? null : (
        <div className="grid grid-cols-1 @sm:grid-cols-2 @2xl:grid-cols-3 gap-3">
          {activeProjects.slice(0, 6).map((proj) => {
            const memberCount = Array.isArray(proj.members) && proj.members.length > 0
              ? proj.members.length
              : (typeof proj.memberCount === 'number' && proj.memberCount > 0 ? proj.memberCount : 1);

            return (
              <Link
                key={proj.id}
                href={`/spaces/${encodeURIComponent(proj.spaceId)}/overview`}
                onClick={() =>
                  setProjectSpace({
                    spaceId: proj.spaceId,
                    name: proj.name,
                    avatar: proj.avatar ?? null,
                  })
                }
                className="group flex items-center gap-3 rounded-md border border-border bg-background p-3.5 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <ProjectAvatar
                  avatar={proj.avatar}
                  name={proj.name}
                  id={proj.id}
                  size="md"
                  className="size-9 rounded-md shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-13 font-medium text-foreground truncate">
                    {proj.name}
                  </div>
                  <div className="text-11 text-muted-foreground truncate mt-0.5">
                    {proj.identifier ? `${proj.identifier} · ` : ''}
                    {memberCount} member{memberCount > 1 ? 's' : ''}
                  </div>
                </div>
                <span className="size-7 rounded-md flex items-center justify-center shrink-0 text-muted-foreground group-hover:bg-muted group-hover:text-foreground transition-colors">
                  <ArrowRight className="size-3.5 shrink-0" />
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </Section>
  );
}
