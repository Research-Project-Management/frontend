'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, FlaskConical, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { resolveEditorScope } from '@/features/editor/core/coordinator/editor-scope';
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
import { cn } from '@/shared/lib/utils';

const ALL_GROUPS = '__all__';

export interface TableExperimentsTabProps {
  pageId?: string | null;
  spaceId?: string | null;
  onApplyRaw: (latexOutput: string) => boolean;
  onDirectInsert: (latexOutput: string) => void;
  onSwitchToGrid: () => void;
}

export function TableExperimentsTab({
  pageId,
  spaceId,
  onApplyRaw,
  onDirectInsert,
  onSwitchToGrid,
}: TableExperimentsTabProps) {
  const qc = useQueryClient();
  const editorScope = useMemo(
    () => resolveEditorScope({ pageId, spaceId }),
    [pageId, spaceId],
  );
  const targetSpaceId =
    editorScope.spaceKind === 'project' && editorScope.projectId
      ? editorScope.projectId
      : 'personal';

  const [groupId, setGroupId] = useState<string>(ALL_GROUPS);
  const [selectedRunIds, setSelectedRunIds] = useState<string[]>([]);
  const [latexStyle, setLatexStyle] = useState<LatexFormatStyle>('booktabs');
  const [groupBySeed, setGroupBySeed] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [resyncingId, setResyncingId] = useState<string | null>(null);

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
    queryKey: ['editor-exp-manuscript-syncs', targetSpaceId, pageId ?? ''],
    queryFn: () =>
      compareClient.listManuscriptSyncs(targetSpaceId, {
        pageId: pageId ?? undefined,
      }),
    enabled: Boolean(pageId),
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

  const handleSyncProseMacros = async () => {
    if (!pageId || selectedRunIds.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const res = await compareClient.syncMacrosToPage(targetSpaceId, {
        pageId,
        runIds: selectedRunIds,
        metricKeys,
        targetFilePath: 'tables/experiments_macros.tex',
      });
      await qc.invalidateQueries({
        queryKey: ['editor-exp-manuscript-syncs', targetSpaceId, pageId],
      });
      onDirectInsert(`\\input{${res.filePath}}\n`);
      toast.success(`Synced prose macros to ${res.filePath}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to sync prose macros',
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleResyncTable = async (syncItem: (typeof pageSyncs)[number]) => {
    if (!pageId || resyncingId) return;
    setResyncingId(syncItem.id);
    try {
      await compareClient.syncToPage(targetSpaceId, {
        pageId,
        targetFilePath: syncItem.targetPath,
        runIds: syncItem.runIds,
        metricKeys: syncItem.metricKeys,
        label: syncItem.tableLabel,
        style: latexStyle,
        groupBySeed,
        includeSignificance: true,
        highlightBest: true,
      });
      await qc.invalidateQueries({
        queryKey: ['editor-exp-manuscript-syncs', targetSpaceId, pageId],
      });
      toast.success(`Synced table to ${syncItem.targetPath}`, {
        id: 'exp-sync-manuscript',
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message.trim() : '';
      toast.error('Failed to sync table to manuscript', {
        id: 'editor-exp-resync-err',
        description:
          detail && detail.toLowerCase() !== 'failed to sync table to manuscript'
            ? detail
            : undefined,
      });
    } finally {
      setResyncingId(null);
    }
  };

  const handleGenerate = async (mode: 'grid' | 'insert') => {
    if (selectedRunIds.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const res = await compareClient.exportLatex(targetSpaceId, {
        runIds: selectedRunIds,
        metricKeys,
        style: latexStyle,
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
      toast.error('Failed to generate LaTeX table', {
        id: 'editor-exp-table-err',
        description:
          detail && detail.toLowerCase() !== 'failed to generate latex table'
            ? detail
            : undefined,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {pageSyncs.length > 0 && (
        <div className="rounded-md border border-border bg-muted/20 p-2.5 space-y-1.5">
          <span className="text-11 font-medium text-foreground">
            Synced Tables
          </span>
          <div className="space-y-1 max-h-28 overflow-y-auto">
            {pageSyncs.map((item) => {
              const drifted = item.driftStatus !== 'up_to_date';
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-sm border border-border bg-background px-2 py-1 text-11"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {drifted && (
                      <AlertTriangle
                        className="size-3 text-warning shrink-0"
                        strokeWidth={1.5}
                      />
                    )}
                    <span className="font-mono text-foreground truncate">
                      {item.targetPath}
                    </span>
                    <span className="text-muted-foreground truncate">
                      · {drifted ? item.driftSummary : 'Up to date'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={resyncingId === item.id}
                    onClick={() => void handleResyncTable(item)}
                    className="inline-flex items-center rounded-sm border border-border bg-background px-2 py-0.5 text-11 font-medium text-foreground hover:bg-muted cursor-pointer shrink-0"
                  >
                    {resyncingId === item.id ? 'Syncing...' : 'Sync'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px] gap-2.5">
        <Select
          value={groupId}
          onValueChange={(next) => {
            setGroupId(next);
            setSelectedRunIds([]);
          }}
        >
          <SelectTrigger
            size="sm"
            aria-label="Filter by experiment group"
            className="text-12 bg-background border-border rounded-md cursor-pointer"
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
          value={latexStyle}
          onValueChange={(v) => {
            if (v === 'booktabs' || v === 'ieee' || v === 'plain') {
              setLatexStyle(v);
            }
          }}
        >
          <SelectTrigger
            size="sm"
            aria-label="LaTeX table style"
            className="text-12 bg-background border-border rounded-md cursor-pointer"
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
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-md border border-border bg-background max-h-[210px] overflow-y-auto divide-y divide-border/60">
        {runsQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-12 text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            <span>Loading experiment runs...</span>
          </div>
        ) : runs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1 py-8 text-center px-4">
            <FlaskConical className="size-4 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-12 text-muted-foreground">
              No experiment runs found in this workspace.
            </p>
          </div>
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
                  checked
                    ? 'bg-primary/10 ring-1 ring-inset ring-primary/30 font-medium'
                    : 'hover:bg-muted',
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggleRun(run.id)}
                    className="size-3.5 border-border"
                  />
                  <span className="truncate font-medium text-foreground">{run.name}</span>
                </div>
                <span className="font-mono text-11 text-muted-foreground truncate max-w-[240px]">
                  {metricsPreview || run.status}
                </span>
              </label>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
        <div className="flex items-center gap-3">
          <span className="text-11 tabular-nums text-muted-foreground">
            {selectedRunIds.length} run{selectedRunIds.length === 1 ? '' : 's'} selected
          </span>
          <label className="inline-flex items-center gap-1.5 text-11 text-foreground cursor-pointer select-none">
            <Checkbox
              checked={groupBySeed}
              onCheckedChange={(v) => setGroupBySeed(Boolean(v))}
              className="size-3.5 border-border"
            />
            <span>Collapse seeds (mean ± std)</span>
          </label>
        </div>
        <div className="flex items-center gap-2">
          {pageId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedRunIds.length === 0 || isExporting}
              onClick={() => void handleSyncProseMacros()}
              className="h-8 px-3 text-12 cursor-pointer shadow-none"
            >
              Sync Prose Macros
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={selectedRunIds.length === 0 || isExporting}
            onClick={() => void handleGenerate('grid')}
            className="h-8 px-3 text-12 cursor-pointer shadow-none"
          >
            Load into Grid
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={selectedRunIds.length === 0 || isExporting}
            onClick={() => void handleGenerate('insert')}
            className="h-8 px-3 text-12 font-medium cursor-pointer shadow-none"
          >
            {isExporting ? 'Generating...' : 'Insert LaTeX Table'}
          </Button>
        </div>
      </div>
    </div>
  );
}
