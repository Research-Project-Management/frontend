'use client';

/**
 * SearchableSelectPopover.tsx
 *
 * Reusable combobox-style searchable selector for high-volume Editor lists
 * (pages, project files, GitHub repositories). Supports both controlled
 * server-side search and automatic client-side filtering.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

export interface SearchableSelectOption {
  value: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
}

export interface SearchableSelectPopoverProps {
  id?: string;
  value: string;
  options: readonly SearchableSelectOption[];
  selectedLabel?: string;
  onValueChange: (value: string) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  disabled?: boolean;
  isLoading?: boolean;
  placeholder?: string;
  emptyText?: string;
  loadingText?: string;
  searchPlaceholder?: string;
  searchAriaLabel: string;
  triggerAriaLabel?: string;
  listboxAriaLabel: string;
  triggerClassName?: string;
  filterLocally?: boolean;
}

export function SearchableSelectPopover({
  id,
  value,
  options,
  selectedLabel,
  onValueChange,
  searchQuery: controlledSearch,
  onSearchChange,
  disabled = false,
  isLoading = false,
  placeholder = 'Select...',
  emptyText = 'No matching items',
  loadingText = 'Searching...',
  searchPlaceholder = 'Search...',
  searchAriaLabel,
  triggerAriaLabel,
  listboxAriaLabel,
  triggerClassName,
  filterLocally = true,
}: SearchableSelectPopoverProps) {
  const [open, setOpen] = useState(false);
  const [internalSearch, setInternalSearch] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const isControlledSearch = onSearchChange !== undefined;
  const search = isControlledSearch ? (controlledSearch ?? '') : internalSearch;

  const setSearch = (next: string) => {
    if (isControlledSearch) {
      onSearchChange(next);
    } else {
      setInternalSearch(next);
    }
    setHighlightedIndex(0);
  };

  useEffect(() => {
    if (!open) return undefined;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setHighlightedIndex(0);
    } else {
      setSearch('');
    }
  };

  const visibleOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!filterLocally || !q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.description && opt.description.toLowerCase().includes(q)) ||
        opt.value.toLowerCase().includes(q),
    );
  }, [filterLocally, options, search]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const safeHighlightedIndex =
    visibleOptions.length > 0
      ? Math.min(highlightedIndex, visibleOptions.length - 1)
      : 0;

  const displayLabel = selectedOption?.label ?? (value ? selectedLabel || value : '');

  return (
    <Popover modal={true} open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost"
          id={id}
          type="button"
          role="combobox"
          disabled={disabled}
          aria-expanded={open}
          aria-label={triggerAriaLabel}
          className={cn(
            'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 text-left text-12 text-foreground transition-colors hover:border-border-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
            triggerClassName,
          )}
        >
          <span className="flex items-center gap-2 min-w-0 flex-1">
            {selectedOption?.icon}
            <span
              className={cn(
                'truncate',
                !displayLabel && 'text-muted-foreground',
              )}
            >
              {displayLabel || placeholder}
            </span>
          </span>
          {isLoading && !open ? (
            <Loader2 className="size-3.5 text-muted-foreground animate-spin motion-reduce:animate-none shrink-0" />
          ) : (
            <ChevronDown className="size-3.5 opacity-60 shrink-0" />
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={4}
        onWheel={(e) => e.stopPropagation()}
        onEscapeKeyDown={(e) => {
          e.stopPropagation();
          handleOpenChange(false);
        }}
        className="w-[max(var(--radix-popover-trigger-width),14rem)] max-w-[min(28rem,calc(100vw-2rem))] p-0 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 overflow-hidden z-[60] pointer-events-auto"
      >
        <div className="flex items-center gap-2 px-2.5 h-8 border-b border-border bg-background">
          <Search
            className="size-3.5 text-muted-foreground shrink-0"
            strokeWidth={1.5}
          />
          <Input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                handleOpenChange(false);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (visibleOptions.length > 0) {
                  setHighlightedIndex((safeHighlightedIndex + 1) % visibleOptions.length);
                }
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (visibleOptions.length > 0) {
                  setHighlightedIndex(
                    (safeHighlightedIndex - 1 + visibleOptions.length) %
                      visibleOptions.length,
                  );
                }
              } else if (e.key === 'Enter') {
                e.preventDefault();
                const chosen = visibleOptions[safeHighlightedIndex];
                if (chosen) {
                  onValueChange(chosen.value);
                  handleOpenChange(false);
                }
              }
            }}
            placeholder={searchPlaceholder}
            aria-label={searchAriaLabel}
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 h-full bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none border-none"
          />
          {isLoading && (
            <Loader2
              className="size-3.5 text-muted-foreground animate-spin motion-reduce:animate-none shrink-0"
              aria-hidden="true"
            />
          )}
          {search && (
            <Button variant="ghost"
              type="button"
              onClick={() => {
                setSearch('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0.5 text-inherit whitespace-normal p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
            >
              <X className="size-3 shrink-0" strokeWidth={1.5} />
            </Button>
          )}
        </div>

        <div
          role="listbox"
          aria-label={listboxAriaLabel}
          className="max-h-60 overflow-y-auto overscroll-contain p-1 space-y-0.5"
        >
          {visibleOptions.length === 0 ? (
            <p className="px-2.5 py-3 text-center text-12 text-muted-foreground">
              {isLoading ? loadingText : emptyText}
            </p>
          ) : (
            visibleOptions.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === safeHighlightedIndex;
              return (
                <Button variant="ghost"
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => {
                    onValueChange(opt.value);
                    handleOpenChange(false);
                  }}
                  className={cn(
                    'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-12 cursor-pointer transition-colors',
                    isSelected
                      ? 'bg-muted/70 font-medium text-foreground'
                      : isHighlighted
                        ? 'bg-muted text-foreground'
                        : 'text-foreground hover:bg-muted',
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {opt.icon}
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{opt.label}</div>
                      {opt.description && (
                        <div className="truncate text-11 text-muted-foreground font-normal">
                          {opt.description}
                        </div>
                      )}
                    </div>
                  </div>
                  {isSelected && (
                    <Check
                      className="size-3.5 text-primary shrink-0"
                      strokeWidth={1.75}
                    />
                  )}
                </Button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
