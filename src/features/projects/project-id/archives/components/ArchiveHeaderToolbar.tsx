'use client';

import React, { useRef, useState } from 'react';
import {
  Archive,
  Check,
  ListFilter,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Input } from '@/shared/components/ui/input';
import { cn } from '@/shared/lib/utils';

const PRIORITY_FILTER_OPTIONS = [
  { id: null, label: 'All priorities' },
  { id: 'urgent', label: 'Urgent' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
  { id: 'none', label: 'None' },
] as const;

export interface ArchiveHeaderToolbarProps {
  totalCount: number;
  searchInput: string;
  priorityFilter: string | null;
  selectedCount: number;
  isMutating: boolean;
  canMoveToTrash?: boolean;
  onSearchChange: (value: string) => void;
  onPriorityFilterChange: (priority: string | null) => void;
  onClearSelection: () => void;
  onBulkRestore: () => void;
  onBulkDelete: () => void;
}

export function ArchiveHeaderToolbar({
  totalCount,
  searchInput,
  priorityFilter,
  selectedCount,
  isMutating,
  canMoveToTrash = true,
  onSearchChange,
  onPriorityFilterChange,
  onClearSelection,
  onBulkRestore,
  onBulkDelete,
}: ArchiveHeaderToolbarProps) {
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isSearching = isSearchExpanded || Boolean(searchInput);

  return (
    <header
      className="h-11 border-b border-border px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 bg-background shrink-0 text-13 w-full min-w-0 sticky top-0 z-20"
      style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
    >
      <div
        className={cn(
          'flex items-center gap-2 min-w-0 shrink-0',
          isSearching && 'hidden sm:flex',
        )}
      >
        <Archive className="size-4 text-foreground shrink-0" />
        <h1 className="text-13 font-semibold tracking-tight text-foreground truncate">
          Archives
        </h1>
        {totalCount > 0 && (
          <span className="px-1.5 py-0.5 rounded text-11 font-mono font-medium text-muted-foreground bg-muted shrink-0 tabular-nums">
            {totalCount}
          </span>
        )}
      </div>

      <div
        className={cn(
          'flex items-center gap-1.5 sm:gap-2 min-w-0 ml-auto',
          isSearching && 'flex-1 sm:flex-none',
        )}
      >
        {selectedCount > 0 && (
          <>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                onClick={onClearSelection}
                aria-label="Clear selection"
                variant="ghost"
                size="sm"
                className="h-7 px-2 gap-1.5 text-12 font-medium text-foreground hover:bg-muted cursor-pointer"
              >
                <Checkbox
                  checked="indeterminate"
                  tabIndex={-1}
                  aria-hidden="true"
                  className="pointer-events-none"
                />
                <span className="font-mono text-11 tabular-nums">
                  {selectedCount} selected
                </span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isMutating}
                onClick={onBulkRestore}
                className="h-7 px-2 text-12 font-medium text-foreground hover:bg-muted gap-1.5 cursor-pointer"
              >
                <RotateCcw className="size-3.5 shrink-0" />
                <span className="hidden sm:inline">Restore</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isMutating || !canMoveToTrash}
                onClick={onBulkDelete}
                className="h-7 px-2 text-12 font-medium text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5 cursor-pointer"
              >
                <Trash2 className="size-3.5 shrink-0" />
                <span className="hidden sm:inline">Move to trash</span>
              </Button>
            </div>
            <div className="h-4 w-px bg-border mx-0.5 hidden sm:block" />
          </>
        )}

        {isSearching ? (
          <div className="flex h-8 flex-1 min-w-0 sm:flex-none sm:w-56 items-center gap-1.5 rounded-md border border-border bg-background px-2 focus-within:ring-1 focus-within:ring-ring">
            <Search className="size-3.5 shrink-0 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              type="text"
              value={searchInput}
              onChange={(e) => onSearchChange(e.target.value)}
              onBlur={() => !searchInput && setIsSearchExpanded(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  onSearchChange('');
                  setIsSearchExpanded(false);
                }
              }}
              placeholder="Search archives..."
              aria-label="Search project archives"
              autoFocus
              className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] h-full w-full min-w-0 text-12 text-foreground placeholder:text-muted-foreground/60 outline-none"
            />
            <Button
              type="button"
              onClick={() => {
                onSearchChange('');
                setIsSearchExpanded(false);
              }}
              aria-label="Clear search"
              variant="ghost"
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative text-muted-foreground hover:text-foreground cursor-pointer rounded-sm outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
            >
              <X className="size-3.5" />
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => {
              setIsSearchExpanded(true);
              window.setTimeout(() => searchInputRef.current?.focus(), 50);
            }}
            aria-label="Search archives"
            title="Search"
            className="relative size-8 rounded-md text-foreground hover:bg-muted cursor-pointer transition-colors shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden"
          >
            <Search className="size-3.5 shrink-0" />
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Filter archived work items"
              title={priorityFilter ? `Priority: ${priorityFilter}` : 'Filter'}
              className={cn(
                'relative size-8 rounded-md border border-border bg-background text-foreground hover:bg-muted cursor-pointer transition-colors shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 [@media(pointer:fine)]:before:hidden',
                priorityFilter && 'bg-muted',
              )}
            >
              <ListFilter className="size-3.5 shrink-0" />
              {priorityFilter && (
                <span className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40 p-1 text-12 rounded-md shadow-overlay">
            {PRIORITY_FILTER_OPTIONS.map((opt) => {
              const isSelected = priorityFilter === opt.id;
              return (
                <DropdownMenuItem
                  key={opt.label}
                  onClick={() => onPriorityFilterChange(opt.id)}
                  className="flex items-center justify-between px-2 py-1.5 rounded-sm cursor-pointer text-12 font-medium text-foreground focus:bg-muted"
                >
                  <span>{opt.label}</span>
                  {isSelected && <Check className="size-3.5 text-foreground shrink-0" />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
