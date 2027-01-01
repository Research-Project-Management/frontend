import type { AiStreamEvent } from '../types/event';
import type {
  EditorPatchItem,
  EditorPatchesWidget,
  FluxMessage,
  HitlInterrupt,
  MessagePart,
  ResponseWidget,
} from '../types/message';
import { buildWidgetsFromToolOutput } from './history';

export interface StreamTurnState {
  readonly message: FluxMessage;
  readonly error: Error | null;
  readonly openTextIndex: number | null;
  readonly openReasoningIndex: number | null;
  readonly openToolsByName: ReadonlyMap<string, readonly number[]>;
  readonly openToolsByCallId: ReadonlyMap<string, number>;
  readonly activeHandoffIndices: readonly number[];
  readonly streamedEditorPatches: readonly EditorPatchItem[];
  readonly metaWidgetsPartIndex: number | null;
  readonly editorPatchesPartIndex: number | null;
  readonly sourcesPartIndex: number | null;
  readonly todoPartIndex: number | null;
  readonly finalizedEditorPatches: boolean;
  readonly seq: number;
}

export const createMessageId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export function collectPendingInterrupts(messages: readonly FluxMessage[]): HitlInterrupt[] {
  const pending: HitlInterrupt[] = [];
  for (const msg of messages) {
    for (const part of msg.parts) {
      if (part.type === 'hitl' && part.status === 'pending') pending.push(...part.interrupts);
    }
  }
  return pending;
}

function collectWidgets(parts: readonly MessagePart[]): ResponseWidget[] | undefined {
  const all: ResponseWidget[] = [];
  for (const p of parts) if (p.type === 'widgets') all.push(...p.widgets);
  return all.length > 0 ? all : undefined;
}

function closePart(parts: readonly MessagePart[], idx: number | null): readonly MessagePart[] {
  if (idx === null) return parts;
  const part = parts[idx];
  if (!part || (part.type !== 'text' && part.type !== 'reasoning') || !part.streaming) return parts;
  const next = [...parts];
  next[idx] = { ...part, streaming: false };
  return next;
}

const closeOpenBlocks = (state: StreamTurnState): readonly MessagePart[] =>
  closePart(closePart(state.message.parts, state.openTextIndex), state.openReasoningIndex);

function upsertPart(
  parts: readonly MessagePart[],
  idx: number | null,
  part: MessagePart,
): { parts: MessagePart[]; index: number } {
  const next = [...parts];
  if (idx !== null) {
    next[idx] = part;
    return { parts: next, index: idx };
  }
  next.push(part);
  return { parts: next, index: next.length - 1 };
}

function buildEditorPatchesWidget(
  patches: readonly EditorPatchItem[],
  streaming: boolean,
): EditorPatchesWidget {
  return {
    type: 'editor_patches',
    title: patches.length === 1 ? 'Proposed LaTeX Edit' : 'Proposed LaTeX Edits',
    patches: [...patches],
    ...(streaming ? { streaming: true } : {}),
  };
}

function appendStreamDelta(
  state: StreamTurnState,
  kind: 'text' | 'reasoning',
  delta: string,
): StreamTurnState {
  const otherIdx = kind === 'text' ? state.openReasoningIndex : state.openTextIndex;
  const ownIdx = kind === 'text' ? state.openTextIndex : state.openReasoningIndex;
  const nextParts = [...closePart(state.message.parts, otherIdx)];
  let nextOwnIdx = ownIdx;

  if (nextOwnIdx !== null && nextParts[nextOwnIdx]?.type === kind) {
    const existing = nextParts[nextOwnIdx] as Extract<MessagePart, { type: 'text' | 'reasoning' }>;
    nextParts[nextOwnIdx] = { ...existing, text: existing.text + delta, streaming: true };
  } else {
    nextOwnIdx = nextParts.length;
    nextParts.push({ type: kind, text: delta, streaming: true });
  }

  return {
    ...state,
    message: {
      ...state.message,
      ...(kind === 'text' ? { content: state.message.content + delta } : {}),
      parts: nextParts,
    },
    openTextIndex: kind === 'text' ? nextOwnIdx : null,
    openReasoningIndex: kind === 'reasoning' ? nextOwnIdx : null,
  };
}

function handoffMatchesAgent(to: string, agent: string): boolean {
  const target = agent.trim().toLowerCase();
  if (!target) return true;
  return to
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .some((token) => token === target);
}

export function createStreamTurnState(messageId = createMessageId()): StreamTurnState {
  return {
    message: { id: messageId, role: 'assistant', content: '', parts: [] },
    error: null,
    openTextIndex: null,
    openReasoningIndex: null,
    openToolsByName: new Map(),
    openToolsByCallId: new Map(),
    activeHandoffIndices: [],
    streamedEditorPatches: [],
    metaWidgetsPartIndex: null,
    editorPatchesPartIndex: null,
    sourcesPartIndex: null,
    todoPartIndex: null,
    finalizedEditorPatches: false,
    seq: 0,
  };
}

export function reduceStreamEvent(state: StreamTurnState, ev: AiStreamEvent): StreamTurnState {
  switch (ev.type) {
    case 'meta': {
      let parts: readonly MessagePart[] = state.message.parts;
      let content = state.message.content;
      let sources = state.message.sources;
      let {
        openTextIndex,
        openReasoningIndex,
        sourcesPartIndex,
        metaWidgetsPartIndex,
        editorPatchesPartIndex,
        finalizedEditorPatches,
      } = state;
      const nextTraceId =
        ev.traceId && ev.traceId !== state.message.traceId ? ev.traceId : undefined;
      const hasNewResponse = Boolean(ev.response && ev.response !== state.message.response);
      let changed =
        Boolean(ev.agent && ev.agent !== state.message.agent) ||
        Boolean(nextTraceId) ||
        hasNewResponse;

      const responseContent =
        typeof ev.response?.content === 'string' ? ev.response.content : '';
      if (!content.trim() && responseContent.trim()) {
        parts = [
          ...closeOpenBlocks(state),
          { type: 'text', text: responseContent, streaming: false },
        ];
        content = responseContent;
        openTextIndex = null;
        openReasoningIndex = null;
        changed = true;
      }

      if (ev.sources?.length) {
        sources = ev.sources;
        ({ parts, index: sourcesPartIndex } = upsertPart(parts, sourcesPartIndex, {
          type: 'sources',
          sources: ev.sources,
        }));
        changed = true;
      }
      if (ev.widgets?.length) {
        const editorPatchWidgets = ev.widgets.filter((w) => w.type === 'editor_patches');
        const otherMetaWidgets = ev.widgets.filter((w) => w.type !== 'editor_patches');

        if (editorPatchWidgets.length > 0) {
          finalizedEditorPatches = true;
          ({ parts, index: editorPatchesPartIndex } = upsertPart(parts, editorPatchesPartIndex, {
            type: 'widgets',
            widgets: editorPatchWidgets,
          }));
          changed = true;
        }
        if (otherMetaWidgets.length > 0) {
          ({ parts, index: metaWidgetsPartIndex } = upsertPart(parts, metaWidgetsPartIndex, {
            type: 'widgets',
            widgets: otherMetaWidgets,
          }));
          changed = true;
        }
      }

      if (!changed) return state;
      return {
        ...state,
        message: {
          ...state.message,
          content,
          parts: [...parts],
          sources,
          response: ev.response ?? state.message.response,
          widgets: collectWidgets(parts),
          agent: ev.agent ?? state.message.agent,
          traceId: nextTraceId ?? state.message.traceId,
        },
        openTextIndex,
        openReasoningIndex,
        sourcesPartIndex,
        metaWidgetsPartIndex,
        editorPatchesPartIndex,
        finalizedEditorPatches,
      };
    }

    case 'block-start': {
      const otherIdx = ev.blockType === 'text' ? state.openReasoningIndex : state.openTextIndex;
      const nextParts = closePart(state.message.parts, otherIdx);
      if (nextParts === state.message.parts) return state;
      return {
        ...state,
        message: { ...state.message, parts: [...nextParts] },
        openTextIndex: ev.blockType === 'reasoning' ? null : state.openTextIndex,
        openReasoningIndex: ev.blockType === 'text' ? null : state.openReasoningIndex,
      };
    }

    case 'block-end': {
      const idx = ev.blockType === 'reasoning' ? state.openReasoningIndex : state.openTextIndex;
      const nextParts = closePart(state.message.parts, idx);
      if (nextParts === state.message.parts) return state;
      return {
        ...state,
        message: { ...state.message, parts: [...nextParts] },
        openTextIndex: ev.blockType === 'text' ? null : state.openTextIndex,
        openReasoningIndex: ev.blockType === 'reasoning' ? null : state.openReasoningIndex,
      };
    }

    case 'reasoning-delta':
      return appendStreamDelta(state, 'reasoning', ev.delta);

    case 'text-delta':
      return appendStreamDelta(state, 'text', ev.delta);

    case 'thinking':
      return ev.agent && ev.agent !== state.message.agent
        ? { ...state, message: { ...state.message, agent: ev.agent } }
        : state;

    case 'agent-handoff': {
      const nextParts: MessagePart[] = [
        ...closeOpenBlocks(state),
        { type: 'agent-handoff', to: ev.to, parallel: ev.parallel, status: 'calling' },
      ];
      return {
        ...state,
        message: { ...state.message, parts: nextParts },
        openTextIndex: null,
        openReasoningIndex: null,
        activeHandoffIndices: [...state.activeHandoffIndices, nextParts.length - 1],
      };
    }

    case 'agent-done': {
      const idx = state.activeHandoffIndices.find((i) => {
        const p = state.message.parts[i];
        return (
          p?.type === 'agent-handoff' &&
          (!ev.agent || handoffMatchesAgent(p.to, ev.agent))
        );
      });
      const nextStopReason =
        ev.stopReason && ev.stopReason !== 'completed'
          ? ev.stopReason
          : state.message.stopReason;
      const nextErrorSource = ev.errorSource ?? state.message.errorSource;

      if (idx === undefined) {
        if (nextStopReason === state.message.stopReason && nextErrorSource === state.message.errorSource) {
          return state;
        }
        return {
          ...state,
          message: {
            ...state.message,
            stopReason: nextStopReason,
            errorSource: nextErrorSource,
          },
        };
      }
      const existing = state.message.parts[idx];
      if (existing?.type !== 'agent-handoff') return state;
      const nextParts = [...state.message.parts];
      nextParts[idx] = {
        ...existing,
        status: ev.status === 'error' ? 'error' : 'done',
        stopReason: ev.stopReason,
        errorSource: ev.errorSource,
      };
      return {
        ...state,
        message: {
          ...state.message,
          parts: nextParts,
          stopReason: nextStopReason,
          errorSource: nextErrorSource,
        },
        activeHandoffIndices: state.activeHandoffIndices.filter((i) => i !== idx),
      };
    }

    case 'tool-start': {
      const seq = state.seq + 1;
      const toolCallId = ev.callId ?? `tool-${seq}`;
      const nextParts: MessagePart[] = [
        ...closeOpenBlocks(state),
        {
          type: 'tool',
          toolCallId,
          toolName: ev.tool,
          agent: ev.agent,
          status: 'calling',
          input: ev.input,
        },
      ];
      const partIdx = nextParts.length - 1;
      const nextOpenTools = new Map(state.openToolsByName);
      nextOpenTools.set(ev.tool, [...(nextOpenTools.get(ev.tool) ?? []), partIdx]);
      const nextByCallId = new Map(state.openToolsByCallId);
      if (ev.callId) nextByCallId.set(ev.callId, partIdx);
      return {
        ...state,
        message: { ...state.message, parts: nextParts },
        openTextIndex: null,
        openReasoningIndex: null,
        openToolsByName: nextOpenTools,
        openToolsByCallId: nextByCallId,
        seq,
      };
    }

    case 'tool-end': {
      const nextParts = [...closeOpenBlocks(state)];
      const nextOpenTools = new Map(state.openToolsByName);
      const nextByCallId = new Map(state.openToolsByCallId);
      let openIdx: number | undefined;
      if (ev.callId && nextByCallId.has(ev.callId)) {
        openIdx = nextByCallId.get(ev.callId);
        nextByCallId.delete(ev.callId);
        if (openIdx !== undefined) {
          const remaining = (nextOpenTools.get(ev.tool) ?? []).filter((i) => i !== openIdx);
          if (remaining.length > 0) nextOpenTools.set(ev.tool, remaining);
          else nextOpenTools.delete(ev.tool);
        }
      } else {
        const queue = [...(nextOpenTools.get(ev.tool) ?? [])];
        openIdx = queue.shift();
        if (openIdx !== undefined) {
          if (queue.length > 0) nextOpenTools.set(ev.tool, queue);
          else nextOpenTools.delete(ev.tool);
        }
      }
      let seq = state.seq;

      if (openIdx !== undefined) {
        const existing = nextParts[openIdx];
        if (existing?.type === 'tool') {
          nextParts[openIdx] = {
            ...existing,
            agent: ev.agent ?? existing.agent,
            status: ev.status === 'error' ? 'error' : 'done',
            output: ev.output,
            error: ev.error,
            spilled: ev.spilled,
            advisory: ev.advisory,
          };
        }
      } else {
        seq += 1;
        nextParts.push({
          type: 'tool',
          toolCallId: ev.callId ?? `tool-${seq}`,
          toolName: ev.tool,
          agent: ev.agent,
          status: ev.status === 'error' ? 'error' : 'done',
          output: ev.output,
          error: ev.error,
          spilled: ev.spilled,
          advisory: ev.advisory,
        });
      }

      const widgets = ev.widgets?.length ? ev.widgets : buildWidgetsFromToolOutput(ev.tool, ev.output);
      if (widgets.length > 0) nextParts.push({ type: 'widgets', widgets });

      return {
        ...state,
        message: { ...state.message, parts: nextParts, widgets: collectWidgets(nextParts) },
        openTextIndex: null,
        openReasoningIndex: null,
        openToolsByName: nextOpenTools,
        openToolsByCallId: nextByCallId,
        seq,
      };
    }

    case 'hitl-interrupt': {
      const nextParts: MessagePart[] = [
        ...closeOpenBlocks(state),
        { type: 'hitl', interruptId: ev.interruptId, interrupts: ev.interrupts, status: 'pending' },
      ];
      return {
        ...state,
        message: { ...state.message, parts: nextParts },
        openTextIndex: null,
        openReasoningIndex: null,
      };
    }

    case 'todo-update': {
      const { parts, index } = upsertPart(state.message.parts, state.todoPartIndex, {
        type: 'todo',
        todos: ev.todos,
      });
      return {
        ...state,
        message: { ...state.message, parts },
        todoPartIndex: index,
      };
    }

    case 'editor-patch-preview': {
      const nextPatches = [...state.streamedEditorPatches];
      const existingIdx = nextPatches.findIndex((p) => p.id === ev.patch.id);
      if (existingIdx >= 0) nextPatches[existingIdx] = ev.patch;
      else nextPatches.push(ev.patch);

      const { parts, index } = upsertPart(state.message.parts, state.editorPatchesPartIndex, {
        type: 'widgets',
        widgets: [buildEditorPatchesWidget(nextPatches, true)],
      });
      return {
        ...state,
        message: { ...state.message, parts, widgets: collectWidgets(parts) },
        streamedEditorPatches: nextPatches,
        editorPatchesPartIndex: index,
        finalizedEditorPatches: false,
      };
    }

    case 'error': {
      const closed = closeOpenBlocks(state);
      return {
        ...state,
        message: closed === state.message.parts ? state.message : { ...state.message, parts: [...closed] },
        error: new Error(ev.message),
        openTextIndex: null,
        openReasoningIndex: null,
      };
    }

    case 'done':
      return state;
  }
}

export function finalizeStreamTurn(state: StreamTurnState): StreamTurnState {
  const closed = closeOpenBlocks(state);
  const nextParts: MessagePart[] = [...closed];
  let changed = closed !== state.message.parts;

  if (
    state.streamedEditorPatches.length > 0 &&
    !state.finalizedEditorPatches &&
    state.editorPatchesPartIndex !== null
  ) {
    nextParts[state.editorPatchesPartIndex] = {
      type: 'widgets',
      widgets: [buildEditorPatchesWidget(state.streamedEditorPatches, false)],
    };
    changed = true;
  }

  for (const idx of state.activeHandoffIndices) {
    const part = nextParts[idx];
    if (part?.type === 'agent-handoff' && part.status === 'calling') {
      nextParts[idx] = { ...part, status: 'done' };
      changed = true;
    }
  }

  return {
    ...state,
    ...(changed
      ? { message: { ...state.message, parts: nextParts, widgets: collectWidgets(nextParts) } }
      : {}),
    openTextIndex: null,
    openReasoningIndex: null,
    activeHandoffIndices: [],
  };
}

export function transitionHitlParts(
  messages: readonly FluxMessage[],
  fromStatus: 'pending' | 'submitting',
  toStatus: 'pending' | 'submitting' | 'approved' | 'rejected',
  reason?: string,
): { messages: readonly FluxMessage[]; changed: boolean } {
  let changed = false;
  const updated = messages.map((msg) => {
    if (!msg.parts.some((p) => p.type === 'hitl' && p.status === fromStatus)) return msg;
    changed = true;
    return {
      ...msg,
      parts: msg.parts.map((part) =>
        part.type === 'hitl' && part.status === fromStatus
          ? { ...part, status: toStatus, ...(reason !== undefined ? { reason } : {}) }
          : part,
      ),
    };
  });
  return { messages: changed ? updated : messages, changed };
}
