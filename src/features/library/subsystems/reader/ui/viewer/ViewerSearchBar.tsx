'use client';

import React from 'react';
import { Search, ChevronLeft, ChevronRight, X, CaseSensitive, WholeWord } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import {
  useViewerSearch,
  type PdfSearchDocumentProxy,
  type UseViewerSearchOptions,
} from './use-viewer-search';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

export { useViewerSearch, type PdfSearchDocumentProxy, type UseViewerSearchOptions };

export interface ViewerSearchBarProps {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  matchCase?: boolean;
  onToggleMatchCase?: () => void;
  wholeWords?: boolean;
  onToggleWholeWords?: () => void;
  matchCount: number;
  isSearchPending?: boolean;
  currentMatchIdx: number;
  onNextMatch: () => void;
  onPrevMatch: () => void;
  onClose?: () => void;
}

export function ViewerSearchBar({
  searchInputRef,
  searchQuery,
  onSearchQueryChange,
  matchCase = false,
  onToggleMatchCase,
  wholeWords = false,
  onToggleWholeWords,
  matchCount,
  isSearchPending = false,
  currentMatchIdx,
  onNextMatch,
  onPrevMatch,
  onClose,
}: ViewerSearchBarProps) {
  return (
    <div className="absolute top-3 right-3 sm:right-4 z-40 flex items-center gap-1 max-w-[calc(100vw-1.5rem)] overflow-x-auto scrollbar-none rounded-md border border-border bg-background p-1.5 text-12 font-sans select-none animate-in fade-in slide-in-from-top-2 duration-150 shadow-raised-200">
      <Search className="size-3.5 text-muted-foreground ml-1 shrink-0" strokeWidth={1.5} />
      <Input
        ref={searchInputRef}
        type="text"
        aria-label="Find in document"
        value={searchQuery}
        onChange={(e) => onSearchQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            if (e.shiftKey) onPrevMatch();
            else onNextMatch();
          } else if (e.key === 'Escape') {
            onClose?.();
          }
        }}
        placeholder="Find in document..."
        className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] h-6 w-36 sm:w-44 min-w-0 bg-transparent text-12 max-md:text-16 text-foreground placeholder:text-muted-foreground outline-none font-sans"
      />
      {matchCount > 0 ? (
        <span className="text-11 font-mono tabular-nums text-muted-foreground px-1 shrink-0">
          {currentMatchIdx + 1} / {matchCount}
        </span>
      ) : isSearchPending ? (
        <span className="text-11 font-sans text-muted-foreground px-1 shrink-0">Searching…</span>
      ) : searchQuery ? (
        <span className="text-11 font-sans text-muted-foreground px-1 shrink-0">0 matches</span>
      ) : null}

      {onToggleMatchCase && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost"
              type="button"
              onClick={onToggleMatchCase}
              aria-pressed={matchCase}
              aria-label="Match case (Aa)"
              className={cn(
                'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0', 'size-6 flex items-center justify-center rounded-md transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                matchCase
                  ? 'bg-muted text-foreground font-medium'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <CaseSensitive className="size-3.5 shrink-0" strokeWidth={1.5} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={6} className="text-11">
            Match Case (Aa)
          </TooltipContent>
        </Tooltip>
      )}

      {onToggleWholeWords && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost"
              type="button"
              onClick={onToggleWholeWords}
              aria-pressed={wholeWords}
              aria-label="Match whole words ([ab])"
              className={cn(
                'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit has-[>svg]:px-0', 'size-6 flex items-center justify-center rounded-md transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                wholeWords
                  ? 'bg-muted text-foreground font-medium'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <WholeWord className="size-3.5 shrink-0" strokeWidth={1.5} />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={6} className="text-11">
            Whole Words ([ab])
          </TooltipContent>
        </Tooltip>
      )}

      <div className="w-px h-3.5 bg-border mx-0.5" />

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost"
            type="button"
            onClick={onPrevMatch}
            disabled={matchCount === 0}
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-6 flex items-center justify-center rounded-md hover:bg-muted text-foreground disabled:opacity-30 cursor-pointer relative before:absolute before:-inset-2 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label="Previous match (Shift+Enter)"
          >
            <ChevronLeft className="size-3.5 shrink-0" strokeWidth={1.5} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={6} className="text-11">
          Previous match (Shift+Enter)
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost"
            type="button"
            onClick={onNextMatch}
            disabled={matchCount === 0}
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-6 flex items-center justify-center rounded-md hover:bg-muted text-foreground disabled:opacity-30 cursor-pointer relative before:absolute before:-inset-2 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label="Next match (Enter)"
          >
            <ChevronRight className="size-3.5 shrink-0" strokeWidth={1.5} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={6} className="text-11">
          Next match (Enter)
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost"
            type="button"
            onClick={() => onClose?.()}
            className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-6 flex items-center justify-center rounded-md hover:bg-muted text-foreground cursor-pointer ml-0.5 relative before:absolute before:-inset-2 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label="Close search (Escape)"
          >
            <X className="size-3.5 shrink-0" strokeWidth={1.5} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={6} className="text-11">
          Close (Escape)
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
