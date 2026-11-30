'use client';

import React, { memo } from 'react';
import {
  CalendarCheck,
  GitBranch,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import type { TimelineZoom } from '@/features/projects/project-id/work-items/types/item.types';

export interface TimelineTopControlsProps {
  zoom: TimelineZoom;
  onZoomChange: (zoom: TimelineZoom) => void;
  onTodayClick: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  visiblePeriodLabel: string;
  scheduledCount: number;
  totalCount: number;
  showScheduledOnly: boolean;
  onToggleScheduledOnly: () => void;
  showCriticalPath: boolean;
  onToggleCriticalPath: () => void;
  criticalCount: number;
  violatedCount: number;
  hasCycle: boolean;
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
  isFullscreen,
  onToggleFullscreen,
  visiblePeriodLabel,
  scheduledCount,
  totalCount,
  showScheduledOnly,
  onToggleScheduledOnly,
  showCriticalPath,
  onToggleCriticalPath,
  criticalCount,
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
        <span className="font-mono text-11 text-muted-foreground tabular-nums">
          {scheduledCount}/{totalCount}
        </span>
      </div>

      {/* Right Filters, Zoom, Today & Fullscreen */}
      <div className="flex items-center gap-2 shrink-0 ml-auto">
        <Button
          type="button"
          variant={showScheduledOnly ? 'secondary' : 'outline'}
          size="sm"
          onClick={onToggleScheduledOnly}
          className="h-7 px-2.5 gap-1.5 text-xs font-medium"
        >
          <CalendarCheck className="size-3.5 shrink-0" />
          <span>Scheduled</span>
        </Button>

        <Button
          type="button"
          variant={showCriticalPath ? 'secondary' : 'outline'}
          size="sm"
          onClick={onToggleCriticalPath}
          className="h-7 px-2.5 gap-1.5 text-xs font-medium"
        >
          <GitBranch className="size-3.5 shrink-0" />
          <span>Critical path</span>
          {criticalCount > 0 && (
            <span className="font-mono text-10 text-muted-foreground tabular-nums">
              {criticalCount}
            </span>
          )}
        </Button>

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

        <button
          type="button"
          onClick={onTodayClick}
          className="px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted border border-border rounded-md transition-colors cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          Today
        </button>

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
