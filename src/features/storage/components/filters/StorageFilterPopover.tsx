'use client';

import React, { useState } from 'react';
import {
  ListFilter,
  Check,
  RotateCcw,
  Folder,
  FileText,
  Table2,
  Image as ImageIcon,
  Video,
  Music,
  Archive,
  ArrowUpDown,
  ChevronDown,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverTrigger, PopoverContent } from '@/shared/components/ui/popover';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from "@/shared/lib/utils";
import {
  useStorageFilterStore,
  type StorageTypeFilter,
  type StorageSortBy,
} from '../../store/storage-ui.store';

const TYPE_OPTIONS: {
  label: string;
  value: StorageTypeFilter;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { label: 'Documents', value: 'document', icon: FileText },
  { label: 'Images', value: 'image', icon: ImageIcon },
  { label: 'Videos', value: 'video', icon: Video },
  { label: 'Audio', value: 'audio', icon: Music },
  { label: 'Spreadsheets', value: 'spreadsheet', icon: Table2 },
  { label: 'Archives', value: 'archive', icon: Archive },
  { label: 'Folders', value: 'folder', icon: Folder },
];

const SORT_OPTIONS: { label: string; value: StorageSortBy }[] = [
  { label: 'Last modified: Newest', value: 'date-desc' },
  { label: 'Last modified: Oldest', value: 'date-asc' },
  { label: 'Name: A to Z', value: 'name-asc' },
  { label: 'Name: Z to A', value: 'name-desc' },
  { label: 'File size: Largest', value: 'size-desc' },
  { label: 'File size: Smallest', value: 'size-asc' },
];

export function StorageFilterPopover() {
  const [open, setOpen] = useState(false);
  const [isTypesOpen, setIsTypesOpen] = useState(true);
  const [isSortOpen, setIsSortOpen] = useState(false);

  const selectedTypes = useStorageFilterStore((s) => s.selectedTypes);
  const sortBy = useStorageFilterStore((s) => s.sortBy);
  const toggleType = useStorageFilterStore((s) => s.toggleType);
  const setSortBy = useStorageFilterStore((s) => s.setSortBy);
  const resetFilters = useStorageFilterStore((s) => s.resetFilters);

  const isActive = selectedTypes.length > 0 || sortBy !== 'date-desc';
  const activeCount = selectedTypes.length + (sortBy !== 'date-desc' ? 1 : 0);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className={cn(
                'relative size-8 rounded-md bg-transparent border border-border hover:bg-muted cursor-pointer outline-none transition-colors shrink-0',
                isActive &&
                  'bg-muted border-primary text-primary hover:bg-muted hover:text-primary'
              )}
              aria-label="Filter & sort"
            >
              <ListFilter className="size-4 shrink-0" strokeWidth={1.5} />
              {isActive && (
                <span className="absolute -top-1 -right-1 size-2 rounded-full bg-primary" />
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6} className="text-xs">
          Filter & sort {activeCount > 0 ? `(${activeCount})` : ''}
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-64 sm:w-72 p-2.5 rounded-md border border-border bg-popover text-popover-foreground z-50 select-none animate-in fade-in-0 zoom-in-95 shadow-overlay"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-2 mb-1.5 border-b border-border">
          <div className="flex items-center gap-1.5">
            <ListFilter className="size-3.5 text-primary shrink-0" />
            <span className="text-xs font-semibold text-foreground">Filter & Sort</span>
            {activeCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-10 font-semibold bg-primary/10 border border-primary/20 text-primary">
                {activeCount}
              </span>
            )}
          </div>
          {isActive && (
            <button
              type="button"
              onClick={resetFilters}
              className="flex items-center gap-1 text-10 font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <RotateCcw className="size-2.5 shrink-0" />
              Reset all
            </button>
          )}
        </div>

        <div className="space-y-2.5 max-h-[min(360px,70dvh)] overflow-y-auto pr-0.5">
          {/* 1. File Type Section */}
          <div>
            <button
              type="button"
              onClick={() => setIsTypesOpen(!isTypesOpen)}
              className="flex items-center justify-between w-full py-1 text-xs font-semibold text-foreground hover:text-foreground cursor-pointer outline-none"
            >
              <div className="flex items-center gap-1.5">
                <span>File type</span>
                {selectedTypes.length > 0 && (
                  <span className="text-10 text-primary font-medium">
                    ({selectedTypes.length})
                  </span>
                )}
              </div>
              <ChevronDown
                className={cn(
                  'size-3.5 text-muted-foreground shrink-0 transition-transform duration-200',
                  isTypesOpen ? '' : '-rotate-90'
                )}
              />
            </button>

            {isTypesOpen && (
              <div className="mt-1 space-y-0.5">
                {TYPE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isChecked = selectedTypes.includes(opt.value);
                  return (
                    <div
                      key={opt.value}
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleType(opt.value)}
                      onKeyDown={(e) => {
                        if (e.key === ' ' || e.key === 'Enter') {
                          e.preventDefault();
                          toggleType(opt.value);
                        }
                      }}
                      className={cn(
                        'flex items-center gap-2 px-2 py-1.5 rounded-md text-xs cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                        isChecked
                          ? 'bg-accent text-foreground font-medium'
                          : 'hover:bg-muted text-foreground'
                      )}
                    >
                      <Checkbox
                        checked={isChecked}
                        tabIndex={-1}
                        className="pointer-events-none size-3.5"
                      />
                      <Icon className="size-3.5 text-muted-foreground shrink-0" />
                      <span className="flex-1 truncate text-xs">{opt.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Sort By Section */}
          <div className="border-t border-border pt-2">
            <button
              type="button"
              onClick={() => setIsSortOpen(!isSortOpen)}
              className="flex items-center justify-between w-full py-1 text-xs font-semibold text-foreground hover:text-foreground cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <div className="flex items-center gap-1.5">
                <ArrowUpDown className="size-3 text-muted-foreground shrink-0" />
                <span>Sort by</span>
              </div>
              <ChevronDown
                className={cn(
                  'size-3.5 text-muted-foreground shrink-0 transition-transform duration-200',
                  isSortOpen ? '' : '-rotate-90'
                )}
              />
            </button>

            {isSortOpen && (
              <div className="mt-1 space-y-0.5">
                {SORT_OPTIONS.map((opt) => {
                  const isSelected = sortBy === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSortBy(opt.value)}
                      className={cn(
                        'flex items-center justify-between w-full px-2 py-1.5 rounded-md text-xs text-left cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                        isSelected
                          ? 'bg-accent text-foreground font-medium'
                          : 'hover:bg-muted text-foreground'
                      )}
                    >
                      <span className="truncate text-xs">{opt.label}</span>
                      {isSelected && <Check className="size-3.5 text-primary shrink-0 ml-2" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default StorageFilterPopover;
