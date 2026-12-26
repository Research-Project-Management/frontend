/** Coordinates document persistence, realtime synchronization, and session conflicts. */
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import {
  createInitialSessionContext,
  sessionFsmTransition,
  type DocumentSessionState,
  type SessionFsmContext,
} from '@/features/editor/domain/document/session-fsm';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import { latexDependencyGraph } from '@/features/editor/domain/latex/dependency-graph';
import { docs as pagesDocs, updater as pagesUpdater } from '@/features/editor/sdk/pages/docs.client';
import {
  clearYjsProviderPool,
  getActiveYjsProvider,
  onRealtimeDocEvicted,
} from '@/features/editor/sdk/realtime';
import { usePageStore } from '../store/editor.store';
import { useSettingsStore } from '../store/settings.store';
import { warmEditorStatePool } from '@/features/editor/domain/workspace/editor-tab-pool.domain';
import { getIsOnline } from '@/shared/lib/network';
import { editorCommandBus } from '../bus/command-bus';
import { documentFacade } from './document.facade';
import { visibilityCoordinator } from './visibility.coordinator';
import {
  DocumentConflictCoordinator,
  type DocumentConflict,
  type ConflictListener,
} from './document-conflict.coordinator';
import { RealtimePersistenceWaiter } from './realtime-persistence.waiter';
import {
  DeletedDocTombstoneRegistry, shouldUseRealtimePersistence, applyServerDocSnapshotHelper,
  clearWorkspaceTabDirty, clearPendingRealtimeFlushVersion, flushViaRealtimeYjsStrategy,
  flushViaRestCasStrategy, handleDocumentPersisted, executeResolveConflictHelper,
  executeFlushAllDirtyModelsHelper, clearDeletedFileSessionResources, finalizeTabCloseEviction,
  executeSwitchTabDeactivate, executeRemoteContentUpdatedHelper, persistWithRetry,
  type DocumentPersistencePort, type SessionPersistenceHost,
} from './session-persistence.strategy';
export { shouldUseRealtimePersistence };
export type { DocumentSessionState, DocumentConflict, ConflictListener, DocumentPersistencePort };
interface FlushAllResult { total: number; succeeded: number; failed: number; results: Array<{ fileId: string; success: boolean; error?: unknown }>; }
export type DocumentFlushResult = FlushAllResult;
export interface DocumentSessionOptions {
  persistenceAdapter?: DocumentPersistencePort;
  autoSaveDelay?: number;
  autoCompileDelay?: number;
  getProjectId?: () => string | undefined;
  isAutoCompileEnabled?: () => boolean;
}
const DEFAULT_AUTOSAVE_DELAY = 800;
const DEFAULT_AUTOCOMPILE_DELAY = 1500;
const MAX_FSM_CONTEXTS = 200;
const STRUCTURAL_DIRECTIVE_REGEX =
  /\\(?:documentclass|input|include|subfile|import|bibliography|addbibresource)/;
export class SessionCoordinator {
  private readonly customPersistenceAdapter?: DocumentPersistencePort;
  private readonly saveTimers = new Map<string, NodeJS.Timeout>();
  private readonly saveIdleHandles = new Map<string, number>();
  private compileTimer: NodeJS.Timeout | null = null;
  private readonly dagDebounceTimers = new Map<string, NodeJS.Timeout>();
  private readonly lastCompiledContentMap = new Map<string, string>();
  private inFlightFlushAllPromise: Promise<DocumentFlushResult> | null = null;
  private beforeUnloadInitialized = false;
  private readonly inFlightFileFlushes = new Map<string, Promise<boolean>>();
  private readonly fsmContexts = new Map<string, SessionFsmContext>();
  private readonly options: DocumentSessionOptions;
  private readonly realtimeConnected = new Map<string, boolean>();
  private readonly conflicts = new DocumentConflictCoordinator();
  private readonly realtimePersistenceWaiter = new RealtimePersistenceWaiter();
  private readonly deletedDocTombstones = new DeletedDocTombstoneRegistry();
  private readonly disposers: Array<() => void> = [];
  constructor(options: DocumentSessionOptions = {}) {
    this.options = options;
    this.customPersistenceAdapter = options.persistenceAdapter;
    const unregVisibility = visibilityCoordinator.registerFlushHandler(async () => {
      await this.flushAllPending();
    });
    if (typeof unregVisibility === 'function') this.disposers.push(unregVisibility);
    this.disposers.push(
      editorCommandBus.subscribe('document:content-updated', (cmd) =>
        this.handleRemoteContentUpdated(cmd.docId, cmd.content),
      ),
    );
    this.disposers.push(
      editorCommandBus.subscribe('document:persisted', (cmd) =>
        this.handlePersistedDocument(cmd),
      ),
    );
  }
  public dispose(): void {
    while (this.disposers.length > 0) {
      this.disposers.pop()?.();
    }
  }
  private get persistenceAdapter(): DocumentPersistencePort {
    return this.customPersistenceAdapter ?? pagesDocs;
  }
  private createPersistenceHost(): SessionPersistenceHost {
    return {
      persistenceAdapter: this.persistenceAdapter,
      conflicts: this.conflicts,
      autoSaveDelay: this.options.autoSaveDelay ?? DEFAULT_AUTOSAVE_DELAY,
      transitionFsm: (fileId, event) => this.transitionFsm(fileId, event),
      resolveEffectiveProjectId: (pid) => this.resolveEffectiveProjectId(pid),
      isRealtimeConnected: (fileId) => this.isRealtimeConnected(fileId),
      isDocDeleted: (fileId) => this.isDocDeleted(fileId),
      markDocDeleted: (fileId) => this.markDocDeleted(fileId),
      scheduleAutoSave: (fileId, delayMs) => this.scheduleAutoSave(fileId, delayMs),
    };
  }
  public markDocDeleted(docId: string): void {
    if (!docId) return;
    this.deletedDocTombstones.mark(docId);
    this.evictDeletedFile(docId);
  }
  public isDocDeleted(docId: string): boolean { return Boolean(docId && this.deletedDocTombstones.has(docId)); }
  public unmarkDocDeleted(docId: string): void { if (docId) this.deletedDocTombstones.unmark(docId); }
  public getFsmState(fileId: string): DocumentSessionState { return this.getOrCreateFsmContext(fileId).state; }
  private getOrCreateFsmContext(fileId: string): SessionFsmContext {
    let ctx = this.fsmContexts.get(fileId);
    if (!ctx) {
      if (this.fsmContexts.size >= MAX_FSM_CONTEXTS) {
        const oldestKey = this.fsmContexts.keys().next().value;
        if (oldestKey) this.fsmContexts.delete(oldestKey);
      }
      ctx = createInitialSessionContext(fileId);
      this.fsmContexts.set(fileId, ctx);
    }
    return ctx;
  }
  private transitionFsm(
    fileId: string,
    event: Parameters<typeof sessionFsmTransition>[1],
  ): SessionFsmContext {
    const next = sessionFsmTransition(this.getOrCreateFsmContext(fileId), event);
    this.fsmContexts.set(fileId, next);
    return next;
  }
  private resolveEffectiveProjectId(modelProjectId?: string): string {
    if (modelProjectId?.trim()) return modelProjectId;
    const fromOpt = this.options.getProjectId?.();
    if (fromOpt?.trim()) return fromOpt;
    const ps = usePageStore.getState();
    return ps.spaceId || ps.projectId || ps.rootPageId || '';
  }
  private handlePersistedDocument(payload: {
    docId: string;
    rev?: number;
    version?: number;
    savedAt?: string;
  }): void {
    handleDocumentPersisted(this.createPersistenceHost(), payload);
    this.realtimePersistenceWaiter.notify(payload.docId);
  }
  public async waitForRealtimePersistence(
    fileIds: readonly string[],
    capturedVersions: ReadonlyMap<string, number>,
    timeoutMs: number,
  ): Promise<{ failedFileIds: string[] }> {
    return this.realtimePersistenceWaiter.wait(fileIds, capturedVersions, timeoutMs);
  }
  public setRealtimeConnected(fileId: string, connected: boolean): void {
    if (this.isDocDeleted(fileId)) {
      this.realtimeConnected.delete(fileId);
      this.cancelPendingAutoSave(fileId);
      return;
    }
    this.realtimeConnected.set(fileId, connected);
    if (connected) {
      this.cancelPendingAutoSave(fileId);
      // Yjs CRDT reconnect supersedes any stale REST fallback conflict for this file.
      this.conflicts.clearConflict(fileId);
    } else {
      this.resumeAutoSaveIfDirty(fileId);
    }
  }
  public isRealtimeConnected(fileId: string): boolean {
    if (this.isDocDeleted(fileId)) return false;
    const model = lruDocumentCache.getModel(fileId);
    const projectId = this.resolveEffectiveProjectId(model?.projectId);
    const provider = getActiveYjsProvider(fileId, projectId || undefined);
    const explicitConnected = this.realtimeConnected.get(fileId);
    const activeProvider = provider && !provider.isDestroyed ? provider : null;
    const providerConnected =
      explicitConnected !== undefined
        ? explicitConnected
        : Boolean(activeProvider && activeProvider.isSynced);
    const hasYText = Boolean(
      model?.yText ||
        explicitConnected === true ||
        (activeProvider && Boolean(activeProvider.yText)),
    );
    return shouldUseRealtimePersistence({
      hasYText,
      isOnline: getIsOnline(),
      isProviderConnected: providerConnected,
      isProviderSynced: activeProvider ? activeProvider.isSynced : true,
    });
  }
  public flushDirtySnapshotsOnTeardown(): void {
    const dirtyModels = lruDocumentCache.getDirtyModels();
    for (const model of dirtyModels) {
      if (this.isDocDeleted(model.fileId) || this.isRealtimeConnected(model.fileId)) continue;
      const { fileId, content, serverRev } = model;
      void persistWithRetry(this.persistenceAdapter, fileId, content, serverRev, { skipCacheUpdate: true }).catch(
        (_err) => {
          // Best-effort teardown flush after SPA unmount; suppress unhandled rejection
        },
      );
    }
  }
  public onConflict(listener: ConflictListener): () => void {
    return this.conflicts.onConflict(listener);
  }
  public subscribeConflicts(listener: () => void): () => void {
    return this.conflicts.subscribe(listener);
  }
  public getConflict(fileId: string): DocumentConflict | undefined {
    return this.conflicts.getConflict(fileId);
  }
  public getConflicts(): DocumentConflict[] { return this.conflicts.getConflicts(); }
  public resolveConflict(
    fileId: string,
    resolution: 'keep-local' | 'take-remote' | 'custom-merge',
    mergedContent?: string,
  ): void {
    executeResolveConflictHelper({
      host: this.createPersistenceHost(),
      fileId,
      resolution,
      mergedContent,
      reindex: (fid, content) => this.reindex(fid, content),
    });
  }
  private reindex(fileId: string, content: string): void {
    const filePath = lruDocumentCache.getModel(fileId)?.filePath || fileId;
    latexSymbolsIndex.indexFile(fileId, filePath, content);
    if (content.indexOf('\\') !== -1 && STRUCTURAL_DIRECTIVE_REGEX.test(content)) {
      latexDependencyGraph.parseAndRegister(filePath, content, fileId);
    }
  }
  public handleRemoteContentUpdated(fileId: string, remoteContent: string): void {
    if (this.isDocDeleted(fileId)) return;
    executeRemoteContentUpdatedHelper({
      fileId,
      remoteContent,
      isRealtimeConnected: (fid) => this.isRealtimeConnected(fid),
      transitionRemoteEdit: (fid, v) => this.transitionFsm(fid, { type: 'REMOTE_EDIT', version: v }),
      transitionConflictDetected: (fid) => this.transitionFsm(fid, { type: 'CONFLICT_DETECTED' }),
      reindex: (fid, c) => this.reindex(fid, c),
      conflicts: this.conflicts,
    });
  }
  public initBeforeUnloadProtection(): () => void {
    if (typeof window === 'undefined' || this.beforeUnloadInitialized) return () => {};
    this.beforeUnloadInitialized = true;
    const handler = (e: BeforeUnloadEvent) => {
      if (!this.hasDirtyDocuments()) return;
      e.preventDefault();
      e.returnValue = '';
      void this.flushAllPending();
    };
    window.addEventListener('beforeunload', handler);
    return () => {
      window.removeEventListener('beforeunload', handler);
      this.beforeUnloadInitialized = false;
    };
  }
  public notifyContentChange(
    fileId: string,
    content: string,
    options?: {
      isRealtimeActive?: boolean;
      customAutoSaveDelay?: number;
      skipAutoCompile?: boolean;
      hasStructuralChange?: boolean;
      mayTouchDirectives?: boolean;
      origin?: 'local' | 'remote';
    },
    meta?: { mayTouchDirectives?: boolean },
  ): void {
    if (!fileId || this.isDocDeleted(fileId)) return;
    const isRealtime = options?.isRealtimeActive ?? this.isRealtimeConnected(fileId);
    const isRemote = options?.origin === 'remote';
    if (isRemote) {
      lruDocumentCache.applyRemoteContent(fileId, content);
      const v = lruDocumentCache.getContentVersion(fileId) || 0;
      this.transitionFsm(fileId, { type: 'REMOTE_EDIT', version: v });
    } else {
      if (isRealtime) lruDocumentCache.clearServerRev(fileId);
      lruDocumentCache.updateContent(fileId, content, true);
      const v = lruDocumentCache.getContentVersion(fileId) || 0;
      this.transitionFsm(fileId, { type: 'LOCAL_EDIT', version: v });
    }
    const filePath = lruDocumentCache.getModel(fileId)?.filePath || fileId;
    latexSymbolsIndex.indexFile(fileId, filePath, content);
    const mayTouchDirectives = meta?.mayTouchDirectives ?? options?.mayTouchDirectives;
    if (
      mayTouchDirectives !== false &&
      (options?.hasStructuralChange ?? true) &&
      content.indexOf('\\') !== -1 &&
      STRUCTURAL_DIRECTIVE_REGEX.test(content)
    ) {
      const prevTimer = this.dagDebounceTimers.get(fileId);
      if (prevTimer) clearTimeout(prevTimer);
      this.dagDebounceTimers.set(
        fileId,
        setTimeout(() => {
          this.dagDebounceTimers.delete(fileId);
          if (!this.isDocDeleted(fileId)) {
            const latestContent = lruDocumentCache.getContent(fileId) ?? content;
            latexDependencyGraph.parseAndRegister(filePath, latestContent, fileId);
          }
        }, 400),
      );
    }
    if (isRemote) return;
    if (!isRealtime) {
      this.scheduleAutoSave(
        fileId,
        options?.customAutoSaveDelay ?? this.options.autoSaveDelay ?? DEFAULT_AUTOSAVE_DELAY,
      );
    }
    if (!options?.skipAutoCompile) this.scheduleAutoCompile(fileId);
  }
  public async flushFile(fileId: string): Promise<boolean> {
    if (this.isDocDeleted(fileId)) {
      this.cancelPendingAutoSave(fileId);
      clearPendingRealtimeFlushVersion(fileId);
      return true;
    }
    const existing = this.inFlightFileFlushes.get(fileId);
    if (existing) return existing;
    const p = this.executeFlushFile(fileId).finally(() => this.inFlightFileFlushes.delete(fileId));
    this.inFlightFileFlushes.set(fileId, p);
    return p;
  }
  private cancelSaveIdleHandle(fileId: string): boolean {
    const handle = this.saveIdleHandles.get(fileId);
    if (handle === undefined) return false;
    this.saveIdleHandles.delete(fileId);
    if (typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
      window.cancelIdleCallback(handle);
    }
    return true;
  }
  private cancelAllSaveIdleHandles(): void {
    if (this.saveIdleHandles.size === 0) return;
    if (typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
      for (const h of this.saveIdleHandles.values()) window.cancelIdleCallback(h);
    }
    this.saveIdleHandles.clear();
  }
  private async executeFlushFile(fileId: string): Promise<boolean> {
    this.cancelPendingAutoSave(fileId);
    if (this.isDocDeleted(fileId)) {
      clearPendingRealtimeFlushVersion(fileId);
      return true;
    }
    const model = lruDocumentCache.getModel(fileId);
    if (!model?.isDirty) return true;
    const host = this.createPersistenceHost();
    return this.isRealtimeConnected(fileId)
      ? flushViaRealtimeYjsStrategy(host, fileId, model.projectId)
      : flushViaRestCasStrategy(host, fileId, model);
  }
  public hasDirtyDocuments(): boolean {
    return (
      this.saveTimers.size > 0 ||
      this.saveIdleHandles.size > 0 ||
      this.inFlightFileFlushes.size > 0 ||
      lruDocumentCache.getDirtyFileIds().length > 0
    );
  }
  public async flushAllPending(): Promise<DocumentFlushResult> {
    if (this.inFlightFlushAllPromise) return this.inFlightFlushAllPromise;
    this.cancelAllPendingAutoSaves();
    const dirtyModels = lruDocumentCache.getDirtyModels().filter((m) => !this.isDocDeleted(m.fileId));
    if (dirtyModels.length === 0) {
      return { total: 0, succeeded: 0, failed: 0, results: [] };
    }
    const flushPromise = executeFlushAllDirtyModelsHelper({
      dirtyModels,
      flushFile: (fid) => this.flushFile(fid),
    }).finally(() => {
      if (this.inFlightFlushAllPromise === flushPromise) {
        this.inFlightFlushAllPromise = null;
      }
    });
    this.inFlightFlushAllPromise = flushPromise;
    return flushPromise;
  }
  public async syncBeforeServerRead(spaceOrPageId?: string | null): Promise<void> {
    if (!this.hasDirtyDocuments()) return;
    const flushRes = await this.flushAllPending().catch(() => null);
    if (spaceOrPageId && (!flushRes || flushRes.total > 0)) {
      await pagesUpdater.flushProject(spaceOrPageId).catch(() => null);
    }
  }
  public switchTab(fromFileId: string | null, toFileId: string): void {
    executeSwitchTabDeactivate({
      fromFileId,
      toFileId,
      transitionDeactivate: (fid) => this.transitionFsm(fid, { type: 'DEACTIVATE' }),
      transitionActivate: (fid) => this.transitionFsm(fid, { type: 'ACTIVATE' }),
    });
  }
  public cancelPendingAutoSave(fileId: string): boolean {
    let cancelled = false;
    const timer = this.saveTimers.get(fileId);
    if (timer) {
      clearTimeout(timer);
      this.saveTimers.delete(fileId);
      cancelled = true;
    }
    if (this.cancelSaveIdleHandle(fileId)) cancelled = true;
    return cancelled;
  }
  public cancelAllPendingAutoSaves(): void {
    for (const timer of this.saveTimers.values()) clearTimeout(timer);
    this.saveTimers.clear();
    this.cancelAllSaveIdleHandles();
  }
  public resetForExternalTreeSync(
    scopeIds?: string | ReadonlyArray<string | null | undefined>,
  ): void {
    this.resetSession();
    clearYjsProviderPool({ skipFlush: true });
    const scopes = typeof scopeIds === 'string' ? [scopeIds] : Array.isArray(scopeIds) ? scopeIds : [];
    for (const scopeId of scopes) {
      if (scopeId) documentFacade.clearProjectCache(scopeId);
    }
    lruDocumentCache.discardAll();
    editorCommandBus.dispatch({ type: 'filetree:updated' });
  }
  public applyServerDocSnapshot(params: {
    docId?: string | null;
    filePath?: string | null;
    content: string;
    rev?: number;
    evictYjs?: boolean;
  }): void {
    applyServerDocSnapshotHelper({
      ...params,
      unmarkDocDeleted: (id) => this.unmarkDocDeleted(id),
      cancelPendingAutoSave: (id) => void this.cancelPendingAutoSave(id),
      conflicts: this.conflicts,
      transitionRemoteEdit: (id, version) => this.transitionFsm(id, { type: 'REMOTE_EDIT', version }),
      reindex: (id, content) => this.reindex(id, content),
    });
  }
  public resumeAutoSaveIfDirty(fileId: string): void {
    if (!this.isDocDeleted(fileId) && lruDocumentCache.getModel(fileId)?.isDirty) {
      this.scheduleAutoSave(fileId, this.options.autoSaveDelay ?? DEFAULT_AUTOSAVE_DELAY);
    }
  }
  public markRealtimeSynced(fileId: string, syncedContent?: string): void {
    if (this.isDocDeleted(fileId)) return;
    this.cancelPendingAutoSave(fileId);
    const model = lruDocumentCache.getModel(fileId);
    if (model && lruDocumentCache.markCleanIfUnchanged(fileId, syncedContent ?? model.content)) {
      lruDocumentCache.markClean(fileId);
      clearWorkspaceTabDirty(fileId, model.projectId);
      const v = lruDocumentCache.getContentVersion(fileId) || 0;
      this.transitionFsm(fileId, { type: 'SAVE_SUCCESS', savedVersion: v, currentVersion: v });
    }
    this.realtimePersistenceWaiter.notify(fileId);
  }
  public evictDeletedFile(fileId: string): void {
    if (!fileId) return;
    this.deletedDocTombstones.mark(fileId);
    this.cancelPendingAutoSave(fileId);
    const dagTimer = this.dagDebounceTimers.get(fileId);
    if (dagTimer) {
      clearTimeout(dagTimer);
      this.dagDebounceTimers.delete(fileId);
    }
    this.transitionFsm(fileId, { type: 'EVICT' });
    clearDeletedFileSessionResources({
      fileId,
      conflicts: this.conflicts,
      lastCompiledContentMap: this.lastCompiledContentMap,
      realtimeConnected: this.realtimeConnected,
      fsmContexts: this.fsmContexts,
    });
  }
  public closeTab(fileId: string): void {
    this.transitionFsm(fileId, { type: 'EVICT' });
    finalizeTabCloseEviction({
      fileId, hasInFlightFlush: this.inFlightFileFlushes.has(fileId),
      flushFile: (fid) => this.flushFile(fid), conflicts: this.conflicts,
      lastCompiledContentMap: this.lastCompiledContentMap, realtimeConnected: this.realtimeConnected,
    });
  }
  public resetSession(): void {
    this.cancelAllPendingAutoSaves();
    if (this.compileTimer) { clearTimeout(this.compileTimer); this.compileTimer = null; }
    for (const timer of this.dagDebounceTimers.values()) clearTimeout(timer);
    this.dagDebounceTimers.clear();
    this.fsmContexts.clear();
    this.lastCompiledContentMap.clear();
    this.realtimeConnected.clear();
    this.deletedDocTombstones.clear();
    clearPendingRealtimeFlushVersion();
    warmEditorStatePool.clear();
    this.conflicts.clearAll();
    this.realtimePersistenceWaiter.notifyAll();
  }
  private scheduleAutoSave(fileId: string, delayMs: number): void {
    if (this.isDocDeleted(fileId) || this.isRealtimeConnected(fileId)) return;
    this.cancelPendingAutoSave(fileId);
    const timer = setTimeout(() => {
      this.saveTimers.delete(fileId);
      if (this.isDocDeleted(fileId)) return;
      if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        const handle = window.requestIdleCallback(
          () => {
            this.saveIdleHandles.delete(fileId);
            if (!this.isDocDeleted(fileId)) void this.flushFile(fileId);
          },
          { timeout: 1000 },
        );
        this.saveIdleHandles.set(fileId, handle);
      } else {
        void this.flushFile(fileId);
      }
    }, delayMs);
    this.saveTimers.set(fileId, timer);
  }
  private scheduleAutoCompile(fileId: string): void {
    if (this.isDocDeleted(fileId)) return;
    const enabled = this.options.isAutoCompileEnabled
      ? this.options.isAutoCompileEnabled()
      : useSettingsStore.getState().autoCompile;
    if (!enabled) return;
    const currentVersion = lruDocumentCache.getContentVersion(fileId);
    const prevVersion = this.lastCompiledContentMap.get(fileId);
    const versionKey = String(currentVersion);
    if (prevVersion !== undefined && prevVersion === versionKey) return;
    if (this.compileTimer) clearTimeout(this.compileTimer);
    this.compileTimer = setTimeout(() => {
      this.compileTimer = null;
      if (this.isDocDeleted(fileId)) return;
      const model = lruDocumentCache.getModel(fileId);
      const latestVersionKey = String(lruDocumentCache.getContentVersion(fileId));
      if (!model || latestVersionKey === this.lastCompiledContentMap.get(fileId)) return;
      this.lastCompiledContentMap.set(fileId, latestVersionKey);
      editorCommandBus.dispatch({ type: 'compiler:trigger', reason: 'auto' });
    }, this.options.autoCompileDelay ?? DEFAULT_AUTOCOMPILE_DELAY);
  }
}
export const sessionCoordinator = new SessionCoordinator();
onRealtimeDocEvicted((docId, reason) => {
  if (reason === 'deleted') sessionCoordinator.markDocDeleted(docId);
  else sessionCoordinator.setRealtimeConnected(docId, false);
});
