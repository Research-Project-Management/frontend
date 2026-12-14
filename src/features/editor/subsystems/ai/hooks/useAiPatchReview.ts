import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EditorPatchItem } from '@/features/ai';
import {
  editorCommandBus,
  getActiveEditorEngine,
  usePageStore,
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

export interface ApplyAllEditorPatchesResult {
  applied: number;
  failed: number;
  queued?: number;
  failedFilePaths?: string[];
}

export interface UseAiPatchReviewParams {
  messages: readonly PatchMessageLike[];
  engine: IEditorEngine | null;
  applyAllEditorPatches: (patches: EditorPatchItem[]) => ApplyAllEditorPatchesResult | void;
}

const RESOLVED_FILES_STORAGE_KEY = 'flux:ai:resolved-patch-files';

function makePatchFileKey(turnKey: string, filePath: string): string {
  return `${turnKey}::${filePath.trim().replace(/^\/+/, '')}`;
}

function loadResolvedFileKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.sessionStorage.getItem(RESOLVED_FILES_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((k): k is string => typeof k === 'string'))
      : new Set();
  } catch (_err) {
    // Ignore storage read errors in restricted browser contexts.
    return new Set();
  }
}

function saveResolvedFileKeys(keys: Set<string>): void {
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify(Array.from(keys).slice(-200));
  try {
    window.sessionStorage.setItem(RESOLVED_FILES_STORAGE_KEY, serialized);
  } catch (_err) {
    // Ignore storage quota/access errors.
  }
}

function findLatestPatchesTurn(
  messages: readonly PatchMessageLike[],
): { turnKey: string; patches: EditorPatchItem[] } | null {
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
}

export function useAiPatchReview({
  messages,
  engine,
  applyAllEditorPatches,
}: UseAiPatchReviewParams) {
  const [resolvedFileKeys, setResolvedFileKeys] = useState<Set<string>>(loadResolvedFileKeys);

  useEffect(() => {
    if (resolvedFileKeys.size > 0) {
      saveResolvedFileKeys(resolvedFileKeys);
    }
  }, [resolvedFileKeys]);

  const activeFilePage = usePageStore((s) => s.activeFilePage);
  const latestPatchesTurn = useMemo(() => findLatestPatchesTurn(messages), [messages]);

  const remainingPatches = useMemo<EditorPatchItem[]>(() => {
    if (!latestPatchesTurn) return [];
    const activeEngine = engine ?? getActiveEditorEngine();
    const activeContent = activeEngine?.getContent?.();
    const hasContent = typeof activeContent === 'string' && activeContent.length > 0;
    const activeFileId = activeFilePage?.id ?? '';
    const activePath = (activeFilePage?.path || activeFilePage?.title || '')
      .trim()
      .replace(/^\/+/, '')
      .replace(/\\/g, '/');

    return latestPatchesTurn.patches.filter((patch) => {
      const key = makePatchFileKey(latestPatchesTurn.turnKey, patch.filePath);
      if (resolvedFileKeys.has(key)) return false;

      if (hasContent) {
        const cleanPatchPath = (patch.filePath || '')
          .trim()
          .replace(/^\/+/, '')
          .replace(/\\/g, '/');
        const matchesActiveFile =
          (Boolean(patch.fileId) && Boolean(activeFileId) && patch.fileId === activeFileId) ||
          (Boolean(cleanPatchPath) &&
            Boolean(activePath) &&
            (cleanPatchPath === activePath ||
              activePath.endsWith(`/${cleanPatchPath}`) ||
              cleanPatchPath.endsWith(`/${activePath}`)));

        if (matchesActiveFile) {
          const replaceNeedle = patch.replaceText?.trim();
          const searchNeedle = patch.searchText?.trim();
          const alreadyApplied =
            Boolean(replaceNeedle && activeContent.includes(replaceNeedle)) &&
            (!searchNeedle || !activeContent.includes(searchNeedle));
          if (alreadyApplied) {
            return false;
          }
        }
      }
      return true;
    });
  }, [latestPatchesTurn, resolvedFileKeys, engine, activeFilePage]);

  const uniqueFiles = useMemo<PendingPatchFileSummary[]>(() => {
    const map = new Map<string, PendingPatchFileSummary>();
    for (const patch of remainingPatches) {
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
  }, [remainingPatches]);

  const isPendingReview = uniqueFiles.length > 0;

  const markFileResolved = useCallback((turnKey: string, filePath?: string | null) => {
    const cleanPath = (filePath || '').trim();
    if (!cleanPath) return;
    const key = makePatchFileKey(turnKey, cleanPath);
    setResolvedFileKeys((prev) => new Set(prev).add(key));
  }, []);

  const markTurnResolved = useCallback((turnKey: string, patches: readonly EditorPatchItem[]) => {
    setResolvedFileKeys((prev) => {
      const next = new Set(prev);
      for (const patch of patches) {
        next.add(makePatchFileKey(turnKey, patch.filePath));
      }
      return next;
    });
  }, []);

  const handleApplyAllFromBar = useCallback(() => {
    if (!latestPatchesTurn || remainingPatches.length === 0) return;
    const result = applyAllEditorPatches(remainingPatches);
    if (result && result.failed > 0) {
      const failedSet = new Set(
        (result.failedFilePaths ?? []).map((p) => p.trim().replace(/^\/+/, '').replace(/\\/g, '/')),
      );
      const succeededPatches =
        failedSet.size > 0
          ? remainingPatches.filter(
              (p) => !failedSet.has(p.filePath.trim().replace(/^\/+/, '').replace(/\\/g, '/')),
            )
          : [];
      if (succeededPatches.length > 0) {
        markTurnResolved(latestPatchesTurn.turnKey, succeededPatches);
      }
      if (result.applied > 0 || (result.queued ?? 0) > 0) {
        const targetEngine = engine ?? getActiveEditorEngine();
        targetEngine?.clearDiff?.();
      }
      return;
    }
    markTurnResolved(latestPatchesTurn.turnKey, remainingPatches);
    const targetEngine = engine ?? getActiveEditorEngine();
    targetEngine?.clearDiff?.();
  }, [latestPatchesTurn, remainingPatches, applyAllEditorPatches, markTurnResolved, engine]);

  const handleDismissBar = useCallback(() => {
    if (!latestPatchesTurn || remainingPatches.length === 0) return;
    markTurnResolved(latestPatchesTurn.turnKey, remainingPatches);
    editorCommandBus.dispatch({ type: 'ai:reject-diff' });
    const targetEngine = engine ?? getActiveEditorEngine();
    targetEngine?.clearDiff?.();
  }, [latestPatchesTurn, remainingPatches, markTurnResolved, engine]);

  useEffect(() => {
    if (!latestPatchesTurn || remainingPatches.length === 0) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && isPendingReview) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'TEXTAREA' || activeTag === 'INPUT') return;
        e.preventDefault();
        handleApplyAllFromBar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [latestPatchesTurn, remainingPatches.length, isPendingReview, handleApplyAllFromBar]);

  return {
    latestPatchesTurn,
    isPendingReview,
    uniqueFiles,
    handleApplyAllFromBar,
    handleDismissBar,
    markFileResolved,
  };
}
