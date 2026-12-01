import { describe, expect, it } from 'vitest';
import { calculateFocusRewards, FocusSessionEngine, formatTimer } from '../src/engine/focus';

describe('Cozy Focus Companion Engine', () => {
  it('formats timers cleanly and scales focus rewards with duration', () => {
    expect(formatTimer(0)).toBe('00:00');
    expect(formatTimer(65)).toBe('01:05');
    expect(formatTimer(1500)).toBe('25:00');

    const shortReward = calculateFocusRewards(1);
    const longReward = calculateFocusRewards(25);
    expect(longReward.coins).toBeGreaterThan(shortReward.coins);
    expect(longReward.xp).toBeGreaterThan(shortReward.xp);
  });

  it('transitions cleanly through start, pause, resume, tick, and completion', () => {
    const engine = new FocusSessionEngine();
    expect(engine.getSnapshot().phase).toBe('idle');

    const started = engine.start(1); // 60s
    expect(started.phase).toBe('running');
    expect(started.remainingSec).toBe(60);

    engine.togglePause();
    expect(engine.getSnapshot().phase).toBe('paused');
    expect(engine.tick(10).snapshot.remainingSec).toBe(60);

    engine.togglePause();
    const mid = engine.tick(30);
    expect(mid.justCompleted).toBe(false);
    expect(mid.snapshot.progress).toBeCloseTo(0.5);

    const end = engine.tick(30);
    expect(end.justCompleted).toBe(true);
    expect(end.snapshot.phase).toBe('completed');
    expect(engine.getDurationMinutes()).toBe(1);

    engine.cancel();
    expect(engine.getSnapshot().phase).toBe('idle');
  });
});
