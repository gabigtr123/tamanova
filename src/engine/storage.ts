import { createInitialState, sanitizeName, SCHEMA_VERSION } from './simulation';
import type { CompanionState } from './types';

export const STORAGE_KEY = 'tamanova.save.v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function validateSaveData(raw: unknown): CompanionState | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.name !== 'string') return null;
  if (typeof raw.stage !== 'string' || !['egg', 'baby', 'teen', 'adult'].includes(raw.stage)) {
    return null;
  }
  if (!isRecord(raw.vitals)) return null;
  const vitals = raw.vitals;
  if (
    typeof vitals.hunger !== 'number' ||
    typeof vitals.happiness !== 'number' ||
    typeof vitals.energy !== 'number' ||
    typeof vitals.hygiene !== 'number' ||
    typeof vitals.health !== 'number'
  ) {
    return null;
  }

  const base = createInitialState(sanitizeName(raw.name), Date.now());

  return {
    ...base,
    ...(raw as Partial<CompanionState>),
    schemaVersion: SCHEMA_VERSION,
    name: sanitizeName(raw.name),
    vitals: {
      hunger: Number.isFinite(vitals.hunger) ? vitals.hunger : base.vitals.hunger,
      happiness: Number.isFinite(vitals.happiness) ? vitals.happiness : base.vitals.happiness,
      energy: Number.isFinite(vitals.energy) ? vitals.energy : base.vitals.energy,
      hygiene: Number.isFinite(vitals.hygiene) ? vitals.hygiene : base.vitals.hygiene,
      health: Number.isFinite(vitals.health) ? vitals.health : base.vitals.health,
    },
    settings: {
      ...base.settings,
      ...(isRecord(raw.settings) ? (raw.settings as Partial<CompanionState['settings']>) : {}),
    },
    records: {
      ...base.records,
      ...(isRecord(raw.records) ? (raw.records as Partial<CompanionState['records']>) : {}),
    },
    focus: {
      ...base.focus,
      ...(isRecord(raw.focus) ? (raw.focus as Partial<CompanionState['focus']>) : {}),
    },
    streak: {
      ...base.streak,
      ...(isRecord(raw.streak) ? (raw.streak as Partial<CompanionState['streak']>) : {}),
    },
    liveWeather: isRecord(raw.liveWeather)
      ? (raw.liveWeather as unknown as CompanionState['liveWeather'])
      : null,
    careStyle: {
      ...base.careStyle,
      ...(isRecord(raw.careStyle) ? (raw.careStyle as Partial<CompanionState['careStyle']>) : {}),
    },
    messes: Array.isArray(raw.messes) ? (raw.messes as CompanionState['messes']) : [],
    journal: Array.isArray(raw.journal)
      ? (raw.journal as CompanionState['journal']).slice(0, 40)
      : base.journal,
    achievements: Array.isArray(raw.achievements) ? (raw.achievements as string[]) : [],
    unlockedRooms: Array.isArray(raw.unlockedRooms)
      ? (raw.unlockedRooms as CompanionState['unlockedRooms'])
      : base.unlockedRooms,
    unlockedAccessories: Array.isArray(raw.unlockedAccessories)
      ? (raw.unlockedAccessories as CompanionState['unlockedAccessories'])
      : base.unlockedAccessories,
  };
}

export function loadState(nowMs = Date.now()): CompanionState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState('Nova', nowMs);
    const parsed: unknown = JSON.parse(raw);
    return validateSaveData(parsed) ?? createInitialState('Nova', nowMs);
  } catch {
    return createInitialState('Nova', nowMs);
  }
}

export function saveState(state: CompanionState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function exportSaveJson(state: CompanionState): string {
  return JSON.stringify(state, null, 2);
}

export function importSaveJson(jsonText: string): CompanionState | null {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    return validateSaveData(parsed);
  } catch {
    return null;
  }
}
