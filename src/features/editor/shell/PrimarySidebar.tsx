/**
 * PrimarySidebar.tsx
 *
 * Canonical Primary Sidebar Viewlet Container (Core Workbench Shell).
 *
 * Switches content dynamically based on `activeSidebarTab`:
 * - Files: Project file tree, upload, folder creation.
 * - Search: Full project regex/text search with replace.
 * - Citations: BibTeX items, Zotero sync, and reference inserting.
 * - Review: Document suggestions and review comments.
 * - Outline: Document section headings outline.
 * - AI: AI Research Assistant (Hosted directly in the Left Sidebar).
 */

'use client';

import React, { useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import { Settings, X } from 'lucide-react';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import { useSettingsStore } from '../core/store/settings.store';
import { useWorkspaceStore } from '../core/store/workspace.store';
import { usePageStore } from '@/features/editor/core';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { PRIMARY_ACTIVITIES } from './ActivityBar';
import { FilesTab } from '@/features/editor/subsystems/explorer';
import { Button } from '@/shared/components/ui/button';

const SIDEBAR_PANEL_SKELETON_WIDTHS = ['w-28', 'w-36', 'w-24', 'w-32', 'w-20'];

const PanelLoadingFallback = () => (
  <div className="flex h-full w-full flex-col bg-surface">
    <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
      <Skeleton className="h-3.5 w-20 rounded-sm" />
      <Skeleton className="size-4 rounded-sm" />
    </div>
    <div className="p-3 space-y-3">
      <Skeleton className="h-8 w-full rounded-md" />
      <div className="space-y-2 pt-1">
        {SIDEBAR_PANEL_SKELETON_WIDTHS.map((widthClass, idx) => (
          <div key={idx} className="flex items-center gap-2 px-1 py-1">
            <Skeleton className="size-3.5 rounded-sm shrink-0" />
            <Skeleton className={`h-3.5 rounded-sm ${widthClass}`} />
          </div>
        ))}
      </div>
    </div>
  </div>
);

const SearchTab = dynamic(() => import('@/features/editor/subsystems/search').then((m) => m.SearchTab), {
  ssr: false,
  loading: PanelLoadingFallback,
});

const ReviewTab = dynamic(() => import('@/features/editor/subsystems/review').then((m) => m.ReviewTab), {
  ssr: false,
  loading: PanelLoadingFallback,
});

const AiTab = dynamic(() => import('@/features/editor/subsystems/ai').then((m) => m.AiTab), {
  ssr: false,
  loading: PanelLoadingFallback,
});

const ChatTab = dynamic(() => import('@/features/chat/components/FloatingChatWidget'), {
  ssr: false,
  loading: PanelLoadingFallback,
});

export function PrimarySidebar() {
  const activeSidebarTab = useWorkspaceStore((s) => s.activeSidebarTab);
  const setActiveSidebarTab = useWorkspaceStore((s) => s.setActiveSidebarTab);
  const setSidebarLeftOpen = useWorkspaceStore((s) => s.setSidebarLeftOpen);
  const { user } = useAuth();
  const currentSpaceId = usePageStore(
    (s) => s.spaceId ?? s.projectId ?? s.currentPage?.spaceId ?? s.currentPage?.projectId ?? null,
  );
  const isProjectSpace = Boolean(
    currentSpaceId && currentSpaceId !== 'personal' && currentSpaceId !== user?.id,
  );
  const aiAssistEnabled = useSettingsStore((s) => s.aiAssistEnabled);
  const toggleSettingsPanel = useSettingsStore((s) => s.toggleSettingsPanel);

  const visibleActivities = aiAssistEnabled
    ? PRIMARY_ACTIVITIES
    : PRIMARY_ACTIVITIES.filter((item) => item.id !== 'ai');

  const [visitedTabs, setVisitedTabs] = useState<string[]>(() => [activeSidebarTab]);
  if (!visitedTabs.includes(activeSidebarTab)) {
    setVisitedTabs((prev) => (prev.includes(activeSidebarTab) ? prev : [...prev, activeSidebarTab]));
  }

  const handleClose = useCallback(() => {
    setSidebarLeftOpen(false);
  }, [setSidebarLeftOpen]);

  const isFilesActive = activeSidebarTab === 'files' || activeSidebarTab === 'citations';
  const isSearchActive = activeSidebarTab === 'search';
  const isReviewActive = activeSidebarTab === 'review';
  const isChatActive = activeSidebarTab === 'chat';
  const isAiActive = activeSidebarTab === 'ai';

  const renderContent = () => (
    <>
      <div className={cn('h-full w-full flex-col min-h-0', isFilesActive ? 'flex' : 'hidden')}>
        <FilesTab onClose={handleClose} />
      </div>
      {(visitedTabs.includes('search') || isSearchActive) && (
        <div className={cn('h-full w-full flex-col min-h-0', isSearchActive ? 'flex' : 'hidden')}>
          <SearchTab />
        </div>
      )}
      {(visitedTabs.includes('review') || isReviewActive) && (
        <div className={cn('h-full w-full flex-col min-h-0', isReviewActive ? 'flex' : 'hidden')}>
          <ReviewTab onClose={handleClose} />
        </div>
      )}
      {isProjectSpace && (visitedTabs.includes('chat') || isChatActive) && (
        <div className={cn('h-full w-full flex-col min-h-0', isChatActive ? 'flex' : 'hidden')}>
          <ChatTab embedded projectId={currentSpaceId} />
        </div>
      )}
      {(visitedTabs.includes('ai') || isAiActive) && (
        <div className={cn('h-full w-full flex-col min-h-0', isAiActive ? 'flex' : 'hidden')}>
          <AiTab />
        </div>
      )}
    </>
  );

  return (
    <div
      className="flex h-full flex-col min-w-0 overflow-hidden select-none"
      role="region"
      aria-label="Primary Sidebar"
    >
      {/* Mobile compact viewlet pills (< 768px, where vertical ActivityBar is hidden) */}
      <div className="flex md:hidden items-center justify-between gap-1 px-2 py-1.5 border-b border-border bg-panel shrink-0">
        <div
          role="tablist"
          aria-label="Sidebar panels"
          className="flex items-center gap-0.5 bg-muted/60 p-0.5 rounded-md min-w-0 flex-1"
        >
          {visibleActivities.map((item) => {
            const isActive = activeSidebarTab === item.id;
            const isAiTab = item.id === 'ai';
            return (
              <Button variant="ghost"
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveSidebarTab(item.id)}
                className={cn(
                  'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-1.5', 'flex-1 h-7 px-1.5 rounded-sm text-11 font-medium truncate cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring duration-0',
                  isActive
                    ? 'bg-background text-foreground font-semibold border border-border/60'
                    : isAiTab
                      ? 'text-ai hover:bg-background/50'
                      : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.shortLabel}
              </Button>
            );
          })}
        </div>

        <Button variant="ghost"
          type="button"
          onClick={() => {
            handleClose();
            toggleSettingsPanel();
          }}
          aria-label="Page settings"
          className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <Settings className="size-3.5 shrink-0" />
        </Button>

        <Button variant="ghost"
          type="button"
          onClick={handleClose}
          aria-label="Close sidebar"
          className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <X className="size-3.5 shrink-0" />
        </Button>
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {renderContent()}
      </div>
    </div>
  );
}

export default PrimarySidebar;
