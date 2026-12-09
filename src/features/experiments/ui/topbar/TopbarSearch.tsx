'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Input } from '@/shared/components/ui/input';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import type { RunSearchMode } from '../../types/common.types';

const SEARCH_MODES: ReadonlyArray<{ id: RunSearchMode; label: string }> = [
  { id: 'all', label: 'All Fields & Notes' },
  { id: 'name_group', label: 'Run Name & Group' },
  { id: 'branch_device', label: 'Git Branch & Device' },
];

interface TopbarSearchProps {
  placeholder?: string;
  showModeSelector?: boolean;
}

export function TopbarSearch({
  placeholder = 'Search runs, branches, devices...',
  showModeSelector = true,
}: TopbarSearchProps) {
  const storeQuery = useExperimentsUIStore((s) => s.searchQuery);
  const setStoreQuery = useExperimentsUIStore((s) => s.setSearchQuery);
  const searchMode = useExperimentsUIStore((s) => s.searchMode);
  const setSearchMode = useExperimentsUIStore((s) => s.setSearchMode);

  const [draft, setDraft] = useState(storeQuery);
  const [isExpanded, setIsExpanded] = useState(Boolean(storeQuery));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(storeQuery);
    if (storeQuery) setIsExpanded(true);
  }, [storeQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (draft !== storeQuery) {
        setStoreQuery(draft);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [draft, storeQuery, setStoreQuery]);

  const active = isExpanded || Boolean(draft);

  useEffect(() => {
    if (!isExpanded) return undefined;
    const id = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [isExpanded]);

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraft('');
    setStoreQuery('');
    setIsExpanded(false);
  };

  const activeModeLabel =
    SEARCH_MODES.find((m) => m.id === searchMode)?.label ?? 'All Fields & Notes';

  return (
    <div
      role="search"
      tabIndex={active ? -1 : 0}
      aria-label={placeholder}
      onClick={() => {
        if (!isExpanded) setIsExpanded(true);
      }}
      onKeyDown={(e) => {
        if (!isExpanded && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          setIsExpanded(true);
        }
      }}
      className={cn(
        'flex items-center transition-[width,background-color,border-color] duration-150 ease-out h-8 rounded-md overflow-hidden group focus-visible:ring-1 focus-visible:ring-ring select-none',
        active
          ? 'max-sm:absolute max-sm:inset-y-1.5 max-sm:right-2.5 max-sm:left-[max(0.75rem,var(--header-offset,0px))] max-sm:z-20 max-sm:w-auto sm:relative sm:w-56 md:w-64 border border-border bg-background hover:border-border-hover'
          : 'relative w-8 hover:bg-muted cursor-pointer',
      )}
    >
      {active && showModeSelector ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Search scope: ${activeModeLabel}`}
              className="absolute left-1 top-1/2 -translate-y-1/2 z-10 flex items-center gap-0.5 h-6 px-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Search strokeWidth={1.5} className="size-3.5 shrink-0 text-foreground" />
              <ChevronDown strokeWidth={1.5} className="size-2.5 shrink-0 opacity-70" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            sideOffset={6}
            collisionPadding={12}
            onCloseAutoFocus={(e) => e.preventDefault()}
            className="w-52 p-1.5 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 select-none space-y-0.5 text-12 z-50"
          >
            {SEARCH_MODES.map((m) => (
              <DropdownMenuItem
                key={m.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setSearchMode(m.id);
                }}
                className="h-8 px-2.5 rounded-md flex items-center justify-between gap-2 text-12 text-foreground hover:bg-muted focus:bg-muted cursor-pointer"
              >
                <span>{m.label}</span>
                {searchMode === m.id && (
                  <Check className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Search
          strokeWidth={1.5}
          className={cn(
            'size-3.5 shrink-0 pointer-events-none z-10',
            active
              ? 'absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground'
              : 'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-muted-foreground group-hover:text-foreground',
          )}
        />
      )}

      <Input
        ref={inputRef}
        placeholder={placeholder}
        aria-label={placeholder}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (!draft) setIsExpanded(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setDraft('');
            setStoreQuery('');
            setIsExpanded(false);
          }
        }}
        className={cn(
          'h-full text-13 font-normal tracking-tight py-0 leading-none border-none bg-transparent focus-visible:ring-0 shadow-none w-full placeholder:text-muted-foreground pr-6 text-foreground',
          showModeSelector ? 'pl-11' : 'pl-8',
          active ? 'opacity-100' : 'opacity-0 pointer-events-none',
        )}
      />

      {active && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center size-5 text-foreground hover:opacity-80 hover:bg-muted transition-colors cursor-pointer rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden"
        >
          <X className="size-3 shrink-0 text-foreground" strokeWidth={1.5} />
        </button>
      )}
    </div>
  );
}
