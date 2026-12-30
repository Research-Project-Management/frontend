/**
 * inbound-events.ts
 *
 * Socket.IO inbound event registration, workspace access synchronization adapter,
 * and cross-tab bridge wiring for YjsSocketIOProvider.
 */

import * as Y from 'yjs';
import { z } from 'zod';
import { io, type Socket } from 'socket.io-client';
import { NAMESPACES, TRANSPORT_DEFAULTS } from '@/shared/realtime/config';
import { getRealtimeBaseUrl, getAuthToken, tryRefresh } from '@/shared/lib/api';
import { logger } from '@/shared/lib/logger';
import {
  asRecord,
  getBooleanField,
  getStringField,
} from '@/features/editor/domain/utils/type-guards';
import type { IEditorCommandBus } from '@/features/editor/domain/types/ports/command-bus.port';
import { createRoomJoinHandshakeRunner } from './room-join-handshake';
import {
  type SyncUpdateAckResponse,
} from './server-rebuild';

export interface RealtimeWorkspaceAccessPort {
  getWorkspaceState: () => {
    spaceId?: string | null;
    permissions?: { role?: string | null; canEdit?: boolean } | null;
  };
  setWorkspacePermissions: (input: {
    spaceId: string;
    permissions: { role: string; canEdit: boolean; canCompile: boolean };
  }) => void;
  notify: (
    level: 'info' | 'warning' | 'error',
    message: string,
    options?: { id?: string; duration?: number },
  ) => void;
}

let registeredRealtimeWorkspacePort: RealtimeWorkspaceAccessPort | null = null;

/**
 * Dependency Inversion registration seam so `sdk/realtime` does not import
 * `core/store` or UI `sonner` directly. Wired once at the feature root.
 */
export function registerRealtimeWorkspaceAccessPort(port: RealtimeWorkspaceAccessPort): void {
  registeredRealtimeWorkspacePort = port;
}
import type { CollaborationPresence } from '../pages/types';
import { YjsCrossTabBridge, type CrossTabProviderRole } from './cross-tab';
import type {
  ConnectionStatus,
  RemoteCursorData,
  RemoteCursorPayload,
  RemotePresencePayload,
  RemoteUserJoinedPayload,
  YjsSocketIOProviderOptions,
} from './awareness-sync';

const FORWARDED_SERVER_EVENTS = [
  'compile:progress',
  'doc:evicted',
  'doc:persisted',
  'fileTree:update',
  'doc:content-updated',
  'access:revoked',
  'access:updated',
  'review:status-changed',
  'track-changes:created',
  'track-changes:resolved',
  'comment:created',
  'comment:reply-added',
  'comment:reply-updated',
  'comment:reply-deleted',
  'comment:updated',
  'comment:deleted',
  'comment:resolved',
] as const;

const DocEvictedPayloadSchema = z.object({
  spaceId: z.string().optional(),
  docId: z.string().optional(),
  reason: z.string().optional(),
});

const DocPersistedPayloadSchema = z.object({
  docId: z.string().optional(),
  rev: z.number().optional(),
  version: z.number().optional(),
  savedAt: z.string().optional(),
});

const REVIEW_EVENT_MAP: Record<string, string> = {
  'review:status-changed': 'review:status-changed',
  'track-changes:created': 'suggestion:recorded',
  'track-changes:resolved': 'suggestion:resolved',
  'comment:created': 'comment:created',
  'comment:reply-added': 'comment:replied',
  'comment:reply-updated': 'comment:replied',
  'comment:reply-deleted': 'comment:replied',
  'comment:updated': 'comment:created',
  'comment:deleted': 'comment:resolved',
  'comment:resolved': 'comment:resolved',
};

export function syncPermanentAuthRejectionToWorkspace(spaceId?: string, code?: string | null): void {
  if (!registeredRealtimeWorkspacePort) return;
  const pageStore = registeredRealtimeWorkspacePort.getWorkspaceState();
  const isVerifiedOwner =
    pageStore.permissions?.role?.toLowerCase() === 'owner' &&
    pageStore.permissions?.canEdit === true;
  if (isVerifiedOwner && code !== 'ACCESS_DENIED') {
    return;
  }
  const targetSpaceId = spaceId || pageStore.spaceId || '';
  if (!pageStore.spaceId || !spaceId || pageStore.spaceId === spaceId) {
    const role = code === 'ACCESS_DENIED' ? 'revoked' : pageStore.permissions?.role || 'reviewer';
    registeredRealtimeWorkspacePort.setWorkspacePermissions({
      spaceId: targetSpaceId,
      permissions: { role, canEdit: false, canCompile: false },
    });
  }
}

export interface InboundEventContext {
  readonly spaceId?: string;
  readonly pageId: string;
  readonly isDestroyed: () => boolean;
  readonly getCommandBus: () => IEditorCommandBus | undefined;
  readonly onDocEvictedIdle: (reason?: 'idle' | 'evicted' | 'deleted') => void;
  readonly onAccessRevoked: () => void;
  readonly onAccessUpdated?: (access: 'read-write' | 'read-only') => void;
}

export function dispatchInboundServerEventHelper(
  ctx: InboundEventContext,
  eventName: string,
  rawData: unknown,
): void {
  if (ctx.isDestroyed()) return;

  if (eventName === 'compile:progress') {
    const rec = asRecord(rawData);
    const status = getStringField(rec, 'status') || 'compiling';
    const rawLogs = rec?.logs;
    const logs = Array.isArray(rawLogs)
      ? rawLogs.filter((l): l is string => typeof l === 'string')
      : typeof rawLogs === 'string' && rawLogs
        ? [rawLogs]
        : typeof rawData === 'string' && rawData
          ? [rawData]
          : [];
    ctx.getCommandBus()?.dispatch({ type: 'compiler:progress', status, logs });
    return;
  }

  if (eventName === 'doc:evicted') {
    const parsed = DocEvictedPayloadSchema.safeParse(rawData);
    const data = parsed.success ? parsed.data : undefined;
    if (data?.docId && data.docId !== ctx.pageId) return;
    const rawReason = data?.reason?.toLowerCase();
    const evictionKind: 'idle' | 'deleted' | 'evicted' =
      rawReason === 'deleted' || rawReason === 'node_deleted' || rawReason === 'trash'
        ? 'deleted'
        : rawReason === 'idle'
          ? 'idle'
          : 'evicted';
    ctx.onDocEvictedIdle(evictionKind);
    return;
  }

  if (eventName === 'doc:persisted') {
    const parsed = DocPersistedPayloadSchema.safeParse(rawData);
    const data = parsed.success ? parsed.data : undefined;
    const targetDocId = data?.docId || ctx.pageId;
    if (targetDocId) {
      ctx.getCommandBus()?.dispatch({
        type: 'document:persisted',
        docId: targetDocId,
        rev: data?.rev,
        version: data?.version,
        savedAt: data?.savedAt,
      });
    }
    return;
  }

  if (eventName === 'fileTree:update') {
    ctx.getCommandBus()?.dispatch({ type: 'filetree:updated', payload: asRecord(rawData) ?? {} });
    return;
  }

  if (eventName === 'doc:content-updated') {
    const docId = getStringField(rawData, 'docId');
    const content = getStringField(rawData, 'content');
    if (docId && content !== undefined) {
      ctx.getCommandBus()?.dispatch({ type: 'document:content-updated', docId, content });
    }
    return;
  }

  if (eventName === 'access:revoked') {
    const spaceId = getStringField(rawData, 'spaceId');
    const reason = getStringField(rawData, 'reason');
    if (spaceId && ctx.spaceId && spaceId !== ctx.spaceId) return;
    registeredRealtimeWorkspacePort?.notify(
      'warning',
      reason === 'project_deleted'
        ? 'This project has been deleted. Editor switched to read-only.'
        : 'Your access to this workspace has been revoked.',
      { id: 'realtime-access-revoked' },
    );
    if (registeredRealtimeWorkspacePort) {
      const pageStore = registeredRealtimeWorkspacePort.getWorkspaceState();
      registeredRealtimeWorkspacePort.setWorkspacePermissions({
        spaceId: pageStore.spaceId || ctx.spaceId || '',
        permissions: { role: 'revoked', canEdit: false, canCompile: false },
      });
    }
    ctx.onAccessRevoked();
    return;
  }

  if (eventName === 'access:updated') {
    const spaceId = getStringField(rawData, 'spaceId');
    if (spaceId && ctx.spaceId && spaceId !== ctx.spaceId) return;
    const existingRole = registeredRealtimeWorkspacePort?.getWorkspaceState().permissions?.role;
    const role = getStringField(rawData, 'role') || existingRole || 'reviewer';
    const WRITE_ROLES = new Set(['owner', 'coordinator', 'contributor']);
    const explicitEdit = getBooleanField(rawData, 'canWrite') ?? getBooleanField(rawData, 'canEdit');
    const canEdit = explicitEdit !== undefined ? explicitEdit : WRITE_ROLES.has(role.toLowerCase());
    const canCompile = getBooleanField(rawData, 'canCompile') ?? canEdit;
    if (registeredRealtimeWorkspacePort) {
      const pageStore = registeredRealtimeWorkspacePort.getWorkspaceState();
      registeredRealtimeWorkspacePort.setWorkspacePermissions({
        spaceId: spaceId || pageStore.spaceId || ctx.spaceId || '',
        permissions: { role, canEdit, canCompile },
      });
    }
    ctx.onAccessUpdated?.(canEdit ? 'read-write' : 'read-only');
    if (!canEdit) {
      registeredRealtimeWorkspacePort?.notify(
        'warning',
        `Your workspace role changed to ${role} (read-only).`,
        { id: 'realtime-access-updated' },
      );
    } else {
      registeredRealtimeWorkspacePort?.notify(
        'info',
        `Your workspace role was updated to ${role}.`,
        { id: 'realtime-access-updated' },
      );
    }
    return;
  }

  const mappedReviewEvent = REVIEW_EVENT_MAP[eventName];
  if (mappedReviewEvent) {
    const data = asRecord(rawData) ?? {};
    const docId = typeof data.docId === 'string' ? data.docId : '';
    ctx.getCommandBus()?.dispatch({
      type: 'editor:review-event',
      pageId: docId || ctx.pageId,
      event: mappedReviewEvent,
      payload: data,
    });
  }
}

export function notifyRealtimeDocSizeLimitExceeded(error?: string): void {
  const isUpdateChunkTooLarge = Boolean(error && /update\s+size|payload/i.test(error));
  registeredRealtimeWorkspacePort?.notify(
    'error',
    isUpdateChunkTooLarge
      ? 'Paste is too large to sync at once (512 KB limit per update). Split into smaller chunks.'
      : 'Document exceeds the 2 MB size limit. Split large sections using \\input{} or undo the last edit to resume syncing.',
    { id: 'realtime-doc-size-limit', duration: 6000 },
  );
}

export interface SocketJoinAccessPayload {
  role?: string;
  canRead?: boolean;
  canWrite?: boolean;
  isAdmin?: boolean;
}

function syncReadOnlyFromJoinAccess(spaceId: string, access?: SocketJoinAccessPayload | null): void {
  if (access?.canWrite !== false || !registeredRealtimeWorkspacePort) return;
  const pageStore = registeredRealtimeWorkspacePort.getWorkspaceState();
  const isVerifiedOwner =
    pageStore.permissions?.role?.toLowerCase() === 'owner' &&
    pageStore.permissions?.canEdit === true;
  if (isVerifiedOwner) {
    return;
  }
  if (!pageStore.spaceId || pageStore.spaceId === spaceId) {
    const role = access.role || pageStore.permissions?.role || 'reviewer';
    registeredRealtimeWorkspacePort.setWorkspacePermissions({
      spaceId,
      permissions: { role, canEdit: false, canCompile: false },
    });
  }
}

export interface SocketListenerCallbacks {
  readonly spaceId: string;
  readonly pageId: string;
  readonly isDestroyed: () => boolean;
  readonly canJoinDocRoom: () => boolean;
  readonly onConnected: () => void;
  readonly onInitialDocPresence: (presence: RemotePresencePayload[]) => void;
  readonly onInitiateYjsSync: () => void;
  readonly onDisconnect: () => void;
  readonly onConnectError: () => void;
  readonly onSocketError?: (err: unknown) => void;
  readonly onJoinRejected?: (res: SyncUpdateAckResponse) => void;
  readonly onReadOnlyAccess?: () => void;
  readonly onSyncUpdate: (payload: { spaceId?: string; docId: string; data: Uint8Array | ArrayLike<number> }) => void;
  readonly onSyncStep2: (payload: { docId: string; data: Uint8Array | ArrayLike<number> }) => void;
  readonly onRemoteCursor: (data: RemoteCursorPayload) => void;
  readonly onUserJoined: (data: RemoteUserJoinedPayload) => void;
  readonly onUserLeft: (data: { userId?: string; socketId?: string }) => void;
  readonly onRelayableEvent: (eventName: string, data: unknown) => void;
}
const AUTH_CONNECT_ERROR_PATTERN = /unauthoriz|jwt|token|expired|auth/i;

function isAuthConnectError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'string') return AUTH_CONNECT_ERROR_PATTERN.test(err);
  if (typeof err === 'object') {
    const rec = err as { message?: unknown; data?: { code?: unknown; message?: unknown } };
    const candidates = [rec.message, rec.data?.code, rec.data?.message];
    return candidates.some((c) => typeof c === 'string' && AUTH_CONNECT_ERROR_PATTERN.test(c));
  }
  return false;
}
type SocketEventHandler = Parameters<Socket['on']>[1];

export function registerProviderSocketListeners(socket: Socket, cb: SocketListenerCallbacks): () => void {
  let authRefreshInFlight = false;
  const cleanups: Array<() => void> = [];
  const bind = (eventName: string, handler: SocketEventHandler): void => {
    socket.on(eventName, handler);
    cleanups.push(() => socket.off(eventName, handler));
  };
  const joinRunner = createRoomJoinHandshakeRunner(socket, {
    spaceId: cb.spaceId,
    pageId: cb.pageId,
    isDestroyed: cb.isDestroyed,
    canJoinDocRoom: cb.canJoinDocRoom,
    onConnectError: cb.onConnectError,
    onJoinRejected: cb.onJoinRejected,
    onReadOnlyAccess: cb.onReadOnlyAccess,
    onInitialDocPresence: cb.onInitialDocPresence,
    onInitiateYjsSync: cb.onInitiateYjsSync,
    syncReadOnly: (spaceId, access) => syncReadOnlyFromJoinAccess(spaceId, access),
  });
  bind('connect', () => {
    if (cb.isDestroyed() || !cb.canJoinDocRoom()) return;
    cb.onConnected();
    joinRunner.run();
  });
  bind('disconnect', () => {
    joinRunner.clear();
    if (!cb.isDestroyed()) cb.onDisconnect();
  });
  bind('connect_error', (err: unknown) => {
    if (cb.isDestroyed()) return;
    cb.onConnectError();
    if (!authRefreshInFlight && isAuthConnectError(err)) {
      authRefreshInFlight = true;
      const staleToken = getAuthToken();
      void tryRefresh(staleToken)
        .then((res) => {
          if (res.success && !cb.isDestroyed() && cb.canJoinDocRoom() && !socket.connected) {
            socket.connect();
          }
        })
        .catch((refreshErr: unknown) => {
          // Token refresh failure handled by socket reconnect backoff
          logger.debug('[YjsSocketIOProvider] Auth refresh skipped', { error: refreshErr });
        })
        .finally(() => {
          authRefreshInFlight = false;
        });
    }
  });
  bind('error', (err: unknown) => { if (!cb.isDestroyed()) cb.onSocketError?.(err); });

  bind('doc:sync:update', (payload: { spaceId?: string; docId: string; data: Uint8Array | ArrayLike<number> }) => {
    const isScopeAlias = cb.spaceId === 'personal' || cb.spaceId === cb.pageId;
    if (
      cb.isDestroyed() ||
      (!isScopeAlias && payload.spaceId && payload.spaceId !== cb.spaceId) ||
      payload.docId !== cb.pageId ||
      !payload.data
    ) {
      return;
    }
    cb.onSyncUpdate(payload);
  });
  bind('doc:sync:step2', (payload: { docId: string; data: Uint8Array | ArrayLike<number> }) => {
    if (!cb.isDestroyed() && payload.docId === cb.pageId && payload.data) cb.onSyncStep2(payload);
  });
  bind('doc:cursor', (data: RemoteCursorPayload) => {
    if (!cb.isDestroyed() && (!data.docId || data.docId === cb.pageId)) cb.onRemoteCursor(data);
  });
  bind('doc:user-joined', (data: RemoteUserJoinedPayload) => {
    if (!cb.isDestroyed() && data.socketId !== socket.id) cb.onUserJoined(data);
  });
  bind('doc:user-left', (data: { userId?: string; socketId?: string }) => {
    if (!cb.isDestroyed()) cb.onUserLeft(data);
  });
  bind('project:user-joined', (data: RemoteUserJoinedPayload) => {
    if (!cb.isDestroyed() && data && data.socketId !== socket.id) cb.onUserJoined(data);
  });
  bind('project:user-left', (data: { userId?: string; socketId?: string }) => {
    if (!cb.isDestroyed()) cb.onUserLeft(data);
  });
  for (const eventName of FORWARDED_SERVER_EVENTS) {
    bind(eventName, (data: unknown) => {
      if (!cb.isDestroyed()) cb.onRelayableEvent(eventName, data);
    });
  }

  return () => {
    joinRunner.clear();
    for (const cleanup of cleanups.splice(0)) cleanup();
  };
}
export interface CrossTabBridgeHost {
  readonly spaceId: string;
  readonly pageId: string;
  readonly options: YjsSocketIOProviderOptions;
  readonly locksApi: YjsSocketIOProviderOptions['locksApi'];
  readonly enableMultiplexing: boolean;
  readonly isDestroyed: () => boolean;
  readonly getDoc: () => Y.Doc;
  readonly getRole: () => CrossTabProviderRole;
  readonly setRole: (role: CrossTabProviderRole) => void;
  readonly getStatus: () => ConnectionStatus;
  readonly setStatus: (status: ConnectionStatus) => void;
  readonly getIsSynced: () => boolean;
  readonly setIsSynced: (synced: boolean) => void;
  readonly getSocket: () => Socket | null;
  readonly connect: () => void;
  readonly queueLeaderUpdate: (update: Uint8Array) => void;
  readonly flushPendingUpdates: () => boolean;
  readonly broadcastLeaderPresence: () => void;
  readonly clearPendingUpdates: () => void;
  readonly collaboratorsMap: Map<string, CollaborationPresence>;
  readonly emitStatus: (status: ConnectionStatus) => void;
  readonly emitSynced: () => void;
  readonly emitCollaborators?: (collaborators: CollaborationPresence[]) => void;
  readonly dispatchInboundServerEvent: (eventName: string, payload: unknown) => void;
}
export function createCrossTabBridgeForProvider(host: CrossTabBridgeHost): YjsCrossTabBridge {
  const bridge = new YjsCrossTabBridge({
    spaceId: host.spaceId,
    pageId: host.pageId,
    userId: host.options.user?.id,
    getDoc: () => host.getDoc(),
    broadcastChannelFactory: host.options.broadcastChannelFactory,
    locksApi: host.locksApi,
    enableMultiplexing: host.enableMultiplexing,
    onPeerDocUpdate: (update, fromServer) => {
      if (host.isDestroyed()) return;
      Y.applyUpdate(host.getDoc(), update, 'broadcast-channel');
      if (!fromServer && host.getRole() === 'leader') host.queueLeaderUpdate(update);
    },
    onPeerSyncUpdates: (mergedUpdate) => {
      if (!host.isDestroyed() && host.getRole() === 'leader') host.queueLeaderUpdate(mergedUpdate);
    },
    onBecameLeader: () => {
      if (host.isDestroyed()) return;
      host.setRole(host.enableMultiplexing ? 'leader' : 'standalone');
      if (!host.getSocket()) host.connect();
      else host.flushPendingUpdates();
      host.broadcastLeaderPresence();
    },
    onBecameFollower: () => {
      if (host.isDestroyed()) return;
      host.setRole('follower');
      if (host.getStatus() === 'connecting') host.setStatus('disconnected');
    },
    onFollowerHello: (followerId) => {
      if (host.isDestroyed() || host.getRole() !== 'leader') return;
      host.broadcastLeaderPresence();
      bridge.sendFullSync(followerId);
    },
    onLeaderStatus: (nextStatus, nextIsSynced, collaborators) => {
      if (host.isDestroyed() || host.getRole() !== 'follower') return;
      const statusChanged = host.getStatus() !== nextStatus;
      const syncedChanged = host.getIsSynced() !== nextIsSynced;
      host.setStatus(nextStatus);
      host.setIsSynced(nextIsSynced);
      if (collaborators.length > 0 || host.collaboratorsMap.size > 0) {
        host.collaboratorsMap.clear();
        for (const c of collaborators) {
          const collabKey = c.socketId || c.userId || c.id;
          if (collabKey) host.collaboratorsMap.set(collabKey, c);
        }
        (host.emitCollaborators ?? host.options.onCollaboratorsChange)?.(
          Array.from(host.collaboratorsMap.values()),
        );
      }
      if (statusChanged) host.emitStatus(nextStatus);
      if (syncedChanged) host.emitSynced();
    },
    onLeaderAck: (ackDocId) => {
      if (!host.isDestroyed() && host.getRole() === 'follower' && ackDocId === host.pageId) {
        host.clearPendingUpdates();
        host.options.onUpdatesAcked?.(host.pageId);
      }
    },
    onRemoteEvent: (eventName, payload) => {
      if (!host.isDestroyed() && host.getRole() === 'follower') {
        host.dispatchInboundServerEvent(eventName, payload);
      }
    },
    onFollowerCursor: (cursor: RemoteCursorData) => {
      if (host.isDestroyed() || host.getRole() !== 'leader') return;
      const sock = host.getSocket();
      if (sock?.connected) sock.emit('doc:cursor', { spaceId: host.spaceId, docId: host.pageId, cursor });
    },
  });
  return bridge;
}
export function resolveCrossTabTransportConfig(options: YjsSocketIOProviderOptions): {
  canBroadcast: boolean;
  resolvedLocks: YjsSocketIOProviderOptions['locksApi'];
  useMultiplexing: boolean;
} {
  const hasCustomTestSocket = Boolean(options.socketFactory);
  const canBroadcast =
    options.enableCrossTabSync !== false &&
    (Boolean(options.broadcastChannelFactory) ||
      (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' && !hasCustomTestSocket));
  const resolvedLocks =
    options.locksApi ?? (typeof navigator !== 'undefined' && navigator.locks ? navigator.locks : undefined);
  const useMultiplexing =
    Boolean(resolvedLocks?.request) &&
    canBroadcast &&
    (options.enableCrossTabMultiplexing === true ||
      (options.enableCrossTabMultiplexing !== false && !hasCustomTestSocket));
  return { canBroadcast, resolvedLocks, useMultiplexing };
}
export function createRealtimeSocketInstance(options: YjsSocketIOProviderOptions): Socket {
  const rawBase = (options.baseUrl || getRealtimeBaseUrl() || '').replace(/\/$/, '');
  const socketUrl = rawBase ? `${rawBase}${NAMESPACES.PAGES}` : NAMESPACES.PAGES;
  const user = options.user;
  const socketOpts = {
    ...TRANSPORT_DEFAULTS,
    timeout: 10_000,
    auth: (cb: (data: Record<string, unknown>) => void) => {
      cb({
        token: options.getToken?.() || options.token || getAuthToken() || undefined,
        userId: user?.id,
        name: user?.name,
        avatar: user?.avatar,
        color: user?.color,
      });
    },
  };
  return options.socketFactory?.(socketUrl, socketOpts) ?? io(socketUrl, socketOpts);
}
function performSocketDisconnectAndLeave(
  socket: Socket,
  spaceId: string,
  pageId: string,
  shouldEmitDocLeave: boolean,
  disconnect: boolean,
): void {
  if (socket.connected) {
    if (shouldEmitDocLeave) socket.emit('doc:leave', { spaceId, docId: pageId });
    socket.emit('project:leave', { spaceId });
  }
  if (disconnect) {
    socket.removeAllListeners();
    socket.disconnect();
  }
}
export function emitSocketDisconnectAndLeave(
  socket: Socket,
  spaceId: string,
  pageId: string,
  shouldEmitDocLeave: boolean,
  disconnect = true,
): void {
  try {
    performSocketDisconnectAndLeave(socket, spaceId, pageId, shouldEmitDocLeave, disconnect);
  } catch (_err) {
    // Socket cleanup error ignored on unmount
  }
}
