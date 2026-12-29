'use client';

import React, { useMemo } from 'react';
import { Award, Flag, Lock, Star } from 'lucide-react';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useIsActiveRun, useIsRunSelected } from '../../core/store/ui.store';
import { formatMetricValue, toRunRowPresentation } from '../../core/view-models/run.vm';
import type { RunColumnKey } from '../../types/common.types';
import type { ExperimentRunItem } from '../../types/run.types';
import {
  RunContextMenu,
  RunRowActions,
  type RunActionHandlers,
} from './RunRowActions';
import { RunStatusGlyph } from './RunStatusGlyph';

import { Button } from '@/shared/components/ui/button';
interface RunTableRowProps extends RunActionHandlers {
  run: ExperimentRunItem;
  index: number;
  isLast: boolean;
  isFocused?: boolean;
  columns: Record<RunColumnKey, boolean>;
  metricColumns: string[];
  isTrash: boolean;
  canEdit: boolean;
  onRowClick: (run: ExperimentRunItem, index: number) => void;
  onRowFocus?: (index: number) => void;
  onRowKeyDown?: (
    e: React.KeyboardEvent<HTMLTableRowElement>,
    run: ExperimentRunItem,
    index: number,
  ) => void;
  onToggleCheckbox: (
    runId: string,
    e: React.MouseEvent | React.KeyboardEvent,
    index: number,
  ) => void;
}

export const RunTableRow = React.memo(function RunTableRow({
  run,
  index,
  isLast,
  isFocused = false,
  columns,
  metricColumns,
  isTrash,
  canEdit,
  onRowClick,
  onRowFocus,
  onRowKeyDown,
  onToggleCheckbox,
  onInspect,
  onCloneRun,
  onToggleStar,
  onToggleBaseline,
  onToggleSota,
  onPackageCapsule,
  onFreezeRun,
  onExportLatex,
  onExportCsv,
  onDelete,
  onRestore,
}: RunTableRowProps) {
  const isSelected = useIsRunSelected(run.id);
  const isActive = useIsActiveRun(run.id);

  const vm = useMemo(() => toRunRowPresentation(run), [run]);

  return (
    <RunContextMenu
      run={run}
      isTrash={isTrash}
      canEdit={canEdit}
      onInspect={onInspect}
      onCloneRun={onCloneRun}
      onToggleStar={onToggleStar}
      onToggleBaseline={onToggleBaseline}
      onToggleSota={onToggleSota}
      onPackageCapsule={onPackageCapsule}
      onFreezeRun={onFreezeRun}
      onExportLatex={onExportLatex}
      onExportCsv={onExportCsv}
      onDelete={onDelete}
      onRestore={onRestore}
    >
      <tr
        data-exp-row-index={index}
        tabIndex={isFocused ? 0 : -1}
        aria-rowindex={index + 1}
        aria-selected={isSelected}
        onFocus={() => onRowFocus?.(index)}
        onKeyDown={(e) => onRowKeyDown?.(e, run, index)}
        onClick={() => onRowClick(run, index)}
        className={cn(
          'cursor-pointer group text-13 h-8 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary',
          !isLast && 'border-b border-border/60',
          isSelected
            ? 'bg-primary/10 font-medium'
            : isActive
              ? 'bg-muted'
              : 'hover:bg-muted',
        )}
      >
        {/* Run Name + Hover Checkbox + Trailing Indicators */}
        <td className="pl-0.5 pr-3 h-8 py-0 align-middle min-w-0">
          <div className="flex items-center gap-0.5 min-w-0 h-full">
            <div
              role="checkbox"
              aria-checked={isSelected}
              aria-label={`Select ${vm.name}`}
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onToggleCheckbox(run.id, e, index);
              }}
              className="flex items-center justify-center shrink-0 cursor-pointer rounded-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
            >
              <Checkbox
                checked={isSelected}
                tabIndex={-1}
                aria-hidden="true"
                className={cn(
                  'size-3.5 rounded-[3px] border-border/90 bg-background data-[state=checked]:border-primary transition-opacity duration-150 pointer-events-none',
                  !isSelected &&
                    'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100',
                )}
              />
            </div>

            <span
              className={cn(
                'truncate text-14 text-foreground',
                vm.statusMeta.isCancelled && 'line-through text-muted-foreground',
              )}
            >
              {vm.name}
            </span>

            {(run.isStarred || run.isBaseline || run.isSota) && (
              <div className="flex items-center gap-1 shrink-0 ml-1">
                {run.isStarred && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon-xs"
                        type="button"
                        disabled={!canEdit || isTrash || Boolean(run.isFrozen)}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canEdit && !isTrash && !run.isFrozen) onToggleStar?.(run);
                        }}
                        aria-label={canEdit && !isTrash && !run.isFrozen ? 'Remove star' : 'Starred'}
                        className="relative inline-flex items-center justify-center size-5 rounded-sm text-warning hover:bg-background/80 cursor-pointer disabled:cursor-default disabled:hover:bg-transparent shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden p-0"
                      >
                        <Star className="size-3.5 fill-warning text-warning shrink-0" strokeWidth={1.5} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {canEdit && !isTrash && !run.isFrozen
                        ? 'Starred (click to unstar)'
                        : 'Starred'}
                    </TooltipContent>
                  </Tooltip>
                )}

                {run.isBaseline && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon-xs"
                        type="button"
                        disabled={!canEdit || isTrash || Boolean(run.isFrozen)}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canEdit && !isTrash && !run.isFrozen) onToggleBaseline?.(run);
                        }}
                        aria-label={canEdit && !isTrash && !run.isFrozen ? 'Unmark Baseline' : 'Baseline reference'}
                        className="relative inline-flex items-center justify-center size-5 rounded-sm text-muted-foreground hover:text-foreground hover:bg-background/80 cursor-pointer disabled:cursor-default disabled:hover:text-muted-foreground disabled:hover:bg-transparent shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden p-0"
                      >
                        <Flag className="size-3.5 shrink-0" strokeWidth={1.5} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Baseline reference</TooltipContent>
                  </Tooltip>
                )}

                {run.isSota && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon-xs"
                        type="button"
                        disabled={!canEdit || isTrash || Boolean(run.isFrozen)}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canEdit && !isTrash && !run.isFrozen) onToggleSota?.(run);
                        }}
                        aria-label={canEdit && !isTrash && !run.isFrozen ? 'Unmark SOTA' : 'SOTA benchmark'}
                        className="relative inline-flex items-center justify-center size-5 rounded-sm text-muted-foreground hover:text-foreground hover:bg-background/80 cursor-pointer disabled:cursor-default disabled:hover:text-muted-foreground disabled:hover:bg-transparent shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden p-0"
                      >
                        <Award className="size-3.5 shrink-0" strokeWidth={1.5} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>SOTA benchmark</TooltipContent>
                  </Tooltip>
                )}
              </div>
            )}

            {run.isFrozen && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    aria-label="Camera-ready frozen run"
                    className="inline-flex items-center justify-center size-4 text-muted-foreground shrink-0"
                  >
                    <Lock className="size-3 shrink-0" strokeWidth={1.5} />
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  Camera-ready frozen (immutable metrics & provenance)
                </TooltipContent>
              </Tooltip>
            )}

            {(run.worldSize && run.worldSize > 1) || run.distributedGroup ? (
              <span
                title={
                  run.distributedGroup
                    ? `DDP Group: ${run.distributedGroup} (Rank ${run.nodeRank ?? 0}/${run.worldSize ?? '?'})`
                    : `World size: ${run.worldSize}`
                }
                className="hidden lg:inline-flex items-center h-4 px-1.5 rounded-sm border border-border bg-muted/40 font-mono text-10 text-muted-foreground shrink-0"
              >
                {`DDP R${run.nodeRank ?? 0}/${run.worldSize ?? '?'}`}
              </span>
            ) : null}
          </div>
        </td>

        {/* Status */}
        {columns.status && (
          <td className="px-3 h-8 py-0 align-middle whitespace-nowrap overflow-hidden">
            <div className="inline-flex items-center gap-1.5">
              <RunStatusGlyph status={run.status} />
              {run.isStalled && (
                <span className="inline-flex h-4 items-center rounded-sm border border-warning/40 bg-warning/10 px-1 text-10 font-medium text-warning">
                  Stalled
                </span>
              )}
            </div>
          </td>
        )}

        {/* Group */}
        {columns.group && (
          <td
            className="px-3 h-8 py-0 align-middle truncate text-13 text-muted-foreground max-w-[180px]"
          >
            {vm.groupLabel}
          </td>
        )}

        {/* Dynamic Summary Metrics */}
        {columns.metrics &&
          metricColumns.map((metricKey) => (
            <td
              key={metricKey}
              className="px-3 h-8 py-0 align-middle text-right font-mono tabular-nums text-12 text-foreground"
            >
              {formatMetricValue(run.summaryMetrics?.[metricKey])}
            </td>
          ))}

        {/* Device */}
        {columns.device && (
          <td
            className="px-3 h-8 py-0 align-middle truncate text-12 text-foreground"
          >
            {vm.device}
          </td>
        )}

        {/* Git Ref */}
        {columns.git && (
          <td className="px-3 h-8 py-0 align-middle truncate text-12 text-foreground">
            {vm.gitRef || vm.gitCommitShort ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-11">
                {vm.gitRef && <span className="truncate max-w-[96px]">{vm.gitRef}</span>}
                {vm.gitCommitShort && (
                  <ArchivalTag value={vm.gitCommitShort} borderless={false} />
                )}
              </span>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </td>
        )}

        {/* Duration */}
        {columns.duration && (
          <td className="px-3 h-8 py-0 align-middle text-right font-mono tabular-nums text-12 text-muted-foreground">
            {vm.durationLabel}
          </td>
        )}

        {/* Started Date */}
        {columns.startedAt && (
          <td className="px-3 h-8 py-0 align-middle tabular-nums text-12 text-muted-foreground">
            {vm.startedDateLabel}
          </td>
        )}

        {/* Trailing Row Actions */}
        <td
          className="w-11 px-1.5 h-8 py-0 align-middle text-right shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <RunRowActions
            run={run}
            isTrash={isTrash}
            canEdit={canEdit}
            onInspect={onInspect}
            onCloneRun={onCloneRun}
            onToggleStar={onToggleStar}
            onToggleBaseline={onToggleBaseline}
            onToggleSota={onToggleSota}
            onPackageCapsule={onPackageCapsule}
            onFreezeRun={onFreezeRun}
            onExportLatex={onExportLatex}
            onExportCsv={onExportCsv}
            onDelete={onDelete}
            onRestore={onRestore}
          />
        </td>
      </tr>
    </RunContextMenu>
  );
});
