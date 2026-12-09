'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  mergePointsIntoMetricsMatrix,
  mergeStreamLogEntries,
  mergeStreamMetricPoints,
  patchRunInListResponse,
  removeRunFromListResponse,
  type IncomingRealtimeLogEntry,
  type IncomingRealtimeMetricPoint,
  type RealtimeMetricsMatrixCache,
} from '../../domain/realtime.domain';
import { experimentKeys } from '../../sdk/keys';
import type {
  ExperimentRunItem,
  MetricPointItem,
  RunListResponse,
  RunLogItem,
} from '../../types/run.types';
import {
  EXPERIMENTS_SOCKET_EVENTS,
  acquireExperimentsSocket,
  releaseExperimentsSocket,
} from '../adapters/realtime.adapter';

export { EXPERIMENTS_SOCKET_EVENTS };

export type SpaceInvalidationTarget =
  | 'runs'
  | 'groups'
  | 'sweeps'
  | 'artifacts'
  | 'protocols'
  | 'capsules';

const INVALIDATION_DEBOUNCE_MS = 200;

function isObjectRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null;
}

function isExperimentRunItem(val: unknown): val is ExperimentRunItem {
  return (
    isObjectRecord(val) &&
    typeof val.id === 'string' &&
    typeof val.spaceId === 'string' &&
    typeof val.experimentId === 'string' &&
    typeof val.name === 'string' &&
    typeof val.status === 'string'
  );
}

export function applyExperimentsSpaceEventToCache(
  queryClient: QueryClient,
  spaceId: string,
  event: string,
  payload: unknown,
  scheduleInvalidate: (target: SpaceInvalidationTarget) => void,
): void {
  const record = isObjectRecord(payload) ? payload : {};

  if (event === EXPERIMENTS_SOCKET_EVENTS.GROUP_CHANGED) {
    scheduleInvalidate('groups');
    scheduleInvalidate('runs');
    return;
  }

  if (event === EXPERIMENTS_SOCKET_EVENTS.RUN_CREATED) {
    scheduleInvalidate('runs');
    scheduleInvalidate('groups');
    if (typeof record.sweepId === 'string' && record.sweepId) {
      scheduleInvalidate('sweeps');
    }
    return;
  }

  if (event === EXPERIMENTS_SOCKET_EVENTS.RUN_UPDATED) {
    const runId = typeof record.runId === 'string' ? record.runId : null;
    const updatedRun = isExperimentRunItem(record.run) ? record.run : null;

    if (runId && updatedRun) {
      queryClient.setQueriesData<RunListResponse>(
        { queryKey: experimentKeys.runsPrefix(spaceId) },
        (old) =>
          patchRunInListResponse(old, runId, (prev) => ({
            ...prev,
            ...updatedRun,
            experiment: updatedRun.experiment ?? prev.experiment,
            artifacts: updatedRun.artifacts ?? prev.artifacts,
          })),
      );
      queryClient.setQueryData<ExperimentRunItem>(
        experimentKeys.runById(spaceId, runId),
        (prev) => (prev ? { ...prev, ...updatedRun } : updatedRun),
      );
    }

    scheduleInvalidate('runs');
    if (typeof record.sweepId === 'string' && record.sweepId) {
      scheduleInvalidate('sweeps');
    }
    return;
  }

  if (event === EXPERIMENTS_SOCKET_EVENTS.RUN_DELETED) {
    const runId = typeof record.runId === 'string' ? record.runId : null;
    if (runId) {
      queryClient.setQueriesData<RunListResponse>(
        { queryKey: experimentKeys.runsPrefix(spaceId) },
        (old) => removeRunFromListResponse(old, runId),
      );
    }
    scheduleInvalidate('runs');
    scheduleInvalidate('groups');
    return;
  }

  if (event === EXPERIMENTS_SOCKET_EVENTS.RUN_HEARTBEAT) {
    const runId = typeof record.runId === 'string' ? record.runId : null;
    const lastHeartbeatAt =
      typeof record.lastHeartbeatAt === 'string'
        ? record.lastHeartbeatAt
        : new Date().toISOString();
    if (!runId) return;

    queryClient.setQueriesData<RunListResponse>(
      { queryKey: experimentKeys.runsPrefix(spaceId) },
      (old) =>
        patchRunInListResponse(old, runId, (prev) => ({
          ...prev,
          lastHeartbeatAt,
          isStalled: false,
        })),
    );
    queryClient.setQueryData<ExperimentRunItem>(
      experimentKeys.runById(spaceId, runId),
      (prev) => (prev ? { ...prev, lastHeartbeatAt, isStalled: false } : prev),
    );
    return;
  }

  if (event === EXPERIMENTS_SOCKET_EVENTS.SWEEP_CHANGED) {
    scheduleInvalidate('sweeps');
    scheduleInvalidate('runs');
    return;
  }

  if (event === EXPERIMENTS_SOCKET_EVENTS.ARTIFACT_CHANGED) {
    scheduleInvalidate('artifacts');
    if (typeof record.runId === 'string' && record.runId) {
      scheduleInvalidate('runs');
    }
    return;
  }

  if (event === EXPERIMENTS_SOCKET_EVENTS.PROTOCOL_CHANGED) {
    scheduleInvalidate('protocols');
    return;
  }

  if (event === EXPERIMENTS_SOCKET_EVENTS.CAPSULE_CHANGED) {
    scheduleInvalidate('capsules');
  }
}

export function applyExperimentsRunStreamToCache(
  queryClient: QueryClient,
  spaceId: string,
  event: string,
  payload: unknown,
): void {
  if (!isObjectRecord(payload)) return;
  const runId = typeof payload.runId === 'string' ? payload.runId : null;
  if (!runId) return;

  if (event === EXPERIMENTS_SOCKET_EVENTS.RUN_METRICS) {
    const points = Array.isArray(payload.points)
      ? (payload.points as IncomingRealtimeMetricPoint[])
      : [];
    const overflow = payload.overflow === true;

    if (points.length > 0) {
      queryClient.setQueriesData<MetricPointItem[]>(
        { queryKey: experimentKeys.runMetricsPrefix(spaceId, runId) },
        (old) => mergeStreamMetricPoints(old, runId, points),
      );

      queryClient.setQueriesData<RealtimeMetricsMatrixCache>(
        { queryKey: ['experiments', spaceId, 'compare-matrix'] },
        (old) => mergePointsIntoMetricsMatrix(old, runId, points),
      );

      const latestByKey: Record<string, number> = {};
      for (const pt of points) {
        if (pt && typeof pt.key === 'string' && Number.isFinite(pt.value)) {
          latestByKey[pt.key] = pt.value;
        }
      }
      if (Object.keys(latestByKey).length > 0) {
        queryClient.setQueriesData<RunListResponse>(
          { queryKey: experimentKeys.runsPrefix(spaceId) },
          (old) =>
            patchRunInListResponse(old, runId, (prev) => ({
              ...prev,
              lastHeartbeatAt: new Date().toISOString(),
              isStalled: false,
              summaryMetrics: {
                ...(prev.summaryMetrics ?? {}),
                ...latestByKey,
              },
            })),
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
      ? (payload.entries as IncomingRealtimeLogEntry[])
      : [];
    const overflow = payload.overflow === true;

    if (entries.length > 0) {
      queryClient.setQueryData<RunLogItem[]>(
        experimentKeys.runLogs(spaceId, runId, 'all'),
        (old) => mergeStreamLogEntries(old, runId, entries),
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
      queryKey: ['experiments', spaceId, 'runs', runId, 'evaluations'],
      refetchType: 'active',
    });
  }
}

export function useExperimentsSpaceRealtimeCoordinator(options: {
  spaceId: string | null;
  enabled?: boolean;
  onAccessRevoked?: () => void;
}): void {
  const { spaceId, enabled = true, onAccessRevoked } = options;
  const queryClient = useQueryClient();
  const revokedCallbackRef = useRef(onAccessRevoked);

  useEffect(() => {
    revokedCallbackRef.current = onAccessRevoked;
  }, [onAccessRevoked]);

  useEffect(() => {
    if (!enabled || !spaceId || typeof window === 'undefined') {
      return undefined;
    }

    const socket = acquireExperimentsSocket();
    const pendingTargets = new Set<SpaceInvalidationTarget>();
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const invalidateMap: Record<SpaceInvalidationTarget, ReadonlyArray<readonly unknown[]>> = {
      runs: [
        experimentKeys.runsPrefix(spaceId),
        experimentKeys.runFacetsPrefix(spaceId),
        ['experiments', spaceId, 'compare'],
      ],
      groups: [['experiments', spaceId, 'groups']],
      sweeps: [experimentKeys.sweeps(spaceId)],
      artifacts: [['experiments', spaceId, 'artifacts']],
      protocols: [experimentKeys.protocols(spaceId)],
      capsules: [experimentKeys.capsules(spaceId)],
    };

    const flushInvalidations = () => {
      debounceTimer = null;
      const targets = Array.from(pendingTargets);
      pendingTargets.clear();
      for (const target of targets) {
        for (const queryKey of invalidateMap[target]) {
          void queryClient.invalidateQueries({ queryKey, refetchType: 'active' });
        }
      }
    };

    const scheduleInvalidate = (target: SpaceInvalidationTarget) => {
      pendingTargets.add(target);
      if (!debounceTimer) {
        debounceTimer = setTimeout(flushInvalidations, INVALIDATION_DEBOUNCE_MS);
      }
    };

    const joinSpace = () => {
      socket.emit(EXPERIMENTS_SOCKET_EVENTS.JOIN_SPACE, { spaceId });
    };

    const spaceEvents = [
      EXPERIMENTS_SOCKET_EVENTS.GROUP_CHANGED,
      EXPERIMENTS_SOCKET_EVENTS.RUN_CREATED,
      EXPERIMENTS_SOCKET_EVENTS.RUN_UPDATED,
      EXPERIMENTS_SOCKET_EVENTS.RUN_DELETED,
      EXPERIMENTS_SOCKET_EVENTS.RUN_HEARTBEAT,
      EXPERIMENTS_SOCKET_EVENTS.SWEEP_CHANGED,
      EXPERIMENTS_SOCKET_EVENTS.ARTIFACT_CHANGED,
      EXPERIMENTS_SOCKET_EVENTS.PROTOCOL_CHANGED,
      EXPERIMENTS_SOCKET_EVENTS.CAPSULE_CHANGED,
    ] as const;

    const handlers = new Map<string, (payload: unknown) => void>();
    for (const evt of spaceEvents) {
      const fn = (payload: unknown) => {
        applyExperimentsSpaceEventToCache(
          queryClient,
          spaceId,
          evt,
          payload,
          scheduleInvalidate,
        );
      };
      handlers.set(evt, fn);
      socket.on(evt, fn);
    }

    const handleAccessRevoked = (payload?: { spaceId?: string; projectId?: string }) => {
      if (
        payload?.spaceId &&
        payload.spaceId !== spaceId &&
        payload?.projectId !== spaceId
      ) {
        return;
      }
      if (socket.connected) {
        socket.emit(EXPERIMENTS_SOCKET_EVENTS.LEAVE_SPACE, { spaceId });
      }
      revokedCallbackRef.current?.();
    };

    socket.on('connect', joinSpace);
    socket.on(EXPERIMENTS_SOCKET_EVENTS.ACCESS_REVOKED, handleAccessRevoked);

    if (socket.connected) {
      joinSpace();
    }

    return () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      socket.off('connect', joinSpace);
      socket.off(EXPERIMENTS_SOCKET_EVENTS.ACCESS_REVOKED, handleAccessRevoked);
      for (const [evt, fn] of handlers.entries()) {
        socket.off(evt, fn);
      }
      if (socket.connected) {
        socket.emit(EXPERIMENTS_SOCKET_EVENTS.LEAVE_SPACE, { spaceId });
      }
      releaseExperimentsSocket();
    };
  }, [spaceId, enabled, queryClient]);
}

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

    const joinRuns = () => {
      for (const runId of targetRunIds) {
        socket.emit(EXPERIMENTS_SOCKET_EVENTS.JOIN_RUN, { spaceId, runId });
      }
    };

    const makeStreamHandler = (evt: string) => (payload: unknown) => {
      if (!isObjectRecord(payload) || typeof payload.runId !== 'string') return;
      if (!targetSet.has(payload.runId)) return;
      applyExperimentsRunStreamToCache(queryClient, spaceId, evt, payload);
    };

    const handleMetrics = makeStreamHandler(EXPERIMENTS_SOCKET_EVENTS.RUN_METRICS);
    const handleLogs = makeStreamHandler(EXPERIMENTS_SOCKET_EVENTS.RUN_LOGS);
    const handleEvals = makeStreamHandler(EXPERIMENTS_SOCKET_EVENTS.RUN_EVALUATIONS);

    socket.on('connect', joinRuns);
    socket.on(EXPERIMENTS_SOCKET_EVENTS.RUN_METRICS, handleMetrics);
    socket.on(EXPERIMENTS_SOCKET_EVENTS.RUN_LOGS, handleLogs);
    socket.on(EXPERIMENTS_SOCKET_EVENTS.RUN_EVALUATIONS, handleEvals);

    if (socket.connected) joinRuns();

    return () => {
      socket.off('connect', joinRuns);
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
