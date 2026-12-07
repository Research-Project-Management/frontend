/**
 * Semantic PDF Lookup Index & Fallback Bibliography Extraction Domain.
 */

import type { DocumentFulltext } from '@/features/library/subsystems/reader/types/reader.types';
import {
  AUTHOR_YEAR_CITATION_RE,
  buildReferenceOverlayEntry,
  cleanRawCitation,
  formatAuthorsSummary,
  parseBracketCitationIndices,
  type DocumentFigureItem,
  type DocumentReferenceItem,
  type DocumentSectionItem,
  type DocumentTableItem,
  type IndexedReferenceEntry,
  type NormalizedPdfRect,
  type SemanticLookupIndex,
  type SemanticOverlayEntry,
  type SemanticPageOverlay,
} from './semantic-citation-resolvers';
import { buildSemanticPageOverlays } from './semantic-page-overlays';

export {
  AUTHOR_YEAR_CITATION_RE,
  buildReferenceOverlayEntry,
  buildSemanticPageOverlays,
  cleanRawCitation,
  formatAuthorsSummary,
  parseBracketCitationIndices,
  type DocumentFigureItem,
  type DocumentReferenceItem,
  type DocumentSectionItem,
  type DocumentTableItem,
  type IndexedReferenceEntry,
  type NormalizedPdfRect,
  type SemanticLookupIndex,
  type SemanticOverlayEntry,
  type SemanticPageOverlay,
};

function isNonBreakingCitationPeriod(prefixEndingWithDot: string): boolean {
  if (/(?:^|[\s,.\-(])\p{Lu}\.$/u.test(prefixEndingWithDot)) {
    return true;
  }
  if (/(?:^|[\s,(])[a-z]\.[a-z]\.$/i.test(prefixEndingWithDot)) {
    return true;
  }
  return /\b(?:Jr|Sr|Dr|Prof|No|Vol|pp|ed|eds|proc|conf|int|natl|acad|sci|univ|trans|fig|eq|st)$/i.test(
    prefixEndingWithDot.slice(0, -1),
  );
}

function findAuthorSegmentEndIndex(text: string): number {
  const dotSpaceRe = /\.\s+/g;
  for (const match of text.matchAll(dotSpaceRe)) {
    const dotIdx = match.index;
    if (dotIdx === undefined || dotIdx <= 3) continue;
    const prefix = text.slice(0, dotIdx + 1);
    if (!isNonBreakingCitationPeriod(prefix)) {
      return dotIdx;
    }
  }
  return -1;
}

export function extractFallbackReferencesFromPages(
  pages?: Array<{ pageNumber?: number; text?: string }>,
  plainText?: string,
  sections?: DocumentSectionItem[],
): Array<DocumentReferenceItem & { pageNumber?: number }> {
  let sourceText = '';
  const pageSpans: Array<{ pageNumber: number; start: number; end: number }> = [];

  if (Array.isArray(pages) && pages.length > 0) {
    const parts: string[] = [];
    let cursor = 0;
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      if (!p || typeof p.text !== 'string') continue;
      const chunk = p.text;
      const start = cursor;
      parts.push(chunk);
      cursor += chunk.length + 1;
      pageSpans.push({
        pageNumber: typeof p.pageNumber === 'number' && p.pageNumber >= 1 ? p.pageNumber : i + 1,
        start,
        end: start + chunk.length,
      });
    }
    sourceText = parts.join('\n').normalize('NFKC');
  }

  if (
    sourceText.trim().length < 20 &&
    typeof plainText === 'string' &&
    plainText.trim().length >= 20
  ) {
    sourceText = plainText.normalize('NFKC');
    pageSpans.length = 0;
  }

  let fallbackSectionPage: number | undefined;
  const headingPattern =
    /(?:^|\n)[^\S\r\n]*(?:(?:\d+(?:\.\d+)*\.?|[IVX]+\.?)\s+)?(?:r\s*eferences|b\s*ibliography|literature\s+cited|works\s+cited|tài\s+liệu\s+tham\s+khảo)\b([^\r\n]*)/gi;

  const findHeadingBodyStart = (text: string): number => {
    let best = -1;
    for (const match of text.matchAll(headingPattern)) {
      const idx = match.index ?? -1;
      if (idx === -1) continue;
      const trailing = (match[1] || '').trim();
      if (trailing !== '' && trailing !== ':') continue;
      const afterHeadingIdx = idx + match[0].length;
      const previewAfter = text.slice(afterHeadingIdx, afterHeadingIdx + 80);
      if (/^(?:\r?\n)?\s*(?:[.\u2026·]{2,}\s*\d+|\d{1,4}\s*(?:\r?\n|$))/.test(previewAfter)) {
        continue;
      }
      best = afterHeadingIdx;
    }
    return best;
  };

  let refBodyStart = sourceText.trim().length >= 20 ? findHeadingBodyStart(sourceText) : -1;

  if (refBodyStart === -1 && Array.isArray(sections) && sections.length > 0) {
    const refSec = sections.find((s) =>
      /\b(?:r\s*eferences|b\s*ibliography|literature\s+cited|works\s+cited)\b/i.test(s.title || ''),
    );
    if (refSec && Array.isArray(refSec.paragraphs) && refSec.paragraphs.length > 0) {
      sourceText = refSec.paragraphs.join('\n').normalize('NFKC');
      refBodyStart = 0;
      pageSpans.length = 0;
      fallbackSectionPage = refSec.page >= 1 ? refSec.page : undefined;
    }
  }

  if (refBodyStart === -1) return [];

  let refSection = sourceText.slice(refBodyStart);
  const stopMatch = refSection.match(
    /\n[^\S\r\n]*(?:(?:appendix|appendices|supplementary\s+material|acknowledg(?:e)?ments?|author\s+contributions?|competing\s+interests?|phụ\s+lục|lời\s+cảm\s+ơn)\b|[A-ZÀ-Ỹ]\.\s+[A-ZÀ-Ỹ][A-Za-zÀ-ỹ\s]{3,50})\s*(?:\r?\n|$)/iu,
  );
  if (stopMatch && stopMatch.index !== undefined && stopMatch.index > 60) {
    refSection = refSection.slice(0, stopMatch.index);
  }

  const lines = refSection
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => !l || !/^(?:page\s+)?\d+(?:\s+of\s+\d+)?$/i.test(l));

  const numberedStartRe = /^(?:\[\d{1,4}\]|\d{1,4}\.(?=\s+[A-Z"\u201C]))\s*/;
  const authorYearStartRe =
    /^[A-ZÀ-Ỹ][A-Za-zÀ-ỹ'-]{1,24},\s+(?:[A-ZÀ-Ỹ]\.(?:\s*[A-ZÀ-Ỹ]\.)*|[A-ZÀ-Ỹ][A-Za-zÀ-ỹ'-]{1,24}\b)/;
  const hasNumberedEntries = lines.filter((l) => numberedStartRe.test(l)).length >= 2;

  const rawEntries: string[] = [];
  let currentEntry = '';

  for (const line of lines) {
    if (!line) {
      if (!hasNumberedEntries && currentEntry.trim().length > 15) {
        rawEntries.push(currentEntry.trim());
        currentEntry = '';
      }
      continue;
    }
    if (hasNumberedEntries) {
      if (numberedStartRe.test(line)) {
        if (currentEntry.trim().length > 12) rawEntries.push(currentEntry.trim());
        currentEntry = line;
      } else if (currentEntry) {
        currentEntry = currentEntry.endsWith('-')
          ? `${currentEntry.slice(0, -1)}${line}`
          : `${currentEntry} ${line}`;
      }
    } else if (
      authorYearStartRe.test(line) &&
      currentEntry.trim().length > 25 &&
      (/\b(?:19\d{2}|20[0-2]\d)[a-z]?\b/.test(currentEntry) ||
        /[.!?)]\s*$/.test(currentEntry.trim()))
    ) {
      rawEntries.push(currentEntry.trim());
      currentEntry = line;
    } else {
      currentEntry = currentEntry
        ? currentEntry.endsWith('-')
          ? `${currentEntry.slice(0, -1)}${line}`
          : `${currentEntry} ${line}`
        : line;
    }
  }
  if (currentEntry.trim().length > 12) {
    rawEntries.push(currentEntry.trim());
  }

  const results: Array<DocumentReferenceItem & { pageNumber?: number }> = [];
  const maxEntries = 250;
  let pageSearchCursor = refBodyStart;

  for (let i = 0; i < Math.min(rawEntries.length, maxEntries); i++) {
    const rawEntry = rawEntries[i];
    if (!rawEntry) continue;
    const raw = rawEntry.replace(/\s+/g, ' ').trim();
    if (raw.length < 15) continue;

    let entryPage = fallbackSectionPage;
    if (pageSpans.length > 0) {
      const snippet = raw.slice(0, Math.min(36, raw.length));
      const foundPos = sourceText.indexOf(snippet, pageSearchCursor);
      if (foundPos !== -1) {
        pageSearchCursor = foundPos + snippet.length;
        const ownerSpan = pageSpans.find((sp) => foundPos >= sp.start && foundPos <= sp.end);
        if (ownerSpan) entryPage = ownerSpan.pageNumber;
      } else if (!entryPage) {
        const refOwner = pageSpans.find(
          (sp) => refBodyStart >= sp.start && refBodyStart <= sp.end,
        );
        if (refOwner) entryPage = refOwner.pageNumber;
      }
    }

    const bodyWithoutMarker = raw.replace(numberedStartRe, '').trim();
    const yearMatch = bodyWithoutMarker.match(/\b(19\d{2}|20[0-2]\d)[a-z]?\b/);
    const year = yearMatch?.[1] ? parseInt(yearMatch[1], 10) : undefined;

    let title: string | undefined;
    const quotedTitleMatch = bodyWithoutMarker.match(/[""\u201C]([^""\u201D]{8,250})[""\u201D]/);
    if (quotedTitleMatch?.[1]) {
      title = quotedTitleMatch[1].replace(/[.,;]+$/, '').trim();
    } else {
      const afterYearDot = bodyWithoutMarker.match(
        /\(\s*(?:19\d{2}|20[0-2]\d)[a-z]?\s*\)\.\s+([^.]{10,250})\./,
      );
      if (afterYearDot?.[1]) {
        title = afterYearDot[1].trim();
      }
    }

    const authors: string[] = [];
    const authorYearParenIdx = bodyWithoutMarker.search(/\(\s*(?:19\d{2}|20[0-2]\d)/);
    const firstSentenceEndIdx = findAuthorSegmentEndIndex(bodyWithoutMarker);
    const authorPrefixEnd = quotedTitleMatch?.index
      ? quotedTitleMatch.index
      : authorYearParenIdx > 3
        ? authorYearParenIdx
        : firstSentenceEndIdx;

    if (authorPrefixEnd > 3) {
      const rawAuthorSegment = bodyWithoutMarker
        .slice(0, authorPrefixEnd)
        .replace(/\bet\s+al\.?/gi, '')
        .replace(/\band\b/gi, ',')
        .replace(/&/g, ',')
        .replace(/[.;:\s]+$/, '')
        .trim();
      if (rawAuthorSegment.length >= 3 && rawAuthorSegment.length <= 240) {
        for (const token of rawAuthorSegment.split(/[,;]+/)) {
          const cleaned = token.replace(/\s+/g, ' ').trim();
          if (cleaned.length >= 2 && !/^\d+$/.test(cleaned)) {
            authors.push(cleaned);
          }
        }
      }
    }

    results.push({
      id: `fallback-ref-${i + 1}`,
      title,
      authors: authors.slice(0, 12),
      year,
      rawCitation: raw,
      ...(entryPage ? { pageNumber: entryPage } : {}),
    });
  }

  return results;
}

export function buildSemanticLookupIndex(
  fulltext?: DocumentFulltext | null,
  numPages = 0,
): SemanticLookupIndex {
  const figuresByNumber = new Map<string, DocumentFigureItem>();
  const figureList: Array<{ fig: DocumentFigureItem; lowerLabel: string }> = [];
  if (Array.isArray(fulltext?.figures)) {
    for (const f of fulltext.figures) {
      const lowerId = f.id?.toLowerCase();
      if (lowerId) {
        figuresByNumber.set(lowerId, f);
        if (lowerId.startsWith('fig-')) figuresByNumber.set(lowerId.slice(4), f);
      }
      const lowerLabel = f.label?.toLowerCase() || '';
      const labelNumMatch = lowerLabel.match(/\b(?:fig\.?|figure)\s*(\d+[a-z]?)\b/i);
      if (labelNumMatch?.[1]) figuresByNumber.set(labelNumMatch[1].toLowerCase(), f);
      figureList.push({ fig: f, lowerLabel });
    }
  }

  const tablesByNumber = new Map<string, DocumentTableItem>();
  const tableList: Array<{ tbl: DocumentTableItem; lowerLabel: string }> = [];
  if (Array.isArray(fulltext?.tables)) {
    for (const t of fulltext.tables) {
      const lowerId = t.id?.toLowerCase();
      if (lowerId) {
        tablesByNumber.set(lowerId, t);
        if (lowerId.startsWith('table-')) tablesByNumber.set(lowerId.slice(6), t);
      }
      const lowerLabel = t.label?.toLowerCase() || '';
      const labelNumMatch = lowerLabel.match(/\b(?:table|tab\.?)\s*(\d+[a-z]?)\b/i);
      if (labelNumMatch?.[1]) tablesByNumber.set(labelNumMatch[1].toLowerCase(), t);
      tableList.push({ tbl: t, lowerLabel });
    }
  }

  const sectionsByNumber = new Map<string, DocumentSectionItem>();
  const sectionList: DocumentSectionItem[] = [];
  if (Array.isArray(fulltext?.sections)) {
    for (const s of fulltext.sections) {
      sectionList.push(s);
      const rawNum = s.num?.trim().replace(/\.+$/, '');
      if (rawNum) {
        sectionsByNumber.set(rawNum.toLowerCase(), s);
      } else {
        const titlePrefix = s.title?.trim().match(/^(\d+(?:\.\d+)*)\b/);
        if (titlePrefix?.[1]) {
          sectionsByNumber.set(titlePrefix[1].toLowerCase(), s);
        }
      }
    }
  }

  let bibliographyStartPage: number | undefined;
  if (sectionList.length > 0) {
    const refSec = sectionList.find((s) =>
      /\b(?:r\s*eferences|b\s*ibliography|works\s+cited|literature\s+cited)\b/i.test(s.title || ''),
    );
    if (refSec?.page && refSec.page >= 1) bibliographyStartPage = refSec.page;
  }
  if (!bibliographyStartPage && Array.isArray(fulltext?.pages)) {
    for (let i = fulltext.pages.length - 1; i >= 0; i--) {
      const p = fulltext.pages[i];
      if (
        p &&
        p.pageNumber >= 1 &&
        /(?:^|\n)\s*(?:(?:\d+(?:\.\d+)*\.?|[IVX]+\.?)\s+)?(?:r\s*eferences|b\s*ibliography|works\s+cited)\s*(?:\n|$)/i.test(
          p.text || '',
        )
      ) {
        bibliographyStartPage = p.pageNumber;
      }
    }
  }
  const fallbackRefPage = bibliographyStartPage ?? (numPages > 0 ? numPages : undefined);
  let bibliographyEndPage: number | undefined;
  if (bibliographyStartPage !== undefined && sectionList.length > 0) {
    for (const s of sectionList) {
      if (
        s.page &&
        s.page > bibliographyStartPage &&
        /\b(?:appendix|appendices|supplementary|supplemental)\b/i.test(s.title || '')
      ) {
        bibliographyEndPage =
          bibliographyEndPage === undefined ? s.page : Math.min(bibliographyEndPage, s.page);
      }
    }
  }

  const indexedReferences: IndexedReferenceEntry[] = [];
  const referencesByNumber = new Map<number, IndexedReferenceEntry>();
  const referencesByYear = new Map<number, IndexedReferenceEntry[]>();

  const rawRefs = Array.isArray(fulltext?.references) ? fulltext.references : [];
  const hasMashedReference = rawRefs.some((r) => (r.rawCitation?.length ?? 0) > 600);
  const shouldTryFallback = rawRefs.length === 0 || rawRefs.length < 3 || hasMashedReference;

  let effectiveReferences: Array<
    DocumentReferenceItem & { page?: number; pageNumber?: number; pageIndex?: number }
  > = rawRefs;

  if (shouldTryFallback) {
    const fallbackRefs = extractFallbackReferencesFromPages(
      fulltext?.pages,
      fulltext?.plainText,
      sectionList,
    );
    if (
      fallbackRefs.length > rawRefs.length ||
      (hasMashedReference && fallbackRefs.length > 0)
    ) {
      effectiveReferences = fallbackRefs;
    }
  }

  if (effectiveReferences.length > 0) {
    effectiveReferences.forEach((r, idx) => {
      const explicitPage =
        r.pageNumber ?? r.page ?? (typeof r.pageIndex === 'number' ? r.pageIndex + 1 : undefined);
      const entry: IndexedReferenceEntry = {
        index: idx + 1,
        ref: r,
        year: r.year,
        lowerAuthors: Array.isArray(r.authors) ? r.authors.map((a) => a.toLowerCase()) : [],
        lowerCitation: r.rawCitation ? r.rawCitation.toLowerCase() : '',
        targetPage: explicitPage && explicitPage >= 1 ? explicitPage : fallbackRefPage,
      };
      indexedReferences.push(entry);

      if (!referencesByNumber.has(idx + 1)) {
        referencesByNumber.set(idx + 1, entry);
      }
      if (r.rawCitation) {
        const leadingNumMatch = r.rawCitation.trim().match(/^(?:\[(\d{1,3})\]|(\d{1,3})\.)\s+/);
        const explicitNumStr = leadingNumMatch?.[1] ?? leadingNumMatch?.[2];
        if (explicitNumStr) {
          const explicitNum = parseInt(explicitNumStr, 10);
          if (explicitNum >= 1) {
            referencesByNumber.set(explicitNum, entry);
          }
        }
      }

      if (typeof entry.year === 'number') {
        const list = referencesByYear.get(entry.year);
        if (list) list.push(entry);
        else referencesByYear.set(entry.year, [entry]);
      }
    });
  }

  return {
    referencesByNumber,
    referencesByYear,
    indexedReferences,
    figuresByNumber,
    figureList,
    tablesByNumber,
    tableList,
    sectionsByNumber,
    sectionList,
    fallbackRefPage,
    bibliographyStartPage,
    bibliographyEndPage,
  };
}
