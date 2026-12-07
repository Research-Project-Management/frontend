import type { EditorView } from '@codemirror/view';
import type * as Y from 'yjs';
import {
  computeMinimalTextChange,
  programmaticSyncAnnotation,
} from '@/features/editor/core/engine/adapters/codemirror.adapter';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import { sessionCoordinator } from '@/features/editor/core/coordinator/session.coordinator';
import { logger } from '@/shared/lib/logger';
import type { PageSuggestion } from '@/features/editor/domain/types/suggestion.types';
import type { PageComment } from '@/features/editor/domain/types/comment.types';
import {
  allowTrackChangesMutation,
  isLocalSuggestionId,
  resolveSuggestionRange,
  setCommentsEffect,
  setReviewModeEffect,
  setSuggestionsEffect,
  setViewModeEffect,
  setYDocEffect,
  type TrackChangesViewMode,
} from '../extensions/state';

const TRACK_CHANGES_SYNC_ANNOTATIONS = [
  allowTrackChangesMutation.of(true),
  programmaticSyncAnnotation.of(true),
];

export interface SuggestionMemento {
  readonly view: EditorView;
  readonly range: { from: number; to: number };
  readonly postMutationTo: number;
  readonly originalText: string;
  readonly sug: PageSuggestion;
}

export interface ReviewRollbackSnapshot {
  readonly pageId: string | null;
  readonly viewDocs: Array<{ view: EditorView; text: string; expectedDocAfterMutation?: unknown }>;
  readonly suggestions: Array<[string, PageSuggestion]>;
}

export function mutateSuggestion(
  view: EditorView,
  sug: PageSuggestion,
  action: 'accept' | 'reject',
  yDoc?: Y.Doc | null,
): SuggestionMemento {
  const doc = view.state.doc;
  const { from, to } = resolveSuggestionRange(doc, sug, yDoc);
  const currentSlice = from < to && to <= doc.length ? doc.sliceString(from, to) : '';
  let postMutationTo = to;

  if (action === 'accept') {
    if (sug.type === 'delete') {
      if (from < to && to <= doc.length) {
        view.dispatch({
          changes: { from, to, insert: '' },
          annotations: TRACK_CHANGES_SYNC_ANNOTATIONS,
        });
        postMutationTo = from;
      }
    } else if (sug.type === 'replace' && sug.suggestedText !== undefined) {
      if (from < to && to <= doc.length && currentSlice !== sug.suggestedText) {
        view.dispatch({
          changes: { from, to, insert: sug.suggestedText },
          annotations: TRACK_CHANGES_SYNC_ANNOTATIONS,
        });
        postMutationTo = from + sug.suggestedText.length;
      }
    } else if (sug.type === 'insert' && sug.suggestedText) {
      if (from <= to && to <= doc.length && currentSlice !== sug.suggestedText) {
        view.dispatch({
          changes: { from, to: from, insert: sug.suggestedText },
          annotations: TRACK_CHANGES_SYNC_ANNOTATIONS,
        });
        postMutationTo = from + sug.suggestedText.length;
      }
    }
  } else {
    if (sug.type === 'insert') {
      if (from < to && to <= doc.length && (!sug.suggestedText || currentSlice === sug.suggestedText)) {
        view.dispatch({
          changes: { from, to, insert: '' },
          annotations: TRACK_CHANGES_SYNC_ANNOTATIONS,
        });
        postMutationTo = from;
      }
    } else if (sug.type === 'replace' && sug.originalText !== undefined) {
      if (from < to && to <= doc.length && currentSlice !== sug.originalText) {
        view.dispatch({
          changes: { from, to, insert: sug.originalText },
          annotations: TRACK_CHANGES_SYNC_ANNOTATIONS,
        });
        postMutationTo = from + sug.originalText.length;
      }
    } else if (sug.type === 'delete' && sug.originalText) {
      if (from === to && from <= doc.length) {
        view.dispatch({
          changes: { from, to: from, insert: sug.originalText },
          annotations: TRACK_CHANGES_SYNC_ANNOTATIONS,
        });
        postMutationTo = from + sug.originalText.length;
      }
    }
  }

  return {
    view,
    range: { from, to },
    postMutationTo,
    originalText: currentSlice,
    sug: { ...sug },
  };
}

export function syncViewToCache(
  view: EditorView,
  targetDocId: string | null | undefined,
): void {
  if (targetDocId && lruDocumentCache.getModel(targetDocId)) {
    const nextText = view.state.doc.toString();
    lruDocumentCache.updateContent(targetDocId, nextText, true);
    sessionCoordinator.notifyContentChange(targetDocId, nextText);
  }
}

export function revertMemento(
  snap: SuggestionMemento,
  activeDocId: string | null,
): void {
  const { view, sug, range, postMutationTo, originalText } = snap;
  const currentLen = view.state.doc.length;
  const safeFrom = Math.min(range.from, currentLen);
  const safeTo = Math.min(postMutationTo, currentLen);

  if (originalText !== undefined && (safeFrom !== safeTo || originalText.length > 0)) {
    view.dispatch({
      changes: { from: safeFrom, to: safeTo, insert: originalText },
      annotations: TRACK_CHANGES_SYNC_ANNOTATIONS,
    });
  }

  syncViewToCache(view, sug.pageId || activeDocId);
}

export function captureSnapshot(
  pageId: string | null,
  targetViews: EditorView[],
  currentSuggestions: Map<string, PageSuggestion>,
): ReviewRollbackSnapshot {
  return {
    pageId,
    viewDocs: targetViews.map((view) => ({
      view,
      text: view.state.doc.toString(),
    })),
    suggestions: Array.from(currentSuggestions.entries()).map(([id, sug]) => [
      id,
      { ...sug },
    ]),
  };
}

/**
 * Seals each view's post-optimistic-mutation CM6 `Text` reference so
 * `restoreSnapshot` can detect concurrent user/Yjs edits that occurred
 * while the server request was in flight.
 */
export function sealSnapshotPostMutation(snapshot: ReviewRollbackSnapshot | null): void {
  if (!snapshot) return;
  for (const entry of snapshot.viewDocs) {
    entry.expectedDocAfterMutation = entry.view.state.doc;
  }
}

export function restoreSnapshot(snapshot: ReviewRollbackSnapshot): void {
  let restoredAny = false;
  for (const { view, text, expectedDocAfterMutation } of snapshot.viewDocs) {
    // Serialize the CM6 rope at most once per rollback item.
    const currentText = view.state.doc.toString();
    // MVCC guard: if concurrent user/Yjs edits mutated the buffer while the
    // request was in flight, do not blindly roll back and clobber newer edits.
    if (
      expectedDocAfterMutation !== undefined &&
      view.state.doc !== expectedDocAfterMutation &&
      currentText !== text
    ) {
      logger.warn(
        '[ReviewBuffer] Skipping snapshot rollback because document mutated concurrently',
      );
      continue;
    }
    if (currentText === text) continue;
    const diff = computeMinimalTextChange(currentText, text);
    if (diff) {
      view.dispatch({
        changes: diff,
        annotations: TRACK_CHANGES_SYNC_ANNOTATIONS,
      });
      restoredAny = true;
    }
  }

  if (
    restoredAny &&
    snapshot.pageId &&
    snapshot.viewDocs.length > 0 &&
    lruDocumentCache.getModel(snapshot.pageId)
  ) {
    const restoredText = snapshot.viewDocs[0].text;
    lruDocumentCache.updateContent(snapshot.pageId, restoredText, true);
    sessionCoordinator.notifyContentChange(snapshot.pageId, restoredText);
  }
}

export function syncServerDoc(
  docId: string,
  res: unknown,
  targetViews: EditorView[],
): void {
  if (!docId || !res || typeof res !== 'object') return;
  const payload = res as {
    page?: { rev?: number; content?: unknown };
    rev?: number;
    content?: unknown;
  };
  const serverRev = payload.page?.rev ?? payload.rev;
  if (typeof serverRev === 'number') {
    lruDocumentCache.setServerRev(docId, serverRev);
  }
  const rawContent = payload.page?.content ?? payload.content;
  let serverText: string | null = null;
  if (typeof rawContent === 'string') {
    serverText = rawContent;
  } else if (rawContent && typeof rawContent === 'object') {
    const candidate =
      'text' in rawContent && typeof rawContent.text === 'string'
        ? rawContent.text
        : 'content' in rawContent && typeof rawContent.content === 'string'
          ? rawContent.content
          : undefined;
    serverText = candidate ?? '';
  }
  if (typeof serverText === 'string' && !sessionCoordinator.isRealtimeConnected(docId)) {
    for (const view of targetViews) {
      const diff = computeMinimalTextChange(view.state.doc.toString(), serverText);
      if (diff) {
        view.dispatch({
          changes: diff,
          annotations: TRACK_CHANGES_SYNC_ANNOTATIONS,
        });
      }
    }
    if (lruDocumentCache.getModel(docId)) {
      lruDocumentCache.updateContent(docId, serverText, false);
      lruDocumentCache.markClean(docId);
    }
  }
}

export function syncDecorations(params: {
  targetDocId: string | null;
  suggestions: PageSuggestion[];
  comments: PageComment[];
  viewMode: TrackChangesViewMode;
  reviewMode: boolean;
  yDoc?: Y.Doc | null;
  currentSuggestions: Map<string, PageSuggestion>;
  currentComments: Map<string, PageComment>;
  localToPersistedId: Map<string, string>;
  targetViews: EditorView[];
}): void {
  const {
    targetDocId,
    suggestions,
    comments,
    viewMode,
    reviewMode,
    yDoc,
    currentSuggestions,
    currentComments,
    localToPersistedId,
    targetViews,
  } = params;

  const preservedLocal: PageSuggestion[] = [];
  for (const [id, s] of Array.from(currentSuggestions.entries())) {
    const matchesTarget = !targetDocId || !s.pageId || s.pageId === targetDocId;
    if (matchesTarget) {
      if (isLocalSuggestionId(s.id)) {
        preservedLocal.push(s);
      }
      currentSuggestions.delete(id);
    }
  }

  const scopedSuggestions: PageSuggestion[] = [];
  for (const s of suggestions) {
    if (!targetDocId || !s.pageId || s.pageId === targetDocId) {
      currentSuggestions.set(s.id, s);
      scopedSuggestions.push(s);
    }
  }
  for (const localSug of preservedLocal) {
    const persistedId = localToPersistedId.get(localSug.id);
    if (persistedId && currentSuggestions.has(persistedId)) continue;
    if (!currentSuggestions.has(localSug.id)) {
      currentSuggestions.set(localSug.id, localSug);
      scopedSuggestions.push(localSug);
    }
  }

  const mergedSuggestions = targetDocId
    ? scopedSuggestions
    : Array.from(currentSuggestions.values());

  for (const [id, c] of Array.from(currentComments.entries())) {
    const commentDocId = c.page || c.projectPageId;
    if (!targetDocId || !commentDocId || commentDocId === targetDocId) {
      currentComments.delete(id);
    }
  }
  const scopedComments: PageComment[] = [];
  for (const c of comments) {
    const commentDocId = c.page || c.projectPageId;
    if (!targetDocId || !commentDocId || commentDocId === targetDocId) {
      currentComments.set(c.id, c);
      scopedComments.push(c);
    }
  }

  for (const targetView of targetViews) {
    try {
      targetView.dispatch({
        effects: [
          setSuggestionsEffect.of(mergedSuggestions),
          setCommentsEffect.of(scopedComments),
          setViewModeEffect.of(viewMode),
          setReviewModeEffect.of(reviewMode),
          ...(yDoc !== undefined ? [setYDocEffect.of(yDoc)] : []),
        ],
      });
    } catch (err) {
      logger.debug('[ReviewCoordinator] Failed to sync decorations', { err });
    }
  }
}
