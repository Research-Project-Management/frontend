'use client';

/**
 * PdfPaginationControls.tsx
 *
 * Page navigation controls for PDF viewing (Block 6: UI Features Layer).
 * Location: `features/editor/subsystems/compiler/ui/PdfPaginationControls.tsx`
 */

import React, { useState, useEffect } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useViewerStore, type DocumentViewerState } from '@/features/editor/subsystems/compiler/store/viewer.store';
import { Input } from '@/shared/components/ui/input';
import { Button } from '@/shared/components/ui/button';

export interface PdfPaginationControlsProps {
  pageNumber?: number;
  numPages?: number;
  onPrevPage?: () => void;
  onNextPage?: () => void;
  onJumpToPage?: (page: number) => void;
  className?: string;
}

export const PdfPaginationControls = React.memo(function PdfPaginationControls({
  pageNumber: propPageNumber,
  numPages: propNumPages,
  onPrevPage: propOnPrevPage,
  onNextPage: propOnNextPage,
  onJumpToPage: propOnJumpToPage,
  className,
}: PdfPaginationControlsProps) {
  const storePageNumber = useViewerStore((s: DocumentViewerState) => s.pageNumber);
  const storeNumPages = useViewerStore((s: DocumentViewerState) => s.numPages);
  const storePrevPage = useViewerStore((s: DocumentViewerState) => s.prevPage);
  const storeNextPage = useViewerStore((s: DocumentViewerState) => s.nextPage);
  const storeSetPage = useViewerStore((s: DocumentViewerState) => s.setPageNumber);

  const pageNumber = propPageNumber ?? storePageNumber;
  const numPages = propNumPages ?? storeNumPages;
  const onPrevPage = propOnPrevPage ?? storePrevPage;
  const onNextPage = propOnNextPage ?? storeNextPage;
  const onJumpToPage = propOnJumpToPage ?? storeSetPage;

  const [inputPage, setInputPage] = useState(String(pageNumber));

  useEffect(() => {
    setInputPage(String(pageNumber));
  }, [pageNumber]);

  const handlePageCommit = () => {
    const p = parseInt(inputPage, 10);
    if (!isNaN(p) && p >= 1 && p <= numPages && onJumpToPage) {
      onJumpToPage(p);
    } else {
      setInputPage(String(pageNumber));
    }
  };

  return (
    <div className={cn("flex items-center gap-1 select-none shrink-0", className)}>
      {/* 1. Vertical navigation arrows [^] [v] */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost"
            type="button"
            onClick={onPrevPage}
            disabled={pageNumber <= 1}
            aria-label="Previous page"
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal disabled:pointer-events-auto size-7 flex items-center justify-center rounded-md text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border shrink-0 relative after:absolute after:-inset-1.5 after:content-['']"
          >
            <ChevronUp className="size-3.5 shrink-0" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>Previous page</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost"
            type="button"
            onClick={onNextPage}
            disabled={pageNumber >= numPages}
            aria-label="Next page"
            className="px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit whitespace-normal disabled:pointer-events-auto size-7 flex items-center justify-center rounded-md text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-border shrink-0 relative after:absolute after:-inset-1.5 after:content-['']"
          >
            <ChevronDown className="size-3.5 shrink-0" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>Next page</TooltipContent>
      </Tooltip>

      {/* 2. Direct page input */}
      <div className="flex items-center gap-1.5 text-xs shrink-0 whitespace-nowrap">
        <Input
          type="text"
          value={inputPage}
          onChange={(e) => setInputPage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              handlePageCommit();
              e.currentTarget.blur();
            }
          }}
          onBlur={handlePageCommit}
          aria-label="Current page number"
          className="px-0 py-0 text-[length:inherit] w-8 min-w-8 h-6 text-center rounded-sm border border-input bg-background text-foreground text-xs font-medium focus:outline-none focus:ring-1 focus:ring-ring tabular-nums shrink-0"
        />
        <span className="text-muted-foreground font-sans tabular-nums text-xs whitespace-nowrap shrink-0 pr-0.5 select-none">
          / {numPages || 1}
        </span>
      </div>
    </div>
  );
});
