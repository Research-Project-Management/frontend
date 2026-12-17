'use client';

import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  List,
  Highlighter,
  StickyNote,
  Globe,
  ExternalLink,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import {
  ANNOTATION_PALETTE_COLORS,
  safeHttpUrl,
  type EpubChapter,
} from '@/features/library/subsystems/reader/core/reader.view-model';
import { Input } from '@/shared/components/ui/input';

export interface EpubViewerTopBarProps {
  mode: 'epub' | 'snapshot';
  chapters: EpubChapter[];
  currentChapterIndex: number;
  title?: string;
  sourceUrl?: string;
  selectedText: string;
  activeColor: string;
  onClearSelection: () => void;
  onToggleToc: () => void;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onSelectColor?: (hex: string) => void;
  onAnnotate?: (text: string, pageNum?: number, colorHex?: string) => Promise<unknown> | void;
  onAddToNote?: (text: string, pageNumber?: number, annotationId?: string) => void;
  onAskAi?: (text: string, pageNumber?: number) => void;
}

export function EpubViewerTopBar({
  mode,
  chapters,
  currentChapterIndex,
  title,
  sourceUrl,
  selectedText,
  activeColor,
  onClearSelection,
  onToggleToc,
  onPrevChapter,
  onNextChapter,
  onSelectColor,
  onAnnotate,
  onAddToNote,
  onAskAi,
}: EpubViewerTopBarProps) {
  const currentChapter = chapters[currentChapterIndex];
  const pageNum = mode === 'epub' ? currentChapterIndex + 1 : 1;
  const safeSourceUrl = sourceUrl ? safeHttpUrl(sourceUrl) : null;

  return (
    <div className="h-9 px-3 sm:px-4 border-b border-border/60 flex items-center justify-between gap-2 shrink-0 select-none bg-background/80 backdrop-blur-xs overflow-x-auto no-scrollbar scrollbar-none">
      <div className="flex items-center gap-2 min-w-0 shrink-0 sm:shrink">
        {mode === 'epub' ? (
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleToc}
              className="h-7 px-2 text-11 gap-1.5 cursor-pointer"
            >
              <List className="size-3.5" />
              <span>Chapters ({chapters.length})</span>
            </Button>
            {currentChapter && (
              <span className="text-12 font-medium text-muted-foreground truncate">
                {currentChapter.title}
              </span>
            )}
          </>
        ) : (
          <div className="flex items-center gap-2 text-12 text-muted-foreground truncate">
            <Globe className="size-3.5 text-muted-foreground shrink-0" />
            <span className="font-medium text-foreground truncate">
              {title || 'Archived Web Snapshot'}
            </span>
            {safeSourceUrl && (
              <a
                href={safeSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-11 text-primary hover:underline ml-2 shrink-0"
              >
                Original Page <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {selectedText && (
          <div className="flex items-center gap-1 bg-muted border border-border rounded-md px-2 py-0.5">
            <div className="flex items-center gap-1 pr-1 border-r border-border/60">
              {ANNOTATION_PALETTE_COLORS.map((c) => {
                const isCurrent = activeColor.toLowerCase() === c.hex.toLowerCase();
                return (
                  <Tooltip key={c.id}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Highlight (${c.label})`}
                        onClick={() => {
                          onSelectColor?.(c.hex);
                          void onAnnotate?.(selectedText, pageNum, c.hex);
                          onClearSelection();
                        }}
                        className={cn(
                          'size-3.5 rounded-full border border-border transition-transform hover:scale-110 cursor-pointer',
                          isCurrent && 'ring-1 ring-primary ring-offset-1',
                        )}
                        style={{ backgroundColor: c.hex }}
                      />
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={6} className="text-11">
                      Highlight in {c.label}
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
            {onAnnotate && (
              <Button variant="ghost"
                type="button"
                onClick={() => {
                  void onAnnotate(selectedText, pageNum, activeColor);
                  onClearSelection();
                }}
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent hover:bg-muted h-6 px-2 rounded text-11 font-medium text-foreground hover:bg-muted flex items-center gap-1 cursor-pointer"
              >
                <Highlighter className="size-3 text-foreground" />
                <span>Save Highlight</span>
              </Button>
            )}
            {onAddToNote && (
              <Button variant="ghost"
                type="button"
                onClick={() => {
                  onAddToNote(selectedText, pageNum);
                  onClearSelection();
                }}
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent hover:bg-muted h-6 px-2 rounded text-11 font-medium text-foreground hover:bg-muted flex items-center gap-1 cursor-pointer"
              >
                <StickyNote className="size-3 text-foreground" />
                <span>Add to Note</span>
              </Button>
            )}
            {onAskAi && (
              <Button variant="ghost"
                type="button"
                onClick={() => {
                  onAskAi(selectedText, pageNum);
                  onClearSelection();
                }}
                className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-2 text-inherit hover:bg-transparent hover:bg-muted h-6 px-2 rounded text-11 font-medium whitespace-nowrap shrink-0 text-foreground hover:bg-muted flex items-center gap-1 cursor-pointer"
              >
                <img
                  src="/Chat.svg"
                  alt="AI Assistant"
                  className="size-3 rounded-full object-cover shrink-0"
                />
                <span>Ask AI</span>
              </Button>
            )}
          </div>
        )}

        {mode === 'epub' && chapters.length > 1 && (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentChapterIndex <= 0}
              onClick={onPrevChapter}
              className="h-7 px-2 text-11 cursor-pointer"
            >
              <ChevronLeft className="size-3.5" />
              <span>Prev</span>
            </Button>
            <span className="text-11 font-mono px-1.5 text-muted-foreground">
              {currentChapterIndex + 1} / {chapters.length}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentChapterIndex >= chapters.length - 1}
              onClick={onNextChapter}
              className="h-7 px-2 text-11 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function EpubSearchAndTocOverlay({
  mode,
  isSearchOpen,
  searchQuery,
  onSearchQueryChange,
  onCloseSearch,
  isTocOpen,
  onCloseToc,
  chapters,
  currentChapterIndex,
  onSelectChapter,
}: {
  mode: 'epub' | 'snapshot';
  isSearchOpen: boolean;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onCloseSearch?: () => void;
  isTocOpen: boolean;
  onCloseToc: () => void;
  chapters: EpubChapter[];
  currentChapterIndex: number;
  onSelectChapter: (idx: number) => void;
}) {
  return (
    <>
      {isSearchOpen && (
        <div className="absolute top-3 right-3 sm:right-5 z-30 flex items-center gap-1.5 max-w-[calc(100vw-1.5rem)] rounded-md border border-border bg-popover px-2.5 py-1.5 shadow-raised-200">
          <Search className="size-3.5 text-muted-foreground shrink-0" />
          <Input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Find in document..."
            className="h-auto w-auto rounded-none border-0 bg-transparent px-0 py-0 shadow-none focus-visible:ring-0 text-[length:inherit] w-44 min-w-0 bg-transparent text-12 max-md:text-16 text-foreground placeholder:text-muted-foreground outline-none"
          />
          {onCloseSearch && (
            <Button variant="ghost"
              type="button"
              onClick={onCloseSearch}
              aria-label="Close search"
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-5 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              <X className="size-3.5" />
            </Button>
          )}
        </div>
      )}
      {mode === 'epub' && isTocOpen && (
        <>
          <div
            onClick={onCloseToc}
            className="absolute inset-0 z-10 bg-black/40 md:hidden"
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 z-20 w-64 max-w-[calc(100vw-3rem)] border-r border-border bg-background shadow-raised-200 md:static md:z-10 md:shadow-none overflow-y-auto p-2 flex flex-col gap-0.5 shrink-0">
            <div className="px-2 py-1 text-11 font-semibold text-muted-foreground uppercase tracking-wider">
              Table of Contents
            </div>
            {chapters.map((ch, idx) => (
              <Button variant="ghost"
                key={ch.id}
                type="button"
                onClick={() => onSelectChapter(idx)}
                className={cn(
                  'h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal text-inherit justify-start has-[>svg]:px-2.5', 'px-2.5 py-1.5 rounded-md text-left text-xs truncate cursor-pointer transition-colors',
                  idx === currentChapterIndex
                    ? 'bg-primary/15 text-primary font-medium'
                    : 'hover:bg-muted text-foreground',
                )}
              >
                {idx + 1}. {ch.title}
              </Button>
            ))}
          </aside>
        </>
      )}
    </>
  );
}
