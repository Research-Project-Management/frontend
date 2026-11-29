/**
 * latex-extension-utils.ts
 *
 * Shared pure CodeMirror 6 primitives across LaTeX syntax, folding, autocomplete,
 * and Visual Mode extensions (comment stripping, sorted DecorationSet assembly,
 * viewport-reactive ViewPlugin wrapper, and incremental ChangeSet safety guards).
 */

import {
  RangeSetBuilder,
  type Line,
  type Text,
  type Transaction,
} from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';

const BEGIN_DOCUMENT_RE = /^[^%]*\\begin\{document\}/;

/**
 * Finds the `\begin{document}` line within the first 400 lines of a LaTeX buffer.
 */
export function findBeginDocumentLine(doc: Text): Line | null {
  const maxScanLine = Math.min(doc.lines, 400);
  for (let l = 1; l <= maxScanLine; l++) {
    const line = doc.line(l);
    if (BEGIN_DOCUMENT_RE.test(line.text)) {
      return line;
    }
  }
  return null;
}

export interface PendingDecorationEntry {
  readonly from: number;
  readonly to: number;
  readonly deco: Decoration;
}

/**
 * Strips an unescaped `%` LaTeX line comment while preserving `\%` and `\\\%` parity.
 */
export function stripUnescapedLatexComment(line: string): string {
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '%') {
      let backslashes = 0;
      for (let j = i - 1; j >= 0 && line[j] === '\\'; j--) backslashes++;
      if (backslashes % 2 === 0) return line.slice(0, i);
    }
  }
  return line;
}

/**
 * Sorts pending CodeMirror decorations in canonical RangeSetBuilder order
 * (`from` asc -> `startSide` asc -> `to` desc so outer spans wrap inner spans)
 * and builds a `DecorationSet`.
 */
export function buildSortedDecorationSet(
  pending: PendingDecorationEntry[],
): DecorationSet {
  if (pending.length === 0) return Decoration.none;
  pending.sort((a, b) => {
    if (a.from !== b.from) return a.from - b.from;
    if (a.deco.startSide !== b.deco.startSide) {
      return a.deco.startSide - b.deco.startSide;
    }
    if (a.to !== b.to) return b.to - a.to;
    return 0;
  });

  const builder = new RangeSetBuilder<Decoration>();
  for (const item of pending) {
    builder.add(item.from, item.to, item.deco);
  }
  return builder.finish();
}

/**
 * Creates a standard viewport-reactive CodeMirror 6 `ViewPlugin` that recomputes
 * decorations whenever `docChanged`, `viewportChanged`, or `selectionSet` fires.
 */
export function createViewportDecorationPlugin(
  computeDecorations: (view: EditorView) => DecorationSet,
  onDestroy?: () => void,
) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = computeDecorations(view);
      }

      update(update: ViewUpdate): void {
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.selectionSet
        ) {
          this.decorations = computeDecorations(update.view);
        }
      }

      destroy(): void {
        onDestroy?.();
      }
    },
    {
      decorations: (v) => v.decorations,
    },
  );
}

/**
 * Returns `true` when every changed range in `tr` is localized, does not overlap
 * any existing tracked span, and neither deletes nor introduces `triggerPattern`.
 */
export function isSafeIncrementalDocTransaction(
  tr: Transaction,
  triggerPattern: RegExp,
  overlapsExistingSpan: (fromA: number, toA: number) => boolean,
  maxSpanChars = 2000,
  maxSpanLines = 20,
): boolean {
  let safe = true;
  tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    if (!safe) return;
    if (toA - fromA > maxSpanChars || toB - fromB > maxSpanChars) {
      safe = false;
      return;
    }
    if (overlapsExistingSpan(fromA, toA)) {
      safe = false;
      return;
    }
    if (toA > fromA) {
      const deleted = tr.startState.doc.sliceString(fromA, toA);
      if (triggerPattern.test(deleted)) {
        safe = false;
        return;
      }
    }
    const startLine = tr.state.doc.lineAt(fromB).number;
    const endLine = tr.state.doc.lineAt(toB).number;
    if (endLine - startLine > maxSpanLines) {
      safe = false;
      return;
    }
    for (let l = startLine; l <= endLine; l++) {
      if (triggerPattern.test(tr.state.doc.line(l).text)) {
        safe = false;
        return;
      }
    }
  });
  return safe;
}
