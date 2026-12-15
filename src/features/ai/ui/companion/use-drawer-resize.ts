'use client';

import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

export const MIN_DRAWER_WIDTH = 280;
export const MAX_DRAWER_WIDTH = 840;
export const DEFAULT_DRAWER_WIDTH = 380;
const DOCKED_BREAKPOINT_PX = 1280;
const GLOBAL_RAIL_WIDTH_PX = 68;
const MIN_MAIN_CONTENT_WIDTH_PX = 480;

function getResponsiveMaxWidth(): number {
  if (typeof window === 'undefined') return MAX_DRAWER_WIDTH;
  return Math.max(
    MIN_DRAWER_WIDTH,
    Math.min(
      MAX_DRAWER_WIDTH,
      window.innerWidth - GLOBAL_RAIL_WIDTH_PX - MIN_MAIN_CONTENT_WIDTH_PX,
    ),
  );
}

export function useDrawerResize(params: {
  width: number;
  setWidth: (width: number) => void;
  setOpen: (open: boolean) => void;
}) {
  const { width, setWidth, setOpen } = params;
  const [isResizing, setIsResizing] = useState(false);
  const [liveWidth, setLiveWidth] = useState<number | null>(null);
  const [isDocked, setIsDocked] = useState(false);
  const [maxWidth, setMaxWidth] = useState(MAX_DRAWER_WIDTH);
  const startXRef = useRef(0);
  const startWidthRef = useRef(width);
  const latestClientXRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    const syncViewport = () => {
      setIsDocked(window.innerWidth >= DOCKED_BREAKPOINT_PX);
      setMaxWidth(getResponsiveMaxWidth());
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      setIsResizing(true);
      startXRef.current = e.clientX;
      startWidthRef.current = Math.min(width, getResponsiveMaxWidth());
      latestClientXRef.current = e.clientX;
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
    },
    [width],
  );

  const resetWidth = useCallback(() => {
    setWidth(Math.min(DEFAULT_DRAWER_WIDTH, getResponsiveMaxWidth()));
    setLiveWidth(null);
  }, [setWidth]);

  useEffect(() => {
    if (!isResizing) return;

    const handlePointerMove = (e: PointerEvent) => {
      latestClientXRef.current = e.clientX;
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(() => {
          rafIdRef.current = null;
          const delta = startXRef.current - latestClientXRef.current;
          const rawWidth = startWidthRef.current + delta;
          setLiveWidth(
            Math.min(Math.max(rawWidth, 240), getResponsiveMaxWidth()),
          );
        });
      }
    };

    const handlePointerCancel = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      setIsResizing(false);
      setLiveWidth(null);
    };

    const handlePointerUp = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      setIsResizing(false);

      const delta = startXRef.current - latestClientXRef.current;
      const rawWidth = startWidthRef.current + delta;
      if (rawWidth < 200) {
        setOpen(false);
        setLiveWidth(null);
        setWidth(DEFAULT_DRAWER_WIDTH);
      } else {
        setWidth(
          Math.min(
            Math.max(rawWidth, MIN_DRAWER_WIDTH),
            getResponsiveMaxWidth(),
          ),
        );
        setLiveWidth(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { capture: true });
    window.addEventListener('pointerup', handlePointerUp, { capture: true });
    window.addEventListener('pointercancel', handlePointerCancel, {
      capture: true,
    });

    return () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      window.removeEventListener('pointermove', handlePointerMove, {
        capture: true,
      });
      window.removeEventListener('pointerup', handlePointerUp, { capture: true });
      window.removeEventListener('pointercancel', handlePointerCancel, {
        capture: true,
      });
    };
  }, [isResizing, setOpen, setWidth]);

  return {
    isResizing,
    isDocked,
    isMobile: !isDocked,
    maxWidth,
    currentWidth: Math.max(MIN_DRAWER_WIDTH, Math.min(liveWidth ?? width, maxWidth)),
    handlePointerDown,
    resetWidth,
  };
}
