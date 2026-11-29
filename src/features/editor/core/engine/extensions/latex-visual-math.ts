/**
 * latex-visual-math.ts
 *
 * CodeMirror 6 Visual Mode KaTeX Math Widget Extension.
 * Location: `frontend/src/features/editor/engines/extensions/latex-visual-math.ts`
 *
 * Replaces inline and display LaTeX math with live rendered KaTeX widgets.
 * Seamless click-to-edit: Clicking any rendered math widget immediately reveals
 * the raw LaTeX text and positions the cursor for instant typing.
 */

import {
  Decoration,
  type DecorationSet,
  EditorView,
  WidgetType,
} from '@codemirror/view';
import {
  EditorState,
  RangeSetBuilder,
  StateField,
  type Extension,
} from '@codemirror/state';
import katex from 'katex';
import 'katex/contrib/mhchem';
import { memoryGovernor } from '@/shared/lib/memory-governor';
import { findMatchingBrace } from './latex-visual-headings';
import {
  findBeginDocumentLine,
  isSafeIncrementalDocTransaction,
} from './latex-extension-utils';

// ── KaTeX Render Cache (LRU) ──────────────────────────────────────────────────

const KATEX_CACHE_MAX = memoryGovernor.getBudget().maxKatexCacheEntries;
const katexHtmlCache = new Map<string, string>();

export function clearKaTeXRenderCache(): void {
  katexHtmlCache.clear();
}

export function getKaTeXRenderCacheSize(): number {
  return katexHtmlCache.size;
}

function renderKaTeXCached(formula: string, displayMode: boolean): string | null {
  if (!formula || !formula.trim()) return null;
  const key = `${displayMode ? 'D:' : 'I:'}${formula}`;
  const cached = katexHtmlCache.get(key);
  if (cached !== undefined) {
    // Refresh LRU order
    katexHtmlCache.delete(key);
    katexHtmlCache.set(key, cached);
    return cached;
  }
  try {
    const html = katex.renderToString(formula, {
      displayMode,
      throwOnError: true,
      output: 'htmlAndMathml',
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

// ── KaTeX Math Widget ─────────────────────────────────────────────────────────

class KaTeXWidget extends WidgetType {
  public readonly rawLength: number;

  constructor(
    public readonly formula: string,
    public readonly displayMode: boolean,
    private readonly fallbackFrom: number,
    fallbackTo: number,
  ) {
    super();
    this.rawLength = Math.max(0, fallbackTo - fallbackFrom);
  }

  override eq(other: KaTeXWidget): boolean {
    return (
      this.formula === other.formula &&
      this.displayMode === other.displayMode &&
      this.rawLength === other.rawLength
    );
  }

  override ignoreEvent(event: Event): boolean {
    // Intercept click to place cursor inside the math formula
    return event.type !== 'click';
  }

  toDOM(view: EditorView): HTMLElement {
    const container = document.createElement(this.displayMode ? 'div' : 'span');
    container.className = this.displayMode
      ? 'cm-visual-math-display'
      : 'cm-visual-math-inline';
    container.title = 'Click to edit LaTeX formula';

    const renderedHtml = renderKaTeXCached(this.formula, this.displayMode);
    if (renderedHtml !== null) {
      container.innerHTML = renderedHtml;
    } else {
      container.textContent = this.formula;
    }

    container.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      let liveFrom = this.fallbackFrom;
      let domPos = -1;
      try {
        domPos = view.posAtDOM(container);
      } catch (_err) {
        // Fallback to initial offset if DOM node is detaching
      }
      if (domPos >= 0) liveFrom = domPos;
      const docLen = view.state.doc.length;
      const liveTo = Math.min(docLen, liveFrom + this.rawLength);
      const targetPos = Math.max(
        0,
        Math.min(liveTo, docLen, Math.max(liveFrom, liveFrom + (this.displayMode ? 2 : 1))),
      );
      view.dispatch({
        selection: { anchor: targetPos, head: targetPos },
        scrollIntoView: true,
      });
      view.focus();
    });

    return container;
  }
}

// ── Math Scanner ──────────────────────────────────────────────────────────────

interface MathSpan {
  readonly formula: string;
  readonly displayMode: boolean;
  readonly from: number;
  readonly to: number;
}

const DISPLAY_DOLLAR_REGEX = /(?<!\\)\$\$([\s\S]*?)(?<!\\)\$\$/g;
const BRACKET_MATH_REGEX = /(?<!\\)\\\[([\s\S]*?)(?<!\\)\\\]/g;
const ENV_MATH_REGEX = /\\begin\{(equation\*?|align\*?|gather\*?|multline\*?)\}([\s\S]*?)\\end\{\1\}/g;
const INLINE_DOLLAR_REGEX = /(?<!\\|\$)\$(?!\$)([^$\n]+?)(?<!\\|\$)\$(?!\$)/g;
const CE_PREFIX_REGEX = /\\ce\{/g;

/**
 * Replaces unescaped `% ...` LaTeX line comments with equal-length spaces so
 * regex offsets remain 1:1 with the source slice while commented-out math is skipped.
 */
function maskLatexCommentsPreservingOffsets(text: string): string {
  if (text.indexOf('%') === -1) return text;
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '%') {
      let backslashes = 0;
      for (let j = i - 1; j >= 0 && text[j] === '\\'; j--) {
        backslashes++;
      }
      if (backslashes % 2 === 0) {
        const lineEnd = text.indexOf('\n', i);
        const end = lineEnd === -1 ? text.length : lineEnd;
        out += ' '.repeat(end - i);
        i = end;
        continue;
      }
    }
    out += text[i];
    i++;
  }
  return out;
}

function findMathSpans(rawText: string, offset: number): MathSpan[] {
  const spans: MathSpan[] = [];
  const text = maskLatexCommentsPreservingOffsets(rawText);
  const hasDollar = text.indexOf('$') !== -1;
  const hasBackslash = text.indexOf('\\') !== -1;

  if (!hasDollar && !hasBackslash) {
    return spans;
  }

  let match: RegExpExecArray | null;

  // 1. Double dollar $$ ... $$
  if (hasDollar) {
    DISPLAY_DOLLAR_REGEX.lastIndex = 0;
    while ((match = DISPLAY_DOLLAR_REGEX.exec(text)) !== null) {
      spans.push({
        formula: match[1].trim(),
        displayMode: true,
        from: offset + match.index,
        to: offset + match.index + match[0].length,
      });
    }
  }

  // 2. Bracket math \[ ... \] & 3. Environment math \begin{equation} ... \end{equation}
  if (hasBackslash) {
    BRACKET_MATH_REGEX.lastIndex = 0;
    while ((match = BRACKET_MATH_REGEX.exec(text)) !== null) {
      spans.push({
        formula: match[1].trim(),
        displayMode: true,
        from: offset + match.index,
        to: offset + match.index + match[0].length,
      });
    }

    if (text.indexOf('\\begin{') !== -1) {
      ENV_MATH_REGEX.lastIndex = 0;
      while ((match = ENV_MATH_REGEX.exec(text)) !== null) {
        const envName = match[1];
        const innerRaw = match[2].replace(/\\label\{[^}]*\}/g, '').trim();
        let katexFormula = innerRaw;
        if (envName.startsWith('align')) {
          katexFormula = `\\begin{aligned}\n${innerRaw}\n\\end{aligned}`;
        } else if (envName.startsWith('gather')) {
          katexFormula = `\\begin{gathered}\n${innerRaw}\n\\end{gathered}`;
        }
        spans.push({
          formula: katexFormula,
          displayMode: true,
          from: offset + match.index,
          to: offset + match.index + match[0].length,
        });
      }
    }
  }

  // 4. Single dollar $ ... $ (exclude $$ ... $$)
  if (hasDollar) {
    INLINE_DOLLAR_REGEX.lastIndex = 0;
    while ((match = INLINE_DOLLAR_REGEX.exec(text)) !== null) {
      const from = offset + match.index;
      const to = from + match[0].length;
      // Ensure this span doesn't overlap with any display spans
      const overlaps = spans.some((s) => s.from <= from && s.to >= to);
      if (!overlaps) {
        spans.push({
          formula: match[1].trim(),
          displayMode: false,
          from,
          to,
        });
      }
    }
  }

  // 5. Standalone mhchem chemical formulas \ce{...} outside math spans
  if (hasBackslash && text.indexOf('\\ce{') !== -1) {
    CE_PREFIX_REGEX.lastIndex = 0;
    while ((match = CE_PREFIX_REGEX.exec(text)) !== null) {
      const openBrace = match.index + match[0].length - 1;
      const closeBrace = findMatchingBrace(text, openBrace);
      if (closeBrace === null) continue;
      const from = offset + match.index;
      const to = offset + closeBrace + 1;
      CE_PREFIX_REGEX.lastIndex = closeBrace + 1;
      const overlaps = spans.some((s) => from < s.to && to > s.from);
      if (!overlaps) {
        spans.push({
          formula: text.slice(match.index, closeBrace + 1),
          displayMode: false,
          from,
          to,
        });
      }
    }
  }

  return spans;
}

// ── Visual Math Theme ─────────────────────────────────────────────────────────

const visualMathTheme = EditorView.theme({
  '.cm-visual-math-inline': {
    display: 'inline-block',
    padding: '0 3px',
    margin: '0 1px',
    borderRadius: '4px',
    cursor: 'pointer',
    backgroundColor: 'color-mix(in srgb, var(--primary) 5%, transparent)',
    border: '1px solid transparent',
    verticalAlign: 'baseline',
    '&:hover': {
      backgroundColor: 'color-mix(in srgb, var(--primary) 10%, transparent)',
      borderColor: 'color-mix(in srgb, var(--primary) 28%, transparent)',
    },
    '&:focus-visible': {
      outline: '1.5px solid var(--primary)',
      outlineOffset: '1px',
    },
  },
  '.cm-visual-math-display': {
    display: 'flex',
    justifyContent: 'center',
    padding: '12px 16px',
    margin: '8px 0',
    borderRadius: '6px',
    cursor: 'pointer',
    backgroundColor: 'color-mix(in srgb, var(--primary) 3%, transparent)',
    border: '1px solid var(--border-subtle)',
    '&:hover': {
      backgroundColor: 'color-mix(in srgb, var(--primary) 7%, transparent)',
      borderColor: 'color-mix(in srgb, var(--primary) 30%, transparent)',
    },
    '&:focus-visible': {
      outline: '1.5px solid var(--primary)',
      outlineOffset: '1px',
    },
  },
});

// ── StateField (Incremental ChangeSet & O(log M) Selection-Delta State) ────

interface ActiveMathSpan extends MathSpan {
  readonly multiline: boolean;
}

interface VisualMathState {
  readonly decorations: DecorationSet;
  readonly spans: readonly ActiveMathSpan[];
  readonly preambleEndPos: number;
  readonly revealedIndices: readonly number[];
}

const MATH_TRIGGER_RE =
  /\$|\\\[|\\\]|\\(?:begin|end)\{|\\ce\{|\\begin\{document\}/;

function createMathRangeDecoration(span: ActiveMathSpan) {
  return Decoration.replace({
    widget: new KaTeXWidget(span.formula, span.displayMode, span.from, span.to),
    ...(span.multiline ? { block: true } : {}),
  }).range(span.from, span.to);
}

/**
 * Binary search O(log M + k) for non-overlapping sorted spans touching `[selFrom, selTo]`.
 */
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
    if (spans[mid]!.to < selFrom) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const indices: number[] = [];
  for (let i = lo; i < spans.length; i++) {
    const span = spans[i]!;
    if (span.from > selTo) break;
    if (selFrom <= span.to && selTo >= span.from) {
      indices.push(i);
    }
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
  if (sameNumberArray(prevRevealed, nextRevealed)) {
    return decorations;
  }

  const prevSet = new Set(prevRevealed);
  const nextSet = new Set(nextRevealed);
  const toAdd = [];
  for (const idx of prevRevealed) {
    if (!nextSet.has(idx) && spans[idx]) {
      toAdd.push(createMathRangeDecoration(spans[idx]!));
    }
  }

  const removeRanges: Array<{ from: number; to: number }> = [];
  let minRemoveFrom = Infinity;
  let maxRemoveTo = -1;
  for (const idx of nextRevealed) {
    if (!prevSet.has(idx) && spans[idx]) {
      const s = spans[idx]!;
      removeRanges.push({ from: s.from, to: s.to });
      if (s.from < minRemoveFrom) minRemoveFrom = s.from;
      if (s.to > maxRemoveTo) maxRemoveTo = s.to;
    }
  }

  if (toAdd.length === 0 && removeRanges.length === 0) {
    return decorations;
  }

  return decorations.update({
    ...(toAdd.length > 0 ? { add: toAdd, sort: true } : {}),
    ...(removeRanges.length > 0
      ? {
          filterFrom: minRemoveFrom,
          filterTo: maxRemoveTo,
          filter: (from, to) => !removeRanges.some((r) => r.from === from && r.to === to),
        }
      : {}),
  });
}

function computeFullMathState(state: EditorState): VisualMathState {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = state.doc;
  const selection = state.selection.main;

  if (doc.length === 0) {
    return {
      decorations: builder.finish(),
      spans: [],
      preambleEndPos: 0,
      revealedIndices: [],
    };
  }

  const beginLine = findBeginDocumentLine(doc);
  const preambleEndPos = beginLine ? beginLine.to : 0;
  const rawSpans = findMathSpans(doc.sliceString(preambleEndPos), preambleEndPos);
  rawSpans.sort((a, b) => a.from - b.from);

  const activeSpans: ActiveMathSpan[] = [];
  const revealedIndices: number[] = [];
  let lastTo = -1;

  for (const span of rawSpans) {
    if (span.from < preambleEndPos || span.from < lastTo) {
      continue;
    }
    if (!span.formula || renderKaTeXCached(span.formula, span.displayMode) === null) {
      continue;
    }
    lastTo = span.to;

    const multiline = doc.lineAt(span.from).number !== doc.lineAt(span.to).number;
    const entry: ActiveMathSpan = {
      ...span,
      multiline,
    };
    const spanIndex = activeSpans.length;
    activeSpans.push(entry);

    const cursorInside = selection.from <= span.to && selection.to >= span.from;
    if (cursorInside) {
      revealedIndices.push(spanIndex);
      continue;
    }

    builder.add(
      entry.from,
      entry.to,
      Decoration.replace({
        widget: new KaTeXWidget(entry.formula, entry.displayMode, entry.from, entry.to),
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

function canMapMathIncrementally(
  prev: VisualMathState,
  tr: Parameters<Parameters<typeof StateField.define<VisualMathState>>[0]['update']>[1],
): boolean {
  return isSafeIncrementalDocTransaction(
    tr,
    MATH_TRIGGER_RE,
    (fromA, toA) => findTouchingSpanIndices(prev.spans, fromA, toA).length > 0,
  );
}

const visualMathField = StateField.define<VisualMathState>({
  create(state) {
    return computeFullMathState(state);
  },
  update(prev, tr) {
    if (!tr.docChanged && !tr.selection) {
      return prev;
    }

    // Fast path 1: Pure cursor / selection movement (O(log M) binary search, 0 regexes)
    if (!tr.docChanged) {
      const sel = tr.state.selection.main;
      const nextRevealed = findTouchingSpanIndices(prev.spans, sel.from, sel.to);
      if (sameNumberArray(prev.revealedIndices, nextRevealed)) {
        return prev;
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

    // Fast path 2: Prose edit outside math spans & math delimiters (O(log N) ChangeSet mapping)
    if (canMapMathIncrementally(prev, tr)) {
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
      const finalDecorations = applySelectionRevealDelta(
        mappedDecorations,
        shiftedSpans,
        prev.revealedIndices,
        nextRevealed,
      );

      return {
        decorations: finalDecorations,
        spans: shiftedSpans,
        preambleEndPos:
          prev.preambleEndPos > 0 ? tr.changes.mapPos(prev.preambleEndPos, 1) : 0,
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
