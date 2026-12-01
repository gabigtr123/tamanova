export type LifeStage = 'egg' | 'baby' | 'teen' | 'adult';

export type SpeciesId =
  'egg' | 'sproutling' | 'spark' | 'cloud' | 'solis' | 'volt' | 'mochi' | 'moss';

export type MoodState =
  'ecstatic' | 'happy' | 'content' | 'hungry' | 'sleepy' | 'dirty' | 'sick' | 'sleeping';

export type RoomThemeId = 'studio' | 'sakura' | 'observatory' | 'terrarium';

export type AccessoryId = 'none' | 'crown' | 'headphones' | 'scarf' | 'halo' | 'shades';

export type ShellThemeId = 'ceramic' | 'matcha' | 'slate' | 'clay';

export type WeatherMode = 'auto' | 'clear' | 'breeze' | 'rain' | 'starfall';

export type FoodId = 'berry' | 'ramen' | 'cake' | 'matcha';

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
  category: 'milestone' | 'care' | 'game' | 'away';
}

export interface GameRecords {
  starCatchBest: number;
  memoryPulseBest: number;
  totalGamesPlayed: number;
}

export interface AppSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  shellTheme: ShellThemeId;
  weatherMode: WeatherMode;
}

export interface CompanionState {
  schemaVersion: number;
  name: string;
  stage: LifeStage;
  species: SpeciesId;
  bornAt: number;
  hatchedAt: number | null;
  lastUpdatedAt: number;
  eggWarmth: number; // 0..100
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
  achievements: string[];
  records: GameRecords;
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
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}
