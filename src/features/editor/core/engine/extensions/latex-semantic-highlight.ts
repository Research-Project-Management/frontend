/**
 * latex-semantic-highlight.ts
 *
 * Viewport-scoped semantic syntax decorations for LaTeX (Overleaf parity).
 * Supplements `@codemirror/legacy-modes/mode/stex` by distinguishing:
 *  - Environment names: `\begin{env}`, `\end{env}` -> `.cm-latex-env-name`
 *  - Reference/citation/label keys: `\cite{...}`, `\label{...}`, `\ref{...}` -> `.cm-latex-ref-key`
 *  - Inline math delimiters (`$`, `$$`) -> `.cm-latex-math-delim`
 *  - Inline math body (`$L$`, `$\lambda$`) -> `.cm-latex-math-body`
 *
 * Scans only `view.visibleRanges` to keep typing latency O(viewport).
 */

import { type Extension, RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';

const envNameMark = Decoration.mark({ class: 'cm-latex-env-name' });
const refKeyMark = Decoration.mark({ class: 'cm-latex-ref-key' });
const mathDelimMark = Decoration.mark({ class: 'cm-latex-math-delim' });
const mathBodyMark = Decoration.mark({ class: 'cm-latex-math-body' });

interface TokenSpan {
  from: number;
  to: number;
  mark: Decoration;
}

const ENV_COMMAND_RE = /\\(?:begin|end)\{([^{}\r\n]+)\}/g;
const REF_COMMAND_RE =
  /\\(?:cite[a-z*]*|autocite[a-z*]*|textcite[a-z*]*|parencite[a-z*]*|footcite[a-z*]*|nocite|label|ref|eqref|pageref|autoref|nameref|cref|Cref|vref)(?:\[[^\]]*\])*\{([^{}\r\n]+)\}/g;

/**
 * Finds the index of the first unescaped `%` comment marker on a line, or `-1`.
 */
function findCommentStart(lineText: string): number {
  for (let i = 0; i < lineText.length; i++) {
    if (lineText[i] === '%') {
      let backslashes = 0;
      for (let j = i - 1; j >= 0 && lineText[j] === '\\'; j--) {
        backslashes++;
      }
      if (backslashes % 2 === 0) {
        return i;
      }
    }
  }
  return -1;
}

function isEscaped(text: string, index: number): boolean {
  let backslashes = 0;
  for (let j = index - 1; j >= 0 && text[j] === '\\'; j--) {
    backslashes++;
  }
  return backslashes % 2 === 1;
}

function collectLineSpans(lineText: string, lineFrom: number, out: TokenSpan[]): void {
  const commentIdx = findCommentStart(lineText);
  const codeText = commentIdx === -1 ? lineText : lineText.slice(0, commentIdx);
  if (!codeText) return;

  // 1. \begin{env} and \end{env}
  ENV_COMMAND_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ENV_COMMAND_RE.exec(codeText)) !== null) {
    const arg = match[1];
    if (!arg) continue;
    const argStart = match.index + match[0].length - arg.length - 1;
    out.push({
      from: lineFrom + argStart,
      to: lineFrom + argStart + arg.length,
      mark: envNameMark,
    });
  }

  // 2. \cite{...}, \label{...}, \ref{...}, etc.
  REF_COMMAND_RE.lastIndex = 0;
  while ((match = REF_COMMAND_RE.exec(codeText)) !== null) {
    const arg = match[1];
    if (!arg) continue;
    const argStart = match.index + match[0].length - arg.length - 1;
    out.push({
      from: lineFrom + argStart,
      to: lineFrom + argStart + arg.length,
      mark: refKeyMark,
    });
  }

  // 3. Inline math `$ ... $` and display math `$$ ... $$` on the same line
  let i = 0;
  while (i < codeText.length) {
    if (codeText[i] === '$' && !isEscaped(codeText, i)) {
      const isDouble = codeText[i + 1] === '$';
      const delimLen = isDouble ? 2 : 1;
      const openFrom = i;
      const openTo = i + delimLen;

      // Find matching closing delimiter on the same line
      let closeFrom = -1;
      for (let j = openTo; j < codeText.length; j++) {
        if (codeText[j] === '$' && !isEscaped(codeText, j)) {
          if (isDouble) {
            if (codeText[j + 1] === '$') {
              closeFrom = j;
              break;
            }
          } else {
            closeFrom = j;
            break;
          }
        }
      }

      if (closeFrom !== -1) {
        out.push({ from: lineFrom + openFrom, to: lineFrom + openTo, mark: mathDelimMark });
        if (closeFrom > openTo) {
          out.push({ from: lineFrom + openTo, to: lineFrom + closeFrom, mark: mathBodyMark });
        }
        out.push({
          from: lineFrom + closeFrom,
          to: lineFrom + closeFrom + delimLen,
          mark: mathDelimMark,
        });
        i = closeFrom + delimLen;
        continue;
      }
      i = openTo;
      continue;
    }
    i++;
  }
}

function buildSemanticDecorations(view: EditorView): DecorationSet {
  const spans: TokenSpan[] = [];
  const doc = view.state.doc;

  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = doc.lineAt(pos);
      collectLineSpans(line.text, line.from, spans);
      pos = line.to + 1;
    }
  }

  // Sort by `from` ascending (required by RangeSetBuilder)
  spans.sort((a, b) => a.from - b.from || a.to - b.to);

  const builder = new RangeSetBuilder<Decoration>();
  for (const span of spans) {
    if (span.from < span.to) {
      builder.add(span.from, span.to, span.mark);
    }
  }
  return builder.finish();
}

const latexSemanticHighlightPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildSemanticDecorations(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildSemanticDecorations(update.view);
      }
    }
  },
  {
    decorations: (v) => v.decorations,
  },
);

export const latexSemanticHighlight: Extension = latexSemanticHighlightPlugin;
