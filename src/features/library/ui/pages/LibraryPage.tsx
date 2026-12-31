'use client';

import React, { useMemo, useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import dynamic from 'next/dynamic';
import { Trash2, Files, Rss, Star, Inbox, Award, ShieldAlert, History } from 'lucide-react';
import { LibraryTopbar, type BreadcrumbItem } from '@/features/library/ui/topbar/LibraryTopbar';
import {
  LibraryContent,
  ITEM_LIST_FIELDS,
  PAGE_SIZE,
} from '@/features/library/ui/content/LibraryContent';
import { LibraryInspector } from '@/features/library/ui/inspector/LibraryInspector';
import { ErrorBoundary } from '@/shared/components/ui/error-boundary';
import {
  useLibraryNavigation,
  useActiveLibrarySpace,
  useLibraryPermissions,
  useLibraryDeltaSync,
} from '@/features/library/core/coordinator/navigation.coordinator';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import {
  MEDIA_QUERY_TABLET,
  subscribeMediaQuery,
  useIsTablet,
} from '@/shared/hooks/use-media-query';
import {
  useLibraryCommandStore,
} from '@/features/library/core/manager/command.manager';
import {
  clearGroupMergeDraft,
  computeDuplicateSetKey,
  mergeDuplicatesWithUndo,
  getGroupMergeDraft,
  useMergeDuplicates,
  useDuplicateGroups,
} from '@/features/library/subsystems/curation/core/curation.coordinator';
import { useIngestMutation } from '@/features/library/subsystems/ingestion/core/ingestion.coordinator';
import {
  extractExplicitUserMergeOverrides,
  selectBestMasterItemId,
} from '@/features/library/subsystems/curation/core/curation.view-model';
import { useFeedsStore, isFeedEntryInLibrary } from '@/features/library/subsystems/feeds/core/feeds.store';
import { useSpaceStore, useProjects } from '@/features/library/core/adapters/external-features.adapter';
import { useProcessModalStore } from '@/features/library/subsystems/ingestion/core/process-modal.store';
import { useCollectionsQuery } from '@/features/library/core/coordinator/collection.coordinator';
import { useSavedSearches } from '@/features/library/core/coordinator/saved-search.coordinator';
import {
  useTrash,
  useLibraryBootstrapQuery,
  useLibraryCountsQuery,
  useItemTypes,
  useCreateLibraryItemMutation,
  useBatchRestoreItemsMutation,
  useUpdateLibraryItemMutation,
  useLibraryCacheSynchronizer,
} from '@/features/library/core/coordinator/item-action.coordinator';
import { formatItemTypeLabel } from '@/features/library/core/view-models/library.view-model';
import { parseEmojiPrefix } from '@/features/library/core/view-models/library.view-model';
import { getCollectionBreadcrumbPath } from '@/features/library/core/view-models/library.view-model';
import { type ParsedFeedEntry } from '@/features/library/subsystems/feeds/core/feeds.view-model';
import { saveFeedEntry } from '@/features/library/subsystems/feeds/core/feeds.coordinator';
import type { Item, DuplicateGroup, Collection } from '@/features/library/types/core.types';
import { partitionLibraryUploadFiles } from '@/features/library/subsystems/ingestion/domain/upload-file-policy';

const DuplicateMergeInspector = dynamic(
  () => import('@/features/library/subsystems/curation/ui/DuplicateMergeInspector').then((m) => m.DuplicateMergeInspector),
  { ssr: false }
);
const FeedItemInspector = dynamic(
  () => import('@/features/library/subsystems/feeds/ui/FeedItemInspector').then((m) => m.FeedItemInspector),
  { ssr: false }
);

interface LibraryPageProps {
  spaceId?: string;
  collectionId?: string;
  feedId?: string;
  view?: string;
  title?: string;
}

const FILTER_TITLE_MAP: Record<string, string> = {
  'my-publications': 'My Publications',
  retracted: 'Retracted Items',
  starred: 'Starred Items',
  unfiled: 'Unfiled Items',
  trash: 'Trash',
  duplicates: 'Duplicate Items',
  recent: 'Recently Read',
  feed: 'Feeds',
};

const FILTER_ICON_MAP: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number | string }>> = {
  starred: Star,
  unfiled: Inbox,
  duplicates: Files,
  'my-publications': Award,
  retracted: ShieldAlert,
  trash: Trash2,
  recent: History,
  feed: Rss,
};

const emptySubscribe = () => () => {};

/**
 * Modern Workspace Engine Library Page
 * Decoupled layout frame combining 5 autonomous UI zones.
 */
export function LibraryPage({
  spaceId: propSpaceId,
  collectionId: propCollectionId,
  feedId: propFeedId,
  view,
  title,
}: LibraryPageProps) {
  const router = useRouter();
  const nav = useLibraryNavigation();
  const params = useParams<{ collectionId?: string; spaceId?: string; feedId?: string }>();
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const openModal = useLibraryUIStore((s) => s.openModal);
  const setActiveItem = useLibraryUIStore((s) => s.setActiveItem);
  const selectOnly = useLibraryUIStore((s) => s.selectOnly);
  const isInspectorOpen = useLibraryUIStore((s) => s.isInspectorOpen);
  const setIsInspectorOpen = useLibraryUIStore((s) => s.setIsInspectorOpen);
  const displayOptions = useLibraryUIStore((s) => s.displayOptions);
  const setCommandScope = useLibraryCommandStore((s) => s.setSpaceId);
  const clearCommandHistory = useLibraryCommandStore((s) => s.clearHistory);
  const executeCommand = useLibraryCommandStore((s) => s.executeCommand);
  const startBatchUpload = useProcessModalStore((s) => s.startBatchUpload);
  const feeds = useFeedsStore((s) => s.feeds);
  const loadFeeds = useFeedsStore((s) => s.loadFeeds);
  const triggerRefresh = useFeedsStore((s) => s.triggerRefresh);
  const selectedFeedEntry = useFeedsStore((s) => s.selectedFeedEntry);
  const readEntryIds = useFeedsStore((s) => s.readEntryIds);
  const currentFeedEntries = useFeedsStore((s) => s.currentFeedEntries);
  const toggleEntryRead = useFeedsStore((s) => s.toggleEntryRead);
  const markEntryAsRead = useFeedsStore((s) => s.markEntryAsRead);
  const markAllEntriesAsRead = useFeedsStore((s) => s.markAllEntriesAsRead);
  const savedEntryIds = useFeedsStore((s) => s.savedEntryIds);
  const savingEntryIds = useFeedsStore((s) => s.savingEntryIds);
  const markEntrySaved = useFeedsStore((s) => s.markEntrySaved);
  const setEntrySaving = useFeedsStore((s) => s.setEntrySaving);

  const isSavedSearchView = nav.isSavedSearchView;
  const effectiveView = view || (nav.filterParam && nav.filterParam !== 'saved-search' ? nav.filterParam : undefined);
  const effectiveFeedId = propFeedId || params?.feedId || nav.feedId;

  const currentFeed = useMemo(() => {
    if (!effectiveFeedId) return feeds[0];
    return feeds.find((f) => f.id === effectiveFeedId);
  }, [feeds, effectiveFeedId]);

  const { spaceId: activeSpaceId, isProject, name: spaceName } = useActiveLibrarySpace();
  const { projects, isLoading: isLoadingProjects, isError: isProjectsError } = useProjects();
  const validateOrHealSpace = useSpaceStore((s) => s.validateOrHealSpace);

  // Proactive auto-heal workspace space and library scope if active project is inaccessible / deleted
  React.useEffect(() => {
    if (
      isProject &&
      !params?.spaceId &&
      !isLoadingProjects &&
      !isProjectsError &&
      Array.isArray(projects)
    ) {
      validateOrHealSpace(projects);
    }
  }, [
    isProject,
    params?.spaceId,
    isLoadingProjects,
    isProjectsError,
    projects,
    validateOrHealSpace,
  ]);

  const effectiveSpaceId =
    propSpaceId ||
    activeSpaceId;

  const { queryClient, invalidateScopeItemsAndCounts, resolveCachedItem } =
    useLibraryCacheSynchronizer(effectiveSpaceId);

  const effectiveCollectionId =
    propCollectionId || params?.collectionId || undefined;

  const {
    canEditItem: canEdit,
    canDeleteItem,
    canPurgeItem,
  } = useLibraryPermissions();
  const isTablet = useIsTablet();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    if (window.matchMedia(MEDIA_QUERY_TABLET).matches) {
      setIsInspectorOpen(false);
    }
    return subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        setIsInspectorOpen(false);
      }
    });
  }, [setIsInspectorOpen]);

  // Master-Detail Layout: Auto-open Inspector when viewing RSS feeds on desktop (>= 1024px)
  React.useEffect(() => {
    if (effectiveView === 'feed') {
      void loadFeeds({ spaceId: effectiveSpaceId });
      if (
        typeof window === 'undefined' ||
        typeof window.matchMedia !== 'function' ||
        !window.matchMedia(MEDIA_QUERY_TABLET).matches
      ) {
        setIsInspectorOpen(true);
      }
    }
  }, [effectiveView, effectiveSpaceId, loadFeeds, setIsInspectorOpen]);

  const filterTitle = effectiveView === 'feed'
    ? (currentFeed ? currentFeed.name : 'Feeds')
    : (effectiveView ? FILTER_TITLE_MAP[effectiveView] : undefined);
  const resolvedTitle =
    filterTitle ||
    (title && title !== 'Library' && title !== 'My Library' ? title : undefined);

  const hasActiveSearch = Boolean(nav.search?.trim());
  const isTrashView = effectiveView === 'trash';
  const isRecentView = effectiveView === 'recent';
  const isStandardOrderBy =
    displayOptions?.orderBy && displayOptions.orderBy !== 'relevance'
      ? displayOptions.orderBy
      : 'createdAt';
  const effectiveOrderBy =
    (nav.orderBy === 'relevance' && !hasActiveSearch
      ? undefined
      : nav.orderBy) ||
    (hasActiveSearch && !isSavedSearchView && !isTrashView && !isRecentView
      ? 'relevance'
      : isStandardOrderBy);
  const effectiveOrderDirection =
    nav.orderDirection ||
    (effectiveOrderBy === 'relevance' && !nav.orderDirection
      ? 'desc'
      : displayOptions?.orderDirection);

  const bootstrapItemParams = useMemo(
    () => ({
      collectionId: effectiveCollectionId,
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
      page: nav.page,
      limit: PAGE_SIZE,
    }),
    [
      effectiveCollectionId,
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
      nav.page,
    ],
  );

  const shouldBootstrapIncludeItems =
    !isSavedSearchView && effectiveView !== 'duplicates' && effectiveView !== 'feed';

  // Single-request workspace bootstrap: populates counts, collections, savedSearches,
  // itemTypes, syncVersion, feedSubscriptions, and initial items into TanStack Query cache.
  useLibraryBootstrapQuery(effectiveSpaceId, bootstrapItemParams, {
    includeItems: shouldBootstrapIncludeItems,
  });

  // Warm up dynamic item types schema from backend authoritative registry
  useItemTypes(effectiveSpaceId);
  useLibraryDeltaSync(effectiveSpaceId);

  const { data: collections = [] } = useCollectionsQuery(effectiveSpaceId);
  const collectionList: Collection[] = collections;
  const { savedSearches } = useSavedSearches(effectiveSpaceId, { enabled: isSavedSearchView });
  const collectionMap = useMemo(() => {
    const map = new Map<string, (typeof collections)[number]>();
    for (const c of collections) {
      if (c?.id) map.set(c.id, c);
    }
    return map;
  }, [collections]);

  const currentCollection = effectiveCollectionId
    ? collectionMap.get(effectiveCollectionId)
    : undefined;
  const currentSavedSearch = nav.savedSearchId
    ? savedSearches.find((s) => s.id === nav.savedSearchId)
    : undefined;

  const duplicateGroupsQuery = useDuplicateGroups(effectiveSpaceId, {
    enabled: effectiveView === 'duplicates',
  });

  const [selectedDuplicateGroup, setSelectedDuplicateGroup] = useState<DuplicateGroup | null>(null);
  const [selectedDuplicateGroupKey, setSelectedDuplicateGroupKey] = useState<string | null>(null);
  const [prevSpaceId, setPrevSpaceId] = useState<string>(effectiveSpaceId);
  if (prevSpaceId !== effectiveSpaceId) {
    setPrevSpaceId(effectiveSpaceId);
    setSelectedDuplicateGroup(null);
    setSelectedDuplicateGroupKey(null);
  }
  const dismissDuplicateGroupRef = useRef<((groupKey: string) => Promise<void> | void) | null>(null);
  const openMergeModalRef = useRef<((group: DuplicateGroup, groupKey?: string) => void) | null>(null);

  // Deep linking & Scope transition guard: prevent old scope's URL ?item= or duplicate group from leaking into new scope
  const prevSpaceIdRef = React.useRef<string>(effectiveSpaceId);
  const lastConsumedItemIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    setCommandScope(effectiveSpaceId);
    const scopeChanged = prevSpaceIdRef.current !== effectiveSpaceId;
    if (scopeChanged) {
      prevSpaceIdRef.current = effectiveSpaceId;
      lastConsumedItemIdRef.current = nav.selectedItemId ?? null;
      return;
    }
    const selectedId = nav.selectedItemId;
    if (selectedId && selectedId !== lastConsumedItemIdRef.current) {
      lastConsumedItemIdRef.current = selectedId;
      setActiveItem(selectedId);
      selectOnly(selectedId);
      setIsInspectorOpen(true);
    }
  }, [effectiveSpaceId, nav.selectedItemId, setActiveItem, selectOnly, setIsInspectorOpen, setCommandScope]);

  // Breadcrumb navigation with full ancestor chain
  const breadcrumbs = useMemo<BreadcrumbItem[] | undefined>(() => {
    const rootName = isMounted && isProject ? (spaceName || 'Project Library') : 'My Library';
    if (isSavedSearchView && currentSavedSearch) {
      const { label: cleanName } = parseEmojiPrefix(currentSavedSearch.name);
      return [
        { id: '__root__', name: rootName },
        { id: currentSavedSearch.id, name: cleanName },
      ];
    }
    if (effectiveView === 'feed') {
      return [
        { id: '__feeds__', name: 'Feeds', icon: Rss, clickable: false },
        ...(currentFeed
          ? [
              {
                id: currentFeed.id,
                name: currentFeed.name,
                switcherPlaceholder: 'Find feed...',
                switcherOptions: feeds.map((f) => ({
                  id: f.id,
                  name: f.name,
                  isActive: f.id === currentFeed.id,
                  icon: Rss,
                })),
                onSelectSwitcherOption: (feedId: string) => {
                  router.push(`/library/feeds/${feedId}`);
                },
              },
            ]
          : []),
      ];
    }
    // For smart filters/pages (e.g. Duplicates, Trash, Starred, Unfiled, etc.), show single title with icon instead of breadcrumbs
    if (effectiveView && !currentCollection) {
      return undefined;
    }
    if (resolvedTitle && resolvedTitle !== 'My Library' && resolvedTitle !== 'Library' && !currentCollection) {
      return undefined;
    }
    if (!currentCollection) return undefined;

    const crumbs: BreadcrumbItem[] = [{ id: '__root__', name: rootName, clickable: false }];
    const chain = getCollectionBreadcrumbPath(collections, currentCollection.id);
    const collectionsByParent = new Map<string | null, typeof collections>();
    for (const col of collections) {
      const key = col.parentId || null;
      const group = collectionsByParent.get(key);
      if (group) group.push(col);
      else collectionsByParent.set(key, [col]);
    }
    for (const c of chain) {
      const siblings = collectionsByParent.get(c.parentId || null) ?? [];
      crumbs.push({
        id: c.id,
        name: c.name,
        switcherPlaceholder: 'Find collection...',
        switcherOptions: siblings.map((s) => ({
          id: s.id,
          name: s.name,
          isActive: s.id === c.id,
        })),
        onSelectSwitcherOption: (colId: string) => {
          nav.navigateToCollection(colId);
        },
      });
    }
    return crumbs;
  }, [isSavedSearchView, currentSavedSearch, currentCollection, collections, isMounted, isProject, spaceName, resolvedTitle, effectiveView, currentFeed, feeds, router, nav]);

  const handleNavigateCrumb = (crumbId?: string) => {
    if (!crumbId || crumbId === '__root__') {
      router.push('/library');
      return;
    }
    if (effectiveView === 'feed') {
      if (!crumbId || crumbId === '__feeds__') {
        router.push('/library/feeds');
        return;
      }
      router.push(`/library/feeds/${crumbId}`);
      return;
    }
    nav.navigateToCollection(crumbId);
  };

  // Shared upload handler
  const processUpload = (files: File[]) => {
    if (!files?.length) return;
    const { accepted, rejected } = partitionLibraryUploadFiles(files);
    if (rejected.length > 0) {
      toast.warning(`Skipped ${rejected.length} unsupported file${rejected.length === 1 ? '' : 's'}.`);
    }
    if (accepted.length === 0) {
      toast.error('Unsupported file format', {
        description: 'Please upload PDF or supported bibliography files.',
      });
      return;
    }
    void startBatchUpload(accepted, {
      spaceId: effectiveSpaceId,
      collectionId: effectiveCollectionId,
      queryClient,
    });
  };

  const handleDirectFilesUpload = processUpload;
  const handleDirectFolderUpload = (files: File[], _folderName: string) => processUpload(files);

  const { mutateAsync: createItem } = useCreateLibraryItemMutation(
    effectiveSpaceId,
    effectiveCollectionId,
  );

  // Manual reference creation handler
  const handleNewManualItem = async (itemType: string) => {
    const label = formatItemTypeLabel(itemType);
    const toastId = toast.loading(`Creating ${label}...`, { id: 'create-ref' });
    try {
      const newItem = await createItem({
        itemType,
        title: `Untitled ${label}`,
        collectionIds: effectiveCollectionId ? [effectiveCollectionId] : undefined,
      });

      const createdId = newItem?.id;
      if (createdId) {
        setActiveItem(createdId);
        selectOnly(createdId);
        setIsInspectorOpen(true);
      }

      toast.success(`${label} created`, {
        description: 'Ready to edit in the details inspector.',
        id: toastId,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not create reference.';
      toast.error(`Failed to create ${label}`, {
        description: message,
        id: toastId,
      });
    }
  };

  const isTrash = effectiveView === 'trash';
  const { trashItems, emptyTrash } = useTrash(effectiveSpaceId, { enabled: isTrash });
  const clearSelection = useLibraryUIStore((s) => s.clearSelection);

  const handleEmptyTrash = () => {
    if (trashItems.length === 0) {
      toast.info('Trash is already empty', { id: 'empty-trash' });
      return;
    }
    openModal('EMPTY_TRASH', {
      permanent: true,
      onConfirm: async () => {
        try {
          await emptyTrash();
          clearCommandHistory();
          clearSelection();
        } catch (err: unknown) {
          toast.error('Failed to empty trash', { id: 'empty-trash-error' });
          throw err;
        }
      },
    });
  };

  const { data: countsData } = useLibraryCountsQuery(effectiveSpaceId);
  const displayCount = useMemo(() => {
    if (isTrash) return countsData?.trash ?? trashItems.length;
    if (effectiveView === 'duplicates') {
      return duplicateGroupsQuery.data?.duplicateGroups?.length ?? 0;
    }
    if (effectiveView === 'unfiled') {
      return countsData?.unfiled;
    }
    if (effectiveView === 'starred') {
      return countsData?.starred;
    }
    if (isSavedSearchView) {
      return currentSavedSearch?.cachedCount ?? 0;
    }
    if (currentCollection) {
      const showSubcollections = displayOptions?.includeSubcollections ?? true;
      if (showSubcollections && currentCollection.recursiveItemCount !== undefined) {
        return currentCollection.recursiveItemCount;
      }
      return currentCollection.itemCount ?? 0;
    }
    return countsData?.total;
  }, [
    isTrash,
    countsData?.trash,
    countsData?.unfiled,
    countsData?.starred,
    trashItems.length,
    effectiveView,
    duplicateGroupsQuery.data?.duplicateGroups?.length,
    isSavedSearchView,
    currentSavedSearch?.cachedCount,
    currentCollection,
    displayOptions?.includeSubcollections,
    countsData?.total,
  ]);

  const mergeMutation = useMergeDuplicates(effectiveSpaceId);
  const restoreItemsMutation = useBatchRestoreItemsMutation(effectiveSpaceId);
  const updateItemMutation = useUpdateLibraryItemMutation(effectiveSpaceId);

  const handleSelectedDuplicateGroupChange = useCallback(
    (
      group: DuplicateGroup | null,
      groupKey: string | null,
      dismissGroup: (groupKey: string) => Promise<void> | void,
      openMerge: (group: DuplicateGroup, groupKey?: string) => void,
    ) => {
      setSelectedDuplicateGroup(group);
      setSelectedDuplicateGroupKey(groupKey);
      dismissDuplicateGroupRef.current = dismissGroup;
      openMergeModalRef.current = openMerge;
    },
    [],
  );

  const selectedDuplicateGroupItems: Item[] = useMemo(() => {
    if (effectiveView !== 'duplicates' || !selectedDuplicateGroup) return [];
    return selectedDuplicateGroup.items;
  }, [effectiveView, selectedDuplicateGroup]);

  const handleExecuteDuplicateMerge = useCallback(
    async (
      masterPaper: Item,
      mergedFields: Partial<Item>,
      duplicateIdsToDelete: string[],
    ) => {
      await mergeDuplicatesWithUndo({
        masterPaper,
        mergedFields,
        duplicateIdsToDelete,
        effectiveSpaceId,
        resolveCachedItem,
        executeCommand,
        mergeMutation,
        restoreMutation: restoreItemsMutation,
        updateItemMutation,
        invalidateScopeItemsAndCounts,
      });
    },
    [
      effectiveSpaceId,
      executeCommand,
      invalidateScopeItemsAndCounts,
      mergeMutation,
      resolveCachedItem,
      restoreItemsMutation,
      updateItemMutation,
    ],
  );

  const handleMergeDuplicateGroup = useCallback(
    async (group: DuplicateGroup, groupKey: string) => {
      const items: Item[] = group.items;
      if (items.length < 2) return;
      const setKey = computeDuplicateSetKey(items);
      const draft = getGroupMergeDraft(setKey) || getGroupMergeDraft(groupKey);
      const masterId =
        (draft?.selectedMasterId && items.some((it) => it.id === draft.selectedMasterId)
          ? draft.selectedMasterId
          : undefined) ||
        group.recommendedMasterId ||
        selectBestMasterItemId(items) ||
        items[0]?.id;
      const masterPaper = items.find((it) => it.id === masterId) || items[0];
      if (!masterPaper) return;
      const duplicateIdsToDelete = items
        .map((it) => it.id)
        .filter((id): id is string => Boolean(id && id !== masterPaper.id));
      if (duplicateIdsToDelete.length === 0) return;

      const overrides = draft?.fieldOverrides
        ? extractExplicitUserMergeOverrides(items, masterPaper.id, draft.fieldOverrides)
        : {};
      await handleExecuteDuplicateMerge(masterPaper, overrides, duplicateIdsToDelete);
      clearGroupMergeDraft(groupKey);
      clearGroupMergeDraft(setKey);
    },
    [handleExecuteDuplicateMerge],
  );

  const { mutateAsync: ingestFeedItem } = useIngestMutation(effectiveSpaceId);

  const handleSaveFeedItemFromInspector = async (entry: ParsedFeedEntry, targetColId?: string) => {
    await saveFeedEntry({
      entry,
      spaceId: effectiveSpaceId,
      targetCollectionId: targetColId,
      createItem,
      ingestItem: ingestFeedItem,
      collections: collectionList,
      markEntryAsRead: (id) => markEntryAsRead(id, effectiveSpaceId),
      setEntrySaving,
      markEntrySaved,
    });
  };

  const savedSearchTitle = currentSavedSearch
    ? parseEmojiPrefix(currentSavedSearch.name).label
    : undefined;

  const displayTitle =
    resolvedTitle ||
    (isSavedSearchView && savedSearchTitle ? savedSearchTitle : undefined) ||
    (currentCollection ? currentCollection.name : undefined) ||
    (isMounted && isProject ? (spaceName || 'Project Library') : 'My Library');

  return (
    <div className="flex h-full w-full min-h-0 relative">
      {/* Main Workspace (Topbar + Data Content) */}
      <div className="flex flex-1 flex-col min-w-0 min-h-0 overflow-hidden">
        <LibraryTopbar
          title={displayTitle}
          icon={
            isTrash
              ? Trash2
              : ((effectiveView && effectiveView !== 'feed') ? FILTER_ICON_MAP[effectiveView] : undefined)
          }
          count={effectiveView === 'feed' ? undefined : displayCount}
          breadcrumbs={breadcrumbs}
          onNavigateCrumb={handleNavigateCrumb}
          spaceId={effectiveSpaceId}
          canEdit={canEdit}
          canPurge={canPurgeItem}
          isTrash={isTrash}
          onEmptyTrash={canPurgeItem && isTrash ? handleEmptyTrash : undefined}
          isFeed={effectiveView === 'feed'}
          onRefreshFeed={
            effectiveView === 'feed'
              ? () => {
                  triggerRefresh();
                  toast.info(`Refreshing "${currentFeed?.name || 'feed'}"...`, { id: 'feed-refresh', duration: 2000 });
                }
              : undefined
          }
          onMarkAllFeedRead={
            effectiveView === 'feed'
              ? () => {
                  const allIds = currentFeedEntries.map((e) => e.id);
                  if (allIds.length > 0) {
                    markAllEntriesAsRead(allIds, effectiveSpaceId);
                  } else if (selectedFeedEntry) {
                    markAllEntriesAsRead([selectedFeedEntry.id], effectiveSpaceId);
                  }
                  toast.success(`Marked all articles in "${currentFeed?.name || 'feed'}" as read`, { id: 'feed-mark-read', duration: 2000 });
                }
              : undefined
          }
          onDirectFolderUpload={canEdit ? handleDirectFolderUpload : undefined}
          onAddLink={canEdit ? () => openModal('ADD_BY_IDENTIFIER', { collectionId: effectiveCollectionId }) : undefined}
          onNewManualItem={canEdit ? handleNewManualItem : undefined}
          onAddCollection={
            canEdit
              ? () => openModal('CREATE_COLLECTION', { parentId: effectiveCollectionId })
              : undefined
          }
          onImportFromUser={
            canEdit && isMounted && isProject
              ? () => openModal('IMPORT_FROM_USER')
              : undefined
          }
          isSubcollection={Boolean(effectiveCollectionId)}
        />
        <div className="flex-1 overflow-hidden min-h-0 relative">
          <LibraryContent
            spaceId={effectiveSpaceId}
            collectionId={effectiveCollectionId}
            savedSearchId={isSavedSearchView ? nav.savedSearchId : undefined}
            feedId={effectiveFeedId}
            view={effectiveView}
            canEdit={canEdit}
            canDelete={canDeleteItem}
            canPurge={canPurgeItem}
            onDirectFilesUpload={canEdit ? handleDirectFilesUpload : undefined}
            onUpload={canEdit ? () => openModal('UPLOAD_PDF', { collectionId: effectiveCollectionId, mode: 'file' }) : undefined}
            onAddIdentifier={canEdit ? () => openModal('ADD_BY_IDENTIFIER', { collectionId: effectiveCollectionId }) : undefined}
            onMergeDuplicateGroup={
              effectiveView === 'duplicates' ? handleMergeDuplicateGroup : undefined
            }
            onSelectedDuplicateGroupChange={
              effectiveView === 'duplicates' ? handleSelectedDuplicateGroupChange : undefined
            }
          />
        </div>
      </div>

      {/* Inspector Panel (Right side details, metadata, attachments, duplicate merge workbench, or Feed Inspector) */}
      <ErrorBoundary variant="section" featureName="Metadata Inspector">
        {effectiveView === 'duplicates' && selectedDuplicateGroupItems.length >= 2 ? (
          isInspectorOpen ? (
            isTablet ? (
              isMounted && typeof document !== 'undefined' ? (
                createPortal(
                  <div className="lg:hidden">
                    <div
                      onClick={() => setIsInspectorOpen(false)}
                      className="fixed inset-0 z-40 bg-black/50"
                      aria-hidden="true"
                    />
                    <aside
                      aria-label="Merge duplicate items"
                      className="fixed inset-y-0 right-0 z-50 w-[calc(100vw-24px)] max-w-md h-full border-l border-border bg-background flex flex-col overflow-hidden shadow-raised-200"
                    >
                      <DuplicateMergeInspector
                        items={selectedDuplicateGroupItems}
                        recommendedMasterId={selectedDuplicateGroup?.recommendedMasterId}
                        canEdit={canEdit}
                        onClose={() => setIsInspectorOpen(false)}
                        onOpenModal={() => {
                          if (selectedDuplicateGroup) {
                            openMergeModalRef.current?.(
                              selectedDuplicateGroup,
                              selectedDuplicateGroupKey || undefined,
                            );
                          }
                        }}
                        onMerge={handleExecuteDuplicateMerge}
                        onDismiss={async () => {
                          if (selectedDuplicateGroupKey) {
                            await dismissDuplicateGroupRef.current?.(selectedDuplicateGroupKey);
                          }
                          setSelectedDuplicateGroup(null);
                          setSelectedDuplicateGroupKey(null);
                        }}
                      />
                    </aside>
                  </div>,
                  document.body,
                )
              ) : null
            ) : (
              <div className="hidden lg:flex w-96 xl:w-[420px] h-full shrink-0 flex-col overflow-hidden border-l border-border bg-background">
                <DuplicateMergeInspector
                  items={selectedDuplicateGroupItems}
                  recommendedMasterId={selectedDuplicateGroup?.recommendedMasterId}
                  canEdit={canEdit}
                  onClose={() => setIsInspectorOpen(false)}
                  onOpenModal={() => {
                    if (selectedDuplicateGroup) {
                      openMergeModalRef.current?.(
                        selectedDuplicateGroup,
                        selectedDuplicateGroupKey || undefined,
                      );
                    }
                  }}
                  onMerge={handleExecuteDuplicateMerge}
                  onDismiss={async () => {
                    if (selectedDuplicateGroupKey) {
                      await dismissDuplicateGroupRef.current?.(selectedDuplicateGroupKey);
                    }
                    setSelectedDuplicateGroup(null);
                    setSelectedDuplicateGroupKey(null);
                  }}
                />
              </div>
            )
          ) : null
        ) : effectiveView === 'feed' ? (
          isInspectorOpen && selectedFeedEntry ? (
            isTablet ? (
              isMounted && typeof document !== 'undefined' ? (
                createPortal(
                  <div className="lg:hidden">
                    <div
                      onClick={() => setIsInspectorOpen(false)}
                      className="fixed inset-0 z-40 bg-black/50"
                      aria-hidden="true"
                    />
                    <aside
                      aria-label="Feed article details"
                      className="fixed inset-y-0 right-0 z-50 w-[calc(100vw-24px)] max-w-md h-full border-l border-border bg-background flex flex-col overflow-hidden shadow-raised-200"
                    >
                      <FeedItemInspector
                        entry={selectedFeedEntry}
                        feedTitle={currentFeed?.name}
                        collections={collectionList}
                        canEdit={canEdit}
                        isRead={selectedFeedEntry ? readEntryIds.has(selectedFeedEntry.id) : false}
                        isSaving={selectedFeedEntry ? savingEntryIds.includes(selectedFeedEntry.id) : false}
                        isSaved={isFeedEntryInLibrary(selectedFeedEntry, savedEntryIds)}
                        onToggleRead={(id) => toggleEntryRead(id, effectiveSpaceId)}
                        onSave={handleSaveFeedItemFromInspector}
                        onClose={() => setIsInspectorOpen(false)}
                      />
                    </aside>
                  </div>,
                  document.body,
                )
              ) : null
            ) : (
              <div className="hidden lg:flex w-[420px] xl:w-[480px] 2xl:w-[520px] h-full shrink-0 flex-col overflow-hidden border-l border-border bg-background">
                <FeedItemInspector
                  entry={selectedFeedEntry}
                  feedTitle={currentFeed?.name}
                  collections={collectionList}
                  canEdit={canEdit}
                  isRead={selectedFeedEntry ? readEntryIds.has(selectedFeedEntry.id) : false}
                  isSaving={selectedFeedEntry ? savingEntryIds.includes(selectedFeedEntry.id) : false}
                  isSaved={isFeedEntryInLibrary(selectedFeedEntry, savedEntryIds)}
                  onToggleRead={(id) => toggleEntryRead(id, effectiveSpaceId)}
                  onSave={handleSaveFeedItemFromInspector}
                  onClose={() => setIsInspectorOpen(false)}
                />
              </div>
            )
          ) : null
        ) : (
          <LibraryInspector spaceId={effectiveSpaceId} canEdit={canEdit} />
        )}
      </ErrorBoundary>

      {/* Modals (Centralized Dialog Bus) */}
      {/* LibraryModals mounted at LibraryLayout */}
    </div>
  );
}

export default LibraryPage;
