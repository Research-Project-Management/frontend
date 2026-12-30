import type { Socket } from 'socket.io-client';
import { logger } from '@/shared/lib/logger';
import type { RemotePresencePayload } from './awareness-sync';
import { isNonRetryableSyncRejection, type SyncUpdateAckResponse } from './sync-session.machine';
import { computeBackoffDelayMs } from './outbox-batcher';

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
