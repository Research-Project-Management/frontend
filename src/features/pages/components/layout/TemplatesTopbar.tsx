'use client';

import React, { useRef, useState } from 'react';
import { Layers, Search, X, ListFilter } from 'lucide-react';
import {
  TEMPLATE_CATEGORY_LABELS,
  type TemplateCategory,
} from '@/features/editor/sdk/pages/templates.client';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';

const ALL_TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'journal',
  'conference',
  'thesis',
  'report',
  'presentation',
  'book',
  'assignment',
  'cv',
  'letter',
  'poster',
  'other',
];

export interface TemplatesTopbarProps {
  onCreateTemplate: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedCategories: TemplateCategory[];
  onSelectCategories: (cats: TemplateCategory[]) => void;
}

export function TemplatesTopbar({
  onCreateTemplate,
  searchQuery,
  onSearchChange,
  selectedCategories,
  onSelectCategories,
}: TemplatesTopbarProps) {
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isSearching = isSearchExpanded || Boolean(searchQuery);

  const toggleCategory = (cat: TemplateCategory) => {
    const next = selectedCategories.includes(cat)
      ? selectedCategories.filter((c) => c !== cat)
      : [...selectedCategories, cat];
    onSelectCategories(next);
  };

  return (
    <header
      className="relative flex items-center justify-between gap-2 px-2.5 sm:px-4 h-11 border-b border-border bg-transparent sticky top-0 z-10 shrink-0 select-none min-w-0"
      style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Layers className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
        <h1 className="text-sm font-semibold tracking-tight text-foreground truncate">
          Templates
        </h1>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
        {/* Collapsible Search */}
        <div
          role="search"
          tabIndex={isSearching ? -1 : 0}
          aria-label="Search templates"
          className={cn(
            'flex items-center transition-[width,background-color,border-color] duration-150 ease-out h-8 rounded-md overflow-hidden focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
            isSearching
              ? 'relative w-48 sm:w-56 border border-border bg-background'
              : 'relative w-8 hover:bg-muted cursor-pointer justify-center',
          )}
          onClick={() => {
            if (!isSearchExpanded) {
              setIsSearchExpanded(true);
              requestAnimationFrame(() => inputRef.current?.focus());
            }
          }}
          onKeyDown={(e) => {
            if (!isSearchExpanded && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              setIsSearchExpanded(true);
              requestAnimationFrame(() => inputRef.current?.focus());
            }
          }}
        >
          <Search
            className={cn(
              'size-4 text-muted-foreground shrink-0',
              isSearching ? 'ml-2.5' : '',
            )}
            strokeWidth={1.5}
          />
          {isSearching && (
            <>
              <Input
                ref={inputRef}
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onBlur={() => {
                  if (!searchQuery) setIsSearchExpanded(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    onSearchChange('');
                    setIsSearchExpanded(false);
                  }
                }}
                placeholder="Search templates..."
                className="h-full border-none bg-transparent text-13 px-2 shadow-none focus-visible:ring-0"
              />
              {searchQuery && (
                <Button variant="ghost" size="icon"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSearchChange('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="size-auto mr-1.5 p-0.5 rounded-sm text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" strokeWidth={1.5} />
                </Button>
              )}
            </>
          )}
        </div>

        {/* Category Filter */}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="default"
              type="button"
              aria-label="Filter templates by category"
              className={cn(
                'has-[>svg]:px-2 relative flex h-8 items-center justify-center gap-1 rounded-md border-border/60 bg-transparent px-2 text-12 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                selectedCategories.length > 0
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              <ListFilter className="size-4 shrink-0" strokeWidth={1.5} />
              {selectedCategories.length > 0 && (
                <span className="font-mono text-10 font-medium tabular-nums">
                  {selectedCategories.length}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            sideOffset={4}
            className="w-56 rounded-md border border-border bg-popover p-0 text-popover-foreground shadow-overlay overflow-hidden"
          >
            {selectedCategories.length > 0 && (
              <div className="flex justify-end px-3 pt-2 pb-1">
                <Button variant="link" size="default"
                  type="button"
                  onClick={() => onSelectCategories([])}
                  className="h-auto p-0 text-11 text-primary hover:underline cursor-pointer"
                >
                  Clear
                </Button>
              </div>
            )}
            <div className="flex flex-col gap-0.5 p-1.5">
              {ALL_TEMPLATE_CATEGORIES.map((cat) => {
                const checked = selectedCategories.includes(cat);
                return (
                  <label
                    key={cat}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-12 text-foreground hover:bg-muted cursor-pointer select-none"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleCategory(cat)}
                    />
                    <span className="truncate">{TEMPLATE_CATEGORY_LABELS[cat]}</span>
                  </label>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>

        <Button
          size="sm"
          onClick={onCreateTemplate}
          className="h-8 rounded-md px-2.5 sm:px-3 text-12 font-medium cursor-pointer shadow-none shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          New template
        </Button>
      </div>
    </header>
  );
}
