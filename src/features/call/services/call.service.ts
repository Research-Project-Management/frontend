import { contractGetPath } from '@/shared/lib/contract-api';
import type { ActiveCallState } from '../types/call.types';

export interface IceServersResponse {
  iceServers: RTCIceServer[];
  ttlSeconds: number;
}

export interface ActiveCallsResponse {
  currentCall: ActiveCallState | null;
  huddles: ActiveCallState[];
}

interface CachedIceEntry {
  iceServers: RTCIceServer[];
  expiresAtMs: number;
}

let cachedIce: CachedIceEntry | null = null;

export const callService = {
  async getIceServers(forceRefresh = false): Promise<RTCIceServer[]> {
    const now = Date.now();
    if (!forceRefresh && cachedIce && now < cachedIce.expiresAtMs) {
      return cachedIce.iceServers;
    }

    const res = await contractGetPath<'/api/v1/calls/ice-servers', IceServersResponse>(
      '/api/v1/calls/ice-servers', {},
    );
    const ttlMs = Math.max(60, (res.ttlSeconds || 3600) - 120) * 1000;
    cachedIce = {
      iceServers: res.iceServers,
      expiresAtMs: now + ttlMs,
    };
    return res.iceServers;
  },

  async getActiveCalls(): Promise<ActiveCallsResponse> {
    try {
      return await contractGetPath<'/api/v1/calls/active', ActiveCallsResponse>(
        '/api/v1/calls/active', {},
      );
    } catch {
      return { currentCall: null, huddles: [] };
    }
  },

  async getCallHistory(conversationId: string, limit = 20): Promise<unknown[]> {
    return contractGetPath<'/api/v1/calls/conversations/{id}/history', unknown[]>(
      '/api/v1/calls/conversations/{id}/history',
      { id: conversationId },
      { params: { limit } },
    );
  },
};
