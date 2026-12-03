/**
 * table-matrix.ts
 *
 * Pure domain utilities for LaTeX table generation, balanced-depth reverse-parsing,
 * and CSV/TSV/Excel delimited table import.
 */

import { isEscapedAt, readBalancedGroup, stripLineComment } from './latex-scanner';

export type TableAlignment = 'l' | 'c' | 'r';
export type TableStyle = 'booktabs' | 'bordered' | 'minimal';

export interface TableCellMerge {
  /** -1 targets the header row; >= 0 targets 0-based body rows */
  row: number;
  col: number;
  colSpan: number;
}

export interface TableBorderConfig {
  outer: boolean;
  innerHorizontal: boolean;
  innerVertical: boolean;
}

export interface TableGrid {
  rows: number;
  cols: number;
  headers: string[];
  data: string[][];
  alignments: TableAlignment[];
  style: TableStyle;
  caption?: string;
  label?: string;
  placement?: string;
  centering?: boolean;
  hasHeaderRow?: boolean;
  merges?: TableCellMerge[];
  borders?: TableBorderConfig;
  wrapInTableEnv?: boolean;
}

function isProtectedLatexCell(trimmed: string): boolean {
  return (
    (trimmed.startsWith('$') && trimmed.endsWith('$')) ||
    (trimmed.startsWith('\\(') && trimmed.endsWith('\\)')) ||
    (trimmed.startsWith('\\[') && trimmed.endsWith('\\]')) ||
    /^\\begin\{[a-zA-Z0-9*]+\}[\s\S]*\\end\{[a-zA-Z0-9*]+\}$/.test(trimmed)
  );
}

function sanitizeTableCell(text: string): string {
  if (!text) return '';
  const trimmed = text.trim();
  if (isProtectedLatexCell(trimmed)) return trimmed;
  return trimmed.replace(
    /\\([%$#&_{}])|([\\&%$#_{}])/g,
    (match, alreadyEscaped: string | undefined, rawChar: string | undefined) => {
      if (alreadyEscaped) return match;
      return rawChar === '\\' ? '\\textbackslash{}' : `\\${rawChar}`;
    },
  );
}

function unescapeTableCell(text: string): string {
  if (!text) return '';
  return text
    .replace(/\\textbackslash\{\}/g, '\\')
    .replace(/\\&/g, '&')
    .replace(/\\%/g, '%')
    .replace(/\\\$/g, '$')
    .replace(/\\#/g, '#')
    .replace(/\\_/g, '_')
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')
    .trim();
}

function resolveEffectiveBorders(style: TableStyle, borders?: TableBorderConfig): TableBorderConfig {
  if (borders) return borders;
  return style === 'bordered'
    ? { outer: true, innerHorizontal: true, innerVertical: true }
    : { outer: false, innerHorizontal: false, innerVertical: false };
}

function buildRowLatex(
  rowValues: string[],
  rowIdx: number,
  cols: number,
  alignments: TableAlignment[],
  merges: TableCellMerge[] | undefined,
  effectiveBorders: TableBorderConfig,
): string {
  const rowMerges = merges?.filter((m) => m.row === rowIdx && m.colSpan > 1) ?? [];
  const cellsOut: string[] = [];
  let c = 0;

  while (c < cols) {
    const merge = rowMerges.find((m) => m.col === c);
    const cellText = sanitizeTableCell(rowValues[c] ?? '');
    if (merge) {
      const span = Math.max(1, Math.min(merge.colSpan, cols - c));
      if (span > 1) {
        const align = alignments[c] || 'c';
        const leftPipe = c === 0 && effectiveBorders.outer ? '|' : '';
        const rightPipe =
          c + span < cols
            ? effectiveBorders.innerVertical ? '|' : ''
            : effectiveBorders.outer ? '|' : '';
        cellsOut.push(`\\multicolumn{${span}}{${leftPipe}${align}${rightPipe}}{${cellText}}`);
        c += span;
        continue;
      }
    }
    cellsOut.push(cellText);
    c++;
  }

  return `    ${cellsOut.join(' & ')} \\\\\n`;
}

export function generateLatexTable(grid: TableGrid): string {
  const {
    rows,
    cols,
    headers,
    data,
    alignments,
    style = 'booktabs',
    caption = '',
    label = '',
    placement = 'htbp',
    centering = true,
    hasHeaderRow = true,
    merges,
    borders,
    wrapInTableEnv = true,
  } = grid;

  const effectiveBorders = resolveEffectiveBorders(style, borders);
  const useBooktabsRules =
    style === 'booktabs' &&
    !effectiveBorders.outer &&
    !effectiveBorders.innerVertical &&
    !effectiveBorders.innerHorizontal;

  const alignChars = Array.from({ length: cols }, (_, i) => alignments[i] || 'c');
  const outerPipe = effectiveBorders.outer ? '|' : '';
  const innerPipe = effectiveBorders.innerVertical ? '|' : '';
  const colSpec = `${outerPipe}${alignChars.join(innerPipe)}${outerPipe}`;

  let body = '';
  if (hasHeaderRow && headers && headers.length > 0) {
    body += buildRowLatex(headers, -1, cols, alignments, merges, effectiveBorders);
    if (useBooktabsRules) body += '    \\midrule\n';
    else if (effectiveBorders.innerHorizontal) body += '    \\hline\n';
  }

  const actualRows = Math.max(rows, data.length);
  for (let r = 0; r < actualRows; r++) {
    body += buildRowLatex(data[r] || [], r, cols, alignments, merges, effectiveBorders);
    if (effectiveBorders.innerHorizontal && r < actualRows - 1) body += '    \\hline\n';
  }

  const tabIndent = wrapInTableEnv ? '  ' : '';
  let tabular = `${tabIndent}\\begin{tabular}{${colSpec}}\n`;
  if (useBooktabsRules) tabular += '    \\toprule\n';
  else if (effectiveBorders.outer) tabular += '    \\hline\n';
  tabular += body;
  if (useBooktabsRules) tabular += '    \\bottomrule\n';
  else if (effectiveBorders.outer) tabular += '    \\hline\n';
  tabular += `${tabIndent}\\end{tabular}\n`;

  if (!wrapInTableEnv) return tabular;

  const trimmedCaption = caption.trim();
  const trimmedLabel = label.trim();
  let result = `\\begin{table}[${placement}]\n`;
  if (centering) result += '  \\centering\n';
  if (trimmedCaption) {
    result += `  \\caption{${trimmedCaption}}\n`;
    if (trimmedLabel) result += `  \\label{${trimmedLabel}}\n`;
  }
  return `${result}${tabular}\\end{table}\n`;
}

function extractBalancedArg(text: string, prefixRe: RegExp): string {
  const m = prefixRe.exec(text);
  if (!m) return '';
  return readBalancedGroup(text, m.index + m[0].length - 1)?.inner.trim() ?? '';
}

function skipWs(source: string, index: number): number {
  let k = index;
  while (k < source.length && /\s/.test(source[k]!)) k++;
  return k;
}

function extractTabularSpecAndBody(latex: string): { spec: string; body: string } | null {
  const beginMatch = /\\begin\{(tabular\*?)\}/.exec(latex);
  if (!beginMatch) return null;
  const envName = beginMatch[1]!;
  let cursor = skipWs(latex, beginMatch.index + beginMatch[0].length);

  if (envName === 'tabular*' && latex[cursor] === '{') {
    const widthGrp = readBalancedGroup(latex, cursor);
    if (!widthGrp) return null;
    cursor = skipWs(latex, widthGrp.closeIndex + 1);
  }
  if (latex[cursor] === '[') {
    const posGrp = readBalancedGroup(latex, cursor);
    if (!posGrp) return null;
    cursor = skipWs(latex, posGrp.closeIndex + 1);
  }
  if (latex[cursor] !== '{') return null;

  const specGroup = readBalancedGroup(latex, cursor);
  if (!specGroup) return null;
  const bodyStart = specGroup.closeIndex + 1;

  let depth = 1;
  const envTokenRe = /\\(begin|end)\{(tabular\*?)\}/g;
  envTokenRe.lastIndex = bodyStart;
  let tok: RegExpExecArray | null;
  while ((tok = envTokenRe.exec(latex)) !== null) {
    if (isEscapedAt(latex, tok.index) || tok[2] !== envName) continue;
    depth += tok[1] === 'begin' ? 1 : -1;
    if (depth === 0) {
      return { spec: specGroup.inner.trim(), body: latex.slice(bodyStart, tok.index) };
    }
  }
  return null;
}

function parseColumnAlignments(spec: string): {
  alignments: TableAlignment[];
  outerVertical: boolean;
  innerVertical: boolean;
} {
  const alignments: TableAlignment[] = [];
  let sawLeadingPipe = false;
  let sawInnerPipe = false;
  let pendingPipeAfterCol = false;

  const recordCol = (align: TableAlignment) => {
    if (pendingPipeAfterCol) {
      sawInnerPipe = true;
      pendingPipeAfterCol = false;
    }
    alignments.push(align);
  };

  const walk = (input: string): void => {
    let i = 0;
    while (i < input.length) {
      const ch = input[i]!;
      if (/\s/.test(ch)) {
        i++;
      } else if (ch === '|') {
        if (alignments.length === 0) sawLeadingPipe = true;
        else pendingPipeAfterCol = true;
        i++;
      } else if (ch === '@' || ch === '!' || ch === '>' || ch === '<') {
        const k = skipWs(input, i + 1);
        const grp = input[k] === '{' ? readBalancedGroup(input, k) : null;
        i = grp ? grp.closeIndex + 1 : k;
      } else if (ch === '*') {
        const k1 = skipWs(input, i + 1);
        const countGrp = input[k1] === '{' ? readBalancedGroup(input, k1) : null;
        if (!countGrp) {
          i = k1;
          continue;
        }
        const k2 = skipWs(input, countGrp.closeIndex + 1);
        const subGrp = input[k2] === '{' ? readBalancedGroup(input, k2) : null;
        if (!subGrp) {
          i = k2;
          continue;
        }
        i = subGrp.closeIndex + 1;
        const repeat = Math.max(0, Math.min(64, Number.parseInt(countGrp.inner.trim(), 10) || 0));
        for (let r = 0; r < repeat; r++) walk(subGrp.inner);
      } else if (ch === 'p' || ch === 'm' || ch === 'b' || ch === 'X') {
        recordCol('l');
        const k = skipWs(input, i + 1);
        const widthGrp = input[k] === '{' ? readBalancedGroup(input, k) : null;
        i = widthGrp ? widthGrp.closeIndex + 1 : k;
      } else if (ch === 'l' || ch === 'c' || ch === 'r') {
        recordCol(ch);
        i++;
      } else if (ch === '{') {
        const skipped = readBalancedGroup(input, i);
        i = skipped ? skipped.closeIndex + 1 : i + 1;
      } else {
        i++;
      }
    }
  };

  walk(spec);
  return {
    alignments,
    outerVertical: sawLeadingPipe || pendingPipeAfterCol,
    innerVertical: sawInnerPipe,
  };
}

function splitAtTopLevel(source: string, mode: 'rows' | 'cells'): string[] {
  const parts: string[] = [];
  let segStart = 0;
  let braceDepth = 0;
  let envDepth = 0;
  let i = 0;

  while (i < source.length) {
    const ch = source[i]!;
    if (ch === '\\' && !isEscapedAt(source, i)) {
      if (mode === 'rows' && source[i + 1] === '\\' && braceDepth === 0 && envDepth === 0) {
        parts.push(source.slice(segStart, i));
        i += 2;
        if (source[i] === '*') i++;
        let k = i;
        while (k < source.length && (source[k] === ' ' || source[k] === '\t')) k++;
        if (source[k] === '[') {
          const optGrp = readBalancedGroup(source, k);
          if (optGrp) i = optGrp.closeIndex + 1;
        }
        segStart = i;
        continue;
      }
      const envMatch = /^\\(begin|end)\s*\{[^}]+\}/.exec(source.slice(i));
      if (envMatch) {
        envDepth += envMatch[1] === 'begin' ? 1 : Math.max(-envDepth, -1);
        i += envMatch[0].length;
        continue;
      }
      i += 2;
      continue;
    }

    if (mode === 'cells' && ch === '&' && !isEscapedAt(source, i) && braceDepth === 0 && envDepth === 0) {
      parts.push(source.slice(segStart, i));
      i++;
      segStart = i;
      continue;
    }

    if (ch === '{' && !isEscapedAt(source, i)) braceDepth++;
    else if (ch === '}' && !isEscapedAt(source, i)) braceDepth = Math.max(0, braceDepth - 1);
    i++;
  }

  parts.push(source.slice(segStart));
  return parts;
}

const PAIRED_MACRO_PREFIX_RE: Record<'multicolumn' | 'multirow', RegExp> = {
  multicolumn: /^\\multicolumn\s*\{/,
  multirow: /^\\multirow\s*\{/,
};

function unwrapPairedMacroArgs(cellText: string, macroName: 'multicolumn' | 'multirow'): {
  firstArg: string;
  thirdArg: string;
} | null {
  const prefix = PAIRED_MACRO_PREFIX_RE[macroName].exec(cellText);
  if (!prefix) return null;
  const g1 = readBalancedGroup(cellText, prefix[0].length - 1);
  if (!g1) return null;
  const k1 = skipWs(cellText, g1.closeIndex + 1);
  const g2 = cellText[k1] === '{' ? readBalancedGroup(cellText, k1) : null;
  if (!g2) return null;
  const k2 = skipWs(cellText, g2.closeIndex + 1);
  const g3 = cellText[k2] === '{' ? readBalancedGroup(cellText, k2) : null;
  if (!g3 || cellText.slice(g3.closeIndex + 1).trim().length > 0) return null;
  return { firstArg: g1.inner.trim(), thirdArg: g3.inner.trim() };
}

export function parseLatexTabular(latex: string): TableGrid | null {
  if (!latex || typeof latex !== 'string') return null;

  const extracted = extractTabularSpecAndBody(latex);
  if (!extracted) return null;

  const rawAlignSpec = extracted.spec;
  const rawBody = extracted.body.split('\n').map(stripLineComment).join('\n');

  const caption = extractBalancedArg(latex, /\\caption\*?(?:\s*\[[^\]]*\])?\s*\{/);
  const label = latex.match(/\\label\{([^}]+)\}/)?.[1]?.trim() ?? '';
  const placement = latex.match(/\\begin\{table\*?\}(?:\[([^\]]*)\])/)?.[1] ?? 'htbp';
  const centering = /\\centering|\\begin\{center\}/.test(latex);

  const hasBooktabs = /\\(toprule|midrule|bottomrule|cmidrule|specialrule)/.test(rawBody);
  const style: TableStyle = hasBooktabs ? 'booktabs' : rawAlignSpec.includes('|') ? 'bordered' : 'minimal';

  const { alignments, outerVertical, innerVertical } = parseColumnAlignments(rawAlignSpec);
  const rawRows = splitAtTopLevel(rawBody, 'rows');

  const parsedRows: string[][] = [];
  const rawMergesByParsedRow: Array<Array<{ col: number; colSpan: number }>> = [];
  let detectedHeader = false;

  for (let i = 0; i < rawRows.length; i++) {
    const rawRow = rawRows[i]!.trim();
    if (!rawRow) continue;

    const cleanRow = rawRow
      .replace(/\\(?:toprule|midrule|bottomrule|hline)/g, '')
      .replace(/\\cline\{[^}]*\}/g, '')
      .replace(/\\cmidrule(?:\([^)]*\))?\{[^}]*\}/g, '')
      .replace(/\\specialrule\{[^}]*\}\{[^}]*\}\{[^}]*\}/g, '')
      .replace(/\\rule(?:\[[^\]]*\])?\{[^}]*\}\{[^}]*\}/g, '')
      .replace(/\\addlinespace(?:\[[^\]]*\])?/g, '')
      .trim();

    if (!cleanRow) continue;

    const cells: string[] = [];
    const rowMerges: Array<{ col: number; colSpan: number }> = [];

    for (const rawCell of splitAtTopLevel(cleanRow, 'cells')) {
      let cellText = rawCell.trim();
      let colSpan = 1;

      const multiCol = unwrapPairedMacroArgs(cellText, 'multicolumn');
      if (multiCol) {
        colSpan = Math.max(1, Number.parseInt(multiCol.firstArg, 10) || 1);
        cellText = multiCol.thirdArg;
      }
      const multiRow = unwrapPairedMacroArgs(cellText, 'multirow');
      if (multiRow) {
        cellText = multiRow.thirdArg.replace(/\\vspace\{[^}]*\}/g, '').trim();
      }

      if (colSpan > 1) rowMerges.push({ col: cells.length, colSpan });
      cells.push(unescapeTableCell(cellText));
      for (let s = 1; s < colSpan; s++) cells.push('');
    }

    parsedRows.push(cells);
    rawMergesByParsedRow.push(rowMerges);

    if (
      parsedRows.length === 1 &&
      (/\\(midrule|cmidrule|hline)/.test(rawRow) ||
        (i + 1 < rawRows.length && /\\(midrule|cmidrule|hline)/.test(rawRows[i + 1]!)))
    ) {
      detectedHeader = true;
    }
  }

  if (parsedRows.length === 0) return null;

  const cols = Math.max(alignments.length, ...parsedRows.map((r) => r.length), 1);
  while (alignments.length < cols) alignments.push('c');

  const hasHeader = Boolean(detectedHeader || (parsedRows.length > 1 && hasBooktabs));
  const merges: TableCellMerge[] = [];
  const padRow = (row: string[]) => Array.from({ length: cols }, (_, c) => row[c] || '');

  const headers = hasHeader ? padRow(parsedRows[0]!) : Array.from({ length: cols }, () => '');
  const data = (hasHeader ? parsedRows.slice(1) : parsedRows).map(padRow);

  if (hasHeader) {
    for (const m of rawMergesByParsedRow[0] || []) merges.push({ row: -1, col: m.col, colSpan: m.colSpan });
    rawMergesByParsedRow.slice(1).forEach((list, rIdx) => {
      for (const m of list) merges.push({ row: rIdx, col: m.col, colSpan: m.colSpan });
    });
  } else {
    rawMergesByParsedRow.forEach((list, rIdx) => {
      for (const m of list) merges.push({ row: rIdx, col: m.col, colSpan: m.colSpan });
    });
  }

  const hasHline = /\\hline/.test(rawBody);
  const borders: TableBorderConfig =
    style === 'bordered'
      ? { outer: true, innerHorizontal: true, innerVertical: true }
      : { outer: outerVertical || (hasHline && !hasBooktabs), innerHorizontal: hasHline, innerVertical };

  return {
    rows: data.length,
    cols,
    headers,
    data,
    alignments,
    style,
    caption,
    label,
    placement,
    centering,
    hasHeaderRow: hasHeader,
    merges,
    borders,
    wrapInTableEnv: /\\begin\{table\*?\}/.test(latex),
  };
}

export function parseDelimitedTextToGrid(
  text: string,
  hasHeaderRow: boolean = true,
): { headers: string[]; data: string[][]; cols: number; rows: number } {
  if (!text || !text.trim()) return { headers: [], data: [], cols: 0, rows: 0 };

  const sampleLine = text.split(/\r?\n/)[0] || '';
  let delimiter = '\t';
  if (!sampleLine.includes('\t')) {
    if (sampleLine.includes(',')) delimiter = ',';
    else if (sampleLine.includes(';')) delimiter = ';';
  }

  const parseCsvLine = (line: string): string[] => {
    const entries: string[] = [];
    let i = 0;
    const len = line.length;
    while (i <= len) {
      if (i < len && line[i] === '"') {
        // Quoted field (O(N) single-pass state machine, immune to ReDoS)
        i++;
        let field = '';
        while (i < len) {
          if (line[i] === '"') {
            if (i + 1 < len && line[i + 1] === '"') {
              field += '"';
              i += 2;
            } else {
              i++;
              break;
            }
          } else {
            field += line[i++];
          }
        }
        entries.push(field.trim());
        while (i < len && line[i] !== ',') i++;
        if (i < len && line[i] === ',') {
          i++;
          if (i === len) {
            entries.push('');
            break;
          }
        } else {
          break;
        }
      } else {
        const start = i;
        while (i < len && line[i] !== ',') i++;
        entries.push(line.slice(start, i).trim());
        if (i < len && line[i] === ',') {
          i++;
          if (i === len) {
            entries.push('');
            break;
          }
        } else {
          break;
        }
      }
    }
    return entries;
  };

  const lines = text.trim().split(/\r?\n/).filter((l) => l.trim().length > 0);
  const rows: string[][] = lines.map((line) => {
    if (delimiter === ',') {
      return parseCsvLine(line);
    }
    return line.split(delimiter).map((c) => c.trim());
  });

  const cols = Math.max(...rows.map((r) => r.length), 1);
  const normalized = rows.map((r) => {
    const row = [...r];
    while (row.length < cols) row.push('');
    return row;
  });

  const headers = hasHeaderRow && normalized.length > 0 ? normalized[0]! : Array.from({ length: cols }, () => '');
  const data = hasHeaderRow && normalized.length > 0 ? normalized.slice(1) : normalized;
  return { headers, data, cols, rows: data.length };
}
