'use client';

import React from 'react';
import { Tag, User } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { StatusIcon } from '@/shared/components/icons';
import {
  buildItemTree,
  compareItems,
  ItemHelpers,
  MemberHelpers,
  resolveColumnId,
} from '@/features/projects/project-id/work-items/utils/item';
import {
  GROUP_HEADER_HEIGHT,
  ROW_HEIGHT,
} from '@/features/projects/project-id/work-items/utils/timeline';
import { renderPriorityIcon } from '../TableView';
import type {
  Column,
  DisplayOptions,
  Item,
  ItemCardLabel,
  Label,
  Priority,
  ProjectMember,
} from '@/features/projects/project-id/work-items/types/item.types';

export type TimelineRowElement =
  | {
      type: 'group';
      key: string;
      title: string;
      count: number;
      scheduledCount: number;
      icon: React.ReactNode;
      isCollapsed: boolean;
      y: number;
    }
  | {
      type: 'item';
      rowKey: string;
      item: Item;
      isSubItem: boolean;
      hasChildren: boolean;
      isChildrenExpanded: boolean;
      y: number;
    };

export function resolveItemStateColumn(
  item: Item,
  stateList: Column[]
): Column | undefined {
  const rawRecord = item as Record<string, unknown>;
  const targetId =
    item.columnId ||
    (typeof rawRecord.stateId === 'string' ? rawRecord.stateId : undefined) ||
    item.state?.id;
  if (!targetId) return undefined;
  return stateList.find(
    (col) => col.id === targetId || resolveColumnId(col) === targetId
  );
}

interface BuildTimelineRowsParams {
  items: Item[];
  stateList: Column[];
  members: ProjectMember[];
  labels?: Label[];
  labelMap?: Map<string, ItemCardLabel>;
  displayOptions?: DisplayOptions;
  collapsedParentIds: Set<string>;
  collapsedGroupKeys: Set<string>;
  showScheduledOnly: boolean;
}

export function buildTimelineRowsLayout({
  items,
  stateList,
  members,
  labels = [],
  labelMap,
  displayOptions,
  collapsedParentIds,
  collapsedGroupKeys,
  showScheduledOnly,
}: BuildTimelineRowsParams): {
  visibleRowElements: TimelineRowElement[];
  rowYMap: Map<string, number>;
  totalContentHeight: number;
} {
  const showChildWorkItems = displayOptions?.showChildWorkItems ?? true;
  const orderBy = displayOptions?.orderBy ?? 'manual';
  const orderDirection = displayOptions?.orderDirection ?? 'asc';
  const groupBy = displayOptions?.groupBy ?? 'none';
  const showEmptyGroups = displayOptions?.showEmptyGroups ?? true;

  const baseItems = showScheduledOnly
    ? items.filter((it) => Boolean(it.startDate || it.dueDate))
    : items;

  const resolvedLabelMap = buildResolvedLabelMap(labels, labelMap, baseItems);

  const sortList = (list: Item[]): Item[] => {
    const copy = [...list];
    if (orderBy === 'manual') {
      copy.sort((a, b) => {
        const rankDiff = (a.rank ?? 0) - (b.rank ?? 0);
        if (rankDiff !== 0) return orderDirection === 'desc' ? -rankDiff : rankDiff;
        return compareItems(a, b, 'identifier', orderDirection, stateList);
      });
      return copy;
    }
    copy.sort((a, b) => compareItems(a, b, orderBy, orderDirection, stateList));
    return copy;
  };

  const toTreeRows = (list: Item[]) =>
    buildItemTree(sortList(list), { showChildWorkItems, collapsedParentIds });

  const yMap = new Map<string, number>();
  const rows: TimelineRowElement[] = [];
  let currentY = 0;

  if (!groupBy || groupBy === 'none') {
    const treeRows = toTreeRows(baseItems);
    for (const row of treeRows) {
      yMap.set(row.item.id, currentY + ROW_HEIGHT / 2);
      rows.push({
        type: 'item',
        rowKey: `flat@@${row.item.id}`,
        item: row.item,
        isSubItem: row.isSubItem,
        hasChildren: row.hasChildren,
        isChildrenExpanded: row.isChildrenExpanded,
        y: currentY,
      });
      currentY += ROW_HEIGHT;
    }

    return {
      visibleRowElements: rows,
      rowYMap: yMap,
      totalContentHeight: Math.max(currentY + 32, 360),
    };
  }

  interface TimelineGroupBucket {
    key: string;
    title: string;
    icon: React.ReactNode;
    items: Item[];
  }

  const buckets: TimelineGroupBucket[] = [];

  if (groupBy === 'priority') {
    const configs: Array<{ key: Priority; title: string }> = [
      { key: 'urgent', title: 'Urgent' },
      { key: 'high', title: 'High' },
      { key: 'medium', title: 'Medium' },
      { key: 'low', title: 'Low' },
      { key: 'none', title: 'No priority' },
    ];
    for (const cfg of configs) {
      buckets.push({
        key: cfg.key,
        title: cfg.title,
        icon: renderPriorityIcon(cfg.key),
        items: baseItems.filter(
          (it) => (it.priority || 'none').toLowerCase() === cfg.key
        ),
      });
    }
  } else if (groupBy === 'assignee') {
    const knownUserIds = new Set<string>();
    for (const m of members) {
      const userId = MemberHelpers.resolveUserId(m);
      if (!userId || knownUserIds.has(userId)) continue;
      knownUserIds.add(userId);
      const name = MemberHelpers.resolveDisplayName(m, 'Member');
      const avatar = MemberHelpers.resolveAvatar(m);
      buckets.push({
        key: userId,
        title: name,
        icon: (
          <Avatar className="size-4 shrink-0">
            <AvatarImage src={avatar} />
            <AvatarFallback className="text-9 font-medium bg-muted">
              {name.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        ),
        items: baseItems.filter((it) => ItemHelpers.resolveAssigneeIds(it).includes(userId)),
      });
    }
    for (const it of baseItems) {
      for (const userId of ItemHelpers.resolveAssigneeIds(it)) {
        if (knownUserIds.has(userId)) continue;
        knownUserIds.add(userId);
        const resolved = ItemHelpers.resolveAssignees(it, members).find((u) => u.id === userId);
        const name = resolved?.name || 'Member';
        buckets.push({
          key: userId,
          title: name,
          icon: (
            <Avatar className="size-4 shrink-0">
              <AvatarImage src={resolved?.avatar || undefined} />
              <AvatarFallback className="text-9 font-medium bg-muted">
                {name.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          ),
          items: baseItems.filter((cand) => ItemHelpers.resolveAssigneeIds(cand).includes(userId)),
        });
      }
    }
    buckets.push({
      key: '__unassigned__',
      title: 'Unassigned',
      icon: <User className="size-3.5 shrink-0 text-muted-foreground" />,
      items: baseItems.filter((it) => ItemHelpers.resolveAssigneeIds(it).length === 0),
    });
  } else if (groupBy === 'createdBy') {
    const knownAuthorIds = new Set<string>();
    for (const m of members) {
      const userId = MemberHelpers.resolveUserId(m);
      if (!userId || knownAuthorIds.has(userId)) continue;
      knownAuthorIds.add(userId);
      const name = MemberHelpers.resolveDisplayName(m, 'Member');
      const avatar = MemberHelpers.resolveAvatar(m);
      buckets.push({
        key: userId,
        title: name,
        icon: (
          <Avatar className="size-4 shrink-0">
            <AvatarImage src={avatar} />
            <AvatarFallback className="text-9 font-medium bg-muted">
              {name.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        ),
        items: baseItems.filter(
          (it) => (ItemHelpers.resolveAuthorId(it) || '') === userId
        ),
      });
    }
    const unknownAuthorItems = baseItems.filter(
      (it) => !ItemHelpers.resolveAuthorId(it) || !knownAuthorIds.has(ItemHelpers.resolveAuthorId(it)!)
    );
    if (unknownAuthorItems.length > 0) {
      buckets.push({
        key: '__unknown_author__',
        title: 'Unknown Author',
        icon: <User className="size-3.5 shrink-0 text-muted-foreground" />,
        items: unknownAuthorItems,
      });
    }
  } else if (groupBy === 'labels') {
    for (const l of resolvedLabelMap.values()) {
      buckets.push({
        key: l.id,
        title: l.name,
        icon: l.color ? (
          <span
            className="size-2.5 rounded-full shrink-0"
            style={{ backgroundColor: l.color }}
          />
        ) : (
          <Tag className="size-3.5 shrink-0 text-muted-foreground" />
        ),
        items: baseItems.filter((it) =>
          ItemHelpers.resolveLabels(it, resolvedLabelMap).some((il) => il.id === l.id)
        ),
      });
    }
    buckets.push({
      key: '__no_label__',
      title: 'No label',
      icon: <Tag className="size-3.5 shrink-0 text-muted-foreground" />,
      items: baseItems.filter(
        (it) => ItemHelpers.resolveLabels(it, resolvedLabelMap).length === 0
      ),
    });
  } else {
    // Group by State
    const matchedIds = new Set<string>();
    for (const col of stateList) {
      const colId = resolveColumnId(col);
      const colColor = col.color || col.accentColor || '#6B7280';
      const colTitle = col.title || col.name || 'Group';
      const groupItems = baseItems.filter((it) => {
        const resolved = resolveItemStateColumn(it, stateList);
        const match = resolved ? resolveColumnId(resolved) === colId : false;
        if (match) matchedIds.add(it.id);
        return match;
      });
      buckets.push({
        key: colId,
        title: colTitle,
        icon: (
          <StatusIcon
            id={colId}
            title={colTitle}
            group={col.group || col.slug || colTitle}
            color={colColor}
            className="size-3.5 shrink-0"
          />
        ),
        items: groupItems,
      });
    }
    const unmatched = baseItems.filter((it) => !matchedIds.has(it.id));
    if (unmatched.length > 0) {
      buckets.push({
        key: '__unassigned_state__',
        title: 'Other',
        icon: (
          <StatusIcon
            title="Backlog"
            group="backlog"
            color="#6B7280"
            className="size-3.5 shrink-0"
          />
        ),
        items: unmatched,
      });
    }
  }

  for (const bucket of buckets) {
    if (!showEmptyGroups && bucket.items.length === 0) continue;
    const isCollapsed = collapsedGroupKeys.has(bucket.key);
    const scheduledCount = bucket.items.filter((it) =>
      Boolean(it.startDate || it.dueDate)
    ).length;

    rows.push({
      type: 'group',
      key: bucket.key,
      title: bucket.title,
      count: bucket.items.length,
      scheduledCount,
      icon: bucket.icon,
      isCollapsed,
      y: currentY,
    });
    currentY += GROUP_HEADER_HEIGHT;

    if (!isCollapsed && bucket.items.length > 0) {
      const treeRows = toTreeRows(bucket.items);
      for (const row of treeRows) {
        if (!yMap.has(row.item.id)) {
          yMap.set(row.item.id, currentY + ROW_HEIGHT / 2);
        }
        rows.push({
          type: 'item',
          rowKey: `${bucket.key}@@${row.item.id}`,
          item: row.item,
          isSubItem: row.isSubItem,
          hasChildren: row.hasChildren,
          isChildrenExpanded: row.isChildrenExpanded,
          y: currentY,
        });
        currentY += ROW_HEIGHT;
      }
    }
  }

  return {
    visibleRowElements: rows,
    rowYMap: yMap,
    totalContentHeight: Math.max(currentY + 32, 360),
  };
}

function buildResolvedLabelMap(
  labels: Label[],
  labelMap: Map<string, ItemCardLabel> | undefined,
  items: Item[]
): Map<string, ItemCardLabel> {
  const map = new Map<string, ItemCardLabel>();
  if (labelMap) {
    for (const [k, v] of labelMap.entries()) map.set(k, v);
  }
  for (const l of labels) {
    if (l?.id && !map.has(l.id)) {
      map.set(l.id, { id: l.id, name: l.name, color: l.color });
    }
  }
  for (const item of items) {
    for (const l of ItemHelpers.resolveLabels(item, map)) {
      if (l.id && !map.has(l.id)) {
        map.set(l.id, l);
      }
    }
  }
  return map;
}
