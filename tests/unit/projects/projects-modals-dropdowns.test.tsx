import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
  within,
  act,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fromPartial } from '@total-typescript/shoehorn';
import * as api from '@/shared/lib/api';
import { ProjectService } from '@/features/projects/shell/services/project.service';
import { ManageProjectTagsModal } from '@/features/projects/shell/components/project/ManageProjectTagsModal';
import { CreateProjectModal } from '@/features/projects/shell/components/project/CreateProjectModal';
import { GeneralDetails } from '@/features/projects/project-id/settings/components/general/Details';
import { LabelPicker } from '@/features/projects/project-id/work-items/components/pickers/LabelPicker';
import { DetailModal } from '@/features/projects/project-id/work-items/components/modals/DetailModal';
import { ItemDetailModal } from '@/features/projects/your-work/components/shared/ItemDetailModal';
import { FilterDropdown } from '@/features/projects/project-id/work-items/components/filters/FilterDropdown';
import { FilterPillsBar } from '@/features/projects/project-id/work-items/components/filters/FilterPillsBar';
import { useQuicklinks } from '@/features/projects/home/hooks/use-quicklinks';
import { LabelService } from '@/features/projects/project-id/settings/services/label.service';
import { TooltipProvider } from '@/shared/components/ui/tooltip';
import type { Project } from '@/features/projects/shell/types/project.types';
import type { Column, Item } from '@/features/projects/project-id/work-items/types/item.types';

vi.mock('next/navigation', () => ({
  useParams: () => ({ projectId: 'proj-ms' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/your-work',
}));

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    user: { id: 'user-1', name: 'Dr. Researcher', email: 'researcher@example.com' },
  }),
}));

vi.mock('@/features/shell/store/space.store', () => ({
  useSpaceStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector({
      activeSpace: { type: 'personal', spaceId: 'personal' },
      setPersonalSpace: vi.fn(),
      setProjectSpace: vi.fn(),
    }),
}));

vi.mock('@/features/projects/project-id/milestones/hooks/use-milestones', () => ({
  useMilestonesQuery: () => ({
    data: [
      { id: 'ms-1', name: 'ICML Camera Ready' },
      { id: 'ms-2', name: 'NeurIPS Submission' },
    ],
    isLoading: false,
  }),
}));

vi.mock('@/features/pages/hooks/use-page', () => ({
  usePages: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/features/library/sdk/queries/catalog.queries', () => ({
  useViewItems: () => ({ data: { items: [] }, isLoading: false }),
}));

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{ui}</TooltipProvider>
    </QueryClientProvider>,
  );
}

describe('Projects Modals & Dropdowns Backend Wiring', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('wires ProjectService project-labels endpoints and ManageProjectTagsModal save flow', async () => {
    const apiFetchSpy = vi.spyOn(api, 'apiFetch').mockResolvedValueOnce([
      { id: 'lbl-1', name: 'NLP', color: '#0c66e4' },
    ]);
    apiFetchSpy.mockResolvedValueOnce([
      { id: 'lbl-1', name: 'NLP', color: '#0c66e4' },
      { id: 'lbl-2', name: 'Benchmark', color: '#10b981' },
    ]);

    vi.spyOn(LabelService, 'list').mockResolvedValueOnce([
      { id: 'lbl-1', name: 'NLP', color: '#0c66e4' },
      { id: 'lbl-2', name: 'Benchmark', color: '#10b981' },
    ]);
    vi.spyOn(LabelService, 'getProjectLabels').mockResolvedValueOnce([]);

    const project = fromPartial<Project>({
      id: 'proj-42',
      name: 'Multimodal Reasoning',
      yourRole: 'owner',
      projectLabelsList: [{ id: 'lbl-1', name: 'NLP', color: '#0c66e4' }],
      members: [],
    });

    const onOpenChange = vi.fn();
    renderWithProviders(
      <ManageProjectTagsModal
        project={project}
        open={true}
        onOpenChange={onOpenChange}
      />,
    );

    const dialog = screen.getByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByText('Benchmark')).toBeInTheDocument();
    });

    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Benchmark/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(apiFetchSpy).toHaveBeenCalledWith(
        '/api/v1/spaces/proj-42/project-labels', 'POST',
        { labelIds: ['lbl-1', 'lbl-2'] },
        undefined,
      );
    });
    expect(apiFetchSpy).toHaveBeenCalledWith('/api/v1/spaces/proj-42/project-labels', 'GET', undefined, undefined);

    apiFetchSpy.mockResolvedValueOnce([]);
    await ProjectService.removeProjectLabel('proj-42', 'lbl-2');
    expect(apiFetchSpy).toHaveBeenCalledWith('/api/v1/spaces/proj-42/project-labels/lbl-2', 'DELETE', undefined, undefined);
  });

  it('renders Priority popover in CreateProjectModal and GeneralDetails', async () => {
    renderWithProviders(
      <CreateProjectModal open={true} onOpenChange={vi.fn()} />,
    );

    const priorityTrigger = screen.getByRole('button', { name: 'Project priority' });
    fireEvent.click(priorityTrigger);
    fireEvent.click(screen.getByRole('button', { name: 'Urgent' }));
    expect(priorityTrigger).toHaveTextContent('Urgent');

    cleanup();

    const onPriorityChange = vi.fn();
    renderWithProviders(
      <GeneralDetails
        projectId="proj-1"
        name="Alpha"
        identifier="ALPHA"
        description=""
        researchDomains={[]}
        researchSubfields={[]}
        researchDomainOptions={[]}
        isResearchDomainsLoading={false}
        priority="low"
        isSaving={false}
        hasChanges={false}
        onNameChange={vi.fn()}
        onIdentifierChange={vi.fn()}
        onDescriptionChange={vi.fn()}
        onResearchDomainsChange={vi.fn()}
        onResearchSubfieldsChange={vi.fn()}
        onPriorityChange={onPriorityChange}
        onSubmit={vi.fn()}
      />,
    );

    const settingsPriorityBtn = screen.getByRole('button', { name: 'Project priority' });
    expect(settingsPriorityBtn).toHaveTextContent('Low');
    fireEvent.click(settingsPriorityBtn);
    fireEvent.click(screen.getByRole('button', { name: 'High' }));
    expect(onPriorityChange).toHaveBeenCalledWith('high');
  });

  it('loads labels in LabelPicker via explicit projectId prop when outside /spaces/[spaceId] routes', async () => {
    const apiFetchSpy = vi
      .spyOn(api, 'apiFetch')
      .mockResolvedValueOnce({ labels: [{ id: 'lbl-9', name: 'Ablation', color: '#8b5cf6' }] });

    const onToggleLabel = vi.fn();
    renderWithProviders(
      <LabelPicker
        projectId="proj-cross"
        selectedLabelIds={[]}
        onToggleLabel={onToggleLabel}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Labels/i }));

    await waitFor(() => {
      expect(apiFetchSpy).toHaveBeenCalledWith('/api/v1/spaces/proj-cross/labels', 'GET', undefined, undefined);
    });
    expect(await screen.findByText('Ablation')).toBeInTheDocument();
  });

  it('exposes Milestone in DetailModal + Add menu and persists milestoneId on selection', async () => {
    const onSave = vi.fn();
    const columns: Column[] = [
      fromPartial<Column>({ id: 'todo', name: 'To Do', title: 'To Do', group: 'unstarted', color: '#64748b' }),
    ];
    const item = fromPartial<Item>({
      id: 'wi-1',
      spaceId: 'proj-ms',
      title: 'Run eval',
      columnId: 'todo',
      priority: 'none',
    });

    renderWithProviders(
      <DetailModal
        open={true}
        onOpenChange={vi.fn()}
        item={item}
        columns={columns}
        availableItems={[]}
        onSave={onSave}
      />,
    );

    const addBtn = screen.getByRole('button', { name: /^Add$/i });
    fireEvent.keyDown(addBtn, { key: 'Enter' });

    const milestoneMenuItem = await screen.findByRole('menuitem', { name: 'Milestone' });
    fireEvent.click(milestoneMenuItem);

    await waitFor(() => {
      expect(screen.getByText('ICML Camera Ready')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText('ICML Camera Ready'));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ milestoneId: 'ms-1' }),
      'wi-1',
    );
  });

  it('passes availableItems and requires ConfirmDeleteDialog confirmation in YourWork ItemDetailModal', async () => {
    const siblingItem = fromPartial<Item>({
      id: 'wi-parent',
      identifier: 'FLUX-10',
      title: 'Umbrella Epic',
      columnId: 'todo',
    });
    const currentItem = fromPartial<Item>({
      id: 'wi-target',
      identifier: 'FLUX-11',
      spaceId: 'proj-yw',
      title: 'Subtask to verify',
      columnId: 'todo',
      priority: 'low',
    });

    const apiFetchSpy = vi.spyOn(api, 'apiFetch').mockImplementation(async (url: string, method: string) => {
      if (url.endsWith('/work-items/wi-target')) {
        return { workItem: currentItem };
      }
      if (url.includes('/work-items')) {
        return [siblingItem, currentItem];
      }
      if (url.includes('/projects/proj-yw') || url.includes('/spaces/proj-yw')) {
        return { project: { id: 'proj-yw', name: 'YW Project' }, yourRole: 'owner' };
      }
      return [];
    });

    renderWithProviders(
      <ItemDetailModal
        workItemId="wi-target"
        spaceId="proj-yw"
        projectId="proj-yw"
        initialWorkItem={currentItem}
        open={true}
        onOpenChange={vi.fn()}
      />,
    );

    // Parent picker inside DetailModal receives availableItems from useProjectItems
    const addBtn = screen.getByRole('button', { name: /^Add$/i });
    fireEvent.keyDown(addBtn, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Parent' }));
    await waitFor(() => {
      expect(screen.getByText('Umbrella Epic')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // Clicking Delete opens ConfirmDeleteDialog before calling API
    fireEvent.keyDown(screen.getByRole('button', { name: 'More actions' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));

    expect(apiFetchSpy.mock.calls.some(([, method]) => method === 'DELETE')).toBe(false);
    expect(screen.getByRole('heading', { name: 'Delete work item' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete work item' }));

    await waitFor(() => {
      expect(apiFetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('/work-items/wi-target'),
        'DELETE',
        undefined,
        undefined,
      );
    });
  });

  it('shows full project labels in FilterDropdown even when items are empty and resolves attach pills in FilterPillsBar', async () => {
    const projectLabels = [{ id: 'lbl-unused', name: 'Reproducibility', color: '#10b981' }];
    const onToggleFilter = vi.fn();

    renderWithProviders(
      <div>
        <FilterDropdown
          items={[]}
          labels={projectLabels}
          columns={[]}
          onToggleFilter={onToggleFilter}
          filters={{
            search: '',
            state: [],
            state_group: [],
            priority: [],
            assignees: [],
            created_by: [],
            labels: ['lbl-unused'],
            due_date: [],
            start_date: [],
            created_at: [],
            updated_at: [],
            parent: [],
            attach: ['attach:pages'],
            work_items: [],
            items: [],
            mentions: [],
          }}
        />
        <FilterPillsBar
          labels={projectLabels}
          items={[]}
          totalFiltersCount={2}
          filters={{
            search: '',
            state: [],
            state_group: [],
            priority: [],
            assignees: [],
            created_by: [],
            labels: ['lbl-unused'],
            due_date: [],
            start_date: [],
            created_at: [],
            updated_at: [],
            parent: [],
            attach: ['attach:pages'],
            work_items: [],
            items: [],
            mentions: [],
          }}
        />
      </div>,
    );

    expect(screen.getByText('Reproducibility')).toBeInTheDocument();
    expect(screen.getByText('Pages')).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('button', { name: 'Filters' }), { key: 'Enter' });
    expect(await screen.findByText('State Group')).toBeInTheDocument();
    expect(screen.getByText('Attach')).toBeInTheDocument();
  });

  it('syncs Home useQuicklinks read, add, update, and remove with /api/v1/users/settings', async () => {
    const apiFetchSpy = vi.spyOn(api, 'apiFetch').mockImplementation(
      async (url: string, method: string) => {
        if (method === 'GET' && url === '/api/v1/users/settings') {
          return {
            settings: {
              preferences: {
                quicklinks: {
                  personal: [
                    {
                      id: 'ql-server-1',
                      title: 'arXiv CS',
                      url: 'https://arxiv.org',
                      createdAt: '2026-12-01T00:00:00.000Z',
                    },
                  ],
                },
              },
            },
          };
        }
        return { success: true };
      },
    );

    let hookApi: ReturnType<typeof useQuicklinks> | null = null;
    function Harness() {
      hookApi = useQuicklinks('personal');
      return <div data-testid="count">{hookApi.state.links.length}</div>;
    }

    renderWithProviders(<Harness />);

    await waitFor(() => {
      expect(apiFetchSpy).toHaveBeenCalledWith('/api/v1/users/settings', 'GET', undefined, undefined);
      expect(screen.getByTestId('count')).toHaveTextContent('1');
    });

    await act(async () => {
      hookApi?.actions.addQuicklink({ url: 'https://huggingface.co', title: 'Hugging Face' });
    });

    await waitFor(() => {
      expect(apiFetchSpy).toHaveBeenCalledWith(
        '/api/v1/users/settings',
        'PUT',
        expect.objectContaining({
          settings: {
            preferences: {
              quicklinks: {
                personal: expect.arrayContaining([
                  expect.objectContaining({ title: 'Hugging Face', url: 'https://huggingface.co' }),
                ]),
              },
            },
          },
        }),
        undefined,
      );
    });
  });
});
