import { contractGetPath, contractPostPath } from '@/shared/lib/contract-api';
import { apiRawFetch, hasAuthToken } from '@/shared/lib/api';
import { logger } from '@/shared/lib/logger';
import { resolveCanonicalSpaceId } from '@/shared/lib/space-scope';
import type { AiStreamEvent } from '../types/event';
import {
  AI_SELECTED_MODEL_KEY,
  getStoredModelId,
  markModelUnavailable,
  setStoredModelId,
  subscribeStoredModelId,
} from './preferences';
import type {
  AiTransportPort,
  FollowRequest,
  ResumeRequest,
  StreamRequest,
  StreamResult,
  ThreadRunState,
} from './transport.port';
import {
  decodeFluxSseFrame,
  SseFrameParser,
  ThinkTagSplitter,
} from './sse';

// This bounds only time-to-first-response. After SSE headers arrive, the
// server heartbeat and idle policy govern the lifetime of the stream.
const AI_STREAM_CONNECT_TIMEOUT_MS = 60_000;

export interface TurnRevertItemResult {
  tool: string;
  entity_id: string;
  label?: string;
  status: 'reverted' | 'already_gone' | 'failed';
  error?: string;
}

export interface AiModelInfo {
  id: string;
  label: string;
  provider: string;
  tier: 'auto' | 'fast' | 'balanced' | 'pro';
  context_window: number;
  is_default: boolean;
  user_selectable?: boolean;
}

export interface UserAiByokConfig {
  enabled?: boolean;
  provider?: string;
  model?: string;
  hasApiKey?: boolean;
}

export interface UserAiSettingsEnvelope {
  settings?: {
    editorConfig?: {
      aiByok?: UserAiByokConfig;
    };
  };
}

export {
  AI_SELECTED_MODEL_KEY,
  getStoredModelId,
  hasAuthToken,
  setStoredModelId,
  subscribeStoredModelId,
};

export function normalizeSpaceId(value?: string | null): string | undefined {
  if (!value || typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  return resolveCanonicalSpaceId(trimmed) || undefined;
}

async function* iterateSseEvents(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<AiStreamEvent, void, unknown> {
  const reader = body.getReader();
  const parser = new SseFrameParser();
  const splitter = new ThinkTagSplitter();

  function* emitEvents(events: AiStreamEvent[]): Generator<AiStreamEvent, boolean, unknown> {
    for (const ev of events) {
      if (ev.type === 'text-delta') {
        for (const piece of splitter.feed(ev.delta)) {
          yield {
            ...piece,
            ...(ev.seq !== undefined ? { seq: ev.seq } : {}),
            ...(ev.index !== undefined ? { index: ev.index } : {}),
          };
        }
        continue;
      }
      if (ev.type === 'done') {
        for (const tail of splitter.flush()) {
          yield tail;
        }
        yield ev;
        return true;
      }
      if (ev.type === 'error') {
        for (const tail of splitter.flush()) {
          yield tail;
        }
        yield ev;
        return true;
      }
      yield ev;
    }
    return false;
  }

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const frames = parser.feed(value);
      for (const frame of frames) {
        const events = decodeFluxSseFrame(frame.event, frame.data);
        const stopped = yield* emitEvents(events);
        if (stopped) return;
      }
    }

    const trailingFrames = parser.flush();
    for (const frame of trailingFrames) {
      const events = decodeFluxSseFrame(frame.event, frame.data);
      const stopped = yield* emitEvents(events);
      if (stopped) return;
    }

    for (const tail of splitter.flush()) {
      yield tail;
    }
  } finally {
    reader.releaseLock();
  }
}

export interface AiHttpErrorOptions {
  readonly status: number;
  readonly code?: string | null;
  readonly detail?: string | null;
}

export class AiHttpError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly detail: string | null;

  constructor(message: string, options: AiHttpErrorOptions) {
    super(message);
    this.name = 'AiHttpError';
    this.status = options.status;
    this.code = options.code ?? null;
    this.detail = options.detail ?? null;
  }
}

function isUnavailableModelDetail(detail: string | null | undefined): boolean {
  return Boolean(
    detail &&
      /(?:model|模型|指定模型).*(?:unavailable|not available|not found|unsupported|不可用|不存在)/i.test(
        detail,
      ),
  );
}

async function extractErrorPayload(
  response: Response,
): Promise<{ code: string | null; detail: string }> {
  if (typeof response.text !== 'function') return { code: null, detail: '' };
  let raw = '';
  try {
    raw = await response.text();
  } catch (_readErr) {
    // Fall back to HTTP status when body stream cannot be read
    return { code: null, detail: '' };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { code: null, detail: '' };

  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(trimmed) as Record<string, unknown>;
  } catch (_jsonErr) {
    // Plain-text error payload rather than JSON
  }

  if (parsed && typeof parsed === 'object') {
    const nestedErrorObj =
      parsed.error && typeof parsed.error === 'object'
        ? (parsed.error as Record<string, unknown>)
        : null;
    const code =
      (typeof parsed.code === 'string' && parsed.code.trim()) ||
      (typeof nestedErrorObj?.code === 'string' && nestedErrorObj.code.trim()) ||
      null;
    const nestedError = nestedErrorObj?.message;
    const candidate =
      (typeof parsed.message === 'string' && parsed.message) ||
      (Array.isArray(parsed.message) &&
        typeof parsed.message[0] === 'string' &&
        parsed.message[0]) ||
      (typeof parsed.detail === 'string' && parsed.detail) ||
      (typeof parsed.error === 'string' && parsed.error) ||
      (typeof nestedError === 'string' && nestedError) ||
      '';
    return {
      code,
      detail: candidate.replace(/\s+/g, ' ').trim().slice(0, 180),
    };
  }

  if (trimmed.startsWith('<')) return { code: null, detail: '' };
  return { code: null, detail: trimmed.replace(/\s+/g, ' ').slice(0, 180) };
}

export class FluxHttpTransport implements AiTransportPort {
  async stream(request: StreamRequest): Promise<StreamResult> {
    const { messages, context, signal } = request;
    const spaceId = normalizeSpaceId(context.spaceId);

    const wireMessages = messages.map(({ role, content, attachments }) => ({
      role,
      content,
      ...(attachments && attachments.length > 0 ? { attachments } : {}),
    }));

    let endpoint = '/api/v1/ai/chat';
    if (context.mode === 'paper' && context.paper?.paperId) {
      endpoint = `/api/v1/ai/papers/${encodeURIComponent(context.paper.paperId)}/chat`;
    }

    const ed = context.editor;
    const contextPayload: Record<string, unknown> = {};
    if (context.attachedSources && context.attachedSources.length > 0) {
      contextPayload.attached_sources = context.attachedSources;
    }
    if (context.images && context.images.length > 0) {
      contextPayload.images = context.images;
    }
    if (context.searchMode) {
      contextPayload.search_mode = context.searchMode;
    }
    if (context.activeModule) contextPayload.active_module = context.activeModule;
    if (context.experiments) contextPayload.experiments = context.experiments;
    if (context.readerContext) {
      contextPayload.reader_context = context.readerContext;
    }
    const selectedModelId = (context.modelId ?? getStoredModelId()).trim();
    const resolvedModelId =
      selectedModelId && selectedModelId !== 'auto'
        ? selectedModelId
        : undefined;

    const body: Record<string, unknown> = {
      messages: wireMessages,
      spaceId: spaceId ?? undefined,
      ...(context.spaceType ? { spaceType: context.spaceType } : {}),
      chatId: context.chatId ?? undefined,
      modelId: resolvedModelId,
      documentIds:
        context.documentIds && context.documentIds.length > 0
          ? context.documentIds
          : undefined,
      webSearchSites:
        context.webSearchSites && context.webSearchSites.length > 0
          ? context.webSearchSites
          : undefined,
      intentHint: context.intentHint ?? undefined,
      context:
        Object.keys(contextPayload).length > 0 ? contextPayload : undefined,
    };

    if (context.paper?.quotedPassage) {
      body.selection = context.paper.quotedPassage;
    }

    if (ed) {
      if (ed.pageId) body.pageId = ed.pageId;
      if (ed.activeFileId) body.activeFileId = ed.activeFileId;
      if (ed.activeFilePath) body.activeFilePath = ed.activeFilePath;
      if (ed.filename) body.filename = ed.filename;
      if (ed.fileContent != null) body.fileContent = ed.fileContent;
      if (ed.selection != null) body.selection = ed.selection;
      if (ed.cursorContext != null) body.cursorContext = ed.cursorContext;
      if (ed.cursorLine != null) body.cursorLine = ed.cursorLine;
      if (ed.cursorColumn != null) body.cursorColumn = ed.cursorColumn;
      if (ed.selectionStartLine != null) {
        body.selectionStartLine = ed.selectionStartLine;
      }
      if (ed.selectionEndLine != null) {
        body.selectionEndLine = ed.selectionEndLine;
      }
      if (ed.selectionStartColumn != null) {
        body.selectionStartColumn = ed.selectionStartColumn;
      }
      if (ed.selectionEndColumn != null) {
        body.selectionEndColumn = ed.selectionEndColumn;
      }
      if (ed.contextBefore != null) body.contextBefore = ed.contextBefore;
      if (ed.contextAfter != null) body.contextAfter = ed.contextAfter;
      if (ed.currentSection != null) body.currentSection = ed.currentSection;
      if (ed.currentEnvironment != null) {
        body.currentEnvironment = ed.currentEnvironment;
      }
      if (ed.documentStructureSummary != null) {
        body.documentStructureSummary = ed.documentStructureSummary;
      }
      if (ed.documentStructure != null) {
        body.documentStructure = ed.documentStructure;
      }
      if (ed.compileErrors != null) body.compileErrors = ed.compileErrors;
      if (ed.userSelection != null) body.userSelection = ed.userSelection;
    }

    const response = await apiRawFetch(endpoint, 'POST', body, {
      headers: {
        Accept: 'text/event-stream',
      },
      signal,
      timeout: AI_STREAM_CONNECT_TIMEOUT_MS,
    });

    if (!response.ok) {
      const { code, detail } = await extractErrorPayload(response);
      if (resolvedModelId && (response.status >= 500 || response.status === 404) && isUnavailableModelDetail(detail)) {
        markModelUnavailable(resolvedModelId);
      }
      throw new AiHttpError(
        detail
          ? `AI request failed: ${response.status} — ${detail}`
          : `AI request failed: ${response.status}`,
        { status: response.status, code, detail: detail || null },
      );
    }

    if (!response.body) {
      throw new Error('No response body');
    }

    const chatIdHeader = response.headers?.get?.('x-chat-id') ?? null;

    return {
      chatIdHeader,
      events: iterateSseEvents(response.body),
    };
  }

  async resume(request: ResumeRequest): Promise<StreamResult> {
    const spaceId = normalizeSpaceId(request.spaceId);
    const selectedModelId = (request.modelId ?? getStoredModelId()).trim();
    const resolvedModelId =
      selectedModelId && selectedModelId !== 'auto'
        ? selectedModelId
        : undefined;
    const response = await apiRawFetch(
      '/api/v1/ai/chat/resume',
      'POST',
      {
        chatId: request.chatId,
        decision: request.decision,
        spaceId: spaceId ?? undefined,
        spaceType: request.spaceType,
        modelId: resolvedModelId,
        documentIds:
          request.documentIds && request.documentIds.length > 0
            ? request.documentIds
            : undefined,
      },
      {
        headers: {
          Accept: 'text/event-stream',
        },
        signal: request.signal,
        timeout: AI_STREAM_CONNECT_TIMEOUT_MS,
      },
    );

    if (!response.ok) {
      const { code, detail } = await extractErrorPayload(response);
      if (resolvedModelId && (response.status >= 500 || response.status === 404) && isUnavailableModelDetail(detail)) {
        markModelUnavailable(resolvedModelId);
      }
      throw new AiHttpError(
        detail
          ? `AI resume failed: ${response.status} — ${detail}`
          : `AI resume failed: ${response.status}`,
        { status: response.status, code, detail: detail || null },
      );
    }

    if (!response.body) {
      throw new Error('No response body');
    }

    const chatIdHeader = response.headers?.get?.('x-chat-id') ?? request.chatId;

    return {
      chatIdHeader,
      events: iterateSseEvents(response.body),
    };
  }

  async cancel(chatId: string, spaceId?: string | null): Promise<void> {
    if (!chatId) return;
    const cleanSpaceId = normalizeSpaceId(spaceId);
    try {
      await contractPostPath('/api/v1/ai/chat/{chatId}/cancel', { chatId } as never, undefined, { params: { spaceId: cleanSpaceId } });
    } catch (err) {
      logger.debug('[FluxHttpTransport] Cooperative cancel failed', {
        chatId,
        err,
      });
    }
  }

  async revertTurn(
    traceId: string,
    spaceId?: string | null,
    entityIds?: string[],
  ): Promise<{
    trace_id: string;
    space_id: string;
    reverted_count: number;
    results: TurnRevertItemResult[];
  }> {
    const cleanSpaceId = normalizeSpaceId(spaceId);
    return contractPostPath('/api/v1/ai/turns/{traceId}/revert', { traceId } as never, (entityIds?.length ? { entityIds } : {}) as never, { params: { spaceId: cleanSpaceId } }) as Promise<{ trace_id: string; space_id: string; reverted_count: number; results: TurnRevertItemResult[] }>;
  }

  async listCheckpoints(
    chatId: string,
    spaceId?: string | null,
    limit?: number,
  ): Promise<{
    chat_id: string;
    space_id: string;
    checkpoints: Array<{
      checkpoint_id: string;
      parent_checkpoint_id?: string | null;
      created_at?: string | null;
      step?: number | null;
      message_count: number;
      route?: string | null;
      preview: string;
    }>;
  }> {
    const cleanSpaceId = normalizeSpaceId(spaceId);
    return contractGetPath('/api/v1/ai/chat/{chatId}/checkpoints', { chatId } as never, { params: { spaceId: cleanSpaceId, limit } }) as Promise<{ chat_id: string; space_id: string; checkpoints: Array<{ checkpoint_id: string; parent_checkpoint_id?: string | null; created_at?: string | null; step?: number | null; message_count: number; route?: string | null; preview: string }> }>;
  }

  async rewindThread(
    chatId: string,
    checkpointId: string,
    spaceId?: string | null,
    revertTraceIds?: string[],
  ): Promise<{
    chat_id: string;
    space_id: string;
    target_checkpoint_id: string;
    new_checkpoint_id: string;
    message_count: number;
    reverted_count: number;
    revert_results: TurnRevertItemResult[];
  }> {
    const cleanSpaceId = normalizeSpaceId(spaceId);
    return contractPostPath('/api/v1/ai/chat/{chatId}/rewind', { chatId } as never, {
        checkpointId,
        ...(revertTraceIds?.length ? { revertTraceIds } : {}),
      } as never, { params: { spaceId: cleanSpaceId } }) as Promise<{ chat_id: string; space_id: string; target_checkpoint_id: string; new_checkpoint_id: string; message_count: number; reverted_count: number; revert_results: TurnRevertItemResult[] }>;
  }

  async getThreadState(
    chatId: string,
    spaceId?: string | null,
  ): Promise<ThreadRunState> {
    const cleanSpaceId = normalizeSpaceId(spaceId);
    const raw = await contractGetPath('/api/v1/ai/chat/{chatId}/state', { chatId } as never, { params: { spaceId: cleanSpaceId } }) as {
      chat_id: string;
      space_id: string;
      exists: boolean;
      status: 'empty' | 'idle' | 'running' | 'interrupted';
      active_run_id?: string | null;
      last_seq?: number;
    };
    return {
      chatId: raw.chat_id,
      spaceId: raw.space_id,
      exists: raw.exists,
      status: raw.status,
      activeRunId: raw.active_run_id ?? null,
      lastSeq: raw.last_seq ?? 0,
    };
  }

  async follow(request: FollowRequest): Promise<StreamResult> {
    const cleanSpaceId = normalizeSpaceId(request.spaceId);
    const params = new URLSearchParams();
    if (cleanSpaceId) params.set('spaceId', cleanSpaceId);
    if (request.afterSeq && request.afterSeq > 0) {
      params.set('afterSeq', String(request.afterSeq));
    }
    const qs = params.toString() ? `?${params.toString()}` : '';
    const headers: Record<string, string> = { Accept: 'text/event-stream' };
    if (request.afterSeq && request.afterSeq > 0) {
      headers['Last-Event-ID'] = String(request.afterSeq);
    }
    const res = await apiRawFetch(
      `/api/v1/ai/chat/${encodeURIComponent(request.chatId)}/events${qs}`,
      'GET',
      undefined,
      { headers, signal: request.signal },
    );
    if (res.status === 204 || !res.body) {
      async function* empty(): AsyncGenerator<AiStreamEvent> {
        yield { type: 'done' };
      }
      return { chatIdHeader: request.chatId, events: empty() };
    }
    if (!res.ok) {
      const { code, detail } = await extractErrorPayload(res);
      throw new AiHttpError(
        detail
          ? `HTTP ${res.status}: ${detail}`
          : `HTTP ${res.status}: Failed to attach to AI stream`,
        { status: res.status, code, detail: detail || null },
      );
    }
    return {
      chatIdHeader: request.chatId,
      events: iterateSseEvents(res.body),
    };
  }

  async listModels(): Promise<AiModelInfo[]> {
    const res = await contractGetPath('/api/v1/ai/models', {}) as { models?: AiModelInfo[] };
    const models = Array.isArray(res.models) ? res.models : [];
    if (models.length > 0) {
      const current = getStoredModelId();
      if (current !== 'auto' && !models.some((m) => m.id === current)) {
        setStoredModelId('auto');
      }
    }
    return models;
  }

  async getUserSettings(): Promise<UserAiSettingsEnvelope> {
    return contractGetPath('/api/v1/users/settings', {}) as Promise<UserAiSettingsEnvelope>;
  }
}

export const fluxTransport = new FluxHttpTransport();
