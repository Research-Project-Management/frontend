import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HealthKpiStrip } from '@/features/projects/project-id/analytics/components/HealthKpiStrip';
import {
  ExperimentRunAttachmentCard,
  isExperimentRunAttachment,
} from '@/features/chat/components/ExperimentRunAttachmentCard';
import { ExperimentSyncBadge } from '@/features/pages/components/ExperimentSyncBadge';
import { APP_EVENTS, emitAppEvent } from '@/config/events';
import { readActiveExperimentsTurnContext } from '@/features/ai/context/experiments';
import {
  persistExperimentsPreferences,
  readPersistedExperimentsPreferences,
  subscribeGlobalExperimentsSidebarToggle,
  syncExperimentsUrlState,
} from '@/features/experiments/core/adapters/env.adapter';
import {
  INITIAL_RUN_DISPLAY_OPTIONS,
  useExperimentsUIStore,
} from '@/features/experiments/core/store/ui.store';

describe('Experiments Cross-Webapp Frontend Connections', () => {
  it('renders the 5th Experiments KPI card with verified capsule count in Project Analytics HealthKpiStrip', () => {
    render(
      <HealthKpiStrip
        projectId="proj-123"
        health={{
          totalItems: 10,
          completedItems: 6,
          inProgressItems: 2,
          unassignedItems: 1,
          overdueItems: 0,
          blockedItems: 0,
          stalledItems: 0,
          completionRate: 60,
        }}
        assets={{
          pagesCount: 4,
          openReviewComments: 1,
          libraryItemsCount: 15,
          annotationsCount: 8,
          experimentRunsCount: 19,
          verifiedCapsulesCount: 4,
        }}
        milestones={[]}
      />,
    );

    expect(screen.getByText('Total Work items')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
    expect(screen.getByText('Completed Work items')).toBeTruthy();
    expect(screen.getByText('6')).toBeTruthy();
    const link = screen.getByText('Total Work items').closest('a');
    expect(link?.getAttribute('href')).toBe('/projects/proj-123/work-items');
  });

  it('detects and renders rich ExperimentRunAttachmentCard in Chat messages with summary metrics and deep link', () => {
    const attachment = {
      id: 'exp-run-r42',
      name: 'DeiT-Base-CosineLR',
      url: '/projects/proj-123/experiments?runId=r42',
      type: 'experiment_run',
      mimeType: 'application/x-flux-experiment-run',
      experimentRun: {
        runId: 'r42',
        experimentId: 'exp-1',
        groupCode: 'EXP-7',
        status: 'completed',
        isSota: true,
        isFrozen: true,
        metrics: {
          val_acc: 0.9482,
          val_loss: 0.1421,
        },
      },
    };

    expect(isExperimentRunAttachment(attachment)).toBe(true);
    expect(
      isExperimentRunAttachment({
        name: 'report.pdf',
        url: 'https://cdn.example.com/report.pdf',
        type: 'file',
      }),
    ).toBe(false);

    render(<ExperimentRunAttachmentCard attachment={attachment} />);

    const card = screen.getByTestId('chat-experiment-run-card');
    expect(card.getAttribute('href')).toBe('/projects/proj-123/experiments?runId=r42');
    expect(screen.getByText('DeiT-Base-CosineLR')).toBeTruthy();
    expect(screen.getByText('EXP-7 · val_acc 0.9482')).toBeTruthy();
  });

  it('renders synced and drift status pills in Pages ExperimentSyncBadge from cached space page syncs', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    qc.setQueryData(['pages', 'experiment-syncs', 'proj-123'], [
      {
        id: 's1',
        pageId: 'page-synced',
        targetPath: 'tables/main.tex',
        artifactType: 'table',
        driftStatus: 'up_to_date',
        driftSummary: 'Up to date',
      },
      {
        id: 's2',
        pageId: 'page-drifted',
        targetPath: 'tables/ablation.tex',
        artifactType: 'table',
        driftStatus: 'new_sota_available',
        driftSummary: 'Newer SOTA run available',
      },
    ]);

    render(
      <QueryClientProvider client={qc}>
        <div>
          <ExperimentSyncBadge pageId="page-synced" spaceId="proj-123" />
          <ExperimentSyncBadge pageId="page-drifted" spaceId="proj-123" />
          <ExperimentSyncBadge pageId="page-plain" spaceId="proj-123" />
        </div>
      </QueryClientProvider>,
    );

    const badges = screen.getAllByTestId('page-experiment-sync-badge');
    expect(badges).toHaveLength(2);
    expect(screen.getByText('1 exp')).toBeTruthy();
    expect(screen.getByText('1 drift')).toBeTruthy();
  });

  it('synchronizes Experiments preferences via global STORAGE_KEYS, URL state, APP_EVENTS, and AI Companion compare context', () => {
    localStorage.clear();

    persistExperimentsPreferences({
      isSidebarOpen: false,
      sidebarWidth: 310,
      inspectorWidth: 420,
      runPageSize: 50,
      displayOptions: {
        ...INITIAL_RUN_DISPLAY_OPTIONS,
        orderBy: 'durationMs',
        orderDirection: 'asc',
      },
    });

    expect(readPersistedExperimentsPreferences()).toMatchObject({
      isSidebarOpen: false,
      sidebarWidth: 310,
      inspectorWidth: 420,
      runPageSize: 50,
      displayOptions: {
        orderBy: 'durationMs',
        orderDirection: 'asc',
      },
    });

    window.history.replaceState({}, '', '/experiments');
    syncExperimentsUrlState({
      view: 'sweeps',
      groupId: null,
      runId: 'run-99',
    });
    expect(window.location.search).toBe('?view=sweeps');

    syncExperimentsUrlState({
      view: 'starred',
      groupId: null,
      runId: 'run-99',
    });
    expect(window.location.search).toBe('?view=starred&runId=run-99');

    syncExperimentsUrlState(
      {
        view: 'compare-runs',
        groupId: null,
        runId: 'run-99',
        compareRunIds: ['r1', 'r2'],
      },
      'push',
    );
    expect(window.location.search).toBe('?view=compare-runs&runs=r1%2Cr2');

    syncExperimentsUrlState({
      view: 'all-runs',
      groupId: 'grp-7',
      runId: null,
    });
    expect(window.location.search).toBe('?groupId=grp-7');

    let toggled = 0;
    const unsub = subscribeGlobalExperimentsSidebarToggle(() => {
      toggled += 1;
    });
    emitAppEvent(APP_EVENTS.TOGGLE_EXPERIMENTS_SIDEBAR);
    unsub();
    expect(toggled).toBe(1);

    useExperimentsUIStore.setState({
      activeView: 'compare-runs',
      compareRunIds: ['r-base', 'r-cand'],
      selectedRunIds: new Set<string>(),
    });
    const aiCtx = readActiveExperimentsTurnContext('/projects/proj-1/experiments', 'proj-1');
    expect(aiCtx).toMatchObject({
      scope: 'project',
      active_view: 'compare-runs',
      selected_run_ids: ['r-base', 'r-cand'],
    });
  });

  it('scopes catalog vs subsystem search queries, resets subsystem filters on Space switch, and syncs optional filter/detail URL params', () => {
    const store = useExperimentsUIStore;
    store.getState().reset();
    store.getState().syncActiveSpace('space-1');

    store.getState().setSearchQuery('resnet');
    expect(store.getState().catalogSearchQuery).toBe('resnet');
    expect(store.getState().searchQuery).toBe('resnet');

    store.getState().setActiveView('sweeps');
    expect(store.getState().searchQuery).toBe('');
    expect(store.getState().catalogSearchQuery).toBe('resnet');

    store.getState().setSearchQuery('bayes');
    store.getState().setSweepMethod('bayesian');
    store.getState().setArtifactKind('checkpoint');
    store.getState().setArtifactStage('production');
    store.getState().setCompareDiffsOnly(true);
    store.getState().setSelectedDetailId('sw-42');
    expect(store.getState().viewSearchQuery).toBe('bayes');

    window.history.replaceState({}, '', '/experiments');
    syncExperimentsUrlState({
      view: 'sweeps',
      groupId: null,
      runId: null,
      detailId: 'sw-42',
      search: 'bayes',
    });
    expect(window.location.search).toBe('?view=sweeps&detail=sw-42&q=bayes');

    syncExperimentsUrlState({
      view: 'all-runs',
      groupId: null,
      runId: null,
      status: 'failed',
      tag: 'ablations',
      search: 'resnet',
    });
    expect(window.location.search).toBe('?q=resnet&status=failed&tag=ablations');

    store.getState().setActiveView('all-runs');
    expect(store.getState().searchQuery).toBe('resnet');
    expect(store.getState().viewSearchQuery).toBe('');
    expect(store.getState().selectedDetailId).toBeNull();

    store.getState().syncActiveSpace('space-2');
    expect(store.getState().sweepMethod).toBeNull();
    expect(store.getState().artifactKind).toBeNull();
    expect(store.getState().artifactStage).toBeNull();
    expect(store.getState().compareDiffsOnly).toBe(false);
    expect(store.getState().catalogSearchQuery).toBe('');
    expect(store.getState().viewSearchQuery).toBe('');
  });
});
