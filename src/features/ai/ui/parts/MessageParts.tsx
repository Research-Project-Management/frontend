'use client';

import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  GitCompare,
  Loader2,
} from 'lucide-react';
import type { Components } from 'react-markdown';
import { cn } from '@/shared/lib/utils';
import { renderMarkdown, renderDiffContent } from '@/shared/components/markdown/render-markdown';
import { parseThinkBlocks } from '../../engine/history';
import type {
  EditorPatchItem,
  FluxMessage,
  HitlDecision,
  MessagePart,
} from '../../types/message';
import {
  buildCitationCatalog,
  parseCitationHref,
  preprocessCitationMarkdown,
} from './citations';
import { groupPartsChronologically } from './group-message-parts';
import { HitlApprovalPart } from './HitlApprovalPart';
import { InlineCitation } from './InlineCitation';
import { SourcesPart } from './SourcesPart';
import { ThinkingPart } from './ThinkingPart';
import { TodoPart } from './TodoPart';
import { ToolTraceGroup } from './ToolPart';
import { UserMessageBubble } from './UserMessageBubble';
import { WidgetsPart } from './WidgetsPart';

export interface MessageCodeActions {
  hasSelection?: boolean;
  copiedBlockId?: string | null;
  onCopyCode?: (code: string, blockId: string) => void;
  onInsertAtCursor?: (code: string) => void;
  onProposeDiff?: (code: string) => void;
  onReplaceSelection?: (code: string) => void;
}

const EDITOR_SNIPPET_LANGS = new Set([
  'latex',
  'tex',
  'bibtex',
  'bib',
]);

function extractReactText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractReactText).join('');
  }
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return extractReactText(props.children);
  }
  return '';
}

const LATEX_TOKEN_RE = /(\\[a-zA-Z@]+|\\[%$&#_{}]|(?<!\\)%[^\n]*|\$[^$\n]+\$)/g;
const GENERIC_CODE_TOKEN_RE = /(\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g;
const LATEX_LANGS = new Set(['latex', 'tex', 'bibtex', 'bib']);
const CODE_HIGHLIGHT_LANGS = new Set([
  'python',
  'py',
  'ts',
  'tsx',
  'typescript',
  'js',
  'jsx',
  'javascript',
  'json',
  'bash',
  'sh',
  'shell',
  'sql',
]);

function renderHighlightedCode(code: string, lang: string): React.ReactNode {
  if (LATEX_LANGS.has(lang)) {
    return code.split(LATEX_TOKEN_RE).map((part, idx) => {
      if (!part) return null;
      if (part.startsWith('%')) {
        return (
          <span key={idx} className="text-muted-foreground italic">
            {part}
          </span>
        );
      }
      if (part.startsWith('\\')) {
        return (
          <span key={idx} className="text-ai font-medium">
            {part}
          </span>
        );
      }
      if (part.startsWith('$') && part.endsWith('$')) {
        return (
          <span key={idx} className="text-primary">
            {part}
          </span>
        );
      }
      return part;
    });
  }

  if (CODE_HIGHLIGHT_LANGS.has(lang)) {
    return code.split(GENERIC_CODE_TOKEN_RE).map((part, idx) => {
      if (!part) return null;
      if (part.startsWith('//') || part.startsWith('#')) {
        return (
          <span key={idx} className="text-muted-foreground italic">
            {part}
          </span>
        );
      }
      if (
        (part.startsWith('"') && part.endsWith('"')) ||
        (part.startsWith("'") && part.endsWith("'"))
      ) {
        return (
          <span key={idx} className="text-success">
            {part}
          </span>
        );
      }
      return part;
    });
  }

  return code;
}

export interface MessagePartsProps {
  message: FluxMessage;
  isStreaming?: boolean;
  compact?: boolean;
  affectedMutationCount?: number;
  onUndoMessage?: (
    revertWorkspaceChanges?: boolean,
  ) => Promise<boolean | void> | void;
  onResumeHitl?: (decisions: HitlDecision[]) => void | Promise<void>;
  dockActiveClarification?: boolean;
  onReviewEditorPatch?: (patch: EditorPatchItem) => void;
  codeActions?: MessageCodeActions;
}

export const MessageParts = memo(function MessageParts({
  message,
  isStreaming = false,
  compact = false,
  affectedMutationCount = 0,
  onUndoMessage,
  onResumeHitl,
  dockActiveClarification = false,
  onReviewEditorPatch,
  codeActions,
}: MessagePartsProps) {
  const isUser = message.role === 'user';

  const effectiveParts: MessagePart[] = useMemo(() => {
    if (isUser) return [];
    if (message.parts.length > 0) {
      const hasPatchWidget = message.parts.some(
        (p) =>
          p.type === 'widgets' &&
          p.widgets.some((w) => w.type === 'editor_patches'),
      );
      if (!hasPatchWidget) return message.parts;
      const nonPatch: MessagePart[] = [];
      const patchWidgets: MessagePart[] = [];
      for (const p of message.parts) {
        if (
          p.type === 'widgets' &&
          p.widgets.some((w) => w.type === 'editor_patches')
        ) {
          patchWidgets.push(p);
        } else {
          nonPatch.push(p);
        }
      }
      return [...nonPatch, ...patchWidgets];
    }

    const fallback: MessagePart[] = [];
    const { reasoning, text, isReasoningOpen } = parseThinkBlocks(
      message.content || '',
      { isStreaming },
    );
    if (reasoning !== null) {
      fallback.push({
        type: 'reasoning',
        text: reasoning,
        streaming: isReasoningOpen && isStreaming,
      });
    }
    if (text) {
      fallback.push({ type: 'text', text, streaming: isStreaming });
    }
    if (message.widgets && message.widgets.length > 0) {
      fallback.push({ type: 'widgets', widgets: message.widgets });
    }
    if (message.sources && message.sources.length > 0) {
      fallback.push({ type: 'sources', sources: message.sources });
    }
    return fallback;
  }, [
    isUser,
    message.parts,
    message.content,
    message.widgets,
    message.sources,
    isStreaming,
  ]);

  const messageSources = useMemo(() => {
    if (message.sources && message.sources.length > 0) {
      return message.sources;
    }
    const sourcesPart = effectiveParts.find((p) => p.type === 'sources');
    return sourcesPart && sourcesPart.type === 'sources'
      ? sourcesPart.sources
      : undefined;
  }, [message.sources, effectiveParts]);

  const citationCatalog = useMemo(
    () => buildCitationCatalog(messageSources),
    [messageSources],
  );

  const hasStructuredPatches = useMemo(
    () =>
      effectiveParts.some(
        (p) =>
          p.type === 'widgets' &&
          p.widgets.some(
            (w) => w.type === 'editor_patches' && (w.patches?.length ?? 0) > 0,
          ),
      ),
    [effectiveParts],
  );

  const [localCopiedBlockId, setLocalCopiedBlockId] = useState<string | null>(null);

  const handleCopyCodeBlock = useCallback(
    (code: string, blockId: string) => {
      if (codeActions?.onCopyCode) {
        codeActions.onCopyCode(code, blockId);
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard.writeText(code);
        setLocalCopiedBlockId(blockId);
        setTimeout(() => {
          setLocalCopiedBlockId((prev) => (prev === blockId ? null : prev));
        }, 1500);
      }
    },
    [codeActions],
  );

  const citationMarkdownComponents = useMemo<Partial<Components>>(() => {
    const components: Partial<Components> = {
      a({ href, children }) {
        const citeIdx = parseCitationHref(href);
        if (citeIdx !== null) {
          return (
            <InlineCitation
              index={citeIdx}
              displayNumber={citationCatalog.displayNumberByIndex.get(citeIdx)}
              source={citationCatalog.byIndex.get(citeIdx)}
              isStreaming={isStreaming}
            />
          );
        }
        return (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline-offset-3 hover:underline"
          >
            {children}
          </a>
        );
      },
      pre({ children }) {
        const childNodes = React.Children.toArray(children);
        const firstElement = childNodes.find((child): child is React.ReactElement =>
          React.isValidElement(child),
        );
        const codeProps = firstElement
          ? (firstElement.props as { className?: string; children?: React.ReactNode })
          : undefined;
        const match = /language-([\w-]+)/.exec(codeProps?.className || '');
        const lang = (match ? match[1] : 'text').toLowerCase();
        const codeString = extractReactText(codeProps?.children ?? children)
          .replace(/\n$/, '')
          .replace(/\s*\[\[?cite:\d+\]?\]/g, '');

        if (lang === 'diff' || lang === 'patch') {
          return (
            <div className="my-2 overflow-hidden rounded-md border border-border bg-card text-foreground not-prose select-text">
              {renderDiffContent(codeString)}
            </div>
          );
        }

        const blockId = `${lang}-${codeString.slice(0, 16)}`;
        const isCopied = codeActions
          ? codeActions.copiedBlockId === blockId
          : localCopiedBlockId === blockId;
        const canReviewInEditor =
          Boolean(codeActions) &&
          !hasStructuredPatches &&
          EDITOR_SNIPPET_LANGS.has(lang) &&
          Boolean(codeActions?.onProposeDiff || codeActions?.onInsertAtCursor);
        const reviewActionLabel = codeActions?.hasSelection
          ? 'Replace Selection'
          : 'Review in Editor';

        return (
          <div className="my-2 max-w-full overflow-hidden rounded-md border border-border bg-card text-foreground not-prose select-text">
            <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-1.5 text-11 select-none">
              <span className="font-mono text-11 text-muted-foreground">{lang}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleCopyCodeBlock(codeString, blockId)}
                  className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                  title={isCopied ? 'Copied' : 'Copy'}
                  aria-label={isCopied ? 'Copied' : 'Copy'}
                >
                  {isCopied ? (
                    <Check className="size-3 text-success" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3" aria-hidden="true" />
                  )}
                </button>
                {canReviewInEditor && (
                  <button
                    type="button"
                    onClick={() => {
                      if (codeActions?.onProposeDiff) {
                        codeActions.onProposeDiff(codeString);
                      } else {
                        codeActions?.onInsertAtCursor?.(codeString);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-sm border border-border bg-background px-2 py-0.5 text-11 font-medium text-foreground hover:bg-muted transition-colors cursor-pointer"
                    title="Preview edit in editor (Tab to accept, Esc to reject)"
                  >
                    <GitCompare className="size-3" aria-hidden="true" />
                    <span>{reviewActionLabel}</span>
                  </button>
                )}
              </div>
            </div>
            <pre
              data-code-body=""
              className="m-0 max-w-full overflow-x-auto border-0 bg-transparent p-3 font-mono text-12 leading-relaxed text-foreground whitespace-pre"
            >
              <code>{renderHighlightedCode(codeString, lang)}</code>
            </pre>
          </div>
        );
      },
    };

    return components;
  }, [
    citationCatalog,
    isStreaming,
    codeActions,
    hasStructuredPatches,
    localCopiedBlockId,
    handleCopyCodeBlock,
  ]);

  const segments = useMemo(
    () => groupPartsChronologically(effectiveParts),
    [effectiveParts],
  );

  if (isUser) {
    return (
      <UserMessageBubble
        message={message}
        compact={compact}
        isStreaming={isStreaming}
        affectedMutationCount={affectedMutationCount}
        onUndo={onUndoMessage}
      />
    );
  }

  if (segments.length === 0) {
    if (!isStreaming) return null;
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          'flex flex-col w-full min-w-0 max-w-full overflow-x-hidden items-start',
          compact ? 'gap-1 text-13' : 'gap-1.5 text-14',
        )}
      >
        <div className="w-full text-11 text-muted-foreground flex items-center gap-1.5 py-1">
          <Loader2
            className="size-3 animate-spin motion-reduce:animate-none text-muted-foreground shrink-0"
            aria-hidden="true"
          />
          <span>Thinking…</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-col w-full min-w-0 max-w-full overflow-x-hidden items-start',
        compact ? 'gap-1.5 text-13' : 'gap-2 text-14',
      )}
    >
      <div
        className={cn(
          compact
            ? 'relative w-full min-w-0 max-w-full overflow-x-hidden leading-relaxed text-foreground text-13 space-y-2'
            : 'w-full min-w-0 max-w-full overflow-x-hidden text-14 leading-[1.625] space-y-2.5',
        )}
      >
        {segments.map((segment, idx) => {
          if (segment.kind === 'trace') {
            return (
              <ToolTraceGroup
                key={`trace-${idx}`}
                items={segment.items}
                isStreaming={isStreaming}
              />
            );
          }

          const { part } = segment;

          switch (part.type) {
            case 'reasoning':
              return (
                <ThinkingPart
                  key={`reason-${idx}`}
                  content={part.text}
                  isStreaming={Boolean(part.streaming && isStreaming)}
                  compact={compact}
                />
              );

            case 'text':
              return (
                <div
                  key={`text-${idx}`}
                  className={cn(
                    compact
                      ? 'min-w-0 max-w-full overflow-x-hidden text-13 space-y-2 break-words select-text [&>p]:leading-relaxed [&>ul]:pl-4 [&>ol]:pl-4 [&_code]:font-mono [&_code]:text-11 [&_pre:not([data-code-body])]:p-2.5 [&_pre:not([data-code-body])]:rounded-md [&_pre:not([data-code-body])]:bg-background/80 [&_pre:not([data-code-body])]:border [&_pre:not([data-code-body])]:border-border'
                      : 'min-w-0 max-w-full overflow-x-hidden space-y-2.5 break-words select-text',
                  )}
                >
                  {renderMarkdown(
                    preprocessCitationMarkdown(part.text, {
                      byIndex: citationCatalog.byIndex,
                      isStreaming: Boolean(part.streaming && isStreaming),
                    }),
                    { components: citationMarkdownComponents },
                  )}
                  {part.streaming && isStreaming && (
                    <span
                      className="inline-block w-1.5 h-3.5 bg-foreground/70 ml-0.5 animate-pulse motion-reduce:animate-none align-text-bottom"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );

            case 'hitl':
              return (
                <HitlApprovalPart
                  key={part.interruptId || idx}
                  part={part}
                  onResume={onResumeHitl}
                  compact={compact}
                  dockActiveClarification={dockActiveClarification}
                />
              );

            case 'widgets':
              return (
                <WidgetsPart
                  key={`widgets-${idx}`}
                  widgets={part.widgets}
                  onReviewEditorPatch={onReviewEditorPatch}
                />
              );

            case 'sources':
              return (
                <SourcesPart
                  key={`sources-${idx}`}
                  catalog={citationCatalog}
                  compact={compact}
                />
              );

            case 'todo':
              return (
                <TodoPart
                  key={`todo-${idx}`}
                  todos={part.todos}
                  compact={compact}
                />
              );

            default:
              return null;
          }
        })}

        {!isStreaming &&
          message.stopReason &&
          message.stopReason !== 'completed' &&
          message.stopReason !== 'interrupted' &&
          !(message.stopReason === 'error' && !message.content.trim()) && (
            <div
              role="status"
              className={cn(
                'inline-flex items-center gap-1.5 text-11 font-medium px-2.5 py-1 rounded-md border',
                message.stopReason === 'cancelled'
                  ? 'bg-muted/50 border-border text-muted-foreground'
                  : message.stopReason === 'error'
                    ? 'bg-destructive/10 border-destructive/20 text-destructive'
                    : 'bg-muted/60 border-border text-foreground/80',
              )}
            >
              <span>
                {message.stopReason === 'timed_out'
                  ? 'Response timed out — try again or narrow the request.'
                  : message.stopReason === 'cancelled'
                    ? 'Response stopped'
                    : message.stopReason === 'max_steps'
                      ? 'Reached step limit — send a follow-up to continue.'
                      : message.errorSource === 'upstream_llm'
                        ? 'AI provider did not respond — try again.'
                        : message.errorSource === 'backend_api' ||
                            message.errorSource === 'tool'
                          ? 'A workspace action failed — try again.'
                          : 'Response interrupted — try again.'}
              </span>
            </div>
          )}
      </div>
    </div>
  );
});
