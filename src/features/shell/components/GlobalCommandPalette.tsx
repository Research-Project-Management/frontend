'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  CheckSquare,
  Compass,
  FileText,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  Loader2,
} from 'lucide-react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/shared/components/ui/command';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { cn } from '@/shared/lib/utils';
import { APP_EVENTS, emitAppEvent, onAppEvent } from '@/config/events';
import { useSpaceStore } from '../store/space.store';
import { useSpaceSearch } from '../search/use-space-search';
import type {
  SearchCategory,
  SearchResultItem,
  SearchSpace,
} from '../search/search.types';

const CATEGORY_ICON: Record<SearchCategory, React.ComponentType<{ className?: string }>> = {
  'work-items': CheckSquare,
  pages: FileText,
  library: BookOpen,
  experiments: FlaskConical,
  projects: FolderKanban,
};

export function GlobalCommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);

  const space = useMemo<SearchSpace>(() => {
    if (activeSpace.type === 'project' && activeSpace.spaceId) {
      return {
        kind: 'project',
        projectId: activeSpace.spaceId,
        label: activeSpace.spaceName || 'Project',
      };
    }
    return { kind: 'personal', projectId: null, label: 'Personal' };
  }, [activeSpace]);

  const {
    query,
    setQuery,
    hasQuery,
    activeTab,
    setActiveTab,
    tabs,
    groups,
    isFetching,
    reset,
  } = useSpaceSearch({ open, space });

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      if (!nextOpen) {
        reset();
      }
    },
    [reset],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleOpenChange(!open);
      }
    };

    const unsubscribeQuickSearch = onAppEvent(APP_EVENTS.OPEN_QUICK_SEARCH, () => {
      handleOpenChange(true);
    });

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      unsubscribeQuickSearch();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleOpenChange, open]);

  const handleSelectResult = (item: SearchResultItem) => {
    handleOpenChange(false);
    if (item.projectSwitch) {
      setProjectSpace(item.projectSwitch);
    }
    router.push(item.href);
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="overflow-hidden p-0 sm:max-w-[540px] gap-0 border border-border bg-popover shadow-overlay"
        showCloseButton={false}
      >
        <DialogHeader className="sr-only">
          <DialogTitle className="sr-only">Search</DialogTitle>
          <DialogDescription className="sr-only">
            Search work items, pages, and references
          </DialogDescription>
        </DialogHeader>

        <Command shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Search..."
          />

          <div
            role="tablist"
            aria-label="Search categories"
            className="flex items-center gap-1 border-b border-border px-3 py-1.5 bg-background overflow-x-auto no-scrollbar select-none"
          >
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'h-6 px-2.5 rounded-md text-12 transition-colors cursor-pointer shrink-0 outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    isSelected
                      ? 'bg-muted text-foreground font-medium'
                      : 'bg-background text-muted-foreground hover:text-foreground hover:bg-muted/60 font-normal',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
            {isFetching && (
              <Loader2 className="ml-auto size-3.5 animate-spin text-muted-foreground shrink-0" />
            )}
          </div>

          <CommandList className="min-h-[220px]">
            {!hasQuery ? (
              <>
                <WorkspaceEmptyState
                  variant="search"
                  isCompact
                  title="Search"
                  description={
                    space.kind === 'project'
                      ? 'Search work items, pages, or references.'
                      : 'Search work items, pages, references, or projects.'
                  }
                  className="py-6"
                />
                <CommandGroup heading="Quick Guide & Setup">
                  <CommandItem
                    value="quick-product-tour"
                    onSelect={() => {
                      handleOpenChange(false);
                      emitAppEvent(APP_EVENTS.START_PRODUCT_TOUR);
                    }}
                  >
                    <Compass className="size-4 text-muted-foreground shrink-0" />
                    <span className="truncate">Start quick product tour</span>
                  </CommandItem>
                  <CommandItem
                    value="academic-onboarding-setup"
                    onSelect={() => {
                      handleOpenChange(false);
                      router.push('/onboarding?retake=1');
                    }}
                  >
                    <GraduationCap className="size-4 text-muted-foreground shrink-0" />
                    <span className="truncate">Configure academic role, arXiv fields & citation style</span>
                  </CommandItem>
                </CommandGroup>
              </>
            ) : groups.length === 0 && !isFetching ? (
              <CommandEmpty className="py-0">
                <WorkspaceEmptyState
                  variant="search"
                  isCompact
                  title="No matching results"
                  description={`No results for "${query.trim()}".`}
                  className="py-8"
                />
              </CommandEmpty>
            ) : (
              groups.map((group) => {
                const Icon = CATEGORY_ICON[group.category];
                return (
                  <CommandGroup key={group.category} heading={group.label}>
                    {group.items.map((item) => (
                      <CommandItem
                        key={`${group.category}:${item.id}`}
                        value={`${group.category}:${item.id}`}
                        onSelect={() => handleSelectResult(item)}
                      >
                        <Icon className="size-4 text-muted-foreground shrink-0" />
                        <span className="truncate">{item.title}</span>
                        {item.badge && (
                          <CommandShortcut>{item.badge}</CommandShortcut>
                        )}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                );
              })
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export default GlobalCommandPalette;
