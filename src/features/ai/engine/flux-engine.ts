import { fluxTransport } from '../transport/flux';
import type { AiTransportPort, StreamResult } from '../transport/transport.port';
import type { TurnContext, TurnMode } from '../types/context';
import type { AiStreamEvent } from '../types/event';
import type { FluxMessage, HitlDecision } from '../types/message';
import type { ThreadStatus } from '../types/session';
import type { SpaceType } from '@/shared/types/space.types';
import type {
  ThreadEngine,
  ThreadEngineCallbacks,
  ThreadEngineInit,
  ThreadSnapshot,
} from './engine.port';
import {
  createFrameBatcher,
  normalizeStreamError,
  type FrameBatcher,
} from './frame-batcher';
import {
  collectPendingInterrupts,
  createMessageId,
  createStreamTurnState,
  finalizeStreamTurn,
  reduceStreamEvent,
  transitionHitlParts,
  type StreamTurnState,
} from './stream-reducer';

export {
  createStreamTurnState,
  finalizeStreamTurn,
  reduceStreamEvent,
  type StreamTurnState,
};

const isAbortError = (err: unknown): boolean =>
  err instanceof Error && err.name === 'AbortError';

const isHighFrequencyEvent = (ev: AiStreamEvent): boolean =>
  ev.type === 'text-delta' || ev.type === 'reasoning-delta';

export class FluxThreadEngine implements ThreadEngine {
  private readonly transport: AiTransportPort;
  private readonly listeners = new Set<() => void>();

  private threadKey: string;
  private chatId: string | null;
  private title = '';
  private activeAgent: string | null = null;
  private isLoadingHistory = false;
  private isStreamingTurn = false;
  private isCancelling = false;
  private error: Error | null = null;
  private mode: TurnMode;
  private spaceId: string | null;
  private spaceType: SpaceType;
  private documentIds: string[];
  private callbacks?: ThreadEngineCallbacks;

  private messages: readonly FluxMessage[] = [];
  private lastSubmitted?: { text: string; context?: TurnContext };
  private pendingHitlDecisionType: 'approve' | 'reject' = 'approve';
  private abortController: AbortController | null = null;
  private activeStreamPromise: Promise<void> | null = null;
  private activeRunId = 0;
  private cachedSnapshot: ThreadSnapshot;
  private readonly batcher: FrameBatcher;

  constructor(
    init: ThreadEngineInit,
    transport: AiTransportPort = fluxTransport,
    batcher: FrameBatcher = createFrameBatcher(),
  ) {
    this.transport = transport;
    this.batcher = batcher;
    this.threadKey = init.threadKey;
    this.chatId = init.chatId ?? null;
    this.spaceId = init.spaceId ?? null;
    this.spaceType = init.spaceType;
    this.mode = init.mode ?? 'chat';
    this.documentIds = init.documentIds ? [...init.documentIds] : [];
    this.callbacks = init.callbacks;
    this.cachedSnapshot = this.buildSnapshot();
  }

  getSnapshot(): ThreadSnapshot {
    return this.cachedSnapshot;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async send(text: string, context?: TurnContext): Promise<void> {
    const trimmed = text.trim();
    const attachments = context?.attachments;
    if (!trimmed && !attachments?.length) return;

    if (context?.spaceId !== undefined) this.spaceId = context.spaceId ?? null;
    if (context?.spaceType) this.spaceType = context.spaceType;
    if (context?.chatId !== undefined) this.chatId = context.chatId ?? null;
    if (context?.mode) this.mode = context.mode;
    if (context?.documentIds) this.documentIds = [...context.documentIds];

    const effectiveContent = trimmed || `[Attached ${attachments?.length ?? 0} file(s)]`;
    this.lastSubmitted = { text: effectiveContent, context };
    this.error = null;
    this.isCancelling = false;

    const userMsg: FluxMessage = {
      id: createMessageId(),
      role: 'user',
      content: effectiveContent,
      parts: [{ type: 'text', text: effectiveContent, streaming: false }],
      ...(attachments?.length ? { attachments } : {}),
    };
    this.messages = [...this.messages, userMsg];

    const outgoing = this.messages.map(({ role, content, attachments: att }) => ({
      role,
      content,
      attachments: att,
    }));
    const ctx = context ?? {
      mode: this.mode,
      spaceId: this.spaceId,
      spaceType: this.spaceType,
      chatId: this.chatId,
      documentIds: this.documentIds,
    };

    await this.runStreamTurn((signal) =>
      this.transport.stream({
        messages: outgoing,
        context: {
          ...ctx,
          mode: ctx.mode ?? this.mode,
          spaceId: ctx.spaceId !== undefined ? ctx.spaceId : this.spaceId,
          chatId: ctx.chatId !== undefined ? ctx.chatId : this.chatId,
          documentIds: ctx.documentIds !== undefined ? ctx.documentIds : this.documentIds,
        },
        signal,
      }),
    );
  }

  async resume(
    decision: HitlDecision | HitlDecision[],
  ): Promise<void> {
    if (!this.chatId) throw new Error('Cannot resume HITL run without chatId');

    const list = Array.isArray(decision) ? decision : [decision];
    this.pendingHitlDecisionType = list[0]?.decision === 'reject' ? 'reject' : 'approve';
    const wireDecision = {
      decisions: list.map((d) => ({
        type: d.decision,
        ...(d.editedArgs ? { edited_action: { args: d.editedArgs } } : {}),
        ...(d.reason ? { message: d.reason } : {}),
      })),
    };

    this.messages = transitionHitlParts(this.messages, 'pending', 'submitting', list[0]?.reason).messages;
    this.error = null;
    this.rebuildAndNotify();

    const chatId = this.chatId;
    await this.runStreamTurn((signal) =>
      this.transport.resume({
        chatId,
        decision: wireDecision,
        spaceId: this.spaceId,
        spaceType: this.spaceType,
        documentIds: this.documentIds.length > 0 ? this.documentIds : undefined,
        signal,
      }),
    );
  }

  async attach(
    chatId: string,
    opts?: { spaceId?: string | null; afterSeq?: number },
  ): Promise<void> {
    if (!this.transport.follow || this.isStreamingTurn) return;
    this.chatId = chatId;
    if (opts?.spaceId !== undefined) this.spaceId = opts.spaceId;
    const follow = this.transport.follow.bind(this.transport);
    await this.runStreamTurn((signal) =>
      follow({
        chatId,
        spaceId: opts?.spaceId !== undefined ? opts.spaceId : this.spaceId,
        afterSeq: opts?.afterSeq ?? 0,
        signal,
      }),
    );
  }

  async reattachIfRunning(
    chatId: string,
    spaceId?: string | null,
  ): Promise<boolean> {
    if (!this.transport.getThreadState || !this.transport.follow || this.isStreamingTurn) {
      return false;
    }
    try {
      const state = await this.transport.getThreadState(chatId, spaceId);
      if (state.status !== 'running') return false;
      await this.attach(chatId, { spaceId, afterSeq: 0 });
      return true;
    } catch {
      // Best-effort reattach check; hydrated DB history remains visible.
      return false;
    }
  }

  async stop(): Promise<void> {
    if (this.chatId) {
      this.isCancelling = true;
      this.rebuildAndNotify();
      void this.transport.cancel(this.chatId, this.spaceId);
    }
    this.abortController?.abort();
    try {
      await this.activeStreamPromise;
    } finally {
      this.isCancelling = false;
      this.isStreamingTurn = false;
      this.activeAgent = null;
      this.rebuildAndNotify();
    }
  }

  async retry(): Promise<void> {
    if (!this.lastSubmitted) return;
    this.error = null;
    const { text, context } = this.lastSubmitted;
    if (this.messages[this.messages.length - 1]?.role === 'user') {
      this.messages = this.messages.slice(0, -1);
    }
    await this.send(text, context);
  }

  clearError(): void {
    if (!this.error) return;
    this.error = null;
    this.rebuildAndNotify();
  }

  reset(options?: { keepMeta?: boolean }): void {
    this.batcher.cancel();
    this.activeRunId += 1;
    this.abortController?.abort();
    this.abortController = null;
    this.messages = [];
    this.error = null;
    this.activeAgent = null;
    this.isStreamingTurn = false;
    this.isCancelling = false;
    this.isLoadingHistory = false;
    this.lastSubmitted = undefined;
    if (!options?.keepMeta) {
      this.chatId = null;
      this.title = '';
      this.documentIds = [];
    }
    this.rebuildAndNotify();
  }

  setLoadingHistory(loading: boolean): void {
    if (this.isLoadingHistory === loading) return;
    this.isLoadingHistory = loading;
    this.rebuildAndNotify();
  }

  setMeta(meta: {
    chatId?: string | null;
    title?: string;
    spaceId?: string | null;
    spaceType?: SpaceType;
    mode?: TurnMode;
    documentIds?: string[];
    callbacks?: ThreadEngineCallbacks;
  }): void {
    let changed = false;
    if (meta.chatId !== undefined && meta.chatId !== this.chatId) { this.chatId = meta.chatId; changed = true; }
    if (meta.title !== undefined && meta.title !== this.title) { this.title = meta.title; changed = true; }
    if (meta.spaceId !== undefined && meta.spaceId !== this.spaceId) { this.spaceId = meta.spaceId; changed = true; }
    if (meta.spaceType !== undefined && meta.spaceType !== this.spaceType) { this.spaceType = meta.spaceType; changed = true; }
    if (meta.mode !== undefined && meta.mode !== this.mode) { this.mode = meta.mode; changed = true; }
    if (meta.documentIds !== undefined) {
      const docsChanged =
        meta.documentIds.length !== this.documentIds.length ||
        meta.documentIds.some((id, i) => id !== this.documentIds[i]);
      if (docsChanged) { this.documentIds = [...meta.documentIds]; changed = true; }
    }
    if (meta.callbacks !== undefined) this.callbacks = meta.callbacks;
    if (changed) this.rebuildAndNotify();
  }

  hydrateMessages(
    messages: FluxMessage[],
    meta?: {
      chatId?: string | null;
      title?: string;
      spaceId?: string | null;
      spaceType?: SpaceType;
      documentIds?: string[];
    },
  ): void {
    if (meta?.chatId !== undefined) this.chatId = meta.chatId;
    if (meta?.title !== undefined) this.title = meta.title;
    if (meta?.spaceId !== undefined) this.spaceId = meta.spaceId;
    if (meta?.spaceType !== undefined) this.spaceType = meta.spaceType;
    if (meta?.documentIds !== undefined) this.documentIds = [...meta.documentIds];
    this.isLoadingHistory = false;
    this.error = null;
    this.messages = [...messages];
    this.rebuildAndNotify();
  }

  rebindKey(newKey: string): void {
    if (this.threadKey === newKey) return;
    this.threadKey = newKey;
    if (!this.chatId && !newKey.startsWith('draft:')) {
      this.chatId = newKey;
    }
    this.rebuildAndNotify();
  }

  async dispose(): Promise<void> {
    this.batcher.cancel();
    this.activeRunId += 1;
    this.abortController?.abort();
    this.abortController = null;
    this.listeners.clear();
  }

  private async runStreamTurn(
    openStream: (signal: AbortSignal) => Promise<StreamResult>,
  ): Promise<void> {
    const runId = ++this.activeRunId;
    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;
    this.isStreamingTurn = true;
    this.rebuildAndNotify();

    const task = (async () => {
      let turnState = createStreamTurnState();
      let assistantIndex: number | null = null;
      let hasErrored = false;

      const commitAssistant = (msg: FluxMessage) => {
        if (assistantIndex === null) {
          assistantIndex = this.messages.length;
          this.messages = [...this.messages, msg];
        } else {
          const next = [...this.messages];
          next[assistantIndex] = msg;
          this.messages = next;
        }
      };

      const finalizeAssistant = (cancelled = false) => {
        const prev = turnState.message;
        turnState = finalizeStreamTurn(turnState);
        if (cancelled && turnState.message.content.trim() && !turnState.message.stopReason) {
          turnState = {
            ...turnState,
            message: { ...turnState.message, stopReason: 'cancelled' },
          };
        }
        if (turnState.message !== prev && assistantIndex !== null) {
          commitAssistant(turnState.message);
        }
      };

      try {
        let lastSeq = 0;
        let sawDone = false;
        let reconnects = 0;
        const maxReconnects = 2;

        const consumeStream = async (streamResult: StreamResult) => {
          if (runId !== this.activeRunId) return;
          if (streamResult.chatIdHeader) this.handleMetaUpdate({ chatId: streamResult.chatIdHeader });

          for await (const ev of streamResult.events) {
            if (runId !== this.activeRunId || controller.signal.aborted) break;
            if ('seq' in ev && typeof ev.seq === 'number' && ev.seq > lastSeq) {
              lastSeq = ev.seq;
            }
            if (ev.type === 'done') sawDone = true;

            const prev = turnState.message;
            turnState = reduceStreamEvent(turnState, ev);

            if (ev.type === 'meta') {
              this.handleMetaUpdate({ chatId: ev.chatId, title: ev.title, agent: ev.agent });
            } else if (ev.type === 'thinking' && ev.agent) {
              this.handleMetaUpdate({ agent: ev.agent });
            }

            if (turnState.message !== prev) {
              commitAssistant(turnState.message);
              if (isHighFrequencyEvent(ev)) {
                this.scheduleNotify();
              } else {
                this.rebuildAndNotify();
              }
            }
            if (turnState.error) {
              hasErrored = true;
              this.error = normalizeStreamError(turnState.error);
              break;
            }
          }
        };

        let activeStream = await openStream(controller.signal);
        while (true) {
          try {
            await consumeStream(activeStream);
            break;
          } catch (streamErr) {
            const canResume =
              !isAbortError(streamErr) &&
              !controller.signal.aborted &&
              !sawDone &&
              !hasErrored &&
              lastSeq > 0 &&
              Boolean(this.chatId) &&
              typeof this.transport.follow === 'function' &&
              reconnects < maxReconnects;
            if (
              !canResume ||
              !this.chatId ||
              typeof this.transport.follow !== 'function'
            ) {
              throw streamErr;
            }
            reconnects += 1;
            activeStream = await this.transport.follow({
              chatId: this.chatId,
              spaceId: this.spaceId,
              afterSeq: lastSeq,
              signal: controller.signal,
            });
          }
        }

        if (runId !== this.activeRunId) return;
        if (!hasErrored) {
          finalizeAssistant(controller.signal.aborted);
          // A completed SSE stream without text, tools, citations, or widgets
          // is not a successful answer. Surface it as a retryable error instead
          // of leaving only the user's message on screen with no explanation.
          const assistantMessage = assistantIndex === null
            ? null
            : this.messages[assistantIndex];
          if (
            !controller.signal.aborted &&
            (!assistantMessage ||
              (!assistantMessage.content.trim() && assistantMessage.parts.length === 0))
          ) {
            this.error = new Error('AI returned an empty response');
          }
          const nextStatus = this.pendingHitlDecisionType === 'reject' ? 'rejected' : 'approved';
          this.messages = transitionHitlParts(this.messages, 'submitting', nextStatus).messages;
        } else {
          this.messages = transitionHitlParts(this.messages, 'submitting', 'pending').messages;
        }
      } catch (err) {
        if (runId !== this.activeRunId) return;
        if (isAbortError(err) || controller.signal.aborted) {
          finalizeAssistant(true);
        } else {
          this.error = normalizeStreamError(err);
          this.messages = transitionHitlParts(this.messages, 'submitting', 'pending').messages;
        }
      } finally {
        if (runId === this.activeRunId) {
          this.batcher.cancel();
          this.abortController = null;
          this.activeStreamPromise = null;
          this.isStreamingTurn = false;
          this.isCancelling = false;
          this.activeAgent = null;
          this.rebuildAndNotify();
          this.callbacks?.onTurnSettled?.(this.chatId, this.spaceId);
        }
      }
    })();

    this.activeStreamPromise = task;
    await task;
  }

  private handleMetaUpdate(meta: { chatId?: string; title?: string; agent?: string }): void {
    let changed = false;
    let newlyAssignedChatId: string | null = null;
    if (meta.chatId && meta.chatId !== this.chatId) {
      if (!this.chatId) newlyAssignedChatId = meta.chatId;
      this.chatId = meta.chatId;
      changed = true;
    }
    if (meta.title && meta.title !== this.title) { this.title = meta.title; changed = true; }
    if (meta.agent && meta.agent !== this.activeAgent) { this.activeAgent = meta.agent; changed = true; }
    if (changed) this.rebuildAndNotify();
    if (newlyAssignedChatId) {
      this.callbacks?.onChatCreated?.(newlyAssignedChatId, this.title || undefined);
    }
  }

  private buildSnapshot(): ThreadSnapshot {
    const pendingInterrupts = collectPendingInterrupts(this.messages);
    const status: ThreadStatus = this.isCancelling
      ? 'cancelling'
      : this.isStreamingTurn
        ? 'streaming'
        : pendingInterrupts.length > 0
          ? 'waiting_approval'
          : this.error
            ? 'error'
            : 'idle';

    return {
      threadKey: this.threadKey,
      chatId: this.chatId,
      title: this.title,
      status,
      isStreaming: status === 'streaming' || status === 'cancelling',
      isLoadingHistory: this.isLoadingHistory,
      messages: this.messages,
      activeAgent: this.activeAgent,
      pendingInterrupts,
      error: this.error,
      mode: this.mode,
      spaceId: this.spaceId,
      spaceType: this.spaceType,
      documentIds: this.documentIds,
    };
  }

  private scheduleNotify(): void {
    this.batcher.schedule(() => {
      this.cachedSnapshot = this.buildSnapshot();
      this.listeners.forEach((listener) => listener());
    });
  }

  private rebuildAndNotify(): void {
    this.batcher.cancel();
    this.cachedSnapshot = this.buildSnapshot();
    this.listeners.forEach((listener) => listener());
  }
}

export function createFluxThreadEngine(
  init: ThreadEngineInit,
  transport: AiTransportPort = fluxTransport,
  batcher?: FrameBatcher,
): ThreadEngine {
  return new FluxThreadEngine(init, transport, batcher);
}
