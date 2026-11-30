'use client';

import React, { memo, useRef, useState } from 'react';
import { StatusIcon } from '@/shared/components/icons';
import { cn } from '@/shared/lib/utils';
import {
  ItemHelpers,
  resolveColumnColor,
} from '@/features/projects/project-id/work-items/utils/item';
import {
  BAR_HEIGHT,
  BAR_TOP,
  calculateDuration,
  formatTimelineDisplayDate,
  formatToDateStr,
  getDateAtPixelX,
} from '@/features/projects/project-id/work-items/utils/timeline';
import type {
  Column,
  Item,
  TimelineBarData,
  TimelineColumn,
  TimelineZoom,
} from '@/features/projects/project-id/work-items/types/item.types';

export interface TimelineBarProps {
  item: Item;
  barData: TimelineBarData;
  columns: TimelineColumn[];
  zoom: TimelineZoom;
  stateColumn?: Column;
  sidebarWidth: number;
  rowY: number;
  hasChildren?: boolean;
  hasRightConnectorLine?: boolean;
  onEditItem: (item: Item) => void;
  onUpdateItem?: (item: { id: string } & Partial<Item>) => void;
  onStartConnect?: (
    itemId: string,
    side: 'start' | 'end',
    startX: number,
    startY: number
  ) => void;
  isConnecting?: boolean;
  isConnectTarget?: boolean;
  isReadOnly?: boolean;
  isCritical?: boolean;
  isHighlighted?: boolean;
}

export const TimelineBar = memo(function TimelineBar({
  item,
  barData,
  columns,
  zoom,
  stateColumn,
  sidebarWidth,
  rowY,
  hasChildren = false,
  hasRightConnectorLine = false,
  onEditItem,
  onUpdateItem,
  onStartConnect,
  isConnecting = false,
  isConnectTarget = false,
  isReadOnly = false,
  isCritical = false,
  isHighlighted = false,
}: TimelineBarProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [dragging, setDragging] = useState<'move' | 'start' | 'end' | null>(null);
  const [dragOffsetPx, setDragOffsetPx] = useState<number>(0);
  const startXRef = useRef<number>(0);
  const didDragRef = useRef<boolean>(false);

  const minVisualWidth = zoom === 'week' ? 24 : zoom === 'month' ? 12 : 8;

  const handlePointerDown = (
    event: React.PointerEvent,
    mode: 'move' | 'start' | 'end'
  ) => {
    if (isReadOnly || !onUpdateItem) return;
    event.stopPropagation();
    event.preventDefault();

    didDragRef.current = false;
    setDragging(mode);
    startXRef.current = event.clientX;
    setDragOffsetPx(0);

    const anchorPx =
      mode === 'end' ? barData.pixelLeft + barData.pixelWidth : barData.pixelLeft;

    const onPointerMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startXRef.current;
      if (Math.abs(deltaX) >= 4) {
        didDragRef.current = true;
      }
      setDragOffsetPx(deltaX);
    };

    const onPointerUp = (upEvent: PointerEvent) => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      const deltaX = upEvent.clientX - startXRef.current;
      setDragging(null);
      setDragOffsetPx(0);

      if (Math.abs(deltaX) < 4) return;

      const anchorDate = getDateAtPixelX(anchorPx, columns);
      const targetDate = getDateAtPixelX(anchorPx + deltaX, columns);
      const deltaDays = Math.round(
        (targetDate.getTime() - anchorDate.getTime()) / 86400000
      );
      if (deltaDays === 0) return;

      const currentStart = barData.effectiveStart || new Date();
      const currentDue = barData.effectiveDue || new Date();

      let newStart = new Date(currentStart.getTime());
      let newDue = new Date(currentDue.getTime());

      if (mode === 'move') {
        newStart.setDate(newStart.getDate() + deltaDays);
        newDue.setDate(newDue.getDate() + deltaDays);
      } else if (mode === 'start') {
        newStart.setDate(newStart.getDate() + deltaDays);
        if (newStart > newDue) newStart = new Date(newDue.getTime());
      } else if (mode === 'end') {
        newDue.setDate(newDue.getDate() + deltaDays);
        if (newDue < newStart) newDue = new Date(newStart.getTime());
      }

      onUpdateItem({
        id: item.id,
        startDate: formatToDateStr(newStart),
        dueDate: formatToDateStr(newDue),
      });
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  let visualLeft = barData.pixelLeft;
  let visualWidth = barData.pixelWidth;

  if (dragging === 'move') {
    visualLeft = Math.max(0, barData.pixelLeft + dragOffsetPx);
  } else if (dragging === 'start') {
    const rawLeft = barData.pixelLeft + dragOffsetPx;
    const maxLeft = barData.pixelLeft + barData.pixelWidth - minVisualWidth;
    visualLeft = Math.min(maxLeft, Math.max(0, rawLeft));
    visualWidth = barData.pixelLeft + barData.pixelWidth - visualLeft;
  } else if (dragging === 'end') {
    visualWidth = Math.max(minVisualWidth, barData.pixelWidth + dragOffsetPx);
  }

  const accentColor = resolveColumnColor(
    stateColumn,
    item.state?.color || '#6B7280'
  );
  const identifier = ItemHelpers.resolveIdentifier(item, 'FLUX');
  const showTitleInside = visualWidth >= 128;
  const showIconInside = visualWidth >= 24;

  const startFormatted = formatTimelineDisplayDate(item.startDate);
  const dueFormatted = formatTimelineDisplayDate(item.dueDate);
  const dateRangeStr =
    startFormatted && dueFormatted
      ? startFormatted === dueFormatted
        ? startFormatted
        : `${startFormatted} → ${dueFormatted}`
      : startFormatted
        ? `Starts ${startFormatted}`
        : dueFormatted
          ? `Due ${dueFormatted}`
          : 'No dates set';
  const statusStr = stateColumn?.title || item.state?.name || 'Backlog';
  const statusGroup =
    stateColumn?.group ||
    stateColumn?.slug ||
    item.state?.group ||
    statusStr ||
    'backlog';
  const duration = calculateDuration(item.startDate, item.dueDate);
  const durationStr = duration.label ? ` (${duration.label})` : '';
  const barTooltip = `${identifier ? `[${identifier}] ` : ''}${item.title}\nSchedule: ${dateRangeStr}${durationStr}\nStatus: ${statusStr}`;

  // Subtle tinted surface per DESIGN.md (5% Saturation Ceiling Rule & Asymmetric Border Ban)
  const fillPercent = hasChildren ? 20 : 13;
  const borderPercent = hasChildren ? 55 : 42;
  const pillStyle: React.CSSProperties = {
    width: `${visualWidth}px`,
    height: `${BAR_HEIGHT}px`,
    backgroundColor: `color-mix(in srgb, ${accentColor} ${fillPercent}%, var(--background))`,
    borderColor: isCritical
      ? 'var(--destructive)'
      : `color-mix(in srgb, ${accentColor} ${borderPercent}%, var(--border))`,
  };

  return (
    <div
      style={{
        left: `${visualLeft}px`,
        top: `${BAR_TOP}px`,
        height: `${BAR_HEIGHT}px`,
      }}
      className="absolute z-10 flex items-center select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Tinted Surface Gantt Pill */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Timeline item: ${item.title}`}
        onKeyDown={(e) => {
          if (!dragging && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onEditItem(item);
          }
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (didDragRef.current) {
            didDragRef.current = false;
            return;
          }
          if (!dragging) {
            onEditItem(item);
          }
        }}
        style={pillStyle}
        className={cn(
          'relative rounded-[5px] border flex items-center px-1 text-foreground transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring',
          hasChildren && 'pl-1.5',
          dragging
            ? 'opacity-90 ring-1 ring-foreground cursor-grabbing'
            : 'cursor-pointer hover:brightness-97 dark:hover:brightness-110',
          isConnectTarget && 'ring-2 ring-primary',
          isConnecting && 'ring-1 ring-foreground opacity-80',
          isCritical && 'ring-1 ring-destructive/50',
          isHighlighted && 'ring-2 ring-primary ring-offset-1 ring-offset-background'
        )}
        title={barTooltip}
      >
        {/* Inner 3px accent strip for parent summary bars (avoids asymmetric CSS border) */}
        {hasChildren && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-[4px] pointer-events-none"
            style={{ backgroundColor: isCritical ? 'var(--destructive)' : accentColor }}
          />
        )}
        {/* Left connector handle */}
        {!isReadOnly && onStartConnect && (
          <div
            role="button"
            tabIndex={-1}
            title="Drag to create dependency"
            onPointerDown={(event) => {
              event.stopPropagation();
              event.preventDefault();
              onStartConnect(item.id, 'start', visualLeft, rowY);
            }}
            className={cn(
              'absolute -left-2 top-1/2 -translate-y-1/2 size-3 rounded-full bg-foreground ring-2 ring-background cursor-crosshair z-25 transition-transform hover:scale-125 flex items-center justify-center',
              isHovered || isConnecting ? 'opacity-100' : 'opacity-0 pointer-events-none'
            )}
          >
            <div className="size-1 rounded-full bg-background" />
          </div>
        )}

        {/* Left resize handle */}
        {!isReadOnly && onUpdateItem && visualWidth >= 28 && (
          <div
            onPointerDown={(event) => handlePointerDown(event, 'start')}
            className={cn(
              'absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-l-[4px] hover:bg-foreground/10 flex items-center justify-center transition-opacity z-20',
              isHovered || dragging === 'start' ? 'opacity-100' : 'opacity-0'
            )}
          >
            <div className="w-0.5 h-2.5 rounded-full bg-foreground/45" />
          </div>
        )}

        {/* Pill Body (overflow-clip preserves CSS sticky inside wide bars!) */}
        <div
          className={cn(
            'flex items-center min-w-0 flex-1 h-full overflow-x-clip',
            showTitleInside ? 'justify-start px-0.5' : 'justify-center'
          )}
          onPointerDown={(event) => handlePointerDown(event, 'move')}
        >
          {showTitleInside ? (
            <div
              style={{ left: `${sidebarWidth + 8}px` }}
              className="sticky flex items-center gap-1.5 min-w-0 max-w-full pr-1"
            >
              <StatusIcon
                title={statusStr}
                group={statusGroup}
                color={accentColor}
                className="size-3 shrink-0"
              />
              <span
                className={cn(
                  'text-11 truncate leading-none text-foreground',
                  hasChildren ? 'font-medium' : 'font-normal'
                )}
              >
                {item.title}
              </span>
              {isCritical && (
                <span className="ml-auto px-1 py-0.2 rounded text-9 font-medium bg-destructive text-destructive-foreground shrink-0">
                  CP
                </span>
              )}
            </div>
          ) : (
            showIconInside && (
              <StatusIcon
                title={statusStr}
                group={statusGroup}
                color={accentColor}
                className="size-3 shrink-0"
              />
            )
          )}
        </div>

        {/* Right resize handle */}
        {!isReadOnly && onUpdateItem && (
          <div
            onPointerDown={(event) => handlePointerDown(event, 'end')}
            className={cn(
              'absolute right-0 top-0 bottom-0 cursor-ew-resize rounded-r-[4px] hover:bg-foreground/10 flex items-center justify-center transition-opacity z-20',
              visualWidth >= 28 ? 'w-2' : 'w-1.5',
              isHovered || dragging === 'end' ? 'opacity-100' : 'opacity-0'
            )}
          >
            {visualWidth >= 20 && (
              <div className="w-0.5 h-2.5 rounded-full bg-foreground/45" />
            )}
          </div>
        )}

        {/* Right connector handle */}
        {!isReadOnly && onStartConnect && (
          <div
            role="button"
            tabIndex={-1}
            title="Drag to create dependency"
            onPointerDown={(event) => {
              event.stopPropagation();
              event.preventDefault();
              onStartConnect(item.id, 'end', visualLeft + visualWidth, rowY);
            }}
            className={cn(
              'absolute -right-2 top-1/2 -translate-y-1/2 size-3 rounded-full bg-foreground ring-2 ring-background cursor-crosshair z-25 transition-transform hover:scale-125 flex items-center justify-center',
              isHovered || isConnecting ? 'opacity-100' : 'opacity-0 pointer-events-none'
            )}
          >
            <div className="size-1 rounded-full bg-background" />
          </div>
        )}
      </div>

      {/* Clean External Title for Compact Bars (no duplicate identifier, offset past outgoing elbow) */}
      {!showTitleInside && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            if (!dragging) onEditItem(item);
          }}
          className={cn(
            'flex items-center gap-1 whitespace-nowrap cursor-pointer bg-background/90 px-1 rounded-xs',
            hasRightConnectorLine ? 'ml-4' : 'ml-2'
          )}
        >
          <span className="text-xs font-normal text-muted-foreground group-hover/row:text-foreground max-w-[220px] truncate transition-colors">
            {item.title}
          </span>
          {isCritical && (
            <span className="px-1 py-0.2 rounded text-9 font-medium bg-destructive text-destructive-foreground shrink-0">
              CP
            </span>
          )}
        </div>
      )}
    </div>
  );
});
