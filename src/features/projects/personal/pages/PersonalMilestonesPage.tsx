'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Calendar,
  Check,
  Flag,
  ListFilter,
} from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { cn } from '@/shared/lib/utils';
import { getPersonalMilestones } from '../services/personal-work.service';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
] as const;

function formatTargetDate(dateStr: string | null): {
  label: string;
  isOverdue: boolean;
} {
  if (!dateStr) return { label: 'No target date', isOverdue: false };
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) {
    return { label: 'No target date', isOverdue: false };
  }
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const isOverdue = target.getTime() < now.getTime();
  const label = target.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return { label, isOverdue };
}

export default function PersonalMilestonesPage() {
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['personal-milestones', selectedProjectId],
    queryFn: () =>
      getPersonalMilestones(
        selectedProjectId === 'all' ? undefined : selectedProjectId,
      ),
    staleTime: 30_000,
  });

  const projects = useMemo(() => data?.projects ?? [], [data?.projects]);

  const milestones = useMemo(() => {
    const list = data?.milestones ?? [];
    if (statusFilter === 'all') return list;
    return list.filter((m) => m.status === statusFilter);
  }, [data?.milestones, statusFilter]);

  const activeFilterCount =
    (selectedProjectId !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Top Header — matches Your work / Project shell h-11 */}
      <div
        className="flex items-center justify-between gap-2.5 px-4 sm:px-6 h-11 border-b border-border bg-background shrink-0 select-none"
        style={{ paddingLeft: 'max(1rem, var(--header-offset, 0px))' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Flag className="size-4 text-foreground shrink-0" />
          <h1 className="text-13 font-semibold text-foreground tracking-tight truncate">
            Milestones
          </h1>
          <span className="text-11 px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground tabular-nums">
            {milestones.length}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Filter milestones"
                className={cn(
                  'relative inline-flex items-center justify-center size-7 rounded-md border transition-colors shrink-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  activeFilterCount > 0
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted',
                )}
              >
                <ListFilter className="size-3.5 shrink-0" />
                {activeFilterCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex size-3.5 items-center justify-center rounded-full bg-primary text-[9px] font-semibold text-primary-foreground leading-none">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-56 p-1 rounded-md border border-border bg-popover shadow-overlay max-h-80 overflow-y-auto"
            >
              <DropdownMenuLabel className="px-2 py-1 text-11 font-medium text-muted-foreground">
                Project
              </DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() => setSelectedProjectId('all')}
                className="flex items-center justify-between gap-2 text-12 cursor-pointer"
              >
                <span>All projects</span>
                {selectedProjectId === 'all' && (
                  <Check className="size-3.5 text-primary shrink-0" />
                )}
              </DropdownMenuItem>
              {projects.map((p) => (
                <DropdownMenuItem
                  key={p.id}
                  onClick={() => setSelectedProjectId(p.id)}
                  className="flex items-center justify-between gap-2 text-12 cursor-pointer"
                >
                  <span className="truncate">{p.name}</span>
                  {selectedProjectId === p.id && (
                    <Check className="size-3.5 text-primary shrink-0" />
                  )}
                </DropdownMenuItem>
              ))}

              <DropdownMenuSeparator />

              <DropdownMenuLabel className="px-2 py-1 text-11 font-medium text-muted-foreground">
                Status
              </DropdownMenuLabel>
              {STATUS_OPTIONS.map((opt) => (
                <DropdownMenuItem
                  key={opt.value}
                  onClick={() => setStatusFilter(opt.value)}
                  className="flex items-center justify-between gap-2 text-12 cursor-pointer"
                >
                  <span>{opt.label}</span>
                  {statusFilter === opt.value && (
                    <Check className="size-3.5 text-primary shrink-0" />
                  )}
                </DropdownMenuItem>
              ))}

              {activeFilterCount > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => {
                      setSelectedProjectId('all');
                      setStatusFilter('all');
                    }}
                    className="justify-center text-12 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Reset filters
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Main list */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {isLoading ? (
          <WorkspaceRowListSkeleton rows={6} variant="your-work" className="p-0" />
        ) : isError ? (
          <WorkspaceErrorState
            title="Unable to load milestones"
            description="An error occurred while loading milestones across your projects."
            error={error instanceof Error ? error : new Error('Failed to load milestones')}
          />
        ) : milestones.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center gap-2">
            <div className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted/50 text-muted-foreground mb-1">
              <Flag className="size-5" />
            </div>
            <p className="text-13 font-medium text-foreground">
              No milestones found
            </p>
            <p className="text-12 text-muted-foreground max-w-sm">
              Milestones from your projects will appear here with deadlines and completion progress.
            </p>
          </div>
        ) : (
          <div className="rounded-md border border-border divide-y divide-border bg-card overflow-hidden">
            {milestones.map((m) => {
              const { label: dateLabel, isOverdue } = formatTargetDate(
                m.targetDate,
              );
              const showOverdue = isOverdue && m.status !== 'completed';

              return (
                <Link
                  key={m.id}
                  href={`/projects/${m.projectId}/milestones`}
                  className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-13 font-medium text-foreground truncate">
                        {m.name}
                      </span>
                      <span className="text-11 px-2 py-0.5 rounded-md border border-border bg-muted/50 text-muted-foreground shrink-0">
                        {m.project.name}
                      </span>
                    </div>
                    {m.description && (
                      <p className="text-12 text-muted-foreground truncate max-w-xl">
                        {m.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div
                      className={cn(
                        'inline-flex items-center gap-1.5 text-12 tabular-nums',
                        showOverdue
                          ? 'text-destructive font-medium'
                          : 'text-muted-foreground',
                      )}
                    >
                      <Calendar className="size-3.5 shrink-0" />
                      <span>{dateLabel}</span>
                    </div>

                    <div className="flex items-center gap-2 w-32">
                      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${m.progress}%` }}
                        />
                      </div>
                      <span className="text-11 text-muted-foreground tabular-nums w-9 text-right">
                        {m.completedItems}/{m.totalItems}
                      </span>
                    </div>

                    <ArrowUpRight className="size-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
