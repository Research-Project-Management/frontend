import type { QueryClient } from '@tanstack/react-query';
import { homeKeys } from '@/features/projects/home/hooks/use-home';
import { getRecentItems } from '@/features/projects/home/services/home.service';
import { draftKeys } from '@/features/projects/drafts/hooks/use-drafts';
import { DraftService } from '@/features/projects/drafts/services/draft.service';
import { stickyKeys } from '@/features/projects/stickies/constants/sticky.keys';
import { getStickies } from '@/features/projects/stickies/services/sticky.service';
import {
  projectKeys,
  fetchProject,
  fetchUserProjects,
  ProjectService,
} from '@/features/projects/shell/services/project.service';
import {
  prefetchProjectWorkspace,
  stateKeys,
} from '@/features/projects/project-id/work-items/hooks/use-query';
import { workItemApi } from '@/features/projects/project-id/work-items/services/item.service';
import { getYourWork } from '@/features/projects/your-work/services/your-work.service';
import {
  ProjectArchiveService,
  projectArchiveKeys,
} from '@/features/projects/project-id/archives/services/archive.service';
import {
  collectionKeys,
  itemKeys as libraryItemKeys,
  libraryKeys,
  normalizeSpaceId,
} from '@/features/library/sdk/query-keys';
import { CollectionsService } from '@/features/library/sdk/clients/collections.client';
import { ItemsService } from '@/features/library/sdk/clients/items.client';
import { prefetchWebExperimentsBootstrap } from '../services/web-bff.client';
import { STORAGE_KEYS, safeGetStorage } from '@/config/storage-keys';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { resolveNullableSpaceId } from './space-id';
import { getCanonicalSpaceId } from '@/shared/lib/space-scope';

/**
 * Centralized Navigation Intent & Prefetch Budget Controller (Deep Module).
 *
 * Controls runtime prefetch execution across all sidebars and navigation surfaces:
 * 1. Hover-Intent Debounce (65ms): Sweeping the cursor across 10 sidebar items cancels
 *    intermediate timers so 0 wasted requests fire until the pointer rests on a target.
 * 2. Cooldown Budget Registry (15s): Repeatedly hovering the same item within 15 seconds
 *    is a zero-allocation no-op.
 * 3. Network Data-Saver Guard: Automatically disables speculative prefetching when the
 *    browser is offline or on Data-Saver / 2G connections.
 */

const PREFETCH_HOVER_DELAY_MS = 65;
const PREFETCH_COOLDOWN_MS = 15_000;
const MAX_COOLDOWN_ENTRIES = 200;

let activeHoverTimer: ReturnType<typeof setTimeout> | null = null;
const lastPrefetchedAt = new Map<string, number>();

function resolvePrefetchExperimentsSpaceId(): string {
  const activeProjectSpaceId = resolveNullableSpaceId(
    useSpaceStore.getState().activeSpace,
  );
  if (activeProjectSpaceId) return activeProjectSpaceId;

  const cachedUserRaw = safeGetStorage(STORAGE_KEYS.CACHED_USER);
  if (cachedUserRaw) {
    let parsed: { id?: unknown } | null = null;
    try {
      parsed = JSON.parse(cachedUserRaw) as { id?: unknown };
    } catch (_err) {
      // Personal transport scope is always the canonical `user` alias.
    }
    if (typeof parsed?.id === 'string' && parsed.id) {
      return parsed.id;
    }
  }
  return getCanonicalSpaceId() ?? '';
}

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

function isSpeculativePrefetchAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined') {
    if (navigator.onLine === false) return false;
    const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
    if (conn?.saveData) return false;
    if (conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') {
      return false;
    }
  }
  return true;
}

export function touchCooldownLru(
  cache: Map<string, number>,
  key: string,
  timestamp: number,
  maxEntries = MAX_COOLDOWN_ENTRIES,
): void {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, timestamp);
}

function recordPrefetchExecution(intentKey: string): void {
  touchCooldownLru(lastPrefetchedAt, intentKey, Date.now(), MAX_COOLDOWN_ENTRIES);
}

export function cancelPendingPrefetchIntent(): void {
  if (activeHoverTimer !== null) {
    clearTimeout(activeHoverTimer);
    activeHoverTimer = null;
  }
}

export function schedulePrefetchIntent(
  intentKey: string,
  task: () => void,
  delayMs: number = PREFETCH_HOVER_DELAY_MS,
): void {
  if (!isSpeculativePrefetchAllowed()) return;

  const lastRun = lastPrefetchedAt.get(intentKey);
  if (lastRun !== undefined && Date.now() - lastRun < PREFETCH_COOLDOWN_MS) {
    return;
  }

  cancelPendingPrefetchIntent();

  if (delayMs <= 0) {
    recordPrefetchExecution(intentKey);
    task();
    return;
  }

  activeHoverTimer = setTimeout(() => {
    activeHoverTimer = null;
    const recentRun = lastPrefetchedAt.get(intentKey);
    if (recentRun !== undefined && Date.now() - recentRun < PREFETCH_COOLDOWN_MS) {
      return;
    }
    recordPrefetchExecution(intentKey);
    task();
  }, delayMs);
}

export function prefetchAppSection(
  queryClient: QueryClient,
  section: string,
): void {
  const spaceId = getCanonicalSpaceId() ?? '';
  schedulePrefetchIntent(`app-section:${section}`, () => {
    if (section === 'Projects') {
      void queryClient.prefetchQuery({
        queryKey: homeKeys.recent(spaceId),
        queryFn: ({ signal }) => getRecentItems(undefined, signal),
        staleTime: 60_000,
      });
      void queryClient.prefetchQuery({
        queryKey: projectKeys.all(),
        queryFn: () => fetchUserProjects('all'),
        staleTime: 60_000,
      });
      return;
    }

    if (section === 'Library') {
      void queryClient.prefetchQuery({
        queryKey: collectionKeys.all(spaceId),
        queryFn: () => CollectionsService.getAll(spaceId),
        staleTime: 5 * 60_000,
      });
      void queryClient.prefetchQuery({
        queryKey: libraryItemKeys.counts(spaceId),
        queryFn: () => ItemsService.getCounts(spaceId),
        staleTime: 30_000,
      });
      void queryClient.prefetchQuery({
        queryKey: libraryKeys.items(spaceId, { limit: 200 }),
        queryFn: ({ signal }) =>
          ItemsService.getAll(spaceId, { limit: 200 }, { signal }),
        staleTime: 30_000,
      });
      return;
    }

    if (section === 'Labs' || section === 'Experiments') {
      void prefetchWebExperimentsBootstrap(
        queryClient,
        resolvePrefetchExperimentsSpaceId(),
      );
    }
  });
}

export function prefetchWorkspaceRoute(
  queryClient: QueryClient,
  routePath: string,
): void {
  const spaceId = getCanonicalSpaceId() ?? '';
  schedulePrefetchIntent(`workspace-route:${routePath}`, () => {
    if (routePath === '/home') {
      void queryClient.prefetchQuery({
        queryKey: homeKeys.recent(spaceId),
        queryFn: ({ signal }) => getRecentItems(undefined, signal),
        staleTime: 60_000,
      });
      return;
    }

    if (routePath === '/drafts') {
      void queryClient.prefetchQuery({
        queryKey: draftKeys.list(undefined),
        queryFn: () => DraftService.getMyDrafts(undefined),
        staleTime: 30_000,
      });
      return;
    }

    if (routePath === '/your-work') {
      void queryClient.prefetchQuery({
      queryKey: ['your-work', spaceId],
        queryFn: ({ signal }) => getYourWork(undefined, signal),
        staleTime: 30_000,
      });
      return;
    }

    if (routePath === '/stickies') {
      void queryClient.prefetchQuery({
        queryKey: stickyKeys.list(),
        queryFn: () => getStickies(),
        staleTime: 60_000,
      });
      return;
    }

    if (routePath === '/spaces') {
      void queryClient.prefetchQuery({
        queryKey: projectKeys.all(),
        queryFn: () => fetchUserProjects('all'),
        staleTime: 60_000,
      });
      return;
    }

    if (routePath === '/experiments') {
      void prefetchWebExperimentsBootstrap(
        queryClient,
        resolvePrefetchExperimentsSpaceId(),
      );
    }
  });
}

export function prefetchProjectSubmodule(
  queryClient: QueryClient,
  projectId: string,
  moduleKey: string,
): void {
  if (!projectId) return;

  schedulePrefetchIntent(`project-submodule:${projectId}:${moduleKey}`, () => {
    if (moduleKey === 'work-items') {
      prefetchProjectWorkspace(queryClient, projectId);
      return;
    }

    if (moduleKey === 'overview') {
      void queryClient.prefetchQuery({
        queryKey: projectKeys.byId(projectId),
        queryFn: () => fetchProject(projectId),
        staleTime: 2 * 60_000,
      });
      return;
    }

    if (moduleKey === 'pages') {
      void queryClient.prefetchQuery({
        queryKey: ['pages', 'space', projectId, { status: undefined, search: undefined }] as const,
        queryFn: async () => {
          const { PageService } = await import('@/features/pages/services/page.service');
          return PageService.list(projectId);
        },
        staleTime: 60_000,
      });
      return;
    }

    if (moduleKey === 'experiments' || moduleKey === 'labs') {
      void prefetchWebExperimentsBootstrap(queryClient, projectId);
      return;
    }

    if (moduleKey === 'analytics') {
      return;
    }

    if (moduleKey === 'archives') {
      void queryClient.prefetchQuery({
        queryKey: projectArchiveKeys.tab(projectId, 'work-items', ''),
        queryFn: ({ signal }) =>
          ProjectArchiveService.getProjectArchives(projectId, undefined, signal),
        staleTime: 30_000,
      });
      return;
    }

    if (moduleKey === 'settings') {
      void queryClient.prefetchQuery({
        queryKey: projectKeys.byId(projectId),
        queryFn: () => fetchProject(projectId),
        staleTime: 2 * 60_000,
      });
    }
  });
}

export function prefetchLibraryCollection(
  queryClient: QueryClient,
  spaceId: string | undefined,
  collectionId: string,
): void {
  if (!collectionId) return;
  const targetScope = normalizeSpaceId(spaceId);
  schedulePrefetchIntent(`library-collection:${targetScope}:${collectionId}`, () => {
    const params = {
      collectionId,
      includeSubcollections: true,
      limit: 200,
    };
    void queryClient.prefetchQuery({
      queryKey: libraryKeys.items(targetScope, params),
      queryFn: ({ signal }) => ItemsService.getAll(targetScope, params, { signal }),
      staleTime: 30_000,
    });
  });
}

export function prefetchLibrarySpaceScope(
  queryClient: QueryClient,
  spaceId: string,
): void {
  if (!spaceId) return;
  const targetScope = normalizeSpaceId(spaceId);
  schedulePrefetchIntent(`library-space:${targetScope}`, () => {
    void queryClient.prefetchQuery({
      queryKey: collectionKeys.all(targetScope),
      queryFn: () => CollectionsService.getAll(targetScope),
      staleTime: 5 * 60_000,
    });
    void queryClient.prefetchQuery({
      queryKey: libraryKeys.items(targetScope, { limit: 200 }),
      queryFn: ({ signal }) =>
        ItemsService.getAll(targetScope, { limit: 200 }, { signal }),
      staleTime: 30_000,
    });
  });
}

export function prefetchProjectSettingsTab(
  queryClient: QueryClient,
  projectId: string,
  tabKey: string,
): void {
  if (!projectId) return;
  schedulePrefetchIntent(`project-settings:${projectId}:${tabKey}`, () => {
    if (tabKey === 'general' || tabKey === 'modules') {
      void queryClient.prefetchQuery({
        queryKey: projectKeys.byId(projectId),
        queryFn: () => fetchProject(projectId),
        staleTime: 2 * 60_000,
      });
      return;
    }
    if (tabKey === 'members') {
      void queryClient.prefetchQuery({
        queryKey: projectKeys.members(projectId),
        queryFn: async () => {
          const res = await ProjectService.getMembers(projectId);
          return res.members || [];
        },
        staleTime: 60_000,
      });
      return;
    }
    if (tabKey === 'states') {
      void queryClient.prefetchQuery({
        queryKey: stateKeys.all(projectId),
        queryFn: () => workItemApi.states.getStates(projectId),
        staleTime: 5 * 60_000,
      });
    }
  });
}
