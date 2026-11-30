/**
 * latex-scanner.ts
 *
 * Shared O(N) LaTeX Lexer Kernel (Domain Layer).
 *
 * Centralizes backslash-parity escape checks, comment stripping, arbitrary-depth
 * balanced delimiter scanning (`{...}`, `(...)`, `[...]`, `"..."`), and a single
 * chronological State-Machine pass (`scanLatexRegions`) across prose, comment,
 * verbatim (`verbatim`, `lstlisting`, `minted`, `\verb`), and math modes.
 */

export type LatexLexMode = 'prose' | 'comment' | 'verbatim' | 'math';

export type LatexMathDelimiter = '$' | '$$' | '\\(' | '\\[' | 'env';

export interface LatexRegion {
  readonly mode: LatexLexMode;
  readonly from: number;
  readonly to: number;
  readonly name?: string;
  readonly delimiter?: LatexMathDelimiter;
  readonly unclosed?: boolean;
}

export interface BalancedGroupSpan {
  readonly openIndex: number;
  readonly closeIndex: number;
  readonly contentStart: number;
  readonly contentEnd: number;
  readonly inner: string;
  readonly raw: string;
}

export interface ReadBalancedGroupOptions {
  /**
   * When true (BibTeX outer `@entry{...}` / `@entry(...)` blocks), `"` at depth 1
   * toggles quote shielding so braces inside quoted field values do not close the entry.
   */
  readonly allowTopLevelQuotes?: boolean;
}

export const LATEX_VERBATIM_ENVS: ReadonlySet<string> = new Set([
  'verbatim',
  'verbatim*',
  'lstlisting',
  'minted',
  'comment',
  'filecontents',
  'filecontents*',
]);

export const LATEX_MATH_ENVS: ReadonlySet<string> = new Set([
  'equation',
  'equation*',
  'align',
  'align*',
  'alignat',
  'alignat*',
  'gather',
  'gather*',
  'multline',
  'multline*',
  'flalign',
  'flalign*',
  'eqnarray',
  'eqnarray*',
  'math',
  'displaymath',
  'tikzpicture',
  'tikzpicture*',
]);

/**
 * Returns true iff the character at `index` is preceded by an odd number of consecutive `\` characters.
 */
export function isEscapedAt(source: string, index: number): boolean {
  if (index <= 0 || index > source.length) return false;
  let backslashes = 0;
  for (let j = index - 1; j >= 0 && source.charCodeAt(j) === 92 /* '\\' */; j--) {
    backslashes++;
  }
  return (backslashes & 1) === 1;
}

/**
 * Finds the index of the first unescaped `%` in `line` at or after `startOffset`, or `-1`.
 */
export function findUnescapedCommentIndex(line: string, startOffset = 0): number {
  for (let i = Math.max(0, startOffset); i < line.length; i++) {
    if (line.charCodeAt(i) === 37 /* '%' */ && !isEscapedAt(line, i)) {
      return i;
    }
  }
  return -1;
}

/**
 * Strips from the first unescaped `%` to end of line.
 */
export function stripLineComment(line: string): string {
  const idx = findUnescapedCommentIndex(line);
  return idx === -1 ? line : line.slice(0, idx);
}

/**
 * Replaces from the first unescaped `%` to end of line with spaces, preserving 1:1 character offsets.
 */
export function stripLineCommentPreservingLength(line: string): string {
  const idx = findUnescapedCommentIndex(line);
  return idx === -1 ? line : `${line.slice(0, idx)}${' '.repeat(line.length - idx)}`;
}

const MATCHING_CLOSE_BY_OPEN: Readonly<Record<string, string>> = {
  '{': '}',
  '(': ')',
  '[': ']',
  '"': '"',
};

/**
 * Reads a balanced `{...}`, `(...)`, `[...]`, or `"..."` group starting at `openIndex`
 * with exact even/odd backslash parity (correctly closing `"foo\\"`).
 */
export function readBalancedGroup(
  source: string,
  openIndex: number,
  options?: ReadBalancedGroupOptions,
): BalancedGroupSpan | null {
  if (openIndex < 0 || openIndex >= source.length) return null;
  const openCh = source[openIndex]!;
  const closeCh = MATCHING_CLOSE_BY_OPEN[openCh];
  if (!closeCh) return null;

  if (openCh === '"') {
    for (let i = openIndex + 1; i < source.length; i++) {
      if (source.charCodeAt(i) === 34 /* '"' */ && !isEscapedAt(source, i)) {
        return {
          openIndex,
          closeIndex: i,
          contentStart: openIndex + 1,
          contentEnd: i,
          inner: source.slice(openIndex + 1, i),
          raw: source.slice(openIndex, i + 1),
        };
      }
    }
    return null;
  }

  const allowQuotes = Boolean(options?.allowTopLevelQuotes);
  let depth = 1;
  let inQuotes = false;

  for (let i = openIndex + 1; i < source.length; i++) {
    const ch = source[i]!;
    if (ch === '\\') {
      i++;
      continue;
    }
    if (allowQuotes && ch === '"' && depth === 1) {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes) {
      if (ch === openCh) {
        depth++;
      } else if (ch === closeCh) {
        depth--;
        if (depth === 0) {
          return {
            openIndex,
            closeIndex: i,
            contentStart: openIndex + 1,
            contentEnd: i,
            inner: source.slice(openIndex + 1, i),
            raw: source.slice(openIndex, i + 1),
          };
        }
      }
    }
  }

  return null;
}

function matchEnvControlAt(
  source: string,
  index: number,
  keyword: 'begin' | 'end',
): { envName: string; endOffset: number } | null {
  if (source.charCodeAt(index) !== 92 /* '\\' */) return null;
  if (!source.startsWith(keyword, index + 1)) return null;
  let cursor = index + 1 + keyword.length;
  if (cursor < source.length && /[a-zA-Z@]/.test(source[cursor]!)) return null;
  while (cursor < source.length && (source[cursor] === ' ' || source[cursor] === '\t')) cursor++;
  if (source[cursor] !== '{') return null;
  const closeBrace = source.indexOf('}', cursor + 1);
  if (closeBrace === -1) return null;
  const lineBreak = source.indexOf('\n', cursor + 1);
  if (lineBreak !== -1 && lineBreak < closeBrace) return null;
  const envName = source.slice(cursor + 1, closeBrace).trim();
  if (!envName) return null;
  return { envName, endOffset: closeBrace + 1 };
}

function matchInlineVerbAt(
  source: string,
  index: number,
): { to: number; unclosed: boolean } | null {
  if (!source.startsWith('\\verb', index)) return null;
  let cursor = index + 5;
  if (source[cursor] === '*') cursor++;
  else if (cursor < source.length && /[a-zA-Z@]/.test(source[cursor]!)) return null;

  if (cursor >= source.length) return null;
  const delim = source[cursor]!;
  if (/\s|[a-zA-Z]/.test(delim)) return null;

  const lineEnd = source.indexOf('\n', cursor + 1);
  const bound = lineEnd === -1 ? source.length : lineEnd;
  const closeIdx = source.indexOf(delim, cursor + 1);
  if (closeIdx !== -1 && closeIdx < bound) {
    return { to: closeIdx + 1, unclosed: false };
  }
  return { to: bound, unclosed: true };
}

function findMatchingEnvEnd(
  source: string,
  startOffset: number,
  envName: string,
  allowNested: boolean,
): { to: number; unclosed: boolean } {
  let depth = 1;
  let i = startOffset;
  while (i < source.length) {
    const slashIdx = source.indexOf('\\', i);
    if (slashIdx === -1) break;
    if (!isEscapedAt(source, slashIdx)) {
      if (allowNested) {
        const beginHit = matchEnvControlAt(source, slashIdx, 'begin');
        if (beginHit && beginHit.envName === envName) {
          depth++;
          i = beginHit.endOffset;
          continue;
        }
      }
      const endHit = matchEnvControlAt(source, slashIdx, 'end');
      if (endHit && endHit.envName === envName) {
        depth--;
        if (depth === 0) {
          return { to: endHit.endOffset, unclosed: false };
        }
        i = endHit.endOffset;
        continue;
      }
    }
    i = slashIdx + 1;
  }
  return { to: source.length, unclosed: true };
}

const MATH_SPECIAL_RE = /[%$\\\n]/g;
const PROSE_SPECIAL_RE = /[%$\\]/g;

function scanMathDelimitedUntilClose(
  source: string,
  openFrom: number,
  bodyStart: number,
  delimiter: '$' | '$$' | '\\(' | '\\[',
): LatexRegion {
  const breakOnBlankLine = delimiter === '$' || delimiter === '\\(';
  let pos = bodyStart;
  while (pos < source.length) {
    MATH_SPECIAL_RE.lastIndex = pos;
    const hit = MATH_SPECIAL_RE.exec(source);
    if (!hit) break;
    const i = hit.index;
    const code = source.charCodeAt(i);

    if (code === 37 /* '%' */ && !isEscapedAt(source, i)) {
      const nl = source.indexOf('\n', i + 1);
      if (nl === -1) return { mode: 'math', from: openFrom, to: source.length, delimiter, unclosed: true };
      pos = nl;
      continue;
    }
    if (breakOnBlankLine && code === 10 /* '\n' */) {
      let k = i + 1;
      while (k < source.length && (source[k] === ' ' || source[k] === '\t' || source[k] === '\r')) k++;
      if (k < source.length && source[k] === '\n') {
        return { mode: 'math', from: openFrom, to: i, delimiter, unclosed: true };
      }
      pos = i + 1;
      continue;
    }
    if (delimiter === '$$' && code === 36 && source.charCodeAt(i + 1) === 36 && !isEscapedAt(source, i)) {
      return { mode: 'math', from: openFrom, to: i + 2, delimiter, unclosed: false };
    }
    if (delimiter === '$' && code === 36 && !isEscapedAt(source, i)) {
      return { mode: 'math', from: openFrom, to: i + 1, delimiter, unclosed: false };
    }
    if (delimiter === '\\(' && code === 92 && source[i + 1] === ')' && !isEscapedAt(source, i)) {
      return { mode: 'math', from: openFrom, to: i + 2, delimiter, unclosed: false };
    }
    if (delimiter === '\\[' && code === 92 && source[i + 1] === ']' && !isEscapedAt(source, i)) {
      return { mode: 'math', from: openFrom, to: i + 2, delimiter, unclosed: false };
    }
    pos = code === 92 && !isEscapedAt(source, i) ? i + 2 : i + 1;
  }
  return { mode: 'math', from: openFrom, to: source.length, delimiter, unclosed: true };
}

/**
 * Single chronological O(N) lexer pass partitioning `source` into contiguous
 * `prose`, `comment`, `verbatim`, and `math` regions.
 */
export function scanLatexRegions(source: string): readonly LatexRegion[] {
  const regions: LatexRegion[] = [];
  const len = source.length;
  if (len === 0) return regions;

  let proseStart = 0;
  let pos = 0;

  const flushProseBefore = (idx: number): void => {
    if (idx > proseStart) {
      regions.push({ mode: 'prose', from: proseStart, to: idx });
    }
  };

  while (pos < len) {
    PROSE_SPECIAL_RE.lastIndex = pos;
    const hit = PROSE_SPECIAL_RE.exec(source);
    if (!hit) break;
    const i = hit.index;
    const code = source.charCodeAt(i);

    if (code === 37 /* '%' */ && !isEscapedAt(source, i)) {
      flushProseBefore(i);
      const nl = source.indexOf('\n', i + 1);
      const end = nl === -1 ? len : nl;
      regions.push({ mode: 'comment', from: i, to: end });
      pos = end;
      proseStart = end;
      continue;
    }

    if (code === 92 /* '\\' */ && !isEscapedAt(source, i)) {
      const next = source[i + 1];
      if (next === '(') {
        flushProseBefore(i);
        const mathReg = scanMathDelimitedUntilClose(source, i, i + 2, '\\(');
        regions.push(mathReg);
        pos = mathReg.to;
        proseStart = pos;
        continue;
      }
      if (next === '[') {
        flushProseBefore(i);
        const mathReg = scanMathDelimitedUntilClose(source, i, i + 2, '\\[');
        regions.push(mathReg);
        pos = mathReg.to;
        proseStart = pos;
        continue;
      }
      if (next === 'v') {
        const verbHit = matchInlineVerbAt(source, i);
        if (verbHit) {
          flushProseBefore(i);
          regions.push({
            mode: 'verbatim',
            from: i,
            to: verbHit.to,
            name: 'verb',
            unclosed: verbHit.unclosed,
          });
          pos = verbHit.to;
          proseStart = pos;
          continue;
        }
      }
      if (next === 'b') {
        const beginHit = matchEnvControlAt(source, i, 'begin');
        if (beginHit) {
          if (LATEX_VERBATIM_ENVS.has(beginHit.envName)) {
            flushProseBefore(i);
            const endEnv = findMatchingEnvEnd(source, beginHit.endOffset, beginHit.envName, false);
            regions.push({
              mode: 'verbatim',
              from: i,
              to: endEnv.to,
              name: beginHit.envName,
              unclosed: endEnv.unclosed,
            });
            pos = endEnv.to;
            proseStart = pos;
            continue;
          }
          if (LATEX_MATH_ENVS.has(beginHit.envName)) {
            flushProseBefore(i);
            const endEnv = findMatchingEnvEnd(source, beginHit.endOffset, beginHit.envName, true);
            regions.push({
              mode: 'math',
              from: i,
              to: endEnv.to,
              name: beginHit.envName,
              delimiter: 'env',
              unclosed: endEnv.unclosed,
            });
            pos = endEnv.to;
            proseStart = pos;
            continue;
          }
        }
      }
      pos = i + 2;
      continue;
    }

    if (code === 36 /* '$' */ && !isEscapedAt(source, i)) {
      flushProseBefore(i);
      const isDisplay = source.charCodeAt(i + 1) === 36;
      const mathReg = scanMathDelimitedUntilClose(
        source,
        i,
        i + (isDisplay ? 2 : 1),
        isDisplay ? '$$' : '$',
      );
      regions.push(mathReg);
      pos = mathReg.to;
      proseStart = pos;
      continue;
    }

    pos = i + 1;
  }

  flushProseBefore(len);
  return regions;
}

/**
 * Replaces every region whose mode is in `modesToMask` with spaces while preserving `\n`
 * characters so all line numbers and byte offsets remain 1:1 identical to `source`.
 */
export function maskLatexRegionsPreservingLayout(
  source: string,
  modesToMask: ReadonlySet<LatexLexMode>,
  regions: readonly LatexRegion[] = scanLatexRegions(source),
): string {
  if (source.length === 0 || regions.length === 0) return source;
  const chunks: string[] = [];
  for (const r of regions) {
    const slice = source.slice(r.from, r.to);
    if (!modesToMask.has(r.mode)) {
      chunks.push(slice);
    } else if (!slice.includes('\n')) {
      chunks.push(' '.repeat(slice.length));
    } else {
      chunks.push(slice.replace(/[^\n]/g, ' '));
    }
  }
  return chunks.join('');
}

/**
 * Returns true if `[from, to]` falls inside or overlaps a `verbatim` region (`verbatim`, `lstlisting`, `minted`, `\verb`).
 */
export function isSpanInVerbatimRegion(
  source: string,
  from: number,
  to: number,
  regions: readonly LatexRegion[] = scanLatexRegions(source),
): boolean {
  for (const r of regions) {
    if (r.mode !== 'verbatim') continue;
    if (from === to) {
      if (from >= r.from && from <= r.to) return true;
    } else if (from < r.to && to > r.from) {
      return true;
    }
  }
  return false;
}
