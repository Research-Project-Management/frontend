'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import type {
  ReaderAnnotation,
  AnnotationRect,
  ActiveHighlightTooltipState,
  InlineTextInputState,
  AreaSelectionState,
  InkDrawingState,
} from '@/features/library/subsystems/reader/types/reader.types';
import type { ReaderAnnotationTool } from '@/features/library/subsystems/reader/core/reader.store';
import { cropCanvasSelectionToDataUrl } from '@/features/library/subsystems/reader/domain/search-outline';
import { DEFAULT_ANNOTATION_COLOR } from '@/features/library/subsystems/reader/domain/reader';
import {
  extractSelectionSegmentsByPage,
  normalizePdfSelectionText,
  rotatePointToCanonical,
  type SelectionPageSegment,
} from '@/features/library/subsystems/reader/domain/annotation-geometry';
import {
  buildAreaAnnotationRect,
  buildInkAnnotationRect,
  computeAnnotationCardPosition,
  computeSelectionMenuCoordinates,
  useViewerSearchAnchors,
} from './pdf-interaction.helpers';

export { cropCanvasSelectionToDataUrl, useViewerSearchAnchors };

interface UsePdfViewerInteractionParams {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  visiblePage: number;
  activeTool: ReaderAnnotationTool;
  activeColor?: string;
  interactionMode: 'select' | 'hand';
  rotation?: number;
  isSuspended?: boolean;
  onAnnotate?: (
    selectedText: string,
    pageNumber: number,
    colorHex?: string,
    rects?: AnnotationRect[],
    type?: 'highlight' | 'underline' | 'note' | 'text' | 'rect' | 'area' | 'ink',
    comment?: string,
  ) => Promise<ReaderAnnotation | undefined | void> | void;
}

export function usePdfViewerInteraction({
  scrollContainerRef,
  visiblePage,
  activeTool,
  activeColor,
  interactionMode,
  rotation = 0,
  isSuspended = false,
  onAnnotate,
}: UsePdfViewerInteractionParams) {
  const [selectedText, setSelectedText] = useState<string>('');
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const [showFloatingMenu, setShowFloatingMenu] = useState<boolean>(false);
  const [selectedPageNum, setSelectedPageNum] = useState<number>(1);
  const [selectedRects, setSelectedRects] = useState<AnnotationRect[]>([]);
  const [selectedPageSegments, setSelectedPageSegments] = useState<SelectionPageSegment[]>([]);
  const [activeHighlightTooltip, setActiveHighlightTooltip] =
    useState<ActiveHighlightTooltipState | null>(null);

  const [inlineTextInput, setInlineTextInput] =
    useState<InlineTextInputState | null>(null);
  const [areaSelection, setAreaSelection] =
    useState<AreaSelectionState | null>(null);
  const [inkDrawing, setInkDrawing] =
    useState<InkDrawingState | null>(null);

  const areaSelectionRef = useRef<AreaSelectionState | null>(null);
  const inkDrawingRef = useRef<InkDrawingState | null>(null);
  const inlineTextInputRef = useRef<InlineTextInputState | null>(null);

  useEffect(() => {
    areaSelectionRef.current = areaSelection;
  }, [areaSelection]);
  useEffect(() => {
    inkDrawingRef.current = inkDrawing;
  }, [inkDrawing]);
  useEffect(() => {
    inlineTextInputRef.current = inlineTextInput;
  }, [inlineTextInput]);

  const activePageRectRef = useRef<DOMRect | null>(null);
  const activePageElRef = useRef<HTMLDivElement | null>(null);
  const rafMoveIdRef = useRef<number | null>(null);
  const pendingInkPointsRef = useRef<Array<{ x: number; y: number }>>([]);

  useEffect(() => {
    return () => {
      if (rafMoveIdRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafMoveIdRef.current);
      }
    };
  }, []);

  const finalizeActiveDrawing = useCallback(
    (targetPageNum?: number, fallbackEl?: HTMLDivElement | null) => {
      if (rafMoveIdRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafMoveIdRef.current);
        rafMoveIdRef.current = null;
      }

      const currInk = inkDrawingRef.current;
      if (currInk?.active && (targetPageNum === undefined || currInk.pageNum === targetPageNum)) {
        const inkPageNum = currInk.pageNum;
        const pts =
          pendingInkPointsRef.current.length > 0
            ? [...pendingInkPointsRef.current]
            : currInk.currentPoints;
        pendingInkPointsRef.current = [];
        inkDrawingRef.current = null;
        activePageRectRef.current = null;
        activePageElRef.current = null;
        setInkDrawing(null);
        const rect = buildInkAnnotationRect(pts, rotation);
        if (rect) {
          void onAnnotate?.('', inkPageNum, activeColor || DEFAULT_ANNOTATION_COLOR, [rect], 'ink');
        }
        return;
      }

      const currArea = areaSelectionRef.current;
      if (!currArea?.active || (targetPageNum !== undefined && currArea.pageNum !== targetPageNum)) {
        return;
      }
      const areaPageNum = currArea.pageNum;
      const pageEl = fallbackEl ?? activePageElRef.current;
      const pageRect = activePageRectRef.current ?? pageEl?.getBoundingClientRect() ?? null;
      activePageRectRef.current = null;
      activePageElRef.current = null;
      areaSelectionRef.current = null;
      setAreaSelection(null);

      if (!pageRect) return;
      const rect = buildAreaAnnotationRect(currArea, pageRect, pageEl, rotation);
      if (rect) {
        void onAnnotate?.('', areaPageNum, activeColor || DEFAULT_ANNOTATION_COLOR, [rect], 'rect');
      }
    },
    [activeColor, onAnnotate, rotation],
  );

  const isDrawingActive = Boolean(inkDrawing?.active || areaSelection?.active);
  useEffect(() => {
    if (!isDrawingActive || typeof window === 'undefined') return undefined;
    const handleWindowMouseUp = () => {
      finalizeActiveDrawing();
    };
    window.addEventListener('mouseup', handleWindowMouseUp);
    window.addEventListener('pointercancel', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mouseup', handleWindowMouseUp);
      window.removeEventListener('pointercancel', handleWindowMouseUp);
    };
  }, [isDrawingActive, finalizeActiveDrawing]);

  const handlePageMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>, pageNum: number) => {
      if (e.button !== 0) return;

      if (activeTool === 'ink') {
        e.preventDefault();
        const pageRect = e.currentTarget.getBoundingClientRect();
        if (pageRect.width <= 0 || pageRect.height <= 0) return;
        activePageElRef.current = e.currentTarget;
        activePageRectRef.current = pageRect;
        const normX = Math.max(0, Math.min(1, (e.clientX - pageRect.left) / pageRect.width));
        const normY = Math.max(0, Math.min(1, (e.clientY - pageRect.top) / pageRect.height));
        const initialPoints = [{ x: normX, y: normY }];
        pendingInkPointsRef.current = initialPoints;
        const nextInk: InkDrawingState = {
          pageNum,
          paths: [],
          currentPoints: initialPoints,
          active: true,
        };
        inkDrawingRef.current = nextInk;
        setInkDrawing(nextInk);
        return;
      }

      if (activeTool !== 'area') return;
      e.preventDefault();
      const pageRect = e.currentTarget.getBoundingClientRect();
      activePageElRef.current = e.currentTarget;
      activePageRectRef.current = pageRect;
      const startX = e.clientX - pageRect.left;
      const startY = e.clientY - pageRect.top;
      const nextArea: AreaSelectionState = {
        pageNum,
        startX,
        startY,
        currentX: startX,
        currentY: startY,
        active: true,
      };
      areaSelectionRef.current = nextArea;
      setAreaSelection(nextArea);
    },
    [activeTool],
  );

  const handlePageMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>, pageNum: number) => {
      const currInk = inkDrawingRef.current;
      if (currInk?.active && currInk.pageNum === pageNum) {
        const pageRect = activePageRectRef.current ?? e.currentTarget.getBoundingClientRect();
        if (pageRect.width <= 0 || pageRect.height <= 0) return;
        const normX = Math.max(0, Math.min(1, (e.clientX - pageRect.left) / pageRect.width));
        const normY = Math.max(0, Math.min(1, (e.clientY - pageRect.top) / pageRect.height));
        pendingInkPointsRef.current.push({ x: normX, y: normY });
        inkDrawingRef.current = {
          ...currInk,
          currentPoints: pendingInkPointsRef.current,
        };
        if (rafMoveIdRef.current === null) {
          if (typeof requestAnimationFrame === 'function') {
            rafMoveIdRef.current = requestAnimationFrame(() => {
              rafMoveIdRef.current = null;
              if (inkDrawingRef.current?.active) {
                setInkDrawing({
                  ...inkDrawingRef.current,
                  currentPoints: [...pendingInkPointsRef.current],
                });
              }
            });
          } else {
            setInkDrawing({
              ...currInk,
              currentPoints: [...pendingInkPointsRef.current],
            });
          }
        }
        return;
      }

      const currArea = areaSelectionRef.current;
      if (!currArea?.active || currArea.pageNum !== pageNum) return;
      const pageRect = activePageRectRef.current ?? e.currentTarget.getBoundingClientRect();
      const currentX = Math.max(0, Math.min(pageRect.width, e.clientX - pageRect.left));
      const currentY = Math.max(0, Math.min(pageRect.height, e.clientY - pageRect.top));
      const nextArea: AreaSelectionState = { ...currArea, currentX, currentY };
      areaSelectionRef.current = nextArea;
      if (rafMoveIdRef.current === null) {
        if (typeof requestAnimationFrame === 'function') {
          rafMoveIdRef.current = requestAnimationFrame(() => {
            rafMoveIdRef.current = null;
            if (areaSelectionRef.current?.active) {
              setAreaSelection({ ...areaSelectionRef.current });
            }
          });
        } else {
          setAreaSelection(nextArea);
        }
      }
    },
    [],
  );

  const handlePageMouseUp = useCallback(
    (e: React.MouseEvent<HTMLDivElement>, pageNum: number) => {
      finalizeActiveDrawing(pageNum, e.currentTarget);
    },
    [finalizeActiveDrawing],
  );

  const handlePageClick = useCallback(
    async (e: React.MouseEvent<HTMLDivElement>, pageNum: number) => {
      if (activeTool === 'text') {
        const rect = e.currentTarget.getBoundingClientRect();
        const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        setInlineTextInput({ pageNum, normX, normY, text: '' });
        return;
      }

      if (activeTool === 'note') {
        const pageEl = e.currentTarget;
        const rect = pageEl.getBoundingClientRect();
        const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        const canonicalPt = rotatePointToCanonical({ x: normX, y: normY }, rotation);
        const noteRect: AnnotationRect = {
          x1: canonicalPt.x,
          y1: canonicalPt.y,
          x2: Math.min(1, canonicalPt.x + 0.03),
          y2: Math.min(1, canonicalPt.y + 0.03),
          width: 0.03,
          height: 0.03,
        };
        const clickX = e.clientX;
        const clickY = e.clientY;
        const created = await onAnnotate?.(
          '',
          pageNum,
          activeColor || DEFAULT_ANNOTATION_COLOR,
          [noteRect],
          'note',
        );
        if (created && typeof created === 'object' && 'id' in created) {
          const ann = created;
          const container = scrollContainerRef.current?.getBoundingClientRect();
          const top =
            clickY -
            (container?.top || 0) +
            (scrollContainerRef.current?.scrollTop || 0) +
            14;
          const left = Math.max(
            10,
            Math.min(
              (container?.width || 800) - 340,
              clickX -
                (container?.left || 0) +
                (scrollContainerRef.current?.scrollLeft || 0) -
                20,
            ),
          );
          setActiveHighlightTooltip({
            id: ann.id,
            quote: ann.quoteText,
            comment: ann.comment || '',
            color: ann.color || activeColor || DEFAULT_ANNOTATION_COLOR,
            top,
            left,
            ann,
          });
        }
      }
    },
    [activeTool, activeColor, onAnnotate, rotation, scrollContainerRef],
  );

  const handleSaveInlineText = useCallback(() => {
    const currInput = inlineTextInputRef.current;
    if (!currInput || !currInput.text.trim()) {
      setInlineTextInput(null);
      return;
    }
    const text = currInput.text.trim();
    const canonicalPt = rotatePointToCanonical(
      { x: currInput.normX, y: currInput.normY },
      rotation,
    );
    const annotationRect: AnnotationRect = {
      x1: canonicalPt.x,
      y1: canonicalPt.y,
      x2: Math.min(1, canonicalPt.x + 0.25),
      y2: Math.min(1, canonicalPt.y + 0.04),
      width: 0.25,
      height: 0.04,
    };
    void onAnnotate?.(text, currInput.pageNum, activeColor || DEFAULT_ANNOTATION_COLOR, [annotationRect], 'text');
    setInlineTextInput(null);
  }, [activeColor, onAnnotate, rotation]);

  const openAnnotationCard = useCallback(
    (ann: ReaderAnnotation, el?: HTMLElement) => {
      setActiveHighlightTooltip(
        computeAnnotationCardPosition(
          ann,
          scrollContainerRef.current,
          el,
          menuPosition,
          DEFAULT_ANNOTATION_COLOR,
        ),
      );
    },
    [scrollContainerRef, menuPosition],
  );

  const handleMouseUp = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) return;

    const text = normalizePdfSelectionText(selection.toString());
    const container = scrollContainerRef.current;
    if (!text || !container || !container.contains(selection.anchorNode)) return;

    try {
      const range = selection.getRangeAt(0);
      setMenuPosition(computeSelectionMenuCoordinates(range, container));
      setSelectedText(text);

      const segments = extractSelectionSegmentsByPage(
        range,
        container,
        text,
        visiblePage,
        rotation,
      );
      const primarySegment = segments[0];
      const pNum = primarySegment ? primarySegment.pageNum : visiblePage;
      const relative = primarySegment ? primarySegment.rects : [];
      setSelectedPageSegments(segments);
      setSelectedPageNum(pNum);
      setSelectedRects(relative);

      if ((activeTool === 'highlight' || activeTool === 'underline') && onAnnotate) {
        const colorToUse = activeColor || DEFAULT_ANNOTATION_COLOR;
        const targets =
          segments.length > 0
            ? segments
            : [{ pageNum: pNum, text, rects: relative }];
        for (const seg of targets) {
          void onAnnotate(seg.text, seg.pageNum, colorToUse, seg.rects, activeTool);
        }
        setShowFloatingMenu(false);
        setSelectedPageSegments([]);
        window.getSelection()?.removeAllRanges();
        return;
      }

      setShowFloatingMenu(true);
    } catch {
      setShowFloatingMenu(false);
    }
  }, [scrollContainerRef, visiblePage, activeTool, activeColor, rotation, onAnnotate]);

  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (interactionMode === 'hand') {
        isPanningRef.current = true;
        if (scrollContainerRef.current) {
          panStartRef.current = {
            x: e.clientX,
            y: e.clientY,
            scrollLeft: scrollContainerRef.current.scrollLeft,
            scrollTop: scrollContainerRef.current.scrollTop,
          };
        }
        return;
      }
      const target = e.target instanceof Element ? e.target : null;
      if (!target?.closest('.pdf-floating-selection-menu')) {
        setShowFloatingMenu(false);
      }
    },
    [interactionMode, scrollContainerRef],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (interactionMode === 'hand' && isPanningRef.current && scrollContainerRef.current) {
        const dx = e.clientX - panStartRef.current.x;
        const dy = e.clientY - panStartRef.current.y;
        scrollContainerRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
        scrollContainerRef.current.scrollTop = panStartRef.current.scrollTop - dy;
      }
    },
    [interactionMode, scrollContainerRef],
  );

  const handleMouseUpCombined = useCallback(() => {
    if (interactionMode === 'hand') {
      isPanningRef.current = false;
      return;
    }
    handleMouseUp();
  }, [interactionMode, handleMouseUp]);

  useEffect(() => {
    if (
      isSuspended ||
      interactionMode === 'hand' ||
      activeTool === 'highlight' ||
      activeTool === 'underline' ||
      typeof document === 'undefined'
    ) {
      return undefined;
    }
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const handleSelectionChange = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const selection = window.getSelection();
        const container = scrollContainerRef.current;
        if (!selection || selection.rangeCount === 0 || !container) {
          return;
        }
        const anchorNode = selection.anchorNode;
        if (anchorNode && container.contains(anchorNode) && selection.toString().trim()) {
          handleMouseUp();
        }
      }, 220);
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [isSuspended, interactionMode, activeTool, scrollContainerRef, handleMouseUp]);

  useEffect(() => {
    if (isSuspended) return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowFloatingMenu(false);
        setActiveHighlightTooltip(null);
        window.getSelection()?.removeAllRanges();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSuspended]);

  return {
    selectedText,
    menuPosition,
    showFloatingMenu,
    setShowFloatingMenu,
    selectedPageNum,
    selectedRects,
    selectedPageSegments,
    activeHighlightTooltip,
    setActiveHighlightTooltip,
    inlineTextInput,
    setInlineTextInput,
    areaSelection,
    inkDrawing,
    handlePageMouseDown,
    handlePageMouseMove,
    handlePageMouseUp,
    handlePageClick,
    handleSaveInlineText,
    openAnnotationCard,
    handleMouseDown,
    handleMouseMove,
    handleMouseUpCombined,
  };
}
