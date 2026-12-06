'use client';

import React, { useState } from 'react';
import { Check, ChevronRight, Folder, Search } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import type { ExperimentItem } from '../../types/group.types';

interface GroupBreadcrumbSwitcherProps {
  groups: ExperimentItem[];
  activeGroupId: string;
  onSelectGroup: (groupId: string) => void;
}

export function GroupBreadcrumbSwitcher({
  groups,
  activeGroupId,
  onSelectGroup,
}: GroupBreadcrumbSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = query.trim()
    ? groups.filter((g) => g.name.toLowerCase().includes(query.trim().toLowerCase()))
    : groups;

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setQuery('');
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="group/chevron relative flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted data-[state=open]:bg-muted data-[state=open]:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0 before:absolute before:-inset-2 md:before:hidden"
          aria-label="Switch experiment group"
        >
          <ChevronRight
            className="size-3.5 shrink-0 transition-transform duration-150 group-data-[state=open]/chevron:rotate-90"
            strokeWidth={1.5}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="start"
        sideOffset={4}
        collisionPadding={12}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="w-64 p-1.5 rounded-md border border-border bg-popover text-popover-foreground z-50 shadow-raised-200 select-none"
      >
        <div
          className="flex items-center gap-2 px-2 h-8 mb-1 rounded-md bg-muted/60 border border-border/60"
          onKeyDown={(e) => {
            if (e.key !== 'Escape' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
              e.stopPropagation();
            }
          }}
        >
          <Search className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find group..."
            aria-label="Find experiment group"
            className="w-full bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none border-none"
          />
        </div>

        <div className="max-h-60 overflow-y-auto space-y-0.5 scrollbar-none">
          {filtered.length === 0 ? (
            <div className="px-2.5 py-3 text-center text-12 text-muted-foreground">
              No groups found
            </div>
          ) : (
            filtered.map((grp) => {
              const isActive = grp.id === activeGroupId;
              return (
                <DropdownMenuItem
                  key={grp.id}
                  onClick={() => {
                    onSelectGroup(grp.id);
                    setOpen(false);
                  }}
                  className={cn(
                    'h-8 gap-2 px-2.5 text-13 cursor-pointer rounded-md hover:bg-muted focus:bg-muted outline-none flex items-center justify-between',
                    isActive
                      ? 'font-medium bg-muted/60 text-foreground'
                      : 'font-normal text-foreground',
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Folder className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                    <span className="truncate">{grp.name}</span>
                  </div>
                  {isActive && (
                    <Check className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
                  )}
                </DropdownMenuItem>
              );
            })
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
