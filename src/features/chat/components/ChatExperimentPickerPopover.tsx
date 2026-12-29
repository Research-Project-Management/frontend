'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FlaskConical, Search } from 'lucide-react';
import { contractGetPath } from '@/shared/lib/contract-api';
import { buildExperimentsHref } from '@/shared/lib/experiments-routes';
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
  spaceId?: string | null;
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
  spaceId,
  disabled,
  onSelectRun,
}: ChatExperimentPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const effectiveSpaceId = spaceId?.trim() || 'personal';

  const { data, isLoading } = useQuery({
    queryKey: ['chat', 'experiment-runs-picker', spaceId],
    queryFn: () =>
      contractGetPath('/api/v1/spaces/{spaceId}/experiment-runs', { spaceId: effectiveSpaceId } as never, { params: { limit: 30 } }) as Promise<PickerRunListResponse>,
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
    const url = buildExperimentsHref({ spaceId: effectiveSpaceId, runId: run.id });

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
          title="Attach experiment run"
          aria-label="Attach experiment run"
        >
          <FlaskConical className="size-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="w-72 p-1.5 bg-popover border border-border shadow-overlay rounded-md space-y-1.5"
      >
        <div className="relative">
          <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter runs..."
            aria-label="Filter experiment runs"
            className="h-8 pl-8 text-12 shadow-none"
          />
        </div>

        <div className="max-h-56 overflow-y-auto space-y-0.5">
          {isLoading ? (
            <div className="py-4 text-center text-12 text-muted-foreground">
              Loading runs...
            </div>
          ) : filteredRuns.length === 0 ? (
            <div className="py-4 px-2 text-center text-12 text-muted-foreground">
              No experiment runs found.
            </div>
          ) : (
            filteredRuns.map((run) => {
              const firstMetric = Object.entries(
                extractTopNumericMetrics(run.summaryMetrics),
              )[0];
              return (
                <Button variant="ghost"
                  key={run.id}
                  type="button"
                  onClick={() => handlePick(run)}
                  className="py-0 text-[length:inherit] font-normal whitespace-normal text-inherit w-full h-8 px-2 rounded-md hover:bg-muted transition-colors cursor-pointer flex items-center justify-between gap-2 text-left"
                >
                  <span className="truncate text-12 text-foreground">
                    {run.name}
                  </span>
                  <span className="font-mono text-11 tabular-nums text-muted-foreground shrink-0">
                    {firstMetric
                      ? `${firstMetric[0]} ${Number.isInteger(firstMetric[1]) ? firstMetric[1] : firstMetric[1].toFixed(4)}`
                      : (run.experiment?.code ?? run.status)}
                  </span>
                </Button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
