'use client';

import React, { memo, useState, useEffect, useRef, useMemo } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Plus, Tag, User } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { cn } from '@/shared/lib/utils';
import {
  StatusIcon,
  UrgentPriorityBoxIcon,
  HighPriorityBoxIcon,
  MediumPriorityBoxIcon,
  LowPriorityBoxIcon,
  NonePriorityBoxIcon,
} from '@/shared/components/icons';
import type {
  Item,
  SubItem,
  SortableItemRowProps,
  GroupRowProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import { EMPTY_ARRAY, MemberHelpers } from '@/features/projects/project-id/work-items/utils/item';
import { ItemRow } from './ItemRow';
import { ChildItemRow, ChildItemQuickAdd } from './ChildItemRow';
import { Button } from "@/shared/components/ui/button";

export interface GroupCheckboxProps {
  checked: boolean;
  indeterminate: boolean;
  onChange: (e: React.MouseEvent) => void;
  disabled?: boolean;
  ariaLabel?: string;
}

export function GroupCheckbox({
  checked,
  indeterminate,
  onChange,
  disabled,
  ariaLabel = 'Select all items in this group',
}: GroupCheckboxProps) {
  if (disabled) return null;

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onChange(e);
      }}
      className={cn(
        'size-3.5 flex items-center justify-center cursor-pointer shrink-0 transition-opacity duration-150',
        checked || indeterminate
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none group-hover/header:opacity-100 group-hover/header:pointer-events-auto group-focus-within/header:opacity-100 group-focus-within/header:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto',
      )}
    >
      <Checkbox
        checked={indeterminate ? 'indeterminate' : checked}
        onCheckedChange={() => {}}
        aria-label={ariaLabel}
        className="size-3.5 rounded-sm"
      />
    </div>
  );
}

export const SortableItemRow = memo(function SortableItemRow({
  onUpdateChildItem,
  onDeleteChildItem,
  onAddChildItem,
  sortableId,
  groupKey,
  ...props
}: SortableItemRowProps & { sortableId?: string; groupKey?: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: sortableId || props.item.id,
    data: { item: props.item, groupKey },
    disabled: props.isReadOnly,
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const childList: SubItem[] = useMemo(() => {
    if (props.item.childWorkItems && props.item.childWorkItems.length > 0) {
      return props.item.childWorkItems;
    }
    if (props.item.subItems && props.item.subItems.length > 0) {
      return props.item.subItems;
    }
    return [];
  }, [props.item.subItems, props.item.childWorkItems]);

  const showChildren = props.displayOptions?.showChildWorkItems !== false;

  return (
    <div ref={setNodeRef} style={style}>
      <div {...attributes} {...listeners}>
        <ItemRow {...props} isDragging={isDragging} />
      </div>
      {showChildren && props.isChildrenExpanded && (
        <div
          className="bg-muted/20 border-b border-border divide-y divide-border/40"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {childList.map((sub: SubItem, idx: number) => (
            <ChildItemRow
              key={sub.id || `sub_${idx}`}
              childItem={sub}
              parentItem={props.item}
              index={idx}
              columns={props.columns}
              projectStates={props.projectStates}
              members={props.members}
              isReadOnly={props.isReadOnly}
              onEditItem={props.onEditItem}
              onUpdateChildItem={onUpdateChildItem}
              onDeleteChildItem={onDeleteChildItem}
            />
          ))}
          {!props.isReadOnly && onAddChildItem && (
            <ChildItemQuickAdd
              parentItem={props.item}
              onAddChildItem={onAddChildItem}
            />
          )}
        </div>
      )}
    </div>
  );
});

export const GroupRow = ({
  group,
  columns,
  projectStates,
  isExpanded,
  onToggleExpand,
  quickAddKey,
  setQuickAddKey,
  onAddItem,
  onEditItem,
  onDuplicateItem,
  onDeleteItem,
  onMoveItem,
  onUpdateItem,
  displayOptions,
  members = EMPTY_ARRAY,
  labelMap,
  currentUserId,
  selectedIds = EMPTY_ARRAY,
  onToggleSelect,
  onSelectAll,
  isReadOnly = false,
  projectPrefix,
  expandedChildParentIds,
  onToggleExpandChildren,
  onUpdateChildItem,
  onDeleteChildItem,
  onAddChildItem,
}: GroupRowProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: group.key });
  const [quickTitle, setQuickTitle] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isAdding = quickAddKey === group.key;

  useEffect(() => {
    if (isAdding) {
      inputRef.current?.focus();
    }
  }, [isAdding]);

  const handleQuickAdd = () => {
    const trimmed = quickTitle.trim();
    if (!trimmed) {
      setQuickAddKey(null);
      return;
    }
    setQuickTitle('');
    onAddItem(group.key, trimmed);
    // Keep focus for rapid sequential creation
  };

  const itemIds = useMemo(() => group.items.map((t) => t.id), [group.items]);
  const sortableIds = useMemo(
    () => group.items.map((t) => `${group.key}@@${t.id}`),
    [group.items, group.key],
  );
  const selectedIdsSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const groupItemIdsSet = useMemo(() => new Set(itemIds), [itemIds]);

  const groupIcon = useMemo(() => {
    const gb = displayOptions?.groupBy ?? 'state';
    if (gb === 'priority') {
      switch (group.key) {
        case 'urgent':
          return <UrgentPriorityBoxIcon className="size-3.5 shrink-0" />;
        case 'high':
          return <HighPriorityBoxIcon className="size-3.5 shrink-0" />;
        case 'medium':
          return <MediumPriorityBoxIcon className="size-3.5 shrink-0" />;
        case 'low':
          return <LowPriorityBoxIcon className="size-3.5 shrink-0" />;
        default:
          return <NonePriorityBoxIcon className="size-3.5 shrink-0" />;
      }
    }
    if (gb === 'assignee' || gb === 'createdBy') {
      if (group.key === '__unassigned__' || group.key === '__unknown_author__') {
        return <User className="size-3.5 text-muted-foreground shrink-0" />;
      }
      const matched = members.find((m) => MemberHelpers.resolveUserId(m) === group.key);
      const avatar = matched ? MemberHelpers.resolveAvatar(matched) : undefined;
      return (
        <Avatar className="size-4 shrink-0">
          <AvatarImage src={avatar} />
          <AvatarFallback className="text-9 font-medium bg-muted">
            {(group.label || 'M').charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
      );
    }
    if (gb === 'labels') {
      if (group.key === '__no_label__') {
        return <Tag className="size-3.5 text-muted-foreground shrink-0" />;
      }
      return (
        <span
          className="size-2.5 rounded-full shrink-0"
          style={{ backgroundColor: group.color || 'var(--primary)' }}
        />
      );
    }
    return (
      <StatusIcon
        id={group.key}
        title={group.label}
        group={group.column?.group || group.column?.slug || group.label}
        color={group.color}
        className="size-3.5 shrink-0"
      />
    );
  }, [displayOptions?.groupBy, group.key, group.label, group.color, group.column, members]);

  // Group Selection Checkbox Calculation
  const selectedInGroup = useMemo(() => {
    return group.items.filter((t) => selectedIdsSet.has(t.id));
  }, [group.items, selectedIdsSet]);

  const isAllGroupSelected = group.items.length > 0 && selectedInGroup.length === group.items.length;
  const isGroupIndeterminate = selectedInGroup.length > 0 && !isAllGroupSelected;

  const handleToggleGroupSelection = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onSelectAll) return;

    if (isAllGroupSelected) {
      // Deselect all in this group
      const remainingIds = selectedIds.filter((id: string) => !groupItemIdsSet.has(id));
      onSelectAll(remainingIds);
    } else {
      // Select all in this group
      const allIds = Array.from(new Set([...selectedIds, ...itemIds]));
      onSelectAll(allIds);
    }
  };

  const listScrollRef = useRef<HTMLDivElement>(null);
  const isGroupVirtualized = isExpanded && group.items.length > 35;
  const groupVirtualizer = useVirtualizer({
    count: group.items.length,
    getScrollElement: () => listScrollRef.current,
    estimateSize: () => 40,
    overscan: 8,
    enabled: isGroupVirtualized,
  });
  const virtualGroupRows = isGroupVirtualized ? groupVirtualizer.getVirtualItems() : [];
  const visibleGroupItems = isGroupVirtualized
    ? virtualGroupRows.map((vr) => group.items[vr.index]).filter((it): it is Item => Boolean(it))
    : group.items;
  const groupPadTop = isGroupVirtualized && virtualGroupRows.length > 0 ? virtualGroupRows[0].start : 0;
  const groupPadBottom =
    isGroupVirtualized && virtualGroupRows.length > 0
      ? Math.max(0, groupVirtualizer.getTotalSize() - virtualGroupRows[virtualGroupRows.length - 1].end)
      : 0;

  return (
    <div ref={setNodeRef} className={cn('w-full', isOver && 'bg-muted')}>
      {/* Sticky Group Header Row (Keyboard Navigable & Accordion Affordance) */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        aria-label={`Group ${group.label}, ${group.items.length} work items`}
        onClick={() => onToggleExpand(group.key)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand(group.key);
          }
        }}
        className="group/header relative h-9 pl-6 pr-2 sm:pr-2.5 flex items-center justify-between border-b border-border bg-muted/50 hover:bg-muted/70 select-none cursor-pointer transition-colors duration-0 focus-visible:outline-none"
      >
        {/* Group Multi-select Checkbox (Aligned with item checkboxes at left-1.5) */}
        <div
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="absolute left-1.5 top-1/2 -translate-y-1/2 size-4 flex items-center justify-center z-10"
        >
          <GroupCheckbox
            checked={isAllGroupSelected}
            indeterminate={isGroupIndeterminate}
            onChange={handleToggleGroupSelection}
            disabled={group.items.length === 0}
            ariaLabel={`Select all items in ${group.label}`}
          />
        </div>

        <div className="flex items-center gap-2 min-w-0">
          {/* Group Icon (State, Priority, Assignee Avatar, or Label Dot) */}
          {groupIcon}

          {/* Group Name */}
          <span className="text-13 font-semibold text-foreground tracking-tight truncate">
            {group.label}
          </span>

          {/* Item Count (Tabular Numbers, mono pill badge) */}
          <span className="font-mono text-11 text-muted-foreground font-medium tabular-nums ml-1 px-1.5 py-0.2 rounded-md bg-background border border-border shrink-0">
            {group.items.length}
          </span>
        </div>

        {/* Quick Add Button on Header (+) */}
        {!isReadOnly && (
          <div
            className="flex items-center"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <Button
              type="button"
              onClick={() => {
                if (!isExpanded) onToggleExpand(group.key);
                setQuickAddKey(group.key);
              }}
              variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-background/80 transition-colors cursor-pointer relative before:absolute before:-inset-2 md:before:hidden"
              aria-label={`Add work item to ${group.label}`}
            >
              <Plus className="size-3.5 shrink-0" />
            </Button>
          </div>
        )}
      </div>

      {/* Group Items */}
      {isExpanded && (
        <div
          ref={listScrollRef}
          className={cn('w-full', isGroupVirtualized && 'max-h-[65vh] overflow-y-auto')}
        >
          {group.items.length > 0 && (
            <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
              {groupPadTop > 0 && <div style={{ height: groupPadTop }} aria-hidden="true" />}
              {visibleGroupItems.map((item) => (
                <SortableItemRow
                  key={`${group.key}@@${item.id}`}
                  sortableId={`${group.key}@@${item.id}`}
                  groupKey={group.key}
                  item={item}
                  columns={columns}
                  projectStates={projectStates}
                  currentColumn={group.column}
                  isSelected={selectedIdsSet.has(item.id)}
                  onToggleSelect={onToggleSelect}
                  onEditItem={onEditItem}
                  onDuplicateItem={onDuplicateItem}
                  onDeleteItem={onDeleteItem}
                  onMoveItem={onMoveItem}
                  onUpdateItem={onUpdateItem}
                  displayOptions={displayOptions}
                  members={members}
                  labelMap={labelMap}
                  currentUserId={currentUserId}
                  isReadOnly={isReadOnly}
                  isChildrenExpanded={expandedChildParentIds?.has(item.id)}
                  onToggleExpandChildren={onToggleExpandChildren}
                  onUpdateChildItem={onUpdateChildItem}
                  onDeleteChildItem={onDeleteChildItem}
                  onAddChildItem={onAddChildItem}
                />
              ))}
              {groupPadBottom > 0 && <div style={{ height: groupPadBottom }} aria-hidden="true" />}
            </SortableContext>
          )}

          {/* Quick Add Form or Trigger Row */}
          {!isReadOnly && (
            <div>
              {isAdding ? (
                <div className="border-b border-border bg-background pl-6 pr-2 sm:pr-2.5 py-2">
                  <div className="h-9 flex items-center gap-2.5">
                    <Plus className="size-3.5 shrink-0 text-muted-foreground" />
                    {projectPrefix && (
                      <span className="font-mono text-12 font-medium text-muted-foreground shrink-0 select-none tracking-tight tabular-nums">
                        {projectPrefix}
                      </span>
                    )}
                    <Input
                      ref={inputRef}
                      type="text"
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleQuickAdd();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setQuickAddKey(null);
                          setQuickTitle('');
                        }
                      }}
                      onBlur={() => {
                        if (!quickTitle.trim()) {
                          setQuickAddKey(null);
                        }
                      }}
                      placeholder="New work item"
                      aria-label="New work item title"
                      className="h-7 w-full border-none bg-transparent px-1 text-13 text-foreground placeholder:text-muted-foreground shadow-none focus-visible:ring-0 font-normal"
                    />
                  </div>
                  <div className="pl-6 text-11 text-muted-foreground select-none">
                    Press <kbd className="font-mono px-1 py-0.5 rounded-md bg-muted text-foreground text-10">Enter</kbd> to add another, <kbd className="font-mono px-1 py-0.5 rounded-md bg-muted text-foreground text-10">Esc</kbd> to cancel
                  </div>
                </div>
              ) : (
                <Button variant="ghost"
                  type="button"
                  onClick={() => setQuickAddKey(group.key)}
                  className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:pl-6 has-[>svg]:pr-2 sm:has-[>svg]:pr-2.5 h-9 pl-6 pr-2 sm:pr-2.5 w-full flex items-center gap-2.5 text-13 text-muted-foreground hover:text-foreground hover:bg-muted/40 cursor-pointer border-b border-border text-left font-normal transition-colors duration-0 focus-visible:outline-none"
                >
                  <Plus className="size-3.5 shrink-0" />
                  <span>New work item</span>
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
