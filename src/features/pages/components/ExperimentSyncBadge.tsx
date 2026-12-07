'use client';

import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { apiGet } from '@/shared/lib/api';
import { cn } from '@/shared/lib/utils';

interface ManuscriptSyncSummaryItem {
  id: string;
  pageId: string;
  targetPath: string;
  artifactType?: 'table' | 'figure' | 'macros';
  driftStatus: 'up_to_date' | 'trashed_run' | 'metrics_changed' | 'new_sota_available';
  driftSummary: string;
}

interface ExperimentSyncBadgeProps {
  pageId: string;
  spaceId?: string | null;
  className?: string;
}

export function useSpaceManuscriptSyncs(spaceId: string) {
  return useQuery({
    queryKey: ['pages', 'experiment-syncs', spaceId],
    queryFn: () =>
      apiGet<ManuscriptSyncSummaryItem[]>(
        `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-runs/manuscript-syncs`,
      ),
    enabled: Boolean(spaceId),
    staleTime: 30_000,
    retry: false,
  });
}

export const ExperimentSyncBadge = React.memo(function ExperimentSyncBadge({
  pageId,
  spaceId,
  className,
}: ExperimentSyncBadgeProps) {
  const effectiveSpaceId = spaceId?.trim() || 'personal';
  const { data } = useSpaceManuscriptSyncs(effectiveSpaceId);

  const summary = useMemo(() => {
    if (!Array.isArray(data) || data.length === 0) return null;
    const matched = data.filter((item) => item.pageId === pageId);
    if (matched.length === 0) return null;

    const drifted = matched.filter((item) => item.driftStatus !== 'up_to_date');
    const tooltip =
      drifted.length > 0
        ? drifted
            .map((item) => `${item.targetPath}: ${item.driftSummary}`)
            .join('\n')
        : `${matched.length} linked experiment artifact${matched.length > 1 ? 's' : ''} up to date`;

    return {
      total: matched.length,
      driftedCount: drifted.length,
      tooltip,
    };
  }, [data, pageId]);

  if (!summary) return null;

  const hasDrift = summary.driftedCount > 0;

  return (
    <span
      title={summary.tooltip}
      data-testid="page-experiment-sync-badge"
      className={cn(
        'inline-flex items-center gap-1 h-5 px-1.5 rounded-sm border text-10 font-mono font-medium tabular-nums shrink-0 select-none',
        hasDrift
          ? 'bg-warning/10 text-warning border-warning/25'
          : 'bg-muted/70 text-muted-foreground border-border/70',
        className,
      )}
    >
      <FlaskConical className="size-2.5 shrink-0" strokeWidth={1.6} />
      <span>
        {hasDrift ? `${summary.driftedCount} drift` : `${summary.total} exp`}
      </span>
    </span>
  );
});
