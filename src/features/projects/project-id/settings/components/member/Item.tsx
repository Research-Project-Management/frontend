'use client';

import React from 'react';
import { Check, MoreHorizontal, Star } from 'lucide-react';
import { Avatar, AvatarImage, AvatarFallback } from '@/shared/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/shared/components/ui/dropdown-menu';
import { formatDate as formatGlobalDate } from "@/shared/lib/utils";
import type { ProjectMemberItem } from '../../types/member.types';
import { Button } from "@/shared/components/ui/button";

const ROLE_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'coordinator', label: 'Coordinator' },
  { value: 'contributor', label: 'Contributor' },
  { value: 'reviewer', label: 'Reviewer' },
];

interface ItemProps {
  member: ProjectMemberItem;
  canManage: boolean;
  isCurrentUser: boolean;
  isOwner?: boolean;
  onUpdateRole: (role: string) => void;
  onRemove: () => void;
  onTransferOwnership?: () => void;
  isLead?: boolean;
  onSetLead?: () => void;
}

function formatDate(dateStr?: string): string {
  const formatted = formatGlobalDate(dateStr);
  return formatted === '-' ? '—' : formatted;
}

function getDisplayName(user: { name: string; email?: string }): string {
  if (user.email) {
    return user.email.split('@')[0];
  }
  return user.name.toLowerCase().replace(/\s+/g, '');
}

function getRoleLabel(role: string): string {
  switch (role.toLowerCase()) {
    case 'owner':
      return 'Owner';
    case 'coordinator':
      return 'Coordinator';
    case 'contributor':
      return 'Contributor';
    case 'reviewer':
    case 'commenter':
      return 'Reviewer';
    default:
      return role.charAt(0).toUpperCase() + role.slice(1);
  }
}

export function Item({
  member,
  canManage,
  isCurrentUser,
  isOwner = false,
  onUpdateRole,
  onRemove,
  onTransferOwnership,
  isLead = false,
  onSetLead,
}: ItemProps) {
  const { user, role, joinedAt } = member;
  const displayName = getDisplayName(user);
  const roleLabel = getRoleLabel(role);
  const dateFormatted = formatDate(joinedAt);

  return (
    <tr className="group hover:bg-muted/40 transition-colors text-12">
      {/* Full name & Avatar */}
      <td className="py-2.5 px-4">
        <div className="flex items-center gap-3">
          <Avatar className="size-7 rounded-full border border-border/80 shrink-0">
            {user.avatar && (
              <AvatarImage src={user.avatar} className="object-cover" />
            )}
            <AvatarFallback className="text-11 bg-muted/70 group-hover:bg-background text-foreground font-medium transition-colors">
              {user.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase() || 'U'}
            </AvatarFallback>
          </Avatar>
          <span className="font-medium text-foreground text-12 truncate max-w-[160px]">
            {user.name}
          </span>
        </div>
      </td>

      {/* Display name */}
      <td className="py-2.5 px-4 text-muted-foreground font-normal truncate max-w-[150px]">
        {displayName}
      </td>

      {/* Email */}
      <td className="py-2.5 px-4 text-muted-foreground font-normal truncate max-w-[200px]">
        {user.email || '-'}
      </td>

      {/* Role */}
      <td className="py-2.5 px-4">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          {roleLabel}
          {isLead && <Star className="size-3 text-primary fill-primary" aria-label="Project lead" />}
        </span>
      </td>

      {/* Joining date */}
      <td className="py-2.5 px-4 text-muted-foreground font-normal whitespace-nowrap">
        {dateFormatted}
      </td>

      {/* Actions (hover) */}
      <td className="py-2.5 px-2 text-right w-10 pr-4">
        {canManage && !isCurrentUser && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                aria-label="Member options"
                variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-background opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 max-md:opacity-100 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring relative before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden"
              >
                <MoreHorizontal className="size-4 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 p-1 rounded-md shadow-overlay">
              {role.toLowerCase() !== 'owner' && (
                <>
                  <DropdownMenuLabel className="px-2 py-1 text-11 font-medium text-muted-foreground">
                    Change role
                  </DropdownMenuLabel>
                  {ROLE_OPTIONS.map((option) => {
                    const isSelected =
                      role.toLowerCase() === option.value ||
                      (option.value === 'reviewer' && role.toLowerCase() === 'commenter');
                    return (
                      <DropdownMenuItem
                        key={option.value}
                        onClick={() => {
                          if (!isSelected) onUpdateRole(option.value);
                        }}
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm cursor-pointer text-12 font-medium text-foreground focus:bg-muted"
                      >
                        <span>{option.label}</span>
                        {isSelected && (
                          <Check className="size-3.5 text-foreground shrink-0" />
                        )}
                      </DropdownMenuItem>
                    );
                  })}
                  <DropdownMenuSeparator className="my-1" />
                </>
              )}
              {isOwner && onTransferOwnership && role.toLowerCase() !== 'owner' && (
                <DropdownMenuItem
                  onClick={onTransferOwnership}
                  className="px-2 py-1.5 text-12 font-medium cursor-pointer rounded-sm text-foreground focus:bg-muted"
                >
                  <span>Make owner</span>
                </DropdownMenuItem>
              )}
              {isOwner && onSetLead && !isLead && (
                <DropdownMenuItem
                  onClick={onSetLead}
                  className="px-2 py-1.5 text-12 font-medium cursor-pointer rounded-sm text-foreground focus:bg-muted"
                >
                  <span>Set as project lead</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={onRemove}
                className="px-2 py-1.5 text-12 font-medium cursor-pointer rounded-sm text-destructive focus:text-destructive focus:bg-muted"
              >
                <span>Remove member</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </td>
    </tr>
  );
}
