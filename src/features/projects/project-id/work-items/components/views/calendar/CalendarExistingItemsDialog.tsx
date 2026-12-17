'use client';

import { ChevronRight, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/shared/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { cn } from '@/shared/lib/utils';
import type { Column, Item } from '@/features/projects/project-id/work-items/types/item.types';

export interface CalendarExistingItemsDialogProps {
  open: boolean;
  existingSearch: string;
  onExistingSearchChange: (value: string) => void;
  selectedExistingItemIds: string[];
  existingItemCandidates: Item[];
  filteredExistingItemCandidates: Item[];
  columns: Column[];
  onClose: () => void;
  onToggleItem: (itemId: string) => void;
  onSubmit: () => void;
  onOpenItemDetail: (item: Item) => void;
}

export function CalendarExistingItemsDialog({
  open,
  existingSearch,
  onExistingSearchChange,
  selectedExistingItemIds,
  existingItemCandidates,
  filteredExistingItemCandidates,
  columns,
  onClose,
  onToggleItem,
  onSubmit,
  onOpenItemDetail,
}: CalendarExistingItemsDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        className="w-145 max-w-[90vw] overflow-hidden rounded-md border border-border p-0 shadow-raised-200"
        showCloseButton={false}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Add existing items to date</DialogTitle>
          <DialogDescription>
            Search and select existing work items to schedule on this date.
          </DialogDescription>
        </DialogHeader>
        <Command shouldFilter={false} className="rounded-none bg-popover text-popover-foreground">
          <CommandInput
            value={existingSearch}
            onValueChange={onExistingSearchChange}
            placeholder="Type to search work items..."
            autoFocus
            className="h-10 text-13"
          />

          {selectedExistingItemIds.length > 0 && (
            <div className="flex min-h-9 flex-wrap items-center gap-1.5 px-3 py-2 border-b border-border">
              {selectedExistingItemIds.map((itemId) => {
                const selectedItem = existingItemCandidates.find((item) => item.id === itemId);
                if (!selectedItem) return null;
                return (
                  <Button
                    key={itemId}
                    type="button"
                    onClick={() => onToggleItem(itemId)}
                    variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent justify-start group inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
                    title={selectedItem.title || 'Untitled'}
                  >
                    <span className="max-w-45 truncate">
                      {selectedItem.title || 'Untitled'}
                    </span>
                    <X className="size-3 text-foreground shrink-0" />
                  </Button>
                );
              })}
            </div>
          )}

          <CommandList className="max-h-80 p-1">
            {filteredExistingItemCandidates.length === 0 ? (
              <CommandEmpty className="py-10 text-center text-xs text-muted-foreground">
                No work items found
              </CommandEmpty>
            ) : (
              <CommandGroup>
                {filteredExistingItemCandidates.map((item) => {
                  const checked = selectedExistingItemIds.includes(item.id);
                  const col = columns.find((c) => c.id === item.columnId);

                  return (
                    <CommandItem
                      key={item.id}
                      value={item.id}
                      onSelect={() => onToggleItem(item.id)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left cursor-pointer',
                        checked && 'bg-primary/10 ring-1 ring-inset ring-primary/30',
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        aria-label={`Select ${item.title}`}
                        className="size-4 shrink-0 rounded-sm border-border bg-background data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground pointer-events-none"
                      />
                      <div className="flex flex-1 items-center gap-2.5 min-w-0">
                        {col && (
                          <span className="shrink-0 text-xs font-medium text-foreground bg-muted px-1.5 py-0.5 rounded-md truncate max-w-[80px]">
                            {col.title}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 truncate text-13 font-medium text-foreground">
                          {item.title}
                        </span>
                      </div>
                      <Button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenItemDetail(item);
                        }}
                        variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent inline-flex size-6 shrink-0 items-center justify-center rounded-md text-foreground transition-colors hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring relative before:absolute before:-inset-1 md:before:hidden cursor-pointer"
                        aria-label="Open item detail"
                      >
                        <ChevronRight className="size-3.5 shrink-0" />
                      </Button>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>

        <div className="mt-1 flex items-center justify-end border-t border-border bg-background px-5 py-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              className="h-8 px-3 text-12 text-foreground hover:bg-muted rounded-md focus-visible:ring-1 focus-visible:ring-ring"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={onSubmit}
              disabled={selectedExistingItemIds.length === 0}
              className="h-8 min-w-17.5 bg-primary px-3 text-12 font-medium text-primary-foreground shadow-none hover:bg-primary-hover disabled:opacity-30 rounded-md focus-visible:ring-1 focus-visible:ring-ring"
            >
              Add
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
