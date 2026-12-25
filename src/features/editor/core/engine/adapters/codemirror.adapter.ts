/**
 * codemirror.adapter.ts
 *
 * Concrete Adapter: Implements IEditorEngine for the unified CodeMirror 6 Editor.
 * Translates IEditorEngine commands into CodeMirror 6 State Transactions, enforces
 * read-only guards on mutating operations, and exposes GoF Virtual Proxy / Lazy Accessor
 * `onDocumentDidMutate` so debounced consumers avoid per-keystroke `doc.toString()`.
 */

import { EditorView } from '@codemirror/view';
import { Annotation, EditorSelection, StateEffect } from '@codemirror/state';
import { undo, redo, selectAll, indentMore, indentLess, toggleComment } from '@codemirror/commands';
import {
  openSearchPanel,
  closeSearchPanel,
  searchPanelOpen,
  SearchQuery,
  setSearchQuery,
  findNext,
  findPrevious,
  replaceNext,
  replaceAll,
} from '@codemirror/search';
import type {
  IEditorEngine,
  EditorSelectionRange,
  LatexFormatType,
  DiffProposal,
} from '@/features/editor/domain/types/ports/editor-engine.port';
import {
  proposeDiffEffect,
  clearDiffEffect,
  executeAcceptDiff,
  executeRejectDiff,
} from '@/features/editor/core/engine/extensions/inline-diff';
import { computeMinimalTextChange } from '@/features/editor/sdk/realtime';
import { applyCodeMirrorLatexFormat } from './codemirror-latex-formatter';

export { computeMinimalTextChange };

export const programmaticSyncAnnotation = Annotation.define<boolean>();

export const highlightLineEffect = StateEffect.define<{ line: number; type: 'synctex' | 'error' }>();
export const clearHighlightEffect = StateEffect.define<void>();

/**
 * GoF Virtual Proxy / Lazy Accessor seam for consumers (e.g. debounced Outline)
 * that only need to materialize full document text after idle rather than on every keystroke.
 */
export interface LazyDocumentMutationSubscribable {
  onDocumentDidMutate(handler: (getText: () => string) => void): () => void;
}

export function supportsLazyDocumentMutation(
  engine: IEditorEngine,
): engine is IEditorEngine & LazyDocumentMutationSubscribable {
  return 'onDocumentDidMutate' in engine && typeof engine.onDocumentDidMutate === 'function';
}

export class CodeMirrorEngineAdapter implements IEditorEngine, LazyDocumentMutationSubscribable {
  private view: EditorView;
  private highlightTimeout: ReturnType<typeof setTimeout> | null = null;
  private contentListeners = new Set<(content: string) => void>();
  private mutationListeners = new Set<(getText: () => string) => void>();
  private cursorListeners = new Set<(line: number, col: number) => void>();
  private cursorRafId: number | null = null;
  private pendingCursorDocChange = false;
  private lastCursorLine = -1;
  private lastCursorCol = -1;

  constructor(view: EditorView) {
    this.view = view;
  }

  public setView(view: EditorView): void {
    this.view = view;
  }

  public hasContentListeners(): boolean {
    return this.contentListeners.size > 0;
  }

  public notifyContentListeners(content: string): void {
    if (this.contentListeners.size === 0) return;
    for (const listener of this.contentListeners) {
      listener(content);
    }
  }

  public handleViewUpdate(
    update: { docChanged: boolean; selectionSet: boolean },
    getContentSnapshot?: () => string,
    options?: { deferContentListeners?: boolean },
  ): void {
    if (update.docChanged) {
      if (this.mutationListeners.size > 0) {
        const lazyReader = () => this.getContent();
        for (const listener of this.mutationListeners) {
          listener(lazyReader);
        }
      }
      if (!options?.deferContentListeners && this.contentListeners.size > 0) {
        const content = getContentSnapshot ? getContentSnapshot() : this.getContent();
        this.notifyContentListeners(content);
      }
    }

    if ((update.selectionSet || update.docChanged) && this.cursorListeners.size > 0) {
      if (update.docChanged) {
        this.pendingCursorDocChange = true;
      }
      if (this.cursorRafId === null) {
        this.cursorRafId = requestAnimationFrame(() => {
          this.cursorRafId = null;
          const hadDocChange = this.pendingCursorDocChange;
          this.pendingCursorDocChange = false;
          const pos = this.getCursorPosition();
          if (
            pos &&
            (hadDocChange || pos.line !== this.lastCursorLine || pos.column !== this.lastCursorCol)
          ) {
            this.lastCursorLine = pos.line;
            this.lastCursorCol = pos.column;
            for (const listener of this.cursorListeners) {
              listener(pos.line, pos.column);
            }
          }
        });
      }
    }
  }

  getContent(): string {
    return this.view.state.doc.toString();
  }

  setContent(content: string): void {
    const diff = computeMinimalTextChange(this.getContent(), content);
    if (!diff) return;
    const sel = this.view.state.selection.main;
    const newLen = content.length;
    this.view.dispatch({
      changes: diff,
      annotations: programmaticSyncAnnotation.of(true),
      selection: {
        anchor: Math.min(sel.anchor, newLen),
        head: Math.min(sel.head, newLen),
      },
    });
  }

  getSelection(): EditorSelectionRange | null {
    const { from, to } = this.view.state.selection.main;
    const fromLine = this.view.state.doc.lineAt(from);
    const toLine = this.view.state.doc.lineAt(to);

    return {
      startLine: fromLine.number,
      startColumn: from - fromLine.from + 1,
      endLine: toLine.number,
      endColumn: to - toLine.from + 1,
    };
  }

  getSelectedText(): string {
    const { from, to } = this.view.state.selection.main;
    return this.view.state.sliceDoc(from, to);
  }

  isReadOnly(): boolean {
    return this.view.state?.readOnly ?? false;
  }

  insertText(text: string): void {
    if (this.isReadOnly()) return;
    this.view.dispatch(this.view.state.replaceSelection(text));
  }

  replaceRange(text: string, from: number, to: number): void {
    if (this.isReadOnly()) return;
    this.view.dispatch({
      changes: { from, to, insert: text },
      selection: EditorSelection.cursor(from + text.length),
    });
    this.view.focus();
  }

  applyBatchChanges(changes: Array<{ from: number; to: number; insert: string }>): void {
    if (this.isReadOnly() || changes.length === 0) return;
    this.view.dispatch({
      changes: changes.map((c) => ({ from: c.from, to: c.to, insert: c.insert })),
      effects: [clearDiffEffect.of()],
      userEvent: 'ai.accept-all-diffs',
    });
    this.view.focus();
  }

  getSelectionOffsets(): { from: number; to: number } | null {
    if (!this.view.state) return null;
    const { from, to } = this.view.state.selection.main;
    return { from, to };
  }

  proposeDiff(proposal: DiffProposal): void {
    if (this.isReadOnly()) return;
    this.view.dispatch({ effects: [proposeDiffEffect.of(proposal)] });
    const safePos = Math.max(0, Math.min(proposal.from, this.view.state.doc.length));
    this.view.dispatch({ selection: EditorSelection.cursor(safePos), scrollIntoView: true });
  }

  clearDiff(): void {
    this.view.dispatch({ effects: [clearDiffEffect.of()] });
  }

  acceptDiff(diffId?: string): void {
    if (this.isReadOnly()) return;
    executeAcceptDiff(this.view, diffId);
  }

  rejectDiff(diffId?: string): void {
    executeRejectDiff(this.view, diffId);
  }

  wrapSelection(prefix: string, suffix: string, placeholder = ''): void {
    if (this.isReadOnly()) return;
    const { from, to } = this.view.state.selection.main;
    const selected = this.view.state.sliceDoc(from, to) || placeholder;
    const replacement = `${prefix}${selected}${suffix}`;

    this.view.dispatch({
      changes: { from, to, insert: replacement },
      selection: EditorSelection.cursor(from + prefix.length + selected.length),
    });
  }

  format(type: LatexFormatType): void {
    if (this.isReadOnly()) return;
    applyCodeMirrorLatexFormat(this.view, type, (prefix, suffix, placeholder) => {
      this.wrapSelection(prefix, suffix, placeholder);
    });
  }

  jumpToLine(line: number, highlight?: 'error' | 'synctex', column?: number, length?: number): void {
    const totalLines = this.view.state.doc.lines;
    const targetLineNum = Math.max(1, Math.min(line, totalLines));
    const lineObj = this.view.state.doc.line(targetLineNum);

    let fromPos =
      column !== undefined ? Math.min(lineObj.to, lineObj.from + Math.max(0, column)) : lineObj.from;
    let toPos =
      length !== undefined ? Math.min(lineObj.to, fromPos + Math.max(0, length)) : fromPos;

    if (highlight === 'synctex' && length === undefined) {
      const localOffset = fromPos - lineObj.from;
      const slice = lineObj.text.slice(localOffset);
      const leadingWs = slice.match(/^\s*/)?.[0].length ?? 0;
      fromPos = lineObj.from + localOffset + leadingWs;
      toPos = fromPos;
    }

    const effects: StateEffect<unknown>[] = [EditorView.scrollIntoView(fromPos, { y: 'center' })];

    if (highlight === 'error' || highlight === 'synctex') {
      effects.push(highlightLineEffect.of({ line: targetLineNum, type: highlight }));
      if (this.highlightTimeout) {
        clearTimeout(this.highlightTimeout);
        this.highlightTimeout = null;
      }
      this.highlightTimeout = setTimeout(() => {
        this.highlightTimeout = null;
        try {
          if (this.view?.dom?.parentNode) this.view.dispatch({ effects: [clearHighlightEffect.of()] });
        } catch (_err) {
          // Ignore dispatch on a view destroyed during the highlight timeout window
        }
      }, 2200);
    }

    this.view.dispatch({ selection: EditorSelection.single(fromPos, toPos), effects });
    this.view.focus();

    // Converge scroll position across up to 3 frames as CodeMirror measures
    // wrapped/virtualized line heights in newly revealed viewports.
    if (typeof requestAnimationFrame === 'function') {
      const targetPos = fromPos;
      let attempts = 0;
      const maxAttempts = 3;
      const recenter = () => {
        attempts += 1;
          if (!this.view?.dom?.parentNode) return;
          const clampedPos = Math.min(targetPos, this.view.state.doc.length);
          const scrollRect = this.view.scrollDOM.getBoundingClientRect();
          const coords = this.view.coordsAtPos(clampedPos);
          const targetCenter = scrollRect.top + scrollRect.height / 2;
          const isCentered =
            coords !== null && Math.abs((coords.top + coords.bottom) / 2 - targetCenter) <= 48;

          if (!isCentered) {
            try {
              this.view.dispatch({
                effects: [EditorView.scrollIntoView(clampedPos, { y: 'center' })],
              });
            } catch (_err) {
              // Ignore dispatch if view was destroyed before the animation frame fired
            }
            if (attempts < maxAttempts) {
              requestAnimationFrame(recenter);
            }
          }
      };
      requestAnimationFrame(recenter);
    }
  }

  scrollToLine(line: number, smooth: boolean = true): void {
    const totalLines = this.view.state.doc.lines;
    const targetLineNum = Math.max(1, Math.min(line, totalLines));
    const lineObj = this.view.state.doc.line(targetLineNum);
    const block = this.view.lineBlockAt(lineObj.from);
    if (this.view.scrollDOM) {
      this.view.scrollDOM.scrollTo({
        top: Math.max(0, block.top - 30),
        behavior: smooth ? 'smooth' : 'auto',
      });
    }
  }

  getVisibleLine(): number {
    if (!this.view.scrollDOM) return 1;
    const block = this.view.lineBlockAtHeight(this.view.scrollDOM.scrollTop + 40);
    return this.view.state.doc.lineAt(block.from).number;
  }

  getScrollContainer(): HTMLElement | null { return this.view.scrollDOM || null; }
  getLineCount(): number { return this.view.state?.doc.lines ?? 0; }

  getLineText(line: number): string {
    if (!this.view.state) return '';
    const totalLines = this.view.state.doc.lines;
    if (totalLines === 0) return '';
    const targetLine = Math.max(1, Math.min(line, totalLines));
    return this.view.state.doc.line(targetLine).text;
  }

  undo(): void {
    if (this.isReadOnly()) return;
    undo(this.view);
  }

  redo(): void {
    if (this.isReadOnly()) return;
    redo(this.view);
  }

  focus(): void { this.view.focus(); }

  getCursorPosition(): { line: number; column: number } | null {
    if (!this.view.state) return null;
    const head = this.view.state.selection.main.head;
    const line = this.view.state.doc.lineAt(head);
    return { line: line.number, column: head - line.from + 1 };
  }

  getView(): EditorView { return this.view; }
  selectAll(): void { selectAll(this.view); }

  openFind(): void {
    if (searchPanelOpen(this.view.state)) closeSearchPanel(this.view);
    else openSearchPanel(this.view);
  }

  setSearchQuery(spec: {
    search: string;
    replace?: string;
    caseSensitive?: boolean;
    regexp?: boolean;
    wholeWord?: boolean;
  }): void {
    if (!this.view.state) return;
    const query = new SearchQuery({
      search: spec.search,
      replace: spec.replace || '',
      caseSensitive: Boolean(spec.caseSensitive),
      regexp: Boolean(spec.regexp),
      wholeWord: Boolean(spec.wholeWord),
    });
    this.view.dispatch({ effects: setSearchQuery.of(query) });
  }

  findNext(): boolean { return findNext(this.view); }
  findPrevious(): boolean { return findPrevious(this.view); }
  replaceNext(): boolean { return this.isReadOnly() ? false : replaceNext(this.view); }
  replaceAll(): boolean { return this.isReadOnly() ? false : replaceAll(this.view); }

  clearSearch(): void {
    if (!this.view.state) return;
    this.view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: '' })) });
  }

  getSearchMatchesCount(spec: {
    search: string;
    caseSensitive?: boolean;
    regexp?: boolean;
    wholeWord?: boolean;
  }): { current: number; total: number } {
    if (!spec.search || !this.view.state) return { current: 0, total: 0 };
    try {
      const query = new SearchQuery({
        search: spec.search,
        caseSensitive: Boolean(spec.caseSensitive),
        regexp: Boolean(spec.regexp),
        wholeWord: Boolean(spec.wholeWord),
      });
      if (!query.valid) return { current: 0, total: 0 };

      let total = 0;
      let current = 0;
      const cursor = query.getCursor(this.view.state.doc);
      const selFrom = this.view.state.selection.main.from;

      let item = cursor.next();
      while (!item.done) {
        total++;
        if (item.value.from <= selFrom) current = total;
        item = cursor.next();
      }
      return { current: current || (total > 0 ? 1 : 0), total };
    } catch (_err) {
      return { current: 0, total: 0 };
    }
  }

  indent(): void { if (!this.isReadOnly()) indentMore(this.view); }
  outdent(): void { if (!this.isReadOnly()) indentLess(this.view); }

  toggleComment(): void {
    if (!this.view.state || this.isReadOnly()) return;
    toggleComment(this.view);
    this.view.focus();
  }

  onContentChange(handler: (content: string) => void): () => void {
    this.contentListeners.add(handler);
    return () => { this.contentListeners.delete(handler); };
  }

  onDocumentDidMutate(handler: (getText: () => string) => void): () => void {
    this.mutationListeners.add(handler);
    return () => { this.mutationListeners.delete(handler); };
  }

  onCursorChange(handler: (line: number, col: number) => void): () => void {
    this.cursorListeners.add(handler);
    return () => { this.cursorListeners.delete(handler); };
  }

  onDestroy(): void {
    if (this.cursorRafId !== null) {
      cancelAnimationFrame(this.cursorRafId);
      this.cursorRafId = null;
    }
    if (this.highlightTimeout !== null) {
      clearTimeout(this.highlightTimeout);
      this.highlightTimeout = null;
    }
    this.contentListeners.clear();
    this.mutationListeners.clear();
    this.cursorListeners.clear();
  }
}
