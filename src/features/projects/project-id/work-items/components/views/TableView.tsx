'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Tag, User, Plus, FileText } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import {
  StatusIcon,
  UrgentPriorityBoxIcon,
  HighPriorityBoxIcon,
  MediumPriorityBoxIcon,
  LowPriorityBoxIcon,
  NonePriorityBoxIcon,
} from '@/shared/components/icons';
import { cn } from '@/shared/lib/utils';
import {
  ItemHelpers,
  MemberHelpers,
  resolveColumnId,
  buildItemTree,
  compareItems,
  formatTableDate,
  isDateOverdue,
  DEFAULT_VISIBLE_PROPERTIES,
  DEFAULT_COLUMN_WIDTHS,
} from '@/features/projects/project-id/work-items/utils/item';
import type {
  Item,
  Priority,
  OrderByOption,
  ItemCardLabel,
  TablePropertyKey,
  DisplayPropertyKey,
  TableSortField,
  TableSortOrder,
  TableViewProps,
} from '@/features/projects/project-id/work-items/types/item.types';

export * from '@/features/projects/project-id/work-items/types/item.types';
export { formatTableDate, isDateOverdue };
export * from './table/HeaderRow';
export * from './table/RowItem';
export * from './table/GroupRowList';
export * from './table/InlineAddRow';
export * from './table/HorizontalScrollbar';

import { HeaderRow, GroupHeader } from './table/HeaderRow';
import { GroupRowList } from './table/GroupRowList';
import { InlineAddRow } from './table/InlineAddRow';

type EffectiveTableSort = TableSortField | 'manual';

const DIRECT_SORT_FIELDS = new Set<string>([
  'identifier', 'title', 'state', 'priority', 'dueDate', 'startDate', 'manual',
]);

function mapOrderByToSortField(orderBy?: OrderByOption): EffectiveTableSort {
  if (orderBy === 'createdAt') return 'createdOn';
  if (orderBy === 'updatedAt') return 'updatedOn';
  return orderBy && DIRECT_SORT_FIELDS.has(orderBy) ? (orderBy as EffectiveTableSort) : 'identifier';
}

function mapSortFieldToOrderBy(field: TableSortField): OrderByOption {
  if (field === 'createdOn') return 'createdAt';
  if (field === 'updatedOn') return 'updatedAt';
  return field;
}

const PROPERTY_DISPLAY_KEY_MAP: Record<TablePropertyKey, DisplayPropertyKey> = {
  state: 'state',
  priority: 'priority',
  assignees: 'assignee',
  startDate: 'startDate',
  dueDate: 'dueDate',
  labels: 'labels',
  subItemCount: 'childWorkItemCount',
  attachment: 'attachmentCount',
  link: 'link',
  createdOn: 'createdOn',
  createdBy: 'createdBy',
  updatedOn: 'updatedOn',
};

function renderMemberAvatar(name: string, avatar?: string) {
  return (
    <Avatar className="size-4 shrink-0">
      <AvatarImage src={avatar} />
      <AvatarFallback className="text-9 font-medium bg-muted">
        {name.charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

export function renderPriorityIcon(priority?: Priority, className?: string) {
  const cls = cn('size-3.5 shrink-0', className);
  switch (priority || 'none') {
    case 'urgent': return <UrgentPriorityBoxIcon className={cls} />;
    case 'high': return <HighPriorityBoxIcon className={cls} />;
    case 'medium': return <MediumPriorityBoxIcon className={cls} />;
    case 'low': return <LowPriorityBoxIcon className={cls} />;
    default: return <NonePriorityBoxIcon className={cls} />;
  }
}

export function TableView({
  items = [],
  itemsByColumnId,
  columns,
  projectStates,
  displayOptions,
  projectId = '',
  members = [],
  labels = [],
  labelMap,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onDuplicateItem,
  onUpdateItem,
  isReadOnly = false,
  selectedIds: propSelectedIds,
  onToggleSelect: rawOnToggleSelect,
  onSelectAll,
  onToggleDisplayProperty,
  onUpdateSort,
}: TableViewProps) {
  const visibleProperties = useMemo<Record<TablePropertyKey, boolean>>(() => {
    const p = (displayOptions?.properties || {}) as Record<string, unknown>;
    const pick = (val: unknown, fallback: boolean) => (val !== undefined ? Boolean(val) : fallback);
    return {
      state: pick(p.state, DEFAULT_VISIBLE_PROPERTIES.state),
      priority: pick(p.priority, DEFAULT_VISIBLE_PROPERTIES.priority),
      assignees: pick(p.assignee ?? p.assignees, DEFAULT_VISIBLE_PROPERTIES.assignees),
      startDate: pick(p.startDate ?? p.start_date, DEFAULT_VISIBLE_PROPERTIES.startDate),
      dueDate: pick(p.dueDate ?? p.due_date, DEFAULT_VISIBLE_PROPERTIES.dueDate),
      labels: pick(p.labels, DEFAULT_VISIBLE_PROPERTIES.labels),
      subItemCount: pick(p.childWorkItemCount ?? p.subItemCount ?? p.sub_issue_count, DEFAULT_VISIBLE_PROPERTIES.subItemCount),
      attachment: pick(p.attachmentCount ?? p.attachment ?? p.attachment_count ?? p.attach, DEFAULT_VISIBLE_PROPERTIES.attachment),
      link: pick(p.link, DEFAULT_VISIBLE_PROPERTIES.link),
      createdOn: pick(p.createdOn ?? p.created_on, DEFAULT_VISIBLE_PROPERTIES.createdOn),
      createdBy: pick(p.createdBy ?? p.created_by, DEFAULT_VISIBLE_PROPERTIES.createdBy),
      updatedOn: pick(p.updatedOn ?? p.updated_on, DEFAULT_VISIBLE_PROPERTIES.updatedOn),
    };
  }, [displayOptions?.properties]);

  const handleToggleProperty = useCallback(
    (key: TablePropertyKey) => {
      onToggleDisplayProperty?.(PROPERTY_DISPLAY_KEY_MAP[key], !visibleProperties[key]);
    },
    [visibleProperties, onToggleDisplayProperty]
  );

  // ── B. Multi-Select Handling ───────────────────────────────────────────────
  const [localSelectedIds, setLocalSelectedIds] = useState<string[]>([]);
  const selectedIds = propSelectedIds ?? localSelectedIds;
  const showChildWorkItems = displayOptions?.showChildWorkItems ?? true;

  const allVisibleIds = useMemo(
    () =>
      items
        .filter((it) => showChildWorkItems || !ItemHelpers.isChildItem(it))
        .map((it) => it.id),
    [items, showChildWorkItems]
  );

  const allSelected =
    allVisibleIds.length > 0 && allVisibleIds.every((id) => selectedIds.includes(id));
  const indeterminate =
    !allSelected && allVisibleIds.some((id) => selectedIds.includes(id));

  const handleToggleSelect = useCallback(
    (id: string) => {
      if (rawOnToggleSelect) {
        rawOnToggleSelect(id);
      } else {
        setLocalSelectedIds((prev) =>
          prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
        );
      }
    },
    [rawOnToggleSelect]
  );

  const handleToggleSelectAll = useCallback(() => {
    if (onSelectAll) {
      (onSelectAll as (ids?: string[]) => void)(allVisibleIds);
    } else {
      setLocalSelectedIds((prev) =>
        allVisibleIds.every((id) => prev.includes(id)) ? [] : allVisibleIds
      );
    }
  }, [onSelectAll, allVisibleIds]);

  const stateList = useMemo(
    () => (projectStates && projectStates.length > 0 ? projectStates : columns),
    [projectStates, columns]
  );

  // ── D. Sorting (Synchronized with displayOptions.orderBy / orderDirection) ─
  const [sortField, setSortField] = useState<EffectiveTableSort>(() =>
    displayOptions?.orderBy ? mapOrderByToSortField(displayOptions.orderBy) : 'identifier'
  );
  const [sortOrder, setSortOrder] = useState<TableSortOrder>(
    () => displayOptions?.orderDirection ?? 'asc'
  );

  useEffect(() => {
    if (displayOptions?.orderBy) {
      setSortField(mapOrderByToSortField(displayOptions.orderBy));
    }
    if (displayOptions?.orderDirection) {
      setSortOrder(displayOptions.orderDirection);
    }
  }, [displayOptions?.orderBy, displayOptions?.orderDirection]);

  const handleSort = useCallback(
    (field: TableSortField) => {
      let nextField: TableSortField = field;
      let nextOrder: TableSortOrder = 'asc';
      if (sortField === field) {
        if (field === 'title' && sortOrder === 'desc') {
          nextField = 'identifier';
          nextOrder = 'asc';
        } else {
          nextOrder = sortOrder === 'asc' ? 'desc' : 'asc';
        }
      }
      setSortField(nextField);
      setSortOrder(nextOrder);
      onUpdateSort?.(mapSortFieldToOrderBy(nextField), nextOrder);
    },
    [sortField, sortOrder, onUpdateSort]
  );

  const sortItemsList = useCallback(
    (list: Item[]) => {
      const copy = [...list];
      copy.sort((itemA, itemB) =>
        compareItems(itemA, itemB, sortField, sortOrder, stateList)
      );
      return copy;
    },
    [sortField, sortOrder, stateList]
  );

  // ── E. Grouping Logic ──────────────────────────────────────────────────────
  const effectiveGroupBy = displayOptions?.groupBy ?? 'none';
  const isGrouped = Boolean(effectiveGroupBy && effectiveGroupBy !== 'none');
  const [collapsedGroupKeys, setCollapsedGroupKeys] = useState<Set<string>>(new Set());

  const toggleGroupCollapse = useCallback((groupKey: string) => {
    setCollapsedGroupKeys((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  }, []);

  const resolvedLabelMap = useMemo(() => {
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
        if (l.id && !map.has(l.id)) map.set(l.id, l);
      }
    }
    return map;
  }, [labelMap, labels, items]);

  const groups = useMemo(() => {
    if (!isGrouped) return [];

    if (effectiveGroupBy === 'priority') {
      const priorityConfigs: Array<{ key: Priority; title: string }> = [
        { key: 'urgent', title: 'Urgent' },
        { key: 'high', title: 'High' },
        { key: 'medium', title: 'Medium' },
        { key: 'low', title: 'Low' },
        { key: 'none', title: 'No priority' },
      ];
      return priorityConfigs.map((p) => ({
        key: p.key,
        title: p.title,
        color: undefined,
        icon: renderPriorityIcon(p.key),
        items: sortItemsList(
          items.filter((item) => (item.priority || 'none').toLowerCase() === p.key)
        ),
      }));
    }

    if (effectiveGroupBy === 'assignee') {
      const knownIds = new Set<string>();
      const memberGroups: Array<{
        key: string;
        title: string;
        color?: string;
        icon: React.ReactNode;
        items: Item[];
      }> = [];
      for (const m of members) {
        const userId = MemberHelpers.resolveUserId(m);
        if (!userId || knownIds.has(userId)) continue;
        knownIds.add(userId);
        const name = MemberHelpers.resolveDisplayName(m, 'Member');
        memberGroups.push({
          key: userId,
          title: name,
          icon: renderMemberAvatar(name, MemberHelpers.resolveAvatar(m)),
          items: sortItemsList(
            items.filter((it) => ItemHelpers.resolveAssigneeIds(it).includes(userId))
          ),
        });
      }
      for (const it of items) {
        for (const userId of ItemHelpers.resolveAssigneeIds(it)) {
          if (knownIds.has(userId)) continue;
          knownIds.add(userId);
          const resolved = ItemHelpers.resolveAssignees(it, members).find((u) => u.id === userId);
          const name = resolved?.name || 'Member';
          memberGroups.push({
            key: userId,
            title: name,
            icon: renderMemberAvatar(name, resolved?.avatar || undefined),
            items: sortItemsList(
              items.filter((cand) => ItemHelpers.resolveAssigneeIds(cand).includes(userId))
            ),
          });
        }
      }
      memberGroups.push({
        key: '__unassigned__',
        title: 'Unassigned',
        icon: <User className="size-3.5 shrink-0 text-muted-foreground" />,
        items: sortItemsList(
          items.filter((it) => ItemHelpers.resolveAssigneeIds(it).length === 0)
        ),
      });
      return memberGroups;
    }

    if (effectiveGroupBy === 'createdBy') {
      const knownAuthorIds = new Set<string>();
      const authorGroups = (members || []).reduce<
        Array<{ key: string; title: string; color?: string; icon: React.ReactNode; items: Item[] }>
      >((acc, m) => {
        const userId = MemberHelpers.resolveUserId(m);
        if (!userId || knownAuthorIds.has(userId)) return acc;
        knownAuthorIds.add(userId);
        const name = MemberHelpers.resolveDisplayName(m, 'Member');
        acc.push({
          key: userId,
          title: name,
          icon: renderMemberAvatar(name, MemberHelpers.resolveAvatar(m)),
          items: sortItemsList(
            items.filter((it) => (ItemHelpers.resolveAuthorId(it) || '') === userId)
          ),
        });
        return acc;
      }, []);

      const unknownAuthorItems = items.filter((it) => {
        const authorId = ItemHelpers.resolveAuthorId(it);
        return !authorId || !knownAuthorIds.has(authorId);
      });
      if (unknownAuthorItems.length > 0) {
        authorGroups.push({
          key: '__unknown_author__',
          title: 'Unknown Author',
          icon: <User className="size-3.5 shrink-0 text-muted-foreground" />,
          items: sortItemsList(unknownAuthorItems),
        });
      }
      return authorGroups;
    }

    if (effectiveGroupBy === 'labels') {
      const labelGroups = Array.from(resolvedLabelMap.values()).map((l) => ({
        key: l.id,
        title: l.name,
        color: l.color,
        icon: l.color ? (
          <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: l.color }} />
        ) : (
          <Tag className="size-3.5 shrink-0 text-muted-foreground" />
        ),
        items: sortItemsList(
          items.filter((it) =>
            ItemHelpers.resolveLabels(it, resolvedLabelMap).some((il) => il.id === l.id)
          )
        ),
      }));
      labelGroups.push({
        key: '__no_label__',
        title: 'No label',
        color: undefined,
        icon: <Tag className="size-3.5 shrink-0 text-muted-foreground" />,
        items: sortItemsList(
          items.filter((it) => ItemHelpers.resolveLabels(it, resolvedLabelMap).length === 0)
        ),
      });
      return labelGroups;
    }

    // Default: Group by State
    return stateList.map((col) => {
      const colId = resolveColumnId(col);
      const groupItems =
        itemsByColumnId instanceof Map && itemsByColumnId.has(colId)
          ? itemsByColumnId.get(colId) || []
          : (itemsByColumnId as Record<string, Item[]>)?.[colId] ??
            items.filter((i) => {
              const itemCol = i.columnId || (i as { stateId?: string }).stateId || i.state?.id;
              return itemCol === colId;
            });
      const colColor = col.color || col.accentColor || '#6B7280';
      const colTitle = col.title || col.name || 'Group';

      return {
        key: colId,
        title: colTitle,
        color: colColor,
        icon: (
          <StatusIcon
            id={colId}
            title={colTitle}
            group={col.group || col.slug || colTitle}
            color={colColor}
            className="size-3.5 shrink-0"
          />
        ),
        items: sortItemsList(groupItems),
      };
    });
  }, [isGrouped, effectiveGroupBy, items, itemsByColumnId, stateList, members, resolvedLabelMap, sortItemsList]);

  const flatSortedItems = useMemo(
    () => (isGrouped ? [] : sortItemsList(items)),
    [isGrouped, items, sortItemsList]
  );

  // ── F. Sub-items Tree & Hierarchy ──────────────────────────────────────────
  const [collapsedParentIds, setCollapsedParentIds] = useState<Set<string>>(new Set());

  const toggleExpandChildren = useCallback((parentId: string) => {
    setCollapsedParentIds((prev) => {
      const next = new Set(prev);
      if (next.has(parentId)) next.delete(parentId);
      else next.add(parentId);
      return next;
    });
  }, []);

  const buildTreeRows = useCallback(
    (sortedList: Item[]) =>
      buildItemTree(sortedList, { showChildWorkItems, collapsedParentIds }),
    [showChildWorkItems, collapsedParentIds]
  );

  const flatTreeRows = useMemo(
    () => buildTreeRows(flatSortedItems),
    [buildTreeRows, flatSortedItems]
  );

  const defaultColId = useMemo(() => {
    const defaultCol = columns.find((c) => c.isDefault) || columns[0];
    return defaultCol ? resolveColumnId(defaultCol) : 'backlog';
  }, [columns]);

  const tableScrollRef = useRef<HTMLDivElement>(null);

  const sharedRowListProps = {
    scrollRef: tableScrollRef,
    columns,
    projectStates: projectStates || columns,
    labelMap: resolvedLabelMap,
    visibleProperties,
    selectedIds,
    onToggleSelect: handleToggleSelect,
    onEditItem,
    onDeleteItem,
    onDuplicateItem,
    onUpdateItem,
    members,
    projectId,
    isReadOnly,
    toggleExpandChildren,
  };

  return (
    <div className="flex flex-col flex-1 w-full overflow-hidden bg-background">
      <div
        ref={tableScrollRef}
        className="flex-1 overflow-auto select-none bg-background relative min-h-0 interactive-scrollbar"
      >
        <div role="table" aria-label="Work items table" className="w-full min-w-max flex flex-col">
          <div role="rowgroup">
            <HeaderRow
              visibleProperties={visibleProperties}
              onToggleProperty={handleToggleProperty}
              sortField={sortField === 'manual' ? undefined : sortField}
              sortOrder={sortOrder}
              onSort={handleSort}
              allSelected={allSelected}
              indeterminate={indeterminate}
              onToggleSelectAll={items.length > 0 ? handleToggleSelectAll : undefined}
            />
          </div>

          {items.length === 0 && (
            <div className="py-20 flex flex-col items-center justify-center text-center">
              <div className="size-10 rounded-md bg-muted flex items-center justify-center mb-3">
                <FileText className="size-5 text-foreground" />
              </div>
              <h4 className="text-16 font-semibold text-foreground mb-1">No work items found</h4>
              <p className="text-13 text-muted-foreground mb-4">
                There are no items matching the current view filters.
              </p>
              {!isReadOnly && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onAddItem(defaultColId)}
                  className="gap-1.5 text-xs rounded-md focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <Plus className="size-3.5" />
                  <span>Create work item</span>
                </Button>
              )}
            </div>
          )}

          {isGrouped && items.length > 0 && (
            <div role="rowgroup" className="flex flex-col">
              {groups.map((group) => {
                if (group.items.length === 0 && !displayOptions?.showEmptyGroups) return null;
                const isExpanded = !collapsedGroupKeys.has(group.key);
                return (
                  <div key={group.key} className="flex flex-col">
                    <GroupHeader
                      title={group.title}
                      color={group.color}
                      icon={group.icon}
                      count={group.items.length}
                      isExpanded={isExpanded}
                      onToggle={() => toggleGroupCollapse(group.key)}
                    />
                    {isExpanded && (
                      <GroupRowList
                        rows={buildTreeRows(group.items)}
                        groupKey={group.key}
                        {...sharedRowListProps}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!isGrouped && items.length > 0 && (
            <div role="rowgroup" className="flex flex-col">
              <GroupRowList rows={flatTreeRows} {...sharedRowListProps} />
            </div>
          )}
        </div>
      </div>

      {/* Fixed Bottom Footer: "+ New work item" Row (pinned at bottom, outside the scroll area) */}
      {items.length > 0 && !isReadOnly && (
        <div className="shrink-0 border-t border-border bg-background z-20">
          <InlineAddRow
            targetColumnId={defaultColId}
            titleWidth={DEFAULT_COLUMN_WIDTHS.title}
            onAddItem={onAddItem}
            isReadOnly={isReadOnly}
          />
        </div>
      )}
    </div>
  );
}

export default TableView;
