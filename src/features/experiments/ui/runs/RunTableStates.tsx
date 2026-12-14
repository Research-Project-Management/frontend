'use client';

import React from 'react';
import type { ExperimentsViewId, RunDisplayOptions } from '../../types/common.types';
import type { ExperimentItem } from '../../types/group.types';
import type { ExperimentRunItem } from '../../types/run.types';
import { RunPaginationBar } from './RunPaginationBar';
import { RunTableEmptyState } from './RunTableEmptyState';

export function selectRunsByIds(
  ids: readonly string[],
  runs: readonly ExperimentRunItem[],
  allKnownRuns?: readonly ExperimentRunItem[],
): ExperimentRunItem[] {
  const byId = new Map<string, ExperimentRunItem>();
  for (const r of allKnownRuns ?? []) byId.set(r.id, r);
  for (const r of runs) byId.set(r.id, r);
  return ids.map((id) => byId.get(id)).filter((item): item is ExperimentRunItem => Boolean(item));
}

export function RunTableColGroup({
  columns,
  metricColumns,
}: {
  columns: RunDisplayOptions['columns'];
  metricColumns: readonly string[];
}) {
  return (
    <colgroup>
      <col style={{ minWidth: '260px' }} />
      {columns.status && <col style={{ width: '144px' }} />}
      {columns.group && <col style={{ width: '140px' }} />}
      {columns.metrics && metricColumns.map((k) => <col key={k} style={{ width: '124px' }} />)}
      {columns.device && <col style={{ width: '140px' }} />}
      {columns.git && <col style={{ width: '156px' }} />}
      {columns.duration && <col style={{ width: '92px' }} />}
      {columns.startedAt && <col style={{ width: '108px' }} />}
      <col style={{ width: '44px' }} />
    </colgroup>
  );
}

export function VirtualSpacerRow({ height, colSpan }: { height: number; colSpan: number }) {
  if (height <= 0) return null;
  return (
    <tr aria-hidden="true">
      <td colSpan={colSpan} style={{ height: `${height}px`, padding: 0, border: 0 }} />
    </tr>
  );
}

export function computeRunTableMinWidth(
  columns: RunDisplayOptions['columns'],
  metricCount: number,
): number {
  let w = 280;
  if (columns.status) w += 144;
  if (columns.group) w += 140;
  if (columns.metrics) w += metricCount * 124;
  if (columns.device) w += 140;
  if (columns.git) w += 156;
  if (columns.duration) w += 92;
  if (columns.startedAt) w += 108;
  w += 44;
  return Math.max(640, w);
}

export function computeRunTableTotalColSpan(
  columns: RunDisplayOptions['columns'],
  metricCount: number,
): number {
  return (
    2 +
    (columns.status ? 1 : 0) +
    (columns.group ? 1 : 0) +
    (columns.metrics ? metricCount : 0) +
    (columns.device ? 1 : 0) +
    (columns.git ? 1 : 0) +
    (columns.duration ? 1 : 0) +
    (columns.startedAt ? 1 : 0)
  );
}

interface RunTableEmptyViewProps {
  spaceId: string | null;
  activeView: ExperimentsViewId;
  isTrashView: boolean;
  deletedGroups: ExperimentItem[];
  canEdit: boolean;
  hasActiveFilters: boolean;
  emptyAction?: React.ReactNode;
  totalRuns?: number;
  pageIndex: number;
  pageSize: number;
  onPageIndexChange?: (idx: number) => void;
  onPageSizeChange?: (size: number) => void;
}

/**
 * Renders the RunTable empty state, keeping a recovery pagination footer visible
 * when an out-of-range page leaves zero items on screen.
 */
export function RunTableEmptyView({
  spaceId,
  activeView,
  isTrashView,
  deletedGroups,
  canEdit,
  hasActiveFilters,
  emptyAction,
  totalRuns,
  pageIndex,
  pageSize,
  onPageIndexChange,
  onPageSizeChange,
}: RunTableEmptyViewProps) {
  const showRecoveryPagination =
    (totalRuns ?? 0) > 0 && pageIndex > 0 && onPageIndexChange && onPageSizeChange;

  if (!showRecoveryPagination) {
    return (
      <RunTableEmptyState
        spaceId={spaceId}
        activeView={activeView}
        isTrashView={isTrashView}
        deletedGroups={deletedGroups}
        canEdit={canEdit}
        hasActiveFilters={hasActiveFilters}
        emptyAction={emptyAction}
      />
    );
  }

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 overflow-hidden">
      <div className="flex-1 min-h-0 overflow-auto">
        <RunTableEmptyState
          spaceId={spaceId}
          activeView={activeView}
          isTrashView={isTrashView}
          deletedGroups={deletedGroups}
          canEdit={canEdit}
          hasActiveFilters={hasActiveFilters}
          emptyAction={emptyAction}
        />
      </div>
      <RunPaginationBar
        totalRuns={totalRuns ?? 0}
        pageIndex={pageIndex}
        pageSize={pageSize}
        currentCount={0}
        onPageIndexChange={onPageIndexChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
}
