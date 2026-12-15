'use client';

import React, { useMemo, useState } from 'react';
import { Check, Flag, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { useMilestonesQuery } from '@/features/projects/project-id/milestones/hooks/use-milestones';
import type { Milestone } from '@/features/projects/project-id/milestones/types/milestone.types';

export interface MilestonePickerProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  milestoneId: string | null;
  setMilestoneId: (id: string | null) => void;
  projectId: string;
  actionBtnClass?: string;
  isReadOnly?: boolean;
  defaultLabel?: string;
  children?: React.ReactNode;
}

export function MilestonePicker({
  open,
  onOpenChange,
  milestoneId,
  setMilestoneId,
  projectId,
  actionBtnClass,
  isReadOnly = false,
  defaultLabel = 'Milestone',
  children,
}: MilestonePickerProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = open !== undefined ? open : internalOpen;
  const setIsOpen = onOpenChange !== undefined ? onOpenChange : setInternalOpen;

  const { data } = useMilestonesQuery(projectId);

  const milestones = useMemo<Milestone[]>(() => {
    if (!data) return [];
    if (Array.isArray(data)) return data as Milestone[];
    if (Array.isArray(data.milestones)) return data.milestones;
    return [];
  }, [data]);

  const selectedMilestone = useMemo(
    () => (milestoneId ? milestones.find((m) => m.id === milestoneId) ?? null : null),
    [milestoneId, milestones],
  );

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild disabled={isReadOnly}>
        {children ? (
          children
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              'h-7 px-2.5 text-12 font-normal rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring',
              actionBtnClass,
              isOpen && 'bg-muted border-border',
              selectedMilestone && 'font-medium',
            )}
            title={selectedMilestone ? selectedMilestone.name : defaultLabel}
          >
            <Flag className="size-3.5 shrink-0 text-foreground" />
            <span className="truncate max-w-[140px]">
              {selectedMilestone ? selectedMilestone.name : defaultLabel}
            </span>
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={4}
        collisionPadding={12}
        className="w-64 p-0 rounded-md border border-border bg-popover shadow-overlay z-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command className="[&_[data-slot=command-input-wrapper]]:h-8 [&_[data-slot=command-input-wrapper]]:px-2.5 [&_[cmdk-input]]:h-8 [&_[cmdk-input]]:text-12">
          <CommandInput placeholder="Search milestones..." aria-label="Search milestones" />
          <CommandList className="max-h-56">
            <CommandEmpty className="py-3 text-12">No milestones found</CommandEmpty>
            {milestoneId && (
              <>
                <CommandGroup className="p-1">
                  <CommandItem
                    value="__remove_milestone__"
                    onSelect={() => {
                      setMilestoneId(null);
                      setIsOpen(false);
                    }}
                    className="px-2 py-1.5 text-12 font-normal text-muted-foreground"
                  >
                    <X className="size-3.5 shrink-0" />
                    <span>Remove milestone</span>
                  </CommandItem>
                </CommandGroup>
                <CommandSeparator />
              </>
            )}
            <CommandGroup className="p-1">
              {milestones.map((m) => {
                const isSelected = milestoneId === m.id;
                return (
                  <CommandItem
                    key={m.id}
                    value={`${m.name} ${m.id}`}
                    onSelect={() => {
                      setMilestoneId(isSelected ? null : m.id);
                      setIsOpen(false);
                    }}
                    className={cn(
                      'flex items-center justify-between px-2 py-1.5 text-12 font-normal gap-2',
                      isSelected && 'bg-muted font-medium',
                    )}
                  >
                    <span className="truncate text-foreground">{m.name}</span>
                    {isSelected && <Check className="size-3.5 shrink-0 text-foreground" />}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
