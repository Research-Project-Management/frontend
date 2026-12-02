'use client';

import React from 'react';
import { APP_EVENTS, emitAppEvent } from '@/config/events';
import { PanelLeft, Files, Archive, Trash2 } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';

export type PagesFilterTab = 'all' | 'archived' | 'uncategorized' | 'trash';

export interface PagesSidebarProps {
  /** 'personal' (userId space) vs 'project' (projectId space) */
  spaceType?: 'personal' | 'project';
  activeFilter: PagesFilterTab;
  onSelectFilter: (filter: PagesFilterTab) => void;
  selectedLabelIds?: string[];
  onClearLabels?: () => void;
  onToggleCollapse?: () => void;
}

export function PagesSidebar({
  spaceType = 'project',
  activeFilter,
  onSelectFilter,
  selectedLabelIds = [],
  onClearLabels,
  onToggleCollapse,
}: PagesSidebarProps) {
  const isPersonalSpace = spaceType === 'personal';
  const allPagesLabel = isPersonalSpace ? 'My pages' : 'All pages';

  return (
    <aside className="flex flex-col h-full w-full shrink-0 overflow-hidden bg-transparent select-none">
      {/* 1. Topbar Header matching Library & Projects (h-11) */}
      <div className="h-11 px-2.5 flex items-center shrink-0">
        <div className="flex items-center justify-between h-8 px-1 font-semibold text-sm tracking-tight text-foreground select-none w-full">
          <span className="shrink-0 font-semibold text-15 tracking-tight text-foreground truncate">
            Pages
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => {
                  if (onToggleCollapse) {
                    onToggleCollapse();
                  } else {
                    emitAppEvent(APP_EVENTS.TOGGLE_PAGES_SIDEBAR);
                  }
                }}
                aria-label="Collapse sidebar"
                className="rounded-md p-1.5 text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary shrink-0"
              >
                <PanelLeft className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" align="start" sideOffset={6} alignOffset={2}>
              Collapse sidebar
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* 2. Scrollable Navigation Content */}
      <div className="flex-1 min-h-0 overflow-y-auto sidebar-scrollbar flex flex-col gap-3 p-2.5 pt-2.5 pb-2">
        <div className="shrink-0">
          <nav className="flex flex-col gap-0.5" aria-label="Pages navigation">
            <button
              type="button"
              onClick={() => {
                onSelectFilter('all');
                if (selectedLabelIds.length > 0) onClearLabels?.();
              }}
              className={cn(
                'group relative flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 transition-colors outline-none select-none cursor-pointer text-left',
                activeFilter === 'all' && selectedLabelIds.length === 0
                  ? 'bg-muted text-foreground font-medium'
                  : 'text-foreground hover:bg-muted font-normal'
              )}
            >
              <Files className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
              <span className="min-w-0 truncate flex-1 tracking-tight">{allPagesLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectFilter('archived');
                if (selectedLabelIds.length > 0) onClearLabels?.();
              }}
              className={cn(
                'group relative flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 transition-colors outline-none select-none cursor-pointer text-left',
                activeFilter === 'archived' && selectedLabelIds.length === 0
                  ? 'bg-muted text-foreground font-medium'
                  : 'text-foreground hover:bg-muted font-normal'
              )}
            >
              <Archive className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
              <span className="min-w-0 truncate flex-1 tracking-tight">Archived</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectFilter('trash');
                if (selectedLabelIds.length > 0) onClearLabels?.();
              }}
              className={cn(
                'group relative flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-13 leading-5 transition-colors outline-none select-none cursor-pointer text-left',
                activeFilter === 'trash' && selectedLabelIds.length === 0
                  ? 'bg-muted text-foreground font-medium'
                  : 'text-foreground hover:bg-muted font-normal'
              )}
            >
              <Trash2 className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
              <span className="min-w-0 truncate flex-1 tracking-tight">Trash</span>
            </button>
          </nav>
        </div>
      </div>
    </aside>
  );
}

export default PagesSidebar;
