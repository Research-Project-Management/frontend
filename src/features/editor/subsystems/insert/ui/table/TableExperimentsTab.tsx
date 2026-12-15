'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { compareClient } from '@/features/experiments/subsystems/comparison/sdk/compare.client';
import type {
  LatexFormatStyle,
  PageSyncItem,
} from '@/features/experiments/subsystems/comparison/types/compare.types';
import { Button } from '@/shared/components/ui/button';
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
} from '../ExperimentInsertShared';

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
    syncs: pageSyncs,
    metricKeys,
    invalidateSyncs,
  } = useExperimentInsertData({ pageId, spaceId, syncFilter: 'table' });

  const [formatOption, setFormatOption] = useState<TableFormatOption>('booktabs');
  const isMacros = formatOption === 'macros';

  const handleResyncTable = async (syncItem: PageSyncItem) => {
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
      await invalidateSyncs();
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
          await invalidateSyncs();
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
        <ExperimentSyncsCard
          heading="Synced in this page"
          items={pageSyncs}
          resyncingId={resyncingId}
          onResync={(item) => void handleResyncTable(item)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_160px] gap-2.5">
          <ExperimentGroupSelect
            groupId={groupId}
            groups={groups}
            onValueChange={handleGroupChange}
          />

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

        <ExperimentRunsList
          isLoading={runsLoading}
          isSearching={runsFetching}
          runs={runs}
          selectedRunIds={selectedRunIds}
          onToggleRun={toggleRun}
          runSearch={runSearch}
          onRunSearchChange={setRunSearch}
          maxHeightClass="max-h-[220px]"
        />
      </div>

      <div className="px-5 py-3 border-t border-border bg-background flex items-center justify-between flex-wrap gap-3 shrink-0">
        <ExperimentAggregateFooterLeft
          showAggregateToggle={!isMacros}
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
