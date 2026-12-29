'use client';

import React, { useState, useMemo } from 'react';
import { Search, Users, AtSign, Tag, Paperclip, CalendarClock, Calendar, UserCircle, User, Check, FileText, BookOpen, Link2, Layers } from 'lucide-react';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from '@/shared/components/ui/dropdown-menu';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/shared/components/ui/tooltip';
import { cn } from "@/shared/lib/utils";
import { getFilterArrayValue } from '@/features/projects/project-id/work-items/domain/work-item.domain';
import type { Item, Priority, StateGroup, DueDateFilterOption, Filters } from '@/features/projects/project-id/work-items/types/item.types';
import { resolveStateId } from '@/features/projects/project-id/work-items/utils/item';
import { StatusIcon, BacklogStatusIcon as StateBacklogIcon, TodoStatusIcon as StateTodoIcon, InProgressStatusIcon as StateInProgressIcon, DoneStatusIcon as StateDoneIcon, CancelledStatusIcon as StateCancelledIcon, CancelledStatusIcon as StateGroupCancelledIcon, UrgentPriorityBoxIcon as PriorityUrgentIcon, HighPriorityBoxIcon as PriorityHighIcon, MediumPriorityBoxIcon as PriorityMediumIcon, LowPriorityBoxIcon as PriorityLowIcon, NonePriorityBoxIcon as PriorityNoneIcon, FilterFunnelIcon, TextLinesIcon, ItemsIcon, ParentBranchIcon, ConcentricCirclesIcon, PrioritySignalBarsIcon, WorkItemsIcon } from '@/shared/components/icons';
import { Input } from '@/shared/components/ui/input';
import type { FilterDropdownProps, FilterItemConfig } from '@/features/projects/project-id/work-items/types/item.types';
import type { AssigneeFilterOption } from '@/features/projects/project-id/work-items/hooks/use-topbar';
import { CREATED_UPDATED_DATE_OPTIONS, DateFilterSubmenu, MemberFilterSubmenu, SubmenuSearchBar } from './filter-submenus';
type FilterDropdownMenuProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  filterQuery: string;
  onFilterQueryChange: (value: string) => void;
  subSearch: Record<string, string>;
  getSubSearch: (key: string) => string;
  setSubSearchVal: (key: string, value: string) => void;
  items: NonNullable<FilterDropdownProps['items']>;
  columns: NonNullable<FilterDropdownProps['columns']>;
  assignees: AssigneeFilterOption[];
  selectedAssigneeIds: string[];
  dueDateFilter?: FilterDropdownProps['dueDateFilter'];
  filters?: FilterDropdownProps['filters'];
  membersList: AssigneeFilterOption[];
  availableLabels: Array<{ id: string; name: string; color?: string }>;
  filteredItems: FilterItemConfig[];
  isItemActive: (key: keyof Filters, item: unknown) => boolean;
  handleToggle: (key: keyof Filters, item: string) => void;
};
export function FilterDropdownMenu({ isOpen, onOpenChange, filterQuery, onFilterQueryChange, getSubSearch, setSubSearchVal, items, columns, assignees, selectedAssigneeIds, dueDateFilter, filters, membersList, availableLabels, filteredItems, isItemActive, handleToggle }: FilterDropdownMenuProps) {
  return (
    <DropdownMenu open={isOpen} onOpenChange={onOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              className={cn(
                'size-8 rounded-md border border-border bg-background text-foreground hover:bg-muted cursor-pointer transition-colors relative shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden',
                isOpen && 'bg-muted',
              )}
              aria-label="Filters"
            >
              <FilterFunnelIcon className="size-4 text-foreground shrink-0" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          Filters
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="start"
        className="w-56 p-1 rounded-md border-border bg-popover text-12 shadow-overlay max-h-[85dvh] overflow-y-auto"
      >
        {/* Main Search Header */}
        <div className="p-1 pb-1.5 border-b border-border mb-1" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-2 px-2 py-1 rounded-md bg-background border border-border text-12 text-foreground focus-within:ring-1 focus-within:ring-ring">
            <Search className="size-3.5 text-foreground shrink-0" />
            <Input
              type="text"
              aria-label="Search filters"
              placeholder="Search filters..."
              value={filterQuery}
              onChange={(e) => onFilterQueryChange(e.target.value)}
              className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] w-full bg-transparent text-12 text-foreground placeholder:text-foreground/70 outline-none"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            />
          </div>
        </div>
        {/* Active filters count removed */}
        {/* 1. Work items (Submenu with Search) */}
        {filteredItems.some((i) => i.id === 'work-items') && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted">
              <ItemsIcon className="size-4 shrink-0 text-foreground" />
              <span>Work items</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-60 p-1 rounded-md border-border bg-popover text-12 shadow-overlay max-h-64 overflow-y-auto">
              <SubmenuSearchBar
                value={getSubSearch('work-items')}
                onChange={(v) => setSubSearchVal('work-items', v)}
                placeholder="Search..."
              />
              {items
                .filter((t: Item) => {
                  const q = getSubSearch('work-items').toLowerCase().trim();
                  if (!q) return true;
                  return (
                    (t.identifier || '').toLowerCase().includes(q) ||
                    (t.title || '').toLowerCase().includes(q)
                  );
                })
                .slice(0, 30)
                .map((item: Item) => {
                  const val = item.identifier || item.id;
                  const isSelected = isItemActive('work_items', val);
                  return (
                    <DropdownMenuItem
                      key={item.id}
                      onSelect={(e) => {
                        e.preventDefault();
                        handleToggle('work_items', val);
                      }}
                      className="flex items-center justify-between px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <WorkItemsIcon className="size-3.5 shrink-0 text-foreground" />
                        {item.identifier && (
                          <span className="font-mono text-11 text-foreground/75 shrink-0">
                            {item.identifier}
                          </span>
                        )}
                        <span className="truncate">{item.title}</span>
                      </div>
                      {isSelected && <Check className="size-3.5 text-foreground shrink-0 ml-2" />}
                    </DropdownMenuItem>
                  );
                })}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {/* 4. Parent (Submenu with Search) */}
        {filteredItems.some((i) => i.id === 'parent') && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted">
              <ParentBranchIcon className="size-4 shrink-0 text-foreground" />
              <span>Parent</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-60 p-1 rounded-md border-border bg-popover text-12 shadow-overlay max-h-64 overflow-y-auto">
              <SubmenuSearchBar
                value={getSubSearch('parent')}
                onChange={(v) => setSubSearchVal('parent', v)}
                placeholder="Search..."
              />
              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault();
                  handleToggle('parent', '__none__');
                }}
                className="flex items-center justify-between px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted"
              >
                <div className="flex items-center gap-2">
                  <ParentBranchIcon className="size-3.5 shrink-0 text-foreground" />
                  <span>None (Root items)</span>
                </div>
                {isItemActive('parent', '__none__') && (
                  <Check className="size-3.5 text-foreground shrink-0 ml-2" />
                )}
              </DropdownMenuItem>
              {items
                .filter((t: Item) => {
                  const q = getSubSearch('parent').toLowerCase().trim();
                  if (!q) return true;
                  return (
                    (t.identifier || '').toLowerCase().includes(q) ||
                    (t.title || '').toLowerCase().includes(q)
                  );
                })
                .slice(0, 30)
                .map((item: Item) => {
                  const isSelected = isItemActive('parent', item.id);
                  return (
                    <DropdownMenuItem
                      key={item.id}
                      onSelect={(e) => {
                        e.preventDefault();
                        handleToggle('parent', item.id);
                      }}
                      className="flex items-center justify-between px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ParentBranchIcon className="size-3.5 shrink-0 text-foreground" />
                        {item.identifier && (
                          <span className="font-mono text-11 text-foreground/75 shrink-0">
                            {item.identifier}
                          </span>
                        )}
                        <span className="truncate">{item.title}</span>
                      </div>
                      {isSelected && <Check className="size-3.5 text-foreground shrink-0 ml-2" />}
                    </DropdownMenuItem>
                  );
                })}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {/* 5. State (Submenu with Search & Icons) */}
        {filteredItems.some((i) => i.id === 'state') && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted">
              <ConcentricCirclesIcon className="size-4 shrink-0 text-foreground" />
              <span>State</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-56 p-1 rounded-md border-border bg-popover text-12 shadow-overlay max-h-64 overflow-y-auto">
              <SubmenuSearchBar
                value={getSubSearch('state')}
                onChange={(v) => setSubSearchVal('state', v)}
                placeholder="Search..."
              />
              {columns
                .filter((col) => {
                  const q = getSubSearch('state').toLowerCase().trim();
                  if (!q) return true;
                  return (col.title || '').toLowerCase().includes(q);
                })
                .map((col) => {
                  const columnId = resolveStateId(col);
                  const isSelected = isItemActive('state', columnId);
                  return (
                    <DropdownMenuItem
                      key={columnId}
                      onSelect={(e) => {
                        e.preventDefault();
                        handleToggle('state', columnId);
                      }}
                      className="flex items-center justify-between px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <StatusIcon
                          id={columnId}
                          title={col.title}
                          group={col.group}
                          color={col.color || col.accentColor}
                          className="size-3.5 shrink-0"
                        />
                        <span className="truncate">{col.title}</span>
                      </div>
                      {isSelected && <Check className="size-3.5 text-foreground shrink-0" />}
                    </DropdownMenuItem>
                  );
                })}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {/* 6. State Group (Submenu with Search & Icons) */}
        {filteredItems.some((i) => i.id === 'state-group') && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted">
              <ConcentricCirclesIcon className="size-4 shrink-0 text-foreground" />
              <span>State Group</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-56 p-1 rounded-md border-border bg-popover text-12 shadow-overlay">
              <SubmenuSearchBar
                value={getSubSearch('state-group')}
                onChange={(v) => setSubSearchVal('state-group', v)}
                placeholder="Search..."
              />
              {(
                [
                  { id: 'backlog', label: 'Backlog', icon: StateBacklogIcon },
                  { id: 'unstarted', label: 'Unstarted', icon: StateTodoIcon },
                  { id: 'started', label: 'Started', icon: StateInProgressIcon },
                  { id: 'completed', label: 'Completed', icon: StateDoneIcon },
                  { id: 'cancelled', label: 'Cancelled', icon: StateGroupCancelledIcon },
                ] as const
              )
                .filter((item) => {
                  const q = getSubSearch('state-group').toLowerCase().trim();
                  if (!q) return true;
                  return item.label.toLowerCase().includes(q);
                })
                .map((item) => {
                  const active = isItemActive('state_group', item.id);
                  const IconComp = item.icon;
                  return (
                    <DropdownMenuItem
                      key={item.id}
                      onSelect={(e) => {
                        e.preventDefault();
                        handleToggle('state_group', item.id as StateGroup);
                      }}
                      className="flex items-center justify-between px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <IconComp className="size-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </div>
                      {active && <Check className="size-3.5 text-foreground shrink-0" />}
                    </DropdownMenuItem>
                  );
                })}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {/* 7. Assignees (Submenu with Search & Avatars) */}
        {filteredItems.some((i) => i.id === 'assignees') && (
          <MemberFilterSubmenu
            icon={Users}
            label="Assignees"
            hasActive={(filters?.assignees.length ?? selectedAssigneeIds.length) > 0}
            searchValue={getSubSearch('assignees')}
            onSearchChange={(v) => setSubSearchVal('assignees', v)}
            users={assignees}
            isSelected={(id) => isItemActive('assignees', id)}
            onSelectUser={(id) => handleToggle('assignees', id)}
            showUnassigned
            isUnassignedSelected={
              isItemActive('assignees', '__unassigned__') || isItemActive('assignees', 'unassigned')
            }
            onSelectUnassigned={() => handleToggle('assignees', '__unassigned__')}
          />
        )}
        {/* 8. Priority (Submenu with Search & Signal Bar Icons) */}
        {filteredItems.some((i) => i.id === 'priority') && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted">
              <PrioritySignalBarsIcon className="size-4 shrink-0 text-foreground" />
              <span>Priority</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-52 p-1 rounded-md border-border bg-popover text-12 shadow-overlay">
              <SubmenuSearchBar
                value={getSubSearch('priority')}
                onChange={(v) => setSubSearchVal('priority', v)}
                placeholder="Search..."
              />
              {(
                [
                  { id: 'urgent', label: 'Urgent', icon: PriorityUrgentIcon },
                  { id: 'high', label: 'High', icon: PriorityHighIcon },
                  { id: 'medium', label: 'Medium', icon: PriorityMediumIcon },
                  { id: 'low', label: 'Low', icon: PriorityLowIcon },
                  { id: 'none', label: 'None', icon: PriorityNoneIcon },
                ] as const
              )
                .filter((p) => {
                  const q = getSubSearch('priority').toLowerCase().trim();
                  if (!q) return true;
                  return p.label.toLowerCase().includes(q);
                })
                .map((p) => {
                  const isSelected = isItemActive('priority', p.id as Priority);
                  const IconComp = p.icon;
                  return (
                    <DropdownMenuItem
                      key={p.id}
                      onSelect={(e) => {
                        e.preventDefault();
                        handleToggle('priority', p.id as Priority);
                      }}
                      className="flex items-center justify-between px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <IconComp className="size-3.5 shrink-0" />
                        <span>{p.label}</span>
                      </div>
                      {isSelected && <Check className="size-3.5 text-foreground shrink-0" />}
                    </DropdownMenuItem>
                  );
                })}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {/* 9. Mentions (Submenu with Search & Avatars) */}
        {filteredItems.some((i) => i.id === 'mentions') && (
          <MemberFilterSubmenu
            icon={AtSign}
            label="Mentions"
            hasActive={(filters?.mentions.length ?? 0) > 0}
            searchValue={getSubSearch('mentions')}
            onSearchChange={(v) => setSubSearchVal('mentions', v)}
            users={membersList}
            isSelected={(id) => isItemActive('mentions', id)}
            onSelectUser={(id) => handleToggle('mentions', id)}
            showEmptyMessage
          />
        )}
        {/* 10. Label (Submenu with Search) */}
        {filteredItems.some((i) => i.id === 'label') && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted">
              <Tag className="size-4 shrink-0 text-foreground" />
              <span>Label</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-52 p-1 rounded-md border-border bg-popover text-12 shadow-overlay max-h-56 overflow-y-auto">
              <SubmenuSearchBar
                value={getSubSearch('label')}
                onChange={(v) => setSubSearchVal('label', v)}
                placeholder="Search..."
              />
              {availableLabels.length === 0 ? (
                <div className="px-2 py-3 text-center text-12 text-muted-foreground">
                  No labels
                </div>
              ) : (
                <div className="space-y-0.5">
                  {availableLabels
                    .filter((l) => {
                      const q = getSubSearch('label').toLowerCase().trim();
                      if (!q) return true;
                      return l.name.toLowerCase().includes(q) || l.id.toLowerCase().includes(q);
                    })
                    .map((label) => {
                      const isSelected = isItemActive('labels', label.id) || isItemActive('labels', label.name);
                      const tint = label.color || '#64748b';
                      return (
                        <DropdownMenuItem
                          key={label.id}
                          onSelect={(e) => {
                            e.preventDefault();
                            handleToggle('labels', label.id);
                          }}
                          className="flex items-center gap-2 px-2 py-1.5 text-12 font-normal text-foreground rounded-md cursor-pointer hover:bg-muted focus:bg-muted"
                        >
                          <Checkbox
                            checked={isSelected}
                            tabIndex={-1}
                            aria-hidden="true"
                            className="size-3.5 rounded-sm pointer-events-none shrink-0"
                          />
                          <Tag
                            className="size-3.5 shrink-0"
                            style={{ color: tint, fill: tint }}
                          />
                          <span className="truncate">{label.name}</span>
                        </DropdownMenuItem>
                      );
                    })}
                </div>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {/* 12. Attach (Submenu with Search) */}
        {filteredItems.some((i) => i.id === 'attach') && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted">
              <Paperclip className="size-4 shrink-0 text-foreground" />
              <span>Attach</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-56 p-1 rounded-md border-border bg-popover text-12 shadow-overlay">
              <SubmenuSearchBar
                value={getSubSearch('attach')}
                onChange={(v) => setSubSearchVal('attach', v)}
                placeholder="Search..."
              />
              {(
                [
                  { id: 'has:attach', label: 'Has Attachments', icon: Layers },
                  { id: 'attach:pages', label: 'Pages', icon: FileText },
                  { id: 'attach:papers', label: 'Papers (Literature)', icon: BookOpen },
                  { id: 'attach:files', label: 'Files', icon: Paperclip },
                  { id: 'attach:links', label: 'Links', icon: Link2 },
                ] as const
              )
                .filter((item) => {
                  const q = getSubSearch('attach').toLowerCase().trim();
                  if (!q) return true;
                  return item.label.toLowerCase().includes(q);
                })
                .map((item) => {
                  const IconComp = item.icon;
                  const isSelected = isItemActive('attach', item.id);
                  return (
                    <DropdownMenuItem
                      key={item.id}
                      onSelect={(e) => {
                        e.preventDefault();
                        handleToggle('attach', item.id);
                      }}
                      className="flex items-center justify-between px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <IconComp className="size-3.5 shrink-0 text-foreground" />
                        <span>{item.label}</span>
                      </div>
                      {isSelected && <Check className="size-3.5 text-foreground shrink-0" />}
                    </DropdownMenuItem>
                  );
                })}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {/* 13. Start date (Submenu with Search) */}
        {filteredItems.some((i) => i.id === 'start-date') && (
          <DateFilterSubmenu
            icon={CalendarClock}
            label="Start date"
            hasActive={(filters?.start_date.length ?? 0) > 0}
            searchValue={getSubSearch('start-date')}
            onSearchChange={(v) => setSubSearchVal('start-date', v)}
            options={[
              { id: 'today', label: 'Today' },
              { id: 'this_week', label: 'This week' },
              { id: 'this_month', label: 'This month' },
              { id: 'next_week', label: 'Next week' },
              { id: 'no_date', label: 'No start date' },
            ]}
            isSelected={(id) => isItemActive('start_date', id)}
            onSelectOption={(id) => handleToggle('start_date', id)}
          />
        )}
        {/* 14. Due date (Submenu with Search) */}
        {filteredItems.some((i) => i.id === 'due-date') && (
          <DateFilterSubmenu
            icon={Calendar}
            label="Due date"
            hasActive={(filters?.due_date.length ?? (dueDateFilter && dueDateFilter !== 'all' ? 1 : 0)) > 0}
            searchValue={getSubSearch('due-date')}
            onSearchChange={(v) => setSubSearchVal('due-date', v)}
            widthClass="w-52"
            options={[
              { id: 'overdue', label: 'Overdue' },
              { id: 'today', label: 'Today' },
              { id: 'this_week', label: 'This week' },
              { id: 'this_month', label: 'This month' },
              { id: 'no_date', label: 'No due date' },
            ]}
            isSelected={(id) => isItemActive('due_date', id)}
            onSelectOption={(id) => handleToggle('due_date', id as DueDateFilterOption)}
          />
        )}
        {/* 15. Created at (Submenu with Search) */}
        {filteredItems.some((i) => i.id === 'created-at') && (
          <DateFilterSubmenu
            icon={Calendar}
            label="Created at"
            hasActive={(filters?.created_at.length ?? 0) > 0}
            searchValue={getSubSearch('created-at')}
            onSearchChange={(v) => setSubSearchVal('created-at', v)}
            options={CREATED_UPDATED_DATE_OPTIONS}
            isSelected={(id) => isItemActive('created_at', id)}
            onSelectOption={(id) => handleToggle('created_at', id)}
          />
        )}
        {/* 16. Updated at (Submenu with Search) */}
        {filteredItems.some((i) => i.id === 'updated-at') && (
          <DateFilterSubmenu
            icon={Calendar}
            label="Updated at"
            hasActive={(filters?.updated_at.length ?? 0) > 0}
            searchValue={getSubSearch('updated-at')}
            onSearchChange={(v) => setSubSearchVal('updated-at', v)}
            options={CREATED_UPDATED_DATE_OPTIONS}
            isSelected={(id) => isItemActive('updated_at', id)}
            onSelectOption={(id) => handleToggle('updated_at', id)}
          />
        )}
        {/* 17. Created by (Submenu with Search & Avatars) */}
        {filteredItems.some((i) => i.id === 'created-by') && (
          <MemberFilterSubmenu
            icon={UserCircle}
            label="Created by"
            hasActive={(filters?.created_by.length ?? 0) > 0}
            searchValue={getSubSearch('created-by')}
            onSearchChange={(v) => setSubSearchVal('created-by', v)}
            users={membersList}
            isSelected={(id) => isItemActive('created_by', id)}
            onSelectUser={(id) => handleToggle('created_by', id)}
            showEmptyMessage
          />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
