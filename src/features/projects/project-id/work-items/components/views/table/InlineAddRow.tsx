'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

export function InlineAddRow({
  targetColumnId,
  titleWidth = 360,
  onAddItem,
  isReadOnly = false,
}: {
  targetColumnId: string;
  titleWidth?: number;
  onAddItem: (columnId: string, title?: string, dueDate?: string) => void;
  isReadOnly?: boolean;
}) {
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isAdding) {
      inputRef.current?.focus();
    }
  }, [isAdding]);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, []);

  if (isReadOnly) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setIsAdding(false);
      return;
    }
    onAddItem(targetColumnId, trimmed);
    setTitle('');
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = setTimeout(() => {
      focusTimerRef.current = null;
      inputRef.current?.focus();
    }, 50);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsAdding(false);
      setTitle('');
    }
  };

  if (!isAdding) {
    return (
      <div
        role="row"
        onClick={() => setIsAdding(true)}
        className="flex items-center h-9 border-b border-border bg-background hover:bg-muted/40 transition-colors duration-0 w-full cursor-pointer select-none group/table-add-bottom shrink-0"
      >
        <div
          className="sticky left-0 flex items-center h-full px-3 transition-colors max-sm:!w-[180px] max-sm:!min-w-[160px] max-sm:!max-w-[52vw]"
          style={{ minWidth: `${titleWidth}px` }}
        >
          <Button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsAdding(true);
            }}
            variant="ghost" className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent justify-start flex items-center gap-2 h-full text-13 text-muted-foreground hover:text-foreground font-normal transition-colors cursor-pointer text-left outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm truncate"
          >
            <Plus className="size-3.5 shrink-0 text-muted-foreground group-hover/table-add-bottom:text-foreground transition-colors" />
            <span className="truncate">New work item</span>
          </Button>
        </div>
        <div className="flex-1 h-full" />
      </div>
    );
  }

  return (
    <form
      role="row"
      onSubmit={handleSubmit}
      className="flex items-center h-9 border-b border-border bg-background transition-colors duration-0 w-full shrink-0"
    >
      <div
        className="sticky left-0 flex items-center gap-1.5 sm:gap-2 h-full px-2.5 bg-background z-10 border-r border-border max-sm:!w-[min(320px,calc(100vw-1rem))] max-sm:!min-w-[160px] max-sm:!max-w-[92vw]"
        style={{ width: `${titleWidth}px`, minWidth: `${titleWidth}px` }}
      >
        <Plus className="size-3.5 text-muted-foreground shrink-0" />
        <Input
          ref={inputRef}
          type="text"
          value={title}
          aria-label="New work item title"
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="New work item"
          className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] flex-1 min-w-0 bg-transparent text-13 text-foreground placeholder:text-muted-foreground outline-none font-normal px-1"
        />
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="submit"
            size="sm"
            disabled={!title.trim()}
            className="h-6 px-2.5 text-xs font-medium rounded-md focus-visible:ring-1 focus-visible:ring-ring"
          >
            Add
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setIsAdding(false);
              setTitle('');
            }}
            className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground rounded-md"
          >
            Cancel
          </Button>
        </div>
      </div>
      <div className="flex-1 h-full bg-background" />
    </form>
  );
}
