'use client';

import { toast } from 'sonner';

function shortFileName(filePath?: string | null): string {
  const clean = (filePath || '').trim().replace(/^\/+/, '');
  if (!clean) return 'document';
  const parts = clean.split('/');
  return parts[parts.length - 1] || clean;
}

function conciseError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message.trim();
  if (!raw || raw.length > 72 || /^AI request failed:/i.test(raw)) {
    return fallback;
  }
  return raw;
}

/**
 * Centralized AI notification policy (`features/ai` + `editor/subsystems/ai`).
 *
 * Rules:
 * 1. Never fire a toast when inline UI already communicates the state (e.g. `Copied` button
 *    checkmark, active CodeMirror inline diff widget, attached source chips, inline chat rename,
 *    or inline stream error alert).
 * 2. Keep copy concise (2–5 words), actionable, and deduplicated via stable `id`s.
 */
export const aiNotify = {
  readOnly(): void {
    toast.info('Document is read-only', { id: 'ai-readonly' });
  },

  editorNotReady(detail?: string): void {
    toast.error(detail || 'Editor not ready', { id: 'ai-editor-unavailable' });
  },

  alreadyInPreamble(): void {
    toast.info('Already in preamble', { id: 'ai-preamble-noop' });
  },

  preambleUpdated(): void {
    toast.success('Added to preamble', { id: 'ai-edit-applied' });
  },

  codeApplied(): void {
    toast.success('Applied to document', { id: 'ai-edit-applied' });
  },

  openingFile(filePath?: string | null): void {
    toast.info(`Opening ${shortFileName(filePath)}…`, { id: 'ai-open-file' });
  },

  fileNotOpen(filePath?: string | null): void {
    toast.error(`Cannot open ${shortFileName(filePath)}`, { id: 'ai-open-file' });
  },

  anchorChanged(filePath?: string | null): void {
    toast.error(`Target lines changed in ${shortFileName(filePath)}`, {
      id: 'ai-patch-anchor',
    });
  },

  patchesApplied(applied: number, failed: number): void {
    if (applied > 0 && failed === 0) {
      toast.success(
        applied === 1 ? 'Applied edit' : `Applied ${applied} edits`,
        { id: 'ai-patches-result' },
      );
      return;
    }
    if (applied > 0 && failed > 0) {
      toast.warning(`Applied ${applied} · ${failed} need review`, {
        id: 'ai-patches-result',
      });
      return;
    }
    if (failed > 0) {
      toast.error('Target changed — review per hunk', {
        id: 'ai-patches-result',
      });
    }
  },

  copyFailed(): void {
    toast.error('Copy failed', { id: 'ai-copy' });
  },

  chatDeleted(): void {
    toast.success('Chat deleted', { id: 'ai-chat-deleted' });
  },

  rewound(): void {
    toast.success('Conversation rewound', { id: 'ai-chat-rewound' });
  },

  uploadsPending(isProcessing: boolean): void {
    toast.info(
      isProcessing ? 'Indexing files — wait a moment' : 'Uploading files — wait a moment',
      { id: 'ai-uploads-pending' },
    );
  },

  uploadFailed(fileName: string, err?: unknown): void {
    toast.error(conciseError(err, `Could not upload ${shortFileName(fileName)}`), {
      id: `ai-upload-${fileName}`,
    });
  },

  voiceUnavailable(): void {
    toast.info('Voice input unavailable', { id: 'ai-voice' });
  },

  emptyCollection(name: string): void {
    toast.info(`No papers in "${name}"`, { id: 'ai-collection' });
  },

  collectionSelected(count: number): void {
    toast.success(
      `Selected ${count} ${count === 1 ? 'paper' : 'papers'}`,
      { id: 'ai-collection' },
    );
  },

  invalidImage(): void {
    toast.error('Select a PNG, JPG, or WebP image', { id: 'ai-invalid-image' });
  },

  tableGenerated(): void {
    toast.success('Table generated', { id: 'ai-table-gen' });
  },

  error(fallback: string, err?: unknown, id = 'ai-error'): void {
    toast.error(conciseError(err, fallback), { id });
  },
} as const;
