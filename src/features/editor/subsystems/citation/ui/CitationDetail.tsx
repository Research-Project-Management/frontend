'use client';

import React from 'react';
import { ExternalLink } from 'lucide-react';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import type { BibEntry } from '@/features/editor/domain/latex/bib-parser';
import {
  formatCitationTypeBadge,
  buildSafeDoiLink,
  isSafeHttpUrl,
} from '../model/formatter';

export interface CitationDetailPaneProps {
  entry: BibEntry | null;
}

export function CitationDetailPane({ entry }: CitationDetailPaneProps) {
  if (!entry) {
    return (
      <aside className="hidden lg:flex lg:w-[300px] xl:w-[380px] max-w-[36%] shrink-0 min-w-0 flex-col items-center justify-center border-l border-border bg-muted/10 px-6 text-center select-none">
        <WorkspaceEmptyState
          variant="citations"
          isCompact
          title="No reference selected"
          description="Select a reference to preview details."
        />
      </aside>
    );
  }

  const venue = entry.journal || entry.booktitle || entry.publisher;
  const typeLabel = entry.type ? formatCitationTypeBadge(entry.type) : '';
  const authors =
    entry.authors && entry.authors.length > 0
      ? entry.authors.join(', ')
      : entry.author || '';
  const metaSummary = [entry.year, typeLabel].filter(Boolean).join(' · ');

  return (
    <aside className="hidden lg:flex lg:w-[300px] xl:w-[380px] max-w-[36%] shrink-0 min-w-0 flex-col border-l border-border bg-background overflow-y-auto overflow-x-hidden">
      <div className="p-4 xl:p-5 space-y-4 min-w-0">
        <div className="space-y-1.5">
          <h3 className="text-[0.9375rem] font-semibold text-foreground leading-snug">
            {entry.title || entry.key}
          </h3>
          {authors && (
            <p className="text-xs text-muted-foreground leading-relaxed">
              {authors}
            </p>
          )}
          {metaSummary && (
            <p className="text-xs text-muted-foreground/90 tabular-nums">
              {metaSummary}
            </p>
          )}
        </div>

        <dl className="space-y-2 text-xs">
          {venue && (
            <div className="grid grid-cols-[72px_1fr] gap-2 items-baseline">
              <dt className="text-muted-foreground">Venue</dt>
              <dd className="text-foreground leading-snug">{venue}</dd>
            </div>
          )}

          <div className="grid grid-cols-[72px_1fr] gap-2 items-baseline">
            <dt className="text-muted-foreground">Cite key</dt>
            <dd className="min-w-0">
              <span className="inline-block rounded-sm border border-border/60 bg-muted/60 px-1.5 py-0.5 font-mono text-11 text-foreground select-text break-all">
                {entry.key}
              </span>
            </dd>
          </div>

          {entry.doi && (() => {
            const { cleanDoi, href } = buildSafeDoiLink(entry.doi);
            if (!cleanDoi) return null;
            return (
              <div className="grid grid-cols-[72px_1fr] gap-2 items-baseline">
                <dt className="text-muted-foreground">DOI</dt>
                <dd className="min-w-0">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-sm border border-border/60 bg-muted/60 px-1.5 py-0.5 font-mono text-11 text-foreground hover:underline break-all"
                    >
                      <span>{cleanDoi}</span>
                      <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                    </a>
                  ) : (
                    <span className="inline-block rounded-sm border border-border/60 bg-muted/60 px-1.5 py-0.5 font-mono text-11 text-foreground break-all">
                      {cleanDoi}
                    </span>
                  )}
                </dd>
              </div>
            );
          })()}

          {!entry.doi && entry.url && isSafeHttpUrl(entry.url) && (
            <div className="grid grid-cols-[72px_1fr] gap-2 items-baseline">
              <dt className="text-muted-foreground">Link</dt>
              <dd className="min-w-0">
                <a
                  href={entry.url.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline break-all"
                >
                  <span className="truncate max-w-full">{entry.url.trim()}</span>
                  <ExternalLink className="size-3 shrink-0" />
                </a>
              </dd>
            </div>
          )}
        </dl>

        {entry.abstract && (
          <div className="pt-3.5 border-t border-border/70">
            <p className="text-xs font-medium text-foreground mb-1.5">
              Abstract
            </p>
            <p className="text-xs text-muted-foreground leading-[1.6]">
              {entry.abstract}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
