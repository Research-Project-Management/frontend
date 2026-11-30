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
import { useSettingsStore } from '@/features/editor/core';
import { cn } from '@/shared/lib/utils';

export const SourceVisualSwitcher = React.memo(function SourceVisualSwitcher() {
  const editorMode = useSettingsStore((s) => s.editorMode);
  const setEditorMode = useSettingsStore((s) => s.setEditorMode);

  return (
    <div
      role="radiogroup"
      aria-label="Editor view mode"
      className="inline-flex h-7 items-center p-0.5 gap-0.5 bg-muted/70 dark:bg-muted/30 border border-border/70 rounded-md select-none shrink-0"
    >
      <button
        type="button"
        role="radio"
        aria-checked={editorMode === 'code'}
        onClick={() => setEditorMode('code')}
        aria-label="Code mode"
        className={cn(
          'h-5 px-2.5 flex items-center justify-center text-xs rounded-sm duration-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
          editorMode === 'code'
            ? 'bg-background text-foreground font-medium border border-border/60'
            : 'border border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/40 font-normal'
        )}
      >
        Code
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={editorMode === 'visual'}
        onClick={() => setEditorMode('visual')}
        aria-label="Visual mode"
        className={cn(
          'h-5 px-2.5 flex items-center justify-center text-xs rounded-sm duration-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
          editorMode === 'visual'
            ? 'bg-background text-foreground font-medium border border-border/60'
            : 'border border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/40 font-normal'
        )}
      >
        Visual
      </button>
    </div>
  );
});

export default SourceVisualSwitcher;
