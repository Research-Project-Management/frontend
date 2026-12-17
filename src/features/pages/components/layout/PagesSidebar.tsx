'use client';

import React from 'react';
import Link from 'next/link';
import { APP_EVENTS, emitAppEvent } from '@/config/events';
import {
  PanelLeft,
  FileText,
  Clock,
  Star,
  FileCheck2,
  Layers,
  Archive,
  Trash2,
} from 'lucide-react';
import { PagesIcon } from '@/shared/components/icons';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';

export type PagesFilterTab =
  | 'all'
  | 'recent'
  | 'favorites'
  | 'needs-review'
  | 'templates'
  | 'archived'
  | 'trash';

export interface PinnedPageShortcut {
  id: string;
  title: string;
  href: string;
}

export interface PagesSidebarProps {
  /** 'personal' (userId space) vs 'project' (projectId space) */
  spaceType: 'personal' | 'project';
  activeFilter: PagesFilterTab;
  onSelectFilter: (filter: PagesFilterTab) => void;
  selectedLabelIds?: string[];
  onClearLabels?: () => void;
  onToggleCollapse?: () => void;
  pinnedPages?: PinnedPageShortcut[];
  needsReviewCount?: number;
  trashCount?: number;
}

export function PagesSidebar({
  spaceType,
  activeFilter,
  onSelectFilter,
  selectedLabelIds = [],
  onClearLabels,
  onToggleCollapse,
  pinnedPages = [],
  needsReviewCount = 0,
  trashCount = 0,
}: PagesSidebarProps) {
  const isPersonalSpace = spaceType === 'personal';
  const allPagesLabel = isPersonalSpace ? 'My writing' : 'Project writing';

  const selectTab = (tab: PagesFilterTab) => {
    onSelectFilter(tab);
    if (selectedLabelIds.length > 0) onClearLabels?.();
  };

  const navItemClass = (isActive: boolean) =>
    cn(
      'justify-start py-0 whitespace-normal group relative flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 transition-colors outline-none select-none cursor-pointer text-left focus-visible:ring-1 focus-visible:ring-ring',
      isActive
        ? 'bg-muted text-foreground font-medium'
        : 'text-foreground hover:bg-muted font-normal',
    );

  return (
    <aside className="flex flex-col h-full w-full shrink-0 overflow-hidden bg-transparent select-none">
      {/* 1. Topbar Header matching Library & Projects (h-11) */}
      <div className="h-11 px-2.5 flex items-center shrink-0">
        <div className="flex items-center justify-between h-8 px-1 font-semibold text-sm tracking-tight text-foreground select-none w-full">
          <span className="shrink-0 font-semibold text-15 tracking-tight text-foreground truncate">
            Writing
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon"
                type="button"
                onClick={() => {
                  if (onToggleCollapse) {
                    onToggleCollapse();
                  } else {
                    emitAppEvent(APP_EVENTS.TOGGLE_PAGES_SIDEBAR);
                  }
                }}
                aria-label="Collapse sidebar"
                className="size-auto rounded-md p-1.5 text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
              >
                <PanelLeft className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" align="start" sideOffset={6} alignOffset={2}>
              Collapse sidebar
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* 2. Scrollable Navigation Content */}
      <div className="flex-1 min-h-0 overflow-y-auto sidebar-scrollbar flex flex-col gap-3 p-2.5 pt-2 pb-2">
        {/* Seamless Primary Navigation */}
        <nav className="flex flex-col gap-0.5 shrink-0" aria-label="Writing navigation">
          <Button variant="ghost"
            type="button"
            onClick={() => selectTab('all')}
            className={navItemClass(activeFilter === 'all' && selectedLabelIds.length === 0)}
          >
            <PagesIcon className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            <span className="min-w-0 truncate flex-1 tracking-tight">{allPagesLabel}</span>
          </Button>

          <Button variant="ghost"
            type="button"
            onClick={() => selectTab('recent')}
            className={navItemClass(activeFilter === 'recent' && selectedLabelIds.length === 0)}
          >
            <Clock className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            <span className="min-w-0 truncate flex-1 tracking-tight">Recent</span>
          </Button>

          <Button variant="ghost"
            type="button"
            onClick={() => selectTab('favorites')}
            className={navItemClass(activeFilter === 'favorites' && selectedLabelIds.length === 0)}
          >
            <Star className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            <span className="min-w-0 truncate flex-1 tracking-tight">Starred</span>
          </Button>

          {!isPersonalSpace && (
            <Button variant="ghost"
              type="button"
              onClick={() => selectTab('needs-review')}
              className={navItemClass(
                activeFilter === 'needs-review' && selectedLabelIds.length === 0,
              )}
            >
              <FileCheck2 className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
              <span className="min-w-0 truncate flex-1 tracking-tight">Needs review</span>
              {needsReviewCount > 0 && (
                <span className="text-11 font-mono tabular-nums text-muted-foreground shrink-0">
                  {needsReviewCount}
                </span>
              )}
            </Button>
          )}

          <Button variant="ghost"
            type="button"
            onClick={() => selectTab('templates')}
            className={navItemClass(activeFilter === 'templates' && selectedLabelIds.length === 0)}
          >
            <Layers className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            <span className="min-w-0 truncate flex-1 tracking-tight">Templates</span>
          </Button>

          <Button variant="ghost"
            type="button"
            onClick={() => selectTab('archived')}
            className={navItemClass(activeFilter === 'archived' && selectedLabelIds.length === 0)}
          >
            <Archive className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            <span className="min-w-0 truncate flex-1 tracking-tight">Archived</span>
          </Button>

          <Button variant="ghost"
            type="button"
            onClick={() => selectTab('trash')}
            className={navItemClass(activeFilter === 'trash' && selectedLabelIds.length === 0)}
          >
            <Trash2 className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            <span className="min-w-0 truncate flex-1 tracking-tight">Trash</span>
            {trashCount > 0 && (
              <span className="text-11 font-mono tabular-nums text-muted-foreground shrink-0">
                {trashCount}
              </span>
            )}
          </Button>
        </nav>

        {/* Pinned Shortcuts (only shown when user has starred pages) */}
        {pinnedPages.length > 0 && (
          <div className="flex flex-col gap-1 shrink-0 pt-2">
            <span className="px-2.5 text-11 font-medium text-muted-foreground select-none">
              Pinned
            </span>
            <div className="flex flex-col gap-0.5">
              {pinnedPages.slice(0, 5).map((page) => (
                <Link
                  key={page.id}
                  href={page.href}
                  className="group relative flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 text-foreground hover:bg-muted transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <FileText
                    className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground transition-colors"
                    strokeWidth={1.5}
                  />
                  <span className="min-w-0 truncate flex-1 tracking-tight">
                    {page.title || 'Untitled'}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

export default PagesSidebar;
