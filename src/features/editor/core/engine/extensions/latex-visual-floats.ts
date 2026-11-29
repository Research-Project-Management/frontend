/**
 * latex-visual-floats.ts
 *
 * CodeMirror 6 Visual Mode Floats Extension (Overleaf Visual Editor Parity).
 * - Renders unfocused `\begin{figure}...\end{figure}` blocks as clean preview cards
 *   showing image filename/path, options, caption, and label.
 * - Renders unfocused `\begin{table}...\end{table}` and standalone `\begin{tabular}`
 *   blocks as structured HTML tables preserving booktabs / bordered / minimal styling
 *   and column alignments (`l`, `c`, `r`).
 * - Lossless by construction: placing the cursor inside a float block (or clicking
 *   "Edit LaTeX" / double-clicking the card) immediately expands back to raw LaTeX.
 */

import {
  Decoration,
  type DecorationSet,
  EditorView,
  WidgetType,
} from '@codemirror/view';
import {
  RangeSetBuilder,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
} from '@codemirror/state';
import {
  generateLatexTable,
  parseLatexTabular,
  type TableAlignment,
  type TableGrid,
} from '@/features/editor/domain/latex/table-matrix';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import {
  clearVisualFigureBlobCache,
  getCachedFigureBlobUrl,
  getVisualFigureBlobCacheSize,
  loadAuthorizedImageBlobUrl,
  resolveProjectImageAssetUrl,
} from './latex-visual-floats.cache';
import {
  cacheFloatBlocksForDoc,
  findFloatBlocks,
  parseFigureMetadata,
  stripLatexLineComments,
  type FigureMetadata,
  type FloatBlockMatch,
} from './latex-visual-floats.parser';
import { cleanInlineLatexText } from './latex-visual-headings';
import { isSafeIncrementalDocTransaction } from './latex-extension-utils';

export {
  clearVisualFigureBlobCache,
  getVisualFigureBlobCacheSize,
  resolveProjectImageAssetUrl,
};

const revealFloatEffect = StateEffect.define<number | null>();

const revealedFloatPosField = StateField.define<number | null>({
  create() {
    return null;
  },
  update(value, tr) {
    let next = value;
    for (const effect of tr.effects) {
      if (effect.is(revealFloatEffect)) {
        next = effect.value;
      }
    }
    if (next !== null && tr.docChanged) {
      next = tr.changes.mapPos(next);
    }
    if (next !== null && tr.selection && !tr.effects.some((e) => e.is(revealFloatEffect))) {
      // Collapse back once cursor leaves the revealed float block
      const blocks = findFloatBlocks(tr.state.doc);
      const revealedBlock = blocks.find((b) => next! >= b.from && next! <= b.to);
      const sel = tr.state.selection.main;
      if (!revealedBlock || sel.from > revealedBlock.to || sel.to < revealedBlock.from) {
        return null;
      }
    }
    return next;
  },
});

function focusRawLatex(view: EditorView, pos: number): void {
  const safePos = Math.max(0, Math.min(pos, view.state.doc.length));
  view.dispatch({
    effects: revealFloatEffect.of(safePos),
    selection: { anchor: safePos },
    scrollIntoView: true,
  });
  view.focus();
}

function createEditableFloatCaption(
  captionText: string,
  readOnly: boolean,
  onCommit: (nextCaption: string) => void,
): HTMLDivElement {
  const captionEl = document.createElement('div');
  captionEl.className = 'cm-visual-float-caption';
  captionEl.textContent = captionText;
  if (!readOnly) {
    captionEl.contentEditable = 'true';
    captionEl.spellcheck = false;
    captionEl.title = 'Click to edit caption inline';
    const stopEvt = (e: Event) => e.stopPropagation();
    captionEl.addEventListener('mousedown', stopEvt);
    captionEl.addEventListener('click', stopEvt);
    captionEl.addEventListener('dblclick', stopEvt);
    captionEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        captionEl.blur();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        captionEl.textContent = captionText;
        captionEl.blur();
      }
    });
    captionEl.addEventListener('blur', () => {
      const nextCap = (captionEl.textContent ?? '').trim();
      if (nextCap && nextCap !== captionText) {
        onCommit(nextCap);
      }
    });
  }
  return captionEl;
}

function createImageSvgIcon(): SVGSVGElement {
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const rect = document.createElementNS(svgNs, 'rect');
  rect.setAttribute('x', '3');
  rect.setAttribute('y', '3');
  rect.setAttribute('width', '18');
  rect.setAttribute('height', '18');
  rect.setAttribute('rx', '2');

  const circle = document.createElementNS(svgNs, 'circle');
  circle.setAttribute('cx', '8.5');
  circle.setAttribute('cy', '8.5');
  circle.setAttribute('r', '1.5');

  const path = document.createElementNS(svgNs, 'polyline');
  path.setAttribute('points', '21 15 16 10 5 21');

  svg.append(rect, circle, path);
  return svg;
}

interface FloatCardShellOptions {
  readonly view: EditorView;
  readonly resolveRange: () => { from: number; to: number };
  readonly kindClass: string;
  readonly metaText?: string;
  readonly label?: string;
  readonly wizardButtonLabel?: string;
  readonly wizardButtonTitle?: string;
  readonly onWizardClick?: () => void;
}

function resolveLiveFloatRange(
  view: EditorView,
  cardEl: HTMLElement | null,
  fallbackFrom: number,
  blockLength: number,
): { from: number; to: number } {
  let from = fallbackFrom;
  if (cardEl && cardEl.isConnected) {
    let livePos = -1;
    try {
      livePos = view.posAtDOM(cardEl);
    } catch (_err) {
      // Fallback to initial offset when DOM node is detached
    }
    if (livePos >= 0) from = livePos;
  }
  const docLen = view.state.doc.length;
  const safeFrom = Math.max(0, Math.min(from, docLen));
  const safeTo = Math.max(safeFrom, Math.min(safeFrom + blockLength, docLen));
  return { from: safeFrom, to: safeTo };
}

function selectBlockAndOpenDialog(
  view: EditorView,
  blockFrom: number,
  blockTo: number,
  dialog: 'table-wizard' | 'figure-wizard',
  payload?: { initialTab?: string; initialLatex?: string },
): void {
  const docLen = view.state.doc.length;
  const safeFrom = Math.max(0, Math.min(blockFrom, docLen));
  const safeTo = Math.max(safeFrom, Math.min(blockTo, docLen));
  view.dispatch({
    selection: { anchor: safeFrom, head: safeTo },
    scrollIntoView: true,
  });
  editorCommandBus.dispatch({
    type: 'dialog:open',
    dialog,
    ...(payload ? { payload } : {}),
  });
}

function createFloatCardShell(opts: FloatCardShellOptions): {
  card: HTMLElement;
  body: HTMLElement;
} {
  const card = document.createElement('div');
  card.className = `cm-visual-float-card ${opts.kindClass}`;
  if (opts.label || opts.metaText) {
    card.title = [opts.label, opts.metaText].filter(Boolean).join(' · ');
  }
  card.addEventListener('dblclick', (e) => {
    e.preventDefault();
    e.stopPropagation();
    focusRawLatex(opts.view, opts.resolveRange().from);
  });

  const actions = document.createElement('div');
  actions.className = 'cm-visual-float-actions';

  if (opts.onWizardClick) {
    const wizardBtn = document.createElement('button');
    wizardBtn.type = 'button';
    wizardBtn.className = 'cm-visual-float-wizard-btn';
    wizardBtn.textContent = opts.wizardButtonLabel ?? 'Edit Table';
    wizardBtn.title = opts.wizardButtonTitle ?? 'Edit table';
    wizardBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      opts.onWizardClick!();
    });
    actions.appendChild(wizardBtn);
  }

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'cm-visual-float-edit-btn';
  editBtn.textContent = 'Edit LaTeX';
  editBtn.title = 'Edit raw LaTeX';
  editBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    focusRawLatex(opts.view, opts.resolveRange().from);
  });
  actions.appendChild(editBtn);

  const body = document.createElement('div');
  body.className = 'cm-visual-float-body';

  card.append(actions, body);
  return { card, body };
}

class FigureCardWidget extends WidgetType {
  private readonly rawKey: string;
  private readonly blockLength: number;

  constructor(
    private readonly fallbackFrom: number,
    fallbackTo: number,
    readonly meta: FigureMetadata,
  ) {
    super();
    this.blockLength = Math.max(0, fallbackTo - fallbackFrom);
    this.rawKey = JSON.stringify(meta);
  }

  override eq(other: WidgetType): boolean {
    return (
      other instanceof FigureCardWidget &&
      other.blockLength === this.blockLength &&
      other.rawKey === this.rawKey
    );
  }

  toDOM(view: EditorView): HTMLElement {
    let cardRef: HTMLElement | null = null;
    const resolveRange = () =>
      resolveLiveFloatRange(view, cardRef, this.fallbackFrom, this.blockLength);

    const { card, body } = createFloatCardShell({
      view,
      resolveRange,
      kindClass: 'cm-visual-figure-card',
      metaText:
        this.meta.images.length > 1
          ? `${this.meta.images.length} images`
          : undefined,
      label: this.meta.label,
      wizardButtonLabel: 'Edit Figure',
      wizardButtonTitle: 'Open Figure Wizard to replace or adjust figure',
      onWizardClick: () => {
        const range = resolveRange();
        selectBlockAndOpenDialog(view, range.from, range.to, 'figure-wizard');
      },
    });
    cardRef = card;

    const preview = document.createElement('div');
    preview.className = 'cm-visual-figure-preview';

    if (this.meta.images.length === 0) {
      const emptyRow = document.createElement('div');
      emptyRow.className = 'cm-visual-figure-item';
      const iconWrap = document.createElement('span');
      iconWrap.className = 'cm-visual-figure-icon';
      iconWrap.appendChild(createImageSvgIcon());
      const nameSpan = document.createElement('span');
      nameSpan.className = 'cm-visual-figure-path';
      nameSpan.textContent = 'Figure block';
      emptyRow.append(iconWrap, nameSpan);
      preview.appendChild(emptyRow);
    } else {
      for (const img of this.meta.images) {
        const row = document.createElement('div');
        row.className = 'cm-visual-figure-item';

        const iconWrap = document.createElement('span');
        iconWrap.className = 'cm-visual-figure-icon';
        iconWrap.appendChild(createImageSvgIcon());

        const info = document.createElement('div');
        info.className = 'cm-visual-figure-info';

        const pathEl = document.createElement('div');
        pathEl.className = 'cm-visual-figure-path';
        pathEl.textContent = img.path;
        if (img.options) {
          pathEl.title = img.options;
        }
        info.appendChild(pathEl);

        row.append(iconWrap, info);
        preview.appendChild(row);

        const resolvedAssetUrl = resolveProjectImageAssetUrl(img.path);
        if (resolvedAssetUrl) {
          const thumbWrap = document.createElement('div');
          thumbWrap.className = 'cm-visual-figure-thumb-wrap';
          thumbWrap.style.display = 'none';

          const thumbImg = document.createElement('img');
          thumbImg.className = 'cm-visual-figure-thumb';
          thumbImg.alt = this.meta.caption || img.path;
          thumbImg.title = img.options ? `${img.path} (${img.options})` : img.path;
          thumbWrap.appendChild(thumbImg);
          preview.appendChild(thumbWrap);

          const cachedBlobUrl = getCachedFigureBlobUrl(resolvedAssetUrl);
          if (cachedBlobUrl) {
            thumbImg.src = cachedBlobUrl;
            thumbWrap.style.display = 'flex';
            row.style.display = 'none';
          } else {
            void loadAuthorizedImageBlobUrl(resolvedAssetUrl).then((blobUrl) => {
              if (!thumbWrap.isConnected) return;
              if (blobUrl) {
                thumbImg.src = blobUrl;
                thumbWrap.style.display = 'flex';
                row.style.display = 'none';
              } else {
                thumbWrap.remove();
              }
            });
          }
        }
      }
    }

    body.appendChild(preview);

    if (this.meta.caption) {
      body.appendChild(
        createEditableFloatCaption(
          this.meta.caption,
          view.state.readOnly,
          (nextCap) => {
            const { from, to } = resolveRange();
            if (from <= to) {
              const rawSlice = view.state.doc.sliceString(from, to);
              const updatedSlice = rawSlice.replace(
                /(\\caption(?:\[[^\]]*\])?\{)[^{}]*(\})/,
                (_, prefix: string, suffix: string) => `${prefix}${nextCap}${suffix}`,
              );
              if (updatedSlice !== rawSlice) {
                view.dispatch({
                  changes: { from, to, insert: updatedSlice },
                });
              }
            }
          },
        ),
      );
    }

    return card;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

function mapAlignment(align: TableAlignment | undefined): 'left' | 'center' | 'right' {
  if (align === 'l') return 'left';
  if (align === 'r') return 'right';
  return 'center';
}

function getTotalGridRows(grid: TableGrid): number {
  return (grid.hasHeaderRow ? 1 : 0) + grid.data.length;
}

class TableCardWidget extends WidgetType {
  private readonly rawKey: string;
  private readonly blockLength: number;

  constructor(
    private readonly fallbackFrom: number,
    fallbackTo: number,
    readonly rawBlock: string,
    readonly grid: TableGrid,
  ) {
    super();
    this.blockLength = Math.max(0, fallbackTo - fallbackFrom);
    this.rawKey = JSON.stringify(grid);
  }

  override eq(other: WidgetType): boolean {
    return (
      other instanceof TableCardWidget &&
      other.blockLength === this.blockLength &&
      other.rawKey === this.rawKey
    );
  }

  private commitGrid(
    view: EditorView,
    cardEl: HTMLElement | null,
    nextGrid: TableGrid,
  ): void {
    if (view.state.readOnly) return;
    const { from, to } = resolveLiveFloatRange(
      view,
      cardEl,
      this.fallbackFrom,
      this.blockLength,
    );
    if (from > to) return;
    const nextLatex = generateLatexTable(nextGrid).trimEnd();
    view.dispatch({
      changes: {
        from,
        to,
        insert: nextLatex,
      },
    });
  }

  private setupEditableCell(
    cell: HTMLTableCellElement,
    view: EditorView,
    initialValue: string,
    onCommit: (nextValue: string) => void,
  ): void {
    const isEditable = !view.state.readOnly;
    cell.contentEditable = isEditable ? 'true' : 'false';
    cell.spellcheck = false;
    const displayValue = cleanInlineLatexText(initialValue);
    cell.textContent = displayValue;

    if (!isEditable) return;

    let cancelled = false;

    const stopOnly = (e: Event) => {
      e.stopPropagation();
    };
    cell.addEventListener('mousedown', stopOnly);
    cell.addEventListener('click', stopOnly);
    cell.addEventListener('dblclick', stopOnly);
    cell.addEventListener('focus', () => {
      if (cell.textContent === displayValue && displayValue !== initialValue) {
        cell.textContent = initialValue;
      }
    });
    cell.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        cell.blur();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancelled = true;
        cell.textContent = displayValue;
        cell.blur();
      }
    });
    cell.addEventListener('blur', () => {
      if (cancelled) {
        cancelled = false;
        cell.textContent = displayValue;
        return;
      }
      const nextValue = (cell.textContent ?? '').trim();
      if (nextValue !== initialValue.trim() && nextValue !== displayValue.trim()) {
        onCommit(nextValue);
      } else {
        cell.textContent = displayValue;
      }
    });
  }

  toDOM(view: EditorView): HTMLElement {
    const totalRows = getTotalGridRows(this.grid);
    const captionText = this.grid.caption
      ? cleanInlineLatexText(this.grid.caption)
      : '';

    let cardRef: HTMLElement | null = null;
    const resolveRange = () =>
      resolveLiveFloatRange(view, cardRef, this.fallbackFrom, this.blockLength);

    const { card, body } = createFloatCardShell({
      view,
      resolveRange,
      kindClass: 'cm-visual-table-card',
      metaText: `${totalRows} × ${this.grid.cols}`,
      label: this.grid.label || undefined,
      wizardButtonLabel: 'Edit Table',
      wizardButtonTitle: 'Open interactive Table Wizard for this table',
      onWizardClick: () => {
        const range = resolveRange();
        selectBlockAndOpenDialog(view, range.from, range.to, 'table-wizard', {
          initialTab: 'table',
          initialLatex: this.rawBlock,
        });
      },
    });
    cardRef = card;

    if (captionText) {
      body.appendChild(
        createEditableFloatCaption(captionText, view.state.readOnly, (nextCap) => {
          this.commitGrid(view, card, { ...this.grid, caption: nextCap });
        }),
      );
    }

    if (!view.state.readOnly) {
      const actionsBar = card.querySelector('.cm-visual-float-actions');
      if (actionsBar) {
        const addRowBtn = document.createElement('button');
        addRowBtn.type = 'button';
        addRowBtn.className = 'cm-visual-float-edit-btn';
        addRowBtn.textContent = '+ Row';
        addRowBtn.title = 'Append a row to this table';
        addRowBtn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const emptyRow = Array.from({ length: this.grid.cols }, () => '');
          this.commitGrid(view, card, {
            ...this.grid,
            rows: this.grid.rows + 1,
            data: [...this.grid.data, emptyRow],
          });
        });

        const addColBtn = document.createElement('button');
        addColBtn.type = 'button';
        addColBtn.className = 'cm-visual-float-edit-btn';
        addColBtn.textContent = '+ Col';
        addColBtn.title = 'Append a column to this table';
        addColBtn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.commitGrid(view, card, {
            ...this.grid,
            cols: this.grid.cols + 1,
            alignments: [...this.grid.alignments, 'c'],
            headers: this.grid.hasHeaderRow ? [...this.grid.headers, 'Header'] : this.grid.headers,
            data: this.grid.data.map((r) => [...r, '']),
          });
        });

        actionsBar.prepend(addRowBtn, addColBtn);
      }
    }

    const scrollWrap = document.createElement('div');
    scrollWrap.className = 'cm-visual-table-scroll';

    const table = document.createElement('table');
    table.className = `cm-visual-table cm-visual-table-${this.grid.style}`;

    if (this.grid.hasHeaderRow && this.grid.headers.length > 0) {
      const thead = document.createElement('thead');
      const tr = document.createElement('tr');
      for (let c = 0; c < this.grid.cols; c++) {
        const th = document.createElement('th');
        th.style.textAlign = mapAlignment(this.grid.alignments[c]);
        this.setupEditableCell(th, view, this.grid.headers[c] ?? '', (nextVal) => {
          const nextHeaders = [...this.grid.headers];
          nextHeaders[c] = nextVal;
          this.commitGrid(view, card, {
            ...this.grid,
            headers: nextHeaders,
          });
        });
        tr.appendChild(th);
      }
      thead.appendChild(tr);
      table.appendChild(thead);
    }

    const tbody = document.createElement('tbody');
    this.grid.data.forEach((row, r) => {
      const tr = document.createElement('tr');
      for (let c = 0; c < this.grid.cols; c++) {
        const td = document.createElement('td');
        td.style.textAlign = mapAlignment(this.grid.alignments[c]);
        this.setupEditableCell(td, view, row[c] ?? '', (nextVal) => {
          const nextData = this.grid.data.map((rowArr, idx) =>
            idx === r
              ? Array.from({ length: this.grid.cols }, (_, colIdx) =>
                  colIdx === c ? nextVal : (rowArr[colIdx] ?? ''),
                )
              : [...rowArr],
          );
          this.commitGrid(view, card, {
            ...this.grid,
            data: nextData,
          });
        });
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    scrollWrap.appendChild(table);
    body.appendChild(scrollWrap);

    return card;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

interface VisualFloatsState {
  readonly decorations: DecorationSet;
  readonly blocks: readonly FloatBlockMatch[];
}

const FLOAT_BOUNDARY_RE =
  /\\(?:begin|end)\{(?:figure\*?|table\*?|tabular\*?|document)\}/;

function computeFullFloatsState(state: EditorState): VisualFloatsState {
  const doc = state.doc;
  if (doc.length === 0) {
    return { decorations: Decoration.none, blocks: [] };
  }

  const revealedPos = state.field(revealedFloatPosField, false) ?? null;
  const blocks = findFloatBlocks(doc);
  if (blocks.length === 0) {
    return { decorations: Decoration.none, blocks: [] };
  }

  const builder = new RangeSetBuilder<Decoration>();
  for (const block of blocks) {
    // Only expand back to raw LaTeX when explicitly requested via "Edit LaTeX" / double-click
    const isExplicitlyRevealed =
      revealedPos !== null && revealedPos >= block.from && revealedPos <= block.to;
    if (isExplicitlyRevealed) continue;

    if (block.baseKind === 'figure') {
      const cleaned = stripLatexLineComments(block.raw);
      const meta = parseFigureMetadata(block.raw);
      const hasTikz = /\\begin\{tikzpicture\}/.test(cleaned);
      if (hasTikz && meta.images.length === 0) {
        continue;
      }
      if (meta.images.length === 0 && !meta.caption && !meta.label) {
        continue;
      }

      builder.add(
        block.from,
        block.to,
        Decoration.replace({
          widget: new FigureCardWidget(block.from, block.to, meta),
          block: true,
        }),
      );
      continue;
    }

    // `table` or standalone `tabular`
    const grid = parseLatexTabular(block.raw);
    if (!grid || getTotalGridRows(grid) === 0) {
      continue;
    }

    builder.add(
      block.from,
      block.to,
      Decoration.replace({
        widget: new TableCardWidget(block.from, block.to, block.raw, grid),
        block: true,
      }),
    );
  }

  return {
    decorations: builder.finish(),
    blocks,
  };
}

function canMapFloatsIncrementally(
  blocks: readonly FloatBlockMatch[],
  tr: Parameters<Parameters<typeof StateField.define<VisualFloatsState>>[0]['update']>[1],
): boolean {
  return isSafeIncrementalDocTransaction(
    tr,
    FLOAT_BOUNDARY_RE,
    (fromA, toA) => blocks.some((b) => fromA <= b.to && toA >= b.from),
  );
}

const visualFloatsField = StateField.define<VisualFloatsState>({
  create(state) {
    return computeFullFloatsState(state);
  },
  update(prev, tr) {
    const prevRevealed = tr.startState.field(revealedFloatPosField, false) ?? null;
    const nextRevealed = tr.state.field(revealedFloatPosField, false) ?? null;
    const hasRevealEffect = tr.effects.some((e) => e.is(revealFloatEffect));

    if (!tr.docChanged && prevRevealed === nextRevealed && !hasRevealEffect) {
      return prev;
    }

    if (tr.docChanged && prevRevealed === nextRevealed && !hasRevealEffect) {
      if (canMapFloatsIncrementally(prev.blocks, tr)) {
        let minChangePos = Infinity;
        tr.changes.iterChangedRanges((fromA) => {
          if (fromA < minChangePos) minChangePos = fromA;
        });
        const nextBlocks: FloatBlockMatch[] =
          prev.blocks.length === 0
            ? []
            : prev.blocks.map((b) =>
                b.to < minChangePos
                  ? b
                  : {
                      ...b,
                      from: tr.changes.mapPos(b.from),
                      to: tr.changes.mapPos(b.to),
                    },
              );
        cacheFloatBlocksForDoc(tr.state.doc, nextBlocks);
        return {
          decorations: prev.decorations.map(tr.changes),
          blocks: nextBlocks,
        };
      }
    }

    return computeFullFloatsState(tr.state);
  },
  provide: (field) => EditorView.decorations.from(field, (s) => s.decorations),
});

const visualFloatsTheme = EditorView.theme({
  '.cm-visual-float-card': {
    position: 'relative',
    margin: '16px 0',
    border: '1px solid var(--border-subtle)',
    borderRadius: '6px',
    backgroundColor: 'var(--canvas)',
    overflow: 'hidden',
    fontFamily: 'var(--font-sans)',
    userSelect: 'none',
  },
  '.cm-visual-float-card:hover, .cm-visual-float-card:focus-within': {
    borderColor: 'var(--border)',
  },
  '.cm-visual-float-actions': {
    position: 'absolute',
    top: '8px',
    right: '8px',
    zIndex: '2',
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    opacity: '0',
  },
  '.cm-visual-float-card:hover .cm-visual-float-actions, .cm-visual-float-card:focus-within .cm-visual-float-actions': {
    opacity: '1',
  },
  '.cm-visual-float-edit-btn, .cm-visual-float-wizard-btn': {
    fontSize: '11px',
    fontWeight: '500',
    padding: '2px 8px',
    borderRadius: '6px',
    border: '1px solid var(--border)',
    backgroundColor: 'var(--background)',
    color: 'var(--muted-foreground)',
    cursor: 'pointer',
    flexShrink: '0',
  },
  '.cm-visual-float-edit-btn:hover, .cm-visual-float-wizard-btn:hover': {
    color: 'var(--foreground)',
    borderColor: 'var(--primary)',
  },
  '.cm-visual-float-edit-btn:focus-visible, .cm-visual-float-wizard-btn:focus-visible': {
    outline: '1.5px solid var(--primary)',
    outlineOffset: '1px',
  },
  '.cm-visual-float-body': {
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  '.cm-visual-figure-preview': {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '8px',
    padding: '4px 0',
    backgroundColor: 'transparent',
  },
  '.cm-visual-figure-item': {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  '.cm-visual-figure-icon': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    borderRadius: '6px',
    backgroundColor: 'var(--background)',
    border: '1px solid var(--border)',
    color: 'var(--muted-foreground)',
    flexShrink: '0',
  },
  '.cm-visual-figure-info': {
    minWidth: '0',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  '.cm-visual-figure-path': {
    fontSize: '13px',
    fontWeight: '600',
    color: 'var(--foreground)',
    wordBreak: 'break-all',
  },
  '.cm-visual-figure-thumb-wrap': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  '.cm-visual-figure-thumb': {
    maxHeight: '220px',
    maxWidth: '100%',
    objectFit: 'contain',
    borderRadius: '6px',
  },
  '.cm-visual-float-caption': {
    fontSize: '13px',
    lineHeight: '1.45',
    color: 'var(--muted-foreground)',
  },
  '.cm-visual-table-scroll': {
    overflowX: 'auto',
  },
  '.cm-visual-table': {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '13px',
    fontVariantNumeric: 'tabular-nums',
    color: 'var(--foreground)',
  },
  '.cm-visual-table th, .cm-visual-table td': {
    padding: '6px 10px',
  },
  '.cm-visual-table th[contenteditable="true"], .cm-visual-table td[contenteditable="true"]': {
    userSelect: 'text',
    cursor: 'text',
    outline: 'none',
  },
  '.cm-visual-table th[contenteditable="true"]:focus, .cm-visual-table td[contenteditable="true"]:focus': {
    outline: '1.5px solid var(--primary)',
    outlineOffset: '-1.5px',
    backgroundColor: 'color-mix(in srgb, var(--primary) 6%, transparent)',
  },
  '.cm-visual-table th': {
    fontWeight: '600',
  },
  '.cm-visual-table-booktabs thead th': {
    borderTop: '2px solid var(--foreground)',
    borderBottom: '1px solid var(--muted-foreground)',
  },
  '.cm-visual-table-booktabs tbody tr:last-child td': {
    borderBottom: '2px solid var(--foreground)',
  },
  '.cm-visual-table-bordered th, .cm-visual-table-bordered td': {
    border: '1px solid var(--border)',
  },
  '.cm-visual-table-minimal th': {
    borderBottom: '1px solid var(--border)',
  },
  '.cm-visual-table-minimal td': {
    borderBottom: '1px solid var(--border-subtle)',
  },
});

export const latexVisualFloats = (): Extension => [
  revealedFloatPosField,
  visualFloatsField,
  visualFloatsTheme,
];
