'use client';

import React, { useMemo, useState, useRef, useEffect } from 'react';
import { CornerDownRight, Trash2, Plus } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Input } from '@/shared/components/ui/input';
import { StatusIcon } from '@/shared/components/icons';
import { StatePicker } from '@/features/projects/project-id/work-items/components/pickers/StatePicker';
import { resolveColumnId } from '@/features/projects/project-id/work-items/utils/item';
import type { Item, ChildItemRowProps } from '@/features/projects/project-id/work-items/types/item.types';
import { Button } from "@/shared/components/ui/button";

export const ChildItemRow = ({
  childItem,
  parentItem,
  index,
  columns,
  projectStates,
  members = [],
  isReadOnly = false,
  onEditItem,
  onUpdateChildItem,
  onDeleteChildItem,
}: ChildItemRowProps) => {
  const [stateOpen, setStateOpen] = useState(false);
  const child = childItem as typeof childItem & { stateGroup?: string; state?: { group?: string } };
  const isDone = Boolean(
    child.completed ||
      child.stateGroup === 'completed' ||
      child.state?.group === 'completed' ||
      child.columnId === 'done' ||
      child.columnId === 'completed'
  );
  const isCancelled = Boolean(
    child.stateGroup === 'cancelled' ||
      child.state?.group === 'cancelled' ||
      child.columnId === 'cancelled'
  );
  const stateList = projectStates && projectStates.length > 0 ? projectStates : columns;
  const currentCol = stateList.find((c) => resolveColumnId(c) === childItem.columnId);
  const colTitle = currentCol?.title || currentCol?.name || childItem.columnId || 'Todo';
  const colColor = currentCol?.accentColor || currentCol?.color || (isDone ? '#1A7F37' : '#6B7280');

  const defaultUnstartedId = useMemo(() => {
    if (!Array.isArray(stateList) || stateList.length === 0) return 'todo';
    const col =
      stateList.find((c) => c.group === 'unstarted' && c.isDefault) ||
      stateList.find((c) => c.group === 'unstarted') ||
      stateList.find((c) => c.isDefault) ||
      stateList[0];
    return col ? resolveColumnId(col) : 'todo';
  }, [stateList]);

  const defaultCompletedId = useMemo(() => {
    if (!Array.isArray(stateList) || stateList.length === 0) return 'done';
    const col =
      stateList.find((c) => c.group === 'completed') ||
      stateList[stateList.length - 1];
    return col ? resolveColumnId(col) : 'done';
  }, [stateList]);

  const subAssignee = useMemo(() => {
    if (childItem.assignee) return childItem.assignee;
    if (childItem.assigneeId && Array.isArray(members)) {
      const found = members.find(
        (m: { id?: string; userId?: string; user?: { id?: string } }) =>
          (m.userId || m.user?.id || m.id) === childItem.assigneeId
      );
      if (found) {
        return {
          id: childItem.assigneeId,
          name: found.name || found.user?.name || 'Assignee',
          avatar: found.avatar || found.user?.avatar || undefined,
        };
      }
    }
    return null;
  }, [childItem.assignee, childItem.assigneeId, members]);

  const openDetail = () => {
    onEditItem({
      id: childItem.id,
      title: childItem.title,
      identifier: childItem.identifier,
      columnId: childItem.columnId || defaultUnstartedId,
      completed: isDone,
      rank: childItem.rank ?? index,
      assigneeId: childItem.assigneeId ?? null,
      assignee: subAssignee,
      dueDate: childItem.dueDate ?? null,
      parentId: parentItem.id,
      parentWorkItemId: parentItem.id,
      spaceId: parentItem.spaceId,
    } as Item);
  };

  return (
    <div className="group/sub relative h-8 pl-12 sm:pl-14 pr-2 sm:pr-2.5 flex items-center justify-between hover:bg-muted/50 select-none text-12 transition-colors duration-0 border-b border-border">
      {/* Left Tree Branch & Radix Checkbox & Title */}
      <div className="flex items-center gap-2 min-w-0 flex-1 mr-3">
        <CornerDownRight className="size-3 text-muted-foreground shrink-0 -ml-5" />

        <Checkbox
          checked={isDone}
          disabled={isReadOnly}
          onCheckedChange={(checked) => {
            const nextDone = Boolean(checked);
            onUpdateChildItem?.(parentItem, childItem, index, {
              completed: nextDone,
              columnId: nextDone ? defaultCompletedId : defaultUnstartedId,
            });
          }}
          onClick={(e) => e.stopPropagation()}
          aria-label={`Mark sub-item as ${isDone ? 'incomplete' : 'complete'}`}
          className="size-3.5 rounded-sm shrink-0"
        />

        {childItem.identifier && (
          <span className="font-mono text-11 font-medium text-muted-foreground shrink-0 tabular-nums">
            {childItem.identifier}
          </span>
        )}

        <span
          role="button"
          tabIndex={0}
          onClick={openDetail}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openDetail();
            }
          }}
          className={cn(
            'truncate cursor-pointer transition-colors text-12 font-normal outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs',
            isCancelled
              ? 'line-through text-muted-foreground'
              : isDone
                ? 'text-muted-foreground'
                : 'text-foreground'
          )}
          title={childItem.title}
        >
          {childItem.title}
        </span>
      </div>

      {/* Right Properties: Unified StatePicker + Assignee + Delete action */}
      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
        <StatePicker
          open={stateOpen}
          onOpenChange={setStateOpen}
          columnId={childItem.columnId}
          columns={stateList}
          isReadOnly={isReadOnly}
          setColumnId={(cId) => {
            const targetCol = stateList.find((c) => resolveColumnId(c) === cId);
            const completed =
              targetCol?.group === 'completed' || cId === 'done' || cId === 'completed';
            onUpdateChildItem?.(parentItem, childItem, index, { columnId: cId, completed });
          }}
        >
          <Button
            type="button"
            disabled={isReadOnly}
            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent justify-start h-5 px-2 text-11 font-normal rounded-md border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1 shrink-0 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <StatusIcon
              title={colTitle}
              group={currentCol?.group || currentCol?.slug || colTitle}
              color={colColor}
              className="size-2.5 shrink-0"
            />
            <span className="truncate max-w-[65px]">{colTitle}</span>
          </Button>
        </StatePicker>

        {subAssignee && (
          <div
            className="size-4.5 rounded-full overflow-hidden border border-border flex items-center justify-center shrink-0"
            title={subAssignee.name || 'Assignee'}
          >
            <Avatar className="size-full">
              <AvatarImage
                src={subAssignee.avatar || undefined}
                alt={subAssignee.name || 'Assignee'}
              />
              <AvatarFallback className="text-9 font-medium bg-muted text-foreground">
                {(subAssignee.name || 'U').slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          </div>
        )}

        {!isReadOnly && onDeleteChildItem && (
          <Button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteChildItem(parentItem, childItem.id, index);
            }}
            aria-label="Delete sub-item"
            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent relative opacity-0 group-hover/sub:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 size-5 rounded-md flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
          >
            <Trash2 className="size-3 shrink-0" />
          </Button>
        )}
      </div>
    </div>
  );
};

export const ChildItemQuickAdd = ({
  parentItem,
  onAddChildItem,
}: {
  parentItem: Item;
  onAddChildItem: (parentItemId: string, title: string) => void;
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isAdding) {
      inputRef.current?.focus();
    }
  }, [isAdding]);

  const handleSubmit = () => {
    if (title.trim()) {
      onAddChildItem(parentItem.id, title.trim());
      setTitle('');
    }
  };

  return (
    <div className="pl-12 sm:pl-14 pr-2 sm:pr-2.5 h-8 flex items-center border-b border-border bg-background/50">
      {isAdding ? (
        <div className="flex items-center gap-2 w-full">
          <CornerDownRight className="size-3 text-muted-foreground shrink-0 -ml-5" />
          <Input
            ref={inputRef}
            type="text"
            value={title}
            aria-label="Sub-item title"
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSubmit();
              } else if (e.key === 'Escape') {
                setIsAdding(false);
                setTitle('');
              }
            }}
            onBlur={() => {
              if (!title.trim()) setIsAdding(false);
            }}
            placeholder="Checklist item title... (Enter to save, Esc to cancel)"
            className="h-6 border-0 shadow-none px-0 bg-transparent text-12 text-foreground placeholder:text-muted-foreground focus-visible:ring-0"
          />
        </div>
      ) : (
        <Button
          type="button"
          onClick={() => setIsAdding(true)}
          variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-1.5 text-inherit hover:bg-transparent justify-start flex items-center gap-1.5 text-11 text-muted-foreground hover:text-foreground hover:bg-muted px-1.5 py-0.5 rounded-md transition-colors cursor-pointer -ml-5 outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <Plus className="size-3" />
          <span>Add sub-item</span>
        </Button>
      )}
    </div>
  );
};
