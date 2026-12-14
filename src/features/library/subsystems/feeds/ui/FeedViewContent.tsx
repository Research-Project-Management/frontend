'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLibraryVirtualizer } from '@/features/library/core/useLibraryVirtualizer';
import {
  useFeedArticlesQuery,
  useFetchFeed,
  useIngestMutation,
} from '@/features/library/subsystems/feeds/core/feeds.coordinator';
import {
  useCreateLibraryItemMutation,
} from '@/features/library/core/coordinator/item-action.coordinator';
import { useCollections } from '@/features/library/core/coordinator/collection.coordinator';
import type { Collection } from '@/features/library/types/core.types';
import {
  normalizeFetchedFeedEntries,
  filterFeedEntriesByRetention,
  filterFeedEntriesByReadAndQuery,
  type ParsedFeedEntry,
  type FeedFetchApiResponse,
} from '@/features/library/subsystems/feeds/core/feeds.view-model';
import { saveFeedEntry } from '@/features/library/subsystems/feeds/core/feeds.coordinator';
import { safeHttpUrl } from '@/features/library/core/view-models/library.view-model';
import { isInputOrModalFocused } from '@/features/library/core/coordinator/shortcuts.coordinator';
import { useFeedsStore, isFeedEntryInLibrary } from '@/features/library/subsystems/feeds/core/feeds.store';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import {
  ContentSkeleton,
  FeedStackIllustration,
  FeedAllReadIllustration,
  SearchStackIllustration,
} from '@/features/library/ui/primitives/LibraryIllustrations';
import { useSearchParams } from 'next/navigation';
import {
  FeedSubNavigationBar,
  FeedArticleRow,
} from '@/features/library/subsystems/feeds/ui/FeedViewCards';

export { FeedSubNavigationBar, FeedArticleRow };

interface FeedViewContentProps {
  feedId?: string | null;
  spaceId?: string;
  canEdit?: boolean;
  onMarkAllRead?: (entryIds: string[]) => void;
}

export function FeedViewContent({
  feedId,
  spaceId = 'user',
  canEdit = true,
}: FeedViewContentProps) {
  const searchParams = useSearchParams();
  const ephemeralSearch = useLibraryUIStore((s) => s.ephemeralFilters.q);
  const searchQuery = ((ephemeralSearch ?? searchParams.get('q')) || '').trim();
  const { mutateAsync: createItem } = useCreateLibraryItemMutation(spaceId);
  const { mutateAsync: ingestItem } = useIngestMutation(spaceId);
  const { collections } = useCollections(spaceId);
  const collectionList = useMemo<Collection[]>(
    () => collections ?? [],
    [collections],
  );

  const feeds = useFeedsStore((s) => s.feeds);
  const loadFeeds = useFeedsStore((s) => s.loadFeeds);
  const refreshCounter = useFeedsStore((s) => s.refreshCounter);
  const readEntryIds = useFeedsStore((s) => s.readEntryIds);
  const savedEntryIds = useFeedsStore((s) => s.savedEntryIds);
  const savingEntryIds = useFeedsStore((s) => s.savingEntryIds);
  const savingEntryIdsSet = useMemo(() => new Set(savingEntryIds), [savingEntryIds]);
  const selectedFeedEntry = useFeedsStore((s) => s.selectedFeedEntry);
  const setSelectedFeedEntry = useFeedsStore((s) => s.setSelectedFeedEntry);
  const setCurrentFeedEntries = useFeedsStore((s) => s.setCurrentFeedEntries);
  const readFilter = useFeedsStore((s) => s.readFilter);
  const setReadFilter = useFeedsStore((s) => s.setReadFilter);
  const markEntryAsRead = useFeedsStore((s) => s.markEntryAsRead);
  const toggleEntryRead = useFeedsStore((s) => s.toggleEntryRead);
  const isEntryRead = useFeedsStore((s) => s.isEntryRead);
  const markEntrySaved = useFeedsStore((s) => s.markEntrySaved);
  const setEntrySaving = useFeedsStore((s) => s.setEntrySaving);

  const [expandedEntryIds, setExpandedEntryIds] = useState<Set<string>>(
    () => new Set(),
  );

  useEffect(() => {
    void loadFeeds({ spaceId });
  }, [loadFeeds, spaceId]);

  const activeFeed = useMemo(() => {
    if (!feedId) return feeds[0];
    return feeds.find((f) => f.id === feedId) || feeds[0];
  }, [feeds, feedId]);

  const prevSyncedFeedIdRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const nextId = activeFeed?.id;
    if (prevSyncedFeedIdRef.current !== nextId) {
      prevSyncedFeedIdRef.current = nextId;
      useFeedsStore.setState({ activeFeedId: nextId ?? null, selectedFeedEntry: null });
    }
  }, [activeFeed?.id]);

  const {
    mutateAsync: fetchAcademicFeed,
    isPending: isRefreshingFeed,
    error: refreshError,
  } = useFetchFeed();
  const feedArticlesQuery = useFeedArticlesQuery(
    spaceId,
    activeFeed?.url,
    {
      enabled: Boolean(activeFeed?.url),
    },
  );
  const isFetching = feedArticlesQuery.isLoading || isRefreshingFeed;

  const rawEntries = useMemo(() => {
    const res = feedArticlesQuery.data as FeedFetchApiResponse | undefined;
    const payload =
      res && typeof res === 'object' && 'data' in res && res.data
        ? res.data
        : res;
    if (
      payload &&
      typeof payload === 'object' &&
      Array.isArray(payload.entries)
    ) {
      return normalizeFetchedFeedEntries(payload.entries);
    }
    return [];
  }, [feedArticlesQuery.data]);

  const feedTitle = useMemo(() => {
    const res = feedArticlesQuery.data as FeedFetchApiResponse | undefined;
    const payload =
      res && typeof res === 'object' && 'data' in res && res.data
        ? res.data
        : res;
    return (
      (payload && typeof payload === 'object' && payload.feedTitle) ||
      activeFeed?.name ||
      ''
    );
  }, [feedArticlesQuery.data, activeFeed?.name]);

  const fetchError =
    refreshError ??
    (feedArticlesQuery.error instanceof Error
      ? feedArticlesQuery.error
      : feedArticlesQuery.error
        ? new Error('Failed to fetch feed')
        : null);

  const toggleAbstract = useCallback((id: string) => {
    setExpandedEntryIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const loadFeedEntries = useCallback(
    async (forceRefresh = false) => {
      if (!activeFeed?.url) {
        return;
      }
      if (!forceRefresh) {
        await feedArticlesQuery.refetch();
        return;
      }
      await fetchAcademicFeed({
        url: activeFeed.url,
        forceRefresh: true,
      })
        .then(() => {
          useFeedsStore.setState((state) => ({
            feeds: state.feeds.map((f) =>
              f.id === activeFeed.id
                ? { ...f, lastRefreshed: new Date().toISOString() }
                : f,
            ),
          }));
        })
        .catch(() => {
          // Mutation error state is captured by useFetchFeed
        });
    },
    [activeFeed, fetchAcademicFeed, feedArticlesQuery],
  );

  const prevRefreshCounter = useRef(refreshCounter);
  useEffect(() => {
    if (refreshCounter > prevRefreshCounter.current) {
      prevRefreshCounter.current = refreshCounter;
      void loadFeedEntries(true);
    }
  }, [loadFeedEntries, refreshCounter]);

  const retentionFilteredEntries = useMemo(
    () =>
      filterFeedEntriesByRetention(rawEntries, activeFeed?.retentionDays, {
        cleanupReadAfter: activeFeed?.cleanupReadAfter,
        cleanupUnreadAfter:
          activeFeed?.cleanupUnreadAfter ?? activeFeed?.retentionDays,
        readEntryIds,
      }),
    [
      rawEntries,
      activeFeed?.retentionDays,
      activeFeed?.cleanupReadAfter,
      activeFeed?.cleanupUnreadAfter,
      readEntryIds,
    ],
  );

  const filteredEntries = useMemo(
    () =>
      filterFeedEntriesByReadAndQuery(
        retentionFilteredEntries,
        readFilter,
        readEntryIds,
        searchQuery,
      ),
    [retentionFilteredEntries, readFilter, readEntryIds, searchQuery],
  );

  useEffect(() => {
    setCurrentFeedEntries(retentionFilteredEntries);
  }, [retentionFilteredEntries, setCurrentFeedEntries]);

  const autoSelectFeedIdRef = useRef<string | null>(null);
  useEffect(() => {
    const feedKey = activeFeed?.id ?? '__none__';
    if (retentionFilteredEntries.length === 0) {
      autoSelectFeedIdRef.current = feedKey;
      if (selectedFeedEntry !== null) {
        setSelectedFeedEntry(null);
      }
      return;
    }
    const feedChanged = autoSelectFeedIdRef.current !== feedKey;
    const stillInFeed =
      selectedFeedEntry !== null &&
      retentionFilteredEntries.some((e) => e.id === selectedFeedEntry.id);
    if (feedChanged || !selectedFeedEntry || !stillInFeed) {
      autoSelectFeedIdRef.current = feedKey;
      const nextEntry = filteredEntries[0] ?? retentionFilteredEntries[0] ?? null;
      setSelectedFeedEntry(nextEntry);
    }
  }, [activeFeed?.id, filteredEntries, retentionFilteredEntries, selectedFeedEntry, setSelectedFeedEntry]);

  const parentRef = useRef<HTMLDivElement>(null);

  const rowVirtualizer = useLibraryVirtualizer({
    count: filteredEntries.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 110,
    overscan: 10,
  });

  const isItemInLibrary = useCallback(
    (entry: ParsedFeedEntry) =>
      isFeedEntryInLibrary(entry, savedEntryIds),
    [savedEntryIds],
  );

  const handleSaveEntry = useCallback(
    async (entry: ParsedFeedEntry, targetCollectionId?: string) => {
      await saveFeedEntry({
        entry,
        spaceId,
        targetCollectionId,
        createItem,
        ingestItem,
        collections: collectionList,
        markEntryAsRead,
        setEntrySaving,
        markEntrySaved,
      });
    },
    [
      collectionList,
      createItem,
      ingestItem,
      markEntryAsRead,
      markEntrySaved,
      spaceId,
      setEntrySaving,
    ],
  );

  const keydownHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keydownHandlerRef.current = (e: KeyboardEvent) => {
      if (isInputOrModalFocused(e.target)) {
        return;
      }

      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        (e.key === 'S' || e.key === 's')
      ) {
        if (selectedFeedEntry && canEdit) {
          e.preventDefault();
          void handleSaveEntry(selectedFeedEntry);
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '`' || e.key === 'm') {
        if (selectedFeedEntry) {
          e.preventDefault();
          toggleEntryRead(selectedFeedEntry.id, spaceId);
        }
      } else if (e.key === 's') {
        if (selectedFeedEntry && canEdit) {
          e.preventDefault();
          void handleSaveEntry(selectedFeedEntry);
        }
      } else if (e.key === 'o') {
        const safeUrl = selectedFeedEntry?.url ? safeHttpUrl(selectedFeedEntry.url) : null;
        if (safeUrl && selectedFeedEntry) {
          e.preventDefault();
          window.open(safeUrl, '_blank', 'noopener,noreferrer');
          if (!isEntryRead(selectedFeedEntry.id)) {
            markEntryAsRead(selectedFeedEntry.id, spaceId);
          }
        }
      } else if (e.key === 'r') {
        e.preventDefault();
        void loadFeedEntries(true);
      } else if (e.key === 'j' || e.key === 'ArrowDown') {
        if (filteredEntries.length === 0) return;
        e.preventDefault();
        const currentIndex = filteredEntries.findIndex(
          (item) => item.id === selectedFeedEntry?.id,
        );
        const nextIndex =
          currentIndex < filteredEntries.length - 1 ? currentIndex + 1 : 0;
        const nextEntry = filteredEntries[nextIndex];
        setSelectedFeedEntry(nextEntry);
        rowVirtualizer.scrollToIndex(nextIndex, { align: 'auto' });
        if (!isEntryRead(nextEntry.id)) {
          markEntryAsRead(nextEntry.id, spaceId);
        }
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        if (filteredEntries.length === 0) return;
        e.preventDefault();
        const currentIndex = filteredEntries.findIndex(
          (item) => item.id === selectedFeedEntry?.id,
        );
        const prevIndex =
          currentIndex > 0 ? currentIndex - 1 : filteredEntries.length - 1;
        const prevEntry = filteredEntries[prevIndex];
        setSelectedFeedEntry(prevEntry);
        rowVirtualizer.scrollToIndex(prevIndex, { align: 'auto' });
        if (!isEntryRead(prevEntry.id)) {
          markEntryAsRead(prevEntry.id, spaceId);
        }
      }
    };
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => keydownHandlerRef.current(e);
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSelectEntry = useCallback(
    (entry: ParsedFeedEntry) => {
      if (!isEntryRead(entry.id)) {
        markEntryAsRead(entry.id, spaceId);
      }
      setSelectedFeedEntry(entry);
    },
    [isEntryRead, markEntryAsRead, setSelectedFeedEntry, spaceId],
  );

  if (!activeFeed) {
    return (
      <WorkspaceEmptyState
        illustration={FeedStackIllustration}
        title="No RSS feeds subscribed"
        description="Stay updated with preprints and peer-reviewed articles by subscribing to feeds."
      />
    );
  }

  return (
    <div className="h-full w-full flex flex-col overflow-hidden bg-background">
      <FeedSubNavigationBar
        readFilter={readFilter}
        onChangeReadFilter={setReadFilter}
        lastRefreshed={activeFeed?.lastRefreshed}
        isFetching={isFetching}
        onSync={() => void loadFeedEntries(true)}
      />

      <div
        ref={parentRef}
        className="flex-1 overflow-y-auto min-h-0 bg-transparent pb-10 scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {isFetching && rawEntries.length === 0 ? (
          <div className="p-3">
            <ContentSkeleton rowCount={8} />
          </div>
        ) : fetchError ? (
          <WorkspaceErrorState
            title="Failed to load RSS feed"
            description="Unable to reach or parse the RSS feed URL. The remote server may be temporarily down or blocking external requests."
            error={fetchError}
            className="h-full min-h-[440px]"
          />
        ) : filteredEntries.length === 0 ? (
          searchQuery ? (
            <WorkspaceEmptyState
              illustration={SearchStackIllustration}
              title="No matching articles"
              description={`No feed articles matched "${searchQuery}". Try checking for spelling errors or searching with different keywords.`}
              className="h-full min-h-[400px]"
            />
          ) : readFilter === 'unread' ? (
            <WorkspaceEmptyState
              illustration={FeedAllReadIllustration}
              title="All caught up!"
              description="You have read all articles in this feed."
              className="h-full min-h-[400px]"
            />
          ) : readFilter === 'read' ? (
            <WorkspaceEmptyState
              illustration={FeedStackIllustration}
              title="No read articles"
              description="Articles you read in this feed will be listed here."
              className="h-full min-h-[400px]"
            />
          ) : (
            <WorkspaceEmptyState
              illustration={FeedStackIllustration}
              title="No articles in this feed"
              description="The feed returned no articles or might be temporarily unavailable."
              className="h-full min-h-[400px]"
            />
          )
        ) : (
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const entry = filteredEntries[virtualRow.index];
              if (!entry) return null;

              return (
                <div
                  key={entry.id}
                  data-index={virtualRow.index}
                  ref={(el) => rowVirtualizer.measureElement(el)}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                  className="border-b border-border/60"
                >
                  <FeedArticleRow
                    entry={entry}
                    feedTitle={feedTitle}
                    canEdit={canEdit}
                    collectionList={collectionList}
                    isSaving={savingEntryIdsSet.has(entry.id)}
                    isSaved={isItemInLibrary(entry)}
                    isRead={isEntryRead(entry.id)}
                    isExpanded={expandedEntryIds.has(entry.id)}
                    isSelected={selectedFeedEntry?.id === entry.id}
                    onSelectEntry={handleSelectEntry}
                    onToggleRead={(id) => toggleEntryRead(id, spaceId)}
                    onMarkEntryAsRead={(id) => markEntryAsRead(id, spaceId)}
                    onSaveEntry={(ent, colId) => void handleSaveEntry(ent, colId)}
                    onToggleAbstract={toggleAbstract}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default FeedViewContent;
