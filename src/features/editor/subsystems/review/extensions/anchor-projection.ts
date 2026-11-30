/**
 * anchor-projection.ts
 *
 * Sorted Review Anchor Projection StateField + O(log R) Interval Binary Search.
 * Maintains pending suggestions and open comments sorted by `from` with monotonic
 * `prefixMaxTo` bounds so viewport gutter slicing, hover tooltips, and Reviewing-mode
 * keystroke coalescing run in O(log R) without decoding Yjs Base64 anchors per keystroke.
 */

import {
  StateEffect,
  StateField,
  type EditorState,
  type Text,
  type Transaction,
} from '@codemirror/state';
import type * as Y from 'yjs';
import type { PageSuggestion } from '@/features/editor/domain/types/suggestion.types';
import type { PageComment } from '@/features/editor/domain/types/comment.types';
import {
  getSafeOffset,
  resolveCommentRange,
  resolveSuggestionRange,
  reviewStateField,
  setCommentsEffect,
  setReviewDataEffect,
  setSuggestionsEffect,
  setYDocEffect,
} from './state';

/**
 * Targeted effect emitted by `reviewModeFilter` on local keystrokes so `resolvedReviewAnchorsField`
 * updates/inserts only the 1-2 touched local suggestions while remapping the remaining R-1
 * projections via `tr.changes.mapPos` (zero Yjs Base64 anchor re-decoding).
 */
export const upsertLocalSuggestionEffect = StateEffect.define<
  PageSuggestion | readonly PageSuggestion[]
>();

export interface ProjectedSuggestionAnchor {
  readonly suggestion: PageSuggestion;
  readonly from: number;
  readonly to: number;
  readonly line: number;
  readonly endLine: number;
}

export interface ProjectedCommentAnchor {
  readonly comment: PageComment;
  readonly from: number;
  readonly to: number;
  readonly line: number;
}

export interface ResolvedReviewAnchors {
  readonly suggestions: readonly ProjectedSuggestionAnchor[];
  readonly comments: readonly ProjectedCommentAnchor[];
  readonly suggestionPrefixMaxTo?: readonly number[];
  readonly commentPrefixMaxTo?: readonly number[];
}

const EMPTY_ANCHORS: ResolvedReviewAnchors = {
  suggestions: [],
  comments: [],
  suggestionPrefixMaxTo: [],
  commentPrefixMaxTo: [],
};

function compareSpan(a: { from: number; to: number }, b: { from: number; to: number }): number {
  return a.from - b.from || a.to - b.to;
}

function isSortedByFrom(items: ReadonlyArray<{ from: number; to: number }>): boolean {
  for (let i = 1; i < items.length; i++) {
    if (compareSpan(items[i - 1], items[i]) > 0) return false;
  }
  return true;
}

function buildPrefixMaxTo(items: ReadonlyArray<{ to: number }>): number[] {
  const len = items.length;
  if (len === 0) return [];
  const prefix = new Array<number>(len);
  let runningMax = items[0].to;
  prefix[0] = runningMax;
  for (let i = 1; i < len; i++) {
    if (items[i].to > runningMax) runningMax = items[i].to;
    prefix[i] = runningMax;
  }
  return prefix;
}

function sortAndIndexSuggestions(
  items: ProjectedSuggestionAnchor[],
): { suggestions: readonly ProjectedSuggestionAnchor[]; suggestionPrefixMaxTo: readonly number[] } {
  if (items.length > 1 && !isSortedByFrom(items)) {
    items.sort(compareSpan);
  }
  return {
    suggestions: items,
    suggestionPrefixMaxTo: buildPrefixMaxTo(items),
  };
}

function sortAndIndexComments(
  items: ProjectedCommentAnchor[],
): { comments: readonly ProjectedCommentAnchor[]; commentPrefixMaxTo: readonly number[] } {
  if (items.length > 1 && !isSortedByFrom(items)) {
    items.sort(compareSpan);
  }
  return {
    comments: items,
    commentPrefixMaxTo: buildPrefixMaxTo(items),
  };
}

function queryIntervalsInRange<T extends { readonly from: number; readonly to: number }>(
  items: readonly T[],
  prefixMaxTo: readonly number[] | undefined,
  rangeFrom: number,
  rangeTo: number,
): T[] {
  const n = items.length;
  if (n === 0) return [];
  const safeFrom = Math.min(rangeFrom, rangeTo);
  const safeTo = Math.max(rangeFrom, rangeTo);

  let startIdx = 0;
  if (prefixMaxTo && prefixMaxTo.length === n) {
    if (prefixMaxTo[n - 1] < safeFrom) return [];
    let low = 0;
    let high = n - 1;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (prefixMaxTo[mid] < safeFrom) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    startIdx = low;
  } else {
    // Fallback if caller constructed ResolvedReviewAnchors manually without prefixMaxTo
    let low = 0;
    let high = n;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (items[mid].to < safeFrom) low = mid + 1;
      else high = mid;
    }
    startIdx = 0;
    for (let k = low; k > 0; k--) {
      if (items[k - 1].to >= safeFrom) startIdx = k - 1;
    }
  }

  const out: T[] = [];
  for (let i = startIdx; i < n; i++) {
    const entry = items[i];
    if (entry.from > safeTo) break;
    if (entry.to >= safeFrom) {
      out.push(entry);
    }
  }
  return out;
}

function resolveAnchorsInput(
  stateOrAnchors: EditorState | ResolvedReviewAnchors,
): ResolvedReviewAnchors {
  if ('suggestions' in stateOrAnchors && 'comments' in stateOrAnchors) {
    return stateOrAnchors;
  }
  return (
    stateOrAnchors.field(resolvedReviewAnchorsField, false) ??
    computeResolvedReviewAnchors(stateOrAnchors)
  );
}

export function querySuggestionsInViewport(
  stateOrAnchors: EditorState | ResolvedReviewAnchors,
  viewportFrom: number,
  viewportTo: number,
): ProjectedSuggestionAnchor[] {
  const anchors = resolveAnchorsInput(stateOrAnchors);
  return queryIntervalsInRange(
    anchors.suggestions,
    anchors.suggestionPrefixMaxTo,
    viewportFrom,
    viewportTo,
  );
}

export function queryCommentsInViewport(
  stateOrAnchors: EditorState | ResolvedReviewAnchors,
  viewportFrom: number,
  viewportTo: number,
): ProjectedCommentAnchor[] {
  const anchors = resolveAnchorsInput(stateOrAnchors);
  return queryIntervalsInRange(
    anchors.comments,
    anchors.commentPrefixMaxTo,
    viewportFrom,
    viewportTo,
  );
}

export function findNearbyProjectedSuggestions(
  stateOrAnchors: EditorState | ResolvedReviewAnchors,
  pos: number,
  endPos: number = pos,
): ProjectedSuggestionAnchor[] {
  const anchors = resolveAnchorsInput(stateOrAnchors);
  return queryIntervalsInRange(anchors.suggestions, anchors.suggestionPrefixMaxTo, pos, endPos);
}

function projectSingleLocalSuggestion(doc: Text, s: PageSuggestion): ProjectedSuggestionAnchor {
  const docLen = doc.length;
  const rawFrom =
    typeof s.fromIndex === 'number'
      ? s.fromIndex
      : getSafeOffset(doc, s.fromLine, s.fromColumn);
  const rawTo =
    typeof s.toIndex === 'number' ? s.toIndex : getSafeOffset(doc, s.toLine, s.toColumn);
  const safeFrom = Math.max(0, Math.min(rawFrom, docLen));
  const safeTo = Math.max(safeFrom, Math.min(rawTo, docLen));
  const line = doc.lines > 0 ? doc.lineAt(safeFrom).number : Math.max(1, s.fromLine || 1);
  const endLine = doc.lines > 0 ? doc.lineAt(safeTo).number : Math.max(line, s.toLine || line);
  return { suggestion: s, from: safeFrom, to: safeTo, line, endLine };
}

function projectSuggestions(
  doc: Text,
  suggestions: readonly PageSuggestion[],
  yDoc?: Y.Doc | null,
): { suggestions: readonly ProjectedSuggestionAnchor[]; suggestionPrefixMaxTo: readonly number[] } {
  const result: ProjectedSuggestionAnchor[] = [];
  const docLen = doc.length;
  for (const s of suggestions) {
    if (s.status !== 'pending') continue;
    const { from, to } = resolveSuggestionRange(doc, s, yDoc);
    const safeFrom = Math.max(0, Math.min(from, docLen));
    const safeTo = Math.max(safeFrom, Math.min(to, docLen));
    const line = doc.lines > 0 ? doc.lineAt(safeFrom).number : Math.max(1, s.fromLine || 1);
    const endLine = doc.lines > 0 ? doc.lineAt(safeTo).number : Math.max(line, s.toLine || line);
    result.push({ suggestion: s, from: safeFrom, to: safeTo, line, endLine });
  }
  return sortAndIndexSuggestions(result);
}

function projectComments(
  doc: Text,
  comments: readonly PageComment[],
  yDoc?: Y.Doc | null,
): { comments: readonly ProjectedCommentAnchor[]; commentPrefixMaxTo: readonly number[] } {
  const result: ProjectedCommentAnchor[] = [];
  const docLen = doc.length;
  for (const c of comments) {
    if (c.status !== 'open') continue;
    const resolved = resolveCommentRange(doc, c, yDoc);
    if (!resolved) continue;
    const safeFrom = Math.max(0, Math.min(resolved.from, docLen));
    const safeTo = Math.max(safeFrom, Math.min(resolved.to, docLen));
    const line =
      doc.lines > 0 ? Math.max(1, Math.min(resolved.line, doc.lines)) : Math.max(1, resolved.line);
    result.push({ comment: c, from: safeFrom, to: safeTo, line });
  }
  return sortAndIndexComments(result);
}

function remapSuggestionAnchors(
  prev: readonly ProjectedSuggestionAnchor[],
  tr: Transaction,
  nextSuggestions: readonly PageSuggestion[],
  excludeIds?: ReadonlySet<string>,
): ProjectedSuggestionAnchor[] {
  if (prev.length === 0) return [];
  const startLen = tr.startState.doc.length;
  const newDoc = tr.newDoc;
  const newLen = newDoc.length;
  const byId = new Map<string, PageSuggestion>();
  for (const s of nextSuggestions) {
    if (s.status === 'pending') byId.set(s.id, s);
  }

  const next: ProjectedSuggestionAnchor[] = [];
  for (const entry of prev) {
    if (excludeIds?.has(entry.suggestion.id)) continue;
    const latestSug = byId.get(entry.suggestion.id) ?? entry.suggestion;
    if (latestSug.status !== 'pending') continue;
    const clampedFrom = Math.max(0, Math.min(entry.from, startLen));
    const clampedTo = Math.max(clampedFrom, Math.min(entry.to, startLen));
    const mappedFrom = Math.max(0, Math.min(tr.changes.mapPos(clampedFrom, 1), newLen));
    const mappedTo =
      clampedFrom === clampedTo
        ? mappedFrom
        : Math.max(mappedFrom, Math.min(tr.changes.mapPos(clampedTo, -1), newLen));
    const line = newDoc.lines > 0 ? newDoc.lineAt(mappedFrom).number : entry.line;
    const endLine = newDoc.lines > 0 ? newDoc.lineAt(mappedTo).number : Math.max(line, entry.endLine);
    next.push({
      suggestion: latestSug,
      from: mappedFrom,
      to: mappedTo,
      line,
      endLine,
    });
  }
  return next;
}

function insertSortedSuggestionAnchor(
  sorted: ProjectedSuggestionAnchor[],
  anchor: ProjectedSuggestionAnchor,
): void {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (compareSpan(sorted[mid], anchor) <= 0) low = mid + 1;
    else high = mid;
  }
  sorted.splice(low, 0, anchor);
}

function applyTargetedLocalSuggestionUpsert(
  prev: readonly ProjectedSuggestionAnchor[],
  tr: Transaction,
  allSuggestions: readonly PageSuggestion[],
  upserted: readonly PageSuggestion[],
): { suggestions: readonly ProjectedSuggestionAnchor[]; suggestionPrefixMaxTo: readonly number[] } {
  const upsertedIds = new Set<string>();
  for (const s of upserted) upsertedIds.add(s.id);

  const base: ProjectedSuggestionAnchor[] = tr.docChanged
    ? remapSuggestionAnchors(prev, tr, allSuggestions, upsertedIds)
    : prev.filter((e) => !upsertedIds.has(e.suggestion.id));

  if (base.length > 1 && !isSortedByFrom(base)) {
    base.sort(compareSpan);
  }

  for (const s of upserted) {
    if (s.status !== 'pending') continue;
    insertSortedSuggestionAnchor(base, projectSingleLocalSuggestion(tr.state.doc, s));
  }

  return {
    suggestions: base,
    suggestionPrefixMaxTo: buildPrefixMaxTo(base),
  };
}

function remapCommentAnchors(
  prev: readonly ProjectedCommentAnchor[],
  tr: Transaction,
): { comments: readonly ProjectedCommentAnchor[]; commentPrefixMaxTo: readonly number[] } {
  if (prev.length === 0) return { comments: prev, commentPrefixMaxTo: [] };
  const startLen = tr.startState.doc.length;
  const newDoc = tr.newDoc;
  const newLen = newDoc.length;

  const mapped = prev.map((entry) => {
    const clampedFrom = Math.max(0, Math.min(entry.from, startLen));
    const clampedTo = Math.max(clampedFrom, Math.min(entry.to, startLen));
    const mappedFrom = Math.max(0, Math.min(tr.changes.mapPos(clampedFrom, 1), newLen));
    const mappedTo =
      clampedFrom === clampedTo
        ? mappedFrom
        : Math.max(mappedFrom, Math.min(tr.changes.mapPos(clampedTo, -1), newLen));
    const line = newDoc.lines > 0 ? newDoc.lineAt(mappedFrom).number : entry.line;
    return { comment: entry.comment, from: mappedFrom, to: mappedTo, line };
  });
  return sortAndIndexComments(mapped);
}

export function computeResolvedReviewAnchors(state: EditorState): ResolvedReviewAnchors {
  const config = state.field(reviewStateField, false);
  if (!config) return EMPTY_ANCHORS;
  const hasPendingSuggestions = config.suggestions.some((s) => s.status === 'pending');
  const hasOpenComments = config.comments.some((c) => c.status === 'open');
  if (!hasPendingSuggestions && !hasOpenComments) return EMPTY_ANCHORS;

  const sugResult = hasPendingSuggestions
    ? projectSuggestions(state.doc, config.suggestions, config.yDoc)
    : { suggestions: EMPTY_ANCHORS.suggestions, suggestionPrefixMaxTo: EMPTY_ANCHORS.suggestionPrefixMaxTo };
  const comResult = hasOpenComments
    ? projectComments(state.doc, config.comments, config.yDoc)
    : { comments: EMPTY_ANCHORS.comments, commentPrefixMaxTo: EMPTY_ANCHORS.commentPrefixMaxTo };

  return {
    suggestions: sugResult.suggestions,
    comments: comResult.comments,
    suggestionPrefixMaxTo: sugResult.suggestionPrefixMaxTo,
    commentPrefixMaxTo: comResult.commentPrefixMaxTo,
  };
}

export const resolvedReviewAnchorsField = StateField.define<ResolvedReviewAnchors>({
  create(state) {
    return computeResolvedReviewAnchors(state);
  },
  update(prev, tr) {
    let suggestionsChanged = false;
    let commentsChanged = false;
    let fullSuggestionReprojectRequired = false;
    const upsertedLocal: PageSuggestion[] = [];

    for (const effect of tr.effects) {
      if (effect.is(upsertLocalSuggestionEffect)) {
        const payload = effect.value;
        if (Array.isArray(payload)) {
          upsertedLocal.push(...payload);
        } else {
          upsertedLocal.push(payload as PageSuggestion);
        }
      } else if (effect.is(setSuggestionsEffect)) {
        suggestionsChanged = true;
      } else if (effect.is(setCommentsEffect)) {
        commentsChanged = true;
      } else if (effect.is(setYDocEffect)) {
        suggestionsChanged = true;
        commentsChanged = true;
        fullSuggestionReprojectRequired = true;
      } else if (effect.is(setReviewDataEffect)) {
        if (effect.value.suggestions || effect.value.changes || effect.value.yDoc !== undefined) {
          suggestionsChanged = true;
          fullSuggestionReprojectRequired = true;
        }
        if (effect.value.comments || effect.value.yDoc !== undefined) {
          commentsChanged = true;
        }
      }
    }

    if (!suggestionsChanged && !commentsChanged && upsertedLocal.length === 0 && !tr.docChanged) {
      return prev;
    }

    const config = tr.state.field(reviewStateField);

    if (
      !suggestionsChanged &&
      !commentsChanged &&
      upsertedLocal.length === 0 &&
      tr.docChanged
    ) {
      if (prev.suggestions.length === 0 && prev.comments.length === 0) return prev;
      const remappedSug = sortAndIndexSuggestions(
        remapSuggestionAnchors(prev.suggestions, tr, config.suggestions),
      );
      const remappedCom = remapCommentAnchors(prev.comments, tr);
      return {
        suggestions: remappedSug.suggestions,
        comments: remappedCom.comments,
        suggestionPrefixMaxTo: remappedSug.suggestionPrefixMaxTo,
        commentPrefixMaxTo: remappedCom.commentPrefixMaxTo,
      };
    }

    const nextSug =
      upsertedLocal.length > 0 && !fullSuggestionReprojectRequired
        ? applyTargetedLocalSuggestionUpsert(
            prev.suggestions,
            tr,
            config.suggestions,
            upsertedLocal,
          )
        : suggestionsChanged
          ? projectSuggestions(tr.state.doc, config.suggestions, config.yDoc)
          : tr.docChanged
            ? sortAndIndexSuggestions(remapSuggestionAnchors(prev.suggestions, tr, config.suggestions))
            : {
                suggestions: prev.suggestions,
                suggestionPrefixMaxTo:
                  prev.suggestionPrefixMaxTo ?? buildPrefixMaxTo(prev.suggestions),
              };

    const nextCom = commentsChanged
      ? projectComments(tr.state.doc, config.comments, config.yDoc)
      : tr.docChanged
        ? remapCommentAnchors(prev.comments, tr)
        : {
            comments: prev.comments,
            commentPrefixMaxTo: prev.commentPrefixMaxTo ?? buildPrefixMaxTo(prev.comments),
          };

    if (nextSug.suggestions.length === 0 && nextCom.comments.length === 0) {
      return EMPTY_ANCHORS;
    }

    return {
      suggestions: nextSug.suggestions,
      comments: nextCom.comments,
      suggestionPrefixMaxTo: nextSug.suggestionPrefixMaxTo,
      commentPrefixMaxTo: nextCom.commentPrefixMaxTo,
    };
  },
});
