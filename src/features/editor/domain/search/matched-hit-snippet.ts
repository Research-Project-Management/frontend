/**
 * matched-hit-snippet.ts
 *
 * Pure Domain Module for bounded search hit snippet extraction (UTF-16 surrogate-safe)
 * and zero-split `indexOf('\n')` single-match line replacement across multi-MB buffers.
 */

export interface MatchedHitSnippet {
  readonly prefix: string;
  readonly match: string;
  readonly suffix: string;
  readonly truncatedStart: boolean;
  readonly truncatedEnd: boolean;
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

function clampStartAtCodePointBoundary(text: string, index: number): number {
  const clamped = Math.max(0, Math.min(index, text.length));
  if (
    clamped > 0 &&
    clamped < text.length &&
    isLowSurrogate(text.charCodeAt(clamped)) &&
    isHighSurrogate(text.charCodeAt(clamped - 1))
  ) {
    return clamped + 1;
  }
  return clamped;
}

function clampEndAtCodePointBoundary(text: string, index: number): number {
  const clamped = Math.max(0, Math.min(index, text.length));
  if (
    clamped > 0 &&
    clamped < text.length &&
    isHighSurrogate(text.charCodeAt(clamped - 1)) &&
    isLowSurrogate(text.charCodeAt(clamped))
  ) {
    return clamped - 1;
  }
  return clamped;
}

/**
 * Extracts a bounded, UTF-16 surrogate-safe preview window around `[matchStart, matchEnd)`
 * so 1 MB single-line `pgfplots` search hits render ~260 chars in DOM instead of 1 MB.
 */
export function extractMatchedHitSnippet(
  lineText: string,
  matchStart: number,
  matchEnd: number,
  radiusChars = 120,
  maxMatchChars = 200,
): MatchedHitSnippet {
  const len = lineText.length;
  if (len === 0) {
    return {
      prefix: '',
      match: '',
      suffix: '',
      truncatedStart: false,
      truncatedEnd: false,
    };
  }

  const safeRadius = Math.max(0, radiusChars);
  const safeMaxMatch = Math.max(1, maxMatchChars);
  const safeStart = clampStartAtCodePointBoundary(lineText, matchStart);
  const safeEnd = Math.max(safeStart, clampEndAtCodePointBoundary(lineText, matchEnd));

  const prefixStart = clampStartAtCodePointBoundary(lineText, safeStart - safeRadius);
  const suffixEnd = clampEndAtCodePointBoundary(lineText, safeEnd + safeRadius);

  const rawMatchLen = safeEnd - safeStart;
  let matchSlice: string;
  if (rawMatchLen > safeMaxMatch) {
    const cappedMatchEnd = clampEndAtCodePointBoundary(lineText, safeStart + safeMaxMatch);
    matchSlice = `${lineText.slice(safeStart, Math.max(safeStart, cappedMatchEnd))}…`;
  } else {
    matchSlice = lineText.slice(safeStart, safeEnd);
  }

  return {
    prefix: lineText.slice(prefixStart, safeStart),
    match: matchSlice,
    suffix: lineText.slice(safeEnd, suffixEnd),
    truncatedStart: prefixStart > 0,
    truncatedEnd: suffixEnd < len,
  };
}

/**
 * Replaces a single verified search hit at 1-based `line` and `[matchStart, matchEnd)`
 * using an `indexOf('\n')` scan (zero `split('\n')` / `join('\n')` allocations on multi-MB files).
 */
export function replaceSingleMatchAtLineOffset(params: {
  rawContent: string;
  line: number;
  matchStart: number;
  matchEnd: number;
  checkRe: RegExp;
  replaceText: string;
  useRegex: boolean;
}): { nextContent: string; replacement: string } | null {
  const { rawContent, line, matchStart, matchEnd, checkRe, replaceText, useRegex } = params;
  if (line < 1 || matchStart < 0 || matchStart > matchEnd) return null;

  let currentLine = 1;
  let lineStart = 0;
  const totalLen = rawContent.length;

  while (currentLine < line) {
    const nlIdx = rawContent.indexOf('\n', lineStart);
    if (nlIdx === -1) return null;
    lineStart = nlIdx + 1;
    currentLine++;
  }

  const lineEndNl = rawContent.indexOf('\n', lineStart);
  const lineEnd = lineEndNl === -1 ? totalLen : lineEndNl;
  const lineLen = lineEnd - lineStart;

  if (matchEnd > lineLen) return null;

  const absStart = lineStart + matchStart;
  const absEnd = lineStart + matchEnd;
  const matchedSlice = rawContent.slice(absStart, absEnd);

  checkRe.lastIndex = 0;
  if (!checkRe.test(matchedSlice)) {
    return null;
  }

  checkRe.lastIndex = 0;
  const replacement = useRegex
    ? matchedSlice.replace(checkRe, replaceText)
    : replaceText;

  return {
    nextContent: `${rawContent.slice(0, absStart)}${replacement}${rawContent.slice(absEnd)}`,
    replacement,
  };
}
