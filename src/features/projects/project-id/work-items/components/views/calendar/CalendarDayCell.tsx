'use client';

import { memo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { Calendar as CalendarIcon, FolderKanban, Plus } from 'lucide-react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { StatusIcon } from '@/shared/components/icons';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Input } from '@/shared/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import {
  PRIORITY_CONFIG,
  type Column,
  type Item,
  type ProjectMember,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  ItemHelpers,
  formatDate,
  resolveStateColor,
  resolveStateId,
} from '@/features/projects/project-id/work-items/utils/item';

interface CalendarCardProps {
  card: Item;
  columns?: Column[];
  members?: ProjectMember[];
}

const CalendarCard = memo(function CalendarCard({
  card,
  columns,
  members = [],
}: CalendarCardProps) {
  const priorityConfig = PRIORITY_CONFIG[card.priority || 'none'];
  const stateColumn = columns?.find(
    (c) => c.id === card.columnId || resolveStateId(c) === card.columnId,
  );
  const columnColor = resolveStateColor(stateColumn, card.state?.color);
  const colTitle = stateColumn?.title || stateColumn?.name || card.state?.name || card.columnId;
  const resolvedAssignees = ItemHelpers.resolveAssignees(card, members);
  const primaryAssignee = resolvedAssignees[0] || card.assignee;

  return (
    <div className="rounded-md border border-border bg-card p-3 space-y-2 text-xs w-72 shadow-overlay">
      <div className="flex items-center justify-between gap-2">
        {card.identifier && (
          <span className="text-11 font-mono text-muted-foreground font-medium tabular-nums">
            {card.identifier}
          </span>
        )}
        {priorityConfig && (
          <span className="text-10 font-medium px-2 py-0.5 rounded-md bg-muted text-foreground">
            {priorityConfig.label}
          </span>
        )}
      </div>

      <div className="font-medium text-foreground text-13 leading-snug line-clamp-2">
        {card.title}
      </div>

      <div className="flex items-center justify-between pt-1 text-11 text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <StatusIcon title={colTitle} color={columnColor} className="size-3.5 shrink-0" />
          <span className="truncate max-w-[120px]">{colTitle}</span>
        </div>

        {(card.startDate || card.dueDate) && (
          <div className="flex items-center gap-1 text-10 font-mono text-muted-foreground tabular-nums">
            <CalendarIcon className="size-3 shrink-0" />
            <span>
              {card.startDate && card.dueDate && card.startDate !== card.dueDate
                ? `${formatDate(card.startDate)} → ${formatDate(card.dueDate)}`
                : formatDate(card.dueDate || card.startDate)}
            </span>
          </div>
        )}

        {primaryAssignee && (
          <div className="flex items-center gap-1">
            <Avatar className="size-4 shrink-0">
              {primaryAssignee.avatar && <AvatarImage src={primaryAssignee.avatar} />}
              <AvatarFallback className="text-9">
                {primaryAssignee.name ? primaryAssignee.name.charAt(0).toUpperCase() : 'U'}
              </AvatarFallback>
            </Avatar>
            <span className="truncate max-w-[96px]">{primaryAssignee.name || 'Assigned'}</span>
          </div>
        )}
      </div>
    </div>
  );
});

const CalendarItem = memo(function CalendarItem({
  item,
  onOpenItemDetail,
  isReadOnly,
  columns,
  members,
}: {
  item: Item;
  onOpenItemDetail: (item: Item) => void;
  isReadOnly?: boolean;
  columns?: Column[];
  members?: ProjectMember[];
}) {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateColumn = columns?.find(
    (c) => c.id === item.columnId || resolveStateId(c) === item.columnId,
  );
  const columnColor = resolveStateColor(stateColumn, item.state?.color);

  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.id,
    disabled: isReadOnly,
    data: {
      type: 'Item',
      item,
    },
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.3 : 1,
  };

  const handleMouseEnter = () => {
    hoverTimerRef.current = setTimeout(() => {
      setIsPreviewOpen(true);
    }, 450);
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setIsPreviewOpen(false);
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <Popover open={isPreviewOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost"
            type="button"
            onClick={() => onOpenItemDetail(item)}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            className={cn(
              'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'group relative flex w-full flex-col gap-0.5 rounded-md border border-border bg-card px-2 py-1 text-left text-12 font-medium leading-tight text-foreground transition-colors hover:bg-muted cursor-pointer min-h-7 justify-center',
              isDragging && 'z-50 opacity-40 border-primary',
            )}
          >
            <span
              className="absolute left-0 top-1 bottom-1 w-0.5 rounded-r-full"
              style={{ backgroundColor: columnColor }}
            />
            <div className="flex w-full items-center gap-1.5 min-w-0 pl-1">
              <span className="min-w-0 flex-1 truncate transition-colors">{item.title}</span>
            </div>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="right"
          align="start"
          sideOffset={8}
          className="w-80 border-none bg-transparent p-0 shadow-none"
          onOpenAutoFocus={(e: Event) => e.preventDefault()}
        >
          <div className="pointer-events-none">
            <CalendarCard card={item} columns={columns} members={members} />
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
});

export interface CalendarDayCellProps {
  dateKey: string;
  day: Date | null;
  dayItems: Item[];
  isQuickAdding: boolean;
  isCurrentMonth: boolean;
  isThisToday: boolean;
  dayCellMinHeight: string | number;
  layoutMode: string;
  onOpenItemDetail: (item: Item) => void;
  handleOpenAddItemMenu: (dateKey: string) => void;
  addItemMenuDateKey: string | null;
  onSetAddItemMenuDateKey: (dateKey: string | null) => void;
  onAddWorkItem: (dateKey: string) => void;
  onAddExistingWorkItem: (dateKey: string) => void;
  onSetQuickAddTitle: (title: string) => void;
  onQuickAddSubmit: () => void;
  onCloseQuickAdd: () => void;
  isAddingItem?: boolean;
  columns: Column[];
  members?: ProjectMember[];
  isReadOnly?: boolean;
  quickAddTitle?: string;
}

export const CalendarDayCell = memo(function CalendarDayCell({
  dateKey,
  day,
  dayItems,
  isQuickAdding,
  isCurrentMonth,
  isThisToday,
  dayCellMinHeight,
  layoutMode,
  onOpenItemDetail,
  handleOpenAddItemMenu,
  addItemMenuDateKey,
  onSetAddItemMenuDateKey,
  onAddWorkItem,
  onAddExistingWorkItem,
  onSetQuickAddTitle,
  onQuickAddSubmit,
  onCloseQuickAdd,
  isAddingItem,
  columns,
  members,
  isReadOnly,
  quickAddTitle = '',
}: CalendarDayCellProps) {
  const isAddItemMenuOpen = addItemMenuDateKey === dateKey;
  const { setNodeRef, isOver } = useDroppable({
    id: dateKey,
  });

  return (
    <div
      ref={setNodeRef}
      style={layoutMode === 'week' ? { minHeight: dayCellMinHeight } : undefined}
      className={cn(
        'group flex flex-col transition-colors [&:not(:nth-child(7n))]:border-r border-border p-1.5 min-h-0',
        layoutMode === 'month' &&
          (isQuickAdding ? 'min-h-[132px]' : 'aspect-[1.618/1] min-h-[92px]'),
        !isCurrentMonth
          ? 'bg-muted/50 dark:bg-muted/20 text-muted-foreground'
          : 'bg-background text-foreground',
        isOver && 'bg-muted/60 ring-1 ring-inset ring-ring',
      )}
    >
      {day && (
        <div className="h-6 px-1 flex items-center justify-end gap-1.5 select-none shrink-0 mb-1">
          {isThisToday ? (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary text-11 font-mono font-medium text-primary-foreground tabular-nums">
              {format(day, 'd')}
            </span>
          ) : (
            <span
              className={cn(
                'text-11 font-mono font-medium leading-none tabular-nums',
                !isCurrentMonth ? 'text-muted-foreground' : 'text-foreground',
              )}
            >
              {format(day, 'd')}
            </span>
          )}
        </div>
      )}

      <div className="flex-1 flex flex-col min-h-0">
        <div
          className={cn(
            'space-y-1 overflow-y-auto custom-scrollbar min-h-0',
            layoutMode === 'week' ? 'max-h-175' : 'max-h-full',
          )}
        >
          {dayItems.map((item: Item) => (
            <CalendarItem
              key={item.id}
              item={item}
              onOpenItemDetail={onOpenItemDetail}
              isReadOnly={isReadOnly}
              columns={columns}
              members={members}
            />
          ))}
        </div>

        {!isReadOnly && !isQuickAdding && (
          <DropdownMenu
            open={isAddItemMenuOpen}
            onOpenChange={(open) => {
              if (!open && isAddItemMenuOpen) {
                onSetAddItemMenuDateKey(null);
              }
            }}
          >
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                aria-label={`Add work item on ${dateKey}`}
                onClick={() => handleOpenAddItemMenu(dateKey)}
                variant="ghost" className={cn(
                  "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1.5 text-inherit hover:bg-transparent justify-start", dayItems.length > 0 ? 'mt-1' : 'mt-0',
                  'flex h-6 w-full items-center gap-1.5 rounded-md px-1.5 text-11 font-medium text-foreground transition-colors hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto [@media(hover:none)]:opacity-100 [@media(hover:none)]:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto data-[state=open]:opacity-100 data-[state=open]:pointer-events-auto',
                )}
              >
                <Plus className="size-3.5 text-foreground shrink-0" strokeWidth={1.75} />
                <span>Add work item</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              sideOffset={4}
              onCloseAutoFocus={(e) => e.preventDefault()}
              className="w-44 rounded-md border border-border bg-popover p-1 text-xs shadow-overlay"
            >
              <DropdownMenuItem
                onSelect={() => onAddWorkItem(dateKey)}
                className="rounded-md px-2.5 py-1.5 text-11 font-medium text-foreground flex items-center gap-2 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring hover:bg-muted"
              >
                <Plus className="size-3.5 text-foreground shrink-0" strokeWidth={1.75} />
                <span>Add work item</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => onAddExistingWorkItem(dateKey)}
                className="rounded-md px-2.5 py-1.5 text-11 font-medium text-foreground flex items-center gap-2 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring hover:bg-muted"
              >
                <FolderKanban className="size-3.5 text-foreground shrink-0" strokeWidth={1.75} />
                <span>Add existing</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {isQuickAdding && (
          <div className="mt-1 flex flex-col gap-1.5 shrink-0 relative z-10 bg-background/95 pt-0.5">
            <Input
              type="text"
              autoFocus
              aria-label="New work item title"
              value={quickAddTitle}
              onChange={(event) => onSetQuickAddTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  onQuickAddSubmit();
                }

                if (event.key === 'Escape') {
                  event.preventDefault();
                  onCloseQuickAdd();
                }
              }}
              placeholder="Title..."
              className="h-7 px-2 text-11 bg-background border-border shadow-none focus-visible:ring-1 focus-visible:ring-ring"
              disabled={isAddingItem}
            />
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                className="h-6 px-2 text-11 font-medium bg-primary hover:bg-primary-hover text-primary-foreground rounded-md cursor-pointer shadow-none"
                onClick={onQuickAddSubmit}
                disabled={!quickAddTitle.trim() || columns.length === 0 || isAddingItem}
              >
                Add
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-11 font-medium rounded-md hover:bg-muted cursor-pointer text-foreground"
                onClick={onCloseQuickAdd}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
