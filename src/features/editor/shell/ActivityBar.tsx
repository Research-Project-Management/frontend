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
import {
  Files,
  Search,
  MessageSquareText,
  Sparkles,
  Settings,
} from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useWorkspaceStore, type ActivityBarTab } from '../core/store/workspace.store';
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
  { id: 'files', label: 'File Tree', shortLabel: 'Files', tooltip: 'Files', icon: Files },
  { id: 'search', label: 'Search in files', shortLabel: 'Search', tooltip: 'Search', icon: Search },
  { id: 'review', label: 'Review & Comments', shortLabel: 'Review', tooltip: 'Review', icon: MessageSquareText },
  { id: 'ai', label: 'AI Assistant', shortLabel: 'AI', tooltip: 'AI Assistant', icon: Sparkles },
];

export function ActivityBar() {
  const sidebarLeftOpen = useWorkspaceStore((s) => s.sidebarLeftOpen);
  const activeSidebarTab = useWorkspaceStore((s) => s.activeSidebarTab);
  const selectActivityTab = useWorkspaceStore((s) => s.selectActivityTab);

  const toggleSettingsPanel = useSettingsStore((s) => s.toggleSettingsPanel);
  const settingsPanelOpen = useSettingsStore((s) => s.settingsPanelOpen);
  const aiAssistEnabled = useSettingsStore((s) => s.aiAssistEnabled);
  const visibleActivities = aiAssistEnabled
    ? PRIMARY_ACTIVITIES
    : PRIMARY_ACTIVITIES.filter((item) => item.id !== 'ai');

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
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={6} className="text-xs">
                  {item.tooltip}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>

        {/* Bottom Section: Global Settings */}
        <div className="flex flex-col items-center gap-1.5 w-full mt-auto">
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
