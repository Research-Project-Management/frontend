'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Activity,
  CalendarDays,
  ChevronDown,
  X,
} from 'lucide-react';
import { WorkspaceViewTransition } from '@/shared/components/layout/WorkspaceSkeleton';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@/shared/components/ui/avatar';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Calendar } from '@/shared/components/ui/calendar';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { formatLocalDateKey, parseLocalDateKey } from '@/shared/utils/format';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { formatRelativeTime } from '@/shared/lib/utils';
import { describeProjectActivityEvent } from '@/features/projects/project-id/overview/components/RecentActivityCard';
import { useProjectActivity } from '../hooks/use-project-activity';

const ENTITY_TYPE_OPTIONS = [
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

  const [entityTypes, setEntityTypes] = useState<string[]>([]);
  const [actorIds, setActorIds] = useState<string[]>([]);
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const scrollContainerRef = useRef<HTMLElement | null>(null);

  const filters = useMemo(
    () => ({
      limit: PAGE_SIZE,
      entityTypes,
      actorIds,
      from: fromDate ? `${fromDate}T00:00:00.000Z` : undefined,
      to: toDate ? `${toDate}T23:59:59.999Z` : undefined,
    }),
    [entityTypes, actorIds, fromDate, toDate],
  );

  const {
    items,
    members,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    isError,
    error,
    refetch,
  } = useProjectActivity(projectId, filters);

  const hasActiveFilters =
    entityTypes.length > 0 ||
    actorIds.length > 0 ||
    Boolean(fromDate || toDate);

  const getPresetRange = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);
    return {
      from: formatLocalDateKey(start),
      to: formatLocalDateKey(end),
    };
  };

  const toggleDatePreset = (days: number) => {
    const { from, to } = getPresetRange(days);
    if (fromDate === from && toDate === to) {
      setFromDate('');
      setToDate('');
    } else {
      setFromDate(from);
      setToDate(to);
    }

  };

  const toggleEntityType = (value: string) => {
    setEntityTypes((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
    );

  };

  const toggleActorId = (value: string) => {
    setActorIds((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
    );

  };

  const handleClearFilters = () => {
    setEntityTypes([]);
    setActorIds([]);
    setFromDate('');
    setToDate('');

  };

  const rowVirtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 44,
    overscan: 8,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();

  useEffect(() => {
    const lastItem = virtualItems[virtualItems.length - 1];
    if (!lastItem) return;
    if (
      lastItem.index >= items.length - 5 &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      void fetchNextPage();
    }
  }, [virtualItems, items.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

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

        <div className="flex flex-wrap items-center gap-2">
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
              className="h-8 px-2.5 text-12 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5 mr-1" aria-hidden="true" />
              Clear
            </Button>
          )}

          {/* Type multi-select */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-3 text-12 font-normal bg-background gap-2"
              >
                <span>Type</span>
                <ChevronDown className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-44 p-1.5 space-y-0.5">
              {ENTITY_TYPE_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  htmlFor={`type-${opt.value}`}
                  className="flex items-center gap-2.5 px-2 py-1.5 rounded-sm text-12 text-foreground hover:bg-accent cursor-pointer select-none transition-colors"
                >
                  <Checkbox
                    id={`type-${opt.value}`}
                    checked={entityTypes.includes(opt.value)}
                    onCheckedChange={() => toggleEntityType(opt.value)}
                    className="size-3.5 rounded-[3px]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </PopoverContent>
          </Popover>

          {/* Member multi-select */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-3 text-12 font-normal bg-background gap-2"
              >
                <span>Member</span>
                <ChevronDown className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-52 p-1.5 space-y-0.5 max-h-64 overflow-y-auto">
              {members.length === 0 ? (
                <p className="text-12 text-muted-foreground px-2 py-1.5">
                  No members
                </p>
              ) : (
                members.map((member) => (
                  <label
                    key={member.userId}
                    htmlFor={`member-${member.userId}`}
                    className="flex items-center gap-2.5 px-2 py-1.5 rounded-sm text-12 text-foreground hover:bg-accent cursor-pointer select-none transition-colors"
                  >
                    <Checkbox
                      id={`member-${member.userId}`}
                      checked={actorIds.includes(member.userId)}
                      onCheckedChange={() => toggleActorId(member.userId)}
                      className="size-3.5 rounded-[3px]"
                    />
                    <span className="truncate">{member.name}</span>
                  </label>
                ))
              )}
            </PopoverContent>
          </Popover>

          {/* Date range filter */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-3 text-12 font-normal bg-background gap-2"
              >
                <CalendarDays className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                <span>Date</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-56 p-1.5 space-y-0.5">
              <div className="flex items-center justify-between">
                <span className="text-12 font-semibold text-foreground">Date range</span>
                {(fromDate || toDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFromDate('');
                      setToDate('');

                    }}
                    className="text-11 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                {[
                  { id: 'preset-today', label: 'Today', days: 0 },
                  { id: 'preset-7d', label: 'Last 7 days', days: 7 },
                  { id: 'preset-30d', label: 'Last 30 days', days: 30 },
                ].map((preset) => {
                  const range = getPresetRange(preset.days);
                  const checked =
                    fromDate === range.from && toDate === range.to;
                  return (
                    <label
                      key={preset.id}
                      htmlFor={preset.id}
                      className="flex items-center gap-2 text-12 text-foreground cursor-pointer select-none py-0.5"
                    >
                      <Checkbox
                        id={preset.id}
                        checked={checked}
                        onCheckedChange={() => toggleDatePreset(preset.days)}
                      />
                      <span>{preset.label}</span>
                    </label>
                  );
                })}
                <Popover>
                  <PopoverTrigger asChild>
                    <label
                      htmlFor="preset-custom"
                      className="flex items-center gap-2 text-12 text-foreground cursor-pointer select-none py-0.5"
                    >
                      <Checkbox
                        id="preset-custom"
                        checked={
                          Boolean(fromDate || toDate) &&
                          ![0, 7, 30].some((d) => {
                            const r = getPresetRange(d);
                            return fromDate === r.from && toDate === r.to;
                          })
                        }
                      />
                      <span className="truncate tabular-nums">
                        {fromDate || toDate
                          ? `Custom (${fromDate || '...'} → ${toDate || '...'})`
                          : 'Custom'}
                      </span>
                    </label>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-auto p-2">
                    <Calendar
                      mode="range"
                      selected={{
                        from: parseLocalDateKey(fromDate),
                        to: parseLocalDateKey(toDate),
                      }}
                      onSelect={(range) => {
                        setFromDate(range?.from ? formatLocalDateKey(range.from) : '');
                        setToDate(range?.to ? formatLocalDateKey(range.to) : '');

                      }}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {isError ? (
        <ErrorState
          title="Unable to load project activity"
          description={error?.message ?? 'Please try again.'}
          action={
            <Button variant="outline" size="sm" onClick={refetch}>
              Retry
            </Button>
          }
        />
      ) : isLoading ? (
        <div className="flex-1 overflow-y-auto divide-y divide-border/60">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
            <div key={idx} className="px-3 sm:px-4 py-2.5 flex items-center gap-3">
              <Skeleton className="size-6 rounded-full shrink-0" />
              <Skeleton className="h-4 flex-1 max-w-md rounded-sm" />
              <Skeleton className="h-4 w-20 rounded-sm ml-auto" />
            </div>
          ))}
        </div>
      ) : (
        <WorkspaceViewTransition className="flex-1 flex flex-col min-h-0 w-full">
          <section
            ref={scrollContainerRef}
            aria-label="Project activity feed"
            className="flex-1 overflow-y-auto w-full"
          >
            {items.length === 0 ? (
              <EmptyState
                variant={hasActiveFilters ? 'search' : 'default'}
                title={
                  hasActiveFilters
                    ? 'No activity matches the selected filters'
                    : 'No project activity yet'
                }
                description={
                  hasActiveFilters
                    ? 'Try adjusting the type, member, or date range filters.'
                    : 'Activity from work items, pages, papers, and experiments will appear here.'
                }
              />
            ) : (
              <div
                className={
                  isFetching && !isFetchingNextPage
                    ? 'relative w-full opacity-70 transition-opacity'
                    : 'relative w-full'
                }
                style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
              >
                {virtualItems.map((virtualRow) => {
                  const act = items[virtualRow.index];
                  if (!act) return null;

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
                      data-index={virtualRow.index}
                      ref={rowVirtualizer.measureElement}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      className="px-3 sm:px-4 py-2.5 border-b border-border/60 flex items-center justify-between gap-4 text-12 hover:bg-muted/40 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <Avatar className="size-6 shrink-0">
                          {avatar && <AvatarImage src={avatar} alt={name} />}
                          <AvatarFallback className="text-10">
                            {(name || 'M').slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>

                        <p className="text-foreground leading-snug truncate">
                          <span className="font-medium mr-1.5">{name}</span>
                          <span className="text-muted-foreground">
                            {describeProjectActivityEvent(act)}
                          </span>
                        </p>

                        <Badge
                          variant="secondary"
                          className="text-10 font-medium capitalize text-muted-foreground shrink-0"
                        >
                          {typeLabel}
                        </Badge>
                      </div>

                      <span className="text-11 text-muted-foreground tabular-nums shrink-0 text-right">
                        {formatRelativeTime(act.createdAt)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </WorkspaceViewTransition>
      )}
    </div>
  );
}

export default ProjectActivityPage;
