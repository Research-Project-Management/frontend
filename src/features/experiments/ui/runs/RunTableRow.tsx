'use client';

import React, { useMemo } from 'react';
import { Star } from 'lucide-react';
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

interface RunTableRowProps extends RunActionHandlers {
  run: ExperimentRunItem;
  index: number;
  isLast: boolean;
  columns: Record<RunColumnKey, boolean>;
  metricColumns: string[];
  isTrash: boolean;
  canEdit: boolean;
  onRowClick: (run: ExperimentRunItem, index: number) => void;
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
  columns,
  metricColumns,
  isTrash,
  canEdit,
  onRowClick,
  onToggleCheckbox,
  onInspect,
  onToggleStar,
  onToggleBaseline,
  onToggleSota,
  onPackageCapsule,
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
      onToggleStar={onToggleStar}
      onToggleBaseline={onToggleBaseline}
      onToggleSota={onToggleSota}
      onPackageCapsule={onPackageCapsule}
      onExportLatex={onExportLatex}
      onExportCsv={onExportCsv}
      onDelete={onDelete}
      onRestore={onRestore}
    >
      <tr
        aria-rowindex={index + 1}
        aria-selected={isSelected}
        onClick={() => onRowClick(run, index)}
        className={cn(
          'cursor-pointer group text-13 h-8',
          !isLast && 'border-b border-border/60',
          isSelected
            ? 'bg-primary/10 ring-1 ring-inset ring-primary/30 font-medium'
            : isActive
              ? 'bg-muted'
              : 'hover:bg-muted',
        )}
      >
        {/* Run Name + Hover Checkbox + Trailing Markers */}
        <td className="pl-2 pr-3 h-8 py-0 align-middle min-w-0">
          <div className="flex items-center gap-2 min-w-0 h-full">
            <div
              role="checkbox"
              aria-checked={isSelected}
              aria-label={`Select ${vm.name}`}
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onToggleCheckbox(run.id, e, index);
              }}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleCheckbox(run.id, e, index);
                }
              }}
              className="flex items-center justify-center shrink-0 cursor-pointer rounded-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
            >
              <Checkbox
                checked={isSelected}
                tabIndex={-1}
                aria-hidden="true"
                className={cn(
                  'size-3.5 border-border data-[state=checked]:border-primary transition-opacity duration-150 pointer-events-none',
                  !isSelected &&
                    'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100',
                )}
              />
            </div>

            <span
              title={vm.name}
              className={cn(
                'truncate text-13 text-foreground',
                vm.statusMeta.isCancelled && 'line-through text-muted-foreground',
              )}
            >
              {vm.name}
            </span>

            {(run.isStarred || run.isBaseline || run.isSota) && (
              <div className="flex items-center gap-1 shrink-0 ml-0.5">
                {run.isStarred && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canEdit && !isTrash) onToggleStar?.(run);
                        }}
                        aria-label="Remove star"
                        className="inline-flex items-center justify-center size-5 rounded-sm text-warning hover:bg-background/80 cursor-pointer shrink-0 outline-none"
                      >
                        <Star className="size-3.5 fill-warning text-warning shrink-0" strokeWidth={1.5} />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>Starred run</TooltipContent>
                  </Tooltip>
                )}

                {run.isBaseline && (
                  <span className="inline-flex items-center h-5 px-1.5 rounded-sm border border-border bg-muted/60 text-11 font-medium text-foreground">
                    Baseline
                  </span>
                )}

                {run.isSota && (
                  <span className="inline-flex items-center h-5 px-1.5 rounded-sm border border-primary/25 bg-primary/10 text-11 font-medium text-primary">
                    SOTA
                  </span>
                )}
              </div>
            )}
          </div>
        </td>

        {/* Status */}
        {columns.status && (
          <td className="px-3 h-8 py-0 align-middle whitespace-nowrap">
            <RunStatusGlyph status={run.status} />
          </td>
        )}

        {/* Group */}
        {columns.group && (
          <td
            title={vm.groupLabel}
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
          <td className="px-3 h-8 py-0 align-middle truncate font-mono text-12 text-foreground">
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
          <td className="px-3 h-8 py-0 align-middle font-mono tabular-nums text-12 text-muted-foreground">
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
            onToggleStar={onToggleStar}
            onToggleBaseline={onToggleBaseline}
            onToggleSota={onToggleSota}
            onPackageCapsule={onPackageCapsule}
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
