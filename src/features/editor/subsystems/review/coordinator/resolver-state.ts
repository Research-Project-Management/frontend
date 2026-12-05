import type { EditorView } from '@codemirror/view';
import { pagesService } from '@/features/editor/core/sdk';
import { getActiveYjsProvider } from '@/features/editor/core/collaboration/realtime.facade';
import type { PageSuggestion } from '@/features/editor/domain/types/suggestion.types';
import type { PageComment } from '@/features/editor/domain/types/comment.types';
import {
  reviewStateField,
  type TrackChangesViewMode,
} from '../extensions/state';
import {
  captureSnapshot,
  restoreSnapshot,
  revertMemento,
  syncDecorations,
  type ReviewRollbackSnapshot,
  type SuggestionMemento,
} from './buffer';
import {
  executeBatchedSuggestionSplice,
  type SuggestionResolutionAction,
} from './review-batch-mutator';

export interface ReviewServicePort {
  acceptSuggestion(docId: string, suggestionId: string): Promise<unknown>;
  rejectSuggestion(docId: string, suggestionId: string): Promise<unknown>;
  acceptAllSuggestions(docId: string): Promise<unknown>;
  rejectAllSuggestions(docId: string): Promise<unknown>;
  acceptSelectedSuggestions(docId: string, suggestionIds: string[]): Promise<unknown>;
  rejectSelectedSuggestions(docId: string, suggestionIds: string[]): Promise<unknown>;
  batchResolve?(
    docId: string,
    payload: { suggestionIds: string[]; action: 'accept' | 'reject' },
  ): Promise<unknown>;
  createSuggestion?(payload: {
    pageId: string;
    type: 'insert' | 'delete';
    originalText: string;
    suggestedText: string;
    fromLine: number;
    fromColumn: number;
    toLine: number;
    toColumn: number;
    groupId?: string;
    anchorStart?: string;
    anchorEnd?: string;
    baseDocRev?: number;
    headers?: Record<string, string>;
    idempotencyKey?: string;
    silent?: boolean;
  }): Promise<{
    id?: string;
    pageId?: string;
    status?: 'pending' | 'accepted' | 'rejected';
  } | null | undefined>;
}

export const defaultReviewServicePort: ReviewServicePort = {
  acceptSuggestion: (docId, suggestionId) =>
    pagesService.suggestions.acceptSuggestion(docId, suggestionId),
  rejectSuggestion: (docId, suggestionId) =>
    pagesService.suggestions.rejectSuggestion(docId, suggestionId),
  acceptAllSuggestions: (docId) =>
    pagesService.suggestions.acceptAllSuggestions(docId),
  rejectAllSuggestions: (docId) =>
    pagesService.suggestions.rejectAllSuggestions(docId),
  acceptSelectedSuggestions: (docId, suggestionIds) =>
    pagesService.suggestions.acceptSelectedSuggestions(docId, suggestionIds),
  rejectSelectedSuggestions: (docId, suggestionIds) =>
    pagesService.suggestions.rejectSelectedSuggestions(docId, suggestionIds),
  batchResolve: (docId, payload) =>
    pagesService.suggestions.batchResolve(docId, payload),
  createSuggestion: (payload) =>
    pagesService.suggestions.createSuggestion(payload),
};

export interface ReviewCoordinatorState {
  servicePort: ReviewServicePort;
  readonly viewsByFileId: Map<string, Set<EditorView>>;
  lastBoundView: EditorView | null;
  activePageId: string | null;
  currentViewMode: TrackChangesViewMode;
  currentReviewMode: boolean;
  readonly currentSuggestions: Map<string, PageSuggestion>;
  readonly currentComments: Map<string, PageComment>;
  readonly localToPersistedId: Map<string, string>;
  readonly localIdDocMap: Map<string, string>;
  readonly pendingPersistTimers: Map<string, ReturnType<typeof setTimeout>>;
  readonly rollbackSnapshots: Map<string, SuggestionMemento>;
  readonly inFlightSuggestionCreates: Set<string>;
  readonly inFlightResolutions: Set<string>;
  readonly currentReviewStatuses: Map<string, string>;
}

export function getActiveViewFromState(state: ReviewCoordinatorState): EditorView | null {
  if (state.activePageId) {
    const views = state.viewsByFileId.get(state.activePageId);
    if (views && views.size > 0) {
      if (state.lastBoundView && views.has(state.lastBoundView)) {
        return state.lastBoundView;
      }
      let latest: EditorView | null = null;
      for (const v of views) latest = v;
      return latest;
    }
  }
  return state.lastBoundView;
}

export function getViewsForFileFromState(
  state: ReviewCoordinatorState,
  fileId?: string | null,
  fallbackView?: EditorView | null,
): EditorView[] {
  const result = new Set<EditorView>();
  if (fallbackView) result.add(fallbackView);
  const targetId = fileId || state.activePageId;
  if (targetId) {
    const views = state.viewsByFileId.get(targetId);
    if (views) {
      for (const v of views) result.add(v);
    }
  }
  const activeView = getActiveViewFromState(state);
  if (result.size === 0 && activeView) {
    result.add(activeView);
  }
  return Array.from(result);
}

export function syncStateDecorations(
  state: ReviewCoordinatorState,
  view: EditorView | null,
  suggestions: PageSuggestion[],
  comments: PageComment[],
  viewMode: TrackChangesViewMode = state.currentViewMode,
  reviewMode: boolean = state.currentReviewMode,
  docId?: string | null,
): void {
  const targetDocId = docId ?? state.activePageId;
  const yDoc = targetDocId ? getActiveYjsProvider(targetDocId)?.doc ?? null : null;
  state.currentViewMode = viewMode;
  state.currentReviewMode = reviewMode;
  const targetViews = getViewsForFileFromState(state, targetDocId, view);

  syncDecorations({
    targetDocId,
    suggestions,
    comments,
    viewMode,
    reviewMode,
    yDoc,
    currentSuggestions: state.currentSuggestions,
    currentComments: state.currentComments,
    localToPersistedId: state.localToPersistedId,
    targetViews,
  });
}

export function syncAllTargetViews(
  state: ReviewCoordinatorState,
  targetViews: EditorView[],
  docId: string | null | undefined,
): void {
  if (targetViews.length === 0) return;
  syncStateDecorations(
    state,
    targetViews[0],
    Array.from(state.currentSuggestions.values()),
    Array.from(state.currentComments.values()),
    state.currentViewMode,
    state.currentReviewMode,
    docId,
  );
}

export function clearPendingPersistTimer(
  state: ReviewCoordinatorState,
  suggestionId: string,
): void {
  const timer = state.pendingPersistTimers.get(suggestionId);
  if (timer) {
    clearTimeout(timer);
    state.pendingPersistTimers.delete(suggestionId);
  }
}

export function clearRollbackSnapshotsForSuggestions(
  state: ReviewCoordinatorState,
  ids: Iterable<string>,
  docId?: string | null,
): void {
  for (const id of ids) {
    state.rollbackSnapshots.delete(id);
    const mapped = state.localToPersistedId.get(id);
    if (mapped) state.rollbackSnapshots.delete(mapped);
  }
  if (docId) {
    for (const [id, snap] of state.rollbackSnapshots.entries()) {
      if (snap.sug.pageId === docId) {
        state.rollbackSnapshots.delete(id);
      }
    }
  }
}

export function cleanupDocumentReviewState(
  state: ReviewCoordinatorState,
  docId: string,
): void {
  if (!docId) return;
  for (const [localId, timer] of state.pendingPersistTimers.entries()) {
    const sug = state.currentSuggestions.get(localId);
    if (sug?.pageId === docId || state.localIdDocMap.get(localId) === docId) {
      clearTimeout(timer);
      state.pendingPersistTimers.delete(localId);
    }
  }
  for (const [id, snap] of state.rollbackSnapshots.entries()) {
    if (snap.sug.pageId === docId || state.localIdDocMap.get(id) === docId) {
      state.rollbackSnapshots.delete(id);
    }
  }
  for (const [localId, persistedId] of state.localToPersistedId.entries()) {
    const mappedDoc =
      state.localIdDocMap.get(localId) ||
      state.currentSuggestions.get(persistedId)?.pageId;
    if (mappedDoc === docId) {
      state.localToPersistedId.delete(localId);
      state.localIdDocMap.delete(localId);
      state.rollbackSnapshots.delete(localId);
      state.rollbackSnapshots.delete(persistedId);
    }
  }
  for (const [id, s] of state.currentSuggestions.entries()) {
    if (s.pageId === docId) state.currentSuggestions.delete(id);
  }
  for (const [id, c] of state.currentComments.entries()) {
    const commentDocId = c.page || c.projectPageId;
    if (commentDocId === docId) state.currentComments.delete(id);
  }
  state.currentReviewStatuses.delete(docId);
}

export function resolveKnownSuggestion(
  state: ReviewCoordinatorState,
  suggestionId: string,
): PageSuggestion | undefined {
  const mappedId = state.localToPersistedId.get(suggestionId);
  const cached =
    state.currentSuggestions.get(suggestionId) ??
    (mappedId ? state.currentSuggestions.get(mappedId) : undefined);
  if (cached) return cached;
  const activeView = getActiveViewFromState(state);
  const stateSugs = activeView?.state.field(reviewStateField, false)?.suggestions || [];
  return stateSugs.find((s) => s.id === suggestionId || (mappedId && s.id === mappedId));
}

export function applySuggestionsBatchInState(
  state: ReviewCoordinatorState,
  docId: string | null | undefined,
  targetSuggestions: readonly PageSuggestion[],
  action: SuggestionResolutionAction,
): void {
  if (targetSuggestions.length === 0) return;
  const targetDocId = docId || targetSuggestions[0]?.pageId || state.activePageId;
  const targetViews = getViewsForFileFromState(
    state,
    targetDocId,
    getActiveViewFromState(state),
  );
  const yDoc = targetDocId ? getActiveYjsProvider(targetDocId)?.doc ?? null : null;

  const mementos = executeBatchedSuggestionSplice({
    targetViews,
    targetSuggestions,
    action,
    targetDocId,
    yDoc,
  });

  for (const memento of mementos) {
    state.rollbackSnapshots.set(memento.sug.id, memento);
  }

  const nextStatus = action === 'accept' ? ('accepted' as const) : ('rejected' as const);
  for (const sug of targetSuggestions) {
    state.currentSuggestions.set(sug.id, { ...sug, status: nextStatus });
  }

  syncAllTargetViews(state, targetViews, targetDocId);
}

export function applySuggestionInState(
  state: ReviewCoordinatorState,
  view: EditorView,
  sug: PageSuggestion,
  action: SuggestionResolutionAction,
): void {
  const targetDocId = sug.pageId || state.activePageId;
  const targetViews = getViewsForFileFromState(state, targetDocId, view);
  const yDoc = targetDocId ? getActiveYjsProvider(targetDocId)?.doc ?? null : null;
  const mementos = executeBatchedSuggestionSplice({
    targetViews,
    targetSuggestions: [sug],
    action,
    targetDocId,
    yDoc,
  });
  for (const m of mementos) {
    state.rollbackSnapshots.set(m.sug.id, m);
  }
  state.currentSuggestions.set(sug.id, {
    ...sug,
    status: action === 'accept' ? ('accepted' as const) : ('rejected' as const),
  });
  syncAllTargetViews(state, targetViews, targetDocId);
}

export function rollbackSuggestionInState(
  state: ReviewCoordinatorState,
  suggestionId: string,
): void {
  const effectiveId = state.localToPersistedId.get(suggestionId) ?? suggestionId;
  const snap =
    state.rollbackSnapshots.get(effectiveId) || state.rollbackSnapshots.get(suggestionId);
  if (!snap) return;
  state.rollbackSnapshots.delete(effectiveId);
  state.rollbackSnapshots.delete(suggestionId);

  revertMemento(snap, state.activePageId);

  state.currentSuggestions.set(snap.sug.id, { ...snap.sug, status: 'pending' });
  syncStateDecorations(
    state,
    snap.view,
    Array.from(state.currentSuggestions.values()),
    Array.from(state.currentComments.values()),
    state.currentViewMode,
    state.currentReviewMode,
  );
}

export function applyAllInState(
  state: ReviewCoordinatorState,
  action: SuggestionResolutionAction,
  docId?: string,
): void {
  for (const [localId, timer] of state.pendingPersistTimers.entries()) {
    const localSug = state.currentSuggestions.get(localId);
    if (!docId || !localSug?.pageId || localSug.pageId === docId) {
      clearTimeout(timer);
      state.pendingPersistTimers.delete(localId);
    }
  }
  const targetViews = getViewsForFileFromState(state, docId, getActiveViewFromState(state));
  if (targetViews.length === 0) return;
  const stateSugs = targetViews[0].state.field(reviewStateField, false)?.suggestions || [];
  for (const s of stateSugs) {
    if (!state.currentSuggestions.has(s.id)) state.currentSuggestions.set(s.id, s);
  }
  const pending = Array.from(state.currentSuggestions.values()).filter(
    (s) => s.status === 'pending' && (!docId || !s.pageId || s.pageId === docId),
  );
  applySuggestionsBatchInState(state, docId ?? state.activePageId, pending, action);
}

export function applySelectedInState(
  state: ReviewCoordinatorState,
  suggestionIds: string[],
  action: SuggestionResolutionAction,
  docId?: string,
): void {
  for (const rawId of suggestionIds) clearPendingPersistTimer(state, rawId);
  if (!suggestionIds.length) return;
  const seen = new Set<string>();
  const targetSuggestions: PageSuggestion[] = [];
  for (const rawId of suggestionIds) {
    const sug = resolveKnownSuggestion(state, rawId);
    if (sug && !seen.has(sug.id) && sug.status === 'pending') {
      seen.add(sug.id);
      targetSuggestions.push(sug);
    }
  }
  applySuggestionsBatchInState(state, docId ?? state.activePageId, targetSuggestions, action);
}

export function captureStateSnapshot(
  state: ReviewCoordinatorState,
  docId?: string | null,
): ReviewRollbackSnapshot {
  const targetDocId = docId || state.activePageId;
  const targetViews = getViewsForFileFromState(
    state,
    targetDocId,
    getActiveViewFromState(state),
  );
  return captureSnapshot(targetDocId, targetViews, state.currentSuggestions);
}

export function restoreStateSnapshot(
  state: ReviewCoordinatorState,
  snapshot: ReviewRollbackSnapshot,
): void {
  restoreSnapshot(snapshot);
  state.currentSuggestions.clear();
  for (const [id, sug] of snapshot.suggestions) {
    state.currentSuggestions.set(id, { ...sug });
  }
  syncAllTargetViews(
    state,
    snapshot.viewDocs.map((v) => v.view),
    snapshot.pageId,
  );
}

export function isYjsSynced(docId?: string | null): boolean {
  if (!docId) return false;
  const provider = getActiveYjsProvider(docId);
  return Boolean(
    provider &&
      !provider.isDestroyed &&
      provider.status === 'connected' &&
      provider.isSynced,
  );
}
