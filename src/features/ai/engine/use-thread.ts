'use client';

import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { getSession } from '../transport/sessions';
import type { TurnContext, TurnMode } from '../types/context';
import type { HitlDecision } from '../types/message';
import type { SpaceType } from '@/shared/types/space.types';
import type { ThreadEngine, ThreadEngineCallbacks } from './engine.port';
import { mapStoredMessagesToFlux } from './history';
import { aiNotify } from './notify';
import { threadPool } from './pool';
import { invalidateAiSessions } from './queries';

export interface UseAiThreadOptions {
  threadKey: string;
  chatId?: string | null;
  spaceId?: string | null;
  spaceType: SpaceType;
  mode?: TurnMode;
  onChatIdAssigned?: (chatId: string, title?: string) => void;
  onSessionNotFound?: () => void;
}

export function useAiThread({
  threadKey,
  chatId = null,
  spaceId = null,
  spaceType,
  mode = 'chat',
  onChatIdAssigned,
  onSessionNotFound,
}: UseAiThreadOptions) {
  const queryClient = useContext(QueryClientContext);

  const latestRef = useRef({
    threadKey,
    spaceId,
    spaceType,
    queryClient,
    onChatIdAssigned,
    onSessionNotFound,
  });
  useEffect(() => {
    latestRef.current = {
      threadKey,
      spaceId,
      spaceType,
      queryClient,
      onChatIdAssigned,
      onSessionNotFound,
    };
  });

  const engineCallbacks = useMemo<ThreadEngineCallbacks>(
    () => ({
      onChatCreated: (newChatId, title) => {
        const {
          threadKey: currentKey,
          spaceId: currentSpaceId,
          queryClient: qc,
          onChatIdAssigned: onAssigned,
        } = latestRef.current;
        threadPool.rebind(currentKey, newChatId);
        if (qc) {
          invalidateAiSessions(qc, currentSpaceId);
        }
        onAssigned?.(newChatId, title);
      },
      onTurnSettled: (_settledChatId, settledSpaceId) => {
        const { spaceId: currentSpaceId, queryClient: qc } = latestRef.current;
        if (qc) {
          invalidateAiSessions(qc, settledSpaceId ?? currentSpaceId);
        }
      },
    }),
    [],
  );

  const engine = threadPool.getOrCreate(threadKey, {
    chatId,
    spaceId,
    spaceType,
    mode,
    callbacks: engineCallbacks,
  });

  const prevEngineRef = useRef<ThreadEngine | null>(null);
  useEffect(() => {
    const snap = engine.getSnapshot();
    const isWarmSwitch =
      prevEngineRef.current !== engine &&
      snap.messages.length > 0 &&
      Boolean(snap.spaceId);
    const hasPersistedChatSpace =
      Boolean(chatId) && snap.chatId === chatId && Boolean(snap.spaceId);
    prevEngineRef.current = engine;

    engine.setMeta({
      chatId,
      mode,
      spaceType,
      callbacks: engineCallbacks,
      ...(isWarmSwitch || hasPersistedChatSpace ? {} : { spaceId }),
    });
  }, [engine, chatId, spaceId, spaceType, mode, engineCallbacks]);

  const subscribe = useCallback(
    (onStoreChange: () => void) => engine.subscribe(onStoreChange),
    [engine],
  );
  const getSnapshot = useCallback(() => engine.getSnapshot(), [engine]);

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  // Hydrate persisted history ONLY when opening an existing chat whose engine
  // does not already hold fresh messages in memory (eliminates post-stream flash).
  const hydratedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const snap = engine.getSnapshot();
    const targetKey = chatId ? `chat:${chatId}` : null;

    if (!targetKey) {
      hydratedKeyRef.current = null;
      return;
    }

    if (hydratedKeyRef.current === targetKey) {
      return;
    }

    if (snap.messages.length > 0 && snap.chatId === chatId) {
      hydratedKeyRef.current = targetKey;
      return;
    }

    if (snap.isStreaming) {
      return;
    }

    let cancelled = false;
    hydratedKeyRef.current = targetKey;
    engine.setLoadingHistory(true);

    getSession(chatId!)
      .then((session) => {
        if (cancelled) return;
        const resolvedChatId = session.id || chatId!;
        const resolvedSpaceId = session.spaceId ?? spaceId;
        engine.hydrateMessages(
          mapStoredMessagesToFlux(session.messages || []),
          {
            chatId: resolvedChatId,
            title: session.title || 'Chat',
            spaceId: resolvedSpaceId,
            spaceType: session.spaceType,
            documentIds: session.documentIds ?? [],
          },
        );
        void engine.reattachIfRunning(resolvedChatId, resolvedSpaceId);
      })
      .catch(() => {
        if (cancelled) return;
        engine.setLoadingHistory(false);
        if (latestRef.current.onSessionNotFound) {
          latestRef.current.onSessionNotFound();
        } else {
          aiNotify.error('Could not load chat', undefined, 'ai-load-chat');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [engine, chatId, spaceId]);

  const send = useCallback(
    async (text: string, context?: TurnContext) => {
      await engine.send(text, context);
    },
    [engine],
  );

  const resume = useCallback(
    async (decision: HitlDecision | HitlDecision[]) => {
      await engine.resume(decision);
    },
    [engine],
  );

  const stop = useCallback(async () => {
    await engine.stop();
  }, [engine]);

  const retry = useCallback(async () => {
    await engine.retry();
  }, [engine]);

  const clearError = useCallback(() => {
    engine.clearError();
  }, [engine]);

  const reset = useCallback(
    (options?: { keepMeta?: boolean }) => {
      hydratedKeyRef.current = null;
      engine.reset(options);
    },
    [engine],
  );

  const trimMessages = useCallback(
    (count: number) => {
      const cur = engine.getSnapshot();
      engine.hydrateMessages(
        [...cur.messages.slice(0, Math.max(0, count))],
        { chatId: cur.chatId, spaceId: cur.spaceId },
      );
    },
    [engine],
  );

  return {
    ...snapshot,
    send,
    resume,
    stop,
    retry,
    clearError,
    reset,
    trimMessages,
  };
}
