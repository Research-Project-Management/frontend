'use client';

import React, { useMemo, useCallback, useState } from 'react';
import { toast } from 'sonner';
import { UploadCloud } from 'lucide-react';

import {
  useLibraryItemsQuery,
  usePrefetchNextLibraryItemsPage,
  normalizeSpaceId,
} from '@/features/library/core/coordinator/item-action.coordinator';
import { useAccumulatedScrollChunks } from '@/features/library/core/coordinator/scroll-chunks.coordinator';
import {
  useCollectionsQuery,
  useBatchDetachItemsMutation,
  useAssignCollectionItemsMutation,
} from '@/features/library/core/coordinator/collection.coordinator';
import {
  useLibraryCommandStore,
  createBatchDetachCommand,
} from '@/features/library/core/manager/command.manager';
import { useSavedSearchResults, useSavedSearches } from '@/features/library/core/coordinator/saved-search.coordinator';
import { ContentSkeleton } from '@/features/library/ui/primitives/LibraryIllustrations';
import { ItemTable } from './ItemTable';
import { DuplicatesContent } from '@/features/library/subsystems/curation/ui/DuplicatesContent';
import { FeedViewContent } from '@/features/library/subsystems/feeds/ui/FeedViewContent';
import { LibraryEmptyState } from './LibraryEmptyState';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { ErrorBoundary } from '@/shared/components/ui/error-boundary';
import { BatchBar } from './BatchBar';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import { useSpaceStore } from '@/features/library/core/adapters/space.adapter';
import { useProcessModalStore } from '@/features/library/subsystems/ingestion/core/process-modal.store';
import { createProvisionalUploadItem } from '@/features/library/core/view-models/library.view-model';
import { useQuickCopyCoordinator } from '@/features/library/core/coordinator/citation.coordinator';
import { useLibraryNavigation } from '@/features/library/core/coordinator/navigation.coordinator';
import {
  type Item,
  type DuplicateGroup,
} from '@/features/library/types/core.types';
import {
  asRecord,
  getNumberField,
  getRecordField,
  getStringField,
  isItemProcessing,
  toSafeString,
} from '@/features/library/core/view-models/library.view-model';
import { toLibraryOrderBy } from '@/features/library/types/ingestion.types';
import type { LibraryOrderBy } from '@/features/library/ui/topbar/LibraryDisplayPopover';
import { Button } from '@/shared/components/ui/button';

export { ContentSkeleton };

/** Fields requested from the server for the list view — kept at module scope to avoid inline array allocation. */
export const ITEM_LIST_FIELDS = [
  'id', 'title', 'itemType', 'type', 'year', 'publicationTitle',
  'authors', 'creators', 'contributors', 'firstAuthor', 'doi', 'citationKey',
  'hasFile', 'attachmentCount', 'noteCount', 'readStatus', 'rating', 'isStarred',
  'isMyPublication', 'isRetracted', 'retractionInfo', 'citationCount', 'extra',
  'version', 'createdAt', 'updatedAt', 'deletedAt', 'collectionIds',
  'tags', 'labels', 'url',
] as const;

export const PAGE_SIZE = 200;

/** Maps generic library order-by fields to the saved search results API sortBy contract. */
const mapOrderByToSavedSearchSortBy = (
  orderBy?: LibraryOrderBy | (string & {}),
):
  | 'dateAdded'
  | 'year'
  | 'title'
  | 'creator'
  | 'publicationTitle'
  | 'citationKey'
  | 'deletedAt'
  | 'updatedAt'
  | undefined => {
  if (!orderBy) return undefined;
  switch (orderBy) {
    case 'createdAt':
    case 'dateAdded':
      return 'dateAdded';
    case 'year':
      return 'year';
    case 'title':
      return 'title';
    case 'authors':
    case 'creator':
    case 'firstAuthor':
      return 'creator';
    case 'publication':
    case 'publicationTitle':
      return 'publicationTitle';
    case 'citationKey':
      return 'citationKey';
    case 'deletedAt':
    case 'dateDeleted':
      return 'deletedAt';
    case 'updatedAt':
    case 'dateModified':
      return 'updatedAt';
    default:
      return undefined;
  }
};

interface LibraryContentProps {
  spaceId?: string;
  collectionId?: string;
  savedSearchId?: string | null;
  feedId?: string;
  view?: string;
  canEdit?: boolean;
  canDelete?: boolean;
  canPurge?: boolean;
  onDirectFilesUpload?: (files: File[]) => void;
  onAddLink?: () => void;
  onMergeDuplicateGroup?: (group: DuplicateGroup, groupKey: string) => Promise<void> | void;
  onSelectedDuplicateGroupChange?: (
    group: DuplicateGroup | null,
    groupKey: string | null,
    dismissGroup: (groupKey: string) => Promise<void> | void,
    openMerge: (group: DuplicateGroup, groupKey?: string) => void,
  ) => void;
}

export function LibraryContent({
  spaceId,
  collectionId,
  savedSearchId: propSavedSearchId,
  feedId,
  view,
  canEdit = true,
  canDelete = canEdit,
  canPurge = canEdit,
  onDirectFilesUpload,
  onMergeDuplicateGroup,
  onSelectedDuplicateGroupChange,
}: LibraryContentProps) {
  const nav = useLibraryNavigation();

  const effectiveSavedSearchId =
    propSavedSearchId || (nav.filterParam === 'saved-search' ? nav.savedSearchId : null);
  const isSavedSearchView = Boolean(effectiveSavedSearchId);

  const displayOptions = useLibraryUIStore((s) => s.displayOptions);
  const setDisplayOptions = useLibraryUIStore((s) => s.setDisplayOptions);
  const processingItems = useProcessModalStore((s) => s.processingItems);
  const executeCommand = useLibraryCommandStore((s) => s.executeCommand);

  const effectiveView = view || (nav.filterParam && nav.filterParam !== 'saved-search' ? nav.filterParam : undefined);

  const { savedSearches } = useSavedSearches(spaceId, { enabled: isSavedSearchView });
  const activeSavedSearch = useMemo(
    () => savedSearches.find((s) => s.id === effectiveSavedSearchId),
    [savedSearches, effectiveSavedSearchId],
  );

  const savedSearchSortBy =
    isSavedSearchView && !nav.orderBy
      ? toLibraryOrderBy(activeSavedSearch?.sortBy)
      : undefined;
  const savedSearchSortOrder = isSavedSearchView && !nav.orderDirection ? activeSavedSearch?.sortOrder : undefined;

  const hasActiveSearch = Boolean(nav.search?.trim());
  const isTrashView = effectiveView === 'trash';
  const isRecentView = effectiveView === 'recent';

  const isStandardOrderBy =
    displayOptions?.orderBy && displayOptions.orderBy !== 'relevance'
      ? displayOptions.orderBy
      : 'createdAt';

  const effectiveOrderBy: LibraryOrderBy | undefined =
    (nav.orderBy === 'relevance' && !hasActiveSearch
      ? undefined
      : nav.orderBy) ||
    savedSearchSortBy ||
    (hasActiveSearch && !isSavedSearchView && !isTrashView && !isRecentView
      ? 'relevance'
      : isStandardOrderBy);
  const effectiveOrderDirection: 'asc' | 'desc' | undefined =
    nav.orderDirection ||
    savedSearchSortOrder ||
    (effectiveOrderBy === 'relevance' && !nav.orderDirection
      ? 'desc'
      : displayOptions?.orderDirection);

  const effectiveDisplayOptions = useMemo(
    () => ({
      ...displayOptions,
      orderBy: effectiveOrderBy || displayOptions.orderBy,
      orderDirection: effectiveOrderDirection || displayOptions.orderDirection,
    }),
    [displayOptions, effectiveOrderBy, effectiveOrderDirection],
  );

  const filterKey = useMemo(
    () =>
      JSON.stringify([
        spaceId,
        collectionId,
        effectiveSavedSearchId,
        effectiveView,
        displayOptions?.includeSubcollections,
        nav.search,
        nav.searchMode,
        nav.type,
        nav.fromYear,
        nav.toYear,
        nav.readStatus,
        nav.hasFile,
        nav.hasNotes,
        nav.tag,
        effectiveOrderBy,
        effectiveOrderDirection,
      ]),
    [
      spaceId,
      collectionId,
      effectiveSavedSearchId,
      effectiveView,
      displayOptions?.includeSubcollections,
      nav.search,
      nav.searchMode,
      nav.type,
      nav.fromYear,
      nav.toYear,
      nav.readStatus,
      nav.hasFile,
      nav.hasNotes,
      nav.tag,
      effectiveOrderBy,
      effectiveOrderDirection,
    ],
  );

  // Ephemeral scroll-chunk page state (kept out of browser URL history
  // so Back/Forward navigates between views/filters and F5 always starts cleanly at chunk 1).
  const [scrollChunkState, setScrollChunkState] = useState<{
    filterKey: string;
    page: number;
  }>({ filterKey: '', page: 1 });

  const activePage =
    scrollChunkState.filterKey === filterKey ? scrollChunkState.page : 1;

  const setActivePage = useCallback(
    (nextPage: number) => {
      const resolvedPage = Math.max(1, nextPage);
      setScrollChunkState((prev) =>
        prev.filterKey === filterKey && prev.page === resolvedPage
          ? prev
          : { filterKey, page: resolvedPage },
      );
    },
    [filterKey],
  );

  const queryParams = useMemo(
    () => ({
      collectionId,
      includeSubcollections: displayOptions?.includeSubcollections ?? true,
      view: effectiveView,
      search: nav.search,
      searchMode: nav.searchMode,
      type: nav.type,
      fromYear: nav.fromYear,
      toYear: nav.toYear,
      readStatus: nav.readStatus,
      hasFile: nav.hasFile,
      hasNotes: nav.hasNotes,
      tag: nav.tag,
      orderBy: effectiveOrderBy,
      orderDirection: effectiveOrderDirection,
      fields: ITEM_LIST_FIELDS,
      page: activePage,
      limit: PAGE_SIZE,
    }),
    [
      collectionId,
      displayOptions?.includeSubcollections,
      effectiveView,
      nav.search,
      nav.searchMode,
      nav.type,
      nav.fromYear,
      nav.toYear,
      nav.readStatus,
      nav.hasFile,
      nav.hasNotes,
      nav.tag,
      effectiveOrderBy,
      effectiveOrderDirection,
      activePage,
    ],
  );

  const isDuplicates = effectiveView === 'duplicates';
  const isFeed = effectiveView === 'feed';

  const {
    data,
    isLoading: isItemsLoading,
    isFetching: isItemsFetching,
    isError: isItemsError,
    error: itemsError,
  } = useLibraryItemsQuery(spaceId, queryParams, {
    enabled: !isSavedSearchView && !isDuplicates && !isFeed,
  });

  const savedSearchQuery = useSavedSearchResults(
    spaceId,
    effectiveSavedSearchId || null,
    {
      page: activePage,
      limit: PAGE_SIZE,
      sortBy:
        mapOrderByToSavedSearchSortBy(effectiveOrderBy) ||
        mapOrderByToSavedSearchSortBy(savedSearchSortBy),
      sortOrder: effectiveOrderDirection,
    },
  );

  const { data: collections = [] } = useCollectionsQuery(spaceId);
  const detachMutation = useBatchDetachItemsMutation(spaceId);
  const assignMutation = useAssignCollectionItemsMutation(spaceId);

  const isLoading = isSavedSearchView ? savedSearchQuery.isLoading : isItemsLoading;
  const isFetching = isSavedSearchView ? savedSearchQuery.isFetching : isItemsFetching;
  const isError = isSavedSearchView ? savedSearchQuery.isError : isItemsError;
  const error = isSavedSearchView ? savedSearchQuery.error : itemsError;
  const isTrash = effectiveView === 'trash';

  const isAccessDenied = React.useMemo(() => {
    if (!isError || !error) return false;
    const errObj = asRecord(error);
    const resObj = getRecordField(errObj, 'response');
    const dataObj = getRecordField(resObj, 'data');
    const innerErr = getRecordField(dataObj, 'error');

    const statusCode =
      getNumberField(errObj, 'statusCode') ??
      getNumberField(errObj, 'status') ??
      getNumberField(resObj, 'status') ??
      getNumberField(dataObj, 'statusCode');

    const code =
      getStringField(errObj, 'code') ??
      getStringField(dataObj, 'code') ??
      getStringField(innerErr, 'code');

    const errorMsg =
      error instanceof Error
        ? error.message
        : (getStringField(errObj, 'message') ?? toSafeString(error));
    const resMsg =
      getStringField(innerErr, 'message') ??
      getStringField(dataObj, 'message') ??
      '';
    const combinedMsg = `${errorMsg} ${resMsg}`.toLowerCase();

    return (
      statusCode === 403 ||
      code === 'ACCESS_DENIED' ||
      combinedMsg.includes('access denied') ||
      combinedMsg.includes('forbidden') ||
      combinedMsg.includes('not a member')
    );
  }, [isError, error]);

  // If a project library query returns 403 Forbidden, self-heal back to personal library
  React.useEffect(() => {
    if (isError && isAccessDenied && spaceId && spaceId !== 'user') {
      toast.error('Project library access denied. Reverting to Personal Library.', {
        id: 'library-access-denied-fallback',
      });
      useSpaceStore.getState().setPersonalSpace();
    }
  }, [isError, isAccessDenied, spaceId]);

  const pageItems: Item[] = useMemo(() => {
    if (isSavedSearchView) {
      return savedSearchQuery.data?.items || [];
    }
    return data?.items || [];
  }, [isSavedSearchView, savedSearchQuery.data?.items, data?.items]);

  const rawServerTotal = isSavedSearchView
    ? savedSearchQuery.data?.meta?.totalCount
    : (data?.meta?.totalCount ?? data?.total);

  const serverHasNextPage = isSavedSearchView
    ? Boolean(savedSearchQuery.data?.meta?.hasNextPage)
    : Boolean(data?.hasNextPage);

  const effectiveSavedSearchSortBy =
    mapOrderByToSavedSearchSortBy(effectiveOrderBy) ||
    mapOrderByToSavedSearchSortBy(savedSearchSortBy);

  const { items, baseTotalCount, hasEarlierItems } = useAccumulatedScrollChunks({
    filterKey,
    activePage,
    pageItems,
    rawServerTotal,
    serverHasNextPage,
    spaceId,
    isSavedSearchView,
    savedSearchId: effectiveSavedSearchId,
    savedSearchSortBy: effectiveSavedSearchSortBy,
    savedSearchSortOrder: effectiveOrderDirection,
    queryParams,
    pageSize: PAGE_SIZE,
  });

  // Empty-page boundary recovery: if user is on page > 1 and the current page returned 0 items
  // (e.g. after deleting the last item on a page), step back to the previous loaded chunk.
  if (
    !isDuplicates &&
    !isFeed &&
    !isLoading &&
    !isFetching &&
    !isError &&
    activePage > 1 &&
    pageItems.length === 0
  ) {
    const fallbackPage = hasEarlierItems ? Math.max(1, activePage - 1) : 1;
    setScrollChunkState({ filterKey, page: fallbackPage });
  }

  // Construct provisional raw items from active background uploads
  const provisionalItems: Item[] = useMemo(() => {
    if (isTrash) return [];
    if (isSavedSearchView) return [];
    if (
      effectiveView === 'starred' ||
      effectiveView === 'my-publications' ||
      effectiveView === 'retracted'
    ) {
      return [];
    }

    const targetScope = normalizeSpaceId(spaceId);
    const activeProcessing = processingItems.filter((p) => {
      const pScope = normalizeSpaceId(p.spaceId);
      if (pScope !== targetScope) return false;
      if (effectiveView === 'unfiled' && p.collectionId) return false;
      if (collectionId && p.collectionId && p.collectionId !== collectionId) return false;
      return true;
    });

    if (activeProcessing.length === 0) return [];

    const existingIds = new Set(items.map((i) => i.id));

    return activeProcessing
      .filter((p) => !p.itemId || !existingIds.has(p.itemId))
      .map((p): Item => createProvisionalUploadItem(p, targetScope, collectionId));
  }, [isTrash, isSavedSearchView, effectiveView, processingItems, spaceId, collectionId, items]);

  const displayedItems: Item[] = useMemo(() => {
    if (provisionalItems.length === 0) return items;
    return [...provisionalItems, ...items];
  }, [provisionalItems, items]);

  const totalCount = baseTotalCount + provisionalItems.length;

  const totalPages = Math.max(1, Math.ceil(baseTotalCount / PAGE_SIZE));
  const hasNextPage = serverHasNextPage || activePage < totalPages;

  // Lookahead background prefetch of next chunk (page + 1)
  usePrefetchNextLibraryItemsPage({
    spaceId,
    queryParams,
    activePage,
    baseTotalCount,
    enabled: !(
      isSavedSearchView ||
      isDuplicates ||
      isFeed ||
      isLoading ||
      isFetching ||
      !hasNextPage ||
      Boolean(nav.search?.trim())
    ),
  });

  const clearSelection = useLibraryUIStore((s) => s.clearSelection);
  const setActiveCollectionId = useLibraryUIStore((s) => s.setActiveCollectionId);

  const prevRouteContextRef = React.useRef<{
    view?: string;
    collectionId?: string;
    savedSearchId?: string | null;
  } | null>(null);

  React.useEffect(() => {
    setActiveCollectionId(collectionId ?? null);

    const prev = prevRouteContextRef.current;
    if (
      prev &&
      (prev.view !== effectiveView ||
        prev.collectionId !== collectionId ||
        prev.savedSearchId !== effectiveSavedSearchId)
    ) {
      clearSelection();
    }
    prevRouteContextRef.current = {
      view: effectiveView,
      collectionId,
      savedSearchId: effectiveSavedSearchId,
    };
  }, [
    effectiveView,
    collectionId,
    effectiveSavedSearchId,
    clearSelection,
    setActiveCollectionId,
  ]);

  // Quick Copy Coordinator (Ctrl+Shift+C: Bibliography, Ctrl+Shift+A: In-text Citation)
  useQuickCopyCoordinator({
    spaceId,
    items: displayedItems,
  });

  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      if (!canEdit || isTrash || !onDirectFilesUpload) return;
      if (e.dataTransfer.types.includes('Files')) {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(true);
      }
    },
    [canEdit, isTrash, onDirectFilesUpload],
  );

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (!canEdit || isTrash || !onDirectFilesUpload) return;
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        const files = Array.from(e.dataTransfer.files);
        onDirectFilesUpload(files);
      }
    },
    [canEdit, isTrash, onDirectFilesUpload],
  );

  const displayedItemsRef = React.useRef(displayedItems);
  React.useEffect(() => {
    displayedItemsRef.current = displayedItems;
  }, [displayedItems]);

  const handleDetachItems = useCallback(
    (itemIds: string[]) => {
      if (!collectionId || !itemIds.length) return;
      const validIds = itemIds.filter((itemId) => {
        const targetItem = displayedItemsRef.current.find((it) => it.id === itemId);
        return !isItemProcessing(targetItem);
      });
      if (validIds.length < itemIds.length) {
        toast.warning('Cannot remove files that are currently uploading or processing', {
          id: 'library-item-guard',
        });
      }
      if (validIds.length === 0) return;
      const targetCol = collections.find((c) => c.id === collectionId);
      void executeCommand(
        createBatchDetachCommand({
          collectionId,
          collectionName: targetCol?.name,
          itemIds: validIds,
          detachMutation,
          assignMutation,
        }),
      ).catch(() => undefined);
    },
    [collectionId, collections, detachMutation, assignMutation, executeCommand],
  );

  const handleDetachItem = useCallback(
    (itemId: string) => handleDetachItems([itemId]),
    [handleDetachItems],
  );

  const { setSorting } = nav;

  const lastLoadMoreAtRef = React.useRef(0);
  const handleLoadMore = useCallback(() => {
    const now = Date.now();
    if (isFetching || !hasNextPage || now - lastLoadMoreAtRef.current < 150) {
      return;
    }
    lastLoadMoreAtRef.current = now;
    setActivePage(activePage + 1);
  }, [isFetching, hasNextPage, setActivePage, activePage]);

  const handleSortChange = useCallback(
    (columnKey: string, direction: 'asc' | 'desc') => {
      const nextOrderBy = toLibraryOrderBy(columnKey) ?? 'createdAt';
      setDisplayOptions((prev) => ({
        ...prev,
        orderBy: nextOrderBy,
        orderDirection: direction,
      }));
      setSorting(nextOrderBy, direction);
      clearSelection();
    },
    [setDisplayOptions, setSorting, clearSelection],
  );

  if (isDuplicates) {
    return (
      <DuplicatesContent
        spaceId={spaceId}
        canEdit={canEdit}
        onMergeGroup={onMergeDuplicateGroup}
        onSelectedGroupChange={onSelectedDuplicateGroupChange}
      />
    );
  }

  if (isFeed) {
    return (
      <FeedViewContent
        feedId={feedId || nav.feedId}
        spaceId={spaceId}
        canEdit={canEdit}
      />
    );
  }

  if (isLoading) {
    return <ContentSkeleton rowCount={10} />;
  }

  if (isError) {
    return (
      <WorkspaceErrorState
        title="Unable to load references"
        description={
          isAccessDenied
            ? 'Access to this library was denied or the project scope is no longer valid. Switch to your personal library to continue.'
            : 'An issue occurred while loading the reference library. Other features remain unaffected.'
        }
        error={error || new Error('Internal Server Error')}
        action={
          isAccessDenied ? (
            <Button variant="ghost"
              type="button"
              onClick={() => {
                useSpaceStore.getState().setPersonalSpace();
              }}
              className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal whitespace-normal has-[>svg]:px-3 text-inherit hover:bg-transparent hover:bg-foreground inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-12 font-medium bg-foreground text-background hover:bg-foreground/90 transition-colors cursor-pointer select-none"
            >
              Switch to My Library
            </Button>
          ) : undefined
        }
      />
    );
  }

  if (displayedItems.length === 0) {
    const activeCollection = collectionId ? collections.find((c) => c.id === collectionId) : undefined;
    return (
      <LibraryEmptyState
        canEdit={canEdit}
        search={nav.search}
        activeFilter={isSavedSearchView ? 'saved-search' : (view || nav.filterParam)}
        collectionId={collectionId}
        collectionName={activeCollection?.name}
        onDirectFilesUpload={onDirectFilesUpload}
      />
    );
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="h-full w-full relative flex flex-col overflow-hidden"
    >
      {isDragOver && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-background/85 backdrop-blur-sm border-2 border-dashed border-primary pointer-events-none animate-in fade-in-50 duration-150">
          <UploadCloud className="size-10 text-muted-foreground animate-pulse mb-2" strokeWidth={1.5} />
          <p className="text-14 font-semibold text-foreground">Drop files to upload</p>
          <p className="text-12 text-foreground">PDF, BibTeX, RIS will be uploaded directly</p>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden">
        <ErrorBoundary variant="section" featureName="Reference Table">
          <ItemTable
            items={displayedItems}
            totalCount={totalCount}
            hasNextPage={hasNextPage}
            isLoadingMore={isFetching && activePage > 1}
            onLoadMore={hasNextPage ? handleLoadMore : undefined}
            displayOptions={effectiveDisplayOptions}
            onSortChange={handleSortChange}
            spaceId={spaceId}
            collectionId={collectionId}
            onDetachItem={canEdit && !isTrash && collectionId ? handleDetachItem : undefined}
            onDetachItems={canEdit && !isTrash && collectionId ? handleDetachItems : undefined}
            isTrash={isTrash}
            canEdit={canEdit}
            canDelete={canDelete}
            canPurge={canPurge}
          />
        </ErrorBoundary>
      </div>

      {/* Floating Multi-Selection Action Bar */}
      <BatchBar
        items={displayedItems}
        collectionId={collectionId}
        view={isSavedSearchView ? 'saved-search' : effectiveView}
        collections={collections}
        isTrash={isTrash}
        spaceId={spaceId}
        canEdit={canEdit}
        canDelete={canDelete}
        canPurge={canPurge}
      />
    </div>
  );
}

export default LibraryContent;

