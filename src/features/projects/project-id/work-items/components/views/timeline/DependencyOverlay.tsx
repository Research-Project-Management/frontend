'use client';

import React, { memo } from 'react';
import type { DependencyLine } from '@/features/projects/project-id/work-items/types/item.types';

export interface ActiveConnectionDrag {
  sourceItemId: string;
  sourceType: 'blocks' | 'blocked_by';
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  hoveredItemId: string | null;
}

export interface DependencyOverlayProps {
  lines: DependencyLine[];
  activeDrag: ActiveConnectionDrag | null;
  totalWidth: number;
  totalHeight: number;
}

export const DependencyOverlay = memo(function DependencyOverlay({
  lines,
  activeDrag,
  totalWidth,
  totalHeight,
}: DependencyOverlayProps) {
  if (lines.length === 0 && !activeDrag) return null;
  const ELBOW_OFFSET = 10;

  return (
    <>
      {lines.length > 0 && (
        <svg
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-[5]"
          width={totalWidth}
          height={totalHeight}
        >
          <defs>
            <marker
              id="dep-arrow-normal"
              markerWidth="5"
              markerHeight="5"
              refX="4.5"
              refY="2.5"
              orient="auto"
            >
              <path d="M0,0 L0,5 L5,2.5 z" fill="var(--muted-foreground)" />
            </marker>
            <marker
              id="dep-arrow-violated"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L0,6 L6,3 z" fill="var(--destructive)" />
            </marker>
            <marker
              id="dep-arrow-critical"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L0,6 L6,3 z" fill="var(--destructive)" />
            </marker>
          </defs>

          {lines.map((line, idx) => {
            const { fromX, fromY, toX, toY, violated, isCritical } = line;
            const stroke =
              violated || isCritical
                ? 'var(--destructive)'
                : 'var(--muted-foreground)';
            const markerId = violated
              ? 'dep-arrow-violated'
              : isCritical
                ? 'dep-arrow-critical'
                : 'dep-arrow-normal';

            let d: string;
            const midX1 = fromX + ELBOW_OFFSET;
            const midX2 = toX - ELBOW_OFFSET;

            if (Math.abs(fromY - toY) < 2 && toX >= fromX + 6) {
              d = `M ${fromX} ${fromY} L ${toX} ${toY}`;
            } else if (midX1 <= midX2) {
              d = `M ${fromX} ${fromY} H ${midX1} V ${toY} H ${toX}`;
            } else {
              const midY = (fromY + toY) / 2;
              d = `M ${fromX} ${fromY} H ${midX1} V ${midY} H ${midX2} V ${toY} H ${toX}`;
            }

            return (
              <path
                key={`dep-${line.fromItemId}-${line.toItemId}-${idx}`}
                d={d}
                stroke={stroke}
                strokeWidth={violated ? 1.75 : isCritical ? 2 : 1.25}
                fill="none"
                strokeDasharray={violated ? '4,3' : undefined}
                markerEnd={`url(#${markerId})`}
                opacity={violated || isCritical ? 0.95 : 0.55}
              />
            );
          })}
        </svg>
      )}

      {activeDrag && (
        <svg
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none z-25"
          width={totalWidth}
          height={totalHeight}
        >
          <defs>
            <marker
              id="dep-live-arrow"
              markerWidth="7"
              markerHeight="7"
              refX="5.5"
              refY="3.5"
              orient="auto"
            >
              <path d="M0,1 L7,3.5 L0,6 z" fill="var(--primary)" />
            </marker>
          </defs>
          <circle
            cx={activeDrag.startX}
            cy={activeDrag.startY}
            r="3.5"
            fill="var(--primary)"
          />
          <path
            d={`M ${activeDrag.startX} ${activeDrag.startY} C ${
              activeDrag.startX + (activeDrag.currentX - activeDrag.startX) / 2
            } ${activeDrag.startY}, ${
              activeDrag.startX + (activeDrag.currentX - activeDrag.startX) / 2
            } ${activeDrag.currentY}, ${activeDrag.currentX} ${activeDrag.currentY}`}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="1.75"
            strokeDasharray="4 3"
            markerEnd="url(#dep-live-arrow)"
          />
          <circle
            cx={activeDrag.currentX}
            cy={activeDrag.currentY}
            r="4.5"
            fill={activeDrag.hoveredItemId ? 'var(--primary)' : 'none'}
            stroke="var(--primary)"
            strokeWidth="1.75"
          />
        </svg>
      )}
    </>
  );
});
