/**
 * PDF Reader Freehand Ink & Canvas Vector Smoothing Engine
 * (`@/features/library/domain/reader-ink-canvas.domain`)
 *
 * Provides high-performance vector path generation, Ramer-Douglas-Peucker simplification,
 * Quadratic Bézier midpoint curve smoothing, and coordinate normalization (0.0 to 1.0)
 * for stylus, mouse, and touch drawing in the academic PDF reader.
 */

import { getStroke } from 'perfect-freehand';

export interface NormalizedPoint {
  x: number; // 0.0 to 1.0 relative to page width
  y: number; // 0.0 to 1.0 relative to page height
}

interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  height: number;
}

/**
 * Normalizes client viewport coordinates relative to a page container rectangle.
 * Clamps result strictly within [0.0, 1.0].
 */
export function normalizePagePoint(
  clientX: number,
  clientY: number,
  pageRect: { left: number; top: number; width: number; height: number },
): NormalizedPoint {
  if (pageRect.width <= 0 || pageRect.height <= 0) {
    return { x: 0, y: 0 };
  }
  const rawX = (clientX - pageRect.left) / pageRect.width;
  const rawY = (clientY - pageRect.top) / pageRect.height;
  return {
    x: Math.max(0, Math.min(1, Number(rawX.toFixed(5)))),
    y: Math.max(0, Math.min(1, Number(rawY.toFixed(5)))),
  };
}

/**
 * Denormalizes relative [0.0, 1.0] coordinates back to pixel coordinates for canvas rendering.
 */
export function denormalizePagePoint(
  point: NormalizedPoint,
  pageRect: { width: number; height: number },
): { px: number; py: number } {
  return {
    px: point.x * pageRect.width,
    py: point.y * pageRect.height,
  };
}

/**
 * Computes a tight bounding box around a series of normalized points with configurable padding.
 */
export function calculatePointsBoundingBox(
  points: readonly NormalizedPoint[],
  padding = 0.005,
): BoundingBox {
  if (points.length === 0) {
    return { x1: 0, y1: 0, x2: 0, y2: 0, width: 0, height: 0 };
  }

  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const rawX1 = Math.max(0, minX - padding);
  const rawY1 = Math.max(0, minY - padding);
  const rawX2 = Math.min(1, maxX + padding);
  const rawY2 = Math.min(1, maxY + padding);
  const minSpan = 0.01;
  const spanX = Math.max(minSpan, rawX2 - rawX1);
  const spanY = Math.max(minSpan, rawY2 - rawY1);
  const cx = (rawX1 + rawX2) / 2;
  const cy = (rawY1 + rawY2) / 2;
  const adjX1 = rawX2 - rawX1 < minSpan ? Math.min(1 - spanX, Math.max(0, cx - spanX / 2)) : rawX1;
  const adjY1 = rawY2 - rawY1 < minSpan ? Math.min(1 - spanY, Math.max(0, cy - spanY / 2)) : rawY1;
  const x1 = Number(adjX1.toFixed(4));
  const y1 = Number(adjY1.toFixed(4));
  const x2 = Number(Math.min(1, adjX1 + spanX).toFixed(4));
  const y2 = Number(Math.min(1, adjY1 + spanY).toFixed(4));
  const width = Number((x2 - x1).toFixed(4));
  const height = Number((y2 - y1).toFixed(4));

  return { x1, y1, x2, y2, width, height };
}

/**
 * Distance from point P to line segment AB.
 */
function perpendicularDistance(
  p: NormalizedPoint,
  a: NormalizedPoint,
  b: NormalizedPoint,
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    const distDx = p.x - a.x;
    const distDy = p.y - a.y;
    return Math.sqrt(distDx * distDx + distDy * distDy);
  }

  const cross = Math.abs((p.y - a.y) * dx - (p.x - a.x) * dy);
  return cross / Math.sqrt(lenSq);
}

/**
 * Ramer-Douglas-Peucker simplification algorithm.
 * Removes redundant collinear micro-jitter points from pointer events
 * while preserving critical stroke features and curvature.
 */
export function simplifyPointsRdp(
  points: readonly NormalizedPoint[],
  tolerance = 0.0008,
): NormalizedPoint[] {
  const n = points.length;
  if (n <= 2) return [...points];

  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;

  const stack: Array<[number, number]> = [[0, n - 1]];
  while (stack.length > 0) {
    const range = stack.pop();
    if (!range) break;
    const [start, end] = range;
    let maxDist = 0;
    let index = start;

    for (let i = start + 1; i < end; i++) {
      const dist = perpendicularDistance(points[i], points[start], points[end]);
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }

    if (maxDist > tolerance && index > start && index < end) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }

  const result: NormalizedPoint[] = [];
  for (let i = 0; i < n; i++) {
    if (keep[i]) result.push(points[i]);
  }
  return result;
}

/**
 * Transforms a series of points into a smooth SVG path using Quadratic Bézier Midpoint Splining.
 *
 * If `relativeBox` is supplied, coordinates are mapped to [0, 100]% relative to that bounding box.
 * If omitted, coordinates are mapped to [0, 100]% relative to the full page.
 */
export function smoothPointsToSvgPath(
  points: readonly NormalizedPoint[],
  relativeBox?: { x1: number; y1: number; width: number; height: number },
): string {
  if (points.length === 0) return '';

  const w = relativeBox ? Math.max(0.001, relativeBox.width) : 1;
  const h = relativeBox ? Math.max(0.001, relativeBox.height) : 1;
  const ox = relativeBox ? relativeBox.x1 : 0;
  const oy = relativeBox ? relativeBox.y1 : 0;

  // Map to 0-100 percentage scale
  const scaled = points.map((p) => ({
    x: Number((((p.x - ox) / w) * 100).toFixed(2)),
    y: Number((((p.y - oy) / h) * 100).toFixed(2)),
  }));

  if (scaled.length === 1) {
    const pt = scaled[0];
    return `M ${pt.x} ${pt.y} L ${pt.x + 0.1} ${pt.y + 0.1}`;
  }

  if (scaled.length === 2) {
    return `M ${scaled[0].x} ${scaled[0].y} L ${scaled[1].x} ${scaled[1].y}`;
  }

  // Quadratic Bézier curve through midpoints
  let d = `M ${scaled[0].x} ${scaled[0].y}`;

  for (let i = 1; i < scaled.length - 1; i++) {
    const current = scaled[i];
    const next = scaled[i + 1];
    const midX = Number(((current.x + next.x) / 2).toFixed(2));
    const midY = Number(((current.y + next.y) / 2).toFixed(2));

    d += ` Q ${current.x} ${current.y}, ${midX} ${midY}`;
  }

  const last = scaled[scaled.length - 1];
  d += ` L ${last.x} ${last.y}`;

  return d;
}

/**
 * Converts normalized points into a closed, pressure/velocity-smoothed SVG outline path
 * using `perfect-freehand` in [0, 100] viewBox coordinates.
 */
export function getFreehandStrokePath(
  points: readonly NormalizedPoint[],
  relativeBox?: { x1: number; y1: number; width: number; height: number },
  size = 1.6,
): string {
  if (points.length === 0) return '';

  const w = relativeBox ? Math.max(0.001, relativeBox.width) : 1;
  const h = relativeBox ? Math.max(0.001, relativeBox.height) : 1;
  const ox = relativeBox ? relativeBox.x1 : 0;
  const oy = relativeBox ? relativeBox.y1 : 0;

  const scaled: Array<[number, number]> = points.map((p) => [
    ((p.x - ox) / w) * 100,
    ((p.y - oy) / h) * 100,
  ]);

  const outline = getStroke(scaled, {
    size,
    thinning: 0.45,
    smoothing: 0.55,
    streamline: 0.5,
    simulatePressure: true,
    last: true,
  });

  if (outline.length === 0) return '';

  const average = (a: number, b: number) => ((a + b) / 2).toFixed(2);
  let d = `M ${outline[0][0].toFixed(2)} ${outline[0][1].toFixed(2)} Q `;
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % outline.length];
    d += `${x0.toFixed(2)},${y0.toFixed(2)} ${average(x0, x1)},${average(y0, y1)} `;
  }
  return `${d}Z`;
}
