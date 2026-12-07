'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getAuthToken } from '@/shared/lib/api';
import { NAMESPACES } from '@/shared/realtime/config';
import { socketPool } from '@/shared/realtime/socket-pool';
import { experimentKeys } from '../../sdk/keys';

interface ExperimentRealtimePayload {
  spaceId?: string;
  runId?: string;
  kind?: 'run' | 'metrics' | 'logs';
}

export function useExperimentsRealtimeAdapter(spaceId: string | null): void {
  const qc = useQueryClient();

  useEffect(() => {
    if (!spaceId || typeof window === 'undefined' || !getAuthToken()) {
      return undefined;
    }

    const socket = socketPool.acquire(NAMESPACES.PAGES);
    let pendingTimer: number | null = null;
    const pendingRunIds = new Set<string>();
    const pendingRunMetrics = new Set<string>();
    const pendingRunLogs = new Set<string>();

    const flushInvalidations = () => {
      pendingTimer = null;
      void qc.invalidateQueries({ queryKey: ['experiments', spaceId, 'runs'] });
      void qc.invalidateQueries({ queryKey: ['experiments', spaceId, 'run-facets'] });
      for (const rid of pendingRunIds) {
        void qc.invalidateQueries({ queryKey: experimentKeys.runById(spaceId, rid) });
      }
      for (const rid of pendingRunMetrics) {
        void qc.invalidateQueries({
          queryKey: ['experiments', spaceId, 'runs', rid, 'metrics'],
        });
      }
      for (const rid of pendingRunLogs) {
        void qc.invalidateQueries({
          queryKey: ['experiments', spaceId, 'runs', rid, 'logs'],
        });
      }
      pendingRunIds.clear();
      pendingRunMetrics.clear();
      pendingRunLogs.clear();
    };

    const handleConnect = () => {
      socket.emit('project:join', { spaceId });
    };

    const handleUpdated = (payload: ExperimentRealtimePayload) => {
      if (payload?.runId) {
        pendingRunIds.add(payload.runId);
        if (payload.kind === 'metrics') pendingRunMetrics.add(payload.runId);
        if (payload.kind === 'logs') pendingRunLogs.add(payload.runId);
      }
      if (pendingTimer === null) {
        pendingTimer = window.setTimeout(flushInvalidations, 200);
      }
    };

    socket.on('connect', handleConnect);
    socket.on('experiment:updated', handleUpdated);
    if (socket.connected) {
      handleConnect();
    }

    return () => {
      if (pendingTimer !== null) {
        window.clearTimeout(pendingTimer);
      }
      if (socket.connected) {
        socket.emit('project:leave', { spaceId });
      }
      socket.off('connect', handleConnect);
      socket.off('experiment:updated', handleUpdated);
      socketPool.release(NAMESPACES.PAGES);
    };
  }, [spaceId, qc]);
}

export function readDeepLinkedRunIdFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const runId = params.get('runId')?.trim();
  return runId || null;
}

export function readDeepLinkedGroupIdFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const groupId = params.get('groupId')?.trim();
  return groupId || null;
}
