'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { FileText, X, ExternalLink, Plus } from 'lucide-react';
import {
  useRelations,
  useViewItems,
  useLibraryCountsQuery,
} from '@/features/library/core/coordinator/item-action.coordinator';
import { useCollectionsQuery } from '@/features/library/core/coordinator/collection.coordinator';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import { Skeleton } from '@/shared/components/ui/skeleton';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/shared/components/ui/tooltip';
import { toast } from 'sonner';
import type { Item, RelatedItem } from '@/features/library/types/core.types';
import { cleanText } from '@/features/library/core/view-models/library.view-model';
import { PaperExperimentsBlock } from './PaperExperimentsBlock';
import { RelatedSelectItemsDialog } from './RelatedSelectItemsDialog';
import { Button } from '@/shared/components/ui/button';

interface RelatedSectionProps {
  item?: Item;
  spaceId?: string;
  onSelectItem?: (itemId: string) => void;
  hideHeader?: boolean;
  forceAdding?: boolean;
  isAddOpen?: boolean;
  onAddOpenChange?: (open: boolean) => void;
  canEdit?: boolean;
}

export default function RelatedSection(props: RelatedSectionProps) {
  const {
    item,
    spaceId,
    onSelectItem,
    hideHeader = false,
    forceAdding = false,
    isAddOpen,
    onAddOpenChange,
    canEdit = true,
  } = props;

  const activeSpaceId = spaceId || item?.projectId || 'user';

  const [internalAddOpen, setInternalAddOpen] = useState(false);
  const isModalOpen = isAddOpen !== undefined ? isAddOpen : internalAddOpen;
  const setModalOpen = onAddOpenChange || setInternalAddOpen;

  const [selectedTargetIds, setSelectedTargetIds] = useState<Set<string>>(new Set());
  const [selectedCollectionFilter, setSelectedCollectionFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pageLimit, setPageLimit] = useState(100);

  const handleSearchChange = useCallback((nextQuery: string) => {
    setSearchQuery(nextQuery);
    setPageLimit(100);
    if (!nextQuery.trim()) {
      setDebouncedSearch('');
    }
  }, []);

  const handleSelectCollectionFilter = useCallback((colId: string) => {
    setSelectedCollectionFilter(colId);
    setPageLimit(100);
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      return undefined;
    }
    const timerId = setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 200);
    return () => clearTimeout(timerId);
  }, [searchQuery]);

  const trimmedSearch = searchQuery.trim();
  const isAwaitingInitialDebounce = Boolean(trimmedSearch) && !debouncedSearch.trim();
  const effectiveDebouncedSearch = trimmedSearch ? debouncedSearch.trim() : '';

  const { relatedItems, isLoading, link, unlink, isLinking } = useRelations(
    activeSpaceId,
    item?.id || '',
  );
  const activeCollectionId =
    selectedCollectionFilter && selectedCollectionFilter !== 'all'
      ? selectedCollectionFilter
      : undefined;

  const { data: allItemsRes, isFetching: isFetchingItems } = useViewItems(activeSpaceId, 'all', {
    enabled: isModalOpen && !isAwaitingInitialDebounce,
    limit: pageLimit,
    search: effectiveDebouncedSearch || undefined,
    collectionId: activeCollectionId,
  });
  const { data: collections = [] } = useCollectionsQuery(activeSpaceId);
  const { data: libraryCounts } = useLibraryCountsQuery(activeSpaceId);

  useEffect(() => {
    if (forceAdding && canEdit) {
      setModalOpen(true);
    }
  }, [forceAdding, canEdit, setModalOpen]);

  const collectionCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: libraryCounts?.total ?? allItemsRes?.total ?? (allItemsRes?.items?.length || 0),
    };
    for (const col of collections) {
      counts[col.id] = col.itemCount ?? 0;
    }
    return counts;
  }, [libraryCounts?.total, allItemsRes?.total, allItemsRes?.items?.length, collections]);

  const relatedList: RelatedItem[] = relatedItems;

  const selectOnly = useLibraryUIStore((s) => s.selectOnly);
  const handleItemClick = useCallback(
    (targetId: string) => {
      if (onSelectItem) {
        onSelectItem(targetId);
      } else {
        selectOnly(targetId);
      }
    },
    [onSelectItem, selectOnly],
  );

  const rawItemsLength = allItemsRes?.items?.length ?? 0;
  const totalAvailable = allItemsRes?.total ?? rawItemsLength;
  const hasMore = Boolean(allItemsRes?.hasNextPage) || totalAvailable > rawItemsLength;

  const availableItems = useMemo(() => {
    const all = allItemsRes?.items || [];
    const linkedIdSet = new Set(relatedList.map((r) => r.id));

    return all.filter((targetItem: Item) => {
      if (!targetItem?.id || targetItem.id === item?.id) return false;
      if (linkedIdSet.has(targetItem.id)) return false;
      return true;
    });
  }, [allItemsRes?.items, relatedList, item?.id]);

  const handleToggleSelect = (id: string) => {
    setSelectedTargetIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isSubmittingRef = useRef(false);
  const unlinkingRef = useRef<Set<string>>(new Set());

  const resetModalState = useCallback(() => {
    setModalOpen(false);
    setSelectedTargetIds(new Set());
    setSearchQuery('');
    setDebouncedSearch('');
    setSelectedCollectionFilter('all');
    setPageLimit(100);
  }, [setModalOpen]);

  const handleLinkConfirm = useCallback(async () => {
    if (selectedTargetIds.size === 0 || isLinking || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    const targets = Array.from(selectedTargetIds);

    try {
      await link({
        targetItemIds: targets,
        relationType: 'related',
      });
      resetModalState();
    } catch (_err) {
      toast.error('Failed to link items', { id: 'related-link-error' });
    } finally {
      isSubmittingRef.current = false;
    }
  }, [selectedTargetIds, isLinking, link, resetModalState]);

  const handleUnlink = async (targetItemId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (unlinkingRef.current.has(targetItemId)) return;
    unlinkingRef.current.add(targetItemId);
    try {
      await unlink({ targetItemId });
    } catch (_err) {
      toast.error('Failed to unlink item', { id: 'related-unlink-error' });
    } finally {
      unlinkingRef.current.delete(targetItemId);
    }
  };

  if (!item) {
    return null;
  }

  if (!isLoading && relatedList.length === 0 && !isModalOpen && hideHeader && !item?.id) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2 text-12 min-w-0 empty:hidden">
      {!hideHeader && (
        <div className="flex items-center justify-between">
          <h3 className="text-12 font-medium text-foreground">Related</h3>
          {canEdit && (
            <Button variant="ghost"
              type="button"
              onClick={() => setModalOpen(true)}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-muted size-5 flex items-center justify-center rounded text-foreground hover:bg-muted cursor-pointer transition-colors"
              aria-label="Add related item"
            >
              <Plus className="size-3.5 text-foreground shrink-0" strokeWidth={1.5} />
            </Button>
          )}
        </div>
      )}

      {isLoading && (
        <div className="p-2 space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-2 px-1 py-1">
              <Skeleton className="size-3.5 rounded-sm shrink-0" />
              <Skeleton className="h-3.5 w-4/5 rounded-sm" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && relatedList.length > 0 && (
        <div className="flex flex-col gap-0.5">
          {relatedList.map((relItem) => {
            const cleanTitle = cleanText(relItem.title) || 'Untitled Item';

            return (
              <div
                key={relItem.id}
                role="button"
                tabIndex={0}
                onClick={() => handleItemClick(relItem.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleItemClick(relItem.id);
                  }
                }}
                className="group flex items-center justify-between gap-1.5 min-h-[26px] px-1.5 py-0.5 rounded-md hover:bg-muted transition-colors cursor-pointer select-none"
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <div className="size-4 shrink-0 flex items-center justify-center">
                    <FileText
                      className="size-3.5 text-muted-foreground group-hover:text-foreground transition-colors shrink-0"
                      strokeWidth={1.5}
                    />
                  </div>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <p className="text-12 font-normal text-foreground truncate leading-snug">
                        {cleanTitle}
                      </p>
                    </TooltipTrigger>
                    <TooltipContent side="top">{cleanTitle}</TooltipContent>
                  </Tooltip>
                </div>

                <div
                  className="invisible group-hover:visible group-focus-within:visible focus-visible:visible max-md:visible flex items-center gap-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {relItem.doi && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <a
                          href={`https://doi.org/${encodeURIComponent(relItem.doi)}`}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="size-5 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-background transition-colors cursor-pointer"
                          aria-label={`Open DOI: ${relItem.doi}`}
                        >
                          <ExternalLink className="size-3.5 shrink-0" strokeWidth={1.5} />
                        </a>
                      </TooltipTrigger>
                      <TooltipContent side="top" align="end" sideOffset={4}>
                        Open DOI
                      </TooltipContent>
                    </Tooltip>
                  )}

                  {canEdit && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost"
                          type="button"
                          onClick={(e) => handleUnlink(relItem.id, e)}
                          className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-0 text-inherit hover:bg-transparent hover:bg-background size-5 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-background transition-colors cursor-pointer"
                          aria-label="Unlink reference"
                        >
                          <X className="size-3.5 shrink-0" strokeWidth={1.5} />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="top" align="end" sideOffset={4}>
                        Unlink reference
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PaperExperimentsBlock
        paperId={item?.id}
        spaceId={activeSpaceId}
        projectId={item?.projectId}
      />

      <RelatedSelectItemsDialog
        open={isModalOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) resetModalState();
          else setModalOpen(true);
        }}
        isLinking={isLinking}
        collections={collections}
        collectionCounts={collectionCounts}
        selectedCollectionFilter={selectedCollectionFilter}
        onSelectCollectionFilter={handleSelectCollectionFilter}
        searchQuery={searchQuery}
        onSearchQueryChange={handleSearchChange}
        availableItems={availableItems}
        hasMore={hasMore}
        isLoadingMore={isFetchingItems && rawItemsLength > 0}
        onLoadMore={() => setPageLimit((prev) => prev + 100)}
        selectedTargetIds={selectedTargetIds}
        onToggleSelect={handleToggleSelect}
        onConfirm={handleLinkConfirm}
        onCancel={resetModalState}
      />
    </div>
  );
}
