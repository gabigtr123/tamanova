import type { AccessoryId, CompanionState, PlaydateVisitor, SpeciesId } from './types';

const VALID_SPECIES: readonly SpeciesId[] = [
  'egg',
  'sproutling',
  'spark',
  'cloud',
  'solis',
  'volt',
  'mochi',
  'moss',
];

const VALID_ACCESSORIES: readonly AccessoryId[] = [
  'none',
  'crown',
  'headphones',
  'scarf',
  'halo',
  'shades',
];

export const NEIGHBOR_FRIENDS: readonly PlaydateVisitor[] = [
  {
    name: 'Yuki',
    species: 'volt',
    accessory: 'scarf',
    tagline: 'Playful neighbor who brings starry energy.',
  },
  {
    name: 'Hana',
    species: 'moss',
    accessory: 'halo',
    tagline: 'Gentle botanical friend from the glasshouse.',
  },
  {
    name: 'Boba',
    species: 'mochi',
    accessory: 'shades',
    tagline: 'Cozy snack connoisseur who loves studio beats.',
  },
] as const;

export function encodeNovaPass(
  state: Pick<CompanionState, 'name' | 'species' | 'activeAccessory'>
): string {
  const payload = JSON.stringify({
    n: state.name.slice(0, 14),
    s: state.species,
    a: state.activeAccessory,
  });
  const bytes = new TextEncoder().encode(payload);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `NOVA:${b64}`;
}

export function decodeNovaPass(rawCode: string): PlaydateVisitor | null {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith('NOVA:')) return null;

  try {
    const b64 = trimmed.slice(5).replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as {
      n?: unknown;
      s?: unknown;
      a?: unknown;
    };

    if (typeof parsed.n !== 'string' || !parsed.n.trim()) return null;
    if (typeof parsed.s !== 'string' || !VALID_SPECIES.includes(parsed.s as SpeciesId)) {
      return null;
    }
    const accessory: AccessoryId =
      typeof parsed.a === 'string' && VALID_ACCESSORIES.includes(parsed.a as AccessoryId)
        ? (parsed.a as AccessoryId)
        : 'none';

    return {
      name: parsed.n.trim().slice(0, 14),
      species: parsed.s as SpeciesId,
      accessory,
      tagline: 'Visiting friend via Nova Pass!',
    };
  } catch {
    return null;
  }
}
