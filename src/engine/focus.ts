export type FocusPhase = 'idle' | 'running' | 'paused' | 'completed';

export interface FocusSnapshot {
  phase: FocusPhase;
  durationSec: number;
  remainingSec: number;
  progress: number; // 0..1
  formatted: string;
}

export const FOCUS_PRESETS_MIN = [1, 15, 25, 45] as const;

export function formatTimer(totalSec: number): string {
  const clamped = Math.max(0, Math.ceil(totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function calculateFocusRewards(minutes: number): { coins: number; xp: number } {
  const safeMin = Math.max(1, Math.round(minutes));
  const coins = Math.min(65, Math.max(8, Math.round(safeMin * 1.4) + 5));
  const xp = Math.min(48, Math.max(10, Math.round(safeMin * 1.1) + 6));
  return { coins, xp };
}

/**
 * Pure deterministic Pomodoro Focus Companion timer engine.
 */
export class FocusSessionEngine {
  private phase: FocusPhase = 'idle';
  private durationSec = 25 * 60;
  private remainingSec = 25 * 60;

  public start(minutes: number): FocusSnapshot {
    const safeSec = Math.max(10, Math.round(minutes * 60));
    this.durationSec = safeSec;
    this.remainingSec = safeSec;
    this.phase = 'running';
    return this.getSnapshot();
  }

  public tick(deltaSec = 1): { snapshot: FocusSnapshot; justCompleted: boolean } {
    if (this.phase !== 'running') {
      return { snapshot: this.getSnapshot(), justCompleted: false };
    }
    this.remainingSec = Math.max(0, this.remainingSec - Math.max(0, deltaSec));
    if (this.remainingSec <= 0) {
      this.phase = 'completed';
      return { snapshot: this.getSnapshot(), justCompleted: true };
    }
    return { snapshot: this.getSnapshot(), justCompleted: false };
  }

  public togglePause(): FocusSnapshot {
    if (this.phase === 'running') this.phase = 'paused';
    else if (this.phase === 'paused') this.phase = 'running';
    return this.getSnapshot();
  }

  public cancel(): FocusSnapshot {
    this.phase = 'idle';
    this.remainingSec = this.durationSec;
    return this.getSnapshot();
  }

  public getDurationMinutes(): number {
    return Math.max(1, Math.round(this.durationSec / 60));
  }

  public getSnapshot(): FocusSnapshot {
    const progress =
      this.durationSec > 0 ? Math.min(1, Math.max(0, 1 - this.remainingSec / this.durationSec)) : 0;
    return {
      phase: this.phase,
      durationSec: this.durationSec,
      remainingSec: this.remainingSec,
      progress,
      formatted: formatTimer(this.remainingSec),
    };
  }
}
