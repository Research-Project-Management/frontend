'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FlaskConical, Lock, Search, Trophy } from 'lucide-react';
import { apiGet } from '@/shared/lib/api';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import type { ChatAttachment } from '../types/chat.types';

interface PickerRunItem {
  id: string;
  experimentId: string;
  name: string;
  status: string;
  isBaseline?: boolean;
  isSota?: boolean;
  isFrozen?: boolean;
  summaryMetrics?: Record<string, unknown> | null;
  experiment?: {
    id: string;
    code?: string;
    title?: string;
  } | null;
}

interface PickerRunListResponse {
  items: PickerRunItem[];
  total: number;
}

interface ChatExperimentPickerPopoverProps {
  projectId?: string | null;
  disabled?: boolean;
  onSelectRun: (attachment: ChatAttachment) => void;
}

function extractTopNumericMetrics(
  raw: Record<string, unknown> | null | undefined,
): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, number> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      result[k] = v;
      count += 1;
      if (count >= 3) break;
    }
  }
  return result;
}

export function ChatExperimentPickerPopover({
  projectId,
  disabled,
  onSelectRun,
}: ChatExperimentPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const spaceId = projectId?.trim() || 'personal';

  const { data, isLoading } = useQuery({
    queryKey: ['chat', 'experiment-runs-picker', spaceId],
    queryFn: () =>
      apiGet<PickerRunListResponse>(
        `/api/v1/spaces/${encodeURIComponent(spaceId)}/experiment-runs?limit=30`,
      ),
    enabled: open && Boolean(spaceId),
    staleTime: 15_000,
  });

  const filteredRuns = useMemo(() => {
    const items = data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (run) =>
        run.name.toLowerCase().includes(q) ||
        (run.experiment?.code ?? '').toLowerCase().includes(q) ||
        (run.experiment?.title ?? '').toLowerCase().includes(q),
    );
  }, [data?.items, search]);

  const handlePick = (run: PickerRunItem) => {
    const metrics = extractTopNumericMetrics(run.summaryMetrics);
    const url = projectId
      ? `/projects/${encodeURIComponent(projectId)}/experiments?runId=${encodeURIComponent(run.id)}`
      : `/experiments?runId=${encodeURIComponent(run.id)}`;

    onSelectRun({
      id: `exp-run-${run.id}`,
      name: run.name,
      url,
      type: 'experiment_run',
      mimeType: 'application/x-flux-experiment-run',
      experimentRun: {
        runId: run.id,
        experimentId: run.experimentId,
        groupCode: run.experiment?.code,
        status: run.status,
        isBaseline: Boolean(run.isBaseline),
        isSota: Boolean(run.isSota),
        isFrozen: Boolean(run.isFrozen),
        metrics,
      },
    });
    setOpen(false);
    setSearch('');
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          className="relative size-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted shrink-0 cursor-pointer before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
          title={projectId ? 'Share project experiment run' : 'Share personal experiment run'}
          aria-label="Share experiment run"
        >
          <FlaskConical className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-80 p-2 bg-popover border border-border shadow-overlay rounded-md space-y-2"
      >
        <div className="relative">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={projectId ? 'Search project runs...' : 'Search personal runs...'}
            aria-label="Search experiment runs"
            className="h-7 pl-8 text-12"
          />
        </div>

        <div className="max-h-56 overflow-y-auto divide-y divide-border/50">
          {isLoading ? (
            <div className="py-4 text-center text-12 text-muted-foreground">
              Loading experiment runs...
            </div>
          ) : filteredRuns.length === 0 ? (
            <div className="py-4 px-2 text-center text-12 text-muted-foreground">
              No experiment runs found in this space.
            </div>
          ) : (
            filteredRuns.map((run) => {
              const metrics = Object.entries(extractTopNumericMetrics(run.summaryMetrics));
              return (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => handlePick(run)}
                  className="w-full text-left px-2 py-1.5 hover:bg-muted rounded-sm transition-colors cursor-pointer flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-12 font-medium text-foreground">
                      {run.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {run.isSota && (
                        <Trophy className="size-3 text-warning" aria-label="SOTA" />
                      )}
                      {run.isFrozen && (
                        <Lock className="size-3 text-muted-foreground" aria-label="Frozen" />
                      )}
                      {run.experiment?.code && (
                        <span className="font-mono text-10 text-muted-foreground">
                          {run.experiment.code}
                        </span>
                      )}
                    </div>
                  </div>
                  {metrics.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-10 font-mono tabular-nums text-muted-foreground">
                      {metrics.map(([k, v]) => (
                        <span key={k}>
                          {k}: {Number.isInteger(v) ? v : v.toFixed(4)}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
