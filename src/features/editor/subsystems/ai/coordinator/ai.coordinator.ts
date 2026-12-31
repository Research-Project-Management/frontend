/**
 * ai.coordinator.ts
 *
 * Headless AI Research & Error Assist Coordinator (Coordinators Layer).
 * Location: `features/editor/subsystems/ai/coordinator/ai.coordinator.ts`
 */

import {
  getActiveEditorEngine,
  getEditorEngineForFile,
  documentFacade,
  editorCommandBus,
  usePageStore,
  sessionCoordinator,
} from '@/features/editor/core';
import { resolveCurrentSessionCapability } from '@/features/editor/core/store/editor.store';
import { transitionEditorSessionMode } from '@/features/editor/core/store/settings.store';
import {
  deriveServerPermissionGrant,
  isEffectiveSessionReadOnly,
  isServerGrantEditable,
} from '@/features/editor/domain/permissions/editing-capability.policy';
import { subscribeEditorEngineChanges } from '@/features/editor/core/bus/engine-registry';
import { resolveEditorScopeFromState } from '@/features/editor/core/coordinator/editor-scope';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import {
  computePreambleInsertion,
  isPreambleOnlySnippet,
} from '@/features/editor/domain/latex/latex-preamble-patch';
import { getActiveYjsProvider, updateActiveYjsDocContent } from '@/features/editor/core/collaboration/realtime.facade';
import { aiNotify, type EditorPatchItem } from '@/features/ai';
import type { DiffProposal, IEditorEngine } from '@/features/editor/domain/types/ports/editor-engine.port';
import {
  PendingPatchStore,
  buildReplacementDiffProposal,
  normalizePatchFileKey,
  parseUnifiedDiffSnippet,
  partitionNonOverlappingPatches,
  resolveAnchorInContent,
  resolveSafeCursorInsertion,
  type ResolvedAnchorRange,
} from '../model/patch-anchor.resolver';

export type { ResolvedAnchorRange };
export {
  PendingPatchStore,
  parseUnifiedDiffSnippet,
  partitionNonOverlappingPatches,
  resolveAnchorInContent,
  resolveSafeCursorInsertion,
};

function makeDiffId(prefix = 'diff'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export class AiCoordinator {
  private initialized = false;
  private readonly pendingStore = new PendingPatchStore();
  private readonly disposers: Array<() => void> = [];

  constructor() {
    this.initCommandSubscriptions();
    const unsubEngine = subscribeEditorEngineChanges(() => {
      this.drainMountedAutoApplyPatches();
    });
    if (typeof unsubEngine === 'function') this.disposers.push(unsubEngine);
  }

  public dispose(): void {
    while (this.disposers.length > 0) {
      this.disposers.pop()?.();
    }
  }

  private resolveKnownPathForFileId(fileId: string, explicitPath?: string): string {
    if (explicitPath) return normalizePatchFileKey(explicitPath);
    if (!fileId) return '';
    const cachedPath = lruDocumentCache.getModel(fileId)?.filePath;
    if (cachedPath) return normalizePatchFileKey(cachedPath);

    const pageStore = usePageStore.getState();
    const activeDoc = pageStore.activeFilePage || pageStore.getActiveDocument?.();
    if (activeDoc?.id === fileId) {
      return normalizePatchFileKey(activeDoc.path || activeDoc.title);
    }
    const rootPage = pageStore.currentPage;
    if (rootPage && 'files' in rootPage && Array.isArray(rootPage.files)) {
      const matchedFile = rootPage.files.find((f) => f.id === fileId);
      if (matchedFile) {
        return normalizePatchFileKey(matchedFile.path || matchedFile.title);
      }
    }
    return '';
  }

  public setPendingDiffForFile(fileId: string, proposal: DiffProposal, filePath?: string): void {
    if (!fileId && !filePath) return;
    this.pendingStore.setProposal(fileId, proposal, this.resolveKnownPathForFileId(fileId, filePath));
  }

  public getPendingPatchesForFile(fileKey: string, filePath?: string): readonly EditorPatchItem[] {
    if (!fileKey && !filePath) return [];
    return this.pendingStore.getPatches(fileKey, this.resolveKnownPathForFileId(fileKey, filePath));
  }

  private applyPatchItemsToEngine(
    engine: IEditorEngine,
    items: readonly EditorPatchItem[],
  ): { applied: number; failed: number } {
    let applied = 0;
    let failed = 0;
    const content = engine.getContent();
    const candidates: Array<{ patch: EditorPatchItem; resolved: ResolvedAnchorRange }> = [];
    for (const patch of items) {
      const resolved = resolveAnchorInContent(content, patch);
      if (!resolved) failed += 1;
      else candidates.push({ patch, resolved });
    }

    const { accepted, rejectedCount } = partitionNonOverlappingPatches(candidates);
    failed += rejectedCount;

    if (typeof engine.applyBatchChanges === 'function' && accepted.length > 0) {
      const orderedForBatch = [...accepted].sort(
        (a, b) => a.resolved.from - b.resolved.from || a.resolved.to - b.resolved.to,
      );
      engine.applyBatchChanges(
        orderedForBatch.map(({ resolved }) => ({
          from: resolved.from,
          to: resolved.to,
          insert: resolved.replacementText,
        })),
      );
      for (const { patch, resolved } of orderedForBatch) {
        const diffId = patch.id || makeDiffId();
        editorCommandBus.dispatch({
          type: 'ai:diff-resolved',
          action: 'accept',
          proposalId: diffId,
          proposal: {
            id: diffId,
            from: resolved.from,
            to: resolved.to,
            originalText: resolved.originalText,
            replacementText: resolved.replacementText,
            title: patch.title,
            createdAt: Date.now(),
          },
        });
        applied += 1;
      }
    } else {
      const bottomToTop = [...accepted].sort(
        (a, b) => b.resolved.from - a.resolved.from || b.resolved.to - a.resolved.to,
      );
      for (const { patch, resolved } of bottomToTop) {
        const diffId = patch.id || makeDiffId();
        if (engine.proposeDiff && engine.acceptDiff) {
          engine.proposeDiff({
            id: diffId,
            from: resolved.from,
            to: resolved.to,
            originalText: resolved.originalText,
            replacementText: resolved.replacementText,
            title: patch.title,
            createdAt: Date.now(),
          });
          engine.acceptDiff(diffId);
          applied += 1;
        } else if (engine.replaceRange) {
          engine.replaceRange(resolved.replacementText, resolved.from, resolved.to);
          applied += 1;
        } else {
          failed += 1;
        }
      }
    }
    engine.focus();
    return { applied, failed };
  }

  public drainPendingPatchesForFile(
    fileId: string,
    filePath?: string,
    engineOverride?: IEditorEngine | null,
  ): { applied: number; failed: number } {
    const knownPath = this.resolveKnownPathForFileId(fileId, filePath);
    if (this.pendingStore.getPatches(fileId, knownPath).length === 0) {
      return { applied: 0, failed: 0 };
    }

    const engine = engineOverride ?? (fileId ? getEditorEngineForFile(fileId) : null);
    if (!engine || engine.isReadOnly?.()) return { applied: 0, failed: 0 };

    const wasAutoApply = this.pendingStore.isAutoApply(fileId, knownPath);
    const queued = this.pendingStore.takeAllPatches(fileId, knownPath);
    const result =
      queued.length > 0 ? this.applyPatchItemsToEngine(engine, queued) : { applied: 0, failed: 0 };
    if (wasAutoApply && this.pendingStore.listAutoApplyEntries().length > 0) {
      queueMicrotask(() => this.drainMountedAutoApplyPatches(true));
    }
    return result;
  }

  private drainMountedAutoApplyPatches(openNextUnmounted = false): void {
    let drainedAny = false;
    let nextUnmounted: { targetKey: string; filePath: string } | null = null;
    for (const entry of this.pendingStore.listAutoApplyEntries()) {
      const resolvedId =
        entry.fileId ||
        entry.patches[0]?.fileId?.trim() ||
        (entry.filePath ? lruDocumentCache.findByPath(entry.filePath)?.fileId || '' : '');
      const engine =
        (resolvedId ? getEditorEngineForFile(resolvedId) : null) ??
        (entry.filePath ? getEditorEngineForFile(entry.filePath) : null);

      if (engine && !engine.isReadOnly?.()) {
        const queued = this.pendingStore.takeAllPatches(entry.fileId, entry.filePath);
        if (queued.length > 0) {
          this.applyPatchItemsToEngine(engine, queued);
          drainedAny = true;
        }
      } else if (!engine && !nextUnmounted) {
        const targetKey = resolvedId || entry.filePath;
        if (targetKey) {
          nextUnmounted = { targetKey, filePath: entry.patches[0]?.filePath || entry.filePath };
        }
      }
    }
    if ((drainedAny || openNextUnmounted) && nextUnmounted) {
      const target = nextUnmounted;
      queueMicrotask(() => {
        editorCommandBus.dispatch({
          type: 'workspace:open-file',
          fileId: target.targetKey,
          filePath: target.filePath,
        });
      });
    }
  }

  public consumePendingDiffForFile(
    fileId: string,
    docText?: string,
    filePath?: string,
  ): DiffProposal | null {
    if (!fileId && !filePath) return null;
    const knownPath = this.resolveKnownPathForFileId(fileId, filePath);

    const proposal = this.pendingStore.consumeProposal(fileId, knownPath);
    if (proposal) return proposal;

    if (this.pendingStore.isAutoApply(fileId, knownPath)) {
      const engine = fileId ? getEditorEngineForFile(fileId) : null;
      if (engine && !engine.isReadOnly?.()) {
        this.drainPendingPatchesForFile(fileId, knownPath, engine);
      }
      return null;
    }

    if (typeof docText === 'string') {
      const pendingPatch = this.pendingStore.shiftNextPatch(fileId, knownPath);
      if (pendingPatch) {
        const resolved = resolveAnchorInContent(docText, pendingPatch);
        if (!resolved) {
          aiNotify.anchorChanged(pendingPatch.filePath);
          return null;
        }
        return {
          id: pendingPatch.id || makeDiffId(),
          from: resolved.from,
          to: resolved.to,
          originalText: resolved.originalText,
          replacementText: resolved.replacementText,
          title: pendingPatch.title,
          createdAt: Date.now(),
        };
      }
    }
    return null;
  }

  public clearPendingDiffForFile(fileId: string, filePath?: string): void {
    if (!fileId && !filePath) return;
    this.pendingStore.clear(fileId, this.resolveKnownPathForFileId(fileId, filePath));
  }

  private resolveTargetFile(patch: Pick<EditorPatchItem, 'fileId' | 'filePath'>): {
    targetFileId: string;
    cleanPatchPath: string;
    engine: IEditorEngine | null;
    isActive: boolean;
  } {
    const pageStore = usePageStore.getState();
    const activeDoc = pageStore.activeFilePage || pageStore.getActiveDocument?.();
    const activeFileId = resolveEditorScopeFromState(pageStore).activeFileId || '';
    const activePath = normalizePatchFileKey(activeDoc?.path || activeDoc?.title);
    const cleanPatchPath = normalizePatchFileKey(patch.filePath);

    const resolvedId =
      (patch.fileId && patch.fileId.trim()) ||
      (cleanPatchPath && activePath && cleanPatchPath === activePath ? activeFileId : '') ||
      (cleanPatchPath ? lruDocumentCache.findByPath(cleanPatchPath)?.fileId || '' : activeFileId) ||
      '';

    const exactEngine = resolvedId ? getEditorEngineForFile(resolvedId) : null;
    const isActive =
      Boolean(resolvedId && resolvedId === activeFileId) ||
      (!resolvedId && Boolean(!cleanPatchPath || (activePath && cleanPatchPath === activePath)));
    const engine = exactEngine ?? (isActive ? getActiveEditorEngine() : null);
    const fallbackTargetId = !cleanPatchPath || cleanPatchPath === activePath ? activeFileId : '';

    return { targetFileId: resolvedId || fallbackTargetId, cleanPatchPath, engine, isActive };
  }

  public proposePatch(patch: EditorPatchItem): boolean {
    const { targetFileId, cleanPatchPath, engine, isActive } = this.resolveTargetFile(patch);
    if (engine?.isReadOnly?.()) {
      const canEdit = isServerGrantEditable(
        deriveServerPermissionGrant(usePageStore.getState().permissions),
      );
      if (!canEdit) {
        aiNotify.readOnly();
        return false;
      }
      transitionEditorSessionMode('editing');
    }

    if (engine?.proposeDiff) {
      const content = engine.getContent();
      const resolved = resolveAnchorInContent(content, patch);
      if (!resolved) {
        const replaceNeedle = patch.replaceText?.trim();
        const searchNeedle = patch.searchText?.trim();
        const looksAlreadyApplied =
          Boolean(searchNeedle && !content.includes(searchNeedle)) &&
          (!replaceNeedle || content.includes(replaceNeedle));
        if (looksAlreadyApplied && typeof patch.fromLine === 'number') {
          engine.jumpToLine?.(patch.fromLine);
          engine.focus();
          return true;
        }
        aiNotify.anchorChanged(patch.filePath);
        return false;
      }

      this.clearPendingDiffForFile(targetFileId, cleanPatchPath);
      engine.proposeDiff({
        id: patch.id || makeDiffId(),
        from: resolved.from,
        to: resolved.to,
        originalText: resolved.originalText,
        replacementText: resolved.replacementText,
        title: patch.title,
        createdAt: Date.now(),
      });
      engine.focus();
      return true;
    }

    const deferKey = targetFileId || cleanPatchPath;
    if (deferKey && !isActive) {
      this.pendingStore.setPatches(targetFileId, cleanPatchPath, [patch], false, false);
      editorCommandBus.dispatch({
        type: 'workspace:open-file',
        fileId: targetFileId || deferKey,
        filePath: patch.filePath,
      });
      aiNotify.openingFile(patch.filePath);
      return true;
    }

    aiNotify.fileNotOpen(patch.filePath);
    return false;
  }

  public applyAllPatches(patches: readonly EditorPatchItem[]): { applied: number; failed: number } {
    const { applied, failed } = this.applyAllPatchesDetailed(patches);
    return { applied, failed };
  }

  public applyAllPatchesDetailed(patches: readonly EditorPatchItem[]): {
    applied: number;
    failed: number;
    queued: number;
    failedFilePaths: string[];
  } {
    let applied = 0;
    let failed = 0;
    let queued = 0;
    const failedFilePaths: string[] = [];
    let openedDeferred = false;

    type TargetGroup = ReturnType<AiCoordinator['resolveTargetFile']> & { items: EditorPatchItem[] };
    const byTarget = new Map<string, TargetGroup>();
    for (const patch of patches) {
      const target = this.resolveTargetFile(patch);
      const bucketKey = target.targetFileId || target.cleanPatchPath;
      const existing = byTarget.get(bucketKey);
      if (existing) existing.items.push(patch);
      else byTarget.set(bucketKey, { ...target, items: [patch] });
    }

    for (const [targetKey, group] of byTarget) {
      const { targetFileId, cleanPatchPath, engine, isActive, items } = group;
      if (!engine || engine.isReadOnly?.()) {
        if (!engine && targetKey && !isActive && items.length > 0) {
          // Mark every unopened target file for auto-apply so FIFO draining handles all of them
          this.pendingStore.setPatches(targetFileId, cleanPatchPath, items, true, true);
          queued += items.length;
          if (!openedDeferred) {
            editorCommandBus.dispatch({
              type: 'workspace:open-file',
              fileId: targetKey,
              filePath: items[0].filePath,
            });
            openedDeferred = true;
          }
          continue;
        }
        failed += items.length;
        const failedPath = cleanPatchPath || normalizePatchFileKey(items[0]?.filePath);
        if (failedPath) failedFilePaths.push(failedPath);
        continue;
      }

      const res = this.applyPatchItemsToEngine(engine, items);
      applied += res.applied;
      failed += res.failed;
      if (res.failed > 0) {
        const failedPath = cleanPatchPath || normalizePatchFileKey(items[0]?.filePath);
        if (failedPath) failedFilePaths.push(failedPath);
      }
    }

    return { applied, failed, queued, failedFilePaths };
  }

  public initCommandSubscriptions(force = false): void {
    if (typeof window === 'undefined') return;
    if (this.initialized && !force) return;
    this.initialized = true;

    editorCommandBus.registerExecutor('ai:apply-fix', async (cmd) => {
      return this.applyReplacement(cmd.fileId, cmd.line, cmd.replacement);
    });

    const resolveTargetEngine = (cmdFileId?: string): IEditorEngine | null => {
      const activeFileId = resolveEditorScopeFromState(usePageStore.getState()).activeFileId;
      if (cmdFileId && cmdFileId !== activeFileId) {
        // Explicit target file differs from active file: never silently corrupt the active editor.
        return getEditorEngineForFile(cmdFileId);
      }
      const targetFileId = cmdFileId || activeFileId;
      return (targetFileId ? getEditorEngineForFile(targetFileId) : null) ?? getActiveEditorEngine();
    };

    editorCommandBus.subscribe('ai:propose-diff', (cmd) => {
      resolveTargetEngine(cmd.fileId)?.proposeDiff?.(cmd.proposal);
    });
    editorCommandBus.subscribe('ai:accept-diff', (cmd) => {
      resolveTargetEngine(cmd.fileId)?.acceptDiff?.(cmd.diffId);
    });
    editorCommandBus.subscribe('ai:reject-diff', (cmd) => {
      resolveTargetEngine(cmd.fileId)?.rejectDiff?.(cmd.diffId);
    });
    editorCommandBus.subscribe('ai:diff-resolved', (cmd) => {
      if (cmd.action === 'accept') {
        editorCommandBus.dispatch({ type: 'compiler:trigger', draft: true });
      }
    });
  }
  public proposeDiff(
    fileId: string,
    replacement: string,
    options?: { line?: number; endLine?: number; title?: string },
  ): boolean {
    if (!replacement) return false;

    const pageStore = usePageStore.getState();
    const activeFileId = resolveEditorScopeFromState(pageStore).activeFileId || '';
    const exactEngine = fileId ? getEditorEngineForFile(fileId) : null;
    const isTargetingActive = !fileId || fileId === activeFileId;
    const engine = exactEngine || (isTargetingActive ? getActiveEditorEngine() : null);

    if (engine?.isReadOnly?.()) {
      aiNotify.readOnly();
      return false;
    }

    const content =
      engine?.getContent() ??
      (fileId ? lruDocumentCache.getModel(fileId)?.content ?? documentFacade.getDocumentContent(fileId) : '') ??
      '';

    const resolution = buildReplacementDiffProposal({
      content,
      replacement,
      makeId: () => makeDiffId(),
      options,
      hasEngineProposalSupport: typeof engine?.proposeDiff === 'function',
      isTargetingActive,
      fileId,
      selectionOffsets: engine?.getSelectionOffsets?.() ?? null,
      selectedText: engine?.getSelectedText?.(),
    });

    if (resolution.kind === 'empty') return false;
    if (resolution.kind === 'already_in_preamble') {
      aiNotify.alreadyInPreamble();
      return true;
    }
    if (resolution.kind === 'anchor_changed') {
      aiNotify.anchorChanged(pageStore.activeFilePage?.title);
      return false;
    }
    if (resolution.kind === 'proposal') {
      if (engine?.proposeDiff) {
        this.clearPendingDiffForFile(fileId);
        engine.proposeDiff(resolution.proposal);
        return true;
      }
      if (fileId && !isTargetingActive) {
        this.setPendingDiffForFile(fileId, resolution.proposal);
        return true;
      }
      return false;
    }

    // AI proposals must never fall through to a direct mutation. A direct
    // replacement is only safe when the caller explicitly chose that command;
    // this seam always represents an AI suggestion and therefore must preserve
    // Diff Review as the write gate.
    aiNotify.anchorChanged(pageStore.activeFilePage?.title);
    return false;
  }

  public applyReplacement(fileId: string, line?: number, replacement?: string): boolean {
    if (!replacement) return false;
    return this.proposeDiff(fileId, replacement, { line });
  }

  public applyDirect(fileId: string, line?: number, replacement?: string): boolean {
    if (!replacement) return false;
    if (isEffectiveSessionReadOnly(resolveCurrentSessionCapability())) return false;

    const activeFileId = resolveEditorScopeFromState(usePageStore.getState()).activeFileId || '';
    const isTargetingActive = !fileId || fileId === activeFileId;
    const engine =
      (fileId ? getEditorEngineForFile(fileId) : null) ??
      (isTargetingActive ? getActiveEditorEngine() : null);

    if (engine) {
      if (engine.isReadOnly?.()) return false;
      engine.insertText(replacement);
      const updatedContent = engine.getContent();
      if (fileId) updateActiveYjsDocContent(fileId, updatedContent, undefined, 'ai-direct-patch');
      sessionCoordinator.notifyContentChange(fileId, updatedContent);
      aiNotify.codeApplied();
      return true;
    }

    const model = fileId ? lruDocumentCache.getModel(fileId) : null;
    const pooledProvider = fileId ? getActiveYjsProvider(fileId) : null;
    const baseContent = model?.content ?? pooledProvider?.yText.toJSON();

    if (baseContent !== undefined) {
      let nextContent = baseContent;
      const preamblePatch = isPreambleOnlySnippet(replacement)
        ? computePreambleInsertion(baseContent, replacement)
        : null;
      if (preamblePatch) {
        nextContent = preamblePatch.updated;
      } else if (typeof line === 'number' && line > 0) {
        const lines = baseContent.split('\n');
        const idx = Math.max(0, Math.min(line - 1, Math.max(0, lines.length - 1)));
        lines[idx] = replacement;
        nextContent = lines.join('\n');
      } else {
        nextContent = baseContent ? `${baseContent}\n${replacement}` : replacement;
      }
      const projectId =
        model?.projectId ||
        model?.spaceId ||
        pooledProvider?.spaceId ||
        usePageStore.getState().getSpaceId() ||
        undefined;
      if (fileId) updateActiveYjsDocContent(fileId, nextContent, projectId, 'ai-direct-patch');
      sessionCoordinator.notifyContentChange(fileId, nextContent);
      aiNotify.codeApplied();
      return true;
    }

    return false;
  }
}

export const aiCoordinator = new AiCoordinator();
