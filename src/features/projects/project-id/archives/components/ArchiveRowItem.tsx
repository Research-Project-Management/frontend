'use client';

import React from 'react';
import Link from 'next/link';
import {
  ExternalLink,
  FileText,
  MoreHorizontal,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { StatusIcon } from '@/shared/components/icons';
import { cn } from '@/shared/lib/utils';
import type { ArchivedPageItem, ArchivedWorkItem } from '../types/archive.types';
import {
  PRIORITY_META,
  STATE_GROUP_LABELS,
  formatShortDate,
} from '../utils/archive-meta';

export interface ArchivedWorkItemRowProps {
  item: ArchivedWorkItem;
  isSelected: boolean;
  isMutating: boolean;
  style: React.CSSProperties;
  onToggleSelect: (id: string) => void;
  onOpenItem: (item: ArchivedWorkItem) => void;
  onPrefetchItem?: (id: string) => void;
  onRestore: (id: string) => void;
  onRequestDelete: (id: string) => void;
}

export function ArchivedWorkItemRow({
  item,
  isSelected,
  isMutating,
  style,
  onToggleSelect,
  onOpenItem,
  onPrefetchItem,
  onRestore,
  onRequestDelete,
}: ArchivedWorkItemRowProps) {
  const pKey = (item.priority || 'none').toLowerCase();
  const pMeta = PRIORITY_META[pKey] || PRIORITY_META.none;
  const PIcon = pMeta.Icon;

  return (
    <div
      style={style}
      onMouseEnter={() => onPrefetchItem?.(item.id)}
      className={cn(
        'group flex items-center justify-between gap-3 pl-[0.2rem] pr-4 sm:pr-6 border-b border-border transition-colors text-13',
        isSelected ? 'bg-primary/10' : 'bg-background hover:bg-muted/50',
      )}
    >
      <div className="flex items-center gap-[0.2rem] min-w-0 flex-1">
        <div
          onClick={(e) => e.stopPropagation()}
          className={cn(
            'flex items-center shrink-0 transition-opacity',
            isSelected
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100',
          )}
        >
          <Checkbox
            checked={isSelected}
            onCheckedChange={() => onToggleSelect(item.id)}
            aria-label={`Select ${item.identifier || item.title}`}
          />
        </div>
        <button
          type="button"
          onClick={() => onOpenItem(item)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer outline-none focus-visible:underline group/title"
        >
          {item.identifier && (
            <span className="font-mono text-12 text-muted-foreground tabular-nums shrink-0">
              {item.identifier}
            </span>
          )}
          <span className="truncate text-foreground font-normal group-hover/title:underline">
            {item.title}
          </span>
        </button>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {/* State */}
        <div className="hidden md:flex items-center gap-1.5 w-[96px] text-12 text-muted-foreground min-w-0">
          <StatusIcon
            group={item.stateGroup || (item.completed ? 'completed' : 'backlog')}
            className="size-3.5 shrink-0"
          />
          <span className="truncate">
            {STATE_GROUP_LABELS[(item.stateGroup || '').toLowerCase()] ||
              (item.completed ? 'Done' : 'Backlog')}
          </span>
        </div>

        {/* Priority */}
        <div className="hidden sm:flex items-center gap-1.5 w-[82px] text-12 text-muted-foreground">
          <PIcon className="size-3.5 shrink-0" />
          <span className="truncate">{pMeta.label}</span>
        </div>

        {/* Assignee */}
        <div className="hidden sm:flex items-center justify-center w-10">
          {item.assignee ? (
            <Avatar className="size-5 border border-border/60 shrink-0">
              <AvatarImage
                src={item.assignee.avatar || undefined}
                alt={item.assignee.name || 'Assignee'}
              />
              <AvatarFallback className="text-10 font-medium leading-none bg-muted text-foreground">
                {(item.assignee.name || item.assignee.email || 'U')
                  .trim()
                  .charAt(0)
                  .toUpperCase()}
              </AvatarFallback>
            </Avatar>
          ) : (
            <span className="text-11 text-muted-foreground/50">—</span>
          )}
        </div>

        {/* Archived Date */}
        <span className="w-[88px] text-right text-11 font-mono tabular-nums text-muted-foreground">
          {formatShortDate(item.archivedAt || item.updatedAt)}
        </span>

        {/* More Actions Menu (...) */}
        <div className="w-7 flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isMutating}
                aria-label="Archive item actions"
                className="size-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer shadow-none"
              >
                <MoreHorizontal className="size-3.5 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44 p-1 text-12 rounded-md shadow-overlay">
              <DropdownMenuItem
                onClick={() => onOpenItem(item)}
                className="cursor-pointer gap-2 py-1.5 rounded-md"
              >
                <ExternalLink className="size-3.5 shrink-0" />
                <span>Open</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onRestore(item.id)}
                className="cursor-pointer gap-2 py-1.5 rounded-md"
              >
                <RotateCcw className="size-3.5 shrink-0" />
                <span>Restore</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="my-1" />
              <DropdownMenuItem
                onClick={() => onRequestDelete(item.id)}
                className="cursor-pointer gap-2 py-1.5 rounded-md text-destructive focus:text-destructive focus:bg-destructive/10"
              >
                <Trash2 className="size-3.5 shrink-0" />
                <span>Delete</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}

export interface ArchivedPageRowProps {
  projectId: string;
  page: ArchivedPageItem;
  isSelected: boolean;
  isMutating: boolean;
  style: React.CSSProperties;
  onToggleSelect: (id: string) => void;
  onRestore: (id: string) => void;
  onRequestDelete: (id: string) => void;
}

export function ArchivedPageRow({
  projectId,
  page,
  isSelected,
  isMutating,
  style,
  onToggleSelect,
  onRestore,
  onRequestDelete,
}: ArchivedPageRowProps) {
  const pageHref = `/projects/${projectId}/pages/${page.id}`;

  return (
    <div
      style={style}
      className={cn(
        'group flex items-center justify-between gap-3 pl-[0.2rem] pr-4 sm:pr-6 border-b border-border transition-colors text-13',
        isSelected ? 'bg-primary/10' : 'bg-background hover:bg-muted/50',
      )}
    >
      <div className="flex items-center gap-[0.2rem] min-w-0 flex-1">
        <div
          onClick={(e) => e.stopPropagation()}
          className={cn(
            'flex items-center shrink-0 transition-opacity',
            isSelected
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100',
          )}
        >
          <Checkbox
            checked={isSelected}
            onCheckedChange={() => onToggleSelect(page.id)}
            aria-label={`Select ${page.title}`}
          />
        </div>
        <Link
          href={pageHref}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer outline-none focus-visible:underline group/title"
        >
          <FileText className="size-3.5 text-muted-foreground shrink-0" />
          <span className="truncate text-foreground font-normal group-hover/title:underline">
            {page.title}
          </span>
        </Link>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="hidden md:block w-44 truncate font-mono text-11 text-muted-foreground">
          {page.path || '—'}
        </span>
        <span className="w-[88px] text-right text-11 font-mono tabular-nums text-muted-foreground">
          {formatShortDate(page.updatedAt)}
        </span>
        <div className="w-7 flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={isMutating}
                aria-label="Archived page actions"
                className="size-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer shadow-none"
              >
                <MoreHorizontal className="size-3.5 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44 p-1 text-12 rounded-md shadow-overlay">
              <DropdownMenuItem asChild className="cursor-pointer gap-2 py-1.5 rounded-md">
                <Link href={pageHref}>
                  <ExternalLink className="size-3.5 shrink-0" />
                  <span>Open</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onRestore(page.id)}
                className="cursor-pointer gap-2 py-1.5 rounded-md"
              >
                <RotateCcw className="size-3.5 shrink-0" />
                <span>Restore</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="my-1" />
              <DropdownMenuItem
                onClick={() => onRequestDelete(page.id)}
                className="cursor-pointer gap-2 py-1.5 rounded-md text-destructive focus:text-destructive focus:bg-destructive/10"
              >
                <Trash2 className="size-3.5 shrink-0" />
                <span>Delete</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
