import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/shared/components/ui/tooltip';
import { itemSchema } from '@/features/library/types/items.types';
import type { Collection, Item } from '@/features/library/types/core.types';
import { useLibraryUIStore } from '@/features/library/core/store/ui.store';

const mockReResolveMutateAsync = vi.fn().mockResolvedValue({ success: true });
const mockSetMyPublicationMutateAsync = vi.fn().mockResolvedValue({});
const mockFlagItem = vi.fn().mockResolvedValue({});
const mockDeleteAutomaticTags = vi.fn().mockResolvedValue({ deletedCount: 2 });
const mockReplaceRouter = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: mockReplaceRouter }),
  useParams: () => ({}),
  usePathname: () => '/library',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/features/onboarding/hooks/use-onboarding-preferences', () => ({
  useOnboardingPreferences: () => ({ onboarding: { citationStyle: 'apa-7th' } }),
}));

vi.mock('@/features/library/sdk/queries/citations.queries', () => ({
  useCitationStyles: () => ({
    data: [{ id: 'apa-7th', name: 'APA 7th', shortTitle: 'APA 7' }],
    styles: [],
    isLoading: false,
  }),
}));

vi.mock('@/features/library/sdk/queries/collections.queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/library/sdk/queries/collections.queries')>();
  return {
    ...actual,
    useAssignCollectionItemsMutation: () => ({ mutateAsync: vi.fn().mockResolvedValue({}) }),
    useCollectionsQuery: () => ({ data: [] }),
  };
});

vi.mock('@/features/library/sdk/queries/catalog.queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/library/sdk/queries/catalog.queries')>();
  return {
    ...actual,
    useItemTypes: () => ({
      types: [
        { itemType: 'journalArticle', label: 'Journal Article', isBibliographic: true },
        { itemType: 'book', label: 'Book', isBibliographic: true },
      ],
      isLoading: false,
      isError: false,
    }),
    useLibraryCountsQuery: () => ({
      data: { total: 5, unfiled: 1, starred: 1, trash: 0, itemTypes: { journalArticle: 5 } },
    }),
    useLibrarySearchFacetsQuery: () => ({ data: undefined }),
    useReResolveItemMetadataMutation: () => ({
      mutate: vi.fn(),
      mutateAsync: mockReResolveMutateAsync,
      isPending: false,
    }),
    useSetMyPublicationMutation: () => ({
      mutate: vi.fn(),
      mutateAsync: mockSetMyPublicationMutateAsync,
      isPending: false,
    }),
  };
});

vi.mock('@/features/library/sdk/queries/tags.queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/library/sdk/queries/tags.queries')>();
  return {
    ...actual,
    useTags: () => ({
      tags: [
        { id: 'tag-1', name: 'machine-learning', type: 'automatic', itemCount: 3 },
        { id: 'tag-2', name: 'core', type: 'manual', itemCount: 2 },
      ],
      createTag: vi.fn(),
      updateTag: vi.fn(),
      deleteTag: vi.fn(),
      deleteAutomaticTags: mockDeleteAutomaticTags,
      isDeletingAutomatic: false,
      splitTag: vi.fn(),
    }),
  };
});

vi.mock('@/features/library/subsystems/curation/sdk/curation.queries', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/library/subsystems/curation/sdk/curation.queries')>();
  return {
    ...actual,
    useRetraction: () => ({
      flagItem: mockFlagItem,
      unflagItem: vi.fn(),
      checkLibrary: vi.fn(),
      isCheckingLibrary: false,
      isUnflagging: false,
    }),
  };
});

vi.mock('@/features/library/core/adapters/external-features.adapter', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/library/core/adapters/external-features.adapter')>();
  return {
    ...actual,
    useIntegrations: () => ({
      integrations: [
        { provider: 'zotero', status: 'connected', accountName: 'Zotero Alice' },
        { provider: 'mendeley', status: 'disconnected' },
      ],
      connect: vi.fn(),
      isConnecting: false,
      disconnect: vi.fn(),
      isDisconnecting: false,
    }),
    useRemoteCollections: () => ({
      data: [
        { id: 'rem-all', name: 'All Items (Entire Library)' },
        { id: 'rem-cv', name: 'Computer Vision' },
      ],
      isLoading: false,
      refetch: vi.fn(),
    }),
  };
});

vi.mock('@/features/library/subsystems/ingestion/core/ingestion.coordinator', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/library/subsystems/ingestion/core/ingestion.coordinator')>();
  return {
    ...actual,
    useSyncExternalBibtexMutation: () => ({
      mutateAsync: vi.fn().mockResolvedValue({ success: true }),
      isPending: false,
    }),
  };
});

import { SearchableCollectionSelect } from '@/features/library/ui/primitives/SearchableCollectionSelect';
import { ImportPersonalListPane } from '@/features/library/subsystems/ingestion/ui/import-personal/ImportPersonalListPane';
import { ImportPersonalSidebar } from '@/features/library/subsystems/ingestion/ui/import-personal/ImportPersonalSidebar';
import { ReaderTopbar } from '@/features/library/subsystems/reader/ui/ReaderTopbar';
import { ItemRowActions, ItemContextMenu } from '@/features/library/ui/content/ItemRowActions';
import { TopbarNewItemDropdown } from '@/features/library/ui/topbar/TopbarNewItemDropdown';
import ExternalSyncModal from '@/features/library/subsystems/ingestion/ui/ExternalSyncModal';
import { ReaderSidebarHeader } from '@/features/library/subsystems/reader/ui/ReaderSidebarHeader';
import { ViewerSmartHoverPopover } from '@/features/library/subsystems/reader/ui/viewer/SmartHoverPopover';
import { FilterTagsSection } from '@/features/library/ui/topbar/FilterTagsSection';
import { LibraryFilterPopover } from '@/features/library/ui/topbar/LibraryFilterPopover';
import { RelatedSelectItemsDialog } from '@/features/library/ui/inspector/RelatedSelectItemsDialog';
import { CollectionRightClickMenu } from '@/features/library/ui/primitives/CollectionContextMenu';

function makeTestItem(overrides: Partial<Item> & { id: string; title: string }): Item {
  return itemSchema.parse({
    itemType: 'journalArticle',
    authors: ['Jane Doe'],
    year: 2024,
    version: 1,
    ...overrides,
  });
}

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{ui}</TooltipProvider>
    </QueryClientProvider>,
  );
}

function openRadixDropdown(trigger: HTMLElement) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.click(trigger);
}

const SAMPLE_COLLECTIONS: Collection[] = [
  { id: 'c1', name: 'Deep Learning', parentId: null, itemCount: 4 },
  { id: 'c2', name: 'Transformers', parentId: 'c1', itemCount: 2 },
  { id: 'c3', name: 'Diffusion Models', parentId: null, itemCount: 3 },
  { id: 'c4', name: 'RLHF', parentId: null, itemCount: 1 },
  { id: 'c5', name: 'Mechanistic Interpretability', parentId: null, itemCount: 5 },
  { id: 'c6', name: 'Multimodal Agents', parentId: null, itemCount: 2 },
];

describe('Library Modals, Dropdowns, Popovers & Overlays Connectivity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useLibraryUIStore.getState().closeModal();
  });

  afterEach(() => {
    cleanup();
  });

  it('filters collections and updates selection in SearchableCollectionSelect', () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <SearchableCollectionSelect
        ariaLabel="Create in"
        value="root"
        onValueChange={onValueChange}
        collections={SAMPLE_COLLECTIONS}
        rootOption={{ value: 'root', label: 'My Library', icon: 'library' }}
      />,
    );

    fireEvent.click(screen.getByRole('combobox', { name: 'Create in' }));
    const filterInput = screen.getByLabelText('Filter collections...');
    fireEvent.change(filterInput, { target: { value: 'Diffusion' } });

    expect(screen.queryByRole('option', { name: /RLHF/i })).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: /Diffusion Models/i }));
    expect(onValueChange).toHaveBeenCalledWith('c3');
  });

  it('supports Load more references in ImportPersonalListPane and SearchableCollectionSelect in mobile ImportPersonalSidebar', () => {
    const sampleItem = makeTestItem({ id: 'it-1', title: 'Attention Is All You Need' });
    const onLoadMore = vi.fn();
    const onSelectScope = vi.fn();

    renderWithProviders(
      <div>
        <ImportPersonalSidebar
          selectedScope="all"
          onSelectScope={onSelectScope}
          collections={SAMPLE_COLLECTIONS}
          collectionCounts={{ all: 17, unfiled: 1, c1: 4 }}
        />
        <ImportPersonalListPane
          search=""
          onSearchChange={vi.fn()}
          onKeyDown={vi.fn()}
          searchInputRef={{ current: null }}
          isLoading={false}
          items={[sampleItem]}
          indexedMeta={new Map([['it-1', { titleLower: 'attention', authorText: 'Vaswani', isAlreadyInProject: false }]])}
          activeItemId="it-1"
          selectedIdsSet={new Set()}
          selectableCount={1}
          isAllSelectableSelected={false}
          sortBy="default"
          onSortChange={vi.fn()}
          onToggleSelectAll={vi.fn()}
          onFocusItem={vi.fn()}
          onToggleCheck={vi.fn()}
          onQuickImportItem={vi.fn()}
          hasMore={true}
          remainingCount={42}
          onLoadMore={onLoadMore}
        />
      </div>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Load more references \(42 remaining\)/i }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('combobox', { name: 'Select library collection' }));
    fireEvent.click(screen.getByRole('option', { name: /^Deep Learning$/i }));
    expect(onSelectScope).toHaveBeenCalledWith('c1');
  });

  it('wires Export PDF with annotations button on ReaderTopbar when document is active', () => {
    const onExportAnnotatedPdf = vi.fn();
    renderWithProviders(
      <ReaderTopbar
        tabs={[
          { id: 'library', title: 'My Library', type: 'library' },
          { id: 'paper-1', title: 'Paper One', type: 'paper' },
        ]}
        activeTabId="paper-1"
        onExportAnnotatedPdf={onExportAnnotatedPdf}
      />,
    );

    const btn = screen.getByRole('button', { name: 'Export PDF with annotations' });
    fireEvent.click(btn);
    expect(onExportAnnotatedPdf).toHaveBeenCalledTimes(1);
  });

  it('wires Copy In-Text Citation, Refresh Metadata, My Publications, and Flag as Retracted in ItemRowActions & ItemContextMenu', async () => {
    const item = makeTestItem({ id: 'paper-99', title: 'Graph Neural Networks' });
    renderWithProviders(
      <div>
        <ItemContextMenu item={item} collections={SAMPLE_COLLECTIONS} canEdit={true}>
          <div data-testid="row-ctx-target">Row Surface</div>
        </ItemContextMenu>
        <ItemRowActions item={item} collections={SAMPLE_COLLECTIONS} canEdit={true} />
      </div>,
    );

    openRadixDropdown(screen.getByRole('button', { name: 'More actions' }));

    expect(screen.getByText('Copy In-Text Citation')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText('Refresh Metadata'));
    });
    expect(mockReResolveMutateAsync).toHaveBeenCalledWith({
      itemId: 'paper-99',
      attachOaPdf: true,
    });

    openRadixDropdown(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByText('Add to My Publications...'));
    expect(useLibraryUIStore.getState().activeModal).toBe('MY_PUBLICATION_CONFIRM');

    openRadixDropdown(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByText('Flag as Retracted'));
    expect(mockFlagItem).toHaveBeenCalledWith({
      itemId: 'paper-99',
      data: {
        nature: 'retraction',
        reason: 'Manually flagged as retracted by user',
      },
    });

    fireEvent.contextMenu(screen.getByTestId('row-ctx-target'));
    expect(screen.getAllByText('Refresh Metadata').length).toBeGreaterThanOrEqual(1);
  });

  it('exposes Mendeley Sync in TopbarNewItemDropdown and switches Zotero/Mendeley in ExternalSyncModal', () => {
    const openModalMock = vi.fn();
    const { unmount } = renderWithProviders(
      <TopbarNewItemDropdown
        spaceId="user"
        activeCollectionId="c1"
        onAddLinkClick={vi.fn()}
        onAddFileClick={vi.fn()}
        onAddFolderClick={vi.fn()}
        onCreateCollectionClick={vi.fn()}
        openModal={openModalMock}
      />,
    );

    openRadixDropdown(screen.getByRole('button', { name: 'New' }));
    fireEvent.click(screen.getByText('Mendeley Sync...'));
    expect(openModalMock).toHaveBeenCalledWith('EXPORT_LIBRARY', {
      provider: 'mendeley',
      collectionId: 'c1',
    });
    unmount();

    renderWithProviders(
      <ExternalSyncModal
        open={true}
        onOpenChange={vi.fn()}
        defaultProvider="zotero"
        spaceId="user"
        collections={SAMPLE_COLLECTIONS}
      />,
    );

    expect(screen.getByText('Sync with Zotero')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Mendeley' }));
    expect(screen.getByText('Sync with Mendeley')).toBeInTheDocument();
  });

  it('shows Author annotation filter in ReaderSidebarHeader and actionable buttons in ViewerSmartHoverPopover', () => {
    const onAuthorFilterChange = vi.fn();
    const onJumpToPage = vi.fn();
    const onOpenInSplitView = vi.fn();

    renderWithProviders(
      <div>
        <ReaderSidebarHeader
          activeTab="annotations"
          panelTitle="Annotations"
          isTablet={false}
          onClose={vi.fn()}
          hasAnyOutline={false}
          isOutlineSearchOpen={false}
          outlineFilter=""
          onOutlineFilterChange={vi.fn()}
          onExpandOutlineSearch={vi.fn()}
          onCollapseOutlineSearch={vi.fn()}
          outlineSearchInputRef={{ current: null }}
          isAnnotationsSearchOpen={false}
          annotationsSearchQuery=""
          onAnnotationsSearchQueryChange={vi.fn()}
          onExpandAnnotationsSearch={vi.fn()}
          onCollapseAnnotationsSearch={vi.fn()}
          annotationsSearchInputRef={{ current: null }}
          annotationsCount={2}
          annotationsTypeFilter="all"
          onAnnotationsTypeFilterChange={vi.fn()}
          availableAuthors={['Alice', 'Bob']}
          annotationsAuthorFilter="all"
          onAnnotationsAuthorFilterChange={onAuthorFilterChange}
          annotationsSortBy="position"
          onAnnotationsSortByChange={vi.fn()}
          isExtractingNotes={false}
          isImportingAnnotations={false}
        />
        <ViewerSmartHoverPopover
          card={{
            kind: 'Reference',
            anchorRect: { left: 10, top: 20, width: 30, height: 12 },
            entries: [
              {
                badge: '[1]',
                title: 'Deep Residual Learning',
                authors: 'He et al.',
                venueYear: 'CVPR 2016',
                targetPage: 12,
              },
            ],
          }}
          onCancelDismiss={vi.fn()}
          onScheduleDismiss={vi.fn()}
          onJumpToPage={onJumpToPage}
          onOpenInSplitView={onOpenInSplitView}
        />
      </div>,
    );

    openRadixDropdown(screen.getByRole('button', { name: 'Filter by author' }));
    fireEvent.click(screen.getByText('Bob'));
    expect(onAuthorFilterChange).toHaveBeenCalledWith('Bob');

    fireEvent.click(screen.getByRole('button', { name: 'Jump to page 12' }));
    expect(onJumpToPage).toHaveBeenCalledWith(12);
    fireEvent.click(screen.getByRole('button', { name: 'Open page 12 in split view' }));
    expect(onOpenInSplitView).toHaveBeenCalledWith(12);
  });

  it('wires Reading Status in LibraryFilterPopover and Delete Automatic Labels in FilterTagsSection', async () => {
    renderWithProviders(
      <div>
        <LibraryFilterPopover spaceId="user" />
        <FilterTagsSection
          matchingTags={[{ tag: { id: 't1', name: 'auto-tag', color: '#3b82f6', type: 'automatic', itemCount: 2 }, score: 1 }]}
          activeTags={[]}
          onTagToggle={vi.fn()}
          showAutomaticTags={true}
          onToggleShowAutomaticTags={vi.fn()}
          onDeleteAutomaticTags={mockDeleteAutomaticTags}
        />
      </div>,
    );

    openRadixDropdown(screen.getByRole('button', { name: 'Label filter options' }));
    await act(async () => {
      fireEvent.click(screen.getByText('Delete Automatic Labels'));
    });
    expect(mockDeleteAutomaticTags).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Filter references' }));
    expect(screen.getByText('Reading Status')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Unread' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Reading' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Completed' })).toBeInTheDocument();
  });

  it('supports Load more in RelatedSelectItemsDialog and right-click context menu on CollectionRightClickMenu', () => {
    const onLoadMore = vi.fn();
    const onStartRename = vi.fn();
    const item = makeTestItem({ id: 'rel-1', title: 'Neural Radiance Fields' });

    renderWithProviders(
      <div>
        <RelatedSelectItemsDialog
          open={true}
          onOpenChange={vi.fn()}
          isLinking={false}
          collections={SAMPLE_COLLECTIONS}
          collectionCounts={{ all: 120 }}
          selectedCollectionFilter="all"
          onSelectCollectionFilter={vi.fn()}
          searchQuery=""
          onSearchQueryChange={vi.fn()}
          availableItems={[item]}
          hasMore={true}
          isLoadingMore={false}
          onLoadMore={onLoadMore}
          selectedTargetIds={new Set()}
          onToggleSelect={vi.fn()}
          onConfirm={vi.fn()}
          onCancel={vi.fn()}
        />
        <CollectionRightClickMenu
          node={{ id: 'c1', name: 'Deep Learning', children: [], itemCount: 4 }}
          allCollections={SAMPLE_COLLECTIONS}
          canManageCollections={true}
          onCreateSub={vi.fn()}
          onStartRename={onStartRename}
          onMove={vi.fn()}
          onCopy={vi.fn()}
          onDelete={vi.fn()}
          onDeleteWithItems={vi.fn()}
        >
          <div data-testid="collection-row-target">Deep Learning Row</div>
        </CollectionRightClickMenu>
      </div>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Load more references' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    fireEvent.contextMenu(screen.getByTestId('collection-row-target'));
    fireEvent.click(screen.getByText('Rename'));
    expect(onStartRename).toHaveBeenCalledWith('c1', 'Deep Learning');
  });
});
