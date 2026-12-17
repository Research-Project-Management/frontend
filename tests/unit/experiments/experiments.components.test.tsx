import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { runClient } from '@/features/experiments/sdk/clients/run.client';
import { experimentKeys } from '@/features/experiments/sdk/keys';
import { ArtifactLineageGraph } from '@/features/experiments/subsystems/artifacts/ui/ArtifactLineageGraph';
import { CompareMetricMatrixTable } from '@/features/experiments/subsystems/comparison/ui/CompareMetricMatrixTable';
import { CompareRunTray } from '@/features/experiments/subsystems/comparison/ui/CompareRunTray';
import { TokenView } from '@/features/experiments/subsystems/telemetry/ui/TokenView';
import { useExperimentsUIStore } from '@/features/experiments/core/store/ui.store';
import { RunPaginationBar } from '@/features/experiments/ui/runs/RunPaginationBar';
import { RunTableHeader } from '@/features/experiments/ui/runs/RunTableHeader';
import {
  ConfusionMatrixCard,
  DiagnosticCurveCard,
  EvalSamplesCard,
  MediaStepCard,
} from '@/features/experiments/ui/inspector/DiagnosticsCards';
import { InspectorHeader } from '@/features/experiments/ui/inspector/InspectorHeader';
import { LogsSection } from '@/features/experiments/ui/inspector/LogsSection';
import { NotesSection } from '@/features/experiments/ui/inspector/NotesSection';
import { OverviewGitAndBenchmarkFields } from '@/features/experiments/ui/inspector/OverviewGitAndBenchmarkFields';
import { defaultSearchRegistry } from '@/features/shell/search/search.strategies';
import { TooltipProvider } from '@/shared/components/ui/tooltip';

describe('Experiments Level 4 UI Components & Cross-Module Search Integration', () => {
  it('renders TanStack Table v9 CompareMetricMatrixTable, sorts metric columns, and triggers direction/Pareto callbacks', () => {
    const onFlip = vi.fn();
    const onTogglePareto = vi.fn();

    render(
      <TooltipProvider>
        <CompareMetricMatrixTable
          rows={[
            {
              runId: 'r1',
              name: 'Baseline-ResNet',
              isBaseline: true,
              isSota: false,
              metrics: { val_acc: 0.88, val_loss: 0.35 },
              deltas: { val_acc: 0, val_loss: 0 },
              changedParams: [],
              ablationFactor: 'baseline',
              isParetoOptimal: false,
            },
            {
              runId: 'r2',
              name: 'Proposed-ViT',
              isBaseline: false,
              isSota: true,
              metrics: { val_acc: 0.94, val_loss: 0.19 },
              deltas: { val_acc: 0.06, val_loss: -0.16 },
              changedParams: ['arch'],
              ablationFactor: 'arch',
              isParetoOptimal: true,
            },
          ]}
          metricKeys={['val_acc', 'val_loss']}
          directions={{ val_acc: 'maximize', val_loss: 'minimize' }}
          bestByMetric={{ val_acc: 0.94, val_loss: 0.19 }}
          excludedObjectives={[]}
          multiObjective={true}
          editedMetricsByRunId={{ r2: { val_acc: '2026-12-07T12:00:00.000Z' } }}
          onFlipDirection={onFlip}
          onToggleParetoObjective={onTogglePareto}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText('Baseline-ResNet')).toBeTruthy();
    expect(screen.getByText('Proposed-ViT')).toBeTruthy();
    expect(screen.getByText('Pareto')).toBeTruthy();
    expect(screen.getByText('Δ arch')).toBeTruthy();
    expect(screen.getByText('edited manually')).toBeTruthy();

    const sortButtons = screen.getAllByTitle('Sort by metric column');
    fireEvent.click(sortButtons[0]!);
    fireEvent.click(sortButtons[0]!);

    const paretoToggles = screen.getAllByText('P');
    fireEvent.click(paretoToggles[0]!);
    expect(onTogglePareto).toHaveBeenCalledWith('val_acc');
  });

  it('dispatches dynamic JSONB metric column sort from RunTableHeader and handles RunPaginationBar navigation', () => {
    const onSort = vi.fn();
    render(
      <TooltipProvider>
        <table>
          <RunTableHeader
            columns={{
              group: true,
              status: true,
              metrics: true,
              device: false,
              git: false,
              duration: true,
              startedAt: false,
            }}
            metricColumns={['val_loss', 'f1']}
            isAllSelected={false}
            onSelectAll={() => {}}
            sortColumn="metric:val_loss"
            sortDirection="asc"
            onSort={onSort}
          />
        </table>
      </TooltipProvider>,
    );

    const lossHeader = screen.getByTitle('Sort by val_loss');
    expect(lossHeader.getAttribute('aria-sort')).toBe('ascending');
    fireEvent.click(lossHeader);
    expect(onSort).toHaveBeenCalledWith('metric:val_loss');

    const onLoadMore = vi.fn();
    render(
      <RunPaginationBar
        loadedCount={100}
        totalRuns={250}
        hasNextPage
        isFetchingNextPage={false}
        onLoadMore={onLoadMore}
      />,
    );
    expect(screen.getByText('100 of 250')).toBeTruthy();
    const loadMoreBtn = screen.getByLabelText('Load more runs');
    fireEvent.click(loadMoreBtn);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('lays out multi-layer ArtifactLineageGraph DAG via @dagrejs/dagre with SVG nodes and edges', () => {
    render(
      <ArtifactLineageGraph
        artifact={{
          id: 'art-1',
          spaceId: 'sp-1',
          fileNodeId: null,
          kind: 'checkpoint',
          name: 'llama3-lora-adapter',
          version: 'v2',
          format: 'safetensors',
          sizeBytes: '1048576',
          sha256: 'abc1234567890',
          stage: 'production',
          description: null,
          createdAt: '2026-12-07T00:00:00.000Z',
          updatedAt: '2026-12-07T00:00:00.000Z',
          runLinks: [
            {
              id: 'lnk-1',
              runId: 'run-train',
              role: 'output',
              run: { id: 'run-train', name: 'pretrain-run', status: 'completed' },
            },
            {
              id: 'lnk-2',
              runId: 'run-eval',
              role: 'input',
              run: { id: 'run-eval', name: 'mmlu-eval-run', status: 'completed' },
            },
          ],
        }}
      />,
    );

    const svg = screen.getByRole('img', {
      name: /Lineage graph for llama3-lora-adapter/i,
    });
    expect(svg).toBeTruthy();
    expect(svg.querySelectorAll('path').length).toBeGreaterThanOrEqual(2);
  });

  it('registers ExperimentsSearchStrategy in GlobalCommandPalette defaultSearchRegistry across Personal and Project spaces', () => {
    const personalTabs = defaultSearchRegistry.getTabsForSpace({
      kind: 'personal',
      spaceId: null,
      label: 'Personal',
    });
    const projectTabs = defaultSearchRegistry.getTabsForSpace({
      kind: 'project',
      spaceId: 'proj-1',
      label: 'Lab Project',
    });

    expect(personalTabs.some((t) => t.id === 'experiments')).toBe(true);
    expect(projectTabs.some((t) => t.id === 'experiments')).toBe(true);
  });

  it('renders CompareRunTray with removable run chips and Add runs trigger', () => {
    useExperimentsUIStore.getState().setCompareRunIds(['r1', 'r2']);
    render(
      <CompareRunTray
        comparedIds={['r1', 'r2']}
        availableRuns={[
          {
            id: 'r1',
            spaceId: 's1',
            experimentId: 'e1',
            sweepId: null,
            protocolId: null,
            name: 'Baseline-ResNet',
            status: 'completed',
            device: null,
            gitBranch: null,
            gitCommit: null,
            durationMs: 1000,
            hyperparameters: {},
            summaryMetrics: {},
            notes: null,
            isStarred: false,
            isBaseline: true,
            isSota: false,
            createdById: 'u1',
            startedAt: '2026-12-07T00:00:00Z',
            finishedAt: '2026-12-07T00:01:00Z',
            deletedAt: null,
            createdAt: '2026-12-07T00:00:00Z',
            updatedAt: '2026-12-07T00:01:00Z',
          },
          {
            id: 'r2',
            spaceId: 's1',
            experimentId: 'e1',
            sweepId: null,
            protocolId: null,
            name: 'Proposed-ViT',
            status: 'completed',
            device: null,
            gitBranch: null,
            gitCommit: null,
            durationMs: 1200,
            hyperparameters: {},
            summaryMetrics: {},
            notes: null,
            isStarred: false,
            isBaseline: false,
            isSota: true,
            createdById: 'u1',
            startedAt: '2026-12-07T00:00:00Z',
            finishedAt: '2026-12-07T00:01:00Z',
            deletedAt: null,
            createdAt: '2026-12-07T00:00:00Z',
            updatedAt: '2026-12-07T00:01:00Z',
          },
        ]}
      />,
    );

    expect(screen.getByText('Add runs')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Remove Baseline-ResNet from comparison'));
    expect(useExperimentsUIStore.getState().compareRunIds).toEqual(['r2']);
    useExperimentsUIStore.getState().resetScopeSelection();
  });

  it('edits run benchmarkName inline, renders DDP rank metadata, and appends manual console logs', () => {
    const onPatchRun = vi.fn();
    render(
      <dl>
        <OverviewGitAndBenchmarkFields
          run={{
            id: 'r-ddp-1',
            spaceId: 's1',
            experimentId: 'e1',
            sweepId: null,
            protocolId: null,
            name: 'vit-ddp-rank0',
            status: 'completed',
            device: 'H100',
            benchmarkName: 'cifar100',
            distributedGroup: 'ddp-node-01',
            worldSize: 4,
            nodeRank: 0,
            gitBranch: 'main',
            gitCommit: 'a1b2c3d4',
            durationMs: 2500,
            hyperparameters: {},
            summaryMetrics: {},
            systemMetadata: {
              computePlatform: {
                provider: 'google_colab',
                label: 'Google Colab',
                runtime: 'release-colab-20261208',
              },
            },
            notes: null,
            isStarred: false,
            isBaseline: false,
            isSota: true,
            createdById: 'u1',
            startedAt: '2026-12-07T00:00:00Z',
            finishedAt: '2026-12-07T00:01:00Z',
            deletedAt: null,
            createdAt: '2026-12-07T00:00:00Z',
            updatedAt: '2026-12-07T00:01:00Z',
          }}
          editable
          labelClass="text-11"
          onPatchRun={onPatchRun}
        />
      </dl>,
    );

    expect(screen.getByText(/Rank 0\/4 · ddp-node-01/i)).toBeTruthy();
    expect(screen.getByText('Google Colab · release-colab-20261208')).toBeTruthy();
    const benchInput = screen.getByLabelText('Run benchmark dataset');
    fireEvent.change(benchInput, { target: { value: 'imagenet1k' } });
    fireEvent.blur(benchInput);
    expect(onPatchRun).toHaveBeenCalledWith({ benchmarkName: 'imagenet1k' });

    const onAppendLogEntry = vi.fn().mockResolvedValue({});
    render(
      <LogsSection
        logs={[]}
        isLoading={false}
        isAddingLog
        onAppendLogEntry={onAppendLogEntry}
      />,
    );
    const logInput = screen.getByLabelText('Manual console log message');
    fireEvent.change(logInput, { target: { value: 'Epoch 10 checkpoint verified' } });
    fireEvent.keyDown(logInput, { key: 'Enter' });
    expect(onAppendLogEntry).toHaveBeenCalledWith({
      level: 'info',
      message: 'Epoch 10 checkpoint verified',
    });
  });

  it('normalizes EvalSamplesCard alias keys, numeric target/prediction values, duplicate ids, and Errors only toggle', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <EvalSamplesCard
        item={{
          id: 'eval-edge-1',
          spaceId: 's1',
          runId: 'r1',
          kind: 'eval_samples',
          key: 'gsm8k_edge_cases',
          step: 10,
          recordedAt: '2026-12-08T00:00:00Z',
          payload: {
            samples: [
              { id: 'gsm_01', prompt: 'What is 6*7?', target: 42, prediction: 42, slice: 'arithmetic' },
              { id: 'gsm_01', question: 'What is 10+9?', expected: 19, output: 17, slice: 'unit_conv' },
              { sample_id: 'gsm_03', input: 'Empty pred test', groundTruth: 'yes', predicted: null },
            ],
          },
        }}
      />,
    );

    expect(screen.getByText('gsm8k_edge_cases (3 samples)')).toBeTruthy();

    const buttons = screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-expanded'));
    expect(buttons).toHaveLength(3);
    expect(buttons[0]?.getAttribute('aria-expanded')).toBe('false');
    expect(buttons[1]?.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(buttons[0]!);
    expect(buttons[0]?.getAttribute('aria-expanded')).toBe('true');
    expect(buttons[1]?.getAttribute('aria-expanded')).toBe('false');
    expect(buttons[2]?.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Errors only' }));
    const errorButtons = screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-expanded'));
    expect(errorButtons).toHaveLength(2);
    expect(consoleErrorSpy).not.toHaveBeenCalled();

    consoleErrorSpy.mockRestore();
  });

  it('prevents Escape stale-saves and Enter double-saves on inline editors', () => {
    const onRename = vi.fn();
    const run = {
      id: 'run-inline-1',
      spaceId: 's1',
      experimentId: 'e1',
      sweepId: null,
      protocolId: null,
      name: 'Original-Name',
      status: 'completed' as const,
      device: null,
      gitBranch: null,
      gitCommit: null,
      benchmarkName: 'mmlu',
      durationMs: 100,
      hyperparameters: {},
      summaryMetrics: {},
      notes: 'initial note',
      isStarred: false,
      isBaseline: false,
      isSota: false,
      createdById: 'u1',
      startedAt: '2026-12-07T00:00:00Z',
      finishedAt: '2026-12-07T00:01:00Z',
      deletedAt: null,
      createdAt: '2026-12-07T00:00:00Z',
      updatedAt: '2026-12-07T00:01:00Z',
    };

    render(
      <TooltipProvider>
        <InspectorHeader run={run} canEdit onRename={onRename} />
      </TooltipProvider>,
    );
    const nameInput = screen.getByLabelText('Run name');
    fireEvent.change(nameInput, { target: { value: 'Aborted-Edit' } });
    fireEvent.keyDown(nameInput, { key: 'Escape' });
    fireEvent.blur(nameInput);
    expect(onRename).not.toHaveBeenCalled();

    fireEvent.change(nameInput, { target: { value: 'Committed-Once' } });
    fireEvent.keyDown(nameInput, { key: 'Enter' });
    fireEvent.blur(nameInput);
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(onRename).toHaveBeenCalledWith('Committed-Once');

    const onSaveNotes = vi.fn();
    render(<NotesSection notes="initial note" canEdit onSaveNotes={onSaveNotes} />);
    const notesBox = screen.getByLabelText('Run research notes');
    fireEvent.change(notesBox, { target: { value: 'Discarded note' } });
    fireEvent.keyDown(notesBox, { key: 'Escape' });
    fireEvent.blur(notesBox);
    expect(onSaveNotes).not.toHaveBeenCalled();

    fireEvent.change(notesBox, { target: { value: 'Saved once note' } });
    fireEvent.keyDown(notesBox, { key: 'Enter', ctrlKey: true });
    fireEvent.blur(notesBox);
    expect(onSaveNotes).toHaveBeenCalledTimes(1);
    expect(onSaveNotes).toHaveBeenCalledWith('Saved once note');

    const onPatchRun = vi.fn();
    render(
      <dl>
        <OverviewGitAndBenchmarkFields run={run} editable labelClass="text-11" onPatchRun={onPatchRun} />
      </dl>,
    );
    const benchInput = screen.getByLabelText('Run benchmark dataset');
    fireEvent.change(benchInput, { target: { value: 'hellaswag' } });
    fireEvent.keyDown(benchInput, { key: 'Escape' });
    fireEvent.blur(benchInput);
    expect(onPatchRun).not.toHaveBeenCalled();
  });

  it('safely handles malformed diagnostic payloads, nested buttons, missing-metric sort, pagination empty state, and read-only TokenView columns', () => {
    render(
      <>
        <ConfusionMatrixCard
          item={{
            id: 'e-cm',
            spaceId: 's1',
            runId: 'r1',
            kind: 'confusion_matrix',
            key: 'cm_bad',
            step: 1,
            recordedAt: '2026-12-08T00:00:00Z',
            payload: {
              labels: ['a', 'b'],
              matrix: [[1, 2], null],
              summary: { accuracy: 0.5, macroF1: 'not-a-number' },
            },
          }}
        />
        <DiagnosticCurveCard
          item={{
            id: 'e-curve',
            spaceId: 's1',
            runId: 'r1',
            kind: 'roc_curve',
            key: 'roc_bad',
            step: 1,
            recordedAt: '2026-12-08T00:00:00Z',
            payload: { points: { invalid: true } },
          }}
        />
        <MediaStepCard
          item={{
            id: 'e-media',
            spaceId: 's1',
            runId: 'r1',
            kind: 'media_step',
            key: 'media_bad',
            step: 1,
            recordedAt: '2026-12-08T00:00:00Z',
            payload: { items: [{ url: 'https://example.com/img.png' }] },
          }}
        />
      </>,
    );
    expect(screen.getByText('cm_bad')).toBeTruthy();

    useExperimentsUIStore.getState().setCompareRunIds(['r1', 'r2']);
    render(
      <CompareRunTray
        comparedIds={['r1', 'r2']}
        availableRuns={[
          {
            id: 'r1',
            spaceId: 's1',
            experimentId: 'e1',
            sweepId: null,
            protocolId: null,
            name: 'Run-1',
            status: 'completed',
            device: null,
            gitBranch: null,
            gitCommit: null,
            durationMs: 100,
            hyperparameters: {},
            summaryMetrics: {},
            notes: null,
            isStarred: false,
            isBaseline: false,
            isSota: false,
            createdById: 'u1',
            startedAt: '2026-12-07T00:00:00Z',
            finishedAt: null,
            deletedAt: null,
            createdAt: '2026-12-07T00:00:00Z',
            updatedAt: '2026-12-07T00:00:00Z',
          },
          {
            id: 'r2',
            spaceId: 's1',
            experimentId: 'e1',
            sweepId: null,
            protocolId: null,
            name: 'Run-2',
            status: 'completed',
            device: null,
            gitBranch: null,
            gitCommit: null,
            durationMs: 200,
            hyperparameters: {},
            summaryMetrics: {},
            notes: null,
            isStarred: false,
            isBaseline: false,
            isSota: false,
            createdById: 'u1',
            startedAt: '2026-12-07T00:00:00Z',
            finishedAt: null,
            deletedAt: null,
            createdAt: '2026-12-07T00:00:00Z',
            updatedAt: '2026-12-07T00:00:00Z',
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByText('Add runs'));
    expect(document.querySelectorAll('button button')).toHaveLength(0);
    useExperimentsUIStore.getState().resetScopeSelection();

    const { container: matrixContainer } = render(
      <TooltipProvider>
        <CompareMetricMatrixTable
          rows={[
            {
              runId: 'r-miss',
              name: 'Run-Missing',
              isBaseline: false,
              isSota: false,
              metrics: {},
              deltas: {},
              changedParams: [],
              ablationFactor: undefined,
              isParetoOptimal: false,
            },
            {
              runId: 'r-ok',
              name: 'Run-Has-Loss',
              isBaseline: false,
              isSota: false,
              metrics: { loss: 0.25 },
              deltas: { loss: 0 },
              changedParams: [],
              ablationFactor: undefined,
              isParetoOptimal: false,
            },
          ]}
          metricKeys={['loss']}
          directions={{ loss: 'minimize' }}
          bestByMetric={{ loss: 0.25 }}
          excludedObjectives={[]}
          multiObjective={false}
          editedMetricsByRunId={{}}
          onFlipDirection={() => {}}
          onToggleParetoObjective={() => {}}
        />
      </TooltipProvider>,
    );
    const sortBtn = screen.getByTitle('Sort by metric column');
    fireEvent.click(sortBtn);
    const bodyRows = Array.from(matrixContainer.querySelectorAll('tbody tr'));
    expect(bodyRows[0]?.textContent).toContain('Run-Has-Loss');
    expect(bodyRows[1]?.textContent).toContain('Run-Missing');

    const { container: hiddenPaginationContainer } = render(
      <RunPaginationBar
        loadedCount={100}
        totalRuns={100}
        hasNextPage={false}
        isFetchingNextPage={false}
        onLoadMore={() => {}}
      />,
    );
    expect(hiddenPaginationContainer.firstChild).toBeNull();

    render(
      <RunPaginationBar
        loadedCount={100}
        totalRuns={250}
        hasNextPage
        isFetchingNextPage
        onLoadMore={() => {}}
      />,
    );
    const loadingBtn = screen.getByLabelText('Loading more runs');
    expect((loadingBtn as HTMLButtonElement).disabled).toBe(true);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(experimentKeys.tokens('sp-1'), [
      {
        id: 'tok-1',
        spaceId: 'sp-1',
        name: 'CI Token',
        prefix: 'flx_1234',
        lastUsedAt: null,
        createdAt: '2026-12-09T00:00:00Z',
      },
    ]);
    const { container: tokenContainer } = render(
      <QueryClientProvider client={qc}>
        <TokenView spaceId="sp-1" canEdit={false} />
      </QueryClientProvider>,
    );
    expect(tokenContainer.querySelectorAll('thead th')).toHaveLength(4);
    expect(tokenContainer.querySelectorAll('tbody tr:first-child td')).toHaveLength(4);
  });

  it('syncs unfocused inline drafts on realtime prop updates while preserving focused user edits', () => {
    const onSaveNotes = vi.fn();
    const { rerender: rerenderNotes } = render(
      <NotesSection notes="initial note" canEdit onSaveNotes={onSaveNotes} />,
    );
    const notesBox = screen.getByLabelText('Run research notes') as HTMLTextAreaElement;
    expect(notesBox.value).toBe('initial note');

    rerenderNotes(<NotesSection notes="realtime note" canEdit onSaveNotes={onSaveNotes} />);
    expect(notesBox.value).toBe('realtime note');

    fireEvent.focus(notesBox);
    fireEvent.change(notesBox, { target: { value: 'local typing' } });
    rerenderNotes(<NotesSection notes="concurrent update" canEdit onSaveNotes={onSaveNotes} />);
    expect(notesBox.value).toBe('local typing');

    const baseRun = {
      id: 'run-sync-1',
      spaceId: 'sp-1',
      experimentId: 'exp-1',
      sweepId: null,
      protocolId: null,
      name: 'initial-run',
      status: 'completed' as const,
      device: null,
      gitBranch: null,
      gitCommit: null,
      durationMs: 1200,
      hyperparameters: {},
      summaryMetrics: {},
      notes: null,
      isStarred: false,
      isBaseline: false,
      isSota: false,
      createdById: 'u1',
      startedAt: '2026-12-09T00:00:00Z',
      finishedAt: '2026-12-09T00:01:00Z',
      deletedAt: null,
      createdAt: '2026-12-09T00:00:00Z',
      updatedAt: '2026-12-09T00:01:00Z',
    };

    const { rerender: rerenderHeader } = render(
      <TooltipProvider>
        <InspectorHeader run={baseRun} canEdit onRename={vi.fn()} />
      </TooltipProvider>,
    );
    const nameInput = screen.getByLabelText('Run name') as HTMLInputElement;
    expect(nameInput.value).toBe('initial-run');

    rerenderHeader(
      <TooltipProvider>
        <InspectorHeader run={{ ...baseRun, name: 'remote-renamed-run' }} canEdit onRename={vi.fn()} />
      </TooltipProvider>,
    );
    expect(nameInput.value).toBe('remote-renamed-run');

    fireEvent.focus(nameInput);
    fireEvent.change(nameInput, { target: { value: 'editing-now' } });
    rerenderHeader(
      <TooltipProvider>
        <InspectorHeader run={{ ...baseRun, name: 'ignored-while-focused' }} canEdit onRename={vi.fn()} />
      </TooltipProvider>,
    );
    expect(nameInput.value).toBe('editing-now');
  });

  it('preserves TanStack Query invalidation prefixes on server-filtered artifact/sweep keys and searches CompareRunTray runs server-side', async () => {
    expect(experimentKeys.artifacts('sp-1', 'checkpoint', 'production').slice(0, 3)).toEqual(
      experimentKeys.artifactsPrefix('sp-1'),
    );
    expect(experimentKeys.artifacts('sp-1', 'checkpoint', 'production')).not.toEqual(
      experimentKeys.artifacts('sp-1', 'checkpoint', 'staging'),
    );
    expect(experimentKeys.sweeps('sp-1', 'bayesian').slice(0, 3)).toEqual(
      experimentKeys.sweeps('sp-1'),
    );

    const listSpy = vi.spyOn(runClient, 'list').mockResolvedValue({
      items: [
        {
          id: 'r-250',
          spaceId: 'sp-1',
          experimentId: 'exp-1',
          sweepId: null,
          protocolId: null,
          name: 'Run-250-Beyond-Cap',
          status: 'completed',
          device: 'A100',
          gitBranch: null,
          gitCommit: null,
          durationMs: 900,
          hyperparameters: {},
          summaryMetrics: {},
          notes: null,
          isStarred: false,
          isBaseline: false,
          isSota: false,
          createdById: 'u1',
          startedAt: '2026-12-09T00:00:00Z',
          finishedAt: '2026-12-09T00:01:00Z',
          deletedAt: null,
          createdAt: '2026-12-09T00:00:00Z',
          updatedAt: '2026-12-09T00:01:00Z',
        },
      ],
      total: 1,
    });

    try {
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      useExperimentsUIStore.getState().setCompareRunIds(['r-1']);

      render(
        <QueryClientProvider client={qc}>
          <CompareRunTray
            spaceId="sp-1"
            comparedIds={['r-1']}
            availableRuns={[
              {
                id: 'r-1',
                spaceId: 'sp-1',
                experimentId: 'exp-1',
                sweepId: null,
                protocolId: null,
                name: 'Run-1',
                status: 'completed',
                device: null,
                gitBranch: null,
                gitCommit: null,
                durationMs: 100,
                hyperparameters: {},
                summaryMetrics: {},
                notes: null,
                isStarred: false,
                isBaseline: false,
                isSota: false,
                createdById: 'u1',
                startedAt: '2026-12-09T00:00:00Z',
                finishedAt: null,
                deletedAt: null,
                createdAt: '2026-12-09T00:00:00Z',
                updatedAt: '2026-12-09T00:00:00Z',
              },
            ]}
          />
        </QueryClientProvider>,
      );

      fireEvent.click(screen.getByText('Add runs'));
      const searchInput = screen.getByLabelText('Search runs to compare');
      fireEvent.change(searchInput, { target: { value: 'Run-250' } });

      await waitFor(
        () => {
          expect(listSpy).toHaveBeenCalledWith(
            'sp-1',
            expect.objectContaining({ trashed: false, search: 'Run-250' }),
          );
          expect(screen.getByText('Run-250-Beyond-Cap')).toBeTruthy();
        },
        { timeout: 3000 },
      );

      fireEvent.click(screen.getByText('Run-250-Beyond-Cap'));
      expect(useExperimentsUIStore.getState().compareRunIds).toEqual(['r-1', 'r-250']);
    } finally {
      useExperimentsUIStore.getState().resetScopeSelection();
      listSpy.mockRestore();
    }
  });
});
