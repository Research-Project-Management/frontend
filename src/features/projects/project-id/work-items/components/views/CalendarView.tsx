'use client';

import { useCallback, useEffect, useMemo, useState, memo } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, addMonths, format, isSameMonth, isSameWeek, isToday, subDays, subMonths } from 'date-fns';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import { useWeekStart } from '@/shared/providers/theme-provider';
import type {
  CalendarLayoutMode,
  Column,
  DisplayOptions,
  Item,
  ProjectMember,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  EMPTY_ARRAY,
  ItemHelpers,
  resolveStateColor,
  resolveStateId,
} from '@/features/projects/project-id/work-items/utils/item';
import {
  DATE_KEY_FORMAT,
  DATE_KEY_PATTERN,
  SUNDAY_FIRST_WEEK_DAY_LABELS,
  WEEK_DAY_LABELS,
  computeCalendarDays,
  createCalendarDueDate,
  getCalendarDateKey,
  groupCalendarWeeks,
  groupSingleDayItems,
  isMidnightDueDate,
  parseCalendarKeyNoon,
} from './calendar/calendar.helpers';
import { CalendarDayCell } from './calendar/CalendarDayCell';
import { CalendarExistingItemsDialog } from './calendar/CalendarExistingItemsDialog';

export type { CalendarLayoutMode };
export {
  DATE_KEY_FORMAT,
  WEEK_DAY_LABELS,
  DATE_KEY_PATTERN,
  isMidnightDueDate,
  getCalendarDateKey,
  createCalendarDueDate,
};

type CalendarViewProps = {
  items?: Item[];
  columns: Column[];
  projectId: string;
  members?: ProjectMember[];
  displayOptions?: DisplayOptions;
  onAddItem: (columnId: string, title?: string, dueDate?: string) => void;
  onOpenItemDetail: (item: Item) => void;
  onAssignExistingItems?: (
    ids: string[],
    dueDate: string,
    quiet?: boolean,
    startDate?: string | null,
  ) => void;
  onUpdateItem?: (itemId: string, data: Partial<Item>) => void;
  isAddingItem?: boolean;
  isReadOnly?: boolean;
};

const NOOP = () => {};

export const CalendarView = memo(function CalendarView({
  items: propItems = EMPTY_ARRAY,
  columns,
  members = EMPTY_ARRAY,
  displayOptions,
  onAddItem,
  onOpenItemDetail,
  onAssignExistingItems: propOnAssignExistingItems,
  onUpdateItem,
  isAddingItem,
  isReadOnly,
}: CalendarViewProps) {
  const items = useMemo(() => {
    const showChildren = displayOptions?.showChildWorkItems ?? false;
    return showChildren ? propItems : propItems.filter((it) => !ItemHelpers.isChildItem(it));
  }, [propItems, displayOptions?.showChildWorkItems]);
  const onAssignExistingItems = propOnAssignExistingItems || NOOP;

  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [layoutMode, setLayoutMode] = useState<CalendarLayoutMode>('month');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [quickAddDateKey, setQuickAddDateKey] = useState<string | null>(null);
  const [quickAddTitle, setQuickAddTitle] = useState('');
  const [addItemMenuDateKey, setAddItemMenuDateKey] = useState<string | null>(null);
  const [existingDialogDateKey, setExistingDialogDateKey] = useState<string | null>(null);
  const [existingSearch, setExistingSearch] = useState('');
  const [selectedExistingItemIds, setSelectedExistingItemIds] = useState<string[]>([]);
  const [activeItem, setActiveItem] = useState<Item | null>(null);
  const [draggedWidth, setDraggedWidth] = useState<number | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
  );

  const weekStartsOn = useWeekStart();
  const weekDayLabels = weekStartsOn === 0 ? SUNDAY_FIRST_WEEK_DAY_LABELS : WEEK_DAY_LABELS;

  const calendarDays = useMemo(
    () => computeCalendarDays(currentMonth, layoutMode, weekStartsOn),
    [currentMonth, layoutMode, weekStartsOn],
  );

  const singleDayItemsByDate = useMemo(
    () => groupSingleDayItems(items, columns, displayOptions),
    [items, columns, displayOptions],
  );

  const calendarWeeks = useMemo(() => groupCalendarWeeks(calendarDays), [calendarDays]);

  const existingItemCandidates = useMemo(
    () => items.filter((item) => !item.dueDate),
    [items],
  );

  const filteredExistingItemCandidates = useMemo(() => {
    const keyword = existingSearch.trim().toLowerCase();
    if (!keyword) return existingItemCandidates;
    return existingItemCandidates.filter((item) => {
      const identifierText = item.identifier?.toLowerCase() || '';
      const titleText = item.title?.toLowerCase() || '';
      return identifierText.includes(keyword) || titleText.includes(keyword);
    });
  }, [existingSearch, existingItemCandidates]);

  const handlePrevious = useCallback(() => {
    setCurrentMonth((current) =>
      layoutMode === 'week' ? subDays(current, 7) : subMonths(current, 1),
    );
  }, [layoutMode]);

  const handleNext = useCallback(() => {
    setCurrentMonth((current) =>
      layoutMode === 'week' ? addDays(current, 7) : addMonths(current, 1),
    );
  }, [layoutMode]);

  const handleToday = useCallback(() => {
    setCurrentMonth(new Date());
  }, []);

  const title =
    layoutMode === 'week'
      ? `${format(calendarDays[0], 'd MMM')} - ${format(calendarDays[calendarDays.length - 1], 'd MMM yyyy')}`
      : format(currentMonth, 'MMMM yyyy');

  const dayCellMinHeight = layoutMode === 'week' ? 750 : 92;

  const handleOpenQuickAdd = useCallback((dateKey: string) => {
    setQuickAddDateKey(dateKey);
    setQuickAddTitle('');
  }, []);

  const handleCloseQuickAdd = useCallback(() => {
    setQuickAddDateKey(null);
    setQuickAddTitle('');
  }, []);

  const handleQuickAddSubmit = useCallback(() => {
    if (!quickAddDateKey || columns.length === 0) return;
    const trimmedTitle = quickAddTitle.trim();
    if (!trimmedTitle) return;
    const dateKeyToSubmit = quickAddDateKey;
    const defaultCol = columns.find((c) => c.isDefault) || columns[0];
    const columnIdToSubmit = defaultCol ? resolveStateId(defaultCol) : '';
    setQuickAddDateKey(null);
    setQuickAddTitle('');
    onAddItem(columnIdToSubmit, trimmedTitle, createCalendarDueDate(dateKeyToSubmit));
  }, [quickAddDateKey, columns, quickAddTitle, onAddItem]);

  const handleAddItem = useCallback(
    (dateKey: string) => {
      setAddItemMenuDateKey(null);
      setExistingDialogDateKey(null);
      handleOpenQuickAdd(dateKey);
    },
    [handleOpenQuickAdd],
  );

  const handleAddExistingItem = useCallback((dateKey: string) => {
    setAddItemMenuDateKey(null);
    setExistingDialogDateKey(dateKey);
    setExistingSearch('');
    setSelectedExistingItemIds([]);
  }, []);

  const handleCloseExistingDialog = useCallback(() => {
    setExistingDialogDateKey(null);
    setExistingSearch('');
    setSelectedExistingItemIds([]);
  }, []);

  const handleToggleExistingItem = useCallback((itemId: string) => {
    setSelectedExistingItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId],
    );
  }, []);

  const handleSubmitExistingItems = useCallback(() => {
    if (!existingDialogDateKey || selectedExistingItemIds.length === 0) return;
    const targetIso = createCalendarDueDate(existingDialogDateKey);
    const invertedIds: string[] = [];
    const normalIds: string[] = [];

    for (const id of selectedExistingItemIds) {
      const candidate = existingItemCandidates.find((it) => it.id === id);
      const startKey = getCalendarDateKey(candidate?.startDate);
      if (startKey && startKey > existingDialogDateKey) {
        invertedIds.push(id);
      } else {
        normalIds.push(id);
      }
    }

    if (normalIds.length > 0) {
      onAssignExistingItems(normalIds, targetIso);
    }
    if (invertedIds.length > 0) {
      onAssignExistingItems(invertedIds, targetIso, normalIds.length > 0, targetIso);
    }
    handleCloseExistingDialog();
  }, [
    existingDialogDateKey,
    selectedExistingItemIds,
    existingItemCandidates,
    onAssignExistingItems,
    handleCloseExistingDialog,
  ]);

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      if (isReadOnly) return;
      const item = event.active.data.current?.item;
      if (item) {
        setActiveItem(item);
        setDraggedWidth(event.active.rect.current.initial?.width ?? null);
      }
    },
    [isReadOnly],
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveItem(null);
      setDraggedWidth(null);
      const { active, over } = event;
      if (!over || isReadOnly) return;

      const itemId = String(active.id);
      const dateKey = String(over.id);
      if (!DATE_KEY_PATTERN.test(dateKey)) return;

      const item = items.find((t) => t.id === itemId);
      if (!item) return;

      const currentDueKey = getCalendarDateKey(item.dueDate);
      const currentStartKey = getCalendarDateKey(item.startDate);
      const anchorKey = currentDueKey || currentStartKey;
      if (anchorKey === dateKey) return;

      if (currentStartKey && currentDueKey && anchorKey) {
        const deltaDays = Math.round(
          (parseCalendarKeyNoon(dateKey).getTime() - parseCalendarKeyNoon(anchorKey).getTime()) /
            86400000,
        );
        if (deltaDays === 0) return;
        const shiftedStartKey = format(
          addDays(parseCalendarKeyNoon(currentStartKey), deltaDays),
          DATE_KEY_FORMAT,
        );
        onAssignExistingItems(
          [itemId],
          createCalendarDueDate(dateKey),
          true,
          createCalendarDueDate(shiftedStartKey),
        );
        return;
      }

      if (currentStartKey && !currentDueKey) {
        if (onUpdateItem) {
          onUpdateItem(itemId, { startDate: createCalendarDueDate(dateKey) });
        } else {
          onAssignExistingItems(
            [itemId],
            createCalendarDueDate(dateKey),
            true,
            createCalendarDueDate(dateKey),
          );
        }
        return;
      }

      onAssignExistingItems([itemId], createCalendarDueDate(dateKey), true);
    },
    [onAssignExistingItems, onUpdateItem, items, isReadOnly],
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex flex-col flex-1 w-full h-full overflow-hidden bg-background">
        <div className="h-11 px-4 flex items-center justify-between bg-background border-b border-border shrink-0 select-none">
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={handlePrevious}
              aria-label="Previous period"
              className="size-7 rounded-md text-foreground hover:bg-muted cursor-pointer relative before:absolute before:-inset-2 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              <ChevronLeft className="size-4 shrink-0" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleNext}
              aria-label="Next period"
              className="size-7 rounded-md text-foreground hover:bg-muted cursor-pointer relative before:absolute before:-inset-2 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              <ChevronRight className="size-4 shrink-0" />
            </Button>
            <div className="flex items-center gap-2 pl-1">
              <h3 className="text-14 font-semibold tracking-tight text-foreground">{title}</h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              onClick={handleToday}
              variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent h-7 px-2.5 text-13 font-medium text-foreground hover:bg-muted rounded-md transition-colors cursor-pointer select-none relative before:absolute before:-inset-2 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              Today
            </Button>

            <DropdownMenu open={optionsOpen} onOpenChange={setOptionsOpen}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost" className={cn(
                    "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent justify-start", 'h-7 px-2.5 flex items-center gap-1 text-13 font-medium text-foreground hover:bg-muted rounded-md transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-ring relative before:absolute before:-inset-2 md:before:hidden',
                    optionsOpen && 'bg-muted',
                  )}
                >
                  <span>Options</span>
                  <ChevronDown
                    className={cn(
                      'size-3.5 text-foreground transition-transform duration-150 shrink-0',
                      optionsOpen && 'rotate-180',
                    )}
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-44 p-1 rounded-md border border-border bg-popover shadow-overlay z-50"
              >
                <DropdownMenuItem
                  onClick={() => setLayoutMode('month')}
                  className="flex items-center justify-between px-2.5 py-1.5 text-13 text-foreground hover:bg-muted rounded cursor-pointer select-none"
                >
                  <span>Month layout</span>
                  {layoutMode === 'month' && (
                    <Check className="size-4 text-foreground shrink-0 ml-auto" strokeWidth={1.5} />
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setLayoutMode('week')}
                  className="flex items-center justify-between px-2.5 py-1.5 text-13 text-foreground hover:bg-muted rounded cursor-pointer select-none"
                >
                  <span>Week layout</span>
                  {layoutMode === 'week' && (
                    <Check className="size-4 text-foreground shrink-0 ml-auto" strokeWidth={1.5} />
                  )}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto vertical-scrollbar custom-scrollbar">
          <div className="min-h-full min-w-[560px] bg-background">
            <div className="grid grid-cols-7 bg-muted/50 dark:bg-muted/20 sticky top-0 z-20 backdrop-blur-sm">
              {weekDayLabels.map((label) => (
                <div
                  key={label}
                  className="h-8 px-3 flex items-center justify-end text-11 font-semibold text-muted-foreground [&:not(:nth-child(7n))]:border-r border-border select-none"
                >
                  {label}
                </div>
              ))}
            </div>

            {calendarWeeks.map((weekDays) => {
              const weekStartKey = format(weekDays[0], DATE_KEY_FORMAT);
              return (
                <div key={weekStartKey} className="border-b border-border">
                  <div className="grid grid-cols-7">
                    {weekDays.map((day) => {
                      const dateKey = format(day, DATE_KEY_FORMAT);
                      const isCurrentMonth =
                        layoutMode === 'week'
                          ? isSameWeek(day, currentMonth, { weekStartsOn })
                          : isSameMonth(day, currentMonth);
                      return (
                        <CalendarDayCell
                          key={dateKey}
                          dateKey={dateKey}
                          day={day}
                          dayItems={singleDayItemsByDate.get(dateKey) || []}
                          isQuickAdding={quickAddDateKey === dateKey}
                          isCurrentMonth={isCurrentMonth}
                          isThisToday={isToday(day)}
                          dayCellMinHeight={dayCellMinHeight}
                          layoutMode={layoutMode}
                          onOpenItemDetail={onOpenItemDetail}
                          handleOpenAddItemMenu={setAddItemMenuDateKey}
                          addItemMenuDateKey={addItemMenuDateKey}
                          onSetAddItemMenuDateKey={setAddItemMenuDateKey}
                          onAddWorkItem={handleAddItem}
                          onAddExistingWorkItem={handleAddExistingItem}
                          quickAddTitle={quickAddTitle}
                          onSetQuickAddTitle={setQuickAddTitle}
                          onQuickAddSubmit={handleQuickAddSubmit}
                          onCloseQuickAdd={handleCloseQuickAdd}
                          isAddingItem={isAddingItem}
                          columns={columns}
                          members={members}
                          isReadOnly={isReadOnly}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <CalendarExistingItemsDialog
          open={Boolean(existingDialogDateKey)}
          existingSearch={existingSearch}
          onExistingSearchChange={setExistingSearch}
          selectedExistingItemIds={selectedExistingItemIds}
          existingItemCandidates={existingItemCandidates}
          filteredExistingItemCandidates={filteredExistingItemCandidates}
          columns={columns}
          onClose={handleCloseExistingDialog}
          onToggleItem={handleToggleExistingItem}
          onSubmit={handleSubmitExistingItems}
          onOpenItemDetail={onOpenItemDetail}
        />
      </div>

      {isMounted &&
        createPortal(
          <DragOverlay>
            {activeItem ? (
              <div
                style={{ width: draggedWidth ?? 'auto' }}
                className="bg-card border border-border rounded-md overflow-hidden opacity-90"
              >
                <div className="relative flex items-center gap-2 px-3 py-1.5 text-xs font-medium leading-tight text-foreground">
                  <span
                    className="absolute left-0 top-1/2 h-5.5 w-0.5 -translate-y-1/2 rounded-r-full"
                    style={{
                      backgroundColor: resolveStateColor(
                        columns.find(
                          (c) =>
                            c.id === activeItem.columnId ||
                            resolveStateId(c) === activeItem.columnId,
                        ),
                        activeItem.state?.color,
                      ),
                    }}
                  />
                  <span className="min-w-0 flex-1 truncate">{activeItem.title}</span>
                </div>
              </div>
            ) : null}
          </DragOverlay>,
          document.body,
        )}
    </DndContext>
  );
});

export default CalendarView;
