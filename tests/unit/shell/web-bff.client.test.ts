import { QueryClient } from '@tanstack/react-query';
import { vi } from 'vitest';
import { projectKeys } from '@/features/projects/shell/services/project.service';
import { experimentKeys } from '@/features/experiments/sdk/keys';
import * as api from '@/shared/lib/api';
import {
  fetchWebExperimentsBootstrap,
  hydrateExperimentsBootstrapCache,
  hydrateSpaceBootstrapCache,
  hydrateSpaceShellCache,
  type BffEnvelope,
  type WebExperimentsBootstrapData,
  type WebSpaceBootstrapData,
  type WebSpaceShellData,
} from '@/features/shell/services/web-bff.client';
import { touchCooldownLru } from '@/features/shell/lib/navigation-prefetch';
import type { Project } from '@/features/projects/shell/types/project.types';
import type { ProjectOverviewData } from '@/features/projects/project-id/overview/types/overview.types';

describe('Web BFF Frontend Hydration', () => {
  it('reconstructs myProjects/sharedProjects from normalized IDs and hydrates TanStack Query caches', () => {
    const queryClient = new QueryClient();
    const p1 = { id: 'p1', name: 'Owned' } as Project;
    const p2 = { id: 'p2', name: 'Shared' } as Project;

    const envelope: BffEnvelope<WebSpaceShellData> = {
      data: {
        projects: {
          items: [p1, p2],
          myProjectIds: ['p1'],
          sharedProjectIds: ['p2'],
          total: 2,
        },
        yourWork: { assigned: [], created: [] } as never,
        chat: { totalConversations: 3, totalUnreadCount: 5 },
      },
      meta: {
        channel: 'web',
        partial: false,
        degradedSections: [],
        timedOutSections: [],
        circuitOpenSections: [],
        cacheHit: false,
        generatedAt: '2026-11-25T00:00:00.000Z',
        durationMs: 12,
      },
    };

    hydrateSpaceShellCache(queryClient, envelope);

    expect(queryClient.getQueryData(projectKeys.all())).toEqual({
      projects: [p1, p2],
      myProjects: [p1],
      sharedProjects: [p2],
      total: 2,
    });
    expect(queryClient.getQueryData(['your-work', 'me'])).toEqual({
      assigned: [],
      created: [],
    });
  });

  it('skips hydrating degraded null yourWork while still hydrating projects', () => {
    const queryClient = new QueryClient();
    const p1 = { id: 'p1', name: 'Owned' } as Project;

    const envelope: BffEnvelope<WebSpaceShellData> = {
      data: {
        projects: {
          items: [p1],
          myProjectIds: ['p1'],
          sharedProjectIds: [],
          total: 1,
        },
        yourWork: null,
        chat: { totalConversations: 0, totalUnreadCount: 0 },
      },
      meta: {
        channel: 'web',
        partial: true,
        degradedSections: ['yourWork'],
        timedOutSections: [],
        circuitOpenSections: [],
        cacheHit: false,
        generatedAt: '2026-11-25T00:00:00.000Z',
        durationMs: 15,
      },
    };

    hydrateSpaceShellCache(queryClient, envelope);

    expect(queryClient.getQueryData(projectKeys.all())).toBeDefined();
    expect(queryClient.getQueryData(['your-work', 'me'])).toBeUndefined();
  });

  it('hydrates project overview cache from WebSpaceBootstrapData', () => {
    const queryClient = new QueryClient();
    const overview = { id: 'proj-1', name: 'Flux Paper' } as unknown as ProjectOverviewData;

    const envelope: BffEnvelope<WebSpaceBootstrapData> = {
      data: {
        overview,
        channels: [],
      },
      meta: {
        channel: 'web',
        partial: false,
        degradedSections: [],
        timedOutSections: [],
        circuitOpenSections: [],
        cacheHit: true,
        generatedAt: '2026-11-25T00:00:00.000Z',
        durationMs: 2,
      },
    };

    hydrateSpaceBootstrapCache(queryClient, 'proj-1', envelope);

    expect(queryClient.getQueryData(projectKeys.overview('proj-1'))).toEqual(
      overview,
    );
  });

  it('fetches and hydrates experiments bootstrap caches for requested + resolved spaces and skips degraded sections', async () => {
    const queryClient = new QueryClient();
    const groups = [
      {
        id: 'exp-1',
        spaceId: 'user-1',
        code: 'EXP-1',
        name: 'Vision Scaling',
        hypothesis: null,
        paperRefId: null,
        protocolId: null,
        createdById: 'user-1',
        deletedAt: null,
        createdAt: '2026-12-14T00:00:00.000Z',
        updatedAt: '2026-12-14T00:00:00.000Z',
      },
    ];
    const runs = { items: [], total: 0 };
    const facets = {
      counts: { all: 0, starred: 0, benchmarks: 0, trash: 0, stalled: 0 },
      devices: ['A100'],
      tags: ['baseline'],
      metricKeys: ['val_acc'],
      paramKeys: ['lr'],
    };

    const envelope: BffEnvelope<WebExperimentsBootstrapData> = {
      data: {
        spaceId: 'user-1',
        runsLimit: 100,
        groups,
        runs,
        facets,
      },
      meta: {
        channel: 'web',
        partial: false,
        degradedSections: [],
        timedOutSections: [],
        circuitOpenSections: [],
        cacheHit: false,
        generatedAt: '2026-12-14T00:00:00.000Z',
        durationMs: 8,
      },
    };

    const apiFetchSpy = vi.spyOn(api, 'apiFetch').mockResolvedValueOnce(envelope);
    const fetched = await fetchWebExperimentsBootstrap('personal', { limit: 100 });
    expect(apiFetchSpy).toHaveBeenCalledWith(
      '/api/v1/bff/web/spaces/personal/experiments-bootstrap',
      'GET',
      undefined,
      {
        params: { limit: '100' },
        signal: undefined,
      },
    );
    expect(fetched.data.spaceId).toBe('user-1');
    apiFetchSpy.mockRestore();

    hydrateExperimentsBootstrapCache(queryClient, 'personal', envelope);

    for (const scopeId of ['personal', 'user-1']) {
      expect(queryClient.getQueryData(experimentKeys.groups(scopeId, false))).toEqual(
        groups,
      );
      expect(
        queryClient.getQueryData(
          experimentKeys.runs(scopeId, {
            sortBy: 'createdAt',
            sortDir: 'desc',
            limit: 100,
            offset: 0,
          }),
        ),
      ).toEqual(runs);
      expect(
        queryClient.getQueryData(experimentKeys.runFacets(scopeId, 'all')),
      ).toEqual(facets);
    }

    const degradedClient = new QueryClient();
    hydrateExperimentsBootstrapCache(degradedClient, 'proj-1', {
      data: {
        spaceId: 'proj-1',
        runsLimit: 50,
        groups,
        runs,
        facets,
      },
      meta: {
        ...envelope.meta,
        partial: true,
        degradedSections: ['runs'],
      },
    });
    expect(
      degradedClient.getQueryData(experimentKeys.groups('proj-1', false)),
    ).toEqual(groups);
    expect(
      degradedClient.getQueryData(
        experimentKeys.runs('proj-1', {
          sortBy: 'createdAt',
          sortDir: 'desc',
          limit: 50,
          offset: 0,
        }),
      ),
    ).toBeUndefined();
    expect(
      degradedClient.getQueryData(experimentKeys.runFacets('proj-1', 'all')),
    ).toEqual(facets);
  });

  it('maintains true O(1) MRU promotion and oldest eviction in touchCooldownLru', () => {
    const cache = new Map<string, number>();
    touchCooldownLru(cache, 'a', 100, 3);
    touchCooldownLru(cache, 'b', 200, 3);
    touchCooldownLru(cache, 'c', 300, 3);
    // Re-touching 'a' moves it to MRU tail so 'b' becomes LRU
    touchCooldownLru(cache, 'a', 400, 3);
    touchCooldownLru(cache, 'd', 500, 3);

    expect(Array.from(cache.keys())).toEqual(['c', 'a', 'd']);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(400);
  });
});
