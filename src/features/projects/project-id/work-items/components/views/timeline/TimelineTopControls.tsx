'use client';

import React, { memo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import type { TimelineZoom } from '@/features/projects/project-id/work-items/types/item.types';

export interface TimelineTopControlsProps {
  zoom: TimelineZoom;
  onZoomChange: (zoom: TimelineZoom) => void;
  onTodayClick: () => void;
  onPrevPeriod: () => void;
  onNextPeriod: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  visiblePeriodLabel: string;
}

const ZOOM_OPTIONS: Array<{ id: TimelineZoom; label: string }> = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'quarter', label: 'Quarter' },
];

export const TimelineTopControls = memo(function TimelineTopControls({
  zoom,
  onZoomChange,
  onTodayClick,
  onPrevPeriod,
  onNextPeriod,
  isFullscreen,
  onToggleFullscreen,
  visiblePeriodLabel,
}: TimelineTopControlsProps) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 sm:px-4 py-2 border-b border-border bg-background select-none shrink-0 overflow-x-auto no-scrollbar">
      {/* Left Context */}
      <div className="flex items-center gap-2.5 shrink-0">
        {visiblePeriodLabel && (
          <span className="font-mono text-xs font-medium text-foreground tabular-nums">
            {visiblePeriodLabel}
          </span>
        )}
      </div>

      {/* Right Zoom, Period Nav & Fullscreen */}
      <div className="flex items-center gap-2 shrink-0 ml-auto">

        <div className="inline-flex items-center gap-0.5 text-xs bg-muted p-0.5 rounded-md">
          {ZOOM_OPTIONS.map((option) => {
            const isActive = zoom === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onZoomChange(option.id)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  isActive
                    ? 'bg-background text-foreground font-medium'
                    : 'text-foreground/70 hover:text-foreground'
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="inline-flex items-center rounded-md border border-border overflow-hidden">
          <button
            type="button"
            onClick={onPrevPeriod}
            aria-label="Previous period"
            title="Previous period"
            className="h-7 w-7 inline-flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ChevronLeft className="size-3.5 shrink-0" />
          </button>
          <button
            type="button"
            onClick={onTodayClick}
            className="h-7 px-2.5 text-xs font-medium text-foreground hover:bg-muted border-x border-border transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Today
          </button>
          <button
            type="button"
            onClick={onNextPeriod}
            aria-label="Next period"
            title="Next period"
            className="h-7 w-7 inline-flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ChevronRight className="size-3.5 shrink-0" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleFullscreen}
          className="p-1.5 text-foreground hover:bg-muted rounded-md transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-ring"
          title={isFullscreen ? 'Exit full screen' : 'Full screen'}
          aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
        >
          {isFullscreen ? (
            <Minimize2 className="size-3.5 shrink-0" />
          ) : (
            <Maximize2 className="size-3.5 shrink-0" />
          )}
        </button>
      </div>
    </div>
  );
});
