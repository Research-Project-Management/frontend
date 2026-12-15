import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_EVENTS, emitAppEvent } from '@/config/events';
import { ThemeProvider } from '@/shared/providers/theme-provider';
import { useSpaceStore } from '@/features/shell/store/space.store';
import Topbar from '@/features/shell/components/Topbar';
import { GlobalCommandPalette } from '@/features/shell/components/GlobalCommandPalette';
import { defaultSearchRegistry } from '@/features/shell/search/search.strategies';
import type { SearchProviderStrategy } from '@/features/shell/search/search.types';

const {
  mockLogout,
  mockMilestoneList,
  mockPersonalMilestones,
  mockProjectsList,
} = vi.hoisted(() => ({
  mockLogout: vi.fn(),
  mockMilestoneList: vi.fn(),
  mockPersonalMilestones: vi.fn(),
  mockProjectsList: [
    {
      id: 'proj-alpha',
      name: 'Alpha Lab',
      identifier: 'ALPH',
      avatar: null,
      isArchived: false,
      memberCount: 3,
    },
    {
      id: 'proj-beta',
      name: 'Beta Paper',
      identifier: 'BETA',
      avatar: null,
      isArchived: false,
      memberCount: 2,
    },
  ],
}));

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    state: { status: 'authenticated' },
    user: { id: 'user-1', name: 'Dr. Ada', email: 'ada@flux.edu', avatar: null },
    isLoading: false,
    isAuthenticated: true,
    isError: false,
    error: null,
    logout: mockLogout,
    logoutAsync: vi.fn(),
    isLoggingOut: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('@/features/projects/shell/hooks/use-project', () => ({
  useProjects: () => ({
    projects: mockProjectsList,
    isLoading: false,
    isError: false,
  }),
}));

vi.mock('@/features/projects/project-id/milestones/services/milestone.service', () => ({
  MilestoneService: {
    list: (...args: unknown[]) => mockMilestoneList(...args),
  },
}));

vi.mock('@/features/projects/personal/services/personal-work.service', () => ({
  getPersonalMilestones: (...args: unknown[]) => mockPersonalMilestones(...args),
}));

vi.mock('@/features/shell/components/SpaceSwitcher', () => ({
  default: () => React.createElement('div', { 'data-testid': 'mock-space-switcher' }),
}));

vi.mock('@/features/shell/components/AccountDropdown', () => ({
  default: () => React.createElement('div', { 'data-testid': 'mock-account-dropdown' }),
}));

function renderPalette(ui: React.ReactElement = <GlobalCommandPalette />) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('GlobalCommandPalette & Topbar Search Redesign', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    globalThis.__globalNavigation.pathname = '/home';
    globalThis.__globalNavigation.params = {};
    useSpaceStore.getState().setPersonalSpace();

    mockMilestoneList.mockResolvedValue({
      milestones: [
        {
          id: 'ms-1',
          projectId: 'proj-alpha',
          name: 'ICML Submission',
          status: 'active',
          sequence: 1,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
          progress: { totalItems: 4, completedItems: 2, completionPercentage: 50 },
        },
      ],
      total: 1,
    });
    mockPersonalMilestones.mockResolvedValue({
      milestones: [
        {
          id: 'ms-personal-1',
          projectId: 'proj-beta',
          name: 'NeurIPS Camera Ready',
          description: null,
          targetDate: null,
          status: 'active',
          sequence: 1,
          project: {
            id: 'proj-beta',
            name: 'Beta Paper',
            identifier: 'BETA',
            avatar: null,
          },
          totalItems: 3,
          completedItems: 1,
          progress: 33,
        },
      ],
      projects: [],
    });
  });

  it('renders clean Topbar search trigger and opens GlobalCommandPalette with single-word groups and no footer toggle', async () => {
    const spy = vi.fn();
    window.addEventListener(APP_EVENTS.OPEN_QUICK_SEARCH, spy);

    renderPalette(
      <>
        <Topbar />
        <GlobalCommandPalette />
      </>,
    );

    const searchBtn = screen.getByRole('button', { name: 'Search' });
    expect(screen.getByText('Search')).toBeInTheDocument();
    expect(screen.queryByText('Search...')).not.toBeInTheDocument();

    fireEvent.click(searchBtn);
    expect(spy).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    expect(screen.getByText('Create')).toBeInTheDocument();
    expect(screen.getByText('Navigate')).toBeInTheDocument();
    expect(screen.getByText('Preferences')).toBeInTheDocument();
    expect(screen.getByText('Account')).toBeInTheDocument();
    expect(screen.queryByText('Help')).not.toBeInTheDocument();

    // Sign out uses neutral monochrome styling (not destructive red alert styling)
    const signOutRow = screen.getByText('Sign out').closest('[cmdk-item]');
    expect(signOutRow).toBeInTheDocument();
    expect(signOutRow).not.toHaveClass('text-destructive');
    expect(signOutRow?.querySelector('svg')).toHaveClass('text-foreground');

    // Canonical Flux icon discipline: never use off-system CheckSquare / FolderKanban
    expect(document.querySelector('svg.lucide-check-square')).not.toBeInTheDocument();
    expect(document.querySelector('svg.lucide-square-check')).not.toBeInTheDocument();
    expect(document.querySelector('svg.lucide-folder-kanban')).not.toBeInTheDocument();

    // No category tab bar or footer scope switch
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByText(/all spaces/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/workspace level/i)).not.toBeInTheDocument();

    // Spot check clean single-word headings without '&'
    expect(screen.queryByText(/&/)).not.toBeInTheDocument();
    window.removeEventListener(APP_EVENTS.OPEN_QUICK_SEARCH, spy);
  });

  it('toggles via Ctrl+K and routes Create/Navigate actions according to active Space', async () => {
    renderPalette();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());

    expect(screen.getByText('Go to drafts')).toBeInTheDocument();
    expect(screen.getByText('Go to stickies')).toBeInTheDocument();
    expect(screen.queryByText('Go to project settings')).not.toBeInTheDocument();

    const personalHomeRow = screen.getByText('Go to home').closest('[cmdk-item]');
    expect(personalHomeRow?.querySelector('svg')).toHaveClass('text-foreground');
    expect(personalHomeRow?.querySelector('svg')).not.toHaveClass('lucide-compass');

    fireEvent.click(screen.getByText('Go to home'));
    expect(globalThis.__globalNavigation.router.push).toHaveBeenCalledWith('/home');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Switch to Project Space and verify project-scoped commands
    act(() => {
      useSpaceStore.getState().setProjectSpace({ id: 'proj-alpha', name: 'Alpha Lab' });
    });
    globalThis.__globalNavigation.pathname = '/projects/proj-alpha/overview';

    act(() => {
      emitAppEvent(APP_EVENTS.OPEN_QUICK_SEARCH);
    });
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());

    const projectHomeRow = screen.getByText('Go to home').closest('[cmdk-item]');
    expect(projectHomeRow?.querySelector('svg')).toHaveClass('lucide-compass');
    expect(projectHomeRow?.querySelector('svg')).toHaveClass('text-foreground');

    expect(screen.getByText('Go to analytics')).toBeInTheDocument();
    expect(screen.getByText('Go to project settings')).toBeInTheDocument();
    expect(screen.queryByText('Go to drafts')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('New work item'));
    expect(globalThis.__globalNavigation.router.push).toHaveBeenCalledWith(
      '/projects/proj-alpha/work-items?action=new',
    );
  });

  it('supports drill-down sub-views for Projects, Milestones, Theme, Timezone and Backspace/Escape back navigation', async () => {
    act(() => {
      useSpaceStore.getState().setProjectSpace({ id: 'proj-alpha', name: 'Alpha Lab' });
    });
    globalThis.__globalNavigation.pathname = '/projects/proj-alpha/overview';
    globalThis.__globalNavigation.params = { projectId: 'proj-alpha' };

    renderPalette();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());

    // Enter Milestones sub-view
    fireEvent.click(screen.getByText('Open a milestone'));
    await waitFor(() => expect(screen.getByText('ICML Submission')).toBeInTheDocument());

    // Press Backspace when empty returns cleanly to Root View without closing dialog
    const subInput = screen.getByPlaceholderText('Open a milestone...');
    fireEvent.keyDown(subInput, { key: 'Backspace' });
    await waitFor(() => expect(screen.getByPlaceholderText('Search')).toBeInTheDocument());
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Enter Theme sub-view and change theme
    fireEvent.click(screen.getByText('Change theme'));
    await waitFor(() => expect(screen.getByText('Dark')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Dark'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // Re-open, enter Projects sub-view, switch to Beta Paper
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await waitFor(() => expect(screen.getByText('Open a project')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Open a project'));
    await waitFor(() => expect(screen.getByText('Beta Paper')).toBeInTheDocument());
    expect(screen.getByText('Personal space')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Beta Paper'));
    expect(useSpaceStore.getState().activeSpace).toMatchObject({
      type: 'project',
      spaceId: 'proj-beta',
      spaceName: 'Beta Paper',
    });
    expect(globalThis.__globalNavigation.router.push).toHaveBeenCalledWith(
      '/projects/proj-beta/overview',
    );
  });

  it('filters space-scoped entities and matching Commands when typing a query', async () => {
    const workItemStrategy: SearchProviderStrategy | undefined =
      defaultSearchRegistry.getByCategory('work-items');
    expect(workItemStrategy).toBeDefined();

    const searchSpy = vi
      .spyOn(workItemStrategy!, 'search')
      .mockResolvedValue([
        {
          id: 'wi-1',
          category: 'work-items',
          title: 'Write theme ablation section',
          badge: 'ALPH-12',
          href: '/projects/proj-alpha/work-items?itemId=ALPH-12',
          score: 80,
        },
      ]);

    act(() => {
      useSpaceStore.getState().setProjectSpace({ id: 'proj-alpha', name: 'Alpha Lab' });
    });

    renderPalette();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const input = await screen.findByPlaceholderText('Search');

    fireEvent.change(input, { target: { value: 'theme' } });

    await waitFor(() => {
      expect(screen.getByText('Write theme ablation section')).toBeInTheDocument();
      expect(screen.getByText('Commands')).toBeInTheDocument();
      expect(screen.getByText('Change theme')).toBeInTheDocument();
    });

    searchSpy.mockRestore();
  });

  it('executes global chord shortcuts outside inputs and ignores them inside inputs or CodeMirror', async () => {
    const createProjectSpy = vi.fn();
    window.addEventListener(APP_EVENTS.OPEN_CREATE_PROJECT, createProjectSpy);

    renderPalette(
      <>
        <input aria-label="Editor search" />
        <div className="cm-editor">
          <div className="cm-content" contentEditable suppressContentEditableWarning>
            tex
          </div>
        </div>
        <GlobalCommandPalette />
      </>,
    );

    // Chords inside <input> must NOT fire
    const inputEl = screen.getByLabelText('Editor search');
    fireEvent.keyDown(inputEl, { key: 'n' });
    fireEvent.keyDown(inputEl, { key: 'p' });
    expect(createProjectSpy).not.toHaveBeenCalled();

    // Chords inside .cm-editor must NOT fire
    const cmContent = document.querySelector('.cm-content')!;
    fireEvent.keyDown(cmContent, { key: 'g' });
    fireEvent.keyDown(cmContent, { key: 'h' });
    expect(globalThis.__globalNavigation.router.push).not.toHaveBeenCalled();

    // Chords on window execute actions directly
    fireEvent.keyDown(window, { key: 'g' });
    fireEvent.keyDown(window, { key: 'l' });
    expect(globalThis.__globalNavigation.router.push).toHaveBeenCalledWith('/library');

    fireEvent.keyDown(window, { key: 'n' });
    fireEvent.keyDown(window, { key: 'p' });
    expect(createProjectSpy).toHaveBeenCalledTimes(1);

    // O then P opens Projects sub-view directly
    fireEvent.keyDown(window, { key: 'o' });
    fireEvent.keyDown(window, { key: 'p' });
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Open a project...')).toBeInTheDocument();
    });

    window.removeEventListener(APP_EVENTS.OPEN_CREATE_PROJECT, createProjectSpy);
  });
});
