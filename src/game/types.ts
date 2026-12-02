export type MapSize = 11 | 14 | 18 | 30 | 50 | 90;

export type MapType = 'continents' | 'archipelago' | 'drylands';

export type GameMode = 'domination' | 'glory' | 'endless';

export type AIDifficulty = 'easy' | 'normal' | 'hard';

export type TribeId =
  | 'solari'
  | 'nordmark'
  | 'aurelian'
  | 'kuroshima'
  | 'thalassa'
  | 'ferro';

export type TerrainType =
  | 'deep_water'
  | 'shallow_water'
  | 'field'
  | 'forest'
  | 'mountain';

export type ResourceType =
  | 'none'
  | 'fruit'
  | 'game'
  | 'fish'
  | 'whales'
  | 'crop'
  | 'ore';

export type LandmarkId =
  | 'landmark_network'
  | 'landmark_wisdom'
  | 'landmark_citadel'
  | 'landmark_valor'
  | 'landmark_eye';

export type ImprovementType =
  | 'none'
  | 'village'
  | 'city'
  | 'farm'
  | 'mine'
  | 'lumber_hut'
  | 'port'
  | 'windmill'
  | 'sawmill'
  | 'forge'
  | 'market'
  | 'ruins'
  | LandmarkId;

export type TechId =
  | 'organization'
  | 'farming'
  | 'shields'
  | 'hunting'
  | 'archery'
  | 'mathematics'
  | 'riding'
  | 'roads'
  | 'chivalry'
  | 'climbing'
  | 'trade'
  | 'philosophy'
  | 'fishing'
  | 'sailing'
  | 'navigation'
  | 'mining'
  | 'smithery'
  | 'engineering';

export type UnitType =
  | 'warrior'
  | 'rider'
  | 'archer'
  | 'defender'
  | 'swordsman'
  | 'catapult'
  | 'knight'
  | 'boat'
  | 'battleship'
  | 'giant';

export interface TribeDefinition {
  id: TribeId;
  name: string;
  tagline: string;
  passiveName: string;
  passiveDesc: string;
  startingTech: TechId;
  accentHex: string;
  accentDarkHex: string;
  primaryColor: number;
  secondaryColor: number;
  roofColor: number;
  fieldColor: number;
  forestColor: number;
  mountainColor: number;
  cityNames: string[];
}

export interface TechDefinition {
  id: TechId;
  name: string;
  branch: number; // 0..5
  tier: 1 | 2 | 3;
  prereq: TechId | null;
  summary: string;
  unlocks: string[];
}

export interface UnitDefinition {
  type: UnitType;
  name: string;
  cost: number;
  maxHp: number;
  atk: number;
  def: number;
  move: number;
  range: number;
  techRequired: TechId | null;
  trainable: boolean;
  dash: boolean;
  escape: boolean;
  fortify: boolean;
  persist: boolean;
  isNaval?: boolean;
  description: string;
}

export interface Tile {
  index: number;
  x: number;
  y: number;
  terrain: TerrainType;
  biome: TribeId;
  resource: ResourceType;
  improvement: ImprovementType;
  hasRoad: boolean;
  ownerCityId: string | null;
  elevation: number; // 0..1 subtle visual offset
}

export interface City {
  id: string;
  name: string;
  ownerId: string;
  tileIndex: number;
  x: number;
  y: number;
  level: number;
  population: number;
  populationTarget: number;
  hasWall: boolean;
  hasWorkshop: boolean;
  borderRadius: 1 | 2;
  isCapital: boolean;
  founderTribe: TribeId;
}

export interface Unit {
  id: string;
  type: UnitType;
  ownerId: string;
  homeCityId: string | null;
  tileIndex: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  kills: number;
  isVeteran: boolean;
  hasMoved: boolean;
  hasAttacked: boolean;
  hasEscaped?: boolean;
  carriedType?: UnitType; // original land unit type while embarked
}

export interface TribeState {
  id: string; // e.g. 'player' or 'ai_1'
  tribeId: TribeId;
  name: string;
  isAI: boolean;
  aiDifficulty: AIDifficulty;
  stars: number;
  score: number;
  unlockedTechs: TechId[];
  explored: number[]; // 0 = shrouded, 1 = explored
  isDefeated: boolean;
  capitalCityId: string | null;
  unitsDefeated: number;
  citiesCaptured: number;
  builtLandmarks?: LandmarkId[];
}

export interface PendingCityUpgrade {
  cityId: string;
  newLevel: number;
  options: CityUpgradeOption[];
}

export type CityUpgradeRewardId =
  | 'workshop'
  | 'explorer'
  | 'city_wall'
  | 'bonus_stars'
  | 'border_growth'
  | 'population_growth'
  | 'giant';

export interface CityUpgradeOption {
  id: CityUpgradeRewardId;
  title: string;
  subtitle: string;
}

export interface MatchConfig {
  playerTribe: TribeId;
  mapSize: MapSize;
  mapType: MapType;
  gameMode: GameMode;
  opponentCount: number; // 1..5
  aiDifficulty: AIDifficulty;
  seed?: number;
}

export interface VisualEvent {
  id: number;
  kind: 'move' | 'attack' | 'harvest' | 'levelup' | 'capture' | 'giant' | 'heal' | 'ruins';
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  unitId?: string;
  damage?: number;
  retaliation?: number;
  starsDelta?: number;
  label?: string;
  color?: string;
}

export interface GameState {
  id: string;
  seed: number;
  turn: number;
  size: MapSize;
  mapType: MapType;
  gameMode: GameMode;
  endlessContinued: boolean;
  activeTribeId: string;
  humanTribeId: string;
  tiles: Tile[];
  cities: Record<string, City>;
  units: Record<string, Unit>;
  tribes: Record<string, TribeState>;
  tribeOrder: string[];
  pendingUpgrades: PendingCityUpgrade[];
  winnerTribeId: string | null;
  defeatState: boolean;
  nextEntityId: number;
  lastEvents: VisualEvent[];
  scoreHistory?: Record<string, number[]>;
}

export interface CombatForecast {
  attackerId: string;
  defenderId: string;
  attackerDamageDealt: number;
  defenderDamageDealt: number;
  defenderSurvives: boolean;
  attackerSurvives: boolean;
  defenseBonusLabel: string;
  defenseMultiplier: number;
}

export interface TileAction {
  id: string;
  label: string;
  cost: number;
  popGain?: number;
  starGain?: number;
  requiresTech?: TechId;
  unlocked: boolean;
  affordable: boolean;
  meetsCriteria?: boolean;
  requirementNote?: string;
  description: string;
  kind: 'harvest' | 'build' | 'clear' | 'road' | 'landmark';
}

export interface LandmarkDefinition {
  id: LandmarkId;
  name: string;
  popGain: number;
  milestoneLabel: string;
  description: string;
  accentHex: string;
}

export interface LandmarkStatus {
  def: LandmarkDefinition;
  current: number;
  target: number;
  progressText: string;
  unlocked: boolean;
  built: boolean;
}

export type SaveSlotIndex = 0 | 1 | 2;

export interface SaveSlotSummary {
  slot: SaveSlotIndex;
  updatedAt: number;
  tribeId: TribeId;
  tribeName: string;
  capitalName: string;
  turn: number;
  citiesCount: number;
  stars: number;
  score: number;
  mapSize: MapSize;
  gameMode: GameMode;
}

