'use client';

import React, { useState, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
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
import { WRITING_DOCUMENT_TYPE_LABELS, WRITING_DOCUMENT_TYPE_UNCLASSIFIED_LABEL, type Page, type PageStatus } from '@/features/pages/types/page.types';
import { buildPageEditorHref, copyPageLink } from '@/features/pages/utils/page-url';
import { formatDate, cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';

interface CardProps {
  page: Page;
  isProjectMode?: boolean;
  needsReview?: boolean;
  isPinned?: boolean;
  onTogglePin?: (pageId: string, isPinned: boolean) => void;
  onEdit?: (page: Page) => void;
  isStarred?: boolean;
  onToggleStar?: (pageId: string, isStarred: boolean) => void;
  onDeletePage?: (pageId: string) => void;
  onDuplicatePage?: (pageId: string) => void;
  onToggleArchive?: (pageId: string, currentStatus?: PageStatus) => void;
}

function extractSnippet(content?: unknown): string | null {
  if (!content) return null;
  const rawText =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.filter((item): item is string => typeof item === 'string').join(' ')
        : typeof content === 'object' &&
            content !== null &&
            'text' in content &&
            typeof content.text === 'string'
          ? content.text
          : '';
  if (!rawText) return null;

  // Clean LaTeX syntax for human-readable abstract preview
  const cleaned = rawText
    .replace(/\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/i, '$1')
    .replace(/%.*$/gm, '')
    .replace(/\\[a-zA-Z]+(\[[^\]]*\])?(\{[^}]*\})?/g, (match: string) => {
      const argMatch = match.match(/\{([^}]*)\}/);
      return argMatch ? argMatch[1] : ' ';
    })
    .replace(/[\\{}$_#^~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned.length > 0 ? (cleaned.length > 110 ? cleaned.slice(0, 110) + '…' : cleaned) : null;
}

export const Card = React.memo(function Card({
  page,
  isProjectMode = false,
  needsReview = false,
  isPinned = false,
  onTogglePin,
  onEdit,
  isStarred = false,
  onToggleStar,
  onDeletePage,
  onDuplicatePage,
  onToggleArchive,
}: CardProps) {
  const router = useRouter();
  const params = useParams<{ projectId?: string }>();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const linkHref = buildPageEditorHref(page, params?.projectId ?? null);
  const thumbnailUrl = page.thumbnail || page.pdfThumbnail;
  const authorName = page.author?.name;
  const snippet = useMemo(
    () => page.description || extractSnippet(page.content),
    [page.description, page.content]
  );
  const isArchived = page.status === 'archived';
  const labels = page.labels ?? [];

  const handleCopyLink = () => {
    setIsMenuOpen(false);
    void copyPageLink(linkHref);
  };

  const handleDuplicate = () => {
    setIsMenuOpen(false);
    onDuplicatePage?.(page.id);
  };

  const handleToggleArchive = () => {
    setIsMenuOpen(false);
    onToggleArchive?.(page.id, page.status);
  };

  const handleDelete = () => {
    setIsMenuOpen(false);
    setConfirmDeleteOpen(true);
  };

  return (
    <>
    <div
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
      className="group/card relative flex flex-col rounded-md border border-border bg-card text-card-foreground hover:border-foreground/30 transition-colors duration-150 cursor-pointer overflow-hidden select-none outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      {/* ── Document cover preview ── */}
      <div className="relative aspect-[16/9] w-full bg-canvas border-b border-border p-3.5 flex flex-col justify-between overflow-hidden select-none">
        {thumbnailUrl ? (
          <img
            src={thumbnailUrl}
            alt={page.title}
            className="w-full h-full object-cover rounded-sm"
          />
        ) : (
          /* Academic Page Sheet Surface (No nested card border or shadow) */
          <div className="w-full h-full flex flex-col justify-between select-none">
            {/* Paper preview surface */}
            <div className="space-y-2">
              <div className="h-1.5 w-3/4 bg-foreground/15 rounded-full" />
              <div className="h-1 w-1/2 bg-foreground/10 rounded-full" />
            </div>

            {/* Paper Dual Column Abstract/Body Simulation */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <div className="h-0.5 w-full bg-muted-foreground/20 rounded-full" />
                <div className="h-0.5 w-5/6 bg-muted-foreground/15 rounded-full" />
                <div className="h-0.5 w-full bg-muted-foreground/20 rounded-full" />
                <div className="h-0.5 w-3/4 bg-muted-foreground/15 rounded-full" />
              </div>
              <div className="space-y-1">
                <div className="h-0.5 w-full bg-muted-foreground/20 rounded-full" />
                <div className="h-0.5 w-4/5 bg-muted-foreground/15 rounded-full" />
                <div className="h-0.5 w-full bg-muted-foreground/20 rounded-full" />
                <div className="h-0.5 w-2/3 bg-muted-foreground/15 rounded-full" />
              </div>
            </div>
          </div>
        )}

        {/* Quick Action Menu Button (Top Right on Hover) */}
        <div
          className={cn(
            "absolute top-2 right-2 transition-opacity z-10",
            isMenuOpen ? "opacity-100" : "opacity-100 sm:opacity-0 sm:group-hover/card:opacity-100"
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon"
                type="button"
                className={cn(
                  "p-0 relative size-6 rounded-md flex items-center justify-center transition-colors cursor-pointer focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none before:absolute before:-inset-2 md:before:hidden",
                  isMenuOpen
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
                aria-label={`Options for ${page.title}`}
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              onClick={(e) => e.stopPropagation()}
              className="w-48 text-12 shadow-overlay"
            >
              <DropdownMenuItem
                onSelect={() => {
                  setIsMenuOpen(false);
                  router.push(linkHref);
                }}
                className="cursor-pointer gap-2 text-12"
              >
                <ExternalLink className="size-3.5 text-muted-foreground" />
                <span>Open page</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setIsMenuOpen(false);
                  onEdit?.(page);
                }}
                className="cursor-pointer gap-2 text-12"
              >
                <Pencil className="size-3.5 text-muted-foreground" />
                <span>Edit details</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={handleCopyLink}
                className="cursor-pointer gap-2 text-12"
              >
                <Link2 className="size-3.5 text-muted-foreground" />
                <span>Copy link</span>
              </DropdownMenuItem>
              {onTogglePin && (
                <DropdownMenuItem
                  onSelect={() => {
                    setIsMenuOpen(false);
                    onTogglePin(page.id, !isPinned);
                  }}
                  className="cursor-pointer gap-2 text-12"
                >
                  <Pin className="size-3.5 text-muted-foreground" />
                  <span>{isPinned ? 'Unpin from sidebar' : 'Pin to sidebar'}</span>
                </DropdownMenuItem>
              )}
              {onDuplicatePage && (
                <DropdownMenuItem
                  onSelect={handleDuplicate}
                  className="cursor-pointer gap-2 text-12"
                >
                  <Copy className="size-3.5 text-muted-foreground" />
                  <span>Duplicate</span>
                </DropdownMenuItem>
              )}
              {onToggleArchive && (
                <DropdownMenuItem
                  onSelect={handleToggleArchive}
                  className="cursor-pointer gap-2 text-12"
                >
                  <Archive className="size-3.5 text-muted-foreground" />
                  <span>{isArchived ? 'Restore page' : 'Archive page'}</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              {onDeletePage && (
                <DropdownMenuItem
                  onSelect={handleDelete}
                  className="cursor-pointer gap-2 text-12 text-destructive focus:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                  <span>Move to trash</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* ── Card Content Body ── */}
      <div className="p-3.5 flex flex-col gap-2 flex-1 justify-between">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h2
              className="font-semibold text-13 leading-snug text-foreground group-hover/card:text-foreground transition-colors line-clamp-1"
              title={page.title}
            >
              {page.title}
            </h2>
            <div className="flex items-center gap-1 shrink-0">
            {onToggleStar && (
              <Button variant="ghost" size="icon"
                type="button"
                aria-pressed={isStarred}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleStar(page.id, !isStarred);
                }}
                aria-label={isStarred ? `Unstar ${page.title}` : `Star ${page.title}`}
                className={cn(
                  'size-auto -m-1 relative shrink-0 p-1 -m-1 rounded-md transition-colors cursor-pointer outline-none focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-ring before:absolute before:-inset-1.5 md:before:hidden',
                  isStarred
                    ? 'text-warning opacity-100'
                    : 'text-muted-foreground opacity-100 sm:opacity-0 sm:group-hover/card:opacity-100 hover:text-foreground',
                )}
              >
                <Star
                  className={cn('size-3.5 shrink-0', isStarred && 'fill-current')}
                  strokeWidth={1.5}
                />
              </Button>
            )}
            </div>
          </div>

          <span className="text-11 text-muted-foreground">
            {page.documentType
              ? WRITING_DOCUMENT_TYPE_LABELS[page.documentType]
              : WRITING_DOCUMENT_TYPE_UNCLASSIFIED_LABEL}
          </span>
          {isProjectMode && needsReview && (
            <span className="text-11 text-warning">Needs review</span>
          )}

          <p className="text-12 text-muted-foreground line-clamp-2 leading-relaxed min-h-[2rem]">
            {snippet || 'No content yet'}
          </p>
        </div>

        {/* Labels / Tags row (single horizontal row, never stacking awkwardly) */}
        {labels.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-hidden flex-nowrap py-0.5">
            {labels.slice(0, 2).map((label, idx) => {
              const labelObj = typeof label === 'object' && label !== null ? label : null;
              const labelId = labelObj?.id || (typeof label === 'string' ? label : `label-${idx}`);
              const labelName = labelObj?.name || (typeof label === 'string' ? label : '');
              const labelColor = labelObj?.color || 'var(--primary)';
              return (
                <span
                  key={labelId}
                  className="inline-flex items-center gap-1 h-5 px-1.5 rounded-sm text-11 font-medium border shrink-0 transition-colors"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${labelColor} 8%, transparent)`,
                    borderColor: `color-mix(in srgb, ${labelColor} 20%, transparent)`,
                    color: labelColor,
                  }}
                  title={labelName}
                >
                  <span className="size-1.5 rounded-full shrink-0" style={{ backgroundColor: labelColor }} />
                  <span className="truncate max-w-[90px]">{labelName}</span>
                </span>
              );
            })}
            {labels.length > 2 && (
              <span className="inline-flex items-center h-5 text-11 font-mono font-medium text-muted-foreground px-1.5 rounded-sm bg-muted border border-border/60 shrink-0">
                +{labels.length - 2}
              </span>
            )}
          </div>
        )}

        {/* Card Footer: project contributor + formatted date */}
        <div className="flex items-center justify-between pt-2 border-t border-border/50 text-11 text-muted-foreground">
          {isProjectMode ? <div className="flex items-center gap-1.5 min-w-0 max-w-[130px]">
            {authorName?.trim() ? (
              <>
                {page.author?.avatar ? (
                  <img
                    src={page.author.avatar}
                    alt={authorName}
                    className="size-4.5 rounded-full object-cover shrink-0 ring-1 ring-border/50"
                  />
                ) : (
                  <span className="size-4.5 rounded-full bg-muted text-muted-foreground ring-1 ring-border/50 text-10 font-mono font-medium flex items-center justify-center shrink-0">
                    {authorName.trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="truncate text-foreground/80 font-medium">{authorName.trim()}</span>
              </>
            ) : (
              <span className="text-muted-foreground/60">—</span>
            )}
          </div> : <span />}

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-11 tabular-nums text-muted-foreground shrink-0">
              {page.updatedAt ? formatDate(page.updatedAt) : '—'}
            </span>
          </div>
        </div>
      </div>
    </div>

    {confirmDeleteOpen && (
      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent onClick={(e) => e.stopPropagation()} className="w-[95vw] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Move page to Trash?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              <span className="font-medium text-foreground">&ldquo;{page.title}&rdquo;</span> will be moved to Trash and can be restored anytime.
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
                onDeletePage?.(page.id);
                setConfirmDeleteOpen(false);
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

export default Card;
