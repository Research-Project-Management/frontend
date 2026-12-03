'use client';

import React, { useState } from 'react';
import { BookOpen, Check, ChevronDown, FileText, Plus } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import type { ContextTab } from '../../context/source.port';

// Derived from backend retrieval budget: _MAX_MULTI_DOC_TOP_K (16) / _MIN_CHUNKS_PER_SCOPED_DOC (2)
export const MAX_READER_SCOPE_DOCS = 8;

export interface ReaderScopePopoverProps {
  readerPaper: { id: string; title: string } | null;
  openReaderPapers: ReadonlyArray<{ id: string; title: string }>;
  selectedIds: readonly string[];
  extraEnabledCount: number;
  onSelectedIdsChange: (ids: string[]) => void;
  onOpenPicker?: (tab: ContextTab) => void;
}

export function ReaderScopePopover({
  readerPaper,
  openReaderPapers,
  selectedIds,
  extraEnabledCount,
  onSelectedIdsChange,
  onOpenPicker,
}: ReaderScopePopoverProps) {
  const [open, setOpen] = useState(false);

  const totalSelected = selectedIds.length + extraEnabledCount;
  const atDocLimit = totalSelected >= MAX_READER_SCOPE_DOCS;

  const tabsForPopover =
    openReaderPapers.length > 0
      ? openReaderPapers
      : readerPaper
        ? [readerPaper]
        : [];

  const resolveTitle = (id: string) =>
    openReaderPapers.find((p) => p.id === id)?.title ||
    (readerPaper?.id === id ? readerPaper.title : undefined) ||
    'Current tab';

  const triggerLabel =
    selectedIds.length === 1
      ? resolveTitle(selectedIds[0])
      : selectedIds.length > 1
        ? `${selectedIds.length} selected`
        : 'Add source';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="inline-flex h-6 max-w-[200px] items-center gap-1.5 rounded-md border border-border bg-background hover:bg-muted px-2 text-11 text-foreground transition-colors cursor-pointer outline-none shrink-0"
              aria-label="Select sources"
            >
              {selectedIds.length === 0 ? (
                <Plus className="size-3 shrink-0 text-foreground" />
              ) : selectedIds.length === 1 ? (
                <FileText className="size-3 shrink-0 text-foreground" />
              ) : (
                <BookOpen className="size-3 shrink-0 text-foreground" />
              )}
              <span className="truncate font-medium">{triggerLabel}</span>
              <ChevronDown className="size-2.5 text-muted-foreground shrink-0 opacity-70" />
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          Choose sources
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        align="start"
        side="top"
        sideOffset={6}
        className="w-72 p-1.5 rounded-md shadow-overlay z-50 border border-border bg-popover flex flex-col gap-0.5 select-none"
      >
        {openReaderPapers.length > 1 && (
          <div className="px-2 py-1 flex items-center justify-between gap-2 text-11 text-muted-foreground">
            <div className="flex items-center gap-2.5 shrink-0">
              {readerPaper?.id && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectedIdsChange([readerPaper.id]);
                    setOpen(false);
                  }}
                  className="hover:text-foreground cursor-pointer transition-colors"
                >
                  Current
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const remainingCap = Math.max(
                    0,
                    MAX_READER_SCOPE_DOCS - extraEnabledCount,
                  );
                  onSelectedIdsChange(
                    openReaderPapers.slice(0, remainingCap).map((p) => p.id),
                  );
                }}
                className="hover:text-foreground cursor-pointer transition-colors"
              >
                All
              </button>
            </div>
            <span className="tabular-nums">
              {totalSelected}/{MAX_READER_SCOPE_DOCS}
            </span>
          </div>
        )}
        <div className="max-h-52 overflow-y-auto flex flex-col gap-0.5">
          {tabsForPopover.map((tab) => {
            const isChecked = selectedIds.includes(tab.id);
            const isDisabled = !isChecked && atDocLimit;
            return (
              <button
                key={tab.id}
                type="button"
                role="checkbox"
                aria-checked={isChecked}
                disabled={isDisabled}
                onClick={() => {
                  if (isChecked) {
                    onSelectedIdsChange(
                      selectedIds.filter((id) => id !== tab.id),
                    );
                  } else if (!atDocLimit) {
                    onSelectedIdsChange([...selectedIds, tab.id]);
                  }
                }}
                className={cn(
                  'w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-11 text-left transition-colors',
                  isDisabled
                    ? 'opacity-45 cursor-not-allowed text-muted-foreground'
                    : isChecked
                      ? 'bg-muted text-foreground font-medium cursor-pointer'
                      : 'hover:bg-muted text-foreground cursor-pointer',
                )}
              >
                <span
                  className={cn(
                    'size-3.5 rounded-[3px] border flex items-center justify-center shrink-0 transition-colors',
                    isChecked
                      ? 'bg-foreground border-foreground text-background'
                      : 'border-border bg-background',
                  )}
                >
                  {isChecked && (
                    <Check className="size-2.5" strokeWidth={2.5} />
                  )}
                </span>
                <span className="truncate flex-1">{tab.title}</span>
              </button>
            );
          })}
        </div>
        {atDocLimit && (
          <p className="px-2 pt-1 text-11 text-muted-foreground">
            Up to {MAX_READER_SCOPE_DOCS} papers per chat
          </p>
        )}
        {onOpenPicker && (
          <>
            <div className="my-1 border-t border-border/60" />
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenPicker('library');
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-11 text-left cursor-pointer hover:bg-muted text-foreground transition-colors"
            >
              <Plus className="size-3.5 shrink-0" />
              <span>Attach from Library</span>
            </button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
