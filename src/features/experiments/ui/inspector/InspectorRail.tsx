'use client';

import React from 'react';
import {
  Activity,
  BarChart3,
  Database,
  Info,
  PanelRight,
  Sliders,
  StickyNote,
  Tag,
  Terminal,
  type LucideIcon,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import type { InspectorSectionId } from '../../types/common.types';

import { Button } from '@/shared/components/ui/button';
interface RailItem {
  id: InspectorSectionId;
  label: string;
  icon: LucideIcon;
}

interface InspectorRailProps {
  activeSection: InspectorSectionId;
  onSelectSection: (section: InspectorSectionId) => void;
  isInspectorOpen: boolean;
  onToggleInspector: () => void;
  mode?: 'run' | 'group' | 'empty';
  hideToggle?: boolean;
}

export function InspectorRail({
  activeSection,
  onSelectSection,
  isInspectorOpen,
  onToggleInspector,
  mode = 'run',
  hideToggle = false,
}: InspectorRailProps) {
  const items: RailItem[] =
    mode === 'run'
      ? [
          { id: 'overview', label: 'Overview', icon: Info },
          { id: 'metrics', label: 'Metrics', icon: Activity },
          { id: 'params', label: 'Hyperparameters', icon: Sliders },
          { id: 'logs', label: 'Console Logs', icon: Terminal },
          { id: 'diagnostics', label: 'Diagnostics', icon: BarChart3 },
          { id: 'artifacts', label: 'Artifacts', icon: Database },
          { id: 'notes', label: 'Notes', icon: StickyNote },
          { id: 'tags', label: 'Tags', icon: Tag },
        ]
      : mode === 'group'
        ? [
            { id: 'overview', label: 'Overview', icon: Info },
            { id: 'notes', label: 'Hypothesis & Conclusion', icon: StickyNote },
          ]
        : [];

  return (
    <aside
      aria-label="Run inspector rail"
      className="w-10 shrink-0 h-full min-h-full self-stretch border-l border-border bg-background flex flex-col items-center select-none z-20"
    >
      {!hideToggle && (
        <div className="h-11 w-full flex items-center justify-center shrink-0 border-b border-border">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-md"
                type="button"
                onClick={onToggleInspector}
                aria-label={isInspectorOpen ? 'Collapse inspector' : 'Expand inspector'}
                aria-expanded={isInspectorOpen}
                className="size-8 flex items-center justify-center rounded-md outline-none focus-visible:ring-1 focus-visible:ring-ring transition-colors text-foreground hover:bg-muted cursor-pointer relative before:absolute before:-inset-1.5 md:before:hidden"
              >
                <PanelRight className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="left" sideOffset={6}>
              {isInspectorOpen ? 'Collapse inspector' : 'Expand inspector'}
            </TooltipContent>
          </Tooltip>
        </div>
      )}

      <div className={cn('flex flex-col items-center gap-1.5 w-full px-1', hideToggle ? 'pt-1.5' : 'pt-2')}>
        {items.map((tab) => {
          const Icon = tab.icon;
          const isActive = isInspectorOpen && activeSection === tab.id;
          return (
            <Tooltip key={tab.id}>
              <TooltipTrigger asChild>
                <Button variant="ghost"
                  type="button"
                  onClick={() => {
                    if (!isInspectorOpen) onToggleInspector();
                    onSelectSection(tab.id);
                  }}
                  aria-label={tab.label}
                  aria-current={isActive ? 'true' : undefined}
                  className={cn(
                    'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0', 'relative size-8 flex items-center justify-center rounded-md outline-none focus-visible:ring-1 focus-visible:ring-primary transition-colors cursor-pointer before:absolute before:-inset-1.5 md:before:hidden',
                    isActive
                      ? 'bg-muted text-foreground font-semibold'
                      : 'text-foreground hover:bg-muted font-normal',
                  )}
                >
                  <Icon className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left" sideOffset={6} className="text-11">
                <span className="font-medium">{tab.label}</span>
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>

      <div className="flex-1" />
    </aside>
  );
}
