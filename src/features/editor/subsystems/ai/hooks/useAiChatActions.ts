'use client';

/**
 * useAiChatActions.ts
 *
 * Dedicated custom hook encapsulating AI chat interactions, editor integrations, and notifications:
 * - Insert AI-generated code at cursor in active document
 * - Replace active selection with AI code
 * - Propose interactive inline diff in CodeMirror
 * - Copy snippet to clipboard with feedback
 * - File upload and chat notifications
 * - Attachment notifications for Library and Uploaded Documents
 *
 * Adheres strictly to the architectural constraint:
 * All toasts are strictly managed within hooks; presentation components do not hold toast.
 * Layer: Block 6 (UI Features) - Primary Sidebar AI Viewlet.
 */

import { useCallback } from 'react';
import { aiNotify, type EditorPatchItem } from '@/features/ai';
import {
  editorCommandBus,
  getActiveEditorEngine,
  getEditorEngineForFile,
  usePageStore,
} from '@/features/editor/core';
import { resolveEditorScopeFromState } from '@/features/editor/core/coordinator/editor-scope';
import {
  computePreambleInsertion,
  isPreambleOnlySnippet,
} from '@/features/editor/domain/latex/latex-preamble-patch';
import type { IEditorEngine } from '@/features/editor/domain/types/ports/editor-engine.port';
import { aiCoordinator } from '../coordinator/ai.coordinator';

export interface UseAiChatActionsOptions {
  engine?: IEditorEngine | null;
  selectionFileId?: string | null;
}

export function useAiChatActions({ engine, selectionFileId }: UseAiChatActionsOptions = {}) {
  const insertAtCursor = useCallback(
    (text: string) => {
      const targetEngine =
        (selectionFileId ? getEditorEngineForFile(selectionFileId) : null) ??
        engine ??
        getActiveEditorEngine();
      if (targetEngine?.isReadOnly?.()) {
        aiNotify.readOnly();
        return;
      }
      if (isPreambleOnlySnippet(text) && typeof targetEngine?.getContent === 'function') {
        const patch = computePreambleInsertion(targetEngine.getContent(), text);
        if (patch) {
          if (!patch.changed) {
            aiNotify.alreadyInPreamble();
            return;
          }
          if (typeof targetEngine.replaceRange === 'function') {
            targetEngine.replaceRange(patch.insertText, patch.from, patch.to);
          } else if (typeof targetEngine.setContent === 'function') {
            targetEngine.setContent(patch.updated);
          } else {
            editorCommandBus.dispatch({ type: 'editor:set-content', content: patch.updated });
          }
          targetEngine.focus?.();
          aiNotify.preambleUpdated();
          return;
        }
      }
      if (targetEngine && typeof targetEngine.insertText === 'function') {
        targetEngine.insertText(text);
        targetEngine.focus?.();
      } else {
        editorCommandBus.dispatch({ type: 'editor:insert-text', text });
        editorCommandBus.dispatch({ type: 'editor:focus' });
      }
      aiNotify.codeApplied();
    },
    [engine, selectionFileId],
  );

  const replaceSelection = useCallback(
    (text: string) => {
      const activeId = resolveEditorScopeFromState(usePageStore.getState()).activeFileId;
      const targetEngine =
        selectionFileId && selectionFileId !== activeId
          ? getEditorEngineForFile(selectionFileId)
          : engine;

      if (!targetEngine) {
        aiNotify.editorNotReady(
          selectionFileId && selectionFileId !== activeId
            ? 'Switch back to original file first'
            : undefined,
        );
        return;
      }
      if (targetEngine.isReadOnly?.()) {
        aiNotify.readOnly();
        return;
      }
      targetEngine.insertText(text);
      targetEngine.focus();
    },
    [engine, selectionFileId],
  );

  const proposeDiff = useCallback(
    (code: string, title?: string) => {
      const pageState = usePageStore.getState();
      const activeId =
        resolveEditorScopeFromState(pageState).activeFileId ||
        pageState.getActiveDocument()?.id ||
        'main.tex';
      const targetFileId = selectionFileId || activeId;
      const targetEngine = selectionFileId ? getEditorEngineForFile(selectionFileId) || engine : engine;

      if (!targetEngine) {
        aiNotify.editorNotReady();
        return;
      }
      if (targetEngine.isReadOnly?.()) {
        aiNotify.readOnly();
        return;
      }
      aiCoordinator.proposeDiff(targetFileId, code, { title });
      targetEngine.focus();
    },
    [engine, selectionFileId],
  );

  const reviewEditorPatch = useCallback((patch: EditorPatchItem) => {
    aiCoordinator.proposePatch(patch);
  }, []);

  const applyAllEditorPatches = useCallback((patches: EditorPatchItem[]) => {
    const result = aiCoordinator.applyAllPatchesDetailed(patches);
    if (result.applied > 0 || result.failed > 0) {
      aiNotify.patchesApplied(result.applied, result.failed);
    }
    return result;
  }, []);

  const copyCode = useCallback(async (code: string, onSuccess?: () => void) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch (_err) {
      aiNotify.copyFailed();
      return;
    }
    onSuccess?.();
  }, []);

  return {
    insertAtCursor,
    replaceSelection,
    proposeDiff,
    reviewEditorPatch,
    applyAllEditorPatches,
    copyCode,
  };
}
