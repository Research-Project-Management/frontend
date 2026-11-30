'use client';

import React, { memo } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { StatusIcon } from '@/shared/components/icons';
import { cn } from '@/shared/lib/utils';
import {
  ItemHelpers,
  resolveColumnColor,
} from '@/features/projects/project-id/work-items/utils/item';
import {
  formatCompactSchedule,
  formatTimelineDisplayDate,
  GROUP_HEADER_HEIGHT,
  mapItemToBar,
  ROW_HEIGHT,
} from '@/features/projects/project-id/work-items/utils/timeline';
import { TimelineBar } from './TimelineBar';
import type { ActiveConnectionDrag } from './DependencyOverlay';
import {
  resolveItemStateColumn,
  type TimelineRowElement,
} from './timeline-rows.utils';
import type {
  Column,
  Item,
  TimelineBarData,
  TimelineColumn,
  TimelineZoom,
} from '@/features/projects/project-id/work-items/types/item.types';

export interface TimelineRowListProps {
  visibleRowElements: TimelineRowElement[];
  sidebarWidth: number;
  totalTimelineWidth: number;
  stateList: Column[];
  barDataMap: Map<string, TimelineBarData>;
  rightConnectorItemIds: Set<string>;
  timelineColumns: TimelineColumn[];
  zoom: TimelineZoom;
  activeDrag: ActiveConnectionDrag | null;
  highlightedItemId: string | null;
  showScheduledOnly: boolean;
  showCriticalPath: boolean;
  criticalPathItemIds: Set<string>;
  isReadOnly: boolean;
  onEditItem: (item: Item) => void;
  onUpdateItem?: (item: { id: string } & Partial<Item>) => void;
  onStartConnect: (
    sourceItemId: string,
    side: 'start' | 'end',
    startX: number,
    startY: number
  ) => void;
  onToggleExpandChildren: (parentId: string) => void;
  onToggleGroupCollapse: (groupKey: string) => void;
  onScrollToItemBar: (itemId: string) => void;
  onEmptyTrackClick: (e: React.MouseEvent<HTMLDivElement>, item: Item) => void;
}

export const TimelineRowList = memo(function TimelineRowList({
  visibleRowElements,
  sidebarWidth,
  totalTimelineWidth,
  stateList,
  barDataMap,
  rightConnectorItemIds,
  timelineColumns,
  zoom,
  activeDrag,
  highlightedItemId,
  showScheduledOnly,
  showCriticalPath,
  criticalPathItemIds,
  isReadOnly,
  onEditItem,
  onUpdateItem,
  onStartConnect,
  onToggleExpandChildren,
  onToggleGroupCollapse,
  onScrollToItemBar,
  onEmptyTrackClick,
}: TimelineRowListProps) {
  return (
    <div className="relative z-10 flex flex-col pb-2">
      {visibleRowElements.length === 0 ? (
        <div
          style={{ width: `${sidebarWidth}px`, left: 0 }}
          className="sticky left-0 z-30 px-4 py-8 text-xs text-muted-foreground bg-background"
        >
          {showScheduledOnly
            ? 'No scheduled work items yet. Turn off "Scheduled" filter or click any row cell to set dates.'
            : 'No work items match the current filters.'}
        </div>
      ) : (
        visibleRowElements.map((rowElement) => {
          if (rowElement.type === 'group') {
            return (
              <div
                key={`group-${rowElement.key}`}
                style={{ height: `${GROUP_HEADER_HEIGHT}px` }}
                className="flex items-center w-full"
              >
                <button
                  type="button"
                  onClick={() => onToggleGroupCollapse(rowElement.key)}
                  style={{
                    width: `${sidebarWidth}px`,
                    minWidth: `${sidebarWidth}px`,
                    left: 0,
                  }}
                  className="sticky left-0 z-30 h-full px-3 flex items-center justify-between bg-muted hover:bg-muted/90 transition-colors border-r border-b border-border cursor-pointer outline-none"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {rowElement.isCollapsed ? (
                      <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                    )}
                    {rowElement.icon}
                    <span className="text-xs font-medium text-foreground truncate">
                      {rowElement.title}
                    </span>
                    <span className="font-mono text-11 text-muted-foreground tabular-nums">
                      {rowElement.count}
                    </span>
                  </div>
                  {rowElement.scheduledCount > 0 && (
                    <span className="font-mono text-10 text-muted-foreground tabular-nums shrink-0">
                      {rowElement.scheduledCount} dated
                    </span>
                  )}
                </button>
                <div
                  style={{ width: `${totalTimelineWidth}px` }}
                  className="h-full shrink-0 bg-muted/25 border-b border-border/70"
                />
              </div>
            );
          }

          const { item, isSubItem, hasChildren, isChildrenExpanded, y } =
            rowElement;
          const stateCol = resolveItemStateColumn(item, stateList);
          const statusTitle =
            stateCol?.title || item.state?.name || 'Backlog';
          const statusGroup =
            stateCol?.group ||
            stateCol?.slug ||
            item.state?.group ||
            statusTitle ||
            'backlog';
          const statusColor = resolveColumnColor(
            stateCol,
            item.state?.color || '#6B7280'
          );

          const barData =
            barDataMap.get(item.id) ??
            mapItemToBar(item, timelineColumns, zoom);
          const isConnectTarget = activeDrag?.hoveredItemId === item.id;
          const isHighlighted = highlightedItemId === item.id;
          const identifier = ItemHelpers.resolveIdentifier(item, 'FLUX');
          const scheduleInfo = formatCompactSchedule(
            item.startDate,
            item.dueDate
          );
          const fullScheduleTooltip = barData.hasDates
            ? `Jump to bar (${formatTimelineDisplayDate(item.startDate || item.dueDate)} → ${formatTimelineDisplayDate(item.dueDate || item.startDate)} · ${barData.durationLabel})`
            : 'Unscheduled — click on timeline grid to set date';

          return (
            <div
              key={rowElement.rowKey}
              style={{ height: `${ROW_HEIGHT}px` }}
              className="flex items-center group/row w-full relative"
            >
              {/* Left Sticky Sidebar Cell — z-30 & 100% opaque bg prevents any bar/arrow bleed-through */}
              <div
                style={{
                  width: `${sidebarWidth}px`,
                  minWidth: `${sidebarWidth}px`,
                  left: 0,
                }}
                className={cn(
                  'sticky left-0 z-30 flex items-center justify-between px-3 h-full shrink-0 bg-background group-hover/row:bg-muted transition-colors cursor-pointer border-r border-b border-border/60 gap-2',
                  isConnectTarget && 'bg-muted',
                  isSubItem && 'pl-7'
                )}
                onClick={() => onEditItem(item)}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleExpandChildren(item.id);
                      }}
                      className="p-0.5 -ml-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer rounded-sm shrink-0"
                      aria-label={
                        isChildrenExpanded
                          ? 'Collapse sub-items'
                          : 'Expand sub-items'
                      }
                    >
                      {isChildrenExpanded ? (
                        <ChevronDown className="size-3 shrink-0" />
                      ) : (
                        <ChevronRight className="size-3 shrink-0" />
                      )}
                    </button>
                  ) : (
                    !isSubItem && <span className="w-3 shrink-0" />
                  )}

                  <StatusIcon
                    title={statusTitle}
                    group={statusGroup}
                    color={statusColor}
                    className="size-3.5 shrink-0"
                  />

                  <span className="hidden sm:inline font-mono text-11 text-muted-foreground font-normal shrink-0 tabular-nums">
                    {identifier}
                  </span>

                  <span
                    className={cn(
                      'truncate text-13 text-foreground',
                      hasChildren ? 'font-medium' : 'font-normal'
                    )}
                  >
                    {item.title}
                  </span>
                </div>

                {/* Aligned Compact Date Jump Trigger */}
                {barData.hasDates ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onScrollToItemBar(item.id);
                    }}
                    title={fullScheduleTooltip}
                    className="shrink-0 px-1.5 py-0.5 rounded font-mono text-11 text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer tabular-nums text-right outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {scheduleInfo.dateLabel}
                  </button>
                ) : (
                  <span
                    title={fullScheduleTooltip}
                    className="shrink-0 font-mono text-11 text-muted-foreground/35 select-none px-1.5 text-right"
                  >
                    —
                  </span>
                )}
              </div>

              {/* Right Gantt Row Track */}
              <div
                style={{ width: `${totalTimelineWidth}px` }}
                className={cn(
                  'relative h-full shrink-0 flex items-center border-b border-border/40 group-hover/row:bg-muted/25 transition-colors',
                  isConnectTarget && 'bg-muted/50 ring-1 ring-inset ring-border',
                  isHighlighted && 'bg-primary/5'
                )}
              >
                {barData.hasDates ? (
                  <TimelineBar
                    item={item}
                    barData={barData}
                    columns={timelineColumns}
                    zoom={zoom}
                    stateColumn={stateCol}
                    sidebarWidth={sidebarWidth}
                    rowY={y + ROW_HEIGHT / 2}
                    hasChildren={hasChildren}
                    hasRightConnectorLine={rightConnectorItemIds.has(item.id)}
                    onEditItem={onEditItem}
                    onUpdateItem={onUpdateItem}
                    onStartConnect={onStartConnect}
                    isConnecting={activeDrag?.sourceItemId === item.id}
                    isConnectTarget={isConnectTarget}
                    isReadOnly={isReadOnly}
                    isCritical={
                      showCriticalPath && criticalPathItemIds.has(item.id)
                    }
                    isHighlighted={isHighlighted}
                  />
                ) : (
                  <div
                    onClick={(e) => onEmptyTrackClick(e, item)}
                    title={
                      isReadOnly
                        ? undefined
                        : 'Click anywhere along this row to schedule a 1-day task on that date'
                    }
                    className={cn(
                      'absolute inset-0',
                      !isReadOnly &&
                        onUpdateItem &&
                        'cursor-pointer hover:bg-primary/5 transition-colors'
                    )}
                  />
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
});
