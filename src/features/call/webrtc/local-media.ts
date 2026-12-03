'use client';

import { toast } from 'sonner';
import { describeMediaPermissionError } from '../domain/call-glare.domain';
import { useCallStore } from '../store/call.store';
import { attachSpeakingDetector } from './audio-utils';
import type { WebRtcPeerManager } from './PeerManager';

export class LocalMediaManager {
  private stopLocalSpeaking: (() => void) | null = null;

  public async acquire(audio: boolean, video: boolean): Promise<MediaStream> {
    const store = useCallStore.getState();
    const { audioInputId, videoInputId } = store.localMedia;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: audio
        ? audioInputId
          ? { deviceId: { exact: audioInputId } }
          : true
        : false,
      video: video
        ? videoInputId
          ? { deviceId: { exact: videoInputId } }
          : { width: { ideal: 1280 }, height: { ideal: 720 } }
        : false,
    });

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
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: store.localMedia.videoInputId
              ? { deviceId: { exact: store.localMedia.videoInputId } }
              : { width: { ideal: 1280 }, height: { ideal: 720 } },
          });
          const newTrack = camStream.getVideoTracks()[0];
          if (newTrack) {
            const baseStream = store.localStream ?? new MediaStream();
            baseStream.addTrack(newTrack);
            const updated = new MediaStream(baseStream.getTracks());
            store.setLocalStream(updated);
            peerManager?.setLocalStreams(updated, store.screenStream);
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
      if (!screenTrack) return;

      screenTrack.onended = () => {
        void this.stopScreenShare(peerManager, emitMediaState);
      };

      store.setScreenStream(displayStream);
      store.setLocalMedia({ screenSharing: true });
      peerManager?.setLocalStreams(store.localStream, displayStream);
      await peerManager?.setScreenTrack(screenTrack);

      if (store.activeCall) {
        emitMediaState(store.activeCall.callId);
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
      if (!newTrack) return;
      newTrack.enabled = store.localMedia.micEnabled;

      const base = store.localStream ?? new MediaStream();
      for (const old of base.getAudioTracks()) {
        old.stop();
        base.removeTrack(old);
      }
      base.addTrack(newTrack);
      const updated = new MediaStream(base.getTracks());
      store.setLocalStream(updated);
      store.setLocalMedia({ audioInputId: deviceId });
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
      if (!newTrack) return;

      const base = store.localStream ?? new MediaStream();
      for (const old of base.getVideoTracks()) {
        old.stop();
        base.removeTrack(old);
      }
      base.addTrack(newTrack);
      store.setLocalStream(new MediaStream(base.getTracks()));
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
