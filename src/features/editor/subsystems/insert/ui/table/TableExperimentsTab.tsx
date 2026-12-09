'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useEditorScope } from '@/features/editor/core/hooks/useEditorScope';
import { groupClient } from '@/features/experiments/sdk/clients/group.client';
import { runClient } from '@/features/experiments/sdk/clients/run.client';
import { compareClient } from '@/features/experiments/subsystems/comparison/sdk/compare.client';
import type { LatexFormatStyle } from '@/features/experiments/subsystems/comparison/types/compare.types';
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

const ALL_GROUPS = '__all__';
type TableFormatOption = LatexFormatStyle | 'macros';

export interface TableExperimentsTabProps {
  pageId?: string | null;
  spaceId?: string | null;
  onCancel: () => void;
  onApplyRaw: (latexOutput: string) => boolean;
  onDirectInsert: (latexOutput: string) => void;
  onSwitchToGrid: () => void;
}

export function TableExperimentsTab({
  pageId,
  spaceId,
  onCancel,
  onApplyRaw,
  onDirectInsert,
  onSwitchToGrid,
}: TableExperimentsTabProps) {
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

  const [groupId, setGroupId] = useState<string>(ALL_GROUPS);
  const [selectedRunIds, setSelectedRunIds] = useState<string[]>([]);
  const [formatOption, setFormatOption] = useState<TableFormatOption>('booktabs');
  const [groupBySeed, setGroupBySeed] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [resyncingId, setResyncingId] = useState<string | null>(null);

  const isMacros = formatOption === 'macros';

  const groupsQuery = useQuery({
    queryKey: ['editor-exp-groups', targetSpaceId],
    queryFn: () => groupClient.list(targetSpaceId),
  });

  const runsQuery = useQuery({
    queryKey: ['editor-exp-runs', targetSpaceId, groupId],
    queryFn: () =>
      runClient.list(targetSpaceId, {
        experimentId: groupId === ALL_GROUPS ? undefined : groupId,
        limit: 50,
      }),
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
  const runs = useMemo(() => runsQuery.data?.items ?? [], [runsQuery.data?.items]);
  const pageSyncs = useMemo(
    () => (syncsQuery.data ?? []).filter((item) => item.artifactType !== 'figure'),
    [syncsQuery.data],
  );

  const toggleRun = (runId: string) => {
    setSelectedRunIds((prev) =>
      prev.includes(runId) ? prev.filter((id) => id !== runId) : [...prev, runId],
    );
  };

  const metricKeys = useMemo(() => {
    const chosen = runs.filter((r) => selectedRunIds.includes(r.id));
    const keys = new Set<string>();
    for (const r of chosen) {
      if (r.summaryMetrics) {
        for (const k of Object.keys(r.summaryMetrics)) {
          keys.add(k);
        }
      }
    }
    return Array.from(keys);
  }, [runs, selectedRunIds]);

  const handleResyncTable = async (syncItem: (typeof pageSyncs)[number]) => {
    if (!effectivePageId || resyncingId) return;
    setResyncingId(syncItem.id);
    try {
      await compareClient.syncToPage(targetSpaceId, {
        pageId: effectivePageId,
        targetFilePath: syncItem.targetPath,
        runIds: syncItem.runIds,
        metricKeys: syncItem.metricKeys,
        label: syncItem.tableLabel,
        style: isMacros ? 'booktabs' : formatOption,
        groupBySeed,
        includeSignificance: true,
        highlightBest: true,
      });
      await qc.invalidateQueries({
        queryKey: ['editor-exp-page-syncs', targetSpaceId, effectivePageId],
      });
      toast.success(`Synced ${syncItem.targetPath}`, { id: 'exp-sync-page' });
    } catch (err) {
      const detail = err instanceof Error ? err.message.trim() : '';
      toast.error('Failed to sync table to page', {
        id: 'editor-exp-resync-err',
        description:
          detail && detail.toLowerCase() !== 'failed to sync table to page'
            ? detail
            : undefined,
      });
    } finally {
      setResyncingId(null);
    }
  };

  const handleSubmit = async (mode: 'grid' | 'insert') => {
    if (selectedRunIds.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      if (isMacros) {
        if (effectivePageId) {
          const synced = await compareClient.syncMacrosToPage(targetSpaceId, {
            pageId: effectivePageId,
            runIds: selectedRunIds,
            metricKeys,
            targetFilePath: 'tables/experiments_macros.tex',
          });
          await qc.invalidateQueries({
            queryKey: ['editor-exp-page-syncs', targetSpaceId, effectivePageId],
          });
          onDirectInsert(`\\input{${synced.filePath}}\n`);
          toast.success(`Synced macros to ${synced.filePath}`, { id: 'exp-macros-ok' });
        } else {
          const exported = await compareClient.exportMacros(targetSpaceId, {
            runIds: selectedRunIds,
            metricKeys,
          });
          onDirectInsert(exported.latex);
        }
        return;
      }

      const res = await compareClient.exportLatex(targetSpaceId, {
        runIds: selectedRunIds,
        metricKeys,
        style: formatOption,
        highlightBest: true,
        groupBySeed,
        includeSignificance: groupBySeed,
      });
      if (mode === 'insert') {
        onDirectInsert(res.latex);
        return;
      }
      const ok = onApplyRaw(res.latex);
      if (ok) {
        onSwitchToGrid();
      } else {
        onDirectInsert(res.latex);
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message.trim() : '';
      toast.error('Failed to export experiment table', {
        id: 'editor-exp-table-err',
        description:
          detail && detail.toLowerCase() !== 'failed to export experiment table'
            ? detail
            : undefined,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
        {pageSyncs.length > 0 && (
          <div className="rounded-md border border-border bg-background overflow-hidden divide-y divide-border/60">
            <div className="px-3 py-1.5 bg-muted/30 flex items-center justify-between text-11 font-medium text-muted-foreground">
              <span>Synced in this page</span>
              <span className="tabular-nums">{pageSyncs.length}</span>
            </div>
            <div className="max-h-24 overflow-y-auto divide-y divide-border/60">
              {pageSyncs.map((item) => {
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
                      onClick={() => void handleResyncTable(item)}
                      className="h-6 px-2 text-11 font-medium text-foreground cursor-pointer shrink-0"
                    >
                      {resyncingId === item.id ? 'Syncing...' : 'Sync'}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_160px] gap-2.5">
          <Select
            value={groupId}
            onValueChange={(next) => {
              setGroupId(next);
              setSelectedRunIds([]);
            }}
          >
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
              <SelectItem value={ALL_GROUPS} className="text-12 rounded-md py-1.5 px-2">
                All experiment groups
              </SelectItem>
              {groups.map((g) => (
                <SelectItem key={g.id} value={g.id} className="text-12 rounded-md py-1.5 px-2">
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={formatOption}
            onValueChange={(v) => {
              if (v === 'booktabs' || v === 'ieee' || v === 'plain' || v === 'macros') {
                setFormatOption(v);
              }
            }}
          >
            <SelectTrigger
              aria-label="LaTeX export format"
              className="w-full h-8 text-12 bg-background border-border rounded-md cursor-pointer"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
            >
              <SelectItem value="booktabs" className="text-12 rounded-md py-1.5 px-2">
                Booktabs
              </SelectItem>
              <SelectItem value="ieee" className="text-12 rounded-md py-1.5 px-2">
                IEEEtran
              </SelectItem>
              <SelectItem value="plain" className="text-12 rounded-md py-1.5 px-2">
                Plain
              </SelectItem>
              <SelectItem value="macros" className="text-12 rounded-md py-1.5 px-2">
                Prose Macros
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="rounded-md border border-border bg-background max-h-[220px] overflow-y-auto divide-y divide-border/60">
          {runsQuery.isLoading ? (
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
              No experiment runs in this workspace.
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
                      onCheckedChange={() => toggleRun(run.id)}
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

      <div className="px-5 py-3 border-t border-border bg-background flex items-center justify-between flex-wrap gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {!isMacros && (
            <label className="inline-flex items-center gap-1.5 text-12 text-foreground cursor-pointer select-none">
              <Checkbox
                checked={groupBySeed}
                onCheckedChange={(v) => setGroupBySeed(Boolean(v))}
                className="size-3.5 border-border"
              />
              <span>Aggregate seeds (mean ± std)</span>
            </label>
          )}
          <span className="text-11 tabular-nums text-muted-foreground">
            {selectedRunIds.length} selected
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            className="h-8 px-3 text-12 cursor-pointer shadow-none"
          >
            Cancel
          </Button>
          {!isMacros && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedRunIds.length === 0 || isExporting}
              onClick={() => void handleSubmit('grid')}
              className="h-8 px-3 text-12 cursor-pointer shadow-none"
            >
              Edit in grid
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={selectedRunIds.length === 0 || isExporting}
            onClick={() => void handleSubmit('insert')}
            className="h-8 px-3 text-12 font-medium bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer shadow-none"
          >
            {isExporting
              ? 'Exporting...'
              : isMacros
                ? effectivePageId
                  ? 'Sync macros'
                  : 'Insert macros'
                : 'Insert table'}
          </Button>
        </div>
      </div>
    </div>
  );
}
