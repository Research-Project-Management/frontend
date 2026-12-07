import {
  type UnifiedIngestionPayload,
  type UnifiedIngestionResponse,
  type IngestionRunSnapshotResponse,
  UnifiedIngestionPayloadSchema,
  UnifiedIngestionResponseSchema,
  IngestionRunSnapshotResponseSchema,
} from '@/features/library/types/core.types';
import {
  resolveFeedVirtualizationPlan,
  mapOpenAlexWorksToFeedEntries,
  mapCrossRefWorksToFeedEntries,
  mapEuropePmcWorksToFeedEntries,
  type FeedEntryApiItem,
} from '@/features/library/subsystems/feeds/domain/feed-parser';
import {
  libraryClient,
  isProjectSpace,
  getIngestionUrl,
  toIngestionSubmission,
} from '@/features/library/sdk/clients/http.client';

const CLIENT_FEED_CACHE_PREFIX = 'flux:feed-cache:v1:';
const CLIENT_FEED_TTL_MS = 60 * 60 * 1000; // 60 minutes local SWR freshness window

import { getClientStoragePort } from '@/features/library/sdk/ports';

interface CachedBrowserFeedSnapshot {
  feedTitle: string;
  entries: FeedEntryApiItem[];
  fetchedAt: number;
}

function readBrowserFeedSnapshot(feedUrl: string): CachedBrowserFeedSnapshot | null {
  const key = `${CLIENT_FEED_CACHE_PREFIX}${feedUrl.trim()}`;
  let parsed: CachedBrowserFeedSnapshot | null = null;
  try {
    const raw = getClientStoragePort().getItem(key);
    parsed = raw ? (JSON.parse(raw) as CachedBrowserFeedSnapshot) : null;
  } catch (_err) {
    // Ignore storage read or JSON parse errors
    return null;
  }
  if (
    parsed &&
    typeof parsed.fetchedAt === 'number' &&
    Array.isArray(parsed.entries) &&
    parsed.entries.length > 0
  ) {
    return parsed;
  }
  return null;
}

function writeBrowserFeedSnapshot(
  feedUrl: string,
  feedTitle: string,
  entries: FeedEntryApiItem[],
): void {
  if (entries.length === 0) return;
  const key = `${CLIENT_FEED_CACHE_PREFIX}${feedUrl.trim()}`;
  const serialized = JSON.stringify({
    feedTitle,
    entries: entries.slice(0, 60),
    fetchedAt: Date.now(),
  } satisfies CachedBrowserFeedSnapshot);
  try {
    getClientStoragePort().setItem(key, serialized);
  } catch (_err) {
    // Quota exceeded or private browsing — non-fatal
  }
}

export const IngestionService = {
  ingest: async (
    spaceId: string | undefined,
    payload: UnifiedIngestionPayload,
    options?: { signal?: AbortSignal },
  ): Promise<UnifiedIngestionResponse> => {
    const validated = UnifiedIngestionPayloadSchema.parse(payload);
    const submission = {
      ...toIngestionSubmission(validated),
      ...(isProjectSpace(spaceId) ? { spaceId: spaceId } : {}),
    };
    const res = await libraryClient.post<Record<string, unknown>>(
      getIngestionUrl(spaceId, 'submit'),
      submission,
      { timeout: 30000, signal: options?.signal },
    );
    const accepted = (res && typeof res === 'object' && 'data' in res && res.data ? res.data : res) as Record<string, unknown>;
    const rawItemId = accepted.existingItemId ?? accepted.itemId;
    return UnifiedIngestionResponseSchema.parse({
      success: true,
      data: {
        runId: accepted.runId,
        status: accepted.status,
        itemId: typeof rawItemId === 'string' && rawItemId ? rawItemId : undefined,
        deduplicated: accepted.deduplicated,
      },
    });
  },

  getRunStatus: async (spaceId: string | undefined, runId: string): Promise<IngestionRunSnapshotResponse> => {
    const res = await libraryClient.get<Record<string, unknown>>(
      getIngestionUrl(spaceId, `runs/${encodeURIComponent(runId)}`),
    );
    const enveloped = res && typeof res === 'object' && 'data' in res ? res : { success: true, data: res };
    return IngestionRunSnapshotResponseSchema.parse(enveloped);
  },

  getRunProgress: async (spaceId: string | undefined, runId: string) => {
    const res = await libraryClient.get<{ data?: unknown } | unknown>(
      getIngestionUrl(spaceId, `runs/${encodeURIComponent(runId)}/progress`),
    );
    return (res && typeof res === 'object' && 'data' in res && res.data ? res.data : res) as import('@/features/library/types/ingestion.types').IngestionProgressResponse;
  },

  fetchFeed: async (
    url: string,
    forceRefresh = false,
  ): Promise<{
    feedTitle: string;
    entries: FeedEntryApiItem[];
  }> => {
    const trimmedUrl = (url || '').trim();
    if (!trimmedUrl) {
      return { feedTitle: 'Academic Feed', entries: [] };
    }

    // 1. Check Local-First Browser Snapshot (SWR 60-min Freshness Window)
    const cached = readBrowserFeedSnapshot(trimmedUrl);
    if (
      !forceRefresh &&
      cached &&
      Date.now() - cached.fetchedAt < CLIENT_FEED_TTL_MS
    ) {
      return {
        feedTitle: cached.feedTitle,
        entries: cached.entries,
      };
    }

    // 2. Client-Side Protocol Virtualization (Direct CORS Fetch from User's Browser IP)
    if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
      const plan = resolveFeedVirtualizationPlan(trimmedUrl, 30);
      if (plan.kind !== 'server-fallback') {
        const tryDirectCorsFetch = async (): Promise<FeedEntryApiItem[] | null> => {
          const response = await window.fetch(plan.endpointUrl, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal:
              typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
                ? AbortSignal.timeout(8_000)
                : undefined,
          });
          if (!response.ok) return null;
          const json: unknown = await response.json();
          if (plan.kind === 'openalex') {
            return mapOpenAlexWorksToFeedEntries(json, plan.primaryCategory);
          }
          if (plan.kind === 'crossref') {
            return mapCrossRefWorksToFeedEntries(json, plan.feedTitle, plan.primaryCategory);
          }
          if (plan.kind === 'europepmc') {
            return mapEuropePmcWorksToFeedEntries(json);
          }
          return null;
        };
        let virtualizedEntries: FeedEntryApiItem[] | null = null;
        try {
          virtualizedEntries = await tryDirectCorsFetch();
        } catch (_err) {
          // If client-side CORS fetch fails (e.g. strict corporate firewall), gracefully fall through
        }
        if (virtualizedEntries && virtualizedEntries.length > 0) {
          writeBrowserFeedSnapshot(trimmedUrl, plan.feedTitle, virtualizedEntries);
          return {
            feedTitle: plan.feedTitle,
            entries: virtualizedEntries,
          };
        }
      }
    }

    // 3. Server Fallback (for generic RSS/Atom blogs or when client CORS is unreachable)
    try {
      const res = await libraryClient.post<{
        feedTitle?: string;
        entries?: FeedEntryApiItem[];
        data?: {
          feedTitle?: string;
          entries?: FeedEntryApiItem[];
        };
      }>(getIngestionUrl(undefined, 'fetch-feed'), {
        url: trimmedUrl,
        forceRefresh,
      });
      const payload =
        res && typeof res === 'object' && 'data' in res && res.data
          ? res.data
          : res;
      const result = {
        feedTitle: payload?.feedTitle || cached?.feedTitle || 'Academic Feed',
        entries: Array.isArray(payload?.entries) ? payload.entries : [],
      };
      if (result.entries.length > 0) {
        writeBrowserFeedSnapshot(trimmedUrl, result.feedTitle, result.entries);
      }
      return result;
    } catch (err) {
      // Stale-if-Error: return stale browser snapshot if server is also unreachable
      if (cached && cached.entries.length > 0) {
        return {
          feedTitle: cached.feedTitle,
          entries: cached.entries,
        };
      }
      throw err;
    }
  },
};
