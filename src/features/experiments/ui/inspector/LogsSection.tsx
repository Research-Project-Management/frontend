'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Maximize2, Minimize2, Search, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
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
  showFilter?: boolean;
  logFilter?: ListLogsParams;
  onLogFilterChange?: (next: ListLogsParams) => void;
  isAddingLog?: boolean;
  onAddingLogChange?: (open: boolean) => void;
  onAppendLogEntry?: (entry: { level: 'info' | 'warn' | 'error'; message: string }) => Promise<unknown>;
  isAppendingLog?: boolean;
}

export function LogsSection({
  logs,
  isLoading,
  isLive = false,
  showFilter = false,
  logFilter,
  onLogFilterChange,
  isAddingLog = false,
  onAddingLogChange,
  onAppendLogEntry,
  isAppendingLog = false,
}: LogsSectionProps) {
  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const [isTall, setIsTall] = useState(false);
  const [newLevel, setNewLevel] = useState<'info' | 'warn' | 'error'>('info');
  const [newMessage, setNewMessage] = useState('');

  const [logErr, setLogErr] = useState<string | null>(null);

  const submitManualLog = async () => {
    const clean = newMessage.trim();
    if (!clean || !onAppendLogEntry) return;
    setLogErr(null);
    try {
      await onAppendLogEntry({ level: newLevel, message: clean });
      setNewMessage('');
      onAddingLogChange?.(false);
    } catch (err) {
      setLogErr(err instanceof Error ? err.message : 'Failed to append log');
    }
  };

  const activeLevel = logFilter?.level ?? 'all';
  const searchVal = logFilter?.search ?? '';
  const hasActiveFilter = Boolean(logFilter?.level || logFilter?.search);
  const shouldShowFilterBar = Boolean(onLogFilterChange && (showFilter || hasActiveFilter));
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
      {isAddingLog && onAppendLogEntry && (
        <div className="pb-1">
          <div className="grid grid-cols-[76px_minmax(0,1fr)] gap-1.5">
            <Select
              value={newLevel}
              onValueChange={(v) => {
                if (v === 'info' || v === 'warn' || v === 'error') {
                  setNewLevel(v);
                }
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label="Console log level"
                className="h-7 text-11 bg-background border-border rounded-md"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent
                position="popper"
                className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
              >
                <SelectItem value="info" className="text-11 rounded-md py-1 px-2">
                  Info
                </SelectItem>
                <SelectItem value="warn" className="text-11 rounded-md py-1 px-2">
                  Warn
                </SelectItem>
                <SelectItem value="error" className="text-11 rounded-md py-1 px-2">
                  Error
                </SelectItem>
              </SelectContent>
            </Select>
            <Input
              type="text"
              autoFocus
              disabled={isAppendingLog}
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void submitManualLog();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  onAddingLogChange?.(false);
                }
              }}
              placeholder="Add console log... (Enter)"
              aria-label="Manual console log message"
              className="h-7 text-12 font-mono bg-background border-border rounded-md"
            />
          </div>
        </div>
      )}

      {shouldShowFilterBar && onLogFilterChange && (
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0 flex items-center">
            <Search
              className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground"
              strokeWidth={1.5}
            />
            <Input
              type="text"
              autoFocus={showFilter && !hasActiveFilter}
              value={searchVal}
              onChange={(e) =>
                onLogFilterChange({
                  ...logFilter,
                  search: e.target.value || undefined,
                })
              }
              placeholder="Filter logs..."
              aria-label="Filter console logs"
              className="h-7 w-full pl-7 pr-6 font-sans text-12 bg-background border-border rounded-md"
            />
            {searchVal && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onLogFilterChange({ ...logFilter, search: undefined })}
                aria-label="Clear log filter"
                className="absolute right-1 size-5 text-muted-foreground hover:text-foreground cursor-pointer before:absolute before:-inset-2 md:before:hidden"
              >
                <X className="size-3.5" strokeWidth={1.5} />
              </Button>
            )}
          </div>

            <Select
              value={activeLevel}
              onValueChange={(val) =>
                onLogFilterChange({
                  ...logFilter,
                  level: val === 'all' ? undefined : val,
                })
              }
            >
            <SelectTrigger
              size="sm"
              aria-label="Console log level filter"
              className="w-[72px] shrink-0 data-[size=sm]:h-7 h-7 text-11 bg-background border-border rounded-md cursor-pointer"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              position="popper"
              className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
            >
              {LEVEL_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-11 rounded-md py-1 px-2">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {logCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-pressed={isTall}
              aria-label={isTall ? 'Compact console logs' : 'Expand console logs'}
              title={isTall ? 'Compact height' : 'Expand height'}
              onClick={() => setIsTall((v) => !v)}
              className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {isTall ? (
                <Minimize2 className="size-3.5 shrink-0" strokeWidth={1.5} />
              ) : (
                <Maximize2 className="size-3.5 shrink-0" strokeWidth={1.5} />
              )}
            </Button>
          )}
        </div>
      )}

      {logErr && (
        <p role="alert" className="text-11 text-destructive">
          {logErr}
        </p>
      )}

      {isLoading ? (
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-full rounded-sm" />
          <Skeleton className="h-3.5 w-5/6 rounded-sm" />
          <Skeleton className="h-3.5 w-4/6 rounded-sm" />
        </div>
      ) : logCount === 0 ? (
        <p className="text-12 text-muted-foreground">
          {hasActiveFilter ? 'No matching console logs.' : 'No console logs recorded.'}
        </p>
      ) : (
        <div
          ref={scrollBoxRef}
          data-virtualized={isVirtualized ? 'true' : 'false'}
          onScroll={(e) => {
            const el = e.currentTarget;
            stickToBottomRef.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 28;
          }}
          className={cn(
            'overflow-y-auto rounded-md border border-border/70 bg-muted/20 p-2.5 font-mono text-11 leading-relaxed select-text',
            isTall ? 'max-h-[60vh]' : 'max-h-96',
          )}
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
