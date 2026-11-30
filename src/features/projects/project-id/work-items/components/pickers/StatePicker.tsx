'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/shared/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/lib/utils';
import { resolveColumnId } from '@/features/projects/project-id/work-items/utils/item';
import type {
  Column,
  StatePickerProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import {
  StatusIcon,
  BacklogStatusIcon as BacklogStateIcon,
  TodoStatusIcon as TodoStateIcon,
  InProgressStatusIcon as InProgressStateIcon,
  DoneStatusIcon as DoneStateIcon,
  CancelledStatusIcon as CancelledStateIcon,
} from '@/shared/components/icons';

export {
  StatusIcon,
  BacklogStateIcon,
  TodoStateIcon,
  InProgressStateIcon,
  DoneStateIcon,
  CancelledStateIcon,
};

export type { StatePickerProps };

export function StateItemIcon({
  col,
  className,
}: {
  col?: Partial<Column> | null;
  className?: string;
}) {
  if (!col) return null;
  return (
    <StatusIcon
      id={col.id}
      title={col.title || col.name}
      group={col.group}
      color={col.color || col.accentColor}
      className={cn('size-3.5 shrink-0', className)}
    />
  );
}

export const StatePicker: React.FC<StatePickerProps> = ({
  open,
  onOpenChange,
  columnId: propColumnId,
  setColumnId: propSetColumnId,
  currentStateId,
  onSelectState,
  columns = [],
  actionBtnClass,
  isReadOnly = false,
  children,
}) => {
  const columnId = (propColumnId !== undefined ? propColumnId : currentStateId) || '';
  const setColumnId = propSetColumnId || onSelectState || (() => {});
  const activeCol = columns.find(
    (c) =>
      resolveColumnId(c) === columnId ||
      c.id === columnId ||
      c.group === columnId ||
      (c.name && c.name.toLowerCase() === columnId?.toLowerCase()) ||
      (c.title && c.title.toLowerCase() === columnId?.toLowerCase())
  );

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
            <StateItemIcon col={activeCol} />
            <span>{activeCol?.title || activeCol?.name || columnId || 'Backlog'}</span>
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={4}
        collisionPadding={12}
        className="w-48 p-0 rounded-md border border-border bg-popover shadow-overlay z-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <Command className="[&_[data-slot=command-input-wrapper]]:h-8 [&_[data-slot=command-input-wrapper]]:px-2.5 [&_[cmdk-input]]:h-8 [&_[cmdk-input]]:text-12">
          <CommandInput placeholder="Search states..." aria-label="Search states" />
          <CommandList className="max-h-56">
            <CommandEmpty className="py-3 text-12">No states found</CommandEmpty>
            <CommandGroup className="p-1">
              {columns.map((col) => {
                const cId = resolveColumnId(col);
                const label = col.title || col.name || cId;
                const isCurrent = columnId === cId;
                return (
                  <CommandItem
                    key={cId}
                    value={`${label} ${cId}`}
                    onSelect={() => {
                      setColumnId(cId);
                      onOpenChange(false);
                    }}
                    className={cn(
                      'flex items-center justify-between px-2 py-1.5 text-12 font-normal',
                      isCurrent && 'bg-muted font-medium'
                    )}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <StateItemIcon col={col} />
                      <span className="truncate text-foreground">{label}</span>
                    </div>
                    {isCurrent && <Check className="size-3.5 shrink-0 text-foreground" />}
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
