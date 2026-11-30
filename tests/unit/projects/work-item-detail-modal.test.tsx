import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProjectsLayout from '@/features/projects/shell/components/ProjectLayout';
import { DetailModal } from '@/features/projects/project-id/work-items/components/modals/DetailModal';
import { Relations } from '@/features/projects/project-id/work-items/components/modals/Relations';
import { Attachments } from '@/features/projects/project-id/work-items/components/modals/Attachments';
import { buildActivityEntries } from '@/features/projects/project-id/work-items/utils/modal';
import { STORAGE_KEYS } from '@/config/storage-keys';
import { fromPartial } from '@total-typescript/shoehorn';
import type { AttachPageItem, Column, Item } from '@/features/projects/project-id/work-items/types/item.types';

vi.mock('@/features/projects/shell/components/Sidebar', () => ({
  default: ({ onToggle }: { onToggle?: () => void }) => (
    <div data-testid="mock-projects-sidebar">
      <button type="button" onClick={onToggle}>
        Collapse sidebar
      </button>
    </div>
  ),
}));

vi.mock('@/features/shell/hooks/use-web-bff', () => ({
  useWebProjectBootstrap: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ projectId: 'proj-1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/projects/proj-1/work-items',
}));

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    user: { id: 'user-1', name: 'Tan Thanh', email: 'thanh@example.com' },
  }),
}));

vi.mock('@/features/pages/hooks/use-page', () => ({
  usePages: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/features/library/sdk/queries/catalog.queries', () => ({
  useViewItems: () => ({ data: { items: [] }, isLoading: false }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

const mockColumns: Column[] = [
  { id: 'col-todo', name: 'To Do', title: 'To Do', group: 'unstarted', color: '#64748B', sequence: 10 },
  { id: 'col-done', name: 'Done', title: 'Done', group: 'completed', color: '#16A34A', sequence: 20 },
];

const parentWorkItem: Item = {
  id: 'item-parent',
  identifier: 'FLUX-1',
  title: 'Parent Research Milestone',
  columnId: 'col-todo',
};

const childSubItem: Item = {
  id: 'item-sub-1',
  identifier: 'FLUX-3',
  title: 'Run ablation study on 8B model',
  columnId: 'col-todo',
};

const baseWorkItem: Item = {
  id: 'item-main',
  identifier: 'FLUX-2',
  title: 'Investigate AdamW weight decay scaling',
  description: 'Initial experiment hypothesis and notes.',
  columnId: 'col-todo',
  priority: 'medium',
  parentId: 'item-parent',
  createdAt: '2026-11-20T08:00:00.000Z',
  updatedAt: '2026-11-25T10:30:00.000Z',
  childWorkItems: [
    {
      id: 'item-sub-1',
      identifier: 'FLUX-3',
      title: 'Run ablation study on 8B model',
      completed: false,
      columnId: 'col-todo',
    },
  ],
};

describe('Work Item DetailModal Architecture & Functional Contracts', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('renders a two-pane workspace + inspector layout with progressive disclosure and clean controls', () => {
    renderWithQuery(
      <DetailModal
        open={true}
        onOpenChange={vi.fn()}
        item={baseWorkItem}
        columns={mockColumns}
        availableItems={[parentWorkItem, baseWorkItem, childSubItem]}
        onSave={vi.fn()}
      />,
    );

    const titleEl = screen.getByLabelText('Work item title');
    const descEl = screen.getByLabelText('Work item description');
    const addRelPill = screen.getByRole('button', { name: /Add relation/i });
    const attachPill = screen.getByRole('button', { name: /^Attach$/i });
    const subItemsEl = screen.getByText('Sub-items');
    const activityEl = screen.getByText('Activity');
    const propsEl = screen.getByText('Properties');
    const startDateLabel = screen.getByText('Start date');
    const dueDateLabel = screen.getByText('Due date');
    const auditEl = screen.getByText(/Created by/i);

    const orderedNodes = [
      titleEl,
      descEl,
      addRelPill,
      attachPill,
      subItemsEl,
      activityEl,
      propsEl,
      startDateLabel,
      dueDateLabel,
      auditEl,
    ];

    for (let i = 0; i < orderedNodes.length - 1; i += 1) {
      const relation = orderedNodes[i].compareDocumentPosition(orderedNodes[i + 1]);
      expect(relation & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }

    // Empty Relations & Attachments cards stay hidden until populated
    expect(screen.queryByText('Relations')).toBeNull();
    expect(screen.queryByText('Attachments')).toBeNull();

    // Omitted irrelevant/duplicate controls
    expect(screen.queryByText(/Time spent/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Show details/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /History/i })).toBeNull();

    // Comment composer is visible on All/Comments, hidden on Updates
    expect(screen.getByPlaceholderText('Leave a comment...')).toBeTruthy();
    const updatesTab = screen.getByRole('tab', { name: /Updates/i });
    fireEvent.mouseDown(updatesTab);
    fireEvent.click(updatesTab);
    expect(screen.queryByPlaceholderText('Leave a comment...')).toBeNull();
  });

  it('flushes unsaved title/description edits immediately when closing before debounce completes', () => {
    vi.useFakeTimers();
    const onSave = vi.fn();
    const onOpenChange = vi.fn();

    renderWithQuery(
      <DetailModal
        open={true}
        onOpenChange={onOpenChange}
        item={baseWorkItem}
        columns={mockColumns}
        availableItems={[parentWorkItem, baseWorkItem]}
        onSave={onSave}
      />,
    );

    const descInput = screen.getByLabelText('Work item description');
    fireEvent.change(descInput, { target: { value: 'Updated protocol before fast close' } });

    // Close immediately without waiting 400ms
    fireEvent.click(screen.getByLabelText('Close details'));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Investigate AdamW weight decay scaling',
        description: 'Updated protocol before fast close',
        parentId: 'item-parent',
      }),
      'item-main',
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('sends parentId: null (not undefined) when removing a parent item and supports breadcrumb/sub-item navigation', () => {
    const onSave = vi.fn();
    const onSelectItem = vi.fn();

    renderWithQuery(
      <DetailModal
        open={true}
        onOpenChange={vi.fn()}
        item={baseWorkItem}
        columns={mockColumns}
        availableItems={[parentWorkItem, baseWorkItem, childSubItem]}
        onSave={onSave}
        onSelectItem={onSelectItem}
      />,
    );

    // Clicking parent breadcrumb in header navigates to parent
    fireEvent.click(screen.getByTitle('Open parent: Parent Research Milestone'));
    expect(onSelectItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'item-parent' }));

    // Clicking sub-item title navigates to sub-item
    fireEvent.click(screen.getByRole('button', { name: 'Run ablation study on 8B model' }));
    expect(onSelectItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'item-sub-1' }));

    // Removing parent sends explicit null so JSON payload disconnects parent on backend
    const parentTrigger = screen
      .getAllByRole('button')
      .find((btn) => btn.textContent?.includes('FLUX-1') && btn.getAttribute('title') !== 'Open parent: Parent Research Milestone');
    expect(parentTrigger).toBeDefined();
    if (parentTrigger) {
      fireEvent.click(parentTrigger);
    }

    const removeParentOption = screen.getByText('Remove parent');
    fireEvent.click(removeParentOption);

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ parentId: null }),
      'item-main',
    );
  });

  it('supports relation type selection, cycle detection, and clickable target navigation in Relations', () => {
    const onAddRelation = vi.fn();
    const onSelectItem = vi.fn();

    const itemA: Item = {
      id: 'item-a',
      identifier: 'FLUX-10',
      title: 'Prepare dataset',
      columnId: 'col-todo',
    };
    const itemB: Item = {
      id: 'item-b',
      identifier: 'FLUX-11',
      title: 'Train baseline',
      columnId: 'col-todo',
      relations: [{ id: 'rel-existing', type: 'blocks', targetId: 'item-a' }],
    };

    render(
      <Relations
        currentItemId="item-a"
        relations={[
          {
            id: 'rel-1',
            type: 'blocked_by',
            targetId: 'item-b',
            targetTitle: 'Train baseline',
            targetIdentifier: 'FLUX-11',
          },
        ]}
        availableItems={[itemA, itemB]}
        onAddRelation={onAddRelation}
        onRemoveRelation={vi.fn()}
        onSelectItem={onSelectItem}
      />,
    );

    // Blocked banner + clickable relation row
    expect(
      screen.getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Blocked by 1 open work item'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Train baseline/i }));
    expect(onSelectItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'item-b' }));

    // Test against an item that transitively blocks itemA to verify cycle prevention
    cleanup();
    const itemC: Item = {
      id: 'item-c',
      identifier: 'FLUX-12',
      title: 'Upstream dependency',
      columnId: 'col-todo',
      relations: [{ id: 'rel-c-a', type: 'blocks', targetId: 'item-a' }],
    };

    render(
      <Relations
        currentItemId="item-a"
        relations={[]}
        availableItems={[itemA, itemC]}
        onAddRelation={onAddRelation}
        onRemoveRelation={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Add relation/i }));
    const cycleDialog = screen.getByRole('dialog');
    const filterBtn = within(cycleDialog).getByRole('button', { name: 'Filter work items' });
    fireEvent.keyDown(filterBtn, { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Blocks' }));
    fireEvent.click(within(cycleDialog).getByText('Upstream dependency'));
    fireEvent.click(within(cycleDialog).getByRole('button', { name: /^Add\b/i }));

    expect(onAddRelation).not.toHaveBeenCalled();
    expect(within(cycleDialog).getByText(/circular dependency/i)).toBeTruthy();
  });

  it('renders a single unified plus trigger when Attachments is empty and structured resource cards when populated', () => {
    const { rerender } = render(
      <Attachments
        attachments={{ pages: [], papers: [], files: [], links: [] }}
        projectId="proj-1"
      />,
    );

    // Single unified + trigger, no cluttered 4-button strip or empty-state filler
    expect(screen.queryByText(/No Editor Pages attached/i)).toBeNull();
    const addTrigger = screen.getByRole('button', { name: 'Add attachment' });
    expect(addTrigger).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Page$/i })).toBeNull();

    // Opening the dropdown menu exposes all 4 attachment types cleanly
    fireEvent.keyDown(addTrigger, { key: 'Enter' });
    expect(screen.getByText('Editor page')).toBeTruthy();
    expect(screen.getByText('Research paper')).toBeTruthy();
    expect(screen.getByText('Upload file')).toBeTruthy();
    expect(screen.getByText('External link')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    // All attached types visible simultaneously as structured cards
    const pageItem = fromPartial<AttachPageItem & { pageId?: string }>({
      id: 'att-1',
      pageId: 'pg-42',
      title: 'Methodology Draft',
    });

    rerender(
      <Attachments
        projectId="proj-1"
        attachments={{
          pages: [pageItem],
          papers: [{ id: 'pp-1', title: 'Attention Is All You Need', citationKey: 'vaswani2017' }],
          files: [],
          links: [{ title: 'GitHub Repo', url: 'https://github.com/example/repo' }],
        }}
      />,
    );

    const pageLink = screen.getByRole('link', { name: 'Methodology Draft' });
    expect(pageLink.getAttribute('href')).toBe('/projects/proj-1/pages/pg-42');
    expect(screen.getByText('Attention Is All You Need')).toBeTruthy();
    expect(screen.getByText('@vaswani2017')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'GitHub Repo' })).toBeTruthy();
    expect(screen.getByText('github.com')).toBeTruthy();
  });

  it('scopes comment canEdit and canDelete strictly to currentUserId', () => {
    const entries = buildActivityEntries(
      [
        {
          id: 'c-own',
          content: 'My comment',
          authorId: 'user-1',
          author: { id: 'user-1', name: 'Tan Thanh' },
          createdAt: '2026-11-30T08:00:00.000Z',
        },
        {
          id: 'c-other',
          content: 'Peer review note',
          authorId: 'user-2',
          author: { id: 'user-2', name: 'Alex Chen' },
          createdAt: '2026-11-30T08:05:00.000Z',
        },
      ],
      [
        {
          id: 'log-dup',
          user: { name: 'Tân Thành' },
          message: 'Tân Thành updated priority to Medium',
          createdAt: '2026-11-30T08:10:00.000Z',
        },
      ],
      'user-1',
    );

    const own = entries.find((e) => e.id === 'c-own');
    const other = entries.find((e) => e.id === 'c-other');
    const logEntry = entries.find((e) => e.id === 'log-dup');

    expect(own?.permissions?.canEdit).toBe(true);
    expect(own?.permissions?.canDelete).toBe(true);
    expect(other?.permissions?.canEdit).toBe(false);
    expect(other?.permissions?.canDelete).toBe(false);
    expect(logEntry?.author).toBe('Tân Thành');
    expect(logEntry?.content).toBe('updated priority to Medium');
  });

  it('portals mobile sidebar and backdrop in the same stacking context and auto-collapses when resizing below 1024px', () => {
    const originalMatchMedia = window.matchMedia;
    const originalInnerWidth = window.innerWidth;
    let isTabletViewport = false;
    const listeners = new Set<(event: MediaQueryListEvent) => void>();

    window.matchMedia = vi.fn().mockImplementation((query: string) =>
      fromPartial<MediaQueryList>({
        matches: isTabletViewport,
        media: query,
        addEventListener: (_type: string, cb: EventListenerOrEventListenerObject) => {
          if (typeof cb === 'function') {
            listeners.add(cb);
          }
        },
        removeEventListener: (_type: string, cb: EventListenerOrEventListenerObject) => {
          if (typeof cb === 'function') {
            listeners.delete(cb);
          }
        },
      }),
    );

    try {
      // Saved desktop preference = true; start on desktop (1280px)
      localStorage.setItem(STORAGE_KEYS.PROJECT_SIDEBAR_VISIBLE, 'true');
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });

      render(
        <ProjectsLayout>
          <div>Workspace Body</div>
        </ProjectsLayout>,
      );

      expect(screen.getByRole('complementary', { name: 'Project navigation' })).toBeTruthy();

      // Resize down below 1024px -> listener must fire even when localStorage had 'true'
      act(() => {
        isTabletViewport = true;
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 768 });
        for (const listener of listeners) {
          listener(fromPartial<MediaQueryListEvent>({ matches: true }));
        }
      });

      expect(screen.queryByRole('button', { name: 'Close project sidebar' })).toBeNull();
      const openBtn = screen.getByRole('button', { name: 'Open project sidebar' });
      fireEvent.click(openBtn);

      const closeBackdrop = screen.getByRole('button', { name: 'Close project sidebar' });
      const drawerAside = screen.getByRole('complementary', { name: 'Project navigation' });
      // Both backdrop (z-40) and drawer (z-50) share the exact same portaled wrapper under document.body
      expect(closeBackdrop.parentElement).toBe(drawerAside.parentElement);
      expect(closeBackdrop.parentElement?.parentElement).toBe(document.body);
    } finally {
      window.matchMedia = originalMatchMedia;
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
      localStorage.removeItem(STORAGE_KEYS.PROJECT_SIDEBAR_VISIBLE);
    }
  });

  it('uses a unified scroll body on viewports below lg in DetailModal', () => {
    renderWithQuery(
      <DetailModal
        open={true}
        onOpenChange={vi.fn()}
        card={baseWorkItem}
        columns={mockColumns}
        availableItems={[parentWorkItem, baseWorkItem, childSubItem]}
        onSave={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    const inspector = within(dialog).getByRole('complementary');
    expect(inspector.parentElement?.className).toContain('overflow-y-auto');
    expect(inspector.parentElement?.className).toContain('lg:overflow-hidden');
  });
});
