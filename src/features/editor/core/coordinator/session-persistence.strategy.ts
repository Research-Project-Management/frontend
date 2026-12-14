/**
 * session-persistence.strategy.ts
 *
 * REST CAS retry, conflict resolution, realtime Yjs flush, bounded deleted-doc
 * tombstones, and tab/session lifecycle helpers for SessionCoordinator.
 */

import { logger } from '@/shared/lib/logger';
import {
  lruDocumentCache,
  type DocumentModelState,
} from '@/features/editor/domain/document/lru-document-cache';
import { type sessionFsmTransition } from '@/features/editor/domain/document/session-fsm';
import { latexSymbolsIndex } from '@/features/editor/domain/latex/latex-symbols-index';
import {
  DeletedDocTombstoneRegistry,
  DELETED_DOC_TOMBSTONE_TTL_MS,
  MAX_DELETED_DOC_TOMBSTONES,
  warmEditorStatePool,
} from '@/features/editor/domain/workspace/editor-tab-pool.domain';
import {
  markHttpSavedWhileDisconnected,
  flushYjsProvider,
  evictYjsProviderByDocId,
} from '@/features/editor/sdk/realtime';
import { useWorkspaceStore } from '@/features/editor/core/store/workspace.store';
import {
  editorCommandBus,
} from '../bus/command-bus';
import {
  getAllRegisteredEngines,
  getEditorEngineForFile,
  getActiveEditorEngine,
} from '../bus/engine-registry';
import type { DocumentConflictCoordinator } from './document-conflict.coordinator';

export { DeletedDocTombstoneRegistry, DELETED_DOC_TOMBSTONE_TTL_MS, MAX_DELETED_DOC_TOMBSTONES };

const TRANSIENT_ERROR_MSG_REGEX =
  /timeout|timed out|too many requests|bad gateway|service unavailable|gateway timeout/i;
const CONFLICT_ERROR_MSG_REGEX = /\b409\b|conflict/i;

export interface DocumentPersistencePort {
  updateContent(
    fileId: string,
    content: string,
    options?: { expectedRev?: number; expectedVersion?: number },
  ): Promise<unknown>;
  getById?(
    fileId: string,
  ): Promise<
    | { content?: unknown; rev?: number; version?: number; lines?: string[]; updatedAt?: string }
    | null
    | undefined
  >;
}

export function shouldUseRealtimePersistence(input: {
  hasYText: boolean;
  isOnline: boolean;
  isProviderConnected: boolean;
  isProviderSynced?: boolean;
}): boolean {
  return (
    input.hasYText &&
    input.isOnline &&
    input.isProviderConnected &&
    (input.isProviderSynced ?? true)
  );
}

import {
  asRecord,
  getErrorCode,
  getErrorStatus,
  isRecord,
} from '@/features/editor/domain/utils/type-guards';

function isTransientSaveError(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status === 408 || status === 429 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  if (status !== undefined) return false;
  return err instanceof Error && TRANSIENT_ERROR_MSG_REGEX.test(err.message);
}

export function clearWorkspaceTabDirty(fileId: string, projectId?: string): void {
  const wsState = useWorkspaceStore.getState();
  const scopes = projectId
    ? [projectId, ...Object.keys(wsState.tabsByProject)]
    : Object.keys(wsState.tabsByProject);
  const visited = new Set<string>();
  for (const scope of scopes) {
    if (!scope || visited.has(scope)) continue;
    visited.add(scope);
    if (wsState.tabsByProject[scope]?.some((t) => t.id === fileId && t.isDirty)) {
      wsState.markTabDirty(scope, fileId, false);
    }
  }
}

interface SaveVersionMeta {
  rev?: number;
  hash?: string | null;
  updatedAt?: string;
}

export async function persistWithRetry(
  adapter: DocumentPersistencePort,
  fileId: string,
  sentContent: string,
  expectedRev?: number,
  options?: { skipCacheUpdate?: boolean },
): Promise<unknown> {
  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res =
        expectedRev !== undefined
          ? await adapter.updateContent(fileId, sentContent, { expectedRev })
          : await adapter.updateContent(fileId, sentContent);
      let resolvedRev: number | undefined;
      if (res && typeof res === 'object') {
        type MetaCarrier = SaveVersionMeta & { page?: SaveVersionMeta; doc?: SaveVersionMeta };
        const r = res as MetaCarrier & { data?: MetaCarrier };
        resolvedRev = r.rev ?? r.page?.rev ?? r.doc?.rev ?? r.data?.rev ?? r.data?.page?.rev ?? r.data?.doc?.rev;
        const hash = r.hash ?? r.page?.hash ?? r.doc?.hash ?? r.data?.hash ?? r.data?.page?.hash ?? r.data?.doc?.hash;
        const updatedAt = r.updatedAt ?? r.page?.updatedAt ?? r.doc?.updatedAt ?? r.data?.updatedAt ?? r.data?.page?.updatedAt ?? r.data?.doc?.updatedAt;
        if (!options?.skipCacheUpdate && lruDocumentCache.hasModel(fileId) && (resolvedRev !== undefined || hash !== undefined || updatedAt !== undefined)) {
          lruDocumentCache.updateServerVersion(fileId, { rev: resolvedRev, hash, updatedAt });
        }
      }
      if (resolvedRev === undefined && expectedRev !== undefined && !options?.skipCacheUpdate && lruDocumentCache.hasModel(fileId)) {
        lruDocumentCache.clearServerRev(fileId);
      }
      return res;
    } catch (err: unknown) {
      lastError = err;
      const status = getErrorStatus(err);
      if (status === 404 || status === 409 || attempt >= maxAttempts || !isTransientSaveError(err)) {
        throw err;
      }
      const delay = 300 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 100);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

export interface SessionPersistenceHost {
  readonly persistenceAdapter: DocumentPersistencePort;
  readonly conflicts: DocumentConflictCoordinator;
  readonly autoSaveDelay: number;
  transitionFsm(fileId: string, event: Parameters<typeof sessionFsmTransition>[1]): void;
  resolveEffectiveProjectId(modelProjectId?: string): string;
  isRealtimeConnected(fileId: string): boolean;
  isDocDeleted?(fileId: string): boolean;
  markDocDeleted?(fileId: string): void;
  scheduleAutoSave(fileId: string, delayMs: number): void;
}

export async function finalizeSuccessfulSave(
  host: SessionPersistenceHost,
  fileId: string,
  sentContent: string,
  sentVersion?: number,
): Promise<boolean> {
  if (host.isDocDeleted?.(fileId)) return true;
  markHttpSavedWhileDisconnected(fileId);

  const currentVersion = lruDocumentCache.getContentVersion(fileId) || 0;
  host.transitionFsm(fileId, {
    type: 'SAVE_SUCCESS',
    savedVersion: sentVersion ?? currentVersion,
    currentVersion,
  });

  const model = lruDocumentCache.getModel(fileId);
  if (!model) {
    lruDocumentCache.markClean(fileId);
    clearWorkspaceTabDirty(fileId);
    return true;
  }
  if (lruDocumentCache.markCleanIfUnchanged(fileId, sentContent, sentVersion)) {
    lruDocumentCache.markClean(fileId);
    clearWorkspaceTabDirty(fileId, model.projectId);
    latexSymbolsIndex.refreshFromServer(host.resolveEffectiveProjectId(model.projectId));
    return true;
  }
  if (!host.isRealtimeConnected(fileId) && !host.isDocDeleted?.(fileId)) {
    host.scheduleAutoSave(fileId, host.autoSaveDelay);
  }
  return false;
}

async function fetchLatestConflictSnapshot(
  adapter: DocumentPersistencePort,
  fileId: string,
): Promise<{ content?: string; rev?: number }> {
  if (typeof adapter.getById !== 'function') return {};
  const latest = await adapter.getById(fileId);
  if (!latest || typeof latest !== 'object') return {};
  const content =
    typeof latest.content === 'string'
      ? latest.content
      : Array.isArray(latest.lines)
        ? latest.lines.join('\n')
        : undefined;
  return { content, rev: typeof latest.rev === 'number' ? latest.rev : undefined };
}

export async function handleSaveConflictOrError(
  host: SessionPersistenceHost,
  fileId: string,
  sentContent: string,
  err: unknown,
  sentVersion?: number,
): Promise<boolean> {
  const status = getErrorStatus(err);
  const code = getErrorCode(err);
  if (status === 404 || code === 'NOT_FOUND' || code === 'DOC_NOT_FOUND') {
    host.markDocDeleted?.(fileId);
    return true;
  }

  const model = lruDocumentCache.getModel(fileId);
  const isConflict =
    status === 409 ||
    code === 'CONFLICT' ||
    code === 'DOC_VERSION_CONFLICT' ||
    (err instanceof Error && CONFLICT_ERROR_MSG_REGEX.test(err.message));

  if (isConflict) {
    const errObj = asRecord(err);
    const d = isRecord(errObj?.details) ? errObj.details : undefined;
    let remoteRev = [d?.currentRev, d?.rev, d?.remoteRev, errObj?.currentRev, errObj?.rev, errObj?.remoteRev].find(
      (v): v is number => typeof v === 'number',
    );
    let resolvedRemoteContent = [d?.remoteContent, d?.content, errObj?.remoteContent, errObj?.content].find(
      (v): v is string => typeof v === 'string',
    );
    if (resolvedRemoteContent === undefined && typeof host.persistenceAdapter.getById === 'function') {
      let fetched: { content?: string; rev?: number } = {};
      try {
        fetched = await fetchLatestConflictSnapshot(host.persistenceAdapter, fileId);
      } catch (_err) {
        // Non-fatal fallback; guard below prevents empty overwrite
      }
      if (fetched.content !== undefined) resolvedRemoteContent = fetched.content;
      if (fetched.rev !== undefined && (remoteRev === undefined || fetched.rev > remoteRev)) {
        remoteRev = fetched.rev;
      }
    }
    const localContent = model?.content ?? sentContent;
    if (typeof resolvedRemoteContent === 'string' && resolvedRemoteContent === localContent) {
      if (remoteRev !== undefined) lruDocumentCache.updateServerVersion(fileId, { rev: remoteRev });
      await finalizeSuccessfulSave(host, fileId, sentContent, sentVersion);
      return true;
    }
    host.transitionFsm(fileId, { type: 'CONFLICT_DETECTED' });
    if (remoteRev !== undefined) lruDocumentCache.updateServerVersion(fileId, { rev: remoteRev });
    host.conflicts.recordConflict(fileId, localContent, resolvedRemoteContent ?? '', {
      currentRev: remoteRev,
      hasAuthoritativeRemote: typeof resolvedRemoteContent === 'string',
    });
    return false;
  }

  host.transitionFsm(fileId, { type: 'SAVE_FAILURE', error: err });
  if (!host.isDocDeleted?.(fileId) && lruDocumentCache.isDirty(fileId)) {
    host.scheduleAutoSave(fileId, Math.max(host.autoSaveDelay * 4, 5000));
  }
  return false;
}

const MAX_PENDING_REALTIME_FLUSHES = 200;
const pendingRealtimeFlushVersions = new Map<string, number>();

export function clearPendingRealtimeFlushVersion(docId?: string): void {
  if (docId) pendingRealtimeFlushVersions.delete(docId);
  else pendingRealtimeFlushVersions.clear();
}

export function flushViaRealtimeYjsStrategy(
  host: SessionPersistenceHost,
  fileId: string,
  projectId?: string,
): boolean {
  if (host.isDocDeleted?.(fileId)) return true;
  flushYjsProvider(host.resolveEffectiveProjectId(projectId), fileId);
  if (
    !pendingRealtimeFlushVersions.has(fileId) &&
    pendingRealtimeFlushVersions.size >= MAX_PENDING_REALTIME_FLUSHES
  ) {
    const oldestKey = pendingRealtimeFlushVersions.keys().next().value;
    if (oldestKey !== undefined) pendingRealtimeFlushVersions.delete(oldestKey);
  }
  pendingRealtimeFlushVersions.set(fileId, lruDocumentCache.getContentVersion(fileId) || 0);
  host.transitionFsm(fileId, { type: 'SAVE_START' });
  return true;
}

export function handleDocumentPersisted(
  host: SessionPersistenceHost,
  payload: { docId: string; rev?: number; version?: number; savedAt?: string },
): void {
  const { docId, rev, savedAt } = payload;
  if (!docId || host.isDocDeleted?.(docId)) {
    if (docId) pendingRealtimeFlushVersions.delete(docId);
    return;
  }

  const model = lruDocumentCache.getModel(docId);
  if (rev !== undefined && model?.serverRev !== undefined && rev < model.serverRev) return;
  if (rev !== undefined || savedAt !== undefined) {
    lruDocumentCache.updateServerVersion(docId, { rev, updatedAt: savedAt });
  }

  const currentVersion = lruDocumentCache.getContentVersion(docId) || 0;
  const flushedVersion = pendingRealtimeFlushVersions.get(docId);
  if (flushedVersion !== undefined && currentVersion > flushedVersion) {
    host.transitionFsm(docId, {
      type: 'SAVE_SUCCESS',
      savedVersion: flushedVersion,
      currentVersion,
    });
    return;
  }

  pendingRealtimeFlushVersions.delete(docId);
  lruDocumentCache.markSaved(docId);
  lruDocumentCache.markClean(docId);
  clearWorkspaceTabDirty(docId, model?.projectId);
  host.transitionFsm(docId, {
    type: 'SAVE_SUCCESS',
    savedVersion: currentVersion,
    currentVersion,
  });
}

export async function flushViaRestCasStrategy(
  host: SessionPersistenceHost,
  fileId: string,
  model: { content: string; serverRev?: number },
): Promise<boolean> {
  if (host.isDocDeleted?.(fileId)) return true;
  host.transitionFsm(fileId, { type: 'SAVE_START' });
  const sentContent = model.content;
  const sentVersion = lruDocumentCache.getContentVersion(fileId);
  try {
    await persistWithRetry(host.persistenceAdapter, fileId, sentContent, model.serverRev);
    return await finalizeSuccessfulSave(host, fileId, sentContent, sentVersion);
  } catch (err) {
    const resolved = await handleSaveConflictOrError(host, fileId, sentContent, err, sentVersion);
    if (resolved) return true;
    logger.error(`[SessionCoordinator] Failed to flush file ${fileId}`, err);
    return false;
  }
}

export function executeResolveConflictHelper(params: {
  host: SessionPersistenceHost;
  fileId: string;
  resolution: 'keep-local' | 'take-remote' | 'custom-merge';
  mergedContent?: string;
  reindex: (fileId: string, content: string) => void;
}): void {
  const { host, fileId, resolution, mergedContent, reindex } = params;
  const conflict = host.conflicts.getConflict(fileId);
  if (!conflict) return;

  if (
    resolution === 'take-remote' &&
    conflict.hasAuthoritativeRemote === false &&
    conflict.remoteContent === '' &&
    conflict.localContent.length > 0
  ) {
    logger.warn(
      `[SessionCoordinator] Refusing 'take-remote' empty overwrite for ${fileId}: authoritative remote content unavailable.`,
    );
    return;
  }

  host.conflicts.takeConflict(fileId);
  host.transitionFsm(fileId, { type: 'CONFLICT_RESOLVED', resolution });
  if (resolution === 'take-remote') {
    const model = lruDocumentCache.getModel(fileId);
    lruDocumentCache.updateContent(fileId, conflict.remoteContent, false);
    lruDocumentCache.markClean(fileId);
    clearWorkspaceTabDirty(fileId, model?.projectId);
    reindex(fileId, conflict.remoteContent);
    editorCommandBus.dispatch({
      type: 'editor:set-content',
      content: conflict.remoteContent,
      fileId,
    });
  } else if (resolution === 'custom-merge' && typeof mergedContent === 'string') {
    if (typeof conflict.currentRev === 'number') {
      lruDocumentCache.updateServerVersion(fileId, { rev: conflict.currentRev });
    }
    lruDocumentCache.updateContent(fileId, mergedContent, true);
    reindex(fileId, mergedContent);
    editorCommandBus.dispatch({ type: 'editor:set-content', content: mergedContent, fileId });
    host.scheduleAutoSave(fileId, host.autoSaveDelay);
  } else {
    if (typeof conflict.currentRev === 'number') {
      lruDocumentCache.updateServerVersion(fileId, { rev: conflict.currentRev });
    }
    host.scheduleAutoSave(fileId, host.autoSaveDelay);
  }
}

export async function executeFlushAllDirtyModelsHelper(params: {
  dirtyModels: DocumentModelState[];
  flushFile: (fileId: string) => Promise<boolean>;
}): Promise<{
  total: number;
  succeeded: number;
  failed: number;
  results: Array<{ fileId: string; success: boolean; error?: unknown }>;
}> {
  const results: Array<{ fileId: string; success: boolean; error?: unknown }> = [];
  let succeeded = 0;
  let failed = 0;
  await Promise.allSettled(
    params.dirtyModels.map(async (model) => {
      try {
        const ok = await params.flushFile(model.fileId);
        const success = ok || !lruDocumentCache.getModel(model.fileId)?.isDirty;
        if (success) succeeded++;
        else failed++;
        results.push({ fileId: model.fileId, success });
      } catch (err) {
        failed++;
        results.push({ fileId: model.fileId, success: false, error: err });
      }
    }),
  );
  return { total: params.dirtyModels.length, succeeded, failed, results };
}

export interface SessionLifecycleStateMaps {
  conflicts: DocumentConflictCoordinator;
  lastCompiledContentMap: Map<string, string>;
  realtimeConnected: Map<string, boolean>;
  fsmContexts?: Map<string, unknown>;
}

export function clearDeletedFileSessionResources(
  params: SessionLifecycleStateMaps & { fileId: string },
): void {
  const { fileId } = params;
  clearPendingRealtimeFlushVersion(fileId);
  evictYjsProviderByDocId(fileId, { skipFlush: true, wipeData: true });
  params.fsmContexts?.delete(fileId);
  warmEditorStatePool.delete(fileId);
  lruDocumentCache.markClean(fileId);
  lruDocumentCache.evictModel(fileId, { skipPersistence: true });
  params.lastCompiledContentMap.delete(fileId);
  params.realtimeConnected.delete(fileId);
  params.conflicts.evictFile(fileId);
}

export function finalizeTabCloseEviction(
  params: SessionLifecycleStateMaps & {
    fileId: string;
    hasInFlightFlush: boolean;
    flushFile: (fileId: string) => Promise<boolean>;
  },
): void {
  const { fileId } = params;
  warmEditorStatePool.delete(fileId);
  const model = lruDocumentCache.getModel(fileId);
  params.lastCompiledContentMap.delete(fileId);

  const finalizeEviction = () => {
    params.realtimeConnected.delete(fileId);
    const stillOpen = Object.values(useWorkspaceStore.getState().tabsByProject).some((tabs) =>
      tabs?.some((t) => t.id === fileId),
    );
    if (!stillOpen && !lruDocumentCache.isDirty(fileId)) {
      lruDocumentCache.evictModel(fileId);
      params.conflicts.evictFile(fileId);
    }
  };

  if (model?.isDirty || params.hasInFlightFlush) {
    void params
      .flushFile(fileId)
      .catch((err: unknown) => {
        logger.warn('[SessionCoordinator] Tab close flush rejected', { fileId, error: err });
      })
      .finally(finalizeEviction);
  } else {
    params.realtimeConnected.delete(fileId);
    lruDocumentCache.evictModel(fileId);
    params.conflicts.evictFile(fileId);
  }
}

export function executeSwitchTabDeactivate(params: {
  fromFileId: string | null;
  toFileId: string;
  transitionDeactivate: (fileId: string) => void;
  transitionActivate: (fileId: string) => void;
}): void {
  const { fromFileId, toFileId } = params;
  if (fromFileId && fromFileId !== toFileId) {
    const registeredCount = getAllRegisteredEngines?.()?.size ?? 0;
    const fromEngine =
      getEditorEngineForFile?.(fromFileId) ??
      (registeredCount === 0 ? getActiveEditorEngine() : null);
    const fromContent = fromEngine?.getContent();
    const fromModel = lruDocumentCache.getModel(fromFileId);
    if (fromContent !== undefined && fromModel && fromModel.content !== fromContent) {
      lruDocumentCache.updateContent(fromFileId, fromContent, true);
    }
    params.transitionDeactivate(fromFileId);
  }
  params.transitionActivate(toFileId);
  lruDocumentCache.setActiveFileId(toFileId);
}

export function executeRemoteContentUpdatedHelper(params: {
  fileId: string;
  remoteContent: string;
  isRealtimeConnected: (fileId: string) => boolean;
  transitionRemoteEdit: (fileId: string, version: number) => void;
  transitionConflictDetected: (fileId: string) => void;
  reindex: (fileId: string, content: string) => void;
  conflicts: DocumentConflictCoordinator;
}): void {
  const { fileId, remoteContent } = params;
  const model = lruDocumentCache.getModel(fileId);
  if (!model?.isDirty) {
    lruDocumentCache.updateContent(fileId, remoteContent, false);
    lruDocumentCache.markClean(fileId);
    params.transitionRemoteEdit(fileId, lruDocumentCache.getContentVersion(fileId) || 0);
    params.reindex(fileId, remoteContent);
    return;
  }
  if (model.content === remoteContent) {
    params.conflicts.clearConflict(fileId);
    return;
  }
  if (params.isRealtimeConnected(fileId)) return;

  params.transitionConflictDetected(fileId);
  params.conflicts.recordConflict(fileId, model.content, remoteContent);
}

export function applyServerDocSnapshotHelper(params: {
  docId?: string | null;
  filePath?: string | null;
  content: string;
  rev?: number;
  evictYjs?: boolean;
  unmarkDocDeleted: (id: string) => void;
  cancelPendingAutoSave: (id: string) => void;
  conflicts: DocumentConflictCoordinator;
  transitionRemoteEdit: (id: string, version: number) => void;
  reindex: (id: string, content: string) => void;
}): void {
  const { docId, filePath, content, rev, evictYjs = true } = params;
  const targetIds = new Set<string>(docId ? [docId] : []);
  const cachedByPath = filePath ? lruDocumentCache.findByPath(filePath) : undefined;
  if (cachedByPath) targetIds.add(cachedByPath.fileId);

  let updatedMountedEngine = false;
  for (const id of targetIds) {
    params.unmarkDocDeleted(id);
    params.cancelPendingAutoSave(id);
    params.conflicts.clearConflict(id);
    if (evictYjs) evictYjsProviderByDocId(id, { skipFlush: true });
    lruDocumentCache.clearServerRev(id);
    if (typeof rev === 'number') lruDocumentCache.setServerRev(id, rev);
    lruDocumentCache.updateContent(id, content, false);
    lruDocumentCache.markClean(id);
    params.transitionRemoteEdit(id, lruDocumentCache.getContentVersion(id) || 0);
    params.reindex(id, content);
    const engine = getEditorEngineForFile(id);
    if (engine) {
      engine.setContent(content);
      updatedMountedEngine = true;
    }
  }
  if (!updatedMountedEngine && (docId || filePath)) {
    editorCommandBus.dispatch({
      type: 'document:content-updated',
      docId: (docId || filePath)!,
      content,
    });
  }
}
