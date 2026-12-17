'use client';

import { Button } from '@/shared/components/ui/button';
import React, { useState } from 'react';
import { BookOpen, ChevronDown, FileText, Plus } from 'lucide-react';
import { Checkbox } from '@/shared/components/ui/checkbox';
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

  const isSingleStaticTab =
    tabsForPopover.length <= 1 && selectedIds.length === 1;

  if (isSingleStaticTab) {
    return (
      <span
        className="inline-flex h-6 max-w-[300px] items-center gap-1.5 rounded-md border border-border bg-background px-2 text-11 text-foreground shrink-0 select-none"
        title={triggerLabel}
      >
        <FileText className="size-3 shrink-0 text-foreground" />
        <span className="truncate font-medium">{triggerLabel}</span>
      </span>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button variant="ghost"
              type="button"
              className="py-0 has-[>svg]:px-2 inline-flex h-6 max-w-[300px] items-center gap-1.5 rounded-md border border-border bg-background hover:bg-muted px-2 text-11 text-foreground transition-colors cursor-pointer outline-none shrink-0"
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
            </Button>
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
        <div className="max-h-52 overflow-y-auto flex flex-col gap-0.5">
          {tabsForPopover.map((tab) => {
            const isChecked = selectedIds.includes(tab.id);
            const isDisabled = !isChecked && atDocLimit;
            return (
              <label
                key={tab.id}
                className={cn(
                  'w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-12 text-left transition-colors',
                  isDisabled
                    ? 'opacity-45 cursor-not-allowed text-muted-foreground'
                    : 'hover:bg-muted/70 text-foreground cursor-pointer',
                )}
              >
                <Checkbox
                  checked={isChecked}
                  disabled={isDisabled}
                  onCheckedChange={() => {
                    if (isChecked) {
                      onSelectedIdsChange(
                        selectedIds.filter((id) => id !== tab.id),
                      );
                    } else if (!atDocLimit) {
                      onSelectedIdsChange([...selectedIds, tab.id]);
                    }
                  }}
                  className="size-3.5 rounded-sm shrink-0"
                />
                <span className="truncate flex-1">{tab.title}</span>
              </label>
            );
          })}
        </div>
        {atDocLimit && (
          <p className="px-2 pt-1 text-11 text-muted-foreground">
            Up to {MAX_READER_SCOPE_DOCS} papers per chat
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
