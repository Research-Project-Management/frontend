'use client';

import { StatusIcon } from '@/shared/components/icons';

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Calendar,
  Plus,
} from 'lucide-react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { useVirtualizer } from '@tanstack/react-virtual';
import { cn } from '@/shared/lib/utils';
import { formatLocalDateKey, parseLocalDateKey } from '@/shared/utils/format';
import { resolveColumnId } from '@/features/projects/project-id/work-items/utils/item';
import type {
  Item,
  TimelineViewProps,
  TimelineZoom,
} from '@/features/projects/project-id/work-items/types/item.types';
import { Button } from "@/shared/components/ui/button";

export * from '@/features/projects/project-id/work-items/types/item.types';

const DAY_MS = 86_400_000;
const ROW_H = 40;
const SIDEBAR_W = 360;

const PX_PER_DAY: Record<TimelineZoom, number> = {
  week: 40,
  month: 16,
  quarter: 6,
};

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const WEEKDAY_SHORT = ['Su', 'M', 'T', 'W', 'Th', 'F', 'Sa'];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseDate(raw?: string | Date | null): Date | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const parsedLocal = parseLocalDateKey(raw);
    return parsedLocal ? startOfDay(parsedLocal) : null;
  }
  return Number.isNaN(raw.getTime()) ? null : startOfDay(raw);
}

function toIsoDate(d: Date): string {
  return formatLocalDateKey(d);
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

function diffDays(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / DAY_MS);
}

function formatFullDate(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  return `${MONTH_SHORT[d.getMonth()]} ${day}, ${d.getFullYear()}`;
}

function formatDuration(start: Date | null, end: Date | null): string {
  if (!start && !end) return '';
  const s = start ?? end!;
  const e = end ?? start!;
  const days = Math.max(1, Math.abs(diffDays(e, s)) + 1);
  return days === 1 ? '1 day' : `${days} days`;
}

interface DragState {
  itemId: string;
  mode: 'move' | 'resize-start' | 'resize-end';
  originX: number;
  initialStart: Date;
  initialEnd: Date;
  deltaDays: number;
}

function getTimelineBarStyle(item: Item, barEnd: Date, today: Date): React.CSSProperties {
  if (item.completed) {
    return {
      backgroundColor: 'rgba(34, 197, 94, 0.24)',
      borderColor: 'rgba(34, 197, 94, 0.45)',
    };
  }
  const isOverdue = barEnd < today;
  if (item.priority === 'urgent' || isOverdue) {
    return {
      backgroundColor: 'rgba(239, 68, 68, 0.32)',
      borderColor: 'rgba(239, 68, 68, 0.48)',
    };
  }
  if (item.priority === 'high') {
    return {
      backgroundColor: 'rgba(249, 115, 22, 0.28)',
      borderColor: 'rgba(249, 115, 22, 0.45)',
    };
  }
  if (item.priority === 'medium') {
    return {
      backgroundColor: 'rgba(234, 179, 8, 0.26)',
      borderColor: 'rgba(234, 179, 8, 0.45)',
    };
  }
  if (item.priority === 'low') {
    return {
      backgroundColor: 'rgba(59, 130, 246, 0.24)',
      borderColor: 'rgba(59, 130, 246, 0.45)',
    };
  }
  return {
    backgroundColor: 'rgba(107, 114, 128, 0.16)',
    borderColor: 'rgba(107, 114, 128, 0.32)',
  };
}

export const TimelineView = memo(function TimelineView({
  items = [],
  columns = [],
  projectStates,
  onAddItem,
  onEditItem,
  onUpdateItem,
  onReorderItem,
  selectedIds,
  onToggleSelect,
  isReadOnly = false,
}: TimelineViewProps) {
  const [zoom, setZoom] = useState<TimelineZoom>('month');
  const [drag, setDrag] = useState<DragState | null>(null);
  const [draggedRowId, setDraggedRowId] = useState<string | null>(null);
  const [dragOverRowId, setDragOverRowId] = useState<string | null>(null);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [hoveredBarId, setHoveredBarId] = useState<string | null>(null);
  const [hoverAdd, setHoverAdd] = useState<{ itemId: string; dayOffset: number } | null>(null);
  const [, setScrollState] = useState({ left: 0, viewportW: 800 });
  const scrollRef = useRef<HTMLDivElement>(null);
  const didDragRef = useRef(false);

  const pxPerDay = PX_PER_DAY[zoom];
  const today = useMemo(() => startOfDay(new Date()), []);

  // O(1) state metadata lookup
  const stateMetaMap = useMemo(() => {
    const map = new Map<string, { name: string; color: string }>();
    for (const c of columns) {
      map.set(c.id, { name: c.title || c.name || 'Backlog', color: c.color || '#64748b' });
    }
    for (const s of projectStates ?? []) {
      map.set(s.id, { name: s.name || 'Backlog', color: s.color || '#64748b' });
    }
    return map;
  }, [columns, projectStates]);

  // Only items with at least a startDate or dueDate appear on the timeline
  const scheduledItems = useMemo(
    () => items.filter((item) => Boolean(item.startDate || item.dueDate)),
    [items],
  );

  // Compute timeline date bounds covering all scheduled items + today
  const { rangeStart, totalDays, months, quarters, dayTicks } = useMemo(() => {
    let minDate = addDays(today, -30);
    let maxDate = addDays(today, 90);

    for (const item of scheduledItems) {
      const s = parseDate(item.startDate);
      const e = parseDate(item.dueDate);
      if (s && s < minDate) minDate = s;
      if (e && e < minDate) minDate = e;
      if (s && s > maxDate) maxDate = s;
      if (e && e > maxDate) maxDate = e;
    }

    const paddedStart =
      zoom === 'quarter'
        ? new Date(minDate.getFullYear(), Math.floor(minDate.getMonth() / 3) * 3, 1)
        : new Date(minDate.getFullYear(), minDate.getMonth(), 1);
    const paddedEnd =
      zoom === 'quarter'
        ? new Date(maxDate.getFullYear(), Math.floor(maxDate.getMonth() / 3) * 3 + 6, 0)
        : new Date(maxDate.getFullYear(), maxDate.getMonth() + 2, 0);
    const days = Math.max(60, diffDays(paddedEnd, paddedStart) + 1);

    const monthSegments: Array<{ label: string; shortLabel: string; leftPx: number; widthPx: number }> = [];
    let cursor = new Date(paddedStart);
    while (cursor <= paddedEnd) {
      const nextMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      const segEnd = nextMonth <= paddedEnd ? addDays(nextMonth, -1) : paddedEnd;
      const offsetDays = diffDays(cursor, paddedStart);
      const spanDays = diffDays(segEnd, cursor) + 1;
      monthSegments.push({
        label: `${MONTH_SHORT[cursor.getMonth()]} ${cursor.getFullYear()}`,
        shortLabel: MONTH_SHORT[cursor.getMonth()],
        leftPx: offsetDays * pxPerDay,
        widthPx: spanDays * pxPerDay,
      });
      cursor = nextMonth;
    }

    const quarterSegments: Array<{
      label: string;
      rangeLabel: string;
      quarterTag: string;
      leftPx: number;
      widthPx: number;
    }> = [];
    if (zoom === 'quarter') {
      let qCursor = new Date(paddedStart.getFullYear(), Math.floor(paddedStart.getMonth() / 3) * 3, 1);
      while (qCursor <= paddedEnd) {
        const nextQuarter = new Date(qCursor.getFullYear(), qCursor.getMonth() + 3, 1);
        const segEnd = nextQuarter <= paddedEnd ? addDays(nextQuarter, -1) : paddedEnd;
        const offsetDays = diffDays(qCursor, paddedStart);
        const spanDays = diffDays(segEnd, qCursor) + 1;
        const qStartMonth = qCursor.getMonth();
        const qNum = Math.floor(qStartMonth / 3) + 1;
        quarterSegments.push({
          label: `Q${qNum} ${qCursor.getFullYear()}`,
          rangeLabel: `${MONTH_SHORT[qStartMonth]} - ${MONTH_SHORT[qStartMonth + 2]} ${qCursor.getFullYear()}`,
          quarterTag: `Q${qNum}`,
          leftPx: offsetDays * pxPerDay,
          widthPx: spanDays * pxPerDay,
        });
        qCursor = nextQuarter;
      }
    }

    const ticks: Array<{ key: string; leftPx: number; dayNum: number; weekday: string; isToday: boolean }> = [];
    if (zoom === 'week') {
      for (let i = 0; i < days; i++) {
        const d = addDays(paddedStart, i);
        ticks.push({
          key: toIsoDate(d),
          leftPx: i * pxPerDay,
          dayNum: d.getDate(),
          weekday: WEEKDAY_SHORT[d.getDay()],
          isToday: d.getTime() === today.getTime(),
        });
      }
    }

    return {
      rangeStart: paddedStart,
      totalDays: days,
      months: monthSegments,
      quarters: quarterSegments,
      dayTicks: ticks,
    };
  }, [scheduledItems, today, pxPerDay, zoom]);

  const timelineWidth = totalDays * pxPerDay;
  const todayX = diffDays(today, rangeStart) * pxPerDay;

  const isRowVirtualized = scheduledItems.length > 40;
  const rowVirtualizer = useVirtualizer({
    count: scheduledItems.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_H,
    overscan: 8,
    enabled: isRowVirtualized,
  });
  const virtualRows = isRowVirtualized ? rowVirtualizer.getVirtualItems() : [];
  const visibleRowIndices = isRowVirtualized
    ? virtualRows.map((vr) => vr.index)
    : scheduledItems.map((_, idx) => idx);
  const virtualPadTop = isRowVirtualized && virtualRows.length > 0 ? virtualRows[0].start : 0;
  const virtualPadBottom =
    isRowVirtualized && virtualRows.length > 0
      ? Math.max(0, rowVirtualizer.getTotalSize() - virtualRows[virtualRows.length - 1].end)
      : 0;

  const syncScrollMetrics = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollState({
      left: el.scrollLeft,
      viewportW: Math.max(200, el.clientWidth - SIDEBAR_W),
    });
  }, []);

  const scrollToX = useCallback((x: number, behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current;
    if (!el) return;
    const viewportW = Math.max(200, el.clientWidth - SIDEBAR_W);
    const targetLeft = Math.max(0, x - viewportW * 0.3);
    if (typeof el.scrollTo === 'function') {
      el.scrollTo({
        left: targetLeft,
        behavior,
      });
    } else {
      el.scrollLeft = targetLeft;
    }
  }, []);

  useEffect(() => {
    scrollToX(todayX, 'auto');
    syncScrollMetrics();
  }, [todayX, scrollToX, syncScrollMetrics]);

  // Global pointer listeners for bar drag/resize
  useEffect(() => {
    if (!drag) return;

    const handleMove = (e: PointerEvent) => {
      const deltaDays = Math.round((e.clientX - drag.originX) / pxPerDay);
      setDrag((prev) => (prev ? { ...prev, deltaDays } : null));
    };

    const handleUp = () => {
      if (drag.deltaDays !== 0 && onUpdateItem && !isReadOnly) {
        didDragRef.current = true;
        let nextStart = drag.initialStart;
        let nextEnd = drag.initialEnd;

        if (drag.mode === 'move') {
          nextStart = addDays(drag.initialStart, drag.deltaDays);
          nextEnd = addDays(drag.initialEnd, drag.deltaDays);
        } else if (drag.mode === 'resize-start') {
          const candidate = addDays(drag.initialStart, drag.deltaDays);
          nextStart = candidate <= drag.initialEnd ? candidate : drag.initialEnd;
        } else if (drag.mode === 'resize-end') {
          const candidate = addDays(drag.initialEnd, drag.deltaDays);
          nextEnd = candidate >= drag.initialStart ? candidate : drag.initialStart;
        }

        onUpdateItem(drag.itemId, {
          startDate: toIsoDate(nextStart),
          dueDate: toIsoDate(nextEnd),
        });
      }
      setDrag(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [drag, pxPerDay, onUpdateItem, isReadOnly]);

  const handleScheduleAtDay = (item: Item, dayOffset: number) => {
    if (isReadOnly || !onUpdateItem) return;
    const start = addDays(rangeStart, dayOffset);
    const end = addDays(start, 2);
    onUpdateItem(item.id, {
      startDate: toIsoDate(start),
      dueDate: toIsoDate(end),
    });
    setHoverAdd(null);
  };

  return (
    <div className="flex flex-col h-full w-full bg-background overflow-hidden select-none">
      {/* Compact Top Controls */}
      <div className="h-9 px-4 border-b border-border flex items-center justify-end gap-2 shrink-0 bg-background">
        <div className="inline-flex items-center gap-0.5">
          {(['week', 'month', 'quarter'] as const).map((z) => (
            <Button
              key={z}
              type="button"
              onClick={() => setZoom(z)}
              variant="ghost" className={cn(
                "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent", 'h-7 px-2.5 rounded-md text-12 font-medium capitalize transition-colors cursor-pointer',
                zoom === z
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
              )}
            >
              {z}
            </Button>
          ))}
        </div>

        <Button
          type="button"
          onClick={() => scrollToX(todayX)}
          variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2.5 text-inherit hover:bg-transparent h-7 px-2.5 rounded-md border border-border bg-background hover:bg-muted text-12 font-medium text-foreground cursor-pointer transition-colors"
        >
          Today
        </Button>
      </div>

      {/* Unified Scroll Container */}
      <div
        ref={scrollRef}
        onScroll={syncScrollMetrics}
        className="flex-1 overflow-auto min-h-0 relative"
      >
        <div style={{ width: SIDEBAR_W + timelineWidth, minHeight: '100%' }}>
          {/* Sticky Header Row */}
          <div
            className={cn(
              'sticky top-0 z-30 flex border-b border-border bg-background',
              zoom === 'month' ? 'h-9' : 'h-12',
            )}
          >
            <div
              style={{ width: SIDEBAR_W }}
              className="sticky left-0 z-40 shrink-0 px-4 flex items-center justify-between border-r border-border bg-background text-11 font-medium text-muted-foreground"
            >
              <span>Work items</span>
              <span>Duration</span>
            </div>

            <div className="relative flex-1 bg-background" style={{ width: timelineWidth }}>
              {zoom === 'quarter' ? (
                <>
                  {quarters.map((q) => {
                    const isCurrentQuarter = todayX >= q.leftPx && todayX < q.leftPx + q.widthPx;
                    return (
                      <div
                        key={q.label}
                        style={{ left: q.leftPx, width: q.widthPx }}
                        className="absolute top-0 h-6 px-2.5 flex items-center justify-between gap-2 border-r border-border/60 text-11 truncate"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-foreground truncate">{q.rangeLabel}</span>
                          {isCurrentQuarter && (
                            <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-10 font-medium leading-none shrink-0">
                              Current
                            </span>
                          )}
                        </div>
                        <span className="text-muted-foreground shrink-0">{q.quarterTag}</span>
                      </div>
                    );
                  })}
                  <div className="absolute left-0 right-0 bottom-0 h-6 border-t border-border/40">
                    {months.map((m) => {
                      const isCurrentMonth = todayX >= m.leftPx && todayX < m.leftPx + m.widthPx;
                      return (
                        <div
                          key={m.label}
                          style={{ left: m.leftPx, width: m.widthPx }}
                          className={cn(
                            'absolute top-0 bottom-0 px-2 flex items-center justify-center border-r border-border/40 text-11 truncate',
                            isCurrentMonth ? 'bg-primary/10' : 'text-muted-foreground/80',
                          )}
                        >
                          {isCurrentMonth ? (
                            <span className="px-2 py-0.5 rounded-full bg-primary text-primary-foreground font-medium leading-none">
                              {m.shortLabel}
                            </span>
                          ) : (
                            m.shortLabel
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  {months.map((m) => {
                    const isCurrentMonth = zoom === 'month' && todayX >= m.leftPx && todayX < m.leftPx + m.widthPx;
                    return (
                      <div
                        key={m.label}
                        style={{ left: m.leftPx, width: m.widthPx }}
                        className={cn(
                          'absolute top-0 px-2.5 flex items-center border-r border-border/60 text-11 font-medium truncate',
                          isCurrentMonth ? 'bg-primary/10 text-primary font-semibold' : 'text-muted-foreground',
                          zoom === 'week' ? 'h-6' : 'bottom-0',
                        )}
                      >
                        {m.label}
                      </div>
                    );
                  })}

                  {zoom === 'week' && (
                    <div className="absolute left-0 right-0 bottom-0 h-6 border-t border-border/40">
                      {dayTicks.map((t) => (
                        <div
                          key={t.key}
                          style={{ left: t.leftPx, width: pxPerDay }}
                          className={cn(
                            'absolute top-0 bottom-0 flex items-center justify-center gap-1 text-11 border-r border-border/30',
                            t.isToday ? 'bg-primary/10' : '',
                          )}
                        >
                          <span className="text-muted-foreground/70">{t.weekday}</span>
                          <span
                            className={cn(
                              'font-mono tabular-nums',
                              t.isToday
                                ? 'px-1.5 py-0.5 rounded bg-primary text-primary-foreground font-medium leading-none'
                                : 'text-foreground/80',
                            )}
                          >
                            {t.dayNum}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Rows */}
          <div className="relative">
            {/* Vertical Gridlines + Today Highlight Band */}
            <div
              className="pointer-events-none absolute top-0 bottom-0"
              style={{
                left: SIDEBAR_W,
                width: timelineWidth,
                backgroundImage:
                  zoom === 'week'
                    ? `repeating-linear-gradient(to right, transparent 0px, transparent ${pxPerDay - 1}px, var(--border) ${pxPerDay - 1}px, var(--border) ${pxPerDay}px)`
                    : undefined,
                opacity: zoom === 'week' ? 0.45 : 1,
              }}
            >
              {months.map((m) => {
                const isCurrentMonth = zoom !== 'week' && todayX >= m.leftPx && todayX < m.leftPx + m.widthPx;
                return (
                  <div
                    key={m.label}
                    style={{ left: m.leftPx, width: isCurrentMonth ? m.widthPx : 1 }}
                    className={cn(
                      'absolute top-0 bottom-0',
                      isCurrentMonth ? 'bg-primary/[0.06] border-l border-border/60' : 'bg-border/60',
                    )}
                  />
                );
              })}
            </div>

            {virtualPadTop > 0 && <div style={{ height: virtualPadTop }} aria-hidden="true" />}
            {visibleRowIndices.map((rowIndex) => {
              const item = scheduledItems[rowIndex];
              if (!item) return null;
              const colId = resolveColumnId(item);
              const stateKey = item.stateId || item.columnId || colId;
              const stateMeta = stateMetaMap.get(stateKey) ??
                stateMetaMap.get(colId) ?? { name: 'Backlog', color: '#64748b' };
              const color = stateMeta.color;
              const rawStart = parseDate(item.startDate);
              const rawEnd = parseDate(item.dueDate);
              const hasSchedule = Boolean(rawStart || rawEnd);
              let barStart = rawStart ?? rawEnd;
              let barEnd = rawEnd ?? rawStart;

              if (barStart && barEnd && barEnd < barStart) {
                const tmp = barStart;
                barStart = barEnd;
                barEnd = tmp;
              }

              const isDragging = drag?.itemId === item.id;
              if (isDragging && barStart && barEnd) {
                if (drag.mode === 'move') {
                  barStart = addDays(drag.initialStart, drag.deltaDays);
                  barEnd = addDays(drag.initialEnd, drag.deltaDays);
                } else if (drag.mode === 'resize-start') {
                  const c = addDays(drag.initialStart, drag.deltaDays);
                  barStart = c <= drag.initialEnd ? c : drag.initialEnd;
                } else if (drag.mode === 'resize-end') {
                  const c = addDays(drag.initialEnd, drag.deltaDays);
                  barEnd = c >= drag.initialStart ? c : drag.initialStart;
                }
              }

              const barLeft = barStart ? diffDays(barStart, rangeStart) * pxPerDay : 0;
              const barSpanDays = barStart && barEnd ? Math.max(1, diffDays(barEnd, barStart) + 1) : 0;
              const barWidth = Math.max(24, barSpanDays * pxPerDay);
              const durationText = formatDuration(rawStart, rawEnd);
              const isSelected =
                selectedIds instanceof Set
                  ? selectedIds.has(item.id)
                  : Array.isArray(selectedIds)
                    ? selectedIds.includes(item.id)
                    : false;
              const isRowDragOver = dragOverRowId === item.id && draggedRowId !== item.id;

              return (
                <div
                  key={item.id}
                  style={{ height: ROW_H }}
                  onDragOver={(e) => {
                    if (!draggedRowId || draggedRowId === item.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverRowId !== item.id) setDragOverRowId(item.id);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggedRowId && draggedRowId !== item.id && onReorderItem) {
                      onReorderItem(draggedRowId, colId, rowIndex);
                    }
                    setDraggedRowId(null);
                    setDragOverRowId(null);
                  }}
                  className={cn(
                    'group/row flex transition-colors',
                    isRowDragOver && 'border-t-2 border-t-primary',
                    draggedRowId === item.id && 'opacity-50',
                    isSelected
                      ? 'bg-primary/10'
                      : focusedItemId === item.id
                        ? 'bg-primary/5'
                        : 'hover:bg-muted/60',
                  )}
                >
                  {/* Sticky Left Sidebar Cell (Checkbox + Draggable Title + Duration) */}
                  <div
                    style={{ width: SIDEBAR_W }}
                    draggable={!isReadOnly && Boolean(onReorderItem)}
                    onDragStart={(e) => {
                      if (isReadOnly || !onReorderItem) return;
                      setDraggedRowId(item.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', item.id);
                    }}
                    onDragEnd={() => {
                      setDraggedRowId(null);
                      setDragOverRowId(null);
                    }}
                    className={cn(
                      'sticky left-0 z-30 shrink-0 pl-0.5 pr-3 flex items-center justify-between gap-0.5 border-r border-border transition-colors bg-background',
                      !isReadOnly && Boolean(onReorderItem) && 'cursor-grab active:cursor-grabbing',
                      isSelected
                        ? 'bg-accent'
                        : focusedItemId === item.id
                          ? 'bg-muted'
                          : 'group-hover/row:bg-muted',
                    )}
                  >
                    {onToggleSelect && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={cn(
                          'flex items-center shrink-0 transition-opacity',
                          isSelected
                            ? 'opacity-100'
                            : 'opacity-0 group-hover/row:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100',
                        )}
                      >
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => onToggleSelect(item.id)}
                          aria-label={`Select ${item.identifier || item.title}`}
                        />
                      </div>
                    )}
                    <Button
                      type="button"
                      onClick={() => onEditItem?.(item)}
                      variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer outline-none group/title"
                    >
                      {item.identifier && (
                        <span className="font-mono text-11 text-muted-foreground tabular-nums shrink-0">
                          {item.identifier}
                        </span>
                      )}
                      <span className="text-12 font-medium text-foreground truncate">
                        {item.title}
                      </span>
                    </Button>

                    {durationText && (
                      <Button
                        type="button"
                        onClick={() => {
                          if (barStart) {
                            setFocusedItemId(item.id);
                            scrollToX(barLeft);
                          }
                        }}
                        variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent text-11 font-mono tabular-nums text-muted-foreground hover:text-foreground shrink-0 cursor-pointer transition-colors"
                      >
                        {durationText}
                      </Button>
                    )}
                  </div>

                  {/* Timeline Track Cell */}
                  <div
                    style={{ width: timelineWidth }}
                    onMouseMove={(e) => {
                      if (hasSchedule || isReadOnly || !onUpdateItem) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const dayOffset = Math.max(0, Math.floor((e.clientX - rect.left) / pxPerDay));
                      setHoverAdd((prev) =>
                        prev?.itemId === item.id && prev.dayOffset === dayOffset
                          ? prev
                          : { itemId: item.id, dayOffset },
                      );
                    }}
                    onMouseLeave={() => {
                      if (hoverAdd?.itemId === item.id) setHoverAdd(null);
                    }}
                    className="relative flex-1"
                  >
                    {/* Hover [+] Button for unscheduled rows */}
                    {!hasSchedule && hoverAdd?.itemId === item.id && !isReadOnly && onUpdateItem && (
                      <Button
                        type="button"
                        onClick={() => handleScheduleAtDay(item, hoverAdd.dayOffset)}
                        style={{ left: hoverAdd.dayOffset * pxPerDay }}
                        title="Schedule work item"
                        variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent absolute top-1.5 z-20 size-7 rounded-md border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center shadow-xs cursor-pointer transition-colors"
                      >
                        <Plus className="size-3.5" />
                      </Button>
                    )}

                    {/* Scheduled Bar */}
                    {barStart && barEnd && (
                      <div
                        style={{ left: barLeft, width: barWidth }}
                        onMouseEnter={() => setHoveredBarId(item.id)}
                        onMouseLeave={() => setHoveredBarId((prev) => (prev === item.id ? null : prev))}
                        className={cn(
                          'group/bar absolute top-1.5 bottom-1.5',
                          isDragging ? 'z-30' : hoveredBarId === item.id ? 'z-25' : 'z-15',
                        )}
                      >
                        <div
                          style={getTimelineBarStyle(item, barEnd, today)}
                          onPointerDown={(e) => {
                            if (isReadOnly || !onUpdateItem) return;
                            e.stopPropagation();
                            setHoveredBarId(null);
                            setDrag({
                              itemId: item.id,
                              mode: 'move',
                              originX: e.clientX,
                              initialStart: barStart!,
                              initialEnd: barEnd!,
                              deltaDays: 0,
                            });
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (didDragRef.current) {
                              didDragRef.current = false;
                              return;
                            }
                            onEditItem?.(item);
                          }}
                          className={cn(
                            'relative h-full w-full rounded-md border flex items-center px-2 gap-1.5 overflow-hidden transition-shadow cursor-pointer',
                            isDragging && 'shadow-overlay',
                          )}
                        >
                          {/* Left Resize Handle */}
                          {!isReadOnly && onUpdateItem && (
                            <div
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setHoveredBarId(null);
                                setDrag({
                                  itemId: item.id,
                                  mode: 'resize-start',
                                  originX: e.clientX,
                                  initialStart: barStart!,
                                  initialEnd: barEnd!,
                                  deltaDays: 0,
                                });
                              }}
                              className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize"
                            />
                          )}

                          <span className="text-11 font-medium text-foreground truncate">
                            {item.title}
                          </span>

                          {/* Right Resize Handle */}
                          {!isReadOnly && onUpdateItem && (
                            <div
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                setHoveredBarId(null);
                                setDrag({
                                  itemId: item.id,
                                  mode: 'resize-end',
                                  originX: e.clientX,
                                  initialStart: barStart!,
                                  initialEnd: barEnd!,
                                  deltaDays: 0,
                                });
                              }}
                              className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize"
                            />
                          )}
                        </div>

                        {/* Live Date Pill while dragging/resizing */}
                        {isDragging && (
                          <div className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 px-2 py-0.5 rounded bg-primary/10 border border-primary/20 text-11 font-mono tabular-nums text-foreground whitespace-nowrap shadow-xs">
                            {drag.mode === 'resize-start'
                              ? formatFullDate(barStart)
                              : formatFullDate(barEnd)}
                          </div>
                        )}

                        {/* Hover Card (CSS-only group-hover/bar for zero re-render) */}
                        {!isDragging && (
                          <div className="hidden group-hover/bar:block pointer-events-none absolute left-0 top-full mt-1.5 w-64 p-2.5 rounded-lg border border-border bg-popover shadow-overlay space-y-1.5 z-40">
                            <div className="flex items-center justify-between gap-2 text-11 text-muted-foreground">
                              <span className="font-mono tabular-nums">
                                {item.identifier || ''}
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <StatusIcon
                                  title={stateMeta.name}
                                  color={color}
                                  className="size-3.5 shrink-0"
                                />
                                <span>{stateMeta.name}</span>
                              </span>
                            </div>
                            <p className="text-12 font-medium text-foreground line-clamp-2">
                              {item.title}
                            </p>
                            <div className="flex items-center gap-1.5 text-11 font-mono tabular-nums text-muted-foreground">
                              <Calendar className="size-3 shrink-0" />
                              <span>
                                {formatFullDate(barStart)} – {formatFullDate(barEnd)}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {virtualPadBottom > 0 && <div style={{ height: virtualPadBottom }} aria-hidden="true" />}

            {/* Bottom Add Row */}
            {!isReadOnly && onAddItem && (
              <div className="flex h-9">
                <div
                  style={{ width: SIDEBAR_W }}
                  className="sticky left-0 z-20 shrink-0 px-3.5 flex items-center border-r border-border bg-background"
                >
                  <Button
                    type="button"
                    onClick={() => onAddItem(columns[0]?.id ?? '')}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1.5 text-12 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    <span>New work item</span>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

export default TimelineView;
