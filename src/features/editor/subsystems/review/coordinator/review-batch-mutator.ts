/**
 * review-batch-mutator.ts
 *
 * Atomic Batch Suggestion Mutator & Partitioner (Deep Module).
 *
 * Enforces three core invariants:
 * 1. Single CodeMirror Transaction: N non-overlapping suggestion splices execute in ONE
 *    `view.dispatch({ changes })` call sorted cleanly with tie-breaker
 *    `(b.range.from - a.range.from) || (b.range.to - a.range.to)`.
 * 2. Split-Pane Shared-Y.Doc Deduplication: when Primary and Secondary panes share a
 *    pooled `Y.Doc` (`yCollab`), mutating `targetViews[0]` synchronously updates `Y.Text`
 *    and `targetViews[1]`, so text changes are never double-applied.
 * 3. Local (`sug-local-*`) vs Persisted Partitioning: unpersisted `sug-local-*` items
 *    are ALWAYS spliced locally (even when `isYjsSynced(docId) === true`), preventing
 *    silent orphaned data loss during mixed bulk resolution.
 */

import type { ChangeSpec, Text } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type * as Y from 'yjs';
import { assertNever } from '@/features/editor/domain/permissions/editing-capability.policy';
import { programmaticSyncAnnotation } from '@/features/editor/core/engine/adapters/codemirror.adapter';
import type { PageSuggestion } from '@/features/editor/domain/types/suggestion.types';
import {
  allowTrackChangesMutation,
  isLocalSuggestionId,
  resolveSuggestionAnchor,
  resolveSuggestionRange,
} from '../extensions/state';
import { syncViewToCache, type SuggestionMemento } from './buffer';

export type SuggestionResolutionAction = 'accept' | 'reject';

export interface ComputedSuggestionChange {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
  readonly postMutationTo: number;
}

export interface SuggestionPartition {
  readonly localOnly: PageSuggestion[];
  readonly serverPersisted: PageSuggestion[];
  readonly persistedIds: string[];
}

/**
 * Pure computation of the CodeMirror document edit required to `accept` or `reject`
 * a single suggestion against `doc`. Returns `null` when the buffer already reflects
 * the target text (e.g., accepting an in-buffer tracked insert or rejecting an in-buffer tracked delete).
 */
export function computeSuggestionChangeSpec(
  doc: Text,
  sug: PageSuggestion,
  range: { from: number; to: number },
  action: SuggestionResolutionAction,
  anchorStatus?: 'resolved' | 'already_applied' | 'ambiguous' | 'orphaned',
): ComputedSuggestionChange | null {
  if (anchorStatus === 'orphaned' || anchorStatus === 'ambiguous') {
    return null;
  }
  const { from, to } = range;
  const currentSlice = from < to && to <= doc.length ? doc.sliceString(from, to) : '';

  switch (action) {
    case 'accept': {
      if (sug.type === 'delete') {
        if (from < to && to <= doc.length) {
          return { from, to, insert: '', postMutationTo: from };
        }
        return null;
      }
      if (sug.type === 'replace' && sug.suggestedText !== undefined) {
        if (from < to && to <= doc.length && currentSlice !== sug.suggestedText) {
          return {
            from,
            to,
            insert: sug.suggestedText,
            postMutationTo: from + sug.suggestedText.length,
          };
        }
        return null;
      }
      if (sug.type === 'insert' && sug.suggestedText) {
        if (from <= to && to <= doc.length && currentSlice !== sug.suggestedText) {
          return {
            from,
            to: from,
            insert: sug.suggestedText,
            postMutationTo: from + sug.suggestedText.length,
          };
        }
        return null;
      }
      return null;
    }

    case 'reject': {
      if (sug.type === 'insert') {
        if (
          from < to &&
          to <= doc.length &&
          (!sug.suggestedText || currentSlice === sug.suggestedText)
        ) {
          return { from, to, insert: '', postMutationTo: from };
        }
        return null;
      }
      if (sug.type === 'replace' && sug.originalText !== undefined) {
        if (from < to && to <= doc.length && currentSlice !== sug.originalText) {
          return {
            from,
            to,
            insert: sug.originalText,
            postMutationTo: from + sug.originalText.length,
          };
        }
        return null;
      }
      if (sug.type === 'delete' && sug.originalText) {
        if (from === to && from <= doc.length) {
          return {
            from,
            to: from,
            insert: sug.originalText,
            postMutationTo: from + sug.originalText.length,
          };
        }
        return null;
      }
      return null;
    }

    default:
      return assertNever(action);
  }
}

/**
 * Partitions pending target suggestions into `localOnly` (`sug-local-*` without a
 * persisted server mapping) and `serverPersisted` (known to backend), expanding any
 * coupled `groupId` sibling suggestions so replace pairs always resolve atomically.
 */
export function partitionSuggestionsForResolution(params: {
  candidates: readonly PageSuggestion[];
  explicitIds?: readonly string[];
  allKnownSuggestions: Iterable<PageSuggestion>;
  localToPersistedId: ReadonlyMap<string, string>;
  docId?: string | null;
}): SuggestionPartition {
  const { candidates, explicitIds, allKnownSuggestions, localToPersistedId, docId } = params;

  const groupIds = new Set<string>();
  for (const s of candidates) {
    if (s.groupId) groupIds.add(s.groupId);
  }

  const expanded: PageSuggestion[] = [...candidates];
  const seenKeys = new Set<string>(
    candidates.map((s) => localToPersistedId.get(s.id) ?? s.id),
  );

  if (groupIds.size > 0) {
    for (const item of allKnownSuggestions) {
      if (
        item.status === 'pending' &&
        item.groupId &&
        groupIds.has(item.groupId) &&
        (!docId || !item.pageId || item.pageId === docId)
      ) {
        const effId = localToPersistedId.get(item.id) ?? item.id;
        if (!seenKeys.has(effId)) {
          seenKeys.add(effId);
          expanded.push(item);
        }
      }
    }
  }

  const localOnly: PageSuggestion[] = [];
  const serverPersisted: PageSuggestion[] = [];
  const persistedIdSet = new Set<string>();

  for (const sug of expanded) {
    const effectiveId = localToPersistedId.get(sug.id) ?? sug.id;
    if (isLocalSuggestionId(effectiveId)) {
      localOnly.push(sug);
    } else {
      serverPersisted.push(sug);
      persistedIdSet.add(effectiveId);
    }
  }

  if (explicitIds) {
    for (const rawId of explicitIds) {
      const effectiveId = localToPersistedId.get(rawId) ?? rawId;
      if (!isLocalSuggestionId(effectiveId)) {
        persistedIdSet.add(effectiveId);
      }
    }
  }

  return {
    localOnly,
    serverPersisted,
    persistedIds: Array.from(persistedIdSet),
  };
}

/**
 * Applies `targetSuggestions` in a SINGLE batched CodeMirror transaction on `targetViews[0]`,
 * deduplicating text splices across split-pane sibling views sharing the same `Y.Doc`,
 * and syncing LRU/Session cache exactly once.
 */
export function executeBatchedSuggestionSplice(params: {
  targetViews: readonly EditorView[];
  targetSuggestions: readonly PageSuggestion[];
  action: SuggestionResolutionAction;
  targetDocId: string | null | undefined;
  yDoc?: Y.Doc | null;
}): SuggestionMemento[] {
  const { targetViews, targetSuggestions, action, targetDocId, yDoc } = params;
  if (targetViews.length === 0 || targetSuggestions.length === 0) {
    return [];
  }

  const primaryView = targetViews[0];
  const doc = primaryView.state.doc;

  const resolvedItems = targetSuggestions.map((sug) => {
    const anchor = resolveSuggestionAnchor(doc, sug, yDoc);
    const range = resolveSuggestionRange(doc, sug, yDoc);
    const originalSlice =
      range.from < range.to && range.to <= doc.length
        ? doc.sliceString(range.from, range.to)
        : '';
    const change = computeSuggestionChangeSpec(doc, sug, range, action, anchor.status);
    return { sug, range, originalSlice, change };
  });

  // Sort descending by (b.range.from - a.range.from) || (b.range.to - a.range.to)
  // so coupled zero-width insert + delete sharing `from` never invert or drop the delete span.
  resolvedItems.sort(
    (a, b) => b.range.from - a.range.from || b.range.to - a.range.to,
  );

  let minAcceptedFrom = doc.length;
  const descendingSpecs: Array<{ from: number; to: number; insert: string }> = [];
  const mementos: SuggestionMemento[] = [];

  for (const item of resolvedItems) {
    const { sug, range, originalSlice, change } = item;
    if (!change) {
      mementos.push({
        view: primaryView,
        range,
        postMutationTo: range.to,
        originalText: originalSlice,
        sug: { ...sug },
      });
      continue;
    }

    if (change.to <= minAcceptedFrom) {
      descendingSpecs.push({
        from: change.from,
        to: change.to,
        insert: change.insert,
      });
      minAcceptedFrom = change.from;
      mementos.push({
        view: primaryView,
        range,
        postMutationTo: change.postMutationTo,
        originalText: originalSlice,
        sug: { ...sug },
      });
    }
  }

  if (descendingSpecs.length > 0) {
    // Reverse into ascending non-overlapping order so CodeMirror ChangeSet.of runs in O(N).
    const batchChanges: ChangeSpec[] = descendingSpecs.reverse();
    primaryView.dispatch({
      changes: batchChanges,
      annotations: [
        allowTrackChangesMutation.of(true),
        programmaticSyncAnnotation.of(true),
      ],
    });

    const expectedPostText = primaryView.state.doc.toString();
    for (let i = 1; i < targetViews.length; i++) {
      const siblingView = targetViews[i];
      const siblingText = siblingView.state.doc.toString();
      // When split panes share a pooled Y.Doc (even offline), mutating primaryView
      // already updated Y.Text and siblingView synchronously — skip duplicate dispatch!
      if (siblingText !== expectedPostText) {
        siblingView.dispatch({
          changes: { from: 0, to: siblingText.length, insert: expectedPostText },
          annotations: [
            allowTrackChangesMutation.of(true),
            programmaticSyncAnnotation.of(true),
          ],
        });
      }
    }
  }

  syncViewToCache(primaryView, targetDocId);
  return mementos;
}
