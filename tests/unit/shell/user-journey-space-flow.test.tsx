import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_EVENTS } from '@/config/events';
import {
  isPersonalSpaceRoute,
  resolvePersonalSwitchPath,
  resolveProjectSwitchPath,
} from '@/features/shell/lib/space-routing';
import { TooltipProvider } from '@/shared/components/ui/tooltip';
import ShellSidebar from '@/features/shell/components/Sidebar';
import ProjectSpaceSidebar from '@/features/projects/shell/components/Sidebar';
import SettingsSideBar from '@/features/settings/components/layout/SideBar';
import HomeProjectsSection from '@/features/projects/home/components/HomeProjectsSection';
import { useSpaceStore } from '@/features/shell/store/space.store';
import {
  isPersonalSpaceId,
  isProjectSpaceId,
  resolveSpaceId,
} from '@/features/shell/lib/space-id';
import { getQuicklinksStorageKey, STORAGE_KEYS } from '@/config/storage-keys';
import { useAiCompanionStore } from '@/features/ai/engine/shell';
import { memoryGovernor } from '@/shared/lib/memory-governor';

let mockSearchParams = new URLSearchParams();
let mockPathname = '/home';
let mockParams: Record<string, string> = {};
let mockProjectsList: Array<{
  id: string;
  name: string;
  identifier?: string;
  avatar?: string | null;
  isArchived?: boolean;
  memberCount?: number;
}> = [];

vi.mock('next/navigation', () => ({
  useRouter: () => globalThis.__globalNavigation.router,
  usePathname: () => mockPathname,
  useParams: () => mockParams,
  useSearchParams: () => mockSearchParams,
}));

vi.mock('@/features/projects/shell/hooks/use-project', () => ({
  useProjectsQuery: () => ({
    projects: mockProjectsList,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useProjects: () => ({
    projects: mockProjectsList,
    isLoading: false,
    isError: false,
  }),
}));

vi.mock('@/features/projects/shell/components/ProjectChatSubNav', () => ({
  ProjectChatSubNav: () => null,
}));

vi.mock('@/features/projects/shell/components/ProjectModulesPopover', () => ({
  ProjectModulesPopover: () => null,
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>{ui}</TooltipProvider>
    </QueryClientProvider>,
  );
}

describe('End-to-End User Journey & Dual-Space Flows (F1–F10)', () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
    mockPathname = '/home';
    mockParams = {};
    mockProjectsList = [];
    useSpaceStore.getState().setPersonalSpace();
  });

  it('recognizes /pages and other personal routes without matching project or shared routes (F3)', () => {
    expect(isPersonalSpaceRoute('/home')).toBe(true);
    expect(isPersonalSpaceRoute('/pages')).toBe(true);
    expect(isPersonalSpaceRoute('/drafts')).toBe(true);
    expect(isPersonalSpaceRoute('/work-items')).toBe(true);
    expect(isPersonalSpaceRoute('/milestones')).toBe(true);
    expect(isPersonalSpaceRoute('/experiments')).toBe(true);
    expect(isPersonalSpaceRoute('/settings/preferences')).toBe(true);

    expect(isPersonalSpaceRoute('/projects/p1/pages')).toBe(false);
    expect(isPersonalSpaceRoute('/projects/p1/work-items')).toBe(false);
    expect(isPersonalSpaceRoute('/library')).toBe(false);
    expect(isPersonalSpaceRoute('/ai')).toBe(false);
  });

  it('preserves module context symmetrically when switching Personal <-> Project spaces and clears stale Library queries (F6, F8)', () => {
    expect(resolveProjectSwitchPath('/work-items', 'proj-1')).toBe('/projects/proj-1/work-items');
    expect(resolvePersonalSwitchPath('/projects/proj-1/work-items')).toBe('/work-items');

    expect(resolveProjectSwitchPath('/milestones', 'proj-1')).toBe('/projects/proj-1/milestones');
    expect(resolvePersonalSwitchPath('/projects/proj-1/milestones')).toBe('/milestones');

    expect(resolveProjectSwitchPath('/pages', 'proj-1')).toBe('/projects/proj-1/pages');
    expect(resolvePersonalSwitchPath('/projects/proj-1/pages')).toBe('/pages');

    expect(resolveProjectSwitchPath('/experiments', 'proj-1')).toBe('/projects/proj-1/experiments');
    expect(resolvePersonalSwitchPath('/projects/proj-1/experiments')).toBe('/experiments');

    expect(resolveProjectSwitchPath('/settings/preferences', 'proj-1')).toBe('/projects/proj-1/settings');
    expect(resolvePersonalSwitchPath('/projects/proj-1/settings')).toBe('/settings');

    expect(resolveProjectSwitchPath('/projects/proj-1/milestones', 'proj-2', 'proj-1')).toBe(
      '/projects/proj-2/milestones',
    );

    expect(resolvePersonalSwitchPath('/library/papers/paper-99')).toBe('/library');
    expect(resolveProjectSwitchPath('/library/papers/paper-99', 'proj-1')).toBe('/library');
    expect(resolveProjectSwitchPath('/library', 'proj-1', undefined, '?collectionId=col-1')).toBe('/library');
    expect(resolveProjectSwitchPath('/library', 'proj-1', undefined, '')).toBeNull();
  });

  it('renders canonical Experiments naming and non-sparkle BrainCircuit AI icon in Shell Sidebar (F9)', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const renderSidebar = () => (
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <ShellSidebar />
        </TooltipProvider>
      </QueryClientProvider>
    );

    mockPathname = '/home';
    const { container, rerender } = render(renderSidebar());

    expect(screen.getAllByText('Experiments').length).toBeGreaterThan(0);
    expect(screen.queryByText('Labs')).not.toBeInTheDocument();
    expect(container.querySelector('[data-tour="nav-experiments"]')).toBeInTheDocument();
    expect(container.querySelector('[data-tour="nav-labs"]')).not.toBeInTheDocument();
    expect(container.querySelector('svg.lucide-sparkles')).not.toBeInTheDocument();

    mockPathname = '/work-items';
    rerender(renderSidebar());
    expect(container.querySelector('[data-tour="nav-projects"]')).toHaveAttribute('aria-current', 'page');

    mockPathname = '/milestones';
    rerender(renderSidebar());
    expect(container.querySelector('[data-tour="nav-projects"]')).toHaveAttribute('aria-current', 'page');
  });

  it('includes Drafts, Work items, Milestones and Create project trigger in Personal Space Sidebar (F5, F10)', () => {
    mockPathname = '/home';
    const eventSpy = vi.fn();
    window.addEventListener(APP_EVENTS.OPEN_CREATE_PROJECT, eventSpy);

    renderWithQuery(<ProjectSpaceSidebar />);

    const workMgmtNav = screen.getByRole('navigation', { name: 'Personal work management' });
    expect(within(workMgmtNav).getByRole('link', { name: 'Work items' })).toHaveAttribute('href', '/work-items');
    expect(within(workMgmtNav).getByRole('link', { name: 'Milestones' })).toHaveAttribute('href', '/milestones');
    expect(within(workMgmtNav).getByRole('link', { name: 'Messages' })).toHaveAttribute('href', '/chat');

    const draftsLink = screen.getByRole('link', { name: 'Drafts' });
    expect(draftsLink).toHaveAttribute('href', '/drafts');

    const createBtns = screen.getAllByRole('button', { name: 'Create project' });
    expect(createBtns.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(createBtns[0]);
    expect(eventSpy).toHaveBeenCalledTimes(1);

    window.removeEventListener(APP_EVENTS.OPEN_CREATE_PROJECT, eventSpy);
  });

  it('renders HomeProjectsSection empty CTA and switches to Project Space on card click (F1, F10)', () => {
    const eventSpy = vi.fn();
    window.addEventListener(APP_EVENTS.OPEN_CREATE_PROJECT, eventSpy);

    const { unmount } = renderWithQuery(<HomeProjectsSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }));
    expect(eventSpy).toHaveBeenCalledTimes(1);
    unmount();

    mockProjectsList = [
      { id: 'proj-alpha', name: 'Alpha Research', identifier: 'ALPH', memberCount: 3 },
    ];
    renderWithQuery(<HomeProjectsSection />);
    const projectCardLink = screen.getByRole('link', { name: /Alpha Research/i });
    expect(projectCardLink).toHaveAttribute('href', '/projects/proj-alpha/overview');
    fireEvent.click(projectCardLink);
    expect(useSpaceStore.getState().activeSpace).toEqual({
      type: 'project',
      spaceId: 'proj-alpha',
      spaceName: 'Alpha Research',
      spaceAvatar: null,
    });

    window.removeEventListener(APP_EVENTS.OPEN_CREATE_PROJECT, eventSpy);
  });

  it('preserves valid ?returnUrl= in Settings SideBar with Space-accurate back labels and guards against external URLs (F4, W1)', () => {
    useSpaceStore.getState().setProjectSpace({ id: 'proj-alpha', name: 'Alpha Research' });
    mockPathname = '/settings';
    mockSearchParams = new URLSearchParams('returnUrl=/projects/proj-alpha/work-items');

    const { rerender } = render(<SettingsSideBar />);
    const backLink = screen.getByRole('link', { name: 'Back to Alpha Research' });
    expect(backLink).toHaveAttribute('href', '/projects/proj-alpha/work-items');
    expect(screen.getByRole('link', { name: 'Preferences' })).toHaveAttribute(
      'href',
      '/settings/preferences?returnUrl=%2Fprojects%2Fproj-alpha%2Fwork-items',
    );

    useSpaceStore.getState().setPersonalSpace();
    mockSearchParams = new URLSearchParams('returnUrl=/home');
    rerender(<SettingsSideBar />);
    expect(screen.getByRole('link', { name: 'Back to Personal' })).toHaveAttribute('href', '/home');

    mockSearchParams = new URLSearchParams('returnUrl=https://evil.example');
    rerender(<SettingsSideBar />);
    expect(screen.queryByRole('link', { name: /^Back to / })).not.toBeInTheDocument();
  });

  it('standardizes canonical spaceId helpers, user-scoped quicklinks keys, AI logout reset, and eliminates dual-write (P2, S2, S3)', () => {
    expect(isPersonalSpaceId(null)).toBe(true);
    expect(isPersonalSpaceId('user')).toBe(true);
    expect(isPersonalSpaceId('me')).toBe(true);
    expect(isPersonalSpaceId('personal')).toBe(true);
    expect(isProjectSpaceId('proj-1')).toBe(true);

    const personalSpace = { type: 'personal' as const, spaceId: null };
    const projectSpace = { type: 'project' as const, spaceId: 'proj-9' };
    expect(resolveSpaceId(personalSpace, 'personal')).toBe('personal');
    expect(resolveSpaceId(personalSpace, 'user')).toBe('user');
    expect(resolveSpaceId(personalSpace, 'me')).toBe('me');
    expect(resolveSpaceId(personalSpace, 'empty')).toBe('');
    expect(resolveSpaceId(personalSpace, 'companion')).toBe('__personal__');
    expect(resolveSpaceId(projectSpace, 'user')).toBe('proj-9');

    expect(getQuicklinksStorageKey('user-1', 'personal')).not.toBe(
      getQuicklinksStorageKey('user-2', 'personal'),
    );

    localStorage.clear();
    useSpaceStore.getState().setProjectSpace({ id: 'proj-9', name: 'Lab Nine' });
    expect(localStorage.getItem(STORAGE_KEYS.LEGACY_ACTIVE_PROJECT_ID)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.ACTIVE_SPACE)).toContain('proj-9');

    useAiCompanionStore.getState().setActiveChatIdForSpace('proj-9', 'chat-secret-1');
    useAiCompanionStore.getState().setOpen(true);
    memoryGovernor.reclaim('logout');
    expect(useAiCompanionStore.getState().isOpen).toBe(false);
    expect(useAiCompanionStore.getState().activeChatBySpace).toEqual({});
  });
});
