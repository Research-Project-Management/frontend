'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CompileButton } from '@/features/editor/subsystems/compiler/ui/CompileButton';
import { Button } from '@/shared/components/ui/button';

export interface CompilerLogsHeaderProps {
  onCompile?: () => void;
  onClearCacheAndCompile?: () => void;
  onStopCompilation?: () => void;
  onClose?: () => void;
  totalErrors?: number;
  suppressedCascadeCount?: number;
  currentErrorIdx?: number;
  onPrevError?: () => void;
  onNextError?: () => void;
}

export function CompilerLogsHeader({
  onCompile,
  onClearCacheAndCompile,
  onStopCompilation,
  onClose,
  totalErrors = 0,
  suppressedCascadeCount = 0,
  currentErrorIdx = 0,
  onPrevError,
  onNextError,
}: CompilerLogsHeaderProps) {
  return (
    <header className="h-9 px-2 border-b border-border bg-surface flex items-center justify-between gap-1.5 shrink-0 font-sans select-none overflow-x-auto scrollbar-none">
      <div className="flex items-center gap-1.5 shrink-0">
        {onCompile && (
          <CompileButton
            onCompile={onCompile}
            onClearCacheAndCompile={onClearCacheAndCompile}
            onStopCompilation={onStopCompilation}
          />
        )}
        <Button variant="outline"
          type="button"
          onClick={onClose}
          aria-label="Back to PDF"
          className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal h-7 px-2.5 flex items-center gap-1.5 rounded-md border border-border bg-canvas hover:bg-muted text-foreground text-xs font-medium transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-border relative after:absolute after:-inset-1 after:content-[''] shrink-0"
        >
          <ChevronLeft className="size-3.5 shrink-0 text-foreground" />
          <span>Back to PDF</span>
        </Button>
      </div>

      {totalErrors > 0 && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground shrink-0" data-testid="compiler-error-stepper">
          <span className="font-medium text-foreground select-none">
            Error {currentErrorIdx + 1} of {totalErrors}
          </span>
          <div className="flex items-center gap-0.5">
            <Button variant="ghost"
              type="button"
              onClick={onPrevError}
              aria-label="Previous error (Shift+F8)"
              title="Previous error (Shift+F8)"
              className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal h-6 w-6 inline-flex items-center justify-center rounded hover:bg-muted text-foreground transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-border relative after:absolute after:-inset-1.5 after:content-['']"
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <Button variant="ghost"
              type="button"
              onClick={onNextError}
              aria-label="Next error (F8)"
              title="Next error (F8)"
              className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal h-6 w-6 inline-flex items-center justify-center rounded hover:bg-muted text-foreground transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-border relative after:absolute after:-inset-1.5 after:content-['']"
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
          {suppressedCascadeCount > 0 && (
            <span
              className="rounded-sm bg-muted px-1.5 py-0.5 text-11 font-medium text-muted-foreground"
              title="Follow-up diagnostics hidden because they came from the first error"
            >
              {suppressedCascadeCount} related hidden
            </span>
          )}
        </div>
      )}
    </header>
  );
}
