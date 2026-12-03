import {
  classifyNetworkQuality,
  isPolitePeer,
  shouldIgnoreIncomingOffer,
} from '../domain/call-glare.domain';
import type { CallSignalEvent, NetworkQuality } from '../types/call.types';

export interface PeerManagerCallbacks {
  onSendSignal: (
    targetUserId: string,
    signalType: 'offer' | 'answer' | 'ice-candidate',
    payload: Record<string, unknown>,
  ) => void;
  onRemoteStreamUpdated: (
    userId: string,
    mainStream: MediaStream,
    screenStream: MediaStream | null,
  ) => void;
  onConnectionStateChange: (
    userId: string,
    state: RTCPeerConnectionState | RTCIceConnectionState,
  ) => void;
  onNetworkQuality: (quality: NetworkQuality) => void;
  isPeerScreenSharing?: (userId: string) => boolean;
}

interface PeerEntry {
  userId: string;
  pc: RTCPeerConnection;
  makingOffer: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  audioSender: RTCRtpSender | null;
  videoSender: RTCRtpSender | null;
  screenSender: RTCRtpSender | null;
  mainStreamId: string | null;
  remoteMainStream: MediaStream;
  remoteScreenStream: MediaStream | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  iceRestartAttempts: number;
}

export class WebRtcPeerManager {
  private readonly peers = new Map<string, PeerEntry>();
  private iceServers: RTCIceServer[] = [
    { urls: ['stun:stun.l.google.com:19302'] },
  ];
  private localStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private selfUserId: string,
    private readonly callbacks: PeerManagerCallbacks,
  ) {}

  public setSelfUserId(userId: string): void {
    this.selfUserId = userId;
  }

  public setIceServers(servers: RTCIceServer[]): void {
    if (servers.length > 0) {
      this.iceServers = servers;
    }
  }

  public setLocalStreams(
    localStream: MediaStream | null,
    screenStream: MediaStream | null,
  ): void {
    this.localStream = localStream;
    this.screenStream = screenStream;
  }

  public ensurePeer(remoteUserId: string): void {
    if (remoteUserId === this.selfUserId || this.peers.has(remoteUserId)) {
      return;
    }

    const pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      iceCandidatePoolSize: 4,
    });

    const entry: PeerEntry = {
      userId: remoteUserId,
      pc,
      makingOffer: false,
      pendingCandidates: [],
      audioSender: null,
      videoSender: null,
      screenSender: null,
      mainStreamId: null,
      remoteMainStream: new MediaStream(),
      remoteScreenStream: null,
      disconnectTimer: null,
      iceRestartAttempts: 0,
    };

    this.attachLocalTracksToPeer(entry);
    this.bindPeerEvents(entry);
    this.peers.set(remoteUserId, entry);
    this.ensureStatsLoop();
  }

  public async handleSignal(signal: CallSignalEvent): Promise<void> {
    const { fromUserId, signalType, payload } = signal;
    if (fromUserId === this.selfUserId) {
      return;
    }

    if (!this.peers.has(fromUserId)) {
      this.ensurePeer(fromUserId);
    }
    const entry = this.peers.get(fromUserId);
    if (!entry) return;
    const { pc } = entry;

    if (signalType === 'offer' && payload.sdp) {
      const polite = isPolitePeer(this.selfUserId, fromUserId);
      if (
        shouldIgnoreIncomingOffer({
          isPolite: polite,
          makingOffer: entry.makingOffer,
          signalingState: pc.signalingState,
        })
      ) {
        return;
      }

      await pc.setRemoteDescription(
        new RTCSessionDescription({ type: 'offer', sdp: payload.sdp }),
      );
      await this.flushCandidates(entry);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (pc.localDescription) {
        this.callbacks.onSendSignal(fromUserId, 'answer', {
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp,
        });
      }
      return;
    }

    if (signalType === 'answer' && payload.sdp) {
      if (pc.signalingState !== 'have-local-offer') {
        return;
      }
      await pc.setRemoteDescription(
        new RTCSessionDescription({ type: 'answer', sdp: payload.sdp }),
      );
      await this.flushCandidates(entry);
      return;
    }

    if (signalType === 'ice-candidate' && payload.candidate) {
      const init: RTCIceCandidateInit = {
        candidate: payload.candidate,
        sdpMid: payload.sdpMid ?? undefined,
        sdpMLineIndex: payload.sdpMLineIndex ?? undefined,
      };
      if (!pc.remoteDescription) {
        entry.pendingCandidates.push(init);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(init));
      } catch (_err) {
        // Ignore stale ICE candidate arrived after peer closed or restarted
      }
    }
  }

  public async replaceAudioTrack(track: MediaStreamTrack | null): Promise<void> {
    for (const entry of this.peers.values()) {
      if (entry.audioSender) {
        await entry.audioSender.replaceTrack(track);
      } else if (track && this.localStream) {
        entry.audioSender = entry.pc.addTrack(track, this.localStream);
      }
    }
  }

  public async replaceVideoTrack(track: MediaStreamTrack | null): Promise<void> {
    for (const entry of this.peers.values()) {
      if (entry.videoSender) {
        await entry.videoSender.replaceTrack(track);
      } else if (track && this.localStream) {
        entry.videoSender = entry.pc.addTrack(track, this.localStream);
      }
    }
  }

  public async setScreenTrack(track: MediaStreamTrack | null): Promise<void> {
    for (const entry of this.peers.values()) {
      if (track && this.screenStream) {
        if (entry.screenSender) {
          await entry.screenSender.replaceTrack(track);
        } else {
          entry.screenSender = entry.pc.addTrack(track, this.screenStream);
        }
      } else if (entry.screenSender) {
        try {
          entry.pc.removeTrack(entry.screenSender);
        } catch (_err) {
          // Ignore if transceiver already stopped
        }
        entry.screenSender = null;
      }
    }
  }

  public removePeer(remoteUserId: string): void {
    const entry = this.peers.get(remoteUserId);
    if (!entry) return;
    if (entry.disconnectTimer) {
      clearTimeout(entry.disconnectTimer);
    }
    entry.pc.onicecandidate = null;
    entry.pc.ontrack = null;
    entry.pc.onnegotiationneeded = null;
    entry.pc.oniceconnectionstatechange = null;
    entry.pc.onconnectionstatechange = null;
    entry.pc.close();
    this.peers.delete(remoteUserId);

    if (this.peers.size === 0 && this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
  }

  public disposeAll(): void {
    for (const userId of Array.from(this.peers.keys())) {
      this.removePeer(userId);
    }
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    this.localStream = null;
    this.screenStream = null;
  }

  private attachLocalTracksToPeer(entry: PeerEntry): void {
    if (this.localStream) {
      const audioTrack = this.localStream.getAudioTracks()[0] ?? null;
      const videoTrack = this.localStream.getVideoTracks()[0] ?? null;

      if (audioTrack) {
        entry.audioSender = entry.pc.addTrack(audioTrack, this.localStream);
      } else {
        const audioTransceiver = entry.pc.addTransceiver('audio', {
          direction: 'sendrecv',
        });
        entry.audioSender = audioTransceiver.sender;
      }

      if (videoTrack) {
        entry.videoSender = entry.pc.addTrack(videoTrack, this.localStream);
      } else {
        const videoTransceiver = entry.pc.addTransceiver('video', {
          direction: 'sendrecv',
        });
        entry.videoSender = videoTransceiver.sender;
      }
    }

    if (this.screenStream) {
      const screenTrack = this.screenStream.getVideoTracks()[0] ?? null;
      if (screenTrack) {
        entry.screenSender = entry.pc.addTrack(screenTrack, this.screenStream);
      }
    }
  }

  private bindPeerEvents(entry: PeerEntry): void {
    const { pc, userId } = entry;

    pc.onnegotiationneeded = async () => {
      if (entry.makingOffer) return;
      try {
        entry.makingOffer = true;
        const offer = await pc.createOffer();
        if (pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        if (pc.localDescription) {
          this.callbacks.onSendSignal(userId, 'offer', {
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp,
          });
        }
      } catch (_err) {
        // Renegotiation aborted due to concurrent teardown or state change
        return;
      } finally {
        entry.makingOffer = false;
      }
    };

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      this.callbacks.onSendSignal(userId, 'ice-candidate', {
        candidate: event.candidate.candidate,
        sdpMid: event.candidate.sdpMid,
        sdpMLineIndex: event.candidate.sdpMLineIndex,
      });
    };

    pc.ontrack = (event) => {
      const track = event.track;
      const incomingStream = event.streams[0];
      const streamId = incomingStream?.id ?? null;

      if (track.kind === 'audio') {
        if (!entry.mainStreamId && streamId) {
          entry.mainStreamId = streamId;
        }
        this.addTrackUnique(entry.remoteMainStream, track);
        this.notifyStreams(entry);
        return;
      }

      const isExplicitSecondStream =
        Boolean(entry.mainStreamId) &&
        Boolean(streamId) &&
        streamId !== entry.mainStreamId;
      const isOnlyScreenSharing =
        this.callbacks.isPeerScreenSharing?.(userId) === true &&
        entry.remoteMainStream.getVideoTracks().length === 0 &&
        !entry.mainStreamId;

      if (isExplicitSecondStream || isOnlyScreenSharing) {
        if (!entry.remoteScreenStream) {
          entry.remoteScreenStream = new MediaStream();
        }
        this.addTrackUnique(entry.remoteScreenStream, track);
        track.onended = () => {
          entry.remoteScreenStream?.removeTrack(track);
          if (entry.remoteScreenStream?.getTracks().length === 0) {
            entry.remoteScreenStream = null;
          }
          this.notifyStreams(entry);
        };
      } else {
        if (!entry.mainStreamId && streamId) {
          entry.mainStreamId = streamId;
        }
        this.addTrackUnique(entry.remoteMainStream, track);
      }

      this.notifyStreams(entry);
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      this.callbacks.onConnectionStateChange(userId, state);

      if (state === 'connected' || state === 'completed') {
        entry.iceRestartAttempts = 0;
        if (entry.disconnectTimer) {
          clearTimeout(entry.disconnectTimer);
          entry.disconnectTimer = null;
        }
        return;
      }

      if (state === 'disconnected' && !entry.disconnectTimer) {
        entry.disconnectTimer = setTimeout(() => {
          entry.disconnectTimer = null;
          if (
            pc.iceConnectionState === 'disconnected' &&
            entry.iceRestartAttempts < 2
          ) {
            entry.iceRestartAttempts += 1;
            pc.restartIce();
          }
        }, 3_500);
      } else if (state === 'failed' && entry.iceRestartAttempts < 2) {
        entry.iceRestartAttempts += 1;
        pc.restartIce();
      }
    };

    pc.onconnectionstatechange = () => {
      this.callbacks.onConnectionStateChange(userId, pc.connectionState);
    };
  }

  private addTrackUnique(stream: MediaStream, track: MediaStreamTrack): void {
    const exists = stream.getTracks().some((t) => t.id === track.id);
    if (!exists) {
      stream.addTrack(track);
    }
  }

  private notifyStreams(entry: PeerEntry): void {
    this.callbacks.onRemoteStreamUpdated(
      entry.userId,
      entry.remoteMainStream,
      entry.remoteScreenStream,
    );
  }

  private async flushCandidates(entry: PeerEntry): Promise<void> {
    if (entry.pendingCandidates.length === 0) return;
    const queued = entry.pendingCandidates.splice(0);
    for (const candidate of queued) {
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (_err) {
        // Ignore invalid queued candidate
      }
    }
  }

  private ensureStatsLoop(): void {
    if (this.statsTimer) return;
    this.statsTimer = setInterval(() => {
      void this.sampleStats();
    }, 3_000);
  }

  private async sampleStats(): Promise<void> {
    const firstEntry = this.peers.values().next().value as PeerEntry | undefined;
    if (!firstEntry) return;

    try {
      const report = await firstEntry.pc.getStats();
      let rttMs: number | null = null;
      let lossPct: number | null = null;

      report.forEach((stat) => {
        if (
          stat.type === 'candidate-pair' &&
          stat.state === 'succeeded' &&
          typeof stat.currentRoundTripTime === 'number'
        ) {
          rttMs = Math.round(stat.currentRoundTripTime * 1000);
        }
        if (stat.type === 'inbound-rtp' && stat.kind === 'audio') {
          const received = typeof stat.packetsReceived === 'number' ? stat.packetsReceived : 0;
          const lost = typeof stat.packetsLost === 'number' ? stat.packetsLost : 0;
          const total = received + lost;
          if (total > 0) {
            lossPct = (lost / total) * 100;
          }
        }
      });

      this.callbacks.onNetworkQuality(classifyNetworkQuality(rttMs, lossPct));
    } catch (_err) {
      // Ignore stats error if connection is closing
      return;
    }
  }
}
