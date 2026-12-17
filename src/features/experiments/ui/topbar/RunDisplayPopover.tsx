'use client';

import React, { useState } from 'react';
import {
  ArrowDownNarrowWide,
  ArrowUpNarrowWide,
  Check,
  ChevronDown,
  Download,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Switch } from '@/shared/components/ui/switch';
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
  const collapseDdp = useExperimentsUIStore((s) => s.collapseDdp);
  const setCollapseDdp = useExperimentsUIStore((s) => s.setCollapseDdp);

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
        className="w-72 max-h-[85vh] overflow-y-auto p-3 rounded-md text-12 border border-border bg-popover text-popover-foreground shadow-overlay space-y-3 select-none"
      >
        <div>
          <Button variant="ghost"
            type="button"
            onClick={() => setColumnsOpen((v) => !v)}
            className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground cursor-pointer h-auto has-[>svg]:px-1 gap-0 rounded-none whitespace-normal hover:bg-transparent"
          >
            <span>Columns</span>
            <ChevronDown
              className={cn(
                'size-3.5 shrink-0 text-muted-foreground transition-transform duration-150',
                !columnsOpen && '-rotate-90',
              )}
            />
          </Button>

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
                  <Button variant="ghost"
                    key={col.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleColumn(col.key)}
                    className={cn(
                      'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'h-6 px-2 text-11 rounded-md border transition-colors cursor-pointer inline-flex items-center justify-center',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground font-medium'
                        : 'border-border bg-background text-foreground hover:bg-muted font-normal',
                    )}
                  >
                    {col.label}
                  </Button>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-border pt-2.5">
          <div className="flex w-full items-center justify-between px-1 py-0.5 text-12 font-medium text-foreground">
            <Button variant="ghost"
              type="button"
              onClick={() => setOrderByOpen((v) => !v)}
              className="text-12 font-medium text-foreground cursor-pointer h-auto px-0 py-0 has-[>svg]:px-0 gap-0 rounded-none whitespace-normal hover:bg-transparent"
            >
              <span>Order by</span>
            </Button>
            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost"
                    type="button"
                    onClick={flipDirection}
                    aria-label="Toggle sort direction"
                    className="relative p-0.5 text-foreground hover:bg-muted rounded cursor-pointer before:absolute before:-inset-2 md:before:hidden h-auto has-[>svg]:px-0.5 gap-0 font-normal text-[length:inherit] whitespace-normal"
                  >
                    {orderDirection === 'asc' ? (
                      <ArrowUpNarrowWide className="size-3.5 shrink-0" />
                    ) : (
                      <ArrowDownNarrowWide className="size-3.5 shrink-0" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {orderDirection === 'asc' ? 'Ascending' : 'Descending'}
                </TooltipContent>
              </Tooltip>
              <Button variant="ghost"
                type="button"
                onClick={() => setOrderByOpen((v) => !v)}
                aria-label={orderByOpen ? 'Collapse order by' : 'Expand order by'}
                className="relative p-0.5 text-foreground hover:bg-muted rounded cursor-pointer before:absolute before:-inset-2 md:before:hidden h-auto has-[>svg]:px-0.5 gap-0 font-normal text-[length:inherit] whitespace-normal"
              >
                <ChevronDown
                  className={cn(
                    'size-3.5 shrink-0 text-muted-foreground transition-transform duration-150',
                    !orderByOpen && '-rotate-90',
                  )}
                />
              </Button>
            </div>
          </div>

          {orderByOpen && (
            <div role="radiogroup" aria-label="Order runs by" className="space-y-0.5 pt-1">
              {ORDER_BY_OPTIONS.map((opt) => {
                const selected = orderBy === opt.value;
                return (
                  <Button variant="ghost"
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => selectOrderBy(opt.value)}
                    className={cn(
                      'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-2', 'flex w-full items-center justify-between gap-2 py-1 px-2 rounded-md text-12 text-foreground cursor-pointer hover:bg-muted outline-none focus-visible:ring-1 focus-visible:ring-ring',
                      selected ? 'bg-muted/70 font-medium' : 'font-normal',
                    )}
                  >
                    <span>{opt.label}</span>
                    {selected && (
                      <Check className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
                    )}
                  </Button>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-border pt-2.5 space-y-1.5">
          <span className="block px-1 text-12 font-medium text-foreground">
            Grouping
          </span>
          <label className="flex items-center justify-between gap-2 py-1 px-1.5 rounded-md text-12 text-foreground cursor-pointer hover:bg-muted">
            <span>Collapse DDP workers (Rank 0)</span>
            <Switch
              size="sm"
              checked={collapseDdp}
              onCheckedChange={(v) => setCollapseDdp(v)}
            />
          </label>
        </div>

        {onExportCsv && (
          <div className="border-t border-border pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onExportCsv();
                setOpen(false);
              }}
              className="w-full justify-start gap-2 h-8 px-2 text-12 font-normal text-foreground cursor-pointer"
            >
              <Download className="size-3.5 shrink-0 text-foreground" strokeWidth={1.5} />
              <span>Export visible runs (.csv)</span>
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
