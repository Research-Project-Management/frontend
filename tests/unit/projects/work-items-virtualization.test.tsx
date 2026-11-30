import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BoardView } from '@/features/projects/project-id/work-items/components/views/BoardView';
import { CalendarView } from '@/features/projects/project-id/work-items/components/views/CalendarView';
import { ListView } from '@/features/projects/project-id/work-items/components/views/ListView';
import { TableView } from '@/features/projects/project-id/work-items/components/views/TableView';
import type { Item, Column } from '@/features/projects/project-id/work-items/types/item.types';

vi.mock('next/navigation', () => ({
  useParams: () => ({ projectId: 'proj-1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/projects/proj-1',
}));

describe('Work Items DOM Virtualization (@tanstack/react-virtual)', () => {
  afterEach(() => {
    cleanup();
  });

  const mockColumns: Column[] = [
    {
      id: 'backlog',
      name: 'Backlog',
      title: 'Backlog',
      group: 'backlog',
      color: '#6B7280',
    },
    {
      id: 'todo',
      name: 'Todo',
      title: 'Todo',
      group: 'unstarted',
      color: '#94A3B8',
    },
  ];

  function createMockItems(count: number, columnId = 'backlog'): Item[] {
    return Array.from({ length: count }, (_, i) => ({
      id: `item-${columnId}-${i + 1}`,
      title: `Research Task ${i + 1}`,
      identifier: `FLUX-${i + 1}`,
      columnId,
      state: {
        id: columnId,
        name: columnId === 'backlog' ? 'Backlog' : 'Todo',
        group: columnId === 'backlog' ? 'backlog' : 'unstarted',
        color: '#6B7280',
      },
      priority: 'medium',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));
  }

  function renderWithProviders(ui: React.ReactElement) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        {ui}
      </QueryClientProvider>
    );
  }

  describe('BoardView Kanban Column Virtualization', () => {
    it('renders normal card DOM tree when card count is small (<= 25 items)', () => {
      const items = createMockItems(5, 'backlog');
      const itemsByColumnId = new Map([['backlog', items], ['todo', []]]);

      renderWithProviders(
        <BoardView
          columns={mockColumns}
          itemsByColumnId={itemsByColumnId}
          onAddCard={vi.fn()}
          onEditCard={vi.fn()}
          onDeleteCard={vi.fn()}
          onDuplicateCard={vi.fn()}
          onJoinCard={vi.fn()}
          onLeaveCard={vi.fn()}
          onMoveCard={vi.fn()}
          projectId="proj-1"
        />
      );

      // Verify all 5 cards are rendered
      expect(screen.getByText('Research Task 1')).toBeInTheDocument();
      expect(screen.getByText('Research Task 5')).toBeInTheDocument();
    });

    it('mounts without errors and retains sortable container when card count is large (> 25 items)', () => {
      const items = createMockItems(40, 'backlog');
      const itemsByColumnId = new Map([['backlog', items], ['todo', []]]);

      const { container } = renderWithProviders(
        <BoardView
          columns={mockColumns}
          itemsByColumnId={itemsByColumnId}
          onAddCard={vi.fn()}
          onEditCard={vi.fn()}
          onDeleteCard={vi.fn()}
          onDuplicateCard={vi.fn()}
          onJoinCard={vi.fn()}
          onLeaveCard={vi.fn()}
          onMoveCard={vi.fn()}
          projectId="proj-1"
        />
      );

      // Column renders with correct card count badge (40)
      expect(screen.getByText('40')).toBeInTheDocument();
      // Container element is present
      const kanbanContainer = container.querySelector('.kanban-scrollbar');
      expect(kanbanContainer).toBeTruthy();
    });
  });

  describe('ListView Virtualization (Flat list mode)', () => {
    it('renders flat list without errors when item count is large (> 30 items)', () => {
      const items = createMockItems(50, 'backlog');
      const itemsByColumnId = new Map([['backlog', items]]);

      const { container } = renderWithProviders(
        <ListView
          columns={mockColumns}
          itemsByColumnId={itemsByColumnId}
          onAddCard={vi.fn()}
          onEditCard={vi.fn()}
          onDeleteCard={vi.fn()}
          onDuplicateCard={vi.fn()}
          onJoinCard={vi.fn()}
          onLeaveCard={vi.fn()}
          onMoveCard={vi.fn()}
          projectId="proj-1"
          displayOptions={{
            groupBy: 'none',
          }}
        />
      );

      const scrollContainer = container.querySelector('.overflow-y-auto');
      expect(scrollContainer).toBeTruthy();
    });
  });

  describe('TableView Virtualization', () => {
    it('renders normal table rows when row count is small (<= 25 items)', () => {
      const items = createMockItems(5, 'backlog');
      const itemsByColumnId = new Map([['backlog', items]]);

      renderWithProviders(
        <TableView
          items={items}
          columns={mockColumns}
          itemsByColumnId={itemsByColumnId}
          onAddCard={vi.fn()}
          onEditCard={vi.fn()}
          onDeleteCard={vi.fn()}
          onDuplicateCard={vi.fn()}
          onJoinCard={vi.fn()}
          onLeaveCard={vi.fn()}
          onMoveCard={vi.fn()}
          onUpdateCard={vi.fn()}
          projectId="proj-1"
          displayOptions={{
            groupBy: 'none',
          }}
        />
      );

      // Verify table is rendered
      expect(screen.getByRole('table', { name: 'Work items table' })).toBeInTheDocument();
      // All 5 items rendered in non-virtualized standard container
      expect(screen.getByText('Research Task 1')).toBeInTheDocument();
      expect(screen.getByText('Research Task 5')).toBeInTheDocument();
    });

    it('mounts virtualized table without errors when item count is large (> 25 items) in flat mode', () => {
      const items = createMockItems(60, 'backlog');
      const itemsByColumnId = new Map([['backlog', items]]);

      const { container } = renderWithProviders(
        <TableView
          items={items}
          columns={mockColumns}
          itemsByColumnId={itemsByColumnId}
          onAddCard={vi.fn()}
          onEditCard={vi.fn()}
          onDeleteCard={vi.fn()}
          onDuplicateCard={vi.fn()}
          onJoinCard={vi.fn()}
          onLeaveCard={vi.fn()}
          onMoveCard={vi.fn()}
          onUpdateCard={vi.fn()}
          projectId="proj-1"
          displayOptions={{
            groupBy: 'none',
          }}
        />
      );

      expect(screen.getByRole('table', { name: 'Work items table' })).toBeInTheDocument();
      // Verify table scroll container and custom scrollbar exist
      const tableWrapper = container.querySelector('[role="table"]');
      expect(tableWrapper).toBeTruthy();
    });

    it('mounts virtualized grouped table without errors when items are grouped by state', () => {
      const backlogItems = createMockItems(35, 'backlog');
      const todoItems = createMockItems(30, 'todo');
      const allItems = [...backlogItems, ...todoItems];
      const itemsByColumnId = new Map([
        ['backlog', backlogItems],
        ['todo', todoItems],
      ]);

      renderWithProviders(
        <TableView
          items={allItems}
          columns={mockColumns}
          itemsByColumnId={itemsByColumnId}
          onAddCard={vi.fn()}
          onEditCard={vi.fn()}
          onDeleteCard={vi.fn()}
          onDuplicateCard={vi.fn()}
          onJoinCard={vi.fn()}
          onLeaveCard={vi.fn()}
          onMoveCard={vi.fn()}
          onUpdateCard={vi.fn()}
          projectId="proj-1"
          displayOptions={{
            groupBy: 'state',
          }}
        />
      );

      // Verify headers for both groups are rendered
      expect(screen.getAllByText('Backlog')[0]).toBeInTheDocument();
      expect(screen.getAllByText('Todo')[0]).toBeInTheDocument();
      // Verify row items are actually rendered in both groups
      expect(screen.getAllByText('Research Task 1').length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('CalendarView Month Grid & Date Ranges', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-05T12:00:00.000Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('renders sticky weekday headers and multi-day task date range badges', () => {
      const calendarColumns: Column[] = [
        { id: 'todo', name: 'To Do', color: '#6B7280', sequence: 0 },
        { id: 'in_progress', name: 'In Progress', color: '#3B82F6', sequence: 1 },
      ];
      const calendarItems: Item[] = [
        {
          id: 'item-1',
          sequenceNumber: 19,
          identifier: 'FLUX-19',
          title: 'Implement Adam optimizer',
          columnId: 'in_progress',
          startDate: '2026-09-28T00:00:00.000Z',
          dueDate: '2026-10-08T00:00:00.000Z',
          labels: [],
        },
        {
          id: 'item-2',
          sequenceNumber: 23,
          identifier: 'FLUX-23',
          title: 'Draft Section 2',
          columnId: 'in_progress',
          startDate: '2026-09-29T00:00:00.000Z',
          dueDate: '2026-10-10T00:00:00.000Z',
          labels: [],
        },
      ];

      renderWithProviders(
        <CalendarView
          items={calendarItems}
          columns={calendarColumns}
          projectId="proj-1"
          onAddCard={vi.fn()}
          onOpenCardDetail={vi.fn()}
        />,
      );

      expect(screen.getByText('Mon')).toBeInTheDocument();
      expect(screen.getByText('Sun')).toBeInTheDocument();
      expect(screen.getAllByText('Implement Adam optimizer').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Draft Section 2').length).toBeGreaterThan(0);
      expect(screen.getAllByText('28/09 → 08/10')[0]).toBeInTheDocument();
    });
  });

  describe('Popover Trigger Anchoring Regression (No display:none Triggers)', () => {
    beforeEach(() => {
      if (!Element.prototype.scrollIntoView) {
        Element.prototype.scrollIntoView = vi.fn();
      }
    });

    it('anchors LabelPicker and MemberPicker directly to visible cell triggers in TableView, ListView, and BoardView', () => {
      const items: Item[] = [
        {
          id: 'item-anchor-1',
          identifier: 'FLUX-5',
          title: 'Explore 8-bit quantized optimizer states',
          columnId: 'backlog',
          priority: 'low',
          labels: [
            { id: 'lbl-1', name: 'GPU Cluster & HPC', color: '#F59E0B' },
            { id: 'lbl-2', name: 'Optimization', color: '#06B6D4' },
          ],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];
      const itemsByColumnId = new Map([['backlog', items], ['todo', []]]);

      const { container: tableContainer } = renderWithProviders(
        <TableView
          items={items}
          columns={mockColumns}
          itemsByColumnId={itemsByColumnId}
          onAddCard={vi.fn()}
          onEditCard={vi.fn()}
          onDeleteCard={vi.fn()}
          onDuplicateCard={vi.fn()}
          onJoinCard={vi.fn()}
          onLeaveCard={vi.fn()}
          onMoveCard={vi.fn()}
          onUpdateCard={vi.fn()}
          projectId="proj-1"
          displayOptions={{ groupBy: 'none' }}
        />,
      );

      // Zero hidden popover triggers anywhere in TableView
      const tableTriggers = Array.from(
        tableContainer.querySelectorAll('[data-slot="popover-trigger"]'),
      );
      expect(tableTriggers.length).toBeGreaterThan(0);
      for (const trigger of tableTriggers) {
        expect(trigger.classList.contains('hidden')).toBe(false);
      }

      // Clicking the visible label cell opens the Command label search popover
      const labelTrigger = screen
        .getByText('GPU Cluster & HPC')
        .closest('[data-slot="popover-trigger"]');
      expect(labelTrigger).toBeTruthy();
      expect(labelTrigger?.classList.contains('hidden')).toBe(false);
      fireEvent.click(labelTrigger!);
      expect(screen.getByPlaceholderText('Search labels...')).toBeInTheDocument();

      cleanup();

      const { container: listContainer } = renderWithProviders(
        <ListView
          items={items}
          columns={mockColumns}
          itemsByColumnId={itemsByColumnId}
          onAddCard={vi.fn()}
          onEditCard={vi.fn()}
          onDeleteCard={vi.fn()}
          onDuplicateCard={vi.fn()}
          onJoinCard={vi.fn()}
          onLeaveCard={vi.fn()}
          onMoveCard={vi.fn()}
          onUpdateCard={vi.fn()}
          projectId="proj-1"
        />,
      );
      for (const trigger of Array.from(
        listContainer.querySelectorAll('[data-slot="popover-trigger"]'),
      )) {
        expect(trigger.classList.contains('hidden')).toBe(false);
      }

      cleanup();

      const { container: boardContainer } = renderWithProviders(
        <BoardView
          columns={mockColumns}
          itemsByColumnId={itemsByColumnId}
          onAddCard={vi.fn()}
          onEditCard={vi.fn()}
          onDeleteCard={vi.fn()}
          onDuplicateCard={vi.fn()}
          onJoinCard={vi.fn()}
          onLeaveCard={vi.fn()}
          onMoveCard={vi.fn()}
          onUpdateCard={vi.fn()}
          projectId="proj-1"
        />,
      );
      const boardLabelTrigger = screen
        .getByText('GPU Cluster & HPC')
        .closest('[data-slot="popover-trigger"]');
      expect(boardLabelTrigger).toBeTruthy();
      expect(boardLabelTrigger?.classList.contains('hidden')).toBe(false);
      for (const trigger of Array.from(
        boardContainer.querySelectorAll('[data-slot="popover-trigger"]'),
      )) {
        expect(trigger.classList.contains('hidden')).toBe(false);
      }
    });
  });
});
