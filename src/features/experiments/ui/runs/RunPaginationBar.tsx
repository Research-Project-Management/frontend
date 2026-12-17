'use client';

import React, { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';

interface RunPaginationBarProps {
  loadedCount: number;
  totalRuns: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
}

export function RunPaginationBar({
  loadedCount,
  totalRuns,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
}: RunPaginationBarProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMore();
        }
      },
      { rootMargin: '120px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, onLoadMore]);

  if (!hasNextPage && !isFetchingNextPage) {
    return null;
  }

  return (
    <div
      ref={sentinelRef}
      className="flex h-10 items-center justify-between gap-3 border-t border-border bg-background pl-4 pr-16 text-12 text-muted-foreground shrink-0"
    >
      <span className="tabular-nums">
        {loadedCount} of {totalRuns}
      </span>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={isFetchingNextPage}
        onClick={onLoadMore}
        aria-label={isFetchingNextPage ? 'Loading more runs' : 'Load more runs'}
        className="h-7 px-2.5 text-12 text-foreground/80 hover:text-foreground"
      >
        {isFetchingNextPage && (
          <Loader2 className="mr-1.5 size-3.5 animate-spin" strokeWidth={1.5} />
        )}
        {isFetchingNextPage ? 'Loading...' : 'Load more'}
      </Button>
    </div>
  );
}
