'use client';

import React from 'react';
import { ExternalLink } from 'lucide-react';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import { normalizeAuthors } from '@/features/library/core/view-models/library.view-model';
import type { Item } from '@/features/library/types/core.types';

interface ImportPersonalDetailPaneProps {
  item: Item | null;
}

const ITEM_TYPE_LABELS: Record<string, string> = {
  journalArticle: 'Journal Article',
  conferencePaper: 'Conference Paper',
  preprint: 'Preprint',
  book: 'Book',
  bookSection: 'Book Chapter',
  thesis: 'Thesis',
  report: 'Report',
  webpage: 'Web Page',
  dataset: 'Dataset',
  software: 'Software',
  manuscript: 'Manuscript',
};

function formatItemTypeLabel(raw?: string): string {
  if (!raw) return '';
  if (ITEM_TYPE_LABELS[raw]) return ITEM_TYPE_LABELS[raw];
  return raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildSafeDoiHref(rawDoi?: string): { cleanDoi: string; href: string | null } {
  if (!rawDoi) return { cleanDoi: '', href: null };
  const cleaned = rawDoi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '');
  if (!cleaned) return { cleanDoi: '', href: null };
  return {
    cleanDoi: cleaned,
    href: `https://doi.org/${encodeURIComponent(cleaned).replace(/%2F/gi, '/')}`,
  };
}

function isSafeExternalUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (_err) {
    // Ignore invalid URL
    return false;
  }
}

export function ImportPersonalDetailPane({ item }: ImportPersonalDetailPaneProps) {
  if (!item) {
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

  const venue = item.publicationTitle || item.publisher || item.venue || '';
  const typeLabel = formatItemTypeLabel(item.itemType);
  const authorsList = normalizeAuthors(item);
  const authors = authorsList.join(', ');
  const metaSummary = [item.year ? String(item.year) : '', typeLabel]
    .filter(Boolean)
    .join(' · ');
  const { cleanDoi, href: doiHref } = buildSafeDoiHref(item.doi);
  const hasSafeUrl = !cleanDoi && isSafeExternalUrl(item.url);

  return (
    <aside className="hidden lg:flex lg:w-[300px] xl:w-[380px] max-w-[36%] shrink-0 min-w-0 flex-col border-l border-border bg-background overflow-y-auto overflow-x-hidden">
      <div className="p-4 xl:p-5 space-y-4 min-w-0">
        <div className="space-y-1.5">
          <h3 className="text-[0.9375rem] font-semibold text-foreground leading-snug">
            {item.title || 'Untitled Reference'}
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

        {(venue || item.citationKey || cleanDoi || hasSafeUrl) && (
          <dl className="space-y-2 text-xs">
            {venue && (
              <div className="grid grid-cols-[72px_1fr] gap-2 items-baseline">
                <dt className="text-muted-foreground">Venue</dt>
                <dd className="text-foreground leading-snug">{venue}</dd>
              </div>
            )}

            {item.citationKey && (
              <div className="grid grid-cols-[72px_1fr] gap-2 items-baseline">
                <dt className="text-muted-foreground">Cite key</dt>
                <dd className="min-w-0">
                  <span className="inline-block rounded-sm border border-border/60 bg-muted/60 px-1.5 py-0.5 font-mono text-11 text-foreground select-text break-all">
                    {item.citationKey}
                  </span>
                </dd>
              </div>
            )}

            {cleanDoi && (
              <div className="grid grid-cols-[72px_1fr] gap-2 items-baseline">
                <dt className="text-muted-foreground">DOI</dt>
                <dd className="min-w-0">
                  {doiHref ? (
                    <a
                      href={doiHref}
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
            )}

            {hasSafeUrl && item.url && (
              <div className="grid grid-cols-[72px_1fr] gap-2 items-baseline">
                <dt className="text-muted-foreground">Link</dt>
                <dd className="min-w-0">
                  <a
                    href={item.url.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline break-all"
                  >
                    <span className="truncate max-w-full">{item.url.trim()}</span>
                    <ExternalLink className="size-3 shrink-0" />
                  </a>
                </dd>
              </div>
            )}
          </dl>
        )}

        {item.abstractNote && (
          <div className="pt-3.5 border-t border-border/70">
            <p className="text-xs font-medium text-foreground mb-1.5">
              Abstract
            </p>
            <p className="text-xs text-muted-foreground leading-[1.6]">
              {item.abstractNote}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
