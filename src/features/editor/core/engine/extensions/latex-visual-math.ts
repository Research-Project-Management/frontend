/**
 * latex-visual-math.ts — CodeMirror 6 Visual Mode KaTeX Math Widget Extension.
 * Viewport-lazy KaTeX rendering + O(M log M_D) monotonic-outer-span math scanner.
 */

import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view';
import { EditorState, RangeSetBuilder, StateField, type Extension } from '@codemirror/state';
import katex from 'katex';
import 'katex/contrib/mhchem';
import { memoryGovernor } from '@/shared/lib/memory-governor';
import { findMatchingBrace } from './latex-visual-headings';
import {
  findBeginDocumentLine,
  isSafeIncrementalDocTransaction,
  maskLatexCommentsPreservingOffsets,
  maskPathologicalLongLinesForMath,
} from './latex-extension-utils';

const KATEX_CACHE_MAX = memoryGovernor.getBudget().maxKatexCacheEntries;
const katexHtmlCache = new Map<string, string>();

export function clearKaTeXRenderCache(): void { katexHtmlCache.clear(); }
export function getKaTeXRenderCacheSize(): number { return katexHtmlCache.size; }

function renderKaTeXCached(formula: string, displayMode: boolean): string | null {
  if (!formula || !formula.trim()) return null;
  const key = `${displayMode ? 'D:' : 'I:'}${formula}`;
  const cached = katexHtmlCache.get(key);
  if (cached !== undefined) {
    katexHtmlCache.delete(key);
    katexHtmlCache.set(key, cached);
    return cached;
  }
  try {
    const html = katex.renderToString(formula, {
      displayMode,
      throwOnError: true,
      output: 'htmlAndMathml',
      trust: false,
      maxExpand: 1000,
      maxSize: 100,
    });
    if (katexHtmlCache.size >= KATEX_CACHE_MAX) {
      const oldestKey = katexHtmlCache.keys().next().value;
      if (oldestKey !== undefined) katexHtmlCache.delete(oldestKey);
    }
    katexHtmlCache.set(key, html);
    return html;
  } catch (_err) {
    return null;
  }
}

class KaTeXWidget extends WidgetType {
  public readonly rawLength: number;

  constructor(
    public readonly latex: string,
    public readonly displayMode: boolean,
    public readonly rawSlice: string,
    public readonly startLine: number,
    private readonly fallbackFrom: number,
  ) {
    super();
    this.rawLength = rawSlice.length;
  }

  public get formula(): string { return this.latex; }

  override eq(other: KaTeXWidget): boolean {
    return this.latex === other.latex && this.displayMode === other.displayMode && this.rawSlice === other.rawSlice;
  }

  override ignoreEvent(event: Event): boolean { return event.type !== 'click'; }

  toDOM(view: EditorView): HTMLElement {
    const container = document.createElement(this.displayMode ? 'div' : 'span');
    container.className = this.displayMode ? 'cm-visual-math-display' : 'cm-visual-math-inline';
    container.setAttribute('aria-label', 'Edit LaTeX formula');

    const renderedHtml = renderKaTeXCached(this.latex, this.displayMode);
    if (renderedHtml !== null) container.innerHTML = renderedHtml;
    else container.textContent = this.rawSlice || this.latex;

    container.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      let liveFrom = this.fallbackFrom;
      let domPos = -1;
      try {
        domPos = view.posAtDOM(container);
      } catch (_err) {
        domPos = -1;
      }
      if (domPos >= 0) liveFrom = domPos;
      const docLen = view.state.doc.length;
      const liveTo = Math.min(docLen, liveFrom + this.rawLength);
      const targetPos = Math.max(0, Math.min(liveTo, docLen, Math.max(liveFrom, liveFrom + (this.displayMode ? 2 : 1))));
      view.dispatch({ selection: { anchor: targetPos, head: targetPos }, scrollIntoView: true });
      view.focus();
    });

    return container;
  }
}

// ── Math Scanner ──────────────────────────────────────────────────────────────

export interface MathSpan {
  readonly formula: string;
  readonly displayMode: boolean;
  readonly from: number;
  readonly to: number;
}

const DISPLAY_DOLLAR_REGEX = /(?<!(?<!\\)(?:\\\\)*\\)\$\$([\s\S]*?)(?<!(?<!\\)(?:\\\\)*\\)\$\$/g;
const BRACKET_MATH_REGEX = /(?<!(?<!\\)(?:\\\\)*\\)\\\[([\s\S]*?)(?<!(?<!\\)(?:\\\\)*\\)\\\]/g;
const ENV_MATH_REGEX = /\\begin\{(equation\*?|align\*?|gather\*?|multline\*?)\}([\s\S]*?)\\end\{\1\}/g;
const INLINE_DOLLAR_REGEX = /(?<!(?<!\\)(?:\\\\)*\\|\$)\$(?!\$)([^$\n]+?)(?<!(?<!\\)(?:\\\\)*\\|\$)\$(?!\$)/g;
const PAREN_MATH_REGEX = /(?<!(?<!\\)(?:\\\\)*\\)\\\(([\s\S]*?)(?<!(?<!\\)(?:\\\\)*\\)\\\)/g;
const CE_PREFIX_REGEX = /\\ce\{/g;
const VERBATIM_ENV_REGEX =
  /\\begin\{(verbatim\*?|lstlisting|minted|Verbatim|alltt)\}[\s\S]*?\\end\{\1\}/g;
const INLINE_VERB_REGEX = /\\verb\*?([^a-zA-Z\s])[^\n]*?\1/g;

function maskVerbatimPreservingOffsets(text: string): string {
  if (text.indexOf('\\begin{') === -1 && text.indexOf('\\verb') === -1) return text;
  const blank = (m: string) => m.replace(/[^\n]/g, ' ');
  return text.replace(VERBATIM_ENV_REGEX, blank).replace(INLINE_VERB_REGEX, blank);
}

function buildMonotonicOuterSpans(sortedByFrom: readonly MathSpan[]): MathSpan[] {
  if (sortedByFrom.length <= 1) return [...sortedByFrom];
  const outer: MathSpan[] = [];
  let maxTo = -1;
  for (const span of sortedByFrom) {
    if (span.to > maxTo) {
      outer.push(span);
      maxTo = span.to;
    }
  }
  return outer;
}

function isContainedInMonotonicSpans(outer: readonly MathSpan[], from: number, to: number): boolean {
  let lo = 0, hi = outer.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (outer[mid]!.from <= from) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && outer[lo - 1]!.to >= to;
}

function overlapsMonotonicSpans(outer: readonly MathSpan[], from: number, to: number): boolean {
  let lo = 0, hi = outer.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (outer[mid]!.from < to) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && outer[lo - 1]!.to > from;
}

function mergeSortedSpans(a: readonly MathSpan[], b: readonly MathSpan[]): MathSpan[] {
  if (a.length === 0) return [...b];
  if (b.length === 0) return [...a];
  const merged = new Array<MathSpan>(a.length + b.length);
  let i = 0, j = 0, k = 0;
  while (i < a.length && j < b.length) {
    merged[k++] = a[i]!.from <= b[j]!.from ? a[i++]! : b[j++]!;
  }
  while (i < a.length) merged[k++] = a[i++]!;
  while (j < b.length) merged[k++] = b[j++]!;
  return merged;
}

export function findMathSpans(rawText: string, offset: number): MathSpan[] {
  const text = maskVerbatimPreservingOffsets(
    maskPathologicalLongLinesForMath(maskLatexCommentsPreservingOffsets(rawText)),
  );
  const hasDollar = text.indexOf('$') !== -1;
  const hasBackslash = text.indexOf('\\') !== -1;
  if (!hasDollar && !hasBackslash) return [];

  const displaySpans: MathSpan[] = [];
  let match: RegExpExecArray | null;

  if (hasDollar) {
    DISPLAY_DOLLAR_REGEX.lastIndex = 0;
    while ((match = DISPLAY_DOLLAR_REGEX.exec(text)) !== null) {
      displaySpans.push({ formula: match[1]!.trim(), displayMode: true, from: offset + match.index, to: offset + match.index + match[0].length });
    }
  }

  if (hasBackslash) {
    BRACKET_MATH_REGEX.lastIndex = 0;
    while ((match = BRACKET_MATH_REGEX.exec(text)) !== null) {
      displaySpans.push({ formula: match[1]!.trim(), displayMode: true, from: offset + match.index, to: offset + match.index + match[0].length });
    }
    if (text.indexOf('\\begin{') !== -1) {
      ENV_MATH_REGEX.lastIndex = 0;
      while ((match = ENV_MATH_REGEX.exec(text)) !== null) {
        const envName = match[1]!;
        const innerRaw = match[2]!.replace(/\\label\{[^}]*\}/g, '').trim();
        const katexFormula = envName.startsWith('align')
          ? `\\begin{aligned}\n${innerRaw}\n\\end{aligned}`
          : envName.startsWith('gather')
            ? `\\begin{gathered}\n${innerRaw}\n\\end{gathered}`
            : innerRaw;
        displaySpans.push({ formula: katexFormula, displayMode: true, from: offset + match.index, to: offset + match.index + match[0].length });
      }
    }
  }

  if (displaySpans.length > 1) displaySpans.sort((a, b) => a.from - b.from || b.to - a.to);
  const outerDisplaySpans = buildMonotonicOuterSpans(displaySpans);

  const inlineDollarSpans: MathSpan[] = [];
  if (hasDollar) {
    INLINE_DOLLAR_REGEX.lastIndex = 0;
    while ((match = INLINE_DOLLAR_REGEX.exec(text)) !== null) {
      const from = offset + match.index;
      const to = from + match[0].length;
      if (!isContainedInMonotonicSpans(outerDisplaySpans, from, to)) {
        inlineDollarSpans.push({ formula: match[1]!.trim(), displayMode: false, from, to });
      }
    }
  }

  const parenSpans: MathSpan[] = [];
  if (hasBackslash && text.indexOf('\\(') !== -1) {
    PAREN_MATH_REGEX.lastIndex = 0;
    while ((match = PAREN_MATH_REGEX.exec(text)) !== null) {
      const from = offset + match.index;
      const to = from + match[0].length;
      if (!isContainedInMonotonicSpans(outerDisplaySpans, from, to) && !overlapsMonotonicSpans(inlineDollarSpans, from, to)) {
        parenSpans.push({ formula: match[1]!.trim(), displayMode: false, from, to });
      }
    }
  }

  let inlineSpans = mergeSortedSpans(inlineDollarSpans, parenSpans);
  if (hasBackslash && text.indexOf('\\ce{') !== -1) {
    const outerInlineSpans = buildMonotonicOuterSpans(inlineSpans);
    const ceSpans: MathSpan[] = [];
    CE_PREFIX_REGEX.lastIndex = 0;
    while ((match = CE_PREFIX_REGEX.exec(text)) !== null) {
      const openBrace = match.index + match[0].length - 1;
      const closeBrace = findMatchingBrace(text, openBrace);
      if (closeBrace === null) continue;
      const from = offset + match.index;
      const to = offset + closeBrace + 1;
      CE_PREFIX_REGEX.lastIndex = closeBrace + 1;
      if (!overlapsMonotonicSpans(outerDisplaySpans, from, to) && !overlapsMonotonicSpans(outerInlineSpans, from, to)) {
        ceSpans.push({ formula: text.slice(match.index, closeBrace + 1), displayMode: false, from, to });
      }
    }
    if (ceSpans.length > 0) inlineSpans = mergeSortedSpans(inlineSpans, ceSpans);
  }

  return mergeSortedSpans(displaySpans, inlineSpans);
}

// ── Visual Math Theme ─────────────────────────────────────────────────────────

const visualMathTheme = EditorView.theme({
  '.cm-visual-math-inline': {
    display: 'inline-block', padding: '0 3px', margin: '0 1px', borderRadius: '4px', cursor: 'pointer',
    backgroundColor: 'color-mix(in srgb, var(--muted) 60%, transparent)',
    border: '1px solid transparent', verticalAlign: 'baseline',
    '&:hover': {
      backgroundColor: 'var(--muted)',
      borderColor: 'var(--border)',
    },
    '&:focus-visible': { outline: '1.5px solid var(--ring)', outlineOffset: '1px' },
  },
  '.cm-visual-math-display': {
    display: 'flex', justifyContent: 'center', padding: '12px 16px', margin: '8px 0', borderRadius: '6px',
    maxWidth: '100%', overflowX: 'auto', boxSizing: 'border-box',
    cursor: 'pointer', backgroundColor: 'color-mix(in srgb, var(--muted) 35%, transparent)',
    border: '1px solid var(--border)',
    '&:hover': {
      backgroundColor: 'color-mix(in srgb, var(--muted) 60%, transparent)',
      borderColor: 'color-mix(in srgb, var(--foreground) 25%, transparent)',
    },
    '&:focus-visible': { outline: '1.5px solid var(--ring)', outlineOffset: '1px' },
  },
});

// ── StateField (Incremental ChangeSet & O(log M) Selection-Delta State) ────

interface ActiveMathSpan extends MathSpan {
  readonly rawSlice: string;
  readonly startLine: number;
  readonly multiline: boolean;
  readonly dirty?: boolean;
}

interface VisualMathState {
  readonly decorations: DecorationSet;
  readonly spans: readonly ActiveMathSpan[];
  readonly preambleEndPos: number;
  readonly revealedIndices: readonly number[];
}

const MATH_TRIGGER_RE =
  /\$|\\\[|\\\]|\\\(|\\\)|\\(?:begin|end)\{|\\ce\{|\\begin\{document\}/;

function createMathRangeDecoration(span: ActiveMathSpan) {
  return Decoration.replace({
    widget: new KaTeXWidget(
      span.formula,
      span.displayMode,
      span.rawSlice,
      span.startLine,
      span.from,
    ),
    ...(span.multiline ? { block: true } : {}),
  }).range(span.from, span.to);
}

function findTouchingSpanIndices(
  spans: readonly ActiveMathSpan[],
  selFrom: number,
  selTo: number,
): number[] {
  if (spans.length === 0) return [];
  let lo = 0;
  let hi = spans.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (spans[mid]!.to < selFrom) lo = mid + 1;
    else hi = mid;
  }
  const indices: number[] = [];
  for (let i = lo; i < spans.length; i++) {
    const span = spans[i]!;
    if (span.from > selTo) break;
    if (selFrom <= span.to && selTo >= span.from) indices.push(i);
  }
  return indices;
}

function sameNumberArray(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function applySelectionRevealDelta(
  decorations: DecorationSet,
  spans: readonly ActiveMathSpan[],
  prevRevealed: readonly number[],
  nextRevealed: readonly number[],
): DecorationSet {
  if (sameNumberArray(prevRevealed, nextRevealed)) return decorations;

  const prevSet = new Set(prevRevealed);
  const nextSet = new Set(nextRevealed);
  const toAdd = [];
  for (const idx of prevRevealed) {
    if (!nextSet.has(idx) && spans[idx]) toAdd.push(createMathRangeDecoration(spans[idx]!));
  }

  const removeByFrom = new Map<number, number>();
  let minRemoveFrom = Infinity;
  let maxRemoveTo = -1;
  for (const idx of nextRevealed) {
    if (!prevSet.has(idx) && spans[idx]) {
      const s = spans[idx]!;
      removeByFrom.set(s.from, s.to);
      if (s.from < minRemoveFrom) minRemoveFrom = s.from;
      if (s.to > maxRemoveTo) maxRemoveTo = s.to;
    }
  }

  if (toAdd.length === 0 && removeByFrom.size === 0) return decorations;

  return decorations.update({
    ...(toAdd.length > 0 ? { add: toAdd, sort: true } : {}),
    ...(removeByFrom.size > 0
      ? {
          filterFrom: minRemoveFrom,
          filterTo: maxRemoveTo,
          filter: (from, to) => removeByFrom.get(from) !== to,
        }
      : {}),
  });
}

function computeFullMathState(state: EditorState): VisualMathState {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = state.doc;
  const selection = state.selection.main;

  if (doc.length === 0) {
    return { decorations: builder.finish(), spans: [], preambleEndPos: 0, revealedIndices: [] };
  }

  const beginLine = findBeginDocumentLine(doc);
  const preambleEndPos = beginLine ? beginLine.to : 0;
  const bodySlice = doc.sliceString(preambleEndPos);
  const rawSpans = findMathSpans(bodySlice, preambleEndPos);
  rawSpans.sort((a, b) => a.from - b.from);

  const activeSpans: ActiveMathSpan[] = [];
  const revealedIndices: number[] = [];
  let lastTo = -1;

  for (const span of rawSpans) {
    if (span.from < preambleEndPos || span.from < lastTo || !span.formula) {
      continue;
    }
    lastTo = span.to;

    const startLine = doc.lineAt(span.from).number;
    const endLine = doc.lineAt(span.to).number;
    const rawSlice = bodySlice.slice(span.from - preambleEndPos, span.to - preambleEndPos);
    const entry: ActiveMathSpan = {
      ...span,
      rawSlice,
      startLine,
      multiline: startLine !== endLine,
    };
    const spanIndex = activeSpans.length;
    activeSpans.push(entry);

    if (selection.from <= span.to && selection.to >= span.from) {
      revealedIndices.push(spanIndex);
      continue;
    }

    builder.add(
      entry.from,
      entry.to,
      Decoration.replace({
        widget: new KaTeXWidget(
          entry.formula,
          entry.displayMode,
          entry.rawSlice,
          entry.startLine,
          entry.from,
        ),
        ...(entry.multiline ? { block: true } : {}),
      }),
    );
  }

  return {
    decorations: builder.finish(),
    spans: activeSpans,
    preambleEndPos,
    revealedIndices,
  };
}

const visualMathField = StateField.define<VisualMathState>({
  create(state) {
    return computeFullMathState(state);
  },
  update(prev, tr) {
    if (!tr.docChanged && !tr.selection) return prev;

    if (!tr.docChanged) {
      const sel = tr.state.selection.main;
      const nextRevealed = findTouchingSpanIndices(prev.spans, sel.from, sel.to);
      if (sameNumberArray(prev.revealedIndices, nextRevealed)) return prev;
      // If leaving a span that was edited incrementally, re-parse once so KaTeX reflects the new formula.
      const nextSet = new Set(nextRevealed);
      for (const idx of prev.revealedIndices) {
        if (!nextSet.has(idx) && prev.spans[idx]?.dirty) {
          return computeFullMathState(tr.state);
        }
      }
      return {
        decorations: applySelectionRevealDelta(
          prev.decorations,
          prev.spans,
          prev.revealedIndices,
          nextRevealed,
        ),
        spans: prev.spans,
        preambleEndPos: prev.preambleEndPos,
        revealedIndices: nextRevealed,
      };
    }

    // Fast path 1: Typing strictly inside a single currently-revealed math span without delimiter/trigger chars.
    // Avoids O(N) full-document regex scans on every keystroke while editing an equation.
    if (prev.revealedIndices.length === 1) {
      const revealedIdx = prev.revealedIndices[0]!;
      const revealedSpan = prev.spans[revealedIdx];
      if (revealedSpan) {
        let strictlyInside = true;
        let touched = false;
        tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
          touched = true;
          if (fromA <= revealedSpan.from + 1 || toA >= revealedSpan.to - 1) {
            strictlyInside = false;
            return;
          }
          const deletedText = tr.startState.sliceDoc(fromA, toA);
          const insertedText = inserted.toString();
          if (MATH_TRIGGER_RE.test(deletedText) || MATH_TRIGGER_RE.test(insertedText)) {
            strictlyInside = false;
          }
        });
        if (touched && strictlyInside) {
          const shiftedSpans: ActiveMathSpan[] = prev.spans.map((span, idx) => {
            if (idx < revealedIdx) return span;
            if (idx === revealedIdx) {
              return {
                ...span,
                from: tr.changes.mapPos(span.from, -1),
                to: tr.changes.mapPos(span.to, 1),
                dirty: true,
              };
            }
            return {
              ...span,
              from: tr.changes.mapPos(span.from),
              to: tr.changes.mapPos(span.to),
            };
          });
          const sel = tr.state.selection.main;
          const nextRevealed = findTouchingSpanIndices(shiftedSpans, sel.from, sel.to);
          if (sameNumberArray(prev.revealedIndices, nextRevealed)) {
            return {
              decorations: prev.decorations.map(tr.changes),
              spans: shiftedSpans,
              preambleEndPos: prev.preambleEndPos > 0 ? tr.changes.mapPos(prev.preambleEndPos, 1) : 0,
              revealedIndices: nextRevealed,
            };
          }
        }
      }
    }

    if (
      isSafeIncrementalDocTransaction(
        tr,
        MATH_TRIGGER_RE,
        (fromA, toA) => findTouchingSpanIndices(prev.spans, fromA, toA).length > 0,
      )
    ) {
      let minChangePos = Infinity;
      tr.changes.iterChangedRanges((fromA) => {
        if (fromA < minChangePos) minChangePos = fromA;
      });

      const shiftedSpans: ActiveMathSpan[] =
        prev.spans.length === 0
          ? []
          : prev.spans.map((span) =>
              span.to < minChangePos
                ? span
                : {
                    ...span,
                    from: tr.changes.mapPos(span.from),
                    to: tr.changes.mapPos(span.to),
                  },
            );

      const mappedDecorations = prev.decorations.map(tr.changes);
      const sel = tr.state.selection.main;
      const nextRevealed = findTouchingSpanIndices(shiftedSpans, sel.from, sel.to);
      return {
        decorations: applySelectionRevealDelta(
          mappedDecorations,
          shiftedSpans,
          prev.revealedIndices,
          nextRevealed,
        ),
        spans: shiftedSpans,
        preambleEndPos: prev.preambleEndPos > 0 ? tr.changes.mapPos(prev.preambleEndPos, 1) : 0,
        revealedIndices: nextRevealed,
      };
    }

    return computeFullMathState(tr.state);
  },
  provide: (f) => EditorView.decorations.from(f, (s) => s.decorations),
});

export const latexVisualMath = (): Extension => [
  visualMathField,
  EditorView.atomicRanges.of(
    (view) => view.state.field(visualMathField, false)?.decorations ?? Decoration.none,
  ),
  visualMathTheme,
];
