/**
 * smart-paste.ts
 *
 * Utilities to detect and convert clipboard data into LaTeX structures:
 * 1. Tabular data (Excel, Google Sheets, LibreOffice Calc, HTML tables, TSV/CSV)
 * 2. Image data (Screenshots, copied image files)
 * 3. Rich text HTML (Word, rich text editors, web) with safe LaTeX escaping
 */

import { computePreambleInsertion } from './latex-preamble-patch';
import { stripLineComment } from './latex-scanner';

const LATEX_SPECIAL_ESCAPE_MAP: Readonly<Record<string, string>> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  '$': '\\$',
  '#': '\\#',
  '_': '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};

const ZERO_WIDTH_CHARS_RE = /\u200B|\u200C|\u200D|\uFEFF/g;

function stripZeroWidthChars(text: string): string {
  return text.includes('\u200B') ||
    text.includes('\u200C') ||
    text.includes('\u200D') ||
    text.includes('\uFEFF')
    ? text.replace(ZERO_WIDTH_CHARS_RE, '')
    : text;
}

/**
 * Escapes characters that have special meaning in LaTeX text mode in a single pass
 * so `\textbackslash{}` braces are never double-escaped.
 */
export function escapeLatex(text: string): string {
  if (!text) return '';
  return stripZeroWidthChars(text).replace(
    /[\\&%$#_{}~^]/g,
    (ch) => LATEX_SPECIAL_ESCAPE_MAP[ch] ?? ch,
  );
}

/**
 * Checks if the clipboard contains tabular data (either HTML <table> or multi-line TSV).
 */
export function isTableData(clipboardData: DataTransfer): boolean {
  if (!clipboardData) return false;

  const html = clipboardData.getData('text/html');
  if (html && /<table[\s>]/i.test(html) && /<tr[\s>]/i.test(html)) {
    return true;
  }

  const plain = clipboardData.getData('text/plain');
  if (plain) {
    const lines = plain.trim().split(/\r?\n/);
    if (lines.length >= 2) {
      const tabCounts = lines.slice(0, 3).map((line) => (line.match(/\t/g) || []).length);
      if (tabCounts.some((count) => count >= 1)) {
        return true;
      }
    }
  }

  return false;
}

export interface TableParseOptions {
  booktabs?: boolean;
  caption?: string;
  label?: string;
  alignment?: 'center' | 'left' | 'right';
}

interface ParsedTableGrid {
  headers: string[];
  rows: string[][];
  maxCols: number;
}

function parseHtmlTable(html: string): ParsedTableGrid {
  const rows: string[][] = [];
  const headers: string[] = [];
  let maxCols = 0;

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const trElements = doc.querySelectorAll('tr');

    trElements.forEach((tr, rowIndex) => {
      const cells: string[] = [];
      const thOrTd = tr.querySelectorAll('th, td');
      thOrTd.forEach((cell) => {
        cells.push(stripZeroWidthChars(cell.textContent || '').trim());
      });

      if (cells.length > 0) {
        if (rowIndex === 0 && tr.querySelector('th')) {
          headers.push(...cells);
        } else {
          rows.push(cells);
        }
        if (cells.length > maxCols) {
          maxCols = cells.length;
        }
      }
    });

    if (headers.length > 0 && headers.length > maxCols) {
      maxCols = headers.length;
    }
  }

  return { headers, rows, maxCols };
}

function parseTsvTable(plain: string): ParsedTableGrid {
  const lines = plain.trim().split(/\r?\n/);
  const allRows: string[][] = [];
  let maxCols = 0;

  for (const line of lines) {
    const cells = line.split('\t').map((c) => c.trim());
    allRows.push(cells);
    if (cells.length > maxCols) {
      maxCols = cells.length;
    }
  }

  if (allRows.length === 0) {
    return { headers: [], rows: [], maxCols: 0 };
  }

  const headers = allRows.length > 1 ? allRows[0] : [];
  const rows = allRows.length > 1 ? allRows.slice(1) : allRows;

  return { headers, rows, maxCols };
}

export function parseTableToLatex(
  clipboardData: DataTransfer,
  options: TableParseOptions = {},
): string {
  const {
    booktabs = true,
    caption = 'Auto-generated table',
    label = 'tab:table-1',
    alignment = 'center',
  } = options;

  let grid: ParsedTableGrid = { headers: [], rows: [], maxCols: 0 };

  const html = clipboardData.getData('text/html');
  if (html && /<table[\s>]/i.test(html)) {
    grid = parseHtmlTable(html);
  }

  if (grid.maxCols === 0) {
    const plain = clipboardData.getData('text/plain');
    if (plain) {
      grid = parseTsvTable(plain);
    }
  }

  if (grid.maxCols === 0) {
    return '';
  }

  const colAlign = alignment === 'center' ? 'c' : alignment === 'left' ? 'l' : 'r';
  const alignSpec = Array(grid.maxCols).fill(colAlign).join(' ');

  const formatRow = (cells: string[]) => {
    const padded = [...cells];
    while (padded.length < grid.maxCols) {
      padded.push('');
    }
    return '    ' + padded.map((c) => escapeLatex(c)).join(' & ') + ' \\\\';
  };

  const lines: string[] = [];
  lines.push('\\begin{table}[htbp]');
  lines.push('  \\centering');
  lines.push(`  \\caption{${escapeLatex(caption)}}`);
  lines.push(`  \\label{${label}}`);
  lines.push(`  \\begin{tabular}{${alignSpec}}`);

  if (booktabs) {
    lines.push('    \\toprule');
    if (grid.headers.length > 0) {
      lines.push(formatRow(grid.headers));
      lines.push('    \\midrule');
    }
    for (const row of grid.rows) {
      lines.push(formatRow(row));
    }
    lines.push('    \\bottomrule');
  } else {
    lines.push('    \\hline');
    if (grid.headers.length > 0) {
      lines.push(formatRow(grid.headers));
      lines.push('    \\hline');
    }
    for (const row of grid.rows) {
      lines.push(formatRow(row));
    }
    lines.push('    \\hline');
  }

  lines.push('  \\end{tabular}');
  lines.push('\\end{table}');

  return lines.join('\n');
}

export function isImageData(clipboardData: DataTransfer): boolean {
  if (!clipboardData) return false;

  if (clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      if (clipboardData.items[i].type.startsWith('image/')) {
        return true;
      }
    }
  }

  if (clipboardData.files) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      if (clipboardData.files[i].type.startsWith('image/')) {
        return true;
      }
    }
  }

  return false;
}

export function extractImageFile(clipboardData: DataTransfer): File | null {
  if (!clipboardData) return null;

  let file: File | null = null;

  if (clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item.type.startsWith('image/')) {
        file = item.getAsFile();
        if (file) break;
      }
    }
  }

  if (!file && clipboardData.files) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const f = clipboardData.files[i];
      if (f.type.startsWith('image/')) {
        file = f;
        break;
      }
    }
  }

  if (!file) return null;

  const ext = file.type.includes('jpeg') || file.type.includes('jpg') ? 'jpg' : 'png';
  let safeName = file.name;
  if (!safeName || safeName === 'image.png' || safeName === 'blob') {
    safeName = `pasted-image-${Date.now()}.${ext}`;
  } else {
    safeName = safeName.replace(/[^a-zA-Z0-9._-]/g, '_');
  }

  return new File([file], safeName, { type: file.type });
}

export function generateFigureLatex(filename: string, caption?: string): string {
  const baseName = filename.replace(/\.[^/.]+$/, '');
  const cleanCaption = caption || baseName.replace(/[-_]/g, ' ');
  const label = `fig:${baseName.toLowerCase()}`;

  return [
    '\\begin{figure}[htbp]',
    '  \\centering',
    `  \\includegraphics[width=0.8\\linewidth]{${filename}}`,
    `  \\caption{${escapeLatex(cleanCaption)}}`,
    `  \\label{${label}}`,
    '\\end{figure}',
  ].join('\n');
}

export function isRichTextHtml(clipboardData: DataTransfer): boolean {
  if (!clipboardData) return false;
  const html = clipboardData.getData('text/html');
  if (!html) return false;

  return /<(h[1-6]|strong|b|em|i|u|s|del|strike|code|pre|ul|ol|blockquote|a\s+href)[\s>]/i.test(
    html,
  );
}

export function parseHtmlToLatex(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const body = doc.body;
  if (!body) return '';

  function convertNode(node: Node, inPre = false): string {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = stripZeroWidthChars(node.textContent || '');
      if (inPre) return text;
      return escapeLatex(text).replace(/\u00B1/g, '$\\pm$');
    }

    if (node.nodeType !== Node.ELEMENT_NODE || !(node instanceof Element)) {
      return '';
    }

    const el = node;
    const tag = el.tagName.toLowerCase();

    const style = el.getAttribute('style') || '';
    const isBoldStyle = /font-weight:\s*(bold|[7-9]00)/i.test(style);
    const isItalicStyle = /font-style:\s*italic/i.test(style);
    const isUnderlineStyle = /text-decoration:\s*underline/i.test(style);

    const convertChildren = (targetNode: Node = el, preservePre = inPre): string => {
      let result = '';
      targetNode.childNodes.forEach((child) => {
        result += convertNode(child, preservePre);
      });
      return result;
    };

    let innerText = '';

    switch (tag) {
      case 'h1':
        return `\n\n\\section{${convertChildren().trim()}}\n`;
      case 'h2':
        return `\n\n\\subsection{${convertChildren().trim()}}\n`;
      case 'h3':
        return `\n\n\\subsubsection{${convertChildren().trim()}}\n`;
      case 'h4':
      case 'h5':
      case 'h6':
        return `\n\n\\paragraph{${convertChildren().trim()}}\n`;

      case 'strong':
      case 'b':
        innerText = convertChildren().trim();
        return innerText ? `\\textbf{${innerText}}` : '';

      case 'em':
      case 'i':
        innerText = convertChildren().trim();
        return innerText ? `\\textit{${innerText}}` : '';

      case 'u':
        innerText = convertChildren().trim();
        return innerText ? `\\underline{${innerText}}` : '';

      case 's':
      case 'del':
      case 'strike':
        innerText = convertChildren().trim();
        return innerText ? `\\sout{${innerText}}` : '';

      case 'code':
        return inPre
          ? stripZeroWidthChars(el.textContent || '')
          : `\\texttt{${escapeLatex(el.textContent || '')}}`;

      case 'pre':
        return `\n\\begin{verbatim}\n${stripZeroWidthChars(el.textContent || '')}\n\\end{verbatim}\n`;

      case 'ul': {
        const items = convertChildren().trim();
        return items ? `\n\\begin{itemize}\n${items}\n\\end{itemize}\n` : '';
      }

      case 'ol': {
        const items = convertChildren().trim();
        return items ? `\n\\begin{enumerate}\n${items}\n\\end{enumerate}\n` : '';
      }

      case 'li': {
        const content = convertChildren().trim();
        return content ? `  \\item ${content}\n` : '';
      }

      case 'blockquote': {
        const quote = convertChildren().trim();
        return quote ? `\n\\begin{quote}\n${quote}\n\\end{quote}\n` : '';
      }

      case 'table': {
        const trList = Array.from(el.querySelectorAll('tr'));
        if (trList.length === 0) return '';
        const renderedRows: Array<{ line: string; isHeader: boolean; cols: number }> = [];
        let maxCols = 1;

        for (let rIdx = 0; rIdx < trList.length; rIdx++) {
          const tr = trList[rIdx];
          const cellEls = Array.from(tr.querySelectorAll(':scope > th, :scope > td'));
          if (cellEls.length === 0) continue;
          const isHeader =
            Boolean(tr.closest('thead')) ||
            (rIdx === 0 && cellEls.some((c) => c.tagName.toLowerCase() === 'th'));
          const rowParts: string[] = [];
          let rowCols = 0;

          for (const cellEl of cellEls) {
            const rawSpan = Number.parseInt(cellEl.getAttribute('colspan') || '1', 10);
            const colSpan = Number.isFinite(rawSpan) && rawSpan > 1 ? rawSpan : 1;
            const cellLatex = convertChildren(cellEl).trim();
            if (colSpan > 1) {
              rowParts.push(`\\multicolumn{${colSpan}}{c}{${cellLatex}}`);
            } else {
              rowParts.push(cellLatex);
            }
            rowCols += colSpan;
          }

          if (rowCols > maxCols) maxCols = rowCols;
          renderedRows.push({
            line: `  ${rowParts.join(' & ')} \\\\`,
            isHeader,
            cols: rowCols,
          });
        }

        if (renderedRows.length === 0) return '';
        const colSpec = Array.from({ length: maxCols }, () => 'c').join(' ');
        const tableLines: string[] = [`\\begin{tabular}{${colSpec}}`, '  \\toprule'];
        for (let idx = 0; idx < renderedRows.length; idx++) {
          const row = renderedRows[idx];
          tableLines.push(row.line);
          if (row.isHeader && idx < renderedRows.length - 1 && !renderedRows[idx + 1].isHeader) {
            tableLines.push('  \\midrule');
          }
        }
        tableLines.push('  \\bottomrule', '\\end{tabular}');
        return `\n\n${tableLines.join('\n')}\n\n`;
      }

      case 'a': {
        const href = el.getAttribute('href') || '';
        const text = convertChildren().trim();
        if (!href) return text;
        return text ? `\\href{${href}}{${text}}` : `\\url{${href}}`;
      }

      case 'p': {
        const pContent = convertChildren().trim();
        return pContent ? `\n\n${pContent}\n\n` : '';
      }

      case 'br':
        return '\n';

      default: {
        let content = convertChildren();
        if (isBoldStyle) content = `\\textbf{${content}}`;
        if (isItalicStyle) content = `\\textit{${content}}`;
        if (isUnderlineStyle) content = `\\underline{${content}}`;
        return content;
      }
    }
  }

  const result = convertNode(body).trim();
  return result.replace(/\n{3,}/g, '\n\n');
}

function hasActiveGraphicxInPreamble(source: string): boolean {
  for (const rawLine of source.split('\n')) {
    const clean = stripLineComment(rawLine);
    if (/\\begin\{document\}/.test(clean)) break;
    const pkgMatch = /\\(?:usepackage|RequirePackage)(?:\[[^\]]*\])?\{([^}]*)\}/.exec(clean);
    if (pkgMatch?.[1]?.split(',').some((p) => p.trim() === 'graphicx')) {
      return true;
    }
  }
  return false;
}

/**
 * Generates an asset inclusion snippet and delegates preamble `graphicx` injection
 * to `computePreambleInsertion` so commented-out `% \usepackage{graphicx}` never fools detection
 * and packages always land after `\documentclass`.
 */
export function prepareAssetInsertion(
  name: string,
  currentDocSource: string,
): { snippet: string; newDocSource?: string } {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const snippet =
    ext === 'svg'
      ? `\\includesvg[width=\\linewidth]{${name}}`
      : `\\includegraphics[width=\\linewidth]{${name}}`;

  if (ext !== 'svg' && !hasActiveGraphicxInPreamble(currentDocSource)) {
    const patch = computePreambleInsertion(currentDocSource, '\\usepackage{graphicx}');
    if (patch?.changed) {
      return { snippet, newDocSource: patch.updated };
    }
  }

  return { snippet };
}
