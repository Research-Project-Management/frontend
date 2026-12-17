'use client';

import { Button } from '@/shared/components/ui/button';
import React, { useContext, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { History, Loader2 } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { formatAiError } from '../../engine/notify';
import {
  fluxTransport,
  invalidateWorkspaceAfterRevert,
} from '../../engine/queries';
import { collectRevertSpanFromIndex } from '../../engine/turn-rewind';
import type { FluxMessage } from '../../types/message';

export interface RewindCheckpointItem {
  checkpoint_id: string;
  parent_checkpoint_id?: string | null;
  created_at?: string | null;
  step?: number | null;
  message_count: number;
  route?: string | null;
  preview: string;
}

export interface RewindMenuProps {
  chatId: string;
  spaceId?: string | null;
  messages?: readonly FluxMessage[];
  disabled?: boolean;
  onRewound?: (messageCount: number) => void;
}

/** Deduplicate LangGraph step snapshots down to newest checkpoint per distinct message_count. */
function dedupeByTurnBoundary(
  checkpoints: RewindCheckpointItem[],
): RewindCheckpointItem[] {
  const seenCounts = new Set<number>();
  const result: RewindCheckpointItem[] = [];
  for (const ckpt of checkpoints) {
    if (ckpt.message_count <= 0) continue;
    if (seenCounts.has(ckpt.message_count)) continue;
    seenCounts.add(ckpt.message_count);
    result.push(ckpt);
  }
  return result;
}

export function RewindMenu({
  chatId,
  spaceId,
  messages,
  disabled = false,
  onRewound,
}: RewindMenuProps) {
  const queryClient = useContext(QueryClientContext);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rewindingId, setRewindingId] = useState<string | null>(null);
  const [items, setItems] = useState<RewindCheckpointItem[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled && nextOpen) return;
    setOpen(nextOpen);
    if (!nextOpen) return;

    setLoading(true);
    setErrorMsg('');
    void fluxTransport
      .listCheckpoints(chatId, spaceId, 20)
      .then((res) => {
        setItems(dedupeByTurnBoundary(res.checkpoints ?? []));
      })
      .catch((err: unknown) => {
        setItems([]);
        setErrorMsg(formatAiError(err, 'Could not load checkpoints.'));
      })
      .finally(() => {
        setLoading(false);
      });
  };

  const handleRewind = async (ckpt: RewindCheckpointItem) => {
    if (rewindingId) return;
    setRewindingId(ckpt.checkpoint_id);
    setErrorMsg('');
    try {
      const span = messages
        ? collectRevertSpanFromIndex(messages, ckpt.message_count)
        : null;
      const traceIds =
        span && span.traceIds.length > 0 ? [...span.traceIds] : undefined;
      const res = traceIds
        ? await fluxTransport.rewindThread(
            chatId,
            ckpt.checkpoint_id,
            spaceId,
            traceIds,
          )
        : await fluxTransport.rewindThread(
            chatId,
            ckpt.checkpoint_id,
            spaceId,
          );
      if (traceIds?.length || res.reverted_count > 0) {
        invalidateWorkspaceAfterRevert(queryClient, spaceId);
      }
      setOpen(false);
      onRewound?.(res.message_count);
    } catch (err: unknown) {
      setErrorMsg(formatAiError(err, 'Could not rewind conversation.'));
    } finally {
      setRewindingId(null);
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm"
          type="button"
          disabled={disabled}
          aria-label="Rewind conversation"
          className="h-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50 transition-colors cursor-pointer rounded px-2 py-1 hover:bg-muted/60 outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <History className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Rewind</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-72 p-2 space-y-1.5 text-xs"
      >
        <div className="px-1 pb-1.5 border-b border-border/50 space-y-0.5">
          <div className="flex items-center justify-between">
            <span className="text-11 font-semibold text-foreground">
              Conversation checkpoints
            </span>
            {loading && (
              <Loader2
                className="size-3 text-muted-foreground animate-spin motion-reduce:animate-none shrink-0"
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        {errorMsg && (
          <p className="px-1 py-0.5 text-11 text-destructive">{errorMsg}</p>
        )}

        {!loading && !errorMsg && items.length === 0 && (
          <p className="px-1 py-2 text-11 text-muted-foreground">
            No earlier checkpoints in this conversation.
          </p>
        )}

        {items.length > 0 && (
          <ul className="max-h-60 overflow-y-auto space-y-1">
            {items.map((ckpt) => {
              const isBusy = rewindingId === ckpt.checkpoint_id;
              return (
                <li key={ckpt.checkpoint_id}>
                  <Button variant="ghost"
                    type="button"
                    disabled={Boolean(rewindingId)}
                    onClick={() => {
                      void handleRewind(ckpt);
                    }}
                    className="h-auto font-normal whitespace-normal text-inherit text-[length:inherit] w-full text-left flex items-start justify-between gap-2 rounded px-2 py-1.5 hover:bg-muted/70 disabled:opacity-50 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-foreground">
                        {ckpt.preview ||
                          `Turn (${ckpt.message_count} messages)`}
                      </p>
                      <p className="text-11 text-muted-foreground mt-0.5">
                        {ckpt.message_count}{' '}
                        {ckpt.message_count === 1 ? 'message' : 'messages'}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 shrink-0 text-11 text-muted-foreground mt-0.5">
                      {isBusy && (
                        <Loader2
                          className="size-3 text-muted-foreground animate-spin motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                      )}
                      <span>Restore</span>
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
