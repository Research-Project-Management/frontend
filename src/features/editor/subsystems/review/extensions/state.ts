import { Annotation, StateEffect, StateField, Transaction } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type * as Y from 'yjs';
import {
  resolveAnchorSlice,
  type AnchorResolutionResult,
  type VerifiedAnchorSlice,
} from '@/features/editor/domain/document/anchor-resolution';
import type { PageSuggestion, TrackChangesViewMode } from '@/features/editor/domain/types/suggestion.types';
import type { PageComment } from '@/features/editor/domain/types/comment.types';
import {
  decodeYjsAnchor,
  encodeYjsAnchor,
  resolveYjsAnchorRange,
} from './anchor';

export { decodeYjsAnchor, encodeYjsAnchor, resolveYjsAnchorRange };
export type { AnchorResolutionResult, TrackChangesViewMode, VerifiedAnchorSlice };

/**
 * Explicit transaction annotation bypassing `reviewModeFilter` when applying
 * authoritative or optimistic suggestion accept/reject splices.
 */
export const allowTrackChangesMutation = Annotation.define<boolean>();

const LOCAL_SUGGESTION_PREFIX = 'sug-local-';

export function isLocalSuggestionId(id?: string | null): boolean {
  return Boolean(id && id.startsWith(LOCAL_SUGGESTION_PREFIX));
}

export function createLocalSuggestionId(suffix = ''): string {
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return suffix ? `${LOCAL_SUGGESTION_PREFIX}${token}-${suffix}` : `${LOCAL_SUGGESTION_PREFIX}${token}`;
}

export interface RawSuggestion {
  id: string;
  docId?: string;
  pageId?: string;
  projectId?: string;
  groupId?: string;
  type?: PageSuggestion['type'];
  text?: string;
  originalText?: string;
  suggestedText?: string;
  status?: PageSuggestion['status'];
  createdAt?: string;
  updatedAt?: string;
  authorId?: string;
  authorName?: string;
  authorEmail?: string;
  fromIndex?: number;
  fromOffset?: number;
  toIndex?: number;
  toOffset?: number;
  fromLine?: number;
  startLine?: number;
  fromColumn?: number;
  toLine?: number;
  endLine?: number;
  toColumn?: number;
  anchorStart?: string;
  anchorEnd?: string;
  baseDocRev?: number;
}

export interface RawComment {
  id: string;
  docId?: string;
  pageId?: string;
  projectId?: string;
  authorId?: string;
  authorName?: string;
  content?: string;
  line?: number;
  lineEnd?: number;
  anchorStart?: string;
  anchorEnd?: string;
  baseDocRev?: number;
  status?: PageComment['status'];
  resolved?: boolean;
  fromIndex?: number;
  toIndex?: number;
  replies?: PageComment['replies'];
  createdAt?: string;
  updatedAt?: string;
}

export interface SuggestionAnchorFields {
  readonly type: PageSuggestion['type'];
  readonly originalText: string;
  readonly suggestedText: string;
  readonly rawFrom?: number;
  readonly rawTo?: number;
  readonly fromLine?: number;
  readonly fromColumn?: number;
  readonly toLine?: number;
  readonly toColumn?: number;
  readonly anchorStart?: string | null;
  readonly anchorEnd?: string | null;
}

export type SuggestionLike = PageSuggestion & {
  readonly fromOffset?: number;
  readonly toOffset?: number;
  readonly startLine?: number;
  readonly endLine?: number;
};

export type CommentLike = PageComment & {
  readonly pageId?: string;
  readonly projectId?: string;
  readonly resolved?: boolean;
  readonly fromIndex?: number;
  readonly toIndex?: number;
};

export const setSuggestionsEffect = StateEffect.define<PageSuggestion[]>();
export const setViewModeEffect = StateEffect.define<TrackChangesViewMode>();
export const setReviewModeEffect = StateEffect.define<boolean>();
export const setCommentsEffect = StateEffect.define<PageComment[]>();
export const setYDocEffect = StateEffect.define<Y.Doc | null>();
export const setReviewDataEffect = StateEffect.define<{
  suggestions?: PageSuggestion[];
  comments?: Array<PageComment | RawComment>;
  changes?: Array<PageSuggestion | RawSuggestion>;
  viewMode?: TrackChangesViewMode;
  reviewMode?: boolean;
  yDoc?: Y.Doc | null;
}>();

export interface ReviewExtensionConfig {
  pageId?: string;
  suggestions: PageSuggestion[];
  comments: PageComment[];
  viewMode: TrackChangesViewMode;
  reviewMode: boolean;
  yDoc?: Y.Doc | null;
}

export interface ReviewExtensionOptions {
  pageId?: string;
  initialSuggestions?: PageSuggestion[];
  initialComments?: PageComment[];
  initialViewMode?: TrackChangesViewMode;
  initialReviewMode?: boolean;
  reviewMode?: 'on' | 'off' | boolean;
  viewMode?: TrackChangesViewMode;
  yDoc?: Y.Doc | null;
}

export function normalizeSuggestionAnchorFields(s: SuggestionLike): SuggestionAnchorFields {
  return {
    type: s.type,
    originalText: s.originalText ?? '',
    suggestedText: s.suggestedText ?? '',
    rawFrom: s.fromIndex ?? s.fromOffset,
    rawTo: s.toIndex ?? s.toOffset,
    fromLine: s.startLine ?? s.fromLine,
    fromColumn: s.fromColumn,
    toLine: s.endLine ?? s.toLine,
    toColumn: s.toColumn,
    anchorStart: s.anchorStart,
    anchorEnd: s.anchorEnd,
  };
}

function isPageSuggestionRecord(input: PageSuggestion | RawSuggestion): input is PageSuggestion {
  return 'author' in input && input.author !== null && typeof input.author === 'object';
}

function isPageCommentRecord(input: PageComment | RawComment): input is PageComment {
  return 'author' in input && input.author !== null && typeof input.author === 'object';
}

function normalizeSuggestionRecord(raw: PageSuggestion | RawSuggestion): PageSuggestion {
  if (isPageSuggestionRecord(raw)) {
    return raw;
  }
  const nowIso = new Date().toISOString();
  const type = raw.type || 'insert';
  return {
    id: raw.id,
    pageId: raw.docId || raw.pageId || '',
    projectId: raw.projectId || '',
    groupId: raw.groupId,
    type,
    originalText: type === 'delete' ? (raw.text || raw.originalText || '') : (raw.originalText || ''),
    suggestedText: type === 'insert' ? (raw.text || raw.suggestedText || '') : (raw.suggestedText || ''),
    status: raw.status || 'pending',
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || raw.createdAt || nowIso,
    author: {
      id: raw.authorId || '',
      name: raw.authorName || 'Collaborator',
      email: raw.authorEmail || '',
    },
    authorId: raw.authorId || '',
    fromIndex: raw.fromIndex ?? raw.fromOffset,
    toIndex: raw.toIndex ?? raw.toOffset,
    fromLine: raw.startLine ?? raw.fromLine ?? 1,
    fromColumn: raw.fromColumn ?? 1,
    toLine: raw.endLine ?? raw.toLine ?? 1,
    toColumn: raw.toColumn ?? 1,
    anchorStart: raw.anchorStart,
    anchorEnd: raw.anchorEnd,
    baseDocRev: raw.baseDocRev,
  };
}

function normalizeCommentRecord(
  raw: PageComment | RawComment,
  doc: EditorView['state']['doc'],
): CommentLike {
  if (isPageCommentRecord(raw)) {
    return raw;
  }
  const nowIso = new Date().toISOString();
  const pageId = raw.docId || raw.pageId || '';
  const calcLine =
    typeof raw.fromIndex === 'number' && doc.length > 0
      ? doc.lineAt(Math.max(0, Math.min(raw.fromIndex, doc.length))).number
      : 1;
  const line = raw.line || calcLine;
  return {
    id: raw.id,
    pageId,
    projectPageId: pageId,
    page: pageId,
    projectId: raw.projectId || '',
    author: { id: raw.authorId || '', name: raw.authorName || 'Collaborator' },
    authorId: raw.authorId || '',
    content: raw.content || '',
    line,
    lineEnd: raw.lineEnd || line,
    anchorStart: raw.anchorStart,
    anchorEnd: raw.anchorEnd,
    baseDocRev: raw.baseDocRev,
    status: raw.status || (raw.resolved ? 'resolved' : 'open'),
    resolved: Boolean(raw.resolved),
    fromIndex: raw.fromIndex,
    toIndex: raw.toIndex,
    replies: raw.replies || [],
    createdAt: raw.createdAt || nowIso,
    updatedAt: raw.updatedAt || nowIso,
  };
}

export function getSafeOffset(
  doc: EditorView['state']['doc'],
  lineNum?: number,
  colNum?: number,
  index?: number,
): number {
  if (typeof index === 'number' && !Number.isNaN(index)) {
    return Math.max(0, Math.min(index, doc.length));
  }
  if (!lineNum || doc.lines === 0) return 0;
  const safeLineNum = Math.max(1, Math.min(lineNum, doc.lines));
  const line = doc.line(safeLineNum);
  const safeCol = Math.max(0, (colNum || 1) - 1);
  return Math.min(line.from + safeCol, line.to);
}

export function resolveCommentRange(
  doc: EditorView['state']['doc'],
  c: CommentLike,
  yDoc?: Y.Doc | null,
): { from: number; to: number; line: number } | null {
  if (doc.lines === 0) return null;

  if (yDoc && c.anchorStart && c.anchorEnd) {
    const anchored = resolveYjsAnchorRange(doc, yDoc, c.anchorStart, c.anchorEnd);
    if (anchored && anchored.from <= anchored.to) {
      const safeFrom = Math.max(0, Math.min(anchored.from, doc.length));
      const line = doc.lineAt(safeFrom).number;
      if (anchored.from < anchored.to) {
        return { from: anchored.from, to: anchored.to, line };
      }
      const lineObj = doc.line(line);
      return { from: lineObj.from, to: lineObj.to, line };
    }
  }

  let lineNum = c.line;
  if (!lineNum && typeof c.fromIndex === 'number' && doc.length > 0) {
    lineNum = doc.lineAt(Math.max(0, Math.min(c.fromIndex, doc.length))).number;
  }
  if (!lineNum) return null;

  const startLine = Math.max(1, Math.min(lineNum, doc.lines));
  const endLine = Math.max(startLine, Math.min(c.lineEnd || startLine, doc.lines));
  return {
    from: doc.line(startLine).from,
    to: doc.line(endLine).to,
    line: startLine,
  };
}

/**
 * Resolves a suggestion through the verified Anchor Resolution Chain
 * (`YjsRelative` -> `ExactOffset` -> `LineWindowSubstring`), returning an explicit
 * `AnchorResolutionResult` (`resolved` | `already_applied` | `ambiguous` | `orphaned`).
 */
export function resolveSuggestionAnchor(
  doc: EditorView['state']['doc'],
  s: SuggestionLike,
  yDoc?: Y.Doc | null,
): AnchorResolutionResult {
  const fields = normalizeSuggestionAnchorFields(s);
  const relativeRange =
    yDoc && fields.anchorStart && fields.anchorEnd
      ? resolveYjsAnchorRange(doc, yDoc, fields.anchorStart, fields.anchorEnd)
      : null;

  return resolveAnchorSlice({
    doc,
    expectedOriginal: fields.originalText,
    expectedSuggested: fields.suggestedText,
    preferSuggestedFirst: fields.type === 'insert',
    allowZeroWidthInsert: fields.type === 'insert' && fields.originalText.length === 0,
    searchScope: 'window',
    relativeRange,
    rawFromOffset: fields.rawFrom,
    rawToOffset: fields.rawTo,
    fromLine: fields.fromLine,
    fromColumn: fields.fromColumn,
    toLine: fields.toLine,
    toColumn: fields.toColumn,
    windowRadiusLines: 5,
  });
}

/**
 * Projects `resolveSuggestionAnchor` into CodeMirror `{ from, to }` coordinates.
 * When target text was deleted by a collaborator (`orphaned` / `ambiguous`), returns
 * a collapsed zero-width `{ from: safeAnchor, to: safeAnchor }` instead of fabricating
 * `from + fallbackLen` over unrelated LaTeX.
 */
export function resolveSuggestionRange(
  doc: EditorView['state']['doc'],
  s: SuggestionLike,
  yDoc?: Y.Doc | null,
): { from: number; to: number } {
  const result = resolveSuggestionAnchor(doc, s, yDoc);
  if (result.status === 'resolved' || result.status === 'already_applied') {
    return { from: result.slice.from, to: result.slice.to };
  }

  const fields = normalizeSuggestionAnchorFields(s);

  // Legacy unindexed server insert fixtures specifying explicit [fromColumn, toColumn] span
  if (
    fields.type === 'insert' &&
    fields.originalText.length === 0 &&
    fields.rawFrom === undefined &&
    fields.rawTo === undefined &&
    !fields.anchorStart &&
    !fields.anchorEnd &&
    fields.fromLine !== undefined &&
    fields.toLine !== undefined &&
    fields.fromColumn !== undefined &&
    fields.toColumn !== undefined
  ) {
    const lineFrom = getSafeOffset(doc, fields.fromLine, fields.fromColumn);
    const lineTo = getSafeOffset(doc, fields.toLine, fields.toColumn);
    if (lineFrom < lineTo && lineTo - lineFrom === fields.suggestedText.length) {
      return { from: lineFrom, to: lineTo };
    }
  }

  const collapsedAnchor = getSafeOffset(doc, fields.fromLine, fields.fromColumn, fields.rawFrom);
  return { from: collapsedAnchor, to: collapsedAnchor };
}

export const reviewStateField = StateField.define<ReviewExtensionConfig>({
  create() {
    return {
      suggestions: [],
      comments: [],
      viewMode: 'changes',
      reviewMode: false,
      yDoc: null,
    };
  },
  update(value, tr: Transaction) {
    let next = value;
    let suggestionsReplaced = false;

    for (const effect of tr.effects) {
      if (effect.is(setSuggestionsEffect)) {
        next = { ...next, suggestions: effect.value };
        suggestionsReplaced = true;
      } else if (effect.is(setViewModeEffect)) {
        next = { ...next, viewMode: effect.value };
      } else if (effect.is(setReviewModeEffect)) {
        next = { ...next, reviewMode: effect.value };
      } else if (effect.is(setCommentsEffect)) {
        next = { ...next, comments: effect.value };
      } else if (effect.is(setYDocEffect)) {
        next = { ...next, yDoc: effect.value };
      } else if (effect.is(setReviewDataEffect)) {
        if (effect.value.suggestions || effect.value.changes) {
          suggestionsReplaced = true;
        }
        let newSuggestions = next.suggestions;
        if (effect.value.suggestions) {
          newSuggestions = effect.value.suggestions;
        } else if (effect.value.changes) {
          newSuggestions = effect.value.changes.map(normalizeSuggestionRecord);
        }

        let newComments = next.comments;
        if (effect.value.comments) {
          newComments = effect.value.comments.map((raw) =>
            normalizeCommentRecord(raw, tr.state.doc),
          );
        }

        next = {
          ...next,
          suggestions: newSuggestions,
          comments: newComments,
          viewMode: effect.value.viewMode || next.viewMode,
          reviewMode: effect.value.reviewMode !== undefined ? effect.value.reviewMode : next.reviewMode,
          yDoc: effect.value.yDoc !== undefined ? effect.value.yDoc : next.yDoc,
        };
      }
    }

    if (tr.docChanged && !suggestionsReplaced && next.suggestions.length > 0) {
      const docLen = tr.newDoc.length;
      const startLen = tr.startState.doc.length;
      let didRemapAny = false;
      const remapped = next.suggestions.map((s) => {
        if (typeof s.fromIndex !== 'number' || typeof s.toIndex !== 'number') {
          return s;
        }
        const rawFrom = tr.changes.mapPos(Math.max(0, Math.min(s.fromIndex, startLen)), 1);
        const rawTo = tr.changes.mapPos(Math.max(0, Math.min(s.toIndex, startLen)), -1);
        const nextFrom = Math.max(0, Math.min(rawFrom, docLen));
        const nextTo = Math.max(nextFrom, Math.min(rawTo, docLen));
        if (nextFrom === s.fromIndex && nextTo === s.toIndex) {
          return s;
        }
        didRemapAny = true;
        return {
          ...s,
          fromIndex: nextFrom,
          toIndex: nextTo,
        };
      });
      if (didRemapAny) {
        next = { ...next, suggestions: remapped };
      }
    }

    return next;
  },
});
