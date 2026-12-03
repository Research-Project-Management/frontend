'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Calendar, Flag, Loader2 } from 'lucide-react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { cn } from '@/shared/lib/utils';
import { getPersonalMilestones } from '../services/personal-work.service';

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

  const { data, isLoading } = useQuery({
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

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-border bg-background shrink-0">
        <div className="flex items-center gap-2.5">
          <Flag className="size-4 text-muted-foreground shrink-0" />
          <h1 className="text-sm font-semibold text-foreground tracking-tight">
            Milestones
          </h1>
          <span className="text-11 px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground tabular-nums">
            {milestones.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Select
            value={selectedProjectId}
            onValueChange={setSelectedProjectId}
          >
            <SelectTrigger className="h-8 w-44 text-12">
              <SelectValue placeholder="All projects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-32 text-12">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Main list */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-13 text-muted-foreground gap-2">
            <Loader2 className="size-4 animate-spin shrink-0" />
            Loading milestones...
          </div>
        ) : milestones.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center gap-2">
            <Flag className="size-8 text-muted-foreground/50" />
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
