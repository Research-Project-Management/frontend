'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { StatusIcon } from '@/shared/components/icons';
import { cn } from '@/shared/lib/utils';
import {
  encodeCompositeCardId,
  type DropIndicator,
} from '@/features/projects/project-id/work-items/utils/kanban-dnd.engine';
import {
  EMPTY_ARRAY,
  resolveColumnColor,
  resolveColumnId,
} from '@/features/projects/project-id/work-items/utils/item';
import type {
  ColumnProps,
  Item,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  CollapseColumnIcon,
  ExpandColumnIcon,
  useScrollActivityAttribute,
} from './board.helpers';
import { Card } from './BoardCard';
import { Input } from '@/shared/components/ui/input';

export const Column = React.memo(function Column({
  column,
  cards,
  columns = EMPTY_ARRAY,
  projectStates,
  displayOptions,
  labelMap,
  currentUserId,
  currentUserAvatar,
  members = EMPTY_ARRAY,
  droppableId,
  laneId,
  subGroupBy,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onDuplicateItem,
  onMoveItem,
  onUpdateItem,
  isReadOnly = false,
  selectedIds = EMPTY_ARRAY,
  onToggleSelect,
  isDropTarget = false,
  activeDropIndicator = null,
}: ColumnProps & {
  isDropTarget?: boolean;
  activeDropIndicator?: DropIndicator | null;
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [isQuickAdding, setIsQuickAdding] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const columnId = resolveColumnId(column);
  const columnColor = resolveColumnColor(column);

  const effectiveDroppableId = droppableId || columnId;
  const droppableData = useMemo(
    () => ({
      type: 'Column' as const,
      column,
      laneId,
      subGroupBy,
    }),
    [column, laneId, subGroupBy],
  );
  const { setNodeRef, isOver } = useDroppable({
    id: effectiveDroppableId,
    data: droppableData,
  });

  const cardIds = useMemo(
    () => cards.map((c) => encodeCompositeCardId(effectiveDroppableId, c.id)),
    [cards, effectiveDroppableId],
  );
  const selectedIdsSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const cardListRef = useRef<HTMLDivElement>(null);
  const isVirtualized = cards.length > 25;
  const getItemKey = useCallback((index: number) => cards[index]?.id ?? index, [cards]);
  const cardVirtualizer = useVirtualizer({
    count: cards.length,
    getScrollElement: () => cardListRef.current,
    getItemKey,
    estimateSize: () => 136,
    overscan: 8,
    enabled: isVirtualized,
  });

  useEffect(() => {
    if (isQuickAdding && inputRef.current) {
      inputRef.current.scrollIntoView({ block: 'nearest' });
      inputRef.current.focus();
    }
  }, [isQuickAdding]);

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !onAddItem) return;
    onAddItem(
      columnId,
      quickTitle.trim(),
      laneId && subGroupBy && subGroupBy !== 'none' ? { subGroupBy, laneId } : undefined,
    );
    setQuickTitle('');
    setIsQuickAdding(false);
  };

  const handleColumnScroll = useScrollActivityAttribute();
  const isHighlightedColumn = isDropTarget || isOver;

  const renderCard = (card: Item, virtualized: boolean, compositeId: string) => {
    const cardDropPosition =
      activeDropIndicator?.overItemId === card.id && activeDropIndicator.position !== 'column'
        ? activeDropIndicator.position
        : null;
    return (
      <Card
        key={virtualized ? undefined : compositeId}
        card={card}
        sortableId={compositeId}
        columnId={columnId}
        laneId={laneId}
        isVirtualized={virtualized}
        dropPosition={cardDropPosition}
        columns={columns}
        projectStates={projectStates}
        displayOptions={displayOptions}
        labelMap={labelMap}
        currentUserId={currentUserId}
        currentUserAvatar={currentUserAvatar}
        members={members}
        onEdit={onEditItem}
        onDuplicate={onDuplicateItem}
        onDelete={onDeleteItem}
        onMoveItem={onMoveItem}
        onUpdateItem={onUpdateItem}
        isReadOnly={isReadOnly}
        isSelected={selectedIdsSet.has(card.id)}
        onToggleSelect={onToggleSelect}
      />
    );
  };

  if (isCollapsed) {
    return (
      <div
        ref={setNodeRef}
        onClick={() => setIsCollapsed(false)}
        className={cn(
          'flex flex-col items-center py-3 w-11 shrink-0 rounded-md bg-muted/40 dark:bg-muted/15 transition-colors cursor-pointer hover:bg-muted/60 h-full min-h-0 select-none',
          laneId && 'min-h-[260px]',
          isHighlightedColumn && 'ring-1 ring-inset ring-primary/35 bg-primary/[0.04]',
        )}
      >
        <div className="shrink-0 mb-2">
          <StatusIcon
            id={columnId}
            title={column.title || column.name}
            group={column.group}
            color={columnColor}
            className="size-4 shrink-0"
          />
        </div>

        <div className="flex-1 relative w-full flex items-center justify-center my-3 select-none overflow-hidden">
          <span className="text-xs font-semibold text-foreground tracking-tight flex items-center gap-1.5 whitespace-nowrap rotate-90 select-none">
            <span className="max-w-[160px] truncate">{column.title || column.name}</span>
            <span className="font-mono text-11 text-foreground tabular-nums">{cards.length}</span>
          </span>
        </div>

        <div
          className="flex flex-col items-center gap-1.5 mt-auto pt-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label="Expand column"
            className="size-7 text-foreground cursor-pointer rounded-md hover:bg-background/80 transition-colors relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
            onClick={() => setIsCollapsed(false)}
            title="Expand column"
          >
            <ExpandColumnIcon className="size-3.5 shrink-0" />
          </Button>

          {!isReadOnly && onAddItem && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Add work item"
              className="size-7 text-foreground cursor-pointer rounded-md hover:bg-background/80 transition-colors relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
              onClick={() => {
                setIsCollapsed(false);
                setIsQuickAdding(true);
              }}
              title="Add work item"
            >
              <Plus className="size-3.5 shrink-0" />
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'kanban-column flex flex-col w-[min(320px,calc(100vw-2rem))] shrink-0 h-full min-h-0 rounded-md bg-muted/40 dark:bg-muted/15 transition-colors overflow-hidden',
        laneId && 'min-h-[260px] max-h-[70vh]',
        isHighlightedColumn && 'ring-1 ring-inset ring-primary/35 bg-primary/[0.04]',
      )}
    >
      <div className="flex items-center justify-between px-3 py-2.5 shrink-0 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <StatusIcon
            id={columnId}
            title={column.title || column.name}
            group={column.group}
            color={columnColor}
            className="size-4 shrink-0"
          />
          <h2 className="text-xs font-semibold text-foreground truncate">
            {column.title || column.name}
          </h2>
          <span className="text-xs font-normal text-foreground ml-0.5 tabular-nums">
            {cards.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Collapse column"
            className="size-6 text-foreground hover:bg-muted cursor-pointer transition-colors rounded-md relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
            onClick={() => setIsCollapsed(true)}
            title="Collapse column"
          >
            <CollapseColumnIcon className="size-3.5 shrink-0" />
          </Button>

          {!isReadOnly && onAddItem && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Add work item"
              className="size-6 text-foreground hover:bg-muted cursor-pointer transition-colors rounded-md relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
              onClick={() => setIsQuickAdding(true)}
              title="Add work item"
            >
              <Plus className="size-3.5 shrink-0" />
            </Button>
          )}
        </div>
      </div>

      <div
        ref={cardListRef}
        onScroll={handleColumnScroll}
        className={cn(
          'flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2 pb-2 kanban-scrollbar kanban-column-scroll [overflow-anchor:none]',
          !isVirtualized && 'space-y-2.5',
        )}
      >
        <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
          {isVirtualized ? (
            <div
              style={{
                height: `${cardVirtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {cardVirtualizer.getVirtualItems().map((virtualRow) => {
                const card = cards[virtualRow.index];
                if (!card) return null;
                const compositeId = encodeCompositeCardId(effectiveDroppableId, card.id);
                return (
                  <div
                    key={compositeId}
                    ref={(el) => cardVirtualizer.measureElement(el)}
                    data-index={virtualRow.index}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${virtualRow.start}px)`,
                      paddingBottom: '10px',
                    }}
                  >
                    {renderCard(card, true, compositeId)}
                  </div>
                );
              })}
            </div>
          ) : (
            cards.map((card) =>
              renderCard(card, false, encodeCompositeCardId(effectiveDroppableId, card.id)),
            )
          )}
        </SortableContext>

        {isQuickAdding ? (
          <form
            onSubmit={handleQuickAddSubmit}
            className="p-3 bg-card rounded-md border border-border shadow-none space-y-2.5 mt-2.5"
          >
            <Input
              ref={inputRef}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsQuickAdding(false);
                  setQuickTitle('');
                }
              }}
              placeholder="What needs to be done?"
              aria-label="What needs to be done?"
              className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] w-full text-13 bg-transparent border-none p-0 outline-none placeholder:text-muted-foreground text-foreground"
            />
            <div className="flex items-center justify-end gap-1.5 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 text-11 px-2 text-foreground hover:bg-muted rounded-md"
                onClick={() => setIsQuickAdding(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-6 text-11 px-2.5 rounded-md"
                disabled={!quickTitle.trim()}
              >
                Add
              </Button>
            </div>
          </form>
        ) : (
          !isReadOnly &&
          onAddItem && (
            <Button variant="ghost"
              type="button"
              onClick={() => setIsQuickAdding(true)}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-3 flex items-center gap-1.5 px-3 py-2 text-13 text-foreground hover:bg-muted/60 cursor-pointer rounded-md transition-colors w-full text-left font-normal"
            >
              <Plus className="size-3.5 shrink-0" />
              <span>New work item</span>
            </Button>
          )
        )}
      </div>
    </div>
  );
});
