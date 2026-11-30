'use client';

import React, { useMemo } from 'react';
import { Check, X } from 'lucide-react';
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
import { ParentBranchIcon } from '@/shared/components/icons';
import { cn } from '@/shared/lib/utils';
import type { ParentPickerProps } from '@/features/projects/project-id/work-items/types/item.types';

export type { ParentPickerProps };

export function ParentHierarchyIcon({ className }: { className?: string }) {
  return <ParentBranchIcon className={cn('size-3.5 shrink-0 text-foreground', className)} />;
}

export const ParentPicker: React.FC<ParentPickerProps> = ({
  open,
  onOpenChange,
  parentId: propParentId,
  setParentId: propSetParentId,
  currentParentId,
  currentItemId,
  onSelectParent,
  items: propItems,
  availableItems,
  actionBtnClass,
  isReadOnly = false,
  children,
}) => {
  const parentId = propParentId !== undefined ? propParentId : currentParentId;
  const setParentId = propSetParentId || onSelectParent || (() => {});
  const items = useMemo(() => propItems || availableItems || [], [propItems, availableItems]);

  // Exclude currentItemId and any transitive descendants to prevent hierarchy cycles
  const eligibleItems = useMemo(() => {
    if (!currentItemId) return items;
    const forbiddenIds = new Set<string>([currentItemId]);
    let added = true;
    while (added) {
      added = false;
      for (const it of items) {
        if (!it || forbiddenIds.has(it.id)) continue;
        const pId = it.parentWorkItemId || it.parentItemId || it.parentId;
        if (pId && forbiddenIds.has(pId)) {
          forbiddenIds.add(it.id);
          added = true;
        }
      }
      for (const it of items) {
        if (!it || !forbiddenIds.has(it.id)) continue;
        const subs = it.childWorkItems || it.subItems || [];
        for (const s of subs) {
          if (s?.id && !forbiddenIds.has(s.id)) {
            forbiddenIds.add(s.id);
            added = true;
          }
        }
      }
    }
    return items.filter((it) => it && !forbiddenIds.has(it.id));
  }, [items, currentItemId]);

  const selectedParent = useMemo(() => {
    if (!parentId) return null;
    return items.find((item) => item.id === parentId) || null;
  }, [parentId, items]);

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
              actionBtnClass,
              open && 'bg-muted border-border',
              selectedParent && 'font-medium'
            )}
          >
            <ParentHierarchyIcon />
            <span className="truncate max-w-[120px]">
              {selectedParent ? selectedParent.identifier || selectedParent.title : 'Add parent'}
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
          <CommandInput placeholder="Search work items..." aria-label="Search work items" />
          <CommandList className="max-h-56">
            <CommandEmpty className="py-3 text-12">No work items found</CommandEmpty>
            {parentId && (
              <>
                <CommandGroup className="p-1">
                  <CommandItem
                    value="__remove_parent__"
                    onSelect={() => {
                      setParentId(null);
                      onOpenChange(false);
                    }}
                    className="px-2 py-1.5 text-12 font-normal text-muted-foreground"
                  >
                    <X className="size-3.5 shrink-0" />
                    <span>Remove parent</span>
                  </CommandItem>
                </CommandGroup>
                <CommandSeparator />
              </>
            )}
            <CommandGroup className="p-1">
              {eligibleItems.map((item) => {
                const isSelected = parentId === item.id;
                return (
                  <CommandItem
                    key={item.id}
                    value={`${item.identifier || ''} ${item.title} ${item.id}`}
                    onSelect={() => {
                      setParentId(isSelected ? null : item.id);
                      onOpenChange(false);
                    }}
                    className={cn(
                      'flex items-center justify-between px-2 py-1.5 text-12 font-normal gap-2',
                      isSelected && 'bg-muted font-medium'
                    )}
                  >
                    <div className="flex items-center gap-1.5 truncate min-w-0">
                      {item.identifier && (
                        <span className="text-11 font-mono text-muted-foreground shrink-0 tabular-nums">
                          {item.identifier}
                        </span>
                      )}
                      <span className="truncate text-foreground">{item.title}</span>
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
