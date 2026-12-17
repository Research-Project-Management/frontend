'use client';

import React, { useMemo, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import type {
  ProjectMember,
  MemberPickerProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import { Input } from '@/shared/components/ui/input';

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
        const initial = name.trim().charAt(0).toUpperCase() || 'U';
        return (
          <Avatar
            key={u.id || i}
            style={{ zIndex: i + 1 }}
            className={cn(
              sizeClass,
              'relative ring-1 ring-background border border-border/60 shrink-0 select-none'
            )}
            title={name}
          >
            <AvatarImage src={u.avatar || undefined} alt={name} />
            <AvatarFallback className="bg-muted font-medium leading-none text-foreground">
              {initial}
            </AvatarFallback>
          </Avatar>
        );
      })}
      {remaining > 0 && (
        <span
          style={{ zIndex: visible.length + 1 }}
          className={cn(
            counterSizeClass,
            'relative inline-flex items-center justify-center rounded-full bg-muted text-foreground font-mono font-medium leading-none ring-1 ring-background border border-border/60 shrink-0 select-none tabular-nums'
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
    }
  };

  const [search, setSearch] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setPinnedIds(activeIds);
    }
    setSearch('');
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

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedMembers;
    return sortedMembers.filter((member) => {
      const userName = member.user?.name || member.name || 'Member';
      return userName.toLowerCase().includes(q);
    });
  }, [sortedMembers, search]);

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
        className="w-56 p-0 rounded-md border border-border bg-popover shadow-overlay z-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1.5 px-2.5 h-8 border-b border-border">
          <Search className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            aria-label="Search members"
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] w-full bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none"
          />
        </div>
        <div className="max-h-56 overflow-y-auto p-1 space-y-0.5">
          {filteredMembers.length === 0 ? (
            <div className="py-3 text-center text-12 text-muted-foreground">
              No members found
            </div>
          ) : (
            filteredMembers.slice(0, 50).map((member: ProjectMember, idx: number) => {
              const memberUserId =
                member.user?.id || member.userId || member.id || `member-${idx}`;
              const userName = member.user?.name || member.name || 'Member';
              const userAvatar = member.user?.avatar || member.avatar;
              const fallbackInitials = userName.charAt(0).toUpperCase();
              const isSelected = activeIds.includes(memberUserId);

              return (
                <div
                  key={memberUserId}
                  role="menuitemcheckbox"
                  tabIndex={0}
                  aria-checked={isSelected}
                  onClick={() => handleToggleMember(memberUserId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleMember(memberUserId);
                    }
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-12 font-normal text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left outline-none focus-visible:bg-muted"
                >
                  <Checkbox
                    checked={isSelected}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="size-3.5 rounded-sm pointer-events-none shrink-0"
                  />
                  <Avatar className="size-4.5 shrink-0">
                    <AvatarImage src={userAvatar || undefined} />
                    <AvatarFallback className="text-10 font-medium">
                      {fallbackInitials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate">{userName}</span>
                </div>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
