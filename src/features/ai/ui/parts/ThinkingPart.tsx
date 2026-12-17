'use client';

import { Button } from '@/shared/components/ui/button';
import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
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
      <Button variant="ghost"
        type="button"
        onClick={() => setManualCollapsed(!collapsed)}
        aria-expanded={!collapsed}
        aria-controls={!collapsed ? contentId : undefined}
        aria-label={active ? 'AI is thinking' : 'Toggle thought process'}
        className={cn(
          'h-auto font-normal hover:bg-transparent has-[>svg]:px-1 inline-flex items-center gap-1.5 text-left text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none rounded py-0.5 px-1 -ml-1 group',
          compact ? 'text-11' : 'text-xs',
        )}
      >
        <span
          className={cn(
            'font-medium',
            active && 'animate-pulse text-foreground motion-reduce:animate-none',
          )}
        >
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
      </Button>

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
