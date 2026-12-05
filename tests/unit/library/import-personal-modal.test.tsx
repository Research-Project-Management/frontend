import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  buildPersonalCollectionTree,
  ImportPersonalSidebar,
} from '@/features/library/subsystems/ingestion/ui/import-personal/ImportPersonalSidebar';
import { ImportPersonalListPane } from '@/features/library/subsystems/ingestion/ui/import-personal/ImportPersonalListPane';
import { ImportPersonalDetailPane } from '@/features/library/subsystems/ingestion/ui/import-personal/ImportPersonalDetailPane';
import type { Collection, Item } from '@/features/library/types/core.types';

describe('Add from My Library (3-Pane Synchronized UI/UX)', () => {
  it('builds nested personal collection trees and renders All Library + hierarchy without noisy subheader', () => {
    const collections = [
      { id: 'c-root', name: 'Neural Operators', parentId: null, itemCount: 4 },
      { id: 'c-child', name: 'Fourier Layers', parentId: 'c-root', itemCount: 2 },
    ] as Collection[];

    const tree = buildPersonalCollectionTree(collections);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.children).toHaveLength(1);
    expect(tree[0]?.children[0]?.name).toBe('Fourier Layers');

    const onSelectScope = vi.fn();
    render(
      <ImportPersonalSidebar
        selectedScope="all"
        onSelectScope={onSelectScope}
        collections={collections}
        collectionCounts={{ all: 6, unfiled: 0, 'c-root': 4, 'c-child': 2 }}
      />,
    );

    expect(screen.queryByText('Personal Collections')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All Library/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Fourier Layers/i }));
    expect(onSelectScope).toHaveBeenCalledWith('c-child');
  });

  it('renders frameless search + sort trigger, reference cards, and 3rd-column detail preview pane', () => {
    const sampleItem = {
      id: 'it-1',
      title: 'Fourier Neural Operator for Parametric PDEs',
      itemType: 'conferencePaper',
      authors: ['Zongyi Li', 'Nikola Kovachki'],
      year: 2021,
      publicationTitle: 'ICLR',
      citationKey: 'li2021fourier',
      doi: '10.48550/arXiv.2010.08895',
      abstractNote: 'We formulate a new neural operator in Fourier space.',
    } as unknown as Item;

    const onFocusItem = vi.fn();
    const onToggleCheck = vi.fn();
    const onSortChange = vi.fn();

    render(
      <div>
        <ImportPersonalListPane
          search=""
          onSearchChange={vi.fn()}
          onKeyDown={vi.fn()}
          searchInputRef={{ current: null }}
          isLoading={false}
          items={[sampleItem]}
          indexedMeta={
            new Map([
              [
                'it-1',
                {
                  titleLower: 'fourier neural operator for parametric pdes',
                  authorText: 'Li & Kovachki',
                  isAlreadyInProject: false,
                },
              ],
            ])
          }
          activeItemId="it-1"
          selectedIdsSet={new Set()}
          selectableCount={1}
          isAllSelectableSelected={false}
          sortBy="default"
          onSortChange={onSortChange}
          onToggleSelectAll={vi.fn()}
          onFocusItem={onFocusItem}
          onToggleCheck={onToggleCheck}
          onQuickImportItem={vi.fn()}
        />
        <ImportPersonalDetailPane item={sampleItem} />
      </div>,
    );

    expect(screen.getByPlaceholderText('Search references...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sort references' })).toBeInTheDocument();
    expect(screen.getByText('Li & Kovachki · 2021 · ICLR')).toBeInTheDocument();

    // Detail preview pane shows full metadata & abstract
    expect(screen.getByText('2021 · Conference Paper')).toBeInTheDocument();
    expect(screen.getByText('li2021fourier')).toBeInTheDocument();
    expect(screen.getByText('10.48550/arXiv.2010.08895')).toBeInTheDocument();
    expect(
      screen.getByText('We formulate a new neural operator in Fourier space.'),
    ).toBeInTheDocument();
  });
});
