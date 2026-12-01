import { describe, expect, it } from 'vitest';
import { formatAge, formatDuration, getDayPhase, getSkyPalette } from '../src/engine/time';

describe('Time & Sky Utilities', () => {
  it('detects dawn, day, dusk, and night phases accurately', () => {
    expect(getDayPhase(new Date(2026, 0, 1, 6, 30))).toBe('dawn');
    expect(getDayPhase(new Date(2026, 0, 1, 13, 0))).toBe('day');
    expect(getDayPhase(new Date(2026, 0, 1, 19, 0))).toBe('dusk');
    expect(getDayPhase(new Date(2026, 0, 1, 23, 0))).toBe('night');
  });

  it('supports forced night palette when companion is sleeping', () => {
    const noon = new Date(2026, 0, 1, 12, 0);
    const palette = getSkyPalette(noon, true);
    expect(palette.phase).toBe('night');
    expect(palette.starOpacity).toBeGreaterThan(0.8);
  });

  it('formats companion age and offline durations cleanly', () => {
    expect(formatAge(0, 15 * 60_000)).toBe('15m');
    expect(formatAge(0, 3 * 3600_000 + 20 * 60_000)).toBe('3h 20m');
    expect(formatAge(0, 2 * 86400_000 + 4 * 3600_000)).toBe('2d 4h');
    expect(formatDuration(90 * 60_000)).toBe('1h 30m');
  });
});
