import { useEffect, useRef, useState } from 'react';

function quantizeToBreakpoints(width: number, breakpoints?: readonly number[]): number {
  if (!breakpoints || breakpoints.length === 0) {
    return Math.round(width);
  }
  let bucket = 0;
  for (let i = 0; i < breakpoints.length; i += 1) {
    if (width >= breakpoints[i]) {
      bucket = breakpoints[i]!;
    } else {
      break;
    }
  }
  if (bucket === 0 && width > 0) {
    return Math.max(1, breakpoints[0] - 1);
  }
  return bucket;
}

/**
 * useContainerWidth
 * Measures container width via ResizeObserver, batched with requestAnimationFrame.
 * When `breakpoints` (ascending px thresholds) are provided, React state only updates
 * when a breakpoint boundary is crossed — eliminating per-pixel re-renders during drag-resize.
 */
export function useContainerWidth<T extends HTMLElement>(breakpoints?: readonly number[]) {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState<number>(0);
  const breakpointsRef = useRef(breakpoints);

  useEffect(() => {
    breakpointsRef.current = breakpoints;
  }, [breakpoints]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    let rafId: number | null = null;
    let pendingWidth: number | null = null;

    const commit = (rawWidth: number) => {
      if (rawWidth <= 0) return;
      const next = quantizeToBreakpoints(rawWidth, breakpointsRef.current);
      setWidth((prev) => (prev === next ? prev : next));
    };

    const initialWidth = el.getBoundingClientRect().width;
    if (initialWidth > 0) {
      commit(initialWidth);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const borderBoxWidth = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
        if (borderBoxWidth > 0) {
          pendingWidth = borderBoxWidth;
        }
      }
      if (rafId === null && pendingWidth !== null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          if (pendingWidth !== null) {
            const latest = pendingWidth;
            pendingWidth = null;
            commit(latest);
          }
        });
      }
    });

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return [ref, width] as const;
}
