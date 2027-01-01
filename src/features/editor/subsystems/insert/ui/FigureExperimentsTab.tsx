'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { compareClient } from '@/features/experiments/subsystems/comparison/sdk/compare.client';
import type {
  FigureExportFormat,
  PageSyncItem,
} from '@/features/experiments/subsystems/comparison/types/compare.types';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import {
  ExperimentAggregateFooterLeft,
  ExperimentGroupSelect,
  ExperimentRunsList,
  ExperimentSyncsCard,
  useExperimentInsertData,
} from './ExperimentInsertShared';

export interface FigureExperimentsTabProps {
  pageId?: string | null;
  spaceId?: string | null;
  onCancel: () => void;
  onDirectInsert: (latexSnippet: string) => void;
}

export function FigureExperimentsTab({
  pageId,
  spaceId,
  onCancel,
  onDirectInsert,
}: FigureExperimentsTabProps) {
  const {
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
    runsLoading,
    runsFetching,
    syncs: figureSyncs,
    metricKeys,
    invalidateSyncs,
  } = useExperimentInsertData({ pageId, spaceId, syncFilter: 'figure' });

  const [format, setFormat] = useState<FigureExportFormat>('pgfplots');
  const [selectedMetricKey, setSelectedMetricKey] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [label, setLabel] = useState('');

  const effectiveMetricKey =
    selectedMetricKey && metricKeys.includes(selectedMetricKey)
      ? selectedMetricKey
      : (metricKeys[0] ?? '');

  const safeStem = effectiveMetricKey.replace(/[^a-zA-Z0-9_-]/g, '_') || 'figure';
  const defaultLabel = label.trim() || `fig:${safeStem}`;
  const defaultTargetPath = `figures/${safeStem}.${format === 'svg' ? 'svg' : 'tex'}`;

  const handleResyncFigure = async (syncItem: PageSyncItem) => {
    if (!effectivePageId || resyncingId) return;
    const metricKey = syncItem.metricKeys[0]?.trim();
    if (!metricKey) {
      toast.error('This figure has no metric selected.', { id: 'editor-exp-fig-metric-err' });
      return;
    }
    setResyncingId(syncItem.id);
    const inferredFormat: FigureExportFormat = syncItem.targetPath.endsWith('.svg')
      ? 'svg'
      : 'pgfplots';
    try {
      await compareClient.syncFigureToPage(targetSpaceId, {
        pageId: effectivePageId,
        targetFilePath: syncItem.targetPath,
        runIds: syncItem.runIds,
        metricKey,
        format: inferredFormat,
        label: syncItem.tableLabel,
        groupBySeed,
      });
      await invalidateSyncs();
      toast.success(`Updated ${syncItem.targetPath}`, { id: 'editor-exp-fig-resync-ok' });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to re-sync page figure',
        { id: 'editor-exp-fig-resync-err' },
      );
    } finally {
      setResyncingId(null);
    }
  };

  const handleSyncAndInsert = async () => {
    if (selectedRunIds.length === 0 || !effectiveMetricKey || isExporting) return;
    setIsExporting(true);
    try {
      if (effectivePageId) {
        const res = await compareClient.syncFigureToPage(targetSpaceId, {
          pageId: effectivePageId,
          targetFilePath: defaultTargetPath,
          runIds: selectedRunIds,
          metricKey: effectiveMetricKey,
          format,
          caption: caption.trim() || undefined,
          label: defaultLabel,
          groupBySeed,
        });
        await invalidateSyncs();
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
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
        <ExperimentSyncsCard
          heading="Synced figures"
          items={figureSyncs}
          resyncingId={resyncingId}
          onResync={(item) => void handleResyncFigure(item)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <ExperimentGroupSelect
            groupId={groupId}
            groups={groups}
            onValueChange={handleGroupChange}
          />

          {metricKeys.length > 0 ? (
            <Select value={effectiveMetricKey} onValueChange={setSelectedMetricKey}>
              <SelectTrigger
                aria-label="Metric curve key"
                className="w-full h-8 text-12 font-mono bg-background border-border rounded-md cursor-pointer"
              >
                <SelectValue placeholder="Metric key" />
              </SelectTrigger>
              <SelectContent
                position="popper"
                className="max-h-60 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
              >
                {metricKeys.map((k) => (
                  <SelectItem key={k} value={k} className="text-12 font-mono rounded-md py-1.5 px-2">
                    {k}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <div className="h-8 rounded-md border border-border bg-muted/20 px-2 text-12 text-muted-foreground flex items-center">
              No metrics recorded
            </div>
          )}

          <Select
            value={format}
            onValueChange={(v) => {
              if (v === 'pgfplots' || v === 'svg') setFormat(v);
            }}
          >
            <SelectTrigger
              aria-label="Figure output format"
              className="w-full h-8 text-12 bg-background border-border rounded-md cursor-pointer"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
            >
              <SelectItem value="pgfplots" className="text-12 rounded-md py-1.5 px-2">
                PGFPlots (.tex)
              </SelectItem>
              <SelectItem value="svg" className="text-12 rounded-md py-1.5 px-2">
                Vector SVG (.svg)
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <ExperimentRunsList
          isLoading={runsLoading}
          isSearching={runsFetching}
          runs={runs}
          selectedRunIds={selectedRunIds}
          onToggleRun={toggleRun}
          runSearch={runSearch}
          onRunSearchChange={setRunSearch}
          maxHeightClass="max-h-[180px]"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Optional figure caption..."
            className="h-8 text-12 rounded-md border-border bg-background"
          />
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={defaultLabel}
            className="h-8 text-12 font-mono rounded-md border-border bg-background"
          />
        </div>
      </div>

      <div className="px-5 py-3 border-t border-border bg-background flex items-center justify-between flex-wrap gap-3 shrink-0">
        <ExperimentAggregateFooterLeft
          groupBySeed={groupBySeed}
          onGroupBySeedChange={setGroupBySeed}
          selectedCount={selectedRunIds.length}
        />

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
          <Button
            type="button"
            size="sm"
            disabled={selectedRunIds.length === 0 || !effectiveMetricKey || isExporting}
            onClick={() => void handleSyncAndInsert()}
            className="h-8 px-3 text-12 font-medium bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer shadow-none"
          >
            {isExporting
              ? 'Syncing...'
              : effectivePageId
                ? 'Sync & insert'
                : 'Insert figure'}
          </Button>
        </div>
      </div>
    </div>
  );
}
