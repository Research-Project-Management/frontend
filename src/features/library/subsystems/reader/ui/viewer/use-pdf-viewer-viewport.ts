"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { ReaderNavigationTarget } from "@/features/library/subsystems/reader/types/reader.types";

export interface UsePdfViewerViewportOptions {
  numPages: number;
  isSuspended: boolean;
  viewMode: "single" | "continuous" | "spread";
  initialScrollTop?: number;
  onScrollPositionChange?: (scrollTop: number) => void;
  onVisiblePageChange?: (page: number) => void;
  targetPage?: ReaderNavigationTarget | null;
  blobUrl: string | null;
  attachmentId?: string;
  currentZoom: number;
  onZoomChange?: (nextZoom: number) => void;
  onSelectFitMode?: (mode: "fit-width" | "fit-page" | "auto" | "custom") => void;
}

export function usePdfViewerViewport({
  numPages,
  isSuspended,
  viewMode,
  initialScrollTop,
  onScrollPositionChange,
  onVisiblePageChange,
  targetPage,
  blobUrl,
  attachmentId,
  currentZoom,
  onZoomChange,
  onSelectFitMode,
}: UsePdfViewerViewportOptions) {
  const [visiblePage, setVisiblePage] = useState<number>(1);
  const [pulsingAnnotationId, setPulsingAnnotationId] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() => {
    if (typeof window !== "undefined") {
      return Math.max(600, window.innerWidth - 360);
    }
    return 1000;
  });
  const [containerHeight, setContainerHeight] = useState<number>(() => {
    if (typeof window !== "undefined") {
      return Math.max(600, window.innerHeight - 100);
    }
    return 800;
  });

  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const observerRef = useRef<IntersectionObserver | null>(null);
  const visiblePageRef = useRef<number>(1);
  const programmaticScrollTargetRef = useRef<{
    page: number;
    expiresAt: number;
  } | null>(null);
  const scrollDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasRestoredInitialScrollRef = useRef(false);

  const resetScrollState = useCallback(() => {
    hasRestoredInitialScrollRef.current = false;
    programmaticScrollTargetRef.current = null;
  }, []);

  const clearProgrammaticScrollTarget = useCallback(() => {
    programmaticScrollTargetRef.current = null;
  }, []);

  const handleScroll = useCallback(() => {
    if (onScrollPositionChange) {
      if (scrollDebounceTimerRef.current) {
        clearTimeout(scrollDebounceTimerRef.current);
      }
      scrollDebounceTimerRef.current = setTimeout(() => {
        const top = scrollContainerRef.current?.scrollTop;
        if (typeof top === "number" && !isNaN(top)) {
          onScrollPositionChange(top);
        }
      }, 300);
    }
  }, [onScrollPositionChange]);

  useEffect(() => {
    return () => {
      if (scrollDebounceTimerRef.current) {
        clearTimeout(scrollDebounceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (
      !initialScrollTop ||
      initialScrollTop <= 0 ||
      hasRestoredInitialScrollRef.current ||
      numPages === 0
    ) {
      return;
    }
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTop = initialScrollTop;
      hasRestoredInitialScrollRef.current = true;
    }
  }, [initialScrollTop, numPages]);

  const scrollToPage = useCallback(
    (page: number, yRatio?: number) => {
      programmaticScrollTargetRef.current = {
        page,
        expiresAt: Date.now() + 700,
      };
      if (page !== visiblePageRef.current) {
        visiblePageRef.current = page;
        setVisiblePage(page);
        onVisiblePageChange?.(page);
      }
      const doScroll = () => {
        const container = scrollContainerRef.current;
        const el = pageRefs.current.get(page);
        if (container && el) {
          const containerRect = container.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const offsetPx =
            typeof yRatio === "number" && yRatio > 0
              ? Math.max(0, elRect.height * yRatio)
              : 0;
          const targetTop = container.scrollTop + (elRect.top - containerRect.top) + offsetPx;
          container.scrollTo({ top: Math.max(0, targetTop), behavior: "auto" });
        }
      };

      doScroll();
      requestAnimationFrame(doScroll);
    },
    [onVisiblePageChange],
  );

  useEffect(() => {
    if (!scrollContainerRef.current) return undefined;
    const el = scrollContainerRef.current;
    let rafId: number | null = null;

    const commitDimensions = () => {
      if (!scrollContainerRef.current) return;
      const target = scrollContainerRef.current;
      const width = Math.round(target.clientWidth);
      const height = Math.round(target.clientHeight);
      if (width > 0) setContainerWidth((prev) => (Math.abs(prev - width) >= 2 ? width : prev));
      if (height > 0) setContainerHeight((prev) => (Math.abs(prev - height) >= 2 ? height : prev));
    };

    commitDimensions();
    const obs = new ResizeObserver(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        commitDimensions();
      });
    });
    obs.observe(el);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, []);

  useEffect(() => {
    if (numPages === 0 || isSuspended) return undefined;
    const container = scrollContainerRef.current;
    if (!container) return undefined;

    const obs = new IntersectionObserver(
      (entries) => {
        let best: { page: number; ratio: number } | null = null;
        for (const entry of entries) {
          const page = entry.target instanceof HTMLElement ? Number(entry.target.dataset.pageNum) : NaN;
          if (isNaN(page)) continue;
          if (!best || entry.intersectionRatio > best.ratio) {
            best = { page, ratio: entry.intersectionRatio };
          }
        }
        if (best && best.ratio > 0) {
          const pendingScroll = programmaticScrollTargetRef.current;
          if (pendingScroll) {
            if (best.page === pendingScroll.page || Date.now() >= pendingScroll.expiresAt) {
              programmaticScrollTargetRef.current = null;
            } else {
              return;
            }
          }
          if (best.page !== visiblePageRef.current) {
            visiblePageRef.current = best.page;
            setVisiblePage(best.page);
            onVisiblePageChange?.(best.page);
          }
        }
      },
      { root: container, threshold: [0, 0.25, 0.5, 0.75, 1] },
    );

    observerRef.current = obs;
    pageRefs.current.forEach((el) => obs.observe(el));
    return () => {
      obs.disconnect();
      observerRef.current = null;
    };
  }, [numPages, onVisiblePageChange, isSuspended]);

  const prevViewModeRef = useRef(viewMode);
  useEffect(() => {
    const prevMode = prevViewModeRef.current;
    if (prevMode === viewMode) return;
    prevViewModeRef.current = viewMode;
    if (viewMode === "single") {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
      return;
    }
    if (prevMode === "single" && numPages > 0) {
      scrollToPage(visiblePageRef.current);
    }
  }, [viewMode, numPages, scrollToPage]);

  const targetNavKey =
    targetPage && targetPage.pageNumber >= 1 && numPages > 0
      ? `${blobUrl || ""}:${attachmentId || ""}:${targetPage.pageNumber}:${targetPage.annotationId || ""}:${targetPage.timestamp || 0}`
      : "";
  const [prevTargetNavKey, setPrevTargetNavKey] = useState<string>("");
  if (prevTargetNavKey !== targetNavKey) {
    setPrevTargetNavKey(targetNavKey);
    if (targetNavKey && targetPage?.annotationId) {
      setPulsingAnnotationId(targetPage.annotationId);
    }
  }

  const handledTargetKeyRef = useRef<string>("");
  useEffect(() => {
    if (!targetPage || targetPage.pageNumber < 1 || numPages === 0) return undefined;
    const targetKey = `${blobUrl || ""}:${attachmentId || ""}:${targetPage.pageNumber}:${targetPage.annotationId || ""}:${targetPage.timestamp || 0}`;
    if (handledTargetKeyRef.current === targetKey) return undefined;
    handledTargetKeyRef.current = targetKey;

    scrollToPage(targetPage.pageNumber, targetPage.yRatio);

    if (targetPage.annotationId) {
      const annId = targetPage.annotationId;

      let cancelled = false;
      let observer: MutationObserver | null = null;
      const safeAnnId =
        typeof CSS !== "undefined" && typeof CSS.escape === "function"
          ? CSS.escape(annId)
          : annId.replace(/(["\\])/g, "\\$1");
      const selector = `[data-annotation-id="${safeAnnId}"]`;

      const tryFocusAnnotation = (): boolean => {
        if (cancelled) return false;
        const container = scrollContainerRef.current;
        if (!container) return false;
        const el = container.querySelector<HTMLElement>(selector);
        if (el) {
          const containerRect = container.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const targetTop =
            container.scrollTop +
            (elRect.top - containerRect.top) -
            (container.clientHeight / 2 - elRect.height / 2);
          container.scrollTo({
            top: Math.max(0, targetTop),
            behavior: "smooth",
          });
          observer?.disconnect();
          observer = null;
          return true;
        }
        return false;
      };

      if (!tryFocusAnnotation() && typeof MutationObserver !== "undefined") {
        const observeTarget = scrollContainerRef.current;
        if (observeTarget) {
          observer = new MutationObserver(() => {
            tryFocusAnnotation();
          });
          observer.observe(observeTarget, {
            childList: true,
            subtree: true,
          });
        }
      }

      const safetyTimeoutId = setTimeout(() => {
        observer?.disconnect();
        observer = null;
        if (!cancelled) {
          setPulsingAnnotationId(null);
        }
      }, 3000);

      return () => {
        cancelled = true;
        observer?.disconnect();
        observer = null;
        clearTimeout(safetyTimeoutId);
      };
    }
    return undefined;
  }, [targetPage, numPages, blobUrl, attachmentId, scrollToPage]);

  const currentZoomRef = useRef<number>(currentZoom);
  useEffect(() => {
    currentZoomRef.current = currentZoom;
  }, [currentZoom]);

  useEffect(() => {
    if (isSuspended) return undefined;
    const container = scrollContainerRef.current;
    const target: Window | HTMLDivElement = container || window;
    const handleCtrlWheel = (evt: Event) => {
      if (!(evt instanceof WheelEvent)) return;
      if (!evt.ctrlKey && !evt.metaKey) return;
      evt.preventDefault();
      if (!onZoomChange) return;
      const delta = evt.deltaY < 0 ? 0.15 : -0.15;
      const nextZoom = Math.min(
        5.0,
        Math.max(0.25, +(currentZoomRef.current + delta).toFixed(2)),
      );
      onSelectFitMode?.("custom");
      onZoomChange(nextZoom);
    };

    target.addEventListener("wheel", handleCtrlWheel, { passive: false });
    return () => target.removeEventListener("wheel", handleCtrlWheel);
  }, [onZoomChange, onSelectFitMode, isSuspended]);

  const handleRegisterPageRef = useCallback(
    (pageNum: number, el: HTMLDivElement | null) => {
      const prevEl = pageRefs.current.get(pageNum);
      if (prevEl && prevEl !== el) {
        observerRef.current?.unobserve(prevEl);
      }
      if (el) {
        pageRefs.current.set(pageNum, el);
        observerRef.current?.observe(el);
      } else {
        pageRefs.current.delete(pageNum);
      }
    },
    [],
  );

  return {
    visiblePage,
    pulsingAnnotationId,
    scrollContainerRef,
    containerWidth,
    containerHeight,
    pageRefs,
    resetScrollState,
    clearProgrammaticScrollTarget,
    handleScroll,
    scrollToPage,
    handleRegisterPageRef,
  };
}
