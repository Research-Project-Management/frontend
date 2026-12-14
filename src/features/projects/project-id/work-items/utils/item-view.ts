import { STORAGE_KEYS } from '@/config/storage-keys';
import type {
  Column,
  State,
  StateGroup,
  Item,
  ViewMode,
  DisplayOptions,
  Priority,
  GroupByOption,
  SubGroupByOption,
  Filters,
  TablePropertyKey,
  TablePropertyConfig,
} from "@/features/projects/project-id/work-items/types/item.types";
import {
  STATE_GROUPS,
  DEFAULT_STATES,
  DEFAULT_DISPLAY_OPTIONS,
} from "@/features/projects/project-id/work-items/types/item.types";
import {
  Users,
  Tag,
  Paperclip,
  CalendarClock,
  Calendar,
  User,
  Link2,
  Layers,
} from 'lucide-react';
import {
  StatusIcon,
  MediumPriorityBoxIcon,
} from '@/shared/components/icons';
import { parseDateOnly } from "./cpm";

// ── 1. Column & State Resolvers ──────────────────────────────────────────────

import { resolveColumnId, resolveStateId, inferStateGroup } from "./item-state";
import { ItemHelpers } from "./item-helpers";


export const EMPTY_ARRAY: never[] = [];

export interface ItemTreeRow {
  item: Item;
  isSubItem: boolean;
  hasChildren: boolean;
  isChildrenExpanded: boolean;
  depth?: number;
}

export function buildItemTree(
  sortedList: Item[],
  options?: {
    showChildWorkItems?: boolean;
    collapsedParentIds?: Set<string>;
    expandedIds?: Set<string>;
  }
): ItemTreeRow[] {
  if (!Array.isArray(sortedList) || sortedList.length === 0) return [];

  const showChildWorkItems = options?.showChildWorkItems ?? true;
  const collapsedParentIds = options?.collapsedParentIds;
  const expandedIds = options?.expandedIds;

  // Deduplicate items by id while preserving order
  const uniqueList: Item[] = [];
  const itemMap = new Map<string, Item>();
  for (const it of sortedList) {
    if (!it || !it.id || itemMap.has(it.id)) continue;
    itemMap.set(it.id, it);
    uniqueList.push(it);
  }

  if (!showChildWorkItems) {
    return uniqueList
      .filter((item) => {
        const pId = item.parentId || item.parentItemId || item.parentWorkItemId;
        return !pId || pId === item.id;
      })
      .map((item) => ({
        item,
        isSubItem: false,
        hasChildren: false,
        isChildrenExpanded: true,
        depth: 0,
      }));
  }

  const childrenByParentId = new Map<string, Item[]>();
  const rootItems: Item[] = [];

  for (const it of uniqueList) {
    const pId = it.parentId || it.parentItemId || it.parentWorkItemId;
    // Self-parenting (pId === it.id) or orphaned parent (!itemMap.has(pId)) promotes to root
    if (pId && pId !== it.id && itemMap.has(pId)) {
      const arr = childrenByParentId.get(pId) || [];
      arr.push(it);
      childrenByParentId.set(pId, arr);
    } else {
      rootItems.push(it);
    }
  }

  const result: ItemTreeRow[] = [];
  const visited = new Set<string>();

  const markSubtreeVisited = (parentId: string) => {
    const kids = childrenByParentId.get(parentId) || [];
    for (const k of kids) {
      if (!visited.has(k.id)) {
        visited.add(k.id);
        markSubtreeVisited(k.id);
      }
    }
  };

  const appendItemAndChildren = (it: Item, depth: number) => {
    if (visited.has(it.id)) return;
    visited.add(it.id);

    const children = (childrenByParentId.get(it.id) || []).filter((c) => !visited.has(c.id));
    const hasChildren = (childrenByParentId.get(it.id)?.length ?? 0) > 0;
    const isChildrenExpanded = expandedIds
      ? expandedIds.has(it.id)
      : !collapsedParentIds?.has(it.id);

    result.push({
      item: it,
      isSubItem: depth > 0,
      hasChildren,
      isChildrenExpanded,
      depth,
    });

    if (hasChildren) {
      if (isChildrenExpanded) {
        children.forEach((child) => appendItemAndChildren(child, depth + 1));
      } else {
        // Mark collapsed descendants as visited so they are not erroneously promoted to root
        markSubtreeVisited(it.id);
      }
    }
  };

  rootItems.forEach((root) => appendItemAndChildren(root, 0));

  // Break any remaining isolated circular parent-child loops (e.g. A -> B -> A) by promoting unvisited cycle entry points
  for (const it of uniqueList) {
    if (!visited.has(it.id)) {
      appendItemAndChildren(it, 0);
    }
  }

  return result;
}

export function buildGroupMoveUpdates(
  groupBy: string | undefined,
  targetBucketId: string,
  laneData?: { subGroupBy?: string; laneId?: string; sourceLaneId?: string },
  currentItem?: Item | null,
  sourceBucketId?: string,
): Partial<Item> | null {
  if (groupBy === 'none') {
    return null;
  }

  const updates: Partial<Item> = {};

  if (groupBy === 'priority') {
    updates.priority = (targetBucketId === 'none' ? 'none' : targetBucketId) as Item['priority'];
  } else if (groupBy === 'assignee') {
    if (targetBucketId === '__unassigned__') {
      updates.assigneeId = null;
      updates.assigneeIds = [];
    } else if (currentItem) {
      const existingIds = ItemHelpers.resolveAssigneeIds(currentItem);
      const filtered = sourceBucketId
        ? existingIds.filter((id) => id !== sourceBucketId)
        : [];
      const nextIds = Array.from(new Set([...filtered, targetBucketId]));
      updates.assigneeIds = nextIds;
      updates.assigneeId = nextIds[0] ?? targetBucketId;
    } else {
      updates.assigneeId = targetBucketId;
      updates.assigneeIds = [targetBucketId];
    }
  } else if (groupBy === 'labels') {
    if (targetBucketId === '__no_label__') {
      updates.labels = [];
    } else if (currentItem && Array.isArray(currentItem.labels) && currentItem.labels.length > 0) {
      const existingIds = ItemHelpers.uniqueLabels(currentItem.labels);
      const filtered = sourceBucketId
        ? existingIds.filter((id) => id !== sourceBucketId)
        : existingIds;
      updates.labels = Array.from(new Set([...filtered, targetBucketId]));
    } else {
      updates.labels = [targetBucketId];
    }
  } else {
    updates.columnId = targetBucketId;
  }

  if (laneData?.subGroupBy && laneData?.laneId && laneData.subGroupBy !== groupBy) {
    const laneUpdates = buildGroupMoveUpdates(
      laneData.subGroupBy,
      laneData.laneId,
      undefined,
      currentItem,
      laneData.sourceLaneId,
    );
    if (laneUpdates) {
      Object.assign(updates, laneUpdates);
    }
  }

  return updates;
}

export const MemberHelpers = {
  resolveUserId: (
    member:
      | {
          id?: string;
          userId?: string;
          user?: { id?: string } | null;
        }
      | null
      | undefined,
    fallback = ""
  ): string => {
    if (!member) return fallback;
    return member.userId || member.user?.id || member.id || fallback;
  },

  resolveDisplayName: (
    member:
      | {
          name?: string | null;
          user?: { name?: string | null } | null;
        }
      | null
      | undefined,
    fallback = "Member"
  ): string => {
    if (!member) return fallback;
    return member.name || member.user?.name || fallback;
  },

  resolveAvatar: (
    member:
      | {
          avatar?: string | null;
          user?: { avatar?: string | null } | null;
        }
      | null
      | undefined
  ): string | undefined => {
    if (!member) return undefined;
    return member.avatar || member.user?.avatar || undefined;
  },
};

export function getItemBucketKeys(
  item: Item,
  groupBy?: string,
  labelMap?: Map<string, { id: string; name: string; color?: string }>,
): string[] {
  const itemRecord = item as Record<string, unknown>;
  if (!groupBy || groupBy === 'state') {
    const stateObj = item.state && typeof item.state === 'object' ? item.state : null;
    const legacyState = typeof itemRecord.state === 'string' ? itemRecord.state : undefined;
    const stateKey =
      item.columnId ||
      (typeof itemRecord.stateId === 'string' ? itemRecord.stateId : undefined) ||
      stateObj?.id ||
      legacyState ||
      '';
    return stateKey ? [stateKey] : [];
  }
  if (groupBy === 'none') {
    return ['__all__'];
  }
  if (groupBy === 'priority') {
    return [(item.priority || 'none').toLowerCase()];
  }
  if (groupBy === 'assignee') {
    const ids = ItemHelpers.resolveAssigneeIds(item);
    return ids.length > 0 ? ids : ['__unassigned__'];
  }
  if (groupBy === 'labels') {
    const resolved = ItemHelpers.resolveLabels(item, labelMap);
    return resolved.length > 0 ? resolved.map((l) => l.id) : ['__no_label__'];
  }
  if (groupBy === 'createdBy') {
    return [ItemHelpers.resolveAuthorId(item) || '__unknown_author__'];
  }
  const fallback = item.columnId || (typeof itemRecord.stateId === 'string' ? itemRecord.stateId : '');
  return fallback ? [fallback] : [];
}

export function getItemBucketKey(
  item: Item,
  groupBy?: string,
  labelMap?: Map<string, { id: string; name: string; color?: string }>,
): string {
  return getItemBucketKeys(item, groupBy, labelMap)[0] || '';
}

const STATE_GROUP_SORT_WEIGHT: Record<StateGroup, number> = {
  backlog: 0,
  unstarted: 1,
  started: 2,
  completed: 3,
  cancelled: 4,
};

function extractIdentifierNumber(item: Item): number {
  if (typeof item.sequenceNumber === 'number' && !Number.isNaN(item.sequenceNumber)) {
    return item.sequenceNumber;
  }
  if (typeof item.identifier === 'string') {
    const match = /(\d+)$/.exec(item.identifier.trim());
    if (match?.[1]) return parseInt(match[1], 10);
  }
  return 0;
}

/**
 * Unified comparator for sorting work items across Topbar, TableView, TimelineView, and CalendarView.
 */
export function compareItems(
  first: Item,
  second: Item,
  field?: string,
  direction: 'asc' | 'desc' = 'asc',
  columns: Column[] = [],
): number {
  const dir = direction === 'desc' ? -1 : 1;
  switch (field) {
    case 'state': {
      const colA = columns.find((c) => resolveColumnId(c) === first.columnId);
      const colB = columns.find((c) => resolveColumnId(c) === second.columnId);
      const seqA =
        typeof colA?.sequence === 'number'
          ? colA.sequence
          : (STATE_GROUP_SORT_WEIGHT[ItemHelpers.resolveStateGroup(first, columns)] ?? 99) * 10000;
      const seqB =
        typeof colB?.sequence === 'number'
          ? colB.sequence
          : (STATE_GROUP_SORT_WEIGHT[ItemHelpers.resolveStateGroup(second, columns)] ?? 99) * 10000;
      if (seqA !== seqB) return (seqA - seqB) * dir;
      const nameA = (colA?.title || colA?.name || first.columnId || '').toLowerCase();
      const nameB = (colB?.title || colB?.name || second.columnId || '').toLowerCase();
      const cmp = nameA.localeCompare(nameB, 'vi', { sensitivity: 'base' });
      if (cmp !== 0) return cmp * dir;
      return (extractIdentifierNumber(first) - extractIdentifierNumber(second)) * dir;
    }
    case 'priority': {
      const weightA = PRIORITY_WEIGHT[((first.priority || 'none').toLowerCase() as Priority)] ?? 0;
      const weightB = PRIORITY_WEIGHT[((second.priority || 'none').toLowerCase() as Priority)] ?? 0;
      if (weightA !== weightB) return (weightA - weightB) * dir;
      return extractIdentifierNumber(first) - extractIdentifierNumber(second);
    }
    case 'dueDate': {
      if (!first.dueDate && !second.dueDate) {
        return extractIdentifierNumber(first) - extractIdentifierNumber(second);
      }
      if (!first.dueDate) return 1;
      if (!second.dueDate) return -1;
      const diff = new Date(first.dueDate).getTime() - new Date(second.dueDate).getTime();
      if (diff !== 0) return diff * dir;
      return extractIdentifierNumber(first) - extractIdentifierNumber(second);
    }
    case 'startDate': {
      if (!first.startDate && !second.startDate) {
        return extractIdentifierNumber(first) - extractIdentifierNumber(second);
      }
      if (!first.startDate) return 1;
      if (!second.startDate) return -1;
      const diff = new Date(first.startDate).getTime() - new Date(second.startDate).getTime();
      if (diff !== 0) return diff * dir;
      return extractIdentifierNumber(first) - extractIdentifierNumber(second);
    }
    case 'createdAt':
    case 'createdOn': {
      const timeA = first.createdAt ? new Date(first.createdAt).getTime() : 0;
      const timeB = second.createdAt ? new Date(second.createdAt).getTime() : 0;
      if (timeA !== timeB) return (timeA - timeB) * dir;
      return (extractIdentifierNumber(first) - extractIdentifierNumber(second)) * dir;
    }
    case 'updatedAt':
    case 'updatedOn': {
      const timeA = first.updatedAt ? new Date(first.updatedAt).getTime() : 0;
      const timeB = second.updatedAt ? new Date(second.updatedAt).getTime() : 0;
      if (timeA !== timeB) return (timeA - timeB) * dir;
      return (extractIdentifierNumber(first) - extractIdentifierNumber(second)) * dir;
    }
    case 'title': {
      const titleA = (first.title || '').toLowerCase();
      const titleB = (second.title || '').toLowerCase();
      const cmp = titleA.localeCompare(titleB, 'vi', { sensitivity: 'base' });
      if (cmp !== 0) return cmp * dir;
      return (extractIdentifierNumber(first) - extractIdentifierNumber(second)) * dir;
    }
    case 'identifier': {
      const numA = extractIdentifierNumber(first);
      const numB = extractIdentifierNumber(second);
      if (numA !== numB) return (numA - numB) * dir;
      return (first.identifier || first.id || '').localeCompare(second.identifier || second.id || '') * dir;
    }
    default: {
      const rankDiff = (first.rank ?? 0) - (second.rank ?? 0);
      if (rankDiff !== 0) return rankDiff * dir;
      return (extractIdentifierNumber(first) - extractIdentifierNumber(second)) * dir;
    }
  }
}

// ── 3. Topbar, Display & List Theme Constants ────────────────────────────────

export const PRIORITY_THEME_CLASSES: Record<string, string> = {
  urgent:
    'text-foreground bg-muted/40 border-border hover:bg-muted shadow-none font-normal',
  high:
    'text-foreground bg-muted/30 border-border hover:bg-muted shadow-none font-normal',
  medium:
    'text-foreground bg-muted/20 border-border hover:bg-muted shadow-none font-normal',
  low:
    'text-foreground bg-muted/10 border-border hover:bg-muted shadow-none font-normal',
  none:
    'text-foreground bg-transparent hover:bg-muted/50 border-border shadow-none font-normal',
};

export function formatDateDisplay(dateStr?: string | null): string {
  return ItemHelpers.formatDate(dateStr);
}


export function formatTableDate(dateStr?: string | null): string | null {
  return ItemHelpers.formatDate(dateStr) || null;
}

export function isDateOverdue(dateStr?: string | null, completed?: boolean): boolean {
  if (!dateStr || completed) return false;
  return ItemHelpers.checkOverdue(dateStr);
}

export const ITEMS_VIEW_STORAGE_KEY = STORAGE_KEYS.WORK_ITEMS_VIEW_MODE;
export const DISPLAY_OPTIONS_STORAGE_KEY = 'flux:work-item-display-options';
export const VALID_MODES: ViewMode[] = ['board', 'list', 'calendar', 'table', 'timeline', 'split'];

export const getDisplayOptionsStorageKey = (projId?: string, currentMode?: ViewMode) => {
  const modeKey = currentMode || 'board';
  return projId
    ? `flux:work-item-display-options:${projId}:${modeKey}`
    : `${DISPLAY_OPTIONS_STORAGE_KEY}:${modeKey}`;
};

export const getInitialDisplayOptions = (projId?: string, targetMode: ViewMode = 'board'): DisplayOptions => {
  const defaultGb: GroupByOption = (targetMode === 'table' || targetMode === 'timeline') ? 'none' : 'state';
  const defaultShowChildWorkItems = targetMode === 'board' || targetMode === 'calendar' ? false : true;
  if (typeof window !== 'undefined') {
    const modeKey = getDisplayOptionsStorageKey(projId, targetMode);
    const saved = localStorage.getItem(modeKey);
    let parsed: Record<string, unknown> | null = null;
    if (saved) {
      try {
        parsed = JSON.parse(saved) as Record<string, unknown>;
      } catch (_err) {
        // Ignore malformed localStorage display options
      }
    }
    if (parsed) {
      const rawGb = typeof parsed.groupBy === 'string' ? parsed.groupBy : undefined;
      const rawSubGb = typeof parsed.subGroupBy === 'string' ? parsed.subGroupBy : undefined;
      const groupBy = rawGb && rawGb !== 'null' ? (rawGb as GroupByOption) : defaultGb;
      let subGroupBy = rawSubGb && rawSubGb !== 'null' ? (rawSubGb as SubGroupByOption) : 'none';
      if (subGroupBy === groupBy) subGroupBy = 'none';
      const showChildWorkItems =
        typeof parsed.showChildWorkItems === 'boolean'
          ? parsed.showChildWorkItems
          : defaultShowChildWorkItems;
      return {
        ...DEFAULT_DISPLAY_OPTIONS,
        ...parsed,
        groupBy,
        subGroupBy,
        showChildWorkItems,
      };
    }
  }
  return {
    ...DEFAULT_DISPLAY_OPTIONS,
    groupBy: defaultGb,
    showChildWorkItems: defaultShowChildWorkItems,
  };
};

export const PRIORITY_WEIGHT: Record<Priority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};

export function countActiveFilters(filters: Filters): number {
  return (
    filters.state.length +
    filters.state_group.length +
    filters.priority.length +
    filters.assignees.length +
    filters.mentions.length +
    filters.created_by.length +
    filters.labels.length +
    filters.attach.length +
    (filters.work_items?.length ?? 0) +
    filters.parent.length +
    filters.due_date.length +
    filters.start_date.length +
    filters.created_at.length +
    filters.updated_at.length
  );
}

// ── 4. Table View Constants ──────────────────────────────────────────────────

export const TABLE_STORAGE_KEY = 'flux:table_view:columns_v5';
export const TABLE_WIDTHS_STORAGE_KEY = 'flux:table_view:column_widths_v4';

export const TABLE_PROPERTIES: TablePropertyConfig[] = [
  { key: 'state', label: 'State', icon: StatusIcon, defaultVisible: true, minWidth: 140 },
  { key: 'priority', label: 'Priority', icon: MediumPriorityBoxIcon, defaultVisible: true, minWidth: 110 },
  { key: 'assignees', label: 'Assignees', icon: Users, defaultVisible: true, minWidth: 145 },
  { key: 'startDate', label: 'Start date', icon: CalendarClock, defaultVisible: false, minWidth: 135 },
  { key: 'dueDate', label: 'Due date', icon: Calendar, defaultVisible: true, minWidth: 135 },
  { key: 'labels', label: 'Labels', icon: Tag, defaultVisible: true, minWidth: 210 },
  { key: 'subItemCount', label: 'Sub-items', icon: Layers, defaultVisible: false, minWidth: 115 },
  { key: 'attachment', label: 'Attachments', icon: Paperclip, defaultVisible: false, minWidth: 115 },
  { key: 'link', label: 'Links', icon: Link2, defaultVisible: false, minWidth: 100 },
  { key: 'createdOn', label: 'Created on', icon: Calendar, defaultVisible: false, minWidth: 135 },
  { key: 'createdBy', label: 'Created by', icon: User, defaultVisible: false, minWidth: 135 },
  { key: 'updatedOn', label: 'Updated on', icon: Calendar, defaultVisible: false, minWidth: 135 },
];

export const DEFAULT_VISIBLE_PROPERTIES: Record<TablePropertyKey, boolean> = {
  state: true,
  priority: true,
  assignees: true,
  startDate: false,
  dueDate: true,
  labels: true,
  subItemCount: false,
  attachment: false,
  link: false,
  createdOn: false,
  createdBy: false,
  updatedOn: false,
};

export const DEFAULT_COLUMN_WIDTHS: Record<string, number> = {
  title: 380,
  state: 140,
  priority: 110,
  assignees: 145,
  startDate: 135,
  dueDate: 135,
  labels: 150,
  subItemCount: 115,
  attachment: 115,
  link: 100,
  createdOn: 135,
  createdBy: 135,
  updatedOn: 135,
};





