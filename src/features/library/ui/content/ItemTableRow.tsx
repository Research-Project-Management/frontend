'use client';

import React, { useCallback } from 'react';
import { openInNewTab, buildReaderPaperUrl } from '@/features/library/core/coordinator/citation.coordinator';
import {
  Paperclip,
  StickyNote,
  ShieldAlert,
  AlertCircle,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { ArchivalTag } from '@/shared/components/ui/archival-tag';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import { isItemRetracted } from '@/features/library/core/view-models/library.view-model';
import { isPersistedLibraryItem } from '@/features/library/core/view-models/library.view-model';
import { cn } from '@/shared/lib/utils';
import {
  useLibraryUIStore,
  useIsItemSelected,
  useIsActiveItem,
} from '@/features/library/core/store/ui.store';
import {
  ItemContextMenu,
  ItemRowActions,
} from './ItemRowActions';
import type { Item, Collection } from '@/features/library/types/core.types';
import {
  cleanText,
  formatAuthors,
  getItemProcessingError,
  getItemProcessingStatus,
} from '@/features/library/core/view-models/library.view-model';
import {
  getItemDisplayTitle,
  getItemDisplayDate,
  getPublicationVenue,
} from '@/features/library/core/view-models/library.view-model';
import { getItemTypeDefinition } from '@/features/library/core/view-models/library.view-model';
import { Button } from '@/shared/components/ui/button';

interface ItemTableRowProps {
  item: Item;
  index: number;
  spaceId?: string;
  columns: Partial<Record<string, boolean>>;
  isTrash?: boolean;
  collections?: Collection[];
  canEdit?: boolean;
  onRowClick: (e: React.MouseEvent, item: Item, index: number) => void;
  onToggleSelect?: (id: string, e: React.MouseEvent | React.KeyboardEvent, index: number) => void;
  onToggleStar?: (item: Item, isStarred: boolean) => void;
  onDelete?: (id: string) => void;
  onRestore?: (id: string) => void;
  onPurge?: (id: string) => void;
  onAddToCollection?: (itemId: string, collectionId: string) => void;
  onMoveToCollection?: (itemId: string, collectionId: string) => void;
  onDetachFromCollection?: (id: string) => void;
  onOpenItem?: (id: string) => void;
  onOpenInNewTab?: (id: string) => void;
  isLast?: boolean;
}

const EMPTY_COLLECTIONS: Collection[] = [];

/**
 * ItemTableRow - High Performance Memoized Row Component
 *
 * Rule: Subscribes only to granular boolean selectors (useIsItemSelected, useIsActiveItem).
 * When another item is clicked, this component DOES NOT RE-RENDER.
 */
export const ItemTableRow = React.memo(function ItemTableRow({
  item,
  index,
  spaceId,
  isLast = false,
  columns,
  isTrash = false,
  collections = EMPTY_COLLECTIONS,
  canEdit = true,
  onRowClick,
  onToggleSelect,
  onToggleStar,
  onDelete,
  onRestore,
  onPurge,
  onAddToCollection,
  onMoveToCollection,
  onDetachFromCollection,
  onOpenItem,
  onOpenInNewTab,
}: ItemTableRowProps) {


  // Granular Selectors - 60 FPS Re-render Barrier (True O(1))
  const isSelected = useIsItemSelected(item.id);
  const isRowActive = useIsActiveItem(item.id);
  const toggleSelect = useLibraryUIStore((s) => s.toggleSelect);
  const resolveDragItemIds = useLibraryUIStore((s) => s.resolveDragItemIds);

  const { cleanTitle, formattedAuthors, authorTooltip, displayYear, venueText } = React.useMemo(() => {
    const title = cleanText(getItemDisplayTitle(item) || item.title) || 'Untitled';

    const rawAuthors =
      item.authors && item.authors.length > 0
        ? item.authors
        : item.creators;
    let shortAuthors = '—';
    let fullAuthors = '';
    if (rawAuthors) {
      const full = formatAuthors(rawAuthors, 999);
      shortAuthors = formatAuthors(rawAuthors);
      fullAuthors = full !== '—' ? full : '';
    }

    const rawDate = getItemDisplayDate(item);
    let year = '-';
    if (typeof rawDate === 'number') {
      year = String(rawDate);
    } else if (typeof rawDate === 'string') {
      year = rawDate.match(/\b(1\d{3}|20\d{2})\b/)?.[1] || rawDate || '-';
    }

    const venue = cleanText(
      getPublicationVenue(item) ||
        item.publicationTitle ||
        item.publisher ||
        '',
    );

    return {
      cleanTitle: title,
      formattedAuthors: shortAuthors,
      authorTooltip: fullAuthors,
      displayYear: year,
      venueText: venue,
    };
  }, [item]);

  const itemTypeLabel = React.useMemo(() => {
    if (!item.itemType) return '-';
    const def = getItemTypeDefinition(item.itemType);
    return def?.label || item.itemType;
  }, [item.itemType]);

  const isStarred = item.isStarred;

  const isProcessing = !isPersistedLibraryItem(item);
  const processingStatus = getItemProcessingStatus(item);
  const processingError = getItemProcessingError(item);

  const isRetracted = isItemRetracted(item);
  const hasAttachment = Boolean(
    item.hasFile ||
    (item.attachmentCount ?? 0) > 0 ||
    item.fileUrl ||
    (Array.isArray(item.attachments) && item.attachments.length > 0)
  );
  const attachmentCount =
    item.attachmentCount ||
    (Array.isArray(item.attachments) ? item.attachments.length : 1);
  const hasNotes =
    (item.noteCount ?? 0) > 0 ||
    (Array.isArray(item.notes) && item.notes.length > 0);
  const noteCount =
    item.noteCount ||
    (Array.isArray(item.notes) ? item.notes.length : 1);

  const handleAddToCollection = useCallback((colId: string) => { onAddToCollection?.(item.id, colId); }, [onAddToCollection, item.id]);
  const handleMoveToCollection = useCallback(
    (colId: string) => {
      onMoveToCollection?.(item.id, colId);
    },
    [onMoveToCollection, item.id],
  );

  const handleToggleStarContextMenu = useCallback(() => {
    onToggleStar?.(item, isStarred);
  }, [onToggleStar, item, isStarred]);

  const handleDeleteContextMenu = useCallback(() => {
    onDelete?.(item.id);
  }, [onDelete, item.id]);

  const handleRestoreContextMenu = useCallback(() => {
    onRestore?.(item.id);
  }, [onRestore, item.id]);

  const handlePurgeContextMenu = useCallback(() => {
    onPurge?.(item.id);
  }, [onPurge, item.id]);

  return (
    <ItemContextMenu
      item={item}
      spaceId={spaceId}
      isTrash={isTrash}
      collections={collections}
      canEdit={canEdit}
      onAddToCollection={!isProcessing && onAddToCollection ? handleAddToCollection : undefined}
      onToggleStar={!isProcessing && onToggleStar ? handleToggleStarContextMenu : undefined}
      onDelete={!isProcessing && onDelete ? handleDeleteContextMenu : undefined}
      onRestore={!isProcessing && onRestore ? handleRestoreContextMenu : undefined}
      onPurge={!isProcessing && onPurge ? handlePurgeContextMenu : undefined}
      onMoveToCollection={!isProcessing && onMoveToCollection ? handleMoveToCollection : undefined}
      onDetachFromCollection={!isProcessing && onDetachFromCollection ? () => onDetachFromCollection(item.id) : undefined}
      onOpenItem={onOpenItem}
      onOpenInNewTab={onOpenInNewTab}
    >
      <tr
        draggable={!isProcessing}
        aria-rowindex={index + 1}
        aria-selected={isSelected}
        onDragStart={(e) => {
          if (isProcessing) return;
          // Defer reads: read snapshot only on drag event, avoiding re-renders during selection
          const idsToDrag = resolveDragItemIds(item.id);
          e.dataTransfer.setData(
            'application/x-flux-items',
            JSON.stringify({ ids: idsToDrag }),
          );
          e.dataTransfer.effectAllowed = 'move';
        }}
        onClick={(e) => onRowClick(e, item, index)}
        onDoubleClick={() => {
          if (!isTrash) {
            if (isProcessing) {
              toast.info('Document is still processing metadata', {
                description: 'Full paper details will be available shortly.',
                id: 'document-processing-notice',
              });
              return;
            }
            if (!hasAttachment) {
              toast.info('This reference has no readable document', {
                description: 'Attach a PDF, EPUB, or web snapshot before opening Reader.',
                id: 'reader-document-required',
              });
              return;
            }
            if (onOpenItem) {
              onOpenItem(item.id);
            } else {
              openInNewTab(buildReaderPaperUrl(item.id, { spaceId }));
            }
          } else {
            toast.info('Restore this reference to open in reader', {
              id: 'trash-restore-prompt',
            });
          }
        }}
        className={cn(
          'cursor-pointer group text-13 h-8',
          !isLast && 'border-b border-border',
          isSelected
            ? 'bg-primary/10 font-medium'
            : isRowActive
              ? 'bg-muted'
            : isProcessing
              ? 'bg-primary/5 hover:bg-muted'
              : 'hover:bg-muted',
        )}
      >
        {/* Title with Checkbox & Status Indicators */}
        <td className="pl-1.5 pr-3 h-8 py-0 align-middle min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 h-full">
            <div
              role="checkbox"
              aria-checked={isSelected}
              aria-label={`Select ${cleanTitle}`}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  if (onToggleSelect) {
                    onToggleSelect(item.id, e, index);
                  } else {
                    toggleSelect(item.id);
                  }
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (onToggleSelect) {
                  onToggleSelect(item.id, e, index);
                } else {
                  toggleSelect(item.id);
                }
              }}
              className="flex items-center justify-center shrink-0 cursor-pointer rounded-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
            >
              <Checkbox
                checked={isSelected}
                tabIndex={-1}
                aria-hidden="true"
                className={cn(
                  'size-3.5 border-border data-[state=checked]:border-primary transition-opacity duration-150 pointer-events-none',
                  !isSelected && 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100',
                )}
              />
            </div>
            <span
              className={cn(
                'truncate text-13 font-normal text-foreground',
                isProcessing && 'font-medium',
              )}
              title={cleanTitle}
            >
              {cleanTitle}
            </span>

            {/* Trailing Status Indicators (Aligned after title so all titles start on a strict vertical axis) */}
            {(isStarred || hasAttachment || hasNotes || isRetracted || (isProcessing && processingStatus === 'FAILED')) && (
              <div className="flex items-center gap-1.5 shrink-0 ml-1">
                {isStarred && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost"
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!isProcessing && onToggleStar) {
                            onToggleStar(item, isStarred);
                          }
                        }}
                        className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-background/80 inline-flex items-center justify-center size-5 rounded-sm text-warning hover:bg-background/80 transition-colors cursor-pointer shrink-0 outline-none"
                        aria-label="Remove from Starred"
                      >
                        <Star className="size-3.5 fill-warning text-warning shrink-0" strokeWidth={1.5} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Starred (click to unstar)</TooltipContent>
                  </Tooltip>
                )}
                {isProcessing && processingStatus === 'FAILED' && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex items-center shrink-0">
                        <AlertCircle className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>{processingError || 'Extraction failed'}</TooltipContent>
                  </Tooltip>
                )}
                {isRetracted && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex items-center shrink-0">
                        <ShieldAlert className="size-3.5 text-destructive shrink-0" strokeWidth={1.5} />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>Retracted item</TooltipContent>
                  </Tooltip>
                )}
                {hasAttachment && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost"
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isTrash) return;
                          if (onOpenItem) {
                            onOpenItem(item.id);
                          } else {
                            openInNewTab(buildReaderPaperUrl(item.id, { spaceId }));
                          }
                        }}
                        className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-background/80 inline-flex items-center justify-center size-5 rounded-sm text-muted-foreground hover:text-foreground hover:bg-background/80 transition-colors cursor-pointer shrink-0 outline-none"
                        aria-label="Open attachment"
                      >
                        <Paperclip className="size-3.5 shrink-0" strokeWidth={1.5} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {attachmentCount > 1 ? `Open attachment (${attachmentCount})` : 'Open attachment'}
                    </TooltipContent>
                  </Tooltip>
                )}
                {hasNotes && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex items-center justify-center size-5 text-muted-foreground shrink-0">
                        <StickyNote className="size-3.5 shrink-0" strokeWidth={1.5} />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>{noteCount > 1 ? `${noteCount} notes` : '1 note'}</TooltipContent>
                  </Tooltip>
                )}
              </div>
            )}
          </div>
        </td>

        {/* Authors */}
        {columns.authors !== false && (
          <td className="px-3 h-8 py-0 align-middle truncate text-13 text-foreground font-normal">
            {isProcessing &&
            (!item.authors ||
              item.authors.length === 0 ||
              item.authors[0] === 'Processing metadata...' ||
              item.authors[0] === 'Uploading raw file...') ? (
              <span className="text-foreground text-12 italic">Extracting authors...</span>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="block truncate">
                    {formattedAuthors}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs break-words">
                  {authorTooltip || formattedAuthors}
                </TooltipContent>
              </Tooltip>
            )}
          </td>
        )}

        {/* Year */}
        {columns.year !== false && (
          <td className="px-2 h-8 py-0 align-middle text-center text-13 font-mono tabular-nums text-foreground font-normal">
            {displayYear}
          </td>
        )}

        {/* Publication Venue */}
        {columns.publication !== false && (
          <td className="px-3 h-8 py-0 align-middle truncate text-13 text-foreground font-normal">
            {isProcessing && !item.publicationTitle ? (
              <span className="text-foreground text-12 italic">Recognizing venue...</span>
            ) : venueText ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="block truncate">
                    {venueText}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs break-words">
                  {venueText}
                </TooltipContent>
              </Tooltip>
            ) : (
              <span className="text-foreground">-</span>
            )}
          </td>
        )}

        {/* Item Type Label */}
        {columns.itemType && (
          <td className="px-3 h-8 py-0 align-middle truncate text-13 text-foreground font-normal">
            {itemTypeLabel && itemTypeLabel !== '-' ? (
              <span className="block truncate">
                {itemTypeLabel}
              </span>
            ) : (
              <span className="text-foreground">-</span>
            )}
          </td>
        )}

        {/* DOI */}
        {columns.doi && (
          <td className="px-3 h-8 py-0 align-middle truncate text-foreground font-normal">
            {item.doi ? (
              <ArchivalTag
                value={item.doi}
                type="doi"
                href={`https://doi.org/${item.doi}`}
                className="max-w-full truncate"
              />
            ) : (
              <span className="text-foreground">-</span>
            )}
          </td>
        )}

        {/* Citation Key */}
        {columns.citationKey && (
          <td className="px-3 h-8 py-0 align-middle truncate text-foreground font-normal">
            {item.citationKey ? (
              <ArchivalTag
                value={item.citationKey}
                type="bibtex"
                className="max-w-full truncate"
              />
            ) : (
              <span className="text-foreground">-</span>
            )}
          </td>
        )}

        {/* Date Added */}
        {columns.createdAt && (
          <td className="px-3 h-8 py-0 align-middle text-12 font-mono tabular-nums text-foreground font-normal">
            <span className="truncate">
              {item.createdAt
                ? new Date(item.createdAt).toLocaleDateString()
                : '-'}
            </span>
          </td>
        )}

        {/* Citations Count */}
        {columns.citations && (
          <td className="px-2 h-8 py-0 align-middle text-center text-13 font-mono tabular-nums text-foreground font-normal">
            {item.citationCount != null && Number(item.citationCount) > 0 ? (
              item.citationCount
            ) : (
              <span className="text-foreground">-</span>
            )}
          </td>
        )}

        {/* Trash deletedAt column */}
        {isTrash && (
          <td className="px-3 h-8 py-0 align-middle text-12 font-mono tabular-nums text-foreground font-normal">
            <span className="truncate">
              {item.deletedAt
                ? new Date(item.deletedAt).toLocaleDateString()
                : '-'}
            </span>
          </td>
        )}

        {/* Dedicated Actions Menu Column (Always present on every row) */}
        <td
          className="w-11 px-1.5 h-8 py-0 align-middle text-right shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <ItemRowActions
            item={item}
            spaceId={spaceId}
            isTrash={isTrash}
            collections={collections}
      canEdit={canEdit}
      onAddToCollection={!isProcessing && onAddToCollection ? handleAddToCollection : undefined}
            onToggleStar={!isProcessing && onToggleStar ? handleToggleStarContextMenu : undefined}
            onDelete={!isProcessing && onDelete ? handleDeleteContextMenu : undefined}
            onRestore={!isProcessing && onRestore ? handleRestoreContextMenu : undefined}
            onPurge={!isProcessing && onPurge ? handlePurgeContextMenu : undefined}
            onMoveToCollection={!isProcessing && onMoveToCollection ? handleMoveToCollection : undefined}
            onDetachFromCollection={!isProcessing && onDetachFromCollection ? () => onDetachFromCollection(item.id) : undefined}
            onOpenItem={onOpenItem}
            onOpenInNewTab={onOpenInNewTab}
          />
        </td>
      </tr>
    </ItemContextMenu>
  );
});

export default ItemTableRow;

