'use client';

import React from 'react';
import { Check, Loader2 } from 'lucide-react';
import { editorCommandBus } from '@/features/editor/core';
import type { LogEntry } from '@/features/editor/domain/types/compiler.types';
import type { AiErrorFixResult } from '@/features/editor/domain/ai/ai-error-assist';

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

  return (
    <div
      role="region"
      aria-label="AI Error Assist"
      onClick={(e) => e.stopPropagation()}
      className="ml-6 mt-1.5 px-3 py-2 border border-border/80 bg-background rounded-md text-xs space-y-2 select-text"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-11 font-semibold text-foreground/70 uppercase tracking-wider">
          Proposed Fix
        </span>
        {isFixApplied && (
          <span className="inline-flex items-center gap-1 text-11 text-foreground font-medium">
            <Check className="size-3 text-foreground" aria-hidden="true" />
            Applied
          </span>
        )}
      </div>

      {isFixLoading ? (
        <div className="flex items-center gap-2 py-1.5 text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin text-foreground/70 shrink-0" />
          <span className="text-xs">Analyzing LaTeX error and generating fix...</span>
        </div>
      ) : fixResult ? (
        <>
          <p className="text-12 text-foreground/85 leading-snug font-normal">
            {fixResult.explanation}
          </p>

          {/* Code Diff Preview */}
          {fixResult.fixedSnippet && (
            <div className="rounded border border-border/80 overflow-hidden font-mono text-11 my-1.5 bg-muted/25">
              {fixResult.originalSnippet &&
              fixResult.originalSnippet !== fixResult.fixedSnippet &&
              !fixResult.originalSnippet.startsWith('%') && (
                <div className="px-2.5 py-1 text-muted-foreground line-through decoration-destructive/40 border-b border-border/60 whitespace-pre-wrap leading-relaxed select-text">
                  <span className="select-none text-muted-foreground/50 mr-2">-</span>
                  {fixResult.originalSnippet}
                </div>
              )}
              <div className="px-2.5 py-1 text-foreground whitespace-pre-wrap leading-relaxed select-text">
                <span className="select-none text-foreground/50 mr-2">+</span>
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
                    <button
                      type="button"
                      onClick={() => editorCommandBus.dispatch({ type: 'ai:reject-diff' })}
                      className="h-6 px-2 rounded border border-border bg-background text-muted-foreground hover:text-destructive hover:bg-destructive/10 text-11 font-medium transition-colors cursor-pointer"
                      title="Reject fix"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => editorCommandBus.dispatch({ type: 'ai:accept-diff' })}
                      className="h-6 px-2.5 rounded border border-border bg-background text-foreground hover:bg-muted text-11 font-medium transition-colors cursor-pointer"
                      title="Accept fix"
                    >
                      Accept
                    </button>
                  </div>
                </>
              ) : isFixApplied ? null : (
                <div className="flex items-center justify-end w-full">
                  <button
                    type="button"
                    onClick={() => onApplyFix?.(entry, fixResult)}
                    className="h-6 px-2.5 rounded border border-border bg-background text-foreground hover:bg-muted text-11 font-medium transition-colors cursor-pointer"
                    title="Propose fix to editor for review"
                  >
                    Review in editor
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
