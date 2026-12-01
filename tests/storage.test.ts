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
});
