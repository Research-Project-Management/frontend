/**
 * PDF Page Hover Geometry & Token Substring Measurement Domain.
 */

function normalizePageRotation(rotation?: number): 0 | 90 | 180 | 270 {
  if (typeof rotation !== 'number' || !Number.isFinite(rotation)) return 0;
  const snapped = (((Math.round(rotation / 90) * 90) % 360) + 360) % 360;
  if (snapped === 90 || snapped === 180 || snapped === 270) return snapped;
  return 0;
}

export interface PdfTextTokenGeometry {
  str: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  fontFamily?: string;
  isItalic?: boolean;
}

export interface PdfLinkRectGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  url?: string;
  dest?: unknown;
}

export interface PdfPageHoverGeometry {
  links: PdfLinkRectGeometry[];
  textItems: PdfTextTokenGeometry[];
}

interface PdfViewportLike {
  width: number;
  height: number;
  convertToViewportRectangle: (rect: number[]) => number[];
}

export interface PdfPageProxyLike {
  rotate?: number;
  getViewport: (params: { scale: number; rotation?: number }) => PdfViewportLike;
  getTextContent: () => Promise<{
    items: Array<unknown>;
    styles?: Record<string, { fontFamily?: string }>;
  }>;
  getAnnotations?: () => Promise<Array<unknown>>;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function pdfRectToNormalizedBox(
  pdfRect: number[],
  viewport: PdfViewportLike,
): PdfLinkRectGeometry | null {
  if (pdfRect.length < 4 || pdfRect.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const transformed = viewport.convertToViewportRectangle(pdfRect);
  if (
    !Array.isArray(transformed) ||
    transformed.length < 4 ||
    transformed.some((n) => !Number.isFinite(n))
  ) {
    return null;
  }
  const [vx1, vy1, vx2, vy2] = transformed;
  const x1 = clamp01(Math.min(vx1, vx2) / viewport.width);
  const x2 = clamp01(Math.max(vx1, vx2) / viewport.width);
  const y1 = clamp01(Math.min(vy1, vy2) / viewport.height);
  const y2 = clamp01(Math.max(vy1, vy2) / viewport.height);
  if (x2 <= x1 || y2 <= y1) return null;
  return { x1, y1, x2, y2 };
}

/**
 * Extracts normalized [0, 1] link annotations and glyph-level text run boxes
 * directly from a PDF.js page proxy using the exact PDF viewport transform.
 */
export async function extractPdfPageHoverGeometry(
  page: PdfPageProxyLike,
  rotation?: number,
): Promise<PdfPageHoverGeometry> {
  const effectiveRotation =
    rotation !== undefined
      ? normalizePageRotation(rotation)
      : normalizePageRotation(page.rotate);
  const viewport = page.getViewport({ scale: 1, rotation: effectiveRotation });
  if (!viewport || viewport.width <= 0 || viewport.height <= 0) {
    return { links: [], textItems: [] };
  }

  const [textContent, rawAnnotations] = await Promise.all([
    page.getTextContent().catch(() => ({ items: [] as Array<unknown> })),
    typeof page.getAnnotations === 'function'
      ? page.getAnnotations().catch(() => [] as Array<unknown>)
      : Promise.resolve([] as Array<unknown>),
  ]);

  const links: PdfLinkRectGeometry[] = [];
  if (Array.isArray(rawAnnotations)) {
    for (const rawAnnot of rawAnnotations) {
      if (!rawAnnot || typeof rawAnnot !== 'object') continue;
      const annot = rawAnnot as {
        subtype?: unknown;
        rect?: unknown;
        url?: unknown;
        unsafeUrl?: unknown;
        dest?: unknown;
      };
      if (
        typeof annot.subtype !== 'string' ||
        annot.subtype.toLowerCase() !== 'link' ||
        !Array.isArray(annot.rect) ||
        annot.rect.length < 4
      ) {
        continue;
      }
      const nums = annot.rect.slice(0, 4).map(Number);
      const box = pdfRectToNormalizedBox(nums, viewport);
      if (box) {
        const rawUrl =
          typeof annot.url === 'string' && annot.url
            ? annot.url
            : typeof annot.unsafeUrl === 'string' && annot.unsafeUrl
              ? annot.unsafeUrl
              : undefined;
        links.push({
          ...box,
          ...(rawUrl ? { url: rawUrl } : {}),
          ...(annot.dest !== undefined && annot.dest !== null ? { dest: annot.dest } : {}),
        });
      }
    }
  }

  const textItems: PdfTextTokenGeometry[] = [];
  const styles =
    textContent &&
    typeof textContent === 'object' &&
    'styles' in textContent &&
    textContent.styles &&
    typeof textContent.styles === 'object'
      ? (textContent.styles as Record<string, { fontFamily?: string } | undefined>)
      : undefined;
  const rawItems = Array.isArray(textContent?.items) ? textContent.items : [];
  for (const rawItem of rawItems) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as {
      str?: unknown;
      transform?: unknown;
      width?: unknown;
      height?: unknown;
      fontName?: unknown;
    };
    if (
      typeof item.str !== 'string' ||
      !item.str ||
      typeof item.width !== 'number' ||
      item.width <= 0 ||
      !Array.isArray(item.transform) ||
      item.transform.length < 6
    ) {
      continue;
    }
    const transform = item.transform.map(Number);
    if (transform.some((n) => !Number.isFinite(n))) continue;
    const [a, b, c, d, tx, ty] = transform;
    const rawH =
      typeof item.height === 'number' && item.height > 0
        ? item.height
        : Math.hypot(c, d) || Math.hypot(a, b) || 10;
    if (rawH <= 0) continue;

    const pdfUserBox = [tx, ty - rawH * 0.18, tx + item.width, ty + rawH * 0.8];
    const box = pdfRectToNormalizedBox(pdfUserBox, viewport);
    if (box) {
      const fontName = typeof item.fontName === 'string' ? item.fontName : '';
      const styleEntry = fontName && styles ? styles[fontName] : undefined;
      const fontFamily =
        typeof styleEntry?.fontFamily === 'string' && styleEntry.fontFamily.trim()
          ? styleEntry.fontFamily.trim()
          : undefined;
      const isItalic =
        Math.abs(c) > 0.01 ||
        /(?:italic|oblique)/i.test(fontName) ||
        (fontFamily ? /(?:italic|oblique)/i.test(fontFamily) : false);
      textItems.push({
        str: item.str,
        ...box,
        ...(fontFamily ? { fontFamily } : {}),
        ...(isItalic ? { isItalic } : {}),
      });
    }
  }

  return { links, textItems };
}

let cachedHoverMeasureCtx: CanvasRenderingContext2D | null | undefined;

export function measureProportionalSubstringRatios(
  str: string,
  subStart: number,
  subEnd: number,
  fontFamily?: string,
  isItalic?: boolean,
): [number, number] | null {
  if (typeof document === 'undefined') return null;
  if (cachedHoverMeasureCtx === undefined) {
    try {
      const canvas = document.createElement('canvas');
      cachedHoverMeasureCtx = canvas.getContext('2d');
    } catch {
      cachedHoverMeasureCtx = null;
    }
  }
  const ctx = cachedHoverMeasureCtx;
  if (!ctx) return null;

  ctx.font = `${isItalic ? 'italic ' : ''}12px ${fontFamily || 'serif'}`;
  const fullWidth = ctx.measureText(str).width;
  if (!Number.isFinite(fullWidth) || fullWidth <= 0) return null;

  const prefixWidth = subStart > 0 ? ctx.measureText(str.slice(0, subStart)).width : 0;
  const uptoEndWidth =
    subEnd < str.length ? ctx.measureText(str.slice(0, subEnd)).width : fullWidth;
  if (!Number.isFinite(prefixWidth) || !Number.isFinite(uptoEndWidth)) return null;

  const r0 = Math.max(0, Math.min(1, prefixWidth / fullWidth));
  const r1 = Math.max(r0, Math.min(1, uptoEndWidth / fullWidth));
  return [r0, r1];
}

function pointToBoxDistanceSq(
  px: number,
  py: number,
  box: { x1: number; y1: number; x2: number; y2: number },
): number {
  const dx = px < box.x1 ? box.x1 - px : px > box.x2 ? px - box.x2 : 0;
  const dy = py < box.y1 ? box.y1 - py : py > box.y2 ? py - box.y2 : 0;
  return dx * dx + dy * dy;
}

export function resolveExactHoverRectFromPdfGeometry(params: {
  pointerNormX: number;
  pointerNormY: number;
  spanText: string;
  matchStart: number;
  matchEnd: number;
  pageRect: { left: number; top: number; width: number; height: number };
  geometry: PdfPageHoverGeometry;
  rotation?: number;
}): { left: number; top: number; width: number; height: number } | null {
  const {
    pointerNormX,
    pointerNormY,
    spanText,
    matchStart,
    matchEnd,
    pageRect,
    geometry,
    rotation = 0,
  } = params;

  if (pageRect.width <= 0 || pageRect.height <= 0) return null;

  const toClientRect = (box: PdfLinkRectGeometry) => ({
    left: pageRect.left + box.x1 * pageRect.width,
    top: pageRect.top + box.y1 * pageRect.height,
    width: (box.x2 - box.x1) * pageRect.width,
    height: (box.y2 - box.y1) * pageRect.height,
  });

  let bestLink: PdfLinkRectGeometry | null = null;
  let bestLinkArea = Infinity;
  const linkTol = 0.003;
  for (const link of geometry.links) {
    const w = link.x2 - link.x1;
    const h = link.y2 - link.y1;
    if (w <= 0 || h <= 0 || w > 0.45 || h > 0.12) continue;
    if (
      pointerNormX >= link.x1 - linkTol &&
      pointerNormX <= link.x2 + linkTol &&
      pointerNormY >= link.y1 - linkTol &&
      pointerNormY <= link.y2 + linkTol
    ) {
      const area = w * h;
      if (area < bestLinkArea) {
        bestLinkArea = area;
        bestLink = link;
      }
    }
  }
  if (bestLink) {
    return toClientRect(bestLink);
  }

  const matchedToken = spanText.slice(matchStart, matchEnd);
  if (!matchedToken) return null;

  let bestItem: PdfTextTokenGeometry | null = null;
  let bestScore = Infinity;
  let bestIsExact = false;

  for (const item of geometry.textItems) {
    const isExact = item.str === spanText;
    if (!isExact && !item.str.includes(matchedToken)) continue;

    const distSq = pointToBoxDistanceSq(pointerNormX, pointerNormY, item);
    if (isExact !== bestIsExact ? isExact && distSq <= 0.0025 : distSq < bestScore) {
      bestIsExact = isExact;
      bestScore = distSq;
      bestItem = item;
    }
  }

  if (!bestItem || bestScore > 0.01) return null;

  const totalLen = bestItem.str.length;
  if (totalLen <= 0) return null;

  let subStart = matchStart;
  let subEnd = matchEnd;
  if (bestItem.str !== spanText) {
    const idx = bestItem.str.indexOf(matchedToken);
    if (idx === -1) return null;
    subStart = idx;
    subEnd = idx + matchedToken.length;
  }

  const measured = measureProportionalSubstringRatios(
    bestItem.str,
    subStart,
    subEnd,
    bestItem.fontFamily,
    bestItem.isItalic,
  );
  const r0 = measured ? measured[0] : Math.max(0, Math.min(1, subStart / totalLen));
  const r1 = measured ? measured[1] : Math.max(r0, Math.min(1, subEnd / totalLen));
  const normRot = normalizePageRotation(rotation);

  let box: PdfLinkRectGeometry;
  if (normRot === 90) {
    const h = bestItem.y2 - bestItem.y1;
    box = {
      x1: bestItem.x1,
      x2: bestItem.x2,
      y1: bestItem.y1 + h * r0,
      y2: bestItem.y1 + h * r1,
    };
  } else if (normRot === 180) {
    const w = bestItem.x2 - bestItem.x1;
    box = {
      x1: bestItem.x2 - w * r1,
      x2: bestItem.x2 - w * r0,
      y1: bestItem.y1,
      y2: bestItem.y2,
    };
  } else if (normRot === 270) {
    const h = bestItem.y2 - bestItem.y1;
    box = {
      x1: bestItem.x1,
      x2: bestItem.x2,
      y1: bestItem.y2 - h * r1,
      y2: bestItem.y2 - h * r0,
    };
  } else {
    const w = bestItem.x2 - bestItem.x1;
    box = {
      x1: bestItem.x1 + w * r0,
      x2: bestItem.x1 + w * r1,
      y1: bestItem.y1,
      y2: bestItem.y2,
    };
  }

  if (box.x2 <= box.x1 || box.y2 <= box.y1) return null;
  return toClientRect(box);
}
