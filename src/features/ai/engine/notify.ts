'use client';

import { toast } from 'sonner';

function shortFileName(filePath?: string | null): string {
  const clean = (filePath || '').trim().replace(/^\/+/, '');
  if (!clean) return 'document';
  const parts = clean.split('/');
  return parts[parts.length - 1] || clean;
}

export function formatAiError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const cleaned = err.message
    .replace(/^AI (?:request|resume) failed:\s*(?:\d+\b)?\s*/i, '')
    .replace(/^HTTP \d+:?\s*/i, '')
    .trim();
  if (
    !cleaned ||
    cleaned.length > 72 ||
    /^\d{3}$/.test(cleaned) ||
    /^No response body$/i.test(cleaned)
  ) {
    return fallback;
  }
  return cleaned;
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
