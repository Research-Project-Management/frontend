'use client';

import React from 'react';
import Link from 'next/link';
import { WorkItemMetrics } from '../types/overview.types';
import {
  CheckCircle2,
  Clock,
  CircleDot,
  Inbox,
  AlertTriangle,
  ArrowRight,
  BarChart2,
  Plus,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';

interface WorkItemProgressCardProps {
  projectId: string;
  metrics: WorkItemMetrics;
}

export function WorkItemProgressCard({
  projectId,
  metrics,
}: WorkItemProgressCardProps) {
  const {
    completed = 0,
    started = 0,
    unstarted = 0,
    backlog = 0,
    overdue = 0,
    cancelled = 0,
    completionPercentage = 0,
  } = metrics || {};

  const totalCount =
    metrics?.totalWorkItems ??
    (metrics as { totalIssues?: number })?.totalIssues ??
    0;

  // Calculate percentages
  const actionableTotal = Math.max(0, totalCount - cancelled);
  const completedPct = actionableTotal > 0 ? (completed / actionableTotal) * 100 : 0;
  const startedPct = actionableTotal > 0 ? (started / actionableTotal) * 100 : 0;
  const unstartedPct = actionableTotal > 0 ? (unstarted / actionableTotal) * 100 : 0;
  const backlogPct = actionableTotal > 0 ? (backlog / actionableTotal) * 100 : 0;

  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-5 flex flex-col gap-4 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <h2 className="text-13 font-semibold tracking-tight text-foreground">
            Progress
          </h2>
          <span className="text-11 font-mono text-muted-foreground">
            {completed}/{actionableTotal}
          </span>
          {overdue > 0 && (
            <Link
              href={`/projects/${projectId}/work-items`}
              className="inline-flex items-center gap-1 h-5 px-1.5 rounded-sm bg-warning/10 text-warning text-11 font-medium hover:bg-warning/15 transition-colors"
            >
              <AlertTriangle className="size-3 shrink-0" />
              <span>{overdue} overdue</span>
            </Link>
          )}
        </div>

        <Button
          asChild
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-12 font-medium text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
        >
          <Link href={`/projects/${projectId}/work-items`}>
            <span>Work items</span>
            <ArrowRight className="size-3 ml-1" />
          </Link>
        </Button>
      </div>

      {/* Multi-segment Progress Bar */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-12">
          <span className="text-muted-foreground">Completion</span>
          <span className="font-semibold text-foreground font-mono">
            {completionPercentage}%
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden flex">
          {completedPct > 0 && (
            <div
              style={{ width: `${completedPct}%` }}
              className="h-full bg-success transition-all duration-300"
              title={`Completed: ${completed} (${completedPct.toFixed(1)}%)`}
            />
          )}
          {startedPct > 0 && (
            <div
              style={{ width: `${startedPct}%` }}
              className="h-full bg-warning transition-all duration-300"
              title={`In Progress: ${started} (${startedPct.toFixed(1)}%)`}
            />
          )}
          {unstartedPct > 0 && (
            <div
              style={{ width: `${unstartedPct}%` }}
              className="h-full bg-muted-foreground/70 transition-all duration-300"
              title={`Todo: ${unstarted} (${unstartedPct.toFixed(1)}%)`}
            />
          )}
          {backlogPct > 0 && (
            <div
              style={{ width: `${backlogPct}%` }}
              className="h-full bg-muted-foreground/30 transition-all duration-300"
              title={`Backlog: ${backlog} (${backlogPct.toFixed(1)}%)`}
            />
          )}
        </div>

        {/* State Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          <Link
            href={`/projects/${projectId}/work-items`}
            className="flex flex-col p-2.5 rounded-md bg-muted/30 hover:bg-muted/60 transition-colors"
          >
            <span className="text-11 font-medium text-muted-foreground flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-success shrink-0" />
              Completed
            </span>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-15 font-semibold text-foreground font-mono">
                {completed}
              </span>
              <span className="text-11 font-mono text-muted-foreground">
                {completedPct.toFixed(0)}%
              </span>
            </div>
          </Link>

          <Link
            href={`/projects/${projectId}/work-items`}
            className="flex flex-col p-2.5 rounded-md bg-muted/30 hover:bg-muted/60 transition-colors"
          >
            <span className="text-11 font-medium text-muted-foreground flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-warning shrink-0" />
              In Progress
            </span>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-15 font-semibold text-foreground font-mono">
                {started}
              </span>
              <span className="text-11 font-mono text-muted-foreground">
                {startedPct.toFixed(0)}%
              </span>
            </div>
          </Link>

          <Link
            href={`/projects/${projectId}/work-items`}
            className="flex flex-col p-2.5 rounded-md bg-muted/30 hover:bg-muted/60 transition-colors"
          >
            <span className="text-11 font-medium text-muted-foreground flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-muted-foreground/70 shrink-0" />
              Todo
            </span>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-15 font-semibold text-foreground font-mono">
                {unstarted}
              </span>
              <span className="text-11 font-mono text-muted-foreground">
                {unstartedPct.toFixed(0)}%
              </span>
            </div>
          </Link>

          <Link
            href={`/projects/${projectId}/work-items`}
            className="flex flex-col p-2.5 rounded-md bg-muted/30 hover:bg-muted/60 transition-colors"
          >
            <span className="text-11 font-medium text-muted-foreground flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-muted-foreground/30 shrink-0" />
              Backlog
            </span>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-15 font-semibold text-foreground font-mono">
                {backlog}
              </span>
              <span className="text-11 font-mono text-muted-foreground">
                {backlogPct.toFixed(0)}%
              </span>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
