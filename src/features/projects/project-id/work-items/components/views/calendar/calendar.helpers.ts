import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import type {
  CalendarLayoutMode,
  Column,
  DisplayOptions,
  Item,
} from '@/features/projects/project-id/work-items/types/item.types';
import { compareItems } from '@/features/projects/project-id/work-items/utils/item';

export type { CalendarLayoutMode };

export const DATE_KEY_FORMAT = 'yyyy-MM-dd';
export const WEEK_DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const SUNDAY_FIRST_WEEK_DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isMidnightDueDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T00:00(?::00(?:\.000)?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(
    value,
  );
}

export function getCalendarDateKey(dueDate?: string | null): string | null {
  if (!dueDate) return null;
  if (DATE_KEY_PATTERN.test(dueDate)) return dueDate;

  const [datePart] = dueDate.split('T');
  const parsedDate = new Date(dueDate);

  if (isMidnightDueDate(dueDate) && DATE_KEY_PATTERN.test(datePart)) {
    return datePart;
  }

  if (Number.isNaN(parsedDate.getTime())) {
    return DATE_KEY_PATTERN.test(datePart) ? datePart : null;
  }

  return format(parsedDate, DATE_KEY_FORMAT);
}

export function createCalendarDueDate(dateKey: string): string {
  return `${dateKey}T00:00:00.000Z`;
}

export function parseCalendarKeyNoon(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function computeCalendarDays(
  currentMonth: Date,
  layoutMode: CalendarLayoutMode,
  weekStartsOn: 0 | 1,
): Date[] {
  if (layoutMode === 'week') {
    const weekStart = startOfWeek(currentMonth, { weekStartsOn });
    const weekEnd = endOfWeek(currentMonth, { weekStartsOn });
    return eachDayOfInterval({ start: weekStart, end: weekEnd });
  }
  const monthStart = startOfMonth(currentMonth);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn });
  const calendarEnd = endOfWeek(endOfMonth(currentMonth), { weekStartsOn });
  return eachDayOfInterval({ start: calendarStart, end: calendarEnd });
}

export function groupCalendarWeeks(calendarDays: Date[]): Date[][] {
  const weeks: Date[][] = [];
  for (let i = 0; i < calendarDays.length; i += 7) {
    weeks.push(calendarDays.slice(i, i + 7));
  }
  return weeks;
}

export function groupSingleDayItems(
  items: Item[],
  columns: Column[],
  displayOptions?: DisplayOptions,
): Map<string, Item[]> {
  const singleDay = new Map<string, Item[]>();

  items.forEach((item) => {
    const dueKey = getCalendarDateKey(item.dueDate);
    const startKey = getCalendarDateKey(item.startDate);
    const targetKey = dueKey || startKey;

    if (targetKey) {
      if (!singleDay.has(targetKey)) singleDay.set(targetKey, []);
      singleDay.get(targetKey)!.push(item);
    }
  });

  if (displayOptions?.orderBy) {
    for (const list of singleDay.values()) {
      list.sort((a, b) =>
        compareItems(a, b, displayOptions.orderBy, displayOptions.orderDirection, columns),
      );
    }
  }

  return singleDay;
}
