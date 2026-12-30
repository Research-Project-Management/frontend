'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  patchRunInListResponse,
  removeRunFromListResponse,
} from '../../domain/realtime.domain';
import { experimentKeys } from '../../sdk/keys';
import type { ExperimentRunItem, RunListCacheData } from '../../types/run.types';
import {
  EXPERIMENTS_SOCKET_EVENTS,
  acquireExperimentsSocket,
  releaseExperimentsSocket,
} from '../adapters/realtime.adapter';
import {
  applyExperimentsRunStreamToCache,
  isObjectRecord,
  useExperimentRunStreamsRealtimeCoordinator,
} from './realtime-streams.coordinator';

export {
  EXPERIMENTS_SOCKET_EVENTS,
  applyExperimentsRunStreamToCache,
  useExperimentRunStreamsRealtimeCoordinator,
};

export type SpaceInvalidationTarget =
  | 'runs'
  | 'groups'
  | 'sweeps'
  | 'artifacts'
  | 'protocols'
  | 'capsules';

const INVALIDATION_DEBOUNCE_MS = 200;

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
  if (typeof record.spaceId === 'string' && record.spaceId && record.spaceId !== spaceId) {
    return;
  }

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
      queryClient.setQueriesData<RunListCacheData>(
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
      queryClient.setQueriesData<RunListCacheData>(
        { queryKey: experimentKeys.runsPrefix(spaceId) },
        (old) => removeRunFromListResponse(old, runId),
      );
      queryClient.removeQueries({ queryKey: experimentKeys.runById(spaceId, runId) });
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

    queryClient.setQueriesData<RunListCacheData>(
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
        experimentKeys.comparePrefix(spaceId),
        experimentKeys.compareMatrixPrefix(spaceId),
        ['experiments', spaceId, 'power-tost'],
        ['experiments', spaceId, 'rliable'],
        ['experiments', spaceId, 'sample-diff'],
      ],
      groups: [experimentKeys.groupsPrefix(spaceId)],
      sweeps: [experimentKeys.sweeps(spaceId)],
      artifacts: [experimentKeys.artifactsPrefix(spaceId)],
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

    let hasConnectedOnce = socket.connected;

    const joinSpace = (isReconnect = false) => {
      socket.emit(EXPERIMENTS_SOCKET_EVENTS.JOIN_SPACE, { spaceId });
      if (isReconnect) {
        void queryClient.invalidateQueries({
          queryKey: experimentKeys.all(spaceId),
          refetchType: 'active',
        });
      }
      hasConnectedOnce = true;
    };

    const handleConnect = () => {
      joinSpace(hasConnectedOnce);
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

    socket.on('connect', handleConnect);
    socket.on(EXPERIMENTS_SOCKET_EVENTS.ACCESS_REVOKED, handleAccessRevoked);

    if (socket.connected) {
      joinSpace(false);
    }

    return () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      socket.off('connect', handleConnect);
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
