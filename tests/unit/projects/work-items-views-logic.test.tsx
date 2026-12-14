import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fromPartial } from '@total-typescript/shoehorn';
import {
  ItemHelpers,
  compareItems,
  getItemBucketKeys,
  buildGroupMoveUpdates,
  getInitialDisplayOptions,
} from '@/features/projects/project-id/work-items/utils/item';
import { TableView } from '@/features/projects/project-id/work-items/components/views/TableView';
import { CalendarView } from '@/features/projects/project-id/work-items/components/views/CalendarView';
import { TimelineView } from '@/features/projects/project-id/work-items/components/views/TimelineView';
import {
  DEFAULT_DISPLAY_OPTIONS,
  type Column,
  type Item,
  type ItemCardLabel,
  type Label,
  type ProjectMember,
} from '@/features/projects/project-id/work-items/types/item.types';

vi.mock('next/navigation', () => ({
  useParams: () => ({ projectId: 'proj-1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/projects/proj-1/work-items',
}));

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

const mockColumns: Column[] = [
  { id: 'col-backlog', name: 'Backlog', title: 'Backlog', group: 'backlog', color: '#64748B', sequence: 10, isDefault: true },
  { id: 'col-progress', name: 'In Progress', title: 'In Progress', group: 'started', color: '#2563EB', sequence: 20, isDefault: false },
  { id: 'col-done', name: 'Done', title: 'Done', group: 'completed', color: '#16A34A', sequence: 30, isDefault: false },
  { id: 'col-cancelled', name: 'Cancelled', title: 'Cancelled', group: 'cancelled', color: '#94A3B8', sequence: 40, isDefault: false },
];

const mockLabels: Label[] = [
  { id: 'lbl-dl', name: 'Deep Learning', color: '#3B82F6' },
  { id: 'lbl-opt', name: 'Optimization', color: '#06B6D4' },
  { id: 'lbl-unused', name: 'Benchmark', color: '#8B5CF6' },
];

const mockLabelMap = new Map<string, ItemCardLabel>(
  mockLabels.map((l) => [l.id, { id: l.id, name: l.name, color: l.color }]),
);

const mockMembers: ProjectMember[] = [
  { id: 'm-1', userId: 'u-1', name: 'Alice Nguyen' },
  { id: 'm-2', userId: 'u-2', name: 'Bob Tran' },
];

describe('Work Items 5-View Logic & Shared Invariants', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
  });

  describe('1. Display Defaults & Shared Helpers', () => {
    it('sets showChildWorkItems defaults per view (false for board/calendar, true for list/table/timeline)', () => {
      expect(getInitialDisplayOptions('proj-1', 'board').showChildWorkItems).toBe(false);
      expect(getInitialDisplayOptions('proj-1', 'calendar').showChildWorkItems).toBe(false);
      expect(getInitialDisplayOptions('proj-1', 'list').showChildWorkItems).toBe(true);
      expect(getInitialDisplayOptions('proj-1', 'table').showChildWorkItems).toBe(true);
      expect(getInitialDisplayOptions('proj-1', 'timeline').showChildWorkItems).toBe(true);
    });

    it('resolves string label UUIDs via labelMap without flashing raw IDs', () => {
      const item = fromPartial<Item>({
        id: 'it-1',
        title: 'Quantized AdamW',
        columnId: 'col-progress',
        labels: ['lbl-dl', 'lbl-opt'],
      });
      const resolved = ItemHelpers.resolveLabels(item, mockLabelMap);
      expect(resolved).toEqual([
        { id: 'lbl-dl', name: 'Deep Learning', color: '#3B82F6' },
        { id: 'lbl-opt', name: 'Optimization', color: '#06B6D4' },
      ]);
    });

    it('marks past-due items overdue only when state group is not completed or cancelled', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-20T12:00:00.000Z'));

      const activePastDue = fromPartial<Item>({
        id: 'it-active',
        title: 'Active overdue',
        columnId: 'col-progress',
        dueDate: '2026-10-10',
      });
      const donePastDue = fromPartial<Item>({
        id: 'it-done',
        title: 'Completed item',
        columnId: 'col-done',
        completed: false,
        dueDate: '2026-10-10',
      });
      const cancelledPastDue = fromPartial<Item>({
        id: 'it-cancel',
        title: 'Cancelled item',
        columnId: 'col-cancelled',
        completed: false,
        dueDate: '2026-10-10',
      });

      expect(ItemHelpers.isItemOverdue(activePastDue, mockColumns)).toBe(true);
      expect(ItemHelpers.isItemOverdue(donePastDue, mockColumns)).toBe(false);
      expect(ItemHelpers.isItemOverdue(cancelledPastDue, mockColumns)).toBe(false);
    });
  });

  describe('2. Multi-Label / Multi-Assignee Bucketing & Non-Destructive Group Moves', () => {
    it('places multi-label and multi-assignee items into every matching group bucket', () => {
      const item = fromPartial<Item>({
        id: 'it-multi',
        title: 'Multi-bucket task',
        columnId: 'col-backlog',
        assigneeIds: ['u-1', 'u-2'],
        labels: ['lbl-dl', 'lbl-opt'],
      });

      expect(getItemBucketKeys(item, 'assignee', mockLabelMap)).toEqual(['u-1', 'u-2']);
      expect(getItemBucketKeys(item, 'labels', mockLabelMap)).toEqual(['lbl-dl', 'lbl-opt']);
    });

    it('swaps only sourceBucketId -> targetBucketId on move while preserving co-labels and co-assignees', () => {
      const item = fromPartial<Item>({
        id: 'it-swap',
        title: 'Swap group task',
        columnId: 'col-backlog',
        assigneeIds: ['u-1', 'u-2'],
        labels: ['lbl-dl', 'lbl-opt'],
      });

      const labelMove = buildGroupMoveUpdates('labels', 'lbl-unused', undefined, item, 'lbl-dl');
      expect(labelMove).toEqual({ labels: ['lbl-opt', 'lbl-unused'] });

      const assigneeMove = buildGroupMoveUpdates('assignee', 'u-3', undefined, item, 'u-1');
      expect(assigneeMove).toEqual({
        assigneeIds: ['u-2', 'u-3'],
        assigneeId: 'u-2',
      });
    });
  });

  describe('3. Unified Sorting (state sequence & identifier numeric parsing)', () => {
    it('sorts by state column sequence and parses numeric suffixes from identifier strings', () => {
      const items: Item[] = [
        fromPartial<Item>({ id: 'a', identifier: 'FLUX-12', title: 'Task 12', columnId: 'col-done' }),
        fromPartial<Item>({ id: 'b', identifier: 'FLUX-2', title: 'Task 2', columnId: 'col-backlog' }),
        fromPartial<Item>({ id: 'c', identifier: 'FLUX-9', title: 'Task 9', columnId: 'col-progress' }),
      ];

      const byIdentifierAsc = [...items].sort((x, y) => compareItems(x, y, 'identifier', 'asc', mockColumns));
      expect(byIdentifierAsc.map((i) => i.identifier)).toEqual(['FLUX-2', 'FLUX-9', 'FLUX-12']);

      const byStateAsc = [...items].sort((x, y) => compareItems(x, y, 'state', 'asc', mockColumns));
      expect(byStateAsc.map((i) => i.columnId)).toEqual(['col-backlog', 'col-progress', 'col-done']);

      const byStateDesc = [...items].sort((x, y) => compareItems(x, y, 'state', 'desc', mockColumns));
      expect(byStateDesc.map((i) => i.columnId)).toEqual(['col-done', 'col-progress', 'col-backlog']);
    });
  });

  describe('4. TableView Sorting Sync, Links Column & Label Grouping', () => {
    it('syncs sort with displayOptions, renders link count, and groups multi-label items cleanly', () => {
      const onUpdateSort = vi.fn();
      const items: Item[] = [
        fromPartial<Item>({
          id: 't-1',
          identifier: 'FLUX-1',
          title: 'Low Priority Item',
          columnId: 'col-backlog',
          priority: 'low',
          labels: ['lbl-dl', 'lbl-opt'],
          attachments: {
            links: [
              { title: 'ArXiv Paper', url: 'https://arxiv.org/abs/2401.00001' },
              { title: 'Benchmark Repo', url: 'https://github.com/example/bench' },
            ],
          },
        }),
        fromPartial<Item>({
          id: 't-2',
          identifier: 'FLUX-2',
          title: 'Urgent Priority Item',
          columnId: 'col-progress',
          priority: 'urgent',
          labels: ['lbl-opt'],
        }),
      ];

      renderWithQuery(
        <TableView
          items={items}
          columns={mockColumns}
          projectStates={mockColumns}
          members={mockMembers}
          labels={mockLabels}
          labelMap={mockLabelMap}
          projectId="proj-1"
          onAddItem={vi.fn()}
          onEditItem={vi.fn()}
          onDeleteItem={vi.fn()}
          onDuplicateItem={vi.fn()}
          onMoveItem={vi.fn()}
          onUpdateSort={onUpdateSort}
          displayOptions={{
            ...DEFAULT_DISPLAY_OPTIONS,
            groupBy: 'labels',
            showEmptyGroups: true,
            orderBy: 'priority',
            orderDirection: 'desc',
            properties: {
              ...DEFAULT_DISPLAY_OPTIONS.properties,
              state: true,
              priority: true,
              assignee: false,
              dueDate: false,
              startDate: false,
              labels: true,
              id: true,
              childWorkItemCount: false,
              attachmentCount: false,
              link: true,
              createdOn: false,
              createdBy: false,
              updatedOn: false,
            },
          }}
        />,
      );

      // Empty project label group 'Benchmark' renders when showEmptyGroups is true
      expect(screen.getByText('Benchmark')).toBeInTheDocument();
      // Multi-label item t-1 appears in both Deep Learning and Optimization groups
      expect(screen.getAllByText('Low Priority Item')).toHaveLength(2);
      // Links column displays actual linksCount (2) instead of hardcoded '-'
      expect(screen.getAllByText('2').length).toBeGreaterThanOrEqual(2);

      // Clicking State column header propagates sort back to DisplayOptions
      fireEvent.click(screen.getByRole('columnheader', { name: 'Sort by State' }));
      expect(onUpdateSort).toHaveBeenCalledWith('state', 'asc');
    });
  });

  describe('5. TimelineView Scheduled vs Unscheduled Item Filtering', () => {
    it('renders scheduled items on the timeline and omits unscheduled items', () => {
      const items: Item[] = [
        fromPartial<Item>({
          id: 'scheduled-1',
          identifier: 'FLUX-10',
          title: 'Scheduled Milestone',
          columnId: 'col-progress',
          startDate: '2026-10-05',
          dueDate: '2026-10-12',
          labels: ['lbl-dl', 'lbl-opt'],
        }),
        fromPartial<Item>({
          id: 'unscheduled-1',
          identifier: 'FLUX-11',
          title: 'Unscheduled Backlog Task',
          columnId: 'col-backlog',
          labels: ['lbl-dl'],
        }),
      ];

      renderWithQuery(
        <TimelineView
          items={items}
          columns={mockColumns}
          projectStates={mockColumns}
          onAddItem={vi.fn()}
          onEditItem={vi.fn()}
          onDeleteItem={vi.fn()}
          onDuplicateItem={vi.fn()}
          onMoveItem={vi.fn()}
        />,
      );

      expect(screen.getAllByText('Scheduled Milestone').length).toBeGreaterThan(0);
      expect(screen.queryByText('Unscheduled Backlog Task')).not.toBeInTheDocument();
    });
  });

  describe('6. CalendarView State Color & Sub-Item Visibility', () => {
    it('applies column state color to calendar stripes and hides child items when showChildWorkItems is false', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-05T12:00:00.000Z'));

      const items: Item[] = [
        fromPartial<Item>({
          id: 'cal-parent',
          identifier: 'FLUX-1',
          title: 'Parent Calendar Task',
          columnId: 'col-progress',
          startDate: '2026-10-05',
          dueDate: '2026-10-07',
        }),
        fromPartial<Item>({
          id: 'cal-child',
          identifier: 'FLUX-2',
          title: 'Hidden Calendar Subtask',
          parentId: 'cal-parent',
          columnId: 'col-backlog',
          dueDate: '2026-10-05',
        }),
      ];

      const { container } = renderWithQuery(
        <CalendarView
          items={items}
          columns={mockColumns}
          projectId="proj-1"
          displayOptions={{ ...DEFAULT_DISPLAY_OPTIONS, showChildWorkItems: false }}
          onAddItem={vi.fn()}
          onOpenItemDetail={vi.fn()}
        />,
      );

      expect(screen.getAllByText('Parent Calendar Task').length).toBeGreaterThan(0);
      expect(screen.queryByText('Hidden Calendar Subtask')).not.toBeInTheDocument();

      // Verify left color stripe uses col-progress color (#2563EB -> rgb(37, 99, 235)) instead of fallback #6B7280
      const stripes = Array.from(container.querySelectorAll('[style*="background-color"]'));
      expect(
        stripes.some((el) => {
          const bg = (el as HTMLElement).style.backgroundColor.toLowerCase();
          return bg === 'rgb(37, 99, 235)' || bg === '#2563eb';
        }),
      ).toBe(true);
    });
  });
});
