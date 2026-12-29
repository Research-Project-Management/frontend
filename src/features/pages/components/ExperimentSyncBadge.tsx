'use client';

import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { contractGetPath } from '@/shared/lib/contract-api';
import { cn } from '@/shared/lib/utils';

interface PageSyncSummaryItem {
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

export function useSpacePageSyncs(spaceId: string) {
  return useQuery({
    queryKey: ['pages', 'experiment-syncs', spaceId],
    queryFn: () =>
      contractGetPath('/api/v1/spaces/{spaceId}/experiment-runs/page-syncs', { spaceId } as never, { silent: true }) as Promise<PageSyncSummaryItem[]>,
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
  const { data } = useSpacePageSyncs(effectiveSpaceId);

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
        'inline-flex items-center gap-1.5 text-11 font-mono tabular-nums shrink-0 select-none',
        hasDrift ? 'text-warning' : 'text-muted-foreground',
        className,
      )}
    >
      <span
        className={cn(
          'size-1.5 rounded-full shrink-0',
          hasDrift ? 'bg-warning' : 'bg-muted-foreground/50',
        )}
      />
      <span>{hasDrift ? `${summary.driftedCount} drift` : `${summary.total} exp`}</span>
    </span>
  );
});
