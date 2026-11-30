'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ProjectMetadata,
  ProjectStatusUpdate,
} from '../types/overview.types';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/shared/components/ui/popover';
import {
  Building2,
  Calendar,
  Users,
  Settings,
  Clock,
  Flag,
  User,
  Check,
  ExternalLink,
} from 'lucide-react';
import { cn, formatDate as formatGlobalDate } from '@/shared/lib/utils';
import { useProjectStatesSettings } from '../../settings/hooks/use-project-states-settings';

interface ProjectPropertiesSidebarProps {
  project: ProjectMetadata;
  currentUpdate?: ProjectStatusUpdate | null;
}

const PRIORITY_CONFIG: Record<
  string,
  { label: string; color: string; dotColor: string }
> = {
  urgent: { label: 'Urgent', color: 'text-destructive', dotColor: 'bg-destructive' },
  high: { label: 'High', color: 'text-warning', dotColor: 'bg-warning' },
  medium: { label: 'Medium', color: 'text-primary', dotColor: 'bg-primary' },
  low: { label: 'Low', color: 'text-muted-foreground', dotColor: 'bg-muted-foreground' },
  none: { label: 'None', color: 'text-muted-foreground/60', dotColor: 'bg-muted-foreground/40' },
};

function formatDate(dateStr: string | null): string {
  if (!dateStr) return 'Not set';
  const formatted = formatGlobalDate(dateStr);
  return formatted === '-' ? dateStr : formatted;
}

export function ProjectPropertiesSidebar({
  project,
}: ProjectPropertiesSidebarProps) {
  const { states: projectStates, transitionState, isMutating } = useProjectStatesSettings(project.id);
  const [openStatePopover, setOpenStatePopover] = useState(false);

  // Directly bind state info returned from DB via project.state
  const stateName =
    typeof project.state === 'object' && project.state !== null
      ? project.state.name
      : typeof project.state === 'string'
        ? project.state
        : null;

  const stateColor =
    typeof project.state === 'object' && project.state !== null && project.state.color
      ? project.state.color
      : null;

  const priorityMeta = PRIORITY_CONFIG[project.priority] || {
    label: project.priority || 'None',
    color: 'text-foreground',
    dotColor: 'bg-muted-foreground',
  };

  const membersList = project.members || [];
  const displayMembers = membersList.slice(0, 5);
  const totalMembers = project.totalMembers ?? membersList.length;
  const remainingCount = Math.max(0, totalMembers - displayMembers.length);

  return (
    <div className="flex flex-col gap-4">
      {/* Properties Inspector Card - Bound directly to database */}
      <div className="rounded-lg border border-border bg-card p-4 sm:p-5 flex flex-col gap-4 transition-colors">
        <div className="flex items-center justify-between">
          <h3 className="text-13 font-semibold tracking-tight text-foreground">
            Properties
          </h3>
        </div>

        {/* Key-Value Properties Rows from DB */}
        <div className="flex flex-col gap-3 text-12">
          {/* State */}
          <div className="flex items-center justify-between py-1 border-b border-border/50">
            <span className="text-muted-foreground font-medium flex items-center gap-1.5">
              <Clock className="size-3.5" /> State
            </span>
            <Popover open={openStatePopover} onOpenChange={setOpenStatePopover}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  disabled={isMutating || projectStates.length === 0}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-11 font-medium bg-muted/60 hover:bg-muted text-foreground border border-border/70 cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  title="Click to change project state"
                >
                  {stateColor && (
                    <span
                      className="size-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: stateColor }}
                    />
                  )}
                  <span>{stateName || 'Unassigned'}</span>
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-48 p-1 rounded-md border border-border bg-popover z-100 space-y-0.5 shadow-overlay"
              >
                {projectStates.map((s) => {
                  const isCurrent =
                    s.name === stateName ||
                    (typeof project.state === 'object' &&
                      project.state !== null &&
                      'id' in project.state &&
                      s.id === project.state.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={async () => {
                        await transitionState(s.id);
                        setOpenStatePopover(false);
                      }}
                      className={cn(
                        'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-12 transition-colors cursor-pointer text-left',
                        isCurrent
                          ? 'bg-muted font-medium text-foreground'
                          : 'hover:bg-muted text-foreground'
                      )}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: s.color || '#0284c7' }}
                        />
                        <span className="truncate">{s.name}</span>
                      </div>
                      {isCurrent && <Check className="size-3.5 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </PopoverContent>
            </Popover>
          </div>

          {/* Priority */}
          <div className="flex items-center justify-between py-1 border-b border-border/50">
            <span className="text-muted-foreground font-medium flex items-center gap-1.5">
              <Flag className="size-3.5" /> Priority
            </span>
            <div className="inline-flex items-center gap-1.5 text-12 font-medium capitalize">
              <span className={`size-1.5 rounded-full ${priorityMeta.dotColor}`} />
              <span className={priorityMeta.color}>{priorityMeta.label}</span>
            </div>
          </div>

          {/* Lead */}
          <div className="flex items-center justify-between py-1 border-b border-border/50">
            <span className="text-muted-foreground font-medium flex items-center gap-1.5">
              <User className="size-3.5" /> Lead
            </span>
            {project.lead ? (
              <div className="flex items-center gap-1.5">
                <div className="size-5 rounded-full bg-muted border border-border flex items-center justify-center overflow-hidden shrink-0">
                  {project.lead.avatar ? (
                    <img
                      src={project.lead.avatar}
                      alt={project.lead.name}
                      className="size-full object-cover"
                    />
                  ) : (
                    <User className="size-3 text-muted-foreground" />
                  )}
                </div>
                <span className="font-medium text-foreground text-12">
                  {project.lead.name}
                </span>
              </div>
            ) : (
              <span className="text-muted-foreground italic text-11">Unassigned</span>
            )}
          </div>

          {/* Institution */}
          <div className="flex items-center justify-between gap-3 py-1 border-b border-border/50">
            <span className="text-muted-foreground font-medium flex items-center gap-1.5 shrink-0">
              <Building2 className="size-3.5" /> Institution
            </span>
            {project.institution ? (
              <span
                className="font-medium text-foreground text-12 truncate text-right"
                title={project.institution}
              >
                {project.institution}
              </span>
            ) : (
              <span className="text-muted-foreground text-11">Not set</span>
            )}
          </div>

          {/* Start date */}
          <div className="flex items-center justify-between py-1 border-b border-border/50">
            <span className="text-muted-foreground font-medium flex items-center gap-1.5">
              <Calendar className="size-3.5" /> Start date
            </span>
            <span
              className={
                project.startDate
                  ? 'text-foreground font-medium font-mono text-11'
                  : 'text-muted-foreground text-11'
              }
            >
              {formatDate(project.startDate)}
            </span>
          </div>

          {/* Target date */}
          <div className="flex items-center justify-between py-1">
            <span className="text-muted-foreground font-medium flex items-center gap-1.5">
              <Calendar className="size-3.5" /> Target date
            </span>
            <span
              className={
                project.isOverdue
                  ? 'font-semibold font-mono text-11 text-destructive'
                  : project.targetDate
                    ? 'text-foreground font-medium font-mono text-11'
                    : 'text-muted-foreground text-11'
              }
            >
              {formatDate(project.targetDate)}
              {project.isOverdue && (
                <span className="ml-1 text-11 uppercase tracking-wider font-sans font-semibold">
                  (Overdue)
                </span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Team Members Card - Bound to DB project_members */}
      <div className="rounded-lg border border-border bg-card p-4 sm:p-5 flex flex-col gap-3.5 transition-colors">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <h3 className="text-13 font-semibold tracking-tight text-foreground">
              Members
            </h3>
            <span className="text-11 text-muted-foreground font-mono">
              {totalMembers}
            </span>
          </div>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-11 font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <Link href={`/projects/${project.id}/settings/members`}>
              Manage
            </Link>
          </Button>
        </div>

        {displayMembers.length > 0 ? (
          <div className="flex flex-col divide-y divide-border/40">
            {displayMembers.map((member) => (
              <div
                key={member.id}
                className="py-2 flex items-center justify-between gap-2 text-12 first:pt-0 last:pb-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="size-6 rounded-full bg-muted border border-border flex items-center justify-center overflow-hidden shrink-0">
                    {member.avatar ? (
                      <img
                        src={member.avatar}
                        alt={member.name}
                        className="size-full object-cover"
                      />
                    ) : (
                      <User className="size-3 text-muted-foreground" />
                    )}
                  </div>
                  <span className="font-medium text-foreground truncate">
                    {member.name}
                  </span>
                </div>
                <Badge
                  variant="outline"
                  className="h-5 px-2 text-11 font-medium uppercase tracking-wider text-muted-foreground border-border/80"
                >
                  {member.role || 'Member'}
                </Badge>
              </div>
            ))}

            {remainingCount > 0 && (
              <div className="pt-2 text-11 text-muted-foreground text-center">
                + {remainingCount} more members
              </div>
            )}
          </div>
        ) : (
          <div className="text-12 text-muted-foreground italic py-1">
            No additional members added yet.
          </div>
        )}
      </div>

      {/* Quick Links Card */}
      <div className="rounded-lg border border-border bg-card p-4 flex flex-col gap-2.5 transition-colors">
        <span className="text-11 font-semibold uppercase tracking-wider text-muted-foreground">
          Quick Access
        </span>
        <div className="flex flex-col gap-1 text-12">
          <Link
            href={`/projects/${project.id}/work-items`}
            className="flex items-center justify-between p-2 rounded-md hover:bg-muted/50 text-foreground transition-colors"
          >
            <span>All Work Items</span>
            <ExternalLink className="size-3 text-muted-foreground" />
          </Link>
          <Link
            href={`/projects/${project.id}/pages`}
            className="flex items-center justify-between p-2 rounded-md hover:bg-muted/50 text-foreground transition-colors"
          >
            <span>Project Documents & Pages</span>
            <ExternalLink className="size-3 text-muted-foreground" />
          </Link>
          <Link
            href={`/projects/${project.id}/experiments`}
            className="flex items-center justify-between p-2 rounded-md hover:bg-muted/50 text-foreground transition-colors"
          >
            <span>Experiments & Datasets</span>
            <ExternalLink className="size-3 text-muted-foreground" />
          </Link>
          <Link
            href={`/projects/${project.id}/analytics`}
            className="flex items-center justify-between p-2 rounded-md hover:bg-muted/50 text-foreground transition-colors"
          >
            <span>Project Analytics</span>
            <ExternalLink className="size-3 text-muted-foreground" />
          </Link>
          <Link
            href={`/projects/${project.id}/archives`}
            className="flex items-center justify-between p-2 rounded-md hover:bg-muted/50 text-foreground transition-colors"
          >
            <span>Project Archives</span>
            <ExternalLink className="size-3 text-muted-foreground" />
          </Link>
          <Link
            href={`/projects/${project.id}/settings`}
            className="flex items-center justify-between p-2 rounded-md hover:bg-muted/50 text-foreground transition-colors"
          >
            <span>General Settings</span>
            <ExternalLink className="size-3 text-muted-foreground" />
          </Link>
        </div>
      </div>
    </div>
  );
}
