import type { FeedSubscriptionResponse } from '@/features/library/types/core.types';
import { libraryClient, resolveLibraryUrl } from '@/features/library/sdk/clients/http.client';

export type { FeedSubscriptionResponse };

const MARK_ALL_READ_BATCH_LIMIT = 200;

export const FeedsService = {
  getSubscriptions: (spaceId?: string) =>
    libraryClient.get<{ data: FeedSubscriptionResponse[] }>(
      resolveLibraryUrl('ingestion', '/feeds/subscriptions', spaceId),
      undefined,
      spaceId,
    ),

  subscribe: (
    data: {
      url: string;
      customTitle?: string;
      cleanupDays?: number;
      cleanupReadAfter?: number;
      cleanupUnreadAfter?: number;
    },
    spaceId?: string,
  ) =>
    libraryClient.post<{ data: unknown }>(
      resolveLibraryUrl('ingestion', '/feeds/subscriptions', spaceId),
      data,
      undefined,
      spaceId,
    ),

  updateSubscription: (
    feedId: string,
    data: {
      customTitle?: string;
      cleanupDays?: number;
      cleanupReadAfter?: number;
      cleanupUnreadAfter?: number;
      url?: string;
    },
    spaceId?: string,
  ) =>
    libraryClient.patch<{ data: unknown }>(
      resolveLibraryUrl('ingestion', `/feeds/subscriptions/${encodeURIComponent(feedId)}`, spaceId),
      data,
      undefined,
      spaceId,
    ),

  unsubscribe: (feedId: string, spaceId?: string) =>
    libraryClient.delete<void>(
      resolveLibraryUrl('ingestion', `/feeds/subscriptions/${encodeURIComponent(feedId)}`, spaceId),
      undefined,
      spaceId,
    ),

  getItems: (
    feedId: string,
    params?: {
      readStatus?: 'read' | 'unread' | 'all';
      limit?: number;
      cursor?: string;
      page?: number;
      search?: string;
      forceRefresh?: boolean;
    },
    spaceId?: string,
  ) =>
    libraryClient.get<{
      data: unknown[];
      meta?: {
        hasNextPage: boolean;
        nextCursor: string | null;
        limit: number;
      };
      hasNextPage?: boolean;
      nextCursor?: string | null;
    }>(
      resolveLibraryUrl('ingestion', `/feeds/${encodeURIComponent(feedId)}/items`, spaceId),
      { params },
      spaceId,
    ),

  markItemRead: (itemId: string, isRead = true, spaceId?: string) =>
    libraryClient.post<{ success: boolean }>(
      resolveLibraryUrl('ingestion', `/feeds/items/${encodeURIComponent(itemId)}/read`, spaceId),
      { isRead },
      undefined,
      spaceId,
    ),

  markAllRead: async (itemIds: string[], spaceId?: string): Promise<{ success: boolean }> => {
    const validIds = Array.isArray(itemIds) ? itemIds.filter(Boolean) : [];
    if (validIds.length === 0) {
      return { success: true };
    }
    const url = resolveLibraryUrl('ingestion', '/feeds/items/mark-all-read', spaceId);
    for (let i = 0; i < validIds.length; i += MARK_ALL_READ_BATCH_LIMIT) {
      const batch = validIds.slice(i, i + MARK_ALL_READ_BATCH_LIMIT);
      await libraryClient.post<{ success: boolean }>(
        url,
        { itemIds: batch },
        undefined,
        spaceId,
      );
    }
    return { success: true };
  },

  markFeedAllRead: (feedId: string, spaceId?: string) =>
    libraryClient.post<{ success: boolean; markedCount?: number }>(
      resolveLibraryUrl('ingestion', `/feeds/${encodeURIComponent(feedId)}/mark-all-read`, spaceId),
      {},
      undefined,
      spaceId,
    ),

  exportOpml: (spaceId?: string) =>
    libraryClient.get<{ data: { opmlXml: string; count: number } }>(
      resolveLibraryUrl('ingestion', '/feeds/opml/export', spaceId),
      undefined,
      spaceId,
    ),

  importOpml: (opmlXml: string, spaceId?: string) =>
    libraryClient.post<{
      data: {
        importedCount: number;
        totalParsed: number;
        subscriptions: FeedSubscriptionResponse[];
      };
    }>(
      resolveLibraryUrl('ingestion', '/feeds/opml/import', spaceId),
      { opmlXml },
      undefined,
      spaceId,
    ),
};
