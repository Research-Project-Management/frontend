'use client';

import { registerExperimentsNotificationPort } from '../../sdk/ports';
import { experimentsNotify } from '../adapters/notify.adapter';

let initialized = false;

export function ensureExperimentsPortsRegistered(): void {
  if (initialized) return;
  initialized = true;
  registerExperimentsNotificationPort(experimentsNotify);
}

ensureExperimentsPortsRegistered();
