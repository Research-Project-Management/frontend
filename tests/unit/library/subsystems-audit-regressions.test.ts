import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  useFeedsStore,
  registerFeedsGateway,
} from '@/features/library/subsystems/feeds/core/feeds.store';
import { searchPdfPages } from '@/features/library/subsystems/reader/domain/pdf-outline';
import {
  useProcessModalStore,
  deriveProcessModalPhase,
  classifyProcessItemStage,
} from '@/features/library/subsystems/ingestion/core/process-modal.store';
import { bundleLightweightTextFiles } from '@/features/library/subsystems/ingestion/core/file-ingest.strategies';
import { multiTabBus } from '@/shared/lib/multi-tab';

describe('Library Audit Regressions — Feeds, Ingestion & Reader Subsystems', () => {
  beforeEach(() => {
    useFeedsStore.setState({
      activeSpaceId: 'user',
      feeds: [],
      feedsBySpace: {},
      activeFeedId: null,
      selectedFeedEntry: null,
      currentFeedEntries: [],
      isLoadingFeeds: false,
      hasInitializedFeeds: false,
      initializedSpaces: {},
    });
  });

  it('prioritizes feedId over subscription id and isolates multi-space loadFeeds races', async () => {
    let resolveSpaceA!: (val: { data: unknown[] }) => void;
    const spaceAPromise = new Promise<{ data: unknown[] }>((res) => {
      resolveSpaceA = res;
    });

    const cleanup = registerFeedsGateway({
      getSubscriptions: (spaceId) => {
        if (spaceId === 'proj-a') return spaceAPromise;
        return Promise.resolve({
          data: [{ id: 'sub-b', feedId: 'feed-b', feed: { title: 'Feed B', url: 'https://b.test/rss' } }],
        });
      },
      subscribe: async () => ({
        data: {
          id: 'sub-row-99',
          feedId: 'feed-canonical-42',
          customTitle: null,
          feed: { id: 'feed-canonical-42', title: 'arXiv CS', url: 'https://arxiv.org/rss/cs.AI' },
        },
      }),
      updateSubscription: async () => {},
      unsubscribe: async () => {},
      markItemRead: async () => {},
      markAllRead: async () => {},
      markFeedAllRead: async () => {},
      getItems: async () => ({ data: [] }),
    });

    try {
      const created = await useFeedsStore
        .getState()
        .subscribeFeedAsync('', 'https://arxiv.org/rss/cs.AI', 30, { spaceId: 'user' });
      expect(created.id).toBe('feed-canonical-42');
      expect(created.name).toBe('arXiv CS');

      const loadAPromise = useFeedsStore.getState().loadFeeds({ spaceId: 'proj-a', force: true });
      await useFeedsStore.getState().loadFeeds({ spaceId: 'proj-b', force: true });
      expect(useFeedsStore.getState().feeds.map((f) => f.id)).toEqual(['feed-b']);

      resolveSpaceA({
        data: [{ id: 'sub-a', feedId: 'feed-a', feed: { title: 'Feed A', url: 'https://a.test/rss' } }],
      });
      await loadAPromise;

      // Active space must remain proj-b while proj-a cache updates cleanly in background
      expect(useFeedsStore.getState().activeSpaceId).toBe('proj-b');
      expect(useFeedsStore.getState().feeds.map((f) => f.id)).toEqual(['feed-b']);
      expect(useFeedsStore.getState().feedsBySpace['proj-a']?.map((f) => f.id)).toEqual(['feed-a']);
    } finally {
      cleanup();
    }
  });

  it('preserves rawText offsets and wholeWords checks across ß, æ, œ expansions in searchPdfPages', () => {
    const pageText = 'On Gaußian quadrature, ætiology, and fœtus development vs Fœtuses.';
    const pages = [{ pageNumber: 1, text: pageText }];

    const gaussian = searchPdfPages(pages, 'gaussian', { wholeWords: true });
    expect(gaussian).toHaveLength(1);
    expect(gaussian[0].matchedText).toBe('Gaußian');
    expect(pageText.slice(gaussian[0].charOffset, gaussian[0].charOffset + 7)).toBe('Gaußian');

    const aetiology = searchPdfPages(pages, 'aetiology', { wholeWords: true });
    expect(aetiology).toHaveLength(1);
    expect(aetiology[0].matchedText).toBe('ætiology');

    const foetus = searchPdfPages(pages, 'foetus', { wholeWords: true });
    expect(foetus).toHaveLength(1);
    expect(foetus[0].matchedText).toBe('fœtus');
  });

  it('treats DUPLICATE and STALLED as terminal items and clears ProcessModal state on AUTH_LOGOUT', () => {
    const store = useProcessModalStore.getState();
    store.initializeBatchRun(
      'run-1',
      'batch',
      [
        { id: 'i-1', title: 'Dup Paper', status: 'PROCESSING' },
        { id: 'i-2', title: 'Stalled Paper', status: 'PROCESSING' },
      ],
      { spaceId: 'user' },
    );

    store.patchBatchItemAndRecalculate('i-1', { status: 'DUPLICATE' });
    store.patchBatchItemAndRecalculate('i-2', { status: 'STALLED' });
    store.completeBatchRun();

    const completed = useProcessModalStore.getState().state;
    expect(completed.isComplete).toBe(true);
    expect(completed.data?.processed).toBe(2);
    expect(completed.data?.percentage).toBe(100);
    expect(deriveProcessModalPhase(completed)).toBe('PARTIAL_FAILURE');
    expect(classifyProcessItemStage({ status: 'DUPLICATE' }, 'RUNNING')).toBe('SUCCEEDED');
    expect(classifyProcessItemStage({ status: 'STALLED' }, 'RUNNING')).toBe('FAILED');

    const removeSpy = vi.spyOn(Storage.prototype, 'removeItem');
    multiTabBus.dispatchSyntheticMessageForTesting({
      type: 'AUTH_LOGOUT',
      reason: 'user_logout',
      senderTabId: 'other-tab',
      timestamp: Date.now(),
    });
    expect(useProcessModalStore.getState().state.data).toBeNull();
    expect(useProcessModalStore.getState().processingItems).toHaveLength(0);
    expect(removeSpy).toHaveBeenCalledWith('flux_process_modal_storage');
    removeSpy.mockRestore();
  });

  it('bundles RFC 4180 multi-line quoted CSV files without breaking header or embedded blank lines', async () => {
    const makeCsvFile = (name: string, content: string) =>
      new File([content], name, { type: 'text/csv' });

    const csv1 = makeCsvFile(
      'a.csv',
      '"Title","Abstract Note"\n"First Paper","Paragraph 1\n\nParagraph 2"',
    );
    const csv2 = makeCsvFile(
      'b.csv',
      '"Title","Abstract Note"\n"Second Paper","Single paragraph"',
    );

    const { bundles, passthroughEntries } = await bundleLightweightTextFiles([
      { file: csv1, index: 0, provisionalId: 'p-1' },
      { file: csv2, index: 1, provisionalId: 'p-2' },
    ]);

    expect(passthroughEntries).toHaveLength(0);
    expect(bundles).toHaveLength(1);
    expect(bundles[0].source).toBe('csv');
    expect(bundles[0].mergedContent).toContain('"Title","Abstract Note"');
    expect(bundles[0].mergedContent).toContain('"Paragraph 1\n\nParagraph 2"');
    expect(bundles[0].mergedContent).toContain('"Second Paper","Single paragraph"');
  });
});
