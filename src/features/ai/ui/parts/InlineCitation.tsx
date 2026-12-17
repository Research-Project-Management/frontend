'use client';

import { Button } from '@/shared/components/ui/button';
import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import { useReaderStore } from '@/features/library/subsystems/reader/core/reader.store';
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
  const rawOrigin = formatSourceOrigin(source);
  const normalizedTitle = fullTitle.trim().toLowerCase();
  const normalizedOrigin = rawOrigin.replace(/\.+$/, '').trim().toLowerCase();
  const isDuplicateOrigin =
    !normalizedOrigin ||
    normalizedOrigin === normalizedTitle ||
    normalizedTitle.startsWith(normalizedOrigin);
  const originLabel = isDuplicateOrigin
    ? source.url
      ? 'Web source'
      : 'Document'
    : rawOrigin;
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
        <Button variant="ghost"
          type="button"
          className="py-0 inline-flex items-center justify-center align-super ml-0.5 mr-0 min-w-4 h-4 px-1 rounded-full bg-muted text-muted-foreground hover:bg-foreground/10 hover:text-foreground data-[state=open]:bg-foreground/10 data-[state=open]:text-foreground text-11 font-medium tabular-nums leading-none whitespace-nowrap cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
          aria-label={`View source: ${fullTitle}`}
        >
          {badgeNumber}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="center"
        className="w-80 max-w-[90vw] p-0 overflow-hidden"
      >
        {source.url ? (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group block max-h-56 overflow-y-auto px-3 py-2.5 space-y-1.5 hover:bg-muted/40 transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-muted text-foreground text-11 font-medium tabular-nums leading-none shrink-0">
                  {badgeNumber}
                </span>
                <span className="text-11 text-muted-foreground truncate">
                  {originLabel}
                </span>
              </div>
              <ArrowUpRight
                className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0"
                aria-hidden="true"
              />
            </div>
            <p className="text-13 font-semibold text-foreground group-hover:text-primary transition-colors leading-snug break-words line-clamp-2">
              {fullTitle}
            </p>
            {metaLine && (
              <p className="text-11 text-muted-foreground truncate">
                {metaLine}
              </p>
            )}
            {cleanedSnippet && (
              <p className="text-12 leading-relaxed text-muted-foreground whitespace-pre-wrap break-words line-clamp-4">
                {cleanedSnippet}
              </p>
            )}
          </a>
        ) : (
          <div className="max-h-56 overflow-y-auto px-3 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-muted text-foreground text-11 font-medium tabular-nums leading-none shrink-0">
                  {badgeNumber}
                </span>
                <span className="text-11 text-muted-foreground truncate">
                  {originLabel}
                </span>
              </div>
              {page !== undefined &&
                (sourceId ? (
                  <Button variant="ghost"
                    type="button"
                    onClick={() => requestCitationNavigate(sourceId, page)}
                    aria-label={`Jump to page ${page}`}
                    className="h-auto px-0 py-0 hover:bg-transparent has-[>svg]:px-0 inline-flex items-center gap-0.5 text-11 font-medium text-primary hover:underline shrink-0 tabular-nums cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs"
                  >
                    <span>Page {page}</span>
                    <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
                  </Button>
                ) : (
                  <span className="text-11 font-medium text-muted-foreground shrink-0 tabular-nums">
                    Page {page}
                  </span>
                ))}
            </div>
            <p className="text-13 font-semibold text-foreground leading-snug break-words line-clamp-2">
              {fullTitle}
            </p>
            {metaLine && (
              <p className="text-11 text-muted-foreground truncate">
                {metaLine}
              </p>
            )}
            {cleanedSnippet && (
              <p className="text-12 leading-relaxed text-muted-foreground whitespace-pre-wrap break-words line-clamp-4">
                {cleanedSnippet}
              </p>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
