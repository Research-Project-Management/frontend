/**
 * latex-visual-environments.ts
 *
 * CodeMirror 6 Visual Mode Environments & Comments Extension.
 *
 * Scalability guarantees:
 * - Incremental 256-line environment-stack checkpoint `StateField` invalidated only from
 *   the earliest changed line on `tr.docChanged` -> O(1) cursor movements at line 48,000+!
 * - Skips pathological single-line blobs `> MAX_VISUAL_SCAN_LINE_CHARS` (10,000 chars).
 * - Runs inline `%` comment & escaped-punctuation scans strictly on visible viewport lines.
 */

import {
  Decoration,
  type DecorationSet,
  EditorView,
  WidgetType,
} from '@codemirror/view';
import { StateField, type Extension, type Text } from '@codemirror/state';
import { findUnescapedCommentIndex, isEscapedAt } from '@/features/editor/domain/latex/latex-scanner';
import {
  MAX_VISUAL_SCAN_LINE_CHARS,
  buildSortedDecorationSet,
  createViewportDecorationPlugin,
  findBeginDocumentLine,
  type PendingDecorationEntry,
} from './latex-extension-utils';

class ListMarkerWidget extends WidgetType {
  constructor(
    readonly label: string,
    readonly isTerm: boolean = false,
  ) {
    super();
  }

  override eq(other: WidgetType): boolean {
    return (
      other instanceof ListMarkerWidget &&
      other.label === this.label &&
      other.isTerm === this.isTerm
    );
  }

  toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = this.isTerm ? 'cm-visual-list-term' : 'cm-visual-list-bullet';
    span.textContent = this.label;
    return span;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

const ENV_CHECKPOINT_STRIDE = 256;
const BEGIN_ENV_RE = /^\s*\\begin\{(quote|itemize|enumerate|description)\}\s*(?:%.*)?$/;
const END_ENV_RE = /^\s*\\end\{(quote|itemize|enumerate|description)\}\s*(?:%.*)?$/;
const CENTER_BEGIN_RE = /^\s*\\begin\{center\}\s*(?:%.*)?$/;
const CENTER_END_RE = /^\s*\\end\{center\}\s*(?:%.*)?$/;
const ITEM_LINE_RE = /^(\s*\\item(?:\[([^\]]*)\])?(?:\s+|$))/;
const FULL_COMMENT_LINE_RE = /^\s*%.*$/;

const DECO_HIDDEN_LINE = Decoration.line({ class: 'cm-visual-hidden-line' });
const DECO_COMMENT_TEXT = Decoration.mark({ class: 'cm-visual-comment-text' });
const DECO_QUOTE_LINE = Decoration.line({ class: 'cm-visual-quote-line' });
const DECO_SYNTAX_HIDE = Decoration.replace({});

const DECO_LIST_DEPTH: Record<number, Decoration> = {
  1: Decoration.line({ class: 'cm-visual-list-line cm-visual-list-d1' }),
  2: Decoration.line({ class: 'cm-visual-list-line cm-visual-list-d2' }),
  3: Decoration.line({ class: 'cm-visual-list-line cm-visual-list-d3' }),
  4: Decoration.line({ class: 'cm-visual-list-line cm-visual-list-d4' }),
};

type EnvKind = 'quote' | 'itemize' | 'enumerate' | 'description';

function isEnvKind(val: string | undefined): val is EnvKind {
  return val === 'quote' || val === 'itemize' || val === 'enumerate' || val === 'description';
}

interface EnvStackFrame {
  kind: EnvKind;
  counter: number;
}

interface EnvCheckpoint {
  readonly line: number;
  readonly stack: ReadonlyArray<Readonly<EnvStackFrame>>;
}

interface EnvCheckpointCache {
  bodyStartLine: number;
  checkpoints: EnvCheckpoint[];
  scannedUpToLine: number;
}

function cloneEnvStack(stack: ReadonlyArray<Readonly<EnvStackFrame>>): EnvStackFrame[] {
  return stack.map((frame) => ({ kind: frame.kind, counter: frame.counter }));
}

function advanceEnvStackForLine(stack: EnvStackFrame[], text: string): void {
  if (text.length === 0 || text.length > MAX_VISUAL_SCAN_LINE_CHARS || !text.includes('\\')) {
    return;
  }
  const beginMatch = BEGIN_ENV_RE.exec(text);
  if (beginMatch && isEnvKind(beginMatch[1])) {
    stack.push({ kind: beginMatch[1], counter: 0 });
    return;
  }
  const endMatch = END_ENV_RE.exec(text);
  if (endMatch && isEnvKind(endMatch[1])) {
    const closingKind = endMatch[1];
    for (let idx = stack.length - 1; idx >= 0; idx--) {
      if (stack[idx].kind === closingKind) {
        stack.splice(idx);
        break;
      }
    }
    return;
  }
  const activeFrame = stack[stack.length - 1];
  if (activeFrame && activeFrame.kind !== 'quote' && ITEM_LINE_RE.test(text)) {
    activeFrame.counter += 1;
  }
}

function createInitialCheckpointCache(doc: Text): EnvCheckpointCache {
  const beginDocLine = findBeginDocumentLine(doc);
  const bodyStartLine = beginDocLine ? beginDocLine.number + 1 : 1;
  return {
    bodyStartLine,
    checkpoints: [{ line: bodyStartLine, stack: [] }],
    scannedUpToLine: bodyStartLine - 1,
  };
}

function ensureCheckpointsUpTo(cache: EnvCheckpointCache, doc: Text, targetLine: number): EnvCheckpoint {
  const clampedTarget = Math.min(doc.lines, Math.max(cache.bodyStartLine, targetLine));
  if (cache.scannedUpToLine < clampedTarget) {
    const lastCp = cache.checkpoints[cache.checkpoints.length - 1] ?? {
      line: cache.bodyStartLine,
      stack: [],
    };
    const startScan = Math.max(lastCp.line, cache.scannedUpToLine + 1);
    const workingStack = cloneEnvStack(lastCp.stack);
    for (let l = lastCp.line; l < startScan && l <= doc.lines; l++) {
      advanceEnvStackForLine(workingStack, doc.line(l).text);
    }
    for (let l = startScan; l < clampedTarget && l <= doc.lines; l++) {
      if (
        l > cache.bodyStartLine &&
        (l - cache.bodyStartLine) % ENV_CHECKPOINT_STRIDE === 0 &&
        cache.checkpoints[cache.checkpoints.length - 1].line < l
      ) {
        cache.checkpoints.push({ line: l, stack: cloneEnvStack(workingStack) });
      }
      advanceEnvStackForLine(workingStack, doc.line(l).text);
    }
    cache.scannedUpToLine = Math.max(cache.scannedUpToLine, clampedTarget - 1);
  }

  let lo = 0;
  let hi = cache.checkpoints.length - 1;
  let best = cache.checkpoints[0];
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const cp = cache.checkpoints[mid];
    if (cp.line <= clampedTarget) {
      best = cp;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

const envCheckpointField = StateField.define<EnvCheckpointCache>({
  create(state) {
    return createInitialCheckpointCache(state.doc);
  },
  update(prev, tr) {
    if (!tr.docChanged) return prev;

    let minChangedPosB = Infinity;
    tr.changes.iterChanges((_fromA, _toA, fromB) => {
      if (fromB < minChangedPosB) minChangedPosB = fromB;
    });
    if (!Number.isFinite(minChangedPosB)) return prev;

    const changedLine = tr.state.doc.lineAt(Math.min(minChangedPosB, tr.state.doc.length)).number;
    if (changedLine <= 405 || changedLine <= prev.bodyStartLine) {
      return createInitialCheckpointCache(tr.state.doc);
    }

    const keptCheckpoints = prev.checkpoints.filter((cp) => cp.line < changedLine);
    if (keptCheckpoints.length === 0) {
      return createInitialCheckpointCache(tr.state.doc);
    }
    const lastKept = keptCheckpoints[keptCheckpoints.length - 1];
    return {
      bodyStartLine: prev.bodyStartLine,
      checkpoints: keptCheckpoints,
      scannedUpToLine: lastKept.line - 1,
    };
  },
});

function computeVisualEnvironmentDecorations(view: EditorView): DecorationSet {
  const doc = view.state.doc;
  if (doc.length === 0) return Decoration.none;

  const visibleRanges = view.visibleRanges;
  if (visibleRanges.length === 0) return Decoration.none;

  const firstVisibleFrom = visibleRanges[0].from;
  const maxVisibleTo = visibleRanges[visibleRanges.length - 1].to;
  const firstVisibleLine = doc.lineAt(Math.min(firstVisibleFrom, doc.length)).number;
  const maxVisibleLine = doc.lineAt(Math.min(maxVisibleTo, doc.length)).number;

  const checkpointCache =
    view.state.field(envCheckpointField, false) ?? createInitialCheckpointCache(doc);
  const bodyStartLine = checkpointCache.bodyStartLine;
  if (maxVisibleLine < bodyStartLine) return Decoration.none;

  const visibleLineSet = new Set<number>();
  for (const { from, to } of visibleRanges) {
    const startL = doc.lineAt(from).number;
    const endL = doc.lineAt(to).number;
    for (let l = startL; l <= endL; l++) {
      visibleLineSet.add(l);
    }
  }

  const startCp = ensureCheckpointsUpTo(
    checkpointCache,
    doc,
    Math.max(bodyStartLine, firstVisibleLine),
  );
  const stack = cloneEnvStack(startCp.stack);
  const selection = view.state.selection.main;
  const pending: PendingDecorationEntry[] = [];

  for (let l = Math.max(bodyStartLine, startCp.line); l <= maxVisibleLine; l++) {
    const line = doc.line(l);
    if (line.length > MAX_VISUAL_SCAN_LINE_CHARS) continue;

    const text = line.text;
    const isVisible = visibleLineSet.has(l);

    if (!isVisible) {
      advanceEnvStackForLine(stack, text);
      continue;
    }

    const isCursorOnLine = selection.from <= line.to && selection.to >= line.from;

    // Center is a presentation wrapper, not document content. Keep it in the
    // lossless buffer, but remove the raw environment chrome from Visual Mode.
    if (CENTER_BEGIN_RE.test(text) || CENTER_END_RE.test(text)) {
      if (!isCursorOnLine) {
        pending.push({ from: line.from, to: line.from, deco: DECO_HIDDEN_LINE });
        if (line.to > line.from) {
          pending.push({ from: line.from, to: line.to, deco: DECO_SYNTAX_HIDE });
        }
      }
      continue;
    }

    const beginMatch = text.includes('\\begin{') ? BEGIN_ENV_RE.exec(text) : null;
    if (beginMatch && isEnvKind(beginMatch[1])) {
      stack.push({ kind: beginMatch[1], counter: 0 });
      if (!isCursorOnLine) {
        pending.push({ from: line.from, to: line.from, deco: DECO_HIDDEN_LINE });
        if (line.to > line.from) {
          pending.push({ from: line.from, to: line.to, deco: DECO_SYNTAX_HIDE });
        }
      }
      continue;
    }

    const endMatch = text.includes('\\end{') ? END_ENV_RE.exec(text) : null;
    if (endMatch && isEnvKind(endMatch[1])) {
      const closingKind = endMatch[1];
      for (let idx = stack.length - 1; idx >= 0; idx--) {
        if (stack[idx].kind === closingKind) {
          stack.splice(idx);
          break;
        }
      }
      if (!isCursorOnLine) {
        pending.push({ from: line.from, to: line.from, deco: DECO_HIDDEN_LINE });
        if (line.to > line.from) {
          pending.push({ from: line.from, to: line.to, deco: DECO_SYNTAX_HIDE });
        }
      }
      continue;
    }

    if (FULL_COMMENT_LINE_RE.test(text)) {
      if (line.to > line.from) {
        pending.push({ from: line.from, to: line.to, deco: DECO_COMMENT_TEXT });
      }
      continue;
    }

    const activeFrame = stack[stack.length - 1];
    const inlineCommentIdx = findUnescapedCommentIndex(text);
    let itemCmdEnd = line.from;

    if (activeFrame) {
      if (activeFrame.kind === 'quote') {
        pending.push({ from: line.from, to: line.from, deco: DECO_QUOTE_LINE });
      } else {
        const listDepth = Math.min(
          4,
          stack.filter((f) => f.kind !== 'quote').length,
        );
        const itemMatch = text.includes('\\item') ? ITEM_LINE_RE.exec(text) : null;
        if (itemMatch) {
          activeFrame.counter += 1;
          const customLabel = itemMatch[2]?.trim();
          const isDescriptionTerm =
            activeFrame.kind === 'description' && Boolean(customLabel);
          const markerText = customLabel
            ? `${customLabel} `
            : activeFrame.kind === 'enumerate'
              ? `${activeFrame.counter}. `
              : '• ';

          pending.push({
            from: line.from,
            to: line.from,
            deco: DECO_LIST_DEPTH[listDepth] ?? DECO_LIST_DEPTH[1],
          });

          const cmdFrom = line.from;
          const cmdTo = line.from + itemMatch[1].length;
          itemCmdEnd = cmdTo;
          const isCursorInItemPrefix = selection.from < cmdTo && selection.to >= cmdFrom;
          if (!isCursorInItemPrefix && cmdTo > cmdFrom) {
            pending.push({
              from: cmdFrom,
              to: cmdTo,
              deco: Decoration.replace({
                widget: new ListMarkerWidget(markerText, isDescriptionTerm),
              }),
            });
          }
        } else {
          const visibleText = inlineCommentIdx > 0 ? text.slice(0, inlineCommentIdx) : text;
          if (visibleText.trim().length > 0) {
            pending.push({
              from: line.from,
              to: line.from,
              deco: DECO_LIST_DEPTH[listDepth] ?? DECO_LIST_DEPTH[1],
            });
          }
        }
      }
    }

    if (!isCursorOnLine) {
      const prefixEnd = inlineCommentIdx > 0 ? inlineCommentIdx : text.length;
      const scanStart = Math.max(0, itemCmdEnd - line.from);
      if (text.includes('\\')) {
        for (let i = scanStart; i < prefixEnd; i++) {
          const ch = text[i];
          if (
            (ch === '%' || ch === '&' || ch === '_' || ch === '$' || ch === '#') &&
            isEscapedAt(text, i)
          ) {
            pending.push({
              from: line.from + i - 1,
              to: line.from + i,
              deco: DECO_SYNTAX_HIDE,
            });
          }
        }
      }

      if (inlineCommentIdx > 0 && line.from + inlineCommentIdx >= itemCmdEnd) {
        pending.push({
          from: line.from + inlineCommentIdx,
          to: line.to,
          deco: DECO_COMMENT_TEXT,
        });
      }
    }
  }

  return buildSortedDecorationSet(pending);
}

const visualEnvironmentsTheme = EditorView.theme({
  '.cm-visual-comment-text': {
    color: 'var(--editor-content-muted-ink)',
    fontStyle: 'italic',
  },
  '.cm-line.cm-visual-quote-line': {
    borderLeft: '1px solid var(--editor-content-quote-border)',
    paddingLeft: '16px',
    marginLeft: '4px',
    color: 'var(--editor-content-quote-ink)',
    fontStyle: 'italic',
    backgroundColor: 'var(--editor-content-quote-surface)',
  },
  '.cm-line.cm-visual-list-line': { paddingLeft: '24px' },
  '.cm-line.cm-visual-list-d2': { paddingLeft: '42px' },
  '.cm-line.cm-visual-list-d3': { paddingLeft: '60px' },
  '.cm-line.cm-visual-list-d4': { paddingLeft: '78px' },
  '.cm-visual-list-bullet': {
    display: 'inline-block',
    minWidth: '1.1em',
    fontWeight: '600',
    color: 'var(--editor-content-list-ink)',
    userSelect: 'none',
    marginRight: '4px',
  },
  '.cm-visual-list-term': {
    display: 'inline-block',
    fontWeight: '600',
    color: 'var(--editor-content-body-ink)',
    marginRight: '6px',
  },
});

const visualEnvironmentsPlugin = createViewportDecorationPlugin(
  computeVisualEnvironmentDecorations,
);

export const latexVisualEnvironments = (): Extension => [
  envCheckpointField,
  visualEnvironmentsPlugin,
  EditorView.atomicRanges.of(
    (view) => view.plugin(visualEnvironmentsPlugin)?.decorations ?? Decoration.none,
  ),
  visualEnvironmentsTheme,
];
