'use client';

import React, { useMemo, useState } from 'react';
import { Users, Check } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { ItemHelpers } from '@/features/projects/project-id/work-items/utils/item';
import type {
  ProjectMember,
  MemberPickerProps,
} from '@/features/projects/project-id/work-items/types/item.types';

export type { MemberPickerProps };

export function AssigneeUserIcon({ className }: { className?: string }) {
  return <Users className={cn('size-3.5 shrink-0 text-foreground', className)} />;
}

export function AvatarStack({
  users,
  max = 3,
  size = 'sm',
  className,
}: {
  users: Array<{ id?: string; name?: string | null; avatar?: string | null }>;
  max?: number;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  if (!users || users.length === 0) return null;

  const sizeClass =
    size === 'xs'
      ? 'size-[18px] text-9'
      : size === 'md'
        ? 'size-6 text-11'
        : 'size-5 text-10';
  const counterSizeClass =
    size === 'xs'
      ? 'h-[18px] min-w-[18px] px-1 text-9'
      : size === 'md'
        ? 'h-6 min-w-6 px-1.5 text-11'
        : 'h-5 min-w-5 px-1 text-10';
  const spacingClass = size === 'md' ? '-space-x-1.5' : '-space-x-1';
  const visible = users.slice(0, max);
  const remaining = users.length - max;

  return (
    <div className={cn('inline-flex items-center', spacingClass, className)}>
      {visible.map((u, i) => {
        const name = u.name || 'Member';
        const initials = ItemHelpers.getInitials(name);
        return (
          <Avatar
            key={u.id || i}
            style={{ zIndex: i + 1 }}
            className={cn(
              sizeClass,
              'relative ring-2 ring-background border border-border/50 shrink-0 select-none'
            )}
            title={name}
          >
            <AvatarImage src={u.avatar || undefined} alt={name} />
            <AvatarFallback className="bg-muted font-medium text-foreground">
              {initials}
            </AvatarFallback>
          </Avatar>
        );
      })}
      {remaining > 0 && (
        <span
          style={{ zIndex: visible.length + 1 }}
          className={cn(
            counterSizeClass,
            'relative inline-flex items-center justify-center rounded-full bg-muted text-foreground font-mono font-medium leading-none ring-2 ring-background border border-border/60 shrink-0 select-none tabular-nums'
          )}
          title={`${remaining} more ${remaining === 1 ? 'member' : 'members'}`}
        >
          +{remaining}
        </span>
      )}
    </div>
  );
}

export function MemberPicker({
  open,
  onOpenChange,
  assigneeId,
  setAssigneeId,
  assigneeIds,
  setAssigneeIds,
  selectedMemberIds,
  onToggleMember,
  members,
  actionBtnClass,
  triggerLabel = 'Assignees',
  isMulti = false,
  disabled = false,
  isReadOnly = false,
  children,
}: MemberPickerProps) {
  const activeIds = useMemo<string[]>(() => {
    if (Array.isArray(selectedMemberIds)) return selectedMemberIds;
    if (assigneeIds && Array.isArray(assigneeIds)) return assigneeIds;
    if (assigneeId) return [assigneeId];
    return [];
  }, [selectedMemberIds, assigneeIds, assigneeId]);

  const selectedMembers = useMemo(() => {
    return activeIds
      .map((id) => {
        const found = (members || []).find((mem: ProjectMember) => {
          return (mem.user?.id || mem.userId || mem.id) === id;
        });
        return found
          ? {
              id,
              name: found.user?.name || found.name || 'Member',
              avatar: found.user?.avatar || found.avatar,
            }
          : null;
      })
      .filter((item): item is { id: string; name: string; avatar: string | undefined } =>
        Boolean(item)
      );
  }, [activeIds, members]);

  const handleToggleMember = (memberUserId: string) => {
    if (onToggleMember) {
      onToggleMember(memberUserId);
      return;
    }
    const isCurrentlySelected = activeIds.includes(memberUserId);
    if (isMulti || setAssigneeIds) {
      const nextIds = isCurrentlySelected
        ? activeIds.filter((id) => id !== memberUserId)
        : [...activeIds, memberUserId];
      if (setAssigneeIds) {
        setAssigneeIds(nextIds);
      } else {
        setAssigneeId?.(nextIds[0] ?? null);
      }
    } else {
      setAssigneeId?.(isCurrentlySelected ? null : memberUserId);
      onOpenChange(false);
    }
  };

  const handleClearAll = () => {
    if (setAssigneeIds) {
      setAssigneeIds([]);
    } else if (setAssigneeId) {
      setAssigneeId(null);
    } else if (onToggleMember) {
      activeIds.forEach((id) => onToggleMember(id));
    }
    if (!isMulti && !setAssigneeIds) {
      onOpenChange(false);
    }
  };

  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setPinnedIds(activeIds);
    }
    onOpenChange(nextOpen);
  };

  const sortedMembers = useMemo(() => {
    if (!members || members.length === 0) return [];
    const pinnedSet = new Set(pinnedIds);
    if (pinnedSet.size === 0) return members;
    const pinned: ProjectMember[] = [];
    const rest: ProjectMember[] = [];
    for (const mem of members) {
      const id = mem.user?.id || mem.userId || mem.id || '';
      if (pinnedSet.has(id)) pinned.push(mem);
      else rest.push(mem);
    }
    return [...pinned, ...rest];
  }, [members, pinnedIds]);

  const isDisabled = disabled || isReadOnly;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild disabled={isDisabled}>
        {children ? (
          children
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              'h-7 px-2.5 text-12 font-normal rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring',
              actionBtnClass,
              open && 'bg-muted border-border',
              selectedMembers.length > 0 && 'font-medium'
            )}
          >
            {selectedMembers.length > 1 ? (
              <div className="flex items-center gap-1.5">
                <AvatarStack users={selectedMembers} size="xs" max={3} />
                <span className="text-11 text-foreground tabular-nums">
                  {selectedMembers.length} assignees
                </span>
              </div>
            ) : selectedMembers.length === 1 ? (
              <>
                <Avatar className="size-3.5 shrink-0">
                  <AvatarImage src={selectedMembers[0].avatar || undefined} />
                  <AvatarFallback className="text-9">
                    {selectedMembers[0].name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate max-w-[100px]">{selectedMembers[0].name}</span>
              </>
            ) : (
              <>
                <AssigneeUserIcon />
                <span>{triggerLabel}</span>
              </>
            )}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={4}
        collisionPadding={12}
        className="w-60 p-0 rounded-md border border-border bg-popover shadow-overlay z-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command className="[&_[data-slot=command-input-wrapper]]:h-8 [&_[data-slot=command-input-wrapper]]:px-2.5 [&_[cmdk-input]]:h-8 [&_[cmdk-input]]:text-12">
          <CommandInput placeholder="Search members..." aria-label="Search members" />
          <CommandList className="max-h-56">
            <CommandEmpty className="py-3 text-12 text-muted-foreground">
              No members found
            </CommandEmpty>
            <CommandGroup className="p-1">
              {sortedMembers.map((member: ProjectMember, idx: number) => {
                const memberUserId =
                  member.user?.id || member.userId || member.id || `member-${idx}`;
                const userName = member.user?.name || member.name || 'Member';
                const userAvatar = member.user?.avatar || member.avatar;
                const fallbackInitials = userName.charAt(0).toUpperCase();
                const isSelected = activeIds.includes(memberUserId);

                return (
                  <CommandItem
                    key={memberUserId}
                    value={`${userName} ${memberUserId}`}
                    onSelect={() => handleToggleMember(memberUserId)}
                    className={cn(
                      'h-8 flex items-center justify-between px-2 rounded-md text-12 font-normal cursor-pointer',
                      isSelected && 'font-medium'
                    )}
                  >
                    <div className="flex items-center gap-2 truncate min-w-0">
                      <Avatar className="size-4.5 shrink-0">
                        <AvatarImage src={userAvatar || undefined} />
                        <AvatarFallback className="text-10 font-medium">
                          {fallbackInitials}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate text-foreground">{userName}</span>
                    </div>
                    {isSelected && <Check className="size-3.5 shrink-0 text-primary" />}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
          {activeIds.length > 0 && (
            <div className="flex items-center justify-between border-t border-border px-2.5 py-1.5 bg-surface">
              <span className="text-11 text-muted-foreground tabular-nums">
                {activeIds.length} assigned
              </span>
              <button
                type="button"
                onClick={handleClearAll}
                className="text-11 font-medium text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
