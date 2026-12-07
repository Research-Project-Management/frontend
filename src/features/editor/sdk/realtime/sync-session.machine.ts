/**
 * sync-session.machine.ts
 *
 * Pure GoF State Machine for Realtime Yjs Collaboration Sessions.
 * Eliminates ad-hoc boolean flags (`isEvicted`, `isReadOnlySession`, `resyncInFlight`,
 * `hasUnsavedSessionEdits`, `httpSavedWhileDisconnected`) with a Total TypeScript
 * discriminated union and exhaustive `assertNever` transitions.
 *
 * Key invariants enforced:
 * 1. Idle `doc:evicted` (`{ phase: 'evicted', reason: 'idle' }`) allows re-joining on reconnect,
 *    whereas RBAC `access:revoked` (`{ phase: 'evicted', reason: 'access-revoked' }`) stays halted.
 * 2. When `access !== 'read-write'`, local Y.Doc mutations never mark `hasUnsavedSessionEdits`
 *    and `canEnqueueLocalDocUpdate(state)` returns `false`.
 */

import { assertNever } from '@/features/editor/domain/permissions/editing-capability.policy';
import type { ConnectionStatus } from './awareness-sync';

export interface SyncUpdateAckResponse {
  readonly success?: boolean;
  readonly error?: string;
  readonly message?: string;
  readonly code?: string;
  readonly retryable?: boolean;
}

export type SyncAckResult =
  | { readonly kind: 'ok' }
  | { readonly kind: 'rejected_size_limit'; readonly error: string }
  | { readonly kind: 'rejected_auth'; readonly code: string | null }
  | { readonly kind: 'transient_error'; readonly error?: string };

const SIZE_LIMIT_ERROR_PATTERN =
  /exceed(?:ed)?\s+(?:document\s+size|text\s+length|maximum\s+update\s+size|max\s+[\w\s]*size|the\s+[\w\s]*limit)|size\s+limit\s+exceeded|too\s+large/i;

export function extractSizeLimitError(payload: unknown): string | null {
  if (!payload) return null;
  let text = '';
  if (typeof payload === 'string') {
    text = payload;
  } else if (typeof payload === 'object') {
    const errVal = 'error' in payload && typeof payload.error === 'string' ? payload.error : '';
    const msgVal = 'message' in payload && typeof payload.message === 'string' ? payload.message : '';
    text = errVal || msgVal;
  }
  if (!text) return null;
  return SIZE_LIMIT_ERROR_PATTERN.test(text) ? text : null;
}

const NON_RETRYABLE_AUTH_CODES: ReadonlySet<string> = new Set([
  'ROLE_INSUFFICIENT',
  'ACCESS_DENIED',
  'FORBIDDEN',
]);

export function extractAuthErrorCode(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') {
    if (typeof payload === 'string') {
      const upper = payload.toUpperCase();
      if (upper.includes('ROLE_INSUFFICIENT')) return 'ROLE_INSUFFICIENT';
      if (upper.includes('ACCESS_DENIED')) return 'ACCESS_DENIED';
      if (upper.includes('FORBIDDEN')) return 'FORBIDDEN';
    }
    return null;
  }
  if ('code' in payload && typeof payload.code === 'string') {
    const codeUpper = payload.code.trim().toUpperCase();
    if (NON_RETRYABLE_AUTH_CODES.has(codeUpper)) return codeUpper;
  }
  const errVal = 'error' in payload && typeof payload.error === 'string' ? payload.error : '';
  const msgVal = 'message' in payload && typeof payload.message === 'string' ? payload.message : '';
  const text = errVal || msgVal;
  const upper = text.toUpperCase();
  if (upper.includes('ROLE_INSUFFICIENT')) return 'ROLE_INSUFFICIENT';
  if (upper.includes('ACCESS_DENIED')) return 'ACCESS_DENIED';
  if (upper.includes('FORBIDDEN')) return 'FORBIDDEN';
  return null;
}

export function isNonRetryableSyncRejection(res: unknown): boolean {
  if (!res) return false;
  if (typeof res === 'object' && (res as SyncUpdateAckResponse).retryable === false) {
    return true;
  }
  return extractAuthErrorCode(res) !== null;
}

export function classifySyncAck(res?: SyncUpdateAckResponse | null): SyncAckResult {
  if (res?.success) {
    return { kind: 'ok' };
  }
  const sizeLimitError = extractSizeLimitError(res);
  if (sizeLimitError) {
    return { kind: 'rejected_size_limit', error: sizeLimitError };
  }
  if (isNonRetryableSyncRejection(res)) {
    return { kind: 'rejected_auth', code: extractAuthErrorCode(res) };
  }
  return {
    kind: 'transient_error',
    error: res?.error ?? res?.message,
  };
}

export type SessionAccessLevel = 'read-write' | 'read-only' | 'revoked';
export type EvictionReason = 'idle' | 'access-revoked';

export type SyncSessionPhaseState =
  | { readonly phase: 'connecting' }
  | { readonly phase: 'handshaking' }
  | { readonly phase: 'synced' }
  | { readonly phase: 'rebuilding' }
  | { readonly phase: 'disconnected' }
  | { readonly phase: 'evicted'; readonly reason: EvictionReason }
  | { readonly phase: 'destroyed' };

export type SyncSessionState = SyncSessionPhaseState & {
  readonly access: SessionAccessLevel;
  readonly hasUnsavedSessionEdits: boolean;
  readonly httpSavedWhileDisconnected: boolean;
};

export type SyncSessionEvent =
  | { readonly type: 'SOCKET_CONNECTING' }
  | { readonly type: 'SOCKET_CONNECTED' }
  | { readonly type: 'SOCKET_DISCONNECTED' }
  | { readonly type: 'CONNECT_ERROR' }
  | { readonly type: 'SYNC_COMPLETED' }
  | { readonly type: 'REBUILD_STARTED' }
  | { readonly type: 'REBUILD_COMPLETED' }
  | { readonly type: 'REBUILD_FAILED' }
  | { readonly type: 'LOCAL_DOC_EDITED' }
  | { readonly type: 'OUTBOX_DRAINED' }
  | { readonly type: 'HTTP_SAVED_OFFLINE' }
  | { readonly type: 'ACCESS_UPDATED'; readonly access: 'read-write' | 'read-only' }
  | { readonly type: 'AUTH_REJECTED'; readonly code?: string | null }
  | { readonly type: 'DOC_EVICTED_IDLE' }
  | { readonly type: 'ACCESS_REVOKED' }
  | { readonly type: 'DESTROYED' };

export function createInitialSyncSessionState(
  initialAccess: SessionAccessLevel = 'read-write',
): SyncSessionState {
  return {
    phase: 'connecting',
    access: initialAccess,
    hasUnsavedSessionEdits: false,
    httpSavedWhileDisconnected: false,
  };
}

export function transitionSyncSession(
  state: SyncSessionState,
  event: SyncSessionEvent,
): SyncSessionState {
  if (state.phase === 'destroyed') {
    return state;
  }

  switch (event.type) {
    case 'SOCKET_CONNECTING':
      if (state.phase === 'evicted' && state.reason === 'access-revoked') {
        return state;
      }
      return { ...state, phase: 'connecting' };

    case 'SOCKET_CONNECTED':
      if (state.phase === 'evicted' && state.reason === 'access-revoked') {
        return state;
      }
      return { ...state, phase: 'handshaking' };

    case 'SOCKET_DISCONNECTED':
      if (state.phase === 'evicted') {
        return state;
      }
      return { ...state, phase: 'disconnected' };

    case 'CONNECT_ERROR':
      if (state.phase === 'evicted' && state.reason === 'access-revoked') {
        return state;
      }
      return { ...state, phase: 'connecting' };

    case 'SYNC_COMPLETED':
      if (state.phase === 'evicted') {
        return state;
      }
      return { ...state, phase: 'synced' };

    case 'REBUILD_STARTED':
      if (state.phase === 'evicted') {
        return state;
      }
      return { ...state, phase: 'rebuilding' };

    case 'REBUILD_COMPLETED':
      if (state.phase === 'evicted') {
        return state;
      }
      return {
        ...state,
        phase: 'synced',
        hasUnsavedSessionEdits: false,
        httpSavedWhileDisconnected: false,
      };

    case 'REBUILD_FAILED':
      if (state.phase === 'evicted') {
        return state;
      }
      return { ...state, phase: 'handshaking' };

    case 'LOCAL_DOC_EDITED':
      if (state.access !== 'read-write') {
        return state;
      }
      return { ...state, hasUnsavedSessionEdits: true };

    case 'OUTBOX_DRAINED':
      return { ...state, hasUnsavedSessionEdits: false };

    case 'HTTP_SAVED_OFFLINE':
      return { ...state, httpSavedWhileDisconnected: true };

    case 'ACCESS_UPDATED':
      if (event.access === 'read-only') {
        return { ...state, access: 'read-only', hasUnsavedSessionEdits: false };
      }
      if (state.phase === 'evicted' && state.reason === 'access-revoked') {
        return { ...state, phase: 'disconnected', access: 'read-write' };
      }
      return { ...state, access: 'read-write' };

    case 'AUTH_REJECTED': {
      const nextAccess: SessionAccessLevel =
        event.code === 'ACCESS_DENIED' ? 'revoked' : 'read-only';
      return {
        ...state,
        access: nextAccess,
        hasUnsavedSessionEdits: false,
      };
    }

    case 'DOC_EVICTED_IDLE':
      return {
        ...state,
        phase: 'evicted',
        reason: 'idle',
        hasUnsavedSessionEdits: false,
      };

    case 'ACCESS_REVOKED':
      return {
        ...state,
        phase: 'evicted',
        reason: 'access-revoked',
        access: 'revoked',
        hasUnsavedSessionEdits: false,
      };

    case 'DESTROYED':
      return {
        ...state,
        phase: 'destroyed',
        hasUnsavedSessionEdits: false,
      };

    default:
      return assertNever(event);
  }
}

export function canJoinDocRoom(state: SyncSessionState): boolean {
  if (state.phase === 'destroyed' || state.access === 'revoked') {
    return false;
  }
  if (state.phase === 'evicted' && state.reason === 'access-revoked') {
    return false;
  }
  return true;
}

export function canEnqueueLocalDocUpdate(state: SyncSessionState): boolean {
  return state.phase !== 'destroyed' && state.access === 'read-write';
}

export function shouldEmitDocLeaveOnDestroy(state: SyncSessionState): boolean {
  return state.phase !== 'evicted';
}

export function deriveProviderConnectionStatus(state: SyncSessionState): ConnectionStatus {
  switch (state.phase) {
    case 'handshaking':
    case 'synced':
    case 'rebuilding':
      return 'connected';
    case 'connecting':
      return 'connecting';
    case 'disconnected':
    case 'evicted':
    case 'destroyed':
      return 'disconnected';
    default:
      return assertNever(state);
  }
}

export class SyncSessionMachine {
  private current: SyncSessionState;

  constructor(initialAccess: SessionAccessLevel = 'read-write') {
    this.current = createInitialSyncSessionState(initialAccess);
  }

  public get state(): SyncSessionState {
    return this.current;
  }

  public dispatch(event: SyncSessionEvent): SyncSessionState {
    this.current = transitionSyncSession(this.current, event);
    return this.current;
  }
}
