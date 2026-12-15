'use client';

import { toast } from 'sonner';
import { describeMediaPermissionError } from '../domain/call-glare.domain';
import { useCallStore } from '../store/call.store';
import { attachSpeakingDetector } from './audio-utils';
import type { WebRtcPeerManager } from './PeerManager';

async function getUserMediaWithFallback(
  constraints: MediaStreamConstraints,
  fallback: MediaStreamConstraints,
): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia(constraints);
  } catch (err) {
    if (
      err instanceof DOMException &&
      (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')
    ) {
      return navigator.mediaDevices.getUserMedia(fallback);
    }
    throw err;
  }
}

function stopStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) track.stop();
}

export class LocalMediaManager {
  private stopLocalSpeaking: (() => void) | null = null;
  private cameraBusy = false;

  public async acquire(audio: boolean, video: boolean): Promise<MediaStream> {
    const store = useCallStore.getState();
    const { audioInputId, videoInputId } = store.localMedia;
    const videoIdeal = { width: { ideal: 1280 }, height: { ideal: 720 } };
    const stream = await getUserMediaWithFallback(
      {
        audio: audio
          ? audioInputId
            ? { deviceId: { exact: audioInputId } }
            : true
          : false,
        video: video
          ? videoInputId
            ? { deviceId: { exact: videoInputId } }
            : videoIdeal
          : false,
      },
      {
        audio: audio ? (audioInputId ? { deviceId: { ideal: audioInputId } } : true) : false,
        video: video
          ? { ...videoIdeal, ...(videoInputId ? { deviceId: { ideal: videoInputId } } : {}) }
          : false,
      },
    );

    const previous = useCallStore.getState().localStream;
    if (previous && previous !== stream) stopStream(previous);
    store.setLocalStream(stream);
    store.setLocalMedia({ micEnabled: audio, camEnabled: video });
    this.bindSpeakingDetector(stream);
    return stream;
  }

  public toggleMic(emitMediaState: (callId: string) => void): void {
    const store = useCallStore.getState();
    const next = !store.localMedia.micEnabled;
    if (store.localStream) {
      for (const track of store.localStream.getAudioTracks()) {
        track.enabled = next;
      }
    }
    store.setLocalMedia({ micEnabled: next });
    if (store.activeCall) {
      emitMediaState(store.activeCall.callId);
    }
  }

  public async toggleCamera(
    peerManager: WebRtcPeerManager | null,
    emitMediaState: (callId: string) => void,
  ): Promise<void> {
    if (this.cameraBusy) return;
    this.cameraBusy = true;
    try {
      await this.doToggleCamera(peerManager, emitMediaState);
    } finally {
      this.cameraBusy = false;
    }
  }

  private async doToggleCamera(
    peerManager: WebRtcPeerManager | null,
    emitMediaState: (callId: string) => void,
  ): Promise<void> {
    const store = useCallStore.getState();
    const next = !store.localMedia.camEnabled;

    if (next) {
      const existingTracks = store.localStream?.getVideoTracks() ?? [];
      if (existingTracks.length > 0) {
        existingTracks.forEach((t) => {
          t.enabled = true;
        });
      } else {
        try {
          const videoInputId = store.localMedia.videoInputId;
          const camStream = await getUserMediaWithFallback(
            {
              video: videoInputId
                ? { deviceId: { exact: videoInputId } }
                : { width: { ideal: 1280 }, height: { ideal: 720 } },
            },
            {
              video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                ...(videoInputId ? { deviceId: { ideal: videoInputId } } : {}),
              },
            },
          );
          const newTrack = camStream.getVideoTracks()[0];
          if (newTrack) {
            const fresh = useCallStore.getState();
            const baseStream = fresh.localStream ?? new MediaStream();
            baseStream.addTrack(newTrack);
            const updated = new MediaStream(baseStream.getTracks());
            fresh.setLocalStream(updated);
            peerManager?.setLocalStreams(updated, fresh.screenStream);
            await peerManager?.replaceVideoTrack(newTrack);
          }
        } catch (err) {
          toast.error(describeMediaPermissionError(err));
          return;
        }
      }
    } else if (store.localStream) {
      for (const track of store.localStream.getVideoTracks()) {
        track.stop();
        store.localStream.removeTrack(track);
      }
      const updated = new MediaStream(store.localStream.getTracks());
      store.setLocalStream(updated);
      await peerManager?.replaceVideoTrack(null);
    }

    store.setLocalMedia({ camEnabled: next });
    if (store.activeCall) {
      emitMediaState(store.activeCall.callId);
    }
  }

  public async toggleScreenShare(
    peerManager: WebRtcPeerManager | null,
    emitMediaState: (callId: string) => void,
  ): Promise<void> {
    const store = useCallStore.getState();
    if (store.localMedia.screenSharing) {
      await this.stopScreenShare(peerManager, emitMediaState);
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) {
        stopStream(displayStream);
        return;
      }

      const fresh = useCallStore.getState();
      if (!fresh.activeCall && fresh.phase === 'idle') {
        // Call ended while the picker was open.
        stopStream(displayStream);
        return;
      }
      stopStream(fresh.screenStream);

      screenTrack.onended = () => {
        void this.stopScreenShare(peerManager, emitMediaState);
      };

      fresh.setScreenStream(displayStream);
      fresh.setLocalMedia({ screenSharing: true });
      peerManager?.setLocalStreams(fresh.localStream, displayStream);
      await peerManager?.setScreenTrack(screenTrack);

      const callId = useCallStore.getState().activeCall?.callId;
      if (callId) {
        emitMediaState(callId);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        return; // User canceled browser screen picker
      }
      toast.error(describeMediaPermissionError(err));
    }
  }

  public async stopScreenShare(
    peerManager: WebRtcPeerManager | null,
    emitMediaState: (callId: string) => void,
  ): Promise<void> {
    const store = useCallStore.getState();
    if (store.screenStream) {
      for (const track of store.screenStream.getTracks()) {
        track.stop();
      }
    }
    store.setScreenStream(null);
    store.setLocalMedia({ screenSharing: false });
    peerManager?.setLocalStreams(store.localStream, null);
    await peerManager?.setScreenTrack(null);

    if (store.activeCall) {
      emitMediaState(store.activeCall.callId);
    }
  }

  public async switchAudioInput(
    deviceId: string,
    peerManager: WebRtcPeerManager | null,
  ): Promise<void> {
    const store = useCallStore.getState();
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: deviceId } },
      });
      const newTrack = audioStream.getAudioTracks()[0];
      if (!newTrack) {
        stopStream(audioStream);
        return;
      }
      const fresh = useCallStore.getState();
      newTrack.enabled = fresh.localMedia.micEnabled;

      const base = fresh.localStream ?? new MediaStream();
      for (const old of base.getAudioTracks()) {
        old.stop();
        base.removeTrack(old);
      }
      base.addTrack(newTrack);
      const updated = new MediaStream(base.getTracks());
      fresh.setLocalStream(updated);
      fresh.setLocalMedia({ audioInputId: deviceId });
      this.bindSpeakingDetector(updated);
      await peerManager?.replaceAudioTrack(newTrack);
    } catch (err) {
      toast.error(describeMediaPermissionError(err));
    }
  }

  public async switchVideoInput(
    deviceId: string,
    peerManager: WebRtcPeerManager | null,
  ): Promise<void> {
    const store = useCallStore.getState();
    store.setLocalMedia({ videoInputId: deviceId });
    if (!store.localMedia.camEnabled) return;

    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: deviceId } },
      });
      const newTrack = videoStream.getVideoTracks()[0];
      if (!newTrack) {
        stopStream(videoStream);
        return;
      }

      const fresh = useCallStore.getState();
      if (!fresh.localMedia.camEnabled) {
        stopStream(videoStream);
        return;
      }
      const base = fresh.localStream ?? new MediaStream();
      for (const old of base.getVideoTracks()) {
        old.stop();
        base.removeTrack(old);
      }
      base.addTrack(newTrack);
      fresh.setLocalStream(new MediaStream(base.getTracks()));
      await peerManager?.replaceVideoTrack(newTrack);
    } catch (err) {
      toast.error(describeMediaPermissionError(err));
    }
  }

  public cleanup(): void {
    this.stopLocalSpeaking?.();
    this.stopLocalSpeaking = null;

    const store = useCallStore.getState();
    if (store.localStream) {
      for (const track of store.localStream.getTracks()) {
        track.stop();
      }
    }
    if (store.screenStream) {
      for (const track of store.screenStream.getTracks()) {
        track.stop();
      }
    }
  }

  private bindSpeakingDetector(stream: MediaStream): void {
    this.stopLocalSpeaking?.();
    this.stopLocalSpeaking = attachSpeakingDetector(stream, (speaking) => {
      useCallStore.getState().setLocalSpeaking(speaking);
    });
  }
}
