'use client';

import { useEffect } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  mergePointsIntoMetricsMatrix,
  mergeStreamLogEntries,
  mergeStreamMetricPoints,
  patchRunInListResponse,
  type IncomingRealtimeLogEntry,
  type IncomingRealtimeMetricPoint,
  type RealtimeMetricsMatrixCache,
} from '../../domain/realtime.domain';
import { experimentKeys } from '../../sdk/keys';
import type {
  ExperimentRunItem,
  MetricPointItem,
  RunListCacheData,
  RunLogItem,
} from '../../types/run.types';
import {
  EXPERIMENTS_SOCKET_EVENTS,
  acquireExperimentsSocket,
  releaseExperimentsSocket,
} from '../adapters/realtime.adapter';

export function isObjectRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null;
}

function isIncomingMetricPoint(val: unknown): val is IncomingRealtimeMetricPoint {
  return (
    isObjectRecord(val) &&
    typeof val.key === 'string' &&
    typeof val.step === 'number' &&
    Number.isFinite(val.step) &&
    typeof val.value === 'number' &&
    Number.isFinite(val.value)
  );
}

function isIncomingLogEntry(val: unknown): val is IncomingRealtimeLogEntry {
  return (
    isObjectRecord(val) &&
    typeof val.seq === 'number' &&
    Number.isFinite(val.seq) &&
    typeof val.message === 'string' &&
    (val.level === undefined || typeof val.level === 'string')
  );
}

/**
 * Applies incoming run telemetry stream events (`RUN_METRICS`, `RUN_LOGS`, `RUN_EVALUATIONS`)
 * into the React Query caches for metrics, logs, matrices, and run summaries.
 */
export function applyExperimentsRunStreamToCache(
  queryClient: QueryClient,
  spaceId: string,
  event: string,
  payload: unknown,
): void {
  if (!isObjectRecord(payload)) return;
  if (typeof payload.spaceId === 'string' && payload.spaceId && payload.spaceId !== spaceId) {
    return;
  }
  const runId = typeof payload.runId === 'string' ? payload.runId : null;
  if (!runId) return;

  if (event === EXPERIMENTS_SOCKET_EVENTS.RUN_METRICS) {
    const points = Array.isArray(payload.points)
      ? payload.points.filter(isIncomingMetricPoint)
      : [];
    const overflow = payload.overflow === true;

    if (points.length > 0) {
      queryClient.setQueriesData<MetricPointItem[]>(
        { queryKey: experimentKeys.runMetricsPrefix(spaceId, runId) },
        (old) => mergeStreamMetricPoints(old, runId, points),
      );

      queryClient.setQueriesData<RealtimeMetricsMatrixCache>(
        { queryKey: experimentKeys.compareMatrixPrefix(spaceId) },
        (old) => mergePointsIntoMetricsMatrix(old, runId, points),
      );

      const latestByKey: Record<string, number> = {};
      const latestStepByKey: Record<string, number> = {};
      for (const pt of points) {
        const prevStep = latestStepByKey[pt.key] ?? -Infinity;
        if (pt.step >= prevStep) {
          latestStepByKey[pt.key] = pt.step;
          latestByKey[pt.key] = pt.value;
        }
      }
      if (Object.keys(latestByKey).length > 0) {
        const nowIso = new Date().toISOString();
        queryClient.setQueriesData<RunListCacheData>(
          { queryKey: experimentKeys.runsPrefix(spaceId) },
          (old) =>
            patchRunInListResponse(old, runId, (prev) => ({
              ...prev,
              lastHeartbeatAt: nowIso,
              isStalled: false,
              summaryMetrics: {
                ...(prev.summaryMetrics ?? {}),
                ...latestByKey,
              },
            })),
        );
        queryClient.setQueryData<ExperimentRunItem>(
          experimentKeys.runById(spaceId, runId),
          (prev) =>
            prev
              ? {
                  ...prev,
                  lastHeartbeatAt: nowIso,
                  isStalled: false,
                  summaryMetrics: {
                    ...(prev.summaryMetrics ?? {}),
                    ...latestByKey,
                  },
                }
              : prev,
        );
      }
    }

    if (overflow) {
      void queryClient.invalidateQueries({
        queryKey: experimentKeys.runMetricsPrefix(spaceId, runId),
        refetchType: 'active',
      });
    }
    return;
  }

  if (event === EXPERIMENTS_SOCKET_EVENTS.RUN_LOGS) {
    const entries = Array.isArray(payload.entries)
      ? payload.entries.filter(isIncomingLogEntry)
      : [];
    const overflow = payload.overflow === true;

    if (entries.length > 0) {
      queryClient.setQueryData<RunLogItem[]>(
        experimentKeys.runLogs(spaceId, runId, 'all'),
        (old) => (old === undefined ? undefined : mergeStreamLogEntries(old, runId, entries)),
      );
      void queryClient.invalidateQueries({
        queryKey: experimentKeys.runLogsPrefix(spaceId, runId),
        predicate: (q) => q.queryKey[5] !== 'all',
        refetchType: 'active',
      });
    }

    if (overflow) {
      void queryClient.invalidateQueries({
        queryKey: experimentKeys.runLogsPrefix(spaceId, runId),
        refetchType: 'active',
      });
    }
    return;
  }

  if (event === EXPERIMENTS_SOCKET_EVENTS.RUN_EVALUATIONS) {
    void queryClient.invalidateQueries({
      queryKey: experimentKeys.runEvaluationsPrefix(spaceId, runId),
      refetchType: 'active',
    });
  }
}

/**
 * Subscribes to run-level telemetry Socket.IO rooms for the requested run IDs.
 */
export function useExperimentRunStreamsRealtimeCoordinator(
  spaceId: string | null,
  runIds: readonly string[],
  enabled = true,
): void {
  const queryClient = useQueryClient();
  const normalizedIdsKey = [...new Set(runIds.filter(Boolean))].sort().join(',');

  useEffect(() => {
    if (
      !enabled ||
      !spaceId ||
      !normalizedIdsKey ||
      typeof window === 'undefined'
    ) {
      return undefined;
    }

    const targetRunIds = normalizedIdsKey.split(',').filter(Boolean);
    if (targetRunIds.length === 0) return undefined;

    const targetSet = new Set(targetRunIds);
    const socket = acquireExperimentsSocket();

    let hasConnectedOnce = socket.connected;

    const joinRuns = (isReconnect = false) => {
      for (const runId of targetRunIds) {
        socket.emit(EXPERIMENTS_SOCKET_EVENTS.JOIN_RUN, { spaceId, runId });
        if (isReconnect) {
          void queryClient.invalidateQueries({
            queryKey: experimentKeys.runMetricsPrefix(spaceId, runId),
            refetchType: 'active',
          });
          void queryClient.invalidateQueries({
            queryKey: experimentKeys.runLogsPrefix(spaceId, runId),
            refetchType: 'active',
          });
          void queryClient.invalidateQueries({
            queryKey: experimentKeys.runEvaluationsPrefix(spaceId, runId),
            refetchType: 'active',
          });
        }
      }
      hasConnectedOnce = true;
    };

    const handleConnect = () => {
      joinRuns(hasConnectedOnce);
    };

    const makeStreamHandler = (evt: string) => (payload: unknown) => {
      if (!isObjectRecord(payload) || typeof payload.runId !== 'string') return;
      if (!targetSet.has(payload.runId)) return;
      applyExperimentsRunStreamToCache(queryClient, spaceId, evt, payload);
    };

    const handleMetrics = makeStreamHandler(EXPERIMENTS_SOCKET_EVENTS.RUN_METRICS);
    const handleLogs = makeStreamHandler(EXPERIMENTS_SOCKET_EVENTS.RUN_LOGS);
    const handleEvals = makeStreamHandler(EXPERIMENTS_SOCKET_EVENTS.RUN_EVALUATIONS);

    socket.on('connect', handleConnect);
    socket.on(EXPERIMENTS_SOCKET_EVENTS.RUN_METRICS, handleMetrics);
    socket.on(EXPERIMENTS_SOCKET_EVENTS.RUN_LOGS, handleLogs);
    socket.on(EXPERIMENTS_SOCKET_EVENTS.RUN_EVALUATIONS, handleEvals);

    if (socket.connected) joinRuns(false);

    return () => {
      socket.off('connect', handleConnect);
      socket.off(EXPERIMENTS_SOCKET_EVENTS.RUN_METRICS, handleMetrics);
      socket.off(EXPERIMENTS_SOCKET_EVENTS.RUN_LOGS, handleLogs);
      socket.off(EXPERIMENTS_SOCKET_EVENTS.RUN_EVALUATIONS, handleEvals);
      if (socket.connected) {
        for (const runId of targetRunIds) {
          socket.emit(EXPERIMENTS_SOCKET_EVENTS.LEAVE_RUN, { spaceId, runId });
        }
      }
      releaseExperimentsSocket();
    };
  }, [spaceId, normalizedIdsKey, enabled, queryClient]);
}
