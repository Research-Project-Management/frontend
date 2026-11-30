'use client';

import React, { memo } from 'react';
import { cn } from '@/shared/lib/utils';
import { HEADER_HEIGHT } from '@/features/projects/project-id/work-items/utils/timeline';
import type {
  TimelineColumn,
  TimelineTier1Group,
  TimelineZoom,
} from '@/features/projects/project-id/work-items/types/item.types';

export interface TimelineGridHeaderProps {
  sidebarWidth: number;
  totalTimelineWidth: number;
  zoom: TimelineZoom;
  tier1Groups: TimelineTier1Group[];
  timelineColumns: TimelineColumn[];
  onSidebarResizePointerDown: (e: React.PointerEvent) => void;
}

export const TimelineGridHeader = memo(function TimelineGridHeader({
  sidebarWidth,
  totalTimelineWidth,
  zoom,
  tier1Groups,
  timelineColumns,
  onSidebarResizePointerDown,
}: TimelineGridHeaderProps) {
  return (
    <div
      className="sticky top-0 z-40 flex bg-background border-b border-border select-none shrink-0"
      style={{ height: `${HEADER_HEIGHT}px` }}
    >
      {/* Top-Left Sticky Corner */}
      <div
        style={{
          width: `${sidebarWidth}px`,
          minWidth: `${sidebarWidth}px`,
          left: 0,
        }}
        className="sticky left-0 z-50 flex items-end justify-between px-2.5 sm:px-3 pb-2 bg-background text-foreground text-xs font-medium shrink-0 border-r border-border"
      >
        <div className="flex items-center justify-between w-full gap-1">
          <span className="text-foreground font-medium text-xs truncate">
            Work items
          </span>
          <span className="hidden sm:inline shrink-0 text-right font-mono text-11 text-muted-foreground tabular-nums">
            Schedule
          </span>
        </div>

        <div
          className="absolute right-0 top-0 bottom-0 w-2.5 cursor-col-resize touch-none z-50 hover:bg-primary/20 transition-colors"
          onPointerDown={onSidebarResizePointerDown}
          aria-label="Drag to resize sidebar width"
        />
      </div>

      {/* Right Dual-Tier Timeline Columns Header */}
      <div
        className="flex flex-col shrink-0"
        style={{ width: `${totalTimelineWidth}px` }}
      >
        {/* Tier 1: Calendar Month / Quarter Spans with Sticky Labels */}
        <div className="flex h-[28px] border-b border-border text-xs text-foreground">
          {tier1Groups.map((group) => (
            <div
              key={group.id}
              style={{ width: `${group.width}px` }}
              className="shrink-0 px-2.5 flex items-center justify-between border-r border-border text-xs min-w-0"
            >
              <div
                style={{ left: `${sidebarWidth + 10}px` }}
                className="sticky flex items-center gap-1.5 min-w-0 max-w-full truncate pr-2"
              >
                <span className="font-mono text-xs font-medium text-foreground tabular-nums truncate">
                  {group.label}
                </span>
              </div>
              {group.subLabel && group.width >= 160 && (
                <span className="font-mono text-11 text-muted-foreground font-normal shrink-0 tabular-nums">
                  {group.subLabel}
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Tier 2: Day / Week / Month Granularity Columns */}
        <div className="flex h-[28px]">
          {timelineColumns.map((col, idx) => {
            if (zoom === 'week') {
              return (
                <div
                  key={col.id}
                  style={{ width: `${col.width}px` }}
                  title={col.weekLabel ? `${col.id} (${col.weekLabel})` : col.id}
                  className={cn(
                    'shrink-0 flex items-center justify-center border-r border-border text-xs font-normal transition-colors relative',
                    col.isWeekend && 'bg-muted/20',
                    col.isWeekStart && idx > 0 && 'border-l border-l-foreground/15'
                  )}
                >
                  {col.isCurrent ? (
                    <div className="flex items-center">
                      <span className="bg-primary text-primary-foreground font-mono font-medium text-xs rounded-md px-1 min-w-[20px] h-[18px] inline-flex items-center justify-center mr-1 tabular-nums">
                        {col.primaryLabel}
                      </span>
                      <span className="text-foreground font-mono font-semibold text-xs tabular-nums">
                        {col.secondaryLabel}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 text-foreground">
                      <span className="font-mono font-normal text-xs tabular-nums">
                        {col.primaryLabel}
                      </span>
                      <span className="text-muted-foreground font-mono text-11 font-normal tabular-nums">
                        {col.secondaryLabel}
                      </span>
                    </div>
                  )}
                </div>
              );
            }

            if (zoom === 'month') {
              return (
                <div
                  key={col.id}
                  style={{ width: `${col.width}px` }}
                  className="shrink-0 px-2 flex items-center justify-between border-r border-border text-xs transition-colors"
                >
                  <span
                    className={cn(
                      'text-xs font-mono tabular-nums',
                      col.isCurrent
                        ? 'text-foreground font-semibold'
                        : 'text-muted-foreground font-normal'
                    )}
                  >
                    {col.primaryLabel}
                  </span>
                  {col.isCurrent ? (
                    <span className="bg-primary text-primary-foreground font-mono font-medium text-11 px-1.5 py-0.5 rounded-md tabular-nums">
                      {col.secondaryLabel}
                    </span>
                  ) : (
                    <span className="text-foreground font-mono text-11 font-normal tabular-nums">
                      {col.secondaryLabel}
                    </span>
                  )}
                </div>
              );
            }

            return (
              <div
                key={col.id}
                style={{ width: `${col.width}px` }}
                className="shrink-0 px-2 flex items-center justify-center border-r border-border text-xs transition-colors"
              >
                {col.isCurrent ? (
                  <span className="bg-primary text-primary-foreground font-mono font-medium text-xs px-2 py-0.5 rounded-md tabular-nums">
                    {col.primaryLabel}
                  </span>
                ) : (
                  <span className="text-foreground font-mono text-xs font-normal tabular-nums">
                    {col.primaryLabel}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
