import { describe, expect, it } from 'vitest';
import { decodeNovaPass, encodeNovaPass, NEIGHBOR_FRIENDS } from '../src/engine/playdate';

describe('Serverless Nova Pass Playdates', () => {
  it('encodes and decodes Nova Passes cleanly including unicode companion names', () => {
    const code = encodeNovaPass({
      name: 'Mochi ★',
      species: 'solis',
      activeAccessory: 'crown',
    });
    expect(code.startsWith('NOVA:')).toBe(true);

    const decoded = decodeNovaPass(code);
    expect(decoded).not.toBeNull();
    expect(decoded?.name).toBe('Mochi ★');
    expect(decoded?.species).toBe('solis');
    expect(decoded?.accessory).toBe('crown');
  });

  it('rejects malformed, empty, or invalid species Nova Passes', () => {
    expect(decodeNovaPass('')).toBeNull();
    expect(decodeNovaPass('INVALID:abc')).toBeNull();
    expect(decodeNovaPass('NOVA:!!!not-base64!!!')).toBeNull();

    const badSpecies = `NOVA:${btoa(JSON.stringify({ n: 'Test', s: 'dragon', a: 'none' }))}`;
    expect(decodeNovaPass(badSpecies)).toBeNull();

    // Unknown accessory falls back gracefully to 'none'
    const unknownAcc = `NOVA:${btoa(JSON.stringify({ n: 'Pip', s: 'moss', a: 'jetpack' }))}`;
    const parsed = decodeNovaPass(unknownAcc);
    expect(parsed?.species).toBe('moss');
    expect(parsed?.accessory).toBe('none');
  });

  it('provides 3 ready-to-invite built-in sanctuary neighbors', () => {
    expect(NEIGHBOR_FRIENDS).toHaveLength(3);
    expect(NEIGHBOR_FRIENDS.map((n) => n.name)).toEqual(['Yuki', 'Hana', 'Boba']);
  });
});
