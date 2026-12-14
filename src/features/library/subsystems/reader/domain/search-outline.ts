/**
 * reader-search-outline.ts
 *
 * Extracted viewport math, citation formatting, fulltext search, outline filtering,
 * and local preference persistence helpers for the PDF/EPUB Reader.
 */

import type {
  ReaderDocument,
  DocumentCreator,
  ViewportParams,
  PdfTextMatch,
  PdfSearchCycleResult,
  PdfOutlineNode,
  FlattenedOutlineSection,
  PdfOutlineProxyDoc,
} from '@/features/library/subsystems/reader/types/reader.types';
import { normalizeAuthors, parseCreatorName } from '@/features/library/domain/creators';
import { isValidValue } from '@/features/library/domain/metadata/mapper';
import { foldDiacritics } from '@/features/library/domain/citations';
import { isProjectSpace } from '@/features/library/domain/identifiers';
import { filterPdfOutlineTree } from './pdf-outline';

export { foldDiacritics };
export type {
  ViewportParams,
  PdfTextMatch,
  PdfSearchCycleResult,
  PdfOutlineNode,
  FlattenedOutlineSection,
  PdfOutlineProxyDoc,
};

// ── PDF Viewport Math and Geometric Calculations ────────────────────────────

const ISO_A4_ASPECT_RATIO = Math.SQRT2;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

export function calculateEffectiveViewportDimensions(params: ViewportParams): {
  effectivePageWidth: number;
  scale: number;
} {
  const { containerWidth, containerHeight, fitMode, viewMode } = params;
  if (viewMode === 'spread') {
    return {
      effectivePageWidth: Math.round((containerWidth - 32) / 2),
      scale: 1.0,
    };
  }

  if (fitMode === 'fit-page' || fitMode === 'page-fit') {
    return {
      effectivePageWidth: Math.round((containerHeight - 72) / ISO_A4_ASPECT_RATIO),
      scale: 1.0,
    };
  }

  return {
    effectivePageWidth: containerWidth - 16,
    scale: 1.0,
  };
}

export function computeEffectivePdfPageWidth(params: ViewportParams): number {
  const {
    containerWidth,
    containerHeight,
    zoom,
    fitMode = 'fit-width',
    viewMode = 'continuous',
  } = params;
  const clampedZoom = Math.min(5.0, Math.max(0.25, zoom));

  if (viewMode === 'spread') {
    const availableSpreadWidth = Math.max(520, containerWidth - 32);
    return Math.max(260, Math.round((availableSpreadWidth / 2) * clampedZoom));
  }
  if (fitMode === 'fit-page' || fitMode === 'page-fit') {
    const containerH = containerHeight || 800;
    return Math.max(260, Math.round(((containerH - 72) / ISO_A4_ASPECT_RATIO) * clampedZoom));
  }
  if (fitMode === 'auto') {
    const availableWidth = Math.max(320, containerWidth - 32);
    return Math.max(320, Math.round(Math.min(availableWidth, 920) * clampedZoom));
  }
  return Math.max(320, Math.round(containerWidth * clampedZoom));
}

export function computeSpreadPairs(
  totalPages: number,
  spreadMode: 'odd' | 'even' = 'odd',
): Array<[number, number | null]> {
  if (totalPages <= 0) return [];
  if (spreadMode === 'even') {
    const pairs: Array<[number, number | null]> = [[1, null]];
    for (let p = 2; p <= totalPages; p += 2) {
      pairs.push([p, p + 1 <= totalPages ? p + 1 : null]);
    }
    return pairs;
  }
  return Array.from({ length: Math.ceil(totalPages / 2) }, (_, i) => {
    const p = 2 * i + 1;
    return [p, p + 1 <= totalPages ? p + 1 : null];
  });
}

export function buildClientAnnotationSortIndex(
  pageIndex: number,
  y = 0,
  x = 0,
): string {
  const clampPad = (val: number, digits: number): string => {
    const safe = Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
    const maxVal = Math.pow(10, digits) - 1;
    return String(Math.min(maxVal, safe)).padStart(digits, '0');
  };
  const scaleCoord = (coord: number): number => {
    if (!Number.isFinite(coord) || coord < 0) return 0;
    return coord <= 1.0001 ? Math.round(coord * 10000) : Math.round(coord * 100);
  };
  return `${clampPad(pageIndex, 4)}|${clampPad(scaleCoord(y), 5)}|${clampPad(scaleCoord(x), 5)}`;
}

export function isPageInVirtualWindow(params: {
  pageNum: number;
  visiblePage: number;
  totalPages: number;
  viewMode?: string;
  pinnedPage?: number;
}): boolean {
  const { pageNum, visiblePage, pinnedPage } = params;
  if (pinnedPage !== undefined && pageNum === pinnedPage) return true;
  return Math.abs(pageNum - visiblePage) <= 2;
}

export function calculatePageAspectRatio(
  dims: { width: number; height: number },
  rotation = 0,
): number {
  const isRotated = (rotation / 90) % 2 !== 0;
  const w = isRotated ? dims.height : dims.width;
  const h = isRotated ? dims.width : dims.height;
  return h / Math.max(1, w);
}

export function normalizeRectCoordinates(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  pageWidth: number,
  pageHeight: number,
): { x1: number; y1: number; width: number; height: number } | null {
  if (pageWidth <= 0 || pageHeight <= 0) return null;
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  const width = Math.abs(x2 - x1);
  const height = Math.abs(y2 - y1);

  return {
    x1: round4(left / pageWidth),
    y1: round4(top / pageHeight),
    width: round4(width / pageWidth),
    height: round4(height / pageHeight),
  };
}

export function cropCanvasSelectionToDataUrl(
  canvas: HTMLCanvasElement | null | undefined,
  rectNorm: { x1: number; y1: number; width?: number; height?: number; x2?: number; y2?: number },
  maxDim = 560,
  quality = 0.78,
): string | undefined {
  if (!canvas || canvas.width <= 0 || canvas.height <= 0 || typeof document === 'undefined') {
    return undefined;
  }
  try {
    const normW = rectNorm.width ?? (rectNorm.x2 !== undefined ? rectNorm.x2 - rectNorm.x1 : 0.1);
    const normH = rectNorm.height ?? (rectNorm.y2 !== undefined ? rectNorm.y2 - rectNorm.y1 : 0.1);
    const sx = Math.round(rectNorm.x1 * canvas.width);
    const sy = Math.round(rectNorm.y1 * canvas.height);
    const sw = Math.max(1, Math.round(normW * canvas.width));
    const sh = Math.max(1, Math.round(normH * canvas.height));
    const cropCanvas = document.createElement('canvas');
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    cropCanvas.width = Math.max(1, Math.round(sw * scale));
    cropCanvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = cropCanvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, cropCanvas.width, cropCanvas.height);
    let dataUrl = cropCanvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = cropCanvas.toDataURL('image/jpeg', quality);
    }
    if (dataUrl.length > 180_000) {
      dataUrl = cropCanvas.toDataURL('image/jpeg', Math.max(0.5, quality - 0.18));
    }
    cropCanvas.width = 0;
    cropCanvas.height = 0;
    return dataUrl.length <= 180_000 ? dataUrl : undefined;
  } catch {
    return undefined;
  }
}

// ── Fulltext Search, Outline Filtering & Citation Helpers ───────────────────

function isValidOutlineSection(
  s: { num?: string; title: string },
  seenReferences: boolean,
): boolean {
  const title = (s.title || '').trim();
  if (!title || title.length < 2 || title.length > 72) return false;

  // Check 4-digit year or list index incorrectly parsed as section number
  if (s.num && /^\d{4}$/.test(s.num)) return false;
  if (s.num && /^\d+$/.test(s.num) && parseInt(s.num, 10) > 30) return false;

  // If we are past References/Bibliography, only Appendix / Supplementary are valid
  if (seenReferences) {
    const isAppendix = /^(?:appendix|appendices|supplementary|phụ lục|[A-Z]\b)/i.test(title);
    if (!isAppendix) return false;
  }

  // Heading should not end with sentence-ending punctuation
  if (/[.,;:!?]$/.test(title)) return false;

  const words = title.split(/\s+/).filter(Boolean);
  const hasDottedSubnum = Boolean(s.num && s.num.includes('.'));
  const maxWords = hasDottedSubnum ? 10 : 8;
  if (words.length > maxWords) return false;

  // Reject inline clause punctuation (e.g., "During testing, we adopted...")
  if (words.length >= 4 && /,\s+\w/.test(title)) return false;

  // Reject math/dimension expressions (e.g., "1 × 1 convolutions are used...")
  if (/[×=<>±≈≤≥]/.test(title) || /^\d+\s*[×x]\s*\d+/i.test(title)) return false;

  // Reject prose sentences containing finite/auxiliary verbs or personal pronouns
  if (
    words.length >= 4 &&
    /\b(is|are|was|were|have|has|had|been|being|will|would|should|could|must|used\s+to|we\s+\w+|they\s+\w+|it\s+\w+)\b/i.test(
      title,
    )
  ) {
    return false;
  }

  return true;
}

const OUTLINE_MINOR_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'nor',
  'of', 'on', 'or', 'per', 'the', 'to', 'via', 'vs', 'with',
]);

const OUTLINE_PRESERVED_ACRONYMS = new Set([
  'AI', 'API', 'BERT', 'CLIP', 'CNN', 'COCO', 'CPU', 'DEM', 'GAN', 'GIS',
  'GPT', 'GPU', 'IEEE', 'II', 'III', 'IV', 'IX', 'LLM', 'ML', 'MS', 'NLP',
  'OCR', 'PASCAL', 'PDF', 'RGB', 'RNN', 'RPN', 'SQL', 'VAE', 'VI', 'VII',
  'VIII', 'VOC', 'XI', 'XII', 'YOLO',
]);

/**
 * Normalizes PDF outline titles:
 * 1. Collapses IEEE/LaTeX small-caps split letters (e.g. "1 I NTRODUCTION" -> "1 INTRODUCTION").
 * 2. Converts ALL-CAPS headings to clean Title Case while preserving acronyms (e.g. "R-CNN").
 */
function formatOutlineTitle(raw: string): string {
  let title = raw.replace(/\s+/g, ' ').trim();
  if (!title) return '';

  const hasUpper = /\p{Lu}/u.test(title);
  const hasLower = /\p{Ll}/u.test(title);
  if (!hasUpper || hasLower) return title;

  // Merge split small-caps words: "I NTRODUCTION" -> "INTRODUCTION", "R ELATED W ORK" -> "RELATED WORK"
  title = title
    .replace(/(?<![\p{L}-])([B-Z])\s+([A-Z]{2,})/gu, '$1$2')
    .replace(/(?<![\p{L}-])A\s+(BSTR|PPEND|CKNOW|LGOR|NALYS|PPLIC|RCHIT|BLAT)/gu, 'A$1');

  const letterCount = (title.match(/\p{L}/gu) || []).length;
  if (letterCount < 3) return title;

  let seenWord = false;
  return title
    .split(' ')
    .map((token) => {
      if (!/\p{L}/u.test(token)) return token;
      const isFirstWord = !seenWord;
      seenWord = true;

      if (OUTLINE_PRESERVED_ACRONYMS.has(token) || /^[A-Z]-[A-Z]{2,}$/.test(token)) {
        return token;
      }

      const lower = token.toLocaleLowerCase();
      if (!isFirstWord && OUTLINE_MINOR_WORDS.has(lower)) {
        return lower;
      }

      return lower.replace(/\p{L}/u, (ch) => ch.toLocaleUpperCase());
    })
    .join(' ');
}

export function buildOutlineSections(
  fulltextSections?: ReadonlyArray<{ id?: string; num?: string; title: string; page?: number }> | null,
  pdfOutline?: ReadonlyArray<PdfOutlineNode> | null,
  outlineFilter = '',
): FlattenedOutlineSection[] {
  // 1. Authoritative Native PDF Outline (bookmarks embedded directly in the PDF by LaTeX / publisher)
  if (pdfOutline && pdfOutline.length > 0) {
    const flattened: FlattenedOutlineSection[] = [];
    const walk = (
      items: ReadonlyArray<PdfOutlineNode>,
      level: number,
      parentId: string | null,
    ) => {
      items.forEach((item, idx) => {
        const id = `${parentId || 'root'}-${level}-${idx}-${item.pageNumber}`;
        const childItems = item.items ?? item.children;
        const hasChildren = Boolean(childItems && childItems.length > 0);
        flattened.push({
          id,
          num: '',
          title: formatOutlineTitle(item.title),
          page: item.pageNumber,
          yRatio: item.yRatio,
          level: Math.min(4, level),
          hasChildren,
          parentId,
        });
        if (hasChildren && childItems) {
          walk(childItems, level + 1, id);
        }
      });
    };
    const filteredTree = outlineFilter.trim()
      ? filterPdfOutlineTree(pdfOutline, outlineFilter)
      : pdfOutline;
    walk(filteredTree, 1, null);
    return flattened;
  }

  // 2. Fallback: Fulltext extracted sections (sanitized to remove false sentence/reference matches)
  if (fulltextSections && fulltextSections.length > 0) {
    let seenReferences = false;
    let maxTopLevelNum = 0;
    const sanitized = fulltextSections.filter((s) => {
      const isRef = /^(?:references|bibliography|tài liệu tham khảo)\b/i.test(s.title.trim());
      if (seenReferences && !/^(?:appendix|appendices|supplementary|phụ lục|[A-Z]\b)/i.test(s.title.trim())) {
        return false;
      }
      if (isRef) {
        seenReferences = true;
        return true;
      }
      if (!isValidOutlineSection(s, seenReferences)) return false;
      const topNum = s.num && /^\d+$/.test(s.num) ? parseInt(s.num, 10) : null;
      if (topNum !== null) {
        if (maxTopLevelNum >= 3 && topNum < maxTopLevelNum) return false;
        if (topNum > maxTopLevelNum) maxTopLevelNum = topNum;
      }
      return true;
    });

    const raw = sanitized.map((s, idx) => ({
      id: s.id || `sec-${idx}-${s.num || ''}-${s.page || 1}`,
      num: s.num || '',
      title: formatOutlineTitle(s.title),
      page: s.page,
      level: s.num ? Math.min(4, s.num.split('.').filter(Boolean).length) : 1,
    }));
    const headingStack: Array<{ id: string; level: number }> = [];
    return raw.map((item, idx) => {
      const next = raw[idx + 1];
      const hasChildren = next !== undefined && next.level > item.level;
      while (
        headingStack.length > 0 &&
        (headingStack[headingStack.length - 1]?.level ?? 0) >= item.level
      ) {
        headingStack.pop();
      }
      const parentId = headingStack[headingStack.length - 1]?.id ?? null;
      headingStack.push({ id: item.id, level: item.level });
      return { ...item, hasChildren, parentId };
    });
  }

  return [];
}

export function filterVisibleOutlineSections(
  sections: ReadonlyArray<FlattenedOutlineSection>,
  outlineFilter: string,
  isUsingFallbackFulltextOutline: boolean,
  collapsedOutlineIds: ReadonlySet<string>,
): FlattenedOutlineSection[] {
  const isSearching = Boolean(outlineFilter.trim());
  if (isSearching) {
    if (!isUsingFallbackFulltextOutline) return [...sections];
    const q = foldDiacritics(outlineFilter.trim());
    return sections.filter(
      (s) =>
        (s.title && foldDiacritics(s.title).includes(q)) ||
        (s.num && foldDiacritics(s.num).includes(q)),
    );
  }
  if (collapsedOutlineIds.size === 0) return [...sections];
  const byId = new Map(sections.map((s) => [s.id, s]));
  return sections.filter((s) => {
    let currParent = s.parentId;
    while (currParent) {
      if (collapsedOutlineIds.has(currParent)) return false;
      currParent = byId.get(currParent)?.parentId ?? null;
    }
    return true;
  });
}

export function resolveActiveOutlineSectionId(
  filteredSections: ReadonlyArray<FlattenedOutlineSection>,
  selectedOutlineId: string | null,
  currentPage: number,
): string | null {
  if (filteredSections.length === 0) return null;
  if (selectedOutlineId) {
    const selected = filteredSections.find((s) => s.id === selectedOutlineId);
    if (selected && selected.page === currentPage) {
      return selected.id;
    }
  }
  const exactMatch = filteredSections.find((s) => s.page === currentPage);
  if (exactMatch) return exactMatch.id;
  let bestPreceding: FlattenedOutlineSection | null = null;
  for (const s of filteredSections) {
    if (s.page && s.page <= currentPage) {
      bestPreceding = s;
    }
  }
  return bestPreceding?.id ?? null;
}

export function normalizeReaderAuthors(
  rawAuthors?: unknown,
  creators?: DocumentCreator[] | null,
): string[] {
  if (Array.isArray(creators) && creators.length > 0) {
    const fromCreators = normalizeAuthors(undefined, creators);
    if (fromCreators.length > 0) return fromCreators;
  }
  return normalizeAuthors(rawAuthors, creators);
}

export function getSurnameForCitation(rawAuthor: string): string {
  const parsed = parseCreatorName(rawAuthor);
  return parsed.lastName || parsed.fullName || 'Unknown';
}

export function formatInTextCitation(
  paper: ReaderDocument,
  pageNumber?: number,
  pageLabel?: string | null,
): string {
  const authors = normalizeReaderAuthors(paper.authors, paper.creators);
  let authorStr = 'Unknown';
  const a0 = authors[0];
  const a1 = authors[1];
  if (authors.length === 1 && a0 !== undefined) {
    authorStr = getSurnameForCitation(a0);
  } else if (authors.length === 2 && a0 !== undefined && a1 !== undefined) {
    const s1 = getSurnameForCitation(a0);
    const s2 = getSurnameForCitation(a1);
    authorStr = `${s1} & ${s2}`;
  } else if (authors.length > 2 && a0 !== undefined) {
    const s1 = getSurnameForCitation(a0);
    authorStr = `${s1} et al.`;
  }
  const yearStr = paper.year && isValidValue(paper.year) ? String(paper.year) : 'n.d.';
  const displayPage = pageLabel && pageLabel.trim() ? pageLabel.trim() : pageNumber ? String(pageNumber) : '';
  const pageStr = displayPage ? `, p. ${displayPage}` : '';
  return `(${authorStr}, ${yearStr}${pageStr})`;
}

export function formatAnnotationCitation(
  paper?: ReaderDocument | null,
  attachmentId?: string,
  pageNumber?: number,
  annotationId?: string,
  spaceId?: string,
  pageLabel?: string | null,
): { label: string; url: string; markdown: string } {
  const authors = paper ? normalizeReaderAuthors(paper.authors, paper.creators) : [];
  const firstAuthorRaw = authors[0];
  const firstAuthor = firstAuthorRaw !== undefined ? getSurnameForCitation(firstAuthorRaw) : 'Unknown';
  const hasMultipleAuthors = authors.length > 1;
  const year = paper?.year && isValidValue(paper.year) ? paper.year : 'n.d.';
  const authorCitation = hasMultipleAuthors ? `${firstAuthor} et al., ${year}` : `${firstAuthor}, ${year}`;
  const displayPage = pageLabel && pageLabel.trim() ? pageLabel.trim() : pageNumber ? String(pageNumber) : '';
  const pageStr = displayPage ? `, p. ${displayPage}` : '';
  const label = `(${authorCitation}${pageStr})`;

  const itemId = paper?.id;
  const effectiveProjectId = isProjectSpace(spaceId)
    ? spaceId
    : paper?.projectId && isProjectSpace(paper.projectId)
      ? paper.projectId
      : undefined;
  const spaceParam = effectiveProjectId ? `spaceId=${encodeURIComponent(effectiveProjectId)}` : '';
  const attParam = attachmentId ? `attachmentId=${encodeURIComponent(attachmentId)}` : '';
  const pageParam = pageNumber ? `page=${pageNumber}` : '';
  const annotParam = annotationId ? `annotation=${encodeURIComponent(annotationId)}` : '';
  const queryStr = [spaceParam, attParam, pageParam, annotParam].filter(Boolean).join('&');
  const qs = queryStr ? `?${queryStr}` : '';

  const basePath = `/library/papers`;
  const url = itemId
    ? `${basePath}/${encodeURIComponent(itemId)}${qs}`
    : `${basePath}${qs}`;

  const markdown = `[${label}](${url})`;

  return { label, url, markdown };
}

export {
  cyclePdfSearchMatch,
  filterPdfOutlineTree,
  readReaderPreference,
  resolvePdfOutlineFromDoc,
  searchPdfPages,
  writeReaderPreference,
} from './pdf-outline';
