'use client';

/**
 * use-pdf-zoom.ts
 *
 * Responsive Viewport Zoom & Scaling Controller (Block 6: UI Features Layer).
 * Location: `features/editor/subsystems/compiler/ui/hooks/usePdfZoom.ts`
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import { editorCommandBus } from '@/features/editor/core';
import { useViewerStore, type PdfFitMode, type DocumentViewerState } from '@/features/editor/subsystems/compiler/store/viewer.store';
import {
  DEFAULT_PDF_PAGE_WIDTH_PT,
  DEFAULT_PDF_PAGE_HEIGHT_PT,
  type PdfPageDimensions,
} from '@/features/editor/subsystems/compiler/synctex/synctex';

export interface UsePdfZoomOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  pdfSpreadView?: boolean;
  pdfUrl?: string | null;
  pageDimensions?: PdfPageDimensions;
  isActive?: boolean;
}

export function usePdfZoom({
  containerRef,
  pdfSpreadView = false,
  pageDimensions,
  isActive = true,
}: UsePdfZoomOptions) {
  const scale = useViewerStore((s: DocumentViewerState) => s.scale);
  const setScale = useViewerStore((s: DocumentViewerState) => s.setScale);
  const autoFit = useViewerStore((s: DocumentViewerState) => s.autoFit);
  const setAutoFit = useViewerStore((s: DocumentViewerState) => s.setAutoFit);
  const fitMode = useViewerStore((s: DocumentViewerState) => s.fitMode);
  const setFitMode = useViewerStore((s: DocumentViewerState) => s.setFitMode);
  const zoomIn = useViewerStore((s: DocumentViewerState) => s.zoomIn);
  const zoomOut = useViewerStore((s: DocumentViewerState) => s.zoomOut);
  const [containerWidth, setContainerWidth] = useState(600);
  const [containerHeight, setContainerHeight] = useState(800);

  // ResizeObserver on the container to dynamically compute available width & height
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !isActive) return undefined;

    let rafId: number | null = null;
    let resizeDebounceTimer: number | null = null;
    const applyDimensions = (rawW: number, rawH: number) => {
      const w = Math.round(rawW);
      const h = Math.round(rawH);
      if (w > 0) {
        setContainerWidth((prevWidth) => (Math.abs(prevWidth - w) < 4 ? prevWidth : w));
      }
      if (h > 0) {
        setContainerHeight((prevHeight) => (Math.abs(prevHeight - h) < 4 ? prevHeight : h));
      }
    };

    // Debounce ResizeObserver commits (120ms) so dragging the split pane never triggers
    // 60fps PDF.js canvas re-renders while still snapping crisply as soon as drag settles.
    const observer = new ResizeObserver((entries) => {
      const lastEntry = entries[entries.length - 1];
      if (!lastEntry) return;
      const { width, height } = lastEntry.contentRect;
      if (resizeDebounceTimer !== null) {
        window.clearTimeout(resizeDebounceTimer);
      }
      resizeDebounceTimer = window.setTimeout(() => {
        resizeDebounceTimer = null;
        applyDimensions(width, height);
      }, 120);
    });

    observer.observe(el);
    rafId = requestAnimationFrame(() => {
      rafId = null;
      const rect = el.getBoundingClientRect();
      applyDimensions(rect.width, rect.height);
    });

    // Ctrl + Mouse Wheel / Pinch-to-zoom support (Overleaf Parity)
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (e.deltaY < 0) {
          zoomIn();
        } else if (e.deltaY > 0) {
          zoomOut();
        }
      }
    };

    // Overleaf Parity: Keyboard shortcuts (Ctrl+0 fit width, Ctrl+9 fit height, Ctrl +/- zoom)
    let isHovered = el.matches(':hover');
    const onMouseEnter = () => {
      isHovered = true;
    };
    const onMouseLeave = () => {
      isHovered = false;
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isHovered && document.activeElement !== el && !el.contains(document.activeElement)) {
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      if (e.key === '0') {
        e.preventDefault();
        setFitMode('width');
        setAutoFit(true);
      } else if (e.key === '9') {
        e.preventDefault();
        setFitMode('height');
        setAutoFit(true);
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        zoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        zoomOut();
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('mouseenter', onMouseEnter);
    el.addEventListener('mouseleave', onMouseLeave);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (resizeDebounceTimer !== null) window.clearTimeout(resizeDebounceTimer);
      observer.unobserve(el);
      observer.disconnect();
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('mouseenter', onMouseEnter);
      el.removeEventListener('mouseleave', onMouseLeave);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, isActive, zoomIn, zoomOut, setFitMode, setAutoFit]);

  const widthPt =
    pageDimensions?.widthPt && pageDimensions.widthPt > 0
      ? pageDimensions.widthPt
      : DEFAULT_PDF_PAGE_WIDTH_PT;
  const heightPt =
    pageDimensions?.heightPt && pageDimensions.heightPt > 0
      ? pageDimensions.heightPt
      : DEFAULT_PDF_PAGE_HEIGHT_PT;

  // Ideal scale to fit page width / height / auto comfortably inside the viewport
  const fittedScale = useMemo(() => {
    const availableWidth = containerWidth;
    const availableHeight = containerHeight;
    const targetWidth = pdfSpreadView ? widthPt * 2 + 16 : widthPt;
    const targetHeight = heightPt;

    const widthScale = availableWidth / targetWidth;
    const heightScale = availableHeight > 50 ? (availableHeight - 48) / targetHeight : widthScale;

    let s: number;
    if (fitMode === 'height') {
      s = heightScale;
    } else if (fitMode === 'auto') {
      s = Math.min(widthScale, 1.25);
    } else {
      // default 'width'
      s = widthScale;
    }

    return Math.max(0.25, Math.min(s, 3.5));
  }, [containerWidth, containerHeight, pdfSpreadView, fitMode, widthPt, heightPt]);

  // Preserve user-selected zoom across recompiles; autoFit stays true on initial load
  // until the user explicitly zooms in/out or picks a fixed percentage preset.
  useEffect(() => {
    if (autoFit) {
      setScale(fittedScale, false);
    }
  }, [autoFit, fittedScale, setScale]);

  const handleToggleAutoFit = useCallback(() => {
    const next = !autoFit;
    setAutoFit(next);
    if (next) setScale(fittedScale);
  }, [autoFit, setAutoFit, setScale, fittedScale]);

  const handleSetFitMode = useCallback(
    (mode: PdfFitMode) => {
      setFitMode(mode);
      setAutoFit(true);
    },
    [setFitMode, setAutoFit],
  );

  // Listen to global zoom shortcut events
  useEffect(() => {
    const unsubZoomIn = editorCommandBus.subscribe('viewer:zoom-in', zoomIn);
    const unsubZoomOut = editorCommandBus.subscribe('viewer:zoom-out', zoomOut);
    const unsubFitWidth = editorCommandBus.subscribe('viewer:fit-width', () => {
      handleSetFitMode('width');
    });
    const unsubFitHeight = editorCommandBus.subscribe('viewer:fit-height', () => {
      handleSetFitMode('height');
    });
    return () => {
      unsubZoomIn();
      unsubZoomOut();
      unsubFitWidth();
      unsubFitHeight();
    };
  }, [zoomIn, zoomOut, handleSetFitMode]);

  return {
    scale,
    autoFit,
    fitMode,
    fittedScale,
    containerWidth,
    handleZoomIn: zoomIn,
    handleZoomOut: zoomOut,
    handleToggleAutoFit,
    handleSetFitMode,
    handleSetScale: setScale,
  };
}
