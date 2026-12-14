import { create } from 'zustand';
import { multiTabBus } from '@/shared/lib/multi-tab';
import {
  loadFeedReadEntryIdsFromStorage, saveFeedReadEntryIdsToStorage, FEED_READ_IDS_STORAGE_KEY,
} from '@/features/library/core/adapters/local-storage.adapter';
import type { SavedFeedSubscription, FeedReadFilterType, FeedRetentionDays } from '@/features/library/types/ingestion.types';
import { mapServerFeedSubscriptions, type ParsedFeedEntry } from '@/features/library/subsystems/feeds/domain/feed-parser';
import { asRecord, getStringField, isRecord } from '@/features/library/domain/type-guards';
import {
  getActiveFeedsGateway, invokeGatewaySafely, isFeedEntryInLibrary, normalizeStoreSpaceId,
  notifySubscribeFailure, registerFeedsGateway, shouldRollbackOptimisticReadUpdate,
} from './feeds-gateway.port';

export { isFeedEntryInLibrary, mapServerFeedSubscriptions, registerFeedsGateway };

type FeedSubscribeOptions = {
  cleanupReadAfter?: FeedRetentionDays;
  cleanupUnreadAfter?: FeedRetentionDays;
  spaceId?: string;
};

interface FeedsStore {
  activeSpaceId: string;
  feeds: SavedFeedSubscription[];
  feedsBySpace: Record<string, SavedFeedSubscription[]>;
  activeFeedId: string | null;
  selectedFeedEntry: ParsedFeedEntry | null;
  currentFeedEntries: ParsedFeedEntry[];
  readFilter: FeedReadFilterType;
  refreshCounter: number;
  readEntryIds: Set<string>;
  savedEntryIds: string[];
  savingEntryIds: string[];
  isLoadingFeeds: boolean;
  hasInitializedFeeds: boolean;
  initializedSpaces: Record<string, boolean>;
  hydrateFeeds: (feeds: SavedFeedSubscription[], spaceId?: string) => void;
  hydrateReadEntries: (entryIds: Iterable<string>) => void;
  hydrateSavedEntries: (entryIds: Iterable<string>) => void;
  loadFeeds: (options?: { force?: boolean; spaceId?: string }) => Promise<void>;
  setActiveFeedId: (id: string | null) => void;
  setSelectedFeedEntry: (entry: ParsedFeedEntry | null) => void;
  setCurrentFeedEntries: (entries: ParsedFeedEntry[]) => void;
  setReadFilter: (filter: FeedReadFilterType) => void;
  triggerRefresh: () => void;
  addFeed: (name: string, url: string, retentionDays?: FeedRetentionDays, options?: FeedSubscribeOptions) => SavedFeedSubscription;
  subscribeFeedAsync: (name: string, url: string, retentionDays?: FeedRetentionDays, options?: FeedSubscribeOptions) => Promise<SavedFeedSubscription>;
  updateFeed: (
    id: string,
    updates: Partial<Omit<SavedFeedSubscription, 'id'>>,
    spaceId?: string,
  ) => Promise<void>;
  removeFeed: (id: string, spaceId?: string) => Promise<void>;
  markEntryAsRead: (entryId: string, spaceId?: string) => void;
  toggleEntryRead: (entryId: string, spaceId?: string) => void;
  markAllEntriesAsRead: (entryIds?: string[], spaceId?: string) => void;
  markFeedAsRead: (feedId: string, spaceId?: string) => Promise<void>;
  isEntryRead: (entryId: string) => boolean;
  markEntrySaved: (id: string) => void;
  setEntrySaving: (id: string, isSaving: boolean) => void;
}

const resolveScopeFeeds = (
  state: Pick<FeedsStore, 'feeds' | 'feedsBySpace' | 'activeSpaceId'>,
  scope: string,
): SavedFeedSubscription[] =>
  state.feedsBySpace[scope] ?? (state.activeSpaceId === scope ? state.feeds : []);

export const useFeedsStore = create<FeedsStore>((set, get) => ({
  activeSpaceId: 'user',
  feeds: [],
  feedsBySpace: {},
  activeFeedId: null,
  selectedFeedEntry: null,
  currentFeedEntries: [],
  readFilter: 'all',
  refreshCounter: 0,
  readEntryIds: loadFeedReadEntryIdsFromStorage(),
  savedEntryIds: [],
  savingEntryIds: [],
  isLoadingFeeds: false,
  hasInitializedFeeds: false,
  initializedSpaces: {},

  hydrateFeeds: (feeds, spaceId) => {
    const scope = normalizeStoreSpaceId(spaceId ?? get().activeSpaceId);
    const list = Array.isArray(feeds) ? feeds : [];
    set((state) => ({
      activeSpaceId: scope,
      feeds: list,
      feedsBySpace: { ...state.feedsBySpace, [scope]: list },
      isLoadingFeeds: false,
      hasInitializedFeeds: true,
      initializedSpaces: { ...state.initializedSpaces, [scope]: true },
    }));
  },

  hydrateReadEntries: (entryIds) => {
    const current = get().readEntryIds;
    let changed = false;
    const next = new Set(current);
    for (const id of entryIds) {
      if (id && !next.has(id)) {
        next.add(id);
        changed = true;
      }
    }
    if (changed) {
      saveFeedReadEntryIdsToStorage(next);
      set({ readEntryIds: next });
    }
  },

  hydrateSavedEntries: (entryIds) => {
    const current = get().savedEntryIds;
    const currentSet = new Set(current);
    const additions: string[] = [];
    for (const id of entryIds) {
      if (id && !currentSet.has(id)) {
        currentSet.add(id);
        additions.push(id);
      }
    }
    if (additions.length > 0) set({ savedEntryIds: [...current, ...additions] });
  },

  loadFeeds: async (options) => {
    const scope = normalizeStoreSpaceId(options?.spaceId ?? get().activeSpaceId);
    const scopeChanged = scope !== get().activeSpaceId;
    if (scopeChanged && get().initializedSpaces[scope] && !options?.force) {
      set({
        activeSpaceId: scope,
        feeds: get().feedsBySpace[scope] ?? [],
        hasInitializedFeeds: true,
      });
      return;
    }
    if (
      (!scopeChanged && get().isLoadingFeeds) ||
      (!options?.force && !scopeChanged && get().hasInitializedFeeds)
    ) {
      return;
    }
    set({
      activeSpaceId: scope,
      isLoadingFeeds: true,
      ...(scopeChanged ? { feeds: get().feedsBySpace[scope] ?? [] } : {}),
    });
    const res = await invokeGatewaySafely(() => getActiveFeedsGateway().getSubscriptions(scope));
    if (!res) {
      set((state) => (state.activeSpaceId === scope ? { isLoadingFeeds: false } : {}));
      return;
    }
    if (res?.data && Array.isArray(res.data)) {
      const mapped = mapServerFeedSubscriptions(
        res.data
          .filter(isRecord)
          .map((item) => {
            const feedRec = asRecord(item.feed);
            return {
              id: getStringField(item, 'id') ?? '',
              feedId: getStringField(item, 'feedId'),
              customTitle: getStringField(item, 'customTitle') ?? null,
              cleanupReadAfter:
                typeof item.cleanupReadAfter === 'number' ? item.cleanupReadAfter : null,
              cleanupUnreadAfter:
                typeof item.cleanupUnreadAfter === 'number' ? item.cleanupUnreadAfter : null,
              feed: feedRec
                ? {
                    title: getStringField(feedRec, 'title') ?? null,
                    url: getStringField(feedRec, 'url') ?? null,
                    lastFetchedAt: getStringField(feedRec, 'lastFetchedAt') ?? null,
                  }
                : null,
            };
          })
          .filter((item) => Boolean(item.id || item.feedId)),
      );
      set((state) => ({
        ...(state.activeSpaceId === scope
          ? { feeds: mapped, isLoadingFeeds: false, hasInitializedFeeds: true }
          : {}),
        feedsBySpace: { ...state.feedsBySpace, [scope]: mapped },
        initializedSpaces: { ...state.initializedSpaces, [scope]: true },
      }));
      return;
    }
    set((state) => ({
      ...(state.activeSpaceId === scope ? { isLoadingFeeds: false, hasInitializedFeeds: true } : {}),
      initializedSpaces: { ...state.initializedSpaces, [scope]: true },
    }));
  },

  setActiveFeedId: (id) => set({ activeFeedId: id, selectedFeedEntry: null }),
  setSelectedFeedEntry: (entry) => set({ selectedFeedEntry: entry }),

  setCurrentFeedEntries: (entries) => {
    const serverReadIds: string[] = [];
    const serverSavedIds: string[] = [];
    const currentRead = get().readEntryIds;
    const currentSaved = get().savedEntryIds;
    const currentSavedSet = new Set(currentSaved);
    for (const entry of entries || []) {
      if (entry?.id && entry.isRead === true && !currentRead.has(entry.id)) {
        serverReadIds.push(entry.id);
      }
      if (
        entry?.id &&
        (entry.isSaved === true || Boolean(entry.savedItemId)) &&
        !currentSavedSet.has(entry.id)
      ) {
        currentSavedSet.add(entry.id);
        serverSavedIds.push(entry.id);
      }
    }
    const updates: Partial<FeedsStore> = { currentFeedEntries: entries };
    if (serverReadIds.length > 0) {
      const nextRead = new Set(currentRead);
      for (const id of serverReadIds) nextRead.add(id);
      updates.readEntryIds = nextRead;
    }
    if (serverSavedIds.length > 0) {
      updates.savedEntryIds = Array.from(new Set([...currentSaved, ...serverSavedIds]));
    }
    set(updates);
  },

  setReadFilter: (filter) => set({ readFilter: filter }),
  triggerRefresh: () => set((state) => ({ refreshCounter: state.refreshCounter + 1 })),

  subscribeFeedAsync: async (name, url, retentionDays = 30, options) => {
    const scope = normalizeStoreSpaceId(options?.spaceId ?? get().activeSpaceId);
    const trimmedUrl = url.trim();
    const explicitName = name.trim();
    const fallbackName = explicitName || trimmedUrl.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 42);
    const unreadDays: FeedRetentionDays = options?.cleanupUnreadAfter ?? retentionDays ?? 30;
    const readDays: FeedRetentionDays = options?.cleanupReadAfter ?? 7;

    const res = await getActiveFeedsGateway().subscribe(
      {
        url: trimmedUrl,
        ...(explicitName ? { customTitle: explicitName } : {}),
        cleanupDays: unreadDays,
        cleanupReadAfter: readDays,
        cleanupUnreadAfter: unreadDays,
      },
      scope,
    );

    const subscription = asRecord(res?.data);
    const subscriptionFeed = asRecord(subscription?.feed);
    const serverId =
      getStringField(subscription, 'feedId') ||
      getStringField(subscriptionFeed, 'id') ||
      getStringField(subscription, 'id') ||
      `feed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const createdFeed: SavedFeedSubscription = {
      id: serverId,
      name:
        getStringField(subscription, 'customTitle') ||
        explicitName ||
        getStringField(subscriptionFeed, 'title') ||
        fallbackName ||
        'Academic Feed',
      url: getStringField(subscriptionFeed, 'url') || trimmedUrl,
      retentionDays: unreadDays,
      cleanupReadAfter: readDays,
      cleanupUnreadAfter: unreadDays,
    };

    set((state) => {
      const nextFeeds = [...resolveScopeFeeds(state, scope).filter((f) => f.id !== createdFeed.id), createdFeed];
      const isActive = state.activeSpaceId === scope;
      return {
        ...(isActive ? { feeds: nextFeeds, activeFeedId: createdFeed.id } : {}),
        feedsBySpace: { ...state.feedsBySpace, [scope]: nextFeeds },
      };
    });

    return createdFeed;
  },

  addFeed: (name, url, retentionDays = 30, options) => {
    const scope = normalizeStoreSpaceId(options?.spaceId ?? get().activeSpaceId);
    const trimmedUrl = url.trim();
    const explicitName = name.trim();
    const trimmedName = explicitName || trimmedUrl.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 42);
    const unreadDays: FeedRetentionDays = options?.cleanupUnreadAfter ?? retentionDays ?? 30;
    const readDays: FeedRetentionDays = options?.cleanupReadAfter ?? 7;
    const localId = `feed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const createdFeed: SavedFeedSubscription = {
      id: localId,
      name: trimmedName,
      url: trimmedUrl,
      retentionDays: unreadDays,
      cleanupReadAfter: readDays,
      cleanupUnreadAfter: unreadDays,
    };

    set((state) => {
      const nextFeeds = [...resolveScopeFeeds(state, scope).filter((f) => f.id !== localId), createdFeed];
      const isActive = state.activeSpaceId === scope;
      return {
        ...(isActive ? { feeds: nextFeeds, activeFeedId: localId } : {}),
        feedsBySpace: { ...state.feedsBySpace, [scope]: nextFeeds },
      };
    });

    const req = invokeGatewaySafely(() =>
      getActiveFeedsGateway().subscribe(
        {
          url: trimmedUrl,
          ...(explicitName ? { customTitle: explicitName } : {}),
          cleanupDays: unreadDays,
          cleanupReadAfter: readDays,
          cleanupUnreadAfter: unreadDays,
        },
        scope,
      ),
    );
    if (req) {
      req
        .then((res) => {
          const subscription = asRecord(res?.data);
          const subscriptionFeed = asRecord(subscription?.feed);
          const serverId =
            getStringField(subscription, 'feedId') ||
            getStringField(subscriptionFeed, 'id') ||
            getStringField(subscription, 'id');
          const feedUrl = getStringField(subscriptionFeed, 'url');
          if (serverId && serverId !== localId) {
            set((state) => {
              const nextFeeds = resolveScopeFeeds(state, scope).map((f) =>
                f.id === localId
                  ? { ...f, id: serverId, url: feedUrl || f.url }
                  : f,
              );
              const isActive = state.activeSpaceId === scope;
              return {
                ...(isActive
                  ? { feeds: nextFeeds, activeFeedId: state.activeFeedId === localId ? serverId : state.activeFeedId }
                  : {}),
                feedsBySpace: { ...state.feedsBySpace, [scope]: nextFeeds },
              };
            });
          }
        })
        .catch((err: unknown) => {
          set((state) => {
            const next = resolveScopeFeeds(state, scope).filter((f) => f.id !== localId);
            const isActive = state.activeSpaceId === scope;
            return {
              ...(isActive
                ? {
                    feeds: next,
                    activeFeedId: state.activeFeedId === localId ? (next[0]?.id ?? null) : state.activeFeedId,
                  }
                : {}),
              feedsBySpace: { ...state.feedsBySpace, [scope]: next },
            };
          });
          notifySubscribeFailure(err, 'Could not subscribe to feed.');
        });
    }

    return createdFeed;
  },

  updateFeed: async (id, updates, spaceId) => {
    const scope = normalizeStoreSpaceId(spaceId ?? get().activeSpaceId);
    const previousFeeds = resolveScopeFeeds(get(), scope);
    const nextFeeds = previousFeeds.map((f) =>
      f.id === id
        ? {
            ...f,
            ...updates,
            ...(updates.cleanupUnreadAfter !== undefined
              ? { retentionDays: updates.cleanupUnreadAfter }
              : updates.retentionDays !== undefined
                ? { cleanupUnreadAfter: updates.retentionDays }
                : {}),
          }
        : f,
    );
    set((state) => ({
      ...(state.activeSpaceId === scope ? { feeds: nextFeeds } : {}),
      feedsBySpace: { ...state.feedsBySpace, [scope]: nextFeeds },
    }));

    try {
      await getActiveFeedsGateway().updateSubscription(
        id,
        {
          customTitle: updates.name,
          cleanupDays: updates.cleanupUnreadAfter ?? updates.retentionDays,
          cleanupReadAfter: updates.cleanupReadAfter,
          cleanupUnreadAfter: updates.cleanupUnreadAfter ?? updates.retentionDays,
          url: updates.url,
        },
        scope,
      );
    } catch (err) {
      set((state) => ({
        ...(state.activeSpaceId === scope ? { feeds: previousFeeds } : {}),
        feedsBySpace: { ...state.feedsBySpace, [scope]: previousFeeds },
      }));
      throw err;
    }
  },

  removeFeed: async (id, spaceId) => {
    const scope = normalizeStoreSpaceId(spaceId ?? get().activeSpaceId);
    const previousFeeds = resolveScopeFeeds(get(), scope);
    const previousActiveId = get().activeSpaceId === scope ? get().activeFeedId : null;
    const nextFeeds = previousFeeds.filter((f) => f.id !== id);
    const nextActiveId = previousActiveId === id ? (nextFeeds[0]?.id ?? null) : previousActiveId;
    set((state) => ({
      ...(state.activeSpaceId === scope ? { feeds: nextFeeds, activeFeedId: nextActiveId } : {}),
      feedsBySpace: { ...state.feedsBySpace, [scope]: nextFeeds },
    }));

    try {
      await getActiveFeedsGateway().unsubscribe(id, scope);
    } catch (err) {
      set((state) => ({
        ...(state.activeSpaceId === scope ? { feeds: previousFeeds, activeFeedId: previousActiveId } : {}),
        feedsBySpace: { ...state.feedsBySpace, [scope]: previousFeeds },
      }));
      throw err;
    }
  },

  markEntryAsRead: (entryId: string, spaceId?: string) => {
    const scope = normalizeStoreSpaceId(spaceId ?? get().activeSpaceId);
    const current = get().readEntryIds;
    if (current.has(entryId)) return;
    const next = new Set(current);
    next.add(entryId);
    saveFeedReadEntryIdsToStorage(next);
    multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
    set({ readEntryIds: next });
    const req = invokeGatewaySafely(() => getActiveFeedsGateway().markItemRead(entryId, true, scope));
    if (req && typeof req.catch === 'function') {
      req.catch((err: unknown) => {
        if (shouldRollbackOptimisticReadUpdate(err)) {
          const rolledBack = new Set(get().readEntryIds);
          rolledBack.delete(entryId);
          saveFeedReadEntryIdsToStorage(rolledBack);
          multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
          set({ readEntryIds: rolledBack });
          notifySubscribeFailure(err, 'Could not sync read status.');
        }
      });
    }
  },

  toggleEntryRead: (entryId: string, spaceId?: string) => {
    const scope = normalizeStoreSpaceId(spaceId ?? get().activeSpaceId);
    const current = get().readEntryIds;
    const isNowRead = !current.has(entryId);
    const next = new Set(current);
    if (!isNowRead) next.delete(entryId);
    else next.add(entryId);
    saveFeedReadEntryIdsToStorage(next);
    multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
    set({ readEntryIds: next });
    const req = invokeGatewaySafely(() =>
      getActiveFeedsGateway().markItemRead(entryId, isNowRead, scope),
    );
    if (req && typeof req.catch === 'function') {
      req.catch((err: unknown) => {
        if (shouldRollbackOptimisticReadUpdate(err)) {
          const rolledBack = new Set(get().readEntryIds);
          if (isNowRead) rolledBack.delete(entryId);
          else rolledBack.add(entryId);
          saveFeedReadEntryIdsToStorage(rolledBack);
          multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
          set({ readEntryIds: rolledBack });
          notifySubscribeFailure(err, 'Could not sync read status.');
        }
      });
    }
  },

  markAllEntriesAsRead: (entryIds?: string[], spaceId?: string) => {
    const scope = normalizeStoreSpaceId(spaceId ?? get().activeSpaceId);
    const resolvedIds =
      entryIds && entryIds.length > 0 ? entryIds : get().currentFeedEntries.map((e) => e.id);
    if (resolvedIds.length === 0) return;
    const previous = get().readEntryIds;
    const newlyMarked = resolvedIds.filter((id) => Boolean(id) && !previous.has(id));
    if (newlyMarked.length === 0) return;
    const next = new Set(previous);
    for (const id of newlyMarked) next.add(id);
    saveFeedReadEntryIdsToStorage(next);
    multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
    set({ readEntryIds: next });
    const req = invokeGatewaySafely(() => getActiveFeedsGateway().markAllRead(resolvedIds, scope));
    if (req && typeof req.catch === 'function') {
      req.catch((err: unknown) => {
        if (shouldRollbackOptimisticReadUpdate(err)) {
          const rolledBack = new Set(get().readEntryIds);
          for (const id of newlyMarked) rolledBack.delete(id);
          saveFeedReadEntryIdsToStorage(rolledBack);
          multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
          set({ readEntryIds: rolledBack });
          notifySubscribeFailure(err, 'Could not mark entries as read.');
        }
      });
    }
  },

  markFeedAsRead: async (feedId: string, spaceId?: string) => {
    const scope = normalizeStoreSpaceId(spaceId ?? get().activeSpaceId);
    const previousFeeds = resolveScopeFeeds(get(), scope);
    const nextScopeFeeds = previousFeeds.map((f) => (f.id === feedId ? { ...f, unreadCount: 0 } : f));
    set((state) => ({
      ...(state.activeSpaceId === scope ? { feeds: nextScopeFeeds } : {}),
      feedsBySpace: { ...state.feedsBySpace, [scope]: nextScopeFeeds },
    }));
    try {
      await getActiveFeedsGateway().markFeedAllRead(feedId, scope);
    } catch (err: unknown) {
      set((state) => ({
        ...(state.activeSpaceId === scope ? { feeds: previousFeeds } : {}),
        feedsBySpace: { ...state.feedsBySpace, [scope]: previousFeeds },
      }));
      notifySubscribeFailure(err, 'Could not mark feed as read.');
      return;
    }
    const res = await invokeGatewaySafely(() => getActiveFeedsGateway().getItems(feedId, undefined, scope));
    const rawItems = Array.isArray(res?.data) ? res.data : [];
    const serverIds = rawItems
      .map((it) => getStringField(it, 'id') || getStringField(it, 'guid') || getStringField(it, 'url'))
      .filter((id): id is string => Boolean(id));
    const currentVisibleIds =
      get().activeSpaceId === scope &&
      (get().activeFeedId === feedId || !get().activeFeedId)
        ? get().currentFeedEntries.flatMap((e) =>
            [e.id, e.doi, e.arxivId].filter((v): v is string => Boolean(v)),
          )
        : [];
    const itemIds = [...serverIds, ...currentVisibleIds];
    if (itemIds.length > 0) {
      const next = new Set(get().readEntryIds);
      for (const id of itemIds) next.add(id);
      saveFeedReadEntryIdsToStorage(next);
      multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
      set({ readEntryIds: next });
    }
  },

  isEntryRead: (entryId: string) => get().readEntryIds.has(entryId),

  markEntrySaved: (id: string) =>
    set((state) =>
      state.savedEntryIds.includes(id)
        ? state
        : { savedEntryIds: [...state.savedEntryIds, id] },
    ),

  setEntrySaving: (id: string, isSaving: boolean) =>
    set((state) => {
      const exists = state.savingEntryIds.includes(id);
      if (isSaving && !exists) return { savingEntryIds: [...state.savingEntryIds, id] };
      if (!isSaving && exists) {
        return { savingEntryIds: state.savingEntryIds.filter((item) => item !== id) };
      }
      return state;
    }),
}));

function rehydrateFeedsReadIdsFromStorage(): void {
  const latestReadIds = loadFeedReadEntryIdsFromStorage();
  useFeedsStore.setState({ readEntryIds: latestReadIds });
}

if (typeof window !== 'undefined') {
  multiTabBus.subscribe((event) => {
    if (event.type === 'FEEDS_READ_IDS_SYNC') {
      rehydrateFeedsReadIdsFromStorage();
    }
  });

  window.addEventListener('storage', (e: StorageEvent) => {
    if (e.key === FEED_READ_IDS_STORAGE_KEY || e.key?.startsWith(`${FEED_READ_IDS_STORAGE_KEY}:`)) {
      rehydrateFeedsReadIdsFromStorage();
    }
  });
}
