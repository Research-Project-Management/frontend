'use client';

import {
  registerExperimentsNotificationPort,
  registerExperimentsRealtimeStatusPort,
  registerExperimentsRealtimeSubscribePort,
} from '../../sdk/ports';
import { experimentsNotify } from '../adapters/notify.adapter';
import {
  isExperimentsSocketConnected,
  subscribeExperimentsSocketStatus,
} from '../adapters/realtime.adapter';

let initialized = false;

export function ensureExperimentsPortsRegistered(): void {
  if (initialized) return;
  initialized = true;
  registerExperimentsNotificationPort(experimentsNotify);
  registerExperimentsRealtimeStatusPort(isExperimentsSocketConnected);
  registerExperimentsRealtimeSubscribePort(subscribeExperimentsSocketStatus);
}

ensureExperimentsPortsRegistered();
