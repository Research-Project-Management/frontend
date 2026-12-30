/**
 * provider.ts
 *
 * Real-Time Socket.IO & Yjs Collaboration Provider for Flux.
 * Powered by `SyncSessionMachine` (GoF State) and `OutboxBatcher` (Deep Module).
 */

import * as Y from 'yjs';
import type { IndexeddbPersistence } from 'y-indexeddb';
import { Awareness, removeAwarenessStates } from 'y-protocols/awareness';
import { type Socket } from 'socket.io-client';
import { logger } from '@/shared/lib/logger';
import { subscribeNetworkStatus } from '@/shared/lib/network';
import type { IEditorCommandBus } from '@/features/editor/domain/types/ports/command-bus.port';
import { getAuthorColor } from '@/features/editor/domain/collaboration/author-display';
import type { CollaborationPresence } from '../pages/types';
import { type YjsCrossTabBridge, type CrossTabProviderRole } from './cross-tab';
import {
  buildLineStartsIndex, applyBinarySyncFrame, notifyRealtimeDocEvicted,
  type CollaboratorUser, type ConnectionStatus, type DocEvictionReason,
  type ExternalLineCoordinateResolver, type RemoteCursorSelection,
  type RemotePresencePayload, type RemoteCursorPayload, type RemoteUserJoinedPayload,
  type YjsSocketIOProviderOptions,
} from './awareness-sync';
import {
  createCrossTabBridgeForProvider, createRealtimeSocketInstance, dispatchInboundServerEventHelper,
  emitSocketDisconnectAndLeave, notifyRealtimeDocSizeLimitExceeded,
  registerProviderSocketListeners, resolveCrossTabTransportConfig,
  syncPermanentAuthRejectionToWorkspace,
} from './inbound-events';
import {
  applySyncStep2Safely, applySyncUpdateWithRawFallback, bindLocalYjsDocUpdateListener,
  computeBackoffDelayMs, createIndexeddbPersistenceForDoc, disposeIndexeddbPersistence,
  executeInitiateYjsSync, executeRebuildFromServer, extractAuthErrorCode, isNonRetryableSyncRejection,
  notifyListenerSet, swapDocAndAwarenessAfterRebuild, type ServerRebuildContext,
} from './server-rebuild';
import {
  bindLocalAwarenessCursorListener, CursorBroadcastThrottler, extractNextLocalCursor,
  handleInitialDocPresenceHelper, handleRemoteCursorHelper, handleUserJoinedHelper,
  handleUserLeftHelper, type CursorPresenceHost,
} from './cursor-presence';
import {
  canEnqueueLocalDocUpdate, canJoinDocRoom, deriveProviderConnectionStatus, shouldEmitDocLeaveOnDestroy,
  SyncSessionMachine, type SyncSessionEvent, type SyncSessionState,
} from './sync-session.machine';
import { OutboxBatcher } from './outbox-batcher';
import { buildYjsIdbName } from './yjs-idb-janitor';
import { NAMESPACES } from '@/shared/realtime/config';
import { socketPool } from '@/shared/realtime/socket-pool';
export * from './awareness-sync';
export class YjsSocketIOProvider {
  public doc: Y.Doc;
  public yText: Y.Text;
  public awareness: Awareness;
  public readonly spaceId: string;
  public readonly pageId: string;
  private socket: Socket | null = null;
  private socketCleanup: (() => void) | null = null;
  private usingSocketPool = false;
  private options: YjsSocketIOProviderOptions;
  private commandBus?: IEditorCommandBus;
  private socketToClientIdMap = new Map<string, number>();
  private collaboratorsMap = new Map<string, CollaborationPresence>();
  private lastEmittedCoords: { row: number; col: number } | null = null;
  private readonly sessionMachine = new SyncSessionMachine();
  private followerStatus: ConnectionStatus | null = null;
  private followerSynced = false;
  private readonly outbox: OutboxBatcher;
  private readonly cursorThrottler = new CursorBroadcastThrottler();
  private networkUnsubscriber: (() => void) | null = null;
  private cachedText: string | null = null;
  private cachedLineStarts: number[] | null = null;
  private coordinateResolver: ExternalLineCoordinateResolver | null = null;
  private crossTabBridge: YjsCrossTabBridge | null = null;
  private indexeddbPersistence: IndexeddbPersistence | null = null;
  private currentRole: CrossTabProviderRole = 'standalone';
  private statusListeners = new Set<(status: ConnectionStatus) => void>();
  private syncedListeners = new Set<(synced: boolean) => void>();
  private collaboratorsListeners = new Set<(collaborators: CollaborationPresence[]) => void>();
  private syncRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private syncRetryAttempt = 0;
  private syncRequestInFlight = false;
  private localDocUpdateHandler: ((update: Uint8Array, origin: unknown) => void) | null = null;
  private localAwarenessHandler:
    | ((changes: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => void)
    | null = null;
  private readonly docReplacedListeners = new Set<(provider: YjsSocketIOProvider) => void>();
  public get status(): ConnectionStatus {
    const { phase } = this.sessionMachine.state;
    if (this.currentRole === 'follower' && phase !== 'evicted' && phase !== 'destroyed') {
      return this.followerStatus ?? deriveProviderConnectionStatus(this.sessionMachine.state);
    }
    return deriveProviderConnectionStatus(this.sessionMachine.state);
  }

  public get isSynced(): boolean {
    const { phase } = this.sessionMachine.state;
    if (this.currentRole === 'follower' && phase !== 'evicted' && phase !== 'destroyed') {
      return this.followerSynced;
    }
    return phase === 'synced';
  }

  public get isDestroyed(): boolean { return this.sessionMachine.state.phase === 'destroyed'; }
  public get role(): CrossTabProviderRole { return this.currentRole; }
  public get pendingUpdateCount(): number { return this.outbox.pendingCount; }
  public get needsServerRebuild(): boolean { return this.sessionMachine.state.httpSavedWhileDisconnected; }
  public get syncState(): SyncSessionState { return this.sessionMachine.state; }

  private dispatchSession(event: SyncSessionEvent): void {
    const prevStatus = this.status;
    const prevSynced = this.isSynced;
    const nextState = this.sessionMachine.dispatch(event);
    if (nextState.phase === 'evicted' || nextState.phase === 'destroyed') {
      this.followerStatus = null;
      this.followerSynced = false;
    }
    const nextStatus = this.status;
    const nextSynced = this.isSynced;
    if (nextSynced !== prevSynced) this.emitSynced(nextSynced);
    if (nextStatus !== prevStatus) this.emitStatus(nextStatus);
  }

  private clearSyncRetryTimer(): void {
    if (this.syncRetryTimer) {
      clearTimeout(this.syncRetryTimer);
      this.syncRetryTimer = null;
    }
  }

  private attachIndexeddbPersistence(): void {
    const persistence = createIndexeddbPersistenceForDoc(this.spaceId, this.pageId, this.doc);
    this.indexeddbPersistence = persistence;
    if (persistence?.whenSynced) {
      void persistence.whenSynced
        .then(() => {
          if (
            this.isDestroyed ||
            this.indexeddbPersistence !== persistence ||
            !this.isSynced ||
            this.currentRole === 'follower' ||
            !this.socket?.connected ||
            this.sessionMachine.state.phase === 'rebuilding'
          ) {
            return;
          }
          this.initiateYjsSync();
        })
        .catch((err: unknown) => {
          logger.debug('[YjsSocketIOProvider] IDB post-sync reconciliation skipped', { error: err });
        });
    }
  }

  constructor(spaceId: string, pageId: string, doc?: Y.Doc, options: YjsSocketIOProviderOptions = {}) {
    this.spaceId = spaceId;
    this.pageId = pageId;
    this.doc = doc || new Y.Doc();
    this.yText = this.doc.getText('latex');
    this.awareness = new Awareness(this.doc);
    this.options = options;
    this.commandBus = options.commandBus;

    this.outbox = new OutboxBatcher({
      isDisposed: () => this.isDestroyed,
      canFlush: () =>
        !this.isDestroyed &&
        this.currentRole !== 'follower' &&
        !this.sessionMachine.state.httpSavedWhileDisconnected &&
        this.sessionMachine.state.phase !== 'rebuilding' &&
        this.sessionMachine.state.access === 'read-write' &&
        Boolean(this.socket?.connected),
      emitBatch: (encodedPayload, onAck) => {
        this.socket?.emit('doc:sync:update', { spaceId: this.spaceId, docId: this.pageId, data: encodedPayload }, onAck);
      },
      onOutboxDrained: () => {
        this.sessionMachine.dispatch({ type: 'OUTBOX_DRAINED' });
        this.options.onUpdatesAcked?.(this.pageId);
        if (this.currentRole === 'leader') this.crossTabBridge?.broadcastLeaderAck(this.pageId);
      },
      onPermanentAuthRejection: (code, raw) => {
        logger.warn('[YjsSocketIOProvider] Dropping non-retryable doc:sync:update rejection', { code: raw?.code ?? code, error: raw?.error });
        this.handlePermanentAuthRejection(raw ?? { code: code ?? undefined, retryable: false });
      },
      onSizeLimitRejection: (error) => {
        logger.warn('[YjsSocketIOProvider] Dropping oversized doc:sync:update batch', { error });
        notifyRealtimeDocSizeLimitExceeded(error);
      },
      onTransientFailure: (error) => {
        logger.warn('[YjsSocketIOProvider] Server rejected doc:sync:update or timed out', { error });
      },
    });

    if (options.user) this.setLocalUser(options.user);
    this.setupLocalAwarenessListener();
    this.setupLocalDocListener();
    this.attachIndexeddbPersistence();

    const { canBroadcast, resolvedLocks, useMultiplexing } = resolveCrossTabTransportConfig(options);
    if (typeof window !== 'undefined' && spaceId && pageId) {
      if (canBroadcast) {
        if (useMultiplexing) this.currentRole = 'follower';
        this.crossTabBridge = createCrossTabBridgeForProvider({
          spaceId, pageId, options, locksApi: resolvedLocks, enableMultiplexing: useMultiplexing,
          isDestroyed: () => this.isDestroyed, getDoc: () => this.doc,
          getRole: () => this.currentRole,
          setRole: (role) => {
            this.currentRole = role;
            if (role !== 'follower') {
              this.followerStatus = null;
              this.followerSynced = false;
            }
          },
          getStatus: () => this.status, setStatus: (s) => { this.followerStatus = s; },
          getIsSynced: () => this.isSynced, setIsSynced: (s) => { this.followerSynced = s; },
          getSocket: () => this.socket, connect: () => this.connect(),
          queueLeaderUpdate: (u) => this.queueLeaderUpdate(u),
          flushPendingUpdates: () => this.flushPendingUpdates(),
          broadcastLeaderPresence: () => this.broadcastLeaderPresence(),
          clearPendingUpdates: () => this.outbox.clear(),
          collaboratorsMap: this.collaboratorsMap,
          emitStatus: (s) => this.emitStatus(s), emitSynced: () => this.emitSynced(),
          emitCollaborators: (collaborators) => this.emitCollaborators(collaborators),
          dispatchInboundServerEvent: (ev, p) => this.dispatchInboundServerEvent(ev, p),
        });
      } else {
        this.connect();
      }
    } else {
      this.dispatchSession({ type: 'SYNC_COMPLETED' });
    }
  }

  private queueLeaderUpdate(update: Uint8Array): void {
    if (!canEnqueueLocalDocUpdate(this.sessionMachine.state)) return;
    this.sessionMachine.dispatch({ type: 'LOCAL_DOC_EDITED' });
    this.outbox.enqueue(update);
  }

  private broadcastLeaderPresence(): void {
    if (this.currentRole === 'leader') {
      this.crossTabBridge?.broadcastLeaderStatus(this.status, this.isSynced, Array.from(this.collaboratorsMap.values()));
    }
  }

  public getCollaborators(): CollaborationPresence[] {
    return Array.from(this.collaboratorsMap.values());
  }

  public subscribeCollaborators(listener: (collaborators: CollaborationPresence[]) => void): () => void {
    this.collaboratorsListeners.add(listener);
    return () => { this.collaboratorsListeners.delete(listener); };
  }

  public subscribeStatus(listener: (status: ConnectionStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => { this.statusListeners.delete(listener); };
  }

  public subscribeSynced(listener: (synced: boolean) => void): () => void {
    this.syncedListeners.add(listener);
    return () => { this.syncedListeners.delete(listener); };
  }

  public setInitialContent(content?: string): void {
    if (!content) return;
    this.options.initialContent = content;
    if (this.isSynced && this.yText.length === 0) {
      this.doc.transact(() => { this.yText.insert(0, content); }, 'local-init');
    }
  }

  private emitCollaborators(collaborators: CollaborationPresence[]): void {
    this.options.onCollaboratorsChange?.(collaborators);
    notifyListenerSet(this.collaboratorsListeners, collaborators, 'Collaborators');
  }

  private emitSynced(synced = this.isSynced): void {
    if (synced) this.options.onSynced?.();
    notifyListenerSet(this.syncedListeners, synced, 'Synced');
    this.broadcastLeaderPresence();
  }

  private emitStatus(status: ConnectionStatus): void {
    this.options.onStatusChange?.(status);
    notifyListenerSet(this.statusListeners, status, 'Status');
    this.broadcastLeaderPresence();
  }

  public setCommandBus(bus: IEditorCommandBus): void { this.commandBus = bus; }
  public setCoordinateResolver(resolver: ExternalLineCoordinateResolver | null): void { this.coordinateResolver = resolver; }
  public getCoordinateResolver(): ExternalLineCoordinateResolver | null { return this.coordinateResolver; }

  private connect(): void {
    try {
      this.usingSocketPool = !this.options.socketFactory;
      this.socket = this.usingSocketPool
        ? socketPool.acquire(NAMESPACES.PAGES, this.options.user?.id)
        : createRealtimeSocketInstance(this.options);
      this.registerSocketEvents();
      if (typeof window !== 'undefined' && !this.networkUnsubscriber) {
        this.networkUnsubscriber = subscribeNetworkStatus((online) => {
          if (online && !this.isDestroyed && this.socket && !this.socket.connected && canJoinDocRoom(this.sessionMachine.state)) {
            this.dispatchSession({ type: 'SOCKET_CONNECTING' });
            this.socket.connect();
          }
        });
      }
    } catch (err) {
      logger.warn('[YjsSocketIOProvider] Failed to initialize Socket.IO client', { error: err });
      this.dispatchSession({ type: 'SOCKET_DISCONNECTED' });
    }
  }

  private applySyncFrame(data: Uint8Array | ArrayLike<number>, targetDoc: Y.Doc, emitStep2Reply: boolean): void {
    applyBinarySyncFrame(data, targetDoc, this.socket, this.spaceId, this.pageId, emitStep2Reply);
  }

  private handlePermanentAuthRejection(errPayload?: unknown): void {
    const code = extractAuthErrorCode(errPayload);
    this.sessionMachine.dispatch({ type: 'AUTH_REJECTED', code });
    this.outbox.halt();
    syncPermanentAuthRejectionToWorkspace(this.spaceId, code);
  }

  private registerSocketEvents(): void {
    if (!this.socket) return;
    this.socketCleanup?.();
    this.socketCleanup = registerProviderSocketListeners(this.socket, {
      spaceId: this.spaceId, pageId: this.pageId,
      isDestroyed: () => this.isDestroyed,
      canJoinDocRoom: () => canJoinDocRoom(this.sessionMachine.state),
      onConnected: () => { this.dispatchSession({ type: 'SOCKET_CONNECTED' }); },
      onInitialDocPresence: (p) => this.handleInitialDocPresence(p),
      onInitiateYjsSync: () => this.initiateYjsSync(),
      onReadOnlyAccess: () => {
        this.sessionMachine.dispatch({ type: 'ACCESS_UPDATED', access: 'read-only' });
        this.outbox.halt();
      },
      onSocketError: (err) => { if (isNonRetryableSyncRejection(err)) this.handlePermanentAuthRejection(err); },
      onJoinRejected: (res) => {
        this.handlePermanentAuthRejection(res);
        this.dispatchSession({ type: 'SOCKET_DISCONNECTED' });
      },
      onDisconnect: () => {
        this.clearSyncRetryTimer();
        this.syncRetryAttempt = 0;
        this.outbox.requeueInFlightOnDisconnect();
        const remoteIds = Array.from(this.socketToClientIdMap.values());
        if (remoteIds.length > 0) {
          removeAwarenessStates(this.awareness, remoteIds, 'socket.io');
          this.socketToClientIdMap.clear();
        }
        this.collaboratorsMap.clear();
        this.emitCollaborators([]);
        this.dispatchSession({ type: 'SOCKET_DISCONNECTED' });
      },
      onConnectError: () => { this.dispatchSession({ type: 'CONNECT_ERROR' }); },
      onSyncUpdate: (p) => applySyncUpdateWithRawFallback(p.data, this.doc, (d, t, r) => this.applySyncFrame(d, t, r)),
      onSyncStep2: (p) => applySyncStep2Safely(p.data, this.doc, (d, t, r) => this.applySyncFrame(d, t, r)),
      onRemoteCursor: (d) => this.handleRemoteCursor(d),
      onUserJoined: (d) => this.handleUserJoined(d),
      onUserLeft: (d) => this.handleUserLeft(d),
      onRelayableEvent: (ev, d) => {
        this.dispatchInboundServerEvent(ev, d);
        if (this.currentRole === 'leader') this.crossTabBridge?.broadcastRemoteEvent(ev, d);
      },
    });
  }

  private dispatchInboundServerEvent(eventName: string, rawData: unknown): void {
    const haltAndNotifyEvicted = (reason: DocEvictionReason) => {
      if (reason === 'access-revoked') this.outbox.halt();
      else this.outbox.clear();
      this.clearSyncRetryTimer();
      this.dispatchSession({ type: reason === 'access-revoked' ? 'ACCESS_REVOKED' : 'DOC_EVICTED_IDLE' });
      notifyRealtimeDocEvicted(this.pageId, reason);
      this.options.onEvicted?.(this.pageId, reason);
    };
    dispatchInboundServerEventHelper(
      {
        spaceId: this.spaceId, pageId: this.pageId,
        isDestroyed: () => this.isDestroyed, getCommandBus: () => this.commandBus,
        onAccessUpdated: (access) => {
          this.sessionMachine.dispatch({ type: 'ACCESS_UPDATED', access });
          if (access === 'read-only') this.outbox.halt();
          else this.outbox.resume();
        },
        onDocEvictedIdle: (evictionKind) => haltAndNotifyEvicted(evictionKind ?? 'evicted'),
        onAccessRevoked: () => haltAndNotifyEvicted('access-revoked'),
      },
      eventName, rawData,
    );
  }

  private getIndexedText(): { text: string; lineStarts: number[] } {
    if (this.cachedText === null || this.cachedLineStarts === null) {
      this.cachedText = this.yText.toJSON();
      this.cachedLineStarts = buildLineStartsIndex(this.cachedText);
    }
    return { text: this.cachedText, lineStarts: this.cachedLineStarts };
  }

  private setupLocalDocListener(): void {
    this.localDocUpdateHandler = bindLocalYjsDocUpdateListener({
      doc: this.doc, prevHandler: this.localDocUpdateHandler,
      getCurrentDoc: () => this.doc, getIndexeddbPersistence: () => this.indexeddbPersistence,
      isDestroyed: () => this.isDestroyed,
      canEnqueueLocal: () => canEnqueueLocalDocUpdate(this.sessionMachine.state),
      onInvalidateTextIndex: () => { this.cachedText = null; this.cachedLineStarts = null; },
      onSocketOriginUpdate: (update) => { this.crossTabBridge?.broadcastDocUpdate(update, true); },
      onAcceptedLocalEdit: (update) => {
        this.sessionMachine.dispatch({ type: 'LOCAL_DOC_EDITED' });
        this.crossTabBridge?.broadcastDocUpdate(update, false);
        if (this.currentRole !== 'follower') this.outbox.enqueue(update);
      },
    });
  }

  public markHttpSaved(): void {
    if (!this.isDestroyed && !this.socket?.connected) this.sessionMachine.dispatch({ type: 'HTTP_SAVED_OFFLINE' });
  }

  public onDocReplaced(listener: (provider: YjsSocketIOProvider) => void): () => void {
    this.docReplacedListeners.add(listener);
    return () => { this.docReplacedListeners.delete(listener); };
  }

  private handleCompleteRebuild(freshDoc: Y.Doc, preserveLocalText: boolean): void {
    const oldDoc = this.doc;
    const oldAwareness = this.awareness;
    const oldHandler = this.localDocUpdateHandler;
    if (this.localAwarenessHandler) oldAwareness.off('change', this.localAwarenessHandler);
    this.localAwarenessHandler = null;
    disposeIndexeddbPersistence(this.indexeddbPersistence, { wipeData: !preserveLocalText });
    this.indexeddbPersistence = null;
    this.outbox.clear();
    this.localDocUpdateHandler = null;
    this.cachedText = null;
    this.cachedLineStarts = null;
    this.sessionMachine.dispatch({ type: 'REBUILD_COMPLETED' });

    swapDocAndAwarenessAfterRebuild({
      freshDoc, oldDoc, oldAwareness, localDocUpdateHandler: oldHandler, preserveLocalText,
      flushPendingUpdates: () => this.flushPendingUpdates(),
      rebindListenersAndUser: (newDoc, newAwareness) => {
        this.doc = newDoc;
        this.yText = newDoc.getText('latex');
        this.awareness = newAwareness;
        this.socketToClientIdMap.clear();
        if (this.options.user) this.setLocalUser(this.options.user);
        this.setupLocalAwarenessListener();
        this.setupLocalDocListener();
        this.attachIndexeddbPersistence();
      },
      notifyDocReplaced: () => {
        notifyListenerSet(this.docReplacedListeners, this, 'doc-replaced');
        this.emitSynced();
      },
      crossTabBridge: this.crossTabBridge, role: this.currentRole,
    });
  }

  private getServerRebuildContext(): ServerRebuildContext {
    return {
      spaceId: this.spaceId, pageId: this.pageId,
      getSocket: () => this.socket, isDestroyed: () => this.isDestroyed,
      isResyncInFlight: () => this.sessionMachine.state.phase === 'rebuilding',
      isSyncRequestInFlight: () => this.syncRequestInFlight,
      onSyncRequestStarted: () => { this.syncRequestInFlight = true; },
      onSyncRequestFinished: () => { this.syncRequestInFlight = false; },
      onRebuildStarted: () => { this.dispatchSession({ type: 'REBUILD_STARTED' }); },
      onRebuildFailed: () => { this.dispatchSession({ type: 'REBUILD_FAILED' }); },
      getDoc: () => this.doc, getYText: () => this.yText,
      getInitialContent: () => this.options.initialContent,
      hasUnsavedSessionEdits: () => this.sessionMachine.state.hasUnsavedSessionEdits,
      clearStaleIndexedDb: () => {
        disposeIndexeddbPersistence(this.indexeddbPersistence, { wipeData: true });
        this.indexeddbPersistence = null;
      },
      applySyncFrame: (data, targetDoc, emitStep2Reply) => this.applySyncFrame(data, targetDoc, emitStep2Reply),
      completeRebuild: (freshDoc, rebuildOpts) => this.handleCompleteRebuild(freshDoc, rebuildOpts?.preserveLocalText ?? true),
      flushPendingUpdates: () => this.flushPendingUpdates(),
      onSyncRejected: (res) => this.handlePermanentAuthRejection(res),
      scheduleSyncRetry: () => {
        if (this.isDestroyed || this.syncRetryTimer || !this.socket?.connected || this.currentRole === 'follower') return;
        const { delayMs, nextAttempt } = computeBackoffDelayMs(this.syncRetryAttempt);
        this.syncRetryAttempt = nextAttempt;
        this.syncRetryTimer = setTimeout(() => {
          this.syncRetryTimer = null;
          if (!this.isDestroyed && this.socket?.connected && this.currentRole !== 'follower') {
            this.initiateYjsSync();
          }
        }, delayMs);
      },
      markSynced: () => {
        this.clearSyncRetryTimer();
        this.syncRetryAttempt = 0;
        this.dispatchSession({ type: 'SYNC_COMPLETED' });
      },
    };
  }

  public rebuildFromAuthoritativeServer(): void {
    if (this.isDestroyed || !this.socket?.connected) return;
    executeRebuildFromServer(this.getServerRebuildContext(), {
      preserveLocalText: false,
      clearStaleIndexedDbAfterApply: true,
    });
  }

  public flushPendingUpdates(): boolean { return this.outbox.flush(); }
  private initiateYjsSync(): void { executeInitiateYjsSync(this.getServerRebuildContext(), this.sessionMachine.state.httpSavedWhileDisconnected); }

  private getCursorPresenceHost(): CursorPresenceHost {
    return {
      getSocket: () => this.socket, getLocalUserId: () => this.options.user?.id,
      getDoc: () => this.doc, getYText: () => this.yText, getAwareness: () => this.awareness,
      socketToClientIdMap: this.socketToClientIdMap, collaboratorsMap: this.collaboratorsMap,
      getIndexedText: () => this.getIndexedText(), getCoordinateResolver: () => this.coordinateResolver,
      onCollaboratorsChange: (collaborators) => this.emitCollaborators(collaborators),
      getRole: () => this.currentRole, getStatus: () => this.status,
      getIsSynced: () => this.isSynced, getCrossTabBridge: () => this.crossTabBridge,
    };
  }

  private handleInitialDocPresence(docPresence: RemotePresencePayload[]): void { handleInitialDocPresenceHelper(this.getCursorPresenceHost(), docPresence); }
  private handleRemoteCursor(data: RemoteCursorPayload): void { handleRemoteCursorHelper(this.getCursorPresenceHost(), data); }
  private handleUserJoined(data: RemoteUserJoinedPayload): void { handleUserJoinedHelper(this.getCursorPresenceHost(), data); }
  private handleUserLeft(data: { userId?: string; socketId?: string }): void { handleUserLeftHelper(this.getCursorPresenceHost(), data); }

  private setupLocalAwarenessListener(): void {
    this.localAwarenessHandler = bindLocalAwarenessCursorListener(
      this.awareness, this.localAwarenessHandler, () => this.awareness, () => this.scheduleEmitLocalCursor(),
    );
  }

  private scheduleEmitLocalCursor(): void {
    if (this.isDestroyed) return;
    const extracted = extractNextLocalCursor(this.getCursorPresenceHost(), this.lastEmittedCoords);
    if (!extracted) return;
    this.lastEmittedCoords = extracted.nextLastEmittedCoords;
    this.sendCursor(extracted.headRow, extracted.headCol, extracted.selection);
  }

  public sendCursor(row: number, column: number, selection?: RemoteCursorSelection | null): void {
    this.cursorThrottler.send({
      row, column, selection, isDestroyed: () => this.isDestroyed,
      getRole: () => this.currentRole, getCrossTabBridge: () => this.crossTabBridge,
      getSocket: () => this.socket, spaceId: this.spaceId, pageId: this.pageId,
    });
  }

  public setLocalUser(user: CollaboratorUser): void {
    this.awareness.setLocalStateField('user', {
      id: user.id, name: user.name || 'Anonymous Researcher', avatar: user.avatar,
      color: user.color || getAuthorColor(user.id || user.name || 'Anonymous Researcher'),
      role: user.role || 'contributor',
    });
  }

  public destroy(options?: { skipFlush?: boolean; wipeData?: boolean }): void {
    if (this.isDestroyed) return;
    this.clearSyncRetryTimer();
    const shouldEmitDocLeave = shouldEmitDocLeaveOnDestroy(this.sessionMachine.state);
    if (options?.skipFlush) this.outbox.clear();
    else this.flushPendingUpdates();
    this.sessionMachine.dispatch({ type: 'DESTROYED' });
    this.cursorThrottler.clear();
    this.outbox.dispose();
    this.networkUnsubscriber?.();
    this.networkUnsubscriber = null;
    if (this.socket) {
      const socket = this.socket;
      emitSocketDisconnectAndLeave(socket, this.spaceId, this.pageId, shouldEmitDocLeave, false);
      this.socketCleanup?.();
      this.socketCleanup = null;
      if (this.usingSocketPool) {
        socketPool.release(NAMESPACES.PAGES);
      } else {
        socket.disconnect();
      }
    }
    this.usingSocketPool = false;
    this.socket = null;
    this.crossTabBridge?.dispose();
    this.crossTabBridge = null;
    const dbName = this.spaceId && this.pageId ? buildYjsIdbName(this.spaceId, this.pageId) : undefined;
    disposeIndexeddbPersistence(this.indexeddbPersistence, { wipeData: options?.wipeData, dbName });
    this.indexeddbPersistence = null;
    if (this.localAwarenessHandler) this.awareness.off('change', this.localAwarenessHandler);
    if (this.localDocUpdateHandler) this.doc.off('update', this.localDocUpdateHandler);
    this.localAwarenessHandler = null;
    this.localDocUpdateHandler = null;
    this.coordinateResolver = null; this.statusListeners.clear(); this.syncedListeners.clear();
    this.collaboratorsListeners.clear(); this.docReplacedListeners.clear();
    this.awareness.destroy(); this.doc.destroy();
  }
}
