'use client';

import React, { useState } from 'react';
import {
  ArrowDownNarrowWide,
  ArrowUpNarrowWide,
  ChevronDown,
  ChevronUp,
  Download,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useExperimentsUIStore } from '../../core/store/ui.store';
import { getDefaultRunSortDirection } from '../../core/view-models/run.vm';
import type { RunColumnKey, RunOrderBy } from '../../types/common.types';

const COLUMN_OPTIONS: ReadonlyArray<{ key: RunColumnKey; label: string }> = [
  { key: 'status', label: 'Status' },
  { key: 'group', label: 'Group' },
  { key: 'metrics', label: 'Metrics' },
  { key: 'device', label: 'Device' },
  { key: 'git', label: 'Git Ref' },
  { key: 'duration', label: 'Duration' },
  { key: 'startedAt', label: 'Started' },
];

const ORDER_BY_OPTIONS: ReadonlyArray<{ value: RunOrderBy; label: string }> = [
  { value: 'startedAt', label: 'Date Started' },
  { value: 'durationMs', label: 'Duration' },
  { value: 'name', label: 'Run Name' },
  { value: 'status', label: 'Status' },
];

interface RunDisplayPopoverProps {
  onExportCsv?: () => void;
}

export function RunDisplayPopover({ onExportCsv }: RunDisplayPopoverProps) {
  const activeView = useExperimentsUIStore((s) => s.activeView);
  const selectedGroupId = useExperimentsUIStore((s) => s.selectedGroupId);
  const displayOptions = useExperimentsUIStore((s) => s.displayOptions);
  const setDisplayOptions = useExperimentsUIStore((s) => s.setDisplayOptions);

  const [open, setOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(true);
  const [orderByOpen, setOrderByOpen] = useState(true);

  const { columns, orderBy, orderDirection } = displayOptions;
  const hideGroupColumnOption = activeView === 'all-runs' && Boolean(selectedGroupId);
  const visibleColumnOptions = hideGroupColumnOption
    ? COLUMN_OPTIONS.filter((col) => col.key !== 'group')
    : COLUMN_OPTIONS;

  const toggleColumn = (key: RunColumnKey) => {
    setDisplayOptions((prev) => ({
      ...prev,
      columns: {
        ...prev.columns,
        [key]: !prev.columns[key],
      },
    }));
  };

  const selectOrderBy = (val: RunOrderBy) => {
    setDisplayOptions((prev) => ({
      ...prev,
      orderBy: val,
      orderDirection:
        val === prev.orderBy ? prev.orderDirection : getDefaultRunSortDirection(val),
    }));
  };

  const flipDirection = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDisplayOptions((prev) => ({
      ...prev,
      orderDirection: prev.orderDirection === 'asc' ? 'desc' : 'asc',
    }));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label="Display options"
          className={cn(
            'h-8 px-3 text-13 font-medium shadow-none cursor-pointer',
            open && 'bg-muted',
          )}
        >
          <span>Display</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-72 max-h-[85vh] overflow-y-auto p-2.5 rounded-md text-12 border border-border bg-popover text-popover-foreground shadow-raised-200 space-y-3 select-none"
      >
        <div>
          <button
            type="button"
            onClick={() => setColumnsOpen((v) => !v)}
            className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground cursor-pointer"
          >
            <span>Columns</span>
            {columnsOpen ? (
              <ChevronUp className="size-3.5 shrink-0" />
            ) : (
              <ChevronDown className="size-3.5 shrink-0" />
            )}
          </button>

          {columnsOpen && (
            <div className="flex flex-wrap items-center gap-1 pt-1.5 px-0.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="h-6 px-2 text-11 font-medium rounded-md bg-primary text-primary-foreground border border-primary inline-flex items-center justify-center cursor-default">
                    Run
                  </span>
                </TooltipTrigger>
                <TooltipContent>Always visible</TooltipContent>
              </Tooltip>

              {visibleColumnOptions.map((col) => {
                const selected = columns[col.key];
                return (
                  <button
                    key={col.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleColumn(col.key)}
                    className={cn(
                      'h-6 px-2 text-11 rounded-md border transition-colors cursor-pointer inline-flex items-center justify-center',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground font-medium'
                        : 'border-border bg-background text-foreground hover:bg-muted font-normal',
                    )}
                  >
                    {col.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <div className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground">
            <button
              type="button"
              onClick={() => setOrderByOpen((v) => !v)}
              className="text-12 font-medium text-foreground cursor-pointer"
            >
              <span>Order by</span>
            </button>
            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={flipDirection}
                    aria-label="Toggle sort direction"
                    className="p-0.5 text-foreground hover:bg-muted rounded cursor-pointer"
                  >
                    {orderDirection === 'asc' ? (
                      <ArrowUpNarrowWide className="size-3.5 shrink-0" />
                    ) : (
                      <ArrowDownNarrowWide className="size-3.5 shrink-0" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {orderDirection === 'asc' ? 'Ascending' : 'Descending'}
                </TooltipContent>
              </Tooltip>
              <button
                type="button"
                onClick={() => setOrderByOpen((v) => !v)}
                aria-label={orderByOpen ? 'Collapse order by' : 'Expand order by'}
                className="p-0.5 text-foreground hover:bg-muted rounded cursor-pointer"
              >
                {orderByOpen ? (
                  <ChevronUp className="size-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="size-3.5 shrink-0" />
                )}
              </button>
            </div>
          </div>

          {orderByOpen && (
            <div className="space-y-0.5 pt-1">
              {ORDER_BY_OPTIONS.map((opt) => {
                const selected = orderBy === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={cn(
                      'flex w-full items-center gap-2 py-1 px-1.5 rounded-md text-12 text-foreground cursor-pointer hover:bg-muted',
                      selected ? 'font-medium' : 'font-normal',
                    )}
                  >
                    <Checkbox
                      checked={selected}
                      onCheckedChange={() => selectOrderBy(opt.value)}
                      className="size-3.5 border-border data-[state=checked]:border-primary shrink-0"
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {onExportCsv && (
          <div className="border-t border-border pt-2">
            <button
              type="button"
              onClick={() => {
                onExportCsv();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-12 font-normal text-foreground hover:bg-muted cursor-pointer transition-colors"
            >
              <Download className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
              <span>Export visible runs (.csv)</span>
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
