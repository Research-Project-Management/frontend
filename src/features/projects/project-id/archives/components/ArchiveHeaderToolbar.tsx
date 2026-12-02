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
import {
  PROJECT_ARCHIVE_TABS,
  type ProjectArchiveTab,
} from '../types/archive.types';

const PRIORITY_FILTER_OPTIONS = [
  { id: null, label: 'All priorities' },
  { id: 'urgent', label: 'Urgent' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
  { id: 'none', label: 'None' },
] as const;

export interface ArchiveHeaderToolbarProps {
  activeTab: ProjectArchiveTab;
  tabCounts: Record<ProjectArchiveTab, number>;
  searchInput: string;
  priorityFilter: string | null;
  selectedCount: number;
  isMutating: boolean;
  onTabChange: (tab: ProjectArchiveTab) => void;
  onSearchChange: (value: string) => void;
  onPriorityFilterChange: (priority: string | null) => void;
  onClearSelection: () => void;
  onBulkRestore: () => void;
  onBulkDelete: () => void;
}

export function ArchiveHeaderToolbar({
  activeTab,
  tabCounts,
  searchInput,
  priorityFilter,
  selectedCount,
  isMutating,
  onTabChange,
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
    <>
      <header
        className="flex items-center justify-between gap-2 px-4 sm:px-6 h-11 border-b border-border bg-background sticky top-0 z-20 shrink-0 min-w-0"
        style={{ paddingLeft: 'max(1rem, var(--header-offset, 0px))' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Archive className="size-4 text-foreground shrink-0" />
          <h1 className="text-13 font-semibold text-foreground tracking-tight truncate">
            Archives
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            role="search"
            tabIndex={isSearching ? -1 : 0}
            aria-label="Search archives"
            className={cn(
              'flex items-center transition-[width,background-color,border-color] duration-150 ease-out h-8 rounded-md overflow-hidden group focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none shrink-0',
              isSearching
                ? 'relative w-52 sm:w-64 border border-border bg-background'
                : 'relative w-8 hover:bg-muted cursor-pointer',
            )}
            onClick={() => {
              if (!isSearchExpanded) {
                setIsSearchExpanded(true);
                window.setTimeout(() => searchInputRef.current?.focus(), 50);
              }
            }}
            onKeyDown={(e) => {
              if (!isSearchExpanded && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                setIsSearchExpanded(true);
                window.setTimeout(() => searchInputRef.current?.focus(), 50);
              }
            }}
          >
            <Search
              className={cn(
                'absolute top-1/2 -translate-y-1/2 size-3.5 transition-[left,transform,color] duration-150 ease-out z-10 text-muted-foreground shrink-0',
                isSearching
                  ? 'left-2.5 translate-x-0'
                  : 'left-1/2 -translate-x-1/2 group-hover:text-foreground',
              )}
            />
            <Input
              ref={searchInputRef}
              aria-label="Search project archives"
              placeholder="Search archives..."
              value={searchInput}
              onChange={(e) => onSearchChange(e.target.value)}
              onBlur={() => !searchInput && setIsSearchExpanded(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsSearchExpanded(false);
                  onSearchChange('');
                }
              }}
              className={cn(
                'h-full text-13 py-0 leading-none border-none bg-transparent focus-visible:ring-0 shadow-none w-full placeholder:text-muted-foreground transition-opacity duration-150 pl-8 pr-8 text-foreground',
                isSearching ? 'opacity-100' : 'opacity-0 pointer-events-none',
              )}
            />
            {isSearching && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={(e) => {
                  e.stopPropagation();
                  onSearchChange('');
                  setIsSearchExpanded(false);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded-sm cursor-pointer transition-colors"
              >
                <X className="size-3.5 shrink-0" />
              </button>
            )}
          </div>

          {activeTab === 'work-items' && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Filter archived work items"
                  title={priorityFilter ? `Priority: ${priorityFilter}` : 'Filter'}
                  className={cn(
                    'relative size-8 rounded-md inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0',
                    priorityFilter && 'text-foreground bg-muted',
                  )}
                >
                  <ListFilter className="size-4 shrink-0" />
                  {priorityFilter && (
                    <span className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" />
                  )}
                </button>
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
          )}
        </div>
      </header>

      <nav
        aria-label="Archive categories"
        className="flex items-center justify-between gap-2 border-b border-border px-4 sm:px-6 bg-background shrink-0 h-10 min-h-10 overflow-x-auto no-scrollbar"
      >
        <div className="flex items-center gap-1 h-full">
          {PROJECT_ARCHIVE_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            const count = tabCounts[tab.key];
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onTabChange(tab.key)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative flex h-full items-center gap-2 px-3.5 text-13 font-medium transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0',
                  isActive
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span>{tab.label}</span>
                {count > 0 && (
                  <span
                    className={cn(
                      'text-11 px-1.5 py-0.5 rounded-full font-medium leading-none tabular-nums',
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {count}
                  </span>
                )}
                {isActive && (
                  <div className="absolute -bottom-[1px] left-0 right-0 h-[2px] bg-primary" />
                )}
              </button>
            );
          })}
        </div>

        {selectedCount > 0 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="Clear selection"
              className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-muted text-12 font-medium text-foreground cursor-pointer transition-colors"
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
            </button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isMutating}
              onClick={onBulkRestore}
              className="h-7 px-2.5 text-12 font-medium text-foreground hover:bg-muted gap-1.5 cursor-pointer"
            >
              <RotateCcw className="size-3.5 shrink-0" />
              <span>Restore</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isMutating}
              onClick={onBulkDelete}
              className="h-7 px-2.5 text-12 font-medium text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5 cursor-pointer"
            >
              <Trash2 className="size-3.5 shrink-0" />
              <span>Delete</span>
            </Button>
          </div>
        )}
      </nav>
    </>
  );
}
