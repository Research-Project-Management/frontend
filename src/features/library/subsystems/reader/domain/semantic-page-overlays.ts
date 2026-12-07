/**
 * Semantic Page Overlay Builder (Column Text Block Grouping & Pass 1 / Pass 2 Matching).
 */

import {
  measureProportionalSubstringRatios,
  type PdfPageHoverGeometry,
  type PdfTextTokenGeometry,
} from '@/features/library/subsystems/reader/domain/annotation-geometry';
import {
  AUTHOR_YEAR_CITATION_RE,
  BRACKET_CITATION_RE,
  FIGURE_CITATION_RE,
  TABLE_CITATION_RE,
  extractSlicedTextForLink,
  hasOverlappingOverlay,
  isExternalLinkOnly,
  resolveAuthorYearMatch,
  resolveBracketEntries,
  resolveFigureByNumber,
  resolveLinkText,
  resolveTableByNumber,
  type NormalizedPdfRect,
  type SemanticLookupIndex,
  type SemanticOverlayEntry,
  type SemanticPageOverlay,
} from './semantic-citation-resolvers';

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function round4(value: number): number {
  return Number(clamp01(value).toFixed(4));
}

function toNormalizedPdfRect(x1: number, y1: number, x2: number, y2: number): NormalizedPdfRect {
  const nx1 = round4(Math.min(x1, x2));
  const ny1 = round4(Math.min(y1, y2));
  const nx2 = round4(Math.max(x1, x2));
  const ny2 = round4(Math.max(y1, y2));
  return {
    x1: nx1,
    y1: ny1,
    x2: nx2,
    y2: ny2,
    width: round4(Math.max(0, nx2 - nx1)),
    height: round4(Math.max(0, ny2 - ny1)),
  };
}

interface VisualSegment {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  items: PdfTextTokenGeometry[];
}

interface BlockTextSlice {
  segmentId: number;
  startChar: number;
  endChar: number;
  item: PdfTextTokenGeometry;
}

interface ColumnTextBlock {
  segments: VisualSegment[];
  slices: BlockTextSlice[];
  text: string;
}

function groupTextItemsIntoBlocks(textItems: PdfTextTokenGeometry[]): ColumnTextBlock[] {
  const valid = textItems
    .filter((item) => item.str && item.x2 > item.x1 && item.y2 > item.y1)
    .sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1);

  if (valid.length === 0) return [];

  const rows: PdfTextTokenGeometry[][] = [];
  for (const item of valid) {
    const itemCy = (item.y1 + item.y2) / 2;
    const itemH = item.y2 - item.y1;
    let matchedRow: PdfTextTokenGeometry[] | undefined;

    for (const row of rows) {
      const ref = row[0];
      if (!ref) continue;
      const refCy = (ref.y1 + ref.y2) / 2;
      const maxH = Math.max(itemH, ref.y2 - ref.y1);
      if (Math.abs(itemCy - refCy) <= maxH * 0.5) {
        matchedRow = row;
        break;
      }
    }

    if (matchedRow) {
      matchedRow.push(item);
    } else {
      rows.push([item]);
    }
  }

  const segments: VisualSegment[] = [];
  let nextSegId = 0;

  for (const row of rows) {
    row.sort((a, b) => a.x1 - b.x1);
    const firstRowItem = row[0];
    if (!firstRowItem) continue;
    let currentItems: PdfTextTokenGeometry[] = [firstRowItem];
    let segX1 = firstRowItem.x1;
    let segY1 = firstRowItem.y1;
    let segX2 = firstRowItem.x2;
    let segY2 = firstRowItem.y2;

    const flushSegment = () => {
      segments.push({
        id: nextSegId++,
        x1: segX1,
        y1: segY1,
        x2: segX2,
        y2: segY2,
        items: currentItems,
      });
    };

    for (let i = 1; i < row.length; i++) {
      const item = row[i];
      if (!item) continue;
      const avgH = Math.max(0.008, segY2 - segY1, item.y2 - item.y1);
      const horizontalGap = item.x1 - segX2;
      if (horizontalGap <= Math.max(0.035, avgH * 2.5)) {
        currentItems.push(item);
        segX1 = Math.min(segX1, item.x1);
        segY1 = Math.min(segY1, item.y1);
        segX2 = Math.max(segX2, item.x2);
        segY2 = Math.max(segY2, item.y2);
      } else {
        flushSegment();
        currentItems = [item];
        segX1 = item.x1;
        segY1 = item.y1;
        segX2 = item.x2;
        segY2 = item.y2;
      }
    }
    flushSegment();
  }

  segments.sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1);
  const stackedGroups: VisualSegment[][] = [];

  for (const seg of segments) {
    const segH = Math.max(0.008, seg.y2 - seg.y1);
    const segW = seg.x2 - seg.x1;
    let bestGroup: VisualSegment[] | undefined;

    for (let gIdx = stackedGroups.length - 1; gIdx >= 0; gIdx--) {
      const group = stackedGroups[gIdx];
      if (!group) continue;
      const prev = group[group.length - 1];
      if (!prev) continue;
      const prevH = Math.max(0.008, prev.y2 - prev.y1);
      const prevW = prev.x2 - prev.x1;
      const lineStepGap = seg.y1 - prev.y2;
      const horizOverlap = Math.min(seg.x2, prev.x2) - Math.max(seg.x1, prev.x1);
      const minW = Math.min(segW, prevW);
      const alignedColumn =
        (minW > 0 && horizOverlap >= minW * 0.25) || Math.abs(seg.x1 - prev.x1) <= 0.06;

      if (
        alignedColumn &&
        seg.y1 >= prev.y1 - segH * 0.25 &&
        lineStepGap <= Math.max(segH, prevH) * 1.8
      ) {
        bestGroup = group;
        break;
      }
    }

    if (bestGroup) {
      bestGroup.push(seg);
    } else {
      stackedGroups.push([seg]);
    }
  }

  return stackedGroups.map((group) => {
    let text = '';
    const slices: BlockTextSlice[] = [];

    for (let sIdx = 0; sIdx < group.length; sIdx++) {
      const seg = group[sIdx];
      if (!seg) continue;
      if (sIdx > 0 && text.length > 0 && !/\s$/.test(text)) {
        text += ' ';
      }

      for (let iIdx = 0; iIdx < seg.items.length; iIdx++) {
        const item = seg.items[iIdx];
        if (!item) continue;
        if (iIdx > 0) {
          const prevItem = seg.items[iIdx - 1];
          if (prevItem) {
            const gap = item.x1 - prevItem.x2;
            if (gap > 0.002 && text.length > 0 && !/\s$/.test(text) && !/^\s/.test(item.str)) {
              text += ' ';
            }
          }
        }
        const startChar = text.length;
        text += item.str;
        const endChar = text.length;
        slices.push({
          segmentId: seg.id,
          startChar,
          endChar,
          item,
        });
      }
    }

    return { segments: group, slices, text };
  });
}

function computeSliceRects(
  block: ColumnTextBlock,
  matchStart: number,
  matchEnd: number,
): NormalizedPdfRect[] {
  const bySegment = new Map<number, { x1: number; y1: number; x2: number; y2: number }>();

  for (const slice of block.slices) {
    if (slice.endChar <= matchStart || slice.startChar >= matchEnd) {
      continue;
    }
    const { item } = slice;
    const totalLen = item.str.length;
    if (totalLen <= 0) continue;

    let subStart = Math.max(0, matchStart - slice.startChar);
    let subEnd = Math.min(totalLen, matchEnd - slice.startChar);
    while (subStart < subEnd && /\s/.test(item.str.charAt(subStart))) {
      subStart += 1;
    }
    while (subEnd > subStart && /\s/.test(item.str.charAt(subEnd - 1))) {
      subEnd -= 1;
    }
    if (subEnd <= subStart) continue;

    const measured = measureProportionalSubstringRatios(
      item.str,
      subStart,
      subEnd,
      item.fontFamily,
      item.isItalic,
    );
    const r0 = measured ? measured[0] : clamp01(subStart / totalLen);
    const r1 = measured ? measured[1] : clamp01(Math.max(r0, subEnd / totalLen));

    const w = item.x2 - item.x1;
    const subX1 = item.x1 + w * r0;
    const subX2 = item.x1 + w * r1;
    if (subX2 <= subX1) continue;

    const existing = bySegment.get(slice.segmentId);
    if (existing) {
      existing.x1 = Math.min(existing.x1, subX1);
      existing.y1 = Math.min(existing.y1, item.y1);
      existing.x2 = Math.max(existing.x2, subX2);
      existing.y2 = Math.max(existing.y2, item.y2);
    } else {
      bySegment.set(slice.segmentId, {
        x1: subX1,
        y1: item.y1,
        x2: subX2,
        y2: item.y2,
      });
    }
  }

  return Array.from(bySegment.values()).map((b) =>
    toNormalizedPdfRect(b.x1, b.y1, b.x2, b.y2),
  );
}

const BIBLIOGRAPHY_HEADING_RE =
  /^\s*(?:(?:\d+(?:\.\d+)*\.?|[IVX]+\.?)\s+)?(?:r\s*eferences|b\s*ibliography|works\s+cited|literature\s+cited)\s*$/i;

function isMatchAtSegmentLineStart(block: ColumnTextBlock, matchStart: number): boolean {
  const firstSlice = block.slices.find(
    (s) => s.endChar > matchStart && s.startChar <= matchStart,
  );
  if (!firstSlice) return false;
  let segStart = firstSlice.startChar;
  for (const s of block.slices) {
    if (s.segmentId === firstSlice.segmentId && s.startChar < segStart) {
      segStart = s.startChar;
    }
  }
  return block.text.slice(segStart, matchStart).trim().length === 0;
}

export function buildSemanticPageOverlays(
  pageNumber: number,
  geometry: PdfPageHoverGeometry,
  lookup: SemanticLookupIndex,
): SemanticPageOverlay[] {
  const overlays: SemanticPageOverlay[] = [];
  let seq = 0;

  const blocks = groupTextItemsIntoBlocks(geometry.textItems);

  const isFullBibliographyPage =
    lookup.bibliographyStartPage !== undefined &&
    pageNumber > lookup.bibliographyStartPage &&
    (lookup.bibliographyEndPage === undefined || pageNumber < lookup.bibliographyEndPage);

  const segmentMap = new Map<
    number,
    { startChar: number; endChar: number; x1: number; y1: number; block: ColumnTextBlock }
  >();
  for (const block of blocks) {
    for (const slice of block.slices) {
      const prev = segmentMap.get(slice.segmentId);
      if (prev) {
        prev.startChar = Math.min(prev.startChar, slice.startChar);
        prev.endChar = Math.max(prev.endChar, slice.endChar);
        prev.x1 = Math.min(prev.x1, slice.item.x1);
        prev.y1 = Math.min(prev.y1, slice.item.y1);
      } else {
        segmentMap.set(slice.segmentId, {
          startChar: slice.startChar,
          endChar: slice.endChar,
          x1: slice.item.x1,
          y1: slice.item.y1,
          block,
        });
      }
    }
  }

  const pageSegments = Array.from(segmentMap.values());
  const hasRightColumnSegments = pageSegments.some((seg) => seg.x1 >= 0.48);
  let bibliographyHeading: { x1: number; y1: number; isLeftColumn: boolean } | null = null;
  for (const seg of pageSegments) {
    const segText = seg.block.text.slice(seg.startChar, seg.endChar).trim();
    if (BIBLIOGRAPHY_HEADING_RE.test(segText)) {
      const candidate = {
        x1: seg.x1,
        y1: seg.y1,
        isLeftColumn: seg.x1 < 0.45,
      };
      if (
        !bibliographyHeading ||
        (candidate.isLeftColumn && !bibliographyHeading.isLeftColumn) ||
        (candidate.isLeftColumn === bibliographyHeading.isLeftColumn &&
          candidate.y1 < bibliographyHeading.y1)
      ) {
        bibliographyHeading = candidate;
      }
    }
  }

  const isInBibliographyRegion = (rect: NormalizedPdfRect): boolean => {
    if (isFullBibliographyPage) return true;
    if (!bibliographyHeading) return false;
    if (!hasRightColumnSegments) {
      return rect.y1 >= bibliographyHeading.y1 - 0.005;
    }
    if (bibliographyHeading.isLeftColumn) {
      return rect.x1 >= 0.45 || (rect.x1 < 0.45 && rect.y1 >= bibliographyHeading.y1 - 0.005);
    }
    return rect.x1 >= 0.45 && rect.y1 >= bibliographyHeading.y1 - 0.005;
  };

  let skipStartOfLineBracketLabels = false;
  if (
    !isFullBibliographyPage &&
    !bibliographyHeading &&
    lookup.bibliographyStartPage === undefined &&
    lookup.indexedReferences.length > 0
  ) {
    let startOfLineCount = 0;
    for (const block of blocks) {
      if (!block.text.trim()) continue;
      const regex = new RegExp(BRACKET_CITATION_RE.source, 'g');
      let m: RegExpExecArray | null;
      while ((m = regex.exec(block.text)) !== null) {
        if (
          m[1] &&
          /^\[\s*\d{1,3}\s*\]$/.test(m[0].trim()) &&
          isMatchAtSegmentLineStart(block, m.index) &&
          resolveBracketEntries(m[1], lookup).length === 1
        ) {
          startOfLineCount += 1;
          if (startOfLineCount >= 3) break;
        }
      }
      if (startOfLineCount >= 3) break;
    }
    skipStartOfLineBracketLabels = startOfLineCount >= 3;
  }

  for (const link of geometry.links) {
    const w = link.x2 - link.x1;
    const h = link.y2 - link.y1;
    if (w <= 0 || h <= 0 || w > 0.65 || h > 0.25) continue;
    if (isExternalLinkOnly(link)) continue;

    const { text: linkText, contextPrefix } = extractSlicedTextForLink(link, geometry.textItems);
    const resolved = resolveLinkText(linkText, contextPrefix, lookup);
    if (!resolved || resolved.entries.length === 0) continue;

    const rect = toNormalizedPdfRect(link.x1, link.y1, link.x2, link.y2);
    if (resolved.kind === 'Reference' && isInBibliographyRegion(rect)) continue;
    if (hasOverlappingOverlay([rect], overlays, 0.85)) continue;

    overlays.push({
      id: `p${pageNumber}-link-${seq++}`,
      type: resolved.type,
      source: 'pdf-link',
      pageNumber,
      rects: [rect],
      kind: resolved.kind,
      entries: resolved.entries,
    });
  }

  const runBlockMatcher = (
    regexSource: string,
    flags: string,
    kind: SemanticPageOverlay['kind'],
    type: SemanticPageOverlay['type'],
    resolver: (
      block: ColumnTextBlock,
      m: RegExpExecArray,
    ) => { entries: SemanticOverlayEntry[]; endOverride?: number } | null,
  ) => {
    for (const block of blocks) {
      if (!block.text.trim()) continue;
      const regex = new RegExp(regexSource, flags);
      let m: RegExpExecArray | null;
      while ((m = regex.exec(block.text)) !== null) {
        const res = resolver(block, m);
        if (!res || res.entries.length === 0) continue;

        const matchStart = m.index;
        const matchEnd = res.endOverride ?? matchStart + m[0].length;
        const rects = computeSliceRects(block, matchStart, matchEnd);
        const firstRect = rects[0];
        if (!firstRect) continue;
        if (kind === 'Reference' && isInBibliographyRegion(firstRect)) continue;
        if (
          skipStartOfLineBracketLabels &&
          kind === 'Reference' &&
          /^\[\s*\d{1,3}\s*\]$/.test(block.text.slice(matchStart, matchEnd).trim()) &&
          isMatchAtSegmentLineStart(block, matchStart)
        ) {
          continue;
        }
        if (hasOverlappingOverlay(rects, overlays, 0.5)) continue;

        overlays.push({
          id: `p${pageNumber}-match-${seq++}`,
          type,
          source: 'matched',
          pageNumber,
          rects,
          kind,
          entries: res.entries,
          matchedText: block.text.slice(matchStart, matchEnd),
        });
      }
    }
  };

  if (lookup.figureList.length > 0) {
    runBlockMatcher(FIGURE_CITATION_RE.source, 'gi', 'Figure', 'internal-link', (_b, m) => {
      if (!m[1]) return null;
      const entry = resolveFigureByNumber(m[1], lookup);
      return entry ? { entries: [entry] } : null;
    });
  }

  if (lookup.tableList.length > 0) {
    runBlockMatcher(TABLE_CITATION_RE.source, 'gi', 'Table', 'internal-link', (_b, m) => {
      if (!m[1]) return null;
      const entry = resolveTableByNumber(m[1], lookup);
      return entry ? { entries: [entry] } : null;
    });
  }

  if (lookup.indexedReferences.length > 0 && !isFullBibliographyPage) {
    runBlockMatcher(BRACKET_CITATION_RE.source, 'g', 'Reference', 'citation', (_b, m) => {
      if (!m[1]) return null;
      const entries = resolveBracketEntries(m[1], lookup);
      return entries.length > 0 ? { entries } : null;
    });

    runBlockMatcher(AUTHOR_YEAR_CITATION_RE.source, 'gu', 'Reference', 'citation', (_b, m) => {
      const entry = resolveAuthorYearMatch(m, lookup);
      if (!entry) return null;
      const rawMatch = m[0];
      const trimClosingParen = rawMatch.endsWith(')') && !rawMatch.includes('(');
      return {
        entries: [entry],
        endOverride: trimClosingParen ? m.index + rawMatch.length - 1 : undefined,
      };
    });
  }

  return overlays;
}
