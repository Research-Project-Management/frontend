import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  sanitizeItemPayload,
  ItemsService as ItemService,
  CurationService as QualityService,
  SyncService,
  FeedsService,
} from '@/features/library/sdk';
import * as api from '@/shared/lib/api';

describe('Library Module — Client Zero-Trust & Sanitization', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api, 'apiGet').mockImplementation(vi.fn() as any);
    vi.spyOn(api, 'apiPost').mockImplementation(vi.fn() as any);
    vi.spyOn(api, 'apiPatch').mockImplementation(vi.fn() as any);
    vi.spyOn(api, 'apiPut').mockImplementation(vi.fn() as any);
    vi.spyOn(api, 'apiDelete').mockImplementation(vi.fn() as any);
    vi.spyOn(api, 'getAuthToken').mockReturnValue('mock-token');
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
      expect(sanitizeItemPayload(null as any)).toEqual({});
      expect(sanitizeItemPayload(undefined as any)).toEqual({});
      expect(sanitizeItemPayload('string' as any)).toEqual({});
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
        expect.anything(),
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
        {
          params: expect.objectContaining({
            orderBy: 'year',
            orderDirection: 'desc',
            fromYear: 2020,
            toYear: 2025,
            readStatus: 'unread',
            cursor: 'cursor-xyz',
          }),
        },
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
      );
      expect(res.duplicateGroups).toHaveLength(1);
      expect(res.duplicateGroups[0].matchType).toBe('DOI');
      expect(res.duplicateGroups[0].confidence).toBe('high');
      expect(res.totalDuplicates).toBe(2);
    });

    it('should not pass projectId when workspaceId is user or empty', async () => {
      vi.mocked(api.apiGet).mockResolvedValueOnce([]);

      await QualityService.getDuplicates('user');

      expect(api.apiGet).toHaveBeenCalledWith(
        '/api/v1/spaces/user/library/curation/duplicates',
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
        '/api/v1/spaces/user/library/feeds/subscriptions',
      );

      vi.mocked(api.apiPost).mockResolvedValueOnce({ data: { id: 'sub-1' } });
      await FeedsService.subscribe({ url: 'https://arxiv.org/rss/cs.AI' });
      expect(api.apiPost).toHaveBeenCalledWith(
        '/api/v1/spaces/user/library/feeds/subscriptions',
        { url: 'https://arxiv.org/rss/cs.AI' },
      );

      vi.mocked(api.apiPost).mockResolvedValueOnce({ success: true });
      await FeedsService.markItemRead('feed-item-1', true);
      expect(api.apiPost).toHaveBeenCalledWith(
        '/api/v1/spaces/user/library/feeds/items/feed-item-1/read',
        { isRead: true },
      );
    });
  });

  describe('LDE3 Domain, Store & SDK Architectural Invariants', () => {
    it('recognizes item.isMyPublication in isItemInMyPublications and projects it in mapBackendItem', async () => {
      const { isItemInMyPublications } = await import('@/features/library/domain/system-views.policy');
      const { mapBackendItem } = await import('@/features/library/domain/metadata/mapper');

      expect(isItemInMyPublications({ id: '1', title: 'A', isMyPublication: true })).toBe(true);
      expect(isItemInMyPublications({ id: '2', title: 'B', isInMyPublications: true })).toBe(true);
      expect(isItemInMyPublications({ id: '3', title: 'C', isMyPublication: false })).toBe(false);

      const mapped = mapBackendItem({
        id: 'pub-1',
        title: 'My Authored Paper',
        itemType: 'journalArticle',
        isMyPublication: true,
      });
      expect(mapped.isMyPublication).toBe(true);
      expect(mapped.isInMyPublications).toBe(true);
      expect(isItemInMyPublications(mapped)).toBe(true);
    });

    it('normalizes canonical CSL citation style IDs across domain and CitationService', async () => {
      const { normalizeCitationStyleId, CANONICAL_CSL_STYLE_IDS } = await import(
        '@/features/library/domain/citations'
      );
      const { CitationService } = await import(
        '@/features/library/sdk/clients/citations.client'
      );

      expect(CANONICAL_CSL_STYLE_IDS).toContain('apa-7th');
      expect(CANONICAL_CSL_STYLE_IDS).toContain('chicago-author-date');
      expect(normalizeCitationStyleId('apa')).toBe('apa-7th');
      expect(normalizeCitationStyleId('chicago')).toBe('chicago-author-date');
      expect(normalizeCitationStyleId(undefined)).toBe('apa-7th');

      vi.mocked(api.apiGet).mockResolvedValueOnce({
        itemId: 'item-1',
        style: 'apa-7th',
        citation: 'Formatted APA 7th',
      });
      await CitationService.formatCitation('user', 'item-1', 'apa');
      expect(api.apiGet).toHaveBeenCalledWith(
        '/api/v1/spaces/user/library/citation/items/item-1/citation?style=apa-7th&index=1',
      );
    });

    it('toggles inspector closed when toggleInspectorTab is called with the already-open tab and enforces unified width bounds', async () => {
      const {
        useLibraryUIStore,
        MIN_INSPECTOR_WIDTH,
        MAX_INSPECTOR_WIDTH,
      } = await import('@/features/library/core/store/ui.store');

      expect(MIN_INSPECTOR_WIDTH).toBe(260);
      expect(MAX_INSPECTOR_WIDTH).toBe(640);

      useLibraryUIStore.setState({ isInspectorOpen: true, activeInspectorTab: 'info' });
      useLibraryUIStore.getState().toggleInspectorTab('info');
      expect(useLibraryUIStore.getState().isInspectorOpen).toBe(false);

      useLibraryUIStore.getState().toggleInspectorTab('info');
      expect(useLibraryUIStore.getState().isInspectorOpen).toBe(true);
      expect(useLibraryUIStore.getState().activeInspectorTab).toBe('info');

      useLibraryUIStore.getState().toggleInspectorTab('notes');
      expect(useLibraryUIStore.getState().isInspectorOpen).toBe(true);
      expect(useLibraryUIStore.getState().activeInspectorTab).toBe('notes');

      useLibraryUIStore.getState().setInspectorWidth(100);
      expect(useLibraryUIStore.getState().inspectorWidth).toBe(260);
      useLibraryUIStore.getState().setInspectorWidth(900);
      expect(useLibraryUIStore.getState().inspectorWidth).toBe(640);
    });

    it('eliminates N+1 getById calls in CurationService.getDuplicates by hydrating from cachedItemsById or batch getAll', async () => {
      const cachedMap = new Map<string, any>([
        ['item-a', { id: 'item-a', title: 'Cached Paper A', itemType: 'journalArticle' }],
        ['item-b', { id: 'item-b', title: 'Cached Paper B', itemType: 'journalArticle' }],
      ]);

      vi.mocked(api.apiGet).mockResolvedValueOnce({
        clusters: [
          {
            clusterId: 'dup-1',
            matchReason: 'EXACT_DOI',
            confidence: 0.99,
            items: [{ itemId: 'item-a' }, { itemId: 'item-b' }],
          },
        ],
      });

      const res = await QualityService.getDuplicates('user', { cachedItemsById: cachedMap });
      expect(res.duplicateGroups).toHaveLength(1);
      expect(res.duplicateGroups[0].items.map((i) => i.id)).toEqual(['item-a', 'item-b']);
      expect(res.duplicateGroups[0].items.map((i) => i.title)).toEqual([
        'Cached Paper A',
        'Cached Paper B',
      ]);
      // Only 1 GET call to /duplicates, zero N+1 /items/:id calls
      expect(api.apiGet).toHaveBeenCalledTimes(1);
    });

    it('standardizes Reader URL building via buildReaderPaperUrl and opens new tabs via window.open', async () => {
      const { buildReaderPaperUrl, openInNewTab } = await import(
        '@/features/library/core/coordinator/citation.coordinator'
      );

      expect(buildReaderPaperUrl('paper-1')).toBe('/library/papers/paper-1');
      expect(
        buildReaderPaperUrl('paper-1', { projectId: 'proj-42', query: 'transformer' }),
      ).toBe('/library/papers/paper-1?projectId=proj-42&q=transformer');
      expect(
        buildReaderPaperUrl('paper-1', { projectId: 'user' }),
      ).toBe('/library/papers/paper-1');

      const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
      openInNewTab('/library/papers/paper-1');
      expect(openSpy).toHaveBeenCalledWith(
        '/library/papers/paper-1',
        '_blank',
        'noopener,noreferrer',
      );
    });

    it('executes Direct-to-R2 presigned PUT + progress forwarding and falls back to /upload in UploadService', async () => {
      const { UploadService } = await import(
        '@/features/library/sdk/clients/attachments.client'
      );
      const OriginalXhr = globalThis.XMLHttpRequest;
      const recordedXhrs: Array<{
        method: string;
        url: string;
        headers: Record<string, string>;
      }> = [];

      class MockUploadXhr {
        public withCredentials = false;
        public status = 0;
        public responseText = '';
        public upload: { onprogress: ((e: ProgressEvent) => void) | null } = {
          onprogress: null,
        };
        public onload: (() => void) | null = null;
        public onerror: (() => void) | null = null;
        public onabort: (() => void) | null = null;
        private req = { method: '', url: '', headers: {} as Record<string, string> };

        open(method: string, url: string) {
          this.req.method = method;
          this.req.url = url;
        }
        setRequestHeader(k: string, v: string) {
          this.req.headers[k] = v;
        }
        getResponseHeader() {
          return '"etag-lib-1"';
        }
        abort() {
          this.onabort?.();
        }
        send() {
          recordedXhrs.push(this.req);
          queueMicrotask(() => {
            this.upload.onprogress?.({
              lengthComputable: true,
              loaded: 50,
              total: 100,
            } as ProgressEvent);
            if (this.req.method === 'POST') {
              this.status = 201;
              this.responseText = JSON.stringify({
                fileId: 'file-fallback-1',
                url: '/api/v1/files/file-fallback-1/content',
                filename: 'paper.pdf',
                size: 5,
                mimeType: 'application/pdf',
              });
            } else {
              this.status = 200;
              this.responseText = '';
            }
            this.onload?.();
          });
        }
      }

      (globalThis as unknown as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest =
        MockUploadXhr as unknown as typeof XMLHttpRequest;

      try {
        const spaceUuid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
        const presignCalls: Array<{ url: string; body: unknown; options: unknown }> = [];
        vi.mocked(api.apiPost).mockImplementation(async (url, body, options) => {
          presignCalls.push({ url, body, options });
          if (String(url).endsWith('/attachments/presign')) {
            return {
              deduplicated: false,
              uploadUrl: 'https://r2.cloudflarestorage.com/flux/uploads/staging/paper.pdf',
              storageKey: 'uploads/staging/u1/paper.pdf',
            };
          }
          return {
            fileId: 'file-presign-1',
            url: '/api/v1/files/file-presign-1/content',
            filename: 'paper.pdf',
            size: 5,
            mimeType: 'application/pdf',
          };
        });

        const progressEvents: number[] = [];
        const file = new File(['dummy'], 'paper.pdf', { type: 'application/pdf' });
        const presignResult = await UploadService.uploadMultipart(spaceUuid, file, {
          contentHash: 'b'.repeat(64),
          onProgress: (p) => progressEvents.push(p),
        });

        expect(presignResult.fileId).toBe('file-presign-1');
        expect(progressEvents).toContain(50);
        expect(progressEvents[progressEvents.length - 1]).toBe(100);
        expect(presignCalls).toHaveLength(2);
        expect(presignCalls[0].url).toContain(`/api/v1/spaces/${spaceUuid}/library/attachments/presign`);
        expect((presignCalls[0].options as { headers?: Record<string, string> })?.headers).toEqual({
          'X-Space-Id': spaceUuid,
        });
        expect(recordedXhrs[0].method).toBe('PUT');
        expect(recordedXhrs[0].url).toBe('https://r2.cloudflarestorage.com/flux/uploads/staging/paper.pdf');

        // Fallback to /upload when presign returns unavailable (501)
        recordedXhrs.length = 0;
        vi.mocked(api.apiPost).mockRejectedValueOnce({ statusCode: 501, message: 'Not implemented' });
        const fallbackResult = await UploadService.uploadFile('user', file);
        expect(fallbackResult.fileId).toBe('file-fallback-1');
        expect(recordedXhrs).toHaveLength(1);
        expect(recordedXhrs[0].method).toBe('POST');
        expect(recordedXhrs[0].url).toContain('/api/v1/spaces/user/library/upload');
      } finally {
        (globalThis as unknown as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest =
          OriginalXhr;
      }
    });

    it('unifies duplicate group key generation and deduplicates getItemAuthorsSummary / formatAuthors', async () => {
      const {
        computeDuplicateSetKey,
        getDeterministicDuplicateGroupKey,
      } = await import('@/features/library/subsystems/curation/domain/diff');
      const { getItemAuthorsSummary } = await import('@/features/library/domain/creators');
      const { formatAuthors } = await import('@/features/library/domain/citations');

      const items = [
        { id: 'item-b', title: 'B', itemType: 'journalArticle' },
        { id: 'item-a', title: 'A', itemType: 'journalArticle' },
      ] as any[];
      expect(getDeterministicDuplicateGroupKey({ key: 'legacy-key', items })).toBe(
        computeDuplicateSetKey(items),
      );
      expect(computeDuplicateSetKey(items)).toBe('item-a::item-b');

      const sampleItem = {
        authors: ['Vaswani, Ashish', 'Shazeer, Noam'],
      };
      expect(formatAuthors(sampleItem)).toBe(getItemAuthorsSummary(sampleItem));
      expect(getItemAuthorsSummary(sampleItem)).toBe('Ashish Vaswani, Noam Shazeer');
    });

    it('computes field candidate selection and recommendation state via resolveMergeFieldOptionState', async () => {
      const { resolveMergeFieldOptionState, selectRecommendedFieldValue } = await import('@/features/library/subsystems/curation/domain/diff');

      // Priority coalesce + 3 deterministic upgrade rules (DOI, Venue, Completeness)
      expect(
        selectRecommendedFieldValue('doi', '10.48550/arXiv.2301.00001', [
          { id: '1', title: 'A', itemType: 'preprint', doi: '10.48550/arXiv.2301.00001' },
          { id: '2', title: 'A', itemType: 'journalArticle', doi: '10.1038/s41586-024-00001-1' },
        ] as any),
      ).toBe('10.1038/s41586-024-00001-1');
      expect(
        selectRecommendedFieldValue('publicationTitle', 'arXiv', [
          { id: '1', title: 'A', itemType: 'preprint', publicationTitle: 'arXiv' },
          { id: '2', title: 'A', itemType: 'journalArticle', publicationTitle: 'Nature' },
        ] as any),
      ).toBe('Nature');
      expect(
        selectRecommendedFieldValue('publicationDate', '2024', [
          { id: '1', title: 'A', itemType: 'journalArticle', publicationDate: '2024' },
          { id: '2', title: 'A', itemType: 'journalArticle', publicationDate: '2024-05-15' },
        ] as any),
      ).toBe('2024-05-15');
      const field = {
        key: 'title',
        label: 'Title',
        category: 'core' as const,
        hasConflict: true,
        status: 'CONFLICT' as const,
        recommendedItemId: 'item-2',
        masterValue: {
          itemId: 'item-1',
          itemTitle: 'Master Title',
          rawValue: 'Master Title',
          displayValue: 'Master Title',
          isEmpty: false,
          isMaster: true,
          sourceItemIndex: 0,
        },
        options: [
          {
            itemId: 'item-1',
            itemTitle: 'Master Title',
            rawValue: 'Master Title',
            displayValue: 'Master Title',
            isEmpty: false,
            isMaster: true,
            sourceItemIndex: 0,
          },
          {
            itemId: 'item-2',
            itemTitle: 'Candidate Title',
            rawValue: 'Candidate Title',
            displayValue: 'Candidate Title',
            isEmpty: false,
            isMaster: false,
            sourceItemIndex: 1,
          },
        ],
      };

      const defaultMasterState = resolveMergeFieldOptionState(field, field.options[0], undefined);
      expect(defaultMasterState.isMasterDefault).toBe(true);
      expect(defaultMasterState.isSelected).toBe(true);
      expect(defaultMasterState.isRecommended).toBe(false);

      const defaultCandidateState = resolveMergeFieldOptionState(field, field.options[1], undefined);
      expect(defaultCandidateState.isMasterDefault).toBe(false);
      expect(defaultCandidateState.isSelected).toBe(false);
      expect(defaultCandidateState.isRecommended).toBe(true);

      const overriddenCandidateState = resolveMergeFieldOptionState(
        field,
        field.options[1],
        'Candidate Title',
      );
      expect(overriddenCandidateState.isExplicitOverride).toBe(true);
      expect(overriddenCandidateState.isSelected).toBe(true);
      expect(overriddenCandidateState.isRecommended).toBe(false);
    });

    it('synchronizes feed hydration and draft cache invalidation via feed-hydration.port and curation-draft.store', async () => {
      const {
        getOrInitDraft,
        getGroupMergeDraft,
        clearAllGroupMergeDrafts,
      } = await import('@/features/library/subsystems/curation/core/curation.coordinator');
      const { notifyDraftCacheCleared } = await import(
        '@/features/library/sdk'
      );

      clearAllGroupMergeDrafts();
      const draft = getOrInitDraft('item-1::item-2', 'item-1');
      expect(draft.selectedMasterId).toBe('item-1');
      expect(getGroupMergeDraft('item-1::item-2')).toBeDefined();

      notifyDraftCacheCleared('item-1');
      expect(getGroupMergeDraft('item-1::item-2')).toBeUndefined();
    });

    it('computes adaptive upload concurrency from KB to MB and bundles lightweight CSV/BibTeX files by byte budget', async () => {
      const {
        computeAdaptiveUploadConcurrency,
        bundleLightweightTextFiles,
      } = await import(
        '@/features/library/subsystems/ingestion/core/file-ingest.strategies'
      );

      // 1. Tiny files in KB (< 256 KB avg) -> scales up to 10 workers
      const tinyFiles = Array.from({ length: 20 }, () => ({ size: 12 * 1024 }));
      expect(computeAdaptiveUploadConcurrency(tinyFiles)).toBe(10);

      // 2. Medium PDFs (4 MB avg) -> 4 workers (16 MB / 4 MB)
      const mediumFiles = Array.from({ length: 10 }, () => ({
        size: 4 * 1024 * 1024,
      }));
      expect(computeAdaptiveUploadConcurrency(mediumFiles)).toBe(4);

      // 3. Heavy scanned books (25 MB avg) -> throttles down to 2 workers
      const heavyFiles = Array.from({ length: 10 }, () => ({
        size: 25 * 1024 * 1024,
      }));
      expect(computeAdaptiveUploadConcurrency(heavyFiles)).toBe(2);

      // 4. Bundling 200 tiny CSV files (each ~100 bytes) into a single deduplicated-header batch (max 150 files/bundle -> 2 bundles!)
      const csvEntries = Array.from({ length: 200 }, (_, i) => {
        const csvContent = `Title,DOI,Year\n"Paper ${i + 1}",10.1000/test-${i + 1},2025`;
        const file = new File([csvContent], `paper_${i + 1}.csv`, {
          type: 'text/csv',
        });
        return {
          file,
          index: i,
          provisionalId: `prov-${i}`,
        };
      });

      const { bundles, passthroughEntries } =
        await bundleLightweightTextFiles(csvEntries);

      expect(passthroughEntries).toHaveLength(0);
      // 200 files capped at 150 files/bundle -> 2 bundles (150 + 50) instead of 200 HTTP requests!
      expect(bundles).toHaveLength(2);
      expect(bundles[0]?.entries).toHaveLength(150);
      expect(bundles[1]?.entries).toHaveLength(50);

      const firstBundleLines = bundles[0]!.mergedContent.split('\n');
      // Header line + 150 data rows = 151 lines (header is NOT repeated 150 times!)
      expect(firstBundleLines).toHaveLength(151);
      expect(firstBundleLines[0]).toBe('Title,DOI,Year');
      expect(firstBundleLines[1]).toContain('Paper 1');
      expect(firstBundleLines[150]).toContain('Paper 150');

      // 5. Bundling lightweight CSL-JSON (.json) files into a single valid JSON array
      const jsonEntries = Array.from({ length: 10 }, (_, i) => {
        const jsonContent = JSON.stringify({
          id: `csl-${i + 1}`,
          type: 'article-journal',
          title: `CSL Paper ${i + 1}`,
          DOI: `10.1000/csl-${i + 1}`,
        });
        return {
          file: new File([jsonContent], `item_${i + 1}.json`, {
            type: 'application/json',
          }),
          index: i,
          provisionalId: `prov-json-${i}`,
        };
      });
      const jsonBundleRes = await bundleLightweightTextFiles(jsonEntries);
      expect(jsonBundleRes.bundles).toHaveLength(1);
      expect(jsonBundleRes.bundles[0]?.source).toBe('csl_json');
      const parsedMergedJson = JSON.parse(
        jsonBundleRes.bundles[0]!.mergedContent,
      ) as Array<{ title: string }>;
      expect(parsedMergedJson).toHaveLength(10);
      expect(parsedMergedJson[0]?.title).toBe('CSL Paper 1');
      expect(parsedMergedJson[9]?.title).toBe('CSL Paper 10');
    });

    it('sniffs PDF front-matter/XMP, ACL/BioRxiv/PMC filenames, FlateDecode streams, and computes WebCrypto SHA-256', async () => {
      const { sniffPdfEdgeIdentifier, computeEdgeFileSha256 } = await import(
        '@/features/library/domain/identifiers'
      );

      // 1. Sniff XMP <prism:doi> from first 128KB of a PDF
      const xmpPdfBytes =
        '%PDF-1.7\n<x:xmpmeta><rdf:Description><prism:doi>10.1038/s41586-021-03819-2</prism:doi></rdf:Description></x:xmpmeta>\n%%EOF';
      const xmpFile = new File([xmpPdfBytes], 'alphafold.pdf', {
        type: 'application/pdf',
      });
      const sniffedDoi = await sniffPdfEdgeIdentifier(xmpFile);
      expect(sniffedDoi).toEqual({
        type: 'doi',
        value: '10.1038/s41586-021-03819-2',
      });

      // 2. Sniff arXiv watermark from PDF front-matter
      const arxivPdfBytes =
        '%PDF-1.5\nstream\narXiv:1706.03762v5 [cs.CL] 2 Aug 2023\nendstream\n%%EOF';
      const arxivFile = new File([arxivPdfBytes], 'attention.pdf', {
        type: 'application/pdf',
      });
      const sniffedArxiv = await sniffPdfEdgeIdentifier(arxivFile);
      expect(sniffedArxiv).toEqual({
        type: 'arxiv',
        value: '1706.03762v5',
      });

      // 3. Sniff ACL Anthology, BioRxiv, PMC, and OpenReview filename patterns
      expect(
        await sniffPdfEdgeIdentifier(
          new File(['%PDF'], '2023.acl-long.123.pdf', { type: 'application/pdf' }),
        ),
      ).toEqual({ type: 'doi', value: '10.18653/v1/2023.acl-long.123' });

      expect(
        await sniffPdfEdgeIdentifier(
          new File(['%PDF'], '2023.05.12.540123v1.full.pdf', { type: 'application/pdf' }),
        ),
      ).toEqual({ type: 'doi', value: '10.1101/2023.05.12.540123' });

      expect(
        await sniffPdfEdgeIdentifier(
          new File(['%PDF'], 'PMC9876543.pdf', { type: 'application/pdf' }),
        ),
      ).toEqual({ type: 'pmid', value: 'PMC9876543' });

      // 4. Sniff compressed FlateDecode stream inside a PDF using browser DecompressionStream
      if (typeof CompressionStream !== 'undefined') {
        const rawPageText = 'BT /F1 12 Tf (arXiv:2401.99999v2 [cs.AI]) Tj ET';
        const cs = new CompressionStream('deflate');
        const writer = cs.writable.getWriter();
        void writer.write(new TextEncoder().encode(rawPageText));
        void writer.close();
        const deflatedBytes = new Uint8Array(
          await new Response(cs.readable).arrayBuffer(),
        );
        const prefix = new TextEncoder().encode(
          '%PDF-1.7\n1 0 obj << /Filter /FlateDecode >>\nstream\n',
        );
        const suffix = new TextEncoder().encode('\nendstream\nendobj\n%%EOF');
        const fullPdf = new Uint8Array(
          prefix.length + deflatedBytes.length + suffix.length,
        );
        fullPdf.set(prefix, 0);
        fullPdf.set(deflatedBytes, prefix.length);
        fullPdf.set(suffix, prefix.length + deflatedBytes.length);

        const flatePdfFile = new File([fullPdf], 'compiled_latex.pdf', {
          type: 'application/pdf',
        });
        expect(await sniffPdfEdgeIdentifier(flatePdfFile)).toEqual({
          type: 'arxiv',
          value: '2401.99999v2',
        });
      }

      // 5. WebCrypto SHA-256 produces identical 64-char hex digest for identical binary content regardless of filename
      const fileCopyA = new File([xmpPdfBytes], 'copy_a.pdf', {
        type: 'application/pdf',
      });
      const fileCopyB = new File([xmpPdfBytes], 'copy_b.pdf', {
        type: 'application/pdf',
      });
      const [hashA, hashB] = await Promise.all([
        computeEdgeFileSha256(fileCopyA),
        computeEdgeFileSha256(fileCopyB),
      ]);
      expect(hashA).toBeTruthy();
      expect(hashA).toHaveLength(64);
      expect(hashA).toBe(hashB);
    });
  });

  describe('Silent Metadata Auto-save & Cache Patcher', () => {
    it('classifies metadata-only vs membership patches and patches cache in-place without list invalidation', async () => {
      const { QueryClient } = await import('@tanstack/react-query');
      const {
        isMetadataOnlyPatch,
        doesPatchAffectMembership,
        MEMBERSHIP_MUTATION_KEYS,
        patchItemAcrossScopeCaches,
      } = await import('@/features/library/sdk/queries/cache-patcher.queries');
      const { itemKeys } = await import('@/features/library/sdk/query-keys');

      for (const patch of [
        { shortTitle: 'Attention Paper' },
        { title: 'Attention Is All You Need' },
        { doi: '10.1145/3065386' },
        { year: 2017 },
        { authors: ['Vaswani, Ashish'] },
      ]) {
        expect(isMetadataOnlyPatch(patch)).toBe(true);
        expect(doesPatchAffectMembership(patch)).toBe(false);
      }

      for (const key of ['isStarred', 'deletedAt', 'status', 'collectionId', 'collectionIds']) {
        expect(MEMBERSHIP_MUTATION_KEYS.has(key)).toBe(true);
      }
      expect(isMetadataOnlyPatch({ tags: ['deep-learning'] })).toBe(false);
      expect(doesPatchAffectMembership({ tags: ['deep-learning'] })).toBe(false);
      expect(doesPatchAffectMembership({ isStarred: true })).toBe(true);

      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      const sampleItems = [
        { id: 'item-1', title: 'Paper 1', version: 1 },
        { id: 'item-2', title: 'Paper 2', version: 1 },
        { id: 'item-10', title: 'ImageNet CNN', shortTitle: '', version: 1 },
      ] as any[];

      queryClient.setQueryData(itemKeys.all('user'), { items: sampleItems, total: 3 });
      queryClient.setQueryData(itemKeys.byId('user', 'item-10'), sampleItems[2]);

      patchItemAcrossScopeCaches(
        queryClient,
        'user',
        'item-10',
        { shortTitle: 'ImageNet', updatedAt: '2026-10-27T17:07:50Z' },
        { membershipPatch: { shortTitle: 'ImageNet' } },
      );
      expect(invalidateSpy).not.toHaveBeenCalled();
      expect(
        (queryClient.getQueryData(itemKeys.all('user')) as { items: any[] }).items[2].shortTitle,
      ).toBe('ImageNet');

      patchItemAcrossScopeCaches(
        queryClient,
        'user',
        'item-1',
        { isStarred: true },
        { membershipPatch: { isStarred: true } },
      );
      expect(invalidateSpy).toHaveBeenCalled();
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

      const personalUrl = getItemFileUrl({ fileId: 'file-abc' }, 'user');
      expect(personalUrl).toBe('/api/v1/spaces/user/library/files/file-abc/content');
      expect(personalUrl).not.toContain('/api/v1/library/files/');

      const defaultScopeUrl = getItemFileUrl({
        primaryFile: { fileId: 'file-primary', url: '' },
      });
      expect(defaultScopeUrl).toBe('/api/v1/spaces/user/library/files/file-primary/content');
      expect(defaultScopeUrl).not.toContain('/api/v1/library/files/');
    });
  });
});



