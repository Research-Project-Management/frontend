'use client';

import React from 'react';
import {
  Flag,
  MessageSquare,
  SlidersHorizontal,
  ShieldCheck,
  ClipboardCheck,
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
    icon: Flag,
  },
  {
    id: 'chat',
    label: 'Chat',
    icon: MessageSquare,
  },
  {
    id: 'review',
    label: 'Review',
    icon: ShieldCheck,
  },
  {
    id: 'closeout',
    label: 'Closeout',
    icon: ClipboardCheck,
  },
  {
    id: 'archives',
    label: 'Archived work items',
    icon: Archive,
  },
  {
    id: 'trash',
    label: 'Work item trash',
    icon: Trash2,
  },
];

export function ProjectModulesPopover({ projectId }: { projectId: string }) {
  const { active, toggle, isSaving } = useProjectModules(projectId);

  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              aria-label="Customize modules"
              variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1.5 text-inherit hover:bg-transparent rounded-md p-1.5 text-foreground hover:bg-muted cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-primary shrink-0"
            >
              <SlidersHorizontal className="size-4 shrink-0 text-foreground" strokeWidth={1.5} />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="start" sideOffset={6} alignOffset={2}>
          Customize modules
        </TooltipContent>
      </Tooltip>
      <PopoverContent align="end" sideOffset={6} className="w-64 p-1.5">
        <div className="px-2 py-1.5 text-12 font-medium text-muted-foreground">
          Project modules
        </div>
        <div className="flex flex-col gap-0.5">
          {MODULE_OPTIONS.map((mod) => {
            const checked = mod.locked ? true : active.includes(mod.id);
            const Icon = mod.icon;
            return (
              <div
                key={mod.id}
                className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-13 text-foreground hover:bg-muted/50 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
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
      </PopoverContent>
    </Popover>
  );
}
