export type LifeStage = 'egg' | 'baby' | 'teen' | 'adult';

export type SpeciesId =
  'egg' | 'sproutling' | 'spark' | 'cloud' | 'solis' | 'volt' | 'mochi' | 'moss';

export type MoodState =
  'ecstatic' | 'happy' | 'content' | 'hungry' | 'sleepy' | 'dirty' | 'sick' | 'sleeping';

export type RoomThemeId = 'studio' | 'oled' | 'sakura' | 'observatory' | 'terrarium';

export type AccessoryId = 'none' | 'crown' | 'headphones' | 'scarf' | 'halo' | 'shades';

export type PropId = 'turntable' | 'teaset' | 'cushion' | 'lantern';

export type IngredientId = 'starberry' | 'matchaleaf' | 'honeydew' | 'truffle';

export type RecipeId = 'parfait' | 'golden_ramen' | 'star_mochi' | 'blossom_tea';

export type DestinationId = 'cedar_woods' | 'sakura_market' | 'cloud_peak' | 'starlight_pier';

export type UserMoodId = 'radiant' | 'calm' | 'tired' | 'stressed';

export type ShellThemeId = 'ceramic' | 'matcha' | 'slate' | 'clay';

export type WeatherMode = 'auto' | 'clear' | 'breeze' | 'rain' | 'starfall';

export type AmbientSoundId = 'off' | 'rain' | 'hearth' | 'crickets';

export type WeatherCondition = 'clear' | 'cloudy' | 'rain' | 'snow' | 'storm';

export type PersonalityTrait = 'Playful' | 'Zen' | 'Foodie' | 'Night Owl' | 'Spotless' | 'Focused';

export type FoodId = 'berry' | 'ramen' | 'cake' | 'matcha';

export interface LiveWeatherInfo {
  condition: WeatherCondition;
  tempC: number;
  label: string;
  updatedAt: number;
}

export interface CompanionVitals {
  hunger: number; // 0..100
  happiness: number; // 0..100
  energy: number; // 0..100
  hygiene: number; // 0..100
  health: number; // 0..100
}

export interface CareStyleCounters {
  playScore: number;
  restScore: number;
  cleanScore: number;
  treatScore: number;
}

export interface FloorMess {
  id: string;
  xRatio: number; // 0.15..0.85
  createdAt: number;
}

export interface JournalEntry {
  id: string;
  timestamp: number;
  message: string;
  category: 'milestone' | 'care' | 'game' | 'away' | 'focus' | 'expedition' | 'social';
}

export interface GameRecords {
  starCatchBest: number;
  memoryPulseBest: number;
  totalGamesPlayed: number;
}

export interface FocusRecords {
  totalSessions: number;
  totalMinutes: number;
}

export interface DailyStreak {
  current: number;
  best: number;
  lastClaimDate: string | null;
}

export interface ActiveExpedition {
  destinationId: DestinationId;
  startedAt: number;
  endsAt: number;
  durationSec: number;
}

export interface StoryChoice {
  label: string;
  reply: string;
  styleBoost: keyof CareStyleCounters;
  bonusCoins: number;
}

export interface PendingStoryEvent {
  id: string;
  destinationId: DestinationId;
  prompt: string;
  souvenirId: string;
  ingredientId: IngredientId;
  baseCoins: number;
  choices: [StoryChoice, StoryChoice];
}

export interface DailyGoalItem {
  id: string;
  text: string;
  completed: boolean;
  custom?: boolean;
}

export interface MoodCheckInEntry {
  date: string; // YYYY-MM-DD
  mood: UserMoodId;
}

export interface PastCompanionRecord {
  name: string;
  species: SpeciesId;
  level: number;
  bornAt: number;
  retiredAt: number;
  trait: PersonalityTrait;
}

export interface CodexState {
  discoveredSpecies: SpeciesId[];
  discoveredSouvenirs: string[];
  redeemedCodes: string[];
  pastCompanions: PastCompanionRecord[];
  totalExpeditions: number;
  totalCrafts: number;
  totalPlaydates: number;
}

export interface PlaydateVisitor {
  name: string;
  species: SpeciesId;
  accessory: AccessoryId;
  tagline: string;
}

export interface AppSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  shellTheme: ShellThemeId;
  weatherMode: WeatherMode;
  liveWeatherEnabled: boolean;
  ambientSound: AmbientSoundId;
}

export interface CompanionState {
  schemaVersion: number;
  name: string;
  stage: LifeStage;
  species: SpeciesId;
  bornAt: number;
  hatchedAt: number | null;
  lastUpdatedAt: number;
  eggWarmth: number;
  xp: number;
  level: number;
  coins: number;
  vitals: CompanionVitals;
  isSleeping: boolean;
  isSick: boolean;
  messes: FloorMess[];
  careStyle: CareStyleCounters;
  totalPets: number;
  totalFeeds: number;
  totalCleans: number;
  activeRoom: RoomThemeId;
  unlockedRooms: RoomThemeId[];
  activeAccessory: AccessoryId;
  unlockedAccessories: AccessoryId[];
  activeProps: PropId[];
  unlockedProps: PropId[];
  ingredients: Record<IngredientId, number>;
  expedition: ActiveExpedition | null;
  pendingStory: PendingStoryEvent | null;
  dailyGoals: DailyGoalItem[];
  dailyGoalsDate: string;
  moodHistory: MoodCheckInEntry[];
  codex: CodexState;
  achievements: string[];
  records: GameRecords;
  focus: FocusRecords;
  streak: DailyStreak;
  liveWeather: LiveWeatherInfo | null;
  journal: JournalEntry[];
  settings: AppSettings;
}

export interface ActionFeedback {
  ok: boolean;
  message: string;
  animation?: 'eat' | 'pet' | 'clean' | 'heal' | 'evolve' | 'hatch' | 'sleep' | 'wake';
  unlockedAchievements?: string[];
  evolvedTo?: SpeciesId;
}

export interface FoodItem {
  id: FoodId;
  name: string;
  emoji: string;
  cost: number;
  hunger: number;
  happiness: number;
  energy: number;
  xp: number;
  description: string;
  color: string;
}

export interface RoomThemeItem {
  id: RoomThemeId;
  name: string;
  cost: number;
  description: string;
  accent: string;
}

export interface AccessoryItem {
  id: AccessoryId;
  name: string;
  cost: number;
  description: string;
}

export interface PropItem {
  id: PropId;
  name: string;
  emoji: string;
  cost: number;
  description: string;
  xRatio: number;
}

export interface IngredientItem {
  id: IngredientId;
  name: string;
  emoji: string;
}

export interface RecipeItem {
  id: RecipeId;
  name: string;
  emoji: string;
  ingredients: [IngredientId, IngredientId];
  hunger: number;
  happiness: number;
  energy: number;
  health: number;
  xp: number;
  description: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
}

export interface SpeciesMeta {
  id: SpeciesId;
  name: string;
  stage: LifeStage;
  tagline: string;
  unlockHint: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  spritePath: string;
}
