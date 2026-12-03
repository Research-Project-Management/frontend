import type { NetworkQuality } from '../types/call.types';

/**
 * Deterministic Polite-Peer tie-breaker for WebRTC glare (simultaneous offers).
 */
export function isPolitePeer(selfUserId: string, remoteUserId: string): boolean {
  return selfUserId < remoteUserId;
}

export function shouldIgnoreIncomingOffer(params: {
  isPolite: boolean;
  makingOffer: boolean;
  signalingState: RTCSignalingState;
}): boolean {
  const offerCollision =
    params.makingOffer || params.signalingState !== 'stable';
  return !params.isPolite && offerCollision;
}

export function formatCallTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function classifyNetworkQuality(
  rttMs: number | null,
  packetLossPct: number | null,
): NetworkQuality {
  if (rttMs === null && packetLossPct === null) {
    return 'unknown';
  }
  const rtt = rttMs ?? 0;
  const loss = packetLossPct ?? 0;
  if (rtt <= 150 && loss <= 2) {
    return 'good';
  }
  if (rtt <= 350 && loss <= 6) {
    return 'fair';
  }
  return 'poor';
}

export function describeMediaPermissionError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Microphone or camera permission was denied. Please allow access in your browser site settings and try again.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'No microphone or camera device was detected on this device.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Your microphone or camera is currently in use by another application.';
    }
    if (err.name === 'OverconstrainedError') {
      return 'The selected camera or microphone does not support the requested settings.';
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Could not access microphone or camera.';
}
