'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, StickyNote } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type {
  ReaderAnnotation,
  AnnotationRect,
  ActiveHighlightTooltipState,
} from '@/features/library/subsystems/reader/types/reader.types';
import type { ReaderAnnotationTool } from '@/features/library/subsystems/reader/core/reader.store';
import { DEFAULT_ANNOTATION_COLOR } from '@/features/library/subsystems/reader/core/reader.view-model';
import { cropCanvasSelectionToDataUrl } from '@/features/library/subsystems/reader/core/reader.view-model';
import {
  normalizePageRotation,
  rotatePointFromCanonical,
  rotateRectFromCanonical,
  rotateRectToCanonical,
  splitVerticalOverlaps,
} from '@/features/library/subsystems/reader/core/reader.view-model';

export type { ActiveHighlightTooltipState };

interface PageAnnotationOverlayProps {
  annotations: ReaderAnnotation[];
  rotation?: number;
  pulsingAnnotationId: string | null;
  activeAnnotationId?: string | null;
  activeTool?: ReaderAnnotationTool;
  isEraser?: boolean;
  onSelectAnnotation: (ann: ReaderAnnotation, el: HTMLElement) => void;
  onDeleteAnnotation?: (ann: ReaderAnnotation) => Promise<unknown> | void;
  onUpdateAnnotation?: (
    annotationId: string,
    expectedVersion: number | undefined,
    dto: {
      color?: string;
      comment?: string;
      tags?: string[];
      rects?: AnnotationRect[];
    },
  ) => Promise<unknown>;
}

type ResizeHandleCorner = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export const PageAnnotationOverlay = React.memo(function PageAnnotationOverlay({
  annotations,
  rotation = 0,
  pulsingAnnotationId,
  activeAnnotationId,
  activeTool,
  isEraser: isEraserProp,
  onSelectAnnotation,
  onDeleteAnnotation,
  onUpdateAnnotation,
}: PageAnnotationOverlayProps) {
  const normRot = normalizePageRotation(rotation);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const mouseDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const deletingAnnotationIdsRef = useRef<Set<string>>(new Set());
  const [draggingRectState, setDraggingRectState] = useState<{
    annotationId: string;
    rectIdx: number;
    rect: AnnotationRect;
  } | null>(null);
  const [hoveredCommentAnn, setHoveredCommentAnn] = useState<{
    comment: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const activeIds = new Set((annotations || []).map((a) => a.id));
    for (const id of deletingAnnotationIdsRef.current) {
      if (!activeIds.has(id)) {
        deletingAnnotationIdsRef.current.delete(id);
      }
    }
  }, [annotations]);

  if (!annotations || annotations.length === 0) return null;

  const isEraser = isEraserProp ?? activeTool === 'eraser';
  const triggerEraserDelete = (ann: ReaderAnnotation) => {
    if (!onDeleteAnnotation) return;
    if (deletingAnnotationIdsRef.current.has(ann.id)) return;
    deletingAnnotationIdsRef.current.add(ann.id);
    const maybePromise = onDeleteAnnotation(ann);
    if (maybePromise && typeof maybePromise.catch === 'function') {
      maybePromise
        .catch(() => undefined)
        .finally(() => {
          deletingAnnotationIdsRef.current.delete(ann.id);
        });
    }
  };
  const recordMouseDown = (e: { clientX: number; clientY: number }) => {
    mouseDownPosRef.current = { x: e.clientX, y: e.clientY };
  };
  const handleAnnotationInteraction = (
    e: React.MouseEvent<HTMLElement>,
    ann: ReaderAnnotation,
  ) => {
    if (!isEraser) {
      const startPos = mouseDownPosRef.current;
      mouseDownPosRef.current = null;
      if (startPos && Math.hypot(e.clientX - startPos.x, e.clientY - startPos.y) > 4) {
        return;
      }
      const sel = typeof window !== 'undefined' ? window.getSelection() : null;
      if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
        return;
      }
    }
    e.stopPropagation();
    if (isEraser && onDeleteAnnotation) {
      triggerEraserDelete(ann);
      return;
    }
    onSelectAnnotation(ann, e.currentTarget);
  };

  const startRectDrag = (
    e: React.PointerEvent<HTMLElement>,
    ann: ReaderAnnotation,
    rectIdx: number,
    initialRect: AnnotationRect,
    mode: ResizeHandleCorner,
  ) => {
    if (isEraser || !onUpdateAnnotation) return;
    const container = overlayRef.current;
    if (!container) return;
    const bounds = container.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    recordMouseDown(e);
    e.stopPropagation();
    e.preventDefault();

    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const origX1 = initialRect.x1;
    const origY1 = initialRect.y1;
    const origW = Math.max(0.02, initialRect.width ?? (initialRect.x2 ?? initialRect.x1) - initialRect.x1);
    const origH = Math.max(0.02, initialRect.height ?? (initialRect.y2 ?? initialRect.y1) - initialRect.y1);
    let latestRect: AnnotationRect = { ...initialRect };
    let moved = false;

    const handleWindowPointerMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startMouseX) / bounds.width;
      const dy = (moveEvt.clientY - startMouseY) / bounds.height;
      if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) {
        moved = true;
      }

      let nextX1 = origX1;
      let nextY1 = origY1;
      let nextW = origW;
      let nextH = origH;

      if (mode === 'move') {
        nextX1 = Math.min(1 - origW, Math.max(0, origX1 + dx));
        nextY1 = Math.min(1 - origH, Math.max(0, origY1 + dy));
      } else {
        if (mode === 'nw' || mode === 'sw') {
          const maxLeft = origX1 + origW - 0.02;
          nextX1 = Math.min(maxLeft, Math.max(0, origX1 + dx));
          nextW = origX1 + origW - nextX1;
        } else {
          nextW = Math.min(1 - origX1, Math.max(0.02, origW + dx));
        }

        if (mode === 'nw' || mode === 'ne') {
          const maxTop = origY1 + origH - 0.02;
          nextY1 = Math.min(maxTop, Math.max(0, origY1 + dy));
          nextH = origY1 + origH - nextY1;
        } else {
          nextH = Math.min(1 - origY1, Math.max(0.02, origH + dy));
        }
      }

      latestRect = {
        ...initialRect,
        x1: Number(nextX1.toFixed(4)),
        y1: Number(nextY1.toFixed(4)),
        x2: Number((nextX1 + nextW).toFixed(4)),
        y2: Number((nextY1 + nextH).toFixed(4)),
        width: Number(nextW.toFixed(4)),
        height: Number(nextH.toFixed(4)),
      };
      setDraggingRectState({
        annotationId: ann.id,
        rectIdx,
        rect: latestRect,
      });
    };

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
      if (dragCleanupRef.current === cleanupListeners) {
        dragCleanupRef.current = null;
      }
    };

    const handleWindowPointerUp = () => {
      cleanupListeners();
      setDraggingRectState(null);
      if (!moved) return;

      // Recrop imageDataUrl if a page canvas exists inside parent container
      const pageContainer = container.parentElement;
      const canvas = pageContainer?.querySelector<HTMLCanvasElement>('canvas') ?? null;
      const croppedDataUrl = cropCanvasSelectionToDataUrl(canvas, latestRect);
      if (croppedDataUrl) {
        latestRect = {
          ...latestRect,
          imageDataUrl: croppedDataUrl,
        };
      }

      const canonicalRect = rotateRectToCanonical(latestRect, normRot);
      const existingRects: AnnotationRect[] = Array.isArray(ann.rects) ? ann.rects : [];
      const nextRects = existingRects.map((item, idx) =>
        idx === rectIdx ? canonicalRect : item,
      );
      void onUpdateAnnotation(ann.id, ann.version, { rects: nextRects });
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanupListeners;
    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerUp);
  };

  return (
    <div ref={overlayRef} className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
      {annotations.map((ann: ReaderAnnotation) => {
        const rects: AnnotationRect[] = Array.isArray(ann.rects) ? ann.rects : [];
        const colorHex = ann.color || DEFAULT_ANNOTATION_COLOR;
        const isUnderline = ann.type === 'underline';
        const isStrike = ann.type === 'strike' || ann.type === 'strikethrough';
        const isRect = ann.type === 'rect' || ann.type === 'image' || ann.type === 'area';
        const isText = ann.type === 'text';
        const isNote = ann.type === 'note';
        const isInk = ann.type === 'ink';
        const isPulsing = pulsingAnnotationId === ann.id;

        // 0. Freehand Ink Annotation (SVG paths)
        if (isInk && rects.length > 0) {
          return rects.map((rawRect, rIdx) => {
            const rawSpanX = (rawRect.x2 ?? rawRect.x1) - rawRect.x1;
            const rawSpanY = (rawRect.y2 ?? rawRect.y1) - rawRect.y1;
            const canonW = Math.max(0.01, rawRect.width ?? rawSpanX);
            const canonH = Math.max(0.01, rawRect.height ?? rawSpanY);
            const nx1 = rawSpanX < canonW
              ? Math.min(1 - canonW, Math.max(0, rawRect.x1 + rawSpanX / 2 - canonW / 2))
              : rawRect.x1;
            const ny1 = rawSpanY < canonH
              ? Math.min(1 - canonH, Math.max(0, rawRect.y1 + rawSpanY / 2 - canonH / 2))
              : rawRect.y1;
            const canonicalBox: AnnotationRect = {
              ...rawRect,
              x1: nx1,
              y1: ny1,
              x2: nx1 + canonW,
              y2: ny1 + canonH,
              width: canonW,
              height: canonH,
            };
            const r = rotateRectFromCanonical(canonicalBox, normRot);
            const paths = Array.isArray(r.paths) ? r.paths : [];
            const w = Math.max(0.01, r.width ?? (r.x2 ?? r.x1) - r.x1);
            const h = Math.max(0.01, r.height ?? (r.y2 ?? r.y1) - r.y1);
            return (
              <div
                key={`${ann.id}-${rIdx}`} id={rIdx === 0 ? `annotation-${ann.id}` : undefined} data-annotation-id={ann.id}
                className={cn(
                  'absolute pointer-events-auto z-20',
                  isEraser ? 'cursor-crosshair hover:opacity-50' : 'cursor-pointer',
                  isPulsing && 'ring-2 ring-primary ring-offset-1',
                )}
                style={{ left: `${r.x1 * 100}%`, top: `${r.y1 * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }}
                onClick={(e) => handleAnnotationInteraction(e, ann)}
                onMouseEnter={(e) => { if (isEraser && e.buttons === 1) triggerEraserDelete(ann); }}
              >
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
                  <g transform={normRot !== 0 ? `rotate(${normRot} 50 50)` : undefined}>
                    {paths.length > 0 ? (
                      paths.map((d, pIdx) => {
                        const isFilledOutline = d.trim().endsWith('Z');
                        return isFilledOutline ? (
                          <path key={pIdx} d={d} fill={colorHex} stroke="none" />
                        ) : (
                          <path key={pIdx} d={d} fill="none" stroke={colorHex} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                        );
                      })
                    ) : (
                      <line x1="0" y1="0" x2="100" y2="100" stroke={colorHex} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
                    )}
                  </g>
                </svg>
              </div>
            );
          });
        }

        // 1. Sticky Note Pin
        if (isNote && rects.length > 0) {
          const r = rects[0];
          const pt = rotatePointFromCanonical({ x: r.x1, y: r.y1 }, normRot);
          return (
            <div
              key={ann.id} id={`annotation-${ann.id}`} data-annotation-id={ann.id}
              className={cn(
                'absolute pointer-events-auto z-20 group transition-colors focus-visible:outline-none',
                isEraser ? 'cursor-crosshair hover:opacity-50' : 'cursor-pointer',
                isPulsing && 'ring-2 ring-primary ring-offset-2',
              )}
              style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%`, transform: 'translate(-50%, -50%)' }}
              onClick={(e) => handleAnnotationInteraction(e, ann)}
              onMouseEnter={(e) => { if (isEraser && e.buttons === 1) triggerEraserDelete(ann); }}
            >
              <div className="size-5 rounded flex items-center justify-center border border-black/15" style={{ backgroundColor: colorHex }}>
                <StickyNote className="size-3 text-white fill-white/20" strokeWidth={2} />
              </div>
            </div>
          );
        }

        // 2. Floating Text Annotation
        if (isText && rects.length > 0) {
          const r = rects[0];
          const pt = rotatePointFromCanonical({ x: r.x1, y: r.y1 }, normRot);
          return (
            <div
              key={ann.id} id={`annotation-${ann.id}`} data-annotation-id={ann.id}
              className={cn(
                'absolute pointer-events-auto text-11 font-sans font-medium px-2 py-1 rounded bg-background/95 border backdrop-blur-xs flex items-start gap-1.5 z-20 max-w-[260px]',
                isEraser ? 'cursor-crosshair hover:opacity-50' : 'cursor-pointer',
                isPulsing && 'ring-2 ring-primary ring-offset-1',
              )}
              style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%`, borderColor: colorHex, color: colorHex }}
              onClick={(e) => handleAnnotationInteraction(e, ann)}
              onMouseEnter={(e) => { if (isEraser && e.buttons === 1) triggerEraserDelete(ann); }}
            >
              <span className="size-1.5 rounded-full shrink-0 mt-1.5" style={{ backgroundColor: colorHex }} />
              <span className="break-words whitespace-pre-wrap line-clamp-4 text-foreground font-normal leading-snug">
                {ann.quoteText || ann.text || ann.comment || 'Text'}
              </span>
            </div>
          );
        }

        // 3. Highlight / Underline / Strike / Rect (Area) Overlays
        if (rects.length > 0) {
          const isHighlight = !isRect && !isUnderline && !isStrike;
          const displayRectsRaw = rects.map((rawRect, rIdx) =>
            draggingRectState &&
            draggingRectState.annotationId === ann.id &&
            draggingRectState.rectIdx === rIdx
              ? { ...draggingRectState.rect }
              : rotateRectFromCanonical(rawRect, normRot),
          );

          const displayRects = isHighlight
            ? splitVerticalOverlaps(displayRectsRaw)
            : displayRectsRaw;

          if (isHighlight) {
            return (
              <div key={ann.id} id={`annotation-${ann.id}`} data-annotation-id={ann.id} className={cn('absolute inset-0 pointer-events-none', isPulsing && 'z-30')}>
                <div
                  className="absolute inset-0 pointer-events-none transition-opacity duration-200"
                  style={{ mixBlendMode: 'multiply', opacity: isPulsing ? 0.58 : 0.35 }}
                >
                  {displayRects.map((r, rIdx) => (
                    <div
                      key={`bg-${ann.id}-${rIdx}`} className="absolute rounded-[1px]"
                      style={{
                        left: `${r.x1 * 100}%`, top: `${r.y1 * 100}%`,
                        width: `${(r.width ?? (r.x2 ?? r.x1) - r.x1) * 100}%`,
                        height: `${(r.height ?? (r.y2 ?? r.y1) - r.y1) * 100}%`,
                        backgroundColor: colorHex,
                      }}
                    />
                  ))}
                </div>

                {displayRects.map((r, rIdx) => {
                  const isActive = activeAnnotationId === ann.id;
                  return (
                    <div
                      key={`hit-${ann.id}-${rIdx}`}
                      className={cn(
                        'absolute pointer-events-auto group/rect',
                        isEraser ? 'cursor-crosshair hover:bg-destructive/20' : 'cursor-pointer',
                        isActive && 'outline-1 outline-dashed outline-primary/80 z-20',
                      )}
                      style={{
                        left: `${r.x1 * 100}%`, top: `${r.y1 * 100}%`,
                        width: `${(r.width ?? (r.x2 ?? r.x1) - r.x1) * 100}%`,
                        height: `${(r.height ?? (r.y2 ?? r.y1) - r.y1) * 100}%`,
                      }}
                      onMouseDown={recordMouseDown}
                      onClick={(e) => handleAnnotationInteraction(e, ann)}
                      onMouseEnter={(e) => {
                        if (isEraser && e.buttons === 1) { triggerEraserDelete(ann); return; }
                        if (ann.comment?.trim()) {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const containerRect = overlayRef.current?.getBoundingClientRect();
                          if (containerRect) {
                            setHoveredCommentAnn({
                              comment: ann.comment.trim(),
                              x: rect.left - containerRect.left + rect.width / 2,
                              y: rect.top - containerRect.top - 6,
                            });
                          }
                        }
                      }}
                      onMouseLeave={() => setHoveredCommentAnn(null)}
                    >
                      {ann.comment?.trim() && rIdx === 0 && (
                        <span className="absolute -top-1.5 -right-1.5 size-3.5 rounded-full bg-primary text-primary-foreground flex items-center justify-center ring-1 ring-background pointer-events-none z-30 opacity-90 group-hover/rect:opacity-100">
                          <MessageSquare className="size-2 text-primary-foreground fill-current" />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          }

          return displayRects.map((r, rIdx) => {
            const passiveUnderline = isUnderline && !isEraser;
            const handleHoverEnter = (e: React.MouseEvent<HTMLElement>) => {
              if (isEraser && e.buttons === 1) { triggerEraserDelete(ann); return; }
              if (ann.comment?.trim()) {
                const rect = e.currentTarget.getBoundingClientRect();
                const containerRect = overlayRef.current?.getBoundingClientRect();
                if (containerRect) {
                  setHoveredCommentAnn({
                    comment: ann.comment.trim(),
                    x: rect.left - containerRect.left + rect.width / 2,
                    y: rect.top - containerRect.top - 6,
                  });
                }
              }
            };

            return (
              <div
                key={`${ann.id}-${rIdx}`} id={rIdx === 0 ? `annotation-${ann.id}` : undefined} data-annotation-id={ann.id}
                className={cn(
                  'absolute group/rect',
                  passiveUnderline
                    ? 'pointer-events-none'
                    : cn(
                        'pointer-events-auto',
                        isEraser ? 'cursor-crosshair hover:opacity-40' : isRect && onUpdateAnnotation ? 'cursor-move' : 'cursor-pointer',
                      ),
                  isRect && 'border-2 rounded-sm touch-none',
                  isUnderline && 'border-b-2 rounded-none',
                  isStrike && "rounded-none after:content-[''] after:absolute after:left-0 after:right-0 after:top-1/2 after:-translate-y-1/2 after:border-t-2 after:border-current",
                  isPulsing && (isRect ? 'ring-1 ring-primary/60 z-30' : 'z-30'),
                )}
                style={{
                  left: `${r.x1 * 100}%`, top: `${r.y1 * 100}%`,
                  width: `${(r.width ?? (r.x2 ?? r.x1) - r.x1) * 100}%`,
                  height: `${(r.height ?? (r.y2 ?? r.y1) - r.y1) * 100}%`,
                  borderColor: isRect || isUnderline ? colorHex : undefined,
                  color: isStrike ? colorHex : undefined,
                  backgroundColor: isUnderline || isStrike ? (isPulsing ? `${colorHex}18` : 'transparent') : isRect ? `${colorHex}25` : colorHex,
                  opacity: isRect ? 0.95 : 1,
                }}
                onPointerDown={passiveUnderline ? undefined : (e) => {
                  if (isRect && !isEraser && onUpdateAnnotation) startRectDrag(e, ann, rIdx, r, 'move');
                  else recordMouseDown(e);
                }}
                onClick={passiveUnderline ? undefined : (e) => handleAnnotationInteraction(e, ann)}
                onMouseEnter={passiveUnderline ? undefined : handleHoverEnter}
                onMouseLeave={passiveUnderline ? undefined : () => setHoveredCommentAnn(null)}
              >
                {passiveUnderline && (
                  <span
                    className="absolute left-0 right-0 -bottom-[2px] h-[6px] pointer-events-auto cursor-pointer"
                    onPointerDown={recordMouseDown}
                    onClick={(e) => handleAnnotationInteraction(e, ann)}
                    onMouseEnter={handleHoverEnter}
                    onMouseLeave={() => setHoveredCommentAnn(null)}
                  />
                )}
              {ann.comment?.trim() && rIdx === 0 && !isRect && (
                <span className="absolute -top-1.5 -right-1.5 size-3.5 rounded-full bg-primary text-primary-foreground flex items-center justify-center ring-1 ring-background pointer-events-none z-30 opacity-90 group-hover/rect:opacity-100">
                  <MessageSquare className="size-2 text-primary-foreground fill-current" />
                </span>
              )}
              {isRect && (
                <>
                  <span className="absolute -top-3.5 left-0 px-1 py-0.5 text-9 font-mono rounded text-white font-semibold pointer-events-none" style={{ backgroundColor: colorHex }}>
                    Area
                  </span>
                  {!isEraser && onUpdateAnnotation && (
                    <>
                      <span role="presentation" onPointerDown={(e) => startRectDrag(e, ann, rIdx, r, 'nw')} className="absolute -top-1 -left-1 size-2.5 rounded-full bg-background border border-foreground opacity-0 group-hover/rect:opacity-100 [@media(hover:none)]:opacity-100 cursor-nwse-resize touch-none before:absolute before:-inset-2 md:before:hidden z-30" />
                      <span role="presentation" onPointerDown={(e) => startRectDrag(e, ann, rIdx, r, 'ne')} className="absolute -top-1 -right-1 size-2.5 rounded-full bg-background border border-foreground opacity-0 group-hover/rect:opacity-100 [@media(hover:none)]:opacity-100 cursor-nesw-resize touch-none before:absolute before:-inset-2 md:before:hidden z-30" />
                      <span role="presentation" onPointerDown={(e) => startRectDrag(e, ann, rIdx, r, 'sw')} className="absolute -bottom-1 -left-1 size-2.5 rounded-full bg-background border border-foreground opacity-0 group-hover/rect:opacity-100 [@media(hover:none)]:opacity-100 cursor-nesw-resize touch-none before:absolute before:-inset-2 md:before:hidden z-30" />
                      <span role="presentation" onPointerDown={(e) => startRectDrag(e, ann, rIdx, r, 'se')} className="absolute -bottom-1 -right-1 size-2.5 rounded-full bg-background border border-foreground opacity-0 group-hover/rect:opacity-100 [@media(hover:none)]:opacity-100 cursor-nwse-resize touch-none before:absolute before:-inset-2 md:before:hidden z-30" />
                    </>
                  )}
                </>
              )}
            </div>
            );
          });
        }

        return null;
      })}

      {hoveredCommentAnn && (
        <div
          className="absolute z-50 -translate-x-1/2 -translate-y-full pointer-events-none max-w-xs bg-popover/95 text-popover-foreground text-11 px-2.5 py-1.5 rounded-md shadow-raised-200 border border-border backdrop-blur-xs flex items-start gap-1.5 animate-in fade-in zoom-in-95 duration-75"
          style={{ left: `${hoveredCommentAnn.x}px`, top: `${hoveredCommentAnn.y}px` }}
        >
          <MessageSquare className="size-3 text-primary shrink-0 mt-0.5" />
          <span className="line-clamp-4 select-none font-sans leading-snug font-normal">{hoveredCommentAnn.comment}</span>
        </div>
      )}
    </div>
  );
});

