'use client';

import { Button } from '@/shared/components/ui/button';
import React from 'react';
import {
  CornerDownRight,
  Loader2,
} from 'lucide-react';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import { collectRevertSpanFromIndex } from '../../engine/turn-rewind';
import type { EditorPatchItem, FluxMessage, HitlDecision } from '../../types/message';
import { CompanionHero } from '../parts/CompanionHero';
import { MessageParts, type MessageCodeActions } from '../parts/MessageParts';
import { StreamErrorCard } from '../parts/StreamErrorCard';

export interface CompanionSuggestionItem {
  id: string;
  label?: string;
  text: string;
  prompt: string;
}

const SUGGESTIONS: readonly CompanionSuggestionItem[] = [
  {
    id: '1',
    text: 'Audit project progress, overdue work items, and workload balance',
    prompt: 'Audit project progress, overdue work items, and workload balance',
  },
  {
    id: '2',
    text: 'Compare methods and key findings across papers in this Library',
    prompt: 'Compare methods and key findings across papers in this Library',
  },
  {
    id: '3',
    text: 'Summarize experiment baselines, datasets, and metrics into a LaTeX table',
    prompt:
      'Summarize experiment baselines, datasets, and metrics into a LaTeX table',
  },
  {
    id: '4',
    text: 'Create a structured LaTeX paper draft with citations from saved sources',
    prompt:
      'Create a structured LaTeX paper draft with citations from saved sources',
  },
];

const READER_SUGGESTIONS: readonly CompanionSuggestionItem[] = [
  {
    id: 'r1',
    text: 'Summarize the core methodology, architecture, and key contributions of this paper',
    prompt:
      'Summarize the core methodology, architecture, and key contributions of this paper',
  },
  {
    id: 'r2',
    text: 'Extract experimental setup, datasets, baselines, and main quantitative results',
    prompt:
      'Extract experimental setup, datasets, baselines, and main quantitative results from this paper',
  },
  {
    id: 'r3',
    text: 'Analyze limitations, failure modes, and open research questions discussed by the authors',
    prompt:
      'Analyze the limitations, failure modes, and open research questions discussed in this paper',
  },
  {
    id: 'r4',
    text: "Compare this paper's claims against its reported baselines and limitations",
    prompt:
      "Compare this paper's claims against its reported baselines and limitations",
  },
];

export interface CompanionMessagesProps {
  messages: readonly FluxMessage[];
  isStreaming: boolean;
  isLoadingHistory: boolean;
  activeAgent: string | null;
  error: Error | null;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  onSelectPrompt: (prompt: string) => void;
  onResumeHitl: (decisions: HitlDecision[]) => void;
  dockActiveClarification?: boolean;
  onRetry: () => void;
  onUndoMessage?: (
    messageIndex: number,
    revertWorkspaceChanges?: boolean,
  ) => Promise<boolean | void> | void;
  isReaderContext?: boolean;
  suggestions?: readonly CompanionSuggestionItem[];
  suggestionsTitle?: string;
  onReviewEditorPatch?: (patch: EditorPatchItem) => void;
  codeActions?: MessageCodeActions;
}

export const CompanionMessages = React.memo(function CompanionMessages({
  messages,
  isStreaming,
  isLoadingHistory,
  activeAgent: _activeAgent,
  error,
  messagesEndRef,
  scrollContainerRef,
  onSelectPrompt,
  onResumeHitl,
  dockActiveClarification = false,
  onRetry,
  onUndoMessage,
  isReaderContext = false,
  suggestions,
  suggestionsTitle,
  onReviewEditorPatch,
  codeActions,
}: CompanionMessagesProps) {
  if (isLoadingHistory) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading conversation"
        className="flex flex-col h-full p-4 space-y-4 overflow-hidden"
      >
        <div className="flex justify-end">
          <Skeleton className="h-9 w-2/3 rounded-lg" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-4/5 rounded-sm" />
          <Skeleton className="h-3.5 w-full rounded-sm" />
          <Skeleton className="h-3.5 w-3/5 rounded-sm" />
        </div>
        <div className="flex justify-end">
          <Skeleton className="h-8 w-1/2 rounded-lg" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-5/6 rounded-sm" />
          <Skeleton className="h-3.5 w-2/3 rounded-sm" />
        </div>
      </div>
    );
  }

  const isEmpty = messages.length === 0 && !isStreaming;
  const activeSuggestions =
    suggestions ?? (isReaderContext ? READER_SUGGESTIONS : SUGGESTIONS);
  const resolvedSuggestionsTitle =
    suggestionsTitle ??
    (isReaderContext ? 'Paper actions & analysis' : 'Suggestions');
  const lastMsg = messages[messages.length - 1];
  const isWaitingFirstChunk =
    isStreaming && (!lastMsg || lastMsg.role === 'user');

  return (
    <div
      ref={scrollContainerRef}
      className={cn(
        'flex-1 min-h-0 select-text',
        isReaderContext ? 'px-3' : 'px-3.5',
        isEmpty
          ? 'overflow-y-auto flex flex-col justify-center py-2 custom-scrollbar'
          : 'overflow-y-auto py-2.5 space-y-3 custom-scrollbar',
      )}
    >
      {isEmpty ? (
        <div
          className={cn(
            'flex flex-col justify-center select-none my-auto',
            isReaderContext ? 'py-1 gap-2' : 'py-1 gap-2.5',
          )}
        >
          <CompanionHero compact={isReaderContext} />

          <div className="mt-0.5">
            <div className="mb-1 px-2 flex items-center justify-between">
              <span className="text-11 font-medium text-muted-foreground">
                {resolvedSuggestionsTitle}
              </span>
            </div>

            <div className="space-y-0.5">
              {activeSuggestions.map((item) => (
                <Button variant="ghost"
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPrompt(item.prompt)}
                  className={cn(
                    'h-auto justify-start font-normal whitespace-normal has-[>svg]:px-2.5 w-full flex items-start gap-2 px-2.5 text-left text-foreground hover:bg-muted/60 rounded-md transition-colors cursor-pointer group outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    isReaderContext
                      ? 'py-1.5 text-12'
                      : 'py-2 text-13 rounded-lg gap-2.5',
                  )}
                >
                  <CornerDownRight
                    className={cn(
                      'text-muted-foreground/70 group-hover:text-foreground shrink-0 mt-0.5 transition-colors',
                      isReaderContext ? 'size-3' : 'size-3.5',
                    )}
                    aria-hidden="true"
                  />
                  {item.label ? (
                    <div className="flex flex-col min-w-0 flex-1">
                      <span
                        className={cn(
                          'leading-snug font-normal text-foreground',
                          isReaderContext ? 'text-12' : 'text-13',
                        )}
                      >
                        {item.label}
                      </span>
                      <span className="text-11 text-muted-foreground line-clamp-1">
                        {item.text}
                      </span>
                    </div>
                  ) : (
                    <span
                      className={cn(
                        'leading-snug font-normal text-foreground',
                        isReaderContext ? 'text-12' : 'text-13',
                      )}
                    >
                      {item.text}
                    </span>
                  )}
                </Button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {messages.map((msg, i) => {
            const isLast = i === messages.length - 1;
            const affectedMutationCount =
              msg.role === 'user' && onUndoMessage
                ? collectRevertSpanFromIndex(messages, i).mutationCount
                : 0;
            return (
              <MessageParts
                key={msg.id || i}
                message={msg}
                compact
                isStreaming={isLast && isStreaming && msg.role === 'assistant'}
                affectedMutationCount={affectedMutationCount}
                onUndoMessage={
                  msg.role === 'user' && onUndoMessage
                    ? (revertWorkspaceChanges) =>
                        onUndoMessage(i, revertWorkspaceChanges)
                    : undefined
                }
                onResumeHitl={onResumeHitl}
                dockActiveClarification={dockActiveClarification}
                onReviewEditorPatch={onReviewEditorPatch}
                codeActions={codeActions}
              />
            );
          })}

          {isWaitingFirstChunk && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col gap-1 w-full items-start text-13"
            >
              <div className="relative max-w-[min(92%,65ch)] rounded-md px-3 py-2 leading-relaxed bg-muted/50 border border-border/80 text-foreground">
                <div className="text-11 text-muted-foreground flex items-center gap-1.5">
                  <Loader2
                    className="size-3 animate-spin motion-reduce:animate-none text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                  <span>Thinking…</span>
                </div>
              </div>
            </div>
          )}

          {error && (
            <StreamErrorCard
              error={error}
              compact
              disabled={isStreaming}
              onRetry={onRetry}
            />
          )}

          <div ref={messagesEndRef} />
        </>
      )}
    </div>
  );
});
