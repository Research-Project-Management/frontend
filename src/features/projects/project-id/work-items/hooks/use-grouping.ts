'use client';

import { useMemo } from 'react';
import type { Column, Item, ProjectMember } from '@/features/projects/project-id/work-items/types/item.types';
import {
  resolveColumnId,
  getItemBucketKeys,
  ItemHelpers,
  MemberHelpers,
  PRIORITY_THEME_COLORS,
  GROUP_DEFAULT_COLORS,
} from '@/features/projects/project-id/work-items/utils/item';

import type { UseGroupingOptions } from '@/features/projects/project-id/work-items/types/item.types';

export type { UseGroupingOptions };

export function useGrouping({
  items,
  columns,
  members = [],
  labels = [],
  labelMap: propLabelMap,
  viewMode = 'board',
  displayOptions,
}: UseGroupingOptions) {
  const effectiveGroupBy = useMemo(() => {
    const gb = displayOptions?.groupBy;
    return gb && ['state', 'priority', 'assignee', 'labels', 'none', 'createdBy'].includes(gb)
      ? gb
      : 'state';
  }, [displayOptions?.groupBy]);

  const resolvedLabelMap = useMemo(() => {
    if (propLabelMap && propLabelMap.size > 0) return propLabelMap;
    const map = new Map<string, { id: string; name: string; color?: string }>();
    for (const l of labels) {
      if (l?.id) {
        map.set(l.id, { id: l.id, name: l.name, color: l.color || GROUP_DEFAULT_COLORS.label });
      }
    }
    return map;
  }, [propLabelMap, labels]);

  // Hydrate parent childWorkItems from full items list & apply view-specific sub-item visibility
  const visibleItemsForGrouping = useMemo(() => {
    if (!Array.isArray(items) || items.length === 0) return [];

    const showChildren = displayOptions?.showChildWorkItems ?? (viewMode !== 'board' && viewMode !== 'calendar');

    const childrenByParent = new Map<string, Item[]>();
    const parentIdsPresent = new Set<string>();
    for (const it of items) {
      if (it?.id) parentIdsPresent.add(it.id);
    }
    for (const it of items) {
      const pId = ItemHelpers.resolveParentId(it);
      if (pId && pId !== it.id && parentIdsPresent.has(pId)) {
        const list = childrenByParent.get(pId) || [];
        list.push(it);
        childrenByParent.set(pId, list);
      }
    }

    const hydrated = items.map((it) => {
      const discovered = childrenByParent.get(it.id);
      if (!discovered || discovered.length === 0) return it;
      const existing = Array.isArray(it.childWorkItems) ? it.childWorkItems : [];
      const seen = new Set(existing.map((c) => c.id));
      const merged = [...existing];
      for (const child of discovered) {
        if (!seen.has(child.id)) {
          seen.add(child.id);
          merged.push(child);
        }
      }
      if (merged.length === existing.length) return it;
      return {
        ...it,
        childWorkItems: merged,
        subItems: merged,
      };
    });

    if (!showChildren) {
      return hydrated.filter((it) => !ItemHelpers.isChildItem(it));
    }

    if (viewMode === 'list') {
      // In ListView, children whose parent is present are rendered nested under their parent row
      return hydrated.filter((it) => {
        const pId = ItemHelpers.resolveParentId(it);
        if (!pId || pId === it.id) return true;
        return !parentIdsPresent.has(pId);
      });
    }

    return hydrated;
  }, [items, displayOptions?.showChildWorkItems, viewMode]);

  // Build Columns based on GroupBy
  const activeColumns = useMemo<Column[]>(() => {
    const groupBy = effectiveGroupBy;
    if (groupBy === 'priority') {
      return [
        { id: 'urgent', name: 'Urgent', title: 'Urgent', color: PRIORITY_THEME_COLORS.urgent, accentColor: PRIORITY_THEME_COLORS.urgent, group: 'unstarted', sequence: 0, isDefault: false },
        { id: 'high', name: 'High', title: 'High', color: PRIORITY_THEME_COLORS.high, accentColor: PRIORITY_THEME_COLORS.high, group: 'unstarted', sequence: 1, isDefault: false },
        { id: 'medium', name: 'Medium', title: 'Medium', color: PRIORITY_THEME_COLORS.medium, accentColor: PRIORITY_THEME_COLORS.medium, group: 'unstarted', sequence: 2, isDefault: false },
        { id: 'low', name: 'Low', title: 'Low', color: PRIORITY_THEME_COLORS.low, accentColor: PRIORITY_THEME_COLORS.low, group: 'unstarted', sequence: 3, isDefault: false },
        { id: 'none', name: 'No Priority', title: 'No Priority', color: PRIORITY_THEME_COLORS.none, accentColor: PRIORITY_THEME_COLORS.none, group: 'unstarted', sequence: 4, isDefault: false },
      ];
    }
    if (groupBy === 'assignee') {
      const seenUserIds = new Set<string>();
      const memberCols: Column[] = [];
      (members || []).forEach((m, idx) => {
        const userId = MemberHelpers.resolveUserId(m, `member-${idx}`);
        if (!userId || seenUserIds.has(userId)) return;
        seenUserIds.add(userId);
        const name = MemberHelpers.resolveDisplayName(m, 'Member');
        memberCols.push({
          id: userId,
          name,
          title: name,
          color: GROUP_DEFAULT_COLORS.assignee,
          accentColor: GROUP_DEFAULT_COLORS.assignee,
          group: 'unstarted',
          sequence: memberCols.length,
          isDefault: false,
        });
      });

      for (const item of visibleItemsForGrouping) {
        const itemAssignees = ItemHelpers.resolveAssignees(item, members);
        for (const a of itemAssignees) {
          if (a.id && !seenUserIds.has(a.id)) {
            seenUserIds.add(a.id);
            const name = a.name || 'Member';
            memberCols.push({
              id: a.id,
              name,
              title: name,
              color: GROUP_DEFAULT_COLORS.assignee,
              accentColor: GROUP_DEFAULT_COLORS.assignee,
              group: 'unstarted',
              sequence: memberCols.length,
              isDefault: false,
            });
          }
        }
      }

      return [
        ...memberCols,
        { id: '__unassigned__', name: 'Unassigned', title: 'Unassigned', color: GROUP_DEFAULT_COLORS.unassigned, accentColor: GROUP_DEFAULT_COLORS.unassigned, group: 'backlog', sequence: 999, isDefault: false },
      ];
    }
    if (groupBy === 'labels') {
      const seenLabelIds = new Set<string>();
      const labelCols: Column[] = [];
      (labels || []).forEach((l: { id?: string; name?: string; title?: string; color?: string }, idx: number) => {
        const id = l.id || l.name || `label-${idx}`;
        if (!id || seenLabelIds.has(id)) return;
        seenLabelIds.add(id);
        const name = l.name || l.title || 'Label';
        const color = l.color || GROUP_DEFAULT_COLORS.label;
        labelCols.push({
          id,
          name,
          title: name,
          color,
          accentColor: color,
          group: 'unstarted',
          sequence: labelCols.length,
          isDefault: false,
        });
      });

      for (const item of visibleItemsForGrouping) {
        const resolved = ItemHelpers.resolveLabels(item, resolvedLabelMap);
        for (const l of resolved) {
          if (l.id && !seenLabelIds.has(l.id)) {
            seenLabelIds.add(l.id);
            labelCols.push({
              id: l.id,
              name: l.name,
              title: l.name,
              color: l.color,
              accentColor: l.color,
              group: 'unstarted',
              sequence: labelCols.length,
              isDefault: false,
            });
          }
        }
      }

      return [
        ...labelCols,
        { id: '__no_label__', name: 'No Label', title: 'No Label', color: GROUP_DEFAULT_COLORS.noLabel, accentColor: GROUP_DEFAULT_COLORS.noLabel, group: 'backlog', sequence: 999, isDefault: false },
      ];
    }
    if (groupBy === 'createdBy') {
      const seenAuthorIds = new Set<string>();
      const authorCols: Column[] = [];
      (members || []).forEach((m: ProjectMember | { id?: string; userId?: string; name?: string; user?: { id?: string; name?: string } }, idx: number) => {
        const userId = MemberHelpers.resolveUserId(m, `author-${idx}`);
        if (!userId || seenAuthorIds.has(userId)) return;
        seenAuthorIds.add(userId);
        const name = MemberHelpers.resolveDisplayName(m, 'Member');
        authorCols.push({
          id: userId,
          name,
          title: name,
          color: GROUP_DEFAULT_COLORS.createdBy,
          accentColor: GROUP_DEFAULT_COLORS.createdBy,
          group: 'unstarted',
          sequence: authorCols.length,
          isDefault: false,
        });
      });

      for (const item of visibleItemsForGrouping) {
        const authorId = ItemHelpers.resolveAuthorId(item);
        if (authorId && !seenAuthorIds.has(authorId)) {
          seenAuthorIds.add(authorId);
          const authorName =
            (item.author && typeof item.author === 'object' ? item.author.name : undefined) ||
            (item.createdBy && typeof item.createdBy === 'object' ? item.createdBy.name : undefined) ||
            'Author';
          authorCols.push({
            id: authorId,
            name: authorName,
            title: authorName,
            color: GROUP_DEFAULT_COLORS.createdBy,
            accentColor: GROUP_DEFAULT_COLORS.createdBy,
            group: 'unstarted',
            sequence: authorCols.length,
            isDefault: false,
          });
        }
      }

      return [
        ...authorCols,
        { id: '__unknown_author__', name: 'Unknown Author', title: 'Unknown Author', color: GROUP_DEFAULT_COLORS.unknown, accentColor: GROUP_DEFAULT_COLORS.unknown, group: 'backlog', sequence: 999, isDefault: false },
      ];
    }
    if (groupBy === 'none') {
      return [
        { id: '__all__', name: 'All Work Items', title: 'All Work Items', color: GROUP_DEFAULT_COLORS.all, accentColor: GROUP_DEFAULT_COLORS.all, group: 'unstarted', sequence: 0, isDefault: true },
      ];
    }
    return columns;
  }, [effectiveGroupBy, columns, members, labels, visibleItemsForGrouping, resolvedLabelMap]);

  // Bucket Items by Column ID (supporting multi-label & multi-assignee membership)
  const itemsByColumnId = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const column of activeColumns) {
      const colId = resolveColumnId(column);
      if (colId) map.set(colId, []);
    }

    const stateFallbackCol =
      effectiveGroupBy === 'state'
        ? activeColumns.find((c) => c.isDefault) || activeColumns[0]
        : undefined;
    const stateFallbackColId = stateFallbackCol ? resolveColumnId(stateFallbackCol) : undefined;

    for (const item of visibleItemsForGrouping) {
      const bucketKeys = getItemBucketKeys(item, effectiveGroupBy, resolvedLabelMap);
      let placed = false;
      for (const bucketKey of bucketKeys) {
        if (bucketKey && map.has(bucketKey)) {
          map.get(bucketKey)!.push(item);
          placed = true;
        }
      }
      if (!placed) {
        if (effectiveGroupBy === 'assignee' && map.has('__unassigned__')) {
          map.get('__unassigned__')!.push(item);
        } else if (effectiveGroupBy === 'labels' && map.has('__no_label__')) {
          map.get('__no_label__')!.push(item);
        } else if (effectiveGroupBy === 'createdBy' && map.has('__unknown_author__')) {
          map.get('__unknown_author__')!.push(item);
        } else if (stateFallbackColId && map.has(stateFallbackColId)) {
          map.get(stateFallbackColId)!.push(item);
        }
      }
    }
    return map;
  }, [activeColumns, visibleItemsForGrouping, effectiveGroupBy, resolvedLabelMap]);

  // Visible Columns Filtered by showEmptyGroups
  const visibleColumns = useMemo(() => {
    if (displayOptions?.showEmptyGroups === false && effectiveGroupBy !== 'none') {
      const filtered = activeColumns.filter((col) => {
        const colId = resolveColumnId(col);
        const count = itemsByColumnId.get(colId)?.length ?? 0;
        return count > 0;
      });
      if (filtered.length > 0) return filtered;
      // Only fall back to activeColumns when project has 0 items and user wants to see initial board columns
      return visibleItemsForGrouping.length === 0 ? activeColumns : [];
    }
    return activeColumns;
  }, [activeColumns, itemsByColumnId, displayOptions?.showEmptyGroups, effectiveGroupBy, visibleItemsForGrouping.length]);

  return {
    effectiveGroupBy,
    activeColumns,
    itemsByColumnId,
    visibleColumns,
  };
}
