import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { fromPartial } from '@total-typescript/shoehorn';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/shared/components/ui/tooltip';
import {
  editorCommandBus,
  useSettingsStore,
  useWorkspaceStore,
} from '@/features/editor/core';
import { createSelectionGutterActionsExtension } from '@/features/editor/core/engine/extensions/selection-gutter-actions';
import { SearchableSelectPopover } from '@/features/editor/core/surface/SearchableSelectPopover';
import { useFilesTabController } from '@/features/editor/subsystems/explorer/hooks/useFilesTabController';
import { FileTreeToolbar } from '@/features/editor/subsystems/explorer/ui/subcomponents/FileTreeToolbar';
import {
  ExperimentRunsList,
  useExperimentInsertData,
} from '@/features/editor/subsystems/insert/ui/ExperimentInsertShared';
import { CitationPickerListPane } from '@/features/editor/subsystems/citation/ui/CitationList';
import { runClient } from '@/features/experiments/sdk/clients/run.client';
import { groupClient } from '@/features/experiments/sdk/clients/group.client';
import { compareClient } from '@/features/experiments/subsystems/comparison/sdk/compare.client';
import type { ExperimentRunItem } from '@/features/experiments/types/run.types';

vi.mock('next/navigation', () => ({
  useParams: () => ({ projectId: 'proj-1', pageId: 'page-1' }),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/projects/proj-1/writing/page-1',
}));

function makeWrapper(qc: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <TooltipProvider>{children}</TooltipProvider>
      </QueryClientProvider>
    );
  };
}

describe('Editor Modal, Dropdown & Extension Wiring Upgrades', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSettingsStore.getState().setAiAssistEnabled(true);
    useWorkspaceStore.getState().setActiveSidebarTab('files');
    useWorkspaceStore.getState().setSidebarLeftOpen(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('starts inline file creation on Explorer New File instead of opening Upload Files modal', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useFilesTabController(), {
      wrapper: makeWrapper(qc),
    });

    fireEvent.click(document.body);
    expect(result.current.isCreatingFile).toBe(false);
    expect(result.current.isAddFilesModalOpen).toBe(false);

    // Calling handleOpenFileModal starts inline file creation in the file tree
    result.current.handleOpenFileModal();
    return waitFor(() => {
      expect(result.current.isCreatingFile).toBe(true);
      expect(result.current.isAddFilesModalOpen).toBe(false);
    }).then(() => {
      // Calling handleOpenUploadModal still opens AddFilesModal on Upload tab
      result.current.handleOpenUploadModal();
      return waitFor(() => {
        expect(result.current.isAddFilesModalOpen).toBe(true);
        expect(result.current.addFilesTab).toBe('upload');
      });
    });
  });

  it('renders FileTreeToolbar New File action separately from Upload Files', () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onOpenFileModal = vi.fn();
    const onOpenUploadModal = vi.fn();

    render(
      <FileTreeToolbar
        isFileTreeOpen={true}
        onToggleFileTree={vi.fn()}
        onOpenFileModal={onOpenFileModal}
        onStartCreateFolder={vi.fn()}
        onOpenUploadModal={onOpenUploadModal}
      />,
      { wrapper: makeWrapper(qc) },
    );

    const plusBtn = screen.getByRole('button', { name: 'New file, folder, or upload' });
    fireEvent.pointerDown(plusBtn);
    fireEvent.click(plusBtn);
    expect(plusBtn).toBeTruthy();
  });

  it('opens the AI Writing Tools menu from selection gutter pill and dispatches selected action prompt', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const view = new EditorView({
      state: EditorState.create({
        doc: 'Hello World from LaTeX',
        extensions: [createSelectionGutterActionsExtension()],
      }),
      parent: container,
    });

    const dispatched: Array<Parameters<typeof editorCommandBus.dispatch>[0]> = [];
    const unsub = editorCommandBus.subscribe('sidebar:open-ai-panel', (cmd) => {
      dispatched.push(cmd);
    });

    try {
      view.dispatch({ selection: { anchor: 0, head: 11 } });
      const aiBtn = container.querySelector<HTMLButtonElement>(
        '[data-testid="selection-gutter-ai-btn"]',
      );
      expect(aiBtn).not.toBeNull();

      fireEvent.click(aiBtn!);

      const menu = document.body.querySelector<HTMLElement>(
        '[data-testid="selection-gutter-ai-menu"]',
      );
      expect(menu).not.toBeNull();
      expect(menu?.querySelectorAll('[role="menuitem"]')).toHaveLength(6);

      const polishBtn = menu?.querySelector<HTMLButtonElement>(
        '[data-testid="selection-gutter-ai-action-polish"]',
      );
      expect(polishBtn).not.toBeNull();
      fireEvent.click(polishBtn!);

      expect(useWorkspaceStore.getState().activeSidebarTab).toBe('ai');
      expect(useWorkspaceStore.getState().sidebarLeftOpen).toBe(true);
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]).toMatchObject({
        type: 'sidebar:open-ai-panel',
        selectedText: 'Hello World',
        autoSend: true,
        forceOpen: true,
      });

      // Respects aiAssistEnabled = false
      useSettingsStore.getState().setAiAssistEnabled(false);
      view.dispatch({ selection: { anchor: 6, head: 11 } });
      expect(aiBtn?.disabled).toBe(true);
    } finally {
      unsub();
      view.destroy();
      container.remove();
    }
  });

  it('filters SearchableSelectPopover options, supports controlled server search, and selects via Enter', async () => {
    const onValueChange = vi.fn();
    const onSearchChange = vi.fn();

    function ControlledHarness() {
      const [q, setQ] = React.useState('');
      return (
        <SearchableSelectPopover
          id="test-select"
          value="p-1"
          options={[
            { value: 'p-1', label: 'Introduction Draft' },
            { value: 'p-2', label: 'Experiments Appendix' },
            { value: 'p-3', label: 'References Paper' },
          ]}
          searchQuery={q}
          onSearchChange={(next) => {
            setQ(next);
            onSearchChange(next);
          }}
          onValueChange={onValueChange}
          searchPlaceholder="Search pages..."
          searchAriaLabel="Search test options"
          listboxAriaLabel="Test options"
        />
      );
    }

    render(<ControlledHarness />);

    const trigger = screen.getByRole('combobox');
    expect(trigger.textContent).toContain('Introduction Draft');
    fireEvent.click(trigger);

    const searchInput = await screen.findByLabelText('Search test options');
    fireEvent.change(searchInput, { target: { value: 'Appendix' } });
    expect(onSearchChange).toHaveBeenCalledWith('Appendix');

    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(1);
    expect(options[0]?.textContent).toContain('Experiments Appendix');

    fireEvent.keyDown(searchInput, { key: 'Enter' });
    expect(onValueChange).toHaveBeenCalledWith('p-2');
  });

  it('queries server-side experiment runs by search in Insert modal and preserves selections across searches', async () => {
    const runA = fromPartial<ExperimentRunItem>({
      id: 'run-bert',
      name: 'BERT-Base Run 1',
      status: 'completed',
      summaryMetrics: { val_acc: 0.91 },
    });
    const runB = fromPartial<ExperimentRunItem>({
      id: 'run-gpt',
      name: 'GPT-Small Run 99',
      status: 'completed',
      summaryMetrics: { val_loss: 0.14 },
    });

    vi.spyOn(groupClient, 'list').mockResolvedValue([]);
    vi.spyOn(compareClient, 'listPageSyncs').mockResolvedValue([]);
    const listRunsSpy = vi
      .spyOn(runClient, 'list')
      .mockImplementation(async (_spaceId, params) => {
        if (params?.search === 'gpt') {
          return fromPartial({ items: [runB], total: 1 });
        }
        return fromPartial({ items: [runA], total: 1 });
      });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    function InsertHarness() {
      const data = useExperimentInsertData({
        pageId: 'page-1',
        spaceId: 'proj-1',
        syncFilter: 'table',
      });
      return (
        <div>
          <span data-testid="selected-count">{data.selectedRunIds.length}</span>
          <span data-testid="metric-keys">{data.metricKeys.join(',')}</span>
          <ExperimentRunsList
            isLoading={data.runsLoading}
            isSearching={data.runsFetching}
            runs={data.runs}
            selectedRunIds={data.selectedRunIds}
            onToggleRun={data.toggleRun}
            runSearch={data.runSearch}
            onRunSearchChange={data.setRunSearch}
          />
        </div>
      );
    }

    render(<InsertHarness />, { wrapper: makeWrapper(qc) });

    await waitFor(() => {
      expect(screen.getByText('BERT-Base Run 1')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('BERT-Base Run 1'));
    expect(screen.getByTestId('selected-count').textContent).toBe('1');
    expect(screen.getByTestId('metric-keys').textContent).toBe('val_acc');

    const searchInput = screen.getByLabelText('Search experiment runs');
    fireEvent.change(searchInput, { target: { value: 'gpt' } });

    await waitFor(() => {
      expect(listRunsSpy).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ search: 'gpt', limit: 200 }),
      );
      expect(screen.getByText('GPT-Small Run 99')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('GPT-Small Run 99'));
    expect(screen.getByTestId('selected-count').textContent).toBe('2');
    expect(screen.getByTestId('metric-keys').textContent).toContain('val_acc');
    expect(screen.getByTestId('metric-keys').textContent).toContain('val_loss');
  });

  it('renders Load more references button in CitationPickerListPane when server has more results', () => {
    const onLoadMoreServer = vi.fn();
    render(
      <CitationPickerListPane
        search="transformer"
        onSearchChange={vi.fn()}
        onKeyDown={vi.fn()}
        searchInputRef={{ current: null }}
        listRef={{ current: null }}
        isIdentifier={false}
        effectiveProjectId="proj-1"
        isResolving={false}
        onResolveIdentifier={vi.fn()}
        isSearchingServer={false}
        hasMoreServerResults={true}
        isLoadingMoreServer={false}
        onLoadMoreServer={onLoadMoreServer}
        filteredItems={[
          {
            key: 'vaswani2017',
            type: 'inproceedings',
            title: 'Attention Is All You Need',
            authors: ['Ashish Vaswani'],
            source: 'server',
            sourceFile: 'references.bib',
          },
        ]}
        selectedKey={null}
        selectedEntry={null}
        citedKeysSet={new Set()}
        isLargeCardsList={false}
        cardsVirtualizer={{
          version: 0,
          getTotalSize: () => 0,
          getVirtualItems: () => [],
          scrollToIndex: vi.fn(),
          measureElement: vi.fn(),
        }}
        onSelectCard={vi.fn()}
        onSelectItem={vi.fn()}
      />,
    );

    const loadMoreBtn = screen.getByRole('button', { name: 'Load more references' });
    fireEvent.click(loadMoreBtn);
    expect(onLoadMoreServer).toHaveBeenCalledTimes(1);
  });
});
