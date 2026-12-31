'use client';

import { toast } from 'sonner';
import { AiHttpError } from '../transport/flux';

function shortFileName(filePath?: string | null): string {
  const clean = (filePath || '').trim().replace(/^\/+/, '');
  if (!clean) return 'document';
  const parts = clean.split('/');
  return parts[parts.length - 1] || clean;
}

export type AiErrorTone = 'destructive' | 'warning';

export type AiErrorKind =
  | 'auth'
  | 'forbidden'
  | 'rate-limit'
  | 'byok'
  | 'context-limit'
  | 'general';

export interface ParsedAiStreamError {
  readonly title: string;
  readonly description: string;
  readonly codeLabel: string | null;
  readonly tone: AiErrorTone;
  readonly kind: AiErrorKind;
  readonly retryable: boolean;
}

const GENERIC_BACKEND_PHRASES =
  /^(?:forbidden|forbidden resource|unauthorized|bad request|not found|internal server error|too many requests|service unavailable|bad gateway|gateway timeout|access denied|no response body)$/i;

function extractStatusCode(err: unknown): number | null {
  if (err instanceof AiHttpError) {
    return err.status;
  }
  if (err && typeof err === 'object') {
    const rec = err as { status?: unknown; statusCode?: unknown };
    if (typeof rec.status === 'number' && rec.status >= 400 && rec.status < 600) {
      return rec.status;
    }
    if (
      typeof rec.statusCode === 'number' &&
      rec.statusCode >= 400 &&
      rec.statusCode < 600
    ) {
      return rec.statusCode;
    }
  }
  if (err instanceof Error) {
    const match =
      err.message.match(/(?:AI (?:request|resume) failed|HTTP)\s*:?\s*(\d{3})\b/i) ??
      err.message.match(/\b(401|403|404|408|413|422|429|500|502|503|504)\b/);
    if (match) return Number(match[1]);
  }
  return null;
}

function cleanRawErrorMessage(message: string): string {
  return message
    .replace(/^AI (?:request|resume) failed:\s*(?:\d{3}\b)?\s*(?:[—:-]\s*)?/i, '')
    .replace(/^HTTP\s*\d{3}\s*:?\s*(?:[—:-]\s*)?/i, '')
    .trim();
}

function extractRawDetail(err: unknown): string {
  if (err instanceof AiHttpError) {
    return (err.detail ?? '').trim();
  }
  return err instanceof Error ? cleanRawErrorMessage(err.message) : '';
}

function extractErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === 'string' ? code.toLowerCase() : '';
  }
  return '';
}

export function formatAiError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const cleaned = extractRawDetail(err);
  const status = extractStatusCode(err);
  const code = extractErrorCode(err);
  if (code === 'timeout' || status === 408 || cleaned.toLowerCase().includes('deadline exceeded')) {
    return 'The AI response is taking longer than expected — retry or reopen the conversation.';
  }
  if (
    !cleaned ||
    cleaned.length > 96 ||
    /^\d{3}$/.test(cleaned) ||
    GENERIC_BACKEND_PHRASES.test(cleaned)
  ) {
    if (status === 401) return 'Session expired — sign in again to continue.';
    if (status === 403) return 'You do not have permission to use AI in this space.';
    if (status === 429) return 'Rate limit reached — wait a moment and try again.';
    if (status && status >= 500) return 'AI service is temporarily unavailable — try again shortly.';
    return fallback;
  }
  return cleaned;
}

export function parseAiStreamError(err: unknown): ParsedAiStreamError {
  const status = extractStatusCode(err);
  const rawMessage = extractRawDetail(err);
  const errCode =
    err instanceof AiHttpError && typeof err.code === 'string'
      ? err.code.toLowerCase()
      : extractErrorCode(err);
  const lower = `${errCode} ${rawMessage}`.toLowerCase();
  const specificDetail =
    rawMessage &&
    !/^\d{3}$/.test(rawMessage) &&
    !GENERIC_BACKEND_PHRASES.test(rawMessage) &&
    rawMessage.length <= 200
      ? rawMessage
      : '';

  const isByokQuota =
    errCode === 'byok_insufficient_quota' ||
    status === 402 ||
    lower.includes('insufficient_quota') ||
    lower.includes('out of credits') ||
    lower.includes('spending limit');

  if (isByokQuota) {
    return {
      title: 'API quota exceeded',
      description:
        'Your personal API account has run out of credits or reached its spending limit.',
      codeLabel: '402',
      tone: 'warning',
      kind: 'byok',
      retryable: false,
    };
  }

  const isByokKey =
    errCode === 'byok_invalid_key' ||
    lower.includes('personal api key was rejected') ||
    lower.includes('invalid api key') ||
    lower.includes('incorrect api key');

  if (isByokKey) {
    return {
      title: 'Personal API key rejected',
      description:
        'Your personal API key is invalid or expired. Update it in Settings or switch to default.',
      codeLabel: '401',
      tone: 'warning',
      kind: 'byok',
      retryable: false,
    };
  }

  const isByokConfig =
    errCode.startsWith('byok_') ||
    lower.includes('personal api') ||
    lower.includes('personal model');

  if (isByokConfig) {
    return {
      title: 'Personal API configuration error',
      description:
        'Your personal API model or endpoint rejected this request. Check Settings or switch to default.',
      codeLabel: status ? String(status) : null,
      tone: 'warning',
      kind: 'byok',
      retryable: false,
    };
  }

  if (errCode === 'timeout' || status === 408 || lower.includes('deadline exceeded')) {
    return {
      title: 'AI response is taking longer than expected',
      description:
        'The connection timed out before completion. The run may still be processing — retry or reopen the conversation.',
      codeLabel: '408',
      tone: 'warning',
      kind: 'general',
      retryable: true,
    };
  }

  if (
    errCode === 'context_length_exceeded' ||
    status === 413 ||
    lower.includes('context_length_exceeded') ||
    lower.includes('maximum context length') ||
    lower.includes('context limit')
  ) {
    return {
      title: 'Context exceeds limit',
      description:
        specificDetail || 'Shorten your prompt or detach large files before trying again.',
      codeLabel: '413',
      tone: 'warning',
      kind: 'context-limit',
      retryable: false,
    };
  }

  if (status === 401) {
    return {
      title: 'Session expired',
      description:
        specificDetail || 'Your sign-in session expired. Refresh or sign in again, then retry.',
      codeLabel: '401',
      tone: 'warning',
      kind: 'auth',
      retryable: true,
    };
  }

  if (status === 403) {
    return {
      title: 'Access restricted',
      description:
        specificDetail || 'Your account does not have permission to run AI in this space.',
      codeLabel: '403',
      tone: 'destructive',
      kind: 'forbidden',
      retryable: false,
    };
  }

  if (status === 404) {
    return {
      title: 'Context unavailable',
      description:
        specificDetail || 'The conversation or referenced space item could not be found.',
      codeLabel: '404',
      tone: 'destructive',
      kind: 'general',
      retryable: true,
    };
  }

  if (status === 429) {
    return {
      title: 'Rate limit reached',
      description:
        specificDetail || 'Too many requests in a short window — wait a moment and retry.',
      codeLabel: '429',
      tone: 'warning',
      kind: 'rate-limit',
      retryable: true,
    };
  }

  if (status !== null && status >= 500) {
    return {
      title: 'Assistant temporarily unavailable',
      description:
        specificDetail || 'The AI service did not respond in time — retry in a few seconds.',
      codeLabel: String(status),
      tone: 'destructive',
      kind: 'general',
      retryable: true,
    };
  }

  return {
    title: 'Could not complete response',
    description:
      specificDetail || 'The connection was interrupted before the response finished.',
    codeLabel: status ? String(status) : null,
    tone: 'destructive',
    kind: 'general',
    retryable: true,
  };
}

/**
 * Centralized AI notification policy (`features/ai` + `editor/subsystems/ai`).
 *
 * Rules:
 * 1. Never fire a toast when inline UI already communicates the state (e.g. `Copied` button
 *    checkmark, active CodeMirror inline diff widget, attached source chips, inline chat rename,
 *    chat deletion, conversation rewind, or inline stream error alert).
 * 2. Keep copy concise in a single declarative clause (no exclamation marks) and deduplicated via stable `id`s.
 */
export const aiNotify = {
  readOnly(): void {
    toast.info('Document is read-only', { id: 'ai-readonly' });
  },

  editorNotReady(detail?: string): void {
    toast.error(detail || 'Open a LaTeX file in the editor first', {
      id: 'ai-editor-unavailable',
    });
  },

  alreadyInPreamble(): void {
    toast.info('Package already in preamble', { id: 'ai-preamble-noop' });
  },

  preambleUpdated(): void {
    // Inline editor update already provides immediate visual feedback
  },

  codeApplied(): void {
    // Inline editor update already provides immediate visual feedback
  },

  openingFile(_filePath?: string | null): void {
    // Tab switch already provides immediate visual feedback
  },

  fileNotOpen(filePath?: string | null): void {
    toast.error(`Could not find ${shortFileName(filePath)} in this project`, {
      id: 'ai-open-file',
    });
  },

  anchorChanged(filePath?: string | null): void {
    toast.error(
      `Original text changed in ${shortFileName(filePath)} — ask AI for an updated edit`,
      { id: 'ai-anchor-changed' },
    );
  },

  patchesApplied(applied: number, failed: number): void {
    if (failed === 0) {
      return;
    }
    if (applied > 0 && failed > 0) {
      toast.warning(
        `Applied ${applied} of ${applied + failed} edits — review remaining changes in editor`,
        { id: 'ai-batch-partial' },
      );
      return;
    }
    if (applied === 0) {
      toast.error('Document changed — review each edit in the editor', {
        id: 'ai-batch-failed',
      });
    }
  },

  copyFailed(): void {
    toast.error('Copy failed', { id: 'ai-copy' });
  },

  uploadsPending(isProcessing: boolean): void {
    toast.info(
      isProcessing
        ? 'Wait for file indexing to finish'
        : 'Wait for file upload to finish',
      { id: 'ai-uploads-pending' },
    );
  },

  uploadFailed(fileName: string, err?: unknown): void {
    toast.error(formatAiError(err, `Could not upload ${shortFileName(fileName)}`), {
      id: `ai-upload-${fileName}`,
    });
  },

  emptyCollection(name: string): void {
    toast.info(`No papers in "${name}"`, { id: 'ai-collection' });
  },

  collectionCapReached(limit = 20): void {
    toast.warning(`Attached first ${limit} papers from collection`, {
      id: 'ai-collection-cap',
    });
  },

  invalidImage(): void {
    toast.error('Select a PNG, JPG, or WebP image', { id: 'ai-invalid-image' });
  },

  tableGenerated(): void {
    // Generated LaTeX preview in modal already provides immediate visual feedback
  },

  error(fallback: string, err?: unknown, id = 'ai-error'): void {
    toast.error(formatAiError(err, fallback), { id });
  },
} as const;
