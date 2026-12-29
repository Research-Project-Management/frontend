'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  Users,
  AtSign,
  Tag,
  Paperclip,
  CalendarClock,
  Calendar,
  UserCircle,
  User,
  Check,
  FileText,
  BookOpen,
  Link2,
  Layers,
} from 'lucide-react';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from '@/shared/components/ui/dropdown-menu';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/shared/components/ui/tooltip';
import { cn } from "@/shared/lib/utils";
import { getFilterArrayValue } from '@/features/projects/project-id/work-items/domain/work-item.domain';
import type {
  Item,
  Priority,
  StateGroup,
  DueDateFilterOption,
  Filters,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  resolveStateId,
} from '@/features/projects/project-id/work-items/utils/item';
import type { AssigneeFilterOption } from '@/features/projects/project-id/work-items/hooks/use-topbar';

import {
  StatusIcon,
  BacklogStatusIcon as StateBacklogIcon,
  TodoStatusIcon as StateTodoIcon,
  InProgressStatusIcon as StateInProgressIcon,
  DoneStatusIcon as StateDoneIcon,
  CancelledStatusIcon as StateCancelledIcon,
  CancelledStatusIcon as StateGroupCancelledIcon,
  UrgentPriorityBoxIcon as PriorityUrgentIcon,
  HighPriorityBoxIcon as PriorityHighIcon,
  MediumPriorityBoxIcon as PriorityMediumIcon,
  LowPriorityBoxIcon as PriorityLowIcon,
  NonePriorityBoxIcon as PriorityNoneIcon,
  FilterFunnelIcon,
  TextLinesIcon,
  ItemsIcon,
  ParentBranchIcon,
  ConcentricCirclesIcon,
  PrioritySignalBarsIcon,
  WorkItemsIcon,
} from '@/shared/components/icons';
import { Input } from '@/shared/components/ui/input';

export {
  FilterFunnelIcon,
  TextLinesIcon,
  ItemsIcon,
  ParentBranchIcon,
  ConcentricCirclesIcon,
  PrioritySignalBarsIcon,
  WorkItemsIcon,
  StateBacklogIcon,
  StateTodoIcon,
  StateInProgressIcon,
  StateDoneIcon,
  StateCancelledIcon,
  StateGroupCancelledIcon,
  PriorityUrgentIcon,
  PriorityHighIcon,
  PriorityMediumIcon,
  PriorityLowIcon,
  PriorityNoneIcon,
};

import {
  CREATED_UPDATED_DATE_OPTIONS,
  DateFilterSubmenu,
  MemberFilterSubmenu,
  SubmenuSearchBar,
} from './filter-submenus';
import { FilterDropdownMenu } from './FilterDropdownMenu';

// ── Filter Dropdown Props & Configuration ───────────────────────────────────

import type { FilterDropdownProps } from '@/features/projects/project-id/work-items/types/item.types';
import type { FilterItemConfig } from '@/features/projects/project-id/work-items/types/item.types';

export type { FilterDropdownProps, FilterItemConfig };

const FILTER_ITEMS: FilterItemConfig[] = [
  { id: 'state', label: 'State', icon: ConcentricCirclesIcon },
  { id: 'state-group', label: 'State Group', icon: ConcentricCirclesIcon },
  { id: 'priority', label: 'Priority', icon: PrioritySignalBarsIcon },
  { id: 'assignees', label: 'Assignee', icon: Users },
  { id: 'label', label: 'Label', icon: Tag },
  { id: 'due-date', label: 'Due date', icon: Calendar },
  { id: 'start-date', label: 'Start date', icon: CalendarClock },
  { id: 'parent', label: 'Parent', icon: ParentBranchIcon },
  { id: 'attach', label: 'Attach', icon: Paperclip },
  { id: 'mentions', label: 'Mentions', icon: AtSign },
  { id: 'created-by', label: 'Created by', icon: UserCircle },
  { id: 'created-at', label: 'Created at', icon: Calendar },
  { id: 'updated-at', label: 'Updated at', icon: Calendar },
  { id: 'work-items', label: 'Work items', icon: ItemsIcon },
];

export function FilterDropdown({
  items = [],
  labels = [],
  columns = [],
  selectedColumnIds = [],
  onToggleColumn,
  assignees = [],
  members,
  selectedAssigneeIds = [],
  onToggleAssignee,
  selectedPriorities = [],
  onTogglePriority,
  dueDateFilter,
  onDueDateFilterChange,
  filters,
  onToggleFilter,
}: FilterDropdownProps) {
  const [filterQuery, setFilterQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [subSearch, setSubSearch] = useState<Record<string, string>>({});

  const getSubSearch = (key: string) => subSearch[key] || '';
  const setSubSearchVal = (key: string, val: string) =>
    setSubSearch((prev) => ({ ...prev, [key]: val }));

  // Normalize project members for Mentions and Created by
  const membersList = useMemo(() => {
    const map = new Map<string, AssigneeFilterOption>();

    if (Array.isArray(members) && members.length > 0) {
      for (const m of members) {
        const memberObj = m as { userId?: string; user?: { id?: string; name?: string; avatar?: string | null }; id?: string; name?: string; avatar?: string | null };
        const id = memberObj.userId || memberObj.user?.id || memberObj.id;
        if (!id) continue;
        const name = memberObj.name || memberObj.user?.name || 'Member';
        const avatar = memberObj.avatar || memberObj.user?.avatar || undefined;
        if (!map.has(id)) {
          map.set(id, { id, name, avatar });
        }
      }
    }

    if (Array.isArray(assignees)) {
      for (const a of assignees) {
        if (a.id !== '__unassigned__' && a.id !== 'unassigned' && !map.has(a.id)) {
          map.set(a.id, a);
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'vi'));
  }, [members, assignees]);

  const supportedItems = useMemo(() => {
    const hasUnified = Boolean(onToggleFilter);
    const hasAnyHandler =
      hasUnified ||
      Boolean(onToggleColumn) ||
      Boolean(onTogglePriority) ||
      Boolean(onToggleAssignee) ||
      Boolean(onDueDateFilterChange);
    if (!hasAnyHandler || hasUnified) return FILTER_ITEMS;
    return FILTER_ITEMS.filter((item) => {
      if (item.id === 'state') return Boolean(onToggleColumn) && columns.length > 0;
      if (item.id === 'priority') return Boolean(onTogglePriority);
      if (item.id === 'assignees') return Boolean(onToggleAssignee);
      if (item.id === 'due-date') return Boolean(onDueDateFilterChange);
      return false;
    });
  }, [
    onToggleFilter,
    onToggleColumn,
    columns.length,
    onTogglePriority,
    onToggleAssignee,
    onDueDateFilterChange,
  ]);

  const filteredItems = useMemo(() => {
    if (!filterQuery.trim()) return supportedItems;
    const q = filterQuery.toLowerCase().trim();
    return supportedItems.filter((item) => item.label.toLowerCase().includes(q));
  }, [filterQuery, supportedItems]);

  // Central toggle helper
  const handleToggle = <K extends keyof Filters>(key: K, item: Filters[K] extends (infer E)[] ? E : string) => {
    if (onToggleFilter) {
      onToggleFilter(key, item);
    } else {
      if (key === 'state' && onToggleColumn) onToggleColumn(item as string);
      if (key === 'assignees' && onToggleAssignee) onToggleAssignee(item as string);
      if (key === 'priority' && onTogglePriority) onTogglePriority(item as Priority);
      if (key === 'due_date' && onDueDateFilterChange) onDueDateFilterChange((item || 'all') as DueDateFilterOption);
    }
  };

  // Central active state checker
  const isItemActive = <K extends keyof Filters>(key: K, item: unknown): boolean => {
    const arr = getFilterArrayValue(filters ?? {}, key);
    if (filters && Array.isArray(filters[key])) {
      return arr.includes(item);
    }
    if (key === 'state') return selectedColumnIds.includes(item as string);
    if (key === 'assignees') return selectedAssigneeIds.includes(item as string);
    if (key === 'priority') return selectedPriorities.includes(item as Priority);
    if (key === 'due_date') return dueDateFilter === item;
    return false;
  };

  // Combine project labels with unique labels found on items
  const availableLabels = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color?: string }>();
    if (Array.isArray(labels)) {
      for (const lbl of labels) {
        if (lbl?.id && !map.has(lbl.id)) {
          map.set(lbl.id, {
            id: lbl.id,
            name: lbl.name || lbl.id,
            color: lbl.color || '#0969DA',
          });
        }
      }
    }
    for (const t of items) {
      if (Array.isArray(t.labels)) {
        for (const l of t.labels) {
          if (!l) continue;
          if (typeof l === 'string') {
            if (!map.has(l)) map.set(l, { id: l, name: l, color: '#3b82f6' });
          } else if (typeof l === 'object' && l !== null) {
            const lbl = l as { id?: string; name?: string; title?: string; color?: string };
            const id = lbl.id || lbl.name;
            const name = lbl.name || lbl.title || id || 'Label';
            if (id && !map.has(id)) {
              map.set(id, { id, name, color: lbl.color || '#0969DA' });
            }
          }
        }
      }
    }
    return Array.from(map.values());
  }, [labels, items]);

  return (
    <FilterDropdownMenu
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      filterQuery={filterQuery}
      onFilterQueryChange={setFilterQuery}
      subSearch={subSearch}
      getSubSearch={getSubSearch}
      setSubSearchVal={setSubSearchVal}
      items={items}
      columns={columns}
      assignees={assignees}
      selectedAssigneeIds={selectedAssigneeIds}
      dueDateFilter={dueDateFilter}
      filters={filters}
      membersList={membersList}
      availableLabels={availableLabels}
      filteredItems={filteredItems}
      isItemActive={isItemActive}
      handleToggle={handleToggle}
    />
  );
}

export default FilterDropdown;
