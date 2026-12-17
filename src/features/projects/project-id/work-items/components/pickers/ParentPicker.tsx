'use client';

import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { ParentBranchIcon } from '@/shared/components/icons';
import { cn } from '@/shared/lib/utils';
import type {
  Item,
  ParentPickerProps,
} from '@/features/projects/project-id/work-items/types/item.types';
import { Input } from '@/shared/components/ui/input';

export type { ParentPickerProps };

export function ParentHierarchyIcon({ className }: { className?: string }) {
  return <ParentBranchIcon className={cn('size-3.5 shrink-0 text-foreground', className)} />;
}

interface ParentPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eligibleItems: Item[];
  parentId?: string | null;
  setParentId: (parentId: string | null) => void;
}

function ParentPickerDialog({
  open,
  onOpenChange,
  eligibleItems,
  parentId,
  setParentId,
}: ParentPickerDialogProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [draftParentId, setDraftParentId] = useState<string | null>(parentId ?? null);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return eligibleItems;
    return eligibleItems.filter((item) => {
      const idText = item.identifier?.toLowerCase() ?? '';
      return item.title.toLowerCase().includes(q) || idText.includes(q);
    });
  }, [eligibleItems, searchQuery]);

  const showClear = Boolean(parentId || draftParentId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onKeyDown={(e) => e.stopPropagation()}
        className="sm:max-w-[520px] max-h-[85dvh] p-0 gap-0 flex flex-col overflow-hidden bg-background border border-border shadow-raised-200 rounded-md"
      >
        <DialogTitle className="sr-only">Select parent work item</DialogTitle>
        <DialogDescription className="sr-only">
          Search and select a parent work item.
        </DialogDescription>

        <div className="h-11 px-3.5 flex items-center gap-2.5 shrink-0">
          <Search className="size-4 text-muted-foreground shrink-0" strokeWidth={1.5} />
          <Input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type to search work items..."
            aria-label="Search work items"
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 h-full bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none border-none"
          />
          <Button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
          >
            <X className="size-4 shrink-0" strokeWidth={1.5} />
          </Button>
        </div>

        <div
          role="listbox"
          aria-label="Work items"
          className="flex-1 min-h-0 max-h-72 overflow-y-auto px-2 py-1.5 space-y-0.5"
        >
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-12 text-muted-foreground">
              {eligibleItems.length === 0 ? 'No work items found' : 'No matching work items found'}
            </div>
          ) : (
            filteredItems.map((item) => {
              const isSelected = draftParentId === item.id;
              return (
                <div
                  key={item.id}
                  role="option"
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={() => setDraftParentId((prev) => (prev === item.id ? null : item.id))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDraftParentId((prev) => (prev === item.id ? null : item.id));
                    }
                  }}
                  className="w-full h-8 px-2.5 rounded-md text-13 flex items-center justify-start gap-2.5 text-left hover:bg-muted text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none"
                >
                  <Checkbox
                    checked={isSelected}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="size-3.5 border-border data-[state=checked]:border-primary pointer-events-none shrink-0"
                  />
                  <div className="flex flex-1 items-center gap-2 truncate min-w-0">
                    {item.identifier && (
                      <span className="text-11 font-mono text-muted-foreground shrink-0 tabular-nums">
                        {item.identifier}
                      </span>
                    )}
                    <span className="truncate text-foreground">{item.title}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
          {showClear ? (
            <Button
              type="button"
              onClick={() => {
                setParentId(null);
                onOpenChange(false);
              }}
              variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start inline-flex items-center gap-1.5 text-12 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3.5 shrink-0" />
              <span>Remove parent</span>
            </Button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-13 font-medium rounded-md cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                setParentId(draftParentId);
                onOpenChange(false);
              }}
              className="h-8 px-3 text-13 font-medium rounded-md shadow-none cursor-pointer"
            >
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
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
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = open !== undefined ? open : internalOpen;
  const setIsOpen = onOpenChange !== undefined ? onOpenChange : setInternalOpen;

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
    <>
      {children ? (
        <span
          className="inline-flex"
          onClick={() => {
            if (!isReadOnly) setIsOpen(true);
          }}
        >
          {children}
        </span>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isReadOnly}
          onClick={() => setIsOpen(true)}
          className={cn(
            'h-7 px-2.5 text-12 font-normal rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 cursor-pointer transition-colors shadow-none shrink-0 relative before:absolute before:-inset-1 md:before:hidden focus-visible:ring-1 focus-visible:ring-ring',
            actionBtnClass,
            isOpen && 'bg-muted border-border',
            selectedParent && 'font-medium',
          )}
        >
          <ParentHierarchyIcon />
          <span className="truncate max-w-[120px]">
            {selectedParent ? selectedParent.identifier || selectedParent.title : 'Parent'}
          </span>
        </Button>
      )}

      {isOpen && (
        <ParentPickerDialog
          open={isOpen}
          onOpenChange={setIsOpen}
          eligibleItems={eligibleItems}
          parentId={parentId}
          setParentId={setParentId}
        />
      )}
    </>
  );
};
