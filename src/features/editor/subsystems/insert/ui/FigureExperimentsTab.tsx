'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, FlaskConical, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { resolveEditorScope } from '@/features/editor/core/coordinator/editor-scope';
import { groupClient } from '@/features/experiments/sdk/clients/group.client';
import { runClient } from '@/features/experiments/sdk/clients/run.client';
import { compareClient } from '@/features/experiments/subsystems/comparison/sdk/compare.client';
import type { FigureExportFormat } from '@/features/experiments/subsystems/comparison/types/compare.types';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { cn } from '@/shared/lib/utils';

const ALL_GROUPS = '__all__';

export interface FigureExperimentsTabProps {
  pageId?: string | null;
  spaceId?: string | null;
  onDirectInsert: (latexSnippet: string) => void;
}

export function FigureExperimentsTab({
  pageId,
  spaceId,
  onDirectInsert,
}: FigureExperimentsTabProps) {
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
  const [format, setFormat] = useState<FigureExportFormat>('pgfplots');
  const [selectedMetricKey, setSelectedMetricKey] = useState<string>('');
  const [groupBySeed, setGroupBySeed] = useState(true);
  const [caption, setCaption] = useState('');
  const [label, setLabel] = useState('');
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
  const figureSyncs = useMemo(
    () => (syncsQuery.data ?? []).filter((item) => item.artifactType === 'figure'),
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

  const effectiveMetricKey =
    selectedMetricKey && metricKeys.includes(selectedMetricKey)
      ? selectedMetricKey
      : (metricKeys[0] ?? 'val_loss');

  const safeStem = effectiveMetricKey.replace(/[^a-zA-Z0-9_-]/g, '_') || 'metric';
  const defaultLabel = label.trim() || `fig:${safeStem}`;
  const defaultTargetPath = `figures/${safeStem}.${format === 'svg' ? 'svg' : 'tex'}`;

  const handleResyncFigure = async (syncItem: (typeof figureSyncs)[number]) => {
    if (!pageId || resyncingId) return;
    setResyncingId(syncItem.id);
    const inferredFormat: FigureExportFormat = syncItem.targetPath.endsWith('.svg')
      ? 'svg'
      : 'pgfplots';
    try {
      await compareClient.syncFigureToPage(targetSpaceId, {
        pageId,
        targetFilePath: syncItem.targetPath,
        runIds: syncItem.runIds,
        metricKey: syncItem.metricKeys[0] ?? 'val_loss',
        format: inferredFormat,
        label: syncItem.tableLabel,
        groupBySeed,
      });
      await qc.invalidateQueries({
        queryKey: ['editor-exp-manuscript-syncs', targetSpaceId, pageId],
      });
      toast.success(`Updated ${syncItem.targetPath}`, { id: 'editor-exp-fig-resync-ok' });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to re-sync manuscript figure',
        { id: 'editor-exp-fig-resync-err' },
      );
    } finally {
      setResyncingId(null);
    }
  };

  const handleSyncAndInsert = async () => {
    if (selectedRunIds.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      if (pageId) {
        const res = await compareClient.syncFigureToPage(targetSpaceId, {
          pageId,
          targetFilePath: defaultTargetPath,
          runIds: selectedRunIds,
          metricKey: effectiveMetricKey,
          format,
          caption: caption.trim() || undefined,
          label: defaultLabel,
          groupBySeed,
        });
        await qc.invalidateQueries({
          queryKey: ['editor-exp-manuscript-syncs', targetSpaceId, pageId],
        });
        toast.success(`Synced ${res.filePath}`, { id: 'editor-exp-fig-sync-ok' });
        onDirectInsert(res.latexSnippet);
        return;
      }

      const exported = await compareClient.exportFigure(targetSpaceId, {
        runIds: selectedRunIds,
        metricKey: effectiveMetricKey,
        format,
        caption: caption.trim() || undefined,
        label: defaultLabel,
        groupBySeed,
      });
      onDirectInsert(
        exported.format === 'pgfplots' ? exported.content : exported.latexSnippet,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to generate experiment figure',
        { id: 'editor-exp-fig-err' },
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {figureSyncs.length > 0 && (
        <div className="rounded-md border border-border bg-muted/20 p-2.5 space-y-1.5">
          <span className="text-11 font-medium text-foreground">Synced Figures</span>
          <div className="space-y-1 max-h-28 overflow-y-auto">
            {figureSyncs.map((item) => {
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
                    onClick={() => void handleResyncFigure(item)}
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <Select
          value={groupId}
          onValueChange={(next) => {
            setGroupId(next);
            setSelectedRunIds([]);
          }}
        >
          <SelectTrigger
            aria-label="Filter by experiment group"
            className="h-8 text-12 bg-background border-border rounded-md cursor-pointer"
          >
            <SelectValue placeholder="All experiment groups" />
          </SelectTrigger>
          <SelectContent position="popper" className="max-h-60">
            <SelectItem value={ALL_GROUPS} className="text-12">
              All experiment groups
            </SelectItem>
            {groups.map((g) => (
              <SelectItem key={g.id} value={g.id} className="text-12">
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={effectiveMetricKey}
          onValueChange={setSelectedMetricKey}
        >
          <SelectTrigger
            aria-label="Metric curve key"
            className="h-8 text-12 font-mono bg-background border-border rounded-md cursor-pointer"
          >
            <SelectValue placeholder="Metric key" />
          </SelectTrigger>
          <SelectContent position="popper" className="max-h-60">
            {(metricKeys.length > 0 ? metricKeys : ['val_loss']).map((k) => (
              <SelectItem key={k} value={k} className="text-12 font-mono">
                {k}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={format}
          onValueChange={(v) => {
            if (v === 'pgfplots' || v === 'svg') setFormat(v);
          }}
        >
          <SelectTrigger
            aria-label="Figure output format"
            className="h-8 text-12 bg-background border-border rounded-md cursor-pointer"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="pgfplots" className="text-12">
              PGFPlots (.tex)
            </SelectItem>
            <SelectItem value="svg" className="text-12">
              Vector SVG (.svg)
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-md border border-border bg-background max-h-[180px] overflow-y-auto divide-y divide-border/60">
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <Input
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Optional figure caption…"
          className="h-8 text-xs rounded-md border-border bg-background"
        />
        <Input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={defaultLabel}
          className="h-8 text-xs font-mono rounded-md border-border bg-background"
        />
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
            <span>Collapse seeds (mean ± std band)</span>
          </label>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={selectedRunIds.length === 0 || isExporting}
          onClick={() => void handleSyncAndInsert()}
          className="h-8 px-3 text-12 font-medium cursor-pointer shadow-none"
        >
          {isExporting
            ? 'Syncing...'
            : pageId
              ? 'Sync & Insert Figure'
              : 'Insert Figure'}
        </Button>
      </div>
    </div>
  );
}
