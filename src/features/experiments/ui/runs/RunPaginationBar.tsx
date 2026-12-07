'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';

interface RunPaginationBarProps {
  totalRuns: number;
  pageIndex: number;
  pageSize: number;
  currentCount: number;
  onPageIndexChange: (nextIndex: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}

export function RunPaginationBar({
  totalRuns,
  pageIndex,
  pageSize,
  currentCount,
  onPageIndexChange,
  onPageSizeChange,
}: RunPaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalRuns / Math.max(1, pageSize)));
  const startRow = totalRuns === 0 ? 0 : pageIndex * pageSize + 1;
  const endRow = totalRuns === 0 ? 0 : Math.min(totalRuns, startRow + currentCount - 1);
  const canPrev = pageIndex > 0;
  const canNext = pageIndex + 1 < totalPages;

  if (totalRuns <= 50 && pageIndex === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-background px-4 py-2 text-12 text-muted-foreground shrink-0">
      <span className="tabular-nums">
        Rows {startRow}–{endRow} of {totalRuns}
      </span>

      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5">
          <span>Per page</span>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => onPageSizeChange(Number(v))}
          >
            <SelectTrigger
              size="sm"
              aria-label="Rows per page"
              className="data-[size=sm]:h-7 w-[72px] text-12 tabular-nums bg-background border-border rounded-md cursor-pointer"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent
              position="popper"
              align="end"
              className="bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
            >
              <SelectItem value="50" className="text-12 tabular-nums py-1 px-2">
                50
              </SelectItem>
              <SelectItem value="100" className="text-12 tabular-nums py-1 px-2">
                100
              </SelectItem>
              <SelectItem value="200" className="text-12 tabular-nums py-1 px-2">
                200
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <span className="tabular-nums px-1">
          Page {pageIndex + 1} / {totalPages}
        </span>

        <button
          type="button"
          disabled={!canPrev}
          onClick={() => onPageIndexChange(pageIndex - 1)}
          aria-label="Previous page"
          className="size-7 inline-flex items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <ChevronLeft className="size-3.5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          disabled={!canNext}
          onClick={() => onPageIndexChange(pageIndex + 1)}
          aria-label="Next page"
          className="size-7 inline-flex items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <ChevronRight className="size-3.5" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
