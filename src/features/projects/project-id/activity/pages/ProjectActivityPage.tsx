'use client';

import React, { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { Activity, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { WorkspaceViewTransition } from '@/shared/components/layout/WorkspaceSkeleton';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@/shared/components/ui/avatar';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { formatRelativeTime } from '@/shared/lib/utils';
import { describeProjectActivityEvent } from '@/features/projects/project-id/overview/components/RecentActivityCard';
import { useProjectActivity } from '../hooks/use-project-activity';

const ENTITY_TYPE_OPTIONS = [
  { value: 'all', label: 'All types' },
  { value: 'work_item', label: 'Work items' },
  { value: 'comment', label: 'Comments' },
  { value: 'page', label: 'Pages' },
  { value: 'paper', label: 'Papers' },
  { value: 'experiment', label: 'Experiments' },
  { value: 'project', label: 'Project' },
  { value: 'file', label: 'Files' },
] as const;

const PAGE_SIZE = 25;

export function ProjectActivityPage() {
  const params = useParams<{ projectId?: string }>();
  const projectId = params?.projectId ?? '';

  const [entityType, setEntityType] = useState<string>('all');
  const [actorId, setActorId] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  const filters = useMemo(
    () => ({
      page,
      limit: PAGE_SIZE,
      entityType,
      actorId,
      from: fromDate ? `${fromDate}T00:00:00.000Z` : undefined,
      to: toDate ? `${toDate}T23:59:59.999Z` : undefined,
    }),
    [page, entityType, actorId, fromDate, toDate],
  );

  const { feed, members, isLoading, isFetching, isError, error, refetch } =
    useProjectActivity(projectId, filters);

  const hasActiveFilters =
    entityType !== 'all' ||
    actorId !== 'all' ||
    fromDate !== '' ||
    toDate !== '';

  const handleEntityTypeChange = (value: string) => {
    setEntityType(value);
    setPage(1);
  };

  const handleActorChange = (value: string) => {
    setActorId(value);
    setPage(1);
  };

  const handleFromDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFromDate(e.target.value);
    setPage(1);
  };

  const handleToDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setToDate(e.target.value);
    setPage(1);
  };

  const handleClearFilters = () => {
    setEntityType('all');
    setActorId('all');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const items = feed?.items ?? [];
  const total = feed?.total ?? 0;
  const currentPage = feed?.page ?? page;
  const totalPages = Math.max(1, feed?.totalPages ?? 1);

  return (
    <div className="flex-1 flex min-h-0 flex-col h-full bg-background overflow-hidden">
      <header
        className="h-11 border-b border-border px-3 sm:px-4 flex items-center justify-between gap-2.5 bg-transparent shrink-0 text-13 w-full min-w-0 select-none sticky top-0 z-20"
        style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Activity
            className="size-4 text-foreground shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h1 className="text-13 font-semibold text-foreground tracking-tight truncate">
            Activity
          </h1>
        </div>

        {!isLoading && !isError && (
          <span className="text-12 text-muted-foreground tabular-nums shrink-0">
            {total} {total === 1 ? 'event' : 'events'}
          </span>
        )}
      </header>

      <div className="border-b border-border bg-card/40 px-3 sm:px-4 py-2.5 shrink-0">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-2">
          <Select value={entityType} onValueChange={handleEntityTypeChange}>
            <SelectTrigger size="sm" className="w-[150px] text-12 bg-background">
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              {ENTITY_TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-12">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={actorId} onValueChange={handleActorChange}>
            <SelectTrigger size="sm" className="w-[170px] text-12 bg-background">
              <SelectValue placeholder="All members" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-12">
                All members
              </SelectItem>
              {members.map((member) => (
                <SelectItem
                  key={member.userId}
                  value={member.userId}
                  className="text-12"
                >
                  {member.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex items-center gap-1.5">
            <Input
              type="date"
              aria-label="From date"
              value={fromDate}
              onChange={handleFromDateChange}
              max={toDate || undefined}
              className="h-8 w-[140px] text-12 bg-background tabular-nums"
            />
            <span className="text-12 text-muted-foreground">to</span>
            <Input
              type="date"
              aria-label="To date"
              value={toDate}
              onChange={handleToDateChange}
              min={fromDate || undefined}
              className="h-8 w-[140px] text-12 bg-background tabular-nums"
            />
          </div>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
              className="h-8 px-2.5 text-12 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5 mr-1" aria-hidden="true" />
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {isError ? (
        <WorkspaceErrorState
          title="Unable to load project activity"
          description={error?.message ?? 'Please try again.'}
          action={
            <Button variant="outline" size="sm" onClick={refetch}>
              Retry
            </Button>
          }
        />
      ) : isLoading ? (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-5xl mx-auto rounded-md border border-border bg-card p-4 space-y-3">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <Skeleton key={idx} className="h-11 w-full rounded-sm" />
            ))}
          </div>
        </div>
      ) : (
        <WorkspaceViewTransition className="flex-1 overflow-y-auto p-4 sm:p-6 w-full">
          <div className="max-w-5xl mx-auto space-y-4">
            <section
              aria-label="Project activity feed"
              className="rounded-md border border-border bg-card overflow-hidden"
            >
              {items.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-2">
                  <p className="text-13 font-medium text-foreground">
                    {hasActiveFilters
                      ? 'No activity matches the selected filters'
                      : 'No project activity yet'}
                  </p>
                  <p className="text-12 text-muted-foreground">
                    {hasActiveFilters
                      ? 'Try adjusting the type, member, or date range filters.'
                      : 'Activity from work items, pages, papers, and experiments will appear here.'}
                  </p>
                </div>
              ) : (
                <div
                  className={
                    isFetching
                      ? 'divide-y divide-border/60 opacity-70 transition-opacity'
                      : 'divide-y divide-border/60'
                  }
                >
                  {items.map((act) => {
                    const name =
                      act.actor?.name ||
                      act.actor?.profile?.name ||
                      'Team member';
                    const avatar =
                      act.actor?.avatar ||
                      act.actor?.profile?.avatar ||
                      undefined;
                    const typeLabel = act.entityType.replace(/_/g, ' ');

                    return (
                      <div
                        key={act.id}
                        className="px-4 py-3 flex items-start gap-3 text-12 hover:bg-muted/30 transition-colors"
                      >
                        <Avatar className="size-7 shrink-0 mt-0.5">
                          {avatar && <AvatarImage src={avatar} alt={name} />}
                          <AvatarFallback className="text-10">
                            {(name || 'M').slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-foreground leading-snug">
                              <span className="font-medium mr-1.5">{name}</span>
                              <span className="text-muted-foreground">
                                {describeProjectActivityEvent(act)}
                              </span>
                            </p>
                            <Badge
                              variant="secondary"
                              className="text-10 font-medium capitalize shrink-0"
                            >
                              {typeLabel}
                            </Badge>
                          </div>

                          <span className="text-11 text-muted-foreground tabular-nums block">
                            {formatRelativeTime(act.createdAt)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {total > 0 && (
              <div className="flex items-center justify-between gap-2 text-12 text-muted-foreground">
                <span className="tabular-nums">
                  Page {currentPage} of {totalPages} · {total}{' '}
                  {total === 1 ? 'event' : 'events'}
                </span>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1 || isFetching}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 px-2.5 text-12"
                  >
                    <ChevronLeft className="size-3.5 mr-1" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalPages || isFetching}
                    onClick={() => setPage((p) => p + 1)}
                    className="h-7 px-2.5 text-12"
                  >
                    Next
                    <ChevronRight className="size-3.5 ml-1" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </WorkspaceViewTransition>
      )}
    </div>
  );
}

export default ProjectActivityPage;
