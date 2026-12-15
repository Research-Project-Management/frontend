'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ChevronRight,
  FlaskConical,
  Loader2,
} from 'lucide-react';
import {
  LibraryIcon,
  PagesIcon,
  ProjectsIcon,
  WorkItemsIcon,
} from '@/shared/components/icons';
import {
  Command,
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
import { APP_EVENTS, emitAppEvent, onAppEvent, type AppEventName } from '@/config/events';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useSpaceStore } from '../store/space.store';
import { useSpaceSearch } from '../search/use-space-search';
import {
  buildPaletteCommands,
  filterPaletteCommands,
  groupPaletteCommands,
  type PaletteCommandItem,
  type PaletteSubView,
} from '../search/palette-commands';
import { usePaletteChords } from '../search/use-palette-chords';
import type {
  SearchCategory,
  SearchResultItem,
  SearchSpace,
} from '../search/search.types';
import { ChordBadge, PaletteSubViewList } from './PaletteSubViews';

const CATEGORY_ICON: Record<SearchCategory, React.ComponentType<{ className?: string }>> = {
  'work-items': WorkItemsIcon,
  pages: PagesIcon,
  library: LibraryIcon,
  experiments: FlaskConical,
  projects: ProjectsIcon,
};

const SUBVIEW_META: Record<
  Exclude<PaletteSubView, 'root'>,
  { readonly title: string; readonly placeholder: string }
> = {
  projects: { title: 'Projects', placeholder: 'Open a project...' },
  milestones: { title: 'Milestones', placeholder: 'Open a milestone...' },
  theme: { title: 'Theme', placeholder: 'Select theme...' },
  timezone: { title: 'Timezone', placeholder: 'Select timezone...' },
};

export function GlobalCommandPalette() {
  const router = useRouter();
  const pathname = usePathname() || '';
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [subView, setSubView] = useState<PaletteSubView>('root');
  const [subQuery, setSubQuery] = useState('');

  const activeSpace = useSpaceStore((s) => s.activeSpace);
  const setPersonalSpace = useSpaceStore((s) => s.setPersonalSpace);
  const setProjectSpace = useSpaceStore((s) => s.setProjectSpace);

  const space = useMemo<SearchSpace>(() => {
    if (activeSpace.type === 'project' && activeSpace.spaceId) {
      return {
        kind: 'project',
        spaceId: activeSpace.spaceId,
        label: activeSpace.spaceName || 'Project',
      };
    }
    return { kind: 'personal', spaceId: null, label: 'Personal' };
  }, [activeSpace]);

  const {
    query,
    setQuery,
    debouncedQuery,
    hasQuery,
    groups,
    isFetching,
    reset: resetSearch,
  } = useSpaceSearch({
    open: open && subView === 'root',
    space,
  });

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      if (!nextOpen) {
        setSubView('root');
        setSubQuery('');
        resetSearch();
      }
    },
    [resetSearch],
  );

  const handleBackToRoot = useCallback(() => {
    setSubView('root');
    setSubQuery('');
  }, []);

  const openSubView = useCallback((view: Exclude<PaletteSubView, 'root'>) => {
    setOpen(true);
    setSubView(view);
    setSubQuery('');
  }, []);

  const pushRoute = useCallback(
    (href: string) => {
      handleOpenChange(false);
      router.push(href);
    },
    [handleOpenChange, router],
  );

  const emitEvent = useCallback(
    (event: AppEventName) => {
      handleOpenChange(false);
      emitAppEvent(event);
    },
    [handleOpenChange],
  );

  const handleLogout = useCallback(() => {
    handleOpenChange(false);
    setPersonalSpace();
    logout();
  }, [handleOpenChange, setPersonalSpace, logout]);

  const commands = useMemo(
    () =>
      buildPaletteCommands({
        space,
        pathname,
        pushRoute,
        emitEvent,
        openSubView,
        logout: handleLogout,
      }),
    [space, pathname, pushRoute, emitEvent, openSubView, handleLogout],
  );

  const groupedCommands = useMemo(() => groupPaletteCommands(commands), [commands]);
  const queryLower = query.trim().toLowerCase();
  const matchedCommands = useMemo(
    () => filterPaletteCommands(commands, queryLower),
    [commands, queryLower],
  );

  usePaletteChords({ enabled: !open, commands });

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
    if (item.spaceSwitch) {
      setProjectSpace(item.spaceSwitch);
    }
    router.push(item.href);
  };

  const renderCommandRow = (cmd: PaletteCommandItem, keyPrefix = 'cmd') => {
    const Icon = cmd.icon;
    return (
      <CommandItem
        key={`${keyPrefix}:${cmd.id}`}
        value={`${keyPrefix}:${cmd.id}`}
        onSelect={cmd.perform}
      >
        <Icon className="size-4 text-foreground shrink-0" />
        <span className="truncate">{cmd.label}</span>
        {cmd.shortcut ? (
          <ChordBadge shortcut={cmd.shortcut} />
        ) : cmd.hasSubView ? (
          <ChevronRight className="ml-auto size-3.5 text-muted-foreground shrink-0" />
        ) : null}
      </CommandItem>
    );
  };

  if (!open) return null;

  const isRoot = subView === 'root';
  const inputValue = isRoot ? query : subQuery;
  const inputPlaceholder = isRoot ? 'Search' : SUBVIEW_META[subView].placeholder;
  const isDebouncing = isRoot && query.trim() !== debouncedQuery;
  const isSearching = isRoot && (isFetching || isDebouncing);
  const showEmptySearchState =
    isRoot &&
    hasQuery &&
    !isSearching &&
    groups.length === 0 &&
    matchedCommands.length === 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="overflow-hidden p-0 sm:max-w-[540px] gap-0 border border-border bg-popover shadow-overlay"
        showCloseButton={false}
        onEscapeKeyDown={(e) => {
          if (!isRoot) {
            e.preventDefault();
            handleBackToRoot();
          }
        }}
      >
        <DialogHeader className="sr-only">
          <DialogTitle className="sr-only">Search</DialogTitle>
          <DialogDescription className="sr-only">
            Search space items and run commands
          </DialogDescription>
        </DialogHeader>

        <Command shouldFilter={false}>
          {!isRoot && (
            <div className="flex items-center gap-1.5 border-b border-border bg-background px-3 h-9 select-none">
              <button
                type="button"
                onClick={handleBackToRoot}
                aria-label="Back to commands"
                className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-12 font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <ArrowLeft className="size-3.5 shrink-0" />
                <span>Back</span>
              </button>
              <span className="text-12 text-muted-foreground/60" aria-hidden="true">
                /
              </span>
              <span className="text-12 font-medium text-foreground truncate">
                {SUBVIEW_META[subView].title}
              </span>
            </div>
          )}

          <div className="relative">
            <CommandInput
              value={inputValue}
              onValueChange={isRoot ? setQuery : setSubQuery}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && !isRoot && subQuery === '') {
                  e.preventDefault();
                  handleBackToRoot();
                }
              }}
              placeholder={inputPlaceholder}
              aria-label={inputPlaceholder}
            />

            {isRoot && isSearching && (
              <Loader2
                aria-label="Searching"
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 size-3.5 animate-spin text-muted-foreground"
              />
            )}
          </div>

          <CommandList key={subView} className="max-h-[380px]">
            {!isRoot ? (
              <PaletteSubViewList
                subView={subView}
                space={space}
                query={subQuery}
                onClose={() => handleOpenChange(false)}
              />
            ) : !hasQuery ? (
              groupedCommands.map((section) => (
                <CommandGroup key={section.group} heading={section.group}>
                  {section.items.map((cmd) => renderCommandRow(cmd, 'root'))}
                </CommandGroup>
              ))
            ) : showEmptySearchState ? (
              <WorkspaceEmptyState
                variant="search"
                isCompact
                title="No matching results"
                description={`No results for "${query.trim()}".`}
                className="py-8"
              />
            ) : (
              <>
                {groups.map((group) => {
                  const Icon = CATEGORY_ICON[group.category];
                  return (
                    <CommandGroup key={group.category} heading={group.label}>
                      {group.items.map((item) => (
                        <CommandItem
                          key={`${group.category}:${item.id}`}
                          value={`${group.category}:${item.id}`}
                          onSelect={() => handleSelectResult(item)}
                        >
                          <Icon className="size-4 text-foreground shrink-0" />
                          <span className="truncate">{item.title}</span>
                          {item.badge && (
                            <CommandShortcut>{item.badge}</CommandShortcut>
                          )}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  );
                })}

                {matchedCommands.length > 0 && (
                  <CommandGroup heading="Commands">
                    {matchedCommands.map((cmd) => renderCommandRow(cmd, 'search-cmd'))}
                  </CommandGroup>
                )}
              </>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export default GlobalCommandPalette;
