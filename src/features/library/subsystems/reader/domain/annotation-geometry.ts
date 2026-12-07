/**
 * PDF Reader Annotation Geometry Domain
 *
 * Pure coordinate transformation and rectangle normalization utilities:
 * - Page-rotation invariant [0, 1] canonical coordinates (0 / 90 / 180 / 270 deg)
 * - Horizontal rect coalescing (same-line span merging without bridging column gutters)
 * - Vertical overlap splitting (prevents multiply-blend seams between adjacent lines)
 * - Cross-page DOM Range partitioning into per-page normalized segments
 */

import type { AnnotationRect } from '@/features/library/subsystems/reader/types/reader.types';

type NormalizedRotation = 0 | 90 | 180 | 270;

interface NormalizedPoint2D {
  x: number;
  y: number;
}

export interface SelectionPageSegment {
  pageNum: number;
  text: string;
  rects: AnnotationRect[];
}

export function normalizePdfSelectionText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/(\p{L})-\s*\n\s*(\p{L})/gu, '$1$2')
    .replace(/(\p{L})-\s+(\p{L})/gu, '$1$2')
    .replace(/[ \t]*\n+[ \t]*/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function round4(value: number): number {
  return Number(clamp01(value).toFixed(4));
}

function toFullBox(rect: AnnotationRect): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  height: number;
} {
  const rawX1 = rect.x1;
  const rawY1 = rect.y1;
  const rawX2 = rect.x2 ?? rect.x1 + (rect.width ?? 0);
  const rawY2 = rect.y2 ?? rect.y1 + (rect.height ?? 0);
  const x1 = clamp01(Math.min(rawX1, rawX2));
  const x2 = clamp01(Math.max(rawX1, rawX2));
  const y1 = clamp01(Math.min(rawY1, rawY2));
  const y2 = clamp01(Math.max(rawY1, rawY2));
  return {
    x1,
    y1,
    x2,
    y2,
    width: Math.max(0, x2 - x1),
    height: Math.max(0, y2 - y1),
  };
}

/**
 * Snaps an arbitrary degree value to canonical quarter-turn rotation: 0, 90, 180, or 270.
 */
export function normalizePageRotation(rotation?: number): NormalizedRotation {
  if (typeof rotation !== 'number' || !Number.isFinite(rotation)) return 0;
  const snapped = (((Math.round(rotation / 90) * 90) % 360) + 360) % 360;
  if (snapped === 90 || snapped === 180 || snapped === 270) return snapped;
  return 0;
}

/**
 * Inverse rotation: converts a normalized point from viewport rotation `theta`
 * back into canonical 0-degree page coordinates.
 */
export function rotatePointToCanonical(
  pt: NormalizedPoint2D,
  rotation?: number,
): NormalizedPoint2D {
  const rot = normalizePageRotation(rotation);
  const x = clamp01(pt.x);
  const y = clamp01(pt.y);
  switch (rot) {
    case 90:
      return { x: y, y: clamp01(1 - x) };
    case 180:
      return { x: clamp01(1 - x), y: clamp01(1 - y) };
    case 270:
      return { x: clamp01(1 - y), y: x };
    default:
      return { x, y };
  }
}

/**
 * Forward rotation: projects a canonical 0-degree point onto a page rotated
 * clockwise by `theta` degrees (matching React-PDF / PDF.js `rotate`).
 */
export function rotatePointFromCanonical(
  pt: NormalizedPoint2D,
  rotation?: number,
): NormalizedPoint2D {
  const rot = normalizePageRotation(rotation);
  const x = clamp01(pt.x);
  const y = clamp01(pt.y);
  switch (rot) {
    case 90:
      return { x: clamp01(1 - y), y: x };
    case 180:
      return { x: clamp01(1 - x), y: clamp01(1 - y) };
    case 270:
      return { x: y, y: clamp01(1 - x) };
    default:
      return { x, y };
  }
}

function transformRectWithMapper(
  rect: AnnotationRect,
  mapper: (pt: NormalizedPoint2D, rotation?: number) => NormalizedPoint2D,
  rotation?: number,
): AnnotationRect {
  const rot = normalizePageRotation(rotation);
  const box = toFullBox(rect);
  const extra = {
    ...(rect.paths !== undefined ? { paths: rect.paths } : {}),
    ...(rect.imageDataUrl !== undefined ? { imageDataUrl: rect.imageDataUrl } : {}),
  };

  if (rot === 0) {
    return {
      x1: round4(box.x1),
      y1: round4(box.y1),
      x2: round4(box.x2),
      y2: round4(box.y2),
      width: round4(box.width),
      height: round4(box.height),
      ...extra,
    };
  }

  const p1 = mapper({ x: box.x1, y: box.y1 }, rot);
  const p2 = mapper({ x: box.x2, y: box.y2 }, rot);
  const x1 = round4(Math.min(p1.x, p2.x));
  const x2 = round4(Math.max(p1.x, p2.x));
  const y1 = round4(Math.min(p1.y, p2.y));
  const y2 = round4(Math.max(p1.y, p2.y));

  return {
    x1,
    y1,
    x2,
    y2,
    width: round4(Math.max(0, x2 - x1)),
    height: round4(Math.max(0, y2 - y1)),
    ...extra,
  };
}

/**
 * Converts a normalized rect captured at viewport `rotation` into canonical 0-degree page coordinates.
 */
export function rotateRectToCanonical(
  rect: AnnotationRect,
  rotation?: number,
): AnnotationRect {
  return transformRectWithMapper(rect, rotatePointToCanonical, rotation);
}

/**
 * Projects a canonical 0-degree normalized rect onto a page rendered at `rotation` degrees.
 */
export function rotateRectFromCanonical(
  rect: AnnotationRect,
  rotation?: number,
): AnnotationRect {
  return transformRectWithMapper(rect, rotatePointFromCanonical, rotation);
}

/**
 * Coalesces horizontally adjacent DOM text-selection rects on the same visual line
 * while keeping separated multi-column blocks apart (vertical overlap >= 50% of min height
 * and horizontal gap <= max(0.012, min(h1, h2) * 0.75)).
 */
export function coalesceHorizontalRects(
  rects: AnnotationRect[],
): AnnotationRect[] {
  const valid = rects
    .map(toFullBox)
    .filter((b) => b.width > 0.0005 && b.height > 0.0005);

  if (valid.length === 0) return [];

  valid.sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1);

  // Partition into visual lines first so 2-column jittered y1 values cannot interrupt merging.
  // Scan from the tail and break early once prior lines end above box.y1 (O(N) amortized).
  const lines: Array<typeof valid> = [];
  for (const box of valid) {
    let targetLine: (typeof valid) | undefined;
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      const ref = line[0];
      if (box.y1 > ref.y2) break;
      const minH = Math.min(box.height, ref.height);
      const overlapY = Math.min(box.y2, ref.y2) - Math.max(box.y1, ref.y1);
      if (minH > 0 && overlapY >= minH * 0.5) {
        targetLine = line;
        break;
      }
    }
    if (targetLine) {
      targetLine.push(box);
    } else {
      lines.push([box]);
    }
  }

  const merged: AnnotationRect[] = [];
  for (const line of lines) {
    line.sort((a, b) => a.x1 - b.x1 || a.y1 - b.y1);
    let curr = { ...line[0] };

    for (let i = 1; i < line.length; i++) {
      const next = line[i];
      const minH = Math.min(curr.height, next.height);
      const overlapY = Math.min(curr.y2, next.y2) - Math.max(curr.y1, next.y1);
      const gapX = next.x1 - curr.x2;
      const maxGap = Math.max(0.012, minH * 0.75);

      if (minH > 0 && overlapY >= minH * 0.5 && gapX <= maxGap) {
        const x1 = Math.min(curr.x1, next.x1);
        const y1 = Math.min(curr.y1, next.y1);
        const x2 = Math.max(curr.x2, next.x2);
        const y2 = Math.max(curr.y2, next.y2);
        curr = {
          x1,
          y1,
          x2,
          y2,
          width: x2 - x1,
          height: y2 - y1,
        };
      } else {
        merged.push({
          x1: round4(curr.x1),
          y1: round4(curr.y1),
          x2: round4(curr.x2),
          y2: round4(curr.y2),
          width: round4(curr.width),
          height: round4(curr.height),
        });
        curr = { ...next };
      }
    }

    merged.push({
      x1: round4(curr.x1),
      y1: round4(curr.y1),
      x2: round4(curr.x2),
      y2: round4(curr.y2),
      width: round4(curr.width),
      height: round4(curr.height),
    });
  }

  merged.sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1);
  return merged;
}

/**
 * Eliminates vertical overlap between consecutive lines that also overlap horizontally,
 * preventing dark multiply-blend seams without disturbing side-by-side columns.
 */
export function splitVerticalOverlaps(
  rects: AnnotationRect[],
): AnnotationRect[] {
  if (rects.length === 0) return [];

  const normalized = rects.map((raw) => {
    const box = toFullBox(raw);
    return {
      ...raw,
      ...box,
    };
  });

  if (normalized.length === 1) return normalized;

  normalized.sort((a, b) => a.y1 - b.y1 || a.x1 - b.x1);

  for (let i = 0; i < normalized.length - 1; i++) {
    const curr = normalized[i];
    for (let j = i + 1; j < normalized.length && normalized[j].y1 < curr.y2; j++) {
      const next = normalized[j];
      const horizOverlap =
        Math.min(curr.x2, next.x2) > Math.max(curr.x1, next.x1);
      if (horizOverlap && next.y1 < curr.y2 && next.y2 > curr.y2) {
        const splitY = round4((curr.y2 + next.y1) / 2);
        curr.y2 = splitY;
        curr.height = round4(Math.max(0.001, curr.y2 - curr.y1));
        next.y1 = splitY;
        next.height = round4(Math.max(0.001, next.y2 - next.y1));
      }
    }
  }

  return normalized;
}

/**
 * Coalesces horizontal text-layer fragments and trims adjacent vertical seams.
 */
export function coalesceAndNormalizeTextRects(
  rects: AnnotationRect[],
): AnnotationRect[] {
  return splitVerticalOverlaps(coalesceHorizontalRects(rects));
}

interface MeasuredPageContainer {
  pageNum: number;
  el: HTMLElement;
  rect: DOMRect;
}

function rectsIntersectWithTolerance(a: DOMRect, b: DOMRect, tol = 1): boolean {
  return (
    a.right >= b.left - tol &&
    a.left <= b.right + tol &&
    a.bottom >= b.top - tol &&
    a.top <= b.bottom + tol
  );
}

function findOwnerPageForClientRect(
  cr: DOMRect,
  pages: MeasuredPageContainer[],
): MeasuredPageContainer | null {
  const cx = cr.left + cr.width / 2;
  const cy = cr.top + cr.height / 2;

  for (const page of pages) {
    const r = page.rect;
    if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
      return page;
    }
  }

  let bestPage: MeasuredPageContainer | null = null;
  let bestScore = 0;
  for (const page of pages) {
    const r = page.rect;
    const overlapX = Math.max(0, Math.min(cr.right, r.right) - Math.max(cr.left, r.left));
    const overlapY = Math.max(0, Math.min(cr.bottom, r.bottom) - Math.max(cr.top, r.top));
    const area = overlapX * overlapY;
    const score = area > 0 ? area : overlapY;
    if (score > bestScore) {
      bestScore = score;
      bestPage = page;
    }
  }

  return bestPage;
}

function extractTextForPageInRange(range: Range, pageEl: HTMLElement): string {
  if (
    typeof document === 'undefined' ||
    typeof Range === 'undefined' ||
    typeof range.cloneRange !== 'function' ||
    typeof range.compareBoundaryPoints !== 'function'
  ) {
    return '';
  }

  const textRoot =
    (pageEl.querySelector('.react-pdf__Page__textContent, .textLayer') as HTMLElement | null) ??
    pageEl;

  try {
    const pageRange = document.createRange();
    pageRange.selectNodeContents(textRoot);

    // No intersection when range ends before page starts or starts after page ends
    if (range.compareBoundaryPoints(Range.START_TO_END, pageRange) <= 0) return '';
    if (range.compareBoundaryPoints(Range.END_TO_START, pageRange) >= 0) return '';

    const clipped = range.cloneRange();
    if (clipped.compareBoundaryPoints(Range.START_TO_START, pageRange) < 0) {
      clipped.setStart(pageRange.startContainer, pageRange.startOffset);
    }
    if (clipped.compareBoundaryPoints(Range.END_TO_END, pageRange) > 0) {
      clipped.setEnd(pageRange.endContainer, pageRange.endOffset);
    }
    return clipped.toString().trim();
  } catch {
    return '';
  }
}

/**
 * Partitions a browser selection `Range` (within `container`) into per-page segments,
 * normalizing, coalescing horizontal fragments, splitting vertical seams, and projecting
 * viewport rects back into canonical 0-degree coordinates.
 */
export function extractSelectionSegmentsByPage(
  range: Range,
  container: HTMLElement,
  fullText: string,
  fallbackPageNum: number,
  rotation = 0,
): SelectionPageSegment[] {
  const rawClientRects = Array.from(range.getClientRects()).filter(
    (cr) => cr.width > 0.5 && cr.height > 0.5,
  );
  const bounding = range.getBoundingClientRect();
  const rectsToUse =
    rawClientRects.length > 0
      ? rawClientRects
      : bounding.width > 0.5 && bounding.height > 0.5
        ? [bounding]
        : [];

  if (rectsToUse.length === 0) {
    return [];
  }

  const allPageEls = Array.from(
    container.querySelectorAll<HTMLElement>('[data-page-num]'),
  );
  const measuredPages: MeasuredPageContainer[] = [];

  for (const el of allPageEls) {
    const pageNum = Number(el.dataset.pageNum);
    if (!Number.isFinite(pageNum) || pageNum < 1) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;

    const containsBoundary =
      el.contains(range.startContainer) || el.contains(range.endContainer);
    if (containsBoundary || rectsIntersectWithTolerance(rect, bounding, 2)) {
      measuredPages.push({ pageNum, el, rect });
    }
  }

  if (measuredPages.length === 0) {
    const fallbackEl = container.querySelector<HTMLElement>(
      `[data-page-num="${fallbackPageNum}"]`,
    );
    if (fallbackEl) {
      const rect = fallbackEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        measuredPages.push({ pageNum: fallbackPageNum, el: fallbackEl, rect });
      }
    }
  }

  if (measuredPages.length === 0) {
    return [];
  }

  const rawByPage = new Map<
    number,
    { page: MeasuredPageContainer; rects: AnnotationRect[] }
  >();

  for (const cr of rectsToUse) {
    const owner =
      measuredPages.length === 1
        ? measuredPages[0]
        : findOwnerPageForClientRect(cr, measuredPages);
    if (!owner) continue;

    const pageRect = owner.rect;
    const x1 = clamp01((cr.left - pageRect.left) / pageRect.width);
    const y1 = clamp01((cr.top - pageRect.top) / pageRect.height);
    const width = Math.min(1 - x1, Math.max(0, cr.width / pageRect.width));
    const height = Math.min(1 - y1, Math.max(0, cr.height / pageRect.height));
    if (width <= 0.001 || height <= 0.001) continue;

    const normRect: AnnotationRect = {
      x1,
      y1,
      x2: clamp01(x1 + width),
      y2: clamp01(y1 + height),
      width,
      height,
    };

    const existing = rawByPage.get(owner.pageNum);
    if (existing) {
      existing.rects.push(normRect);
    } else {
      rawByPage.set(owner.pageNum, { page: owner, rects: [normRect] });
    }
  }

  const sortedEntries = Array.from(rawByPage.entries()).sort(
    ([a], [b]) => a - b,
  );
  const isMultiPage = sortedEntries.length > 1;

  return sortedEntries
    .map(([pageNum, entry]) => {
      const coalesced = coalesceAndNormalizeTextRects(entry.rects);
      const canonicalRects = coalesced.map((r) =>
        rotateRectToCanonical(r, rotation),
      );
      const rawSegmentText = isMultiPage
        ? extractTextForPageInRange(range, entry.page.el) || fullText
        : fullText;
      const segmentText = normalizePdfSelectionText(rawSegmentText);
      return {
        pageNum,
        text: segmentText,
        rects: canonicalRects,
      };
    })
    .filter((seg) => seg.rects.length > 0);
}

export {
  extractPdfPageHoverGeometry,
  measureProportionalSubstringRatios,
  resolveExactHoverRectFromPdfGeometry,
  type PdfLinkRectGeometry,
  type PdfPageHoverGeometry,
  type PdfPageProxyLike,
  type PdfTextTokenGeometry,
} from './pdf-hover-geometry';
