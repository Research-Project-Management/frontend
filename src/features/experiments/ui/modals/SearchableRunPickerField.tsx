'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import type { ExperimentRunItem } from '../../types/run.types';
import { RunStatusGlyph } from '../runs/RunStatusGlyph';

interface SearchableRunPickerFieldProps {
  id: string;
  runs: readonly ExperimentRunItem[];
  selectedRun?: ExperimentRunItem;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSelectRun: (run: ExperimentRunItem) => void;
  disabled?: boolean;
  isSearching?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  searchAriaLabel: string;
  triggerAriaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}

export function SearchableRunPickerField({
  id,
  runs,
  selectedRun,
  searchQuery,
  onSearchChange,
  onSelectRun,
  disabled = false,
  isSearching = false,
  placeholder = 'Select run',
  searchPlaceholder = 'Search runs...',
  searchAriaLabel,
  triggerAriaLabel,
  ariaInvalid = false,
  ariaDescribedBy,
}: SearchableRunPickerFieldProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!pickerOpen) return undefined;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => window.clearTimeout(timer);
  }, [pickerOpen]);

  const handleOpenChange = (nextOpen: boolean) => {
    setPickerOpen(nextOpen);
    if (!nextOpen) {
      onSearchChange('');
    }
  };

  return (
    <Popover modal={true} open={pickerOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          disabled={disabled}
          aria-expanded={pickerOpen}
          aria-label={triggerAriaLabel}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          className="flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-border bg-background px-3 text-left text-13 text-foreground transition-colors hover:border-border-hover focus-visible:outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive cursor-pointer"
        >
          <span
            className={cn(
              'truncate',
              !selectedRun && 'text-muted-foreground',
            )}
          >
            {selectedRun ? selectedRun.name : placeholder}
          </span>
          <ChevronDown className="size-4 opacity-50 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={4}
        onWheel={(e) => e.stopPropagation()}
        onEscapeKeyDown={(e) => {
          e.stopPropagation();
          handleOpenChange(false);
        }}
        className="w-[max(var(--radix-popover-trigger-width),16rem)] max-w-[min(24rem,calc(100vw-2rem))] p-0 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 overflow-hidden z-[60] pointer-events-auto"
      >
        <div className="flex items-center gap-2 px-2.5 h-8.5 border-b border-border">
          <Search className="size-3.5 text-muted-foreground shrink-0" strokeWidth={1.5} />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                handleOpenChange(false);
              } else if (e.key === 'Enter') {
                e.preventDefault();
                const first = runs[0];
                if (first) {
                  onSelectRun(first);
                  handleOpenChange(false);
                }
              }
            }}
            placeholder={searchPlaceholder}
            aria-label={searchAriaLabel}
            className="flex-1 min-w-0 h-full bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none border-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear run search"
              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
            >
              <X className="size-3 shrink-0" strokeWidth={1.5} />
            </button>
          )}
        </div>

        <div
          role="listbox"
          aria-label="Available experiment runs"
          className="max-h-60 overflow-y-auto overscroll-contain p-1 space-y-0.5"
        >
          {runs.length === 0 ? (
            <p className="px-2.5 py-3 text-center text-12 text-muted-foreground">
              {isSearching ? 'Searching runs...' : 'No matching runs'}
            </p>
          ) : (
            runs.map((run) => {
              const isSelected = run.id === selectedRun?.id;
              return (
                <button
                  key={run.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelectRun(run);
                    handleOpenChange(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-13 cursor-pointer hover:bg-muted',
                    isSelected && 'bg-muted/70 font-medium',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-foreground">{run.name}</div>
                    {run.experiment?.name && (
                      <div className="truncate text-11 text-muted-foreground font-normal">
                        {run.experiment.name}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <RunStatusGlyph status={run.status} />
                    {isSelected && (
                      <Check className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
