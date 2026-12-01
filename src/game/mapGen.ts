import { TRIBES, TRIBE_LIST } from './data';
import {
  City,
  GameState,
  MapSize,
  MapType,
  MatchConfig,
  ResourceType,
  TerrainType,
  Tile,
  TribeId,
  TribeState,
  Unit,
} from './types';

class SeededRNG {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 1337;
  }
  next(): number {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }
  pick<T>(arr: T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

function hash2D(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, seed: number, octaves = 3): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, y * freq, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return value / norm;
}

export function tileIdx(x: number, y: number, size: number): number {
  return y * size + x;
}

export function inBounds(x: number, y: number, size: number): boolean {
  return x >= 0 && y >= 0 && x < size && y < size;
}

export function revealAround(
  explored: number[],
  cx: number,
  cy: number,
  size: number,
  radius: number,
): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (inBounds(nx, ny, size)) {
        explored[tileIdx(nx, ny, size)] = 1;
      }
    }
  }
}

export function generateMatch(config: MatchConfig): GameState {
  const seed = config.seed ?? Math.floor(Math.random() * 1_000_000);
  const rng = new SeededRNG(seed);
  const size: MapSize = config.mapSize;
  const totalTiles = size * size;

  // Choose tribes: player + N unique AI opponents
  const remainingTribes = TRIBE_LIST.map((t) => t.id).filter(
    (id) => id !== config.playerTribe,
  );
  // Shuffle remaining tribes deterministically
  for (let i = remainingTribes.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [remainingTribes[i], remainingTribes[j]] = [
      remainingTribes[j],
      remainingTribes[i],
    ];
  }
  const opponentCount = Math.min(Math.max(1, config.opponentCount), 5);
  const chosenTribeIds: TribeId[] = [
    config.playerTribe,
    ...remainingTribes.slice(0, opponentCount),
  ];

  // Height & moisture generation tuned per mapType
  const landThreshold =
    config.mapType === 'drylands'
      ? 0.24
      : config.mapType === 'archipelago'
        ? 0.52
        : 0.41;

  const noiseScale =
    size <= 14 ? 0.22 : size <= 20 ? 0.17 : size <= 35 ? 0.12 : 0.08;

  const heightMap = new Float32Array(totalTiles);
  const moistureMap = new Float32Array(totalTiles);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = tileIdx(x, y, size);
      const nx = (x / (size - 1)) * 2 - 1;
      const ny = (y / (size - 1)) * 2 - 1;
      const edgeDist = Math.max(Math.abs(nx), Math.abs(ny));
      const edgeFalloff =
        config.mapType === 'drylands'
          ? Math.max(0, edgeDist - 0.88) * 1.4
          : Math.max(0, edgeDist - 0.72) * 1.15;

      const h = fbm(x * noiseScale, y * noiseScale, seed, 3) - edgeFalloff;
      heightMap[idx] = Math.max(0, Math.min(1, h));
      moistureMap[idx] = fbm(x * noiseScale * 1.4, y * noiseScale * 1.4, seed + 511, 2);
    }
  }

  // Pick well-separated spawn locations for tribes
  const spawns: { x: number; y: number; tribeId: TribeId }[] = [];
  const margin = size <= 11 ? 2 : size <= 18 ? 3 : 4;
  const minSpawnDist = Math.max(
    4,
    Math.floor((size / Math.sqrt(chosenTribeIds.length)) * 0.65),
  );

  for (let t = 0; t < chosenTribeIds.length; t++) {
    let bestX = margin + rng.int(0, Math.max(1, size - margin * 2 - 1));
    let bestY = margin + rng.int(0, Math.max(1, size - margin * 2 - 1));
    let bestScore = -1e9;

    const attempts = 80;
    for (let a = 0; a < attempts; a++) {
      const cx = rng.int(margin, size - 1 - margin);
      const cy = rng.int(margin, size - 1 - margin);
      const h = heightMap[tileIdx(cx, cy, size)];
      let minDist = 9999;
      for (const s of spawns) {
        const d = Math.hypot(cx - s.x, cy - s.y);
        if (d < minDist) minDist = d;
      }
      const distBonus = spawns.length === 0 ? 10 : Math.min(minDist, minSpawnDist * 1.5);
      const landBonus = h > landThreshold ? 6 : -4;
      const score = distBonus * 2 + landBonus + rng.next() * 1.5;
      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
      }
    }
    spawns.push({ x: bestX, y: bestY, tribeId: chosenTribeIds[t] });
  }

  // Ensure land clusters around every spawn so no capital spawns in deep ocean
  for (const s of spawns) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = s.x + dx;
        const ny = s.y + dy;
        if (!inBounds(nx, ny, size)) continue;
        const d = Math.hypot(dx, dy);
        if (d <= 1.6) {
          heightMap[tileIdx(nx, ny, size)] = Math.max(
            heightMap[tileIdx(nx, ny, size)],
            landThreshold + 0.16,
          );
        } else if (d <= 2.3 && s.tribeId !== 'thalassa' && rng.next() < 0.65) {
          heightMap[tileIdx(nx, ny, size)] = Math.max(
            heightMap[tileIdx(nx, ny, size)],
            landThreshold + 0.08,
          );
        }
      }
    }
    // Guarantee coastal shallow water for Thalassa next to capital
    if (s.tribeId === 'thalassa') {
      const wx = Math.min(size - 2, s.x + 2);
      const wy = s.y;
      heightMap[tileIdx(wx, wy, size)] = landThreshold - 0.08;
      if (inBounds(wx, wy + 1, size)) {
        heightMap[tileIdx(wx, wy + 1, size)] = landThreshold - 0.08;
      }
    }
  }

  // Build initial terrain & Voronoi-like biome regions around spawns
  const tiles: Tile[] = new Array(totalTiles);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = tileIdx(x, y, size);
      const h = heightMap[idx];
      const m = moistureMap[idx];

      // Closest spawn determines biome (with gentle noise jitter)
      let closestTribe = spawns[0].tribeId;
      let minDist = Infinity;
      const jitter = (m - 0.5) * 3.5;
      for (const s of spawns) {
        const d = Math.hypot(x - s.x, y - s.y) + jitter;
        if (d < minDist) {
          minDist = d;
          closestTribe = s.tribeId;
        }
      }

      let terrain: TerrainType;
      if (h < landThreshold) {
        terrain = 'deep_water';
      } else if (h > 0.72) {
        terrain = 'mountain';
      } else if (m > 0.56 && h > landThreshold + 0.04) {
        terrain = 'forest';
      } else {
        terrain = 'field';
      }

      tiles[idx] = {
        index: idx,
        x,
        y,
        terrain,
        biome: closestTribe,
        resource: 'none',
        improvement: 'none',
        hasRoad: false,
        ownerCityId: null,
        elevation: Math.max(0, Math.min(1, h)),
      };
    }
  }

  // Convert water adjacent to any land into shallow_water
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tile = tiles[tileIdx(x, y, size)];
      if (tile.terrain !== 'deep_water') continue;
      let touchesLand = false;
      for (let dy = -1; dy <= 1 && !touchesLand; dy++) {
        for (let dx = -1; dx <= 1 && !touchesLand; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (inBounds(nx, ny, size)) {
            const nt = tiles[tileIdx(nx, ny, size)].terrain;
            if (nt !== 'deep_water' && nt !== 'shallow_water') {
              touchesLand = true;
            }
          }
        }
      }
      if (touchesLand) {
        tile.terrain = 'shallow_water';
      }
    }
  }

  // Populate natural resources across the world
  for (let i = 0; i < totalTiles; i++) {
    const t = tiles[i];
    const r = rng.next();
    if (t.terrain === 'field') {
      if (r < 0.2) t.resource = 'fruit';
      else if (r < 0.34) t.resource = 'crop';
    } else if (t.terrain === 'forest') {
      if (r < 0.36) t.resource = 'game';
    } else if (t.terrain === 'mountain') {
      if (r < 0.42) t.resource = 'ore';
    } else if (t.terrain === 'shallow_water') {
      if (r < 0.28) t.resource = 'fish';
    } else if (t.terrain === 'deep_water') {
      if (r < 0.08) t.resource = 'whales';
    }
  }

  // Place neutral villages with minimum 3-tile Chebyshev separation from capitals and each other
  const settlementCoords: { x: number; y: number }[] = spawns.map((s) => ({
    x: s.x,
    y: s.y,
  }));

  const targetVillages = Math.min(
    Math.floor(totalTiles / 26),
    size >= 90 ? 110 : size >= 50 ? 52 : size >= 30 ? 24 : size >= 18 ? 12 : 7,
  );

  for (let v = 0; v < targetVillages * 6 && settlementCoords.length - spawns.length < targetVillages; v++) {
    const vx = rng.int(1, size - 2);
    const vy = rng.int(1, size - 2);
    const tile = tiles[tileIdx(vx, vy, size)];
    if (tile.terrain !== 'field' && tile.terrain !== 'forest') continue;
    let tooClose = false;
    for (const sc of settlementCoords) {
      if (Math.max(Math.abs(sc.x - vx), Math.abs(sc.y - vy)) < 3) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    tile.terrain = 'field';
    tile.resource = 'none';
    tile.improvement = 'village';
    settlementCoords.push({ x: vx, y: vy });
  }

  // Create Tribes, Capitals, Starting Units, and guarantee helpful starter resources
  const tribes: Record<string, TribeState> = {};
  const tribeOrder: string[] = [];
  const cities: Record<string, City> = {};
  const units: Record<string, Unit> = {};
  let nextEntityId = 1;

  for (let i = 0; i < spawns.length; i++) {
    const spawn = spawns[i];
    const def = TRIBES[spawn.tribeId];
    const ownerId = i === 0 ? 'player' : `ai_${i}`;
    tribeOrder.push(ownerId);

    const explored = new Array(totalTiles).fill(0);
    const capIdx = tileIdx(spawn.x, spawn.y, size);
    const capTile = tiles[capIdx];
    capTile.terrain = 'field';
    capTile.resource = 'none';
    capTile.improvement = 'city';
    capTile.biome = spawn.tribeId;

    const cityId = `city_${nextEntityId++}`;
    const city: City = {
      id: cityId,
      name: def.cityNames[0],
      ownerId,
      tileIndex: capIdx,
      x: spawn.x,
      y: spawn.y,
      level: 1,
      population: 0,
      populationTarget: 2,
      hasWall: false,
      hasWorkshop: false,
      borderRadius: 1,
      isCapital: true,
      founderTribe: spawn.tribeId,
    };
    cities[cityId] = city;

    // Claim 3x3 territory around capital & seed 2 guaranteed starter resources matching tribe
    const ringTiles: Tile[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = spawn.x + dx;
        const ny = spawn.y + dy;
        if (!inBounds(nx, ny, size)) continue;
        const rt = tiles[tileIdx(nx, ny, size)];
        rt.ownerCityId = cityId;
        rt.biome = spawn.tribeId;
        if (dx !== 0 || dy !== 0) ringTiles.push(rt);
      }
    }

    // Guarantee at least 2 harvestable starter resources matching the tribe's starting tech
    let placedStarter = 0;
    for (const rt of ringTiles) {
      if (placedStarter >= 2) break;
      if (rt.improvement !== 'none') continue;
      if (def.startingTech === 'organization') {
        rt.terrain = 'field';
        rt.resource = 'fruit';
        placedStarter++;
      } else if (def.startingTech === 'hunting') {
        rt.terrain = 'forest';
        rt.resource = 'game';
        placedStarter++;
      } else if (def.startingTech === 'fishing') {
        if (rt.terrain === 'shallow_water' || placedStarter === 1) {
          rt.terrain = 'shallow_water';
          rt.resource = 'fish';
          placedStarter++;
        }
      } else if (def.startingTech === 'mining') {
        rt.terrain = 'mountain';
        rt.resource = 'ore';
        placedStarter++;
      } else if (def.startingTech === 'climbing') {
        if (placedStarter === 0) {
          rt.terrain = 'mountain';
          rt.resource = 'ore';
        } else {
          rt.terrain = 'field';
          rt.resource = 'fruit';
        }
        placedStarter++;
      } else {
        // Riding -> give fruit & open fields for speed
        rt.terrain = 'field';
        rt.resource = placedStarter === 0 ? 'fruit' : 'crop';
        placedStarter++;
      }
    }

    // Create starter unit (Rider for Aurelian, Warrior for others)
    const startUnitType = def.startingTech === 'riding' ? 'rider' : 'warrior';
    const unitId = `unit_${nextEntityId++}`;
    const unit: Unit = {
      id: unitId,
      type: startUnitType,
      ownerId,
      homeCityId: cityId,
      tileIndex: capIdx,
      x: spawn.x,
      y: spawn.y,
      hp: 10,
      maxHp: 10,
      kills: 0,
      isVeteran: false,
      hasMoved: false,
      hasAttacked: false,
    };
    units[unitId] = unit;

    // Reveal initial Fog of War (radius 2 around capital)
    revealAround(explored, spawn.x, spawn.y, size, 2);

    tribes[ownerId] = {
      id: ownerId,
      tribeId: spawn.tribeId,
      name: def.name,
      isAI: i > 0,
      aiDifficulty: config.aiDifficulty,
      stars: 5,
      score: 520,
      unlockedTechs: [def.startingTech],
      explored,
      isDefeated: false,
      capitalCityId: cityId,
      unitsDefeated: 0,
      citiesCaptured: 1,
      builtLandmarks: [],
    };
  }

  return {
    id: `match_${seed}_${Date.now()}`,
    seed,
    turn: 1,
    size,
    mapType: config.mapType,
    gameMode: config.gameMode,
    endlessContinued: false,
    activeTribeId: 'player',
    humanTribeId: 'player',
    tiles,
    cities,
    units,
    tribes,
    tribeOrder,
    pendingUpgrades: [],
    winnerTribeId: null,
    defeatState: false,
    nextEntityId,
    lastEvents: [],
  };
}

/**
 * Generates a friendly, deterministic 11x11 tutorial map with guaranteed
 * harvestable fruit inside the starting city borders and a nearby neutral village.
 */
export function generateTutorialMatch(): GameState {
  const state = generateMatch({
    playerTribe: 'solari',
    mapSize: 11,
    mapType: 'continents',
    gameMode: 'domination',
    opponentCount: 1,
    aiDifficulty: 'easy',
    seed: 202607,
  });

  const human = state.tribes[state.humanTribeId];
  const cap = human.capitalCityId ? state.cities[human.capitalCityId] : null;
  if (human) {
    // Give 7 Stars so a new player can harvest a Fruit (2★) and still afford a Tech (5★)
    human.stars = 7;
  }

  if (cap) {
    // Guarantee at least 2 harvestable Fruit tiles inside the capital's 3x3 border
    let fruitCount = 0;
    const candidates: Tile[] = [];
    for (const tile of state.tiles) {
      if (tile.ownerCityId === cap.id && tile.index !== cap.tileIndex) {
        if (tile.resource === 'fruit') fruitCount++;
        else if (tile.terrain === 'field' || tile.terrain === 'forest') {
          candidates.push(tile);
        }
      }
    }
    for (const c of candidates) {
      if (fruitCount >= 2) break;
      c.terrain = 'field';
      c.resource = 'fruit';
      c.improvement = 'none';
      fruitCount++;
    }

    // Guarantee a nearby neutral village at distance 2..3 so players can scout & expand
    const hasNearbyVillage = state.tiles.some(
      (t) =>
        t.improvement === 'village' &&
        Math.hypot(t.x - cap.x, t.y - cap.y) <= 3.5,
    );
    if (!hasNearbyVillage) {
      for (const tile of state.tiles) {
        const d = Math.hypot(tile.x - cap.x, tile.y - cap.y);
        if (
          d >= 2.2 &&
          d <= 3.3 &&
          tile.ownerCityId === null &&
          tile.improvement === 'none' &&
          tile.terrain !== 'deep_water' &&
          tile.terrain !== 'shallow_water'
        ) {
          tile.terrain = 'field';
          tile.resource = 'none';
          tile.improvement = 'village';
          break;
        }
      }
    }
  }

  return state;
}

