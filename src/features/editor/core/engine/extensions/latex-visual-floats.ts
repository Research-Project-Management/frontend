/**
 * latex-visual-floats.ts
 *
 * CodeMirror 6 Visual Mode Floats Extension (Overleaf Visual Editor Parity).
 * - Renders unfocused `figure`, `table`, and `tabular` blocks as clean interactive cards.
 * - Caps inline `<td contenteditable>` DOM cells at `MAX_INLINE_TABLE_CELLS = 600`
 *   so large benchmark tables (e.g. 2,000×15) render a fast read-only preview + source banner.
 */

import {
  Decoration, type DecorationSet, EditorView, WidgetType,
} from '@codemirror/view';
import {
  RangeSetBuilder, StateEffect, StateField, type EditorState, type Extension,
} from '@codemirror/state';
import {
  generateLatexTable, parseLatexTabular, type TableGrid,
} from '@/features/editor/domain/latex/table-matrix';
import { editorCommandBus } from '@/features/editor/core/bus/command-bus';
import {
  clearVisualFigureBlobCache, getCachedFigureBlobUrl, getVisualFigureBlobCacheSize,
  loadAuthorizedImageBlobUrl, resolveProjectImageAssetUrl,
} from './latex-visual-floats.cache';
import {
  cacheFloatBlocksForDoc, createEditableFloatCaption, createFloatCardShell, createImageSvgIcon,
  findFloatBlocks, getTotalGridRows, hashFloatRawBlock, makeFloatActionBtn, mapTableAlignment,
  parseFigureMetadata, resolveLiveFloatRange, stripLatexLineComments, visualFloatsTheme,
  type FigureMetadata, type FloatBlockMatch,
} from './latex-visual-floats.parser';
import { cleanInlineLatexText } from './latex-visual-headings';
import { isSafeIncrementalDocTransaction } from './latex-extension-utils';

export { clearVisualFigureBlobCache, getVisualFigureBlobCacheSize, resolveProjectImageAssetUrl };

export const MAX_INLINE_TABLE_CELLS = 600;
const MAX_LARGE_TABLE_PREVIEW_ROWS = 12;

const revealFloatEffect = StateEffect.define<number | null>();

const revealedFloatPosField = StateField.define<number | null>({
  create: () => null,
  update(value, tr) {
    let next = value;
    for (const effect of tr.effects) {
      if (effect.is(revealFloatEffect)) next = effect.value;
    }
    if (next !== null && tr.docChanged) next = tr.changes.mapPos(next);
    if (next !== null && tr.selection && !tr.effects.some((e) => e.is(revealFloatEffect))) {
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
  view.dispatch({ selection: { anchor: safeFrom, head: safeTo }, scrollIntoView: true });
  editorCommandBus.dispatch({ type: 'dialog:open', dialog, ...(payload ? { payload } : {}) });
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
    const resolveRange = () => resolveLiveFloatRange(view, cardRef, this.fallbackFrom, this.blockLength);
    const { card, body } = createFloatCardShell({
      view,
      resolveRange,
      kindClass: 'cm-visual-figure-card',
      metaText: this.meta.images.length > 1 ? `${this.meta.images.length} images` : undefined,
      label: this.meta.label,
      wizardButtonLabel: 'Edit Figure',
      wizardButtonTitle: 'Open Figure Wizard to replace or adjust figure',
      onWizardClick: () => {
        const range = resolveRange();
        selectBlockAndOpenDialog(view, range.from, range.to, 'figure-wizard');
      },
      onEditRawLatex: () => focusRawLatex(view, resolveRange().from),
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
        createEditableFloatCaption(this.meta.caption, view.state.readOnly, (nextCap) => {
          const { from, to } = resolveRange();
          if (from <= to) {
            const rawSlice = view.state.doc.sliceString(from, to);
            const capMatch = /\\caption(?:\[[^\]]*\])?\{/.exec(rawSlice);
            if (capMatch) {
              const openIdx = capMatch.index + capMatch[0].length - 1;
              let depth = 1;
              let closeIdx = -1;
              for (let i = openIdx + 1; i < rawSlice.length; i++) {
                const ch = rawSlice[i];
                if (ch === '\\') {
                  i++;
                  continue;
                }
                if (ch === '{') depth++;
                else if (ch === '}') {
                  depth--;
                  if (depth === 0) {
                    closeIdx = i;
                    break;
                  }
                }
              }
              if (closeIdx !== -1) {
                const safeCap = nextCap.replace(/(?<!\\)%/g, '\\%');
                const updatedSlice =
                  rawSlice.slice(0, openIdx + 1) + safeCap + rawSlice.slice(closeIdx);
                if (updatedSlice !== rawSlice) {
                  view.dispatch({ changes: { from, to, insert: updatedSlice } });
                }
              }
            }
          }
        }),
      );
    }

    return card;
  }

  override ignoreEvent(): boolean {
    return true;
  }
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
    this.rawKey = hashFloatRawBlock(rawBlock);
  }

  override eq(other: WidgetType): boolean {
    return (
      other instanceof TableCardWidget &&
      other.blockLength === this.blockLength &&
      other.rawKey === this.rawKey
    );
  }

  private commitGrid(view: EditorView, cardEl: HTMLElement | null, nextGrid: TableGrid): void {
    if (view.state.readOnly) return;
    const { from, to } = resolveLiveFloatRange(view, cardEl, this.fallbackFrom, this.blockLength);
    if (from > to) return;
    view.dispatch({ changes: { from, to, insert: generateLatexTable(nextGrid).trimEnd() } });
  }

  private setupEditableCell(
    cell: HTMLTableCellElement,
    view: EditorView,
    initialValue: string,
    onCommit: (nextValue: string) => void,
    forceReadOnly = false,
  ): void {
    const isEditable = !forceReadOnly && !view.state.readOnly;
    const displayValue = cleanInlineLatexText(initialValue);
    cell.textContent = displayValue;
    if (!isEditable) {
      cell.contentEditable = 'false';
      return;
    }

    cell.contentEditable = 'true';
    cell.spellcheck = false;
    let cancelled = false;
    const stopOnly = (e: Event) => e.stopPropagation();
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
    const totalCells = totalRows * Math.max(1, this.grid.cols);
    const isOversizedTable = totalCells > MAX_INLINE_TABLE_CELLS;
    const captionText = this.grid.caption ? cleanInlineLatexText(this.grid.caption) : '';

    let cardRef: HTMLElement | null = null;
    const resolveRange = () => resolveLiveFloatRange(view, cardRef, this.fallbackFrom, this.blockLength);

    const { card, body } = createFloatCardShell({
      view,
      resolveRange,
      kindClass: 'cm-visual-table-card',
      metaText: `${totalRows} × ${this.grid.cols}`,
      label: this.grid.label || undefined,
      wizardButtonLabel: 'Edit Table',
      wizardButtonTitle: 'Open interactive Table Wizard for this table',
      onWizardClick: isOversizedTable
        ? undefined
        : () => {
            const range = resolveRange();
            selectBlockAndOpenDialog(view, range.from, range.to, 'table-wizard', {
              initialTab: 'table',
              initialLatex: this.rawBlock,
            });
          },
      onEditRawLatex: () => focusRawLatex(view, resolveRange().from),
    });
    cardRef = card;

    if (captionText) {
      body.appendChild(
        createEditableFloatCaption(captionText, view.state.readOnly || isOversizedTable, (nextCap) => {
          this.commitGrid(view, card, { ...this.grid, caption: nextCap });
        }),
      );
    }

    if (!view.state.readOnly && !isOversizedTable) {
      const actionsBar = card.querySelector('.cm-visual-float-actions');
      if (actionsBar) {
        actionsBar.prepend(
          makeFloatActionBtn('cm-visual-float-edit-btn', '+ Row', 'Append a row to this table', () => {
            const emptyRow = Array.from({ length: this.grid.cols }, () => '');
            this.commitGrid(view, card, {
              ...this.grid,
              rows: this.grid.rows + 1,
              data: [...this.grid.data, emptyRow],
            });
          }),
          makeFloatActionBtn('cm-visual-float-edit-btn', '+ Col', 'Append a column to this table', () => {
            this.commitGrid(view, card, {
              ...this.grid,
              cols: this.grid.cols + 1,
              alignments: [...this.grid.alignments, 'c'],
              headers: this.grid.hasHeaderRow ? [...this.grid.headers, 'Header'] : this.grid.headers,
              data: this.grid.data.map((r) => [...r, '']),
            });
          }),
        );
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
        th.style.textAlign = mapTableAlignment(this.grid.alignments[c]);
        this.setupEditableCell(
          th,
          view,
          this.grid.headers[c] ?? '',
          (nextVal) => {
            const nextHeaders = [...this.grid.headers];
            nextHeaders[c] = nextVal;
            this.commitGrid(view, card, { ...this.grid, headers: nextHeaders });
          },
          isOversizedTable,
        );
        tr.appendChild(th);
      }
      thead.appendChild(tr);
      table.appendChild(thead);
    }

    const previewRowLimit = isOversizedTable
      ? Math.min(
          this.grid.data.length,
          MAX_LARGE_TABLE_PREVIEW_ROWS,
          Math.max(1, Math.floor(MAX_INLINE_TABLE_CELLS / Math.max(1, this.grid.cols))),
        )
      : this.grid.data.length;

    const tbody = document.createElement('tbody');
    for (let r = 0; r < previewRowLimit; r++) {
      const row = this.grid.data[r]!;
      const tr = document.createElement('tr');
      for (let c = 0; c < this.grid.cols; c++) {
        const td = document.createElement('td');
        td.style.textAlign = mapTableAlignment(this.grid.alignments[c]);
        this.setupEditableCell(
          td,
          view,
          row[c] ?? '',
          (nextVal) => {
            const nextData = this.grid.data.map((rowArr, idx) =>
              idx === r
                ? Array.from({ length: this.grid.cols }, (_, colIdx) =>
                    colIdx === c ? nextVal : (rowArr[colIdx] ?? ''),
                  )
                : [...rowArr],
            );
            this.commitGrid(view, card, { ...this.grid, data: nextData });
          },
          isOversizedTable,
        );
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    scrollWrap.appendChild(table);
    body.appendChild(scrollWrap);

    if (isOversizedTable) {
      const banner = document.createElement('button');
      banner.type = 'button';
      banner.className = 'cm-visual-table-large-banner';
      banner.textContent = `Large table (${totalRows}×${this.grid.cols}) — click to edit LaTeX source`;
      banner.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        focusRawLatex(view, resolveRange().from);
      });
      body.appendChild(banner);
    }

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

const FLOAT_BOUNDARY_RE = /\\(?:begin|end)\{(?:figure\*?|table\*?|tabular\*?|document)\}/;

function buildFloatDecorations(
  blocks: readonly FloatBlockMatch[],
  revealedPos: number | null,
): DecorationSet {
  if (blocks.length === 0) return Decoration.none;

  const builder = new RangeSetBuilder<Decoration>();
  for (const block of blocks) {
    if (revealedPos !== null && revealedPos >= block.from && revealedPos <= block.to) continue;

    if (block.baseKind === 'figure') {
      const cleaned = stripLatexLineComments(block.raw);
      const meta = parseFigureMetadata(block.raw);
      if (/\\begin\{tikzpicture\}/.test(cleaned) && meta.images.length === 0) continue;
      if (meta.images.length === 0 && !meta.caption && !meta.label) continue;
      builder.add(
        block.from,
        block.to,
        Decoration.replace({ widget: new FigureCardWidget(block.from, block.to, meta), block: true }),
      );
      continue;
    }

    const grid = parseLatexTabular(block.raw);
    if (!grid || getTotalGridRows(grid) === 0) continue;
    builder.add(
      block.from,
      block.to,
      Decoration.replace({
        widget: new TableCardWidget(block.from, block.to, block.raw, grid),
        block: true,
      }),
    );
  }

  return builder.finish();
}

function computeFullFloatsState(state: EditorState): VisualFloatsState {
  const doc = state.doc;
  if (doc.length === 0) return { decorations: Decoration.none, blocks: [] };

  const revealedPos = state.field(revealedFloatPosField, false) ?? null;
  const blocks = findFloatBlocks(doc);
  if (blocks.length === 0) return { decorations: Decoration.none, blocks: [] };

  return { decorations: buildFloatDecorations(blocks, revealedPos), blocks };
}

const visualFloatsField = StateField.define<VisualFloatsState>({
  create: (state) => computeFullFloatsState(state),
  update(prev, tr) {
    const prevRevealed = tr.startState.field(revealedFloatPosField, false) ?? null;
    const nextRevealed = tr.state.field(revealedFloatPosField, false) ?? null;
    const hasRevealEffect = tr.effects.some((e) => e.is(revealFloatEffect));

    if (!tr.docChanged) {
      if (prevRevealed === nextRevealed && !hasRevealEffect) return prev;
      return {
        decorations: buildFloatDecorations(prev.blocks, nextRevealed),
        blocks: prev.blocks,
      };
    }

    // Fast path: typing strictly inside the currently revealed float block without touching \begin/\end boundaries.
    if (tr.docChanged && prevRevealed !== null && prevRevealed === nextRevealed && !hasRevealEffect) {
      const revealedIdx = prev.blocks.findIndex((b) => b.from === prevRevealed);
      const revealedBlock = revealedIdx >= 0 ? prev.blocks[revealedIdx] : undefined;
      if (revealedBlock) {
        let strictlyInside = true;
        let touched = false;
        tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
          touched = true;
          if (fromA <= revealedBlock.from + 1 || toA >= revealedBlock.to - 1) {
            strictlyInside = false;
            return;
          }
          const deletedText = tr.startState.sliceDoc(fromA, toA);
          const insertedText = inserted.toString();
          if (FLOAT_BOUNDARY_RE.test(deletedText) || FLOAT_BOUNDARY_RE.test(insertedText)) {
            strictlyInside = false;
          }
        });
        if (touched && strictlyInside) {
          const nextBlocks: FloatBlockMatch[] = prev.blocks.map((b, idx) => {
            if (idx < revealedIdx) return b;
            if (idx === revealedIdx) {
              return { ...b, from: tr.changes.mapPos(b.from, -1), to: tr.changes.mapPos(b.to, 1) };
            }
            return { ...b, from: tr.changes.mapPos(b.from), to: tr.changes.mapPos(b.to) };
          });
          cacheFloatBlocksForDoc(tr.state.doc, nextBlocks);
          return { decorations: prev.decorations.map(tr.changes), blocks: nextBlocks };
        }
      }
    }

    if (
      tr.docChanged &&
      prevRevealed === nextRevealed &&
      !hasRevealEffect &&
      isSafeIncrementalDocTransaction(
        tr,
        FLOAT_BOUNDARY_RE,
        (fromA, toA) => prev.blocks.some((b) => fromA <= b.to && toA >= b.from),
      )
    ) {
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
                : { ...b, from: tr.changes.mapPos(b.from), to: tr.changes.mapPos(b.to) },
            );
      cacheFloatBlocksForDoc(tr.state.doc, nextBlocks);
      return { decorations: prev.decorations.map(tr.changes), blocks: nextBlocks };
    }

    return computeFullFloatsState(tr.state);
  },
  provide: (field) => EditorView.decorations.from(field, (s) => s.decorations),
});

export const latexVisualFloats = (): Extension => [
  revealedFloatPosField,
  visualFloatsField,
  visualFloatsTheme,
];
