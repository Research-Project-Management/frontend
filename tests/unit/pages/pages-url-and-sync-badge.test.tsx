import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ExperimentSyncBadge } from '@/features/pages/components/ExperimentSyncBadge';
import { buildPageEditorHref } from '@/features/pages/utils/page-url';

describe('Pages Feature — URL Routing & Experiment Sync Badge', () => {
  afterEach(() => {
    cleanup();
  });

  describe('buildPageEditorHref', () => {
    it('routes personal writing to /writing/:pageId with optional fileId', () => {
      const href = buildPageEditorHref({
        id: 'page-personal-1',
        projectId: undefined,
        mainFileId: 'doc-root-1',
        mainFile: undefined,
      });

      expect(href).toContain('/writing/page-personal-1');
      expect(href).toContain('doc-root-1');
      expect(href).not.toContain('/projects/');
    });

    it('routes personal writing to /writing/:pageId even when backend returns userId in page.projectId', () => {
      const href = buildPageEditorHref(
        {
          id: 'page-personal-user-uuid',
          projectId: '0195a8c0-user-uuid',
          mainFileId: 'doc-root-personal',
          mainFile: undefined,
        },
        null,
      );

      expect(href).toContain('/writing/page-personal-user-uuid');
      expect(href).toContain('doc-root-personal');
      expect(href).not.toContain('0195a8c0-user-uuid');
      expect(href).not.toContain('/projects/');
    });

    it('routes project-scoped writing to /projects/:projectId/writing/:pageId and extracts mainFile object id', () => {
      const href = buildPageEditorHref(
        {
          id: 'page-proj-1',
          projectId: 'proj-alpha',
          mainFileId: undefined,
          mainFile: { id: 'doc-main-2' },
        },
        'proj-alpha',
      );

      expect(href).toContain('/projects/proj-alpha/writing/page-proj-1');
      expect(href).toContain('doc-main-2');
    });

    it('supports string pageId overload with explicit options', () => {
      const href = buildPageEditorHref('page-99', {
        spaceKind: 'project',
        projectId: 'proj-xyz',
        fileId: 'file-1',
      });

      expect(href).toContain('/projects/proj-xyz/writing/page-99');
      expect(href).toContain('file-1');
    });
  });

  describe('ExperimentSyncBadge', () => {
    it('renders synced count pill when all page syncs are up_to_date and drift pill when out of date', () => {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });

      qc.setQueryData(
        ['pages', 'experiment-syncs', 'proj-1'],
        [
          {
            id: 'sync-1',
            pageId: 'page-ok',
            targetPath: 'tables/main.tex',
            artifactType: 'table',
            driftStatus: 'up_to_date',
            driftSummary: 'Up to date',
          },
          {
            id: 'sync-2',
            pageId: 'page-stale',
            targetPath: 'figures/loss.tex',
            artifactType: 'figure',
            driftStatus: 'metrics_changed',
            driftSummary: 'Run metrics updated',
          },
        ],
      );

      render(
        <QueryClientProvider client={qc}>
          <div>
            <ExperimentSyncBadge pageId="page-ok" spaceId="proj-1" />
            <ExperimentSyncBadge pageId="page-stale" spaceId="proj-1" />
            <ExperimentSyncBadge pageId="page-none" spaceId="proj-1" />
          </div>
        </QueryClientProvider>,
      );

      const badges = screen.getAllByTestId('page-experiment-sync-badge');
      expect(badges).toHaveLength(2);
      expect(screen.getByText('1 exp')).toBeInTheDocument();
      expect(screen.getByText('1 drift')).toBeInTheDocument();
    });
  });
});
