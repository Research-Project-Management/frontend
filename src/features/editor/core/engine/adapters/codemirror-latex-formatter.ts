/**
 * codemirror-latex-formatter.ts
 *
 * Extracted LaTeX semantic formatting & inline/heading toggle algorithms
 * for `CodeMirrorEngineAdapter`.
 */

import { EditorSelection } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import type { LatexFormatType } from '@/features/editor/domain/types/ports/editor-engine.port';

export const LATEX_WRAP_FORMAT_SPECS: Readonly<
  Record<Exclude<LatexFormatType, 'normal'>, readonly [prefix: string, suffix: string]>
> = {
  bold: ['\\textbf{', '}'],
  italic: ['\\textit{', '}'],
  underline: ['\\underline{', '}'],
  inlineMath: ['$', '$'],
  displayMath: ['\\[\n  ', '\n\\]'],
  equation: ['\\begin{equation}\n  ', '\n\\end{equation}'],
  code: ['\\texttt{', '}'],
  strikethrough: ['\\sout{', '}'],
  superscript: ['^{', '}'],
  subscript: ['_{', '}'],
  section: ['\\section{', '}\n'],
  subsection: ['\\subsection{', '}\n'],
  subsubsection: ['\\subsubsection{', '}\n'],
  paragraph: ['\\paragraph{', '}\n'],
  subparagraph: ['\\subparagraph{', '}\n'],
  title: ['\\title{', '}\n'],
  chapter: ['\\chapter{', '}\n'],
  itemize: ['\\begin{itemize}\n  \\item ', '\n\\end{itemize}'],
  enumerate: ['\\begin{enumerate}\n  \\item ', '\n\\end{enumerate}'],
  quote: ['\\begin{quote}\n', '\n\\end{quote}'],
  codeBlock: ['\\begin{verbatim}\n', '\n\\end{verbatim}'],
  link: ['\\href{https://}{', '}'],
  table: [
    '\\begin{table}[h]\n  \\centering\n  \\begin{tabular}{|c|c|}\n    \\hline\n    A & B \\\\\n    \\hline\n    1 & 2 \\\\\n    \\hline\n  \\end{tabular}\n  \\caption{Caption}\n  \\label{tab:my_label}\n\\end{table}',
    '',
  ],
  figure: [
    '\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{filename}\n  \\caption{Caption}\n  \\label{fig:my_label}\n\\end{figure}',
    '',
  ],
  cite: ['\\cite{', '}'],
  ref: ['\\ref{', '}'],
  align: ['\\begin{align}\n  ', '\n\\end{align}'],
};

const TOGGLEABLE_INLINE_FORMATS: ReadonlySet<LatexFormatType> = new Set([
  'bold',
  'italic',
  'underline',
  'code',
  'strikethrough',
]);

const HEADING_FORMATS: ReadonlySet<LatexFormatType> = new Set([
  'title',
  'chapter',
  'section',
  'subsection',
  'subsubsection',
  'paragraph',
  'subparagraph',
]);

const HEADING_CMD_RE = /\\(?:title|chapter|(?:sub){0,2}section|(?:sub)?paragraph)\*?\{([^}]*)\}/g;

export function stripHeadingCommands(sourceText: string): string {
  const startRe = /\\(?:title|chapter|(?:sub){0,2}section|(?:sub)?paragraph)\*?\{/g;
  let current = sourceText;
  for (let pass = 0; pass < 4; pass++) {
    startRe.lastIndex = 0;
    if (!startRe.exec(current)) break;

    let out = '';
    let cursor = 0;
    startRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = startRe.exec(current)) !== null) {
      out += current.slice(cursor, m.index);
      const contentStart = m.index + m[0].length;
      let depth = 1;
      let i = contentStart;
      while (i < current.length && depth > 0) {
        if (current[i] === '{') depth++;
        else if (current[i] === '}') depth--;
        if (depth > 0) i++;
      }
      if (depth === 0) {
        out += current.slice(contentStart, i);
        cursor = i + 1;
        startRe.lastIndex = cursor;
      } else {
        out += current.slice(m.index);
        cursor = current.length;
        break;
      }
    }
    out += current.slice(cursor);
    const next = out.replace(HEADING_CMD_RE, '$1');
    if (next === current) break;
    current = next;
  }
  return current;
}

function findEnclosingInlineCommand(
  view: EditorView,
  prefix: string,
  suffix: string,
  from: number,
  to: number,
): { start: number; end: number; contentStart: number; contentEnd: number } | null {
  const doc = view.state.doc;
  const fromLine = doc.lineAt(from);
  const toLine = doc.lineAt(to);
  if (fromLine.number !== toLine.number || !suffix.endsWith('}')) return null;

  const lineText = fromLine.text;
  const localFrom = from - fromLine.from;
  const localTo = to - fromLine.from;
  let searchFrom = 0;

  while (searchFrom <= localFrom) {
    const idx = lineText.indexOf(prefix, searchFrom);
    if (idx === -1 || idx + prefix.length > localFrom) break;

    const contentStart = idx + prefix.length;
    let depth = 1;
    let i = contentStart;
    while (i < lineText.length && depth > 0) {
      if (lineText[i] === '{') depth++;
      else if (lineText[i] === '}') depth--;
      if (depth > 0) i++;
    }

    if (depth === 0 && i >= localTo && lineText.slice(i, i + suffix.length) === suffix) {
      return {
        start: fromLine.from + idx,
        end: fromLine.from + i + suffix.length,
        contentStart: fromLine.from + contentStart,
        contentEnd: fromLine.from + i,
      };
    }
    searchFrom = idx + prefix.length;
  }

  return null;
}

export function applyCodeMirrorLatexFormat(
  view: EditorView,
  type: LatexFormatType,
  wrapSelection: (prefix: string, suffix: string, placeholder?: string) => void,
): void {
  if (view.state.readOnly) return;

  if (type === 'normal') {
    const { from, to } = view.state.selection.main;
    const hasSelection = from !== to;
    let rangeFrom = from;
    let rangeTo = to;
    let sourceText: string;
    if (hasSelection) {
      sourceText = view.state.sliceDoc(from, to);
    } else {
      const line = view.state.doc.lineAt(from);
      rangeFrom = line.from;
      rangeTo = line.to;
      sourceText = line.text;
    }
    const unformatted = stripHeadingCommands(sourceText);
    if (hasSelection || unformatted !== sourceText) {
      view.dispatch({
        changes: { from: rangeFrom, to: rangeTo, insert: unformatted },
      });
    }
    return;
  }

  const spec = LATEX_WRAP_FORMAT_SPECS[type];

  if (TOGGLEABLE_INLINE_FORMATS.has(type) && spec) {
    const [prefix, suffix] = spec;
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to);

    if (
      selected.startsWith(prefix) &&
      selected.endsWith(suffix) &&
      selected.length >= prefix.length + suffix.length
    ) {
      const inner = selected.slice(prefix.length, selected.length - suffix.length);
      view.dispatch({
        changes: { from, to, insert: inner },
        selection: EditorSelection.range(from, from + inner.length),
      });
      return;
    }

    const docLen = view.state.doc.length;
    if (
      from >= prefix.length &&
      to + suffix.length <= docLen &&
      view.state.sliceDoc(from - prefix.length, from) === prefix &&
      view.state.sliceDoc(to, to + suffix.length) === suffix
    ) {
      const unwrapFrom = from - prefix.length;
      const unwrapTo = to + suffix.length;
      view.dispatch({
        changes: { from: unwrapFrom, to: unwrapTo, insert: selected },
        selection:
          from === to
            ? EditorSelection.cursor(unwrapFrom)
            : EditorSelection.range(unwrapFrom, unwrapFrom + selected.length),
      });
      return;
    }

    const enclosing = findEnclosingInlineCommand(view, prefix, suffix, from, to);
    if (enclosing) {
      const inner = view.state.sliceDoc(enclosing.contentStart, enclosing.contentEnd);
      const newFrom = enclosing.start + (from - enclosing.contentStart);
      const newTo = enclosing.start + (to - enclosing.contentStart);
      view.dispatch({
        changes: { from: enclosing.start, to: enclosing.end, insert: inner },
        selection:
          from === to ? EditorSelection.cursor(newFrom) : EditorSelection.range(newFrom, newTo),
      });
      return;
    }

    const replacement = `${prefix}${selected}${suffix}`;
    view.dispatch({
      changes: { from, to, insert: replacement },
      selection:
        from === to
          ? EditorSelection.cursor(from + prefix.length)
          : EditorSelection.range(from + prefix.length, from + prefix.length + selected.length),
    });
    return;
  }

  if (HEADING_FORMATS.has(type) && spec) {
    const [prefix, suffix] = spec;
    const { from, to } = view.state.selection.main;
    const cleanSuffix = suffix.trimEnd();

    if (from !== to) {
      const stripped = stripHeadingCommands(view.state.sliceDoc(from, to)).trim();
      view.dispatch({
        changes: { from, to, insert: `${prefix}${stripped}${cleanSuffix}` },
        selection: EditorSelection.cursor(from + prefix.length + stripped.length),
      });
    } else {
      const lineObj = view.state.doc.lineAt(from);
      const leadingWs = lineObj.text.match(/^(\s*)/)?.[1] ?? '';
      const stripped = stripHeadingCommands(lineObj.text.slice(leadingWs.length)).trim();
      view.dispatch({
        changes: { from: lineObj.from, to: lineObj.to, insert: `${leadingWs}${prefix}${stripped}${cleanSuffix}` },
        selection: EditorSelection.cursor(
          lineObj.from + leadingWs.length + prefix.length + stripped.length,
        ),
      });
    }
    return;
  }

  if (spec) {
    wrapSelection(spec[0], spec[1]);
  }
}
