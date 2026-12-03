import { useCallback, useContext } from 'react';
import { QueryClientContext, type QueryClient } from '@tanstack/react-query';
import { fluxTransport } from '../transport/flux';
import { deleteSession } from '../transport/sessions';
import type {
  FluxMessage,
  MessageAttachment,
  RevertibleTurnWidget,
} from '../types/message';
import { aiNotify } from './notify';
import { invalidateWorkspaceAfterRevert } from './queries';

export interface RevertSpanSummary {
  readonly traceIds: readonly string[];
  readonly mutationCount: number;
  readonly restoredPrompt: string;
  readonly restoredAttachments: readonly MessageAttachment[];
}

function extractRevertWidgetsFromMessage(
  msg: FluxMessage,
): RevertibleTurnWidget[] {
  const found: RevertibleTurnWidget[] = [];
  const seenTraces = new Set<string>();

  const pushIfNew = (w: RevertibleTurnWidget) => {
    const tid = w.data?.traceId?.trim();
    if (tid && !seenTraces.has(tid)) {
      seenTraces.add(tid);
      found.push(w);
    }
  };

  for (const part of msg.parts) {
    if (part.type === 'widgets') {
      for (const w of part.widgets) {
        if (w.type === 'revertible_turn') pushIfNew(w);
      }
    }
  }
  if (msg.widgets) {
    for (const w of msg.widgets) {
      if (w.type === 'revertible_turn') pushIfNew(w);
    }
  }
  return found;
}

/**
 * Inspects `messages.slice(fromIndex)` and extracts all `traceId`s and mutation counts
 * that would be rolled back when rewinding to before `messages[fromIndex]`.
 */
export function collectRevertSpanFromIndex(
  messages: readonly FluxMessage[],
  fromIndex: number,
): RevertSpanSummary {
  const targetMsg = messages[fromIndex];
  const rawPrompt = targetMsg?.role === 'user' ? targetMsg.content : '';
  const cleanPrompt = /^\[Attached \d+ file\(s\)\]$/.test(rawPrompt.trim())
    ? ''
    : rawPrompt;

  const traceIds: string[] = [];
  const seen = new Set<string>();
  let mutationCount = 0;

  for (let i = Math.max(0, fromIndex); i < messages.length; i++) {
    const widgets = extractRevertWidgetsFromMessage(messages[i]);
    for (const w of widgets) {
      const tid = w.data.traceId.trim();
      if (!tid || seen.has(tid)) continue;
      seen.add(tid);
      traceIds.push(tid);
      mutationCount += w.data.items?.length || w.data.count || 0;
    }
  }

  return {
    traceIds,
    mutationCount,
    restoredPrompt: cleanPrompt,
    restoredAttachments:
      targetMsg?.role === 'user' && Array.isArray(targetMsg.attachments)
        ? targetMsg.attachments
        : [],
  };
}

export interface ExecuteUndoToMessageOptions {
  messages: readonly FluxMessage[];
  targetMessageIndex: number;
  chatId?: string | null;
  spaceId?: string | null;
  revertWorkspaceChanges?: boolean;
  queryClient?: QueryClient | null;
}

export interface ExecuteUndoToMessageResult {
  readonly keptMessageCount: number;
  readonly sessionDeleted: boolean;
  readonly restoredPrompt: string;
  readonly restoredAttachments: readonly MessageAttachment[];
  readonly revertedCount: number;
}

/**
 * Rewinds conversation back to before `messages[targetMessageIndex]` and optionally
 * executes LIFO Saga compensation for all AI workspace mutations from that point onward.
 */
export async function executeUndoToUserMessage({
  messages,
  targetMessageIndex,
  chatId,
  spaceId,
  revertWorkspaceChanges = true,
  queryClient,
}: ExecuteUndoToMessageOptions): Promise<ExecuteUndoToMessageResult> {
  const span = collectRevertSpanFromIndex(messages, targetMessageIndex);
  const traceIdsToRevert = revertWorkspaceChanges ? [...span.traceIds] : [];
  let revertedCount = 0;

  // Case 1: Undoing the very first message (`targetMessageIndex === 0`) or unsaved draft thread
  if (targetMessageIndex <= 0 || !chatId) {
    for (const tid of [...traceIdsToRevert].reverse()) {
      const res = await fluxTransport.revertTurn(tid, spaceId);
      revertedCount += res.reverted_count || 0;
    }
    if (chatId) {
      try {
        await deleteSession(chatId);
      } catch (_delErr) {
        // Ignore if session was not persisted yet
      }
    }
    invalidateWorkspaceAfterRevert(queryClient, spaceId);
    return {
      keptMessageCount: 0,
      sessionDeleted: Boolean(chatId),
      restoredPrompt: span.restoredPrompt,
      restoredAttachments: span.restoredAttachments,
      revertedCount,
    };
  }

  // Case 2: Rewinding to an earlier turn boundary (`targetMessageIndex > 0`)
  const ckptRes = await fluxTransport.listCheckpoints(chatId, spaceId, 50);
  const candidates = (ckptRes.checkpoints ?? []).filter(
    (c) => c.message_count > 0 && c.message_count <= targetMessageIndex,
  );
  // `checkpoints` are newest-first; pick exact match or highest `<= targetMessageIndex`
  const exact = candidates.find((c) => c.message_count === targetMessageIndex);
  const bestCkpt =
    exact ??
    candidates.reduce<(typeof candidates)[number] | undefined>(
      (best, cur) =>
        !best || cur.message_count > best.message_count ? cur : best,
      undefined,
    );

  if (bestCkpt) {
    const rewound =
      traceIdsToRevert.length > 0
        ? await fluxTransport.rewindThread(
            chatId,
            bestCkpt.checkpoint_id,
            spaceId,
            traceIdsToRevert,
          )
        : await fluxTransport.rewindThread(
            chatId,
            bestCkpt.checkpoint_id,
            spaceId,
          );
    invalidateWorkspaceAfterRevert(queryClient, spaceId);
    return {
      keptMessageCount: rewound.message_count,
      sessionDeleted: false,
      restoredPrompt: span.restoredPrompt,
      restoredAttachments: span.restoredAttachments,
      revertedCount: rewound.reverted_count || 0,
    };
  }

  // Fallback when checkpoint snapshot is unavailable (e.g. aborted stream): still revert DB changes
  for (const tid of [...traceIdsToRevert].reverse()) {
    const res = await fluxTransport.revertTurn(tid, spaceId);
    revertedCount += res.reverted_count || 0;
  }
  invalidateWorkspaceAfterRevert(queryClient, spaceId);
  return {
    keptMessageCount: targetMessageIndex,
    sessionDeleted: false,
    restoredPrompt: span.restoredPrompt,
    restoredAttachments: span.restoredAttachments,
    revertedCount,
  };
}

export interface UseUndoToMessageOptions {
  messages: readonly FluxMessage[];
  chatId?: string | null;
  spaceId?: string | null;
  trimMessages: (keepCount: number) => void;
  resetThread: () => void;
  onSessionReset?: () => void;
  onRestorePrompt: (prompt: string) => void;
  onRestoreAttachments?: (attachments: readonly MessageAttachment[]) => void;
}

export function useUndoToMessage({
  messages,
  chatId,
  spaceId,
  trimMessages,
  resetThread,
  onSessionReset,
  onRestorePrompt,
  onRestoreAttachments,
}: UseUndoToMessageOptions) {
  const queryClient = useContext(QueryClientContext);

  return useCallback(
    async (
      targetMessageIndex: number,
      revertWorkspaceChanges = true,
    ): Promise<boolean> => {
      try {
        const res = await executeUndoToUserMessage({
          messages,
          targetMessageIndex,
          chatId,
          spaceId,
          revertWorkspaceChanges,
          queryClient,
        });

        if (res.keptMessageCount <= 0) {
          resetThread();
          onSessionReset?.();
        } else {
          trimMessages(res.keptMessageCount);
        }

        if (res.restoredPrompt) {
          onRestorePrompt(res.restoredPrompt);
        }
        if (res.restoredAttachments.length > 0) {
          onRestoreAttachments?.(res.restoredAttachments);
        }
        return true;
      } catch (err: unknown) {
        aiNotify.error('Could not undo message', err, 'ai-undo-message');
        return false;
      }
    },
    [
      messages,
      chatId,
      spaceId,
      queryClient,
      trimMessages,
      resetThread,
      onSessionReset,
      onRestorePrompt,
      onRestoreAttachments,
    ],
  );
}
