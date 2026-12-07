import { toast } from 'sonner';
import { logger } from '@/shared/lib/logger';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import { resolveCurrentSessionCapability } from '@/features/editor/core/store/editor.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import {
  asRecord,
  getErrorMessage,
  getNumberField,
} from '@/features/editor/domain/utils/type-guards';
import { sessionCoordinator } from '@/features/editor/core/coordinator/session.coordinator';
import { pagesService } from '@/features/editor/core/sdk';
import { getActiveYjsProvider } from '@/features/editor/core/collaboration/realtime.facade';
import type { PageSuggestion } from '@/features/editor/domain/types/suggestion.types';
import {
  isLocalSuggestionId,
  reviewStateField,
  setSuggestionsEffect,
} from '../extensions/state';
import { encodeYjsAnchor } from '../extensions/anchor';
import { sealSnapshotPostMutation, syncServerDoc } from './buffer';
import {
  partitionSuggestionsForResolution,
  type SuggestionResolutionAction,
} from './review-batch-mutator';
import {
  applyAllInState,
  applySelectedInState,
  applySuggestionInState,
  applySuggestionsBatchInState,
  captureStateSnapshot,
  cleanupDocumentReviewState,
  clearPendingPersistTimer,
  clearRollbackSnapshotsForSuggestions,
  defaultReviewServicePort,
  getActiveViewFromState,
  getViewsForFileFromState,
  isYjsSynced,
  resolveKnownSuggestion,
  restoreStateSnapshot,
  rollbackSuggestionInState,
  syncAllTargetViews,
  syncStateDecorations,
  type ReviewCoordinatorState,
  type ReviewServicePort,
} from './resolver-state';

export {
  applyAllInState,
  applySelectedInState,
  applySuggestionInState,
  applySuggestionsBatchInState,
  cleanupDocumentReviewState,
  clearPendingPersistTimer,
  defaultReviewServicePort,
  getActiveViewFromState,
  getViewsForFileFromState,
  isYjsSynced,
  resolveKnownSuggestion,
  rollbackSuggestionInState,
  syncStateDecorations,
  type ReviewCoordinatorState,
  type ReviewServicePort,
};

export function scheduleLocalCreate(
  state: ReviewCoordinatorState,
  docId: string,
  sug: PageSuggestion,
): void {
  state.localIdDocMap.set(sug.id, docId);
  const existingTimer = state.pendingPersistTimers.get(sug.id);
  if (existingTimer) clearTimeout(existingTimer);

  if (state.inFlightSuggestionCreates.has(sug.id) || state.localToPersistedId.has(sug.id)) {
    return;
  }

  const timer = setTimeout(() => {
    state.pendingPersistTimers.delete(sug.id);
    if (state.inFlightSuggestionCreates.has(sug.id) || state.localToPersistedId.has(sug.id)) {
      return;
    }
    const latest = state.currentSuggestions.get(sug.id) ?? sug;
    if (latest.status && latest.status !== 'pending') return;

    state.inFlightSuggestionCreates.add(sug.id);

    const provider = getActiveYjsProvider(docId);
    const yText = provider?.yText ?? null;
    const cachedRev = lruDocumentCache.getModel(docId)?.serverRev;
    const anchorStart =
      typeof latest.fromIndex === 'number' ? encodeYjsAnchor(yText, latest.fromIndex) : null;
    const anchorEnd =
      typeof latest.toIndex === 'number' ? encodeYjsAnchor(yText, latest.toIndex) : null;

    const servicePort = state.servicePort;
    const wireType: 'insert' | 'delete' =
      latest.type === 'delete' || (!latest.suggestedText && Boolean(latest.originalText))
        ? 'delete'
        : 'insert';
    const payload = {
      pageId: docId,
      type: wireType,
      originalText: latest.originalText || '',
      suggestedText: latest.suggestedText || '',
      fromLine: latest.fromLine || 1,
      fromColumn: Math.max(0, (latest.fromColumn ?? 1) - 1),
      toLine: latest.toLine || latest.fromLine || 1,
      toColumn: Math.max(0, (latest.toColumn ?? 1) - 1),
      ...(latest.groupId ? { groupId: latest.groupId } : {}),
      ...(anchorStart ? { anchorStart } : {}),
      ...(anchorEnd ? { anchorEnd } : {}),
      ...(typeof cachedRev === 'number' ? { baseDocRev: cachedRev } : {}),
      headers: { 'Idempotency-Key': sug.id },
      silent: true,
    };

    const createPromise = servicePort.createSuggestion
      ? servicePort.createSuggestion(payload)
      : pagesService.suggestions.createSuggestion(payload);

    void createPromise
      .then((created) => {
        state.inFlightSuggestionCreates.delete(sug.id);
        if (!created?.id) return;
        state.localToPersistedId.set(sug.id, created.id);
        const currentLocal = state.currentSuggestions.get(sug.id);
        if (currentLocal) {
          state.currentSuggestions.delete(sug.id);
          const merged: PageSuggestion = {
            ...currentLocal,
            ...created,
            id: created.id,
            pageId: created.pageId || docId,
            suggestedText: currentLocal.suggestedText,
            originalText: currentLocal.originalText,
            fromIndex: currentLocal.fromIndex,
            toIndex: currentLocal.toIndex,
            fromLine: currentLocal.fromLine,
            toLine: currentLocal.toLine,
            fromColumn: currentLocal.fromColumn,
            toColumn: currentLocal.toColumn,
            status: currentLocal.status ?? created.status ?? 'pending',
          };
          state.currentSuggestions.set(created.id, merged);

          if (currentLocal.status === 'accepted') {
            void servicePort.acceptSuggestion(docId, created.id).catch((err: unknown) => {
              logger.warn('[ReviewCoordinator] Failed to sync accepted status', { docId, err });
              toast.error(err instanceof Error ? err.message : 'Failed to sync accepted change', {
                id: `sug-${created.id}`,
              });
            });
          } else if (currentLocal.status === 'rejected') {
            void servicePort.rejectSuggestion(docId, created.id).catch((err: unknown) => {
              logger.warn('[ReviewCoordinator] Failed to sync rejected status', { docId, err });
              toast.error(err instanceof Error ? err.message : 'Failed to sync rejected change', {
                id: `sug-${created.id}`,
              });
            });
          }
        }

        const nextSuggestionsForDoc = Array.from(state.currentSuggestions.values()).filter(
          (s) => !s.pageId || s.pageId === docId,
        );
        for (const v of getViewsForFileFromState(state, docId)) {
          try {
            v.dispatch({ effects: [setSuggestionsEffect.of(nextSuggestionsForDoc)] });
          } catch (_err) {
            // Ignore view dispatch errors if EditorView was destroyed
          }
        }

        editorCommandBus.dispatch({
          type: 'editor:review-event',
          pageId: docId,
          event: 'suggestion:persisted',
          payload: { localId: sug.id, suggestion: created },
        });
      })
      .catch((err) => {
        state.inFlightSuggestionCreates.delete(sug.id);
        logger.debug('[ReviewCoordinator] Failed to persist local suggestion', { err });
      });
  }, 350);

  state.pendingPersistTimers.set(sug.id, timer);
}

export async function resolveOne(
  state: ReviewCoordinatorState,
  docId: string,
  suggestionId: string,
  action: SuggestionResolutionAction,
): Promise<boolean> {
  if (isEffectiveSessionReadOnly(resolveCurrentSessionCapability())) {
    return false;
  }
  const effectiveId = state.localToPersistedId.get(suggestionId) ?? suggestionId;
  if (
    state.inFlightResolutions.has(suggestionId) ||
    state.inFlightResolutions.has(effectiveId)
  ) {
    return false;
  }

  state.inFlightResolutions.add(suggestionId);
  state.inFlightResolutions.add(effectiveId);

  try {
    clearPendingPersistTimer(state, suggestionId);
    if (effectiveId !== suggestionId) clearPendingPersistTimer(state, effectiveId);
    if (docId) sessionCoordinator.cancelPendingAutoSave(docId);

    const sug = resolveKnownSuggestion(state, suggestionId);
    const targetDocId = docId || sug?.pageId || state.activePageId || '';

    if (sug?.groupId) {
      const groupIds = Array.from(state.currentSuggestions.values())
        .filter(
          (item) =>
            item.groupId === sug.groupId &&
            item.status === 'pending' &&
            (!targetDocId || !item.pageId || item.pageId === targetDocId),
        )
        .map((item) => item.id);
      if (groupIds.length > 1) {
        const mappedIds = groupIds.map((id) => state.localToPersistedId.get(id) ?? id);
        for (const id of [...groupIds, ...mappedIds]) state.inFlightResolutions.add(id);
        try {
          return await resolveSelected(state, targetDocId, groupIds, action);
        } finally {
          for (const id of [...groupIds, ...mappedIds]) state.inFlightResolutions.delete(id);
        }
      }
    }

    const isLocalOnly = isLocalSuggestionId(effectiveId);
    const skipOptimisticSplice = !isLocalOnly && isYjsSynced(targetDocId);
    const event = action === 'accept' ? 'suggestion:accepted' : 'suggestion:rejected';
    const nextStatus = action === 'accept' ? ('accepted' as const) : ('rejected' as const);

    if (sug) {
      if (!skipOptimisticSplice) {
        applySuggestionsBatchInState(state, targetDocId, [sug], action);
      } else {
        state.currentSuggestions.set(sug.id, { ...sug, status: nextStatus });
        syncAllTargetViews(
          state,
          getViewsForFileFromState(state, targetDocId, getActiveViewFromState(state)),
          targetDocId,
        );
      }
    }

    if (isLocalOnly) {
      clearRollbackSnapshotsForSuggestions(state, [suggestionId, effectiveId]);
      editorCommandBus.dispatch({
        type: 'editor:review-event',
        pageId: docId,
        event,
        payload: { suggestionId },
      });
      return true;
    }

    try {
      const res =
        action === 'accept'
          ? await state.servicePort.acceptSuggestion(docId, effectiveId)
          : await state.servicePort.rejectSuggestion(docId, effectiveId);
      const serverRev = getNumberField(asRecord(res)?.page, 'rev');
      if (typeof serverRev === 'number' && docId) {
        lruDocumentCache.setServerRev(docId, serverRev);
      }
      clearRollbackSnapshotsForSuggestions(state, [suggestionId, effectiveId]);
      editorCommandBus.dispatch({
        type: 'editor:review-event',
        pageId: docId,
        event,
        payload: { suggestionId: effectiveId },
      });
      return true;
    } catch (err: unknown) {
      if (skipOptimisticSplice && sug) {
        state.currentSuggestions.set(sug.id, { ...sug, status: 'pending' });
        syncAllTargetViews(
          state,
          getViewsForFileFromState(state, targetDocId, getActiveViewFromState(state)),
          targetDocId,
        );
      } else {
        rollbackSuggestionInState(state, effectiveId);
      }
      toast.error(getErrorMessage(err, `Failed to ${action} change`), {
        id: `sug-${suggestionId}`,
      });
      editorCommandBus.dispatch({
        type: 'editor:review-event',
        pageId: docId,
        event: 'suggestion:rollback',
        payload: { suggestionId: effectiveId },
      });
      return false;
    }
  } finally {
    state.inFlightResolutions.delete(suggestionId);
    state.inFlightResolutions.delete(effectiveId);
  }
}

export async function resolveAll(
  state: ReviewCoordinatorState,
  docId: string,
  action: SuggestionResolutionAction,
): Promise<boolean> {
  if (isEffectiveSessionReadOnly(resolveCurrentSessionCapability())) {
    return false;
  }
  const bulkKey = `__bulk_all__:${docId || state.activePageId || 'active'}`;
  if (state.inFlightResolutions.has(bulkKey)) {
    return false;
  }
  state.inFlightResolutions.add(bulkKey);
  try {
    return await executeResolveAll(state, docId, action);
  } finally {
    state.inFlightResolutions.delete(bulkKey);
  }
}

async function executeResolveAll(
  state: ReviewCoordinatorState,
  docId: string,
  action: SuggestionResolutionAction,
): Promise<boolean> {
  for (const [localId, timer] of state.pendingPersistTimers.entries()) {
    const localSug = state.currentSuggestions.get(localId);
    if (!docId || !localSug?.pageId || localSug.pageId === docId) {
      clearTimeout(timer);
      state.pendingPersistTimers.delete(localId);
    }
  }
  if (docId) sessionCoordinator.cancelPendingAutoSave(docId);

  const targetViews = getViewsForFileFromState(state, docId, getActiveViewFromState(state));
  const primaryView = targetViews[0];
  if (primaryView) {
    const stateSugs = primaryView.state.field(reviewStateField, false)?.suggestions || [];
    for (const s of stateSugs) {
      if (!state.currentSuggestions.has(s.id)) state.currentSuggestions.set(s.id, s);
    }
  }

  const pending = Array.from(state.currentSuggestions.values()).filter(
    (s) => s.status === 'pending' && (!docId || !s.pageId || s.pageId === docId),
  );
  const partition = partitionSuggestionsForResolution({
    candidates: pending,
    allKnownSuggestions: state.currentSuggestions.values(),
    localToPersistedId: state.localToPersistedId,
    docId,
  });

  const yjsSynced = isYjsSynced(docId);
  // CRITICAL INVARIANT (S2-1): ALWAYS splice `localOnly` (`sug-local-*`) items into the
  // local editor/Yjs buffer even when `yjsSynced === true` (server knows nothing about them!).
  const localSpliceTargets = yjsSynced
    ? partition.localOnly
    : [...partition.localOnly, ...partition.serverPersisted];
  const serverSkipTargets = yjsSynced ? partition.serverPersisted : [];
  const isPurelyLocal = pending.length > 0 && partition.serverPersisted.length === 0;

  const rollbackSnap =
    localSpliceTargets.length > 0 && !isPurelyLocal ? captureStateSnapshot(state, docId) : null;
  const prevServerSnapshots = serverSkipTargets.map((s) => ({ ...s }));

  if (localSpliceTargets.length > 0) {
    applySuggestionsBatchInState(state, docId, localSpliceTargets, action);
    sealSnapshotPostMutation(rollbackSnap);
  }
  if (serverSkipTargets.length > 0) {
    const nextStatus = action === 'accept' ? ('accepted' as const) : ('rejected' as const);
    for (const s of serverSkipTargets) {
      state.currentSuggestions.set(s.id, { ...s, status: nextStatus });
    }
    syncAllTargetViews(state, targetViews, docId);
  }

  const pastTense = action === 'accept' ? 'accepted' : 'rejected';
  const event = action === 'accept' ? 'suggestion:accepted-all' : 'suggestion:rejected-all';

  if (isPurelyLocal) {
    clearRollbackSnapshotsForSuggestions(
      state,
      localSpliceTargets.map((s) => s.id),
      docId,
    );
    toast.success(`All changes ${pastTense}`, { id: 'sug-bulk' });
    editorCommandBus.dispatch({ type: 'editor:review-event', pageId: docId, event });
    return true;
  }

  try {
    const res =
      action === 'accept'
        ? await state.servicePort.acceptAllSuggestions(docId)
        : await state.servicePort.rejectAllSuggestions(docId);
    syncServerDoc(docId, res, targetViews);
    clearRollbackSnapshotsForSuggestions(
      state,
      pending.map((s) => s.id),
      docId,
    );
    toast.success(`All changes ${pastTense}`, { id: 'sug-bulk' });
    editorCommandBus.dispatch({ type: 'editor:review-event', pageId: docId, event });
    return true;
  } catch (err: unknown) {
    if (rollbackSnap) {
      restoreStateSnapshot(state, rollbackSnap);
    } else if (prevServerSnapshots.length > 0) {
      for (const prev of prevServerSnapshots) {
        state.currentSuggestions.set(prev.id, prev);
      }
      syncAllTargetViews(state, targetViews, docId);
    }
    toast.error(getErrorMessage(err, `Failed to ${action} all changes`), {
      id: 'sug-bulk',
    });
    return false;
  }
}

export async function resolveSelected(
  state: ReviewCoordinatorState,
  docId: string,
  suggestionIds: string[],
  action: SuggestionResolutionAction,
): Promise<boolean> {
  if (isEffectiveSessionReadOnly(resolveCurrentSessionCapability())) {
    return false;
  }
  if (!suggestionIds || suggestionIds.length === 0) return true;
  if (docId) sessionCoordinator.cancelPendingAutoSave(docId);

  const candidates: PageSuggestion[] = [];
  const seenCandidates = new Set<string>();
  for (const rawId of suggestionIds) {
    clearPendingPersistTimer(state, rawId);
    const sug = resolveKnownSuggestion(state, rawId);
    if (sug && !seenCandidates.has(sug.id) && sug.status === 'pending') {
      seenCandidates.add(sug.id);
      candidates.push(sug);
    }
  }

  const partition = partitionSuggestionsForResolution({
    candidates,
    explicitIds: suggestionIds,
    allKnownSuggestions: state.currentSuggestions.values(),
    localToPersistedId: state.localToPersistedId,
    docId,
  });

  for (const s of [...partition.localOnly, ...partition.serverPersisted]) {
    clearPendingPersistTimer(state, s.id);
  }

  const yjsSynced = isYjsSynced(docId);
  const localSpliceTargets = yjsSynced
    ? partition.localOnly
    : [...partition.localOnly, ...partition.serverPersisted];
  const serverSkipTargets = yjsSynced ? partition.serverPersisted : [];
  const targetViews = getViewsForFileFromState(state, docId, getActiveViewFromState(state));

  const rollbackSnap =
    localSpliceTargets.length > 0 && partition.persistedIds.length > 0
      ? captureStateSnapshot(state, docId)
      : null;
  const prevServerSnapshots = serverSkipTargets.map((s) => ({ ...s }));

  if (localSpliceTargets.length > 0) {
    applySuggestionsBatchInState(state, docId, localSpliceTargets, action);
    sealSnapshotPostMutation(rollbackSnap);
  }
  if (serverSkipTargets.length > 0) {
    const nextStatus = action === 'accept' ? ('accepted' as const) : ('rejected' as const);
    for (const s of serverSkipTargets) {
      state.currentSuggestions.set(s.id, { ...s, status: nextStatus });
    }
    syncAllTargetViews(state, targetViews, docId);
  }

  const totalCount =
    partition.localOnly.length + partition.persistedIds.length || suggestionIds.length;
  const pastTense = action === 'accept' ? 'accepted' : 'rejected';
  const event =
    action === 'accept' ? 'suggestion:accepted-selected' : 'suggestion:rejected-selected';

  if (partition.persistedIds.length === 0) {
    clearRollbackSnapshotsForSuggestions(
      state,
      localSpliceTargets.map((s) => s.id),
    );
    toast.success(`${totalCount} changes ${pastTense}`, { id: 'sug-bulk' });
    editorCommandBus.dispatch({
      type: 'editor:review-event',
      pageId: docId,
      event,
      payload: { suggestionIds },
    });
    return true;
  }

  try {
    const res = state.servicePort.batchResolve
      ? await state.servicePort.batchResolve(docId, {
          suggestionIds: partition.persistedIds,
          action,
        })
      : action === 'accept'
        ? await state.servicePort.acceptSelectedSuggestions(docId, partition.persistedIds)
        : await state.servicePort.rejectSelectedSuggestions(docId, partition.persistedIds);
    syncServerDoc(docId, res, targetViews);
    clearRollbackSnapshotsForSuggestions(state, [
      ...suggestionIds,
      ...partition.persistedIds,
      ...localSpliceTargets.map((s) => s.id),
    ]);
    toast.success(`${totalCount} changes ${pastTense}`, { id: 'sug-bulk' });
    editorCommandBus.dispatch({
      type: 'editor:review-event',
      pageId: docId,
      event,
      payload: { suggestionIds: partition.persistedIds },
    });
    return true;
  } catch (err: unknown) {
    if (rollbackSnap) {
      restoreStateSnapshot(state, rollbackSnap);
    } else if (prevServerSnapshots.length > 0) {
      for (const prev of prevServerSnapshots) {
        state.currentSuggestions.set(prev.id, prev);
      }
      syncAllTargetViews(state, targetViews, docId);
    }
    toast.error(getErrorMessage(err, `Failed to ${action} selected changes`), {
      id: 'sug-bulk',
    });
    return false;
  }
}
