import { cleanDoi } from '@/features/library/domain/identifiers';
import type { ParsedFeedEntry } from '@/features/library/subsystems/feeds/domain/feed-parser';
import { isProjectSpaceId } from '@/shared/lib/space-scope';

/**
 * Dependency Inversion Port for Feeds transport.
 * `core/store` never imports `sdk/clients` directly; the coordinator composition root
 * registers the concrete `FeedsService` implementation via `registerFeedsGateway`.
 */
export interface FeedsGatewayPort {
  getSubscriptions: (spaceId?: string) => Promise<{ data?: unknown }>;
  subscribe: (
    payload: {
      url: string;
      customTitle?: string;
      cleanupDays?: number;
      cleanupReadAfter?: number;
      cleanupUnreadAfter?: number;
    },
    spaceId?: string,
  ) => Promise<{ data?: unknown }>;
  updateSubscription: (
    id: string,
    payload: {
      customTitle?: string;
      cleanupDays?: number;
      cleanupReadAfter?: number;
      cleanupUnreadAfter?: number;
      url?: string;
    },
    spaceId?: string,
  ) => Promise<unknown>;
  unsubscribe: (id: string, spaceId?: string) => Promise<unknown>;
  markItemRead: (entryId: string, isRead: boolean, spaceId?: string) => Promise<unknown>;
  markAllRead: (entryIds: string[], spaceId?: string) => Promise<unknown>;
  markFeedAllRead: (feedId: string, spaceId?: string) => Promise<unknown>;
  getItems: (feedId: string, params?: undefined, spaceId?: string) => Promise<{ data?: unknown }>;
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

export function getActiveFeedsGateway(): FeedsGatewayPort {
  return activeFeedsGateway;
}

export function registerFeedsGateway(gateway: FeedsGatewayPort): () => void {
  activeFeedsGateway = gateway;
  return () => {
    if (activeFeedsGateway === gateway) {
      activeFeedsGateway = defaultFeedsGateway;
    }
  };
}

export function normalizeStoreSpaceId(spaceId?: string | null): string {
  return isProjectSpaceId(spaceId)
    ? spaceId
    : typeof spaceId === 'string'
      ? spaceId.trim()
      : '';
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

export function shouldRollbackOptimisticReadUpdate(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : '';
  return Boolean(msg && !msg.includes('Network Error') && !msg.includes('fetch'));
}

export function invokeGatewaySafely<T>(fn: () => Promise<T> | undefined): Promise<T> | undefined {
  try {
    return fn();
  } catch (_err) {
    // Offline or unmocked test gateway fallback
    return undefined;
  }
}

export function notifySubscribeFailure(err: unknown, fallback: string): void {
  const message = err instanceof Error && err.message ? err.message : fallback;
  void import('sonner').then(({ toast }) => {
    toast.error(message, { id: 'feed-subscribe-error' });
  });
}
