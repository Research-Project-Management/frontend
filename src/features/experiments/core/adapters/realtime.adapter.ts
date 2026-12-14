'use client';

import type { Socket } from 'socket.io-client';
import { NAMESPACES } from '@/shared/realtime/config';
import { socketPool } from '@/shared/realtime/socket-pool';

export const EXPERIMENTS_SOCKET_EVENTS = {
  JOIN_SPACE: 'experiments:join_space',
  LEAVE_SPACE: 'experiments:leave_space',
  JOIN_RUN: 'experiments:join_run',
  LEAVE_RUN: 'experiments:leave_run',

  GROUP_CHANGED: 'experiment:group_changed',
  RUN_CREATED: 'experiment:run_created',
  RUN_UPDATED: 'experiment:run_updated',
  RUN_DELETED: 'experiment:run_deleted',
  RUN_HEARTBEAT: 'experiment:run_heartbeat',
  SWEEP_CHANGED: 'experiment:sweep_changed',
  ARTIFACT_CHANGED: 'experiment:artifact_changed',
  PROTOCOL_CHANGED: 'experiment:protocol_changed',
  CAPSULE_CHANGED: 'experiment:capsule_changed',

  RUN_METRICS: 'experiment:run_metrics',
  RUN_LOGS: 'experiment:run_logs',
  RUN_EVALUATIONS: 'experiment:run_evaluations',
  ACCESS_REVOKED: 'experiments:access_revoked',
} as const;

export function isExperimentsSocketConnected(): boolean {
  return socketPool.getStatus(NAMESPACES.EXPERIMENTS) === 'connected';
}

export function subscribeExperimentsSocketStatus(listener: () => void): () => void {
  return socketPool.onStatus((namespace) => {
    if (namespace === NAMESPACES.EXPERIMENTS) {
      listener();
    }
  });
}

export function acquireExperimentsSocket(): Socket {
  return socketPool.acquire(NAMESPACES.EXPERIMENTS);
}

export function releaseExperimentsSocket(): void {
  socketPool.release(NAMESPACES.EXPERIMENTS);
}
