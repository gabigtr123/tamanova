import { describe, expect, it } from 'vitest';
import {
  createExpedition,
  DESTINATIONS,
  getExpeditionRemainingSec,
  resolveExpeditionDiscovery,
  SOUVENIRS,
} from '../src/engine/expeditions';

describe('Nova Expeditions Engine', () => {
  it('creates timed expeditions and calculates remaining seconds accurately', () => {
    const t0 = 1_000_000;
    const exp = createExpedition('cedar_woods', 180, t0);
    expect(exp.destinationId).toBe('cedar_woods');
    expect(exp.endsAt).toBe(t0 + 180_000);
    expect(getExpeditionRemainingSec(exp, t0 + 45_000)).toBe(135);
    expect(getExpeditionRemainingSec(exp, t0 + 250_000)).toBe(0);

    // Enforces minimum duration floor
    const clamped = createExpedition('cloud_peak', 5, t0);
    expect(clamped.durationSec).toBe(15);
  });

  it('prefers undiscovered souvenirs and matches destination ingredient and coin tier', () => {
    const cedar = DESTINATIONS.find((d) => d.id === 'cedar_woods')!;
    const exp = createExpedition('cedar_woods', 600, 10_000);
    // Already discovered 2 of 3 Cedar Woods souvenirs
    const alreadyFound = [cedar.souvenirIds[0], cedar.souvenirIds[1]];
    const story = resolveExpeditionDiscovery(exp, alreadyFound, 620_000, () => 0.1);

    expect(story.destinationId).toBe('cedar_woods');
    expect(story.souvenirId).toBe(cedar.souvenirIds[2]);
    expect(story.ingredientId).toBe('truffle');
    expect(story.baseCoins).toBe(40);
    expect(story.choices).toHaveLength(2);
    expect(SOUVENIRS.some((s) => s.id === story.souvenirId)).toBe(true);
  });

  it('still awards a valid destination souvenir even when all 3 are already collected', () => {
    const sakura = DESTINATIONS.find((d) => d.id === 'sakura_market')!;
    const exp = createExpedition('sakura_market', 30, 5_000);
    const story = resolveExpeditionDiscovery(exp, [...sakura.souvenirIds], 40_000, () => 0.5);
    expect(sakura.souvenirIds).toContain(story.souvenirId);
    expect(story.ingredientId).toBe('matchaleaf');
    expect(story.baseCoins).toBe(12);
  });
});
