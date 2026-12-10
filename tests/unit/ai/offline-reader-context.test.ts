import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readerQueryKeys } from '@/features/library/sdk/query-keys';
import type {
  DocumentFulltext,
  ReaderAnnotation,
  ReaderTab,
} from '@/features/library/subsystems/reader/types/reader.types';
import {
  AI_L1_RAM_MAX_BYTES,
  AI_L1_RAM_MIN_BYTES,
  AI_OFFLINE_MAX_DISK_BYTES,
  AI_OFFLINE_MIN_DISK_BYTES,
  AiOfflineDocCache,
  aiOfflineDocCache,
  calculateAdaptiveAiOfflineQuota,
} from '@/features/ai/context/offline-cache';
import { buildActiveReaderTurnContext } from '@/features/ai/context/reader-context';
import { buildTurnPayload } from '@/features/ai/context/turn-payload';
import { FluxHttpTransport } from '@/features/ai/transport/flux';
import { memoryGovernor } from '@/shared/lib/memory-governor';

describe('Adaptive AI OfflineDB & Active Reader Context', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    memoryGovernor.reclaim('logout');
  });

  it('scales OfflineDB (5% origin quota, 16-80 MiB) and L1 JS RAM (8-32 MiB) from device budget', () => {
    const lowDevice = calculateAdaptiveAiOfflineQuota(
      120 * 1024 * 1024,
      20 * 1024 * 1024,
      2,
    );
    expect(lowDevice.maxDiskBytes).toBe(AI_OFFLINE_MIN_DISK_BYTES);
    expect(lowDevice.l1MaxBytes).toBe(AI_L1_RAM_MIN_BYTES);
    expect(lowDevice.maxCachedDocs).toBeGreaterThanOrEqual(64);

    const midDevice = calculateAdaptiveAiOfflineQuota(
      2 * 1024 * 1024 * 1024,
      500 * 1024 * 1024,
      8,
    );
    expect(midDevice.maxDiskBytes).toBeGreaterThan(AI_OFFLINE_MIN_DISK_BYTES);
    expect(midDevice.maxDiskBytes).toBeLessThanOrEqual(AI_OFFLINE_MAX_DISK_BYTES);
    expect(midDevice.l1MaxBytes).toBe(24 * 1024 * 1024);

    const highDevice = calculateAdaptiveAiOfflineQuota(
      10 * 1024 * 1024 * 1024,
      100 * 1024 * 1024,
      16,
    );
    expect(highDevice.maxDiskBytes).toBe(AI_OFFLINE_MAX_DISK_BYTES);
    expect(highDevice.l1MaxBytes).toBe(AI_L1_RAM_MAX_BYTES);
    expect(highDevice.maxCachedDocs).toBe(800);
  });

  it('enforces L1 byte-bounded LRU eviction and wipes on memoryGovernor logout signal', async () => {
    const cache = new AiOfflineDocCache({
      l1MaxBytes: 6000,
      registerWithGovernor: true,
    });
    try {
      await cache.put({
        spaceId: 'sp-1',
        sourceId: 'src-old',
        title: 'Old Paper',
        pages: [{ page: 1, text: 'A'.repeat(2200) }],
      });
      await cache.put({
        spaceId: 'sp-1',
        sourceId: 'src-new',
        title: 'New Paper',
        pages: [{ page: 1, text: 'B'.repeat(2200) }],
      });

      expect(cache.getSynchronouslyFromL1('sp-1', 'src-old')).toBeUndefined();
      expect(cache.getSynchronouslyFromL1('sp-1', 'src-new')?.title).toBe(
        'New Paper',
      );

      memoryGovernor.reclaim('logout');
      expect(cache.getSynchronouslyFromL1('sp-1', 'src-new')).toBeUndefined();
    } finally {
      cache.dispose();
    }
  });

  it('builds bounded reader_context from TanStack viewport + annotations + offline cache fallback', async () => {
    const qc = new QueryClient();
    const activeFulltext: DocumentFulltext = {
      title: 'Attention Viewport',
      pages: [
        { pageNumber: 1, text: 'Introduction page 1' },
        { pageNumber: 4, text: 'Prior page 4 context' },
        { pageNumber: 5, text: 'Equation (4) alpha = 0.85' },
        { pageNumber: 6, text: 'Next page 6 derivation' },
      ],
      sections: [
        {
          id: 's3',
          num: '3.2',
          title: 'Loss',
          paragraphs: [],
          page: 5,
          imradCategory: 'methods',
        },
      ],
      figures: [],
      tables: [],
      formulas: [],
      references: [],
    };
    const annotations: ReaderAnnotation[] = [
      {
        id: 'ann-1',
        pageNumber: 5,
        color: '#e56eee',
        type: 'highlight',
        quoteText: 'alpha = 0.85',
        comment: 'Key mixing coefficient',
        tags: [],
      },
    ];
    qc.setQueryData(readerQueryKeys.fulltext('sp-r', 'tab-1'), activeFulltext);
    qc.setQueryData(readerQueryKeys.annotations('sp-r', 'att-1'), annotations);

    // Second tab comes only from OfflineDB L1 cache (no TanStack entry)
    await aiOfflineDocCache.put({
      spaceId: 'sp-r',
      sourceId: 'file-2',
      itemId: 'tab-2',
      title: 'Offline Tab B',
      pages: [{ page: 2, section: 'Methods', text: 'Offline cached page 2' }],
    });

    const tabs: ReaderTab[] = [
      {
        id: 'tab-1',
        title: 'Attention Viewport',
        type: 'paper',
        currentPage: 5,
        attachmentId: 'att-1',
      },
      {
        id: 'tab-2',
        title: 'Offline Tab B',
        type: 'library',
        currentPage: 2,
        attachmentId: 'file-2',
      },
    ];

    const readerContext = await buildActiveReaderTurnContext({
      spaceId: 'sp-r',
      sources: [
        {
          id: 'tab-1',
          name: 'Attention Viewport',
          enabled: true,
          sourceType: 'paper',
          itemId: 'tab-1',
          fileId: 'att-1',
          hasPdf: true,
          ephemeral: true,
        },
        {
          id: 'tab-2',
          name: 'Offline Tab B',
          enabled: true,
          sourceType: 'library',
          itemId: 'tab-2',
          fileId: 'file-2',
          hasPdf: true,
          indexed: false,
        },
      ],
      readerState: {
        tabs,
        activeTabId: 'tab-1',
        readingPaperId: 'tab-1',
      },
      queryClient: qc,
    });

    expect(readerContext?.active_paper_id).toBe('tab-1');
    expect(readerContext?.active_page).toBe(5);
    expect(readerContext?.tabs).toHaveLength(2);
    const activeTab = readerContext?.tabs?.[0];
    expect(activeTab?.ephemeral).toBe(true);
    expect(activeTab?.visible_pages?.map((p) => p.page)).toEqual([4, 5, 6]);
    expect(activeTab?.pages).toHaveLength(4);
    expect(activeTab?.highlights?.[0]?.note).toBe('Key mixing coefficient');
    expect(activeTab?.highlights?.[0]?.color_label).toBe('Results / Key Findings');

    const secondTab = readerContext?.tabs?.[1];
    expect(secondTab?.visible_pages?.[0]?.text).toContain('Offline cached page 2');
    expect(secondTab?.pages?.[0]?.page).toBe(2);

    // Verify wire serialization in FluxHttpTransport + ephemeral forwarding
    const payload = buildTurnPayload({
      mode: 'chat',
      spaceId: 'sp-r',
      sources: [
        {
          id: 'tab-1',
          name: 'Attention Viewport',
          enabled: true,
          sourceType: 'paper',
          itemId: 'tab-1',
          fileId: 'att-1',
          hasPdf: true,
          ephemeral: true,
        },
      ],
      readerContext,
    });
    expect(payload.attachedSources?.[0]?.ephemeral).toBe(true);

    let capturedBody = '';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (_url, init) => {
        if (typeof init?.body === 'string') {
          capturedBody = init.body;
        }
        return new Response(
          'data: {"event":"done","data":{"content":"ok","citations":[]}}\n\n',
          {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream' },
          },
        );
      },
    );

    const transport = new FluxHttpTransport();
    await transport.stream({
      messages: [
        { id: 'u1', role: 'user', content: 'Explain highlighted equation' },
      ],
      context: payload,
      onEvent: () => undefined,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const parsed = JSON.parse(capturedBody) as {
      context?: {
        attached_sources?: Array<{ ephemeral?: boolean }>;
        reader_context?: { active_paper_id?: string; active_page?: number };
      };
    };
    expect(parsed.context?.attached_sources?.[0]?.ephemeral).toBe(true);
    expect(parsed.context?.reader_context?.active_paper_id).toBe('tab-1');
    expect(parsed.context?.reader_context?.active_page).toBe(5);
  });
});
