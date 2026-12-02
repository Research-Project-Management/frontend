import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DetailModalHeader } from '@/features/projects/project-id/work-items/components/modals/DetailModalHeader';
import NavigationBar, { TABS } from '@/features/projects/your-work/components/layout/NavigationBar';

vi.mock('next/navigation', () => ({
  usePathname: () => '/your-work',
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
        columns={[{ id: 'todo', name: 'To Do', color: '#3b82f6' }]}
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
        columns={[{ id: 'todo', name: 'To Do', color: '#3b82f6' }]}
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
});
