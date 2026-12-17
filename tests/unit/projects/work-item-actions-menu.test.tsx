import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fromPartial } from '@total-typescript/shoehorn';
import type { Column, Item } from '@/features/projects/project-id/work-items/types/item.types';
import { BoardView } from '@/features/projects/project-id/work-items/components/views/BoardView';
import { DetailModalHeader } from '@/features/projects/project-id/work-items/components/modals/DetailModalHeader';
import NavigationBar, { TABS } from '@/features/projects/your-work/components/layout/NavigationBar';
import { GeneralBanner } from '@/features/projects/project-id/settings/components/general/Banner';
import { GeneralDetails } from '@/features/projects/project-id/settings/components/general/Details';
import type { ResearchDomainOption } from '@/features/projects/shell/types/research.types';
import { GeneralDanger } from '@/features/projects/project-id/settings/components/general/Danger';
import {
  ArchivedPageRow,
  ArchivedWorkItemRow,
} from '@/features/projects/project-id/archives/components/ArchiveRowItem';
import { TooltipProvider } from '@/shared/components/ui/tooltip';

vi.mock('next/navigation', () => ({
  usePathname: () => '/your-work',
  useParams: () => ({ projectId: 'proj-1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

function openRadixMenu(trigger: HTMLElement) {
  fireEvent.keyDown(trigger, { key: 'Enter' });
}

describe('Work Item Actions Menu & Your Work Academic Scope', () => {
  it('renders only the 4 real concise actions (Copy link, Duplicate, Archive, Delete) and retires invented items', () => {
    const onCopyLink = vi.fn();
    const onDuplicate = vi.fn();
    const onArchiveItem = vi.fn();
    const onRestoreItem = vi.fn();
    const onDelete = vi.fn();

    render(
      <DetailModalHeader
        columns={[fromPartial<Column>({ id: 'todo', name: 'To Do', color: '#3b82f6' })]}
        columnId="todo"
        onColumnChange={vi.fn()}
        isArchived={false}
        isAutosaving={false}
        copiedLink={false}
        onCopyLink={onCopyLink}
        isReadOnly={false}
        onDuplicate={onDuplicate}
        canArchive
        onArchiveItem={onArchiveItem}
        onRestoreItem={onRestoreItem}
        onDelete={onDelete}
        onClose={vi.fn()}
      />,
    );

    openRadixMenu(screen.getByRole('button', { name: 'More actions' }));

    expect(screen.getByRole('menuitem', { name: 'Copy link' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Duplicate' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Archive' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeInTheDocument();

    expect(screen.queryByText(/git branch/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/subscribe/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/join/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/archive work item/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/delete work item/i)).not.toBeInTheDocument();
  });

  it('switches Archive to Restore when the work item is archived', () => {
    const onRestoreItem = vi.fn();

    render(
      <DetailModalHeader
        columns={[fromPartial<Column>({ id: 'todo', name: 'To Do', color: '#3b82f6' })]}
        columnId="todo"
        onColumnChange={vi.fn()}
        isArchived
        isAutosaving={false}
        copiedLink
        onCopyLink={vi.fn()}
        isReadOnly={false}
        onDuplicate={vi.fn()}
        canArchive
        onArchiveItem={vi.fn()}
        onRestoreItem={onRestoreItem}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    openRadixMenu(screen.getByRole('button', { name: 'More actions' }));

    expect(screen.getByRole('menuitem', { name: 'Copied link' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Restore' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Archive' })).not.toBeInTheDocument();
  });

  it('exposes only Summary, Assigned, Created, and Activity tabs in Your Work', () => {
    expect(TABS.map((t) => t.key)).toEqual(['summary', 'assigned', 'created', 'activity']);

    render(<NavigationBar counts={{ assigned: 4, created: 2 }} />);
    expect(screen.getByText('Summary')).toBeInTheDocument();
    expect(screen.getByText('Assigned')).toBeInTheDocument();
    expect(screen.getByText('Created')).toBeInTheDocument();
    expect(screen.getByText('Activity')).toBeInTheDocument();
    expect(screen.queryByText(/subscribed/i)).not.toBeInTheDocument();
  });

  it('isolates vertical column scrollbars per column without affecting sibling columns or horizontal board scroll', () => {
    vi.useFakeTimers();
    try {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const columns: Column[] = [
        fromPartial<Column>({ id: 'backlog', name: 'Backlog', color: '#6b7280' }),
        fromPartial<Column>({ id: 'todo', name: 'Todo', color: '#94a3b8' }),
        fromPartial<Column>({ id: 'in_progress', name: 'In Progress', color: '#d97706' }),
      ];
      const itemsByColumnId = new Map<string, Item[]>([
        ['backlog', [fromPartial<Item>({ id: 'i-1', title: 'Backlog task', columnId: 'backlog' })]],
        ['todo', [fromPartial<Item>({ id: 'i-2', title: 'Todo task', columnId: 'todo' })]],
        ['in_progress', [fromPartial<Item>({ id: 'i-3', title: 'In Progress task', columnId: 'in_progress' })]],
      ]);

      const { container } = render(
        <QueryClientProvider client={queryClient}>
          <BoardView
            columns={columns}
            itemsByColumnId={itemsByColumnId}
            onAddItem={vi.fn()}
            onEditItem={vi.fn()}
            onDeleteItem={vi.fn()}
            onDuplicateItem={vi.fn()}
            onMoveItem={vi.fn()}
          />
        </QueryClientProvider>,
      );

      const boardScroller = container.querySelector('.kanban-board-scroll') as HTMLElement;
      const columnScrollers = Array.from(
        container.querySelectorAll('.kanban-column .kanban-column-scroll'),
      ) as HTMLElement[];

      expect(boardScroller).toBeTruthy();
      expect(columnScrollers).toHaveLength(3);

      const [backlogScroller, todoScroller, inProgressScroller] = columnScrollers;

      // Scrolling In Progress marks ONLY In Progress as scrolling; Backlog, Todo, and Board stay unaffected
      fireEvent.scroll(inProgressScroller);
      expect(inProgressScroller.dataset.scrolling).toBe('true');
      expect(backlogScroller.dataset.scrolling).toBeUndefined();
      expect(todoScroller.dataset.scrolling).toBeUndefined();
      expect(boardScroller.dataset.scrolling).toBeUndefined();

      // Auto-clears after idle timeout
      act(() => {
        vi.advanceTimersByTime(750);
      });
      expect(inProgressScroller.dataset.scrolling).toBeUndefined();

      // Scrolling the horizontal board marks ONLY the board scroller, leaving all columns unaffected
      fireEvent.scroll(boardScroller);
      expect(boardScroller.dataset.scrolling).toBe('true');
      expect(backlogScroller.dataset.scrolling).toBeUndefined();
      expect(todoScroller.dataset.scrolling).toBeUndefined();
      expect(inProgressScroller.dataset.scrolling).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('organizes General settings in a frameless single-column flow with concise titles and bottom Archive/Delete card', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onDiscard = vi.fn();
    const onSubmit = vi.fn();

    render(
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <div>
            <GeneralBanner
              name="Neural Operator PDE Solver"
              identifier="NOPDE"
              avatar={null}
              cover={null}
              isUploading={false}
              onSelectAvatar={vi.fn()}
              onSelectCover={vi.fn()}
              onUploadCustomCover={vi.fn()}
            />
            <GeneralDetails
              projectId="proj-1"
              name="Neural Operator PDE Solver"
              identifier="NOPDE"
              description="Spectral neural operators for turbulent flows."
              institution="TDTU — AI Lab"
              researchDomains={[]}
              researchSubfields={[]}
              researchDomainOptions={[] satisfies ResearchDomainOption[]}
              isResearchDomainsLoading={false}
              createdAt="2026-10-01T00:00:00.000Z"
              lead={{ name: 'Dr. Minh' }}
              status="active"
              priority="high"
              startDate="2026-10-01"
              targetDate="2027-06-30"
              isSaving={false}
              hasChanges
              onNameChange={vi.fn()}
              onIdentifierChange={vi.fn()}
              onDescriptionChange={vi.fn()}
              onInstitutionChange={vi.fn()}
              onResearchDomainsChange={vi.fn()}
              onResearchSubfieldsChange={vi.fn()}
              onStatusChange={vi.fn()}
              onPriorityChange={vi.fn()}
              onStartDateChange={vi.fn()}
              onTargetDateChange={vi.fn()}
              onDiscard={onDiscard}
              onSubmit={onSubmit}
            />
            <GeneralDanger
              projectName="Neural Operator PDE Solver"
              onDeleteProject={vi.fn()}
            />
          </div>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByLabelText('Name')).toHaveValue('Neural Operator PDE Solver');
    expect(screen.getByLabelText('Description')).toHaveValue(
      'Spectral neural operators for turbulent flows.',
    );
    expect(screen.getByLabelText('Identifier')).toHaveValue('NOPDE');
    expect(screen.getByLabelText('Institution')).toHaveValue('TDTU — AI Lab');
    expect(screen.getByRole('button', { name: 'Research domains' })).toHaveTextContent(
      'Select research domains',
    );

    expect(screen.getByText('Start date')).toBeInTheDocument();
    expect(screen.getByText('Target date')).toBeInTheDocument();
    expect(screen.getByText('Dr. Minh')).toBeInTheDocument();
    expect(screen.getByText(/Created on/i)).toBeInTheDocument();

    const h4Headings = screen.getAllByRole('heading', { level: 4 }).map((el) => el.textContent);
    expect(h4Headings).toEqual(['Delete']);

    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onDiscard).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('opens the real work item modal callback for archived work items and links directly to archived pages', () => {
    const onOpenItem = vi.fn();
    const onPrefetchItem = vi.fn();
    const archivedItem = {
      id: 'wi-42',
      identifier: 'TEP0-42',
      title: 'Stabilize BibTeX Metadata Deduplication (#42)',
      priority: 'low',
      stateId: 'state-done',
      stateGroup: 'completed',
      completed: true,
      archivedAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
      projectId: 'proj-1',
      assignee: {
        id: 'u-1',
        name: 'Farah Patel',
        email: 'farah@example.com',
        avatar: null,
      },
    };

    render(
      <div>
        <ArchivedWorkItemRow
          item={archivedItem}
          isSelected={false}
          isMutating={false}
          style={{}}
          onToggleSelect={vi.fn()}
          onOpenItem={onOpenItem}
          onPrefetchItem={onPrefetchItem}
          onRestore={vi.fn()}
          onRequestDelete={vi.fn()}
        />
        <ArchivedPageRow
          projectId="proj-1"
          page={{
            id: 'pg-9',
            title: 'Ablation Appendix',
            description: '',
            status: 'archived',
            path: '/appendix/ablation',
            projectId: 'proj-1',
            version: 1,
            rev: 1,
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-02T00:00:00.000Z',
          }}
          isSelected={false}
          isMutating={false}
          style={{}}
          onToggleSelect={vi.fn()}
          onRestore={vi.fn()}
          onRequestDelete={vi.fn()}
        />
      </div>,
    );

    const wiBtn = screen.getByRole('button', {
      name: /TEP0-42\s*Stabilize BibTeX Metadata Deduplication/i,
    });
    fireEvent.mouseEnter(wiBtn);
    expect(onPrefetchItem).toHaveBeenCalledWith('wi-42');

    fireEvent.click(wiBtn);
    expect(onOpenItem).toHaveBeenCalledWith(archivedItem);

    const pageLink = screen.getByRole('link', { name: /Ablation Appendix/i });
    expect(pageLink).toHaveAttribute('href', '/projects/proj-1/writing/pg-9');
  });
});
