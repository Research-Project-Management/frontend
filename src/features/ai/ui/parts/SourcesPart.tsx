'use client';

import { Button } from '@/shared/components/ui/button';
import React, { useId, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  FileText,
  Globe,
} from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/components/ui/popover';
import type { SourceItem } from '../../types/message';
import {
  buildCitationCatalog,
  type CitationCatalog,
} from './citations';

function formatPageSuffix(pages: readonly number[]): string {
  if (pages.length === 0) return '';
  if (pages.length <= 3) return `p. ${pages.join(', ')}`;
  return `p. ${pages.slice(0, 3).join(', ')} +${pages.length - 3}`;
}

function formatExcerptSnippet(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/(?<!\n)\n(?!\n)/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/(?:\s*;\s*){2,}/g, ' · ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export interface SourcesPartProps {
  sources?: readonly SourceItem[];
  catalog?: CitationCatalog;
  defaultOpen?: boolean;
  compact?: boolean;
}

export function SourcesPart({
  sources,
  catalog: providedCatalog,
  defaultOpen = false,
  compact = false,
}: SourcesPartProps) {
  const [open, setOpen] = useState(defaultOpen);
  const listId = useId();

  const catalog = useMemo(
    () => providedCatalog ?? buildCitationCatalog(sources),
    [providedCatalog, sources],
  );

  if (catalog.entries.length === 0) return null;

  const totalCount = catalog.entries.length;
  const isLibraryOnly = catalog.entries.every(
    (entry) => entry.kind === 'document' || entry.host === 'doi.org',
  );
  const HeaderIcon = isLibraryOnly
    ? BookOpen
    : catalog.hasWebSources
      ? Globe
      : FileText;

  return (
    <div className={cn('select-none', open ? 'mt-1 mb-2.5' : compact ? 'my-1' : 'my-1.5')}>
      <Button variant="ghost"
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        className={cn(
          'h-auto font-normal has-[>svg]:px-1.5 inline-flex items-center gap-1.5 max-w-full text-left text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-md py-0.5 px-1.5 -ml-1.5 hover:bg-muted/50 group',
          compact ? 'text-11' : 'text-xs',
        )}
      >
        <HeaderIcon
          className={cn(
            'shrink-0 text-muted-foreground group-hover:text-foreground transition-colors',
            compact ? 'size-3' : 'size-3.5',
          )}
          aria-hidden="true"
        />
        <span className="font-medium text-foreground/90 shrink-0 tabular-nums">
          Read {totalCount} {totalCount === 1 ? 'source' : 'sources'}
        </span>
        {!open && catalog.collapsedSummary && (
          <span className="text-muted-foreground truncate max-w-[34ch]">
            · {catalog.collapsedSummary}
          </span>
        )}
        <ChevronRight
          className={cn(
            'text-muted-foreground/60 group-hover:text-muted-foreground transition-transform motion-reduce:transition-none shrink-0',
            compact ? 'size-3' : 'size-3.5',
            open && 'rotate-90',
          )}
          aria-hidden="true"
        />
      </Button>

      {open && (
        <div
          id={listId}
          className="mt-1 max-h-60 overflow-y-auto divide-y divide-border/50 pr-1"
        >
          {catalog.entries.map((entry) => {
            if (entry.kind === 'web') {
              return (
                <a
                  key={entry.key}
                  href={entry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 px-2 py-1.5 rounded-md text-xs text-foreground/85 hover:text-foreground hover:bg-muted/50 transition-colors min-w-0 outline-none focus-visible:ring-1 focus-visible:ring-ring group/src"
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-muted text-muted-foreground group-hover/src:bg-foreground/10 group-hover/src:text-foreground text-11 font-medium tabular-nums leading-none shrink-0 transition-colors">
                      {entry.number}
                    </span>
                    <span className="truncate font-medium">{entry.title}</span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0 text-11 text-muted-foreground">
                    <span className="font-mono truncate max-w-[22ch]">
                      {entry.origin}
                    </span>
                    {entry.year && (
                      <span className="font-mono tabular-nums">
                        · {entry.year}
                      </span>
                    )}
                    <ArrowUpRight
                      className="size-3 shrink-0 text-muted-foreground/60 group-hover/src:text-foreground transition-colors"
                      aria-hidden="true"
                    />
                  </span>
                </a>
              );
            }

            const pageSuffix = formatPageSuffix(entry.pages);
            return entry.excerpts.length > 0 ? (
              <Popover key={entry.key}>
                <PopoverTrigger asChild>
                  <Button variant="ghost"
                    type="button"
                    className="h-auto font-normal w-full flex items-center justify-between gap-3 px-2 py-1.5 rounded-md text-xs text-left text-foreground/85 hover:text-foreground hover:bg-muted/50 data-[state=open]:bg-muted/60 data-[state=open]:text-foreground transition-colors min-w-0 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring group/src"
                  >
                    <span className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-muted text-muted-foreground group-hover/src:bg-foreground/10 group-hover/src:text-foreground text-11 font-medium tabular-nums leading-none shrink-0 transition-colors">
                        {entry.number}
                      </span>
                      <span className="truncate font-medium">
                        {entry.label}
                      </span>
                    </span>
                    {pageSuffix && (
                      <span className="shrink-0 font-mono tabular-nums text-11 text-muted-foreground">
                        {pageSuffix}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  side="bottom"
                  align="start"
                  className="w-96 max-w-[90vw] p-0 overflow-hidden"
                >
                  <div className="px-3 py-2 border-b border-border bg-secondary/40 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground/85 truncate min-w-0">
                      {entry.label}
                    </span>
                    {entry.excerpts.length > 1 && (
                      <span className="text-11 text-muted-foreground shrink-0 tabular-nums">
                        {entry.excerpts.length} excerpts
                      </span>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-border/60">
                    {entry.excerpts.map((excerpt, exIdx) => {
                      const prevPage =
                        exIdx > 0 ? entry.excerpts[exIdx - 1]?.page : undefined;
                      const showPageHeader =
                        excerpt.page !== undefined && excerpt.page !== prevPage;
                      return (
                        <div key={exIdx} className="px-3 py-2.5 space-y-1">
                          {showPageHeader && (
                            <p className="text-11 font-medium text-foreground/80 tabular-nums">
                              Page {excerpt.page}
                            </p>
                          )}
                          <p className="text-xs leading-relaxed text-muted-foreground whitespace-pre-line break-words">
                            {formatExcerptSnippet(excerpt.snippet)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            ) : (
              <div
                key={entry.key}
                className="flex items-center justify-between gap-3 px-2 py-1.5 text-xs text-foreground/85 min-w-0"
              >
                <span className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-muted text-muted-foreground text-11 font-medium tabular-nums leading-none shrink-0">
                    {entry.number}
                  </span>
                  <span className="truncate font-medium">{entry.label}</span>
                </span>
                {pageSuffix && (
                  <span className="shrink-0 font-mono tabular-nums text-11 text-muted-foreground">
                    {pageSuffix}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
