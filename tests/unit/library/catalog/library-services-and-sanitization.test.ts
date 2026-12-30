import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fromAny } from '@total-typescript/shoehorn';
import { sanitizeItemPayload, ItemsService as ItemService, CurationService as QualityService, SyncService, FeedsService } from '@/features/library/sdk';
import * as api from '@/shared/lib/api';
import { setCanonicalSpaceId } from '@/shared/lib/space-scope';

describe('Library Module — Client Zero-Trust & Sanitization', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setCanonicalSpaceId('personal-space-1');
    vi.spyOn(api, 'apiGet').mockImplementation(fromAny(vi.fn()));
    vi.spyOn(api, 'apiPost').mockImplementation(fromAny(vi.fn()));
    vi.spyOn(api, 'apiPatch').mockImplementation(fromAny(vi.fn()));
    vi.spyOn(api, 'apiPut').mockImplementation(fromAny(vi.fn()));
    vi.spyOn(api, 'apiDelete').mockImplementation(fromAny(vi.fn()));
    vi.spyOn(api, 'getAuthToken').mockReturnValue('mock-token');
  });

  afterEach(() => {
    setCanonicalSpaceId(null);
  });

  describe('sanitizeItemPayload (Client Boundary Filter)', () => {
    it('should strip client-internal underscore keys and functions from payload', () => {
      const rawPayload = {
        title: 'Deep Learning',
        doi: '10.1145/12345',
        itemType: 'journalArticle',
        expectedVersion: 3,
        _isProcessing: true,
        _optimisticId: 'temp-1',
        onClick: () => {},
      };

      const cleaned = sanitizeItemPayload(rawPayload);

      expect(cleaned).toHaveProperty('title', 'Deep Learning');
      expect(cleaned).toHaveProperty('doi', '10.1145/12345');
      expect(cleaned).toHaveProperty('itemType', 'journalArticle');
      expect(cleaned).toHaveProperty('expectedVersion', 3);
      expect(cleaned).not.toHaveProperty('_isProcessing');
      expect(cleaned).not.toHaveProperty('_optimisticId');
      expect(cleaned).not.toHaveProperty('onClick');
    });

    it('should strip undefined values but preserve null/false/0', () => {
      const rawPayload = {
        title: 'Valid Paper',
        year: 2024,
        citationCount: 0,
        abstract: undefined,
        collectionId: null,
      };

      const cleaned = sanitizeItemPayload(rawPayload);

      expect(cleaned).toHaveProperty('title', 'Valid Paper');
      expect(cleaned).toHaveProperty('year', 2024);
      expect(cleaned).toHaveProperty('citationCount', 0);
      expect(cleaned).toHaveProperty('collectionId', null);
      expect(cleaned).not.toHaveProperty('abstract');
    });

    it('should handle empty, null, or non-object inputs gracefully', () => {
      expect(sanitizeItemPayload(fromAny(null))).toEqual({});
      expect(sanitizeItemPayload(fromAny(undefined))).toEqual({});
      expect(sanitizeItemPayload(fromAny('string'))).toEqual({});
    });
  });

  describe('ItemService — Scope Routing & Optimistic Concurrency', () => {
    it('should route personal library item requests to user endpoint', async () => {
      vi.mocked(api.apiGet).mockResolvedValueOnce({
        items: [{ id: 'item-1', title: 'Paper 1' }],
        pagination: { totalCount: 1 },
      });

      await ItemService.getAll('user');

      expect(api.apiGet).toHaveBeenCalledWith(
        '/api/v1/spaces/user/library/items',
        expect.objectContaining({
          headers: { 'X-Space-Id': 'personal-space-1' },
        }),
      );
    });

    it('should route project library item requests to project scoped endpoint', async () => {
      const projectId = 'proj-999';
      vi.mocked(api.apiGet).mockResolvedValueOnce({
        items: [{ id: 'item-2', title: 'Paper 2' }],
        pagination: { totalCount: 1 },
      });

      await ItemService.getAll(projectId);

      expect(api.apiGet).toHaveBeenCalledWith(
        `/api/v1/spaces/${projectId}/library/items`,
        expect.anything(),
      );
    });

    it('should forward sorting, filter, and cursor parameters in query params', async () => {
      vi.mocked(api.apiGet).mockResolvedValueOnce({
        items: [{ id: 'item-3', title: 'Paper 3', year: 2024 }],
        pagination: {
          totalCount: 150,
          limit: 50,
          hasNextPage: true,
          nextCursor: 'cursor-abc',
        },
      });

      const res = await ItemService.getAll('user', {
        orderBy: 'year',
        orderDirection: 'desc',
        fromYear: 2020,
        toYear: 2025,
        readStatus: 'unread',
        cursor: 'cursor-xyz',
      });

      expect(api.apiGet).toHaveBeenCalledWith(
        '/api/v1/spaces/user/library/items',
        expect.objectContaining({
          headers: { 'X-Space-Id': 'personal-space-1' },
          params: expect.objectContaining({
            orderBy: 'year',
            orderDirection: 'desc',
            fromYear: 2020,
            toYear: 2025,
            readStatus: 'unread',
            cursor: 'cursor-xyz',
          }),
        }),
      );
      expect(res.total).toBe(150);
      expect(res.pagination?.hasNextPage).toBe(true);
      expect(res.pagination?.nextCursor).toBe('cursor-abc');
      expect(res.items).toHaveLength(1);
    });

    it('should include expectedVersion in update payload for optimistic locking', async () => {
      vi.mocked(api.apiPatch).mockResolvedValueOnce({
        id: 'item-1',
        title: 'Updated Paper',
        version: 5,
      });

      await ItemService.update('user', 'item-1', { title: 'Updated Paper' }, 4);

      expect(api.apiPatch).toHaveBeenCalledWith(
        '/api/v1/spaces/user/library/items/item-1',
        expect.objectContaining({
          title: 'Updated Paper',
          expectedVersion: 4,
        }),
        expect.objectContaining({ headers: { 'X-Space-Id': 'personal-space-1' } }),
      );
    });
  });

  describe('QualityService (Duplicate Detection)', () => {
    it('should route to project curation duplicates endpoint when workspaceId is specified', async () => {
      vi.mocked(api.apiGet).mockResolvedValueOnce([
        {
          clusterId: 'doi-10-1038',
          matchReason: 'EXACT_DOI',
          confidence: 1.0,
          items: [
            { id: 'p1', title: 'Paper A', doi: '10.1038/1' },
            { id: 'p2', title: 'Paper A Copy', doi: '10.1038/1' },
          ],
        },
      ]);

      const res = await QualityService.getDuplicates('workspace-42');

      expect(api.apiGet).toHaveBeenCalledWith(
        '/api/v1/spaces/workspace-42/library/curation/duplicates',
        { headers: { 'X-Space-Id': 'workspace-42' } },
      );
      expect(res.duplicateGroups).toHaveLength(1);
      expect(res.duplicateGroups[0].matchType).toBe('DOI');
      expect(res.duplicateGroups[0].confidence).toBe('high');
      expect(res.totalDuplicates).toBe(2);
    });

    it('should not pass projectId when workspaceId is user or empty', async () => {
      vi.mocked(api.apiGet).mockResolvedValueOnce([]);

      await QualityService.getDuplicates('personal-space-1');

      expect(api.apiGet).toHaveBeenCalledWith(
        '/api/v1/spaces/personal-space-1/library/curation/duplicates',
        { headers: { 'X-Space-Id': 'personal-space-1' } },
      );
    });
  });

  describe('SyncService — Distributed Replication CDC', () => {
    it('should fetch sync version for user scope', async () => {
      vi.mocked(api.apiGet).mockResolvedValueOnce({
        version: '42',
        scope: 'user',
        spaceId: 'user-1',
      });

      const res = await SyncService.getVersion('user');

      expect(api.apiGet).toHaveBeenCalledWith(
        '/api/v1/spaces/user/library/sync/version',
        { headers: { 'X-Space-Id': 'personal-space-1' } },
      );
      expect(res.version).toBe('42');
    });

    it('should fetch sync version for project scope', async () => {
      vi.mocked(api.apiGet).mockResolvedValueOnce({
        version: '100',
        scope: 'project',
        spaceId: 'proj-42',
      });

      await SyncService.getVersion('proj-42');

      expect(api.apiGet).toHaveBeenCalledWith(
        '/api/v1/spaces/proj-42/library/sync/version',
        { headers: { 'X-Space-Id': 'proj-42' } },
      );
    });

    it('should fetch CDC changes with since and limit parameters', async () => {
      vi.mocked(api.apiGet).mockResolvedValueOnce({
        since: '5',
        count: 1,
        hasMore: false,
        changes: [
          {
            id: 'ch-1',
            seq: '6',
            entityType: 'item',
            entityId: 'item-1',
            action: 'create',
            version: 1,
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      });

      const res = await SyncService.getChanges('proj-42', { since: '5', limit: 50 });

      expect(api.apiGet).toHaveBeenCalledWith(
        '/api/v1/spaces/proj-42/library/sync/changes',
        {
          headers: { 'X-Space-Id': 'proj-42' },
          params: {
            since: '5',
            limit: 50,
          },
        },
      );
      expect(res.changes).toHaveLength(1);
      expect(res.changes[0].action).toBe('create');
    });
  });

  describe('FeedsService — API Prefix & Scope Resolution', () => {
    it('should include /api/v1/spaces/:spaceId/library/feeds prefix for all feed operations', async () => {
      vi.mocked(api.apiGet).mockResolvedValueOnce({ data: [] });
      await FeedsService.getSubscriptions();
      expect(api.apiGet).toHaveBeenCalledWith(
        '/api/v1/spaces/personal-space-1/library/feeds/subscriptions',
        { headers: { 'X-Space-Id': 'personal-space-1' } },
      );

      vi.mocked(api.apiPost).mockResolvedValueOnce({ data: { id: 'sub-1' } });
      await FeedsService.subscribe({ url: 'https://arxiv.org/rss/cs.AI' });
      expect(api.apiPost).toHaveBeenCalledWith(
        '/api/v1/spaces/personal-space-1/library/feeds/subscriptions',
        { url: 'https://arxiv.org/rss/cs.AI' },
        { headers: { 'X-Space-Id': 'personal-space-1' } },
      );

      vi.mocked(api.apiPost).mockResolvedValueOnce({ success: true });
      await FeedsService.markItemRead('feed-item-1', true);
      expect(api.apiPost).toHaveBeenCalledWith(
        '/api/v1/spaces/personal-space-1/library/feeds/items/feed-item-1/read',
        { isRead: true },
        { headers: { 'X-Space-Id': 'personal-space-1' } },
      );
    });
  });

  describe('Ingestion Polling Timeout & Canonical File URLs (U-2, C-5)', () => {
    it('does not throw Import failed or mark background item FAILED when polling times out after 60s (U-2)', async () => {
      vi.useFakeTimers();
      try {
        const { QueryClient } = await import('@tanstack/react-query');
        const { ingestByIdentifier } = await import(
          '@/features/library/subsystems/ingestion/sdk/ingestion-polling.queries'
        );
        const { IngestionService } = await import(
          '@/features/library/subsystems/ingestion/sdk/ingestion.client'
        );
        const { registerIngestionProgressPort } = await import(
          '@/features/library/sdk/ports'
        );

        vi.spyOn(IngestionService, 'ingest').mockResolvedValueOnce({
          success: true,
          data: {
            runId: 'run-slow-60s',
            status: 'PROCESSING',
            attachmentIds: [],
            deduplicated: false,
          },
        });
        vi.spyOn(IngestionService, 'getRunStatus').mockResolvedValue({
          success: true,
          data: {
            runId: 'run-slow-60s',
            status: 'PROCESSING',
            sourceType: 'url',
            totalItems: 1,
            processedItems: 0,
            failedItems: 0,
            startedAt: new Date().toISOString(),
          },
        });

        const backgroundPatches: Array<{ status: string; title?: string; error?: string }> = [];
        const errorNotifications: Array<{ title: string; description: string }> = [];
        const unregisterPort = registerIngestionProgressPort({
          startBackgroundRun: vi.fn(),
          updateBackgroundItem: (_id, patch) => {
            backgroundPatches.push(patch);
          },
          completeBackgroundRun: vi.fn(),
          hasBackgroundItem: () => true,
          notifyLoading: vi.fn(),
          notifySuccess: vi.fn(),
          notifyError: (title, description) => {
            errorNotifications.push({ title, description });
          },
        });

        try {
          const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
          const onDismissProvisionalItem = vi.fn();
          const ingestPromise = ingestByIdentifier({
            spaceId: 'user',
            rawInput: 'https://example.org/slow-paper',
            title: 'Slow Server Ingestion Paper',
            rethrowOnError: true,
            queryClient,
            onCloseModal: vi.fn(),
            onAddProvisionalItem: vi.fn(),
            onDismissProvisionalItem,
          });

          await vi.advanceTimersByTimeAsync(65_000);
          await expect(ingestPromise).resolves.toBeUndefined();

          expect(errorNotifications).toHaveLength(0);
          expect(backgroundPatches.some((p) => p.status === 'FAILED')).toBe(false);
          expect(backgroundPatches).toContainEqual({
            status: 'PROCESSING',
            title: 'Slow Server Ingestion Paper',
          });
          expect(onDismissProvisionalItem).not.toHaveBeenCalled();
        } finally {
          unregisterPort();
        }
      } finally {
        vi.useRealTimers();
      }
    });

    it('always mints canonical space-scoped file URLs for personal space and never unscoped /api/v1/library/files/:id/content (C-5)', async () => {
      const { getItemFileUrl } = await import('@/features/library/domain/identifiers');

      const personalUrl = getItemFileUrl({ fileId: 'file-abc' }, 'personal-space-1');
      expect(personalUrl).toBe('/api/v1/spaces/personal-space-1/library/files/file-abc/content');
      expect(personalUrl).not.toContain('/api/v1/library/files/');

      const defaultScopeUrl = getItemFileUrl({
        primaryFile: { fileId: 'file-primary', url: '' },
      });
      expect(defaultScopeUrl).toBe('/api/v1/spaces/personal-space-1/library/files/file-primary/content');
      expect(defaultScopeUrl).not.toContain('/api/v1/library/files/');
    });

    it('chunks ItemsService.importFromUser calls to <= 100 unique IDs per request and sums importedCount', async () => {
      const postMock = vi.mocked(api.apiPost);
      postMock
        .mockResolvedValueOnce({ success: true, importedCount: 100 })
        .mockResolvedValueOnce({ success: true, importedCount: 50 });

      const ids = Array.from({ length: 150 }, (_, idx) => `item-${idx + 1}`);
      const res = await ItemService.importFromUser('project-42', [...ids, 'item-1']);

      expect(res).toEqual({ success: true, importedCount: 150 });
      expect(postMock).toHaveBeenCalledTimes(2);
      expect(postMock).toHaveBeenNthCalledWith(
        1,
        '/api/v1/spaces/project-42/library/items/import',
        { itemIds: ids.slice(0, 100) },
        { headers: { 'X-Space-Id': 'project-42' } },
      );
      expect(postMock).toHaveBeenNthCalledWith(
        2,
        '/api/v1/spaces/project-42/library/items/import',
        { itemIds: ids.slice(100, 150) },
        { headers: { 'X-Space-Id': 'project-42' } },
      );
    });
  });
});
