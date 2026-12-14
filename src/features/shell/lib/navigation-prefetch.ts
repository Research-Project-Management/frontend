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
import { experimentKeys } from '@/features/experiments/sdk/keys';
import { groupClient } from '@/features/experiments/sdk/clients/group.client';
import { runClient } from '@/features/experiments/sdk/clients/run.client';
import { serializeRunParamsKey } from '@/features/experiments/sdk/queries/run.queries';
import { STORAGE_KEYS, safeGetStorage } from '@/config/storage-keys';
import { useSpaceStore } from '@/features/shell/store/space.store';
import { resolveNullableSpaceId } from './space-id';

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

function recordPrefetchExecution(intentKey: string): void {
  if (lastPrefetchedAt.size >= MAX_COOLDOWN_ENTRIES) {
    const oldestKey = lastPrefetchedAt.keys().next().value;
    if (oldestKey !== undefined) {
      lastPrefetchedAt.delete(oldestKey);
    }
  }
  lastPrefetchedAt.set(intentKey, Date.now());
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
  schedulePrefetchIntent(`app-section:${section}`, () => {
    if (section === 'Projects') {
      void queryClient.prefetchQuery({
        queryKey: homeKeys.recent('me'),
        queryFn: ({ signal }) => getRecentItems('me', signal),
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
        queryKey: collectionKeys.all('user'),
        queryFn: () => CollectionsService.getAll('user'),
        staleTime: 5 * 60_000,
      });
      void queryClient.prefetchQuery({
        queryKey: libraryItemKeys.counts('user'),
        queryFn: () => ItemsService.getCounts('user'),
        staleTime: 30_000,
      });
      void queryClient.prefetchQuery({
        queryKey: libraryKeys.items('user', { limit: 200 }),
        queryFn: ({ signal }) =>
          ItemsService.getAll('user', { limit: 200 }, { signal }),
        staleTime: 30_000,
      });
      return;
    }

    if (section === 'Labs' || section === 'Experiments') {
      const activeProjectSpaceId = resolveNullableSpaceId(useSpaceStore.getState().activeSpace);
      const cachedUserRaw = safeGetStorage(STORAGE_KEYS.CACHED_USER);
      let personalId = 'personal';
      if (cachedUserRaw) {
        let parsed: { id?: unknown } | null = null;
        try {
          parsed = JSON.parse(cachedUserRaw) as { id?: unknown };
        } catch (_err) {
          // Fallback to 'personal' alias when cached user JSON is absent
        }
        if (typeof parsed?.id === 'string' && parsed.id) {
          personalId = parsed.id;
        }
      }
      const targetSpaceId = activeProjectSpaceId || personalId;
      const catalogParams = {
        trashed: false,
        limit: 200,
        sortBy: 'createdAt' as const,
        sortDir: 'desc' as const,
      };
      void queryClient.prefetchQuery({
        queryKey: experimentKeys.groups(targetSpaceId, false),
        queryFn: () => groupClient.list(targetSpaceId, false),
        staleTime: 30_000,
      });
      void queryClient.prefetchQuery({
        queryKey: experimentKeys.runFacets(targetSpaceId, 'all'),
        queryFn: () => runClient.getFacets(targetSpaceId),
        staleTime: 30_000,
      });
      void queryClient.prefetchQuery({
        queryKey: experimentKeys.runs(targetSpaceId, serializeRunParamsKey(catalogParams)),
        queryFn: () => runClient.list(targetSpaceId, catalogParams),
        staleTime: 20_000,
      });
    }
  });
}

export function prefetchWorkspaceRoute(
  queryClient: QueryClient,
  routePath: string,
): void {
  schedulePrefetchIntent(`workspace-route:${routePath}`, () => {
    if (routePath === '/home') {
      void queryClient.prefetchQuery({
        queryKey: homeKeys.recent('me'),
        queryFn: ({ signal }) => getRecentItems('me', signal),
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
        queryKey: ['your-work', 'me'],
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

    if (routePath === '/projects') {
      void queryClient.prefetchQuery({
        queryKey: projectKeys.all(),
        queryFn: () => fetchUserProjects('all'),
        staleTime: 60_000,
      });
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
      void queryClient.prefetchQuery({
        queryKey: experimentKeys.groups(projectId, false),
        queryFn: () => groupClient.list(projectId, false),
        staleTime: 30_000,
      });
      void queryClient.prefetchQuery({
        queryKey: experimentKeys.runFacets(projectId, 'all'),
        queryFn: () => runClient.getFacets(projectId),
        staleTime: 30_000,
      });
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
