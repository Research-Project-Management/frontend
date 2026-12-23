'use client';

import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Download, Search } from 'lucide-react';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@/shared/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import type {
  MilestoneReadinessItem,
  ProjectAnalyticsBreakdown,
} from '../types/analytics.types';
import { Button } from "@/shared/components/ui/button";

interface BreakdownSectionProps {
  data?: ProjectAnalyticsBreakdown;
  milestones: readonly MilestoneReadinessItem[];
  selectedMilestoneId: string | null;
  onMilestoneChange: (milestoneId: string | null) => void;
  isLoading: boolean;
}

export function BreakdownSection({
  data,
  milestones,
  selectedMilestoneId,
  onMilestoneChange,
  isLoading,
}: BreakdownSectionProps) {
  const selectedMilestoneName =
    milestones.find((m) => m.id === selectedMilestoneId)?.title ??
    'All milestones';

  const [search, setSearch] = useState('');

  const filteredMembers = useMemo(() => {
    const rows = data?.byMember ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((m) => (m.name || '').toLowerCase().includes(q));
  }, [data?.byMember, search]);

  const handleExportCsv = () => {
    const header = [
      'Assignee',
      'Backlog',
      'Started',
      'Unstarted',
      'Completed',
      'Cancelled',
    ];
    const lines = filteredMembers.map((m) => [
      `"${(m.name || 'Unknown').replace(/"/g, '""')}"`,
      m.backlog ?? 0,
      m.inProgress,
      m.unstarted ?? 0,
      m.completed,
      m.cancelled ?? 0,
    ]);
    const csv = [header.join(','), ...lines.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'team-contributions.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const priorityRows = useMemo(
    () => data?.byPriority ?? [],
    [data?.byPriority],
  );

  const handleExportPriorityCsv = () => {
    const csv = [
      'Priority,Count',
      ...priorityRows.map((p) => `${p.priority},${p.count}`),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'priority-breakdown.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading || !data) {
    return <Skeleton className="h-52 w-full rounded-md" />;
  }

  return (
    <section
      aria-label="Analytics breakdown"
      className="space-y-8"
    >
      {/* Priority Breakdown Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-15 font-semibold tracking-tight text-foreground">
            Priority
          </h2>
          <button
            type="button"
            onClick={handleExportPriorityCsv}
            disabled={priorityRows.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-12 font-medium text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>Export as csv</span>
          </button>
        </div>

        <div className="rounded-lg border border-border bg-card overflow-hidden">
          {priorityRows.length === 0 ? (
            <p className="py-8 text-center text-12 text-muted-foreground">
              No priority data yet
            </p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-12 font-medium text-muted-foreground">
                  <th className="py-2.5 px-4 font-medium w-1/2">Priority</th>
                  <th className="py-2.5 px-4 font-medium">Count</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 text-13">
                {priorityRows.map((row) => (
                  <tr
                    key={row.priority}
                    className="hover:bg-muted/25 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-medium text-foreground capitalize">
                      {row.priority}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-foreground">
                      {row.count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Assignee State Group Table */}
      <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative w-72 sm:w-80">
          <Search
            className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="w-full h-8 pl-8 pr-2.5 rounded-md border border-border bg-background text-13 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
          />
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredMembers.length === 0}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-12 font-medium text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-50"
        >
          <Download className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>Export as csv</span>
        </button>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-hidden">
      {filteredMembers.length === 0 ? (
        <p className="py-10 text-center text-12 text-muted-foreground">
          No member activity recorded yet
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-12 font-medium text-muted-foreground whitespace-nowrap">
                <th className="py-2.5 px-4 font-medium">Assignee</th>
                <th className="py-2.5 px-4 font-medium">Backlog</th>
                <th className="py-2.5 px-4 font-medium">Started</th>
                <th className="py-2.5 px-4 font-medium">Unstarted</th>
                <th className="py-2.5 px-4 font-medium">Completed</th>
                <th className="py-2.5 px-4 font-medium">Cancelled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 text-13">
              {filteredMembers.map((member) => {
                const displayName = member.name || 'Unknown';
                const initials = displayName.slice(0, 2).toUpperCase();
                return (
                  <tr
                    key={member.userId}
                    className="hover:bg-muted/25 transition-colors"
                  >
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="size-6 shrink-0">
                          {member.avatarUrl && (
                            <AvatarImage
                              src={member.avatarUrl}
                              alt={displayName}
                            />
                          )}
                          <AvatarFallback className="text-[11px]">
                            {initials}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium text-foreground truncate">
                          {displayName}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-foreground">
                      {member.backlog ?? 0}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-foreground">
                      {member.inProgress}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-foreground">
                      {member.unstarted ?? 0}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-foreground">
                      {member.completed}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-foreground">
                      {member.cancelled ?? 0}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </div>
      </div>
    </section>
  );
}
