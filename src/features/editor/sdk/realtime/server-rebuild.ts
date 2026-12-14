/**
 * server-rebuild.ts
 *
 * Pure Yjs initial sync, stale IndexedDB lineage guard, safe post-apply IndexedDB wipe,
 * and HTTP-save-while-disconnected document rebuild helpers.
 * Free of UI toast (`sonner`) and Zustand store (`useSettingsStore` / `usePageStore`) couplings.
 */

import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';
import * as syncProtocol from 'y-protocols/sync';
import * as decoding from 'lib0/decoding';
import { Awareness } from 'y-protocols/awareness';
import type { Socket } from 'socket.io-client';
import { logger } from '@/shared/lib/logger';
import type { YjsCrossTabBridge } from './cross-tab';
import { applyTextDiff, encodeYjsSyncStep1, type RemotePresencePayload } from './awareness-sync';
import {
  extractAuthErrorCode,
  isNonRetryableSyncRejection,
  type SyncUpdateAckResponse,
} from './sync-session.machine';
import { computeBackoffDelayMs } from './outbox-batcher';
import {
  buildYjsIdbName,
  recordOpenedYjsIdb,
  removeYjsIdbFromManifest,
  safeDeleteIndexedDatabase,
} from './yjs-idb-janitor';

export {
  computeBackoffDelayMs,
  extractAuthErrorCode,
  isNonRetryableSyncRejection,
  type SyncUpdateAckResponse,
};

let activeYjsDbChecker: ((dbName: string) => boolean) | undefined;

export function registerActiveYjsDbChecker(checker: (dbName: string) => boolean): void {
  activeYjsDbChecker = checker;
}

export function createIndexeddbPersistenceForDoc(
  spaceId: string,
  pageId: string,
  doc: Y.Doc,
): IndexeddbPersistence | null {
  if (
    typeof window === 'undefined' ||
    typeof indexedDB === 'undefined' ||
    !spaceId ||
    !pageId
  ) {
    return null;
  }
  const dbName = buildYjsIdbName(spaceId, pageId);
  try {
    const persistence = new IndexeddbPersistence(dbName, doc);
    recordOpenedYjsIdb(dbName, activeYjsDbChecker);
    return persistence;
  } catch (err) {
    logger.debug('[YjsSocketIOProvider] IndexedDB CRDT persistence unavailable', { error: err });
    return null;
  }
}

export function disposeIndexeddbPersistence(
  instance: IndexeddbPersistence | null,
  options?: { wipeData?: boolean; dbName?: string },
): void {
  if (!instance) {
    if (options?.wipeData && options.dbName) {
      removeYjsIdbFromManifest(options.dbName);
      safeDeleteIndexedDatabase(options.dbName);
    }
    return;
  }
  const resolvedDbName = options?.dbName || (instance as { name?: string }).name;
  if (options?.wipeData) {
    if (typeof instance.clearData === 'function') {
      void instance.clearData().catch(() => undefined);
    } else {
      void instance.destroy().catch(() => undefined);
    }
    if (resolvedDbName) {
      removeYjsIdbFromManifest(resolvedDbName);
      safeDeleteIndexedDatabase(resolvedDbName);
    }
    return;
  }
  void instance.destroy().catch(() => undefined);
}

export function isIndexeddbUpdateOrigin(
  origin: unknown,
  activeInstance: IndexeddbPersistence | null,
): boolean {
  if (!origin) return false;
  if (origin === 'indexeddb' || (activeInstance && origin === activeInstance)) {
    return true;
  }
  return origin instanceof IndexeddbPersistence;
}

/**
 * Detects whether `localDoc` holds stale IndexedDB CRDT clocks from an unmerged lineage
 * (e.g. before a server cold-room eviction, History restore, or Git pull) when no live
 * local session edits occurred on this provider.
 */
export function isStaleLocalLineageVsServer(
  localDoc: Y.Doc,
  serverSyncFrame: Uint8Array | ArrayLike<number>,
): boolean {
  const localSV = Y.decodeStateVector(Y.encodeStateVector(localDoc));
  let hasLocalItems = false;
  for (const clock of localSV.values()) {
    if (clock > 0) {
      hasLocalItems = true;
      break;
    }
  }
  if (!hasLocalItems) return false;

  const rawData =
    serverSyncFrame instanceof Uint8Array ? serverSyncFrame : new Uint8Array(serverSyncFrame);
  if (rawData.byteLength === 0) return false;

  const decoder = decoding.createDecoder(rawData);
  let explicitServerSV: Map<number, number> | null = null;
  const probeDoc = new Y.Doc();
  try {
    while (decoding.hasContent(decoder)) {
      const msgType = decoding.readVarUint(decoder);
      if (msgType === syncProtocol.messageYjsSyncStep1) {
        const svBytes = decoding.readVarUint8Array(decoder);
        explicitServerSV = Y.decodeStateVector(svBytes);
      } else if (
        msgType === syncProtocol.messageYjsSyncStep2 ||
        msgType === syncProtocol.messageYjsUpdate
      ) {
        const updateBytes = decoding.readVarUint8Array(decoder);
        Y.applyUpdate(probeDoc, updateBytes, 'stale-lineage-probe');
      } else {
        break;
      }
    }

    const effectiveServerSV =
      explicitServerSV ?? Y.decodeStateVector(Y.encodeStateVector(probeDoc));
    let serverHasAuthoritativeState = probeDoc.getText('latex').length > 0;
    if (!serverHasAuthoritativeState) {
      for (const clock of effectiveServerSV.values()) {
        if (clock > 0) {
          serverHasAuthoritativeState = true;
          break;
        }
      }
    }
    if (!serverHasAuthoritativeState) return false;

    for (const [clientId, localClock] of localSV.entries()) {
      if (localClock > (effectiveServerSV.get(clientId) ?? 0)) {
        return true;
      }
    }
    return false;
  } catch (_err) {
    // Malformed frame falls back to standard sync handling
    return false;
  } finally {
    probeDoc.destroy();
  }
}

export interface ServerRebuildContext {
  readonly spaceId: string;
  readonly pageId: string;
  readonly getSocket: () => Socket | null;
  readonly isDestroyed: () => boolean;
  readonly isResyncInFlight: () => boolean;
  readonly onRebuildStarted: () => void;
  readonly onRebuildFailed: () => void;
  readonly getDoc: () => Y.Doc;
  readonly getYText: () => Y.Text;
  readonly getInitialContent: () => string | undefined;
  readonly hasUnsavedSessionEdits?: () => boolean;
  readonly clearStaleIndexedDb?: () => void;
  readonly applySyncFrame: (
    data: Uint8Array | ArrayLike<number>,
    targetDoc: Y.Doc,
    emitStep2Reply: boolean,
  ) => void;
  readonly completeRebuild: (freshDoc: Y.Doc, options?: { preserveLocalText?: boolean }) => void;
  readonly flushPendingUpdates: () => boolean;
  readonly markSynced: () => void;
  readonly onSyncRejected?: (res: SyncUpdateAckResponse) => void;
  readonly scheduleSyncRetry?: () => void;
}

function isBinaryFrame(val: unknown): val is Uint8Array | ArrayLike<number> {
  if (val instanceof Uint8Array || Array.isArray(val)) return true;
  return (
    typeof val === 'object' &&
    val !== null &&
    'length' in val &&
    typeof val.length === 'number'
  );
}

export function executeRebuildFromServer(
  ctx: ServerRebuildContext,
  options?: { preserveLocalText?: boolean; clearStaleIndexedDbAfterApply?: boolean },
): void {
  const socket = ctx.getSocket();
  if (!socket || !socket.connected || ctx.isDestroyed() || ctx.isResyncInFlight()) return;
  ctx.onRebuildStarted();
  const preserveLocalText = options?.preserveLocalText ?? true;

  const freshDoc = new Y.Doc();
  const step1Data = encodeYjsSyncStep1(freshDoc);

  socket.emit(
    'doc:sync:step1',
    { spaceId: ctx.spaceId, docId: ctx.pageId, data: step1Data },
    (res?: { success?: boolean; data?: unknown; error?: string }) => {
      if (ctx.isDestroyed()) {
        freshDoc.destroy();
        return;
      }
      if (!res?.success) {
        ctx.onRebuildFailed();
        logger.warn('[YjsSocketIOProvider] Server rebuild failed; will retry on reconnect', {
          error: res?.error,
        });
        freshDoc.destroy();
        return;
      }
      try {
        if (isBinaryFrame(res.data)) {
          ctx.applySyncFrame(res.data, freshDoc, false);
        }
      } catch (err) {
        ctx.onRebuildFailed();
        logger.warn('[YjsSocketIOProvider] Error applying server state during rebuild', {
          error: err,
        });
        freshDoc.destroy();
        return;
      }

      // Safe IndexedDB clear order: wipe stale local IndexedDB ONLY AFTER authoritative
      // server `step1` payload has arrived and been applied cleanly onto `freshDoc`.
      if (options?.clearStaleIndexedDbAfterApply) {
        ctx.clearStaleIndexedDb?.();
      }
      ctx.completeRebuild(freshDoc, { preserveLocalText });
    },
  );
}

export function executeInitiateYjsSync(
  ctx: ServerRebuildContext,
  needsServerRebuild: boolean,
): void {
  const socket = ctx.getSocket();
  if (!socket || !socket.connected || ctx.isDestroyed()) return;

  if (needsServerRebuild) {
    executeRebuildFromServer(ctx, { preserveLocalText: true });
    return;
  }

  const doc = ctx.getDoc();
  const step1Payload = encodeYjsSyncStep1(doc);

  socket.emit(
    'doc:sync:step1',
    {
      spaceId: ctx.spaceId,
      docId: ctx.pageId,
      data: step1Payload,
    },
    (res?: SyncUpdateAckResponse & { data?: unknown }) => {
      if (ctx.isDestroyed()) return;
      if (!res?.success) {
        logger.warn('[YjsSocketIOProvider] Initial doc:sync:step1 failed', {
          error: res?.error,
          code: res?.code,
        });
        if (isNonRetryableSyncRejection(res)) {
          ctx.onSyncRejected?.(res ?? {});
          return;
        }
        ctx.scheduleSyncRetry?.();
        return;
      }
      const currentDoc = ctx.getDoc();
      const currentYText = ctx.getYText();
      if (isBinaryFrame(res.data)) {
        const frameData = res.data;
        const hasSessionEdits = ctx.hasUnsavedSessionEdits?.() ?? false;
        if (!hasSessionEdits && isStaleLocalLineageVsServer(currentDoc, frameData)) {
          logger.info(
            '[YjsSocketIOProvider] Stale IndexedDB lineage detected; rebuilding cleanly from server',
          );
          executeRebuildFromServer(ctx, {
            preserveLocalText: false,
            clearStaleIndexedDbAfterApply: true,
          });
          return;
        }
        try {
          ctx.applySyncFrame(frameData, currentDoc, true);
        } catch (err) {
          logger.warn('[YjsSocketIOProvider] Error processing sync:step2 from server', {
            error: err,
          });
        }
      }
      const initialContent = ctx.getInitialContent();
      if (currentYText.length === 0 && initialContent) {
        currentDoc.transact(() => {
          currentYText.insert(0, initialContent);
        }, 'local-init');
      }
      ctx.flushPendingUpdates();
      ctx.markSynced();
    },
  );
}

export function swapDocAndAwarenessAfterRebuild(params: {
  freshDoc: Y.Doc;
  oldDoc: Y.Doc;
  oldAwareness: Awareness;
  localDocUpdateHandler: ((update: Uint8Array, origin: unknown) => void) | null;
  preserveLocalText?: boolean;
  flushPendingUpdates: () => boolean;
  rebindListenersAndUser: (newDoc: Y.Doc, newAwareness: Awareness) => void;
  notifyDocReplaced: () => void;
  crossTabBridge: YjsCrossTabBridge | null;
  role: string;
}): void {
  const {
    freshDoc,
    oldDoc,
    oldAwareness,
    localDocUpdateHandler,
    preserveLocalText = true,
    flushPendingUpdates,
    rebindListenersAndUser,
    notifyDocReplaced,
    crossTabBridge,
    role,
  } = params;

  const localText = oldDoc.getText('latex').toJSON();
  if (localDocUpdateHandler) {
    oldDoc.off('update', localDocUpdateHandler);
  }
  const newYText = freshDoc.getText('latex');
  const newAwareness = new Awareness(freshDoc);
  rebindListenersAndUser(freshDoc, newAwareness);

  if (preserveLocalText && localText.length > 0 && newYText.toJSON() !== localText) {
    applyTextDiff(newYText, localText, 'local-resync');
  }
  flushPendingUpdates();
  notifyDocReplaced();
  if (role === 'leader') {
    crossTabBridge?.sendFullSync();
  }
  setTimeout(() => {
    oldAwareness.destroy();
    oldDoc.destroy();
  }, 0);
}

export function notifyListenerSet<T>(
  listeners: ReadonlySet<(arg: T) => void>,
  arg: T,
  label: string,
): void {
  for (const listener of listeners) {
    try {
      listener(arg);
    } catch (err) {
      logger.warn(`[YjsSocketIOProvider] ${label} listener error`, { error: err });
    }
  }
}

export function applySyncUpdateWithRawFallback(
  data: Uint8Array | ArrayLike<number>,
  doc: Y.Doc,
  applyFrame: (d: Uint8Array | ArrayLike<number>, target: Y.Doc, emitReply: boolean) => void,
): void {
  try {
    applyFrame(data, doc, true);
  } catch (_err) {
    try {
      const raw = data instanceof Uint8Array ? data : new Uint8Array(data);
      Y.applyUpdate(doc, raw, 'socket.io');
    } catch (applyErr) {
      logger.warn('[YjsSocketIOProvider] Error applying incoming sync:update', { error: applyErr });
    }
  }
}

export function applySyncStep2Safely(
  data: Uint8Array | ArrayLike<number>,
  doc: Y.Doc,
  applyFrame: (d: Uint8Array | ArrayLike<number>, target: Y.Doc, emitReply: boolean) => void,
): void {
  try {
    applyFrame(data, doc, false);
  } catch (err) {
    logger.warn('[YjsSocketIOProvider] Error applying incoming sync:step2', { error: err });
  }
}

export function bindLocalYjsDocUpdateListener(opts: {
  doc: Y.Doc;
  prevHandler: ((update: Uint8Array, origin: unknown) => void) | null;
  getCurrentDoc: () => Y.Doc;
  getIndexeddbPersistence: () => IndexeddbPersistence | null;
  isDestroyed: () => boolean;
  canEnqueueLocal: () => boolean;
  onInvalidateTextIndex: () => void;
  onSocketOriginUpdate: (update: Uint8Array) => void;
  onAcceptedLocalEdit: (update: Uint8Array) => void;
}): (update: Uint8Array, origin: unknown) => void {
  if (opts.prevHandler) opts.doc.off('update', opts.prevHandler);
  const handler = (update: Uint8Array, origin: unknown) => {
    if (opts.doc !== opts.getCurrentDoc()) return;
    opts.onInvalidateTextIndex();
    if (
      origin === 'remote-content-updated' ||
      origin === 'broadcast-channel' ||
      isIndexeddbUpdateOrigin(origin, opts.getIndexeddbPersistence()) ||
      opts.isDestroyed()
    ) {
      return;
    }
    if (origin === 'socket.io') {
      opts.onSocketOriginUpdate(update);
      return;
    }
    if (!opts.canEnqueueLocal()) return;
    opts.onAcceptedLocalEdit(update);
  };
  opts.doc.on('update', handler);
  return handler;
}

export interface RoomJoinAccessData {
  readonly role?: string;
  readonly canWrite?: boolean;
}

export interface RoomJoinHandshakeHost {
  readonly spaceId: string;
  readonly pageId: string;
  readonly isDestroyed: () => boolean;
  readonly canJoinDocRoom: () => boolean;
  readonly onConnectError: () => void;
  readonly onJoinRejected?: (res: SyncUpdateAckResponse) => void;
  readonly onReadOnlyAccess?: () => void;
  readonly onInitialDocPresence: (presence: RemotePresencePayload[]) => void;
  readonly onInitiateYjsSync: () => void;
  readonly syncReadOnly: (spaceId: string, access: RoomJoinAccessData) => void;
}

export function createRoomJoinHandshakeRunner(socket: Socket, host: RoomJoinHandshakeHost) {
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryAttempt = 0;

  const clear = () => {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const handleFailure = (failedRes?: SyncUpdateAckResponse) => {
    if (isNonRetryableSyncRejection(failedRes)) {
      host.onJoinRejected?.(failedRes ?? {});
      return;
    }
    host.onConnectError();
    if (!retryTimer && socket.connected && !host.isDestroyed() && host.canJoinDocRoom()) {
      const { delayMs, nextAttempt } = computeBackoffDelayMs(retryAttempt);
      retryAttempt = nextAttempt;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (socket.connected && !host.isDestroyed() && host.canJoinDocRoom()) run();
      }, delayMs);
    }
  };

  const run = () => {
    clear();
    socket.emit(
      'project:join',
      { spaceId: host.spaceId },
      (res?: SyncUpdateAckResponse & { access?: RoomJoinAccessData }) => {
        if (res?.error) logger.debug('[YjsSocketIOProvider] project:join info', { error: res.error });
        if (res?.access?.canWrite === false) {
          host.syncReadOnly(host.spaceId, res.access);
          host.onReadOnlyAccess?.();
        }
        if (host.isDestroyed() || !socket.connected || !host.canJoinDocRoom()) return;
        if (res?.success === false) {
          handleFailure(res);
          return;
        }
        socket.emit(
          'doc:join',
          { spaceId: host.spaceId, docId: host.pageId },
          (docRes?: SyncUpdateAckResponse & { docPresence?: RemotePresencePayload[]; access?: RoomJoinAccessData }) => {
            if (docRes?.access?.canWrite === false) {
              host.syncReadOnly(host.spaceId, docRes.access);
              host.onReadOnlyAccess?.();
            }
            if (host.isDestroyed() || !socket.connected || !host.canJoinDocRoom()) return;
            if (docRes?.success === false) {
              handleFailure(docRes);
              return;
            }
            retryAttempt = 0;
            if (docRes?.success && Array.isArray(docRes.docPresence)) host.onInitialDocPresence(docRes.docPresence);
            host.onInitiateYjsSync();
          },
        );
      },
    );
  };

  return { run, clear };
}
