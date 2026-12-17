'use client';

import React, { useState, useRef, useMemo } from 'react';
import {
  Search,
  X,
  ListFilter,
  Clock,
  Star,
  FileCheck2,
  Layers,
  Archive,
  Trash2,
  Tag,
} from 'lucide-react';
import { BoardIcon, ListIcon, PagesIcon } from '@/shared/components/icons';
import type { PagesFilterTab } from './PagesSidebar';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';

export interface TopbarProps {
  viewMode: 'grid' | 'list';
  setViewMode: (mode: 'grid' | 'list') => void;
  onCreateClick: () => void;
  onCreateTemplate?: () => void;
  onOpenTemplates?: () => void;
  onOpenImportFile?: () => void;
  onOpenImportGithub?: () => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  labels?: Array<{ id: string; name: string; color?: string }>;
  selectedLabelIds?: string[];
  onSelectLabelIds?: (labelIds: string[]) => void;
  activeFilter?: PagesFilterTab;
  activeViewLabel?: string;
}

const VIEW_OPTIONS = [
  { id: 'grid' as const, label: 'Grid view', icon: BoardIcon },
  { id: 'list' as const, label: 'List view', icon: ListIcon },
] as const;

export function Topbar({
  viewMode,
  setViewMode,
  onCreateClick,
  onCreateTemplate,
  onOpenTemplates,
  onOpenImportFile,
  onOpenImportGithub,
  searchQuery = '',
  onSearchChange,
  labels = [],
  selectedLabelIds = [],
  onSelectLabelIds,
  activeFilter = 'all',
  activeViewLabel,
}: TopbarProps) {
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filterSearch, setFilterSearch] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const isSearching = isSearchExpanded || Boolean(searchQuery);
  const activeLabelIds = selectedLabelIds;

  const handleToggleLabel = (labelId: string) => {
    const next = activeLabelIds.includes(labelId)
      ? activeLabelIds.filter((id) => id !== labelId)
      : [...activeLabelIds, labelId];
    onSelectLabelIds?.(next);
  };

  const selectedLabel = useMemo(
    () => (activeLabelIds.length === 1 ? labels.find((l) => l.id === activeLabelIds[0]) : null),
    [labels, activeLabelIds]
  );

  const filteredLabels = useMemo(() => {
    if (!filterSearch.trim()) return labels;
    const q = filterSearch.toLowerCase().trim();
    return labels.filter((l) => l.name.toLowerCase().includes(q));
  }, [labels, filterSearch]);

  return (
    <header
      className="relative flex items-center justify-between gap-2 px-2.5 sm:px-4 h-11 border-b border-border bg-transparent sticky top-0 z-10 shrink-0 select-none min-w-0"
      style={{ paddingLeft: 'max(0.75rem, var(--header-offset, 0px))' }}
    >
      {/* Left: Active Page / View Icon & Title */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {activeFilter === 'all' && selectedLabel ? (
          <>
            <Tag
              className="size-4 shrink-0"
              style={{
                color: selectedLabel.color || 'var(--primary)',
                fill: `color-mix(in srgb, ${selectedLabel.color || 'var(--primary)'} 15%, transparent)`,
              }}
              strokeWidth={1.75}
            />
            <h1 className="text-base font-semibold tracking-tight text-foreground truncate">
              {selectedLabel.name}
            </h1>
          </>
        ) : (
          <>
            {activeFilter === 'trash' ? (
              <Trash2 className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
            ) : activeFilter === 'recent' ? (
              <Clock className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
            ) : activeFilter === 'templates' ? (
              <Layers className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
            ) : activeFilter === 'archived' ? (
              <Archive className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
            ) : activeFilter === 'favorites' ? (
              <Star className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
            ) : activeFilter === 'needs-review' ? (
              <FileCheck2 className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
            ) : (
              <PagesIcon className="size-4 text-foreground shrink-0" strokeWidth={1.5} />
            )}
            <h1 className="text-base font-semibold tracking-tight text-foreground truncate">
              {activeViewLabel || 'All writing'}
            </h1>
          </>
        )}
      </div>

      {/* Right: Collapsible Search, Label Filter, Segmented View Switcher & Add Document CTA */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 ml-auto">
        {/* Collapsible Search: expands as clean full-bar overlay on < sm so "Add page" is never pushed off-screen */}
        <div
          role="search"
          tabIndex={isSearching ? -1 : 0}
          aria-label="Search writing"
          className={cn(
            'flex items-center transition-[width,background-color,border-color] duration-150 ease-out h-8 rounded-md overflow-hidden group focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
            isSearching
              ? 'max-sm:absolute max-sm:inset-y-1.5 max-sm:right-2.5 max-sm:left-[max(0.75rem,var(--header-offset,0px))] max-sm:z-20 max-sm:w-auto sm:relative sm:w-56 md:w-64 border border-border bg-background'
              : 'relative w-8 hover:bg-muted cursor-pointer'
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
              'absolute top-1/2 -translate-y-1/2 size-3.5 transition-[left,transform,color] duration-150 ease-out z-10 text-muted-foreground shrink-0',
              isSearching ? 'left-2.5 translate-x-0' : 'left-1/2 -translate-x-1/2 group-hover:text-foreground'
            )}
          />
          <Input
            ref={inputRef}
            aria-label="Search writing"
            placeholder="Search writing..."
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            onBlur={() => !searchQuery && setIsSearchExpanded(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsSearchExpanded(false);
                onSearchChange?.('');
              }
            }}
            className={cn(
              'h-full text-13 py-0 leading-none border-none bg-transparent focus-visible:ring-0 shadow-none w-full placeholder:text-muted-foreground transition-opacity duration-150 pl-8 pr-8 text-foreground',
              isSearching ? 'opacity-100' : 'opacity-0 pointer-events-none'
            )}
            autoFocus={isSearchExpanded}
          />
          {isSearching && (
            <Button variant="ghost" size="icon"
              type="button"
              aria-label="Clear search"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onSearchChange?.('');
                setIsSearchExpanded(false);
              }}
              className="size-auto absolute right-2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-0.5 rounded-md touch-manipulation sm:after:hidden after:absolute after:-inset-2 after:content-[''] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <X className="size-3.5 shrink-0" />
            </Button>
          )}
        </div>

        {/* Label Filter Popover Icon Button (hidden in Trash view) */}
        {activeFilter !== 'trash' && activeFilter !== 'templates' && (
        <Popover open={isFilterOpen} onOpenChange={setIsFilterOpen}>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className={cn(
                    'relative size-8 rounded-md bg-transparent border-border/60 hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors shadow-none shrink-0 before:absolute before:-inset-1 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'
                  )}
                  aria-label={
                    activeLabelIds.length > 0
                      ? `Filtered: ${activeLabelIds.length} label${activeLabelIds.length > 1 ? 's' : ''}`
                      : 'Filter by label'
                  }
                >
                  <ListFilter className="size-4 shrink-0" strokeWidth={1.75} />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6} className="text-11 px-2 py-0.5 rounded-md font-medium">
              {activeLabelIds.length === 1 && selectedLabel
                ? `Filter: ${selectedLabel.name}`
                : activeLabelIds.length > 1
                  ? `Filter: ${activeLabelIds.length} labels`
                  : 'Filter by label'}
            </TooltipContent>
          </Tooltip>

          <PopoverContent
            align="end"
            sideOffset={4}
            className="w-56 p-0 bg-popover border border-border rounded-md shadow-overlay text-foreground overflow-hidden"
          >
            {labels.length > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 h-8 border-b border-border">
                <Search className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Search labels"
                  placeholder="Search..."
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  className="w-full bg-transparent text-12 text-foreground placeholder:text-muted-foreground outline-none"
                  autoFocus
                />
                {filterSearch && (
                  <Button variant="ghost" size="icon"
                    type="button"
                    onClick={() => setFilterSearch('')}
                    className="size-auto text-muted-foreground hover:text-foreground cursor-pointer p-0.5 rounded-sm shrink-0"
                    aria-label="Clear search"
                  >
                    <X className="size-3" />
                  </Button>
                )}
              </div>
            )}

            <div className="max-h-56 overflow-y-auto p-1 space-y-0.5">
              {filteredLabels.map((label) => {
                const isSelected = activeLabelIds.includes(label.id);
                const tint = label.color || '#64748b';
                return (
                  <div
                    key={label.id}
                    role="menuitemcheckbox"
                    tabIndex={0}
                    aria-checked={isSelected}
                    onClick={() => handleToggleLabel(label.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleLabel(label.id);
                      }
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-12 font-normal text-foreground hover:bg-muted/70 transition-colors cursor-pointer text-left outline-none focus-visible:bg-muted"
                  >
                    <Checkbox
                      checked={isSelected}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="size-3.5 rounded-sm pointer-events-none shrink-0"
                    />
                    <Tag
                      className="size-3.5 shrink-0"
                      style={{ color: tint, fill: tint }}
                    />
                    <span className="truncate">{label.name}</span>
                  </div>
                );
              })}

              {labels.length > 0 && filteredLabels.length === 0 && (
                <p className="text-12 text-muted-foreground py-3 text-center">
                  No labels found
                </p>
              )}

              {labels.length === 0 && (
                <p className="text-12 text-muted-foreground py-3 text-center">
                  No labels assigned
                </p>
              )}
            </div>

            {activeLabelIds.length > 0 && (
              <div className="pt-1.5 px-2 border-t border-border mt-1">
                <Button variant="ghost" size="default"
                  type="button"
                  onClick={() => onSelectLabelIds?.([])}
                  className="h-auto px-0 w-full text-center py-1 text-12 text-muted-foreground hover:text-foreground transition-colors cursor-pointer rounded-md hover:bg-muted/60 font-medium relative before:absolute before:-inset-1 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  Clear filter
                </Button>
              </div>
            )}
          </PopoverContent>
        </Popover>
        )}

        {/* Segmented View Switcher matching Storage and Work-Items (hidden in Trash view) */}
        {activeFilter !== 'trash' && activeFilter !== 'templates' && (
        <div
          role="tablist"
          aria-label="View mode"
          className="flex items-center bg-muted/70 p-0.5 rounded-md shrink-0 gap-0.5 h-8 border border-border/40"
        >
          {VIEW_OPTIONS.map((opt) => {
            const IconComp = opt.icon;
            const isSelected = viewMode === opt.id;
            return (
              <Tooltip key={opt.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => React.startTransition(() => setViewMode(opt.id))}
                    className={cn(
                      'relative size-7 flex items-center justify-center rounded-md cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1 md:before:hidden',
                      isSelected
                        ? 'bg-background border border-border/50 text-foreground font-medium'
                        : 'text-muted-foreground hover:text-foreground hover:bg-background/40'
                    )}
                    aria-label={opt.label}
                  >
                    <span className="relative z-10 flex items-center justify-center">
                      <IconComp className="size-4 shrink-0" />
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  sideOffset={6}
                  className="text-11 px-2 py-0.5 rounded-md font-medium"
                >
                  {opt.label}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
        )}

        {/* Primary Action CTA: Create template (on Templates view) or Create/Import page */}
        {activeFilter === 'templates' ? (
          <Button
            size="sm"
            onClick={() => onCreateTemplate?.()}
            className="h-8 rounded-md px-2.5 sm:px-3 text-12 font-medium cursor-pointer shadow-none shrink-0 relative before:absolute before:-inset-1 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            New template
          </Button>
        ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              className="h-8 rounded-md px-2.5 sm:px-3 text-12 font-medium cursor-pointer shadow-none shrink-0 relative before:absolute before:-inset-1 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              Add page
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={6} className="w-56 text-12 shadow-overlay">
            <DropdownMenuItem className="text-12 cursor-pointer" onSelect={() => onCreateClick()}>
              Blank page
            </DropdownMenuItem>
            {onOpenTemplates && (
              <DropdownMenuItem className="text-12 cursor-pointer" onSelect={() => onOpenTemplates()}>
                From template
              </DropdownMenuItem>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-11 font-normal text-muted-foreground">Import</DropdownMenuLabel>
            <DropdownMenuItem className="text-12 cursor-pointer" onSelect={() => onOpenImportFile?.()}>
              Upload file (.zip, .docx, .md)
            </DropdownMenuItem>
            <DropdownMenuItem className="text-12 cursor-pointer" onSelect={() => onOpenImportGithub?.()}>
              GitHub repository
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        )}
      </div>
    </header>
  );
}

export default Topbar;
