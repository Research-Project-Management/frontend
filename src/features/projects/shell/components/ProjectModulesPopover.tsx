'use client';

import React, { useRef, useState } from 'react';
import {
  Diamond,
  MessageSquare,
  SquareChartGantt,
  SlidersHorizontal,
  SquareCheckBig,
  ShieldCheck,
  Archive,
  Trash2,
} from 'lucide-react';
import { WorkItemsIcon } from '@/shared/components/icons';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { Switch } from '@/shared/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { useProjectModules } from '../hooks/use-project-modules';
import { Button } from "@/shared/components/ui/button";

type ModuleOption = {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  locked?: boolean;
};

const MODULE_OPTIONS: ModuleOption[] = [
  {
    id: 'work-items',
    label: 'Work items',
    icon: WorkItemsIcon,
    locked: true,
  },
  {
    id: 'milestones',
    label: 'Milestones',
    icon: Diamond,
  },
  {
    id: 'chat',
    label: 'Chat',
    icon: MessageSquare,
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: SquareChartGantt,
  },
  {
    id: 'review',
    label: 'Review',
    icon: SquareCheckBig,
  },
  {
    id: 'closeout',
    label: 'Closeout',
    icon: ShieldCheck,
  },
  {
    id: 'archives',
    label: 'Archives',
    icon: Archive,
  },
  {
    id: 'trash',
    label: 'Trash',
    icon: Trash2,
  },
];

export function ProjectModulesPopover({ projectId }: { projectId: string }) {
  const { active, toggle, isSaving } = useProjectModules(projectId);
  const [open, setOpen] = useState(false);
  const [panelRect, setPanelRect] = useState<{ left: number; top: number; height: number }>({
    left: 300,
    top: 88,
    height: 600,
  });
  const triggerRef = useRef<HTMLButtonElement>(null);

  const handleToggle = () => {
    if (!open && triggerRef.current) {
      const aside = triggerRef.current.closest('aside');
      const rect = aside?.getBoundingClientRect();
      if (rect) {
        setPanelRect({
          left: rect.right,
          top: rect.top + 40,
          height: rect.height - 40,
        });
      }
    }
    setOpen((v) => !v);
  };

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            ref={triggerRef}
            type="button"
            aria-label="Customize modules"
            aria-expanded={open}
            onClick={handleToggle}
            variant="ghost"
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1.5 text-inherit hover:bg-transparent rounded-md p-1.5 text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary shrink-0"
          >
            <SlidersHorizontal className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="start" sideOffset={6} alignOffset={2}>
          Customize modules
        </TooltipContent>
      </Tooltip>

      {open && (
        <div
          style={{
            left: `${panelRect.left}px`,
            top: `${panelRect.top}px`,
            height: `${panelRect.height}px`,
          }}
          className="fixed w-60 border-r border-t-0 border-b-0 border-border bg-background shadow-sm z-50 p-2 flex flex-col gap-1 overflow-y-auto"
        >
          {MODULE_OPTIONS.map((mod) => {
            const checked = mod.locked ? true : active.includes(mod.id);
            const Icon = mod.icon;
            return (
              <div
                key={mod.id}
                className="flex items-center justify-between gap-3 rounded-md px-2.5 py-2 text-13 text-foreground hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{mod.label}</span>
                </div>
                <Switch
                  size="sm"
                  checked={checked}
                  disabled={mod.locked || isSaving}
                  onCheckedChange={() => {
                    if (!mod.locked) {
                      toggle(mod.id);
                    }
                  }}
                  aria-label={`Toggle ${mod.label}`}
                />
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
