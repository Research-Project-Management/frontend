/**
 * flush-barrier.ts
 *
 * Pre-Compilation Atomic Consistency & Persistence Flush Barrier (Deep Module Pattern).
 * Follows Matt Pocock's Codebase Design principles:
 * - Solves compilation-time inconsistency between dirty editor memory buffers and persistent storage.
 * - Synchronously commits debounced drafts into local storage (IndexedDB) to guard against crashes.
 * - Synchronizes active editor in-memory content to LRU model and dirty registry.
 * - Waits for remote persistence before allowing the compilation pipeline to proceed.
 */

import { sessionCoordinator } from '@/features/editor/core/coordinator/session.coordinator';
import { getAllRegisteredEngines } from '@/features/editor/core/bus/engine-registry';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { useCompileStore } from '@/features/editor/core/store/compile.store';
import type { CompileReport, DiagnosticsSummary } from '@/features/editor/domain/types/compiler.types';

export interface FlushBarrierResult {
  dirtyFileCount: number;
  activeFlushed: boolean;
  flushSucceeded: boolean;
  failedFileIds: string[];
}

export function createFlushFailureReport(
  failedFileIds: string[],
  mainFile: string,
  summary: DiagnosticsSummary,
): CompileReport {
  const fileNames = failedFileIds.map((fileId) =>
    lruDocumentCache.getModel(fileId)?.filePath || fileId,
  );
  const message = `Could not save the latest changes in ${fileNames.join(', ')}. Your edits are still in the editor. Try again after syncing.`;
  return {
    outcome: 'clsi-unavailable',
    errorMessage: message,
    diagnostics: [],
    summary: { ...summary },
    validationIssues: [],
    logText: message,
    logMeta: null,
    compiledAt: null,
    mainFile,
  };
}

/**
 * Pre-compilation flush barrier:
 * 1. Synchronizes all mounted editor in-memory text buffers (primary & secondary split panes)
 *    plus explicit active document content with LRU cache and dirty store.
 * 2. Awaits persistence completion. A compile must not start against a partially
 *    saved project snapshot.
 */
export async function executeFlushBarrier(
  activeFileId?: string,
  activeContent?: string,
): Promise<FlushBarrierResult> {
  // 1. Synchronize all mounted editor engines (primary + secondary split panes)
  let activeFlushed = false;
  const registeredEngines = getAllRegisteredEngines?.();
  if (registeredEngines) {
    for (const [fid, engine] of registeredEngines.entries()) {
      const engineContent = engine?.getContent?.();
      if (typeof engineContent === 'string') {
        const model = lruDocumentCache.getModel(fid);
        if (!model || model.content !== engineContent) {
          lruDocumentCache.updateContent(fid, engineContent, true);
          useCompileStore.getState().markDirty(fid, engineContent);
          if (fid === activeFileId) {
            activeFlushed = true;
          }
        }
      }
    }
  }

  // 2. Synchronize active document content if explicitly provided
  if (activeFileId && activeContent !== undefined) {
    const model = lruDocumentCache.getModel(activeFileId);
    if (!model || model.content !== activeContent) {
      lruDocumentCache.updateContent(activeFileId, activeContent, true);
      useCompileStore.getState().markDirty(activeFileId, activeContent);
      activeFlushed = true;
    }
  }

  // A manual compile is an explicit request to build the latest saved text.
  // Realtime flushFile acknowledges queueing, not server persistence, so wait
  // until the collaboration provider confirms each captured document version.
  const capturedVersions = new Map<string, number>(
    lruDocumentCache.getDirtyModels().map((model) => [model.fileId, lruDocumentCache.getContentVersion(model.fileId)]),
  );
  const flushResult = await sessionCoordinator.flushAllPending();

  const failedFileIds = [...new Set([
    ...flushResult.results.filter((result) => !result.success).map((result) => result.fileId),
  ])];
  const realtimeFileIds = [...capturedVersions.keys()].filter((fileId) =>
    sessionCoordinator.isRealtimeConnected(fileId),
  );
  if (realtimeFileIds.length > 0) {
    const acked = await sessionCoordinator.waitForRealtimePersistence(
      realtimeFileIds,
      capturedVersions,
      12_000,
    );
    failedFileIds.push(...acked.failedFileIds);
  }

  const dirtyFileCount = useCompileStore.getState().getDirtyFiles().length;
  return {
    dirtyFileCount,
    activeFlushed,
    flushSucceeded: failedFileIds.length === 0,
    failedFileIds: [...new Set(failedFileIds)],
  };
}
