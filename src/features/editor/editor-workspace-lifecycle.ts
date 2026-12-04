/**
 * editor-workspace-lifecycle.ts
 *
 * Centralized Feature-Level Teardown & Reset Entrypoint for the LaTeX Editor.
 * Lives at the feature root (`features/editor/`) so it can cleanly coordinate
 * reset across `core/`, `domain/`, `sdk/realtime/`, and `subsystems/` without
 * introducing reverse dependencies.
 */

import { toast } from 'sonner';
import { memoryGovernor } from '@/shared/lib/memory-governor';
import { resolveEditorScope } from './core/coordinator/editor-scope';
import { sessionCoordinator } from './core/coordinator/session.coordinator';
import { workspaceCoordinator } from './core/coordinator/workspace.coordinator';
import { usePageStore } from './core/store/editor.store';
import { registerArchiveExportPort } from './sdk/archive/zip-export';
import { registerRealtimeWorkspaceAccessPort } from './sdk/realtime/inbound-events';

registerArchiveExportPort({
  resolveScope: (input) => resolveEditorScope(input),
  syncBeforeServerRead: (spaceId) => sessionCoordinator.syncBeforeServerRead(spaceId),
});

registerRealtimeWorkspaceAccessPort({
  getWorkspaceState: () => {
    const s = usePageStore.getState();
    return { spaceId: s.spaceId, permissions: s.permissions };
  },
  setWorkspacePermissions: (input) => {
    usePageStore.getState().setWorkspaceContext(input);
  },
  notify: (level, message, options) => {
    toast[level](message, options);
  },
});
import { registerSdkPageScopeReader } from './sdk/pages/scope-port';
registerSdkPageScopeReader(() => {
  const s = usePageStore.getState();
  const rawProjectId =
    s.currentPage && 'projectId' in s.currentPage ? s.currentPage.projectId : undefined;
  const normalizedProjectId =
    typeof rawProjectId === 'string'
      ? rawProjectId
      : rawProjectId && typeof rawProjectId === 'object' && 'id' in rawProjectId
        ? (rawProjectId.id ?? null)
        : null;
  return {
    spaceId: s.spaceId,
    rootPageId: s.rootPageId,
    parentPageId: s.parentPageId,
    currentPage: s.currentPage
      ? {
          id: s.currentPage.id,
          spaceId: 'spaceId' in s.currentPage ? s.currentPage.spaceId : undefined,
          projectId: normalizedProjectId,
        }
      : null,
  };
});
import {
  clearVisualFigureBlobCache,
  getVisualFigureBlobCacheSize,
} from './core/engine/extensions/latex-visual-floats';
import {
  clearKaTeXRenderCache,
  getKaTeXRenderCacheSize,
} from './core/engine/extensions/latex-visual-math';
import { useDocumentCollaborationStore } from './core/store/collaboration.store';
import { useSearchStore } from './core/store/search.store';
import { useSettingsStore } from './core/store/settings.store';
import { useWorkspaceStore } from './core/store/workspace.store';
import { lruDocumentCache } from './domain/document/lru-document-cache';
import { latexSymbolsIndex } from './domain/latex/latex-symbols-index';
import { latexDependencyGraph } from './domain/latex/dependency-graph';
import { warmEditorStatePool } from './domain/workspace/editor-tab-pool.domain';
import { bumpWorkspaceEpoch } from './domain/workspace/workspace-epoch';
import {
  getIdleYjsProviderCount,
  getTrackedYjsIdbCount,
  reclaimIdleYjsProviders,
} from './sdk/realtime';
import {
  compilerCoordinator,
  useCompileStore,
  useViewerStore,
} from './subsystems/compiler';
import { diagnosticsCoordinator } from './subsystems/diagnostics/coordinator/diagnostics.coordinator';
import { reviewCoordinator } from './subsystems/review';
import { navigationCoordinator } from './subsystems/navigation';
import { disposeDetachedPreviewBridges } from './subsystems/navigation/coordinator/detached-preview.bridge';

export interface ResetEditorWorkspaceOptions {
  /**
   * Skip flushing pending Yjs edits before clearing the provider pool.
   * Defaults to `true` for hard resets/tests; route transitions pass `false`.
   */
  skipFlush?: boolean;
  /** Optional workspace/page scope identifier emitted with the `workspace:reset` command. */
  scopeId?: string;
  /**
   * When `true` (e.g. on user sign-out / `memoryGovernor.reclaim('logout')`),
   * deletes 100% of cached `flux-yjs:*` IndexedDB databases so zero plaintext
   * CRDT manuscript data survives logout.
   */
  wipeOfflineStorage?: boolean;
}

/**
 * Synchronously resets all workspace-scoped editor singletons, Zustand stores,
 * caches, diagnostics, detached preview channels, and Yjs provider pools so
 * switching pages/projects or signing out never leaks stale state.
 */
export function resetEditorWorkspace(options: ResetEditorWorkspaceOptions = {}): void {
  const { skipFlush = true, scopeId, wipeOfflineStorage = false } = options;
  bumpWorkspaceEpoch();

  compilerCoordinator.dispose();
  useCompileStore.getState().resetCompiler();
  useViewerStore.getState().resetViewerState();
  useWorkspaceStore.getState().setPdfDetached(false);

  disposeDetachedPreviewBridges();
  navigationCoordinator.initCommandSubscriptions(true);

  workspaceCoordinator.resetAllState({ skipFlush, scopeId, wipeOfflineStorage });
  warmEditorStatePool.clear();
  clearVisualFigureBlobCache();
  clearKaTeXRenderCache();

  latexSymbolsIndex.clear();
  latexDependencyGraph.clear();
  diagnosticsCoordinator.clear();
  reviewCoordinator.reset();
  navigationCoordinator.clearPendingLineJump();
  navigationCoordinator.resetDiagnosticState();
  useSearchStore.getState().reset();
  useSettingsStore.getState().setIsLocked(false);

  const collabStore = useDocumentCollaborationStore.getState();
  collabStore.clearCollaborators();
  collabStore.clearPendingComment();
  collabStore.setActiveDraftComment(null);
}

if (typeof window !== 'undefined') {
  memoryGovernor.register({
    id: 'editor-workspace-memory',
    domain: 'editor',
    priority: 20,
    reclaim: ({ level }) => {
      if (level === 'logout') {
        const docStats = lruDocumentCache.getStats();
        const evicted =
          docStats.size +
          warmEditorStatePool.size +
          getIdleYjsProviderCount() +
          getTrackedYjsIdbCount() +
          getVisualFigureBlobCacheSize() +
          getKaTeXRenderCacheSize();
        resetEditorWorkspace({ skipFlush: true, wipeOfflineStorage: true });
        return evicted;
      }

      if (level === 'route-handover' || level === 'tab-hidden' || level === 'pressure') {
        const reclaimedIdleProviders = reclaimIdleYjsProviders();
        const evicted =
          reclaimedIdleProviders +
          warmEditorStatePool.size +
          getVisualFigureBlobCacheSize() +
          getKaTeXRenderCacheSize();
        warmEditorStatePool.clear();
        clearVisualFigureBlobCache();
        clearKaTeXRenderCache();
        return evicted;
      }
      return 0;
    },
    getStats: () => {
      const docStats = lruDocumentCache.getStats();
      const warmTabs = warmEditorStatePool.size;
      const warmTabBytes = warmEditorStatePool.estimatedBytes;
      const idleYjsProviders = getIdleYjsProviderCount();
      const figureBlobs = getVisualFigureBlobCacheSize();
      const katexEntries = getKaTeXRenderCacheSize();
      return {
        id: 'editor-workspace-memory',
        domain: 'editor',
        entryCount: docStats.size + warmTabs + idleYjsProviders + figureBlobs + katexEntries,
        estimatedBytes: docStats.totalBytes + warmTabBytes,
        details: {
          lruDocs: docStats.size,
          lruDirtyDocs: docStats.dirtyCount,
          warmEditorTabs: warmTabs,
          warmEditorTabBytes: warmTabBytes,
          idleYjsProviders,
          offlineYjsDbs: getTrackedYjsIdbCount(),
          figureBlobs,
          katexEntries,
        },
      };
    },
  });
}
