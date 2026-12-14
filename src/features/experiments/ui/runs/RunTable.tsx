'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { useFreezeRunCoordinator } from '../../core/coordinator/evaluation.coordinator';
import {
  downloadRunsAsCsv,
  useRunMutationsCoordinator,
} from '../../core/coordinator/run.coordinator';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { getDefaultRunSortDirection } from '../../core/view-models/run.vm';
import type { RunOrderBy } from '../../types/common.types';
import type { ExperimentItem } from '../../types/group.types';
import type { ExperimentRunItem } from '../../types/run.types';
import { FreezeRunModal } from '../inspector/FreezeRunModal';
import { RunBatchBar } from './RunBatchBar';
import { RunPaginationBar } from './RunPaginationBar';
import { RunTableHeader } from './RunTableHeader';
import { RunTableRow } from './RunTableRow';
import {
  RunTableColGroup,
  RunTableEmptyView,
  VirtualSpacerRow,
  computeRunTableMinWidth,
  computeRunTableTotalColSpan,
  selectRunsByIds,
} from './RunTableStates';
import { TrashedGroupsBanner } from './TrashedGroupsBanner';
import { useRunGridNavigation } from './useRunGridNavigation';

interface RunTableProps {
  spaceId: string | null;
  runs: ExperimentRunItem[];
  allKnownRuns?: readonly ExperimentRunItem[];
  deletedGroups?: ExperimentItem[];
  totalRuns?: number;
  pageIndex?: number;
  pageSize?: number;
  onPageIndexChange?: (idx: number) => void;
  onPageSizeChange?: (size: number) => void;
  metricColumns: string[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isTrashView: boolean;
  canEdit: boolean;
  hasActiveFilters: boolean;
  emptyAction?: React.ReactNode;
}

export function RunTable({
  spaceId,
  runs,
  allKnownRuns,
  deletedGroups = [],
  totalRuns,
  pageIndex = 0,
  pageSize = 100,
  onPageIndexChange,
  onPageSizeChange,
  metricColumns,
  isLoading,
  isError,
  error,
  isTrashView,
  canEdit,
  hasActiveFilters,
  emptyAction,
}: RunTableProps) {
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const hasSelection = useExperimentsUIStore((s) => s.selectedRunIds.size > 0);
  const displayOptions = useExperimentsUIStore((s) => s.displayOptions);
  const setDisplayOptions = useExperimentsUIStore((s) => s.setDisplayOptions);
  const toggleActiveRun = useExperimentsUIStore((s) => s.toggleActiveRun);
  const setActiveRunId = useExperimentsUIStore((s) => s.setActiveRunId);
  const toggleSelectRun = useExperimentsUIStore((s) => s.toggleSelectRun);
  const selectRangeRuns = useExperimentsUIStore((s) => s.selectRangeRuns);
  const selectAllRuns = useExperimentsUIStore((s) => s.selectAllRuns);
  const clearSelectedRuns = useExperimentsUIStore((s) => s.clearSelectedRuns);
  const openModal = useExperimentsUIStore((s) => s.openModal);

  const isAllSelected = useExperimentsUIStore(
    useCallback(
      (s) => runs.length > 0 && s.selectedRunIds.size >= runs.length && runs.every((r) => s.selectedRunIds.has(r.id)),
      [runs],
    ),
  );
  const isSomeSelected = useExperimentsUIStore(
    useCallback(
      (s) => !isAllSelected && runs.some((r) => s.selectedRunIds.has(r.id)),
      [runs, isAllSelected],
    ),
  );

  const { updateRun, restoreRuns, cloneRun } =
    useRunMutationsCoordinator(spaceId);
  const { freezeRun, isFreezing } = useFreezeRunCoordinator(spaceId);
  const [freezeTarget, setFreezeTarget] = useState<ExperimentRunItem | null>(null);
  const [focusedRowIndex, setFocusedRowIndex] = useState(0);
  const lastClickedIndexRef = useRef<number | null>(null);
  const scrollParentRef = useRef<HTMLDivElement | null>(null);
  const isVirtualized = runs.length >= 60;

  const rowVirtualizer = useVirtualizer({
    count: isVirtualized ? runs.length : 0,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => 32,
    overscan: 12,
    enabled: isVirtualized,
  });

  const handleSort = useCallback(
    (col: RunOrderBy) => {
      setDisplayOptions((prev) => ({
        ...prev,
        orderBy: col,
        orderDirection:
          prev.orderBy === col
            ? prev.orderDirection === 'asc'
              ? 'desc'
              : 'asc'
            : getDefaultRunSortDirection(col),
      }));
    },
    [setDisplayOptions],
  );

  const handleSelectAll = useCallback(() => {
    if (isAllSelected) {
      clearSelectedRuns();
    } else {
      selectAllRuns(runs.map((r) => r.id));
    }
  }, [isAllSelected, clearSelectedRuns, selectAllRuns, runs]);

  const { effectiveFocusedIndex, handleRowKeyDown } = useRunGridNavigation({
    runs,
    focusedRowIndex,
    setFocusedRowIndex,
    isVirtualized,
    scrollToIndex: (idx) => rowVirtualizer.scrollToIndex(idx, { align: 'auto' }),
    scrollParentRef,
    lastClickedIndexRef,
    selectRangeRuns,
    setActiveRunId,
    toggleSelectRun,
    clearSelectedRuns,
  });

  const handleRowClick = useCallback(
    (run: ExperimentRunItem, index: number) => {
      setFocusedRowIndex(index);
      toggleActiveRun(run.id);
      lastClickedIndexRef.current = index;
    },
    [toggleActiveRun],
  );

  const handleToggleCheckbox = useCallback(
    (runId: string, e: React.MouseEvent | React.KeyboardEvent, index: number) => {
      if (e.shiftKey && lastClickedIndexRef.current !== null) {
        const start = Math.min(lastClickedIndexRef.current, index);
        const end = Math.max(lastClickedIndexRef.current, index);
        selectRangeRuns(runs.slice(start, end + 1).map((r) => r.id));
      } else {
        toggleSelectRun(runId);
      }
      lastClickedIndexRef.current = index;
    },
    [runs, selectRangeRuns, toggleSelectRun],
  );

  const handleInspect = useCallback(
    (runId: string) => {
      setActiveRunId(runId);
    },
    [setActiveRunId],
  );

  const handleToggleStar = useCallback(
    (run: ExperimentRunItem) => {
      updateRun({ runId: run.id, body: { isStarred: !run.isStarred } });
    },
    [updateRun],
  );

  const handleToggleBaseline = useCallback(
    (run: ExperimentRunItem) => {
      updateRun({ runId: run.id, body: { isBaseline: !run.isBaseline } });
    },
    [updateRun],
  );

  const handleToggleSota = useCallback(
    (run: ExperimentRunItem) => {
      updateRun({ runId: run.id, body: { isSota: !run.isSota } });
    },
    [updateRun],
  );

  const handleDeletePrompt = useCallback(
    (run: ExperimentRunItem) => {
      openModal('delete-run', { runIds: [run.id], label: run.name });
    },
    [openModal],
  );

  const handleBatchDeletePrompt = useCallback(
    (ids: string[]) => {
      openModal('delete-run', {
        runIds: ids,
        label: ids.length === 1 ? 'Selected run' : `${ids.length} experiment runs`,
      });
    },
    [openModal],
  );

  const effectiveColumns = useMemo(
    () =>
      activeView === 'all-runs' && selectedGroupId
        ? { ...displayOptions.columns, group: false }
        : displayOptions.columns,
    [activeView, selectedGroupId, displayOptions.columns],
  );

  const minWidth = useMemo(
    () => computeRunTableMinWidth(effectiveColumns, metricColumns.length),
    [effectiveColumns, metricColumns.length],
  );

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={10} variant="work-items" />;
  }

  if (isError) {
    return (
      <WorkspaceErrorState
        title="Unable to load experiment runs"
        description="A network or server error occurred while fetching experiment runs."
        error={error instanceof Error ? error : new Error('Failed to load runs')}
      />
    );
  }

  if (runs.length === 0) {
    return (
      <RunTableEmptyView
        spaceId={spaceId}
        activeView={activeView}
        isTrashView={isTrashView}
        deletedGroups={deletedGroups}
        canEdit={canEdit}
        hasActiveFilters={hasActiveFilters}
        emptyAction={emptyAction}
        totalRuns={totalRuns}
        pageIndex={pageIndex}
        pageSize={pageSize}
        onPageIndexChange={onPageIndexChange}
        onPageSizeChange={onPageSizeChange}
      />
    );
  }

  const virtualItems = isVirtualized ? rowVirtualizer.getVirtualItems() : [];
  const useVirtualRows = isVirtualized && virtualItems.length > 0;
  const paddingTop = useVirtualRows ? (virtualItems[0]?.start ?? 0) : 0;
  const paddingBottom = useVirtualRows
    ? Math.max(
        0,
        rowVirtualizer.getTotalSize() -
          (virtualItems[virtualItems.length - 1]?.end ?? 0),
      )
    : 0;
  const visibleRowEntries = useVirtualRows
    ? virtualItems.map((vi) => ({ run: runs[vi.index], idx: vi.index }))
    : runs.map((run, idx) => ({ run, idx }));
  const totalColSpan = computeRunTableTotalColSpan(
    effectiveColumns,
    metricColumns.length,
  );

  const totalCount = totalRuns ?? runs.length;

  return (
    <div className="flex flex-col h-full w-full overflow-hidden relative">
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {`${totalCount} ${totalCount === 1 ? 'experiment run' : 'experiment runs'} matching current view`}
      </div>
      {isTrashView && deletedGroups.length > 0 && (
        <div className="shrink-0">
          <TrashedGroupsBanner
            spaceId={spaceId}
            deletedGroups={deletedGroups}
            canEdit={canEdit}
          />
        </div>
      )}
      <div
        ref={scrollParentRef}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            clearSelectedRuns();
          }
        }}
        onClick={(e) => {
          if (
            e.target === e.currentTarget ||
            (e.target instanceof HTMLElement &&
              (e.target.tagName === 'TABLE' || e.target.tagName === 'TBODY'))
          ) {
            setActiveRunId(null);
            clearSelectedRuns();
          }
        }}
        className="flex-1 w-full overflow-auto scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden text-13 focus:outline-none pb-12"
      >
        <table
          role="grid"
          aria-label="Experiment runs"
          aria-rowcount={totalCount}
          style={{ minWidth: `${minWidth}px` }}
          className="w-full table-fixed text-left border-collapse"
        >
          <RunTableColGroup columns={effectiveColumns} metricColumns={metricColumns} />

          <RunTableHeader
            columns={effectiveColumns}
            metricColumns={metricColumns}
            hasSelection={hasSelection}
            isAllSelected={isAllSelected}
            isSomeSelected={isSomeSelected}
            onSelectAll={handleSelectAll}
            sortColumn={displayOptions.orderBy}
            sortDirection={displayOptions.orderDirection}
            onSort={handleSort}
          />

          <tbody>
            <VirtualSpacerRow height={paddingTop} colSpan={totalColSpan} />
            {visibleRowEntries.map(({ run, idx }) => (
              <RunTableRow
                key={run.id}
                run={run}
                index={idx}
                isLast={idx === runs.length - 1}
                isFocused={idx === effectiveFocusedIndex}
                columns={effectiveColumns}
                metricColumns={metricColumns}
                isTrash={isTrashView}
                canEdit={canEdit}
                onRowClick={handleRowClick}
                onRowFocus={setFocusedRowIndex}
                onRowKeyDown={handleRowKeyDown}
                onToggleCheckbox={handleToggleCheckbox}
                onInspect={handleInspect}
                onCloneRun={canEdit && !isTrashView ? (rid) => void cloneRun(rid) : undefined}
                onToggleStar={canEdit && !isTrashView ? handleToggleStar : undefined}
                onToggleBaseline={canEdit && !isTrashView ? handleToggleBaseline : undefined}
                onToggleSota={canEdit && !isTrashView ? handleToggleSota : undefined}
                onPackageCapsule={
                  canEdit && !isTrashView
                    ? (runId) => openModal('create-capsule', { runId })
                    : undefined
                }
                onFreezeRun={
                  canEdit && !isTrashView
                    ? (targetRun) => {
                        if (!targetRun.isFrozen) setFreezeTarget(targetRun);
                      }
                    : undefined
                }
                onExportLatex={
                  !isTrashView
                    ? (runId) => openModal('export-latex', { runIds: [runId] })
                    : undefined
                }
                onExportCsv={
                  !isTrashView ? (targetRun) => downloadRunsAsCsv([targetRun]) : undefined
                }
                onDelete={
                  canEdit && !isTrashView
                    ? (targetRun) => {
                        if (!targetRun.isFrozen) handleDeletePrompt(targetRun);
                      }
                    : undefined
                }
                onRestore={
                  canEdit && isTrashView ? (runId) => void restoreRuns([runId]) : undefined
                }
              />
            ))}
            <VirtualSpacerRow height={paddingBottom} colSpan={totalColSpan} />
          </tbody>
        </table>

        {onPageIndexChange && onPageSizeChange && (
          <RunPaginationBar
            totalRuns={totalRuns ?? runs.length}
            pageIndex={pageIndex}
            pageSize={pageSize}
            currentCount={runs.length}
            onPageIndexChange={onPageIndexChange}
            onPageSizeChange={onPageSizeChange}
          />
        )}
      </div>

      <RunBatchBar
        isTrash={isTrashView}
        canEdit={canEdit}
        onExportCsv={(ids) => downloadRunsAsCsv(selectRunsByIds(ids, runs, allKnownRuns))}
        onRestoreSelected={(ids) => void restoreRuns(ids)}
        onDeleteSelected={handleBatchDeletePrompt}
        onHardDeleteSelected={(ids) =>
          openModal('delete-run', {
            runIds: ids,
            label: ids.length === 1 ? 'Trashed run' : `${ids.length} trashed runs`,
            permanent: true,
          })
        }
      />

      <FreezeRunModal
        open={Boolean(freezeTarget)}
        onOpenChange={(next) => {
          if (!next && !isFreezing) setFreezeTarget(null);
        }}
        runName={freezeTarget?.name ?? ''}
        isLoading={isFreezing}
        onConfirm={async (reason) => {
          if (!freezeTarget) return;
          await freezeRun(freezeTarget.id, reason);
          setFreezeTarget(null);
        }}
      />
    </div>
  );
}
