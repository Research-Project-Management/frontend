'use client';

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
  onOpenItemDetail?: (item: Item) => void;
}

export function CalendarExistingItemsDialog({
  open,
  existingSearch,
  onExistingSearchChange,
  selectedExistingItemIds,
  filteredExistingItemCandidates,
  columns,
  onClose,
  onToggleItem,
  onSubmit,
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
                      className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left cursor-pointer data-[selected=true]:bg-transparent hover:bg-muted data-[selected=true]:hover:bg-muted"
                    >
                      <Checkbox
                        checked={checked}
                        aria-label={`Select ${item.title}`}
                        className="size-4 shrink-0 rounded-sm border-border bg-background data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground pointer-events-none"
                      />
                      <div className="w-20 shrink-0 truncate text-12 text-muted-foreground">
                        {col?.title}
                      </div>
                      <span className="min-w-0 flex-1 truncate text-13 font-normal text-foreground">
                        {item.title}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>

        <div className="flex items-center justify-end bg-background px-4 py-3">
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
              Add{selectedExistingItemIds.length > 0 ? ` (${selectedExistingItemIds.length})` : ''}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
