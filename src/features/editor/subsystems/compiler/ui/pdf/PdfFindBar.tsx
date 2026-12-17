/**
 * PdfFindBar.tsx
 *
 * Floating in-document PDF search bar (Block 6: UI Features Layer).
 * Location: `features/editor/subsystems/compiler/ui/PdfFindBar.tsx`
 *
 * Real-time query search across all compiled PDF pages:
 * - Match counter (e.g. "3 of 12" / "No matches" / "Invalid regex")
 * - Next / Previous navigation buttons with keyboard shortcuts
 * - Case Sensitive (Alt+C), Whole Word (Alt+W), and Regex (Alt+R) toggles
 * - Accessible focus trapping, Esc to dismiss
 */

'use client';

import React, { useRef, useEffect } from 'react';
import {
  Search,
  ChevronUp,
  ChevronDown,
  X,
  Loader2,
  CaseSensitive,
  WholeWord,
  Regex,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { Input } from '@/shared/components/ui/input';

export interface PdfFindBarProps {
  isOpen: boolean;
  query: string;
  onQueryChange: (val: string) => void;
  matchesCount: number;
  currentMatchIndex: number;
  isSearching: boolean;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
  caseSensitive?: boolean;
  onToggleCaseSensitive?: () => void;
  wholeWord?: boolean;
  onToggleWholeWord?: () => void;
  useRegex?: boolean;
  onToggleRegex?: () => void;
  isRegexError?: boolean;
}

export const PdfFindBar = React.memo(function PdfFindBar({
  isOpen,
  query,
  onQueryChange,
  matchesCount,
  currentMatchIndex,
  isSearching,
  onNext,
  onPrev,
  onClose,
  caseSensitive = false,
  onToggleCaseSensitive,
  wholeWord = false,
  onToggleWholeWord,
  useRegex = false,
  onToggleRegex,
  isRegexError = false,
}: PdfFindBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const rafId = requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
      return () => cancelAnimationFrame(rafId);
    }
    return undefined;
  }, [isOpen]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) {
        onPrev();
      } else {
        onNext();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.altKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      onToggleCaseSensitive?.();
    } else if (e.altKey && e.key.toLowerCase() === 'w') {
      e.preventDefault();
      onToggleWholeWord?.();
    } else if (e.altKey && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      onToggleRegex?.();
    }
  };

  const hasQuery = Boolean(query.trim());

  return (
    <div
      role="search"
      aria-label="Find in PDF"
      className="absolute top-2 right-2 sm:right-4 z-40 max-w-[calc(100%-1rem)] flex items-center gap-1.5 px-2.5 py-1.5 bg-popover text-popover-foreground border border-border shadow-overlay rounded-md text-xs select-none overflow-x-auto scrollbar-none"
    >
      <Search className="size-3.5 text-muted-foreground shrink-0" />

      <Input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={handleKeyDown}
        aria-label="Find in PDF document"
        placeholder="Find in document…"
        className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] w-24 sm:w-44 min-w-0 flex-1 h-6 bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none border-none font-normal"
      />

      {/* Filter Options: Case Sensitivity, Whole Word, Regex */}
      <div className="flex items-center gap-0.5 border-l border-border/60 pl-1 shrink-0">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleCaseSensitive}
              aria-label="Match Case"
              aria-pressed={caseSensitive}
              className={cn(
                'size-5.5 p-0 rounded-sm cursor-pointer transition-colors relative after:absolute after:-inset-1.5 after:content-[\'\']',
                caseSensitive
                  ? 'bg-muted text-foreground hover:bg-muted font-medium'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <CaseSensitive className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6} className="text-xs">
            Match Case (Alt+C)
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleWholeWord}
              aria-label="Match Whole Word"
              aria-pressed={wholeWord}
              className={cn(
                'size-5.5 p-0 rounded-sm cursor-pointer transition-colors relative after:absolute after:-inset-1.5 after:content-[\'\']',
                wholeWord
                  ? 'bg-muted text-foreground hover:bg-muted font-medium'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <WholeWord className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6} className="text-xs">
            Match Whole Word (Alt+W)
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleRegex}
              aria-label="Use Regular Expression"
              aria-pressed={useRegex}
              className={cn(
                'size-5.5 p-0 rounded-sm cursor-pointer transition-colors relative after:absolute after:-inset-1.5 after:content-[\'\']',
                useRegex
                  ? 'bg-muted text-foreground hover:bg-muted font-medium'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Regex className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6} className="text-xs">
            Use Regular Expression (Alt+R)
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="h-4 w-px bg-border shrink-0" />

      {/* Match Status */}
      <div className="flex items-center min-w-[55px] justify-center text-center text-11 text-muted-foreground px-1 select-none">
        {isSearching ? (
          <Loader2 className="size-3 animate-spin motion-reduce:animate-none text-muted-foreground" />
        ) : isRegexError ? (
          <span className="text-destructive font-medium text-11">Invalid regex</span>
        ) : hasQuery && matchesCount === 0 ? (
          <span className="text-destructive font-medium text-11">No matches</span>
        ) : hasQuery && matchesCount > 0 ? (
          <span className="tabular-nums font-mono text-11">
            {currentMatchIndex + 1}/{matchesCount}
          </span>
        ) : null}
      </div>

      <div className="h-4 w-px bg-border shrink-0" />

      {/* Prev button */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onPrev}
            disabled={matchesCount === 0}
            aria-label="Previous match"
            className="size-6 p-0 rounded-sm text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-40 relative after:absolute after:-inset-1.5 after:content-['']"
          >
            <ChevronUp className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6} className="text-xs">
          Previous match (Shift+Enter)
        </TooltipContent>
      </Tooltip>

      {/* Next button */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onNext}
            disabled={matchesCount === 0}
            aria-label="Next match"
            className="size-6 p-0 rounded-sm text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-40 relative after:absolute after:-inset-1.5 after:content-['']"
          >
            <ChevronDown className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6} className="text-xs">
          Next match (Enter)
        </TooltipContent>
      </Tooltip>

      {/* Close button */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close find bar"
            className="size-6 p-0 rounded-sm text-muted-foreground hover:text-foreground cursor-pointer ml-0.5 relative after:absolute after:-inset-1.5 after:content-['']"
          >
            <X className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6} className="text-xs">
          Close (Esc)
        </TooltipContent>
      </Tooltip>
    </div>
  );
});
export default PdfFindBar;
