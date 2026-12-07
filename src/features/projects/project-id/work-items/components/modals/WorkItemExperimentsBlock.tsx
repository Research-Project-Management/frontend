'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, FlaskConical, Plus, X } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { apiDelete, apiGet, apiPost } from '@/shared/lib/api';
import { cn } from '@/shared/lib/utils';

interface LinkedRunSummary {
  id: string;
  name: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  summaryMetrics: Record<string, number>;
  experiment?: { code: string; name: string };
}

interface WorkItemExperimentLinkRecord {
  id: string;
  workItemId: string;
  entityId: string;
  description?: string | null;
  linkedRun?: LinkedRunSummary | null;
}

const STATUS_DOT: Record<string, string> = {
  running: 'bg-warning',
  completed: 'bg-success',
  failed: 'bg-destructive',
  cancelled: 'bg-muted-foreground',
};

export function WorkItemExperimentsBlock({
  workItemId,
  isReadOnly = false,
}: {
  workItemId: string;
  isReadOnly?: boolean;
}) {
  const params = useParams<{ id?: string; projectId?: string }>();
  const projectId = params?.projectId ?? params?.id ?? null;
  const qc = useQueryClient();
  const [isAdding, setIsAdding] = useState(false);

  const linksQuery = useQuery({
    queryKey: ['work-item-experiment-links', projectId ?? '', workItemId],
    queryFn: () =>
      apiGet<WorkItemExperimentLinkRecord[]>(
        `/api/v1/spaces/${encodeURIComponent(projectId!)}/experiments/work-item-links?workItemId=${encodeURIComponent(workItemId)}`,
      ),
    enabled: Boolean(projectId && workItemId),
    staleTime: 15_000,
  });

  const runsQuery = useQuery({
    queryKey: ['work-item-attachable-runs', projectId ?? ''],
    queryFn: () =>
      apiGet<{ items: LinkedRunSummary[] }>(
        `/api/v1/spaces/${encodeURIComponent(projectId!)}/experiment-runs?limit=50`,
      ),
    enabled: Boolean(projectId && isAdding),
    staleTime: 15_000,
  });

  const linkMutation = useMutation({
    mutationFn: (run: LinkedRunSummary) =>
      apiPost(
        `/api/v1/spaces/${encodeURIComponent(projectId!)}/experiments/work-item-links`,
        {
          workItemId,
          entityId: run.id,
          runId: run.id,
          title: run.name,
        },
      ),
    onSuccess: () => {
      setIsAdding(false);
      void qc.invalidateQueries({
        queryKey: ['work-item-experiment-links', projectId ?? '', workItemId],
      });
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: (entityId: string) =>
      apiDelete(
        `/api/v1/spaces/${encodeURIComponent(projectId!)}/experiments/work-item-links?workItemId=${encodeURIComponent(workItemId)}&entityId=${encodeURIComponent(entityId)}`,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ['work-item-experiment-links', projectId ?? '', workItemId],
      });
    },
  });

  const links = useMemo(() => linksQuery.data ?? [], [linksQuery.data]);
  const linkedEntityIds = useMemo(
    () => new Set(links.map((l) => l.entityId)),
    [links],
  );
  const attachableRuns = useMemo(
    () => (runsQuery.data?.items ?? []).filter((r) => !linkedEntityIds.has(r.id)),
    [runsQuery.data, linkedEntityIds],
  );

  if (!projectId) return null;

  return (
    <div className="pt-2.5 border-t border-border/60 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-11 font-semibold uppercase tracking-wider text-muted-foreground select-none">
          <FlaskConical className="size-3.5 text-muted-foreground" strokeWidth={1.5} />
          <span>Experiments</span>
        </span>
        {!isReadOnly && !isAdding && (
          <button
            type="button"
            onClick={() => setIsAdding(true)}
            className="inline-flex items-center gap-1 h-6 px-1.5 rounded-md text-11 font-medium text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <Plus className="size-3" strokeWidth={1.5} />
            <span>Link run</span>
          </button>
        )}
      </div>

      {isAdding && (
        <div className="flex items-center gap-1">
          <Select
            onValueChange={(runId) => {
              const chosen = attachableRuns.find((r) => r.id === runId);
              if (chosen) void linkMutation.mutateAsync(chosen);
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="Select experiment run to link"
              className="data-[size=sm]:h-7 flex-1 text-11 bg-background border-border rounded-md cursor-pointer"
            >
              <SelectValue placeholder="Choose experiment run..." />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="max-h-56 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
            >
              {attachableRuns.map((r) => (
                <SelectItem key={r.id} value={r.id} className="text-12 py-1 px-2">
                  {r.experiment?.code ? `${r.experiment.code} · ` : ''}
                  {r.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button
            type="button"
            aria-label="Cancel linking experiment run"
            onClick={() => setIsAdding(false)}
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <X className="size-3.5" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {links.length > 0 && (
        <div className="space-y-1">
          {links.map((link) => {
            const run = link.linkedRun;
            const firstMetric = run?.summaryMetrics
              ? Object.entries(run.summaryMetrics)[0]
              : undefined;
            return (
              <div
                key={link.id}
                className="flex items-center justify-between gap-2 rounded-sm border border-border bg-background/80 px-2 py-1 text-11"
              >
                <Link
                  href={`/projects/${projectId}/experiments?runId=${encodeURIComponent(link.entityId)}`}
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-foreground hover:underline underline-offset-2"
                >
                  <span
                    className={cn(
                      'size-2 rounded-full shrink-0',
                      STATUS_DOT[run?.status ?? 'completed'] ?? 'bg-muted-foreground',
                    )}
                  />
                  <span className="truncate font-medium">
                    {run?.name ?? link.description ?? link.entityId.slice(0, 8)}
                  </span>
                  {firstMetric && (
                    <span className="font-mono text-10 text-muted-foreground shrink-0">
                      {`${firstMetric[0]}=${Number(firstMetric[1]).toFixed(3)}`}
                    </span>
                  )}
                  <ArrowUpRight className="size-3 text-muted-foreground shrink-0" strokeWidth={1.5} />
                </Link>
                {!isReadOnly && (
                  <button
                    type="button"
                    aria-label="Unlink experiment run"
                    onClick={() => void unlinkMutation.mutateAsync(link.entityId)}
                    className="inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground hover:text-destructive hover:bg-muted cursor-pointer shrink-0"
                  >
                    <X className="size-3" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
