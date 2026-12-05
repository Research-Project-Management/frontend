import { apiGet } from '@/shared/lib/api';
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

    const res = await apiGet<IceServersResponse>('/api/v1/calls/ice-servers');
    const ttlMs = Math.max(60, (res.ttlSeconds || 3600) - 120) * 1000;
    cachedIce = {
      iceServers: res.iceServers,
      expiresAtMs: now + ttlMs,
    };
    return res.iceServers;
  },

  async getActiveCalls(): Promise<ActiveCallsResponse> {
    try {
      return await apiGet<ActiveCallsResponse>('/api/v1/calls/active');
    } catch {
      return { currentCall: null, huddles: [] };
    }
  },

  async getCallHistory(conversationId: string, limit = 20): Promise<unknown[]> {
    return apiGet<unknown[]>(
      `/api/v1/calls/conversations/${conversationId}/history?limit=${limit}`,
    );
  },
};
