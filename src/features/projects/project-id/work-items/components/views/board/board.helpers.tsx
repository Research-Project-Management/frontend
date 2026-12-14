'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import { Tag, User } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { cn } from '@/shared/lib/utils';
import {
  GROUP_DEFAULT_COLORS,
  ItemHelpers,
  MemberHelpers,
  PRIORITY_THEME_COLORS,
  getItemBucketKeys,
  resolveColumnId,
} from '@/features/projects/project-id/work-items/utils/item';
import type {
  Column as ColumnType,
  DisplayOptions,
  Item,
  ItemCardLabel,
  ProjectMember,
  SwimlaneDef,
} from '@/features/projects/project-id/work-items/types/item.types';

export interface SwimlaneWithItems extends SwimlaneDef {
  itemsByColumn: Map<string, Item[]>;
  count: number;
  completedCount: number;
}

export function ModuleGridIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={cn('size-3.5 shrink-0', className)}>
      <rect x="2" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <rect x="9" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <rect x="2" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
      <rect x="9" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function CollapseColumnIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={cn('size-3.5 shrink-0', className)}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 6.5h4v-4M6.5 6.5L2 2M13.5 9.5h-4v4M9.5 9.5L14 14" />
    </svg>
  );
}

export function ExpandColumnIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={cn('size-3.5 shrink-0', className)}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6.5 2.5h-4v4M2.5 2.5L7 7M9.5 13.5h4v-4M13.5 13.5L9 9" />
    </svg>
  );
}

export function useScrollActivityAttribute(timeoutMs = 700) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return useCallback(
    (e: React.UIEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      const el = e.currentTarget;
      targetRef.current = el;
      if (el.dataset.scrolling !== 'true') {
        el.dataset.scrolling = 'true';
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        if (targetRef.current) {
          delete targetRef.current.dataset.scrolling;
        }
      }, timeoutMs);
    },
    [timeoutMs],
  );
}

function buildMemberSwimlaneDefs(
  members: ProjectMember[],
  fallbackId: string,
  fallbackTitle: string,
): SwimlaneDef[] {
  const memberLanes: SwimlaneDef[] = members.map((m, idx) => {
    const userId = MemberHelpers.resolveUserId(m, `member-${idx}`);
    const name = MemberHelpers.resolveDisplayName(m, 'Member');
    const avatar = MemberHelpers.resolveAvatar(m);
    return {
      id: userId,
      title: name,
      color: GROUP_DEFAULT_COLORS.assignee,
      icon: (
        <Avatar className="size-4 shrink-0">
          <AvatarImage src={avatar || undefined} />
          <AvatarFallback className="text-9">{name.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
      ),
    };
  });
  return [
    ...memberLanes,
    {
      id: fallbackId,
      title: fallbackTitle,
      color: GROUP_DEFAULT_COLORS.unassigned,
      icon: <User className="size-3.5 text-foreground shrink-0" />,
    },
  ];
}

function resolveSwimlaneDefs(
  subGroupBy: string,
  members: ProjectMember[],
  items: Item[],
  labelMap?: Map<string, { name?: string; color?: string }>,
): SwimlaneDef[] {
  if (subGroupBy === 'priority') {
    return [
      { id: 'urgent', title: 'Urgent', color: PRIORITY_THEME_COLORS.urgent },
      { id: 'high', title: 'High', color: PRIORITY_THEME_COLORS.high },
      { id: 'medium', title: 'Medium', color: PRIORITY_THEME_COLORS.medium },
      { id: 'low', title: 'Low', color: PRIORITY_THEME_COLORS.low },
      { id: 'none', title: 'No Priority', color: PRIORITY_THEME_COLORS.none },
    ];
  }
  if (subGroupBy === 'assignee') {
    return buildMemberSwimlaneDefs(members, '__unassigned__', 'Unassigned');
  }
  if (subGroupBy === 'createdBy') {
    return buildMemberSwimlaneDefs(members, '__unknown_author__', 'Unknown Author');
  }
  if (subGroupBy === 'labels') {
    const allLabels = new Set<string>();
    items.forEach((t) => {
      if (!Array.isArray(t.labels)) return;
      t.labels.forEach((lbl: string | { id?: string; name?: string }) => {
        const str = typeof lbl === 'string' ? lbl : lbl?.name || lbl?.id;
        if (str) allLabels.add(str);
      });
    });
    const labelLanes: SwimlaneDef[] = Array.from(allLabels).map((lbl) => {
      const meta = labelMap?.get(lbl);
      return {
        id: lbl,
        title: meta?.name || lbl,
        color: meta?.color || GROUP_DEFAULT_COLORS.label,
        icon: <Tag className="size-3.5 text-foreground shrink-0" />,
      };
    });
    return [
      ...labelLanes,
      {
        id: '__no_label__',
        title: 'No Label',
        color: GROUP_DEFAULT_COLORS.noLabel,
        icon: <Tag className="size-3.5 text-foreground shrink-0" />,
      },
    ];
  }
  return [];
}

export function buildBoardSwimlanes(params: {
  isSwimlanesActive: boolean;
  subGroupBy: string;
  members: ProjectMember[];
  columns: ColumnType[];
  projectStates?: ColumnType[];
  items: Item[];
  labelMap?: Map<string, ItemCardLabel>;
  displayOptions?: DisplayOptions;
}): SwimlaneWithItems[] {
  const {
    isSwimlanesActive,
    subGroupBy,
    members,
    columns,
    projectStates,
    items,
    labelMap,
    displayOptions,
  } = params;
  if (!isSwimlanesActive) return [];

  const defs = resolveSwimlaneDefs(subGroupBy, members, items, labelMap);
  if (defs.length === 0) return [];

  const columnIds = columns.map((c) => resolveColumnId(c));
  const statePool = projectStates || columns;

  const laneAccumulators = new Map<
    string,
    {
      lane: SwimlaneDef;
      itemsByColumn: Map<string, Item[]>;
      seenIds: Set<string>;
      count: number;
      completedCount: number;
    }
  >();

  for (const lane of defs) {
    const bucket = new Map<string, Item[]>();
    for (const cid of columnIds) {
      bucket.set(cid, []);
    }
    laneAccumulators.set(lane.id, {
      lane,
      itemsByColumn: bucket,
      seenIds: new Set<string>(),
      count: 0,
      completedCount: 0,
    });
  }

  for (const t of items) {
    const itemLaneIds = getItemBucketKeys(t, subGroupBy, labelMap);
    const colKeys = getItemBucketKeys(t, displayOptions?.groupBy, labelMap);
    const isDone = ItemHelpers.isCompleted(t, statePool);

    for (const laneId of itemLaneIds) {
      const acc = laneAccumulators.get(laneId);
      if (!acc) continue;

      if (!acc.seenIds.has(t.id)) {
        acc.seenIds.add(t.id);
        acc.count++;
        if (isDone) acc.completedCount++;
      }

      for (const colKey of colKeys) {
        const colId = colKey || t.columnId || columnIds[0] || 'backlog';
        const list = acc.itemsByColumn.get(colId);
        if (list) {
          list.push(t);
        } else {
          acc.itemsByColumn.set(colId, [t]);
        }
      }
    }
  }

  const result = defs.map((lane) => {
    const acc = laneAccumulators.get(lane.id)!;
    return {
      ...lane,
      itemsByColumn: acc.itemsByColumn,
      count: acc.count,
      completedCount: acc.completedCount,
    };
  });

  if (displayOptions?.showEmptyGroups === false) {
    const filtered = result.filter((l) => l.count > 0);
    return filtered.length > 0 ? filtered : result;
  }

  return result;
}
