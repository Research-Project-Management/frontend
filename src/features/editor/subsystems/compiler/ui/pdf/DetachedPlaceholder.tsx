'use client';

/**
 * DetachedPdfPlaceholder.tsx
 *
 * Dedicated placeholder displayed in the main workbench when PDF Preview
 * has been detached/popped out into a separate window or tab.
 * Location: `features/editor/subsystems/compiler/ui/DetachedPdfPlaceholder.tsx`
 */

import React from 'react';
import { ExternalLink, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { useCompileStore } from '@/features/editor/core/store/compile.store';

export function DetachedPdfPlaceholder() {
  const compileStatus = useCompileStore((s) => s.compileStatus);
  const lastCompiledAt = useCompileStore((s) => s.lastCompiledAt);

  const formattedTime = lastCompiledAt
    ? new Date(lastCompiledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  return (
    <div
      data-testid="detached-pdf-placeholder"
      className="h-full w-full flex flex-col items-center justify-center p-6 bg-canvas text-foreground select-none overflow-y-auto"
    >
      <div className="w-full max-w-sm flex flex-col items-center text-center p-6 rounded-md border border-border bg-card shadow-none space-y-4">
        {/* Monochrome Chrome Icon */}
        <div className="size-10 rounded-md bg-muted text-foreground flex items-center justify-center">
          <ExternalLink className="size-5 stroke-[1.75]" aria-hidden="true" />
        </div>

        {/* Headings */}
        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-semibold tracking-tight text-foreground">
            PDF is open in a separate window
          </h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Double-click or Ctrl+click in the detached PDF to jump to source.
          </p>
        </div>

        {/* Sync / Compilation Status Indicator */}
        <div className="flex items-center gap-1.5 text-12 font-medium">
          {compileStatus === 'compiling' ||
          compileStatus === 'flushing' ||
          compileStatus === 'syncing' ? (
            <>
              <Loader2 className="size-3.5 text-warning animate-spin motion-reduce:animate-none shrink-0" />
              <span className="text-muted-foreground">Compiling document…</span>
            </>
          ) : compileStatus === 'error' ? (
            <>
              <AlertCircle className="size-3.5 text-destructive shrink-0" />
              <span className="text-destructive font-medium">Compilation error</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="size-3.5 text-success shrink-0" />
              <span className="text-muted-foreground">
                Synchronized {formattedTime ? `(${formattedTime})` : ''}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default DetachedPdfPlaceholder;
