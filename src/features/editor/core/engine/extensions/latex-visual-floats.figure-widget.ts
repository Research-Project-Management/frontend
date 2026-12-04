import { EditorView, WidgetType } from '@codemirror/view';
import {
  getCachedFigureBlobUrl,
  loadAuthorizedImageBlobUrl,
  resolveProjectImageAssetUrl,
} from './latex-visual-floats.cache';
import {
  createEditableFloatCaption,
  createFloatCardShell,
  createImageSvgIcon,
  resolveLiveFloatRange,
  type FigureMetadata,
} from './latex-visual-floats.parser';

export interface FigureCardCallbacks {
  onFocusRawLatex: (view: EditorView, pos: number) => void;
  onOpenFigureWizard: (view: EditorView, from: number, to: number) => void;
}

export class FigureCardWidget extends WidgetType {
  private readonly rawKey: string;
  private readonly blockLength: number;

  constructor(
    private readonly fallbackFrom: number,
    fallbackTo: number,
    readonly meta: FigureMetadata,
    private readonly callbacks: FigureCardCallbacks,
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
      metaText: this.meta.images.length > 1 ? `${this.meta.images.length} images` : undefined,
      label: this.meta.label,
      wizardButtonLabel: 'Edit Figure',
      wizardButtonTitle: 'Open Figure Wizard to replace or adjust figure',
      onWizardClick: () => {
        const range = resolveRange();
        this.callbacks.onOpenFigureWizard(view, range.from, range.to);
      },
      onEditRawLatex: () => this.callbacks.onFocusRawLatex(view, resolveRange().from),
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
