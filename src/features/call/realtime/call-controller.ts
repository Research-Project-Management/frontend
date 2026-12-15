'use client';

import type { Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { NAMESPACES } from '@/shared/realtime/config';
import { socketPool } from '@/shared/realtime/socket-pool';
import { multiTabBus } from '@/shared/lib/multi-tab';
import { getQueryClient } from '@/shared/lib/get-query-client';
import { describeMediaPermissionError } from '../domain/call-glare.domain';
import { callService } from '../services/call.service';
import { useCallStore } from '../store/call.store';
import type { ActiveCallState, CallType } from '../types/call.types';
import { CallTonePlayer, attachSpeakingDetector } from '../webrtc/audio-utils';
import { LocalMediaManager } from '../webrtc/local-media';
import { WebRtcPeerManager } from '../webrtc/PeerManager';
import {
  CALL_SOCKET_EVENTS,
  bindCallSocketAndTabListeners,
  waitForCallSocketConnection,
} from './call-socket-bindings';

export { CALL_SOCKET_EVENTS };

interface AckResponse<T = unknown> {
  success?: boolean;
  busy?: boolean;
  error?: string;
  state?: T;
}

class CallController {
  private socket: Socket | null = null;
  private userId: string | null = null;
  private peerManager: WebRtcPeerManager | null = null;
  private readonly mediaManager = new LocalMediaManager();
  private readonly tonePlayer = new CallTonePlayer();
  private readonly stopRemoteSpeaking = new Map<string, () => void>();
  private unbindListeners: (() => void) | null = null;

  public mount(userId: string): () => void {
    if (this.userId === userId && this.socket) {
      return () => undefined;
    }

    this.userId = userId;
    const socket = socketPool.acquire(NAMESPACES.CALL, userId);
    this.socket = socket;

    this.peerManager = new WebRtcPeerManager(userId, {
      onSendSignal: (targetUserId, signalType, payload) => {
        const callId = useCallStore.getState().activeCall?.callId;
        if (!callId || !this.socket) return;
        this.socket.emit(CALL_SOCKET_EVENTS.SIGNAL, {
          callId,
          targetUserId,
          signalType,
          payload,
        });
      },
      onRemoteStreamUpdated: (remoteUserId, mainStream, screenStream) => {
        useCallStore.getState().upsertRemotePeer(remoteUserId, {
          stream: mainStream,
          screenStream,
        });
        const prevStop = this.stopRemoteSpeaking.get(remoteUserId);
        if (prevStop) prevStop();
        if (mainStream.getAudioTracks().length > 0) {
          const stop = attachSpeakingDetector(mainStream, (speaking) => {
            useCallStore
              .getState()
              .upsertRemotePeer(remoteUserId, { speaking });
          });
          this.stopRemoteSpeaking.set(remoteUserId, stop);
        }
      },
      onConnectionStateChange: (_remoteUserId, state) => {
        const store = useCallStore.getState();
        if (state === 'connected' || state === 'completed') {
          if (store.phase === 'connecting' || store.phase === 'reconnecting') {
            store.setPhase('connected');
            if (!store.connectedAtMs) store.setConnectedAtMs(Date.now());
          }
        } else if (
          (state === 'disconnected' || state === 'failed') &&
          store.phase === 'connected'
        ) {
          store.setPhase('reconnecting');
        }
      },
      onNetworkQuality: (quality) => {
        useCallStore.getState().setNetworkQuality(quality);
      },
      isPeerScreenSharing: (remoteUserId) =>
        Boolean(useCallStore.getState().remotePeers[remoteUserId]?.screenSharing),
    });

    this.unbindListeners = bindCallSocketAndTabListeners(socket, {
      onIncomingCall: (state) => this.handleIncomingCall(state),
      onCallAccepted: (state) => void this.handleCallAccepted(state),
      onParticipantJoined: (joinedId, state) =>
        void this.handleParticipantJoined(joinedId, state),
      onParticipantLeft: (leftId, state) => {
        useCallStore.getState().setActiveCall(state);
        this.peerManager?.removePeer(leftId);
        const stop = this.stopRemoteSpeaking.get(leftId);
        if (stop) {
          stop();
          this.stopRemoteSpeaking.delete(leftId);
        }
        useCallStore.getState().removeRemotePeer(leftId);
      },
      onSignal: (signal) => {
        const currentCallId = useCallStore.getState().activeCall?.callId;
        if (!currentCallId || signal.callId !== currentCallId) return;
        void this.peerManager?.handleSignal(signal);
      },
      onCallEnded: (callId, conversationId, status, reason) =>
        this.handleCallEnded(callId, conversationId, status, reason),
      onStopTone: () => this.tonePlayer.stop(),
    });

    void this.syncActiveSnapshot();

    return () => {
      this.unbindListeners?.();
      this.unbindListeners = null;
      this.cleanupAllResources();
      this.peerManager?.disposeAll();
      this.peerManager = null;
      this.socket = null;
      this.userId = null;
      socketPool.release(NAMESPACES.CALL);
    };
  }

  public async initiateCall(
    conversationId: string,
    callType: CallType,
  ): Promise<void> {
    const store = useCallStore.getState();
    if (!this.socket || !this.userId) {
      toast.error('Realtime connection is not ready yet.');
      return;
    }
    const socket = this.socket;
    if (store.phase !== 'idle') {
      toast.info('You are already in a call.');
      return;
    }

    store.setErrorMessage(null);
    store.setPhase('initiating');

    try {
      await waitForCallSocketConnection(socket);
      const prepared = await this.prepareLocalMediaForPeer(callType === 'video');
      if (!prepared) {
        store.setPhase('idle');
        return;
      }

      const res = await this.emitWithAck<AckResponse<ActiveCallState>>(
        CALL_SOCKET_EVENTS.INITIATE,
        { conversationId, callType },
      );

      if (!res?.success || !res.state) {
        this.cleanupAllResources();
        store.resetActiveCallState();
        if (res?.busy) {
          toast.info('User is busy on another call.');
          this.invalidateChatMessages(conversationId);
        } else {
          toast.error(res?.error || 'Could not start call.');
        }
        return;
      }

      if (useCallStore.getState().phase !== 'initiating') {
        // Cancelled while the server was creating the call; end it remotely.
        this.cleanupAllResources();
        await this.emitWithAck(CALL_SOCKET_EVENTS.END, {
          callId: res.state.callId,
        });
        return;
      }

      store.setActiveCall(res.state);
      if (res.state.mode === 'huddle') {
        store.setPhase('connected');
        store.setConnectedAtMs(Date.now());
        this.connectMissingPeers(res.state);
      } else {
        store.setPhase('ringing_outgoing');
        this.tonePlayer.startOutgoingRingback();
      }
    } catch (error) {
      this.cleanupAllResources();
      store.resetActiveCallState();
      toast.error(
        error instanceof Error ? error.message : 'Could not start call.',
      );
    }
  }

  private accepting = false;

  public async acceptIncomingCall(audioOnly = false): Promise<void> {
    if (this.accepting) return;
    const incoming = useCallStore.getState().incomingCall;
    if (!incoming || !this.socket || !this.userId) return;
    this.accepting = true;
    try {
      await this.doAcceptIncomingCall(incoming, audioOnly);
    } finally {
      this.accepting = false;
    }
  }

  private async doAcceptIncomingCall(
    incoming: NonNullable<ReturnType<typeof useCallStore.getState>['incomingCall']>,
    audioOnly: boolean,
  ): Promise<void> {
    const store = useCallStore.getState();

    this.tonePlayer.stop();
    const wantVideo = !audioOnly && incoming.callType === 'video';
    const prepared = await this.prepareLocalMediaForPeer(wantVideo);
    if (!prepared) {
      return;
    }

    const res = await this.emitWithAck<AckResponse<ActiveCallState>>(
      CALL_SOCKET_EVENTS.ACCEPT,
      { callId: incoming.callId },
    );

    if (!res?.success || !res.state) {
      this.cleanupAllResources();
      store.setIncomingCall(null);
      store.resetActiveCallState();
      toast.error(res?.error || 'Call is no longer available.');
      return;
    }

    store.setIncomingCall(null);
    store.setActiveCall(res.state);
    store.setPhase('connecting');
    store.setConnectedAtMs(Date.now());

    multiTabBus.publish({
      type: 'CALL_CLAIMED_BY_TAB',
      callId: res.state.callId,
      conversationName: res.state.conversationName,
    });

    this.connectMissingPeers(res.state);
    this.emitMediaState(res.state.callId);
  }

  public async rejectIncomingCall(): Promise<void> {
    const store = useCallStore.getState();
    const incoming = store.incomingCall;
    if (!incoming || !this.socket) return;

    this.tonePlayer.stop();
    store.setIncomingCall(null);
    if (store.phase === 'ringing_incoming') store.setPhase('idle');

    multiTabBus.publish({
      type: 'CALL_CLAIMED_BY_TAB',
      callId: incoming.callId,
      conversationName: incoming.conversationName,
    });

    await this.emitWithAck(CALL_SOCKET_EVENTS.REJECT, {
      callId: incoming.callId,
      reason: 'declined',
    });
  }

  public async joinHuddle(
    callId: string,
    callType: CallType = 'audio',
  ): Promise<void> {
    const store = useCallStore.getState();
    if (!this.socket || !this.userId) return;
    if (store.phase !== 'idle') {
      toast.info('Please leave your current call first.');
      return;
    }

    store.setPhase('connecting');
    const prepared = await this.prepareLocalMediaForPeer(callType === 'video');
    if (!prepared) {
      store.setPhase('idle');
      return;
    }

    const res = await this.emitWithAck<AckResponse<ActiveCallState>>(
      CALL_SOCKET_EVENTS.JOIN,
      { callId },
    );

    if (!res?.success || !res.state) {
      this.cleanupAllResources();
      store.resetActiveCallState();
      toast.error(res?.error || 'Could not join huddle.');
      return;
    }

    store.setActiveCall(res.state);
    store.setPhase('connected');
    store.setConnectedAtMs(Date.now());
    this.connectMissingPeers(res.state);
    this.emitMediaState(res.state.callId);
  }

  public async leaveOrEndCall(endForAll = false): Promise<void> {
    const store = useCallStore.getState();
    const active = store.activeCall;
    if (!active) {
      this.cleanupAllResources();
      store.resetActiveCallState();
      return;
    }

    const eventName =
      endForAll || active.mode === 'direct'
        ? CALL_SOCKET_EVENTS.END
        : CALL_SOCKET_EVENTS.LEAVE;

    this.cleanupAllResources();
    this.peerManager?.disposeAll();
    store.resetActiveCallState();

    multiTabBus.publish({ type: 'CALL_ENDED_IN_TAB', callId: active.callId });
    await this.emitWithAck(eventName, { callId: active.callId });
    this.invalidateChatMessages(active.conversationId);
  }

  public toggleMic(): void {
    this.mediaManager.toggleMic((callId) => this.emitMediaState(callId));
  }

  public async toggleCamera(): Promise<void> {
    await this.mediaManager.toggleCamera(this.peerManager, (callId) =>
      this.emitMediaState(callId),
    );
  }

  public async toggleScreenShare(): Promise<void> {
    await this.mediaManager.toggleScreenShare(this.peerManager, (callId) =>
      this.emitMediaState(callId),
    );
  }

  public async switchAudioInput(deviceId: string): Promise<void> {
    await this.mediaManager.switchAudioInput(deviceId, this.peerManager);
  }

  public async switchVideoInput(deviceId: string): Promise<void> {
    await this.mediaManager.switchVideoInput(deviceId, this.peerManager);
  }

  private handleIncomingCall(state: ActiveCallState): void {
    const store = useCallStore.getState();
    if (store.phase !== 'idle') {
      void this.emitWithAck(CALL_SOCKET_EVENTS.REJECT, {
        callId: state.callId,
        reason: 'busy',
      });
      return;
    }

    store.setIncomingCall(state);
    store.setPhase('ringing_incoming');
    if (typeof document === 'undefined' || !document.hidden) {
      this.tonePlayer.startIncomingRing();
    } else if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      const notification = new Notification(`Incoming ${state.callType} call`, {
        body: state.conversationName,
      });
      notification.onclick = () => window.focus();
    }
  }

  private async handleCallAccepted(state: ActiveCallState): Promise<void> {
    const store = useCallStore.getState();
    if (store.activeCall?.callId !== state.callId) return;

    this.tonePlayer.stop();
    store.setActiveCall(state);
    store.setPhase('connecting');
    if (!store.connectedAtMs) store.setConnectedAtMs(Date.now());
    this.connectMissingPeers(state);
    this.emitMediaState(state.callId);
  }

  private async handleParticipantJoined(
    joinedUserId: string,
    state: ActiveCallState,
  ): Promise<void> {
    const store = useCallStore.getState();
    if (store.activeCall?.callId !== state.callId) return;

    store.setActiveCall(state);
    const participant = state.participants.find(
      (p) => p.userId === joinedUserId,
    );
    if (participant) {
      store.upsertRemotePeer(joinedUserId, {
        micEnabled: participant.micEnabled,
        camEnabled: participant.camEnabled,
        screenSharing: participant.screenSharing,
      });
    }
    this.connectMissingPeers(state);
  }

  private handleCallEnded(
    callId: string,
    conversationId: string,
    status: string,
    reason?: string,
  ): void {
    const store = useCallStore.getState();
    if (store.incomingCall?.callId === callId) {
      this.tonePlayer.stop();
      store.setIncomingCall(null);
      if (store.phase === 'ringing_incoming') store.setPhase('idle');
      this.invalidateChatMessages(conversationId);
      return;
    }

    if (store.activeCall?.callId === callId) {
      this.cleanupAllResources();
      this.peerManager?.disposeAll();
      store.resetActiveCallState();
      this.invalidateChatMessages(conversationId);

      if (status === 'declined') {
        toast.info('Call was declined.');
      } else if (status === 'missed') {
        toast.info('No answer.');
      } else if (status === 'busy') {
        toast.info('Recipient is busy on another call.');
      } else if (reason === 'disconnect') {
        toast.info('Call ended due to disconnection.');
      }
    }
  }

  private connectMissingPeers(state: ActiveCallState): void {
    if (!this.peerManager || !this.userId) return;
    const store = useCallStore.getState();
    for (const p of state.participants) {
      if (p.userId === this.userId) continue;
      store.upsertRemotePeer(p.userId, {
        micEnabled: p.micEnabled,
        camEnabled: p.camEnabled,
        screenSharing: p.screenSharing,
      });
      this.peerManager.ensurePeer(p.userId);
    }
  }

  private cleanupAllResources(): void {
    this.tonePlayer.stop();
    this.mediaManager.cleanup();
    for (const stop of this.stopRemoteSpeaking.values()) {
      stop();
    }
    this.stopRemoteSpeaking.clear();
  }

  private emitMediaState(callId: string): void {
    const { localMedia } = useCallStore.getState();
    this.socket?.emit(CALL_SOCKET_EVENTS.MEDIA_STATE, {
      callId,
      micEnabled: localMedia.micEnabled,
      camEnabled: localMedia.camEnabled,
      screenSharing: localMedia.screenSharing,
    });
  }

  private async prepareLocalMediaForPeer(video: boolean): Promise<boolean> {
    let stream: MediaStream;
    try {
      stream = await this.mediaManager.acquire(true, video);
    } catch (err) {
      toast.error(describeMediaPermissionError(err));
      return false;
    }

    const iceServers = await this.loadIceServersSafe();
    this.peerManager?.setIceServers(iceServers);
    this.peerManager?.setLocalStreams(stream, null);
    return true;
  }

  private async loadIceServersSafe(): Promise<RTCIceServer[]> {
    try {
      return await callService.getIceServers();
    } catch (_err) {
      return [{ urls: ['stun:stun.l.google.com:19302'] }];
    }
  }

  private async syncActiveSnapshot(): Promise<void> {
    try {
      const snapshot = await callService.getActiveCalls();
      useCallStore.getState().setHuddlesSnapshot(snapshot.huddles);
    } catch (_err) {
      // Non-fatal during initial mount before auth settles
      return;
    }
  }

  private invalidateChatMessages(conversationId: string): void {
    void getQueryClient()
      .invalidateQueries({ queryKey: ['chat-messages', conversationId] })
      .catch((_err) => {
        // Best-effort cache refresh
      });
    void getQueryClient()
      .invalidateQueries({ queryKey: ['chat-conversations'] })
      .catch((_err) => {
        // Best-effort cache refresh
      });
  }

  private emitWithAck<T>(event: string, payload: unknown): Promise<T | null> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve(null);
        return;
      }
      this.socket
        .timeout(8_000)
        .emit(event, payload, (err: unknown, res: T) => {
          resolve(err ? null : (res ?? null));
        });
    });
  }
}

export const callController = new CallController();
