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

    expect(screen.getByText('Experiments')).toBeTruthy();
    expect(screen.getByText('19')).toBeTruthy();
    expect(screen.getByText('4 verified capsules')).toBeTruthy();
    const link = screen.getByText('Experiments').closest('a');
    expect(link?.getAttribute('href')).toBe('/projects/proj-123/experiments');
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
    expect(screen.getByText('EXP-7')).toBeTruthy();
    expect(screen.getByText('SOTA')).toBeTruthy();
    expect(screen.getByText('Frozen')).toBeTruthy();
    expect(screen.getByText('0.9482')).toBeTruthy();
  });

  it('renders synced and drift status pills in Pages ExperimentSyncBadge from cached space manuscript syncs', () => {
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
});
