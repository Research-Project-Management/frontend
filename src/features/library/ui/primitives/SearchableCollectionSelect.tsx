'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  FileText,
  Folder,
  Library,
  Search,
  X,
} from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { getCollectionAncestorPath } from '@/features/library/core/view-models/library.view-model';
import type { Collection } from '@/features/library/types/core.types';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

export interface CollectionStaticOption {
  value: string;
  label: string;
  icon?: 'library' | 'folder' | 'file';
}

export interface SearchableCollectionSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  collections: Collection[];
  allCollections?: Collection[];
  rootOption?: CollectionStaticOption;
  extraOptions?: CollectionStaticOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  id?: string;
  ariaLabel?: string;
  disabled?: boolean;
  triggerClassName?: string;
  contentClassName?: string;
  showBreadcrumbs?: boolean;
}

function OptionIcon({
  icon,
  className = 'size-3.5 text-muted-foreground shrink-0',
}: {
  icon?: 'library' | 'folder' | 'file';
  className?: string;
}) {
  if (icon === 'library') {
    return <Library className={className} strokeWidth={1.5} />;
  }
  if (icon === 'file') {
    return <FileText className={className} strokeWidth={1.5} />;
  }
  return <Folder className={className} strokeWidth={1.5} />;
}

export function SearchableCollectionSelect({
  value,
  onValueChange,
  collections,
  allCollections,
  rootOption,
  extraOptions = [],
  placeholder = 'Select collection...',
  searchPlaceholder = 'Filter collections...',
  emptyText = 'No collections found',
  id,
  ariaLabel,
  disabled = false,
  triggerClassName,
  contentClassName,
  showBreadcrumbs = true,
}: SearchableCollectionSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
    }
  };

  const resolvedOptions = useMemo(() => {
    const sourceForPaths =
      allCollections && allCollections.length > 0 ? allCollections : collections;
    const byId = new Map<string, Collection>();
    for (const c of sourceForPaths) {
      if (c.id) byId.set(c.id, c);
    }
    const memo = new Map<string, string>();

    const collectionItems = collections.map((col) => {
      const ancestorPath = showBreadcrumbs
        ? getCollectionAncestorPath(col.id, byId, memo)
        : '';
      const fullLabel = ancestorPath ? `${ancestorPath} / ${col.name}` : col.name;
      return {
        value: col.id,
        label: col.name,
        fullLabel,
        icon: 'folder' as const,
      };
    });

    const staticBefore = rootOption
      ? [{ ...rootOption, fullLabel: rootOption.label }]
      : [];
    const staticAfter = extraOptions.map((opt) => ({
      ...opt,
      fullLabel: opt.label,
    }));

    return [...staticBefore, ...collectionItems, ...staticAfter];
  }, [allCollections, collections, extraOptions, rootOption, showBreadcrumbs]);

  const filteredOptions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return resolvedOptions;
    return resolvedOptions.filter(
      (opt) =>
        opt.label.toLowerCase().includes(normalized) ||
        opt.fullLabel.toLowerCase().includes(normalized),
    );
  }, [query, resolvedOptions]);

  const selectedOption = resolvedOptions.find((opt) => opt.value === value);

  return (
    <Popover modal={true} open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost"
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(
            'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'w-full h-8 px-2.5 rounded-md border border-border bg-background text-13 text-foreground flex items-center justify-between gap-2 hover:border-border-hover focus-visible:outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-ring transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
            triggerClassName,
          )}
        >
          <span className="flex items-center gap-2 min-w-0 flex-1 text-left">
            {selectedOption && <OptionIcon icon={selectedOption.icon} />}
            <span
              className={cn(
                'truncate',
                !selectedOption && 'text-muted-foreground',
              )}
              title={selectedOption?.fullLabel}
            >
              {selectedOption ? selectedOption.fullLabel : placeholder}
            </span>
          </span>
          <ChevronDown
            className="size-3.5 text-muted-foreground shrink-0"
            strokeWidth={1.5}
          />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={4}
        className={cn(
          'w-[max(220px,var(--radix-popover-trigger-width))] p-1 rounded-md border border-border bg-popover text-popover-foreground shadow-raised-200 z-50',
          contentClassName,
        )}
      >
        <div className="flex items-center gap-1.5 px-2 h-8 mb-1 border-b border-border/60">
          <Search
            className="size-3.5 text-muted-foreground shrink-0"
            strokeWidth={1.5}
          />
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            autoFocus
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none border-none"
          />
          {query && (
            <Button variant="ghost"
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear collection filter"
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-4 flex items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3" strokeWidth={1.5} />
            </Button>
          )}
        </div>

        <div
          role="listbox"
          onWheel={(e) => e.stopPropagation()}
          className="max-h-56 overflow-y-auto overscroll-contain space-y-0.5"
        >
          {filteredOptions.length === 0 ? (
            <div className="px-2.5 py-3 text-center text-12 text-muted-foreground">
              {emptyText}
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <Button variant="ghost"
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onValueChange(opt.value);
                    handleOpenChange(false);
                  }}
                  className={cn(
                    'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left text-12 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    isSelected
                      ? 'bg-muted text-foreground font-medium'
                      : 'text-foreground hover:bg-muted/60 font-normal',
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    <OptionIcon icon={opt.icon} />
                    <span className="truncate" title={opt.fullLabel}>
                      {opt.fullLabel}
                    </span>
                  </span>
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
