'use client';

import { useState, useEffect } from 'react';
import type { ReaderAnnotation, AnnotationRect } from '@/features/library/subsystems/reader/types/reader.types';
import {
  calculatePointsBoundingBox,
  simplifyPointsRdp,
  getFreehandStrokePath,
} from '@/features/library/subsystems/reader/domain/ink-canvas';
import {
  rotatePointToCanonical,
  rotateRectToCanonical,
} from '@/features/library/subsystems/reader/domain/annotation-geometry';
import { cropCanvasSelectionToDataUrl } from '@/features/library/subsystems/reader/domain/search-outline';
import { searchReaderAttachmentAnchors } from '@/features/library/subsystems/reader/sdk/reader.queries';

export interface ViewerSearchAnchor {
  attachmentId?: string;
  pageIndex: number;
  snippet?: string;
  text?: string;
  charOffsetStart?: number;
  charOffsetEnd?: number;
  startOffset?: number;
  endOffset?: number;
  highlightBoxes?: Array<{ x: number; y: number; width: number; height: number }>;
}

const EMPTY_SEARCH_ANCHORS: ViewerSearchAnchor[] = [];

export function useViewerSearchAnchors(
  attachmentId: string | undefined,
  debouncedQuery: string,
  spaceId?: string,
): ViewerSearchAnchor[] {
  const trimmed = debouncedQuery.trim();
  const activeKey = attachmentId && trimmed.length >= 2 ? `${spaceId ?? ''}::${attachmentId}::${trimmed}` : null;
  const [resultState, setResultState] = useState<{ key: string | null; items: ViewerSearchAnchor[] }>({
    key: null,
    items: EMPTY_SEARCH_ANCHORS,
  });

  useEffect(() => {
    if (!attachmentId || !activeKey || trimmed.length < 2) {
      return undefined;
    }
    const controller = new AbortController();
    searchReaderAttachmentAnchors(attachmentId, trimmed, undefined, spaceId, {
      signal: controller.signal,
    })
      .then((anchors: ViewerSearchAnchor[]) => {
        if (!controller.signal.aborted) {
          setResultState({
            key: activeKey,
            items: Array.isArray(anchors) ? anchors : EMPTY_SEARCH_ANCHORS,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResultState({ key: activeKey, items: EMPTY_SEARCH_ANCHORS });
        }
      });

    return () => {
      controller.abort();
    };
  }, [attachmentId, spaceId, trimmed, activeKey]);

  return activeKey && resultState.key === activeKey ? resultState.items : EMPTY_SEARCH_ANCHORS;
}

export function buildInkAnnotationRect(
  points: Array<{ x: number; y: number }>,
  rotation: number,
): AnnotationRect | null {
  if (points.length < 2) return null;
  const simplified = simplifyPointsRdp(points, 0.0006);
  const canonicalPts = simplified.map((pt) => rotatePointToCanonical(pt, rotation));
  const box = calculatePointsBoundingBox(canonicalPts, 0.005);
  const svgPath = getFreehandStrokePath(canonicalPts, box);
  return {
    x1: box.x1,
    y1: box.y1,
    x2: box.x2,
    y2: box.y2,
    width: box.width,
    height: box.height,
    paths: [svgPath],
  };
}

export function buildAreaAnnotationRect(
  area: { startX: number; startY: number; currentX: number; currentY: number },
  pageRect: DOMRect,
  pageEl: HTMLDivElement | null,
  rotation: number,
): AnnotationRect | null {
  const xMin = Math.min(area.startX, area.currentX);
  const yMin = Math.min(area.startY, area.currentY);
  const widthPx = Math.abs(area.currentX - area.startX);
  const heightPx = Math.abs(area.currentY - area.startY);
  if (widthPx < 16 || heightPx < 16 || pageRect.width <= 0 || pageRect.height <= 0) {
    return null;
  }
  const normX1 = xMin / pageRect.width;
  const normY1 = yMin / pageRect.height;
  const normW = widthPx / pageRect.width;
  const normH = heightPx / pageRect.height;
  const canvasEl = pageEl?.querySelector('canvas') ?? null;
  const imageDataUrl = cropCanvasSelectionToDataUrl(canvasEl, {
    x1: normX1,
    y1: normY1,
    width: normW,
    height: normH,
  });
  return rotateRectToCanonical(
    {
      x1: normX1,
      y1: normY1,
      x2: normX1 + normW,
      y2: normY1 + normH,
      width: normW,
      height: normH,
      ...(imageDataUrl ? { imageDataUrl } : {}),
    },
    rotation,
  );
}

export function computeSelectionMenuCoordinates(
  range: Range,
  container: HTMLDivElement,
): { top: number; left: number } {
  const clientRects = Array.from(range.getClientRects()).filter(
    (cr) => cr.width > 1 && cr.height > 1,
  );
  const rect = range.getBoundingClientRect();
  const firstLineRect = clientRects[0] || rect;
  const containerRect = container.getBoundingClientRect();
  const menuHeight = 36;
  const menuGap = 12;
  const menuHalfWidth = Math.min(160, Math.max(60, (container.clientWidth - menuGap * 2) / 2));
  const selectionTop = rect.top - containerRect.top + container.scrollTop;
  const selectionBottom = rect.bottom - containerRect.top + container.scrollTop;
  const visibleTop = container.scrollTop + menuGap;
  const visibleBottom = container.scrollTop + container.clientHeight - menuHeight - menuGap;
  const preferredTop = selectionTop - menuHeight - menuGap;
  const fallbackTop = selectionBottom + menuGap;
  const top = Math.max(
    visibleTop,
    Math.min(preferredTop >= visibleTop ? preferredTop : fallbackTop, visibleBottom),
  );
  const anchorCenterX =
    firstLineRect.left - containerRect.left + container.scrollLeft + firstLineRect.width / 2;
  const left = Math.max(
    container.scrollLeft + menuHalfWidth + menuGap,
    Math.min(anchorCenterX, container.scrollLeft + container.clientWidth - menuHalfWidth - menuGap),
  );
  return { top, left };
}

export function computeAnnotationCardPosition(
  ann: ReaderAnnotation,
  containerEl: HTMLDivElement | null,
  el: HTMLElement | undefined,
  menuPosition: { top: number; left: number },
  fallbackColor: string,
) {
  const container = containerEl?.getBoundingClientRect();
  const containerWidth = container?.width || 800;
  const maxLeft = Math.max(12, containerWidth - 304);
  let top = 0;
  let left = 0;
  if (el) {
    const target = el.getBoundingClientRect();
    top = target.bottom - (container?.top || 0) + (containerEl?.scrollTop || 0) + 6;
    left = Math.max(
      12,
      Math.min(
        maxLeft,
        target.left - (container?.left || 0) + (containerEl?.scrollLeft || 0),
      ),
    );
  } else {
    top = (menuPosition.top || 100) + 10;
    left = Math.max(12, Math.min(maxLeft, (menuPosition.left || 200) - 144));
  }
  return {
    id: ann.id,
    quote: ann.quoteText,
    comment: ann.comment,
    color: ann.color || fallbackColor,
    top,
    left,
    ann,
  };
}
