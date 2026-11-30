/**
 * OptimizedPdfPage.tsx
 *
 * Virtualized individual PDF page shell with IntersectionObserver registration,
 * canvas memory cleanup on off-screen exit, and SyncTeX double-click/Ctrl-click capture.
 */

'use client';

import React, { useRef, useEffect, useCallback, useMemo } from 'react';
import { Page } from 'react-pdf';
import { Loader2 } from 'lucide-react';
import {
  DEFAULT_PDF_PAGE_WIDTH_PT,
  DEFAULT_PDF_PAGE_HEIGHT_PT,
  type PdfPageDimensions,
} from '@/features/editor/subsystems/compiler/synctex/synctex';
import { cn } from '@/shared/lib/utils';
import {
  getCappedDevicePixelRatio,
  releaseCanvasMemory,
} from '@/shared/lib/pdfjs-worker';
import {
  PdfSyncTeXHighlightBox,
  type SynctexHighlightState,
} from './SyncTeXBox';

export function extractPageDimensionsPt(page: {
  getViewport?: (params: { scale: number }) => { width?: number; height?: number };
  view?: number[];
  originalWidth?: number;
  originalHeight?: number;
  width?: number;
  height?: number;
}): PdfPageDimensions {
  let widthPt = 0;
  let heightPt = 0;

  if (typeof page.getViewport === 'function') {
    let vp: { width?: number; height?: number } | undefined;
    try {
      vp = page.getViewport({ scale: 1 });
    } catch (_err) {
      // Fallback to view box or original dimensions when viewport resolution fails
    }
    if (vp?.width && vp.width > 0) widthPt = vp.width;
    if (vp?.height && vp.height > 0) heightPt = vp.height;
  }

  if ((!widthPt || !heightPt) && Array.isArray(page.view) && page.view.length >= 4) {
    const vw = page.view[2] - page.view[0];
    const vh = page.view[3] - page.view[1];
    if (!widthPt && vw > 0) widthPt = vw;
    if (!heightPt && vh > 0) heightPt = vh;
  }

  if (!widthPt && page.originalWidth && page.originalWidth > 0) {
    widthPt = page.originalWidth;
  }
  if (!heightPt && page.originalHeight && page.originalHeight > 0) {
    heightPt = page.originalHeight;
  }

  return {
    widthPt: widthPt > 0 ? widthPt : DEFAULT_PDF_PAGE_WIDTH_PT,
    heightPt: heightPt > 0 ? heightPt : DEFAULT_PDF_PAGE_HEIGHT_PT,
  };
}

export const normalizePdfTextItem = (item: { str: string }) =>
  item.str && item.str.includes('—') ? item.str.replace(/—/g, '-') : item.str;

export interface PdfDoubleClickWordInfo {
  text?: string;
  rect?: { x: number; y: number; w: number; h: number };
}

/**
 * Extracts the exact word and its page-relative bounding box at a pointer event
 * over the PDF.js text layer so reverse SyncTeX can highlight the word on the PDF
 * and place the code editor cursor at the exact matching word/character.
 */
function measureTextNodeSlice(node: Node, start: number, end: number): DOMRect {
  const wordRange = document.createRange();
  wordRange.setStart(node, start);
  wordRange.setEnd(node, end);
  return wordRange.getBoundingClientRect();
}

export function extractClickedWordAndRect(
  clientX: number,
  clientY: number,
  pageRect: DOMRect,
): PdfDoubleClickWordInfo {
  if (typeof document === 'undefined') return {};

  let textNode: Node | null = null;
  let offset = 0;

  const docWithCaret = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };

  if (typeof docWithCaret.caretRangeFromPoint === 'function') {
    let range: Range | null = null;
    try {
      range = docWithCaret.caretRangeFromPoint(clientX, clientY);
    } catch (_err) {
      // Ignore DOM caret lookup error on non-text regions
    }
    if (range && range.startContainer.nodeType === Node.TEXT_NODE) {
      textNode = range.startContainer;
      offset = range.startOffset;
    }
  } else if (typeof docWithCaret.caretPositionFromPoint === 'function') {
    let pos: { offsetNode: Node; offset: number } | null = null;
    try {
      pos = docWithCaret.caretPositionFromPoint(clientX, clientY);
    } catch (_err) {
      // Ignore DOM caret lookup error on non-text regions
    }
    if (pos && pos.offsetNode.nodeType === Node.TEXT_NODE) {
      textNode = pos.offsetNode;
      offset = pos.offset;
    }
  }

  if (textNode && textNode.textContent) {
    const content = textNode.textContent;
    const clampedOffset = Math.max(0, Math.min(offset, content.length));
    const isWordChar = (ch: string) => /[\p{L}\p{N}_'-]/u.test(ch);

    let start = clampedOffset;
    let end = clampedOffset;

    if (start > 0 && (start === content.length || !isWordChar(content[start])) && isWordChar(content[start - 1])) {
      start--;
      end = start;
    }

    while (start > 0 && isWordChar(content[start - 1])) start--;
    while (end < content.length && isWordChar(content[end])) end++;

    const word = content.slice(start, end).trim();
    if (word.length > 0) {
      let wordRect: DOMRect | null = null;
      try {
        wordRect = measureTextNodeSlice(textNode, start, end);
      } catch (_err) {
        // Ignore DOM range measurement failure on detached text nodes
      }
      if (wordRect && wordRect.width > 0 && wordRect.height > 0) {
        return {
          text: word,
          rect: {
            x: wordRect.left - pageRect.left,
            y: wordRect.top - pageRect.top,
            w: wordRect.width,
            h: wordRect.height,
          },
        };
      }
      return { text: word };
    }
  }

  const sel = typeof window !== 'undefined' ? window.getSelection() : null;
  const selectedText = sel?.toString().trim();
  if (selectedText && sel && sel.rangeCount > 0) {
    let selRect: DOMRect | null = null;
    try {
      selRect = sel.getRangeAt(0).getBoundingClientRect();
    } catch (_err) {
      // Ignore selection range lookup failure
    }
    return {
      text: selectedText.split(/\s+/)[0],
      rect:
        selRect && selRect.width > 0 && selRect.height > 0
          ? {
              x: selRect.left - pageRect.left,
              y: selRect.top - pageRect.top,
              w: selRect.width,
              h: selRect.height,
            }
          : undefined,
    };
  }

  return {};
}

export interface OptimizedPDFPageProps {
  pageIndex: number;
  scale: number;
  autoFit?: boolean;
  containerWidth?: number;
  pageDimensions?: PdfPageDimensions;
  onPageDimensionsResolved?: (pageNum: number, dims: PdfPageDimensions) => void;
  isVisible: boolean;
  registerPageShell: (pageNum: number, el: HTMLDivElement | null) => void;
  approxHeightRef: React.MutableRefObject<number>;
  onDoubleClickPage: (
    pageNum: number,
    clickFraction: number,
    ptX?: number,
    ptY?: number,
    pixelX?: number,
    pixelY?: number,
    wordInfo?: PdfDoubleClickWordInfo,
  ) => void;
  clickIndicator?: SynctexHighlightState | null;
  isSpreadView?: boolean;
  onRenderTextLayer?: () => void;
}

export const OptimizedPDFPage = React.memo(function OptimizedPDFPage({
  pageIndex,
  scale,
  autoFit = true,
  containerWidth,
  pageDimensions,
  onPageDimensionsResolved,
  isVisible,
  registerPageShell,
  approxHeightRef,
  onDoubleClickPage,
  clickIndicator,
  isSpreadView = false,
  onRenderTextLayer,
}: OptimizedPDFPageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const widthPt =
    pageDimensions?.widthPt && pageDimensions.widthPt > 0
      ? pageDimensions.widthPt
      : DEFAULT_PDF_PAGE_WIDTH_PT;
  const heightPt =
    pageDimensions?.heightPt && pageDimensions.heightPt > 0
      ? pageDimensions.heightPt
      : DEFAULT_PDF_PAGE_HEIGHT_PT;

  const resolvedPageDimensions = useMemo<PdfPageDimensions>(
    () => ({ widthPt, heightPt }),
    [widthPt, heightPt],
  );

  const pageNum = pageIndex + 1;
  const pageWidth =
    isSpreadView && containerWidth
      ? Math.floor((containerWidth - 8) / 2)
      : autoFit && containerWidth
        ? containerWidth
        : Math.round(widthPt * scale);

  const estimatedHeight =
    approxHeightRef.current > 0
      ? approxHeightRef.current
      : Math.round(pageWidth * (heightPt / widthPt));

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const pageHeight = rect.height;
    const clickFraction = pageHeight > 0 ? Math.max(0, Math.min(1, clickY / pageHeight)) : 0;
    const effectiveScale = rect.width > 0 ? rect.width / widthPt : (scale > 0 ? scale : 1);
    const ptX = Math.round(clickX / effectiveScale);
    const ptY = Math.round(clickY / effectiveScale);
    const wordInfo = extractClickedWordAndRect(e.clientX, e.clientY, rect);
    onDoubleClickPage(pageNum, clickFraction, ptX, ptY, clickX, clickY, wordInfo);
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      handleDoubleClick(e);
    }
  };

  useEffect(() => {
    if (!isVisible && containerRef.current) {
      releaseCanvasMemory(containerRef.current);
    }
  }, [isVisible]);

  useEffect(() => {
    const container = containerRef.current;
    return () => {
      registerPageShell(pageNum, null);
      releaseCanvasMemory(container);
    };
  }, [pageNum, registerPageShell]);

  const setShellRef = useCallback(
    (el: HTMLDivElement | null) => {
      containerRef.current = el;
      registerPageShell(pageNum, el);
    },
    [pageNum, registerPageShell],
  );

  const handlePageLoadSuccess = useCallback(
    (page: {
      getViewport?: (params: { scale: number }) => { width?: number; height?: number };
      view?: number[];
      originalWidth?: number;
      originalHeight?: number;
    }) => {
      if (onPageDimensionsResolved) {
        const dims = extractPageDimensionsPt(page);
        onPageDimensionsResolved(pageNum, dims);
      }
    },
    [onPageDimensionsResolved, pageNum],
  );

  return (
    <div
      ref={setShellRef}
      data-page-num={pageNum}
      data-page-label={`Page ${pageNum}`}
      onClickCapture={handleClickCapture}
      onDoubleClickCapture={handleDoubleClick}
      className={cn(
        'relative flex items-center justify-center cursor-text shrink-0',
        isVisible
          ? 'bg-white border border-border/80 shadow-xs'
          : 'bg-white/70 border border-border/60 after:content-[attr(data-page-label)] after:text-xs after:font-mono after:font-medium after:text-muted-foreground/30 after:select-none after:pointer-events-none',
        isSpreadView && 'my-0',
      )}
      style={{
        width: pageWidth,
        maxWidth: autoFit ? '100%' : undefined,
        minHeight: isVisible ? undefined : estimatedHeight,
        aspectRatio: isVisible ? undefined : `${widthPt} / ${heightPt}`,
      }}
    >
      {isVisible ? (
        <Page
          pageNumber={pageNum}
          width={autoFit ? pageWidth : undefined}
          scale={autoFit ? undefined : scale}
          canvasBackground="#FCFCFB"
          renderTextLayer
          renderAnnotationLayer
          customTextRenderer={normalizePdfTextItem}
          onLoadSuccess={handlePageLoadSuccess}
          onRenderTextLayerSuccess={onRenderTextLayer}
          devicePixelRatio={getCappedDevicePixelRatio(2)}
          loading={
            <div className="absolute inset-0 flex items-center justify-center bg-canvas">
              <Loader2 className="size-5 animate-spin motion-reduce:animate-none text-muted-foreground/30 shrink-0" />
            </div>
          }
        />
      ) : null}
      {clickIndicator && clickIndicator.page === pageNum && (
        <PdfSyncTeXHighlightBox
          indicator={clickIndicator}
          pageWidth={pageWidth}
          scale={scale}
          pageDimensions={resolvedPageDimensions}
        />
      )}
    </div>
  );
});
