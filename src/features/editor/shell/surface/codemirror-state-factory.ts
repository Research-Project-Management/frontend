/**
 * codemirror-state-factory.ts
 *
 * Pure EditorState builders, minimal diff-application helpers, O(|Delta|) structural directive
 * checks, B-tree ExternalLineCoordinateResolver adapter, and rAF-coalesced update listeners.
 */

import type React from 'react';
import { EditorState, type ChangeDesc, type ChangeSet, type Extension, type Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { historyField } from '@codemirror/commands';
import { foldedRanges, foldEffect } from '@codemirror/language';
import { ySyncAnnotation } from 'y-codemirror.next';
import type * as Y from 'yjs';

import {
  type CodeMirrorEngineAdapter,
  programmaticSyncAnnotation,
} from '@/features/editor/core/engine/adapters/codemirror.adapter';
import { createCodeMirrorPreset } from './codemirror-preset';
import type {
  YjsCodeMirrorAdapter,
  YjsCollabOptions,
} from '@/features/editor/core/engine/collaboration/yjs-codemirror-adapter';
import { diffProposalField } from '@/features/editor/core/engine/extensions/inline-diff';
import { sessionCoordinator } from '@/features/editor/core/coordinator/session.coordinator';
import { shouldUseRealtimePersistence } from '@/features/editor/core/coordinator/session-persistence.strategy';
import { useWorkspaceStore } from '@/features/editor/core/store/workspace.store';
import { aiCoordinator } from '@/features/editor/subsystems/ai';
import { createReviewExtension } from '@/features/editor/subsystems/review';
import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';
import {
  computeMinimalTextChange,
  type ExternalLineCoordinateResolver,
} from '@/features/editor/core/collaboration/realtime.facade';
import { getIsOnline } from '@/shared/lib/network';
import {
  estimateWarmSnapshotBytes,
  warmEditorStatePool,
  type WarmEditorStateSnapshot,
  type WarmFoldRange,
} from '@/features/editor/domain/workspace/editor-tab-pool.domain';

const STRUCTURAL_DIRECTIVE_LINE_REGEX =
  /\\(?:documentclass|input|include|subfile|import|bibliography|addbibresource)\b/;

export interface BuildEditorStateOptions {
  fileId: string; filePath: string; initialText: string; readOnly: boolean;
  lineNumbers: boolean; wordWrap: boolean; keybinding: 'standard' | 'vim' | 'emacs';
  errorLensEnabled: boolean; spellCheck: boolean; spellCheckLanguage: string;
  projectId?: string; editorTheme: string; fontSize: number; fontFamily?: string;
  lineHeight?: number; editorMode: string; trackChangesViewMode: string; reviewMode: boolean;
  autoCloseBrackets?: boolean; enableMathPreview?: boolean; enableAutocomplete?: boolean;
  enableLinter?: boolean; collabAdapter: YjsCodeMirrorAdapter; yText?: Y.Text | null;
  awareness?: YjsCollabOptions['awareness']; viewUpdateListener: Extension;
  warmSnapshot?: WarmEditorStateSnapshot;
}

/**
 * O(log L) time, O(1) space coordinate resolver backed directly by CodeMirror's B-tree `Text`.
 */
export function createEditorViewCoordinateResolver(
  view: EditorView,
): ExternalLineCoordinateResolver {
  return {
    getLength: () => view.state.doc.length,
    offsetToLineCol: (offset: number) => {
      const doc = view.state.doc;
      if (doc.length === 0) return { line: 1, column: 1 };
      const clamped = Math.max(0, Math.min(doc.length, offset));
      const lineObj = doc.lineAt(clamped);
      return { line: lineObj.number, column: clamped - lineObj.from + 1 };
    },
    lineColToOffset: (line: number, column: number) => {
      const doc = view.state.doc;
      if (doc.length === 0 || doc.lines === 0) return 0;
      const targetLine = Math.max(1, line);
      if (targetLine > doc.lines) return doc.length;
      const lineObj = doc.line(targetLine);
      const maxColOffset = lineObj.to - lineObj.from;
      const colOffset = Math.min(Math.max(0, Math.max(1, column) - 1), maxColOffset);
      return Math.min(doc.length, lineObj.from + colOffset);
    },
  };
}

/**
 * Inspects only touched lines / changed slices in O(|Delta|) to determine:
 * 1. `mayTouchDirectives`: true iff any deleted or inserted line contains `\`
 * 2. `hasStructuralChange`: true iff a touched line matches structural LaTeX directives
 */
export function computeChangeDirectiveFlags(
  changes: ChangeDesc | ChangeSet,
  prevDoc: Text,
  nextDoc: Text,
): { mayTouchDirectives: boolean; hasStructuralChange: boolean } {
  let mayTouchDirectives = false;
  let hasStructuralChange = false;

  const inspectDocLines = (doc: Text, from: number, to: number) => {
    if (doc.lines === 0) return;
    const safeFrom = Math.max(0, Math.min(from, doc.length));
    const safeTo = Math.max(safeFrom, Math.min(to, doc.length));
    const startLine = doc.lineAt(safeFrom).number;
    const endLine = doc.lineAt(safeTo).number;
    const cappedEnd = Math.min(endLine, startLine + 40);
    for (let l = startLine; l <= cappedEnd; l++) {
      const lineText = doc.line(l).text;
      if (lineText.indexOf('\\') !== -1) {
        mayTouchDirectives = true;
        if (!hasStructuralChange && STRUCTURAL_DIRECTIVE_LINE_REGEX.test(lineText)) {
          hasStructuralChange = true;
          return;
        }
      }
    }
    if (endLine > cappedEnd && !hasStructuralChange) {
      const tailSlice = doc.sliceString(doc.line(cappedEnd + 1).from, safeTo);
      if (tailSlice.indexOf('\\') !== -1) {
        mayTouchDirectives = true;
        if (STRUCTURAL_DIRECTIVE_LINE_REGEX.test(tailSlice)) {
          hasStructuralChange = true;
        }
      }
    }
  };

  if ('iterChanges' in changes && typeof changes.iterChanges === 'function') {
    changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
      if (hasStructuralChange) return;
      if (inserted.length > 0 && inserted.sliceString(0).indexOf('\\') !== -1) {
        mayTouchDirectives = true;
      }
      inspectDocLines(prevDoc, fromA, toA);
      if (!hasStructuralChange) inspectDocLines(nextDoc, fromB, toB);
    });
  } else {
    changes.iterChangedRanges((fromA, toA, fromB, toB) => {
      if (hasStructuralChange) return;
      inspectDocLines(prevDoc, fromA, toA);
      if (!hasStructuralChange) inspectDocLines(nextDoc, fromB, toB);
    });
  }

  return { mayTouchDirectives, hasStructuralChange };
}

export function hasStructuralDirectiveChange(
  changes: ChangeDesc,
  prevDoc: Text,
  nextDoc: Text,
): boolean {
  return computeChangeDirectiveFlags(changes, prevDoc, nextDoc).hasStructuralChange;
}

/**
 * Single canonical CRDT seeding helper for empty `Y.Text` instances.
 * Eliminates triple-duplicated `yText.doc.transact(() => yText.insert(0, ...))` blocks.
 */
export function seedEmptyYTextOnce(
  yText: Y.Text,
  content: string,
  origin = 'local-init',
): void {
  if (yText.length > 0 || content.length === 0) return;
  if (yText.doc) {
    yText.doc.transact(() => {
      if (yText.length === 0) yText.insert(0, content);
    }, origin);
  } else {
    yText.insert(0, content);
  }
}

export function resolveInitialEditorDocumentText(
  docFileId: string,
  docValue: string,
  yText?: Y.Text | null,
): string {
  const cachedModel = lruDocumentCache.get(docFileId);
  const cachedContent =
    cachedModel?.content !== undefined && (cachedModel.content.length > 0 || !docValue)
      ? cachedModel.content
      : docValue;
  const effectiveYText = yText ?? null;
  if (effectiveYText) {
    seedEmptyYTextOnce(effectiveYText, cachedContent);
  }
  return effectiveYText ? effectiveYText.toString() : cachedContent;
}

export function buildEditorState(options: BuildEditorStateOptions): EditorState {
  const presetExtensions = createCodeMirrorPreset({
    readOnly: options.readOnly, lineNumbers: options.lineNumbers, lineWrapping: options.wordWrap,
    keybinding: options.keybinding, vimMode: options.keybinding === 'vim',
    autoCloseBrackets: options.autoCloseBrackets ?? true,
    enableMathPreview: options.enableMathPreview ?? true,
    enableAutocomplete: options.enableAutocomplete ?? true,
    enableLinter: options.enableLinter ?? true,
    enableDiagnosticsGutter: true, filePath: options.filePath,
    enableErrorLens: options.errorLensEnabled, enableSpellCheck: options.spellCheck,
    spellCheckLanguage: options.spellCheckLanguage, projectId: options.projectId,
    editorTheme: options.editorTheme, fontSize: options.fontSize,
    fontFamily: options.fontFamily, lineHeight: options.lineHeight,
    enableVisualMode: options.editorMode === 'visual',
  });
  const collabExtension = options.collabAdapter.getExtension({
    yText: options.yText ?? null, awareness: options.awareness,
  });
  const reviewExtension = createReviewExtension({
    pageId: options.fileId,
    initialViewMode:
      options.trackChangesViewMode === 'clean' ||
      options.trackChangesViewMode === 'original' ||
      options.trackChangesViewMode === 'changes'
        ? options.trackChangesViewMode
        : 'changes',
    initialReviewMode: Boolean(options.reviewMode),
  });
  const extensions: Extension[] = [
    ...presetExtensions, collabExtension, reviewExtension, options.viewUpdateListener,
  ];

  if (
    options.warmSnapshot?.stateJson &&
    options.warmSnapshot.content.length === options.initialText.length &&
    options.warmSnapshot.content === options.initialText
  ) {
    const jsonObj =
      typeof options.warmSnapshot.stateJson === 'object' &&
      options.warmSnapshot.stateJson !== null
        ? {
            ...(options.warmSnapshot.stateJson as Record<string, unknown>),
            doc: options.initialText,
          }
        : options.warmSnapshot.stateJson;

    try {
      return EditorState.fromJSON(jsonObj, { extensions }, { history: historyField });
    } catch (_err) {
      // Fallback to fresh EditorState if serialized JSON or history schema is incompatible
    }
  }

  return EditorState.create({ doc: options.initialText, extensions });
}

export function applyDiffToYText(
  liveYText: Y.Text,
  nextContent: string,
  origin: string,
): void {
  const diff = computeMinimalTextChange(liveYText.toString(), nextContent);
  if (!diff) return;
  const applyYjsDiff = () => {
    if (diff.to > diff.from) liveYText.delete(diff.from, diff.to - diff.from);
    if (diff.insert.length > 0) liveYText.insert(diff.from, diff.insert);
  };
  if (liveYText.doc) liveYText.doc.transact(applyYjsDiff, origin);
  else applyYjsDiff();
}

export function applyExternalDiffToView(view: EditorView, nextContent: string): void {
  const diff = computeMinimalTextChange(view.state.doc.toString(), nextContent);
  if (!diff) return;
  const sel = view.state.selection.main;
  const newLen = nextContent.length;
  view.dispatch({
    changes: diff,
    annotations: programmaticSyncAnnotation.of(true),
    selection: { anchor: Math.min(sel.anchor, newLen), head: Math.min(sel.head, newLen) },
  });
}

const boundAwarenessByView = new WeakMap<EditorView, YjsCollabOptions['awareness']>();

export function reconfigureYjsBindingInView(
  view: EditorView,
  boundYTextRef: React.MutableRefObject<Y.Text | null>,
  nextYText: Y.Text | null,
  awareness: YjsCollabOptions['awareness'],
  collabAdapter: YjsCodeMirrorAdapter,
  canSeedEmptyYText = true,
): void {
  const prevAwareness = boundAwarenessByView.get(view);
  if (boundYTextRef.current === nextYText && prevAwareness === awareness) return;
  boundYTextRef.current = nextYText;
  boundAwarenessByView.set(view, awareness);

  if (nextYText) {
    const currentDocText = view.state.doc.toString();
    const yTextContent = nextYText.toString();
    if (canSeedEmptyYText && nextYText.length === 0 && currentDocText.length > 0) {
      seedEmptyYTextOnce(nextYText, currentDocText);
    } else if (nextYText.length > 0 && currentDocText !== yTextContent) {
      applyExternalDiffToView(view, yTextContent);
    }
  }

  view.dispatch({ effects: collabAdapter.reconfigure({ yText: nextYText, awareness }) });
}

export function flushViewState(view: EditorView, targetFileId: string): void {
  if (!targetFileId || sessionCoordinator.isDocDeleted(targetFileId)) return;

  const activeProposal = view.state.field(diffProposalField, false)?.proposal;
  if (activeProposal) aiCoordinator.setPendingDiffForFile(targetFileId, activeProposal);
  else aiCoordinator.clearPendingDiffForFile(targetFileId);

  const latestDoc = view.state.doc.toString();
  const existingModel = lruDocumentCache.getModel(targetFileId);
  if (!existingModel) lruDocumentCache.registerModel(targetFileId, { content: latestDoc });
  else if (existingModel.content !== latestDoc) lruDocumentCache.updateContent(targetFileId, latestDoc, true);

  const mainSel = view.state.selection.main;
  const scrollDOM = view.scrollDOM;
  lruDocumentCache.updateViewState(
    targetFileId,
    { anchor: mainSel.anchor, head: mainSel.head },
    { top: scrollDOM.scrollTop, left: scrollDOM.scrollLeft },
  );

  const foldRanges: WarmFoldRange[] = [];
  const collectFoldedRanges = () => {
    foldedRanges(view.state).between(0, view.state.doc.length, (from, to) => {
      foldRanges.push({ from, to });
    });
  };
  try {
    collectFoldedRanges();
  } catch (_err) {
    // Ignore if folding state field is not active in this editor state
  }

  let dedupedStateJson: Record<string, unknown> | undefined;
  const serializeEditorState = () => {
    const hasHistory = Boolean(view.state.field(historyField, false));
    const rawJson = view.state.toJSON(hasHistory ? { history: historyField } : undefined);
    if (rawJson && typeof rawJson === 'object') {
      const { doc: _omittedDoc, ...rest } = rawJson as Record<string, unknown>;
      dedupedStateJson = rest;
    }
  };
  try {
    serializeEditorState();
  } catch (_err) {
    // Fallback to undefined when EditorState JSON serialization is unsupported
    dedupedStateJson = undefined;
  }

  if (dedupedStateJson) {
    const estimatedBytes = estimateWarmSnapshotBytes({
      fileId: targetFileId, content: latestDoc, stateJson: dedupedStateJson, foldedRanges: foldRanges,
    });
    warmEditorStatePool.put(targetFileId, {
      fileId: targetFileId, content: latestDoc, stateJson: dedupedStateJson,
      foldedRanges: foldRanges, savedAt: Date.now(), estimatedBytes,
    });
  }
}

const pendingRestoreScrollRafByView = new WeakMap<EditorView, number>();

export function cancelPendingScrollRestore(view: EditorView): void {
  const prevRaf = pendingRestoreScrollRafByView.get(view);
  if (prevRaf !== undefined) {
    cancelAnimationFrame(prevRaf);
    pendingRestoreScrollRafByView.delete(view);
  }
}

export function restoreViewState(
  view: EditorView,
  targetFileId: string,
  docLength: number,
): void {
  const warmSnapshot = warmEditorStatePool.peek(targetFileId);
  if (
    warmSnapshot?.foldedRanges &&
    warmSnapshot.foldedRanges.length > 0 &&
    view.state.doc.length === warmSnapshot.content.length &&
    warmSnapshot.content === view.state.doc.toString()
  ) {
    const validFolds = warmSnapshot.foldedRanges
      .filter((r) => r.from >= 0 && r.to <= docLength && r.from < r.to)
      .map((r) => foldEffect.of({ from: r.from, to: r.to }));
    if (validFolds.length > 0) {
      try {
        view.dispatch({ effects: validFolds });
      } catch (_err) {
        // Ignore fold restore errors if folding extension is unavailable
      }
    }
  }

  const cachedModel = lruDocumentCache.get(targetFileId);
  if (cachedModel?.selection) {
    const anchor = Math.min(cachedModel.selection.anchor, docLength);
    const head = Math.min(cachedModel.selection.head, docLength);
    view.dispatch({ selection: { anchor, head } });
  }

  cancelPendingScrollRestore(view);
  if (cachedModel?.scrollViewport) {
    const expectedScroll = cachedModel.scrollViewport;
    const rafId = requestAnimationFrame(() => {
      pendingRestoreScrollRafByView.delete(view);
      if (view.scrollDOM && expectedScroll) {
        view.scrollDOM.scrollTop = expectedScroll.top;
        view.scrollDOM.scrollLeft = expectedScroll.left;
      }
    });
    pendingRestoreScrollRafByView.set(view, rafId);
  }
}

const LARGE_DOC_COALESCE_THRESHOLD_CHARS = 32_768;

export interface PendingContentSyncHandle {
  fileId: string;
  rafId: number;
  hasStructuralChange?: boolean;
  mayTouchDirectives?: boolean;
  flush: () => void;
}

export function createCodeMirrorUpdateListener(refs: {
  adapterRef: React.RefObject<CodeMirrorEngineAdapter | null>;
  currentFileIdRef: React.RefObject<string>;
  yTextRef: React.RefObject<Y.Text | null | undefined>;
  isRealtimeConnectedRef: React.RefObject<boolean>;
  onChangeRef: React.RefObject<((nextValue: string) => void) | undefined>;
  onCursorChangeRef: React.RefObject<((line: number, column: number) => void) | undefined>;
  pendingContentSyncRef: React.MutableRefObject<PendingContentSyncHandle | null>;
}): Extension {
  return EditorView.updateListener.of((update) => {
    let materializedContent: string | undefined;
    const getSharedContent = (): string => {
      if (materializedContent === undefined) {
        materializedContent = update.state.doc.toString();
      }
      return materializedContent;
    };

    // Defer eager contentListeners so `doc.toString()` never runs inside keystrokes on large docs
    refs.adapterRef.current?.handleViewUpdate(update, getSharedContent, {
      deferContentListeners: update.docChanged,
    });

    if (update.docChanged) {
      const activeId = refs.currentFileIdRef.current;
      if (!activeId || sessionCoordinator.isDocDeleted(activeId)) {
        if (refs.adapterRef.current?.hasContentListeners()) {
          refs.adapterRef.current.notifyContentListeners(getSharedContent());
        }
        return;
      }

      const isRemote = update.transactions.some(
        (tr) =>
          Boolean(tr.annotation(ySyncAnnotation)) ||
          Boolean(tr.annotation(programmaticSyncAnnotation)),
      );
      const origin: 'local' | 'remote' = isRemote ? 'remote' : 'local';
      const directiveFlags = computeChangeDirectiveFlags(
        update.changes,
        update.startState.doc,
        update.state.doc,
      );

      if (origin === 'local') {
        useWorkspaceStore.getState().pinTabForFile(activeId);
      }

      const prevPending = refs.pendingContentSyncRef.current;
      const mergedStructural =
        (prevPending?.fileId === activeId && prevPending.hasStructuralChange) ||
        directiveFlags.hasStructuralChange;
      const mergedMayTouchDirectives =
        (prevPending?.fileId === activeId && prevPending.mayTouchDirectives) ||
        directiveFlags.mayTouchDirectives;

      const shouldCoalesceLargeDoc =
        process.env.NODE_ENV !== 'test' &&
        typeof requestAnimationFrame === 'function' &&
        update.state.doc.length > LARGE_DOC_COALESCE_THRESHOLD_CHARS;

      const commitContentNotification = (
        targetFileId: string,
        targetDoc: typeof update.state.doc,
        structural: boolean,
        mayTouchDirectives: boolean,
      ) => {
        if (!targetFileId || sessionCoordinator.isDocDeleted(targetFileId)) return;
        const nextContent =
          materializedContent !== undefined && targetDoc === update.state.doc
            ? materializedContent
            : targetDoc.toString();
        refs.adapterRef.current?.notifyContentListeners(nextContent);
        sessionCoordinator.notifyContentChange(
          targetFileId,
          nextContent,
          {
            isRealtimeActive: shouldUseRealtimePersistence({
              hasYText: Boolean(refs.yTextRef.current),
              isOnline: getIsOnline(),
              isProviderConnected: refs.isRealtimeConnectedRef.current,
            }),
            hasStructuralChange: structural,
            mayTouchDirectives,
            origin,
          },
          { mayTouchDirectives },
        );
        refs.onChangeRef.current?.(nextContent);
      };

      if (prevPending) {
        cancelAnimationFrame(prevPending.rafId);
        refs.pendingContentSyncRef.current = null;
      }

      if (shouldCoalesceLargeDoc) {
        const latestDoc = update.state.doc;
        const flush = () => {
          refs.pendingContentSyncRef.current = null;
          commitContentNotification(
            activeId,
            latestDoc,
            mergedStructural,
            mergedMayTouchDirectives,
          );
        };
        const rafId = requestAnimationFrame(flush);
        refs.pendingContentSyncRef.current = {
          fileId: activeId,
          rafId,
          hasStructuralChange: mergedStructural,
          mayTouchDirectives: mergedMayTouchDirectives,
          flush,
        };
      } else {
        commitContentNotification(
          activeId,
          update.state.doc,
          mergedStructural,
          mergedMayTouchDirectives,
        );
      }
    }

    if (update.selectionSet || update.geometryChanged) {
      const activeId = refs.currentFileIdRef.current;
      if (!activeId || sessionCoordinator.isDocDeleted(activeId)) return;
      const mainSel = update.state.selection.main;
      const doc = update.state.doc;
      const view = update.view;
      // Defer scrollDOM layout reads and cursor notifications to rAF to avoid
      // forced synchronous layout/reflow inside EditorView.updateListener.
      const schedule =
        typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame
          : (cb: () => void) => cb();
      schedule(() => {
        if (refs.currentFileIdRef.current !== activeId || sessionCoordinator.isDocDeleted(activeId)) {
          return;
        }
        const scrollDOM = view.scrollDOM;
        lruDocumentCache.updateViewState(
          activeId,
          { anchor: mainSel.anchor, head: mainSel.head },
          { top: scrollDOM.scrollTop, left: scrollDOM.scrollLeft },
        );
        if (refs.onCursorChangeRef.current) {
          const line = doc.lineAt(Math.min(mainSel.head, doc.length));
          refs.onCursorChangeRef.current(line.number, mainSel.head - line.from + 1);
        }
      });
    }
  });
}
