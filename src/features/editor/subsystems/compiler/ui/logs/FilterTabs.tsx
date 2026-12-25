'use client';

import React from 'react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';

export type TabType = 'all' | 'errors' | 'warnings' | 'info';

export interface CompilerLogsFilterTabsProps {
  activeTab: TabType;
  onSelectTab: (tab: TabType) => void;
  totalLogsCount: number;
  errorsCount: number;
  warningsCount: number;
  badBoxesCount: number;
  suppressedCount?: number;
  filterSuppressed?: boolean;
  onToggleFilterSuppressed?: () => void;
}

export function CompilerLogsFilterTabs({
  activeTab,
  onSelectTab,
  totalLogsCount,
  errorsCount,
  warningsCount,
  badBoxesCount,
  suppressedCount = 0,
  filterSuppressed = true,
  onToggleFilterSuppressed,
}: CompilerLogsFilterTabsProps) {
  const tabs: Array<{
    id: TabType;
    label: string;
    count: number;
    badgeTone?: 'destructive' | 'warning';
  }> = [
    { id: 'all', label: 'All logs', count: totalLogsCount },
    { id: 'errors', label: 'Errors', count: errorsCount, badgeTone: errorsCount > 0 ? 'destructive' : undefined },
    { id: 'warnings', label: 'Warnings', count: warningsCount, badgeTone: warningsCount > 0 ? 'warning' : undefined },
    { id: 'info', label: 'Layout', count: badBoxesCount },
  ];

  return (
    <nav
      role="tablist"
      aria-label="Log filter categories"
      className="h-9 px-3 bg-canvas border-b border-border/70 flex items-center gap-1.5 shrink-0 overflow-x-auto no-scrollbar font-sans"
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <Button
            key={tab.id}
            variant="ghost"
            size="sm"
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelectTab(tab.id)}
            className={cn(
              'h-7 px-2.5 rounded-md gap-1.5 text-xs cursor-pointer',
              isActive
                ? 'bg-muted text-foreground font-semibold ring-1 ring-inset ring-border hover:bg-muted'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50 font-medium',
            )}
          >
            <span>{tab.label}</span>
            <span
              className={cn(
                'px-1.5 py-0.5 rounded-sm text-11 font-mono font-medium tabular-nums leading-none',
                tab.badgeTone === 'destructive'
                  ? 'bg-destructive/15 text-destructive'
                  : tab.badgeTone === 'warning'
                    ? 'bg-warning/15 text-warning'
                    : isActive
                      ? 'bg-background text-foreground'
                      : 'bg-muted text-muted-foreground',
              )}
            >
              {tab.count}
            </span>
          </Button>
        );
      })}

      {suppressedCount > 0 && onToggleFilterSuppressed && (
        <div className="ml-auto flex items-center pr-1">
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={onToggleFilterSuppressed}
            data-testid="toggle-suppressed-warnings-btn"
            className={cn(
              'h-6 px-2 rounded text-11 font-medium cursor-pointer border',
              filterSuppressed
                ? 'bg-muted/70 text-muted-foreground border-border hover:bg-muted'
                : 'bg-muted text-foreground border-border hover:bg-muted/80',
            )}
          >
            <span>{filterSuppressed ? `Suppressed (${suppressedCount})` : 'Showing all'}</span>
          </Button>
        </div>
      )}
    </nav>
  );
}
