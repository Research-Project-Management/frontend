'use client';

import React, { memo } from 'react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { cn } from '@/shared/lib/utils';
import type { BibEntry } from '@/features/editor/domain/latex/bib-parser';
import {
  formatBibEntryAuthorSummary,
  cleanBibtexTitle,
} from '../model/formatter';

interface CitationPickerCardProps {
  entry: BibEntry;
  idx: number;
  isSelected: boolean;
  isChecked?: boolean;
  isCited?: boolean;
  onSelect: (entry: BibEntry, e?: React.MouseEvent) => void;
  onToggleCheck?: (key: string) => void;
  onDoubleClick: (entry: BibEntry) => void;
}

export const CitationPickerCard = memo(function CitationPickerCard({
  entry,
  idx,
  isSelected,
  isChecked = false,
  isCited = false,
  onSelect,
  onToggleCheck,
  onDoubleClick,
}: CitationPickerCardProps) {
  const authorSummary = formatBibEntryAuthorSummary(entry);
  const cleanTitle = cleanBibtexTitle(entry.title) || entry.key;

  return (
    <div
      id={`citation-opt-${entry.key}`}
      role="option"
      tabIndex={0}
      data-index={idx}
      aria-selected={isSelected}
      aria-checked={isChecked}
      aria-label={`${cleanTitle} by ${authorSummary}${isCited ? ' (Cited)' : ''}`}
      onClick={(e) => onSelect(entry, e)}
      onDoubleClick={() => onDoubleClick(entry)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          onDoubleClick(entry);
        } else if (e.key === ' ' && onToggleCheck) {
          e.preventDefault();
          onToggleCheck(entry.key);
        }
      }}
      className={cn(
        'group flex flex-col gap-1 p-2.5 rounded-md cursor-pointer transition-colors border text-left select-none outline-none focus-visible:ring-1 focus-visible:ring-border',
        isSelected
          ? 'bg-muted border-border text-foreground'
          : isChecked
            ? 'bg-muted/50 border-transparent text-foreground'
            : 'border-transparent hover:bg-muted/60 text-foreground',
      )}
    >
      <div className="flex items-start gap-2.5">
        {onToggleCheck && (
          <Checkbox
            checked={isChecked}
            onCheckedChange={() => onToggleCheck(entry.key)}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Select ${cleanTitle}`}
            className="size-3.5 mt-0.5 shrink-0"
          />
        )}
        <div className="min-w-0 flex-1">
          {/* Title + Cited badge */}
          <div className="flex items-start justify-between gap-2">
            <p className="text-13 font-medium line-clamp-2 leading-snug text-foreground">
              {cleanTitle}
            </p>
            {isCited && (
              <span className="shrink-0 rounded-sm border border-border/60 bg-muted/60 px-1.5 py-0.5 text-10 font-medium text-muted-foreground leading-none mt-0.5">
                Cited
              </span>
            )}
          </div>

          {/* Author + Year + Journal (Overleaf Advanced Reference Search parity) */}
          <p className="text-12 text-muted-foreground truncate leading-normal pt-0.5">
            {authorSummary}
            {entry.year ? ` · ${entry.year}` : ''}
            {entry.journal || entry.booktitle ? ` · ${entry.journal || entry.booktitle}` : ''}
          </p>
        </div>
      </div>
    </div>
  );
});
