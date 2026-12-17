'use client';

/**
 * SourceVisualSwitcher.tsx
 *
 * Code vs Visual Mode Toggle Button (Block 6: UI Features Layer).
 * Location: `features/editor/core/surface/SourceVisualSwitcher.tsx`
 *
 * Segmented toggle styled with Flux Design System tokens & border radius.
 */

import React from 'react';
import { Code2, Eye } from 'lucide-react';
import { useSettingsStore } from '@/features/editor/core';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';

export interface SourceVisualSwitcherProps {
  compact?: boolean;
}

export const SourceVisualSwitcher = React.memo(function SourceVisualSwitcher({
  compact = false,
}: SourceVisualSwitcherProps) {
  const editorMode = useSettingsStore((s) => s.editorMode);
  const setEditorMode = useSettingsStore((s) => s.setEditorMode);

  if (compact) {
    const isVisual = editorMode === 'visual';
    return (
      <Tooltip delayDuration={300}>
        <TooltipTrigger asChild>
          <Button variant="ghost"
            type="button"
            onClick={() => setEditorMode(isVisual ? 'code' : 'visual')}
            aria-label={isVisual ? 'Switch to Code mode' : 'Switch to Visual mode'}
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal size-7 flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0"
          >
            {isVisual ? <Eye className="size-3.5" /> : <Code2 className="size-3.5" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6} className="text-xs">
          {isVisual ? 'Visual mode (click for Code)' : 'Code mode (click for Visual)'}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Editor view mode"
      className="inline-flex h-7 items-center p-0.5 gap-0.5 bg-muted/70 dark:bg-muted/30 border border-border/70 rounded-md select-none shrink-0"
    >
      <Button variant="ghost"
        type="button"
        role="radio"
        aria-checked={editorMode === 'code'}
        onClick={() => setEditorMode('code')}
        aria-label="Code mode"
        className={cn(
          'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'h-5 px-2.5 flex items-center justify-center text-xs rounded-sm duration-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
          editorMode === 'code'
            ? 'bg-background text-foreground font-medium border border-border/60'
            : 'border border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/40 font-normal'
        )}
      >
        Code
      </Button>
      <Button variant="ghost"
        type="button"
        role="radio"
        aria-checked={editorMode === 'visual'}
        onClick={() => setEditorMode('visual')}
        aria-label="Visual mode"
        className={cn(
          'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2.5', 'h-5 px-2.5 flex items-center justify-center text-xs rounded-sm duration-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
          editorMode === 'visual'
            ? 'bg-background text-foreground font-medium border border-border/60'
            : 'border border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/40 font-normal'
        )}
      >
        Visual
      </Button>
    </div>
  );
});

export default SourceVisualSwitcher;
