'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, FileText } from 'lucide-react';
import { cn, formatRelativeTime } from '@/shared/lib/utils';
import type {
  OverviewLibraryItem,
  OverviewPageItem,
} from '../types/overview.types';

interface RecentAssetsCardProps {
  projectId: string;
  recentPages: readonly OverviewPageItem[];
  recentLibraryItems: readonly OverviewLibraryItem[];
}

type RecentFilter = 'all' | 'writing' | 'library';

export function RecentAssetsCard({
  projectId,
  recentPages,
  recentLibraryItems,
}: RecentAssetsCardProps) {
  const [filter, setFilter] = useState<RecentFilter>('all');

  const items = useMemo(() => {
    const writingItems = recentPages.map((page) => ({
      id: `writing-${page.id}`,
      kind: 'writing' as const,
      title: page.title || 'Untitled',
      href: `/projects/${projectId}/writing/${page.id}`,
      updatedAt: page.updatedAt,
    }));
    const libraryItems = recentLibraryItems.map((item) => ({
      id: `library-${item.id}`,
      kind: 'library' as const,
      title: item.title || 'Untitled',
      href: `/library`,
      updatedAt: (item as { updatedAt?: string; createdAt?: string }).updatedAt ?? (item as { createdAt?: string }).createdAt ?? '',
    }));

    if (filter === 'writing') return writingItems;
    if (filter === 'library') return libraryItems;

    return [...writingItems, ...libraryItems].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  }, [filter, projectId, recentLibraryItems, recentPages]);

  const viewAllHref =
    filter === 'library' ? '/library' : `/projects/${projectId}/writing`;

  return (
    <section
      aria-label="Research assets"
      className="rounded-md border border-border bg-card p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-13 font-semibold tracking-tight text-foreground">
            Research assets
          </h2>
          <div className="flex items-center gap-1" role="tablist" aria-label="Filter recent items">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'writing', label: 'Writing' },
                { key: 'library', label: 'Library' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                onClick={() => setFilter(tab.key)}
                className={cn(
                  'px-2 py-0.5 rounded text-11 font-medium transition-colors cursor-pointer',
                  filter === tab.key
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <Link
          href={viewAllHref}
          aria-label="View all"
          className="text-11 font-medium text-muted-foreground hover:text-foreground transition-colors shrink-0"
        >
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="py-5 text-center text-12 text-muted-foreground">
          {filter === 'writing'
            ? 'No writing items yet'
            : filter === 'library'
              ? 'No library items yet'
              : 'No recent items yet'}
        </p>
      ) : (
        <div className="divide-y divide-border/60">
          {items.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="py-2 first:pt-0.5 last:pb-0 flex items-center justify-between gap-2 group outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-sm"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                {item.kind === 'writing' ? (
                  <FileText
                    className="size-3.5 text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <BookOpen
                    className="size-3.5 text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="text-12 font-medium text-foreground group-hover:text-primary transition-colors truncate">
                  {item.title}
                </span>
              </span>
              <span className="text-11 text-muted-foreground tabular-nums shrink-0">
                {formatRelativeTime(item.updatedAt)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
