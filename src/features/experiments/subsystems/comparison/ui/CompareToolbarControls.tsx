'use client';

import React from 'react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../../core/store/ui.store';

interface CompareToolbarControlsProps {
  diffsOnly: boolean;
  onDiffsOnlyChange: (next: boolean) => void;
}

export function CompareToolbarControls({
  diffsOnly,
  onDiffsOnlyChange,
}: CompareToolbarControlsProps) {
  const compareCount = useExperimentsUIStore((s) => s.compareRunIds.length);
  const clearCompareRuns = useExperimentsUIStore((s) => s.clearCompareRuns);

  if (compareCount === 0) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      {compareCount >= 2 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={diffsOnly}
          onClick={() => onDiffsOnlyChange(!diffsOnly)}
          className={cn(
            'h-8 px-3 rounded-md text-13 font-medium shadow-none cursor-pointer',
            diffsOnly && 'bg-muted border-foreground/30',
          )}
        >
          <span>Diffs only</span>
        </Button>
      )}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={clearCompareRuns}
        className="h-8 px-2.5 rounded-md text-13 font-medium text-muted-foreground hover:text-foreground hover:bg-muted shadow-none cursor-pointer"
      >
        <span>Clear</span>
      </Button>
    </div>
  );
}
