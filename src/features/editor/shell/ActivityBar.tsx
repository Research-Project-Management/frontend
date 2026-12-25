/**
 * ActivityBar.tsx
 *
 * Canonical Activity Bar (Block 7: UI Shell Layer).
 * Location: `features/editor/core/shell/ActivityBar.tsx`
 *
 * Provides the narrow vertical icon strip (48px) on the far left:
 * - Controls Primary Sidebar viewlets: Files, Search, Citations, Review, Chat, AI.
 * - Bottom action: Project Settings.
 * - AI Assistant is hosted directly in the Left Primary Sidebar.
 */

'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { ErrorBoundary } from '@/shared/components/ui/error-boundary';

const StickyDock = dynamic(() => import('@/features/shell/components/StickyDock'), {
  ssr: false,
});
import {
  FileText,
  Search,
  MessageSquare,
  MessageSquareText,
  Sparkles,
  Settings,
} from 'lucide-react';
import { useChatBadgeCounts } from '@/features/chat/hooks/use-chat-queries';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useWorkspaceStore, type ActivityBarTab } from '../core/store/workspace.store';
import { usePageStore } from '@/features/editor/core';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useSettingsStore } from '../core/store/settings.store';
import { Button } from '@/shared/components/ui/button';

export interface ActivityItem {
  id: ActivityBarTab;
  label: string;
  shortLabel: string;
  tooltip: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const PRIMARY_ACTIVITIES: ActivityItem[] = [
  { id: 'files', label: 'File Tree', shortLabel: 'Files', tooltip: 'Files', icon: FileText },
  { id: 'search', label: 'Search in files', shortLabel: 'Search', tooltip: 'Search', icon: Search },
  { id: 'review', label: 'Review & Comments', shortLabel: 'Review', tooltip: 'Review', icon: MessageSquareText },
  { id: 'chat', label: 'Chat', shortLabel: 'Chat', tooltip: 'Chat', icon: MessageSquare },
  { id: 'ai', label: 'AI Assistant', shortLabel: 'AI', tooltip: 'AI Assistant', icon: Sparkles },
];

export function ActivityBar() {
  const sidebarLeftOpen = useWorkspaceStore((s) => s.sidebarLeftOpen);
  const activeSidebarTab = useWorkspaceStore((s) => s.activeSidebarTab);
  const selectActivityTab = useWorkspaceStore((s) => s.selectActivityTab);

  const toggleSettingsPanel = useSettingsStore((s) => s.toggleSettingsPanel);
  const settingsPanelOpen = useSettingsStore((s) => s.settingsPanelOpen);
  const aiAssistEnabled = useSettingsStore((s) => s.aiAssistEnabled);
  const { user } = useAuth();
  const currentSpaceId = usePageStore(
    (s) => s.spaceId ?? s.projectId ?? s.currentPage?.spaceId ?? s.currentPage?.projectId ?? null,
  );
  const isProjectSpace = Boolean(
    currentSpaceId && currentSpaceId !== 'personal' && currentSpaceId !== user?.id,
  );
  const { totalBadgeCount } = useChatBadgeCounts();
  const visibleActivities = PRIMARY_ACTIVITIES.filter((item) => {
    if (item.id === 'ai' && !aiAssistEnabled) return false;
    if (item.id === 'chat' && !isProjectSpace) return false;
    return true;
  });

  return (
    <aside
      aria-label="Activity Bar"
      className="hidden md:flex h-full w-12 shrink-0 flex-col items-center justify-between border-r border-border bg-background py-2.5 select-none z-30"
    >
      {/* Top Section: Primary Viewlets */}
        <div
          role="tablist"
          aria-orientation="vertical"
          aria-label="Primary Viewlets"
          className="flex flex-col items-center gap-1.5 w-full"
        >
          {visibleActivities.map((item) => {
            const isActive = sidebarLeftOpen && activeSidebarTab === item.id;
            const Icon = item.icon;

            const handleClick = () => {
              selectActivityTab(item.id);
            };

            return (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>
                  <Button variant="ghost"
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={item.label}
                    onClick={handleClick}
                    className={cn(
                      'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0', 'group relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden flex size-9 items-center justify-center rounded-md duration-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      isActive
                        ? 'bg-muted text-foreground font-medium'
                        : 'text-foreground hover:bg-muted font-normal'
                    )}
                  >
                    <Icon
                      className="size-4.5 shrink-0 text-foreground"
                      strokeWidth={1.8}
                    />
                    {item.id === 'chat' && totalBadgeCount > 0 && (
                      <span className="absolute top-1 right-1 flex h-3.5 min-w-3.5 px-0.5 items-center justify-center rounded-full bg-primary text-primary-foreground font-mono text-9 font-semibold leading-none pointer-events-none">
                        {totalBadgeCount > 99 ? '99+' : totalBadgeCount}
                      </span>
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6} className="text-xs">
                  {item.tooltip}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>

        {/* Bottom Section: Sticky Notes & Global Settings */}
        <div className="flex flex-col items-center gap-1.5 w-full mt-auto">
          <ErrorBoundary fallback={null} featureName="Quick Tools Hub">
            <StickyDock mode="inline-sidebar" hideAi hideChat />
          </ErrorBoundary>

          <div className="w-5 h-px bg-border my-0.5" aria-hidden="true" />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost"
                type="button"
                aria-label="Page settings"
                onClick={toggleSettingsPanel}
                className={cn('px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal', 'relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden flex size-9 items-center justify-center rounded-md duration-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  settingsPanelOpen
                    ? 'bg-muted text-foreground font-medium'
                    : 'text-foreground hover:bg-muted font-normal'
                )}
              >
                <Settings className="size-4.5 shrink-0 text-foreground" strokeWidth={1.8} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={6} className="text-xs">
              Settings
            </TooltipContent>
          </Tooltip>
        </div>
    </aside>
  );
}

export default ActivityBar;
