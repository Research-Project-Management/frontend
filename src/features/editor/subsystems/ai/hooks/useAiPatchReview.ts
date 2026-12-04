import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EditorPatchItem } from '@/features/ai';
import {
  editorCommandBus,
  getActiveEditorEngine,
  type IEditorEngine,
} from '@/features/editor/core';

interface PatchWidget {
  type?: string;
  patches?: EditorPatchItem[];
}

interface PatchMessageLike {
  id: string;
  role: string;
  parts?: Array<{ type?: string; widgets?: PatchWidget[] }>;
  widgets?: PatchWidget[];
}

export interface PendingPatchFileSummary {
  filePath: string;
  count: number;
  firstPatch: EditorPatchItem;
}

export interface UseAiPatchReviewParams {
  messages: readonly PatchMessageLike[];
  engine: IEditorEngine | null;
  applyAllEditorPatches: (patches: EditorPatchItem[]) => void;
}

export function useAiPatchReview({
  messages,
  engine,
  applyAllEditorPatches,
}: UseAiPatchReviewParams) {
  const [appliedTurnKeys, setAppliedTurnKeys] = useState<Set<string>>(new Set());
  const [dismissedTurnKeys, setDismissedTurnKeys] = useState<Set<string>>(new Set());

  const latestPatchesTurn = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (msg.role !== 'assistant') continue;

      for (const part of msg.parts || []) {
        if (part.type === 'widgets') {
          for (const w of part.widgets || []) {
            if (w.type === 'editor_patches' && w.patches && w.patches.length > 0) {
              return { turnKey: msg.id, patches: w.patches };
            }
          }
        }
      }

      for (const w of msg.widgets || []) {
        if (w.type === 'editor_patches' && w.patches && w.patches.length > 0) {
          return { turnKey: msg.id, patches: w.patches };
        }
      }
    }
    return null;
  }, [messages]);

  const isPendingReview = useMemo(() => {
    if (
      !latestPatchesTurn ||
      appliedTurnKeys.has(latestPatchesTurn.turnKey) ||
      dismissedTurnKeys.has(latestPatchesTurn.turnKey)
    ) {
      return false;
    }
    const activeEngine = engine ?? getActiveEditorEngine();
    const content = activeEngine?.getContent?.();
    if (typeof content === 'string' && content.length > 0) {
      const anyUnapplied = latestPatchesTurn.patches.some((p) => {
        const needle = p.searchText?.trim();
        return !needle || content.includes(needle);
      });
      if (!anyUnapplied) return false;
    }
    return true;
  }, [latestPatchesTurn, appliedTurnKeys, dismissedTurnKeys, engine]);

  const uniqueFiles = useMemo<PendingPatchFileSummary[]>(() => {
    if (!latestPatchesTurn) return [];
    const map = new Map<string, PendingPatchFileSummary>();
    for (const patch of latestPatchesTurn.patches) {
      const existing = map.get(patch.filePath);
      if (!existing) {
        map.set(patch.filePath, {
          filePath: patch.filePath,
          count: 1,
          firstPatch: patch,
        });
      } else {
        existing.count += 1;
      }
    }
    return Array.from(map.values());
  }, [latestPatchesTurn]);

  const handleApplyAllFromBar = useCallback(() => {
    if (!latestPatchesTurn) return;
    applyAllEditorPatches(latestPatchesTurn.patches);
    setAppliedTurnKeys((prev) => new Set(prev).add(latestPatchesTurn.turnKey));
    const targetEngine = engine ?? getActiveEditorEngine();
    targetEngine?.clearDiff?.();
  }, [latestPatchesTurn, applyAllEditorPatches, engine]);

  const handleDismissBar = useCallback(() => {
    if (!latestPatchesTurn) return;
    setDismissedTurnKeys((prev) => new Set(prev).add(latestPatchesTurn.turnKey));
    editorCommandBus.dispatch({ type: 'ai:reject-diff' });
    const targetEngine = engine ?? getActiveEditorEngine();
    targetEngine?.clearDiff?.();
  }, [latestPatchesTurn, engine]);

  useEffect(() => {
    if (!latestPatchesTurn) return;
    const turnKey = latestPatchesTurn.turnKey;
    const unsubAccept = editorCommandBus.subscribe('ai:accept-diff', () => {
      setAppliedTurnKeys((prev) => (prev.has(turnKey) ? prev : new Set(prev).add(turnKey)));
    });
    const unsubReject = editorCommandBus.subscribe('ai:reject-diff', () => {
      setDismissedTurnKeys((prev) => (prev.has(turnKey) ? prev : new Set(prev).add(turnKey)));
    });
    return () => {
      unsubAccept();
      unsubReject();
    };
  }, [latestPatchesTurn]);

  return {
    latestPatchesTurn,
    setAppliedTurnKeys,
    setDismissedTurnKeys,
    isPendingReview,
    uniqueFiles,
    handleApplyAllFromBar,
    handleDismissBar,
  };
}
