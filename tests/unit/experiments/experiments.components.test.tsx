import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArtifactLineageGraph } from '@/features/experiments/subsystems/artifacts/ui/ArtifactLineageGraph';
import { CompareMetricMatrixTable } from '@/features/experiments/subsystems/comparison/ui/CompareMetricMatrixTable';
import { CompareRunTray } from '@/features/experiments/subsystems/comparison/ui/CompareRunTray';
import { useExperimentsUIStore } from '@/features/experiments/core/store/ui.store';
import { RunPaginationBar } from '@/features/experiments/ui/runs/RunPaginationBar';
import { RunTableHeader } from '@/features/experiments/ui/runs/RunTableHeader';
import { EvalSamplesCard } from '@/features/experiments/ui/inspector/DiagnosticsCards';
import { LogsSection } from '@/features/experiments/ui/inspector/LogsSection';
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

    const onPageChange = vi.fn();
    const onSizeChange = vi.fn();
    render(
      <RunPaginationBar
        totalRuns={250}
        currentCount={100}
        pageIndex={1}
        pageSize={100}
        onPageIndexChange={onPageChange}
        onPageSizeChange={onSizeChange}
      />,
    );
    const nextBtn = screen.getByLabelText('Next page');
    fireEvent.click(nextBtn);
    expect(onPageChange).toHaveBeenCalledWith(2);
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
      projectId: null,
      label: 'Personal',
    });
    const projectTabs = defaultSearchRegistry.getTabsForSpace({
      kind: 'project',
      projectId: 'proj-1',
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
});
