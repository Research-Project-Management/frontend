/**
 * anchor-resolution.ts
 *
 * Unified Anchor & Slice Resolution Engine (Domain Layer).
 *
 * Implements GoF Chain of Responsibility (`YjsRelative` -> `ExactOffset` -> `LineWindowSubstring`)
 * producing a branded `VerifiedAnchorSlice` proof or explicit `AnchorResolutionResult` state
 * (`resolved` | `already_applied` | `ambiguous` | `orphaned`), backed by an O(log N)
 * binary-searched `LineOffsetsIndex`.
 */

const VERIFIED_ANCHOR_BRAND: unique symbol = Symbol('VerifiedAnchorSlice');

export type AnchorMatchTier =
  | 'yjs_relative'
  | 'exact_offset'
  | 'exact_substring'
  | 'line_window_exact'
  | 'line_window_trimmed'
  | 'zero_width_insert';

export interface VerifiedAnchorSlice {
  readonly [VERIFIED_ANCHOR_BRAND]: true;
  readonly from: number;
  readonly to: number;
  readonly matchedBy: AnchorMatchTier;
  readonly matchedText: string;
  readonly contextPrefix: string;
  readonly contextSuffix: string;
}

export type AnchorResolutionResult =
  | { readonly status: 'resolved'; readonly slice: VerifiedAnchorSlice }
  | { readonly status: 'already_applied'; readonly slice: VerifiedAnchorSlice }
  | { readonly status: 'ambiguous'; readonly candidateCount: number }
  | { readonly status: 'orphaned'; readonly reason: string };

export interface AnchorLineSnapshot {
  readonly number: number;
  readonly from: number;
  readonly to: number;
  readonly text: string;
}

/**
 * Structural document reader satisfied natively by both CodeMirror 6 `Text`
 * and `LineOffsetsIndex` without introducing framework imports into `domain/`.
 */
export interface AnchorDocReader {
  readonly length: number;
  readonly lines: number;
  sliceString(from: number, to?: number): string;
  line(n: number): AnchorLineSnapshot;
  lineAt(pos: number): AnchorLineSnapshot;
}

/**
 * O(N) precomputed line-start table with O(log N) binary-searched offset->line lookup
 * and O(1) 1-based line->offset lookup.
 */
export class LineOffsetsIndex implements AnchorDocReader {
  private readonly lineStarts: readonly number[];
  private readonly lineEnds: readonly number[];

  public constructor(private readonly source: string) {
    const starts: number[] = [0];
    const ends: number[] = [];
    const len = source.length;

    for (let i = 0; i < len; i++) {
      if (source.charCodeAt(i) === 10 /* '\n' */) {
        const end = i > 0 && source.charCodeAt(i - 1) === 13 /* '\r' */ ? i - 1 : i;
        ends.push(end);
        starts.push(i + 1);
      }
    }
    const finalEnd = len > 0 && source.charCodeAt(len - 1) === 13 ? len - 1 : len;
    ends.push(finalEnd);

    this.lineStarts = starts;
    this.lineEnds = ends;
  }

  public get length(): number {
    return this.source.length;
  }

  public get lines(): number {
    return this.lineStarts.length;
  }

  public sliceString(from: number, to: number = this.source.length): string {
    const safeFrom = Math.max(0, Math.min(from, this.source.length));
    const safeTo = Math.max(safeFrom, Math.min(to, this.source.length));
    return this.source.slice(safeFrom, safeTo);
  }

  public line(n: number): AnchorLineSnapshot {
    const safeLine = Math.max(1, Math.min(n, this.lineStarts.length));
    const idx = safeLine - 1;
    const from = this.lineStarts[idx]!;
    const to = this.lineEnds[idx]!;
    return { number: safeLine, from, to, text: this.source.slice(from, to) };
  }

  public lineNumberAt(pos: number): number {
    const clamped = Math.max(0, Math.min(pos, this.source.length));
    let low = 0;
    let high = this.lineStarts.length - 1;
    while (low <= high) {
      const mid = (low + high) >>> 1;
      if (this.lineStarts[mid]! <= clamped) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return Math.max(1, high + 1);
  }

  public lineAt(pos: number): AnchorLineSnapshot {
    return this.line(this.lineNumberAt(pos));
  }

  public offsetAt(lineNumber?: number, column1Based?: number, rawOffset?: number): number {
    if (typeof rawOffset === 'number' && !Number.isNaN(rawOffset)) {
      return Math.max(0, Math.min(rawOffset, this.source.length));
    }
    if (!lineNumber || this.lineStarts.length === 0) return 0;
    const ln = this.line(lineNumber);
    const colDelta = Math.max(0, (column1Based ?? 1) - 1);
    return Math.min(ln.from + colDelta, ln.to);
  }
}

export function toAnchorDocReader(doc: string | AnchorDocReader): AnchorDocReader {
  return typeof doc === 'string' ? new LineOffsetsIndex(doc) : doc;
}

export function captureAnchorContext(
  source: string | AnchorDocReader,
  from: number,
  to: number,
): { readonly contextPrefix: string; readonly contextSuffix: string } {
  const doc = toAnchorDocReader(source);
  if (doc.length === 0 || doc.lines === 0) {
    return { contextPrefix: '', contextSuffix: '' };
  }
  const safeFrom = Math.max(0, Math.min(from, doc.length));
  const safeTo = Math.max(safeFrom, Math.min(to, doc.length));
  const startLine = doc.lineAt(safeFrom);
  const endLine = doc.lineAt(safeTo);

  const prefixStart =
    safeFrom > startLine.from
      ? startLine.from
      : startLine.number > 1
        ? doc.line(startLine.number - 1).from
        : 0;
  const suffixEnd =
    safeTo < endLine.to
      ? endLine.to
      : startLine.from === endLine.to && endLine.number < doc.lines
        ? doc.line(endLine.number + 1).to
        : endLine.to;

  return {
    contextPrefix: doc.sliceString(prefixStart, safeFrom),
    contextSuffix: doc.sliceString(safeTo, suffixEnd),
  };
}

export function createVerifiedAnchorSlice(
  source: string | AnchorDocReader,
  from: number,
  to: number,
  matchedBy: AnchorMatchTier,
): VerifiedAnchorSlice {
  const doc = toAnchorDocReader(source);
  const safeFrom = Math.max(0, Math.min(from, doc.length));
  const safeTo = Math.max(safeFrom, Math.min(to, doc.length));
  const { contextPrefix, contextSuffix } = captureAnchorContext(doc, safeFrom, safeTo);
  return {
    [VERIFIED_ANCHOR_BRAND]: true,
    from: safeFrom,
    to: safeTo,
    matchedBy,
    matchedText: doc.sliceString(safeFrom, safeTo),
    contextPrefix,
    contextSuffix,
  };
}

export interface AnchorChainRequest {
  readonly doc: string | AnchorDocReader;
  readonly expectedOriginal?: string;
  readonly expectedSuggested?: string;
  readonly preferSuggestedFirst?: boolean;
  readonly allowZeroWidthInsert?: boolean;
  readonly allowTrimmedLineFallback?: boolean;
  readonly searchScope?: 'window' | 'document';
  readonly relativeRange?: { readonly from: number; readonly to: number } | null;
  readonly rawFromOffset?: number;
  readonly rawToOffset?: number;
  readonly fromLine?: number;
  readonly fromColumn?: number;
  readonly toLine?: number;
  readonly toColumn?: number;
  readonly windowRadiusLines?: number;
}

function classifyVerifiedMatch(
  doc: AnchorDocReader,
  from: number,
  to: number,
  tier: AnchorMatchTier,
  req: AnchorChainRequest,
): AnchorResolutionResult | null {
  if (from < 0 || to < from || to > doc.length) return null;
  const actual = doc.sliceString(from, to);
  const primary = req.preferSuggestedFirst ? req.expectedSuggested : req.expectedOriginal;
  const secondary = req.preferSuggestedFirst ? req.expectedOriginal : req.expectedSuggested;

  if (primary !== undefined && primary.length > 0 && actual === primary) {
    return { status: 'resolved', slice: createVerifiedAnchorSlice(doc, from, to, tier) };
  }
  if (secondary !== undefined && secondary.length > 0 && actual === secondary) {
    const status = req.preferSuggestedFirst ? 'resolved' : 'already_applied';
    return { status, slice: createVerifiedAnchorSlice(doc, from, to, tier) };
  }
  return null;
}

function safeLineColOffset(
  doc: AnchorDocReader,
  lineNum?: number,
  colNum?: number,
): number | null {
  if (!lineNum || doc.lines === 0) return null;
  const safeLine = doc.line(Math.max(1, Math.min(lineNum, doc.lines)));
  const safeCol = Math.max(0, (colNum ?? 1) - 1);
  return Math.min(safeLine.from + safeCol, safeLine.to);
}

type AnchorChainLink = (doc: AnchorDocReader, req: AnchorChainRequest) => AnchorResolutionResult | null;

const yjsRelativeLink: AnchorChainLink = (doc, req) => {
  const rel = req.relativeRange;
  if (!rel) return null;
  const from = Math.max(0, Math.min(rel.from, doc.length));
  const to = Math.max(from, Math.min(rel.to, doc.length));
  if (from < to) {
    return classifyVerifiedMatch(doc, from, to, 'yjs_relative', req);
  }
  if (from === to && req.allowZeroWidthInsert && !(req.expectedOriginal && req.expectedOriginal.length > 0)) {
    return { status: 'resolved', slice: createVerifiedAnchorSlice(doc, from, from, 'zero_width_insert') };
  }
  return null;
};

const exactOffsetLink: AnchorChainLink = (doc, req) => {
  if (
    typeof req.rawFromOffset === 'number' &&
    !Number.isNaN(req.rawFromOffset) &&
    typeof req.rawToOffset === 'number' &&
    !Number.isNaN(req.rawToOffset)
  ) {
    const from = Math.max(0, Math.min(req.rawFromOffset, doc.length));
    const to = Math.max(from, Math.min(req.rawToOffset, doc.length));
    if (from < to) {
      const hit = classifyVerifiedMatch(doc, from, to, 'exact_offset', req);
      if (hit) return hit;
    } else if (from === to && req.allowZeroWidthInsert && !(req.expectedOriginal && req.expectedOriginal.length > 0)) {
      return { status: 'resolved', slice: createVerifiedAnchorSlice(doc, from, from, 'zero_width_insert') };
    }
  }

  if (req.fromLine !== undefined && req.toLine !== undefined && req.toColumn !== undefined) {
    const lineFrom = safeLineColOffset(doc, req.fromLine, req.fromColumn);
    const lineTo = safeLineColOffset(doc, req.toLine, req.toColumn);
    if (lineFrom !== null && lineTo !== null && lineFrom < lineTo) {
      const hit = classifyVerifiedMatch(doc, lineFrom, lineTo, 'exact_offset', req);
      if (hit) return hit;
    }
  }
  return null;
};

function disambiguateCandidates(
  doc: AnchorDocReader,
  rawRanges: ReadonlyArray<{ from: number; to: number }>,
  anchorLine?: number,
  maxLineDistance?: number,
  allowGlobalUnique = false,
): { status: 'unique'; from: number; to: number } | { status: 'ambiguous'; count: number } | null {
  if (rawRanges.length === 0) return null;
  if (rawRanges.length === 1) {
    if (!allowGlobalUnique && anchorLine && maxLineDistance !== undefined) {
      const dist = Math.abs(doc.lineAt(rawRanges[0]!.from).number - anchorLine);
      if (dist > maxLineDistance) return null;
    }
    return { status: 'unique', from: rawRanges[0]!.from, to: rawRanges[0]!.to };
  }
  if (!anchorLine) return { status: 'ambiguous', count: rawRanges.length };

  const scored: Array<{ from: number; to: number; dist: number }> = [];
  for (const r of rawRanges) {
    const dist = Math.abs(doc.lineAt(r.from).number - anchorLine);
    if (maxLineDistance === undefined || dist <= maxLineDistance) {
      scored.push({ from: r.from, to: r.to, dist });
    }
  }
  if (scored.length === 0) return { status: 'ambiguous', count: rawRanges.length };
  if (scored.length === 1) return { status: 'unique', from: scored[0]!.from, to: scored[0]!.to };

  scored.sort((a, b) => a.dist - b.dist);
  if (scored[0]!.dist < scored[1]!.dist) {
    return { status: 'unique', from: scored[0]!.from, to: scored[0]!.to };
  }
  return { status: 'ambiguous', count: scored.length };
}

function searchNeedleCandidates(
  doc: AnchorDocReader,
  needle: string,
  searchFrom: number,
  searchTo: number,
  anchorLine?: number,
  maxLineDistance?: number,
  allowGlobalUnique = false,
): { status: 'unique'; from: number; to: number } | { status: 'ambiguous'; count: number } | null {
  if (!needle) return null;
  const hay = doc.sliceString(searchFrom, searchTo);
  const rawRanges: Array<{ from: number; to: number }> = [];
  let pos = 0;
  while (pos <= hay.length) {
    const idx = hay.indexOf(needle, pos);
    if (idx === -1) break;
    const absFrom = searchFrom + idx;
    const absTo = Math.min(doc.length, absFrom + needle.length);
    rawRanges.push({ from: absFrom, to: absTo });
    pos = idx + 1;
  }
  return disambiguateCandidates(doc, rawRanges, anchorLine, maxLineDistance, allowGlobalUnique);
}

function searchTrimmedLineWindow(
  doc: AnchorDocReader,
  needle: string,
  minLine: number,
  maxLine: number,
  anchorLine?: number,
  maxLineDistance?: number,
  allowGlobalUnique = false,
): { status: 'unique'; from: number; to: number } | { status: 'ambiguous'; count: number } | null {
  const searchLines = needle
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim());
  while (searchLines.length > 0 && searchLines[0] === '') searchLines.shift();
  while (searchLines.length > 0 && searchLines[searchLines.length - 1] === '') searchLines.pop();
  if (searchLines.length === 0) return null;

  const span = searchLines.length;
  if (maxLine - minLine + 1 < span) return null;

  const rawRanges: Array<{ from: number; to: number }> = [];
  for (let startLn = minLine; startLn <= maxLine - span + 1; startLn++) {
    let allMatch = true;
    for (let j = 0; j < span; j++) {
      if (doc.line(startLn + j).text.trim() !== searchLines[j]) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) {
      rawRanges.push({ from: doc.line(startLn).from, to: doc.line(startLn + span - 1).to });
    }
  }
  return disambiguateCandidates(doc, rawRanges, anchorLine, maxLineDistance, allowGlobalUnique);
}

const lineWindowSubstringLink: AnchorChainLink = (doc, req) => {
  if (doc.lines === 0) return null;
  const radius = req.windowRadiusLines ?? 5;
  const isDocScope = req.searchScope === 'document';
  const candidates: Array<{ text: string; isSecondary: boolean }> = [];
  const primary = req.preferSuggestedFirst ? req.expectedSuggested : req.expectedOriginal;
  const secondary = req.preferSuggestedFirst ? req.expectedOriginal : req.expectedSuggested;

  if (primary) candidates.push({ text: primary, isSecondary: false });
  if (secondary && secondary !== primary) candidates.push({ text: secondary, isSecondary: true });

  const hasAnchorLine = typeof req.fromLine === 'number' && req.fromLine >= 1;
  const safeStartLine = hasAnchorLine ? Math.max(1, Math.min(req.fromLine!, doc.lines)) : 1;
  const safeEndLine = hasAnchorLine
    ? Math.max(safeStartLine, Math.min(req.toLine ?? safeStartLine, doc.lines))
    : doc.lines;

  let sawAmbiguousCount = 0;

  for (const { text, isSecondary } of candidates) {
    const status = isSecondary && !req.preferSuggestedFirst ? 'already_applied' : 'resolved';

    if (!isDocScope && hasAnchorLine && !text.includes('\n')) {
      const exactLine = doc.line(safeStartLine);
      const sameLineHit = searchNeedleCandidates(doc, text, exactLine.from, exactLine.to, safeStartLine);
      if (sameLineHit?.status === 'unique') {
        return {
          status,
          slice: createVerifiedAnchorSlice(doc, sameLineHit.from, sameLineHit.to, 'line_window_exact'),
        };
      }
    }

    if (isDocScope || !hasAnchorLine || text.length >= 3 || req.allowTrimmedLineFallback) {
      const minWin = isDocScope || !hasAnchorLine ? 1 : Math.max(1, safeStartLine - radius);
      const maxWin = isDocScope || !hasAnchorLine ? doc.lines : Math.min(doc.lines, safeEndLine + radius);
      const winFrom = doc.line(minWin).from;
      const winTo = doc.line(maxWin).to;
      const disambigRadius = hasAnchorLine ? radius : undefined;

      const winHit = searchNeedleCandidates(
        doc,
        text,
        winFrom,
        winTo,
        hasAnchorLine ? safeStartLine : undefined,
        disambigRadius,
        isDocScope,
      );
      if (winHit?.status === 'unique') {
        const tier: AnchorMatchTier = hasAnchorLine ? 'line_window_exact' : 'exact_substring';
        return { status, slice: createVerifiedAnchorSlice(doc, winHit.from, winHit.to, tier) };
      }
      if (winHit?.status === 'ambiguous') {
        sawAmbiguousCount = Math.max(sawAmbiguousCount, winHit.count);
      }

      if (req.allowTrimmedLineFallback) {
        const trimHit = searchTrimmedLineWindow(
          doc,
          text,
          minWin,
          maxWin,
          hasAnchorLine ? safeStartLine : undefined,
          disambigRadius,
          isDocScope,
        );
        if (trimHit?.status === 'unique') {
          return {
            status,
            slice: createVerifiedAnchorSlice(doc, trimHit.from, trimHit.to, 'line_window_trimmed'),
          };
        }
        if (trimHit?.status === 'ambiguous') {
          sawAmbiguousCount = Math.max(sawAmbiguousCount, trimHit.count);
        }
      }
    }
  }

  if (sawAmbiguousCount > 1) {
    return { status: 'ambiguous', candidateCount: sawAmbiguousCount };
  }

  if (
    req.allowZeroWidthInsert &&
    !(req.expectedOriginal && req.expectedOriginal.length > 0) &&
    hasAnchorLine &&
    (req.toColumn === undefined ||
      (safeStartLine === safeEndLine && (req.fromColumn ?? 1) === req.toColumn))
  ) {
    const pos = safeLineColOffset(doc, safeStartLine, req.fromColumn) ?? 0;
    return { status: 'resolved', slice: createVerifiedAnchorSlice(doc, pos, pos, 'zero_width_insert') };
  }

  return null;
};

const ANCHOR_RESOLUTION_CHAIN: readonly AnchorChainLink[] = [
  yjsRelativeLink,
  exactOffsetLink,
  lineWindowSubstringLink,
];

/**
 * Executes the unified Anchor Resolution Chain (`YjsRelative` -> `ExactOffset` -> `LineWindowSubstring`).
 */
export function resolveAnchorSlice(req: AnchorChainRequest): AnchorResolutionResult {
  const doc = toAnchorDocReader(req.doc);
  for (const link of ANCHOR_RESOLUTION_CHAIN) {
    const outcome = link(doc, req);
    if (outcome) return outcome;
  }
  return { status: 'orphaned', reason: 'Target text was deleted or modified beyond anchor window' };
}
