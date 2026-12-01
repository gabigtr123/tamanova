import type { DailyGoalItem, MoodCheckInEntry, UserMoodId } from './types';

export interface BreathingFrame {
  label: 'Inhale' | 'Hold' | 'Exhale';
  progress: number; // 0..1 visual ring scale
  cycleSec: number;
}

export const USER_MOODS: readonly {
  id: UserMoodId;
  label: string;
  emoji: string;
  color: string;
  reply: string;
}[] = [
  {
    id: 'radiant',
    label: 'Radiant',
    emoji: '☀️',
    color: '#E5A93B',
    reply: 'is beaming right alongside you today!',
  },
  {
    id: 'calm',
    label: 'Calm',
    emoji: '🌿',
    color: '#4B946A',
    reply: 'settles in peacefully with you.',
  },
  {
    id: 'tired',
    label: 'Tired',
    emoji: '🌙',
    color: '#5D86C4',
    reply: 'offers a warm cozy cuddle — take it slow.',
  },
  {
    id: 'stressed',
    label: 'Stressed',
    emoji: '🫧',
    color: '#D97B66',
    reply: 'is right here. Try 60s of Guided Breathing together.',
  },
] as const;

export function createDefaultDailyGoals(): DailyGoalItem[] {
  return [
    { id: 'goal-water', text: 'Drink a fresh glass of water', completed: false },
    { id: 'goal-stretch', text: 'Take a 2-minute stretch break', completed: false },
    { id: 'goal-breath', text: 'Step away from scrolling for 10 min', completed: false },
  ];
}

export function refreshDailyGoalsForDate(
  goals: DailyGoalItem[],
  goalsDate: string,
  todayKey: string
): { goals: DailyGoalItem[]; date: string } {
  if (goalsDate === todayKey && goals.length > 0) {
    return { goals, date: goalsDate };
  }
  const source = goals.length > 0 ? goals : createDefaultDailyGoals();
  return {
    goals: source.map((g) => ({ ...g, completed: false })),
    date: todayKey,
  };
}

export function addCustomDailyGoal(
  goals: DailyGoalItem[],
  rawText: string,
  nowMs = Date.now()
): DailyGoalItem[] {
  const clean = rawText.trim().replace(/\s+/g, ' ').slice(0, 48);
  if (!clean || goals.length >= 6) return goals;
  return [...goals, { id: `goal-${nowMs}`, text: clean, completed: false, custom: true }];
}

export function recordMoodForToday(
  history: MoodCheckInEntry[],
  mood: UserMoodId,
  todayKey: string
): MoodCheckInEntry[] {
  const filtered = history.filter((entry) => entry.date !== todayKey);
  return [{ date: todayKey, mood }, ...filtered].slice(0, 7);
}

/**
 * Pure 4-4-4 box-style mindful breathing cycle (12s total per breath).
 */
export function getBreathingPhase(elapsedSec: number): BreathingFrame {
  const cycleSec = ((elapsedSec % 12) + 12) % 12;
  if (cycleSec < 4) {
    return { label: 'Inhale', progress: cycleSec / 4, cycleSec };
  }
  if (cycleSec < 8) {
    return { label: 'Hold', progress: 1, cycleSec };
  }
  return { label: 'Exhale', progress: Math.max(0, 1 - (cycleSec - 8) / 4), cycleSec };
}
