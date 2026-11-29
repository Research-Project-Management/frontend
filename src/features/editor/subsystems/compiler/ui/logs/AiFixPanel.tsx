'use client';

import React from 'react';
import { Bot, Check, Loader2 } from 'lucide-react';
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

const CONFIDENCE_LABEL: Record<AiErrorFixResult['confidence'], string> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
};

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
      className="ml-6 mt-1.5 px-3 py-2.5 border border-ai/25 bg-card rounded-md text-xs space-y-2 select-text font-sans"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Bot className="size-3.5 text-ai shrink-0" aria-hidden="true" />
          <span className="text-12 font-semibold text-foreground">
            Proposed fix
          </span>
          {fixResult?.confidence && (
            <span className="inline-flex items-center h-5 px-1.5 rounded-sm bg-ai/10 border border-ai/25 text-ai text-11 font-medium">
              {CONFIDENCE_LABEL[fixResult.confidence]}
            </span>
          )}
        </div>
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
                    <button
                      type="button"
                      onClick={() => editorCommandBus.dispatch({ type: 'ai:reject-diff' })}
                      className="h-7 px-2.5 rounded-md border border-border bg-canvas text-muted-foreground hover:text-foreground hover:bg-muted text-11 font-medium transition-colors cursor-pointer"
                      title="Reject fix"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => editorCommandBus.dispatch({ type: 'ai:accept-diff' })}
                      className="h-7 px-2.5 rounded-md bg-ai text-ai-foreground hover:bg-ai/90 text-11 font-medium transition-colors cursor-pointer"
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
                    className="h-7 px-2.5 rounded-md bg-ai text-ai-foreground hover:bg-ai/90 text-11 font-medium transition-colors cursor-pointer"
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
