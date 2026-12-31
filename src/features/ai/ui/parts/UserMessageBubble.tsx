'use client';

import { Button } from '@/shared/components/ui/button';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2, Undo2 } from 'lucide-react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { getFileCategoryMeta } from '../../context/source.port';
import type { FluxMessage, MessageAttachment } from '../../types/message';

function splitLeadingQuote(text: string): {
  quote: string | null;
  pageLabel: string | null;
  body: string;
} {
  const match = text.match(
    /^>\s*"([\s\S]+?)"(?:\s*\((p\.\s*\d+)\))?\s*(?:\n\n([\s\S]*))?$/,
  );
  if (!match) return { quote: null, pageLabel: null, body: text };
  return {
    quote: match[1].trim(),
    pageLabel: match[2] ?? null,
    body: (match[3] ?? '').trim(),
  };
}

function formatRelativeTimestamp(iso?: string): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function AttachmentChips({
  attachments,
}: {
  attachments: MessageAttachment[];
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2 my-1">
      {attachments.map((att, idx) => {
        if (att.sourceType === 'image' && att.imageDataUrl) {
          return (
            <div
              key={att.id || idx}
              className="relative overflow-hidden rounded-md border border-border bg-card max-w-[240px] max-h-[180px]"
            >
              <img
                src={att.imageDataUrl}
                alt={att.name}
                className="block max-w-[240px] max-h-[180px] object-cover"
              />
            </div>
          );
        }

        const meta = getFileCategoryMeta(att);
        const Icon = meta.icon;

        return (
          <div
            key={att.id || idx}
            className="group relative flex items-center gap-2.5 px-3 py-2 rounded-md bg-card border border-border hover:bg-muted/40 transition-colors max-w-[340px] select-none"
          >
            <div className="size-8 rounded-md flex items-center justify-center shrink-0 border border-border/60 bg-muted/40">
              <Icon
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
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
                    <span
                      aria-hidden="true"
                      className="text-muted-foreground/60"
                    >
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

export interface UserMessageBubbleProps {
  message: FluxMessage;
  compact?: boolean;
  isStreaming?: boolean;
  affectedMutationCount?: number;
  onUndo?: (revertWorkspaceChanges?: boolean) => Promise<boolean | void> | void;
}

export function UserMessageBubble({
  message,
  compact = false,
  isStreaming = false,
  affectedMutationCount = 0,
  onUndo,
}: UserMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [revertChanges, setRevertChanges] = useState(true);
  const [isUndoing, setIsUndoing] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const hasAttachments = Boolean(
    message.attachments && message.attachments.length > 0,
  );
  const rawContent = message.content || '';
  const displayContent =
    hasAttachments && /^\[Attached \d+ file\(s\)\]$/.test(rawContent.trim())
      ? ''
      : rawContent;
  const hasContent = displayContent.trim().length > 0;
  const relativeTime = formatRelativeTimestamp(message.createdAt);

  const handleCopy = useCallback(async () => {
    if (!displayContent) return;
    try {
      await navigator.clipboard.writeText(displayContent);
    } catch (_clipErr) {
      // Clipboard API may be unavailable in non-secure contexts
      return;
    }
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
  }, [displayContent]);

  const runUndo = useCallback(
    async (shouldRevertWorkspace: boolean) => {
      if (!onUndo || isUndoing || isStreaming) return;
      setIsUndoing(true);
      try {
        const res = await onUndo(shouldRevertWorkspace);
        if (res !== false) {
          setConfirmOpen(false);
        }
      } finally {
        setIsUndoing(false);
      }
    },
    [onUndo, isUndoing, isStreaming],
  );

  const keepToolbarVisible = confirmOpen || isUndoing || copied;

  const undoTriggerButton = (
    <Button variant="ghost" size="icon-xs"
      type="button"
      disabled={isStreaming || isUndoing}
      onClick={
        affectedMutationCount > 0
          ? undefined
          : () => void runUndo(true)
      }
      aria-label={
        affectedMutationCount > 0
          ? `Undo from this message (${affectedMutationCount} workspace ${affectedMutationCount === 1 ? 'change' : 'changes'})`
          : 'Undo from this message'
      }
      title={
        affectedMutationCount > 0
          ? `Undo from here (${affectedMutationCount} workspace ${affectedMutationCount === 1 ? 'change' : 'changes'})`
          : 'Undo from here'
      }
      className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/70 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      {isUndoing ? (
        <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none shrink-0" aria-hidden="true" />
      ) : (
        <Undo2 className="size-3.5 shrink-0" aria-hidden="true" />
      )}
    </Button>
  );

  return (
    <div
      className={cn(
        'group/user-msg relative flex flex-col w-full items-end gap-1',
        compact && 'text-13',
      )}
    >
      {hasAttachments && (
        <AttachmentChips attachments={message.attachments!} />
      )}

      {(hasContent || !hasAttachments) && (() => {
        const parsed = splitLeadingQuote(displayContent);
        return (
          <div
            className={cn(
              compact
                ? 'max-w-[min(92%,65ch)] rounded-md border border-ai/15 bg-ai/10 px-3 py-2 font-normal text-foreground leading-relaxed'
                : 'max-w-[min(85%,56ch)] bg-ai/10 text-foreground rounded-lg rounded-br-sm px-3.5 py-2.5',
            )}
          >
            {parsed.quote && (
              <div className="mb-2 rounded-sm border border-border/60 bg-background/60 px-2.5 py-1.5 text-12 text-muted-foreground">
                {parsed.pageLabel && (
                  <span className="mr-1.5 font-medium text-foreground/70 tabular-nums">
                    {parsed.pageLabel}
                  </span>
                )}
                <span className="italic">&ldquo;{parsed.quote}&rdquo;</span>
              </div>
            )}
            {(parsed.body || !parsed.quote) && (
              <p
                className={cn(
                  compact ? 'text-13' : 'text-14',
                  'leading-relaxed whitespace-pre-wrap break-words',
                )}
              >
                {parsed.quote ? parsed.body : displayContent}
              </p>
            )}
          </div>
        );
      })()}

      {(hasContent || onUndo || relativeTime) && (
        <div
          className={cn(
            'absolute top-full right-0 z-10 flex h-6 items-center justify-end gap-1 pt-0.5 px-0.5 select-none transition-opacity duration-150',
            keepToolbarVisible
              ? 'opacity-100 pointer-events-auto'
              : '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:pointer-events-none group-hover/user-msg:opacity-100 group-hover/user-msg:pointer-events-auto group-focus-within/user-msg:opacity-100 group-focus-within/user-msg:pointer-events-auto',
          )}
        >
          {relativeTime && (
            <span className="text-11 text-muted-foreground tabular-nums mr-1">
              {relativeTime}
            </span>
          )}

          {hasContent && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-xs"
                  type="button"
                  onClick={() => void handleCopy()}
                  aria-label={copied ? 'Copied message' : 'Copy message'}
                  className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {copied ? (
                    <Check
                      className="size-3.5 text-success shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={4}>
                {copied ? 'Copied' : 'Copy message'}
              </TooltipContent>
            </Tooltip>
          )}

          {onUndo &&
            (affectedMutationCount > 0 ? (
              <Popover
                open={confirmOpen}
                onOpenChange={(next) => {
                  if (isUndoing) return;
                  if (next) setRevertChanges(true);
                  setConfirmOpen(next);
                }}
              >
                <PopoverTrigger asChild>{undoTriggerButton}</PopoverTrigger>
                <PopoverContent
                  align="end"
                  sideOffset={6}
                  className="w-72 p-3 space-y-2.5"
                >
                  <div className="space-y-1">
                    <p className="text-12 font-medium text-foreground">
                      Undo from this message?
                    </p>
                    <p className="text-11 text-muted-foreground leading-relaxed">
                      Rewinds the conversation to this point and restores your
                      message to the input box.
                    </p>
                  </div>

                  <label className="flex items-start gap-2 rounded-md border border-border/70 bg-muted/40 px-2.5 py-2 cursor-pointer select-none">
                    <Checkbox
                      checked={revertChanges}
                      disabled={isUndoing}
                      onCheckedChange={(val) => setRevertChanges(val === true)}
                      className="mt-0.5 size-3.5 shrink-0"
                    />
                    <span className="text-11 text-foreground leading-snug">
                      Revert {affectedMutationCount} workspace{' '}
                      {affectedMutationCount === 1 ? 'change' : 'changes'}{' '}
                      created after this message
                    </span>
                  </label>

                  <div className="flex items-center justify-end gap-1.5 pt-0.5">
                    <Button variant="ghost" size="sm"
                      type="button"
                      disabled={isUndoing}
                      onClick={() => setConfirmOpen(false)}
                      className="h-auto px-2.5 py-1 rounded-md text-11 font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      Cancel
                    </Button>
                    <Button size="sm"
                      type="button"
                      disabled={isUndoing}
                      onClick={() => void runUndo(revertChanges)}
                      className="h-auto has-[>svg]:px-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-11 font-medium bg-foreground text-background hover:bg-foreground/90 disabled:opacity-50 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      {isUndoing && (
                        <Loader2
                          className="size-3 animate-spin motion-reduce:animate-none shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {revertChanges ? 'Undo & revert' : 'Rewind chat'}
                      </span>
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            ) : (
              undoTriggerButton
            ))}
        </div>
      )}
    </div>
  );
}
