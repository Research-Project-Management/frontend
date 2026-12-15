'use client';

import React from 'react';
import { Check, Signal } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
} from '@/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import type {
  Priority,
  PriorityPickerProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import { PRIORITY_CONFIG } from '@/features/projects/project-id/work-items/types/item.types';
import {
  UrgentPriorityBoxIcon,
  HighPriorityBoxIcon,
  MediumPriorityBoxIcon,
  LowPriorityBoxIcon,
  NonePriorityBoxIcon,
  NonePriorityTriggerIcon,
} from '@/shared/components/icons';

export {
  PRIORITY_CONFIG,
  UrgentPriorityBoxIcon,
  HighPriorityBoxIcon,
  MediumPriorityBoxIcon,
  LowPriorityBoxIcon,
  NonePriorityBoxIcon,
  NonePriorityTriggerIcon,
};

export type { PriorityPickerProps };

const PRIORITY_OPTIONS: { id: Priority; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'urgent', label: 'Urgent', icon: UrgentPriorityBoxIcon },
  { id: 'high', label: 'High', icon: HighPriorityBoxIcon },
  { id: 'medium', label: 'Medium', icon: MediumPriorityBoxIcon },
  { id: 'low', label: 'Low', icon: LowPriorityBoxIcon },
  { id: 'none', label: 'None', icon: NonePriorityBoxIcon },
];

const PRIORITY_ICON_MAP: Record<Priority, React.FC<{ className?: string }>> = {
  urgent: UrgentPriorityBoxIcon,
  high: HighPriorityBoxIcon,
  medium: MediumPriorityBoxIcon,
  low: LowPriorityBoxIcon,
  none: NonePriorityBoxIcon,
};

export function PriorityIcon({
  priority = 'none',
  className,
}: {
  priority?: Priority;
  className?: string;
}) {
  const Icon = PRIORITY_ICON_MAP[priority] ?? NonePriorityBoxIcon;
  return <Icon className={className} />;
}

export const PriorityPicker: React.FC<PriorityPickerProps> = ({
  open,
  onOpenChange,
  priority,
  setPriority: propSetPriority,
  onSelectPriority,
  actionBtnClass,
  isReadOnly = false,
  defaultLabel,
  children,
}) => {
  const setPriority = propSetPriority || onSelectPriority || (() => {});
  const currentKey = priority || 'none';
  const currentOption = PRIORITY_OPTIONS.find((o) => o.id === currentKey) || PRIORITY_OPTIONS[4];
  const isPlaceholder = currentKey === 'none' && Boolean(defaultLabel);
  const OptionIcon = currentKey === 'none' ? NonePriorityTriggerIcon : currentOption.icon;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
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
              actionBtnClass
            )}
          >
            {isPlaceholder ? (
              <Signal className="size-3.5 shrink-0 text-foreground" />
            ) : (
              <OptionIcon />
            )}
            <span>
              {priority && priority !== 'none' ? currentOption.label : defaultLabel || 'None'}
            </span>
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={4}
        collisionPadding={12}
        className="w-40 p-0 rounded-md border border-border bg-popover shadow-overlay z-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command>
          <CommandList>
            <CommandGroup className="p-1">
              {PRIORITY_OPTIONS.map((opt) => {
                const isSelected = currentKey === opt.id;
                const IconComponent = opt.icon;
                return (
                  <CommandItem
                    key={opt.id}
                    value={opt.label}
                    onSelect={() => {
                      setPriority(opt.id);
                    }}
                    className={cn(
                      'flex items-center justify-between px-2 py-1.5 text-12 font-normal',
                      isSelected && 'bg-muted font-medium'
                    )}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <IconComponent />
                      <span className="truncate text-foreground">{opt.label}</span>
                    </div>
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
};
