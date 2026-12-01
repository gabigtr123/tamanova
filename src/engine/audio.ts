import type { AmbientSoundId } from './types';

/**
 * Zero-dependency Web Audio procedural synth, ambient soundscape mixer, & Android Haptics engine.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  public soundEnabled = true;
  public hapticsEnabled = true;

  private ambientMode: AmbientSoundId = 'off';
  private ambientStopper: (() => void) | null = null;

  private ensureContext(): AudioContext | null {
    if (!this.soundEnabled) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public vibrate(pattern: number | number[]): void {
    if (!this.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  }

  public setAmbient(mode: AmbientSoundId): void {
    if (this.ambientMode === mode && (mode === 'off' || this.ambientStopper !== null)) {
      return;
    }
    this.stopAmbient();
    this.ambientMode = mode;
    if (mode === 'off' || !this.soundEnabled) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(0.055, ctx.currentTime + 0.8);
    masterGain.connect(ctx.destination);

    if (mode === 'rain' || mode === 'hearth') {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
      }

      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      if (mode === 'rain') {
        filter.type = 'bandpass';
        filter.frequency.value = 1150;
        filter.Q.value = 0.65;
      } else {
        filter.type = 'lowpass';
        filter.frequency.value = 340;
      }

      source.connect(filter);
      filter.connect(masterGain);
      source.start();

      this.ambientStopper = () => {
        try {
          source.stop();
          source.disconnect();
          filter.disconnect();
          masterGain.disconnect();
        } catch {
          // ignore already stopped
        }
      };
      return;
    }

    // Soft rhythmic night crickets
    const intervalId = window.setInterval(() => {
      if (!this.soundEnabled || !this.ctx || this.ambientMode !== 'crickets') return;
      const now = this.ctx.currentTime;
      for (let pulse = 0; pulse < 3; pulse += 1) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(3850 + pulse * 40, now + pulse * 0.075);
        g.gain.setValueAtTime(0.0001, now + pulse * 0.075);
        g.gain.linearRampToValueAtTime(0.012, now + pulse * 0.075 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + pulse * 0.075 + 0.055);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now + pulse * 0.075);
        osc.stop(now + pulse * 0.075 + 0.06);
      }
    }, 1850);

    this.ambientStopper = () => {
      window.clearInterval(intervalId);
      try {
        masterGain.disconnect();
      } catch {
        // ignore
      }
    };
  }

  public stopAmbient(): void {
    if (this.ambientStopper) {
      this.ambientStopper();
      this.ambientStopper = null;
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delaySec = 0,
    slideTo?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playTap(): void {
    this.vibrate(10);
    this.playTone(540, 0.06, 'triangle', 0.05, 0, 620);
  }

  public playPet(): void {
    this.vibrate([12, 24, 12]);
    this.playTone(523.25, 0.1, 'sine', 0.07, 0);
    this.playTone(659.25, 0.12, 'sine', 0.07, 0.07);
    this.playTone(783.99, 0.14, 'triangle', 0.06, 0.14);
  }

  public playEat(): void {
    this.vibrate([15, 30, 15]);
    this.playTone(340, 0.08, 'triangle', 0.07, 0, 460);
    this.playTone(420, 0.08, 'triangle', 0.07, 0.11, 560);
    this.playTone(587.33, 0.12, 'sine', 0.07, 0.22);
  }

  public playClean(): void {
    this.vibrate([10, 20, 10, 20]);
    this.playTone(480, 0.09, 'sine', 0.06, 0, 720);
    this.playTone(640, 0.09, 'sine', 0.06, 0.08, 920);
    this.playTone(860, 0.12, 'sine', 0.05, 0.16, 1180);
  }

  public playBounce(): void {
    this.vibrate(8);
    this.playTone(320, 0.08, 'sine', 0.055, 0, 520);
  }

  public playSleep(): void {
    this.vibrate(18);
    this.playTone(523.25, 0.2, 'sine', 0.06, 0);
    this.playTone(392.0, 0.25, 'sine', 0.055, 0.15);
    this.playTone(329.63, 0.3, 'sine', 0.05, 0.32);
  }

  public playHeal(): void {
    this.vibrate([20, 40, 20]);
    this.playTone(440, 0.12, 'triangle', 0.07, 0);
    this.playTone(554.37, 0.12, 'triangle', 0.07, 0.1);
    this.playTone(659.25, 0.14, 'triangle', 0.07, 0.2);
    this.playTone(880, 0.24, 'sine', 0.07, 0.3);
  }

  public playFanfare(): void {
    this.vibrate([25, 40, 25, 40, 45]);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18 + idx * 0.04, 'triangle', 0.08, idx * 0.09);
    });
  }

  public playError(): void {
    this.vibrate([30, 20, 30]);
    this.playTone(260, 0.14, 'sawtooth', 0.04, 0, 180);
  }

  public playPadNote(padIndex: number): void {
    const pentatonic = [392.0, 440.0, 523.25, 659.25];
    const freq = pentatonic[padIndex % pentatonic.length] ?? 440;
    this.vibrate(12);
    this.playTone(freq, 0.22, 'triangle', 0.09, 0);
  }

  public playStarCatch(combo: number): void {
    this.vibrate(10);
    const base = 520 + Math.min(combo, 10) * 45;
    this.playTone(base, 0.1, 'sine', 0.07, 0, base * 1.25);
  }
}

export const soundEngine = new SoundEngine();
