import { ACCESSORIES, ACHIEVEMENTS, FOODS, ROOM_THEMES, SPECIES_CATALOG } from './catalog';
import { calculateFocusRewards } from './focus';
import { formatDuration } from './time';
import type {
  AccessoryId,
  ActionFeedback,
  CompanionState,
  FoodId,
  JournalEntry,
  MoodState,
  PersonalityTrait,
  RoomThemeId,
  SpeciesId,
} from './types';

export const SCHEMA_VERSION = 2;
const MAX_JOURNAL_ENTRIES = 40;
const MAX_MESSES = 3;
const MAX_OFFLINE_SIM_MS = 1000 * 60 * 60 * 24;

export function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

function makeId(prefix: string, nowMs: number): string {
  return `${prefix}-${nowMs}-${Math.floor(Math.random() * 100000)}`;
}

export function getLocalDateKey(nowMs: number): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createInitialState(name = 'Nova', nowMs = Date.now()): CompanionState {
  const cleanName = sanitizeName(name);
  return {
    schemaVersion: SCHEMA_VERSION,
    name: cleanName,
    stage: 'egg',
    species: 'egg',
    bornAt: nowMs,
    hatchedAt: null,
    lastUpdatedAt: nowMs,
    eggWarmth: 0,
    xp: 0,
    level: 1,
    coins: 30,
    vitals: {
      hunger: 82,
      happiness: 86,
      energy: 92,
      hygiene: 95,
      health: 100,
    },
    isSleeping: false,
    isSick: false,
    messes: [],
    careStyle: {
      playScore: 0,
      restScore: 0,
      cleanScore: 0,
      treatScore: 0,
    },
    totalPets: 0,
    totalFeeds: 0,
    totalCleans: 0,
    activeRoom: 'studio',
    unlockedRooms: ['studio'],
    activeAccessory: 'none',
    unlockedAccessories: ['none'],
    achievements: [],
    records: {
      starCatchBest: 0,
      memoryPulseBest: 0,
      totalGamesPlayed: 0,
    },
    focus: {
      totalSessions: 0,
      totalMinutes: 0,
    },
    streak: {
      current: 0,
      best: 0,
      lastClaimDate: null,
    },
    liveWeather: null,
    journal: [
      {
        id: makeId('init', nowMs),
        timestamp: nowMs,
        message: `A warm Solar Egg arrived in your sanctuary. Tap it to help ${cleanName} hatch.`,
        category: 'milestone',
      },
    ],
    settings: {
      soundEnabled: true,
      hapticsEnabled: true,
      shellTheme: 'ceramic',
      weatherMode: 'auto',
      liveWeatherEnabled: false,
      ambientSound: 'off',
    },
  };
}

export function sanitizeName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 14);
  return trimmed.length > 0 ? trimmed : 'Nova';
}

function pushJournal(
  state: CompanionState,
  message: string,
  category: JournalEntry['category'],
  nowMs: number
): void {
  state.journal = [
    { id: makeId('log', nowMs), timestamp: nowMs, message, category },
    ...state.journal,
  ].slice(0, MAX_JOURNAL_ENTRIES);
}

export function derivePersonalityTraits(state: CompanionState): PersonalityTrait[] {
  const scored: Array<{ trait: PersonalityTrait; score: number }> = [
    { trait: 'Playful', score: state.careStyle.playScore + state.records.totalGamesPlayed * 8 },
    { trait: 'Foodie', score: state.careStyle.treatScore + state.totalFeeds * 4 },
    { trait: 'Spotless', score: state.careStyle.cleanScore + state.totalCleans * 6 },
    { trait: 'Zen', score: state.careStyle.restScore + state.totalPets * 2 },
    { trait: 'Focused', score: state.focus.totalSessions * 24 + state.focus.totalMinutes },
  ];

  const hour = new Date(state.lastUpdatedAt).getHours();
  if (hour >= 22 || hour < 5) {
    scored.push({ trait: 'Night Owl', score: 26 });
  }

  const active = scored
    .filter((entry) => entry.score >= 12)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((entry) => entry.trait);

  return active.length > 0 ? active : ['Zen'];
}

export function canClaimDailyGift(state: CompanionState, nowMs = Date.now()): boolean {
  return state.streak.lastClaimDate !== getLocalDateKey(nowMs);
}

export function claimDailyGift(
  prevState: CompanionState,
  nowMs = Date.now()
): { state: CompanionState; rewardCoins: number; feedback: ActionFeedback } {
  const today = getLocalDateKey(nowMs);
  if (prevState.streak.lastClaimDate === today) {
    return {
      state: prevState,
      rewardCoins: 0,
      feedback: { ok: false, message: 'Daily gift already claimed today!' },
    };
  }

  const yesterday = getLocalDateKey(nowMs - 86_400_000);
  const nextStreak =
    prevState.streak.lastClaimDate === yesterday ? prevState.streak.current + 1 : 1;
  const rewardCoins = Math.min(60, 15 + nextStreak * 5);

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;
  state.coins += rewardCoins;
  state.vitals.happiness = clamp(state.vitals.happiness + 10);
  state.streak = {
    current: nextStreak,
    best: Math.max(prevState.streak.best, nextStreak),
    lastClaimDate: today,
  };
  pushJournal(
    state,
    `Claimed Day ${nextStreak} Daily Gift (+${rewardCoins} Nova Coins)!`,
    'milestone',
    nowMs
  );

  return {
    state,
    rewardCoins,
    feedback: {
      ok: true,
      message: `Day ${nextStreak} Streak! +${rewardCoins} Nova Coins`,
      animation: 'pet',
    },
  };
}

export function getMood(state: CompanionState): MoodState {
  if (state.stage === 'egg') return 'content';
  if (state.isSleeping) return 'sleeping';
  if (state.isSick || state.vitals.health < 45) return 'sick';
  if (state.messes.length >= 2 || state.vitals.hygiene < 35) return 'dirty';
  if (state.vitals.hunger < 35) return 'hungry';
  if (state.vitals.energy < 28) return 'sleepy';

  const avg =
    (state.vitals.hunger +
      state.vitals.happiness +
      state.vitals.energy +
      state.vitals.hygiene +
      state.vitals.health) /
    5;
  if (avg >= 84 && state.vitals.happiness >= 85) return 'ecstatic';
  if (avg >= 64) return 'happy';
  return 'content';
}

export function getThoughtPrompt(state: CompanionState): string | null {
  if (state.stage === 'egg') {
    return state.eggWarmth >= 60 ? 'Almost hatching!' : 'Tap to warm me';
  }
  if (state.isSleeping) return 'Zzz... dreaming';
  if (state.isSick) return 'Feeling dizzy...';
  if (state.messes.length > 0) return 'Tidy up please';
  if (state.vitals.hunger < 35) return 'Hungry!';
  if (state.vitals.energy < 28) return 'Need a nap...';
  if (state.vitals.hygiene < 40) return 'Bubble bath?';
  if (state.vitals.happiness < 45) return 'Play with me?';
  return null;
}

export function computeLevel(xp: number): number {
  return Math.max(1, Math.floor(xp / 35) + 1);
}

export function getEvolutionProgress(state: CompanionState): {
  currentXp: number;
  targetXp: number;
  percent: number;
  nextLabel: string;
} {
  if (state.stage === 'egg') {
    return {
      currentXp: Math.round(state.eggWarmth),
      targetXp: 100,
      percent: clamp(Math.round(state.eggWarmth), 0, 100),
      nextLabel: 'Hatch',
    };
  }
  if (state.stage === 'baby') {
    const targetXp = 45;
    return {
      currentXp: Math.min(state.xp, targetXp),
      targetXp,
      percent: clamp(Math.round((state.xp / targetXp) * 100), 0, 100),
      nextLabel: 'Teen Evolution',
    };
  }
  if (state.stage === 'teen') {
    const targetXp = 140;
    const base = 45;
    const span = targetXp - base;
    const pct = clamp(Math.round(((state.xp - base) / span) * 100), 0, 100);
    return {
      currentXp: Math.min(state.xp, targetXp),
      targetXp,
      percent: pct,
      nextLabel: 'Nova Evolution',
    };
  }
  return {
    currentXp: state.xp,
    targetXp: state.xp,
    percent: 100,
    nextLabel: 'Nova Max',
  };
}

function chooseTeenSpecies(state: CompanionState): SpeciesId {
  return state.careStyle.playScore >= state.careStyle.restScore + state.careStyle.treatScore
    ? 'spark'
    : 'cloud';
}

function chooseAdultSpecies(state: CompanionState): SpeciesId {
  const { playScore, restScore, cleanScore, treatScore } = state.careStyle;
  const comfort = restScore + treatScore;

  const maxStat = Math.max(playScore, comfort, cleanScore);
  const minStat = Math.min(playScore, comfort, cleanScore);
  if (state.vitals.health >= 85 && maxStat - minStat <= 25 && maxStat >= 20) {
    return 'solis';
  }
  if (playScore >= comfort && playScore >= cleanScore) {
    return 'volt';
  }
  if (cleanScore >= comfort && cleanScore >= playScore) {
    return 'moss';
  }
  return 'mochi';
}

function checkAchievements(state: CompanionState, nowMs: number): string[] {
  const newlyUnlocked: string[] = [];

  const grant = (id: string, condition: boolean): void => {
    if (!condition || state.achievements.includes(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    state.achievements = [...state.achievements, id];
    state.coins += def.rewardCoins;
    newlyUnlocked.push(id);
    pushJournal(
      state,
      `Achievement unlocked: ${def.title} (+${def.rewardCoins} Nova Coins)`,
      'milestone',
      nowMs
    );
  };

  grant('first_hatch', state.stage !== 'egg');
  grant('first_feed', state.totalFeeds >= 1);
  grant('gentle_touch', state.totalPets >= 10);
  grant('spotless_home', state.totalCleans >= 5);
  grant('deep_focus', state.focus.totalSessions >= 1);
  grant('teen_evolution', state.stage === 'teen' || state.stage === 'adult');
  grant('adult_evolution', state.stage === 'adult');
  grant('star_catcher', state.records.starCatchBest >= 12);
  grant('rhythm_master', state.records.memoryPulseBest >= 5);
  grant('interior_designer', state.unlockedRooms.length > 1);
  grant('fashion_icon', state.unlockedAccessories.length > 1);

  return newlyUnlocked;
}

function checkEvolution(state: CompanionState, nowMs: number): SpeciesId | undefined {
  state.level = computeLevel(state.xp);

  if (state.stage === 'baby' && state.xp >= 45) {
    const nextSpecies = chooseTeenSpecies(state);
    state.stage = 'teen';
    state.species = nextSpecies;
    state.coins += 20;
    state.vitals.happiness = clamp(state.vitals.happiness + 18);
    state.vitals.health = clamp(state.vitals.health + 15);
    pushJournal(
      state,
      `${state.name} evolved into ${SPECIES_CATALOG[nextSpecies].name}! (+20 Coins)`,
      'milestone',
      nowMs
    );
    return nextSpecies;
  }

  if (state.stage === 'teen' && state.xp >= 140) {
    const nextSpecies = chooseAdultSpecies(state);
    state.stage = 'adult';
    state.species = nextSpecies;
    state.coins += 35;
    state.vitals.happiness = clamp(state.vitals.happiness + 20);
    state.vitals.health = clamp(state.vitals.health + 20);
    pushJournal(
      state,
      `${state.name} ascended into ${SPECIES_CATALOG[nextSpecies].name}! (+35 Coins)`,
      'milestone',
      nowMs
    );
    return nextSpecies;
  }

  return undefined;
}

export function advanceSimulation(
  prevState: CompanionState,
  nowMs: number
): { state: CompanionState; hatched: boolean; evolvedTo?: SpeciesId; awaySummary?: string } {
  const rawElapsed = Math.max(0, nowMs - prevState.lastUpdatedAt);
  if (rawElapsed < 500) {
    return { state: prevState, hatched: false };
  }

  const elapsedMs = Math.min(rawElapsed, MAX_OFFLINE_SIM_MS);
  const elapsedMin = elapsedMs / 60000;

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;

  let hatched = false;
  let awaySummary: string | undefined;

  if (state.stage === 'egg') {
    state.eggWarmth = clamp(state.eggWarmth + elapsedMin * 240, 0, 100);
    if (state.eggWarmth >= 100) {
      hatchEggInPlace(state, nowMs);
      hatched = true;
    }
    return { state, hatched };
  }

  const sleepFactor = state.isSleeping ? 0.35 : 1;
  const hungerDrop = elapsedMin * 0.24 * sleepFactor;
  const hygieneDrop = elapsedMin * (0.14 + state.messes.length * 0.06) * sleepFactor;
  const happinessDrop =
    elapsedMin * (state.messes.length > 0 ? 0.24 : 0.16) * (state.isSleeping ? 0.25 : 1);

  state.vitals.hunger = clamp(state.vitals.hunger - hungerDrop, 5, 100);
  state.vitals.hygiene = clamp(state.vitals.hygiene - hygieneDrop, 5, 100);
  state.vitals.happiness = clamp(state.vitals.happiness - happinessDrop, 5, 100);

  if (state.isSleeping) {
    state.vitals.energy = clamp(state.vitals.energy + elapsedMin * 0.9, 5, 100);
    state.careStyle.restScore += elapsedMin * 0.4;
    if (state.vitals.energy >= 99 && elapsedMin >= 5) {
      state.isSleeping = false;
      pushJournal(state, `${state.name} woke up well-rested!`, 'care', nowMs);
    }
  } else {
    state.vitals.energy = clamp(state.vitals.energy - elapsedMin * 0.19, 5, 100);
  }

  if (!state.isSleeping && state.messes.length < MAX_MESSES && elapsedMin > 0) {
    const expectedMesses = Math.floor(elapsedMin / 45);
    const fractionalChance = (elapsedMin % 45) / 45;
    let toSpawn = expectedMesses;
    if (Math.random() < fractionalChance * 0.55) {
      toSpawn += 1;
    }
    const allowed = Math.min(toSpawn, MAX_MESSES - state.messes.length);
    for (let i = 0; i < allowed; i += 1) {
      const xRatio = 0.2 + ((state.messes.length * 0.27 + Math.random() * 0.2) % 0.65);
      state.messes.push({
        id: makeId('mess', nowMs + i),
        xRatio: Number(xRatio.toFixed(2)),
        createdAt: nowMs,
      });
    }
  }

  const neglected =
    state.vitals.hunger < 22 || state.vitals.hygiene < 22 || state.messes.length >= 3;
  if (neglected) {
    state.vitals.health = clamp(state.vitals.health - elapsedMin * 0.22, 20, 100);
    if (state.vitals.health < 55 && !state.isSick) {
      state.isSick = true;
      pushJournal(state, `${state.name} caught a mild chill. Give tonic!`, 'care', nowMs);
    }
  } else if (!state.isSick && state.vitals.hunger > 55 && state.vitals.hygiene > 55) {
    state.vitals.health = clamp(state.vitals.health + elapsedMin * 0.12, 20, 100);
  }

  if (rawElapsed >= 1000 * 60 * 10) {
    const dur = formatDuration(rawElapsed);
    awaySummary = state.isSleeping
      ? `${state.name} slept cozily for ${dur}.`
      : `Welcome back after ${dur}! ${state.name} missed you.`;
    pushJournal(state, awaySummary, 'away', nowMs);
  }

  const evolvedTo = checkEvolution(state, nowMs);
  checkAchievements(state, nowMs);

  return { state, hatched, evolvedTo, awaySummary };
}

function hatchEggInPlace(state: CompanionState, nowMs: number): void {
  state.stage = 'baby';
  state.species = 'sproutling';
  state.hatchedAt = nowMs;
  state.eggWarmth = 100;
  state.xp = 5;
  state.level = 1;
  state.coins += 15;
  pushJournal(
    state,
    `${state.name} hatched into a Sproutling! Welcome to the sanctuary.`,
    'milestone',
    nowMs
  );
  checkAchievements(state, nowMs);
}

export function tapEgg(
  prevState: CompanionState,
  nowMs = Date.now()
): { state: CompanionState; feedback: ActionFeedback } {
  if (prevState.stage !== 'egg') {
    return {
      state: prevState,
      feedback: { ok: false, message: `${prevState.name} has already hatched!` },
    };
  }

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;
  state.eggWarmth = clamp(state.eggWarmth + 22, 0, 100);

  if (state.eggWarmth >= 100) {
    hatchEggInPlace(state, nowMs);
    return {
      state,
      feedback: {
        ok: true,
        message: `${state.name} hatched into a Sproutling!`,
        animation: 'hatch',
        unlockedAchievements: ['first_hatch'],
      },
    };
  }

  return {
    state,
    feedback: {
      ok: true,
      message: `Egg warmth ${Math.round(state.eggWarmth)}% — it's wiggling!`,
      animation: 'pet',
    },
  };
}

export function petCompanion(
  prevState: CompanionState,
  nowMs = Date.now()
): { state: CompanionState; feedback: ActionFeedback } {
  if (prevState.stage === 'egg') {
    return tapEgg(prevState, nowMs);
  }

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;

  if (state.isSleeping) {
    state.vitals.happiness = clamp(state.vitals.happiness + 3);
    return {
      state,
      feedback: {
        ok: true,
        message: `${state.name} purrs softly in its sleep.`,
        animation: 'pet',
      },
    };
  }

  state.totalPets += 1;
  state.vitals.happiness = clamp(state.vitals.happiness + 8);
  state.xp += 3;
  state.careStyle.restScore += 2;
  if (state.totalPets % 3 === 0) {
    state.coins += 2;
  }

  const evolvedTo = checkEvolution(state, nowMs);
  const unlockedAchievements = checkAchievements(state, nowMs);

  return {
    state,
    feedback: {
      ok: true,
      message: evolvedTo
        ? `${state.name} evolved into ${SPECIES_CATALOG[evolvedTo].name}!`
        : `${state.name} loved that!`,
      animation: evolvedTo ? 'evolve' : 'pet',
      evolvedTo,
      unlockedAchievements,
    },
  };
}

export function recordBallPlay(
  prevState: CompanionState,
  nowMs = Date.now()
): { state: CompanionState; feedback: ActionFeedback } {
  if (prevState.stage === 'egg' || prevState.isSleeping) {
    return { state: prevState, feedback: { ok: false, message: 'Cannot play right now.' } };
  }

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;
  state.vitals.happiness = clamp(state.vitals.happiness + 6);
  state.vitals.energy = clamp(state.vitals.energy - 2, 5, 100);
  state.xp += 4;
  state.coins += 2;
  state.careStyle.playScore += 5;

  const evolvedTo = checkEvolution(state, nowMs);
  const unlockedAchievements = checkAchievements(state, nowMs);

  return {
    state,
    feedback: {
      ok: true,
      message: evolvedTo
        ? `${state.name} evolved into ${SPECIES_CATALOG[evolvedTo].name}!`
        : `${state.name} batted the ball! +2 Coins`,
      animation: evolvedTo ? 'evolve' : 'pet',
      evolvedTo,
      unlockedAchievements,
    },
  };
}

export function feedCompanion(
  prevState: CompanionState,
  foodId: FoodId,
  nowMs = Date.now()
): { state: CompanionState; feedback: ActionFeedback } {
  if (prevState.stage === 'egg') {
    return {
      state: prevState,
      feedback: { ok: false, message: 'Hatch the egg first before feeding!' },
    };
  }
  if (prevState.isSleeping) {
    return {
      state: prevState,
      feedback: { ok: false, message: `${prevState.name} is asleep. Wake it up first.` },
    };
  }

  const food = FOODS.find((f) => f.id === foodId);
  if (!food) {
    return { state: prevState, feedback: { ok: false, message: 'Unknown food item.' } };
  }
  if (prevState.coins < food.cost) {
    return {
      state: prevState,
      feedback: { ok: false, message: `Need ${food.cost} Nova Coins for ${food.name}.` },
    };
  }

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;
  state.coins -= food.cost;
  state.totalFeeds += 1;
  state.vitals.hunger = clamp(state.vitals.hunger + food.hunger);
  state.vitals.happiness = clamp(state.vitals.happiness + food.happiness);
  state.vitals.energy = clamp(state.vitals.energy + food.energy);
  state.vitals.health = clamp(state.vitals.health + 3);
  state.xp += food.xp;
  state.careStyle.treatScore += food.cost > 0 ? 10 : 4;

  pushJournal(state, `Fed ${state.name} a ${food.name}.`, 'care', nowMs);

  const evolvedTo = checkEvolution(state, nowMs);
  const unlockedAchievements = checkAchievements(state, nowMs);

  return {
    state,
    feedback: {
      ok: true,
      message: evolvedTo
        ? `${state.name} evolved into ${SPECIES_CATALOG[evolvedTo].name}!`
        : `Yum! ${state.name} enjoyed the ${food.name}.`,
      animation: evolvedTo ? 'evolve' : 'eat',
      evolvedTo,
      unlockedAchievements,
    },
  };
}

export function cleanCompanion(
  prevState: CompanionState,
  nowMs = Date.now()
): { state: CompanionState; feedback: ActionFeedback } {
  if (prevState.stage === 'egg') {
    return {
      state: prevState,
      feedback: { ok: false, message: 'The Solar Egg is already sparkling clean.' },
    };
  }
  if (prevState.isSleeping) {
    return {
      state: prevState,
      feedback: { ok: false, message: `Let ${prevState.name} finish napping before bath time.` },
    };
  }

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;
  const clearedMesses = state.messes.length;
  state.messes = [];
  state.totalCleans += 1;
  state.vitals.hygiene = clamp(state.vitals.hygiene + 38);
  state.vitals.happiness = clamp(state.vitals.happiness + 8);
  state.vitals.health = clamp(state.vitals.health + 5);
  state.xp += 8 + clearedMesses * 4;
  state.coins += 4 + clearedMesses * 3;
  state.careStyle.cleanScore += 12;

  pushJournal(
    state,
    clearedMesses > 0
      ? `Tidied ${clearedMesses} mess(es) and gave ${state.name} a bubbly bath!`
      : `Gave ${state.name} a refreshing bubble bath!`,
    'care',
    nowMs
  );

  const evolvedTo = checkEvolution(state, nowMs);
  const unlockedAchievements = checkAchievements(state, nowMs);

  return {
    state,
    feedback: {
      ok: true,
      message: evolvedTo
        ? `${state.name} evolved into ${SPECIES_CATALOG[evolvedTo].name}!`
        : `Sparkling clean! +${4 + clearedMesses * 3} Coins`,
      animation: evolvedTo ? 'evolve' : 'clean',
      evolvedTo,
      unlockedAchievements,
    },
  };
}

export function toggleSleep(
  prevState: CompanionState,
  nowMs = Date.now()
): { state: CompanionState; feedback: ActionFeedback } {
  if (prevState.stage === 'egg') {
    return {
      state: prevState,
      feedback: { ok: false, message: 'Tap the egg to hatch it first!' },
    };
  }

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;
  state.isSleeping = !state.isSleeping;

  if (state.isSleeping) {
    state.careStyle.restScore += 6;
    pushJournal(state, `Tucked ${state.name} in for a cozy nap.`, 'care', nowMs);
    return {
      state,
      feedback: {
        ok: true,
        message: `${state.name} curled up to sleep.`,
        animation: 'sleep',
      },
    };
  }

  pushJournal(state, `Woke ${state.name} up gently.`, 'care', nowMs);
  return {
    state,
    feedback: {
      ok: true,
      message: `Good morning, ${state.name}!`,
      animation: 'wake',
    },
  };
}

export function healCompanion(
  prevState: CompanionState,
  nowMs = Date.now()
): { state: CompanionState; feedback: ActionFeedback } {
  if (prevState.stage === 'egg') {
    return {
      state: prevState,
      feedback: { ok: false, message: 'The Solar Egg is healthy and warm.' },
    };
  }

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;

  if (!state.isSick && state.vitals.health >= 92) {
    return {
      state: prevState,
      feedback: { ok: false, message: `${state.name} is already feeling great!` },
    };
  }

  state.isSick = false;
  state.vitals.health = clamp(state.vitals.health + 45);
  state.vitals.happiness = clamp(state.vitals.happiness + 10);
  state.xp += 10;
  state.careStyle.cleanScore += 5;
  pushJournal(state, `Gave ${state.name} a soothing Nova Tonic!`, 'care', nowMs);

  const evolvedTo = checkEvolution(state, nowMs);
  const unlockedAchievements = checkAchievements(state, nowMs);

  return {
    state,
    feedback: {
      ok: true,
      message: `${state.name} feels much better!`,
      animation: evolvedTo ? 'evolve' : 'heal',
      evolvedTo,
      unlockedAchievements,
    },
  };
}

export function recordFocusCompletion(
  prevState: CompanionState,
  minutes: number,
  nowMs = Date.now()
): { state: CompanionState; coinsEarned: number; xpEarned: number; feedback: ActionFeedback } {
  const safeMinutes = Math.max(1, Math.round(minutes));
  const { coins: coinsEarned, xp: xpEarned } = calculateFocusRewards(safeMinutes);

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;
  state.coins += coinsEarned;
  state.xp += xpEarned;
  state.vitals.happiness = clamp(state.vitals.happiness + 16);
  state.vitals.health = clamp(state.vitals.health + 6);
  state.careStyle.restScore += 12;
  state.focus.totalSessions += 1;
  state.focus.totalMinutes += safeMinutes;

  pushJournal(
    state,
    `Completed ${safeMinutes}m Cozy Focus with ${state.name} (+${coinsEarned} Coins, +${xpEarned} XP)!`,
    'focus',
    nowMs
  );

  const evolvedTo = checkEvolution(state, nowMs);
  const unlockedAchievements = checkAchievements(state, nowMs);

  return {
    state,
    coinsEarned,
    xpEarned,
    feedback: {
      ok: true,
      message: evolvedTo
        ? `${state.name} evolved into ${SPECIES_CATALOG[evolvedTo].name}!`
        : `Focus complete! +${coinsEarned} Coins & +${xpEarned} XP`,
      animation: evolvedTo ? 'evolve' : 'heal',
      evolvedTo,
      unlockedAchievements,
    },
  };
}

export function recordMiniGameResult(
  prevState: CompanionState,
  game: 'starCatch' | 'memoryPulse',
  score: number,
  nowMs = Date.now()
): { state: CompanionState; coinsEarned: number; xpEarned: number; feedback: ActionFeedback } {
  const safeScore = Math.max(0, Math.floor(score));
  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;

  const coinsEarned =
    game === 'starCatch' ? Math.max(4, Math.min(45, safeScore * 2)) : Math.max(5, safeScore * 6);
  const xpEarned = Math.max(8, Math.min(32, 8 + safeScore * 2));

  state.coins += coinsEarned;
  state.xp += xpEarned;
  state.vitals.happiness = clamp(state.vitals.happiness + Math.min(34, 12 + safeScore * 2));
  state.vitals.energy = clamp(state.vitals.energy - 10, 5, 100);
  state.vitals.hunger = clamp(state.vitals.hunger - 5, 5, 100);
  state.careStyle.playScore += 14 + Math.min(16, safeScore);
  state.records.totalGamesPlayed += 1;

  if (game === 'starCatch') {
    state.records.starCatchBest = Math.max(state.records.starCatchBest, safeScore);
    pushJournal(
      state,
      `Played Star Catch (Score ${safeScore}) and earned +${coinsEarned} Coins!`,
      'game',
      nowMs
    );
  } else {
    state.records.memoryPulseBest = Math.max(state.records.memoryPulseBest, safeScore);
    pushJournal(
      state,
      `Played Memory Pulse (Round ${safeScore}) and earned +${coinsEarned} Coins!`,
      'game',
      nowMs
    );
  }

  const evolvedTo = checkEvolution(state, nowMs);
  const unlockedAchievements = checkAchievements(state, nowMs);

  return {
    state,
    coinsEarned,
    xpEarned,
    feedback: {
      ok: true,
      message: evolvedTo
        ? `${state.name} evolved into ${SPECIES_CATALOG[evolvedTo].name}!`
        : `+${coinsEarned} Coins & +${xpEarned} XP!`,
      animation: evolvedTo ? 'evolve' : 'pet',
      evolvedTo,
      unlockedAchievements,
    },
  };
}

export function selectOrBuyRoom(
  prevState: CompanionState,
  roomId: RoomThemeId,
  nowMs = Date.now()
): { state: CompanionState; feedback: ActionFeedback } {
  const item = ROOM_THEMES.find((r) => r.id === roomId);
  if (!item) return { state: prevState, feedback: { ok: false, message: 'Room not found.' } };

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;

  if (state.unlockedRooms.includes(roomId)) {
    state.activeRoom = roomId;
    return {
      state,
      feedback: { ok: true, message: `Switched sanctuary to ${item.name}.` },
    };
  }

  if (state.coins < item.cost) {
    return {
      state: prevState,
      feedback: { ok: false, message: `Need ${item.cost} Nova Coins to unlock ${item.name}.` },
    };
  }

  state.coins -= item.cost;
  state.unlockedRooms = [...state.unlockedRooms, roomId];
  state.activeRoom = roomId;
  pushJournal(state, `Unlocked the ${item.name} sanctuary!`, 'milestone', nowMs);
  const unlockedAchievements = checkAchievements(state, nowMs);

  return {
    state,
    feedback: {
      ok: true,
      message: `Unlocked & applied ${item.name}!`,
      unlockedAchievements,
    },
  };
}

export function selectOrBuyAccessory(
  prevState: CompanionState,
  accessoryId: AccessoryId,
  nowMs = Date.now()
): { state: CompanionState; feedback: ActionFeedback } {
  const item = ACCESSORIES.find((a) => a.id === accessoryId);
  if (!item) {
    return { state: prevState, feedback: { ok: false, message: 'Accessory not found.' } };
  }

  const state: CompanionState = structuredClone(prevState);
  state.lastUpdatedAt = nowMs;

  if (state.unlockedAccessories.includes(accessoryId)) {
    state.activeAccessory = accessoryId;
    return {
      state,
      feedback: {
        ok: true,
        message:
          accessoryId === 'none'
            ? 'Removed accessory.'
            : `${state.name} is now wearing ${item.name}!`,
      },
    };
  }

  if (state.coins < item.cost) {
    return {
      state: prevState,
      feedback: { ok: false, message: `Need ${item.cost} Nova Coins for ${item.name}.` },
    };
  }

  state.coins -= item.cost;
  state.unlockedAccessories = [...state.unlockedAccessories, accessoryId];
  state.activeAccessory = accessoryId;
  pushJournal(state, `Unlocked ${item.name} in the Studio!`, 'milestone', nowMs);
  const unlockedAchievements = checkAchievements(state, nowMs);

  return {
    state,
    feedback: {
      ok: true,
      message: `Unlocked & equipped ${item.name}!`,
      unlockedAchievements,
    },
  };
}
