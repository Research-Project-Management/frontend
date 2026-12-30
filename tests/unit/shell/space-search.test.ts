import { describe, expect, it, vi } from 'vitest';
import {
  BoundedSnapshotCache,
  withProviderTimeout,
} from '@/features/shell/search/search.cache';
import {
  computeMatchScore,
  dedupeAndLimitResults,
  type SearchResultItem,
} from '@/features/shell/search/search.types';
import { defaultSearchRegistry } from '@/features/shell/search/search.strategies';
import { ItemsService } from '@/features/library/sdk/clients/items.client';

describe('Space Search GoF Strategy & Big-O Primitives', () => {
  it('exposes strict space-scoped tabs without Projects in Project Space', () => {
    const projectTabs = defaultSearchRegistry.getTabsForSpace({
      kind: 'project',
      spaceId: 'proj-1',
      label: 'Tepo',
    });
    expect(projectTabs.map((t) => t.id)).toEqual([
      'all',
      'work-items',
      'pages',
      'library',
      'experiments',
    ]);

    const personalTabs = defaultSearchRegistry.getTabsForSpace({
      kind: 'personal',
      spaceId: '0195a000-1234-7000-8000-000000000001',
      label: 'Personal',
    });
    expect(personalTabs.map((t) => t.id)).toEqual([
      'all',
      'work-items',
      'pages',
      'library',
      'experiments',
      'projects',
    ]);
  });

  it('ranks exact identifier matches above prefix and substring title matches in O(1)', () => {
    const exactId = computeMatchScore('tep0-731', 'Profile Proof', 'TEP0-731');
    const prefixTitle = computeMatchScore('profile', 'Profile Proof', 'TEP0-731');
    const substringTitle = computeMatchScore('proof', 'Profile Proof', 'TEP0-731');

    expect(exactId).toBeGreaterThan(prefixTitle);
    expect(prefixTitle).toBeGreaterThan(substringTitle);
  });

  it('deduplicates by category:id in O(N) keeping the highest score and enforces limit', () => {
    const raw: SearchResultItem[] = [
      { id: '1', category: 'work-items', title: 'A', href: '/a', score: 60 },
      { id: '1', category: 'work-items', title: 'A', href: '/a', score: 100 },
      { id: '2', category: 'work-items', title: 'B', href: '/b', score: 75 },
      { id: '3', category: 'work-items', title: 'C', href: '/c', score: 40 },
    ];

    const out = dedupeAndLimitResults(raw, 2);
    expect(out.map((i) => ({ id: i.id, score: i.score }))).toEqual([
      { id: '1', score: 100 },
      { id: '2', score: 75 },
    ]);
  });

  it('coalesces concurrent snapshot fetches (single-flight) and enforces O(1) LRU capacity', async () => {
    const cache = new BoundedSnapshotCache<string>({ maxEntries: 2, ttlMs: 10_000 });
    const fetcher = vi.fn(async () => 'payload-a');

    // Concurrent calls share one in-flight request
    const [r1, r2] = await Promise.all([
      cache.getOrFetch('a', fetcher),
      cache.getOrFetch('a', fetcher),
    ]);
    expect(r1).toBe('payload-a');
    expect(r2).toBe('payload-a');
    expect(fetcher).toHaveBeenCalledTimes(1);

    // Subsequent call within TTL hits cache without calling fetcher
    await cache.getOrFetch('a', fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);

    // LRU eviction: insert 'b', touch 'a', insert 'c' -> 'b' is evicted, 'a' and 'c' remain
    cache.set('b', 'payload-b');
    await cache.getOrFetch('a', fetcher);
    cache.set('c', 'payload-c');
    expect(cache.size).toBe(2);

    const bFetcher = vi.fn(async () => 'payload-b-refetched');
    expect(await cache.getOrFetch('b', bFetcher)).toBe('payload-b-refetched');
    expect(bFetcher).toHaveBeenCalledTimes(1);
  });

  it('aborts and rejects slow providers after deadline without hanging', async () => {
    let aborted = false;
    await expect(
      withProviderTimeout(
        (signal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              aborted = true;
              reject(new Error('aborted'));
            });
          }),
        30,
      ),
    ).rejects.toThrow(/timed out|aborted/i);
    expect(aborted).toBe(true);
  });

  it('builds /library?item= links in both Personal and Project Space without /spaces/:spaceId/library 404s (P1)', async () => {
    const getAllSpy = vi.spyOn(ItemsService, 'getAll').mockResolvedValue({
      items: [
        {
          id: 'paper-42',
          title: 'Attention Is All You Need',
          year: 2017,
          doi: '10.5555/3295222.3295349',
        } as never,
      ],
      total: 1,
    } as never);

    const strategy = defaultSearchRegistry.getByCategory('library');
    expect(strategy).toBeDefined();

    const projectResults = await strategy!.search({
      query: 'attention',
      queryLower: 'attention',
      space: { kind: 'project', spaceId: 'proj-alpha', label: 'Alpha' },
      limit: 5,
    });
    expect(getAllSpy).toHaveBeenCalledWith(
      'proj-alpha',
      { search: 'attention', limit: 5 },
      { signal: undefined },
    );
    expect(projectResults[0]?.href).toBe('/library?item=paper-42');

    const personalResults = await strategy!.search({
      query: 'attention',
      queryLower: 'attention',
      space: { kind: 'personal', spaceId: '0195a000-1234-7000-8000-000000000001', label: 'Personal' },
      limit: 5,
    });
    expect(getAllSpy).toHaveBeenCalledWith(
      '0195a000-1234-7000-8000-000000000001',
      { search: 'attention', limit: 5 },
      { signal: undefined },
    );
    expect(personalResults[0]?.href).toBe('/library?item=paper-42');
    getAllSpy.mockRestore();
  });
});
