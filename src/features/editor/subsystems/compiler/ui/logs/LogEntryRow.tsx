'use client';

import React, { useCallback, useState } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { LogAiFixPanel } from './AiFixPanel';
import type { LogEntry } from '@/features/editor/domain/types/compiler.types';
import type { AiErrorFixResult } from '@/features/editor/domain/ai/ai-error-assist';
import { Button } from '@/shared/components/ui/button';

const SEVERITY_ACCENT_CLASS: Record<'error' | 'warning' | 'badbox', string> = {
  error: 'border-l-destructive',
  warning: 'border-l-warning',
  badbox: 'border-l-muted-foreground/40',
};

export interface CompilerLogEntryRowProps {
  id?: string;
  type: 'error' | 'warning' | 'badbox';
  categoryIndex?: number;
  entry: LogEntry;
  onClick?: (entry: LogEntry) => void;
  onSuggestFix?: (entry: LogEntry, categoryIndex?: number) => void;
  isFixLoading?: boolean;
  fixResult?: AiErrorFixResult | null;
  isFixProposed?: boolean;
  isFixApplied?: boolean;
  onApplyFix?: (entry: LogEntry, fix: AiErrorFixResult, categoryIndex?: number) => void;
}

export const CompilerLogEntryRow = React.memo(function CompilerLogEntryRow({
  id,
  type,
  categoryIndex,
  entry,
  onClick,
  onSuggestFix,
  isFixLoading,
  fixResult,
  isFixProposed,
  isFixApplied,
  onApplyFix,
}: CompilerLogEntryRowProps) {
  const isClickable = Boolean(entry.line);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const handleRowClick = useCallback(() => {
    if (isClickable) {
      onClick?.(entry);
    }
  }, [isClickable, onClick, entry]);

  const handleApplyFixForRow = useCallback(
    (targetEntry: LogEntry, fix: AiErrorFixResult) => {
      onApplyFix?.(targetEntry, fix, categoryIndex);
    },
    [onApplyFix, categoryIndex],
  );

  const trimmedMessage = entry.message.trim();
  const excerptText =
    entry.rawExcerpt && entry.rawExcerpt.trim() !== trimmedMessage
      ? entry.rawExcerpt
      : null;
  const detailText =
    !excerptText &&
    entry.detail &&
    !/^[@^~.?!\s]+$/.test(entry.detail) &&
    entry.detail.length > 1 &&
    entry.detail.trim() !== trimmedMessage
      ? entry.detail
      : null;

  const hasDetailContent = Boolean(excerptText || detailText);
  const hasExpandableContent = Boolean(hasDetailContent || fixResult || isFixLoading);
  const isExpanded = isDetailOpen || Boolean(fixResult || isFixLoading);

  const handleToggleDetails = () => {
    if (hasDetailContent) {
      setIsDetailOpen((prev) => !prev);
      return;
    }
    if (fixResult && onSuggestFix) {
      onSuggestFix(entry, categoryIndex);
    }
  };

  return (
    <div
      id={id}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onClick={isClickable ? handleRowClick : undefined}
      onKeyDown={
        isClickable
          ? (e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleRowClick();
              }
            }
          : undefined
      }
      className={cn(
        'flex flex-col gap-1.5 px-3 py-2.5 border-b border-border border-l-2 last:border-b-0 transition-colors',
        SEVERITY_ACCENT_CLASS[type],
        isClickable && 'cursor-pointer hover:bg-muted/50 focus-visible:bg-muted/70 outline-none focus-visible:ring-1 focus-visible:ring-border focus-visible:ring-inset',
      )}
    >
      <div className="flex items-start gap-1.5">
        {hasExpandableContent && (
          <Button
            variant="ghost"
            type="button"
            aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
            aria-expanded={isExpanded}
            title={isExpanded ? 'Collapse details' : 'Expand details'}
            onClick={(e) => {
              e.stopPropagation();
              handleToggleDetails();
            }}
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-muted-foreground hover:text-foreground whitespace-normal size-5 -ml-1 mt-0.5 inline-flex items-center justify-center rounded transition-colors outline-none focus-visible:ring-1 focus-visible:ring-border shrink-0 cursor-pointer hover:bg-muted"
          >
            <ChevronRight
              className={cn(
                'size-3.5 transition-transform duration-150',
                isExpanded && 'rotate-90',
              )}
              aria-hidden="true"
            />
          </Button>
        )}
        <div className="flex-1 min-w-0 max-w-[72ch]">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-2">
            <p className="text-foreground font-mono text-xs leading-snug break-words min-w-0 max-w-[70ch]">
              {entry.message}
            </p>
            <div className="flex items-center flex-wrap gap-1.5 shrink-0">
              {type === 'error' && onSuggestFix ? (
                <Button variant="ai-subtle"
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSuggestFix(entry, categoryIndex);
                  }}
                  className={cn('h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-2.5 whitespace-normal', 'min-h-[26px] flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-md font-medium shrink-0 transition-colors border cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai relative after:absolute after:-inset-1 after:content-[\'\']',
                    fixResult || isFixLoading
                      ? 'bg-ai/15 text-ai border-ai/30 font-semibold'
                      : 'bg-ai/10 text-ai border-ai/25 hover:bg-ai/20'
                  )}
                  title="Ask AI Error Assist to explain and fix this LaTeX error"
                >
                  {isFixLoading && (
                    <Loader2 className="size-3 animate-spin motion-reduce:animate-none text-ai" />
                  )}
                  <span>{fixResult ? 'Hide fix' : 'Fix with AI'}</span>
                </Button>
              ) : null}
            </div>
          </div>
          {(entry.file || entry.line !== undefined) && (
            <p className="text-xs mt-0.5 text-muted-foreground">
              {entry.file && <span className="text-foreground/80 font-medium">{entry.file}</span>}
              {entry.file && entry.line !== undefined && <span> · </span>}
              {entry.line !== undefined && (
                <Button variant="ghost"
                  type="button"
                  aria-label={`Go to line ${entry.line}${entry.file ? ` in ${entry.file}` : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onClick?.(entry);
                  }}
                  className={cn('hover:bg-transparent h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit justify-start whitespace-normal', isClickable && 'underline underline-offset-2 decoration-primary/40 hover:text-primary cursor-pointer text-xs font-mono border-none bg-transparent p-0 text-left'
                  )}
                >
                  Line {entry.line}
                </Button>
              )}
            </p>
          )}
          {isDetailOpen && excerptText ? (
            <pre className="mt-1.5 px-2.5 py-1 border border-border/60 rounded-sm bg-muted/20 font-mono text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed select-text overflow-x-auto max-w-[70ch]">
              {excerptText}
            </pre>
          ) : isDetailOpen && detailText ? (
            <p className="text-muted-foreground text-xs mt-0.5 truncate font-mono max-w-[70ch]">{detailText}</p>
          ) : null}
        </div>
      </div>

      {/* AI Error Assist Expansion Panel */}
      {(isFixLoading || fixResult) && (
        <LogAiFixPanel
          entry={entry}
          isFixLoading={isFixLoading}
          fixResult={fixResult}
          isFixProposed={isFixProposed}
          isFixApplied={isFixApplied}
          onApplyFix={onApplyFix ? handleApplyFixForRow : undefined}
        />
      )}
    </div>
  );
});
