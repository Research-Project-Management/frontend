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

// ── Submenu Search Input Component ──────────────────────────────────────────

export function SubmenuSearchBar({
  value,
  onChange,
  placeholder = 'Search...',
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="p-1 pb-1.5 border-b border-border mb-1" onClick={(e) => e.stopPropagation()}>
      <div className="relative flex items-center">
        <Search className="absolute left-2 size-3.5 text-muted-foreground pointer-events-none shrink-0" />
        <Input
          type="text"
          placeholder={placeholder}
          aria-label={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="h-7 pl-7 pr-2 text-12 bg-background border-border placeholder:text-muted-foreground shadow-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>
    </div>
  );
}

export function MemberFilterSubmenu({
  icon: Icon,
  label,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  users,
  isSelected,
  onSelectUser,
  showUnassigned = false,
  isUnassignedSelected = false,
  onSelectUnassigned,
  showEmptyMessage = false,
}: {
  icon: React.ElementType;
  label: string;
  hasActive: boolean;
  searchValue: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  users: AssigneeFilterOption[];
  isSelected: (userId: string) => boolean;
  onSelectUser: (userId: string) => void;
  showUnassigned?: boolean;
  isUnassignedSelected?: boolean;
  onSelectUnassigned?: () => void;
  showEmptyMessage?: boolean;
}) {
  const q = searchValue.toLowerCase().trim();
  const filteredUsers = users.filter((u) => !q || (u.name || '').toLowerCase().includes(q));

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted">
        <Icon className="size-4 shrink-0 text-foreground" />
        <span>{label}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-56 p-1 rounded-md border-border bg-popover text-12 shadow-overlay max-h-60 overflow-y-auto">
        <SubmenuSearchBar
          value={searchValue}
          onChange={onSearchChange}
          placeholder={searchPlaceholder}
        />
        {showUnassigned && onSelectUnassigned && (
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              onSelectUnassigned();
            }}
            className="flex items-center justify-between px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted"
          >
            <div className="flex items-center gap-2 min-w-0">
              <User className="size-4 text-foreground shrink-0" />
              <span>Unassigned</span>
            </div>
            {isUnassignedSelected && <Check className="size-3.5 text-foreground shrink-0" />}
          </DropdownMenuItem>
        )}
        {showEmptyMessage && filteredUsers.length === 0 ? (
          <div className="px-3 py-2 text-12 text-foreground/60 text-center">
            No members found
          </div>
        ) : (
          filteredUsers.map((user) => {
            const active = isSelected(user.id);
            return (
              <DropdownMenuItem
                key={user.id}
                onSelect={(e) => {
                  e.preventDefault();
                  onSelectUser(user.id);
                }}
                className="flex items-center justify-between px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {user.avatar ? (
                    <Avatar className="size-4 shrink-0">
                      <AvatarImage src={user.avatar} />
                      <AvatarFallback className="text-9">
                        {(user.name || 'U').slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  ) : (
                    <div className="size-4 rounded-full bg-muted flex items-center justify-center text-9 font-medium shrink-0">
                      {(user.name || 'U').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <span className="truncate">{user.name}</span>
                </div>
                {active && <Check className="size-3.5 text-foreground shrink-0" />}
              </DropdownMenuItem>
            );
          })
        )}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

export function DateFilterSubmenu({
  icon: Icon,
  label,
  searchValue,
  options,
  isSelected,
  onSelectOption,
  widthClass = 'w-48',
}: {
  icon: React.ElementType;
  label: string;
  hasActive: boolean;
  searchValue: string;
  onSearchChange: (val: string) => void;
  options: ReadonlyArray<{ id: string; label: string }>;
  isSelected: (id: string) => boolean;
  onSelectOption: (id: string) => void;
  widthClass?: string;
}) {
  const q = searchValue.toLowerCase().trim();
  const filteredOptions = options.filter((opt) => !q || opt.label.toLowerCase().includes(q));

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="flex items-center gap-2 px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted">
        <Icon className="size-4 shrink-0 text-foreground" />
        <span>{label}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className={`${widthClass} p-1 rounded-md border-border bg-popover text-12 shadow-overlay`}>
        {filteredOptions.map((opt) => {
          const active = isSelected(opt.id);
          return (
            <DropdownMenuItem
              key={opt.id}
              onSelect={(e) => {
                e.preventDefault();
                onSelectOption(opt.id);
              }}
              className="flex items-center justify-between px-2 py-1.5 text-12 rounded-md cursor-pointer text-foreground hover:bg-muted focus:bg-muted"
            >
              <span>{opt.label}</span>
              {active && <Check className="size-3.5 text-foreground shrink-0" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

export const CREATED_UPDATED_DATE_OPTIONS = [
  { id: 'today', label: 'Today' },
  { id: 'this_week', label: 'This week' },
  { id: 'this_month', label: 'This month' },
  { id: 'this_year', label: 'This year' },
] as const;
