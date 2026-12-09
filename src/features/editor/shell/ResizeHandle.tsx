/**
 * ResizeHandle.tsx
 *
 * Interactive IDE Separator & Draggable Splitter Handle.
 * Location: `features/editor/core/shell/ResizeHandle.tsx`
 */

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface ResizeHandleProps {
  onMouseDown?: (e: React.MouseEvent) => void;
  onTouchStart?: (e: React.TouchEvent) => void;
  onDoubleClick?: () => void;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  isDragging?: boolean;
  orientation?: 'vertical' | 'horizontal';
  label?: string;
  valueNow?: number;
  valueMin?: number;
  valueMax?: number;
  className?: string;
  children?: React.ReactNode;

  // Split-Pane Separator Features
  showCollapseButton?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  collapseDirection?: 'left' | 'right';
  showGripDots?: boolean;

  // Optional declarative axis drag callbacks (receive current coord and start coord)
  onDragX?: (clientX: number, startClientX: number) => void;
  onDragY?: (clientY: number, startClientY: number) => void;
}

interface AxisDragOptions {
  axis?: 'x' | 'y';
  thresholdPx?: number;
  onStart?: () => void;
  onEnd?: (didDrag: boolean) => void;
  cursor?: string;
}

function startAxisDrag(
  startCoord: number,
  onMove: (coord: number, startCoord: number) => void,
  options?: AxisDragOptions,
): () => void {
  const axis = options?.axis ?? 'x';
  const thresholdPx = options?.thresholdPx ?? 0;
  const lockCursor = options?.cursor ?? (axis === 'y' ? 'row-resize' : 'col-resize');

  let rafId: number | null = null;
  let rafScheduled = false;
  let didDrag = false;
  let hasPendingMove = false;
  let latestCoord = startCoord;
  let cleanedUp = false;
  let prevCursor = '';
  let prevUserSelect = '';
  let hasLockedBody = false;

  const activateDrag = () => {
    if (didDrag) return;
    didDrag = true;
    if (typeof document !== 'undefined') {
      prevCursor = document.body.style.cursor;
      prevUserSelect = document.body.style.userSelect;
      document.body.style.cursor = lockCursor;
      document.body.style.userSelect = 'none';
      hasLockedBody = true;
    }
    options?.onStart?.();
  };

  const handleMove = (coord: number) => {
    if (cleanedUp) return;
    if (!didDrag) {
      if (Math.abs(coord - startCoord) < thresholdPx) {
        return;
      }
      activateDrag();
    }
    latestCoord = coord;
    hasPendingMove = true;
    if (rafScheduled) return;
    rafScheduled = true;
    rafId = requestAnimationFrame(() => {
      rafScheduled = false;
      rafId = null;
      if (cleanedUp || !hasPendingMove) return;
      hasPendingMove = false;
      onMove(latestCoord, startCoord);
    });
  };

  const onMouseMove = (moveEvent: MouseEvent) => {
    handleMove(axis === 'y' ? moveEvent.clientY : moveEvent.clientX);
  };

  const onTouchMove = (moveEvent: TouchEvent) => {
    if (moveEvent.touches.length === 0) return;
    handleMove(axis === 'y' ? moveEvent.touches[0].clientY : moveEvent.touches[0].clientX);
  };

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (rafScheduled && rafId !== null) {
      cancelAnimationFrame(rafId);
    }
    rafScheduled = false;
    rafId = null;
    if (didDrag && hasPendingMove) {
      hasPendingMove = false;
      onMove(latestCoord, startCoord);
    }
    if (hasLockedBody && typeof document !== 'undefined') {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      hasLockedBody = false;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', cleanup);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', cleanup);
      window.removeEventListener('touchcancel', cleanup);
      window.removeEventListener('blur', cleanup);
    }
    options?.onEnd?.(didDrag);
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', cleanup);
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', cleanup);
    window.addEventListener('touchcancel', cleanup);
    window.addEventListener('blur', cleanup);
  }

  return cleanup;
}

export function ResizeHandle({
  onMouseDown,
  onTouchStart,
  onDoubleClick,
  onKeyDown,
  onDragStart,
  onDragEnd,
  isDragging = false,
  orientation = 'vertical',
  label = 'Resize pane',
  valueNow,
  valueMin,
  valueMax,
  className,
  children,
  showCollapseButton = false,
  isCollapsed = false,
  onToggleCollapse,
  collapseDirection = 'left',
  showGripDots = true,
  onDragX,
  onDragY,
}: ResizeHandleProps) {
  const isHorizontal = orientation === 'horizontal' || className?.includes('cursor-row-resize');
  const activeAxisCallback = isHorizontal ? (onDragY ?? onDragX) : onDragX;
  const [isInternalDragging, setIsInternalDragging] = useState(false);
  const activeDragCleanupRef = useRef<(() => void) | null>(null);
  const suppressNextClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  const activeDragging = isDragging || isInternalDragging;

  useEffect(() => {
    return () => {
      activeDragCleanupRef.current?.();
      activeDragCleanupRef.current = null;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
    };
  }, []);

  const beginDrag = useCallback(
    (startCoord: number, thresholdPx: number, suppressClickOnDrag: boolean) => {
      if (!activeAxisCallback) return;
      activeDragCleanupRef.current?.();
      const cancel = startAxisDrag(startCoord, activeAxisCallback, {
        axis: isHorizontal ? 'y' : 'x',
        thresholdPx,
        cursor: isHorizontal ? 'row-resize' : 'col-resize',
        onStart: () => {
          setIsInternalDragging(true);
          onDragStart?.();
        },
        onEnd: (didDrag) => {
          activeDragCleanupRef.current = null;
          setIsInternalDragging(false);
          if (didDrag) {
            onDragEnd?.();
            if (suppressClickOnDrag) {
              suppressNextClickRef.current = true;
              if (suppressTimerRef.current !== null) {
                window.clearTimeout(suppressTimerRef.current);
              }
              suppressTimerRef.current = window.setTimeout(() => {
                suppressNextClickRef.current = false;
                suppressTimerRef.current = null;
              }, 0);
            }
          }
        },
      });
      activeDragCleanupRef.current = cancel;
    },
    [activeAxisCallback, isHorizontal, onDragEnd, onDragStart],
  );

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if (activeAxisCallback) {
      e.preventDefault();
      beginDrag(isHorizontal ? e.clientY : e.clientX, 0, false);
    }
    onMouseDown?.(e);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (activeAxisCallback && e.touches.length > 0) {
      beginDrag(isHorizontal ? e.touches[0].clientY : e.touches[0].clientX, 0, false);
    }
    onTouchStart?.(e);
  };

  const handleRailClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target instanceof Element && e.target.closest('button')) return;
    if (isCollapsed && !activeAxisCallback) {
      onToggleCollapse?.();
    }
  };

  const handleRailDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target instanceof Element && e.target.closest('button')) return;
    onDoubleClick?.();
  };

  const handleRailKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof Element && e.target.closest('button')) return;
    onKeyDown?.(e);
  };

  const handleButtonMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    if (!isCollapsed && activeAxisCallback) {
      e.preventDefault();
      beginDrag(isHorizontal ? e.clientY : e.clientX, 4, true);
    }
  };

  const handleButtonTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (!isCollapsed && activeAxisCallback && e.touches.length > 0) {
      beginDrag(isHorizontal ? e.touches[0].clientY : e.touches[0].clientX, 4, true);
    }
  };

  const handleToggleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    onToggleCollapse?.();
  };

  const isPointingLeft =
    (collapseDirection === 'left' && !isCollapsed) ||
    (collapseDirection === 'right' && isCollapsed);

  const toggleTitle = isCollapsed ? 'Expand panel' : 'Collapse panel';

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={isHorizontal ? 'horizontal' : 'vertical'}
      aria-label={label}
      aria-valuenow={valueNow}
      aria-valuemin={valueMin}
      aria-valuemax={valueMax}
      onMouseDown={handleMouseDown}
      onTouchStart={handleTouchStart}
      onClick={handleRailClick}
      onDoubleClick={handleRailDoubleClick}
      onKeyDown={handleRailKeyDown}
      className={cn(
        'group relative shrink-0 outline-none select-none z-20 flex items-center justify-center transition-colors duration-0 touch-none',
        isHorizontal
          ? cn(
              'h-[8px] w-full flex-row bg-sidebar border-y border-border/70 cursor-row-resize before:absolute before:inset-x-0 before:-inset-y-2.5 [@media(pointer:fine)]:before:hidden',
              activeDragging && 'bg-muted/80 border-border',
            )
          : cn(
              'w-[10px] h-full flex-col bg-sidebar border-x border-border/70 before:absolute before:inset-y-0 before:-inset-x-2.5 [@media(pointer:fine)]:before:hidden',
              activeDragging && 'bg-muted/80 border-border',
              isCollapsed && !activeAxisCallback ? 'cursor-pointer' : 'cursor-col-resize',
            ),
        className,
      )}
    >
      {/* ── Flush Collapse / Expand Segment strictly inside 10px groove ─── */}
      {showCollapseButton && (
        <button
          type="button"
          onClick={handleToggleClick}
          onMouseDown={handleButtonMouseDown}
          onTouchStart={handleButtonTouchStart}
          aria-label={toggleTitle}
          title={toggleTitle}
          className={cn(
            'absolute top-1/2 -translate-y-1/2 left-0 right-0 z-30 flex items-center justify-center',
            'w-full h-10 rounded-none p-0 before:absolute before:-inset-x-2.5 before:-inset-y-1 [@media(pointer:fine)]:before:hidden',
            'bg-background/90 border-y border-border text-muted-foreground',
            'hover:bg-accent hover:text-foreground hover:border-border',
            'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
            'transition-colors duration-0 cursor-pointer',
            activeDragging && 'bg-accent text-foreground border-border',
          )}
        >
          {isPointingLeft ? (
            <ChevronLeft className="w-2 h-3 shrink-0 text-current" strokeWidth={2.25} />
          ) : (
            <ChevronRight className="w-2 h-3 shrink-0 text-current" strokeWidth={2.25} />
          )}
        </button>
      )}

      {/* ── 3 Clean Grip Dots strictly inside groove ────────────────────── */}
      {showGripDots && !showCollapseButton && (
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none select-none absolute flex items-center gap-[3px]',
            isHorizontal
              ? 'left-1/2 -translate-x-1/2 top-0 bottom-0 flex-row'
              : 'top-[58%] -translate-y-1/2 left-0 right-0 flex-col',
          )}
        >
          <span
            className={cn(
              'size-[3px] rounded-full transition-colors',
              activeDragging ? 'bg-muted-foreground/70' : 'bg-muted-foreground/40 group-hover:bg-muted-foreground/70',
            )}
          />
          <span
            className={cn(
              'size-[3px] rounded-full transition-colors',
              activeDragging ? 'bg-muted-foreground/70' : 'bg-muted-foreground/40 group-hover:bg-muted-foreground/70',
            )}
          />
          <span
            className={cn(
              'size-[3px] rounded-full transition-colors',
              activeDragging ? 'bg-muted-foreground/70' : 'bg-muted-foreground/40 group-hover:bg-muted-foreground/70',
            )}
          />
        </div>
      )}

      {/* ── Full-Viewport Drag Shield (above CodeMirror .cm-gutters z-200) ── */}
      {activeDragging && (
        <div
          aria-hidden="true"
          className={cn(
            'fixed inset-0 z-[9999] select-none',
            isHorizontal ? 'cursor-row-resize' : 'cursor-col-resize',
          )}
        />
      )}

      {children}
    </div>
  );
}

export default ResizeHandle;
