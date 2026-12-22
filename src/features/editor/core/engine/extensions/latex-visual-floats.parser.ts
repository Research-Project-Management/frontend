/**
 * latex-visual-floats.parser.ts
 *
 * Pure LaTeX float block scanner & figure/table metadata helpers (figure/table/tabular).
 * Uses `stripLineComment` from `latex-scanner` for exact `\%` vs `\\%` parity and
 * hoists all environment regexes to module scope (zero per-line `new RegExp` allocations).
 */

import type { Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { stripLineComment } from '@/features/editor/domain/latex/latex-scanner';
import type { TableAlignment, TableGrid } from '@/features/editor/domain/latex/table-matrix';
import { MAX_VISUAL_SCAN_LINE_CHARS, findBeginDocumentLine } from './latex-extension-utils';
import { cleanInlineLatexText, findMatchingBrace } from './latex-visual-headings';

const END_DOC_RE = /^\s*\\end\{document\}\s*(?:%.*)?$/;
const BEGIN_FLOAT_RE = /^\s*\\begin\{(figure\*?|table\*?|tabular\*?)\}(.*)$/;
const INCLUDEGRAPHICS_RE = /\\includegraphics\*?(?:\s*\[([^\]]*)\])?\s*\{/g;
const CAPTION_PREFIX_RE = /\\caption\*?(?:\s*\[[^\]]*\])?\s*\{/g;
const LABEL_PREFIX_RE = /\\label\s*\{/g;

interface HoistedFloatEnvPatterns {
  readonly sameLineEndRe: RegExp;
  readonly nestedBeginRe: RegExp;
  readonly nestedEndRe: RegExp;
}

function buildFloatEnvPatterns(envName: string): HoistedFloatEnvPatterns {
  const escaped = envName.replace(/\*/g, '\\*');
  return {
    sameLineEndRe: new RegExp(`\\\\end\\{${escaped}\\}`),
    nestedBeginRe: new RegExp(`\\\\begin\\{${escaped}\\}`, 'g'),
    nestedEndRe: new RegExp(`\\\\end\\{${escaped}\\}`, 'g'),
  };
}

const FLOAT_ENV_PATTERNS: Readonly<Record<string, HoistedFloatEnvPatterns>> = {
  figure: buildFloatEnvPatterns('figure'),
  'figure*': buildFloatEnvPatterns('figure*'),
  table: buildFloatEnvPatterns('table'),
  'table*': buildFloatEnvPatterns('table*'),
  tabular: buildFloatEnvPatterns('tabular'),
  'tabular*': buildFloatEnvPatterns('tabular*'),
};

export interface FloatBlockMatch {
  readonly baseKind: 'figure' | 'table' | 'tabular';
  readonly envName: string;
  readonly from: number;
  readonly to: number;
  readonly raw: string;
}

export interface FigureImageInfo {
  readonly path: string;
  readonly options: string;
}

export interface FigureMetadata {
  readonly images: FigureImageInfo[];
  readonly caption?: string;
  readonly label?: string;
}

export function stripLatexLineComments(text: string): string {
  if (!text.includes('%')) return text;
  return text.split('\n').map(stripLineComment).join('\n');
}

export function mapTableAlignment(align: TableAlignment | undefined): 'left' | 'center' | 'right' {
  if (align === 'l') return 'left';
  if (align === 'r') return 'right';
  return 'center';
}

export function getTotalGridRows(grid: TableGrid): number {
  return (grid.hasHeaderRow ? 1 : 0) + grid.data.length;
}

export function hashFloatRawBlock(raw: string): string {
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${raw.length}:${h >>> 0}`;
}

function extractBalancedCommand(text: string, hoistedRe: RegExp): string | undefined {
  hoistedRe.lastIndex = 0;
  const match = hoistedRe.exec(text);
  if (!match) return undefined;
  const openBrace = match.index + match[0].length - 1;
  const closeBrace = findMatchingBrace(text, openBrace);
  if (closeBrace === null) return undefined;
  const value = text.slice(openBrace + 1, closeBrace).trim();
  return value || undefined;
}

export function parseFigureMetadata(rawBlock: string): FigureMetadata {
  const cleaned = stripLatexLineComments(rawBlock);
  const images: FigureImageInfo[] = [];

  INCLUDEGRAPHICS_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INCLUDEGRAPHICS_RE.exec(cleaned)) !== null) {
    const openBrace = match.index + match[0].length - 1;
    const closeBrace = findMatchingBrace(cleaned, openBrace);
    if (closeBrace !== null) {
      const path = cleaned.slice(openBrace + 1, closeBrace).trim();
      if (path) {
        images.push({
          path,
          options: match[1]?.trim() ?? '',
        });
      }
      INCLUDEGRAPHICS_RE.lastIndex = closeBrace + 1;
    }
  }

  const rawCaption = extractBalancedCommand(cleaned, CAPTION_PREFIX_RE);
  const caption = rawCaption ? cleanInlineLatexText(rawCaption) : undefined;
  const label = extractBalancedCommand(cleaned, LABEL_PREFIX_RE);

  return { images, caption, label };
}

function countGlobalMatches(text: string, re: RegExp): number {
  re.lastIndex = 0;
  let count = 0;
  while (re.exec(text) !== null) count++;
  return count;
}

const floatBlocksCache = new WeakMap<Text, readonly FloatBlockMatch[]>();

export function cacheFloatBlocksForDoc(
  doc: Text,
  blocks: readonly FloatBlockMatch[],
): void {
  floatBlocksCache.set(doc, blocks);
}

export function findFloatBlocks(doc: Text): readonly FloatBlockMatch[] {
  if (doc.length === 0) return [];
  const cached = floatBlocksCache.get(doc);
  if (cached) return cached;

  const beginDocLine = findBeginDocumentLine(doc);
  const bodyStartLine = beginDocLine ? beginDocLine.number + 1 : 1;

  const blocks: FloatBlockMatch[] = [];
  let active: {
    baseKind: 'figure' | 'table' | 'tabular';
    envName: string;
    patterns: HoistedFloatEnvPatterns;
    from: number;
    nesting: number;
  } | null = null;

  for (let l = bodyStartLine; l <= doc.lines; l++) {
    const line = doc.line(l);
    const text = line.text;

    if (!active && line.length > MAX_VISUAL_SCAN_LINE_CHARS) {
      continue;
    }
    if (!text.includes('\\')) {
      continue;
    }

    if (line.length <= MAX_VISUAL_SCAN_LINE_CHARS && END_DOC_RE.test(text)) {
      break;
    }

    if (!active) {
      if (!text.includes('\\begin{')) continue;
      const beginMatch = BEGIN_FLOAT_RE.exec(text);
      if (!beginMatch) continue;

      const envName = beginMatch[1];
      const restOfLine = stripLineComment(beginMatch[2] ?? '');
      const baseKind = envName.startsWith('figure')
        ? 'figure'
        : envName.startsWith('table')
          ? 'table'
          : 'tabular';
      const patterns = FLOAT_ENV_PATTERNS[envName] ?? buildFloatEnvPatterns(envName);

      if (patterns.sameLineEndRe.test(restOfLine)) {
        blocks.push({
          baseKind,
          envName,
          from: line.from,
          to: line.to,
          raw: doc.sliceString(line.from, line.to),
        });
        continue;
      }

      active = { baseKind, envName, patterns, from: line.from, nesting: 1 };
      continue;
    }

    if (!text.includes('\\begin{') && !text.includes('\\end{')) {
      continue;
    }

    const lineNoComment =
      line.length > MAX_VISUAL_SCAN_LINE_CHARS ? text : stripLineComment(text);
    const beginsOnLine = text.includes('\\begin{')
      ? countGlobalMatches(lineNoComment, active.patterns.nestedBeginRe)
      : 0;
    const endsOnLine = text.includes('\\end{')
      ? countGlobalMatches(lineNoComment, active.patterns.nestedEndRe)
      : 0;
    active.nesting += beginsOnLine - endsOnLine;

    if (active.nesting <= 0) {
      blocks.push({
        baseKind: active.baseKind,
        envName: active.envName,
        from: active.from,
        to: line.to,
        raw: doc.sliceString(active.from, line.to),
      });
      active = null;
    }
  }

  floatBlocksCache.set(doc, blocks);
  return blocks;
}

export function createImageSvgIcon(): SVGSVGElement {
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  for (const [k, v] of [
    ['width', '20'], ['height', '20'], ['viewBox', '0 0 24 24'], ['fill', 'none'],
    ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'],
  ] as const) {
    svg.setAttribute(k, v);
  }
  const rect = document.createElementNS(svgNs, 'rect');
  for (const [k, v] of [['x', '3'], ['y', '3'], ['width', '18'], ['height', '18'], ['rx', '2']] as const) {
    rect.setAttribute(k, v);
  }
  const circle = document.createElementNS(svgNs, 'circle');
  for (const [k, v] of [['cx', '8.5'], ['cy', '8.5'], ['r', '1.5']] as const) circle.setAttribute(k, v);
  const path = document.createElementNS(svgNs, 'polyline');
  path.setAttribute('points', '21 15 16 10 5 21');
  svg.append(rect, circle, path);
  return svg;
}

export function createEditableFloatCaption(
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
    captionEl.setAttribute('aria-label', 'Edit caption inline');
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
      if (nextCap && nextCap !== captionText) onCommit(nextCap);
    });
  }
  return captionEl;
}

export interface FloatCardShellOptions {
  readonly view: EditorView;
  readonly resolveRange: () => { from: number; to: number };
  readonly kindClass: string;
  readonly metaText?: string;
  readonly label?: string;
  readonly wizardButtonLabel?: string;
  readonly wizardButtonTitle?: string;
  readonly onWizardClick?: () => void;
  readonly onEditRawLatex: () => void;
}

export function resolveLiveFloatRange(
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
      livePos = -1;
    }
    if (livePos >= 0) from = livePos;
  }
  const docLen = view.state.doc.length;
  const safeFrom = Math.max(0, Math.min(from, docLen));
  const safeTo = Math.max(safeFrom, Math.min(safeFrom + blockLength, docLen));
  return { from: safeFrom, to: safeTo };
}

export function makeFloatActionBtn(
  className: string,
  label: string,
  title: string,
  onClick: () => void,
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.textContent = label;
  btn.setAttribute('aria-label', title);
  btn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  return btn;
}

export function createFloatCardShell(opts: FloatCardShellOptions): {
  card: HTMLElement;
  body: HTMLElement;
} {
  const card = document.createElement('div');
  card.className = `cm-visual-float-card ${opts.kindClass}`;
  card.addEventListener('dblclick', (e) => {
    e.preventDefault();
    e.stopPropagation();
    opts.onEditRawLatex();
  });

  const actions = document.createElement('div');
  actions.className = 'cm-visual-float-actions';
  if (opts.onWizardClick) {
    actions.appendChild(
      makeFloatActionBtn(
        'cm-visual-float-wizard-btn',
        opts.wizardButtonLabel ?? 'Edit Table',
        opts.wizardButtonTitle ?? 'Edit table',
        opts.onWizardClick,
      ),
    );
  }
  actions.appendChild(
    makeFloatActionBtn('cm-visual-float-edit-btn', 'Edit LaTeX', 'Edit raw LaTeX', opts.onEditRawLatex),
  );

  const body = document.createElement('div');
  body.className = 'cm-visual-float-body';
  card.append(actions, body);
  return { card, body };
}

export const visualFloatsTheme = EditorView.theme({
  '.cm-visual-float-card': {
    position: 'relative', margin: '16px 0', border: '1px solid var(--border-subtle)',
    borderRadius: '6px', backgroundColor: 'var(--canvas)', overflow: 'hidden',
    fontFamily: 'var(--font-sans)', userSelect: 'none',
  },
  '.cm-visual-float-card:hover, .cm-visual-float-card:focus-within': { borderColor: 'var(--border)' },
  '.cm-visual-float-actions': {
    position: 'absolute', top: '8px', right: '8px', zIndex: '2',
    display: 'flex', alignItems: 'center', gap: '4px', opacity: '0',
  },
  '.cm-visual-float-card:hover .cm-visual-float-actions, .cm-visual-float-card:focus-within .cm-visual-float-actions': {
    opacity: '1',
  },
  '.cm-visual-float-edit-btn, .cm-visual-float-wizard-btn': {
    display: 'inline-flex', alignItems: 'center', height: '24px',
    fontSize: '11px', fontWeight: '500', padding: '0 8px', borderRadius: '4px',
    border: '1px solid var(--border)', backgroundColor: 'var(--background)',
    color: 'var(--editor-content-body-ink)', cursor: 'pointer', flexShrink: '0',
    transition: 'background-color 120ms ease',
  },
  '.cm-visual-float-edit-btn:hover, .cm-visual-float-wizard-btn:hover': {
    backgroundColor: 'var(--muted)',
  },
  '.cm-visual-float-edit-btn:focus-visible, .cm-visual-float-wizard-btn:focus-visible': {
    outline: '1.5px solid var(--primary)', outlineOffset: '1px',
  },
  '.cm-visual-float-body': { padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' },
  '.cm-visual-figure-preview': {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', padding: '4px 0',
  },
  '.cm-visual-figure-item': { display: 'flex', alignItems: 'center', gap: '10px' },
  '.cm-visual-figure-icon': {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    width: '32px', height: '32px', borderRadius: '6px', backgroundColor: 'var(--background)',
    border: '1px solid var(--border)', color: 'var(--editor-content-muted-ink)', flexShrink: '0',
  },
  '.cm-visual-figure-info': { minWidth: '0', display: 'flex', flexDirection: 'column', gap: '2px' },
  '.cm-visual-figure-path': { fontSize: '13px', fontWeight: '600', color: 'var(--editor-content-body-ink)', wordBreak: 'break-all' },
  '.cm-visual-figure-thumb-wrap': { display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%' },
  '.cm-visual-figure-thumb': { maxHeight: '220px', maxWidth: '100%', objectFit: 'contain', borderRadius: '6px' },
  '.cm-visual-float-caption': { fontSize: '13px', lineHeight: '1.45', color: 'var(--editor-content-caption-ink)' },
  '.cm-visual-table-scroll': { overflowX: 'auto' },
  '.cm-visual-table': {
    width: '100%', borderCollapse: 'collapse', fontSize: '13px',
    fontVariantNumeric: 'tabular-nums', color: 'var(--editor-content-body-ink)',
  },
  '.cm-visual-table th, .cm-visual-table td': { padding: '6px 10px' },
  '.cm-visual-table th[contenteditable="true"], .cm-visual-table td[contenteditable="true"]': {
    userSelect: 'text', cursor: 'text', outline: 'none',
  },
  '.cm-visual-table th[contenteditable="true"]:focus, .cm-visual-table td[contenteditable="true"]:focus': {
    outline: 'none',
    borderRadius: '4px',
    boxShadow: 'inset 0 0 0 1.5px var(--primary)',
    backgroundColor: 'color-mix(in srgb, var(--primary) 6%, transparent)',
  },
  '.cm-visual-table th': { fontWeight: '600' },
  '.cm-visual-table thead th': {
    backgroundColor: 'var(--editor-content-table-header-surface)',
    color: 'var(--editor-content-body-ink)',
  },
  '.cm-visual-table-booktabs thead th': {
    borderTop: '2px solid var(--foreground)', borderBottom: '1px solid var(--muted-foreground)',
  },
  '.cm-visual-table-booktabs tbody tr:last-child td': { borderBottom: '2px solid var(--foreground)' },
  '.cm-visual-table-bordered th, .cm-visual-table-bordered td': { border: '1px solid var(--border)' },
  '.cm-visual-table-minimal th': { borderBottom: '1px solid var(--border)' },
  '.cm-visual-table-minimal td': { borderBottom: '1px solid var(--border-subtle)' },
  '.cm-visual-table-large-banner': {
    width: '100%', padding: '6px 10px', borderRadius: '6px', border: '1px dashed var(--border)',
    backgroundColor: 'var(--muted)', color: 'var(--muted-foreground)', fontSize: '12px',
    fontWeight: '500', textAlign: 'center', cursor: 'pointer',
  },
  '.cm-visual-table-large-banner:hover': { color: 'var(--foreground)', borderColor: 'var(--primary)' },
});
