'use client';

import React, { useEffect, useRef, useState } from 'react';
import { FolderPlus, PanelLeft, Search, SlidersHorizontal, X } from 'lucide-react';
import { Input } from '@/shared/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Switch } from '@/shared/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { SIDEBAR_FEATURE_ITEMS } from './SystemNavSection';

import { Button } from '@/shared/components/ui/button';
interface SidebarHeaderProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  canEdit: boolean;
  onCreateGroup: () => void;
  onToggleCollapse: () => void;
  visibleFeatures: Record<string, boolean>;
  onToggleFeature: (featureId: string) => void;
}

export function SidebarHeader({
  searchQuery,
  onSearchChange,
  canEdit,
  onCreateGroup,
  onToggleCollapse,
  visibleFeatures,
  onToggleFeature,
}: SidebarHeaderProps) {
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, []);

  const expandSearch = () => {
    if (!isSearchExpanded) {
      setIsSearchExpanded(true);
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        inputRef.current?.focus();
      }, 40);
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSearchChange('');
    setIsSearchExpanded(false);
  };

  const showSearch = isSearchExpanded || Boolean(searchQuery);

  return (
    <div
      className={cn(
        'flex items-center h-8 font-semibold text-sm tracking-tight text-foreground select-none w-full',
        showSearch ? 'px-0' : 'justify-between px-1',
      )}
    >
      {showSearch ? (
        <div className="relative flex items-center w-full h-8 rounded-md border border-border bg-background overflow-hidden font-normal text-13">
          <Search
            className="absolute top-1/2 -translate-y-1/2 size-3.5 z-10 left-2.5 text-muted-foreground pointer-events-none shrink-0"
            strokeWidth={1.5}
          />
          <Input
            ref={inputRef}
            autoFocus
            placeholder="Search groups..."
            aria-label="Search experiment groups"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onSearchChange('');
                setIsSearchExpanded(false);
              }
            }}
            onBlur={() => {
              if (!searchQuery) setIsSearchExpanded(false);
            }}
            className="h-full text-13 font-normal tracking-tight py-0 leading-none border-none bg-transparent focus-visible:ring-0 shadow-none w-full placeholder:text-muted-foreground pl-8 pr-7 text-foreground"
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-xs"
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onClick={handleClear}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center size-5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-2 md:before:hidden p-0"
                aria-label="Clear group search"
              >
                <X className="size-3 shrink-0" strokeWidth={1.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" align="start" sideOffset={6}>
              Clear search
            </TooltipContent>
          </Tooltip>
        </div>
      ) : (
        <>
          <span className="shrink-0 font-semibold text-15 tracking-tight text-foreground">
            Experiments
          </span>

          <div className="flex items-center gap-0.5 shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost"
                  type="button"
                  onClick={expandSearch}
                  aria-label="Search experiment groups"
                  className="rounded-md p-1.5 text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary relative before:absolute before:-inset-1.5 md:before:hidden h-auto has-[>svg]:px-1.5 gap-0 font-normal text-[length:inherit] whitespace-normal"
                >
                  <Search className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start" sideOffset={6}>
                Search groups
              </TooltipContent>
            </Tooltip>

            {canEdit && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost"
                    type="button"
                    onClick={onCreateGroup}
                    aria-label="New experiment group"
                    className="rounded-md p-1.5 text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary relative before:absolute before:-inset-1.5 md:before:hidden h-auto has-[>svg]:px-1.5 gap-0 font-normal text-[length:inherit] whitespace-normal"
                  >
                    <FolderPlus className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="start" sideOffset={6}>
                  New group
                </TooltipContent>
              </Tooltip>
            )}

            <Popover>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      type="button"
                      aria-label="Customize sidebar features"
                      className="rounded-md p-1.5 text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary relative before:absolute before:-inset-1.5 md:before:hidden h-auto has-[>svg]:px-1.5 gap-0 font-normal text-[length:inherit] whitespace-normal"
                    >
                      <SlidersHorizontal className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="start" sideOffset={6}>
                  Customize sidebar
                </TooltipContent>
              </Tooltip>
              <PopoverContent
                align="end"
                side="bottom"
                sideOffset={6}
                className="w-52 p-1.5 space-y-0.5 select-none"
              >
                {SIDEBAR_FEATURE_ITEMS.map((item) => {
                  const checked = visibleFeatures[item.id] !== false;
                  return (
                    <div
                      key={item.id}
                      onClick={() => onToggleFeature(item.id)}
                      className="flex h-8 w-full items-center justify-between px-2 rounded-md cursor-pointer text-13 text-foreground"
                    >
                      <span className="truncate">{item.label}</span>
                      <Switch
                        checked={checked}
                        onCheckedChange={() => onToggleFeature(item.id)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Toggle ${item.label}`}
                      />
                    </div>
                  );
                })}
              </PopoverContent>
            </Popover>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost"
                  type="button"
                  onClick={onToggleCollapse}
                  aria-label="Collapse sidebar"
                  className="rounded-md p-1.5 text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary relative before:absolute before:-inset-1.5 md:before:hidden h-auto has-[>svg]:px-1.5 gap-0 font-normal text-[length:inherit] whitespace-normal"
                >
                  <PanelLeft className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start" sideOffset={6}>
                Collapse sidebar
              </TooltipContent>
            </Tooltip>
          </div>
        </>
      )}
    </div>
  );
}
