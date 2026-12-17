'use client';

import React, { useMemo } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { Progress } from '@/shared/components/ui/progress';
import { cn } from '@/shared/lib/utils';
import { ItemHelpers } from '@/features/projects/project-id/work-items/utils/item';
import type { Item, SubItem } from '@/features/projects/project-id/work-items/types/item.types';

export interface DetailModalChecklistProps {
  subItems: SubItem[];
  setSubItems: React.Dispatch<React.SetStateAction<SubItem[]>>;
  isAddingSubItem: boolean;
  setIsAddingSubItem: React.Dispatch<React.SetStateAction<boolean>>;
  newSubItemTitle: string;
  setNewSubItemTitle: (value: string) => void;
  subItemInputRef: React.RefObject<HTMLInputElement | null>;
  isContentReadOnly: boolean;
  availableItems: Item[];
  currentProjectId?: string;
  defaultUnstartedColumnId: string;
  defaultCompletedColumnId: string;
  canSelectItem: boolean;
  onSelectTargetItem: (item: Item) => void;
  onAddSubItem: (e: React.FormEvent) => void;
  onUpdateSubItem: (payload: {
    id: string;
    projectId?: string;
    completed: boolean;
    columnId: string;
  }) => void;
  onDeleteSubItem: (payload: { id: string; projectId?: string }) => void;
}

export function DetailModalChecklist({
  subItems,
  setSubItems,
  isAddingSubItem,
  setIsAddingSubItem,
  newSubItemTitle,
  setNewSubItemTitle,
  subItemInputRef,
  isContentReadOnly,
  availableItems,
  currentProjectId,
  defaultUnstartedColumnId,
  defaultCompletedColumnId,
  canSelectItem,
  onSelectTargetItem,
  onAddSubItem,
  onUpdateSubItem,
  onDeleteSubItem,
}: DetailModalChecklistProps) {
  const doneSubItemsCount = useMemo(
    () =>
      subItems.filter((s: SubItem) =>
        Boolean(
          s.completed ||
            s.stateGroup === 'completed' ||
            s.state?.group === 'completed' ||
            s.columnId === 'done',
        ),
      ).length,
    [subItems],
  );

  const progressRollup = useMemo(() => ItemHelpers.calculateProgressRollup(subItems), [subItems]);

  if (subItems.length === 0 && !isAddingSubItem) {
    return null;
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-13 font-medium text-foreground">Checklist</span>
          {subItems.length > 0 && (
            <>
              <span className="text-11 font-mono text-muted-foreground tabular-nums">
                {doneSubItemsCount}/{subItems.length}
              </span>
              <Progress value={progressRollup} className="h-1 w-16 hidden sm:block" />
            </>
          )}
        </div>

        {!isContentReadOnly && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Add checklist item"
            onClick={() => {
              setIsAddingSubItem((prev) => {
                const next = !prev;
                if (next) {
                  requestAnimationFrame(() => subItemInputRef.current?.focus());
                } else {
                  setNewSubItemTitle('');
                }
                return next;
              });
            }}
            className="size-6 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0 shadow-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <Plus className="size-3.5 shrink-0" />
          </Button>
        )}
      </div>

      {subItems.length > 0 && (
        <div className="divide-y divide-border/50">
          {subItems.map((sub: SubItem, sIdx: number) => {
            const isSubDone = Boolean(
              sub.completed ||
                sub.stateGroup === 'completed' ||
                sub.state?.group === 'completed' ||
                sub.columnId === 'done',
            );
            const isSubCancelled = Boolean(
              sub.columnId === 'cancelled' ||
                sub.stateGroup === 'cancelled' ||
                sub.state?.group === 'cancelled',
            );
            const isPersistedSub = Boolean(sub.id && !String(sub.id).startsWith('sub_'));
            const canOpenSub = Boolean(canSelectItem && isPersistedSub);

            const handleOpenSub = () => {
              if (!canOpenSub) return;
              const resolvedTarget =
                availableItems.find((i) => i.id === sub.id) ||
                ({
                  ...sub,
                  id: sub.id,
                  title: sub.title,
                  columnId: sub.columnId || defaultUnstartedColumnId,
                  spaceId: currentProjectId || '',
                } as Item);
              onSelectTargetItem(resolvedTarget);
            };

            return (
              <div
                key={sub.id || sIdx}
                className="flex items-center justify-between gap-2 px-2 h-8 rounded text-xs hover:bg-muted/50 transition-colors group"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Checkbox
                    checked={isSubDone}
                    disabled={isContentReadOnly}
                    onCheckedChange={(checked) => {
                      const nextCompleted = Boolean(checked);
                      const nextColumnId = nextCompleted
                        ? defaultCompletedColumnId
                        : defaultUnstartedColumnId;
                      setSubItems((prev) =>
                        prev.map((s, i) =>
                          i === sIdx ? { ...s, completed: nextCompleted, columnId: nextColumnId } : s,
                        ),
                      );
                      if (isPersistedSub) {
                        onUpdateSubItem({
                          id: sub.id,
                          projectId: currentProjectId,
                          completed: nextCompleted,
                          columnId: nextColumnId,
                        });
                      }
                    }}
                    aria-label={`Mark sub-item ${sub.title || 'untitled'} as ${
                      isSubDone ? 'incomplete' : 'complete'
                    }`}
                    className="size-4 rounded-sm border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary data-[state=checked]:text-primary-foreground cursor-pointer shrink-0"
                  />

                  {sub.identifier && (
                    <span className="font-mono text-11 text-muted-foreground shrink-0 tabular-nums">
                      {sub.identifier}
                    </span>
                  )}

                  {canOpenSub ? (
                    <Button
                      type="button"
                      onClick={handleOpenSub}
                      variant="ghost" className={cn(
                        "h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start", 'text-13 truncate text-left hover:underline decoration-border underline-offset-2 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs',
                        isSubCancelled || isSubDone ? 'text-muted-foreground' : 'text-foreground',
                      )}
                    >
                      {sub.title}
                    </Button>
                  ) : (
                    <span
                      className={cn(
                        'text-13 truncate',
                        isSubCancelled || isSubDone ? 'text-muted-foreground' : 'text-foreground',
                      )}
                    >
                      {sub.title}
                    </span>
                  )}
                </div>

                {!isContentReadOnly && (
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity shrink-0">
                    <Button
                      type="button"
                      onClick={() => {
                        setSubItems((prev) => prev.filter((_, i) => i !== sIdx));
                        if (isPersistedSub) {
                          onDeleteSubItem({ id: sub.id, projectId: currentProjectId });
                        }
                      }}
                      variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative inline-flex size-6 items-center justify-center text-muted-foreground hover:text-destructive cursor-pointer transition-colors rounded-md hover:bg-muted outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
                      aria-label={`Delete sub-item ${sub.title}`}
                    >
                      <X className="size-3.5 shrink-0" />
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!isContentReadOnly && isAddingSubItem && (
        <form onSubmit={onAddSubItem} className="flex items-center gap-1.5">
          <Input
            ref={subItemInputRef}
            id="sub-item-quick-input"
            value={newSubItemTitle}
            onChange={(e) => setNewSubItemTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setNewSubItemTitle('');
                setIsAddingSubItem(false);
              }
            }}
            placeholder="Checklist item title..."
            className="h-8 text-13 bg-background border-border shadow-none px-2.5 placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!newSubItemTitle.trim()}
            className="h-8 text-12 px-3 bg-primary text-primary-foreground hover:bg-primary-hover shadow-none shrink-0"
          >
            Add
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close sub-item input"
            title="Close"
            onClick={() => {
              setNewSubItemTitle('');
              setIsAddingSubItem(false);
            }}
            className="size-8 text-muted-foreground hover:text-foreground hover:bg-muted shadow-none shrink-0"
          >
            <X className="size-3.5 shrink-0" />
          </Button>
        </form>
      )}
    </div>
  );
}
