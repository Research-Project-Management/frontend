/**
 * provider.ts
 *
 * Real-Time Socket.IO & Yjs Collaboration Provider for Flux (Overleaf Parity).
 * Connects CodeMirror 6 (via y-codemirror.next) to Backend PagesGateway (/pages)
 * backed by Redis horizontal room fan-out.
 */

import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';
import { Awareness, removeAwarenessStates } from 'y-protocols/awareness';
import { type Socket } from 'socket.io-client';
import { logger } from '@/shared/lib/logger';
import { subscribeNetworkStatus } from '@/shared/lib/network';
import type { IEditorCommandBus } from '@/features/editor/core/bus/command-bus.port';
import { getAuthorColor } from '@/features/editor/domain/collaboration/author-display';
import type { CollaborationPresence } from '../pages/types';
import {
  type YjsCrossTabBridge,
  type CrossTabProviderRole,
} from './cross-tab';
import {
  buildLineStartsIndex,
  getOffsetFromRowCol,
  getRowColFromOffset,
  applyTextDiff,
  applyBinarySyncFrame,
  type CollaboratorUser,
  type ConnectionStatus,
  type CompileProgressPayload,
  type DocContentUpdatedPayload,
  type RemoteCursorSelection,
  type RemoteCursorData,
  type RemotePresencePayload,
  type RemoteCursorPayload,
  type RemoteUserJoinedPayload,
  type YjsSocketIOProviderOptions,
} from './awareness-sync';
import {
  createCrossTabBridgeForProvider,
  createRealtimeSocketInstance,
  dispatchInboundServerEventHelper,
  emitSocketDisconnectAndLeave,
  registerProviderSocketListeners,
  resolveCrossTabTransportConfig,
} from './inbound-events';
import {
  emitMergedUpdatesBatch,
  executeInitiateYjsSync,
  swapDocAndAwarenessAfterRebuild,
  type ServerRebuildContext,
} from './server-rebuild';
import {
  CursorBroadcastThrottler,
  extractNextLocalCursor,
  handleInitialDocPresenceHelper,
  handleRemoteCursorHelper,
  handleUserJoinedHelper,
  handleUserLeftHelper,
  type CursorPresenceHost,
} from './cursor-presence';

export {
  buildLineStartsIndex,
  getOffsetFromRowCol,
  getRowColFromOffset,
  applyTextDiff,
  type CollaboratorUser,
  type ConnectionStatus,
  type CompileProgressPayload,
  type DocContentUpdatedPayload,
  type RemoteCursorSelection,
  type RemoteCursorData,
  type RemotePresencePayload,
  type RemoteCursorPayload,
  type RemoteUserJoinedPayload,
  type YjsSocketIOProviderOptions,
};

export class YjsSocketIOProvider {
  /** Mutable: replaced when rebuilding from the server (see onDocReplaced). */
  public doc: Y.Doc;
  public yText: Y.Text;
  public awareness: Awareness;
  public readonly spaceId: string;
  public readonly pageId: string;

  public status: ConnectionStatus = 'connecting';
  public isSynced: boolean = false;

  private socket: Socket | null = null;
  private options: YjsSocketIOProviderOptions;
  private commandBus?: IEditorCommandBus;
  private socketToClientIdMap = new Map<string, number>();
  private collaboratorsMap = new Map<string, CollaborationPresence>();
  private destroyed = false;
  private lastEmittedCoords: { row: number; col: number } | null = null;
  private pendingUpdates: Uint8Array[] = [];
  private updateBatchTimer: ReturnType<typeof setTimeout> | null = null;
  private updateRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private updateRetryAttempt = 0;
  private readonly cursorThrottler = new CursorBroadcastThrottler();
  private networkUnsubscriber: (() => void) | null = null;
  private cachedText: string | null = null;
  private cachedLineStarts: number[] | null = null;
  private isEvicted = false;
  private crossTabBridge: YjsCrossTabBridge | null = null;
  private indexeddbPersistence: IndexeddbPersistence | null = null;
  private currentRole: CrossTabProviderRole = 'standalone';

  private statusListeners = new Set<(status: ConnectionStatus) => void>();
  private syncedListeners = new Set<() => void>();
  private localDocUpdateHandler: ((update: Uint8Array, origin: unknown) => void) | null = null;
  private localAwarenessHandler:
    | ((changes: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => void)
    | null = null;
  private httpSavedWhileDisconnected = false;
  private resyncInFlight = false;
  private readonly docReplacedListeners = new Set<(provider: YjsSocketIOProvider) => void>();

  public get isDestroyed(): boolean {
    return this.destroyed;
  }

  public get role(): CrossTabProviderRole {
    return this.currentRole;
  }

  public get pendingUpdateCount(): number {
    return this.pendingUpdates.length;
  }

  public get needsServerRebuild(): boolean {
    return this.httpSavedWhileDisconnected;
  }

  private attachIndexeddbPersistence(): void {
    if (
      typeof window === 'undefined' ||
      typeof indexedDB === 'undefined' ||
      !this.spaceId ||
      !this.pageId
    ) {
      return;
    }
    try {
      const dbName = `flux-yjs:${this.spaceId}:${this.pageId}`;
      this.indexeddbPersistence = new IndexeddbPersistence(dbName, this.doc);
    } catch (err) {
      logger.debug('[YjsSocketIOProvider] IndexedDB CRDT persistence unavailable', {
        error: err,
      });
      this.indexeddbPersistence = null;
    }
  }

  constructor(
    spaceId: string,
    pageId: string,
    doc?: Y.Doc,
    options: YjsSocketIOProviderOptions = {},
  ) {
    this.spaceId = spaceId;
    this.pageId = pageId;
    this.doc = doc || new Y.Doc();
    this.yText = this.doc.getText('latex');
    this.awareness = new Awareness(this.doc);
    this.options = options;
    this.commandBus = options.commandBus;

    if (options.user) this.setLocalUser(options.user);
    this.setupLocalAwarenessListener();
    this.setupLocalDocListener();
    this.attachIndexeddbPersistence();

    const { canBroadcast, resolvedLocks, useMultiplexing } = resolveCrossTabTransportConfig(
      options,
    );

    if (typeof window !== 'undefined' && spaceId && pageId) {
      if (canBroadcast) {
        if (useMultiplexing) this.currentRole = 'follower';
        this.crossTabBridge = createCrossTabBridgeForProvider({
          spaceId,
          pageId,
          options,
          locksApi: resolvedLocks,
          enableMultiplexing: useMultiplexing,
          isDestroyed: () => this.destroyed,
          getDoc: () => this.doc,
          getRole: () => this.currentRole,
          setRole: (role) => {
            this.currentRole = role;
          },
          getStatus: () => this.status,
          setStatus: (s) => {
            this.status = s;
          },
          getIsSynced: () => this.isSynced,
          setIsSynced: (s) => {
            this.isSynced = s;
          },
          getSocket: () => this.socket,
          connect: () => this.connect(),
          queueLeaderUpdate: (update) => this.queueLeaderUpdate(update),
          flushPendingUpdates: () => this.flushPendingUpdates(),
          broadcastLeaderPresence: () => this.broadcastLeaderPresence(),
          clearPendingUpdates: () => {
            this.pendingUpdates = [];
          },
          collaboratorsMap: this.collaboratorsMap,
          emitStatus: (s) => this.emitStatus(s),
          emitSynced: () => this.emitSynced(),
          dispatchInboundServerEvent: (ev, payload) => this.dispatchInboundServerEvent(ev, payload),
        });
      } else {
        this.connect();
      }
    } else {
      this.status = 'connected';
      this.isSynced = true;
      this.emitStatus('connected');
      options.onSynced?.();
    }
  }

  private queueLeaderUpdate(update: Uint8Array): void {
    this.pendingUpdates.push(update);
    if (this.pendingUpdates.length > 256) {
      this.pendingUpdates = [Y.mergeUpdates(this.pendingUpdates)];
    }
    if (this.socket?.connected && !this.updateBatchTimer) {
      this.updateBatchTimer = setTimeout(() => {
        this.updateBatchTimer = null;
        this.flushPendingUpdates();
      }, 20);
    }
  }

  private broadcastLeaderPresence(): void {
    if (this.currentRole === 'leader') {
      this.crossTabBridge?.broadcastLeaderStatus(
        this.status,
        this.isSynced,
        Array.from(this.collaboratorsMap.values()),
      );
    }
  }

  public subscribeStatus(listener: (status: ConnectionStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public subscribeSynced(listener: () => void): () => void {
    this.syncedListeners.add(listener);
    return () => {
      this.syncedListeners.delete(listener);
    };
  }

  public setInitialContent(content?: string): void {
    if (!content) return;
    this.options.initialContent = content;
    if (this.isSynced && this.yText.length === 0) {
      this.doc.transact(() => {
        this.yText.insert(0, content);
      }, 'local-init');
    }
  }

  private emitSynced(): void {
    this.options.onSynced?.();
    for (const listener of this.syncedListeners) {
      try {
        listener();
      } catch (err) {
        logger.warn('[YjsSocketIOProvider] Synced listener error', { error: err });
      }
    }
    this.broadcastLeaderPresence();
  }

  private emitStatus(status: ConnectionStatus): void {
    this.options.onStatusChange?.(status);
    for (const listener of this.statusListeners) {
      try {
        listener(status);
      } catch (err) {
        logger.warn('[YjsSocketIOProvider] Status listener error', { error: err });
      }
    }
    this.broadcastLeaderPresence();
  }

  public setCommandBus(bus: IEditorCommandBus): void {
    this.commandBus = bus;
  }

  private connect(): void {
    try {
      this.socket = createRealtimeSocketInstance(this.options);
      this.registerSocketEvents();

      if (typeof window !== 'undefined' && !this.networkUnsubscriber) {
        this.networkUnsubscriber = subscribeNetworkStatus((online) => {
          if (online && !this.destroyed && this.socket && !this.socket.connected) {
            this.status = 'connecting';
            this.emitStatus('connecting');
            this.socket.connect();
          }
        });
      }
    } catch (err) {
      logger.warn('[YjsSocketIOProvider] Failed to initialize Socket.IO client', { error: err });
      this.status = 'disconnected';
      this.emitStatus('disconnected');
    }
  }

  private applySyncFrame(
    data: Uint8Array | ArrayLike<number>,
    targetDoc: Y.Doc,
    emitStep2Reply: boolean,
  ): void {
    applyBinarySyncFrame(data, targetDoc, this.socket, this.spaceId, this.pageId, emitStep2Reply);
  }

  private registerSocketEvents(): void {
    if (!this.socket) return;
    registerProviderSocketListeners(this.socket, {
      spaceId: this.spaceId,
      pageId: this.pageId,
      isDestroyed: () => this.destroyed,
      isEvicted: () => this.isEvicted,
      onConnected: () => {
        this.status = 'connected';
        this.emitStatus('connected');
      },
      onInitialDocPresence: (docPresence) => this.handleInitialDocPresence(docPresence),
      onInitiateYjsSync: () => this.initiateYjsSync(),
      onDisconnect: () => {
        this.status = 'disconnected';
        const remoteClientIds = Array.from(this.socketToClientIdMap.values());
        if (remoteClientIds.length > 0) {
          removeAwarenessStates(this.awareness, remoteClientIds, 'socket.io');
          this.socketToClientIdMap.clear();
        }
        this.collaboratorsMap.clear();
        this.options.onCollaboratorsChange?.([]);
        this.emitStatus('disconnected');
      },
      onConnectError: () => {
        if (this.status !== 'connecting') {
          this.status = 'connecting';
          this.emitStatus('connecting');
        }
      },
      onSyncUpdate: (payload) => {
        try {
          this.applySyncFrame(payload.data, this.doc, true);
        } catch (_err) {
          try {
            const raw = payload.data instanceof Uint8Array ? payload.data : new Uint8Array(payload.data);
            Y.applyUpdate(this.doc, raw, 'socket.io');
          } catch (applyErr) {
            logger.warn('[YjsSocketIOProvider] Error applying incoming sync:update', { error: applyErr });
          }
        }
      },
      onSyncStep2: (payload) => {
        try {
          this.applySyncFrame(payload.data, this.doc, false);
        } catch (err) {
          logger.warn('[YjsSocketIOProvider] Error applying incoming sync:step2', { error: err });
        }
      },
      onRemoteCursor: (data) => this.handleRemoteCursor(data),
      onUserJoined: (data) => this.handleUserJoined(data),
      onUserLeft: (data) => this.handleUserLeft(data),
      onRelayableEvent: (eventName, data) => {
        this.dispatchInboundServerEvent(eventName, data);
        if (this.currentRole === 'leader') {
          this.crossTabBridge?.broadcastRemoteEvent(eventName, data);
        }
      },
    });
  }

  private clearUpdateRetryTimer(): void {
    if (this.updateRetryTimer) {
      clearTimeout(this.updateRetryTimer);
      this.updateRetryTimer = null;
    }
  }

  private scheduleFailedUpdateRetry(): void {
    if (this.destroyed || this.updateRetryTimer) return;
    const delayMs = Math.min(10_000, 500 * Math.pow(2, this.updateRetryAttempt));
    this.updateRetryAttempt = Math.min(this.updateRetryAttempt + 1, 6);
    this.updateRetryTimer = setTimeout(() => {
      this.updateRetryTimer = null;
      if (!this.destroyed && this.pendingUpdates.length > 0) {
        this.flushPendingUpdates();
      }
    }, delayMs);
  }

  private dispatchInboundServerEvent(eventName: string, rawData: unknown): void {
    dispatchInboundServerEventHelper(
      {
        spaceId: this.spaceId,
        pageId: this.pageId,
        isDestroyed: () => this.destroyed,
        getCommandBus: () => this.commandBus,
        onDocEvicted: () => {
          this.isEvicted = true;
          this.pendingUpdates = [];
          this.updateRetryAttempt = 0;
          this.clearUpdateRetryTimer();
          if (this.updateBatchTimer) {
            clearTimeout(this.updateBatchTimer);
            this.updateBatchTimer = null;
          }
          this.isSynced = false;
          this.status = 'disconnected';
          this.emitStatus('disconnected');
          this.options.onEvicted?.(this.pageId);
        },
      },
      eventName,
      rawData,
    );
  }

  private getIndexedText(): { text: string; lineStarts: number[] } {
    if (this.cachedText === null || this.cachedLineStarts === null) {
      this.cachedText = this.yText.toString();
      this.cachedLineStarts = buildLineStartsIndex(this.cachedText);
    }
    return { text: this.cachedText, lineStarts: this.cachedLineStarts };
  }

  private setupLocalDocListener(): void {
    const doc = this.doc;
    if (this.localDocUpdateHandler) doc.off('update', this.localDocUpdateHandler);
    this.localDocUpdateHandler = (update: Uint8Array, origin: unknown) => {
      if (doc !== this.doc) return;
      this.cachedText = null;
      this.cachedLineStarts = null;
      if (origin === 'local-init' || origin === 'broadcast-channel' || this.destroyed) return;
      if (origin === 'socket.io') {
        this.crossTabBridge?.broadcastDocUpdate(update, true);
        return;
      }

      this.crossTabBridge?.broadcastDocUpdate(update, false);
      this.pendingUpdates.push(update);
      if (this.pendingUpdates.length > 256) {
        this.pendingUpdates = [Y.mergeUpdates(this.pendingUpdates)];
      }
      if (this.currentRole === 'follower' || !this.socket?.connected || this.updateBatchTimer) return;

      this.updateBatchTimer = setTimeout(() => {
        this.updateBatchTimer = null;
        this.flushPendingUpdates();
      }, 20);
    };
    doc.on('update', this.localDocUpdateHandler);
  }

  public markHttpSaved(): void {
    if (this.destroyed) return;
    if (!this.socket || !this.socket.connected) {
      this.httpSavedWhileDisconnected = true;
    }
  }

  public onDocReplaced(listener: (provider: YjsSocketIOProvider) => void): () => void {
    this.docReplacedListeners.add(listener);
    return () => {
      this.docReplacedListeners.delete(listener);
    };
  }

  private getServerRebuildContext(): ServerRebuildContext {
    return {
      spaceId: this.spaceId,
      pageId: this.pageId,
      getSocket: () => this.socket,
      isDestroyed: () => this.destroyed,
      isResyncInFlight: () => this.resyncInFlight,
      setResyncInFlight: (inFlight) => {
        this.resyncInFlight = inFlight;
      },
      getDoc: () => this.doc,
      getYText: () => this.yText,
      getInitialContent: () => this.options.initialContent,
      applySyncFrame: (data, targetDoc, emitStep2Reply) =>
        this.applySyncFrame(data, targetDoc, emitStep2Reply),
      completeRebuild: (freshDoc) => {
        const oldDoc = this.doc;
        const oldAwareness = this.awareness;
        const oldHandler = this.localDocUpdateHandler;
        if (this.localAwarenessHandler) {
          oldAwareness.off('change', this.localAwarenessHandler);
          this.localAwarenessHandler = null;
        }
        if (this.indexeddbPersistence) {
          void this.indexeddbPersistence.destroy().catch(() => undefined);
          this.indexeddbPersistence = null;
        }
        this.pendingUpdates = [];
        this.updateRetryAttempt = 0;
        this.clearUpdateRetryTimer();
        if (this.updateBatchTimer) {
          clearTimeout(this.updateBatchTimer);
          this.updateBatchTimer = null;
        }
        this.localDocUpdateHandler = null;
        this.cachedText = null;
        this.cachedLineStarts = null;
        this.httpSavedWhileDisconnected = false;

        swapDocAndAwarenessAfterRebuild({
          freshDoc,
          oldDoc,
          oldAwareness,
          localDocUpdateHandler: oldHandler,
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
            this.isSynced = true;
            for (const listener of this.docReplacedListeners) {
              try {
                listener(this);
              } catch (err) {
                logger.warn('[YjsSocketIOProvider] doc-replaced listener error', { error: err });
              }
            }
            this.emitSynced();
          },
          crossTabBridge: this.crossTabBridge,
          role: this.currentRole,
        });
      },
      flushPendingUpdates: () => this.flushPendingUpdates(),
      markSynced: () => {
        this.isSynced = true;
        this.emitSynced();
      },
    };
  }

  public flushPendingUpdates(): boolean {
    if (this.updateBatchTimer) {
      clearTimeout(this.updateBatchTimer);
      this.updateBatchTimer = null;
    }
    this.clearUpdateRetryTimer();
    if (
      this.destroyed ||
      this.currentRole === 'follower' ||
      this.httpSavedWhileDisconnected ||
      this.resyncInFlight ||
      !this.socket ||
      !this.socket.connected
    ) {
      return false;
    }
    if (this.pendingUpdates.length === 0) return true;

    const updatesToEmit = this.pendingUpdates;
    this.pendingUpdates = [];
    emitMergedUpdatesBatch({
      socket: this.socket,
      spaceId: this.spaceId,
      pageId: this.pageId,
      updates: updatesToEmit,
      isDestroyed: () => this.destroyed,
      onFailureRequeue: (mergedData) => {
        this.pendingUpdates = [mergedData, ...this.pendingUpdates];
        this.scheduleFailedUpdateRetry();
      },
      onBatchSucceeded: () => {
        this.updateRetryAttempt = 0;
      },
      getPendingCount: () => this.pendingUpdates.length,
      onUpdatesAcked: this.options.onUpdatesAcked,
      role: this.currentRole,
      crossTabBridge: this.crossTabBridge,
    });
    return true;
  }

  private initiateYjsSync(): void {
    executeInitiateYjsSync(this.getServerRebuildContext(), this.httpSavedWhileDisconnected);
  }

  private getCursorPresenceHost(): CursorPresenceHost {
    return {
      getSocket: () => this.socket,
      getLocalUserId: () => this.options.user?.id,
      getDoc: () => this.doc,
      getYText: () => this.yText,
      getAwareness: () => this.awareness,
      socketToClientIdMap: this.socketToClientIdMap,
      collaboratorsMap: this.collaboratorsMap,
      getIndexedText: () => this.getIndexedText(),
      onCollaboratorsChange: this.options.onCollaboratorsChange,
      getRole: () => this.currentRole,
      getStatus: () => this.status,
      getIsSynced: () => this.isSynced,
      getCrossTabBridge: () => this.crossTabBridge,
    };
  }

  private handleInitialDocPresence(docPresence: RemotePresencePayload[]): void {
    handleInitialDocPresenceHelper(this.getCursorPresenceHost(), docPresence);
  }

  private handleRemoteCursor(data: RemoteCursorPayload): void {
    handleRemoteCursorHelper(this.getCursorPresenceHost(), data);
  }

  private handleUserJoined(data: RemoteUserJoinedPayload): void {
    handleUserJoinedHelper(this.getCursorPresenceHost(), data);
  }

  private handleUserLeft(data: { userId?: string; socketId?: string }): void {
    handleUserLeftHelper(this.getCursorPresenceHost(), data);
  }

  private setupLocalAwarenessListener(): void {
    const awareness = this.awareness;
    if (this.localAwarenessHandler) {
      awareness.off('change', this.localAwarenessHandler);
    }
    this.localAwarenessHandler = (
      { added, updated }: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown,
    ) => {
      if (awareness !== this.awareness || origin === 'socket.io') return;
      if (added.includes(awareness.clientID) || updated.includes(awareness.clientID)) {
        this.scheduleEmitLocalCursor();
      }
    };
    awareness.on('change', this.localAwarenessHandler);
  }

  private scheduleEmitLocalCursor(): void {
    if (this.destroyed) return;
    const extracted = extractNextLocalCursor(this.getCursorPresenceHost(), this.lastEmittedCoords);
    if (!extracted) return;
    this.lastEmittedCoords = extracted.nextLastEmittedCoords;
    this.sendCursor(extracted.headRow, extracted.headCol, extracted.selection);
  }

  public sendCursor(row: number, column: number, selection?: RemoteCursorSelection | null): void {
    this.cursorThrottler.send({
      row,
      column,
      selection,
      isDestroyed: () => this.destroyed,
      getRole: () => this.currentRole,
      getCrossTabBridge: () => this.crossTabBridge,
      getSocket: () => this.socket,
      spaceId: this.spaceId,
      pageId: this.pageId,
    });
  }

  public setLocalUser(user: CollaboratorUser): void {
    this.awareness.setLocalStateField('user', {
      id: user.id,
      name: user.name || 'Anonymous Researcher',
      avatar: user.avatar,
      color: user.color || getAuthorColor(user.id || user.name || 'Anonymous Researcher'),
      role: user.role || 'contributor',
    });
  }

  public destroy(options?: { skipFlush?: boolean }): void {
    if (this.destroyed) return;

    if (options?.skipFlush) {
      if (this.updateBatchTimer) {
        clearTimeout(this.updateBatchTimer);
        this.updateBatchTimer = null;
      }
      this.pendingUpdates = [];
    } else {
      this.flushPendingUpdates();
    }

    this.destroyed = true;

    this.cursorThrottler.clear();
    this.clearUpdateRetryTimer();
    if (this.updateBatchTimer) {
      clearTimeout(this.updateBatchTimer);
      this.updateBatchTimer = null;
    }

    if (this.networkUnsubscriber) {
      this.networkUnsubscriber();
      this.networkUnsubscriber = null;
    }

    if (this.socket) {
      emitSocketDisconnectAndLeave(
        this.socket,
        this.spaceId,
        this.pageId,
        this.isEvicted,
      );
      this.socket = null;
    }

    if (this.crossTabBridge) {
      this.crossTabBridge.dispose();
      this.crossTabBridge = null;
    }

    if (this.indexeddbPersistence) {
      void this.indexeddbPersistence.destroy().catch(() => undefined);
      this.indexeddbPersistence = null;
    }

    if (this.localAwarenessHandler) {
      this.awareness.off('change', this.localAwarenessHandler);
      this.localAwarenessHandler = null;
    }
    if (this.localDocUpdateHandler) {
      this.doc.off('update', this.localDocUpdateHandler);
      this.localDocUpdateHandler = null;
    }
    this.awareness.destroy();
    this.doc.destroy();
  }
}
