'use client';

import React, { useId, useState } from 'react';
import { Brain, ChevronDown } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface ThinkingPartProps {
  content: string;
  isStreaming?: boolean;
  isOpen?: boolean;
  compact?: boolean;
}

export function ThinkingPart({
  content,
  isStreaming,
  isOpen,
  compact = false,
}: ThinkingPartProps) {
  const active = Boolean(isStreaming ?? isOpen);
  const [manualCollapsed, setManualCollapsed] = useState<boolean | null>(null);
  const collapsed = manualCollapsed !== null ? manualCollapsed : !active;
  const contentId = useId();

  return (
    <div
      className={cn(
        'select-text transition-colors',
        compact ? 'my-1.5' : 'my-2',
      )}
    >
      <button
        type="button"
        onClick={() => setManualCollapsed(!collapsed)}
        aria-expanded={!collapsed}
        aria-controls={!collapsed ? contentId : undefined}
        aria-label={active ? 'AI is thinking' : 'Toggle thought process'}
        className={cn(
          'inline-flex items-center gap-1.5 text-left text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai select-none rounded py-0.5 px-1 -ml-1 group',
          compact ? 'text-11' : 'text-xs',
        )}
      >
        <Brain
          className={cn(
            'shrink-0 text-muted-foreground group-hover:text-foreground transition-colors',
            compact ? 'size-3' : 'size-3.5',
            active && 'animate-pulse text-ai motion-reduce:animate-none',
          )}
          aria-hidden="true"
        />
        <span className="font-medium">
          {active ? 'Thinking…' : 'Thought process'}
        </span>
        <ChevronDown
          className={cn(
            'text-muted-foreground/60 group-hover:text-muted-foreground transition-transform motion-reduce:transition-none shrink-0',
            compact ? 'size-3' : 'size-3.5',
            collapsed && '-rotate-90',
          )}
          aria-hidden="true"
        />
      </button>

      {!collapsed && (
        <div
          id={contentId}
          className={cn(
            'ml-1.5 mt-1 pl-3 border-l border-border/70 text-muted-foreground/80 leading-relaxed font-sans whitespace-pre-wrap',
            compact ? 'text-11' : 'text-xs',
          )}
        >
          {content}
        </div>
      )}
    </div>
  );
}
