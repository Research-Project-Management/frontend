'use client';

import React from 'react';
import { Check, Loader2 } from 'lucide-react';
import { editorCommandBus } from '@/features/editor/core';
import type { LogEntry } from '@/features/editor/domain/types/compiler.types';
import type { AiErrorFixResult } from '@/features/editor/domain/ai/ai-error-assist';
import { Button } from '@/shared/components/ui/button';

export interface LogAiFixPanelProps {
  entry: LogEntry;
  isFixLoading?: boolean;
  fixResult?: AiErrorFixResult | null;
  isFixProposed?: boolean;
  isFixApplied?: boolean;
  onApplyFix?: (entry: LogEntry, fix: AiErrorFixResult) => void;
}

export function LogAiFixPanel({
  entry,
  isFixLoading,
  fixResult,
  isFixProposed,
  isFixApplied,
  onApplyFix,
}: LogAiFixPanelProps) {
  if (!isFixLoading && !fixResult) return null;

  const isOfflineCheck = Boolean(fixResult?.isOfflineFallback);

  return (
    <div
      role="region"
      aria-label="Error fix suggestion"
      onClick={(e) => e.stopPropagation()}
      className="ml-6 mt-1.5 px-3 py-2.5 border border-ai/25 bg-card rounded-md text-xs space-y-2 select-text font-sans"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-12 font-semibold text-foreground min-w-0">
          {isOfflineCheck ? 'Suggested fix (offline check)' : 'Proposed fix'}
        </span>
        {isFixApplied && (
          <span className="inline-flex items-center gap-1 text-11 text-success font-medium">
            <Check className="size-3 text-success" aria-hidden="true" />
            Applied
          </span>
        )}
      </div>

      {isFixLoading ? (
        <div className="flex items-center gap-2 py-1.5 text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none text-ai shrink-0" />
          <span className="text-xs">Analyzing LaTeX error and generating fix...</span>
        </div>
      ) : fixResult ? (
        <>
          <p className="text-12 text-foreground/90 leading-snug font-normal">
            {fixResult.explanation}
          </p>

          {/* Code Diff Preview */}
          {fixResult.fixedSnippet && (
            <div className="rounded border border-border overflow-hidden font-mono text-11 my-1.5 bg-canvas">
              {fixResult.originalSnippet &&
              fixResult.originalSnippet !== fixResult.fixedSnippet &&
              !fixResult.originalSnippet.startsWith('%') && (
                <div className="px-2.5 py-1 text-muted-foreground line-through decoration-destructive/40 border-b border-border/60 whitespace-pre-wrap leading-relaxed select-text">
                  <span className="select-none text-muted-foreground/60 mr-2">-</span>
                  {fixResult.originalSnippet}
                </div>
              )}
              <div className="px-2.5 py-1 text-foreground whitespace-pre-wrap leading-relaxed select-text">
                <span className="select-none text-success mr-2">+</span>
                {fixResult.fixedSnippet}
              </div>
            </div>
          )}

          {fixResult.fixedSnippet && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              {isFixProposed ? (
                <>
                  <div className="flex items-center gap-1.5 text-11 text-muted-foreground">
                    <span>Active in editor</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button variant="outline"
                      type="button"
                      onClick={() => editorCommandBus.dispatch({ type: 'ai:reject-diff' })}
                      className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal h-7 px-2.5 rounded-md border border-border bg-canvas text-muted-foreground hover:text-foreground hover:bg-muted text-11 font-medium transition-colors cursor-pointer"
                      title="Reject fix"
                    >
                      Reject
                    </Button>
                    <Button variant="ai"
                      type="button"
                      onClick={() => editorCommandBus.dispatch({ type: 'ai:accept-diff' })}
                      className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal h-7 px-2.5 rounded-md bg-ai text-ai-foreground hover:bg-ai/90 text-11 font-medium transition-colors cursor-pointer"
                      title="Accept fix"
                    >
                      Accept
                    </Button>
                  </div>
                </>
              ) : isFixApplied ? null : (
                <div className="flex items-center justify-end w-full">
                  <Button variant="ai"
                    type="button"
                    onClick={() => onApplyFix?.(entry, fixResult)}
                    className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal h-7 px-2.5 rounded-md bg-ai text-ai-foreground hover:bg-ai/90 text-11 font-medium transition-colors cursor-pointer"
                    title="Propose fix to editor for review"
                  >
                    Review in editor
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
