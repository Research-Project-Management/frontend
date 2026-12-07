'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, FlaskConical } from 'lucide-react';
import { apiGet } from '@/shared/lib/api';

interface MilestoneLinkedRunRecord {
  id: string;
  workItemId: string;
  entityId: string;
  title?: string;
  linkedRun?: {
    id: string;
    name: string;
    status: 'running' | 'completed' | 'failed' | 'cancelled';
    summaryMetrics?: Record<string, number>;
    experiment?: { code: string; name: string };
  } | null;
}

interface MilestoneExperimentsSummaryProps {
  projectId: string;
  workItemIds: readonly string[];
}

export function MilestoneExperimentsSummary({
  projectId,
  workItemIds,
}: MilestoneExperimentsSummaryProps) {
  const idSet = useMemo(() => new Set(workItemIds), [workItemIds]);

  const query = useQuery({
    queryKey: ['milestone-experiment-links', projectId],
    queryFn: () =>
      apiGet<MilestoneLinkedRunRecord[]>(
        `/api/v1/spaces/${encodeURIComponent(projectId)}/experiments/work-item-links`,
      ),
    enabled: Boolean(projectId && workItemIds.length > 0),
    staleTime: 20_000,
  });

  const matchingRuns = useMemo(() => {
    const all = query.data ?? [];
    const seen = new Set<string>();
    const out: MilestoneLinkedRunRecord[] = [];
    for (const item of all) {
      if (!idSet.has(item.workItemId)) continue;
      if (seen.has(item.entityId)) continue;
      seen.add(item.entityId);
      out.push(item);
    }
    return out;
  }, [query.data, idSet]);

  if (matchingRuns.length === 0) return null;

  const completedCount = matchingRuns.filter(
    (r) => r.linkedRun?.status === 'completed',
  ).length;

  return (
    <div className="mt-2.5 pt-2 border-t border-border/60 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-11 text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <FlaskConical className="size-3.5 text-muted-foreground" strokeWidth={1.5} />
          <span>Empirical Runs</span>
        </span>
        <span className="font-mono tabular-nums">
          {`${completedCount}/${matchingRuns.length} completed`}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {matchingRuns.slice(0, 6).map((rec) => {
          const run = rec.linkedRun;
          const href = run
            ? `/projects/${encodeURIComponent(projectId)}/experiments?runId=${encodeURIComponent(run.id)}`
            : `/projects/${encodeURIComponent(projectId)}/experiments?groupId=${encodeURIComponent(rec.entityId)}`;
          const label = run?.name ?? rec.title ?? rec.entityId.slice(0, 8);
          const firstMetric = run?.summaryMetrics
            ? Object.entries(run.summaryMetrics)[0]
            : undefined;

          return (
            <Link
              key={rec.id}
              href={href}
              className="group/exp inline-flex items-center gap-1.5 h-6 px-2 rounded-md border border-border bg-muted/25 hover:bg-muted text-11 transition-colors"
            >
              {run?.experiment?.code && (
                <span className="font-mono text-10 text-muted-foreground">
                  {run.experiment.code}
                </span>
              )}
              <span className="font-medium text-foreground truncate max-w-[140px]">
                {label}
              </span>
              {firstMetric && typeof firstMetric[1] === 'number' && (
                <span className="font-mono text-10 text-muted-foreground tabular-nums">
                  {`${firstMetric[0]}=${firstMetric[1].toFixed(3)}`}
                </span>
              )}
              <ArrowUpRight
                className="size-3 text-muted-foreground group-hover/exp:text-foreground shrink-0"
                strokeWidth={1.5}
              />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
