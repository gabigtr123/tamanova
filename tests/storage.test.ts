import { beforeEach, describe, expect, it } from 'vitest';
import { createInitialState } from '../src/engine/simulation';
import {
  exportSaveJson,
  importSaveJson,
  loadState,
  saveState,
  STORAGE_KEY,
  validateSaveData,
} from '../src/engine/storage';

describe('TamaNova Storage Persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves and reloads companion state cleanly', () => {
    const initial = createInitialState('Solis', 5000);
    initial.coins = 120;
    expect(saveState(initial)).toBe(true);

    const loaded = loadState(6000);
    expect(loaded.name).toBe('Solis');
    expect(loaded.coins).toBe(120);
  });

  it('recovers safely from corrupted localStorage JSON', () => {
    window.localStorage.setItem(STORAGE_KEY, '{not-valid-json');
    const loaded = loadState(7000);
    expect(loaded.name).toBe('Nova');
    expect(loaded.stage).toBe('egg');
  });

  it('exports and imports JSON backups and rejects invalid payloads', () => {
    const original = createInitialState('Moss', 9000);
    original.stage = 'teen';
    original.species = 'cloud';
    const json = exportSaveJson(original);

    const restored = importSaveJson(json);
    expect(restored).not.toBeNull();
    expect(restored?.name).toBe('Moss');
    expect(restored?.species).toBe('cloud');

    expect(importSaveJson('{"invalid":true}')).toBeNull();
    expect(validateSaveData(null)).toBeNull();
  });

  it('migrates legacy v2 saves seamlessly into schemaVersion 3 with Codex & Daily Goals', () => {
    const legacyV2 = {
      schemaVersion: 2,
      name: 'LegacyMochi',
      stage: 'adult',
      species: 'mochi',
      coins: 140,
      vitals: { hunger: 75, happiness: 80, energy: 85, hygiene: 90, health: 95 },
    };
    const migrated = validateSaveData(legacyV2);
    expect(migrated).not.toBeNull();
    expect(migrated?.schemaVersion).toBe(3);
    expect(migrated?.name).toBe('LegacyMochi');
    expect(migrated?.codex.discoveredSpecies).toContain('mochi');
    expect(migrated?.dailyGoals.length).toBeGreaterThanOrEqual(3);
    expect(migrated?.ingredients.starberry).toBe(1);
  });
});
