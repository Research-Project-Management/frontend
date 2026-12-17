'use client';

import React from 'react';
import { Check, ChevronDown } from 'lucide-react';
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

  if (isLoading || !data) {
    return <Skeleton className="h-52 w-full rounded-md" />;
  }

  return (
    <section
      aria-label="Researcher contributions"
      className="rounded-md border border-border bg-card overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
        <h2 className="text-13 font-semibold tracking-tight text-foreground">
          Team contributions
        </h2>

        {(milestones?.length ?? 0) > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1 h-7 px-2 rounded-md border border-border bg-background text-11 font-medium text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary max-w-[180px]"
              >
                <span className="truncate">{selectedMilestoneName}</span>
                <ChevronDown
                  className="size-3 text-muted-foreground shrink-0"
                  aria-hidden="true"
                />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem
                onClick={() => onMilestoneChange(null)}
                className="text-12 flex items-center justify-between cursor-pointer"
              >
                <span>All milestones</span>
                {selectedMilestoneId === null && (
                  <Check className="size-3.5 text-foreground" />
                )}
              </DropdownMenuItem>
              {milestones.map((ms) => (
                <DropdownMenuItem
                  key={ms.id}
                  onClick={() => onMilestoneChange(ms.id)}
                  className="text-12 flex items-center justify-between cursor-pointer"
                >
                  <span className="truncate">{ms.title}</span>
                  {selectedMilestoneId === ms.id && (
                    <Check className="size-3.5 text-foreground shrink-0" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {!data?.byMember || data.byMember.length === 0 ? (
        <p className="py-10 text-center text-12 text-muted-foreground">
          No member activity recorded yet
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border text-11 font-medium text-muted-foreground whitespace-nowrap">
                <th className="py-2.5 px-4 font-medium">Member</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  Tasks (Done / Total)
                </th>
                <th className="py-2.5 px-3 font-medium text-right">Overdue</th>
                <th className="py-2.5 px-3 font-medium text-right">Pages</th>
                <th className="py-2.5 px-3 font-medium text-right">
                  Experiments
                </th>
                <th className="py-2.5 px-4 font-medium text-right">
                  Library notes
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 text-13">
              {data.byMember.map((member) => {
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
                          <AvatarFallback className="text-10">
                            {initials}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium text-foreground truncate">
                          {displayName}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-foreground">
                      {member.completed} / {member.total}
                    </td>
                    <td
                      className={cn(
                        'py-2.5 px-3 text-right tabular-nums',
                        member.overdue > 0
                          ? 'text-destructive font-medium'
                          : 'text-muted-foreground',
                      )}
                    >
                      {member.overdue}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                      {member.pagesCount}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                      {member.experimentRunsCount ?? 0}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-muted-foreground">
                      {member.libraryNotesCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
