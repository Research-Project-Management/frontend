'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/shared/lib/api';
import { cn } from '@/shared/lib/utils';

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

  return (
    <div className="mt-2.5 pt-2 border-t border-border/50">
      <div className="pb-1 text-11 font-medium text-muted-foreground">
        Experiments
      </div>
      <div className="divide-y divide-border/50">
        {matchingRuns.slice(0, 6).map((rec) => {
          const run = rec.linkedRun;
          const href = run
            ? `/projects/${encodeURIComponent(projectId)}/experiments?runId=${encodeURIComponent(run.id)}`
            : `/projects/${encodeURIComponent(projectId)}/experiments?groupId=${encodeURIComponent(rec.entityId)}`;
          const label = run?.name ?? rec.title ?? rec.entityId.slice(0, 8);
          const status = run?.status ?? 'completed';

          return (
            <Link
              key={rec.id}
              href={href}
              className="flex items-center justify-between gap-3 py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors text-12"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {run?.experiment?.code && (
                  <span className="font-mono text-11 text-muted-foreground tabular-nums shrink-0">
                    {run.experiment.code}
                  </span>
                )}
                <span
                  className={cn(
                    'truncate',
                    status === 'cancelled'
                      ? 'line-through text-muted-foreground'
                      : 'text-foreground',
                  )}
                >
                  {label}
                </span>
              </div>

              <span className="inline-flex items-center gap-1.5 text-11 text-muted-foreground shrink-0 capitalize">
                <span
                  className={cn(
                    'size-1.5 rounded-full shrink-0',
                    status === 'completed'
                      ? 'bg-success'
                      : status === 'failed'
                        ? 'bg-destructive'
                        : status === 'running'
                          ? 'bg-warning'
                          : 'bg-muted-foreground/60',
                  )}
                />
                {status}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
