'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  type AutoScrollOptions,
} from '@dnd-kit/core';
import { cn } from '@/shared/lib/utils';
import { useKanban } from '@/features/projects/project-id/work-items/hooks/use-view';
import { encodeSwimlaneColumnId } from '@/features/projects/project-id/work-items/utils/kanban-dnd.engine';
import {
  EMPTY_ARRAY,
  GROUP_DEFAULT_COLORS,
  ItemHelpers,
  resolveColumnId,
} from '@/features/projects/project-id/work-items/utils/item';
import type {
  BoardViewProps,
  CardProps,
  ColumnProps,
  ItemCardLabel,
  SwimlaneDef,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  CollapseColumnIcon,
  ExpandColumnIcon,
  ModuleGridIcon,
  buildBoardSwimlanes,
  useScrollActivityAttribute,
} from './board/board.helpers';
import { Card, CardUI } from './board/BoardCard';
import { Column } from './board/BoardColumn';

export type { ItemCardLabel, CardProps, ColumnProps, BoardViewProps, SwimlaneDef };
export { ModuleGridIcon, CollapseColumnIcon, ExpandColumnIcon, CardUI, Card, Column };

const DND_MEASURING_CONFIG = {
  droppable: {
    strategy: MeasuringStrategy.BeforeDragging,
  },
};

const DND_AUTO_SCROLL_CONFIG: AutoScrollOptions = {
  threshold: { x: 0.15, y: 0.15 },
  acceleration: 10,
};

const VALID_SWIMLANE_OPTIONS = ['priority', 'assignee', 'labels', 'createdBy'] as const;

export const BoardView = React.memo(function BoardView({
  items: propItems = EMPTY_ARRAY,
  itemsByColumnId: propItemsByColumnId,
  columns,
  projectStates,
  displayOptions,
  labelMap,
  currentUserId,
  currentUserAvatar,
  members = EMPTY_ARRAY,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onDuplicateItem,
  onMoveItem,
  onReorderItem,
  onUpdateItem,
  isReadOnly = false,
  selectedIds = EMPTY_ARRAY,
  onToggleSelect,
}: BoardViewProps) {
  const items = useMemo(() => {
    const showChildren = displayOptions?.showChildWorkItems ?? false;
    return showChildren ? propItems : propItems.filter((it) => !ItemHelpers.isChildItem(it));
  }, [propItems, displayOptions?.showChildWorkItems]);
  const itemsByColumnId = propItemsByColumnId;
  const subGroupBy = displayOptions?.subGroupBy || 'none';
  const isSwimlanesActive = Boolean(
    subGroupBy &&
      subGroupBy !== 'none' &&
      VALID_SWIMLANE_OPTIONS.includes(subGroupBy as (typeof VALID_SWIMLANE_OPTIONS)[number]) &&
      subGroupBy !== displayOptions?.groupBy,
  );

  const [collapsedLanes, setCollapsedLanes] = useState<Record<string, boolean>>({});
  const toggleLaneCollapse = (laneId: string) => {
    setCollapsedLanes((prev) => ({ ...prev, [laneId]: !prev[laneId] }));
  };

  const swimlanes = useMemo(
    () =>
      buildBoardSwimlanes({
        isSwimlanesActive,
        subGroupBy,
        members,
        columns,
        projectStates,
        items,
        labelMap,
        displayOptions,
      }),
    [isSwimlanesActive, subGroupBy, members, columns, projectStates, items, labelMap, displayOptions],
  );

  const { state: kanbanState, actions: kanbanActions } = useKanban({
    items,
    columns,
    itemsByColumnId,
    groupBy: displayOptions?.groupBy,
    onMoveItem,
    onReorderItem,
    isReadOnly,
    subGroupBy,
  });

  const { itemsByColumn, activeItem, activeCardWidth, dropIndicator, sensors, collisionDetection } =
    kanbanState;
  const { dragStart, dragOver, dragEnd, dragCancel } = kanbanActions;

  const visibleColumns = useMemo(() => {
    if (displayOptions?.showEmptyGroups === false) {
      const nonEmpty = columns.filter((col) => {
        const colId = resolveColumnId(col);
        const colCards =
          (itemsByColumnId ? itemsByColumnId.get(colId) : itemsByColumn.get(colId)) || [];
        return colCards.length > 0;
      });
      return nonEmpty.length > 0 ? nonEmpty : columns;
    }
    return columns;
  }, [columns, itemsByColumn, itemsByColumnId, displayOptions?.showEmptyGroups]);

  const handleBoardScroll = useScrollActivityAttribute();
  const handleSwimlaneScroll = useScrollActivityAttribute();

  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  const sharedColumnProps = {
    columns,
    projectStates: projectStates || columns,
    displayOptions,
    labelMap,
    currentUserId,
    currentUserAvatar,
    members,
    onAddItem,
    onEditItem,
    onDeleteItem,
    onDuplicateItem,
    onMoveItem,
    onUpdateItem,
    isReadOnly,
    selectedIds,
    onToggleSelect,
  };

  return (
    <div
      onScroll={handleBoardScroll}
      className={cn(
        'flex-1 h-full min-h-0 overflow-x-auto px-2 pt-2 pb-1.5 sm:px-2.5 sm:pt-2.5 sm:pb-1.5 min-w-0 bg-background kanban-scrollbar kanban-board-scroll select-none',
        isSwimlanesActive ? 'overflow-y-auto' : 'overflow-y-hidden',
      )}
    >
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        measuring={DND_MEASURING_CONFIG}
        autoScroll={DND_AUTO_SCROLL_CONFIG}
        onDragStart={dragStart}
        onDragOver={dragOver}
        onDragEnd={dragEnd}
        onDragCancel={dragCancel}
      >
        {isSwimlanesActive && swimlanes.length > 0 ? (
          <div className="space-y-3 pb-3 min-w-max">
            {swimlanes.map((lane) => {
              const isCollapsed = Boolean(collapsedLanes[lane.id]);
              return (
                <div
                  key={lane.id}
                  className="rounded-md border border-border bg-card/40 overflow-hidden shadow-none"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={!isCollapsed}
                    aria-label={`Toggle ${lane.title} swimlane`}
                    onClick={() => toggleLaneCollapse(lane.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleLaneCollapse(lane.id);
                      }
                    }}
                    className="flex items-center justify-between px-3.5 py-2 bg-muted/60 hover:bg-muted cursor-pointer select-none transition-colors border-b border-border"
                  >
                    <div className="flex items-center gap-2">
                      <ChevronDown
                        className={cn(
                          'size-4 text-foreground transition-transform duration-150',
                          isCollapsed && '-rotate-90',
                        )}
                      />
                      {lane.icon ? (
                        lane.icon
                      ) : (
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: lane.color || GROUP_DEFAULT_COLORS.unknown }}
                        />
                      )}
                      <span className="text-xs font-semibold text-foreground">{lane.title}</span>
                      <span className="font-mono text-10 font-medium text-foreground bg-muted px-1.5 py-0.2 rounded-md tabular-nums">
                        {lane.count}
                      </span>
                      {lane.count > 0 && lane.completedCount > 0 && (
                        <span className="text-10 text-foreground font-medium flex items-center gap-1">
                          <span>•</span>
                          <span>{Math.round((lane.completedCount / lane.count) * 100)}% done</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div
                      onScroll={handleSwimlaneScroll}
                      className="flex items-stretch gap-3 p-2.5 overflow-x-auto min-w-max pb-2 kanban-scrollbar kanban-swimlane-scroll"
                    >
                      {visibleColumns.map((col) => {
                        const colId = resolveColumnId(col);
                        const columnCards = lane.itemsByColumn.get(colId) || EMPTY_ARRAY;
                        const isDropTarget =
                          dropIndicator?.columnId === colId && dropIndicator?.laneId === lane.id;
                        return (
                          <Column
                            key={encodeSwimlaneColumnId(lane.id, colId)}
                            {...sharedColumnProps}
                            column={col}
                            cards={columnCards}
                            droppableId={encodeSwimlaneColumnId(lane.id, colId)}
                            laneId={lane.id}
                            subGroupBy={subGroupBy}
                            isDropTarget={isDropTarget}
                            activeDropIndicator={isDropTarget ? dropIndicator : null}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex h-full min-h-0 items-stretch gap-3 min-w-max">
            {visibleColumns.map((col) => {
              const colId = resolveColumnId(col);
              const columnCards =
                (itemsByColumnId ? itemsByColumnId.get(colId) : itemsByColumn.get(colId)) ||
                EMPTY_ARRAY;
              const isDropTarget = dropIndicator?.columnId === colId && !dropIndicator?.laneId;
              return (
                <Column
                  key={colId}
                  {...sharedColumnProps}
                  column={col}
                  cards={columnCards}
                  isDropTarget={isDropTarget}
                  activeDropIndicator={isDropTarget ? dropIndicator : null}
                />
              );
            })}
          </div>
        )}

        {isMounted &&
          createPortal(
            <DragOverlay dropAnimation={null}>
              {activeItem ? (
                <div
                  style={activeCardWidth ? { width: `${activeCardWidth}px` } : undefined}
                  className={cn(
                    'cursor-grabbing shadow-overlay ring-1 ring-primary/30 rounded-md bg-card border border-border px-3 py-2.5 pointer-events-none',
                    !activeCardWidth && 'w-[min(304px,calc(100vw-3rem))]',
                  )}
                >
                  {activeItem.identifier && (
                    <div className="font-mono text-11 text-muted-foreground tabular-nums mb-1">
                      {activeItem.identifier}
                    </div>
                  )}
                  <div className="text-13 font-medium text-foreground line-clamp-2 leading-snug">
                    {activeItem.title}
                  </div>
                </div>
              ) : null}
            </DragOverlay>,
            document.body,
          )}
      </DndContext>
    </div>
  );
});

export default BoardView;
