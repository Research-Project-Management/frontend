'use client';

import React, { memo, useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface TimelineBottomAddBarProps {
  defaultColId: string;
  onAddItem: (columnId: string, title?: string, dueDate?: string) => void;
  sidebarWidth?: number;
}

export const TimelineBottomAddBar = memo(function TimelineBottomAddBar({
  defaultColId,
  onAddItem,
  sidebarWidth,
}: TimelineBottomAddBarProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isAdding) {
      inputRef.current?.focus();
    }
  }, [isAdding]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setIsAdding(false);
      return;
    }
    onAddItem(defaultColId, trimmed);
    setTitle('');
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsAdding(false);
      setTitle('');
    }
  };

  return (
    <div className="h-9 flex items-center bg-background border-t border-border select-none shrink-0">
      {!isAdding ? (
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          style={
            sidebarWidth
              ? { width: `${sidebarWidth}px`, minWidth: `${sidebarWidth}px` }
              : undefined
          }
          className={cn(
            'h-full px-3 flex items-center gap-2 bg-background hover:bg-muted/40 text-13 text-foreground font-normal cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring border-r border-border',
            !sidebarWidth && 'w-auto max-w-sm'
          )}
        >
          <Plus className="size-3.5 shrink-0 text-muted-foreground" />
          <span>New work item</span>
        </button>
      ) : (
        <form
          onSubmit={handleSubmit}
          style={
            sidebarWidth
              ? { width: `${sidebarWidth}px`, minWidth: `${sidebarWidth}px` }
              : undefined
          }
          className={cn(
            'h-full px-3 flex items-center gap-2 transition-colors bg-background border-r border-border',
            !sidebarWidth && 'w-auto max-w-sm'
          )}
        >
          <Plus className="size-3.5 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={title}
            aria-label="New work item title"
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              if (!title.trim()) setIsAdding(false);
            }}
            placeholder="New work item"
            className="flex-1 min-w-0 bg-transparent text-13 text-foreground placeholder:text-foreground/50 outline-none font-normal px-1"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsAdding(false);
                setTitle('');
              }}
              className="h-6 px-2 text-xs text-foreground hover:text-foreground/80 transition-colors cursor-pointer rounded-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim()}
              className="h-6 px-2.5 text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors cursor-pointer rounded-sm"
            >
              Save
            </button>
          </div>
        </form>
      )}
      <div className="flex-1 h-full bg-background" />
    </div>
  );
});
