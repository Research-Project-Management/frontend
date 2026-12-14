import type { SavedFeedSubscription } from '@/features/library/types/ingestion.types';

/**
 * SDK Upward Ports (Hollywood Principle / Dependency Inversion)
 *
 * Lower layers (`sdk/clients`, `sdk/queries`) MUST NEVER import from upper layers
 * (`core/adapters`, `core/store`, `core/coordinator`, `ui`, or UI toast libraries).
 * Instead, `sdk/` defines these Ports and invokes them when events occur ("Don't call us,
 * we'll call you"). Upper layers (`core/`) register concrete implementations at bootstrap.
 */

// ---------------------------------------------------------------------------
// 1. Binary Cache Port (SDK HTTP Client -> Core IndexedDB Storage Adapter)
// ---------------------------------------------------------------------------

interface BinaryCachePort {
  extractUserNamespace: (token?: string | null) => string;
  getDocumentBinary: (key: string) => Promise<Blob | null>;
  saveDocumentBinary: (key: string, blob: Blob) => Promise<void>;
  deleteDocumentBinary: (key: string) => Promise<void>;
  clearAll: () => Promise<void>;
  invalidateBlobCache?: (url?: string, options?: { spaceId?: string }) => Promise<void>;
}

const defaultBinaryCachePort: BinaryCachePort = {
  extractUserNamespace: () => 'anon',
  getDocumentBinary: async () => null,
  saveDocumentBinary: async () => {},
  deleteDocumentBinary: async () => {},
  clearAll: async () => {},
  invalidateBlobCache: async () => {},
};

let activeBinaryCachePort: BinaryCachePort = defaultBinaryCachePort;

export function registerBinaryCachePort(port: BinaryCachePort): () => void {
  activeBinaryCachePort = port;
  return () => {
    if (activeBinaryCachePort === port) {
      activeBinaryCachePort = defaultBinaryCachePort;
    }
  };
}

export function getBinaryCachePort(): BinaryCachePort {
  return activeBinaryCachePort;
}

// ---------------------------------------------------------------------------
// 2. Ingestion Progress & Notification Port (SDK Polling -> Core Process Modal & Toasts)
// ---------------------------------------------------------------------------

interface IngestionProgressPort {
  startBackgroundRun: (params: {
    runId: string;
    itemId: string;
    title: string;
    spaceId: string;
    autoMinimize?: boolean;
  }) => void;
  updateBackgroundItem: (
    itemId: string,
    patch: { status: 'PROCESSING' | 'SUCCEEDED' | 'FAILED'; title?: string; error?: string },
  ) => void;
  completeBackgroundRun: (errorMessage?: string) => void;
  hasBackgroundItem: (itemId: string) => boolean;
  notifyLoading: (message: string, id?: string) => void;
  notifySuccess: (title: string, description: string, id?: string) => void;
  notifyError: (title: string, description: string, id?: string) => void;
  dismissNotification?: (id?: string) => void;
}

const defaultIngestionProgressPort: IngestionProgressPort = {
  startBackgroundRun: () => {},
  updateBackgroundItem: () => {},
  completeBackgroundRun: () => {},
  hasBackgroundItem: () => false,
  notifyLoading: () => {},
  notifySuccess: () => {},
  notifyError: () => {},
  dismissNotification: () => {},
};

let activeIngestionProgressPort: IngestionProgressPort = defaultIngestionProgressPort;

export function registerIngestionProgressPort(port: IngestionProgressPort): () => void {
  activeIngestionProgressPort = port;
  return () => {
    if (activeIngestionProgressPort === port) {
      activeIngestionProgressPort = defaultIngestionProgressPort;
    }
  };
}

export function getIngestionProgressPort(): IngestionProgressPort {
  return activeIngestionProgressPort;
}

// ---------------------------------------------------------------------------
// 3. Feed Hydration Port (SDK Queries -> Core Feeds Store)
// ---------------------------------------------------------------------------

interface FeedHydrationObserver {
  onServerFeedsHydrated: (feeds: SavedFeedSubscription[], spaceId?: string) => void;
  onReadEntriesHydrated: (entryIds: Iterable<string>) => void;
  onLoadFeedsFallback?: (options?: {
    force?: boolean;
    spaceId?: string;
  }) => Promise<SavedFeedSubscription[]>;
  onAddFeed?: (
    name: string,
    url: string,
    retentionDays?: SavedFeedSubscription['retentionDays'],
    options?: {
      cleanupReadAfter?: SavedFeedSubscription['cleanupReadAfter'];
      cleanupUnreadAfter?: SavedFeedSubscription['cleanupUnreadAfter'];
      spaceId?: string;
    },
  ) => Promise<SavedFeedSubscription> | SavedFeedSubscription;
  onUpdateFeed?: (
    id: string,
    updates: Partial<Omit<SavedFeedSubscription, 'id'>>,
    spaceId?: string,
  ) => Promise<void>;
  onRemoveFeed?: (id: string, spaceId?: string) => Promise<void>;
  getFeeds?: (spaceId?: string) => SavedFeedSubscription[];
}

let activeFeedObserver: FeedHydrationObserver | null = null;
const lastHydratedFeedsBySpace = new Map<string, string>();
let fallbackFeeds: SavedFeedSubscription[] = [];

const defaultFeedHydrationObserver: FeedHydrationObserver = {
  onServerFeedsHydrated: (feeds) => {
    fallbackFeeds = Array.isArray(feeds) ? [...feeds] : [];
  },
  onReadEntriesHydrated: () => {},
  onLoadFeedsFallback: async () => fallbackFeeds,
  onAddFeed: (name, url, retentionDays = 30, options) => {
    const trimmedUrl = url.trim();
    const trimmedName =
      name.trim() || trimmedUrl.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 42);
    const unreadDays = options?.cleanupUnreadAfter ?? retentionDays ?? 30;
    const readDays = options?.cleanupReadAfter ?? 7;
    const created: SavedFeedSubscription = {
      id: `feed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmedName,
      url: trimmedUrl,
      retentionDays: unreadDays,
      cleanupReadAfter: readDays,
      cleanupUnreadAfter: unreadDays,
    };
    fallbackFeeds = [...fallbackFeeds.filter((f) => f.id !== created.id), created];
    return created;
  },
  onUpdateFeed: async (id, updates) => {
    fallbackFeeds = fallbackFeeds.map((f) => (f.id === id ? { ...f, ...updates } : f));
  },
  onRemoveFeed: async (id) => {
    fallbackFeeds = fallbackFeeds.filter((f) => f.id !== id);
  },
  getFeeds: () => fallbackFeeds,
};

function getEffectiveFeedObserver(): FeedHydrationObserver {
  return activeFeedObserver ?? defaultFeedHydrationObserver;
}

export function registerFeedHydrationObserver(observer: FeedHydrationObserver): () => void {
  activeFeedObserver = observer;
  return () => {
    if (activeFeedObserver === observer) {
      activeFeedObserver = null;
      lastHydratedFeedsBySpace.clear();
    }
  };
}

function buildFeedSnapshotSignature(feeds: SavedFeedSubscription[]): string {
  return feeds
    .map(
      (f) =>
        `${f.id}|${f.name}|${f.url}|${f.retentionDays ?? ''}|${f.cleanupReadAfter ?? ''}|${f.cleanupUnreadAfter ?? ''}`,
    )
    .join(';;');
}

export function notifyServerFeedsHydrated(
  feeds: SavedFeedSubscription[],
  spaceId?: string,
): void {
  const observer = getEffectiveFeedObserver();
  if (!Array.isArray(feeds)) return;
  const scopePrefix = spaceId ?? 'user';
  const nextSignature = buildFeedSnapshotSignature(feeds);
  const currentScopedFeeds = observer.getFeeds?.(spaceId) ?? [];
  if (
    nextSignature === lastHydratedFeedsBySpace.get(scopePrefix) &&
    buildFeedSnapshotSignature(currentScopedFeeds) === nextSignature
  ) {
    return;
  }
  lastHydratedFeedsBySpace.set(scopePrefix, nextSignature);
  observer.onServerFeedsHydrated(feeds, spaceId);
}

export function notifyReadEntriesHydrated(entryIds: Iterable<string>): void {
  getEffectiveFeedObserver().onReadEntriesHydrated(entryIds);
}

export async function invokeLoadFeedsFallback(options?: {
  force?: boolean;
  spaceId?: string;
}): Promise<SavedFeedSubscription[]> {
  const observer = getEffectiveFeedObserver();
  if (observer.onLoadFeedsFallback) {
    return observer.onLoadFeedsFallback(options);
  }
  return observer.getFeeds?.(options?.spaceId) ?? [];
}

export async function invokeAddFeed(
  name: string,
  url: string,
  retentionDays?: SavedFeedSubscription['retentionDays'],
  options?: {
    cleanupReadAfter?: SavedFeedSubscription['cleanupReadAfter'];
    cleanupUnreadAfter?: SavedFeedSubscription['cleanupUnreadAfter'];
    spaceId?: string;
  },
): Promise<SavedFeedSubscription> {
  const observer = getEffectiveFeedObserver();
  if (!observer.onAddFeed) {
    return defaultFeedHydrationObserver.onAddFeed!(name, url, retentionDays, options);
  }
  return observer.onAddFeed(name, url, retentionDays, options);
}

export async function invokeUpdateFeed(
  id: string,
  updates: Partial<Omit<SavedFeedSubscription, 'id'>>,
  spaceId?: string,
): Promise<void> {
  await getEffectiveFeedObserver().onUpdateFeed?.(id, updates, spaceId);
}

export async function invokeRemoveFeed(id: string, spaceId?: string): Promise<void> {
  await getEffectiveFeedObserver().onRemoveFeed?.(id, spaceId);
}

export function getRegisteredFeedsSnapshot(spaceId?: string): SavedFeedSubscription[] {
  return getEffectiveFeedObserver().getFeeds?.(spaceId) ?? [];
}

// ---------------------------------------------------------------------------
// 4. Draft Cache Clear Event Port (SDK Mutations -> Core Curation Draft Cache)
// ---------------------------------------------------------------------------

type DraftCacheClearListener = (groupKey?: string) => void;

const draftCacheClearListeners = new Set<DraftCacheClearListener>();

export function registerDraftCacheClearListener(listener: DraftCacheClearListener): () => void {
  draftCacheClearListeners.add(listener);
  return () => {
    draftCacheClearListeners.delete(listener);
  };
}

export function notifyDraftCacheCleared(groupKey?: string): void {
  draftCacheClearListeners.forEach((listener) => listener(groupKey));
}

// ---------------------------------------------------------------------------
// 5. Navigation Prefetch Port (SDK Cache Patcher -> External Shell Prefetcher)
// ---------------------------------------------------------------------------

interface NavigationPrefetchPort {
  prefetchLibraryCollection: (
    queryClient: unknown,
    projectId: string | undefined,
    collectionId: string,
  ) => void;
  prefetchLibrarySpaceScope: (queryClient: unknown, spaceId: string) => void;
}

const defaultNavigationPrefetchPort: NavigationPrefetchPort = {
  prefetchLibraryCollection: () => {},
  prefetchLibrarySpaceScope: () => {},
};

let activeNavigationPrefetchPort: NavigationPrefetchPort = defaultNavigationPrefetchPort;

export function registerNavigationPrefetchPort(port: NavigationPrefetchPort): () => void {
  activeNavigationPrefetchPort = port;
  return () => {
    if (activeNavigationPrefetchPort === port) {
      activeNavigationPrefetchPort = defaultNavigationPrefetchPort;
    }
  };
}

export function getNavigationPrefetchPort(): NavigationPrefetchPort {
  return activeNavigationPrefetchPort;
}

// ---------------------------------------------------------------------------
// 6. External Integration Port (SDK Ingestion -> External Settings Integration Service)
// ---------------------------------------------------------------------------

interface ExternalIntegrationPort {
  getCollectionBibtex: (
    provider: 'zotero' | 'mendeley',
    remoteCollectionId: string,
  ) => Promise<{ bibtex?: string }>;
}

const defaultExternalIntegrationPort: ExternalIntegrationPort = {
  getCollectionBibtex: async () => ({ bibtex: '' }),
};

let activeExternalIntegrationPort: ExternalIntegrationPort = defaultExternalIntegrationPort;

export function registerExternalIntegrationPort(port: ExternalIntegrationPort): () => void {
  activeExternalIntegrationPort = port;
  return () => {
    if (activeExternalIntegrationPort === port) {
      activeExternalIntegrationPort = defaultExternalIntegrationPort;
    }
  };
}

export function getExternalIntegrationPort(): ExternalIntegrationPort {
  return activeExternalIntegrationPort;
}

// ---------------------------------------------------------------------------
// 7. Notification Port (Headless SDK Queries -> Core Toast / Notification UI)
// ---------------------------------------------------------------------------

interface NotificationOptions {
  id?: string | number;
  description?: string;
}

interface NotificationPort {
  loading: (message: string, options?: NotificationOptions) => void;
  success: (message: string, options?: NotificationOptions) => void;
  error: (message: string, options?: NotificationOptions) => void;
  info: (message: string, options?: NotificationOptions) => void;
  warning: (message: string, options?: NotificationOptions) => void;
}

const defaultNotificationPort: NotificationPort = {
  loading: () => {},
  success: () => {},
  error: () => {},
  info: () => {},
  warning: () => {},
};

let activeNotificationPort: NotificationPort = defaultNotificationPort;

export function registerNotificationPort(port: NotificationPort): () => void {
  activeNotificationPort = port;
  return () => {
    if (activeNotificationPort === port) {
      activeNotificationPort = defaultNotificationPort;
    }
  };
}

export const sdkNotify: NotificationPort = {
  loading: (message, options) => activeNotificationPort.loading(message, options),
  success: (message, options) => activeNotificationPort.success(message, options),
  error: (message, options) => activeNotificationPort.error(message, options),
  info: (message, options) => activeNotificationPort.info(message, options),
  warning: (message, options) => activeNotificationPort.warning(message, options),
};

// ---------------------------------------------------------------------------
// 8. Client Storage Port (Headless SDK -> Browser Key-Value Storage)
// ---------------------------------------------------------------------------

interface ClientStoragePort {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

const defaultClientStoragePort: ClientStoragePort = {
  getItem: () => null,
  setItem: () => {},
};

let activeClientStoragePort: ClientStoragePort = defaultClientStoragePort;

export function registerClientStoragePort(port: ClientStoragePort): () => void {
  activeClientStoragePort = port;
  return () => {
    if (activeClientStoragePort === port) {
      activeClientStoragePort = defaultClientStoragePort;
    }
  };
}

export function getClientStoragePort(): ClientStoragePort {
  return activeClientStoragePort;
}
