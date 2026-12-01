'use client';

import React from 'react';
import { ArrowUpRight, FileText } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { useReaderStore } from '@/features/library/core/store/reader.store';
import type { SourceItem } from '../../types/message';
import {
  cleanSourceSnippet,
  extractSourceDocumentLabel,
  extractSourcePage,
  formatSourceOrigin,
} from './citations';

export interface InlineCitationProps {
  index: number;
  displayNumber?: number;
  source?: SourceItem;
  isStreaming?: boolean;
}

export function InlineCitation({
  index,
  displayNumber,
  source,
  isStreaming = false,
}: InlineCitationProps) {
  const requestCitationNavigate = useReaderStore(
    (s) => s.requestCitationNavigate,
  );
  const badgeNumber = displayNumber ?? index;

  if (!source) {
    if (!isStreaming) return null;
    return (
      <span
        className="inline-flex items-center justify-center align-super ml-0.5 mr-0 min-w-4 h-4 px-1 rounded-full bg-muted/80 text-muted-foreground text-11 font-medium tabular-nums leading-none whitespace-nowrap animate-pulse motion-reduce:animate-none"
        aria-label="Loading citation"
      >
        {badgeNumber}
      </span>
    );
  }

  const fullTitle = extractSourceDocumentLabel(source);
  const originLabel = formatSourceOrigin(source);
  const page = extractSourcePage(source);
  const sourceId = source.id?.trim();
  const cleanedSnippet = source.snippet
    ? cleanSourceSnippet(source.snippet)
    : '';
  const metaLine = [
    source.authors?.trim(),
    source.year ? String(source.year) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center justify-center align-super ml-0.5 mr-0 min-w-4 h-4 px-1 rounded-full bg-muted text-muted-foreground hover:bg-foreground/10 hover:text-foreground data-[state=open]:bg-foreground/10 data-[state=open]:text-foreground text-11 font-medium tabular-nums leading-none whitespace-nowrap cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
          aria-label={`View source: ${fullTitle}`}
        >
          {badgeNumber}
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="center"
        className="w-80 max-w-[90vw] p-0 overflow-hidden"
      >
        <div className="px-3 py-2 border-b border-border bg-secondary/40 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-muted text-foreground text-11 font-medium tabular-nums leading-none shrink-0">
              {badgeNumber}
            </span>
            {!source.url && (
              <FileText
                className="size-3 text-muted-foreground shrink-0"
                aria-hidden="true"
              />
            )}
            <span className="text-11 font-mono text-muted-foreground truncate">
              {originLabel}
            </span>
          </div>
          {source.url ? (
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-11 font-medium text-ai hover:underline shrink-0"
            >
              <span>Open</span>
              <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            page !== undefined &&
            (sourceId ? (
              <button
                type="button"
                onClick={() => requestCitationNavigate(sourceId, page)}
                aria-label={`Jump to page ${page}`}
                className="text-11 font-medium text-ai hover:underline shrink-0 tabular-nums cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai rounded-xs"
              >
                Page {page} →
              </button>
            ) : (
              <span className="text-11 font-medium text-ai/85 shrink-0 tabular-nums">
                Page {page}
              </span>
            ))
          )}
        </div>
        <div className="max-h-56 overflow-y-auto px-3 py-2.5 space-y-1.5">
          {source.url ? (
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-xs font-semibold text-foreground hover:text-ai transition-colors leading-snug break-words"
            >
              {fullTitle}
            </a>
          ) : (
            <p className="text-xs font-semibold text-foreground leading-snug break-words">
              {fullTitle}
            </p>
          )}
          {metaLine && (
            <p className="text-11 text-muted-foreground truncate">{metaLine}</p>
          )}
          {cleanedSnippet && (
            <p className="text-xs leading-relaxed text-muted-foreground whitespace-pre-wrap break-words">
              {cleanedSnippet}
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
