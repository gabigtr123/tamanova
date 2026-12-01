import type {
  ActiveExpedition,
  DestinationId,
  IngredientId,
  PendingStoryEvent,
  StoryChoice,
} from './types';

export interface DestinationDef {
  id: DestinationId;
  name: string;
  emoji: string;
  tagline: string;
  primaryIngredient: IngredientId;
  souvenirIds: [string, string, string];
}

export interface SouvenirDef {
  id: string;
  name: string;
  emoji: string;
  destinationId: DestinationId;
  description: string;
}

export const EXPEDITION_DURATIONS_SEC = [
  { sec: 30, label: 'Quick Stroll (30s)', coins: 12 },
  { sec: 180, label: 'Scenic Trail (3m)', coins: 22 },
  { sec: 600, label: 'Deep Voyage (10m)', coins: 40 },
] as const;

export const DESTINATIONS: readonly DestinationDef[] = [
  {
    id: 'cedar_woods',
    name: 'Cedar Woods',
    emoji: '🌲',
    tagline: 'Mossy paths, sun-dappled ferns, and wild truffles.',
    primaryIngredient: 'truffle',
    souvenirIds: ['amber_pinecone', 'moss_marble', 'wooden_whistle'],
  },
  {
    id: 'sakura_market',
    name: 'Sakura Market',
    emoji: '🌸',
    tagline: 'Lantern-lit stalls brimming with sweet berries and tea.',
    primaryIngredient: 'matchaleaf',
    souvenirIds: ['glass_windchime', 'origami_fox', 'ceramic_cup'],
  },
  {
    id: 'cloud_peak',
    name: 'Cloud Peak',
    emoji: '☁️',
    tagline: 'Breezy highland ridge where honeydew mist drifts.',
    primaryIngredient: 'honeydew',
    souvenirIds: ['cloud_feather', 'sky_compass', 'alpine_bell'],
  },
  {
    id: 'starlight_pier',
    name: 'Starlight Pier',
    emoji: '✨',
    tagline: 'Quiet lakeside dock glowing with fallen starberries.',
    primaryIngredient: 'starberry',
    souvenirIds: ['sea_glass_star', 'moon_pebble', 'brass_lantern_charm'],
  },
] as const;

export const SOUVENIRS: readonly SouvenirDef[] = [
  {
    id: 'amber_pinecone',
    name: 'Amber Pinecone',
    emoji: '🪵',
    destinationId: 'cedar_woods',
    description: 'Warm resinous pinecone smelling faintly of cedar.',
  },
  {
    id: 'moss_marble',
    name: 'Moss Marble',
    emoji: '🟢',
    destinationId: 'cedar_woods',
    description: 'Tiny glass orb enclosing a miniature fern frond.',
  },
  {
    id: 'wooden_whistle',
    name: 'Birdsong Whistle',
    emoji: '🪈',
    destinationId: 'cedar_woods',
    description: 'Hand-carved oak flute that chirps softly.',
  },
  {
    id: 'glass_windchime',
    name: 'Furin Windchime',
    emoji: '🎐',
    destinationId: 'sakura_market',
    description: 'Hand-blown glass bell painted with sakura petals.',
  },
  {
    id: 'origami_fox',
    name: 'Origami Fox',
    emoji: '🦊',
    destinationId: 'sakura_market',
    description: 'Folded gold-flecked washi paper charm.',
  },
  {
    id: 'ceramic_cup',
    name: 'Matcha Yunomi',
    emoji: '🍵',
    destinationId: 'sakura_market',
    description: 'Speckled stoneware teacup from a quiet tea stall.',
  },
  {
    id: 'cloud_feather',
    name: 'Cloud Feather',
    emoji: '🪶',
    destinationId: 'cloud_peak',
    description: 'Weightless ivory plume that floats slowly when dropped.',
  },
  {
    id: 'sky_compass',
    name: 'Pocket Compass',
    emoji: '🧭',
    destinationId: 'cloud_peak',
    description: 'Always points toward the coziest sunlit spot.',
  },
  {
    id: 'alpine_bell',
    name: 'Ridge Bell',
    emoji: '🔔',
    destinationId: 'cloud_peak',
    description: 'Clear silver chime heard across misty valleys.',
  },
  {
    id: 'sea_glass_star',
    name: 'Star Sea-Glass',
    emoji: '🌟',
    destinationId: 'starlight_pier',
    description: 'Frosted turquoise glass tumbled smooth by gentle waves.',
  },
  {
    id: 'moon_pebble',
    name: 'Moon Pebble',
    emoji: '🌙',
    destinationId: 'starlight_pier',
    description: 'Silky dark stone with a natural silver crescent vein.',
  },
  {
    id: 'brass_lantern_charm',
    name: 'Pier Charm',
    emoji: '🏮',
    destinationId: 'starlight_pier',
    description: 'Miniature warm brass lantern token from the dock.',
  },
] as const;

interface StoryTemplate {
  destinationId: DestinationId;
  prompt: string;
  choices: [StoryChoice, StoryChoice];
}

const STORY_TEMPLATES: readonly StoryTemplate[] = [
  {
    destinationId: 'cedar_woods',
    prompt: 'spotted a curious baby hedgehog carrying a mossy acorn along the cedar trail.',
    choices: [
      {
        label: 'Share a tiny snack',
        reply: 'The hedgehog wiggled happily and gifted a forest keepsake!',
        styleBoost: 'treatScore',
        bonusCoins: 6,
      },
      {
        label: 'Play peek-a-boo behind a fern',
        reply: 'They raced around the ferns giggling for minutes!',
        styleBoost: 'playScore',
        bonusCoins: 6,
      },
    ],
  },
  {
    destinationId: 'cedar_woods',
    prompt: 'found a sunlit clearing humming with gentle cicadas and warm pine scent.',
    choices: [
      {
        label: 'Take a peaceful breath together',
        reply: 'Feeling deeply refreshed and centered from the woodland calm.',
        styleBoost: 'restScore',
        bonusCoins: 6,
      },
      {
        label: 'Tidy fallen twigs into a neat nest',
        reply: 'Made the cleanest woodland nook in the whole forest!',
        styleBoost: 'cleanScore',
        bonusCoins: 6,
      },
    ],
  },
  {
    destinationId: 'sakura_market',
    prompt: 'wandered past a friendly baker flipping warm honey taiyaki under pink lanterns.',
    choices: [
      {
        label: 'Sample the warm matcha glaze',
        reply: 'Eyes sparkled with joy at the sweet roasted tea flavor!',
        styleBoost: 'treatScore',
        bonusCoins: 8,
      },
      {
        label: 'Help sweep sakura petals off the stall',
        reply: 'The baker beamed and tucked a souvenir into the travel pouch!',
        styleBoost: 'cleanScore',
        bonusCoins: 8,
      },
    ],
  },
  {
    destinationId: 'sakura_market',
    prompt: 'heard a street musician tapping out a cheerful pentatonic melody on woodblocks.',
    choices: [
      {
        label: 'Dance along to the beat',
        reply: 'A tiny crowd clapped along to the bouncy little dance!',
        styleBoost: 'playScore',
        bonusCoins: 7,
      },
      {
        label: 'Sit quietly and listen with closed eyes',
        reply: 'Soaked in the warm twilight music under drifting blossoms.',
        styleBoost: 'restScore',
        bonusCoins: 7,
      },
    ],
  },
  {
    destinationId: 'cloud_peak',
    prompt: 'climbed above a sea of cotton-soft clouds glowing apricot in the sun.',
    choices: [
      {
        label: 'Chase floating cloud wisps',
        reply: 'Leapt joyfully through the cool mountain breeze!',
        styleBoost: 'playScore',
        bonusCoins: 7,
      },
      {
        label: 'Brew a thermos of highland tea',
        reply: 'Sipped warm honeydew tea watching the horizon shimmer.',
        styleBoost: 'restScore',
        bonusCoins: 7,
      },
    ],
  },
  {
    destinationId: 'starlight_pier',
    prompt: 'noticed glowing reflections of constellations rippling across the calm lake.',
    choices: [
      {
        label: 'Make a wish on a shooting star',
        reply: 'A soft golden shimmer drifted right into the pocket pouch!',
        styleBoost: 'restScore',
        bonusCoins: 9,
      },
      {
        label: 'Skip smooth pebbles across the water',
        reply: 'Four clean skips across the starry mirror lake!',
        styleBoost: 'playScore',
        bonusCoins: 9,
      },
    ],
  },
];

export function createExpedition(
  destinationId: DestinationId,
  durationSec: number,
  nowMs = Date.now()
): ActiveExpedition {
  const safeSec = Math.max(15, Math.round(durationSec));
  return {
    destinationId,
    startedAt: nowMs,
    endsAt: nowMs + safeSec * 1000,
    durationSec: safeSec,
  };
}

export function getExpeditionRemainingSec(
  expedition: ActiveExpedition,
  nowMs = Date.now()
): number {
  return Math.max(0, Math.ceil((expedition.endsAt - nowMs) / 1000));
}

export function resolveExpeditionDiscovery(
  expedition: ActiveExpedition,
  discoveredSouvenirs: readonly string[],
  nowMs = Date.now(),
  rng: () => number = Math.random
): PendingStoryEvent {
  const dest = DESTINATIONS.find((d) => d.id === expedition.destinationId) ?? DESTINATIONS[0]!;
  const matchingStories = STORY_TEMPLATES.filter((s) => s.destinationId === dest.id);
  const chosenStory =
    matchingStories[Math.floor(rng() * matchingStories.length)] ?? STORY_TEMPLATES[0]!;

  // Prefer undiscovered souvenirs from this destination so collectors feel steady progress
  const undiscovered = dest.souvenirIds.filter((id) => !discoveredSouvenirs.includes(id));
  const pool = undiscovered.length > 0 ? undiscovered : dest.souvenirIds;
  const souvenirId = pool[Math.floor(rng() * pool.length)] ?? dest.souvenirIds[0];

  const tier =
    EXPEDITION_DURATIONS_SEC.find((t) => t.sec === expedition.durationSec) ??
    EXPEDITION_DURATIONS_SEC[0];

  return {
    id: `story-${nowMs}-${Math.floor(rng() * 10000)}`,
    destinationId: dest.id,
    prompt: chosenStory.prompt,
    souvenirId,
    ingredientId: dest.primaryIngredient,
    baseCoins: tier.coins,
    choices: chosenStory.choices,
  };
}
