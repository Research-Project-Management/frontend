/**
 * Semantic Reference & Citation Resolver Helpers.
 */

import type { DocumentFulltext } from '@/features/library/subsystems/reader/types/reader.types';
import type {
  PdfLinkRectGeometry,
  PdfTextTokenGeometry,
} from '@/features/library/subsystems/reader/domain/annotation-geometry';

export interface NormalizedPdfRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width?: number;
  height?: number;
}

export interface SemanticOverlayEntry {
  badge: string;
  title?: string;
  authors?: string;
  venueYear?: string;
  rawFallback?: string;
  rawCitation?: string;
  subtitle?: string;
  snippet?: string;
  targetPage?: number;
  targetYRatio?: number;
  externalUrl?: string;
  referenceIndex?: number;
}

export interface SemanticPageOverlay {
  id: string;
  type: 'citation' | 'internal-link';
  source: 'pdf-link' | 'matched';
  pageNumber: number;
  rects: NormalizedPdfRect[];
  kind: 'Reference' | 'Figure' | 'Table' | 'Section';
  entries: SemanticOverlayEntry[];
  matchedText?: string;
}

export type DocumentReferenceItem = NonNullable<DocumentFulltext['references']>[number];
export type DocumentFigureItem = NonNullable<DocumentFulltext['figures']>[number];
export type DocumentTableItem = NonNullable<DocumentFulltext['tables']>[number];
export type DocumentSectionItem = NonNullable<DocumentFulltext['sections']>[number];

export interface IndexedReferenceEntry {
  index: number;
  ref: DocumentReferenceItem;
  year?: number;
  lowerAuthors: string[];
  lowerCitation: string;
  targetPage?: number;
}

export interface SemanticLookupIndex {
  referencesByNumber: Map<number, IndexedReferenceEntry>;
  referencesByYear: Map<number, IndexedReferenceEntry[]>;
  indexedReferences: IndexedReferenceEntry[];
  figuresByNumber: Map<string, DocumentFigureItem>;
  figureList: Array<{ fig: DocumentFigureItem; lowerLabel: string }>;
  tablesByNumber: Map<string, DocumentTableItem>;
  tableList: Array<{ tbl: DocumentTableItem; lowerLabel: string }>;
  sectionsByNumber: Map<string, DocumentSectionItem>;
  sectionList: DocumentSectionItem[];
  fallbackRefPage?: number;
  bibliographyStartPage?: number;
  bibliographyEndPage?: number;
}

export const AUTHOR_YEAR_CITATION_RE =
  /\b([A-ZÀ-Ỹ][A-Za-zÀ-ỹ'-]{1,24})(?:\s+(?:&|and)\s+([A-ZÀ-Ỹ][A-Za-zÀ-ỹ'-]{1,24})|\s+et\s+al\.?)?(?:\s*,\s*|\s+)\(?((?:19|20)\d{2}[a-z]?)\b\)?/gu;

export const BRACKET_CITATION_RE = /\[(\d{1,3}(?:\s*[,;–\-—]\s*\d{1,3})*)\]/g;
export const FIGURE_CITATION_RE = /\b(?:Fig\.?|Figure)\s*(\d+[A-Za-z]?)\b/gi;
export const TABLE_CITATION_RE = /\b(?:Table|Tab\.?)\s*(\d+[A-Za-z]?)\b/gi;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function cleanRawCitation(raw: string, refNum?: string | number): string {
  let cleaned = raw.replace(/\s+/g, ' ').replace(/\s+([,.;:?!])/g, '$1').trim();
  if (refNum !== undefined) {
    const escaped = String(refNum).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(`^(?:\\[${escaped}\\]|${escaped}\\.)\\s*`), '');
  } else {
    cleaned = cleaned.replace(/^(?:\[\d{1,3}\]|\d{1,3}\.)\s*/, '');
  }
  return cleaned.trim();
}

export function formatAuthorsSummary(authors?: string[]): string {
  if (!Array.isArray(authors) || authors.length === 0) return '';
  return authors.slice(0, 3).join(', ') + (authors.length > 3 ? ' et al.' : '');
}

export function parseBracketCitationIndices(inner: string): number[] {
  const seen = new Set<number>();
  const result: number[] = [];
  const parts = inner.split(/[,;]/);
  for (const part of parts) {
    const trimmed = part.trim();
    const rangeMatch = trimmed.match(/^(\d{1,3})\s*[-–—]\s*(\d{1,3})$/);
    if (rangeMatch && rangeMatch[1] && rangeMatch[2]) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      if (start >= 1 && end >= start && end - start <= 12) {
        for (let n = start; n <= end; n++) {
          if (!seen.has(n)) {
            seen.add(n);
            result.push(n);
            if (result.length >= 6) return result;
          }
        }
      }
      continue;
    }
    const singleMatch = trimmed.match(/^(\d{1,3})$/);
    if (singleMatch && singleMatch[1]) {
      const n = parseInt(singleMatch[1], 10);
      if (n >= 1 && !seen.has(n)) {
        seen.add(n);
        result.push(n);
        if (result.length >= 6) return result;
      }
    }
  }
  return result;
}

export function buildReferenceOverlayEntry(
  badge: string,
  indexed: IndexedReferenceEntry,
  stripNumberPrefix?: number,
  fallbackText?: string,
): SemanticOverlayEntry {
  const { ref, targetPage, index } = indexed;
  const rawCitationText = ref.rawCitation
    ? cleanRawCitation(ref.rawCitation, stripNumberPrefix)
    : '';
  const cleanTitle = ref.title?.trim();
  const authors = formatAuthorsSummary(ref.authors);
  const venueYear = [ref.journal, ref.year ? String(ref.year) : ''].filter(Boolean).join(', ');

  if (rawCitationText) {
    return {
      badge,
      title: cleanTitle || rawCitationText,
      authors: authors || undefined,
      venueYear: venueYear || undefined,
      subtitle: venueYear || undefined,
      rawCitation: rawCitationText,
      rawFallback: rawCitationText,
      targetPage,
      referenceIndex: index,
    };
  }

  const hasStructured = Boolean(cleanTitle || authors || venueYear);
  return {
    badge,
    title: cleanTitle || undefined,
    authors: authors || undefined,
    venueYear: venueYear || undefined,
    subtitle: venueYear || undefined,
    rawFallback: hasStructured
      ? undefined
      : fallbackText || (stripNumberPrefix ? `Reference #${stripNumberPrefix}` : badge),
    targetPage,
    referenceIndex: index,
  };
}

export function resolveAuthorYearMatch(
  match: RegExpExecArray,
  lookup: SemanticLookupIndex,
): SemanticOverlayEntry | null {
  if (lookup.indexedReferences.length === 0 || !match[1] || !match[3]) return null;
  const surname = match[1].toLowerCase();
  const coAuthorSurname = match[2]?.toLowerCase();
  const yearToken = match[3].toLowerCase();
  const yearNum = parseInt(yearToken.slice(0, 4), 10);
  const yearStr = String(yearNum);
  const matchedCandidates = lookup.referencesByYear.get(yearNum) ?? lookup.indexedReferences;

  const matchingEntries = matchedCandidates.filter(
    (item) =>
      (item.year === yearNum || !item.year) &&
      (item.lowerAuthors.some((a) => a.includes(surname)) ||
        (item.lowerCitation.includes(surname) && item.lowerCitation.includes(yearStr))),
  );
  const firstMatch = matchingEntries[0];
  if (!firstMatch) return null;

  const scoreEntry = (item: IndexedReferenceEntry): number => {
    let score = 0;
    if (item.year === yearNum) score += 1;
    if (
      coAuthorSurname &&
      (item.lowerAuthors.some((a) => a.includes(coAuthorSurname)) ||
        item.lowerCitation.includes(coAuthorSurname))
    ) {
      score += 4;
    }
    if (item.lowerCitation.includes(yearToken)) {
      score += yearToken.length > 4 ? 4 : 2;
    }
    return score;
  };

  let foundEntry = firstMatch;
  let bestScore = scoreEntry(foundEntry);
  for (let i = 1; i < matchingEntries.length; i += 1) {
    const candidate = matchingEntries[i];
    if (!candidate) continue;
    const candidateScore = scoreEntry(candidate);
    if (candidateScore > bestScore) {
      foundEntry = candidate;
      bestScore = candidateScore;
    }
  }

  const cleanBadge = match[0].replace(/[()]/g, '').replace(/\s+/g, ' ').trim();
  return buildReferenceOverlayEntry(cleanBadge, foundEntry, undefined, cleanBadge);
}

export function resolveFigureByNumber(
  numRaw: string,
  lookup: SemanticLookupIndex,
): SemanticOverlayEntry | null {
  if (lookup.figureList.length === 0) return null;
  const figNum = numRaw.toLowerCase();
  const foundFig =
    lookup.figuresByNumber.get(figNum) ||
    lookup.figuresByNumber.get(`fig-${figNum}`) ||
    lookup.figureList.find((item) => item.lowerLabel.includes(figNum))?.fig;
  if (!foundFig) return null;
  return {
    badge: foundFig.label || `Fig. ${numRaw}`,
    title: foundFig.label || `Figure ${numRaw}`,
    rawFallback: foundFig.caption || 'Figure in document',
    snippet: foundFig.caption || undefined,
    targetPage: foundFig.page,
    targetYRatio: foundFig.coords?.y,
  };
}

export function resolveTableByNumber(
  numRaw: string,
  lookup: SemanticLookupIndex,
): SemanticOverlayEntry | null {
  if (lookup.tableList.length === 0) return null;
  const tblNum = numRaw.toLowerCase();
  const foundTbl =
    lookup.tablesByNumber.get(tblNum) ||
    lookup.tablesByNumber.get(`table-${tblNum}`) ||
    lookup.tableList.find((item) => item.lowerLabel.includes(tblNum))?.tbl;
  if (!foundTbl) return null;
  return {
    badge: foundTbl.label || `Table ${numRaw}`,
    title: foundTbl.label || `Table ${numRaw}`,
    rawFallback: foundTbl.caption || 'Table in document',
    snippet: foundTbl.caption || undefined,
    targetPage: foundTbl.page,
    targetYRatio: foundTbl.coords?.y,
  };
}

export function resolveBracketEntries(
  inner: string,
  lookup: SemanticLookupIndex,
): SemanticOverlayEntry[] {
  const nums = parseBracketCitationIndices(inner);
  const entries: SemanticOverlayEntry[] = [];
  for (const num of nums) {
    const found = lookup.referencesByNumber.get(num) ?? lookup.indexedReferences[num - 1];
    if (!found) continue;
    entries.push(buildReferenceOverlayEntry(`[${num}]`, found, num));
  }
  return entries;
}

function boxesOverlap(
  a: { x1: number; y1: number; x2: number; y2: number },
  b: { x1: number; y1: number; x2: number; y2: number },
  tol = 0,
): boolean {
  return (
    Math.min(a.x2, b.x2) > Math.max(a.x1, b.x1) - tol &&
    Math.min(a.y2, b.y2) > Math.max(a.y1, b.y1) - tol
  );
}

function overlapAreaRatio(a: NormalizedPdfRect, b: NormalizedPdfRect): number {
  const interW = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
  const interH = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  if (interW <= 0 || interH <= 0) return 0;
  const interArea = interW * interH;
  const areaA = Math.max(1e-9, (a.x2 - a.x1) * (a.y2 - a.y1));
  const areaB = Math.max(1e-9, (b.x2 - b.x1) * (b.y2 - b.y1));
  return interArea / Math.min(areaA, areaB);
}

export function hasOverlappingOverlay(
  candidateRects: NormalizedPdfRect[],
  existing: SemanticPageOverlay[],
  threshold = 0.5,
): boolean {
  for (const cand of candidateRects) {
    for (const overlay of existing) {
      for (const ex of overlay.rects) {
        if (overlapAreaRatio(cand, ex) >= threshold) {
          return true;
        }
      }
    }
  }
  return false;
}

export function isExternalLinkOnly(link: PdfLinkRectGeometry): boolean {
  if (!link.url) return false;
  if (link.dest !== undefined && link.dest !== null) return false;
  return /^(?:https?:|mailto:|tel:|ftp:)/i.test(link.url);
}

export function extractSlicedTextForLink(
  link: PdfLinkRectGeometry,
  textItems: PdfTextTokenGeometry[],
): { text: string; contextPrefix: string } {
  const tol = 0.002;
  const overlapping = textItems
    .filter((item) => item.str && boxesOverlap(item, link, tol))
    .sort((a, b) => {
      const cyA = (a.y1 + a.y2) / 2;
      const cyB = (b.y1 + b.y2) / 2;
      const maxH = Math.max(a.y2 - a.y1, b.y2 - b.y1);
      if (Math.abs(cyA - cyB) <= maxH * 0.5) {
        return a.x1 - b.x1;
      }
      return cyA - cyB;
    });

  if (overlapping.length === 0) {
    return { text: '', contextPrefix: '' };
  }

  let contextPrefix = '';
  const parts: Array<{ str: string; item: PdfTextTokenGeometry }> = [];

  for (const item of overlapping) {
    const w = item.x2 - item.x1;
    const len = item.str.length;
    if (w <= 0 || len === 0) continue;

    const f0 = clamp01((link.x1 - 0.002 - item.x1) / w);
    const f1 = clamp01((link.x2 + 0.002 - item.x1) / w);

    if (f0 <= 0.03 && f1 >= 0.97) {
      parts.push({ str: item.str, item });
      continue;
    }

    let i0 = Math.max(0, Math.min(len, Math.floor(f0 * len)));
    let i1 = Math.max(i0, Math.min(len, Math.ceil(f1 * len)));
    while (
      i0 > 0 &&
      /\S/.test(item.str.charAt(i0 - 1)) &&
      (i0 === len || /\S/.test(item.str.charAt(i0)))
    ) {
      i0 -= 1;
    }
    while (
      i1 < len &&
      /\S/.test(item.str.charAt(i1)) &&
      (i1 === 0 || /\S/.test(item.str.charAt(i1 - 1)))
    ) {
      i1 += 1;
    }
    if (!contextPrefix && i0 > 0) {
      contextPrefix = item.str.slice(Math.max(0, i0 - 16), i0);
    }
    const sliced = item.str.slice(i0, i1);
    if (sliced.trim()) {
      parts.push({ str: sliced, item });
    }
  }

  let joined = '';
  for (let i = 0; i < parts.length; i++) {
    const cur = parts[i];
    if (!cur) continue;
    if (i > 0) {
      const prev = parts[i - 1];
      if (prev) {
        const gap = cur.item.x1 - prev.item.x2;
        if (gap > 0.002 && !joined.endsWith(' ') && !cur.str.startsWith(' ')) {
          joined += ' ';
        }
      }
    }
    joined += cur.str;
  }

  return { text: joined.replace(/\s+/g, ' ').trim(), contextPrefix };
}

const FIGURE_LINK_RE = new RegExp(FIGURE_CITATION_RE.source, 'i');
const TABLE_LINK_RE = new RegExp(TABLE_CITATION_RE.source, 'i');
const BRACKET_LINK_RE = new RegExp(BRACKET_CITATION_RE.source);
const AUTHOR_LINK_RE = new RegExp(AUTHOR_YEAR_CITATION_RE.source, 'u');

export function resolveLinkText(
  linkText: string,
  contextPrefix: string,
  lookup: SemanticLookupIndex,
): Pick<SemanticPageOverlay, 'type' | 'kind' | 'entries'> | null {
  if (!linkText) return null;

  const figMatch = FIGURE_LINK_RE.exec(linkText);
  if (figMatch && figMatch[1]) {
    const entry = resolveFigureByNumber(figMatch[1], lookup);
    if (entry) return { type: 'internal-link', kind: 'Figure', entries: [entry] };
  }

  const tblMatch = TABLE_LINK_RE.exec(linkText);
  if (tblMatch && tblMatch[1]) {
    const entry = resolveTableByNumber(tblMatch[1], lookup);
    if (entry) return { type: 'internal-link', kind: 'Table', entries: [entry] };
  }

  const bracketMatch = BRACKET_LINK_RE.exec(linkText);
  if (bracketMatch && bracketMatch[1]) {
    const entries = resolveBracketEntries(bracketMatch[1], lookup);
    if (entries.length > 0) return { type: 'citation', kind: 'Reference', entries };
  }

  const authorMatch = AUTHOR_LINK_RE.exec(linkText);
  if (authorMatch) {
    const entry = resolveAuthorYearMatch(authorMatch, lookup);
    if (entry) return { type: 'citation', kind: 'Reference', entries: [entry] };
  }

  if (/^\d{1,3}$/.test(linkText)) {
    const num = parseInt(linkText, 10);
    const hasNonCitationLabel =
      /\b(?:fig\.?|figure|table|tab\.?|sec\.?|section|eq\.?|equation|alg\.?|algorithm|chapter|pp?\.|§)\s*$/i.test(
        contextPrefix,
      );
    const hasCitationDelimiter = /[[;,–\-—]\s*$/.test(contextPrefix) || contextPrefix === '';
    if (!hasNonCitationLabel && hasCitationDelimiter && num >= 1 && num <= 999) {
      const found = lookup.referencesByNumber.get(num) ?? lookup.indexedReferences[num - 1];
      if (found) {
        return {
          type: 'citation',
          kind: 'Reference',
          entries: [buildReferenceOverlayEntry(`[${num}]`, found, num)],
        };
      }
    }
  }

  return null;
}
