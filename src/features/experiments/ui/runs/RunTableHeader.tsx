'use client';

import React from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import type { RunColumnKey, RunOrderBy, SortDirection } from '../../types/common.types';

import { Button } from '@/shared/components/ui/button';
interface RunTableHeaderProps {
  columns: Record<RunColumnKey, boolean>;
  metricColumns: string[];
  hasSelection?: boolean;
  isAllSelected: boolean;
  isSomeSelected?: boolean;
  onSelectAll: () => void;
  sortColumn: RunOrderBy;
  sortDirection: SortDirection;
  onSort: (column: RunOrderBy) => void;
}

export function RunTableHeader({
  columns,
  metricColumns,
  hasSelection = false,
  isAllSelected,
  isSomeSelected = false,
  onSelectAll,
  sortColumn,
  sortDirection,
  onSort,
}: RunTableHeaderProps) {
  const renderSortIcon = (col: RunOrderBy) => {
    if (sortColumn !== col) return null;
    return sortDirection === 'asc' ? (
      <ArrowUp className="size-3 text-foreground ml-1 shrink-0" strokeWidth={1.5} />
    ) : (
      <ArrowDown className="size-3 text-foreground ml-1 shrink-0" strokeWidth={1.5} />
    );
  };

  const getAriaSort = (col: RunOrderBy): React.AriaAttributes['aria-sort'] => {
    if (sortColumn !== col) return 'none';
    return sortDirection === 'asc' ? 'ascending' : 'descending';
  };

  return (
    <thead className="group/thead sticky top-0 z-10 bg-background select-none">
      <tr className="h-8 text-foreground font-medium text-12">
        <th
          scope="col"
          aria-sort={getAriaSort('name')}
          className="pl-0.5 pr-3 h-8 py-0 align-middle font-medium text-left bg-background border-b border-border"
        >
          <div className="flex items-center gap-0.5 w-full">
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  role="checkbox"
                  aria-checked={
                    isAllSelected ? true : isSomeSelected ? 'mixed' : false
                  }
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAll();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      onSelectAll();
                    }
                  }}
                  aria-label={isAllSelected ? 'Deselect all runs' : 'Select all runs'}
                  className="group/selectall flex items-center justify-center shrink-0 cursor-pointer rounded-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                >
                  <Checkbox
                    checked={
                      isAllSelected ? true : isSomeSelected ? 'indeterminate' : false
                    }
                    tabIndex={-1}
                    aria-hidden="true"
                    className={cn(
                      'size-3.5 rounded-[3px] border-border/90 bg-background data-[state=checked]:border-primary data-[state=indeterminate]:border-primary transition-opacity duration-150 pointer-events-none',
                      !hasSelection &&
                        !isAllSelected &&
                        !isSomeSelected &&
                        'opacity-0 group-hover/thead:opacity-100 group-focus-visible/selectall:opacity-100 [@media(hover:none)]:opacity-100',
                    )}
                  />
                </div>
              </TooltipTrigger>
              <TooltipContent>
                {isAllSelected ? 'Deselect all' : 'Select all'}
              </TooltipContent>
            </Tooltip>

            <Button variant="ghost"
              type="button"
              onClick={() => onSort('name')}
              className="flex items-center gap-1 cursor-pointer text-foreground text-12 font-medium bg-transparent border-0 p-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-xs h-auto has-[>svg]:px-0 whitespace-normal hover:bg-transparent"
            >
              <span>Run</span>
              {renderSortIcon('name')}
            </Button>
          </div>
        </th>

        {columns.status && (
          <th
            scope="col"
            aria-sort={getAriaSort('status')}
            onClick={() => onSort('status')}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onSort('status');
              }
            }}
            className="px-3 h-8 py-0 align-middle font-medium cursor-pointer text-left bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <div className="flex items-center gap-1">
              <span>Status</span>
              {renderSortIcon('status')}
            </div>
          </th>
        )}

        {columns.group && (
          <th
            scope="col"
            className="px-3 h-8 py-0 align-middle font-medium text-left bg-background border-b border-border"
          >
            Group
          </th>
        )}

        {columns.metrics &&
          metricColumns.map((metricKey) => {
            const metricCol: RunOrderBy = `metric:${metricKey}`;
            return (
              <th
                key={metricKey}
                scope="col"
                title={`Sort by ${metricKey}`}
                aria-sort={getAriaSort(metricCol)}
                onClick={() => onSort(metricCol)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    onSort(metricCol);
                  }
                }}
                className="px-3 h-8 py-0 align-middle font-mono font-medium text-right bg-background border-b border-border max-w-[136px] cursor-pointer hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary"
              >
                <div className="inline-flex items-center justify-end gap-0.5 max-w-full">
                  <span className="truncate">{metricKey}</span>
                  {renderSortIcon(metricCol)}
                </div>
              </th>
            );
          })}

        {columns.device && (
          <th
            scope="col"
            className="px-3 h-8 py-0 align-middle font-medium text-left bg-background border-b border-border"
          >
            Device
          </th>
        )}

        {columns.git && (
          <th
            scope="col"
            className="px-3 h-8 py-0 align-middle font-medium text-left bg-background border-b border-border"
          >
            Git Ref
          </th>
        )}

        {columns.duration && (
          <th
            scope="col"
            aria-sort={getAriaSort('durationMs')}
            onClick={() => onSort('durationMs')}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onSort('durationMs');
              }
            }}
            className="px-3 h-8 py-0 align-middle font-medium cursor-pointer text-right bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <div className="flex items-center justify-end gap-1">
              <span>Duration</span>
              {renderSortIcon('durationMs')}
            </div>
          </th>
        )}

        {columns.startedAt && (
          <th
            scope="col"
            aria-sort={getAriaSort('startedAt')}
            onClick={() => onSort('startedAt')}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                onSort('startedAt');
              }
            }}
            className="px-3 h-8 py-0 align-middle font-medium cursor-pointer text-left bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <div className="flex items-center gap-1">
              <span>Started</span>
              {renderSortIcon('startedAt')}
            </div>
          </th>
        )}

        <th
          scope="col"
          aria-label="Actions"
          className="w-11 px-1 h-8 py-0 align-middle bg-background border-b border-border"
        />
      </tr>
    </thead>
  );
}
