'use client';

import React, { useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Search, X } from 'lucide-react';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/utils';
import { formatClockTime } from '../../core/view-models/run.vm';
import type { ListLogsParams, RunLogItem } from '../../types/run.types';

const LEVEL_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'info', label: 'Info' },
  { value: 'warn', label: 'Warn' },
  { value: 'error', label: 'Error' },
] as const;

const VIRTUAL_LOG_THRESHOLD = 80;
const LOG_ROW_HEIGHT = 22;

interface LogsSectionProps {
  logs: RunLogItem[];
  isLoading: boolean;
  isLive?: boolean;
  logFilter?: ListLogsParams;
  onLogFilterChange?: (next: ListLogsParams) => void;
}

export function LogsSection({
  logs,
  isLoading,
  isLive = false,
  logFilter,
  onLogFilterChange,
}: LogsSectionProps) {
  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  const activeLevel = logFilter?.level ?? 'all';
  const searchVal = logFilter?.search ?? '';
  const logCount = logs.length;
  const isVirtualized = logCount >= VIRTUAL_LOG_THRESHOLD;

  const rowVirtualizer = useVirtualizer({
    count: isVirtualized ? logCount : 0,
    getScrollElement: () => scrollBoxRef.current,
    estimateSize: () => LOG_ROW_HEIGHT,
    overscan: 16,
    enabled: isVirtualized,
  });

  useEffect(() => {
    const el = scrollBoxRef.current;
    if (!isLive || !el || logCount === 0 || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [isLive, logCount]);

  const virtualItems = rowVirtualizer.getVirtualItems();

  const renderLogLine = (entry: RunLogItem) => {
    const lvl = entry.level?.toLowerCase() ?? 'info';
    const isErr = lvl === 'error' || lvl === 'fatal';
    const isWarn = lvl === 'warn' || lvl === 'warning';
    const clock = formatClockTime(entry.createdAt);
    return (
      <>
        {clock && (
          <span className="text-muted-foreground mr-2 tabular-nums">
            {clock}
          </span>
        )}
        <span
          className={cn(
            'uppercase mr-2',
            isErr
              ? 'text-destructive font-medium'
              : isWarn
                ? 'text-warning font-medium'
                : 'text-muted-foreground',
          )}
        >
          {entry.level}
        </span>
        <span className="text-foreground whitespace-pre-wrap">
          {entry.message}
        </span>
      </>
    );
  };

  return (
    <div className="space-y-2">
      <div
        role="tablist"
        aria-label="Console log level filter"
        className="inline-flex items-center rounded-md bg-muted p-0.5 text-11 font-sans select-none"
      >
        {LEVEL_OPTIONS.map((opt) => {
          const active = activeLevel === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() =>
                onLogFilterChange?.({
                  ...logFilter,
                  level: opt.value === 'all' ? undefined : opt.value,
                })
              }
              className={cn(
                'h-6 rounded-sm px-2.5 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                active
                  ? 'bg-background text-foreground font-medium'
                  : 'text-muted-foreground hover:text-foreground font-normal',
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {onLogFilterChange && (
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={searchVal}
            onChange={(e) =>
              onLogFilterChange({
                ...logFilter,
                search: e.target.value || undefined,
              })
            }
            placeholder="Filter logs..."
            aria-label="Filter console logs"
            className="h-7 w-full rounded-md border border-border bg-background pl-7 pr-6 font-sans text-12 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary focus:ring-1 focus:ring-ring transition-colors"
          />
          {searchVal && (
            <button
              type="button"
              onClick={() => onLogFilterChange({ ...logFilter, search: undefined })}
              aria-label="Clear log filter"
              className="absolute right-2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-full rounded-sm" />
          <Skeleton className="h-3.5 w-5/6 rounded-sm" />
          <Skeleton className="h-3.5 w-4/6 rounded-sm" />
        </div>
      ) : logCount === 0 ? (
        <p className="text-12 text-muted-foreground">No matching console logs.</p>
      ) : (
        <div
          ref={scrollBoxRef}
          data-virtualized={isVirtualized ? 'true' : 'false'}
          onScroll={(e) => {
            const el = e.currentTarget;
            stickToBottomRef.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 28;
          }}
          className="max-h-64 overflow-y-auto rounded-md border border-border/70 bg-muted/20 p-2.5 font-mono text-11 leading-relaxed select-text"
        >
          {!isVirtualized || virtualItems.length === 0 ? (
            <div className="space-y-1">
              {(isVirtualized ? logs.slice(0, 40) : logs).map((entry) => (
                <div key={entry.id} className="break-words">
                  {renderLogLine(entry)}
                </div>
              ))}
            </div>
          ) : (
            <div
              style={{
                height: `${Math.max(rowVirtualizer.getTotalSize(), logCount * LOG_ROW_HEIGHT)}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {virtualItems.map((vRow) => {
                const entry = logs[vRow.index];
                if (!entry) return null;
                return (
                  <div
                    key={entry.id}
                    data-index={vRow.index}
                    ref={rowVirtualizer.measureElement}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      transform: `translateY(${vRow.start}px)`,
                    }}
                    className="break-words py-0.5"
                  >
                    {renderLogLine(entry)}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
