'use client';

import React, { useState, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  FileText,
  ArrowUp,
  ArrowDown,
  MoreHorizontal,
  ExternalLink,
  Pencil,
  Link2,
  Copy,
  Archive,
  Trash2,
  Star,
  Pin,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/components/ui/alert-dialog';
import { usePageActions } from '@/features/pages/hooks/use-page';
import type { Page, PageStatus } from '@/features/pages/types/page.types';
import { buildPageEditorHref, copyPageLink } from '@/features/pages/utils/page-url';
import { formatDate, cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';

interface ListViewProps {
  pages: Page[];
  isProjectMode?: boolean;
  needsReviewPageIds?: Set<string>;
  pinnedPageIds?: Set<string>;
  onTogglePin?: (pageId: string, isPinned: boolean) => void;
  onEdit?: (page: Page) => void;
  starredPageIds?: Set<string>;
  onToggleStar?: (pageId: string, isStarred: boolean) => void;
  onToggleArchive?: (pageId: string, currentStatus?: PageStatus) => void;
}

export const ListView = React.memo(function ListView({
  pages,
  isProjectMode = false,
  needsReviewPageIds,
  pinnedPageIds,
  onTogglePin,
  onEdit,
  starredPageIds,
  onToggleStar,
  onToggleArchive,
}: ListViewProps) {
  const router = useRouter();
  const params = useParams<{ projectId?: string }>();
  const [sortColumn, setSortColumn] = useState<'title' | 'author' | 'updatedAt' | 'status'>('updatedAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [pendingDeletePage, setPendingDeletePage] = useState<{ id: string; title: string } | null>(null);
  const {
    deletePage,
    duplicatePage,
    updateStatus,
    rememberPreArchiveStatus,
    consumeRestoreStatus,
  } = usePageActions();

  const handleSort = (column: 'title' | 'author' | 'updatedAt' | 'status') => {
    if (sortColumn === column) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(column);
      setSortDirection(column === 'title' ? 'asc' : 'desc');
    }
  };

  const renderSortIndicator = (key: string) => {
    if (sortColumn !== key) return null;
    return sortDirection === 'asc' ? (
      <ArrowUp className="size-3 text-foreground shrink-0" strokeWidth={1.8} />
    ) : (
      <ArrowDown className="size-3 text-foreground shrink-0" strokeWidth={1.8} />
    );
  };

  const sortedPages = useMemo(() => {
    const dir = sortDirection === 'asc' ? 1 : -1;
    const keyed = pages.map((page) => {
      let sortKey: string | number;
      if (sortColumn === 'title') {
        sortKey = page.title?.toLowerCase() || '';
      } else if (sortColumn === 'author') {
        sortKey = page.author?.name?.toLowerCase() || '';
      } else if (sortColumn === 'status') {
        sortKey = page.status || 'draft';
      } else {
        const parsed = page.updatedAt ? Date.parse(page.updatedAt) : 0;
        sortKey = Number.isNaN(parsed) ? 0 : parsed;
      }
      return { page, sortKey };
    });
    keyed.sort((a, b) => {
      if (a.sortKey < b.sortKey) return -dir;
      if (a.sortKey > b.sortKey) return dir;
      return 0;
    });
    return keyed.map((entry) => entry.page);
  }, [pages, sortColumn, sortDirection]);

  const handleToggleArchive = (pageId: string, currentStatus?: PageStatus) => {
    if (onToggleArchive) {
      onToggleArchive(pageId, currentStatus);
      return;
    }
    const isArchived = currentStatus === 'archived';
    if (!isArchived) {
      rememberPreArchiveStatus(pageId, currentStatus);
    }
    updateStatus.mutate({
      pageId,
      status: isArchived ? consumeRestoreStatus(pageId) : 'archived',
    });
  };

  const handleDelete = (pageId: string, pageTitle: string) => {
    setPendingDeletePage({ id: pageId, title: pageTitle });
  };

  return (
    <>
    <div className="flex-1 w-full overflow-x-auto select-none scrollbar-none pb-8 touch-pan-x">
      <table className="w-full min-w-[780px] table-fixed text-left border-collapse">
        {/* Proportions: 46% Title | 10% Status | 15% Author | 15% Labels | 10% Updated | 4% Actions */}
        <colgroup>
          <col style={{ width: isProjectMode ? '38%' : '48%' }} />
          <col style={{ width: isProjectMode ? '12%' : '16%' }} />
          {isProjectMode && <col style={{ width: '15%' }} />}
          <col style={{ width: isProjectMode ? '17%' : '20%' }} />
          <col style={{ width: isProjectMode ? '14%' : '12%' }} />
          <col style={{ width: '4%' }} />
        </colgroup>

        <thead className="sticky top-0 z-10 bg-background select-none">
          <tr className="h-8 text-foreground font-medium text-12">
            {/* Title */}
            <th
              tabIndex={0}
              aria-sort={sortColumn === 'title' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              onClick={() => handleSort('title')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSort('title');
                }
              }}
              className="px-4 min-w-[260px] h-8 py-0 align-middle font-medium cursor-pointer text-foreground select-none text-left bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
            >
              <div className="flex items-center gap-1.5">
                <span>Page</span>
                {renderSortIndicator('title')}
              </div>
            </th>

            {/* Status */}
            <th
              tabIndex={0}
              aria-sort={sortColumn === 'status' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              onClick={() => handleSort('status')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSort('status');
                }
              }}
              className="px-3 min-w-[100px] h-8 py-0 align-middle font-medium cursor-pointer text-foreground select-none text-left bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
            >
              <div className="flex items-center gap-1.5">
                <span>Status</span>
                {renderSortIndicator('status')}
              </div>
            </th>

            {isProjectMode && (
            <th
              tabIndex={0}
              aria-sort={sortColumn === 'author' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              onClick={() => handleSort('author')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSort('author');
                }
              }}
              className="px-3 min-w-[140px] h-8 py-0 align-middle font-medium cursor-pointer text-foreground select-none text-left bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
            >
              <div className="flex items-center gap-1.5">
                <span>Last edited by</span>
                {renderSortIndicator('author')}
              </div>
            </th>
            )}

            {/* Labels */}
            <th className="px-3 min-w-[180px] h-8 py-0 align-middle font-medium text-foreground select-none text-left bg-background border-b border-border">
              <span>Labels</span>
            </th>

            {/* Updated Date */}
            <th
              tabIndex={0}
              aria-sort={sortColumn === 'updatedAt' ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
              onClick={() => handleSort('updatedAt')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSort('updatedAt');
                }
              }}
              className="px-3 min-w-[110px] h-8 py-0 align-middle font-medium cursor-pointer text-foreground select-none text-right bg-background border-b border-border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-inset"
            >
              <div className="flex items-center justify-end gap-1.5">
                <span>Updated</span>
                {renderSortIndicator('updatedAt')}
              </div>
            </th>

            {/* Actions Header */}
            <th className="px-2 min-w-[44px] h-8 py-0 align-middle text-right bg-background border-b border-border" />
          </tr>
        </thead>

        <tbody className="divide-y divide-border">
          {sortedPages.map((page) => {
            const linkHref = buildPageEditorHref(page, params?.projectId ?? null);
            const labels = page.labels ?? [];
            const authorName = page.author?.name;
            const isArchived = page.status === 'archived';
            const isReady = page.status === 'ready';
            const displayStatus = isArchived
              ? 'Archived'
              : isReady
                ? 'Ready'
                : 'Draft';

            return (
              <tr
                key={page.id}
                role="link"
                tabIndex={0}
                onMouseEnter={() => router.prefetch(linkHref)}
                onFocus={() => router.prefetch(linkHref)}
                onClick={() => router.push(linkHref)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    router.push(linkHref);
                  }
                }}
                className="cursor-pointer group select-none text-13 h-8 hover:bg-muted outline-none focus-visible:bg-muted focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
              >
                {/* 1. Title Column */}
                <td className="px-4 h-8 py-0 align-middle min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                    <span className="truncate text-13 font-normal text-foreground">
                      {page.title}
                    </span>
                  </div>
                </td>

                {/* 2. Status Column */}
                <td className="px-3 h-8 py-0 align-middle">
                  <div className="inline-flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-12 text-foreground min-w-0">
                      <span
                        className={cn(
                          'size-1.5 rounded-full shrink-0',
                          isArchived
                            ? 'bg-muted-foreground/60'
                            : isReady
                              ? 'bg-success'
                              : 'bg-warning',
                        )}
                      />
                      <span className="truncate">{displayStatus}</span>
                    </span>
                    {isProjectMode && needsReviewPageIds?.has(page.id) && (
                      <span className="text-11 text-warning shrink-0">Needs review</span>
                    )}
                  </div>
                </td>

                {/* 3. Project-only contributor column */}
                {isProjectMode && <td className="px-3 h-8 py-0 align-middle truncate font-normal">
                  <div className="flex items-center gap-2 min-w-0">
                    {authorName?.trim() ? (
                      <>
                        {page.author?.avatar ? (
                          <img
                            src={page.author.avatar}
                            alt={authorName.trim()}
                            className="size-5 rounded-full object-cover shrink-0 ring-1 ring-border/50"
                          />
                        ) : (
                          <span className="size-5 rounded-full bg-muted text-muted-foreground ring-1 ring-border/50 text-11 font-mono font-medium flex items-center justify-center shrink-0">
                            {authorName.trim().charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className="truncate text-12 text-foreground font-normal">
                          {authorName.trim()}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted-foreground/40 text-12 font-normal">—</span>
                    )}
                  </div>
                </td>}

                {/* 4. Labels Column */}
                <td className="px-3 h-8 py-0 align-middle">
                  <div className="flex items-center justify-between gap-1.5 min-w-0 overflow-hidden">
                    {labels.length > 0 ? (
                      (() => {
                        const first = labels[0];
                        const labelObj = typeof first === 'object' && first !== null ? first : null;
                        const labelName = labelObj?.name || (typeof first === 'string' ? first : '');
                        const labelColor = labelObj?.color || 'var(--primary)';
                        return (
                          <>
                            <span className="inline-flex items-center gap-1.5 min-w-0 text-12 text-foreground">
                              <span
                                className="size-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: labelColor }}
                              />
                              <span className="truncate">{labelName}</span>
                            </span>
                            {labels.length > 1 && (
                              <span className="text-11 font-mono text-muted-foreground tabular-nums shrink-0">
                                +{labels.length - 1}
                              </span>
                            )}
                          </>
                        );
                      })()
                    ) : (
                      <span className="text-muted-foreground/40 text-12 font-normal">—</span>
                    )}
                  </div>
                </td>

                {/* 5. Updated Column */}
                <td className="px-3 h-8 py-0 align-middle text-right text-12 font-mono tabular-nums text-foreground font-normal whitespace-nowrap">
                  {page.updatedAt ? formatDate(page.updatedAt) : '—'}
                </td>

                {/* 6. Actions Column */}
                <td className="px-2 h-8 py-0 align-middle text-right">
                  <div
                    className="flex items-center justify-end gap-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onToggleStar && (
                      <Button variant="ghost" size="icon"
                        type="button"
                        aria-pressed={starredPageIds?.has(page.id) ?? false}
                        onClick={() =>
                          onToggleStar(page.id, !(starredPageIds?.has(page.id) ?? false))
                        }
                        aria-label={
                          starredPageIds?.has(page.id)
                            ? `Unstar ${page.title}`
                            : `Star ${page.title}`
                        }
                        className={cn(
                          'p-0 size-7 rounded-md flex items-center justify-center transition-colors outline-none focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-ring cursor-pointer',
                          starredPageIds?.has(page.id)
                            ? 'text-warning opacity-100'
                            : 'text-muted-foreground opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:text-foreground hover:bg-muted',
                        )}
                      >
                        <Star
                          className={cn(
                            'size-3.5 shrink-0',
                            starredPageIds?.has(page.id) && 'fill-current',
                          )}
                          strokeWidth={1.5}
                        />
                      </Button>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon"
                          type="button"
                          className="p-0 relative size-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted opacity-100 sm:opacity-0 sm:group-hover:opacity-100 data-[state=open]:opacity-100 data-[state=open]:bg-muted data-[state=open]:text-foreground transition-colors outline-none focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-ring cursor-pointer before:absolute before:-inset-2 md:before:hidden"
                          aria-label={`Options for ${page.title}`}
                        >
                          <MoreHorizontal className="size-3.5 shrink-0" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        onClick={(e) => e.stopPropagation()}
                        className="w-48 text-12 shadow-overlay"
                      >
                        <DropdownMenuItem
                          onSelect={() => router.push(linkHref)}
                          className="cursor-pointer gap-2 text-12"
                        >
                          <ExternalLink className="size-3.5 text-muted-foreground" />
                          <span>Open page</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => onEdit?.(page)}
                          className="cursor-pointer gap-2 text-12"
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                          <span>Edit details</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => {
                            void copyPageLink(linkHref);
                          }}
                          className="cursor-pointer gap-2 text-12"
                        >
                          <Link2 className="size-3.5 text-muted-foreground" />
                          <span>Copy link</span>
                        </DropdownMenuItem>
                        {onTogglePin && (
                          <DropdownMenuItem
                            onSelect={() =>
                              onTogglePin(page.id, !(pinnedPageIds?.has(page.id) ?? false))
                            }
                            className="cursor-pointer gap-2 text-12"
                          >
                            <Pin className="size-3.5 text-muted-foreground" />
                            <span>
                              {pinnedPageIds?.has(page.id) ? 'Unpin from sidebar' : 'Pin to sidebar'}
                            </span>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onSelect={() => duplicatePage.mutate(page.id)}
                          className="cursor-pointer gap-2 text-12"
                        >
                          <Copy className="size-3.5 text-muted-foreground" />
                          <span>Duplicate</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => handleToggleArchive(page.id, page.status)}
                          className="cursor-pointer gap-2 text-12"
                        >
                          <Archive className="size-3.5 text-muted-foreground" />
                          <span>{isArchived ? 'Restore page' : 'Archive page'}</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => handleDelete(page.id, page.title)}
                          className="cursor-pointer gap-2 text-12 text-destructive focus:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                          <span>Move to trash</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>

    {pendingDeletePage && (
      <AlertDialog
        open={Boolean(pendingDeletePage)}
        onOpenChange={(open) => !open && setPendingDeletePage(null)}
      >
        <AlertDialogContent onClick={(e) => e.stopPropagation()} className="w-[95vw] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Move page to Trash?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              <span className="font-medium text-foreground">&ldquo;{pendingDeletePage.title}&rdquo;</span> will be moved to Trash and can be restored anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel size="sm" className="h-8 text-xs cursor-pointer">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              size="sm"
              className="h-8 text-xs cursor-pointer"
              onClick={() => {
                deletePage.mutate(pendingDeletePage.id);
                setPendingDeletePage(null);
              }}
            >
              Move to Trash
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    )}
    </>
  );
});

export default ListView;
