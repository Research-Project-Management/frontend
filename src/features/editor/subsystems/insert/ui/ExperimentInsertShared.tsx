'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Search, X } from 'lucide-react';
import { useDebounce } from '@/shared/hooks/use-debounce';
import { useEditorScope } from '@/features/editor/core/hooks/useEditorScope';
import { groupClient } from '@/features/experiments/sdk/clients/group.client';
import { runClient } from '@/features/experiments/sdk/clients/run.client';
import { compareClient } from '@/features/experiments/subsystems/comparison/sdk/compare.client';
import type { PageSyncItem } from '@/features/experiments/subsystems/comparison/types/compare.types';
import type { ExperimentItem } from '@/features/experiments/types/group.types';
import type { ExperimentRunItem } from '@/features/experiments/types/run.types';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import { Input } from '@/shared/components/ui/input';

export const ALL_EXPERIMENT_GROUPS = '__all__';

export function useExperimentInsertData({
  pageId,
  spaceId,
  syncFilter,
}: {
  pageId?: string | null;
  spaceId?: string | null;
  syncFilter: 'figure' | 'table';
}) {
  const qc = useQueryClient();
  const editorScope = useEditorScope({
    pageId: pageId || undefined,
    projectId: spaceId && spaceId !== 'personal' ? spaceId : undefined,
    spaceId: spaceId || undefined,
  });
  const effectivePageId = pageId || editorScope.rootPageId;
  const targetSpaceId =
    editorScope.spaceKind === 'project' && editorScope.projectId
      ? editorScope.projectId
      : 'personal';

  const [groupId, setGroupId] = useState<string>(ALL_EXPERIMENT_GROUPS);
  const [runSearch, setRunSearch] = useState('');
  const [selectedRunIds, setSelectedRunIds] = useState<string[]>([]);
  const [selectedRunsById, setSelectedRunsById] = useState<Record<string, ExperimentRunItem>>({});
  const [groupBySeed, setGroupBySeed] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [resyncingId, setResyncingId] = useState<string | null>(null);

  const trimmedRunSearch = runSearch.trim();
  const debouncedTrimmedSearch = useDebounce(trimmedRunSearch, 250);
  const debouncedRunSearch = trimmedRunSearch ? debouncedTrimmedSearch : '';

  const groupsQuery = useQuery({
    queryKey: ['editor-exp-groups', targetSpaceId],
    queryFn: () => groupClient.list(targetSpaceId),
  });

  const runsQuery = useQuery({
    queryKey: ['editor-exp-runs', targetSpaceId, groupId, debouncedRunSearch],
    queryFn: () =>
      runClient.list(targetSpaceId, {
        experimentId: groupId === ALL_EXPERIMENT_GROUPS ? undefined : groupId,
        search: debouncedRunSearch || undefined,
        limit: 200,
      }),
    placeholderData: (prev) => prev,
  });

  const syncsQuery = useQuery({
    queryKey: ['editor-exp-page-syncs', targetSpaceId, effectivePageId],
    queryFn: () =>
      compareClient.listPageSyncs(targetSpaceId, {
        pageId: effectivePageId || undefined,
      }),
    enabled: Boolean(effectivePageId),
  });

  const groups = groupsQuery.data ?? [];
  const serverRuns = useMemo(() => runsQuery.data?.items ?? [], [runsQuery.data?.items]);
  const runs = useMemo(() => {
    const q = trimmedRunSearch.toLowerCase();
    if (!q || debouncedRunSearch === trimmedRunSearch) return serverRuns;
    return serverRuns.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.experiment?.name ?? '').toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q),
    );
  }, [serverRuns, trimmedRunSearch, debouncedRunSearch]);
  const syncs = useMemo(
    () =>
      (syncsQuery.data ?? []).filter((item) =>
        syncFilter === 'figure'
          ? item.artifactType === 'figure'
          : item.artifactType !== 'figure',
      ),
    [syncFilter, syncsQuery.data],
  );

  const handleGroupChange = (nextGroupId: string) => {
    setGroupId(nextGroupId);
    setRunSearch('');
    setSelectedRunIds([]);
    setSelectedRunsById({});
  };

  const toggleRun = (runId: string) => {
    const isRemoving = selectedRunIds.includes(runId);
    if (!isRemoving) {
      const found =
        runs.find((r) => r.id === runId) ?? serverRuns.find((r) => r.id === runId);
      if (found) {
        setSelectedRunsById((prev) => ({ ...prev, [runId]: found }));
      }
    }
    setSelectedRunIds((prev) =>
      isRemoving ? prev.filter((id) => id !== runId) : [...prev, runId],
    );
  };

  const metricKeys = useMemo(() => {
    const runMap = new Map<string, ExperimentRunItem>();
    for (const cachedRun of Object.values(selectedRunsById)) {
      runMap.set(cachedRun.id, cachedRun);
    }
    for (const r of serverRuns) {
      runMap.set(r.id, r);
    }
    const keys = new Set<string>();
    for (const runId of selectedRunIds) {
      const r = runMap.get(runId);
      if (r?.summaryMetrics) {
        for (const k of Object.keys(r.summaryMetrics)) {
          keys.add(k);
        }
      }
    }
    return Array.from(keys);
  }, [selectedRunIds, selectedRunsById, serverRuns]);

  const invalidateSyncs = () =>
    qc.invalidateQueries({
      queryKey: ['editor-exp-page-syncs', targetSpaceId, effectivePageId],
    });

  return {
    effectivePageId,
    targetSpaceId,
    groupId,
    handleGroupChange,
    runSearch,
    setRunSearch,
    selectedRunIds,
    toggleRun,
    groupBySeed,
    setGroupBySeed,
    isExporting,
    setIsExporting,
    resyncingId,
    setResyncingId,
    groups,
    runs,
    runsLoading: runsQuery.isLoading,
    runsFetching: runsQuery.isFetching,
    syncs,
    metricKeys,
    invalidateSyncs,
  };
}

export function ExperimentSyncsCard({
  heading,
  items,
  resyncingId,
  onResync,
}: {
  heading: string;
  items: readonly PageSyncItem[];
  resyncingId: string | null;
  onResync: (item: PageSyncItem) => void;
}) {
  if (items.length === 0) return null;

  return (
    <div className="rounded-md border border-border bg-background overflow-hidden divide-y divide-border/60">
      <div className="px-3 py-1.5 bg-muted/30 flex items-center justify-between text-11 font-medium text-muted-foreground">
        <span>{heading}</span>
        <span className="tabular-nums">{items.length}</span>
      </div>
      <div className="max-h-24 overflow-y-auto divide-y divide-border/60">
        {items.map((item) => {
          const drifted = item.driftStatus !== 'up_to_date';
          return (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 h-8 px-3 text-12"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={cn(
                    'size-1.5 rounded-full shrink-0',
                    drifted ? 'bg-warning' : 'bg-muted-foreground/40',
                  )}
                />
                <span className="font-mono text-11 text-foreground truncate shrink-0 max-w-[180px]">
                  {item.targetPath}
                </span>
                <span className="text-11 text-muted-foreground truncate">
                  {drifted ? item.driftSummary : 'Up to date'}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={resyncingId === item.id}
                onClick={() => onResync(item)}
                className="h-6 px-2 text-11 font-medium text-foreground cursor-pointer shrink-0"
              >
                {resyncingId === item.id ? 'Syncing...' : 'Sync'}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ExperimentGroupSelect({
  groupId,
  groups,
  onValueChange,
}: {
  groupId: string;
  groups: readonly ExperimentItem[];
  onValueChange: (next: string) => void;
}) {
  return (
    <Select value={groupId} onValueChange={onValueChange}>
      <SelectTrigger
        aria-label="Filter by experiment group"
        className="w-full h-8 text-12 bg-background border-border rounded-md cursor-pointer"
      >
        <SelectValue placeholder="All experiment groups" />
      </SelectTrigger>
      <SelectContent
        position="popper"
        className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
      >
        <SelectItem value={ALL_EXPERIMENT_GROUPS} className="text-12 rounded-md py-1.5 px-2">
          All experiment groups
        </SelectItem>
        {groups.map((g) => (
          <SelectItem key={g.id} value={g.id} className="text-12 rounded-md py-1.5 px-2">
            {g.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ExperimentRunsList({
  isLoading,
  isSearching = false,
  runs,
  selectedRunIds,
  onToggleRun,
  runSearch,
  onRunSearchChange,
  maxHeightClass = 'max-h-[200px]',
}: {
  isLoading: boolean;
  isSearching?: boolean;
  runs: readonly ExperimentRunItem[];
  selectedRunIds: readonly string[];
  onToggleRun: (runId: string) => void;
  runSearch?: string;
  onRunSearchChange?: (query: string) => void;
  maxHeightClass?: string;
}) {
  const hasSearchQuery = Boolean(runSearch?.trim());

  return (
    <div className="rounded-md border border-border bg-background overflow-hidden">
      {onRunSearchChange && (
        <div className="flex items-center gap-2 px-3 h-8 border-b border-border/60 bg-background">
          <Search
            className="size-3.5 text-muted-foreground shrink-0"
            strokeWidth={1.5}
          />
          <Input
            type="text"
            value={runSearch ?? ''}
            onChange={(e) => onRunSearchChange(e.target.value)}
            placeholder="Search runs by name..."
            aria-label="Search experiment runs"
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 h-full bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none border-none"
          />
          {isSearching && (
            <Loader2
              className="size-3.5 text-muted-foreground animate-spin motion-reduce:animate-none shrink-0"
              aria-hidden="true"
            />
          )}
          {hasSearchQuery && (
            <Button variant="ghost"
              type="button"
              onClick={() => onRunSearchChange('')}
              aria-label="Clear run search"
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0.5 text-inherit whitespace-normal p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
            >
              <X className="size-3 shrink-0" strokeWidth={1.5} />
            </Button>
          )}
        </div>
      )}

      <div
        className={cn(
          'overflow-y-auto divide-y divide-border/60',
          maxHeightClass,
        )}
      >
        {isLoading ? (
          <div className="divide-y divide-border/60">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between gap-3 px-3 h-8">
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <Skeleton className="size-3.5 rounded-sm shrink-0" />
                  <Skeleton className="h-3.5 w-44 rounded-sm" />
                </div>
                <Skeleton className="h-3 w-28 rounded-sm" />
              </div>
            ))}
          </div>
        ) : runs.length === 0 ? (
          <p className="py-8 px-4 text-center text-12 text-muted-foreground">
            {hasSearchQuery
              ? 'No experiment runs match your search.'
              : 'No experiment runs in this space.'}
          </p>
        ) : (
          runs.map((run) => {
            const checked = selectedRunIds.includes(run.id);
            const metricsPreview = Object.entries(run.summaryMetrics ?? {})
              .slice(0, 3)
              .map(([k, v]) => `${k}: ${typeof v === 'number' ? v.toFixed(3) : String(v)}`)
              .join(' · ');
            return (
              <label
                key={run.id}
                className={cn(
                  'flex items-center justify-between gap-3 px-3 h-8 text-12 cursor-pointer transition-colors',
                  checked ? 'bg-muted/60 font-medium' : 'hover:bg-muted/40',
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => onToggleRun(run.id)}
                    className="size-3.5 border-border"
                  />
                  <span className="truncate text-foreground">{run.name}</span>
                </div>
                <span className="font-mono text-11 tabular-nums text-muted-foreground truncate max-w-[240px]">
                  {metricsPreview || run.status}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

export function ExperimentAggregateFooterLeft({
  showAggregateToggle = true,
  groupBySeed,
  onGroupBySeedChange,
  selectedCount,
}: {
  showAggregateToggle?: boolean;
  groupBySeed: boolean;
  onGroupBySeedChange: (value: boolean) => void;
  selectedCount: number;
}) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      {showAggregateToggle && (
        <label className="inline-flex items-center gap-1.5 text-12 text-foreground cursor-pointer select-none">
          <Checkbox
            checked={groupBySeed}
            onCheckedChange={(v) => onGroupBySeedChange(Boolean(v))}
            className="size-3.5 border-border"
          />
          <span>Aggregate seeds (mean ± std)</span>
        </label>
      )}
      <span className="text-11 tabular-nums text-muted-foreground">
        {selectedCount} selected
      </span>
    </div>
  );
}
