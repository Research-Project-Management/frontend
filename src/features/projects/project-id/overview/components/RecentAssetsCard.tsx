'use client';

import React from 'react';
import Link from 'next/link';
import { BookOpen, FileText } from 'lucide-react';
import { formatRelativeTime } from '@/shared/lib/utils';
import type {
  OverviewLibraryItem,
  OverviewPageItem,
} from '../types/overview.types';

interface RecentAssetsCardProps {
  projectId: string;
  recentPages: readonly OverviewPageItem[];
  recentLibraryItems: readonly OverviewLibraryItem[];
}

export function RecentAssetsCard({
  projectId,
  recentPages,
  recentLibraryItems,
}: RecentAssetsCardProps) {
  return (
    <section
      aria-label="Recent assets"
      className="grid grid-cols-1 md:grid-cols-2 gap-3"
    >
      {/* Recent Pages */}
      <div className="rounded-md border border-border bg-card p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-13 font-semibold tracking-tight text-foreground">
            Recent pages
          </h2>
          <Link
                href={`/projects/${projectId}/writing`}
            className="text-11 font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            View all
          </Link>
        </div>

        {recentPages.length === 0 ? (
          <p className="py-5 text-center text-12 text-muted-foreground">
            No pages yet
          </p>
        ) : (
          <div className="divide-y divide-border/60">
            {recentPages.map((page) => (
              <Link
                key={page.id}
                href={`/projects/${projectId}/writing/${page.id}`}
                className="py-2 first:pt-0.5 last:pb-0 flex items-center justify-between gap-2 group outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-sm"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <FileText
                    className="size-3.5 text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-12 font-medium text-foreground group-hover:text-primary transition-colors truncate">
                    {page.title}
                  </span>
                </span>
                <span className="text-11 text-muted-foreground tabular-nums shrink-0">
                  {formatRelativeTime(page.updatedAt)}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent Library Items */}
      <div className="rounded-md border border-border bg-card p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-13 font-semibold tracking-tight text-foreground">
            Recent library
          </h2>
          <Link
            href="/library"
            className="text-11 font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            View all
          </Link>
        </div>

        {recentLibraryItems.length === 0 ? (
          <p className="py-5 text-center text-12 text-muted-foreground">
            No library items yet
          </p>
        ) : (
          <div className="divide-y divide-border/60">
            {recentLibraryItems.map((item) => (
              <Link
                key={item.id}
                href={`/library?itemId=${item.id}`}
                className="py-2 first:pt-0.5 last:pb-0 flex items-center justify-between gap-2 group outline-none focus-visible:ring-1 focus-visible:ring-primary rounded-sm"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <BookOpen
                    className="size-3.5 text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-12 font-medium text-foreground group-hover:text-primary transition-colors truncate">
                    {item.title}
                  </span>
                </span>
                {item.year && (
                  <span className="text-11 text-muted-foreground tabular-nums shrink-0">
                    {item.year}
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
