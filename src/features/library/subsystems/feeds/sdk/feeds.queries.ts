'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  sdkNotify as toast,
  notifyServerFeedsHydrated,
  notifyReadEntriesHydrated,
  invokeLoadFeedsFallback,
  invokeAddFeed,
  invokeUpdateFeed,
  invokeRemoveFeed,
  getRegisteredFeedsSnapshot,
} from '@/features/library/sdk/ports';
import { FeedsService } from '@/features/library/subsystems/feeds/sdk/feeds.client';
import { IngestionService } from '@/features/library/subsystems/ingestion/sdk/ingestion.client';
import { mapServerFeedSubscriptions } from '@/features/library/subsystems/feeds/domain/feed-parser';
import type { SavedFeedSubscription } from '@/features/library/types/ingestion.types';
import { feedKeys, normalizeSpaceId, waitForBootstrapCache } from '@/features/library/sdk/query-keys';

export { feedKeys };

export function useFeedArticlesQuery(
  spaceId: string,
  feedUrl: string | undefined,
  options?: { enabled?: boolean },
) {
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useQuery({
    queryKey: feedKeys.articles(effectiveSpaceId, feedUrl),
    queryFn: async () => {
      const res = await IngestionService.fetchFeed(feedUrl!, false);
      const entries = Array.isArray(res?.entries) ? res.entries : [];
      const readIds: string[] = [];
      entries.forEach((entry, idx) => {
        if (entry?.isRead === true) {
          const entryId = entry.id || (entry as { url?: string }).url || entry.link || `feed-item-${idx}`;
          if (entryId) readIds.push(entryId);
        }
      });
      if (readIds.length > 0) {
        notifyReadEntriesHydrated(readIds);
      }
      return res;
    },
    enabled: Boolean((options?.enabled ?? true) && feedUrl),
    staleTime: 2 * 60 * 1000,
  });
}

export function useFetchFeed() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      param: string | { url: string; forceRefresh?: boolean; silent?: boolean },
    ) => {
      const url = typeof param === 'string' ? param : param.url;
      const forceRefresh = typeof param === 'object' ? param.forceRefresh : false;
      const res = await IngestionService.fetchFeed(url, forceRefresh);
      const entries = Array.isArray(res?.entries) ? res.entries : [];
      const readIds: string[] = [];
      entries.forEach((entry, idx) => {
        if (entry?.isRead === true) {
          const entryId = entry.id || (entry as { url?: string }).url || entry.link || `feed-item-${idx}`;
          if (entryId) readIds.push(entryId);
        }
      });
      if (readIds.length > 0) {
        notifyReadEntriesHydrated(readIds);
      }
      return res;
    },
    onSuccess: (res, variables) => {
      const url = typeof variables === 'string' ? variables : variables.url;
      queryClient.setQueriesData(
        {
          predicate: (q) =>
            Array.isArray(q.queryKey) &&
            q.queryKey[1] === 'feeds' &&
            ((q.queryKey[2] === 'articles' && q.queryKey[3] === (url || '')) ||
              (q.queryKey[3] === 'articles' && q.queryKey[4] === (url || 'none'))),
        },
        res,
      );
    },
    onError: (error: Error, variables) => {
      if (typeof variables === 'object' && variables?.silent) return;
      toast.error('Failed to fetch feed', {
        description: error.message || 'Could not load feed from URL.',
        id: 'feed-fetch',
      });
    },
  });
}

// ── Feed Subscriptions Queries & Mutations (TanStack Query + Store Sync) ─────

export function useFeedSubscriptionsQuery(
  spaceIdOrOptions?: string | { spaceId?: string; enabled?: boolean },
  maybeOptions?: { enabled?: boolean },
) {
  const rawSpaceId =
    typeof spaceIdOrOptions === 'string'
      ? spaceIdOrOptions
      : spaceIdOrOptions?.spaceId;
  const options =
    typeof spaceIdOrOptions === 'object' ? spaceIdOrOptions : maybeOptions;
  const effectiveSpaceId = normalizeSpaceId(rawSpaceId);

  return useQuery({
    queryKey: feedKeys.subscriptions(effectiveSpaceId),
    queryFn: async ({ client, queryKey }) => {
      const seeded = await waitForBootstrapCache<SavedFeedSubscription[]>(
        client,
        effectiveSpaceId,
        queryKey,
      );
      if (seeded !== undefined) {
        notifyServerFeedsHydrated(seeded, effectiveSpaceId);
        return seeded;
      }
      const res = await FeedsService.getSubscriptions(effectiveSpaceId);
      if (res?.data && Array.isArray(res.data)) {
        const mappedFeeds = mapServerFeedSubscriptions(res.data);
        notifyServerFeedsHydrated(mappedFeeds, effectiveSpaceId);
        return mappedFeeds;
      }
      return invokeLoadFeedsFallback({ force: true, spaceId: effectiveSpaceId });
    },
    enabled: options?.enabled ?? true,
    staleTime: 2 * 60 * 1000,
  });
}

export function useSubscribeFeedMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useMutation({
    mutationFn: async ({
      name,
      url,
      retentionDays,
      cleanupReadAfter,
      cleanupUnreadAfter,
    }: {
      name: string;
      url: string;
      retentionDays?: SavedFeedSubscription['retentionDays'];
      cleanupReadAfter?: SavedFeedSubscription['cleanupReadAfter'];
      cleanupUnreadAfter?: SavedFeedSubscription['cleanupUnreadAfter'];
    }): Promise<SavedFeedSubscription> =>
      invokeAddFeed(name, url, retentionDays, {
        cleanupReadAfter,
        cleanupUnreadAfter,
        spaceId: effectiveSpaceId,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: feedKeys.subscriptions(effectiveSpaceId),
      });
    },
  });
}

export function useUpdateFeedSubscriptionMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useMutation({
    mutationFn: async ({
      id,
      updates,
    }: {
      id: string;
      updates: {
        name?: string;
        url?: string;
        retentionDays?: SavedFeedSubscription['retentionDays'];
        cleanupReadAfter?: SavedFeedSubscription['cleanupReadAfter'];
        cleanupUnreadAfter?: SavedFeedSubscription['cleanupUnreadAfter'];
      };
    }): Promise<void> => {
      await invokeUpdateFeed(id, updates, effectiveSpaceId);
    },
    onSuccess: () => {
      queryClient.setQueryData(
        feedKeys.subscriptions(effectiveSpaceId),
        getRegisteredFeedsSnapshot(effectiveSpaceId),
      );
    },
  });
}

export function useUnsubscribeFeedMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      await invokeRemoveFeed(id, effectiveSpaceId);
    },
    onSuccess: () => {
      queryClient.setQueryData(
        feedKeys.subscriptions(effectiveSpaceId),
        getRegisteredFeedsSnapshot(effectiveSpaceId),
      );
    },
  });
}

export function useImportOpmlFeedsMutation(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useMutation({
    mutationFn: async (opmlXml: string) => {
      const res = await FeedsService.importOpml(opmlXml, effectiveSpaceId);
      if (res?.data?.subscriptions && Array.isArray(res.data.subscriptions)) {
        const mappedFeeds = mapServerFeedSubscriptions(res.data.subscriptions);
        notifyServerFeedsHydrated(mappedFeeds, effectiveSpaceId);
      }
      return res?.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: feedKeys.subscriptions(effectiveSpaceId),
      });
    },
  });
}

export function useExportOpmlFeedsMutation(spaceId?: string) {
  const effectiveSpaceId = normalizeSpaceId(spaceId);
  return useMutation({
    mutationFn: async () => {
      const res = await FeedsService.exportOpml(effectiveSpaceId);
      return res?.data;
    },
  });
}
