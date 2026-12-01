import { describe, expect, it } from 'vitest';
import { MemoryPulseEngine } from '../src/games/memoryPulse';

describe('Memory Pulse Mini-Game Engine', () => {
  it('advances rounds on accurate sequence echoes and ends on mistake', () => {
    const rolls = [0.1, 0.35, 0.65, 0.9]; // -> pads 0, 1, 2, 3
    let idx = 0;
    const engine = new MemoryPulseEngine(() => rolls[idx++ % rolls.length] ?? 0);

    const seq1 = engine.startNextRound();
    expect(seq1).toEqual([0]);
    expect(engine.submitPad(0)).toBe('ignored'); // still watching

    engine.beginInput();
    expect(engine.submitPad(0)).toBe('round_complete');
    expect(engine.getCompletedRounds()).toBe(1);

    const seq2 = engine.startNextRound();
    expect(seq2).toEqual([0, 1]);
    engine.beginInput();
    expect(engine.submitPad(0)).toBe('correct');
    expect(engine.submitPad(3)).toBe('wrong');
    expect(engine.getSnapshot().phase).toBe('gameover');
    expect(engine.getCompletedRounds()).toBe(1);
  });
});
