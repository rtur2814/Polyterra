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
  const maxAllowedOpponents =
    size <= 11 ? 2 : size <= 14 ? 3 : size <= 18 ? 4 : 5;
  const opponentCount = Math.min(
    Math.max(1, config.opponentCount),
    maxAllowedOpponents,
  );
  const chosenTribeIds: TribeId[] = [
    config.playerTribe,
    ...remainingTribes.slice(0, opponentCount),
  ];

  // Height & moisture generation tuned per mapType
  const landThreshold =
    config.mapType === 'drylands'
      ? 0.24
      : config.mapType === 'archipelago'
        ? 0.5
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

  // Pick well-separated spawn locations for tribes with hard non-overlapping Chebyshev guarantee
  const spawns: { x: number; y: number; tribeId: TribeId }[] = [];
  const margin = size <= 11 ? 2 : size <= 18 ? 3 : 4;
  const hardMinCheb = size <= 11 ? 3 : 4;
  const minSpawnDist = Math.max(
    hardMinCheb,
    Math.floor((size / Math.sqrt(chosenTribeIds.length)) * 0.65),
  );

  for (let t = 0; t < chosenTribeIds.length; t++) {
    let bestX = margin + rng.int(0, Math.max(1, size - margin * 2 - 1));
    let bestY = margin + rng.int(0, Math.max(1, size - margin * 2 - 1));
    let bestScore = -1e9;

    const attempts = 140;
    for (let a = 0; a < attempts; a++) {
      const cx = rng.int(margin, size - 1 - margin);
      const cy = rng.int(margin, size - 1 - margin);
      const h = heightMap[tileIdx(cx, cy, size)];
      let minDist = 9999;
      let minCheb = 9999;
      for (const s of spawns) {
        const d = Math.hypot(cx - s.x, cy - s.y);
        const ch = Math.max(Math.abs(cx - s.x), Math.abs(cy - s.y));
        if (d < minDist) minDist = d;
        if (ch < minCheb) minCheb = ch;
      }
      if (spawns.length > 0 && minCheb < hardMinCheb) {
        // Heavily penalize overlapping capital 3x3 borders
        const fallbackScore = -1000 + minCheb * 50 + minDist * 5;
        if (fallbackScore > bestScore) {
          bestScore = fallbackScore;
          bestX = cx;
          bestY = cy;
        }
        continue;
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

  // Ensure land clusters around every spawn so no capital spawns in deep ocean,
  // while keeping coastal access for Thalassa and Archipelago capitals!
  for (const s of spawns) {
    const needsCoast =
      s.tribeId === 'thalassa' || config.mapType === 'archipelago';
    // Choose a coast direction pointing toward the map center/water for coastal carving
    const coastDx = s.x < size / 2 ? 1 : -1;
    const coastDy = s.y < size / 2 ? 1 : -1;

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
        } else if (d <= 2.3 && !needsCoast && rng.next() < 0.65) {
          heightMap[tileIdx(nx, ny, size)] = Math.max(
            heightMap[tileIdx(nx, ny, size)],
            landThreshold + 0.08,
          );
        }
      }
    }

    // Carve coastal shallow water INSIDE the 3x3 ring (and extending outward into the sea)
    // for Thalassa (2 coastal tiles) and Archipelago spawns (1-2 coastal tiles)
    if (needsCoast) {
      const coastOffsets: [number, number][] =
        s.tribeId === 'thalassa'
          ? [
              [coastDx, 0],
              [coastDx, coastDy],
              [coastDx * 2, 0],
              [coastDx * 2, coastDy],
            ]
          : [
              [coastDx, coastDy],
              [coastDx * 2, coastDy],
              [coastDx, coastDy * 2],
            ];
      for (const [ox, oy] of coastOffsets) {
        const wx = s.x + ox;
        const wy = s.y + oy;
        if (inBounds(wx, wy, size)) {
          heightMap[tileIdx(wx, wy, size)] = Math.max(0.05, landThreshold - 0.12);
        }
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
  const refreshShallowWater = () => {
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
  };
  refreshShallowWater();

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
    size >= 90 ? 110 : size >= 50 ? 52 : size >= 30 ? 24 : size >= 18 ? 12 : size >= 14 ? 7 : 4,
  );
  const minGuaranteedVillages = Math.max(
    size <= 11 ? 2 : 3,
    Math.floor(targetVillages * 0.5),
  );

  for (let v = 0; v < targetVillages * 8 && settlementCoords.length - spawns.length < targetVillages; v++) {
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

  // On water-heavy Archipelago maps, raise small neutral village islands if too few villages spawned
  if (settlementCoords.length - spawns.length < minGuaranteedVillages) {
    let raisedAny = false;
    for (let attempt = 0; attempt < 200 && settlementCoords.length - spawns.length < minGuaranteedVillages; attempt++) {
      const vx = rng.int(1, size - 2);
      const vy = rng.int(1, size - 2);
      let tooClose = false;
      for (const sc of settlementCoords) {
        if (Math.max(Math.abs(sc.x - vx), Math.abs(sc.y - vy)) < 3) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      const tile = tiles[tileIdx(vx, vy, size)];
      tile.terrain = 'field';
      tile.resource = 'none';
      tile.improvement = 'village';
      tile.elevation = Math.max(tile.elevation, landThreshold + 0.14);
      // Add 1-2 surrounding land tiles to form a cute mini-island
      for (const [ox, oy] of [[1, 0], [0, 1], [-1, 0]]) {
        const nx = vx + ox;
        const ny = vy + oy;
        if (!inBounds(nx, ny, size)) continue;
        const nt = tiles[tileIdx(nx, ny, size)];
        if (nt.terrain === 'deep_water' || nt.terrain === 'shallow_water') {
          if (rng.next() < 0.7) {
            nt.terrain = rng.next() < 0.35 ? 'forest' : 'field';
            nt.resource = nt.terrain === 'forest' ? 'game' : rng.next() < 0.45 ? 'fruit' : 'none';
            nt.elevation = Math.max(nt.elevation, landThreshold + 0.1);
          }
        }
      }
      settlementCoords.push({ x: vx, y: vy });
      raisedAny = true;
    }
    if (raisedAny) refreshShallowWater();
  }

  // Scatter Ancient Ruins across wild field/forest tiles (>=2 tiles from capitals/villages)
  const targetRuins =
    size >= 90 ? 40 : size >= 50 ? 22 : size >= 30 ? 12 : size >= 18 ? 7 : size >= 14 ? 5 : 3;
  const ruinCoords: { x: number; y: number }[] = [];
  for (let rTry = 0; rTry < targetRuins * 18 && ruinCoords.length < targetRuins; rTry++) {
    const rx = rng.int(1, size - 2);
    const ry = rng.int(1, size - 2);
    const rTile = tiles[tileIdx(rx, ry, size)];
    if (
      (rTile.terrain !== 'field' && rTile.terrain !== 'forest') ||
      rTile.improvement !== 'none'
    ) {
      continue;
    }
    let blocked = false;
    for (const sc of settlementCoords) {
      if (Math.max(Math.abs(sc.x - rx), Math.abs(sc.y - ry)) < 2) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      for (const rc of ruinCoords) {
        if (Math.max(Math.abs(rc.x - rx), Math.abs(rc.y - ry)) < 3) {
          blocked = true;
          break;
        }
      }
    }
    if (blocked) continue;
    rTile.resource = 'none';
    rTile.improvement = 'ruins';
    ruinCoords.push({ x: rx, y: ry });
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
    if (def.startingTech === 'fishing') {
      // First seed any existing shallow_water tiles in the 3x3 ring with Fish
      for (const rt of ringTiles) {
        if (placedStarter >= 2) break;
        if (rt.improvement !== 'none') continue;
        if (rt.terrain === 'shallow_water' || rt.terrain === 'deep_water') {
          rt.terrain = 'shallow_water';
          rt.resource = 'fish';
          placedStarter++;
        }
      }
      // If fewer than 2 coastal tiles existed, convert edge ring tiles to shallow_water Fish
      for (const rt of ringTiles) {
        if (placedStarter >= 2) break;
        if (rt.improvement !== 'none' || rt.resource === 'fish') continue;
        rt.terrain = 'shallow_water';
        rt.resource = 'fish';
        placedStarter++;
      }
    } else {
      // Preserve at least 1 coastal water tile on Archipelago when seeding land resources
      const preservedWater =
        config.mapType === 'archipelago'
          ? ringTiles.find((rt) => rt.terrain === 'shallow_water')
          : null;
      for (const rt of ringTiles) {
        if (placedStarter >= 2) break;
        if (rt.improvement !== 'none' || rt === preservedWater) continue;
        if (def.startingTech === 'organization') {
          rt.terrain = 'field';
          rt.resource = 'fruit';
          placedStarter++;
        } else if (def.startingTech === 'hunting') {
          rt.terrain = 'forest';
          rt.resource = 'game';
          placedStarter++;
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

    // Reveal initial Fog of War (Kuroshima mountain scouts start with wider radius-3 vision!)
    const startVision = spawn.tribeId === 'kuroshima' ? 3 : 2;
    revealAround(explored, spawn.x, spawn.y, size, startVision);

    // Non-harvest starter tribes (Aurelian & Kuroshima) receive +1 starting Star for smoother Turn-1 pacing
    const startStars =
      spawn.tribeId === 'aurelian' || spawn.tribeId === 'kuroshima' ? 6 : 5;

    tribes[ownerId] = {
      id: ownerId,
      tribeId: spawn.tribeId,
      name: def.name,
      isAI: i > 0,
      aiDifficulty: config.aiDifficulty,
      stars: startStars,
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

  const scoreHistory: Record<string, number[]> = {};
  for (const tid of tribeOrder) {
    scoreHistory[tid] = [tribes[tid].score];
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
    scoreHistory,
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

      // Guarantee at least 1 nearby Ancient Ruin so tutorial players can test expeditions
      const hasNearbyRuin = state.tiles.some(
        (t) =>
          t.improvement === 'ruins' &&
          Math.hypot(t.x - cap.x, t.y - cap.y) <= 3.8,
      );
      if (!hasNearbyRuin) {
        for (const tile of state.tiles) {
          const d = Math.hypot(tile.x - cap.x, tile.y - cap.y);
          if (
            d >= 2.0 &&
            d <= 3.6 &&
            tile.ownerCityId === null &&
            tile.improvement === 'none' &&
            (tile.terrain === 'field' || tile.terrain === 'forest')
          ) {
            tile.resource = 'none';
            tile.improvement = 'ruins';
            break;
          }
        }
      }
    }

  return state;
}

