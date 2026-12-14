import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import {
  EXPERIMENTS_SOCKET_EVENTS,
  applyExperimentsRunStreamToCache,
  applyExperimentsSpaceEventToCache,
} from '@/features/experiments/core/coordinator/realtime.coordinator';
import {
  mergePointsIntoMetricsMatrix,
  mergeStreamLogEntries,
  mergeStreamMetricPoints,
  patchRunInListResponse,
  removeRunFromListResponse,
  type RealtimeMetricsMatrixCache,
} from '@/features/experiments/domain/realtime.domain';
import { experimentKeys } from '@/features/experiments/sdk/keys';
import type {
  ExperimentRunItem,
  MetricPointItem,
  RunListResponse,
  RunLogItem,
} from '@/features/experiments/types/run.types';

const makeRun = (overrides: Partial<ExperimentRunItem> = {}): ExperimentRunItem => ({
  id: 'run-1',
  spaceId: 'sp-1',
  experimentId: 'exp-1',
  sweepId: null,
  protocolId: null,
  name: 'ViT-Base',
  status: 'running',
  device: 'A100',
  gitBranch: 'main',
  gitCommit: '1234abc',
  durationMs: null,
  hyperparameters: { lr: 0.001 },
  summaryMetrics: { loss: 0.8 },
  isStalled: true,
  notes: null,
  isStarred: false,
  isBaseline: false,
  isSota: false,
  createdById: 'u-1',
  startedAt: '2026-12-09T00:00:00Z',
  finishedAt: null,
  deletedAt: null,
  createdAt: '2026-12-09T00:00:00Z',
  updatedAt: '2026-12-09T00:00:00Z',
  ...overrides,
});

describe('Experiments Frontend 2-Level Realtime Domain & Cache Adapter', () => {
  it('deduplicates, orders, and caps live streamed metric points and console logs', () => {
    const initialMetrics: MetricPointItem[] = [
      {
        id: 'm1',
        runId: 'run-1',
        key: 'loss',
        step: 1,
        value: 0.9,
        recordedAt: '2026-12-09T00:00:01Z',
      },
    ];

    const mergedMetrics = mergeStreamMetricPoints(initialMetrics, 'run-1', [
      { key: 'loss', step: 3, value: 0.45 },
      { key: 'loss', step: 2, value: 0.65 },
      { key: 'loss', step: 1, value: 0.88 }, // update duplicate step
      { key: 'acc', step: 2, value: 0.82 },
    ]);

    expect(
      mergedMetrics.map((m) => ({ key: m.key, step: m.step, value: m.value })),
    ).toEqual([
      { key: 'loss', step: 1, value: 0.88 },
      { key: 'acc', step: 2, value: 0.82 },
      { key: 'loss', step: 2, value: 0.65 },
      { key: 'loss', step: 3, value: 0.45 },
    ]);

    const initialLogs: RunLogItem[] = [
      {
        id: 'l1',
        runId: 'run-1',
        seq: 1,
        level: 'info',
        message: 'boot',
        createdAt: '2026-12-09T00:00:00Z',
      },
    ];
    const mergedLogs = mergeStreamLogEntries(initialLogs, 'run-1', [
      { seq: 3, level: 'warn', message: 'lr decay' },
      { seq: 2, level: 'info', message: 'step 100' },
    ]);
    expect(mergedLogs.map((l) => l.seq)).toEqual([1, 2, 3]);
    expect(mergedLogs[2].message).toBe('lr decay');
  });

  it('merges streamed metric points into multi-run Compare MetricsMatrix cache', () => {
    const matrix: RealtimeMetricsMatrixCache = {
      runIds: ['run-1', 'run-2'],
      metricKeys: ['loss'],
      steps: [{ step: 1, values: { 'run-1': { loss: 0.9 } } }],
      summaries: {
        'run-1': {
          loss: { min: 0.9, max: 0.9, lastValue: 0.9, lastStep: 1, count: 1 },
        },
        'run-2': {},
      },
    };

    const next = mergePointsIntoMetricsMatrix(matrix, 'run-1', [
      { key: 'loss', step: 2, value: 0.5 },
      { key: 'val_acc', step: 2, value: 0.91 },
    ]);

    expect(next?.metricKeys).toEqual(['loss', 'val_acc']);
    expect(next?.steps).toHaveLength(2);
    expect(next?.steps[1]).toEqual({
      step: 2,
      values: { 'run-1': { loss: 0.5, val_acc: 0.91 } },
    });
    expect(next?.summaries['run-1'].loss).toEqual({
      min: 0.5,
      max: 0.9,
      lastValue: 0.5,
      lastStep: 2,
      count: 2,
    });
  });

  it('patches Level-1 space events and Level-2 run stream events directly into TanStack QueryClient cache', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const listKey = experimentKeys.runs('sp-1', 'default');
    const metricsKey = experimentKeys.runMetrics('sp-1', 'run-1', 500);
    const logsKey = experimentKeys.runLogs('sp-1', 'run-1', 'all');

    qc.setQueryData<RunListResponse>(listKey, {
      items: [makeRun()],
      total: 1,
    });
    qc.setQueryData<MetricPointItem[]>(metricsKey, []);
    qc.setQueryData<RunLogItem[]>(logsKey, []);

    const scheduled = new Set<string>();
    const scheduleInvalidate = vi.fn((target: string) => {
      scheduled.add(target);
    });

    // Level-1 heartbeat clears stalled flag immediately in-place
    applyExperimentsSpaceEventToCache(
      qc,
      'sp-1',
      EXPERIMENTS_SOCKET_EVENTS.RUN_HEARTBEAT,
      {
        spaceId: 'sp-1',
        runId: 'run-1',
        lastHeartbeatAt: '2026-12-09T01:00:00Z',
      },
      scheduleInvalidate,
    );
    expect(qc.getQueryData<RunListResponse>(listKey)?.items[0]).toMatchObject({
      isStalled: false,
      lastHeartbeatAt: '2026-12-09T01:00:00Z',
    });

    // Level-2 metric stream appends curve points & updates summaryMetrics in run table
    applyExperimentsRunStreamToCache(
      qc,
      'sp-1',
      EXPERIMENTS_SOCKET_EVENTS.RUN_METRICS,
      {
        spaceId: 'sp-1',
        runId: 'run-1',
        points: [{ key: 'loss', step: 10, value: 0.24 }],
      },
    );
    expect(qc.getQueryData<MetricPointItem[]>(metricsKey)).toHaveLength(1);
    expect(
      qc.getQueryData<RunListResponse>(listKey)?.items[0].summaryMetrics.loss,
    ).toBe(0.24);

    // Level-2 log stream appends console logs
    applyExperimentsRunStreamToCache(
      qc,
      'sp-1',
      EXPERIMENTS_SOCKET_EVENTS.RUN_LOGS,
      {
        spaceId: 'sp-1',
        runId: 'run-1',
        entries: [{ seq: 1, level: 'info', message: 'Epoch 10 done' }],
      },
    );
    expect(qc.getQueryData<RunLogItem[]>(logsKey)).toHaveLength(1);

    // Level-1 run_updated patches status
    applyExperimentsSpaceEventToCache(
      qc,
      'sp-1',
      EXPERIMENTS_SOCKET_EVENTS.RUN_UPDATED,
      {
        spaceId: 'sp-1',
        runId: 'run-1',
        run: makeRun({ status: 'completed', durationMs: 4200 }),
      },
      scheduleInvalidate,
    );
    expect(qc.getQueryData<RunListResponse>(listKey)?.items[0].status).toBe(
      'completed',
    );
    expect(scheduled.has('runs')).toBe(true);

    // Level-1 run_deleted removes run from list immediately
    const patchedList = patchRunInListResponse(
      qc.getQueryData<RunListResponse>(listKey),
      'run-1',
      (r) => ({ ...r, isStarred: true }),
    );
    expect(patchedList?.items[0].isStarred).toBe(true);
    const afterRemove = removeRunFromListResponse(patchedList, 'run-1');
    expect(afterRemove?.items).toHaveLength(0);
    expect(afterRemove?.total).toBe(0);
  });

  it('guards cross-space cache updates, unhydrated log caches, out-of-order steps, and runById deletion', () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const listKey = experimentKeys.runs('sp-1', 'default');
    const detailKey = experimentKeys.runById('sp-1', 'run-1');
    const unhydratedLogsKey = experimentKeys.runLogs('sp-1', 'run-1', 'all');

    qc.setQueryData<RunListResponse>(listKey, {
      items: [makeRun({ summaryMetrics: { loss: 0.8 } })],
      total: 1,
    });
    qc.setQueryData<ExperimentRunItem>(detailKey, makeRun({ summaryMetrics: { loss: 0.8 } }));

    const scheduleInvalidate = vi.fn();

    // Cross-space events must be ignored
    applyExperimentsSpaceEventToCache(
      qc,
      'sp-1',
      EXPERIMENTS_SOCKET_EVENTS.RUN_HEARTBEAT,
      { spaceId: 'sp-other', runId: 'run-1', lastHeartbeatAt: '2026-12-10T00:00:00Z' },
      scheduleInvalidate,
    );
    expect(qc.getQueryData<ExperimentRunItem>(detailKey)?.isStalled).toBe(true);
    expect(scheduleInvalidate).not.toHaveBeenCalled();

    // Unhydrated runLogs cache must remain undefined when stream log events arrive
    applyExperimentsRunStreamToCache(qc, 'sp-1', EXPERIMENTS_SOCKET_EVENTS.RUN_LOGS, {
      spaceId: 'sp-1',
      runId: 'run-1',
      entries: [{ seq: 99, level: 'info', message: 'tail-only' }],
    });
    expect(qc.getQueryData<RunLogItem[]>(unhydratedLogsKey)).toBeUndefined();

    // Out-of-order metric points keep highest step in summaryMetrics
    applyExperimentsRunStreamToCache(qc, 'sp-1', EXPERIMENTS_SOCKET_EVENTS.RUN_METRICS, {
      spaceId: 'sp-1',
      runId: 'run-1',
      points: [
        { key: 'loss', step: 10, value: 0.15 },
        { key: 'loss', step: 2, value: 0.72 },
      ],
    });
    expect(qc.getQueryData<ExperimentRunItem>(detailKey)?.summaryMetrics.loss).toBe(0.15);

    // Overwriting an existing step in metrics matrix does not inflate count and updates extrema
    const matrix: RealtimeMetricsMatrixCache = {
      runIds: ['run-1'],
      metricKeys: ['loss'],
      steps: [{ step: 1, values: { 'run-1': { loss: 0.9 } } }],
      summaries: {
        'run-1': {
          loss: { min: 0.9, max: 0.9, lastValue: 0.9, lastStep: 1, count: 1 },
        },
      },
    };
    const updatedMatrix = mergePointsIntoMetricsMatrix(matrix, 'run-1', [
      { key: 'loss', step: 1, value: 0.4 },
    ]);
    expect(updatedMatrix?.summaries['run-1'].loss).toEqual({
      min: 0.4,
      max: 0.4,
      lastValue: 0.4,
      lastStep: 1,
      count: 1,
    });

    // RUN_DELETED removes cached runById entry as well as list row
    applyExperimentsSpaceEventToCache(
      qc,
      'sp-1',
      EXPERIMENTS_SOCKET_EVENTS.RUN_DELETED,
      { spaceId: 'sp-1', runId: 'run-1' },
      scheduleInvalidate,
    );
    expect(qc.getQueryData<ExperimentRunItem>(detailKey)).toBeUndefined();
    expect(qc.getQueryData<RunListResponse>(listKey)?.items).toHaveLength(0);
  });
});
