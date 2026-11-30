'use client';

import React, { memo, useMemo } from 'react';
import {
  Check,
  Copy,
  GitCompare,
  Loader2,
} from 'lucide-react';
import type { Components } from 'react-markdown';
import { cn } from '@/shared/lib/utils';
import { renderMarkdown, renderDiffContent } from '@/shared/components/markdown/render-markdown';
import { getFileCategoryMeta } from '../../context/source.port';
import { parseThinkBlocks } from '../../engine/history';
import type {
  EditorPatchItem,
  FluxMessage,
  HitlDecision,
  MessageAttachment,
  MessagePart,
} from '../../types/message';
import {
  buildCitationLookup,
  parseCitationHref,
  preprocessCitationMarkdown,
} from './citations';
import { HitlApprovalPart } from './HitlApprovalPart';
import { InlineCitation } from './InlineCitation';
import { SourcesPart } from './SourcesPart';
import { ThinkingPart } from './ThinkingPart';
import { TodoPart } from './TodoPart';
import { ToolTraceGroup, type TracePartData } from './ToolPart';
import { WidgetsPart } from './WidgetsPart';

function AttachmentChips({
  attachments,
}: {
  attachments: MessageAttachment[];
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2 my-1">
      {attachments.map((att, idx) => {
        const meta = getFileCategoryMeta(att);
        const Icon = meta.icon;

        return (
          <div
            key={att.id || idx}
            className="group relative flex items-center gap-2.5 px-3 py-2 rounded-md bg-card border border-border hover:bg-muted/40 transition-colors max-w-[340px] select-none"
          >
            <div className="size-8 rounded-md flex items-center justify-center shrink-0 border border-border/60 bg-muted/40">
              <Icon className={cn('size-4', meta.iconClassName)} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p
                className="text-12 font-medium text-foreground truncate leading-snug"
                title={att.name}
              >
                {att.name}
              </p>
              <div className="flex items-center gap-1.5 text-11 text-muted-foreground mt-0.5">
                <span className="font-medium uppercase tracking-wide">
                  {meta.typeLabel}
                </span>
                {meta.sizeText ? (
                  <>
                    <span aria-hidden="true" className="text-muted-foreground/60">
                      •
                    </span>
                    <span className="tabular-nums">{meta.sizeText}</span>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

type RenderSegment =
  | { kind: 'trace'; items: TracePartData[] }
  | { kind: 'part'; part: MessagePart };

function groupPartsChronologically(
  parts: readonly MessagePart[],
): RenderSegment[] {
  const segments: RenderSegment[] = [];
  let traceBuffer: TracePartData[] = [];
  let deferredWidgets: MessagePart[] = [];

  const hasPatches = parts.some(
    (p) =>
      p.type === 'widgets' &&
      p.widgets.some(
        (w) => w.type === 'editor_patches' && (w.patches?.length ?? 0) > 0,
      ),
  );

  const flushTraceAndWidgets = () => {
    if (traceBuffer.length > 0) {
      segments.push({ kind: 'trace', items: traceBuffer });
      traceBuffer = [];
    }
    if (deferredWidgets.length > 0) {
      for (const w of deferredWidgets) {
        segments.push({ kind: 'part', part: w });
      }
      deferredWidgets = [];
    }
  };

  for (const part of parts) {
    if (part.type === 'tool' || part.type === 'agent-handoff') {
      if (
        hasPatches &&
        part.type === 'tool' &&
        part.toolName === 'propose_edit'
      ) {
        continue;
      }
      traceBuffer.push(part);
    } else if (part.type === 'widgets' && traceBuffer.length > 0) {
      deferredWidgets.push(part);
    } else {
      flushTraceAndWidgets();
      segments.push({ kind: 'part', part });
    }
  }
  flushTraceAndWidgets();
  return segments;
}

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
  'text',
  'plaintext',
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

export interface MessagePartsProps {
  message: FluxMessage;
  isStreaming?: boolean;
  compact?: boolean;
  onResumeHitl?: (decisions: HitlDecision[]) => void | Promise<void>;
  onReviewEditorPatch?: (patch: EditorPatchItem) => void;
  onApplyAllEditorPatches?: (patches: EditorPatchItem[]) => void;
  codeActions?: MessageCodeActions;
}

export const MessageParts = memo(function MessageParts({
  message,
  isStreaming = false,
  compact = false,
  onResumeHitl,
  onReviewEditorPatch,
  onApplyAllEditorPatches,
  codeActions,
}: MessagePartsProps) {
  const isUser = message.role === 'user';

  const effectiveParts: MessagePart[] = useMemo(() => {
    if (isUser) return [];
    if (message.parts.length > 0) return message.parts;

    const fallback: MessagePart[] = [];
    const { reasoning, text, isReasoningOpen } = parseThinkBlocks(
      message.content || '',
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

  const citationLookup = useMemo(
    () => buildCitationLookup(messageSources),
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

  const citationMarkdownComponents = useMemo<Partial<Components>>(() => {
    const components: Partial<Components> = {
      a({ href, children }) {
        const citeIdx = parseCitationHref(href);
        if (citeIdx !== null) {
          return (
            <InlineCitation
              index={citeIdx}
              source={citationLookup.byIndex.get(citeIdx)}
              isMultiDocument={citationLookup.isMultiDocument}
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
    };

    if (codeActions) {
      components.pre = ({ children }) => {
        const childNodes = React.Children.toArray(children);
        const firstElement = childNodes.find((child): child is React.ReactElement =>
          React.isValidElement(child),
        );
        const codeProps = firstElement
          ? (firstElement.props as { className?: string; children?: React.ReactNode })
          : undefined;
        const match = /language-([\w-]+)/.exec(codeProps?.className || '');
        const lang = (match ? match[1] : 'latex').toLowerCase();
        const codeString = extractReactText(codeProps?.children ?? children).replace(/\n$/, '');

        if (lang === 'diff' || lang === 'patch') {
          return (
            <div className="my-2 overflow-hidden rounded-md border border-border bg-card text-foreground not-prose select-text">
              {renderDiffContent(codeString)}
            </div>
          );
        }

        const blockId = `${lang}-${codeString.slice(0, 16)}`;
        const isCopied = codeActions.copiedBlockId === blockId;
        const canReviewInEditor =
          !hasStructuredPatches &&
          EDITOR_SNIPPET_LANGS.has(lang) &&
          Boolean(codeActions.onProposeDiff || codeActions.onInsertAtCursor);
        const reviewActionLabel = codeActions.hasSelection
          ? 'Replace Selection'
          : 'Review in Editor';

        return (
          <div className="my-2 overflow-hidden rounded-md border border-border bg-card text-foreground not-prose select-text">
            <div className="flex items-center justify-between border-b border-border bg-muted/40 px-2.5 py-1 text-11 select-none">
              <span className="font-mono text-11 text-muted-foreground">{lang}</span>
              <div className="flex items-center gap-1">
                {codeActions.onCopyCode && (
                  <button
                    type="button"
                    onClick={() => codeActions.onCopyCode?.(codeString, blockId)}
                    className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                    title={isCopied ? 'Copied snippet' : 'Copy snippet'}
                    aria-label={isCopied ? 'Copied snippet' : 'Copy snippet'}
                  >
                    {isCopied ? (
                      <Check className="size-3 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3" aria-hidden="true" />
                    )}
                  </button>
                )}
                {canReviewInEditor && (
                  <button
                    type="button"
                    onClick={() => {
                      if (codeActions.onProposeDiff) {
                        codeActions.onProposeDiff(codeString);
                      } else {
                        codeActions.onInsertAtCursor?.(codeString);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-11 font-medium text-ai bg-ai/10 hover:bg-ai/15 transition-colors cursor-pointer"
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
              className="m-0 overflow-x-auto border-0 bg-transparent p-2.5 font-mono text-12 leading-relaxed text-foreground whitespace-pre-wrap break-words"
            >
              <code>{codeString}</code>
            </pre>
          </div>
        );
      };
    }

    return components;
  }, [citationLookup, isStreaming, codeActions, hasStructuredPatches]);

  const segments = useMemo(
    () => groupPartsChronologically(effectiveParts),
    [effectiveParts],
  );

  if (isUser) {
    const hasAttachments = Boolean(
      message.attachments && message.attachments.length > 0,
    );
    const rawContent = message.content || '';
    const displayContent =
      hasAttachments && /^\[Attached \d+ file\(s\)\]$/.test(rawContent.trim())
        ? ''
        : rawContent;
    const hasContent = Boolean(displayContent.trim().length > 0);

    return (
      <div
        className={cn(
          'flex flex-col w-full items-end gap-1.5',
          compact && 'text-13',
        )}
      >
        {hasAttachments && <AttachmentChips attachments={message.attachments!} />}
        {(hasContent || !hasAttachments) && (
          <div
            className={cn(
              compact
                ? 'max-w-[min(92%,65ch)] rounded-md border border-border/70 bg-muted px-3 py-2 font-normal text-foreground leading-relaxed'
                : 'max-w-[min(85%,56ch)] bg-muted/85 text-foreground rounded-lg rounded-br-sm px-3.5 py-2.5',
            )}
          >
            <p
              className={cn(
                compact ? 'text-13' : 'text-14',
                'leading-relaxed whitespace-pre-wrap break-words',
              )}
            >
              {displayContent}
            </p>
          </div>
        )}
      </div>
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
            className="size-3 animate-spin motion-reduce:animate-none text-ai shrink-0"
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
                      ? 'prose prose-sm dark:prose-invert min-w-0 max-w-full overflow-x-hidden text-13 space-y-2 break-words select-text [&>p]:leading-relaxed [&>ul]:pl-4 [&>ol]:pl-4 [&_code]:font-mono [&_code]:text-11 [&_pre:not([data-code-body])]:p-2.5 [&_pre:not([data-code-body])]:rounded-md [&_pre:not([data-code-body])]:bg-background/80 [&_pre:not([data-code-body])]:border [&_pre:not([data-code-body])]:border-border'
                      : 'min-w-0 max-w-full overflow-x-hidden space-y-2.5 break-words select-text',
                  )}
                >
                  {renderMarkdown(
                    preprocessCitationMarkdown(part.text, {
                      byIndex: citationLookup.byIndex,
                      isStreaming: Boolean(part.streaming && isStreaming),
                    }),
                    { components: citationMarkdownComponents },
                  )}
                  {part.streaming && isStreaming && (
                    <span
                      className="inline-block w-1.5 h-3.5 bg-ai ml-0.5 animate-pulse motion-reduce:animate-none align-text-bottom"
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
                />
              );

            case 'widgets':
              return (
                <WidgetsPart
                  key={`widgets-${idx}`}
                  widgets={part.widgets}
                  onReviewEditorPatch={onReviewEditorPatch}
                  onApplyAllEditorPatches={onApplyAllEditorPatches}
                />
              );

            case 'sources':
              return (
                <SourcesPart key={`sources-${idx}`} sources={part.sources} />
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
          message.stopReason !== 'interrupted' && (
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
