import { describe, expect, it } from 'vitest';
import {
  addCustomDailyGoal,
  createDefaultDailyGoals,
  getBreathingPhase,
  recordMoodForToday,
  refreshDailyGoalsForDate,
} from '../src/engine/wellness';

describe('Wellness, Daily Micro-Habits & Breathing Engine', () => {
  it('refreshes daily goals cleanly on a new calendar day while preserving custom items', () => {
    const defaults = createDefaultDailyGoals().map((g) => ({ ...g, completed: true }));
    const withCustom = addCustomDailyGoal(defaults, '  Read   10 pages  ', 1000);
    expect(withCustom).toHaveLength(4);
    expect(withCustom[3]?.text).toBe('Read 10 pages');

    // Same day retains completion state
    const sameDay = refreshDailyGoalsForDate(withCustom, '2026-06-10', '2026-06-10');
    expect(sameDay.goals[0]?.completed).toBe(true);

    // Next day resets completion flags while keeping all goals
    const nextDay = refreshDailyGoalsForDate(withCustom, '2026-06-10', '2026-06-11');
    expect(nextDay.date).toBe('2026-06-11');
    expect(nextDay.goals).toHaveLength(4);
    expect(nextDay.goals.every((g) => !g.completed)).toBe(true);
  });

  it('caps custom daily goals at 6 and ignores blank entries', () => {
    let goals = createDefaultDailyGoals();
    expect(addCustomDailyGoal(goals, '   ', 10)).toBe(goals);
    for (let i = 0; i < 6; i += 1) {
      goals = addCustomDailyGoal(goals, `Habit ${i}`, 100 + i);
    }
    expect(goals).toHaveLength(6);
  });

  it('deduplicates same-day mood entries and retains the latest 7 days', () => {
    let history = recordMoodForToday([], 'calm', '2026-06-01');
    history = recordMoodForToday(history, 'radiant', '2026-06-01');
    expect(history).toHaveLength(1);
    expect(history[0]?.mood).toBe('radiant');

    for (let d = 2; d <= 9; d += 1) {
      history = recordMoodForToday(history, 'tired', `2026-06-0${d}`);
    }
    expect(history).toHaveLength(7);
    expect(history[0]?.date).toBe('2026-06-09');
  });

  it('computes pure 4-4-4 box breathing phases accurately', () => {
    const inhale = getBreathingPhase(2);
    expect(inhale.label).toBe('Inhale');
    expect(inhale.progress).toBeCloseTo(0.5, 5);

    const hold = getBreathingPhase(6);
    expect(hold.label).toBe('Hold');
    expect(hold.progress).toBe(1);

    const exhale = getBreathingPhase(10);
    expect(exhale.label).toBe('Exhale');
    expect(exhale.progress).toBeCloseTo(0.5, 5);

    // Wraps cleanly across 12s cycles
    expect(getBreathingPhase(14).label).toBe('Inhale');
  });
});
