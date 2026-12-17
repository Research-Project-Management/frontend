'use client';

import React, { useState } from 'react';
import { MoreVertical, Pause, Play, X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Progress } from '@/shared/components/ui/progress';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import { useSweepDetailCoordinator } from '../core/sweep.coordinator';
import { formatMetricValue } from '../core/sweep.vm';
import type { SweepItem } from '../types/sweep.types';
import { SweepVisualAnalytics } from './SweepVisualAnalytics';

interface SweepDetailPanelProps {
  spaceId: string | null;
  sweep: SweepItem;
  canEdit: boolean;
  onClose: () => void;
}

export function SweepDetailPanel({
  spaceId,
  sweep,
  canEdit,
  onClose,
}: SweepDetailPanelProps) {
  const {
    analysis,
    isLoading,
    askNextTrial,
    isAskingTrial,
    updateSweep,
    isUpdatingSweep,
  } = useSweepDetailCoordinator(spaceId, sweep.id);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const setInspectorOpen = useExperimentsUIStore((s) => s.setInspectorOpen);
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const setCompareRunIds = useExperimentsUIStore((s) => s.setCompareRunIds);
  const [activeTab, setActiveTab] = useState<'analytics' | 'trials'>('analytics');
  const [actionErr, setActionErr] = useState<string | null>(null);

  const trialRuns = analysis?.sweep?.runs ?? [];
  const trialIds = trialRuns.map((r) => r.id).filter(Boolean);
  const sweepStatus = analysis?.sweep?.status ?? sweep.status ?? 'active';
  const maxTrials = analysis?.sweep?.maxTrials ?? sweep.maxTrials ?? null;
  const trialCount = analysis?.trialCount ?? trialRuns.length;
  const budgetReached =
    typeof maxTrials === 'number' && maxTrials > 0 && trialCount >= maxTrials;

  const openRunInInspector = (runId: string) => {
    setActiveRunId(runId);
    setInspectorOpen(true);
    setActiveView('all-runs');
  };

  return (
    <aside
      aria-label={`Sweep analysis for ${sweep.name}`}
      className="w-full lg:w-[54%] xl:w-[56%] lg:min-w-[460px] shrink-0 lg:border-l border-border flex flex-1 lg:flex-initial lg:h-full min-h-0 flex-col overflow-hidden bg-background"
    >
      {/* Pinned Detail Header */}
      <div className="h-10 shrink-0 px-3 border-b border-border bg-background flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-13 font-semibold text-foreground truncate">
            {sweep.name}
          </span>
          <Badge
            variant={
              sweepStatus === 'active'
                ? 'completed'
                : sweepStatus === 'paused'
                  ? 'started'
                  : 'secondary'
            }
            className="h-5 text-11 capitalize shrink-0"
          >
            {sweepStatus}
          </Badge>
          {maxTrials && (
            <Badge variant="outline" className="hidden sm:inline-flex h-5 bg-muted/30 font-mono tabular-nums text-11 font-normal text-muted-foreground shrink-0">
              Budget: {trialCount}/{maxTrials}
            </Badge>
          )}
          {typeof analysis?.prunedCount === 'number' && analysis.prunedCount > 0 && (
            <Badge variant="outline" className="hidden xl:inline-flex h-5 bg-muted/30 font-mono tabular-nums text-11 font-normal text-muted-foreground shrink-0">
              Pruned: {analysis.prunedCount}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {trialIds.length >= 2 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setCompareRunIds(trialIds);
                setActiveView('compare-runs');
              }}
              className="text-12 cursor-pointer"
            >
              Compare trials
            </Button>
          )}
          {canEdit &&
            sweepStatus === 'active' &&
            !budgetReached &&
            analysis?.searchSpace &&
            Object.keys(analysis.searchSpace).length > 0 && (
              <Button
                type="button"
                size="sm"
                disabled={isAskingTrial}
                onClick={async () => {
                  setActionErr(null);
                  try {
                    const res = await askNextTrial();
                    if (res?.runId) {
                      setActiveRunId(res.runId);
                      setInspectorOpen(true);
                    }
                  } catch (err) {
                    setActionErr(
                      err instanceof Error ? err.message : 'Failed to suggest next trial',
                    );
                  }
                }}
                className="text-12 shadow-none cursor-pointer"
              >
                {isAskingTrial ? 'Suggesting...' : 'Suggest trial'}
              </Button>
            )}
          {canEdit && sweepStatus !== 'completed' && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={isUpdatingSweep}
                  aria-label="Sweep actions"
                  className="text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <MoreVertical className="size-3.5 shrink-0" strokeWidth={1.5} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={4}
                onCloseAutoFocus={(e) => e.preventDefault()}
                className="min-w-[10.5rem] p-1.5 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 select-none"
              >
                <DropdownMenuItem
                  onClick={async () => {
                    setActionErr(null);
                    try {
                      await updateSweep({
                        status: sweepStatus === 'paused' ? 'active' : 'paused',
                      });
                    } catch (err) {
                      setActionErr(
                        err instanceof Error ? err.message : 'Failed to update sweep',
                      );
                    }
                  }}
                  className="h-8 gap-2.5 px-2.5 text-12 font-normal rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted outline-none"
                >
                  {sweepStatus === 'paused' ? (
                    <Play className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  ) : (
                    <Pause className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  )}
                  <span>{sweepStatus === 'paused' ? 'Resume sweep' : 'Pause sweep'}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close sweep details"
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="size-4 shrink-0" strokeWidth={1.5} />
          </Button>
        </div>
      </div>

      {actionErr && (
        <p
          role="alert"
          className="shrink-0 px-3 py-1.5 text-11 text-destructive border-b border-border bg-destructive/5"
        >
          {actionErr}
        </p>
      )}

      {/* Sub-navigation bar: Best Trial summary + Analytics / Trials Tabs */}
      {analysis && (
        <div className="h-9 shrink-0 px-3 border-b border-border bg-muted/15 flex items-center justify-between gap-2 select-none">
          <Tabs
            value={activeTab}
            onValueChange={(v) => {
              if (v === 'analytics' || v === 'trials') setActiveTab(v);
            }}
          >
            <TabsList aria-label="Sweep detail view" className="h-7 p-0.5 rounded-md">
              <TabsTrigger
                value="analytics"
                className="h-6 px-2.5 text-11 rounded-sm shadow-none cursor-pointer"
              >
                Analytics
              </TabsTrigger>
              <TabsTrigger
                value="trials"
                className="h-6 px-2.5 text-11 rounded-sm shadow-none cursor-pointer"
              >
                Trials ({trialRuns.length})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {analysis.bestRun && (
            <span className="inline-flex items-center gap-1.5 text-11 text-muted-foreground min-w-0">
              <span className="shrink-0">Best:</span>
              <Button variant="ghost"
                type="button"
                onClick={() => {
                  if (analysis.bestRun?.id) openRunInInspector(analysis.bestRun.id);
                }}
                className="font-medium text-foreground hover:underline underline-offset-2 truncate max-w-[150px] cursor-pointer h-auto px-0 py-0 has-[>svg]:px-0 gap-0 rounded-none text-[length:inherit] hover:bg-transparent"
              >
                {analysis.bestRun.name}
              </Button>
              <span className="font-mono text-11 text-foreground tabular-nums shrink-0">
                ({formatMetricValue(analysis.bestRun.objectiveValue)})
              </span>
            </span>
          )}
        </div>
      )}

      {/* Full-Height Scrollable Analytics / Trials Surface */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4">
            <Skeleton className="h-56 w-full rounded-md" />
            <Skeleton className="h-44 w-full rounded-md" />
          </div>
        ) : !analysis ? (
          <p className="text-12 text-muted-foreground">
            No trial analysis available yet. Log runs linked to this sweep to compute convergence and parameter importance.
          </p>
        ) : activeTab === 'analytics' ? (
          <>
            <SweepVisualAnalytics
              runs={trialRuns}
              objectiveKey={analysis.sweep?.objectiveKey ?? sweep.objectiveKey}
              objectiveDirection={
                analysis.sweep?.objectiveDirection ?? sweep.objectiveDirection
              }
              paretoIds={analysis.paretoOptimalRunIds}
              onSelectRun={openRunInInspector}
            />

            {analysis.parameterImportance && analysis.parameterImportance.length > 0 && (
              <div className="rounded-md border border-border bg-card p-3.5 space-y-2">
                <div className="flex items-center justify-between text-12">
                  <span className="font-medium text-foreground">
                    Parameter Importance (Objective Correlation)
                  </span>
                  <span className="font-mono text-11 text-muted-foreground">
                    {sweep.objectiveKey}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {analysis.parameterImportance.map((item) => {
                    const mag = Math.min(100, Math.round(Math.abs(item.correlation) * 100));
                    return (
                      <div
                        key={item.key}
                        className="rounded-md border border-border bg-background px-3 py-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-12 font-mono">
                          <span className="text-foreground truncate">{item.key}</span>
                          <span className="tabular-nums text-muted-foreground shrink-0">
                            {item.correlation > 0
                              ? `+${item.correlation.toFixed(2)}`
                              : item.correlation.toFixed(2)}
                          </span>
                        </div>
                        <Progress
                          value={mag}
                          aria-label={`Correlation magnitude for ${item.key}`}
                          className={cn(
                            'h-1.5 w-full',
                            item.correlation >= 0
                              ? '[&>[data-slot=progress-indicator]]:bg-primary'
                              : '[&>[data-slot=progress-indicator]]:bg-warning',
                          )}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : trialRuns.length === 0 ? (
          <p className="text-12 text-muted-foreground">
            No trial runs recorded for this sweep yet.
          </p>
        ) : (
          <div className="rounded-md border border-border bg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] border-collapse text-left text-12">
                <thead className="border-b border-border bg-muted/30 text-11 font-medium text-muted-foreground select-none">
                  <tr className="h-8">
                    <th scope="col" className="px-3 font-medium">Trial</th>
                    <th scope="col" className="px-3 font-medium">Status</th>
                    <th scope="col" className="px-3 font-medium">Hyperparameters</th>
                    <th scope="col" className="px-3 text-right font-medium font-mono">
                      {sweep.objectiveKey}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {trialRuns.map((tr) => {
                    const objVal = tr.summaryMetrics?.[sweep.objectiveKey];
                    const paramPreview = Object.entries(tr.hyperparameters ?? {})
                      .slice(0, 4)
                      .map(([k, v]) => `${k}=${String(v)}`)
                      .join(', ');
                    return (
                      <tr
                        key={tr.id}
                        tabIndex={0}
                        onClick={() => openRunInInspector(tr.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openRunInInspector(tr.id);
                          }
                        }}
                        className="h-8 hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary"
                      >
                        <td className="px-3 font-medium text-foreground truncate max-w-[200px]">
                          {tr.name}
                        </td>
                        <td className="px-3 capitalize text-muted-foreground">
                          {tr.status}
                        </td>
                        <td className="px-3 font-mono text-11 text-muted-foreground truncate max-w-[280px]">
                          {paramPreview || '—'}
                        </td>
                        <td className="px-3 text-right font-mono tabular-nums text-foreground">
                          {typeof objVal === 'number' ? formatMetricValue(objVal) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
