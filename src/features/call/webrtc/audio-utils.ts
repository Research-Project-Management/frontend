/**
 * Lightweight Web Audio API utilities for ringtone synthesis & speaking detection.
 * Avoids external MP3/OGG asset dependencies while staying CSP-safe.
 */

export class CallTonePlayer {
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private burstTimeout: ReturnType<typeof setTimeout> | null = null;

  public startIncomingRing(): void {
    this.stop();
    const playBurst = () => {
      this.playDualTone(440, 480, 0.35);
      if (this.burstTimeout) clearTimeout(this.burstTimeout);
      this.burstTimeout = setTimeout(() => {
        this.burstTimeout = null;
        this.playDualTone(440, 480, 0.35);
      }, 450);
    };
    playBurst();
    this.timer = setInterval(playBurst, 2_800);
  }

  public startOutgoingRingback(): void {
    this.stop();
    const playTone = () => this.playDualTone(425, 425, 0.55, 0.05);
    playTone();
    this.timer = setInterval(playTone, 3_000);
  }

  public stop(): void {
    if (this.burstTimeout) {
      clearTimeout(this.burstTimeout);
      this.burstTimeout = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        // Ignore AudioContext close error
      });
      this.ctx = null;
    }
  }

  private playDualTone(
    freqA: number,
    freqB: number,
    durationSec: number,
    gainLevel = 0.08,
  ): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          // Autoplay policy may keep context suspended until user gesture
        });
      }

      const now = this.ctx.currentTime;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      gain.connect(this.ctx.destination);

      const oscA = this.ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(freqA, now);
      oscA.connect(gain);
      oscA.start(now);
      oscA.stop(now + durationSec);

      if (freqB !== freqA) {
        const oscB = this.ctx.createOscillator();
        oscB.type = 'sine';
        oscB.frequency.setValueAtTime(freqB, now);
        oscB.connect(gain);
        oscB.start(now);
        oscB.stop(now + durationSec);
      }
    } catch (_err) {
      // Autoplay restriction before user interaction is non-fatal
      return;
    }
  }
}

export function attachSpeakingDetector(
  stream: MediaStream,
  onSpeakingChange: (speaking: boolean) => void,
): () => void {
  if (typeof window === 'undefined' || stream.getAudioTracks().length === 0) {
    return () => undefined;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    return () => undefined;
  }

  let ctx: AudioContext | null = null;
  let intervalId: ReturnType<typeof setInterval> | null = null;
  let lastSpeaking = false;

  try {
    ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const bins = new Uint8Array(analyser.frequencyBinCount);

    intervalId = setInterval(() => {
      analyser.getByteFrequencyData(bins);
      let sum = 0;
      for (let i = 0; i < bins.length; i++) {
        sum += bins[i];
      }
      const avg = sum / bins.length;
      const nextSpeaking = avg > 16;
      if (nextSpeaking !== lastSpeaking) {
        lastSpeaking = nextSpeaking;
        onSpeakingChange(nextSpeaking);
      }
    }, 180);
  } catch {
    return () => undefined;
  }

  return () => {
    if (intervalId) {
      clearInterval(intervalId);
    }
    if (ctx) {
      void ctx.close().catch(() => {
        // Ignore close error
      });
    }
    if (lastSpeaking) {
      onSpeakingChange(false);
    }
  };
}
