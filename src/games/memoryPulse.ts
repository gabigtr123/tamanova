export interface MemoryPulseSnapshot {
  round: number;
  phase: 'watching' | 'input' | 'gameover';
  sequenceLength: number;
  inputIndex: number;
}

/**
 * Pure, testable sequence logic for the Memory Pulse rhythmic mini-game.
 */
export class MemoryPulseEngine {
  private sequence: number[] = [];
  private inputIndex = 0;
  private phase: MemoryPulseSnapshot['phase'] = 'watching';
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  public startNextRound(): number[] {
    const nextPad = Math.floor(this.rng() * 4) % 4;
    this.sequence.push(nextPad);
    this.inputIndex = 0;
    this.phase = 'watching';
    return [...this.sequence];
  }

  public beginInput(): void {
    if (this.phase === 'watching') {
      this.phase = 'input';
    }
  }

  public submitPad(padIndex: number): 'correct' | 'round_complete' | 'wrong' | 'ignored' {
    if (this.phase !== 'input') return 'ignored';

    const expected = this.sequence[this.inputIndex];
    if (padIndex !== expected) {
      this.phase = 'gameover';
      return 'wrong';
    }

    this.inputIndex += 1;
    if (this.inputIndex >= this.sequence.length) {
      this.phase = 'watching';
      return 'round_complete';
    }

    return 'correct';
  }

  public getCompletedRounds(): number {
    if (this.phase === 'gameover') {
      return Math.max(0, this.sequence.length - 1);
    }
    return this.phase === 'watching' && this.inputIndex === this.sequence.length
      ? this.sequence.length
      : Math.max(0, this.sequence.length - 1);
  }

  public getSnapshot(): MemoryPulseSnapshot {
    return {
      round: this.sequence.length,
      phase: this.phase,
      sequenceLength: this.sequence.length,
      inputIndex: this.inputIndex,
    };
  }
}
