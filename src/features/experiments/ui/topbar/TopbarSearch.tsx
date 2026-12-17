'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/shared/components/ui/input';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../core/store/ui.store';

import { Button } from '@/shared/components/ui/button';
interface TopbarSearchProps {
  placeholder?: string;
}

export function TopbarSearch({
  placeholder = 'Search runs, branches, devices...',
}: TopbarSearchProps) {
  const storeQuery = useExperimentsUIStore((s) => s.searchQuery);
  const setStoreQuery = useExperimentsUIStore((s) => s.setSearchQuery);

  const [draft, setDraft] = useState(storeQuery);
  const [prevStoreQuery, setPrevStoreQuery] = useState(storeQuery);
  const [isExpanded, setIsExpanded] = useState(Boolean(storeQuery));
  const inputRef = useRef<HTMLInputElement>(null);

  if (prevStoreQuery !== storeQuery) {
    setPrevStoreQuery(storeQuery);
    setDraft(storeQuery);
    if (storeQuery) {
      setIsExpanded(true);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (draft !== storeQuery) {
        setStoreQuery(draft);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [draft, storeQuery, setStoreQuery]);

  const active = isExpanded || Boolean(draft);
  const hasDraft = draft.length > 0;

  useEffect(() => {
    if (!isExpanded) return undefined;
    const id = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [isExpanded]);

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraft('');
    setStoreQuery('');
    inputRef.current?.focus();
  };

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
      <Search
        strokeWidth={1.5}
        className={cn(
          'size-3.5 shrink-0 pointer-events-none z-10 transition-[left,transform,color] duration-150 ease-out',
          active
            ? 'absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground'
            : 'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-muted-foreground group-hover:text-foreground',
        )}
      />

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
          'h-full text-13 font-normal tracking-tight py-0 leading-none border-none bg-transparent focus-visible:ring-0 shadow-none w-full placeholder:text-muted-foreground pl-8 text-foreground',
          hasDraft ? 'pr-7' : 'pr-3',
          active ? 'opacity-100' : 'opacity-0 pointer-events-none',
        )}
      />

      {hasDraft && (
        <Button variant="ghost" size="icon-xs"
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center size-5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden p-0"
        >
          <X className="size-3 shrink-0" strokeWidth={1.5} />
        </Button>
      )}
    </div>
  );
}
