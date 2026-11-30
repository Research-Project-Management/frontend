'use client';

import React, { memo } from 'react';
import { Check, Circle, ListTodo, Loader2 } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { TodoItem } from '../../types/message';

export interface TodoPartProps {
  todos: readonly TodoItem[];
  compact?: boolean;
}

export const TodoPart = memo(function TodoPart({
  todos,
  compact = false,
}: TodoPartProps) {
  if (!todos.length) return null;

  const doneCount = todos.filter((t) => t.status === 'completed').length;

  return (
    <div
      role="region"
      aria-label="Task progress"
      className={cn(
        'rounded-lg border border-border bg-muted/30',
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 text-11 font-medium text-foreground">
          <ListTodo className="size-3.5 text-ai shrink-0" aria-hidden="true" />
          <span>Tasks</span>
        </div>
        <span className="text-10 tabular-nums text-muted-foreground">
          {doneCount}/{todos.length}
        </span>
      </div>
      <ul className="space-y-1">
        {todos.map((item) => (
          <li
            key={item.content}
            className="flex items-start gap-2 text-12 leading-snug"
          >
            {item.status === 'completed' ? (
              <Check
                className="size-3.5 mt-0.5 text-success shrink-0"
                aria-hidden="true"
              />
            ) : item.status === 'in_progress' ? (
              <Loader2
                className="size-3.5 mt-0.5 text-ai animate-spin shrink-0"
                aria-hidden="true"
              />
            ) : (
              <Circle
                className="size-3.5 mt-0.5 text-muted-foreground/60 shrink-0"
                aria-hidden="true"
              />
            )}
            <span
              className={cn(
                'min-w-0 break-words',
                item.status === 'completed'
                  ? 'text-muted-foreground line-through'
                  : item.status === 'in_progress'
                    ? 'text-foreground font-medium'
                    : 'text-foreground/80',
              )}
            >
              {item.content}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
});
