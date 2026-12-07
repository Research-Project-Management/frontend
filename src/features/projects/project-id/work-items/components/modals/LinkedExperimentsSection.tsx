'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, FlaskConical, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { apiDelete, apiGet, apiPost } from '@/shared/lib/api';

interface WorkItemExperimentLinkRecord {
  id: string;
  workItemId: string;
  entityId: string;
  title: string | null;
}

interface ExperimentRunOption {
  id: string;
  name: string;
  status: string;
  experiment?: { code: string; name: string };
}

export interface LinkedExperimentsSectionProps {
  projectId?: string | null;
  itemId?: string | null;
  isReadOnly?: boolean;
  onNavigate?: () => void;
}

export function LinkedExperimentsSection({
  projectId,
  itemId,
  isReadOnly = false,
  onNavigate,
}: LinkedExperimentsSectionProps) {
  const qc = useQueryClient();
  const [isSelecting, setIsSelecting] = useState(false);

  const enabled = Boolean(projectId && itemId);
  const linksKey = ['work-item-exp-links', projectId ?? '', itemId ?? ''] as const;

  const linksQuery = useQuery({
    queryKey: linksKey,
    queryFn: () =>
      apiGet<WorkItemExperimentLinkRecord[]>(
        `/api/v1/spaces/${encodeURIComponent(projectId ?? '')}/experiments/work-item-links?workItemId=${encodeURIComponent(itemId ?? '')}`,
      ),
    enabled,
  });

  const runsQuery = useQuery({
    queryKey: ['work-item-exp-runs', projectId ?? ''],
    queryFn: () =>
      apiGet<{ items: ExperimentRunOption[] }>(
        `/api/v1/spaces/${encodeURIComponent(projectId ?? '')}/experiment-runs?limit=50`,
      ),
    enabled: Boolean(enabled && (isSelecting || (linksQuery.data?.length ?? 0) > 0)),
  });

  const linkMutation = useMutation({
    mutationFn: (run: ExperimentRunOption) =>
      apiPost(`/api/v1/spaces/${encodeURIComponent(projectId ?? '')}/experiments/work-item-links`, {
        workItemId: itemId,
        entityId: run.id,
        title: run.name,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: linksKey });
    },
    onError: (err) => {
      const detail = err instanceof Error ? err.message.trim() : '';
      toast.error('Failed to link experiment run', {
        id: 'wi-exp-link-err',
        description:
          detail && detail.toLowerCase() !== 'failed to link experiment run'
            ? detail
            : undefined,
      });
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: (entityId: string) =>
      apiDelete(
        `/api/v1/spaces/${encodeURIComponent(projectId ?? '')}/experiments/work-item-links?workItemId=${encodeURIComponent(itemId ?? '')}&entityId=${encodeURIComponent(entityId)}`,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: linksKey });
    },
    onError: (err) => {
      const detail = err instanceof Error ? err.message.trim() : '';
      toast.error('Failed to unlink experiment run', {
        id: 'wi-exp-unlink-err',
        description:
          detail && detail.toLowerCase() !== 'failed to unlink experiment run'
            ? detail
            : undefined,
      });
    },
  });

  const links = useMemo(() => linksQuery.data ?? [], [linksQuery.data]);
  const runs = useMemo(() => runsQuery.data?.items ?? [], [runsQuery.data?.items]);

  const runById = useMemo(() => new Map(runs.map((r) => [r.id, r])), [runs]);
  const linkedRunIds = useMemo(() => new Set(links.map((l) => l.entityId)), [links]);
  const attachableRuns = useMemo(
    () => runs.filter((r) => !linkedRunIds.has(r.id)),
    [runs, linkedRunIds],
  );

  if (!enabled) return null;

  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-12 font-medium text-foreground">
          <span>Experiments</span>
        </div>
        {!isReadOnly && !isSelecting && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setIsSelecting(true)}
            className="h-6 px-2 text-11 font-medium text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shadow-none"
          >
            Link run
          </Button>
        )}
      </div>

      {isSelecting && !isReadOnly && (
        <div className="flex items-center gap-1.5">
          <Select
            onValueChange={(runId) => {
              const chosen = runById.get(runId);
              setIsSelecting(false);
              if (chosen) void linkMutation.mutateAsync(chosen);
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="Select experiment run to link"
              className="flex-1 text-12 bg-background border-border rounded-md cursor-pointer"
            >
              <SelectValue placeholder="Choose experiment run..." />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="max-h-56 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
            >
              {attachableRuns.length === 0 ? (
                <SelectItem value="__empty__" disabled className="text-12 py-1.5 px-2">
                  No unlinked runs available
                </SelectItem>
              ) : (
                attachableRuns.map((run) => (
                  <SelectItem
                    key={run.id}
                    value={run.id}
                    className="text-12 rounded-md py-1.5 px-2"
                  >
                    {run.experiment?.code ? `${run.experiment.code} · ` : ''}
                    {run.name}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Cancel experiment link"
            onClick={() => setIsSelecting(false)}
            className="size-8 text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shadow-none shrink-0"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {links.length > 0 && (
        <div className="space-y-1">
          {links.map((link) => {
            const matchedRun = runById.get(link.entityId);
            const label = matchedRun?.name || link.title || link.entityId.slice(0, 8);
            const href = `/projects/${encodeURIComponent(projectId ?? '')}/experiments?runId=${encodeURIComponent(link.entityId)}`;
            return (
              <div
                key={link.id}
                className="group flex items-center justify-between gap-2 rounded-md border border-border bg-muted/20 px-2.5 h-8 text-12"
              >
                <Link
                  href={href}
                  onClick={onNavigate}
                  className="flex items-center gap-2 min-w-0 flex-1 text-foreground hover:underline underline-offset-2"
                >
                  <FlaskConical className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                  {matchedRun?.experiment?.code && (
                    <span className="font-mono text-11 text-muted-foreground shrink-0">
                      {matchedRun.experiment.code}
                    </span>
                  )}
                  <span className="truncate">{label}</span>
                  <ArrowUpRight className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
                </Link>
                {!isReadOnly && (
                  <button
                    type="button"
                    disabled={unlinkMutation.isPending}
                    onClick={() => void unlinkMutation.mutateAsync(link.entityId)}
                    aria-label={`Unlink ${label}`}
                    className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-muted cursor-pointer shrink-0"
                  >
                    <X className="size-3.5" />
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
