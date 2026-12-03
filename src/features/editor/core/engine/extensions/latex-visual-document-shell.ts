/**
 * latex-visual-document-shell.ts
 *
 * CodeMirror 6 Visual Mode Document Shell Extension (Overleaf Visual Editor Parity).
 * - Collapses the LaTeX preamble (`0 .. \begin{document}`) via a `StateField` multi-line block
 *   widget (`PreambleHeaderWidget`) displaying the clean Document Header (`\title`, `\author`, `\date`).
 * - Hides `\maketitle` and `\end{document}` lines in Visual Mode.
 */

import {
  Decoration,
  type DecorationSet,
  EditorView,
  WidgetType,
} from '@codemirror/view';
import {
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
} from '@codemirror/state';
import { cleanInlineLatexText, findMatchingBrace } from './latex-visual-headings';
import {
  buildSortedDecorationSet,
  findBeginDocumentLine,
} from './latex-extension-utils';

const togglePreambleEffect = StateEffect.define<boolean>();

const preambleExpandedField = StateField.define<boolean>({
  create() {
    return false;
  },
  update(value, tr) {
    for (const e of tr.effects) {
      if (e.is(togglePreambleEffect)) return e.value;
    }
    return value;
  },
});

interface PreambleMetadata {
  title?: string;
  author?: string;
  date?: string;
}

const BALANCED_MACRO_RE_CACHE = new Map<string, RegExp>();

function getBalancedMacroRegex(macroName: string): RegExp {
  let re = BALANCED_MACRO_RE_CACHE.get(macroName);
  if (!re) {
    re = new RegExp(`\\\\${macroName}(?:\\[[^\\]]*\\])?\\{`, 'g');
    BALANCED_MACRO_RE_CACHE.set(macroName, re);
  }
  re.lastIndex = 0;
  return re;
}

function extractBalancedMacroValue(
  text: string,
  macroName: string,
  preserveLineBreaks = false,
): string | undefined {
  const re = getBalancedMacroRegex(macroName);
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    // Skip matches inside line comments
    const lineStart = text.lastIndexOf('\n', match.index) + 1;
    const prefixOnLine = text.slice(lineStart, match.index);
    if (/(?:^|[^\\])%/.test(prefixOnLine)) continue;

    const openBrace = match.index + match[0].length - 1;
    const closeBrace = findMatchingBrace(text, openBrace);
    if (closeBrace !== null) {
      const rawInner = text.slice(openBrace + 1, closeBrace);
      if (preserveLineBreaks) {
        const lines = rawInner
          .replace(/\\(?:and|AND|And)\b/g, '\n\n')
          .replace(/\\\\(?:\s*\[[^\]]*\])?/g, '\n')
          .split('\n')
          .map((l) => cleanInlineLatexText(l))
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        if (lines) return lines;
      } else {
        const value = cleanInlineLatexText(rawInner);
        if (value) return value;
      }
    }
  }
  return undefined;
}

function parsePreambleMetadata(preambleText: string): PreambleMetadata {
  return {
    title: extractBalancedMacroValue(preambleText, 'title', false),
    author: extractBalancedMacroValue(preambleText, 'author', true),
    date: extractBalancedMacroValue(preambleText, 'date', false),
  };
}

class CollapsedPreambleBarWidget extends WidgetType {
  override eq(other: WidgetType): boolean {
    return other instanceof CollapsedPreambleBarWidget;
  }

  toDOM(view: EditorView): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'cm-visual-preamble-shell';

    const bar = document.createElement('button');
    bar.type = 'button';
    bar.className = 'cm-visual-preamble-bar';
    bar.setAttribute('aria-expanded', 'false');

    const label = document.createElement('span');
    label.textContent = 'Show document preamble';

    const icon = document.createElement('span');
    icon.className = 'cm-visual-preamble-chevron';
    icon.textContent = '⌄';

    bar.append(label, icon);
    bar.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      view.dispatch({ effects: togglePreambleEffect.of(true) });
    });
    wrapper.appendChild(bar);
    return wrapper;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

class DocumentTitleWidget extends WidgetType {
  constructor(readonly meta: PreambleMetadata) {
    super();
  }

  override eq(other: WidgetType): boolean {
    return (
      other instanceof DocumentTitleWidget &&
      other.meta.title === this.meta.title &&
      other.meta.author === this.meta.author &&
      other.meta.date === this.meta.date
    );
  }

  toDOM(): HTMLElement {
    const header = document.createElement('div');
    header.className = 'cm-visual-doc-header';

    if (this.meta.title) {
      const h1 = document.createElement('div');
      h1.className = 'cm-visual-doc-title';
      h1.textContent = this.meta.title;
      header.appendChild(h1);
    }

    if (this.meta.author) {
      const authorBlock = document.createElement('div');
      authorBlock.className = 'cm-visual-doc-author';
      authorBlock.textContent = this.meta.author;
      header.appendChild(authorBlock);
    }

    if (this.meta.date) {
      const dateRow = document.createElement('div');
      dateRow.className = 'cm-visual-doc-meta';
      dateRow.textContent = this.meta.date;
      header.appendChild(dateRow);
    }

    return header;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

class CollapsePreambleBarWidget extends WidgetType {
  override eq(other: WidgetType): boolean {
    return other instanceof CollapsePreambleBarWidget;
  }

  toDOM(view: EditorView): HTMLElement {
    const bar = document.createElement('button');
    bar.type = 'button';
    bar.className = 'cm-visual-preamble-bar cm-visual-preamble-bar-expanded';
    bar.setAttribute('aria-expanded', 'true');

    const label = document.createElement('span');
    label.textContent = 'Hide document preamble';

    const icon = document.createElement('span');
    icon.className = 'cm-visual-preamble-chevron';
    icon.textContent = '⌃';

    bar.append(label, icon);
    bar.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      view.dispatch({ effects: togglePreambleEffect.of(false) });
    });
    return bar;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

const DECO_HIDDEN_LINE = Decoration.line({ class: 'cm-visual-hidden-line' });
const DECO_HIDDEN_INLINE = Decoration.replace({});
const STRUCTURAL_SINGLE_LINE_RE =
  /^\s*(?:\\maketitle|\\end\{document\})\s*(?:%.*)?$/;
const MAKETITLE_SCAN_WINDOW_LINES = 200;
const END_DOCUMENT_TAIL_LINES = 60;

interface DocumentShellMemento {
  readonly decorations: DecorationSet;
  readonly preambleEndPos: number;
  readonly maketitleFrom: number | null;
  readonly endDocumentFrom: number | null;
  readonly expanded: boolean;
}

const EMPTY_SHELL_MEMENTO: DocumentShellMemento = {
  decorations: Decoration.none,
  preambleEndPos: 0,
  maketitleFrom: null,
  endDocumentFrom: null,
  expanded: false,
};

function computeDocumentShellMemento(state: EditorState): DocumentShellMemento {
  const doc = state.doc;
  if (doc.length === 0) return EMPTY_SHELL_MEMENTO;

  const beginLine = findBeginDocumentLine(doc);
  const pending: Array<{ from: number; to: number; deco: Decoration }> = [];
  const expanded = state.field(preambleExpandedField, false) ?? false;

  let preambleEndPos = 0;
  let bodyStartLine = 1;
  let meta: PreambleMetadata = {};
  if (beginLine !== null) {
    preambleEndPos = beginLine.to;
    meta = parsePreambleMetadata(doc.sliceString(0, beginLine.to));
    if (!expanded) {
      pending.push({
        from: 0,
        to: beginLine.to,
        deco: Decoration.replace({
          widget: new CollapsedPreambleBarWidget(),
          block: true,
        }),
      });
    } else {
      pending.push({
        from: 0,
        to: 0,
        deco: Decoration.widget({
          widget: new CollapsePreambleBarWidget(),
          block: true,
          side: -1,
        }),
      });
    }
    bodyStartLine = beginLine.number + 1;
  }

  const hasTitleMeta = Boolean(meta.title || meta.author || meta.date);
  let renderedTitleAtMaketitle = false;
  let maketitleFrom: number | null = null;
  let endDocumentFrom: number | null = null;

  const hideStructuralLine = (lineFrom: number, lineTo: number): void => {
    pending.push({ from: lineFrom, to: lineFrom, deco: DECO_HIDDEN_LINE });
    if (lineTo > lineFrom) {
      pending.push({ from: lineFrom, to: lineTo, deco: DECO_HIDDEN_INLINE });
    }
  };

  // 1. Scan `\maketitle` (and short-doc `\end{document}`) within the top window via iterLines
  const topWindowEnd = Math.min(doc.lines, bodyStartLine + MAKETITLE_SCAN_WINDOW_LINES);
  if (bodyStartLine <= topWindowEnd) {
    const iter = doc.iterLines(bodyStartLine, topWindowEnd + 1);
    let lineFrom = doc.line(bodyStartLine).from;
    while (!iter.next().done) {
      const lineText = iter.value;
      const lineTo = lineFrom + lineText.length;
      if (STRUCTURAL_SINGLE_LINE_RE.test(lineText)) {
        if (/^\s*\\maketitle\b/.test(lineText)) {
          if (maketitleFrom === null) maketitleFrom = lineFrom;
          if (hasTitleMeta && !renderedTitleAtMaketitle) {
            renderedTitleAtMaketitle = true;
            pending.push({
              from: lineFrom,
              to: lineTo,
              deco: Decoration.replace({ widget: new DocumentTitleWidget(meta), block: true }),
            });
          } else {
            hideStructuralLine(lineFrom, lineTo);
          }
        } else {
          endDocumentFrom = lineFrom;
          hideStructuralLine(lineFrom, lineTo);
        }
      }
      lineFrom = lineTo + 1;
    }
  }

  // 2. Scan `\end{document}` upward across the trailing ~60 lines of `doc`
  const tailStartLine = Math.max(topWindowEnd + 1, doc.lines - END_DOCUMENT_TAIL_LINES + 1);
  if (endDocumentFrom === null && tailStartLine <= doc.lines) {
    const tailIter = doc.iterLines(tailStartLine, doc.lines + 1);
    const tailLines: Array<{ from: number; to: number; text: string }> = [];
    let lineFrom = doc.line(tailStartLine).from;
    while (!tailIter.next().done) {
      const text = tailIter.value;
      const lineTo = lineFrom + text.length;
      tailLines.push({ from: lineFrom, to: lineTo, text });
      lineFrom = lineTo + 1;
    }
    for (let i = tailLines.length - 1; i >= 0; i--) {
      const entry = tailLines[i]!;
      if (STRUCTURAL_SINGLE_LINE_RE.test(entry.text) && /^\s*\\end\{document\}/.test(entry.text)) {
        endDocumentFrom = entry.from;
        hideStructuralLine(entry.from, entry.to);
        break;
      }
    }
  }

  if (beginLine !== null && hasTitleMeta && !renderedTitleAtMaketitle) {
    pending.push({
      from: beginLine.to,
      to: beginLine.to,
      deco: Decoration.widget({
        widget: new DocumentTitleWidget(meta),
        block: true,
        side: 1,
      }),
    });
  }

  return {
    decorations: buildSortedDecorationSet(pending),
    preambleEndPos,
    maketitleFrom,
    endDocumentFrom,
    expanded,
  };
}

const SHELL_DIRECTIVE_RE =
  /\\(?:begin|end)\{document\}|\\(?:maketitle|title|author|date|documentclass)\b/;

function rangeTouchesLineAnchor(
  docLen: number,
  fromA: number,
  toA: number,
  anchorFrom: number | null,
): boolean {
  if (anchorFrom === null || anchorFrom > docLen) return false;
  return fromA <= anchorFrom + 32 && toA >= Math.max(0, anchorFrom - 2);
}

const documentShellField = StateField.define<DocumentShellMemento>({
  create(state) {
    return computeDocumentShellMemento(state);
  },
  update(memento, tr) {
    if (tr.effects.some((e) => e.is(togglePreambleEffect))) {
      return computeDocumentShellMemento(tr.state);
    }
    if (!tr.docChanged) {
      return memento;
    }

    const oldDocLen = tr.startState.doc.length;
    const preambleLimit = memento.preambleEndPos;
    let touchesShell = false;

    tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
      if (touchesShell) return;
      if (
        fromA <= preambleLimit ||
        toA - fromA > 2000 ||
        toB - fromB > 2000 ||
        rangeTouchesLineAnchor(oldDocLen, fromA, toA, memento.maketitleFrom) ||
        rangeTouchesLineAnchor(oldDocLen, fromA, toA, memento.endDocumentFrom)
      ) {
        touchesShell = true;
        return;
      }
      if (toA > fromA && SHELL_DIRECTIVE_RE.test(tr.startState.doc.sliceString(fromA, toA))) {
        touchesShell = true;
        return;
      }
      const sLine = tr.state.doc.lineAt(fromB).number;
      const eLine = Math.min(tr.state.doc.lineAt(toB).number, sLine + 20);
      const iter = tr.state.doc.iterLines(sLine, eLine + 1);
      while (!iter.next().done) {
        if (SHELL_DIRECTIVE_RE.test(iter.value)) {
          touchesShell = true;
          return;
        }
      }
    });

    if (!touchesShell) {
      return {
        decorations: memento.decorations.map(tr.changes),
        preambleEndPos:
          memento.preambleEndPos > 0 ? tr.changes.mapPos(memento.preambleEndPos, 1) : 0,
        maketitleFrom:
          memento.maketitleFrom !== null ? tr.changes.mapPos(memento.maketitleFrom, 1) : null,
        endDocumentFrom:
          memento.endDocumentFrom !== null ? tr.changes.mapPos(memento.endDocumentFrom, 1) : null,
        expanded: memento.expanded,
      };
    }

    return computeDocumentShellMemento(tr.state);
  },
  provide: (field) => EditorView.decorations.from(field, (s) => s.decorations),
});

const visualDocumentShellTheme = EditorView.theme({
  '.cm-visual-preamble-shell': {
    paddingTop: '8px',
    marginBottom: '20px',
    userSelect: 'none',
  },
  '.cm-visual-preamble-bar': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    padding: '7px 14px',
    marginBottom: '20px',
    fontSize: '12.5px',
    fontWeight: '500',
    lineHeight: '1.4',
    fontFamily: 'var(--font-sans)',
    color: 'var(--muted-foreground)',
    backgroundColor: 'var(--muted)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '6px',
    cursor: 'pointer',
    textAlign: 'left',
  },
  '.cm-visual-preamble-bar:hover': {
    color: 'var(--foreground)',
    borderColor: 'var(--border)',
  },
  '.cm-visual-preamble-chevron': {
    fontSize: '14px',
    lineHeight: '1',
    color: 'var(--muted-foreground)',
  },
  '.cm-visual-doc-header': {
    marginTop: '8px',
    paddingBottom: '18px',
    textAlign: 'center',
    fontFamily: 'var(--font-serif), Georgia, Cambria, "Times New Roman", Times, serif',
  },
  '.cm-visual-doc-header .cm-visual-doc-title': {
    fontSize: '1.85rem',
    fontWeight: '400',
    lineHeight: '1.35',
    letterSpacing: '-0.01em',
    color: 'var(--foreground)',
    overflowWrap: 'break-word',
  },
  '.cm-visual-doc-header .cm-visual-doc-author': {
    marginTop: '14px',
    fontSize: '0.98rem',
    lineHeight: '1.6',
    color: 'var(--foreground)',
    whiteSpace: 'pre-line',
  },
  '.cm-visual-doc-header .cm-visual-doc-meta': {
    marginTop: '6px',
    fontSize: '0.92rem',
    lineHeight: '1.5',
    color: 'var(--muted-foreground)',
  },
});

export const latexVisualDocumentShell = (): Extension => [
  preambleExpandedField,
  documentShellField,
  EditorView.atomicRanges.of(
    (view) => view.state.field(documentShellField, false)?.decorations ?? Decoration.none,
  ),
  visualDocumentShellTheme,
];
