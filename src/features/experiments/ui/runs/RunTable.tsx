'use client';

import React, { useCallback, useMemo, useRef } from 'react';
import { WorkspaceRowListSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { PlaneEmptyState } from '@/shared/components/ui/PlaneEmptyState';
import { PlaneErrorState } from '@/shared/components/ui/PlaneErrorState';
import {
  downloadRunsAsCsv,
  useRunMutationsCoordinator,
} from '../../core/coordinator/run.coordinator';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { getDefaultRunSortDirection } from '../../core/view-models/run.vm';
import type { RunOrderBy } from '../../types/common.types';
import type { ExperimentRunItem } from '../../types/run.types';
import { RunBatchBar } from './RunBatchBar';
import { RunTableHeader } from './RunTableHeader';
import { RunTableRow } from './RunTableRow';

interface RunTableProps {
  spaceId: string | null;
  runs: ExperimentRunItem[];
  totalRuns?: number;
  hasMoreRuns?: boolean;
  onLoadMore?: () => void;
  metricColumns: string[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isTrashView: boolean;
  canEdit: boolean;
  hasActiveFilters: boolean;
}

export function RunTable({
  spaceId,
  runs,
  totalRuns,
  hasMoreRuns = false,
  onLoadMore,
  metricColumns,
  isLoading,
  isError,
  error,
  isTrashView,
  canEdit,
  hasActiveFilters,
}: RunTableProps) {
  const activeView = useExperimentsUIStore((s) => s.activeView);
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

  const { updateRun, restoreRuns } = useRunMutationsCoordinator(spaceId);
  const lastClickedIndexRef = useRef<number | null>(null);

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

  const handleRowClick = useCallback(
    (run: ExperimentRunItem, index: number) => {
      const nowActive = toggleActiveRun(run.id);
      lastClickedIndexRef.current = nowActive ? index : null;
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

  const minWidth = useMemo(() => {
    const c = displayOptions.columns;
    let w = 260;
    if (c.status) w += 120;
    if (c.group) w += 110;
    if (c.metrics) w += metricColumns.length * 104;
    if (c.device) w += 130;
    if (c.git) w += 150;
    if (c.duration) w += 96;
    if (c.startedAt) w += 120;
    w += 44;
    return Math.max(640, w);
  }, [displayOptions.columns, metricColumns.length]);

  if (isLoading) {
    return <WorkspaceRowListSkeleton rows={10} variant="work-items" />;
  }

  if (isError) {
    return (
      <PlaneErrorState
        title="Unable to load experiment runs"
        description="A network or server error occurred while fetching experiment runs."
        error={error instanceof Error ? error : new Error('Failed to load runs')}
      />
    );
  }

  if (runs.length === 0) {
    if (hasActiveFilters) {
      return (
        <PlaneEmptyState
          variant="search"
          title="No matching experiment runs"
          description="No runs match your current search or filter criteria."
        />
      );
    }

    if (isTrashView) {
      return (
        <PlaneEmptyState
          variant="archive"
          title="Trash is empty"
          description="Deleted experiment runs appear here before permanent removal."
        />
      );
    }

    if (activeView === 'starred') {
      return (
        <PlaneEmptyState
          variant="experiments"
          title="No starred runs"
          description="Star key runs to keep important milestones within quick reach."
        />
      );
    }

    if (activeView === 'benchmarks') {
      return (
        <PlaneEmptyState
          variant="experiments"
          title="No benchmark runs"
          description="Mark reference runs as Baseline or SOTA to anchor metric comparisons."
        />
      );
    }

    return (
      <PlaneEmptyState
        variant="experiments"
        title="No experiment runs recorded"
        description="Use New in the top toolbar to log a run manually or stream metrics from Python."
      />
    );
  }

  return (
    <div className="flex flex-col h-full w-full overflow-hidden relative">
      <div
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            clearSelectedRuns();
          }
        }}
        onClick={(e) => {
          if (
            e.target === e.currentTarget ||
            (e.target as HTMLElement).tagName === 'TABLE' ||
            (e.target as HTMLElement).tagName === 'TBODY'
          ) {
            setActiveRunId(null);
            clearSelectedRuns();
          }
        }}
        className="flex-1 w-full overflow-auto scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden text-13 focus:outline-none pb-12"
      >
        <table
          style={{ minWidth: `${minWidth}px` }}
          className="w-full table-fixed text-left border-collapse"
        >
          <colgroup>
            <col style={{ minWidth: '240px' }} />
            {displayOptions.columns.status && <col style={{ width: '124px' }} />}
            {displayOptions.columns.group && <col style={{ width: '112px' }} />}
            {displayOptions.columns.metrics &&
              metricColumns.map((k) => <col key={k} style={{ width: '104px' }} />)}
            {displayOptions.columns.device && <col style={{ width: '136px' }} />}
            {displayOptions.columns.git && <col style={{ width: '156px' }} />}
            {displayOptions.columns.duration && <col style={{ width: '96px' }} />}
            {displayOptions.columns.startedAt && <col style={{ width: '120px' }} />}
            <col style={{ width: '44px' }} />
          </colgroup>

          <RunTableHeader
            columns={displayOptions.columns}
            metricColumns={metricColumns}
            isAllSelected={isAllSelected}
            onSelectAll={handleSelectAll}
            sortColumn={displayOptions.orderBy}
            sortDirection={displayOptions.orderDirection}
            onSort={handleSort}
          />

          <tbody>
            {runs.map((run, idx) => (
              <RunTableRow
                key={run.id}
                run={run}
                index={idx}
                isLast={idx === runs.length - 1}
                columns={displayOptions.columns}
                metricColumns={metricColumns}
                isTrash={isTrashView}
                canEdit={canEdit}
                onRowClick={handleRowClick}
                onToggleCheckbox={handleToggleCheckbox}
                onInspect={handleInspect}
                onToggleStar={canEdit && !isTrashView ? handleToggleStar : undefined}
                onToggleBaseline={canEdit && !isTrashView ? handleToggleBaseline : undefined}
                onToggleSota={canEdit && !isTrashView ? handleToggleSota : undefined}
                onPackageCapsule={
                  canEdit && !isTrashView
                    ? (runId) => openModal('create-capsule', { runId })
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
                onDelete={canEdit && !isTrashView ? handleDeletePrompt : undefined}
                onRestore={
                  canEdit && isTrashView ? (runId) => void restoreRuns([runId]) : undefined
                }
              />
            ))}
          </tbody>
        </table>

        {hasMoreRuns && onLoadMore && (
          <div className="flex items-center justify-between border-t border-border px-4 py-2 text-12 text-muted-foreground">
            <span className="font-mono tabular-nums">
              Showing {runs.length} of {totalRuns ?? runs.length} runs
            </span>
            <button
              type="button"
              onClick={onLoadMore}
              className="h-7 rounded-md border border-border bg-background px-2.5 text-12 font-medium text-foreground hover:bg-muted cursor-pointer"
            >
              Load more runs
            </button>
          </div>
        )}
      </div>

      <RunBatchBar
        isTrash={isTrashView}
        canEdit={canEdit}
        onExportCsv={(ids) => {
          const selected = new Set(ids);
          downloadRunsAsCsv(runs.filter((r) => selected.has(r.id)));
        }}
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
    </div>
  );
}
