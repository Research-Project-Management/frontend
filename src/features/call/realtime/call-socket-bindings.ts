'use client';

import type { Socket } from 'socket.io-client';
import { multiTabBus } from '@/shared/lib/multi-tab';
import { useCallStore } from '../store/call.store';
import type { ActiveCallState, CallSignalEvent } from '../types/call.types';

const CALL_SOCKET_CONNECT_TIMEOUT_MS = 15_000;

export const CALL_SOCKET_EVENTS = {
  INITIATE: 'call:initiate',
  ACCEPT: 'call:accept',
  REJECT: 'call:reject',
  JOIN: 'call:join',
  LEAVE: 'call:leave',
  END: 'call:end',
  SIGNAL: 'call:signal',
  MEDIA_STATE: 'call:media-state',

  INCOMING: 'call:incoming',
  ACCEPTED: 'call:accepted',
  CLAIMED: 'call:claimed',
  REJECTED: 'call:rejected',
  ENDED: 'call:ended',
  PARTICIPANT_JOINED: 'call:participant-joined',
  PARTICIPANT_LEFT: 'call:participant-left',
  HUDDLE_UPDATED: 'call:huddle-updated',
} as const;

export function waitForCallSocketConnection(socket: Socket): Promise<void> {
  if (socket.connected) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      socket.off('connect', handleConnect);
    };
    const handleConnect = () => {
      cleanup();
      resolve();
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error('Call connection timed out. Please try again.'));
    }, CALL_SOCKET_CONNECT_TIMEOUT_MS);

    socket.on('connect', handleConnect);
    if (!socket.active) socket.connect();
    if (socket.connected) handleConnect();
  });
}

export interface CallSocketCallbacks {
  onIncomingCall: (state: ActiveCallState) => void;
  onCallAccepted: (state: ActiveCallState) => void;
  onParticipantJoined: (userId: string, state: ActiveCallState) => void;
  onParticipantLeft: (userId: string, state: ActiveCallState) => void;
  onSignal: (signal: CallSignalEvent) => void;
  onCallEnded: (
    callId: string,
    conversationId: string,
    status: string,
    reason?: string,
  ) => void;
  onStopTone: () => void;
}

export function bindCallSocketAndTabListeners(
  socket: Socket,
  callbacks: CallSocketCallbacks,
): () => void {
  const onIncoming = (data: { state: ActiveCallState }) => {
    callbacks.onIncomingCall(data.state);
  };

  const onClaimed = (data: { callId: string; claimedSocketId: string }) => {
    if (data.claimedSocketId === socket.id) return;
    const store = useCallStore.getState();
    if (store.incomingCall?.callId === data.callId) {
      callbacks.onStopTone();
      store.setIncomingCall(null);
      if (store.phase === 'ringing_incoming') store.setPhase('idle');
    }
  };

  const onAccepted = (data: { state: ActiveCallState }) => {
    callbacks.onCallAccepted(data.state);
  };

  const onParticipantJoined = (data: {
    userId: string;
    state: ActiveCallState;
  }) => {
    callbacks.onParticipantJoined(data.userId, data.state);
  };

  const onParticipantLeft = (data: {
    userId: string;
    state: ActiveCallState;
  }) => {
    callbacks.onParticipantLeft(data.userId, data.state);
  };

  const onSignal = (signal: CallSignalEvent) => {
    callbacks.onSignal(signal);
  };

  const onMediaState = (data: {
    callId: string;
    userId: string;
    micEnabled?: boolean;
    camEnabled?: boolean;
    screenSharing?: boolean;
  }) => {
    const currentCallId = useCallStore.getState().activeCall?.callId;
    if (!currentCallId || data.callId !== currentCallId) return;
    useCallStore.getState().upsertRemotePeer(data.userId, {
      ...(typeof data.micEnabled === 'boolean'
        ? { micEnabled: data.micEnabled }
        : {}),
      ...(typeof data.camEnabled === 'boolean'
        ? { camEnabled: data.camEnabled }
        : {}),
      ...(typeof data.screenSharing === 'boolean'
        ? { screenSharing: data.screenSharing }
        : {}),
    });
  };

  const onHuddleUpdated = (data: {
    conversationId: string;
    active: boolean;
    state: ActiveCallState | null;
  }) => {
    useCallStore
      .getState()
      .upsertHuddle(data.conversationId, data.active, data.state);
  };

  const onEnded = (data: {
    callId: string;
    conversationId: string;
    status: string;
    reason?: string;
  }) => {
    callbacks.onCallEnded(
      data.callId,
      data.conversationId,
      data.status,
      data.reason,
    );
  };

  socket.on(CALL_SOCKET_EVENTS.INCOMING, onIncoming);
  socket.on(CALL_SOCKET_EVENTS.CLAIMED, onClaimed);
  socket.on(CALL_SOCKET_EVENTS.ACCEPTED, onAccepted);
  socket.on(CALL_SOCKET_EVENTS.PARTICIPANT_JOINED, onParticipantJoined);
  socket.on(CALL_SOCKET_EVENTS.PARTICIPANT_LEFT, onParticipantLeft);
  socket.on(CALL_SOCKET_EVENTS.SIGNAL, onSignal);
  socket.on(CALL_SOCKET_EVENTS.MEDIA_STATE, onMediaState);
  socket.on(CALL_SOCKET_EVENTS.HUDDLE_UPDATED, onHuddleUpdated);
  socket.on(CALL_SOCKET_EVENTS.ENDED, onEnded);

  const unsubMultiTab = multiTabBus.subscribe((ev) => {
    const store = useCallStore.getState();
    if (ev.type === 'CALL_CLAIMED_BY_TAB') {
      if (store.incomingCall?.callId === ev.callId) {
        callbacks.onStopTone();
        store.setIncomingCall(null);
        if (store.phase === 'ringing_incoming') store.setPhase('idle');
      }
      if (store.activeCall?.callId !== ev.callId) {
        store.setActiveInAnotherTab({
          callId: ev.callId,
          conversationName: ev.conversationName,
        });
      }
    } else if (ev.type === 'CALL_ENDED_IN_TAB') {
      if (store.activeInAnotherTab?.callId === ev.callId) {
        store.setActiveInAnotherTab(null);
      }
    }
  });

  return () => {
    socket.off(CALL_SOCKET_EVENTS.INCOMING, onIncoming);
    socket.off(CALL_SOCKET_EVENTS.CLAIMED, onClaimed);
    socket.off(CALL_SOCKET_EVENTS.ACCEPTED, onAccepted);
    socket.off(CALL_SOCKET_EVENTS.PARTICIPANT_JOINED, onParticipantJoined);
    socket.off(CALL_SOCKET_EVENTS.PARTICIPANT_LEFT, onParticipantLeft);
    socket.off(CALL_SOCKET_EVENTS.SIGNAL, onSignal);
    socket.off(CALL_SOCKET_EVENTS.MEDIA_STATE, onMediaState);
    socket.off(CALL_SOCKET_EVENTS.HUDDLE_UPDATED, onHuddleUpdated);
    socket.off(CALL_SOCKET_EVENTS.ENDED, onEnded);
    unsubMultiTab();
  };
}
