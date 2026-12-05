import { create } from 'zustand';
import { multiTabBus } from '@/shared/lib/multi-tab';
import {
  loadFeedReadEntryIdsFromStorage,
  saveFeedReadEntryIdsToStorage,
  FEED_READ_IDS_STORAGE_KEY,
} from '@/features/library/core/adapters/local-storage.adapter';
import type {
  SavedFeedSubscription,
  FeedReadFilterType,
  FeedRetentionDays,
} from '@/features/library/types/ingestion.types';
import { cleanDoi } from '@/features/library/domain/identifiers';
import {
  mapServerFeedSubscriptions,
  type ParsedFeedEntry,
} from '@/features/library/subsystems/feeds/domain/feed-parser';

export { mapServerFeedSubscriptions };

/**
 * Dependency Inversion Port for Feeds transport.
 * `core/store` never imports `sdk/clients` directly; the coordinator composition root
 * registers the concrete `FeedsService` implementation via `registerFeedsGateway`.
 */
export interface FeedsGatewayPort {
  getSubscriptions: () => Promise<{ data?: unknown }>;
  subscribe: (payload: {
    url: string;
    customTitle?: string;
    cleanupDays?: number;
    cleanupReadAfter?: number;
    cleanupUnreadAfter?: number;
  }) => Promise<{ data?: unknown }>;
  updateSubscription: (
    id: string,
    payload: {
      customTitle?: string;
      cleanupDays?: number;
      cleanupReadAfter?: number;
      cleanupUnreadAfter?: number;
      url?: string;
    },
  ) => Promise<unknown>;
  unsubscribe: (id: string) => Promise<unknown>;
  markItemRead: (entryId: string, isRead: boolean) => Promise<unknown>;
  markAllRead: (entryIds: string[]) => Promise<unknown>;
  markFeedAllRead: (feedId: string) => Promise<unknown>;
  getItems: (feedId: string) => Promise<{ data?: unknown }>;
}

const defaultFeedsGateway: FeedsGatewayPort = {
  getSubscriptions: async () => ({ data: [] }),
  subscribe: async () => ({ data: {} }),
  updateSubscription: async () => {},
  unsubscribe: async () => {},
  markItemRead: async () => {},
  markAllRead: async () => {},
  markFeedAllRead: async () => {},
  getItems: async () => ({ data: [] }),
};

let activeFeedsGateway: FeedsGatewayPort = defaultFeedsGateway;

export function registerFeedsGateway(gateway: FeedsGatewayPort): () => void {
  activeFeedsGateway = gateway;
  return () => {
    if (activeFeedsGateway === gateway) {
      activeFeedsGateway = defaultFeedsGateway;
    }
  };
}

export interface FeedsStore {
  feeds: SavedFeedSubscription[];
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
  hydrateFeeds: (feeds: SavedFeedSubscription[]) => void;
  hydrateReadEntries: (entryIds: Iterable<string>) => void;
  hydrateSavedEntries: (entryIds: Iterable<string>) => void;
  loadFeeds: (options?: { force?: boolean }) => Promise<void>;
  setActiveFeedId: (id: string | null) => void;
  setSelectedFeedEntry: (entry: ParsedFeedEntry | null) => void;
  setCurrentFeedEntries: (entries: ParsedFeedEntry[]) => void;
  setReadFilter: (filter: FeedReadFilterType) => void;
  triggerRefresh: () => void;
  addFeed: (
    name: string,
    url: string,
    retentionDays?: FeedRetentionDays,
    options?: {
      cleanupReadAfter?: FeedRetentionDays;
      cleanupUnreadAfter?: FeedRetentionDays;
    },
  ) => SavedFeedSubscription;
  updateFeed: (
    id: string,
    updates: Partial<Omit<SavedFeedSubscription, 'id'>>,
  ) => Promise<void>;
  removeFeed: (id: string) => Promise<void>;
  markEntryAsRead: (entryId: string) => void;
  toggleEntryRead: (entryId: string) => void;
  markAllEntriesAsRead: (entryIds?: string[]) => void;
  markFeedAsRead: (feedId: string) => Promise<void>;
  isEntryRead: (entryId: string) => boolean;
  markEntrySaved: (id: string) => void;
  setEntrySaving: (id: string, isSaving: boolean) => void;
}

export function isFeedEntryInLibrary(
  entry: ParsedFeedEntry | null | undefined,
  savedEntryIds: Iterable<string>,
  libraryItems?: Array<{ doi?: string | null; title?: string | null; url?: string | null }>,
): boolean {
  if (!entry) return false;
  const serverFlags = entry as { isSaved?: boolean; savedItemId?: string | null };
  if (serverFlags.isSaved === true || Boolean(serverFlags.savedItemId)) return true;
  const savedSet = savedEntryIds instanceof Set ? savedEntryIds : new Set(savedEntryIds);
  if (savedSet.has(entry.id)) return true;
  if (!libraryItems || libraryItems.length === 0) return false;
  const normalizedDoi = cleanDoi(entry.doi).toLowerCase();
  const normalizedTitle = entry.title?.trim().toLowerCase();
  const normalizedUrl = entry.url?.trim().toLowerCase();
  for (const item of libraryItems) {
    if (normalizedDoi && item.doi && cleanDoi(item.doi).toLowerCase() === normalizedDoi) return true;
    if (normalizedTitle && item.title && item.title.trim().toLowerCase() === normalizedTitle) return true;
    if (normalizedUrl && item.url && item.url.trim().toLowerCase() === normalizedUrl) return true;
  }
  return false;
}

function shouldRollbackOptimisticReadUpdate(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : '';
  return Boolean(msg && !msg.includes('Network Error') && !msg.includes('fetch'));
}

export const useFeedsStore = create<FeedsStore>((set, get) => ({
  feeds: [],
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

  hydrateFeeds: (feeds) =>
    set({
      feeds: Array.isArray(feeds) ? feeds : [],
      isLoadingFeeds: false,
      hasInitializedFeeds: true,
    }),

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
    if (get().isLoadingFeeds || (!options?.force && get().hasInitializedFeeds)) return;
    set({ isLoadingFeeds: true });
    try {
      const res = await activeFeedsGateway.getSubscriptions();
      if (res?.data && Array.isArray(res.data)) {
        set({
          feeds: mapServerFeedSubscriptions(res.data as Parameters<typeof mapServerFeedSubscriptions>[0]),
          isLoadingFeeds: false,
          hasInitializedFeeds: true,
        });
        return;
      }
      set({ isLoadingFeeds: false, hasInitializedFeeds: true });
    } catch {
      // Backend offline or error: allow subsequent retries instead of permanently locking initialization
      set({ isLoadingFeeds: false });
    }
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
      if (entry?.id && (entry.isSaved === true || Boolean(entry.savedItemId)) && !currentSavedSet.has(entry.id)) {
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

  addFeed: (name, url, retentionDays = 30, options) => {
    const trimmedUrl = url.trim();
    const trimmedName =
      name.trim() || trimmedUrl.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 42);
    const unreadDays = (options?.cleanupUnreadAfter ?? retentionDays ?? 30) as FeedRetentionDays;
    const readDays = (options?.cleanupReadAfter ?? 7) as FeedRetentionDays;
    const localId = `feed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const createdFeed: SavedFeedSubscription = {
      id: localId,
      name: trimmedName,
      url: trimmedUrl,
      retentionDays: unreadDays,
      cleanupReadAfter: readDays,
      cleanupUnreadAfter: unreadDays,
    };

    set({ feeds: [...get().feeds.filter((f) => f.id !== localId), createdFeed], activeFeedId: localId });

    void activeFeedsGateway.subscribe({
      url: trimmedUrl,
      customTitle: trimmedName,
      cleanupDays: unreadDays,
      cleanupReadAfter: readDays,
      cleanupUnreadAfter: unreadDays,
    })
      .then((res) => {
        const subscription = (res?.data as { feedId?: string; id?: string; feed?: { id?: string; url?: string } }) || {};
        const serverId = subscription.feedId || subscription.id || subscription.feed?.id;
        if (serverId && serverId !== localId) {
          set((state) => ({
            feeds: state.feeds.map((f) =>
              f.id === localId
                ? { ...f, id: serverId, url: subscription.feed?.url || f.url }
                : f,
            ),
            activeFeedId:
              state.activeFeedId === localId ? serverId : state.activeFeedId,
          }));
        }
      })
      .catch((err: unknown) => {
        set((state) => {
          const next = state.feeds.filter((f) => f.id !== localId);
          return {
            feeds: next,
            activeFeedId:
              state.activeFeedId === localId
                ? (next[0]?.id ?? null)
                : state.activeFeedId,
          };
        });
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Could not subscribe to feed.';
        void import('sonner').then(({ toast }) => {
          toast.error(message, { id: 'feed-subscribe-error' });
        });
      });

    return createdFeed;
  },

  updateFeed: async (id, updates) => {
    const previousFeeds = get().feeds;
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
    set({ feeds: nextFeeds });

    try {
      await activeFeedsGateway.updateSubscription(id, {
        customTitle: updates.name,
        cleanupDays: updates.cleanupUnreadAfter ?? updates.retentionDays,
        cleanupReadAfter: updates.cleanupReadAfter,
        cleanupUnreadAfter: updates.cleanupUnreadAfter ?? updates.retentionDays,
        url: updates.url,
      });
    } catch (err) {
      set({ feeds: previousFeeds });
      throw err;
    }
  },

  removeFeed: async (id) => {
    const previousFeeds = get().feeds;
    const previousActiveId = get().activeFeedId;
    const nextFeeds = previousFeeds.filter((f) => f.id !== id);
    const nextActiveId = previousActiveId === id ? nextFeeds[0]?.id ?? null : previousActiveId;
    set({ feeds: nextFeeds, activeFeedId: nextActiveId });

    try {
      await activeFeedsGateway.unsubscribe(id);
    } catch (err) {
      set({ feeds: previousFeeds, activeFeedId: previousActiveId });
      throw err;
    }
  },

  markEntryAsRead: (entryId: string) => {
    const current = get().readEntryIds;
    if (current.has(entryId)) return;
    const previous = new Set(current);
    const next = new Set(current);
    next.add(entryId);
    saveFeedReadEntryIdsToStorage(next);
    multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
    set({ readEntryIds: next });
    try {
      const req = activeFeedsGateway.markItemRead(entryId, true);
      if (req && typeof req.catch === 'function') {
        req.catch((err: unknown) => {
          if (shouldRollbackOptimisticReadUpdate(err)) {
            saveFeedReadEntryIdsToStorage(previous);
            multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
            set({ readEntryIds: previous });
          }
        });
      }
    } catch {
      // Offline / unmocked test fallback
    }
  },

  toggleEntryRead: (entryId: string) => {
    const current = get().readEntryIds;
    const previous = new Set(current);
    const isNowRead = !current.has(entryId);
    const next = new Set(current);
    if (!isNowRead) next.delete(entryId);
    else next.add(entryId);
    saveFeedReadEntryIdsToStorage(next);
    multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
    set({ readEntryIds: next });
    try {
      const req = activeFeedsGateway.markItemRead(entryId, isNowRead);
      if (req && typeof req.catch === 'function') {
        req.catch((err: unknown) => {
          if (shouldRollbackOptimisticReadUpdate(err)) {
            saveFeedReadEntryIdsToStorage(previous);
            multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
            set({ readEntryIds: previous });
          }
        });
      }
    } catch {
      // Offline / unmocked test fallback
    }
  },

  markAllEntriesAsRead: (entryIds?: string[]) => {
    const resolvedIds =
      entryIds && entryIds.length > 0 ? entryIds : get().currentFeedEntries.map((e) => e.id);
    if (resolvedIds.length === 0) return;
    const previous = new Set(get().readEntryIds);
    const next = new Set(previous);
    for (const id of resolvedIds) {
      if (id) next.add(id);
    }
    saveFeedReadEntryIdsToStorage(next);
    multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
    set({ readEntryIds: next });
    try {
      const req = activeFeedsGateway.markAllRead(resolvedIds);
      if (req && typeof req.catch === 'function') {
        req.catch((err: unknown) => {
          if (shouldRollbackOptimisticReadUpdate(err)) {
            saveFeedReadEntryIdsToStorage(previous);
            multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
            set({ readEntryIds: previous });
          }
        });
      }
    } catch {
      // Offline / unmocked test fallback
    }
  },

  markFeedAsRead: async (feedId: string) => {
    const previousFeeds = get().feeds;
    set((state) => ({
      feeds: state.feeds.map((f) => (f.id === feedId ? { ...f, unreadCount: 0 } : f)),
    }));
    try {
      await activeFeedsGateway.markFeedAllRead(feedId);
    } catch (err: unknown) {
      set({ feeds: previousFeeds });
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Could not mark feed as read.';
      void import('sonner').then(({ toast }) => {
        toast.error(message, { id: 'feed-mark-read-error' });
      });
      return;
    }
    try {
      const res = await activeFeedsGateway.getItems(feedId);
      const items = (res?.data as Array<{ id?: string; guid?: string; url?: string }>) || [];
      const itemIds = items.map((it) => it.id || it.guid || it.url).filter(Boolean) as string[];
      if (itemIds.length > 0) {
        const next = new Set(get().readEntryIds);
        for (const id of itemIds) next.add(id);
        saveFeedReadEntryIdsToStorage(next);
        multiTabBus.publish({ type: 'FEEDS_READ_IDS_SYNC' });
        set({ readEntryIds: next });
      }
    } catch {
      // Ignore item fetch failure after server already marked feed read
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

export function rehydrateFeedsReadIdsFromStorage(): void {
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
