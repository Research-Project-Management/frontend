/**
 * gutter-primitives.ts
 *
 * Reusable GoF Gutter Design Pattern Primitives (Core Engines Layer):
 * 1. Flyweight (`getGutterClassMarker`): Pools immutable `GutterMarker` instances by CSS class
 *    so `gutterLineClass` decorations share singleton markers across thousands of lines.
 * 2. Prototype (`cloneFoldMarkerDOM`): Builds open/closed SVG chevron prototypes once per Document
 *    and clones via `cloneNode(true)` instead of re-parsing `innerHTML` per foldable line.
 * 3. Decorator (`createFoldAwareMarkerFilter` / `projectLineThroughFolds`): Composable fold-rollup
 *    projection wrapping `@codemirror/lint` `DiagnosticFilter` and Review gutter line mappers.
 * 4. State (`attachLineDragSelection`): Encapsulates `Idle -> Dragging -> Disposed` pointer state
 *    for Overleaf-style click, Shift+click, and vertical drag multi-line selection on `lineNumbers`.
 */

import { foldedRanges } from '@codemirror/language';
import type { Diagnostic } from '@codemirror/lint';
import { EditorSelection, type EditorState, type Text } from '@codemirror/state';
import { type EditorView, GutterMarker } from '@codemirror/view';

export type DiagnosticMarkerFilter = (
  diagnostics: readonly Diagnostic[],
  state: EditorState,
) => Diagnostic[];

// ─── 1. FLYWEIGHT PATTERN: Pooled CSS-Class GutterMarkers ───────────────────

class CssClassGutterMarker extends GutterMarker {
  constructor(override readonly elementClass: string) {
    super();
  }

  override eq(other: GutterMarker): boolean {
    return (
      other instanceof CssClassGutterMarker &&
      other.elementClass === this.elementClass
    );
  }
}

const gutterClassFlyweightPool = new Map<string, GutterMarker>();

export function getGutterClassMarker(className: string): GutterMarker {
  let marker = gutterClassFlyweightPool.get(className);
  if (!marker) {
    marker = new CssClassGutterMarker(className);
    gutterClassFlyweightPool.set(className, marker);
  }
  return marker;
}

// ─── 2. PROTOTYPE PATTERN: Cached SVG Fold Chevron Templates ────────────────

interface FoldChevronPair {
  readonly open: HTMLElement;
  readonly closed: HTMLElement;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const foldPrototypeByDoc = new WeakMap<Document, FoldChevronPair>();

function buildChevronPrototype(doc: Document, open: boolean): HTMLElement {
  const marker = doc.createElement('span');
  marker.className = `cm-fold-marker ${open ? 'cm-fold-open' : 'cm-fold-closed'}`;
  marker.setAttribute('aria-label', open ? 'Fold line' : 'Unfold line');
  marker.title = open ? 'Fold line' : 'Unfold line';

  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '10');
  svg.setAttribute('height', '10');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('class', 'cm-fold-chevron');

  const polyline = doc.createElementNS(SVG_NS, 'polyline');
  polyline.setAttribute('points', open ? '6 9 12 15 18 9' : '9 18 15 12 9 6');
  svg.appendChild(polyline);
  marker.appendChild(svg);
  return marker;
}

export function cloneFoldMarkerDOM(open: boolean, doc?: Document): HTMLElement {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!targetDoc) {
    throw new Error('createFoldMarkerDOM requires a browser DOM environment');
  }

  let pair = foldPrototypeByDoc.get(targetDoc);
  if (!pair) {
    pair = {
      open: buildChevronPrototype(targetDoc, true),
      closed: buildChevronPrototype(targetDoc, false),
    };
    foldPrototypeByDoc.set(targetDoc, pair);
  }

  return (open ? pair.open : pair.closed).cloneNode(true) as HTMLElement;
}

// ─── 3. DECORATOR PATTERN: Fold-Aware Gutter Projection ─────────────────────

function projectPosThroughFolds(state: EditorState, pos: number): number {
  const folds = foldedRanges(state);
  if (folds.size === 0) return pos;
  let projected = pos;
  folds.between(pos, pos, (foldFrom, foldTo) => {
    if (pos > foldFrom && pos <= foldTo && foldFrom < projected) {
      projected = foldFrom;
    }
  });
  return projected;
}

export function projectLineThroughFolds(state: EditorState, lineNumber: number): number {
  const doc = state.doc;
  const safeLine = Math.max(1, Math.min(lineNumber, doc.lines));
  const projectedPos = projectPosThroughFolds(state, doc.line(safeLine).from);
  return doc.lineAt(projectedPos).number;
}

/**
 * Decorator around `@codemirror/lint`'s `DiagnosticFilter`: projects diagnostics hidden inside
 * collapsed fold ranges onto the visible fold header line without mutating inline underlines.
 */
export function createFoldAwareMarkerFilter(
  innerFilter?: DiagnosticMarkerFilter,
): DiagnosticMarkerFilter {
  return (diagnostics: readonly Diagnostic[], state: EditorState): Diagnostic[] => {
    const base = innerFilter ? innerFilter(diagnostics, state) : diagnostics;
    if (base.length === 0 || foldedRanges(state).size === 0) {
      return [...base];
    }
    return base.map((diag) => {
      const projected = projectPosThroughFolds(state, diag.from);
      return projected === diag.from
        ? diag
        : { ...diag, from: projected, to: projected };
    });
  };
}

// ─── 4. STATE PATTERN: Line-Number Drag Selection Session ───────────────────

function computeLineSpanSelection(
  doc: Text,
  anchorLineFrom: number,
  anchorLineTo: number,
  headLineFrom: number,
  headLineTo: number,
) {
  const docLength = doc.length;
  if (headLineFrom >= anchorLineFrom) {
    return EditorSelection.range(
      Math.min(anchorLineFrom, docLength),
      Math.min(headLineTo + 1, docLength),
    );
  }
  return EditorSelection.range(
    Math.min(anchorLineTo + 1, docLength),
    Math.min(headLineFrom, docLength),
  );
}

class LineDragSelectionSession {
  private active = true;

  public static attach(
    view: EditorView,
    win: Window,
    anchorFrom: number,
    anchorTo: number,
  ): LineDragSelectionSession {
    return new LineDragSelectionSession(view, win, anchorFrom, anchorTo);
  }

  private constructor(
    private readonly view: EditorView,
    private readonly win: Window,
    private readonly anchorFrom: number,
    private readonly anchorTo: number,
  ) {
    this.win.addEventListener('mousemove', this.handleMove);
    this.win.addEventListener('mouseup', this.dispose);
    this.win.addEventListener('blur', this.dispose);
  }

  private readonly handleMove = (event: MouseEvent): void => {
    if (!this.active || (event.buttons & 1) === 0) {
      this.dispose();
      return;
    }
    const relY = event.clientY - this.view.documentTop;
    const targetBlock = this.view.lineBlockAtHeight(relY);
    const doc = this.view.state.doc;
    const headLine = doc.lineAt(Math.max(0, Math.min(targetBlock.from, doc.length)));

    this.view.dispatch({
      selection: computeLineSpanSelection(
        doc,
        this.anchorFrom,
        this.anchorTo,
        headLine.from,
        headLine.to,
      ),
      scrollIntoView: true,
    });
  };

  public readonly dispose = (): void => {
    if (!this.active) return;
    this.active = false;
    this.win.removeEventListener('mousemove', this.handleMove);
    this.win.removeEventListener('mouseup', this.dispose);
    this.win.removeEventListener('blur', this.dispose);
  };
}

export function handleLineNumberMouseDown(
  view: EditorView,
  lineFrom: number,
  event: Event,
): boolean {
  const mouseEvent = event as MouseEvent;
  if (mouseEvent.button !== 0) return false;
  mouseEvent.preventDefault();
  view.focus();

  const doc = view.state.doc;
  const startLine = doc.lineAt(Math.max(0, Math.min(lineFrom, doc.length)));

  if (mouseEvent.shiftKey) {
    const anchorLine = doc.lineAt(view.state.selection.main.anchor);
    view.dispatch({
      selection: computeLineSpanSelection(
        doc,
        anchorLine.from,
        anchorLine.to,
        startLine.from,
        startLine.to,
      ),
      scrollIntoView: true,
    });
    return true;
  }

  view.dispatch({
    selection: computeLineSpanSelection(
      doc,
      startLine.from,
      startLine.to,
      startLine.from,
      startLine.to,
    ),
    scrollIntoView: true,
  });

  const win = view.dom.ownerDocument.defaultView;
  if (win) {
    LineDragSelectionSession.attach(view, win, startLine.from, startLine.to);
  }
  return true;
}
