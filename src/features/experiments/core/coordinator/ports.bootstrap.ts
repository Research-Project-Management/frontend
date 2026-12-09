'use client';

import {
  registerExperimentsNotificationPort,
  registerExperimentsRealtimeStatusPort,
} from '../../sdk/ports';
import { experimentsNotify } from '../adapters/notify.adapter';
import { isExperimentsSocketConnected } from '../adapters/realtime.adapter';

let initialized = false;

export function ensureExperimentsPortsRegistered(): void {
  if (initialized) return;
  initialized = true;
  registerExperimentsNotificationPort(experimentsNotify);
  registerExperimentsRealtimeStatusPort(isExperimentsSocketConnected);
}

ensureExperimentsPortsRegistered();
