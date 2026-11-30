/**
 * latex-extension-utils.ts
 *
 * Shared pure CodeMirror 6 primitives across LaTeX syntax, folding, autocomplete,
 * and Visual Mode extensions (comment stripping, sorted DecorationSet assembly,
 * viewport-reactive ViewPlugin wrapper, long-line guards, and incremental ChangeSet safety).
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
import { isEscapedAt, stripLineComment } from '@/features/editor/domain/latex/latex-scanner';

/** Maximum line length scanned by Visual Mode inline/environment/heading/folding passes. */
export const MAX_VISUAL_SCAN_LINE_CHARS = 10_000;

/** Maximum line length scanned by Visual Math regex passes outside explicit math environments. */
export const MAX_MATH_SCAN_LINE_CHARS = 20_000;

const BEGIN_DOCUMENT_RE = /^[^%]*\\begin\{document\}/;

/**
 * Finds the `\begin{document}` line within the first 400 lines of a LaTeX buffer.
 */
export function findBeginDocumentLine(doc: Text): Line | null {
  const maxScanLine = Math.min(doc.lines, 400);
  for (let l = 1; l <= maxScanLine; l++) {
    const line = doc.line(l);
    if (line.length <= MAX_VISUAL_SCAN_LINE_CHARS && BEGIN_DOCUMENT_RE.test(line.text)) {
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
  return stripLineComment(line);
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

const COMMAND_TOKEN_CHAR_RE = /[a-zA-Z*\\{}[\]]/;

function extractTouchingCommandToken(doc: Text, fromB: number, toB: number): string | null {
  const docLen = doc.length;
  const probeStart = Math.max(0, fromB - 32);
  const probeEnd = Math.min(docLen, toB + 32);
  const windowText = doc.sliceString(probeStart, probeEnd);
  const relFrom = fromB - probeStart;
  const relTo = toB - probeStart;

  let left = relFrom;
  while (left > 0 && COMMAND_TOKEN_CHAR_RE.test(windowText[left - 1]!)) {
    left--;
  }
  let right = relTo;
  while (right < windowText.length && COMMAND_TOKEN_CHAR_RE.test(windowText[right]!)) {
    right++;
  }
  if (right <= left) return null;
  const token = windowText.slice(left, right);
  return token.includes('\\') ? token : null;
}

/**
 * Returns `true` when every changed range in `tr` is localized, does not overlap
 * any existing tracked span, and neither deletes nor introduces `triggerPattern`
 * within the deleted slice or inserted slice ±1 surrounding char (plus any contiguous
 * `\command{...}` token directly edited at the cursor).
 */
export function isSafeIncrementalDocTransaction(
  tr: Transaction,
  triggerPattern: RegExp,
  overlapsExistingSpan: (fromA: number, toA: number) => boolean,
  maxSpanChars = 2000,
  maxSpanLines = 20,
): boolean {
  let safe = true;
  const oldDocLen = tr.startState.doc.length;
  const newDocLen = tr.state.doc.length;

  tr.changes.iterChanges((fromA, toA, fromB, toB) => {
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
      const delStart = Math.max(0, fromA - 1);
      const delEnd = Math.min(oldDocLen, toA + 1);
      const deletedWindow = tr.startState.doc.sliceString(delStart, delEnd);
      if (triggerPattern.test(deletedWindow)) {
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
    const insStart = Math.max(0, fromB - 1);
    const insEnd = Math.min(newDocLen, toB + 1);
    const insertedWindow = tr.state.doc.sliceString(insStart, insEnd);
    if (triggerPattern.test(insertedWindow)) {
      safe = false;
      return;
    }
    if (
      insertedWindow.includes('{') ||
      insertedWindow.includes('}') ||
      insertedWindow.includes('[') ||
      insertedWindow.includes(']') ||
      insertedWindow.includes('\\')
    ) {
      const cmdToken = extractTouchingCommandToken(tr.state.doc, fromB, toB);
      if (cmdToken && triggerPattern.test(cmdToken)) {
        safe = false;
      }
    }
  });

  return safe;
}

const EXPLICIT_MATH_ENV_OPEN_RE = /\\begin\{(?:equation|align|gather|multline)\*?\}/;
const EXPLICIT_MATH_ENV_CLOSE_RE = /\\end\{(?:equation|align|gather|multline)\*?\}/;

/**
 * Replaces unescaped `% ...` LaTeX line comments with equal-length spaces using
 * chunked array slices so offsets remain 1:1 with zero O(N^2) string concatenation.
 */
export function maskLatexCommentsPreservingOffsets(text: string): string {
  let pctIdx = text.indexOf('%');
  if (pctIdx === -1) return text;

  const chunks: string[] = [];
  let cursor = 0;
  const len = text.length;

  while (pctIdx !== -1 && pctIdx < len) {
    if (!isEscapedAt(text, pctIdx)) {
      if (pctIdx > cursor) chunks.push(text.slice(cursor, pctIdx));
      const lineEnd = text.indexOf('\n', pctIdx);
      const end = lineEnd === -1 ? len : lineEnd;
      chunks.push(' '.repeat(end - pctIdx));
      cursor = end;
      pctIdx = text.indexOf('%', cursor);
    } else {
      pctIdx = text.indexOf('%', pctIdx + 1);
    }
  }

  if (chunks.length === 0) return text;
  if (cursor < len) chunks.push(text.slice(cursor));
  return chunks.join('');
}

/**
 * Masks pathological single lines `> MAX_MATH_SCAN_LINE_CHARS` (20,000 chars) with spaces
 * unless inside or opening an explicit math environment (`equation`, `align`, `gather`, `multline`).
 */
export function maskPathologicalLongLinesForMath(text: string): string {
  if (text.length <= MAX_MATH_SCAN_LINE_CHARS) return text;

  let chunks: string[] | null = null;
  let flushedUntil = 0;
  let lineStart = 0;
  let inExplicitMathEnv = false;
  const len = text.length;

  while (lineStart < len) {
    const nlIdx = text.indexOf('\n', lineStart);
    const lineEnd = nlIdx === -1 ? len : nlIdx;
    const lineLen = lineEnd - lineStart;

    if (lineLen > MAX_MATH_SCAN_LINE_CHARS && !inExplicitMathEnv) {
      const lineSlice = text.slice(lineStart, lineEnd);
      if (!EXPLICIT_MATH_ENV_OPEN_RE.test(lineSlice)) {
        if (!chunks) chunks = [];
        if (lineStart > flushedUntil) chunks.push(text.slice(flushedUntil, lineStart));
        chunks.push(' '.repeat(lineLen));
        flushedUntil = lineEnd;
      } else if (!EXPLICIT_MATH_ENV_CLOSE_RE.test(lineSlice)) {
        inExplicitMathEnv = true;
      }
    } else if (inExplicitMathEnv || text.indexOf('\\', lineStart) !== -1) {
      const probeEnd = Math.min(lineEnd, lineStart + MAX_MATH_SCAN_LINE_CHARS);
      const probe = text.slice(lineStart, probeEnd);
      if (!inExplicitMathEnv && EXPLICIT_MATH_ENV_OPEN_RE.test(probe) && !EXPLICIT_MATH_ENV_CLOSE_RE.test(probe)) {
        inExplicitMathEnv = true;
      } else if (inExplicitMathEnv && EXPLICIT_MATH_ENV_CLOSE_RE.test(probe)) {
        inExplicitMathEnv = false;
      }
    }

    if (nlIdx === -1) break;
    lineStart = nlIdx + 1;
  }

  if (!chunks) return text;
  if (flushedUntil < len) chunks.push(text.slice(flushedUntil));
  return chunks.join('');
}
