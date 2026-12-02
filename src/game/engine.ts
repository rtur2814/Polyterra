import { LANDMARKS, LANDMARK_LIST, TECHS, TECH_LIST, TRIBES, UNITS } from './data';
import { inBounds, revealAround, tileIdx } from './mapGen';
import {
  City,
  CityUpgradeOption,
  CityUpgradeRewardId,
  CombatForecast,
  GameState,
  LandmarkId,
  LandmarkStatus,
  SaveSlotIndex,
  SaveSlotSummary,
  TechId,
  Tile,
  TileAction,
  TribeState,
  Unit,
  UnitType,
  VisualEvent,
} from './types';

const LEGACY_SAVE_KEY = 'polyterra_autosave_v1';
const SAVE_SLOT_PREFIX = 'polyterra_save_slot_';
const SAVE_META_PREFIX = 'polyterra_save_meta_';
const TUTORIAL_DONE_KEY = 'polyterra_tutorial_done_v1';
export const MAX_SAVE_SLOTS = 3;
export const GLORY_TURN_LIMIT = 30;

let eventSeq = 1;
export function nextVisualEventId(): number {
  return eventSeq++;
}

export function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    tiles: state.tiles.map((t) => ({ ...t })),
    cities: Object.fromEntries(
      Object.entries(state.cities).map(([k, v]) => [k, { ...v }]),
    ),
    units: Object.fromEntries(
      Object.entries(state.units).map(([k, v]) => [k, { ...v }]),
    ),
    tribes: Object.fromEntries(
      Object.entries(state.tribes).map(([k, v]) => [
        k,
        {
          ...v,
          unlockedTechs: [...v.unlockedTechs],
          explored: [...v.explored],
          builtLandmarks: [...(v.builtLandmarks ?? [])],
        },
      ]),
    ),
    tribeOrder: [...state.tribeOrder],
    pendingUpgrades: state.pendingUpgrades.map((p) => ({
      ...p,
      options: [...p.options],
    })),
    lastEvents: [],
    scoreHistory: state.scoreHistory
      ? Object.fromEntries(
          Object.entries(state.scoreHistory).map(([k, arr]) => [k, [...arr]]),
        )
      : undefined,
  };
}

/** Unique tribe unit training cost (Aurelian Desert Lancers: Riders & Knights cost -1★) */
export function getUnitTrainCost(tribe: TribeState, unitType: UnitType): number {
  const base = UNITS[unitType].cost;
  if (
    tribe.tribeId === 'aurelian' &&
    (unitType === 'rider' || unitType === 'knight')
  ) {
    return Math.max(1, base - 1);
  }
  return base;
}

/** Effective attack range (Kuroshima Peak Watch: +1 range from Mountains) */
export function getUnitEffectiveRange(state: GameState, unit: Unit): number {
  const def = UNITS[unit.type];
  const tribe = state.tribes[unit.ownerId];
  const tile = state.tiles[unit.tileIndex];
  if (
    tribe?.tribeId === 'kuroshima' &&
    tile?.terrain === 'mountain' &&
    !def.isNaval
  ) {
    return def.range + 1;
  }
  return def.range;
}

export function hasTech(tribe: TribeState, techId: TechId): boolean {
  return tribe.unlockedTechs.includes(techId);
}

export function getTribeCities(state: GameState, ownerId: string): City[] {
  return Object.values(state.cities).filter((c) => c.ownerId === ownerId);
}

export function getTribeUnits(state: GameState, ownerId: string): Unit[] {
  return Object.values(state.units).filter((u) => u.ownerId === ownerId);
}

export function getUnitAt(state: GameState, tileIndex: number): Unit | null {
  for (const u of Object.values(state.units)) {
    if (u.tileIndex === tileIndex) return u;
  }
  return null;
}

export function getCityAt(state: GameState, tileIndex: number): City | null {
  for (const c of Object.values(state.cities)) {
    if (c.tileIndex === tileIndex) return c;
  }
  return null;
}

export function getCityUnitCount(state: GameState, cityId: string): number {
  let count = 0;
  for (const u of Object.values(state.units)) {
    if (u.homeCityId === cityId) count++;
  }
  return count;
}

export function getCityUnitCap(state: GameState, city: City): number {
  const tribe = state.tribes[city.ownerId];
  const bonus = tribe && hasTech(tribe, 'engineering') ? 1 : 0;
  return city.level + bonus;
}

export function getTechCost(
  state: GameState,
  tribeId: string,
  techId: TechId,
): number {
  const tribe = state.tribes[tribeId];
  const tech = TECHS[techId];
  const cityCount = Math.max(1, getTribeCities(state, tribeId).length);
  const raw = 4 + tech.tier * cityCount;
  if (hasTech(tribe, 'philosophy')) {
    return Math.max(3, Math.ceil(raw * 0.75));
  }
  return raw;
}

export function canResearchTech(
  state: GameState,
  tribeId: string,
  techId: TechId,
): boolean {
  const tribe = state.tribes[tribeId];
  if (!tribe || hasTech(tribe, techId)) return false;
  const tech = TECHS[techId];
  if (tech.prereq && !hasTech(tribe, tech.prereq)) return false;
  return tribe.stars >= getTechCost(state, tribeId, techId);
}

export function getCityIncome(state: GameState, city: City): number {
  let income = city.level;
  if (city.isCapital) income += 1;
  if (city.hasWorkshop) income += 1;

  const ownerTribe = state.tribes[city.ownerId];

  // Markets, Solari Farms (+1★), and Ferro Forges (+2★) inside this city's borders
  for (const tile of state.tiles) {
    if (tile.ownerCityId !== city.id) continue;
    if (ownerTribe?.tribeId === 'solari' && tile.improvement === 'farm') {
      income += 1;
    } else if (ownerTribe?.tribeId === 'ferro' && tile.improvement === 'forge') {
      income += 2;
    } else if (tile.improvement === 'market') {
      let adj = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = tile.x + dx;
          const ny = tile.y + dy;
          if (!inBounds(nx, ny, state.size)) continue;
          const nt = state.tiles[tileIdx(nx, ny, state.size)];
          if (nt.improvement === 'port' || nt.improvement === 'city') {
            const ntCity =
              nt.improvement === 'city'
                ? getCityAt(state, nt.index)
                : nt.ownerCityId
                  ? state.cities[nt.ownerCityId]
                  : null;
            if (ntCity && ntCity.ownerId === city.ownerId) {
              adj++;
            }
          }
        }
      }
      income += adj * 2;
    }
  }
  return income;
}

export function getTribeIncome(state: GameState, tribeId: string): number {
  const cities = getTribeCities(state, tribeId);
  if (cities.length === 0) return 0;
  let total = 0;
  for (const c of cities) {
    total += getCityIncome(state, c);
  }
  return total;
}

export function computeTribeScore(state: GameState, tribeId: string): number {
  const tribe = state.tribes[tribeId];
  if (!tribe) return 0;
  const cities = getTribeCities(state, tribeId);
  const units = getTribeUnits(state, tribeId);
  let exploredCount = 0;
  for (let i = 0; i < tribe.explored.length; i++) {
    if (tribe.explored[i]) exploredCount++;
  }
  let score = exploredCount * 5;
  for (const c of cities) {
    score += 100 + c.level * 120 + c.population * 25 + (c.hasWall ? 80 : 0);
  }
  for (const u of units) {
    score += (UNITS[u.type].cost || 12) * 15;
  }
  score += tribe.unlockedTechs.length * 140;
  score += tribe.unitsDefeated * 35;
  score += (tribe.builtLandmarks?.length ?? 0) * 400;
  return score;
}

/**
 * Counts how many other owned cities/villages are linked to the tribe's Capital
 * via Roads, adjacent cities, or friendly Ports (which link across explored seas).
 */
export function getConnectedCitiesToCapital(
  state: GameState,
  tribeId: string,
): number {
  const tribe = state.tribes[tribeId];
  if (!tribe) return 0;
  const ownedCities = getTribeCities(state, tribeId);
  if (ownedCities.length <= 1) return 0;

  const capital =
    (tribe.capitalCityId &&
      state.cities[tribe.capitalCityId]?.ownerId === tribeId &&
      state.cities[tribe.capitalCityId]) ||
    ownedCities.find((c) => c.isCapital) ||
    ownedCities[0];
  if (!capital) return 0;

  const ownedCityIds = new Set(ownedCities.map((c) => c.id));
  const ownedPortIndices: number[] = [];
  for (const t of state.tiles) {
    if (
      t.improvement === 'port' &&
      t.ownerCityId &&
      ownedCityIds.has(t.ownerCityId)
    ) {
      ownedPortIndices.push(t.index);
    }
  }

  const visited = new Set<number>([capital.tileIndex]);
  const queue: number[] = [capital.tileIndex];
  const connectedCityIds = new Set<string>();
  let portsLinked = false;

  while (queue.length > 0) {
    const curIdx = queue.shift()!;
    const curTile = state.tiles[curIdx];

    // If this tile is a friendly city (other than capital), count it!
    const cityHere = getCityAt(state, curIdx);
    if (cityHere && cityHere.ownerId === tribeId && cityHere.id !== capital.id) {
      connectedCityIds.add(cityHere.id);
    }

    // Sea network: any connected owned Port links to all other owned Ports
    if (
      !portsLinked &&
      curTile.improvement === 'port' &&
      curTile.ownerCityId &&
      ownedCityIds.has(curTile.ownerCityId)
    ) {
      portsLinked = true;
      for (const pIdx of ownedPortIndices) {
        if (!visited.has(pIdx)) {
          visited.add(pIdx);
          queue.push(pIdx);
        }
      }
    }

    // Explore 8 adjacent tiles along roads, friendly cities, and friendly ports
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = curTile.x + dx;
        const ny = curTile.y + dy;
        if (!inBounds(nx, ny, state.size)) continue;
        const nIdx = tileIdx(nx, ny, state.size);
        if (visited.has(nIdx) || !tribe.explored[nIdx]) continue;
        const nt = state.tiles[nIdx];

        const nCity = nt.improvement === 'city' ? getCityAt(state, nIdx) : null;
        if (nCity && nCity.ownerId !== tribeId) continue;

        const isOwnedPort =
          nt.improvement === 'port' &&
          !!nt.ownerCityId &&
          ownedCityIds.has(nt.ownerCityId);
        const isOwnedCity = !!nCity && nCity.ownerId === tribeId;

        if (nt.hasRoad || isOwnedCity || isOwnedPort) {
          visited.add(nIdx);
          queue.push(nIdx);
        }
      }
    }
  }

  return connectedCityIds.size;
}

/**
 * Evaluates live milestone progress & unlock status for all 5 Special Landmarks (+3 Population).
 */
export function getLandmarkStatuses(
  state: GameState,
  tribeId: string,
): LandmarkStatus[] {
  const tribe = state.tribes[tribeId];
  if (!tribe) return [];

  const builtSet = new Set<LandmarkId>(tribe.builtLandmarks ?? []);
  const connected = getConnectedCitiesToCapital(state, tribeId);
  const ownedCities = getTribeCities(state, tribeId);
  const maxCityLevel = ownedCities.reduce((m, c) => Math.max(m, c.level), 0);

  let exploredCount = 0;
  for (let i = 0; i < tribe.explored.length; i++) {
    if (tribe.explored[i]) exploredCount++;
  }
  const exploredPct = Math.round(
    (exploredCount / Math.max(1, state.tiles.length)) * 100,
  );

  return LANDMARK_LIST.map((def) => {
    const built = builtSet.has(def.id);
    let current = 0;
    let target = 1;
    let progressText = '';

    if (def.id === 'landmark_network') {
      current = connected;
      target = 2;
      progressText = `${Math.min(current, target)}/${target} connected`;
    } else if (def.id === 'landmark_wisdom') {
      current = tribe.unlockedTechs.length;
      target = 6;
      progressText = `${Math.min(current, target)}/${target} techs`;
    } else if (def.id === 'landmark_citadel') {
      current = maxCityLevel;
      target = 5;
      progressText = `Lv.${current}/Lv.${target}`;
    } else if (def.id === 'landmark_valor') {
      current = tribe.unitsDefeated;
      target = 5;
      progressText = `${Math.min(current, target)}/${target} defeated`;
    } else {
      current = exploredPct;
      target = 50;
      progressText = `${Math.min(current, 100)}%/${target}% explored`;
    }

    return {
      def,
      current,
      target,
      progressText,
      unlocked: built || current >= target,
      built,
    };
  });
}

export function getDefenseMultiplier(
  state: GameState,
  defender: Unit,
): { mult: number; label: string } {
  const tile = state.tiles[defender.tileIndex];
  const defDef = UNITS[defender.type];
  const tribe = state.tribes[defender.ownerId];

  if (tile.improvement === 'city') {
    const city = getCityAt(state, tile.index);
    if (city && city.ownerId === defender.ownerId) {
      if (city.hasWall && defDef.fortify) {
        return { mult: 4.0, label: 'City Wall (4.0×)' };
      }
      return { mult: 1.5, label: 'City Defense (1.5×)' };
    }
  }
  if (tile.terrain === 'mountain' && tribe && (hasTech(tribe, 'climbing') || hasTech(tribe, 'mining'))) {
    return { mult: 1.5, label: 'Mountain (1.5×)' };
  }
  if (tile.terrain === 'forest' && tribe && hasTech(tribe, 'archery')) {
    if (tribe.tribeId === 'nordmark') {
      return { mult: 1.65, label: 'Frostborn Forest (1.65×)' };
    }
    return { mult: 1.5, label: 'Forest Cover (1.5×)' };
  }
  if (tile.terrain === 'forest') {
    if (tribe?.tribeId === 'nordmark') {
      return { mult: 1.4, label: 'Frostborn Forest (1.4×)' };
    }
    return { mult: 1.25, label: 'Forest (1.25×)' };
  }
  return { mult: 1.0, label: 'Open Terrain (1.0×)' };
}

/**
 * Completely deterministic combat math (Zero RNG)
 */
export function computeCombatForecast(
  state: GameState,
  attackerId: string,
  defenderId: string,
): CombatForecast | null {
  const attacker = state.units[attackerId];
  const defender = state.units[defenderId];
  if (!attacker || !defender) return null;

  const atkDef = UNITS[attacker.type];
  const defDef = UNITS[defender.type];
  const { mult, label } = getDefenseMultiplier(state, defender);

  const attackForce = atkDef.atk * (attacker.hp / attacker.maxHp);
  const defenseForce = defDef.def * (defender.hp / defender.maxHp) * mult;
  const totalForce = attackForce + defenseForce;

  const attackerDamageDealt =
    totalForce <= 0
      ? Math.round(atkDef.atk * 4.5)
      : Math.max(1, Math.round((attackForce / totalForce) * atkDef.atk * 4.5));

  const defenderRemainingHp = defender.hp - attackerDamageDealt;
  const defenderSurvives = defenderRemainingHp > 0;

  // Retaliation only happens if defender survives AND attacker is within defender's effective range
  const dist = Math.max(
    Math.abs(attacker.x - defender.x),
    Math.abs(attacker.y - defender.y),
  );
  const defRange = getUnitEffectiveRange(state, defender);
  let defenderDamageDealt = 0;
  if (defenderSurvives && dist <= defRange && defDef.def > 0) {
    defenderDamageDealt =
      totalForce <= 0
        ? 0
        : Math.max(1, Math.round((defenseForce / totalForce) * defDef.def * 4.5));
  }

  return {
    attackerId,
    defenderId,
    attackerDamageDealt,
    defenderDamageDealt,
    defenderSurvives,
    attackerSurvives: attacker.hp - defenderDamageDealt > 0,
    defenseBonusLabel: label,
    defenseMultiplier: mult,
  };
}

export function canUnitEnterTile(
  state: GameState,
  unit: Unit,
  tile: Tile,
): boolean {
  const tribe = state.tribes[unit.ownerId];
  const def = UNITS[unit.type];
  const occupant = getUnitAt(state, tile.index);
  if (occupant) return false;

  if (def.isNaval) {
    if (tile.terrain === 'shallow_water') return true;
    if (tile.terrain === 'deep_water') return hasTech(tribe, 'navigation');
    // Naval units can disembark onto land (unless mountain without climbing)
    if (tile.terrain === 'mountain') {
      return hasTech(tribe, 'climbing') || hasTech(tribe, 'mining');
    }
    return true;
  }

  // Land unit
  if (tile.terrain === 'deep_water') return false;
  if (tile.terrain === 'shallow_water') {
    // Can embark only via a friendly or neutral Port with Sailing (never an enemy Port)
    if (tile.improvement !== 'port' || !hasTech(tribe, 'sailing')) return false;
    const portOwnerCity = tile.ownerCityId
      ? state.cities[tile.ownerCityId]
      : null;
    return !portOwnerCity || portOwnerCity.ownerId === unit.ownerId;
  }
  if (tile.terrain === 'mountain') {
    return hasTech(tribe, 'climbing') || hasTech(tribe, 'mining');
  }
  return true;
}

export function getReachableTiles(state: GameState, unitId: string): number[] {
  const unit = state.units[unitId];
  if (!unit || unit.hasMoved) return [];

  const def = UNITS[unit.type];
  const unitTribe = state.tribes[unit.ownerId];
  const maxMove =
    def.isNaval && unitTribe?.tribeId === 'thalassa' ? def.move + 1 : def.move;
  const startTile = state.tiles[unit.tileIndex];

  // Dijkstra / BFS over movement budget
  const bestCost = new Map<number, number>();
  bestCost.set(unit.tileIndex, 0);
  const queue: { idx: number; cost: number }[] = [
    { idx: unit.tileIndex, cost: 0 },
  ];
  const reachable = new Set<number>();

  // Precompute enemy ZOC (tiles adjacent to enemy units)
  const enemyZoc = new Set<number>();
  for (const other of Object.values(state.units)) {
    if (other.ownerId === unit.ownerId) continue;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = other.x + dx;
        const ny = other.y + dy;
        if (inBounds(nx, ny, state.size)) {
          enemyZoc.add(tileIdx(nx, ny, state.size));
        }
      }
    }
  }

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift()!;
    if (cur.cost > (bestCost.get(cur.idx) ?? Infinity)) continue;
    const curTile = state.tiles[cur.idx];

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = curTile.x + dx;
        const ny = curTile.y + dy;
        if (!inBounds(nx, ny, state.size)) continue;
        const nIdx = tileIdx(nx, ny, state.size);
        const nTile = state.tiles[nIdx];
        if (!canUnitEnterTile(state, unit, nTile)) continue;

        // Movement step cost: friendly cities act as paved road hubs so entering/exiting gets 2x speed
        const curIsRoadNode =
          curTile.hasRoad ||
          (curTile.improvement === 'city' &&
            getCityAt(state, curTile.index)?.ownerId === unit.ownerId);
        const nextIsRoadNode =
          nTile.hasRoad ||
          (nTile.improvement === 'city' &&
            getCityAt(state, nTile.index)?.ownerId === unit.ownerId);
        const roadStep = curIsRoadNode && nextIsRoadNode;
        let stepCost = roadStep ? 0.5 : 1.0;

        // Rough terrain, disembarking, embarking, or entering enemy ZOC ends movement on that tile
        const embarking =
          !def.isNaval && nTile.terrain === 'shallow_water';
        const disembarking =
          def.isNaval &&
          nTile.terrain !== 'shallow_water' &&
          nTile.terrain !== 'deep_water';
        const roughStop =
          !roadStep &&
          (nTile.terrain === 'forest' || nTile.terrain === 'mountain');

        const nextCost =
          embarking || disembarking || roughStop || enemyZoc.has(nIdx)
            ? maxMove
            : cur.cost + stepCost;

        if (nextCost <= maxMove + 0.001) {
          reachable.add(nIdx);
          if (
            !embarking &&
            !disembarking &&
            !roughStop &&
            !enemyZoc.has(nIdx) &&
            nextCost < (bestCost.get(nIdx) ?? Infinity) &&
            nextCost < maxMove
          ) {
            bestCost.set(nIdx, nextCost);
            queue.push({ idx: nIdx, cost: nextCost });
          }
        }
      }
    }
  }

  // Also ensure startTile isn't included
  reachable.delete(startTile.index);
  return Array.from(reachable);
}

export function getAttackableTargets(state: GameState, unitId: string): number[] {
  const unit = state.units[unitId];
  if (!unit || unit.hasAttacked) return [];
  const def = UNITS[unit.type];
  if (unit.hasMoved && !def.dash) return [];

  const tribe = state.tribes[unit.ownerId];
  const effectiveRange = getUnitEffectiveRange(state, unit);
  const targets: number[] = [];

  for (const other of Object.values(state.units)) {
    if (other.ownerId === unit.ownerId) continue;
    if (!tribe.explored[other.tileIndex]) continue;
    const dist = Math.max(
      Math.abs(other.x - unit.x),
      Math.abs(other.y - unit.y),
    );
    if (dist <= effectiveRange) {
      // Land melee units cannot swing across open water at offshore vessels (only docked Ports)
      if (!def.isNaval && effectiveRange === 1) {
        const targetTile = state.tiles[other.tileIndex];
        if (
          (targetTile.terrain === 'shallow_water' ||
            targetTile.terrain === 'deep_water') &&
          targetTile.improvement !== 'port'
        ) {
          continue;
        }
      }
      targets.push(other.tileIndex);
    }
  }
  return targets;
}

/**
 * Returns true only when a unit genuinely has at least one meaningful action left this turn
 * (can move, capture, heal, or has an enemy currently in attack range).
 */
export function canUnitAct(state: GameState, unit: Unit): boolean {
  if (!unit) return false;
  if (canCaptureAt(state, unit.id)) return true;
  if (!unit.hasMoved) return true;
  const def = UNITS[unit.type];
  if (!unit.hasAttacked && def.dash) {
    return getAttackableTargets(state, unit.id).length > 0;
  }
  return false;
}

export function moveUnit(
  state: GameState,
  unitId: string,
  targetTileIndex: number,
): GameState {
  const reachable = getReachableTiles(state, unitId);
  if (!reachable.includes(targetTileIndex)) return state;

  const next = cloneGameState(state);
  const unit = next.units[unitId];
  const def = UNITS[unit.type];
  const targetTile = next.tiles[targetTileIndex];
  const fromX = unit.x;
  const fromY = unit.y;

  // Handle embarkation / disembarkation
  if (!def.isNaval && targetTile.terrain === 'shallow_water') {
    unit.carriedType = unit.type;
    unit.type = 'boat';
  } else if (
    def.isNaval &&
    targetTile.terrain !== 'shallow_water' &&
    targetTile.terrain !== 'deep_water'
  ) {
    const wasBattleship = unit.type === 'battleship';
    const landType = unit.carriedType ?? 'warrior';
    unit.type = landType;
    unit.carriedType = undefined;
    const landDef = UNITS[landType];
    const ferroBonus =
      next.tribes[unit.ownerId]?.tribeId === 'ferro' &&
      landType === 'swordsman'
        ? 2
        : 0;
    const landMaxHp =
      (unit.isVeteran ? landDef.maxHp + 5 : landDef.maxHp) + ferroBonus;
    // Strip any temporary Battleship hull HP bonus so upgrading+disembarking cannot be used as a free heal
    const hullBonus = wasBattleship ? Math.max(0, 15 - landMaxHp) : 0;
    unit.maxHp = landMaxHp;
    unit.hp = Math.max(1, Math.min(landMaxHp, unit.hp - hullBonus));
  }

  unit.tileIndex = targetTileIndex;
  unit.x = targetTile.x;
  unit.y = targetTile.y;
  unit.hasMoved = true;

  const updatedDef = UNITS[unit.type];
  if (!updatedDef.dash) {
    unit.hasAttacked = true;
  }

  // Reveal Fog of War (radius 2 on mountains, radius 1 otherwise)
  const vision = targetTile.terrain === 'mountain' ? 2 : 1;
  revealAround(
    next.tribes[unit.ownerId].explored,
    unit.x,
    unit.y,
    next.size,
    vision,
  );

  next.lastEvents.push({
    id: nextVisualEventId(),
    kind: 'move',
    fromX,
    fromY,
    toX: unit.x,
    toY: unit.y,
    unitId: unit.id,
  });

  // Trigger Ancient Ruins expedition if stepping onto Ruins!
  if (targetTile.improvement === 'ruins') {
    claimAncientRuinsMut(next, unit, targetTileIndex);
  }

  next.tribes[unit.ownerId].score = computeTribeScore(next, unit.ownerId);
  return next;
}

/**
 * Resolves an Ancient Ruins treasure expedition deterministically when a unit enters the tile.
 */
function claimAncientRuinsMut(
  state: GameState,
  unit: Unit,
  tileIndex: number,
): void {
  const tile = state.tiles[tileIndex];
  if (!tile || tile.improvement !== 'ruins') return;
  tile.improvement = 'none';

  const tribe = state.tribes[unit.ownerId];
  const hash =
    (Math.imul(state.seed ^ (tileIndex * 2654435761), 2246822519) ^
      (state.turn * 668265263)) >>>
    0;
  const roll = hash % 5;

  let label = 'Ruins: +10★ Treasure!';

  if (roll === 0) {
    tribe.stars += 10;
    label = 'Ruins: +10★ Treasure!';
  } else if (roll === 1) {
    const unlockable = TECH_LIST.filter(
      (t) =>
        !hasTech(tribe, t.id) &&
        (!t.prereq || hasTech(tribe, t.prereq)),
    ).sort((a, b) => a.tier - b.tier);
    if (unlockable.length > 0) {
      const freeTech = unlockable[0];
      tribe.unlockedTechs.push(freeTech.id);
      label = `Ruins: Free ${freeTech.name}!`;
    } else {
      tribe.stars += 10;
      label = 'Ruins: +10★ Ancient Lore!';
    }
  } else if (roll === 2) {
    const myCities = getTribeCities(state, unit.ownerId);
    if (myCities.length > 0) {
      myCities.sort(
        (a, b) =>
          Math.hypot(a.x - tile.x, a.y - tile.y) -
          Math.hypot(b.x - tile.x, b.y - tile.y),
      );
      const nearest = myCities[0];
      addCityPopulation(state, nearest.id, 3, tribe.isAI);
      label = `Ruins: +3 Pop (${nearest.name})!`;
    } else {
      tribe.stars += 10;
      label = 'Ruins: +10★ Relics!';
    }
  } else if (roll === 3) {
    revealAround(tribe.explored, tile.x, tile.y, state.size, 4);
    label = 'Ruins: Star Chart Revealed!';
  } else {
    // Spawn a Veteran Swordsman on an adjacent open land tile
    let spawnSpot: { idx: number; x: number; y: number } | null = null;
    for (let dy = -1; dy <= 1 && !spawnSpot; dy++) {
      for (let dx = -1; dx <= 1 && !spawnSpot; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = tile.x + dx;
        const ny = tile.y + dy;
        if (!inBounds(nx, ny, state.size)) continue;
        const nIdx = tileIdx(nx, ny, state.size);
        const nt = state.tiles[nIdx];
        if (
          (nt.terrain === 'field' || nt.terrain === 'forest') &&
          !getUnitAt(state, nIdx)
        ) {
          spawnSpot = { idx: nIdx, x: nx, y: ny };
        }
      }
    }
    if (spawnSpot) {
      const ferroBonus = tribe.tribeId === 'ferro' ? 2 : 0;
      const vetMaxHp = UNITS.swordsman.maxHp + 5 + ferroBonus;
      const vetId = `unit_${state.nextEntityId++}`;
      state.units[vetId] = {
        id: vetId,
        type: 'swordsman',
        ownerId: unit.ownerId,
        homeCityId: null,
        tileIndex: spawnSpot.idx,
        x: spawnSpot.x,
        y: spawnSpot.y,
        hp: vetMaxHp,
        maxHp: vetMaxHp,
        kills: 3,
        isVeteran: true,
        hasMoved: true,
        hasAttacked: true,
      };
      revealAround(tribe.explored, spawnSpot.x, spawnSpot.y, state.size, 1);
      label = 'Ruins: Veteran Swordsman!';
    } else {
      tribe.stars += 10;
      label = 'Ruins: +10★ Relics!';
    }
  }

  state.lastEvents.push({
    id: nextVisualEventId(),
    kind: 'ruins',
    fromX: tile.x,
    fromY: tile.y,
    toX: tile.x,
    toY: tile.y,
    label,
    color: '#a855f7',
  });
}

export function attackUnit(
  state: GameState,
  attackerId: string,
  targetTileIndex: number,
): GameState {
  const defender = getUnitAt(state, targetTileIndex);
  if (!defender) return state;
  const validTargets = getAttackableTargets(state, attackerId);
  if (!validTargets.includes(targetTileIndex)) return state;

  const forecast = computeCombatForecast(state, attackerId, defender.id);
  if (!forecast) return state;

  const next = cloneGameState(state);
  const atk = next.units[attackerId];
  const defUnit = next.units[defender.id];
  const atkDef = UNITS[atk.type];

  const fromX = atk.x;
  const fromY = atk.y;
  const toX = defUnit.x;
  const toY = defUnit.y;

  defUnit.hp -= forecast.attackerDamageDealt;

  if (defUnit.hp <= 0) {
    // Defender eliminated!
    delete next.units[defUnit.id];
    next.tribes[atk.ownerId].unitsDefeated += 1;
    atk.kills += 1;

    // Veteran promotion at 3 kills (+5 max HP and full heal!)
    if (!atk.isVeteran && atk.kills >= 3 && atk.type !== 'giant') {
      atk.isVeteran = true;
      atk.maxHp += 5;
      atk.hp = atk.maxHp;
      next.lastEvents.push({
        id: nextVisualEventId(),
        kind: 'levelup',
        fromX: toX,
        fromY: toY,
        toX,
        toY,
        label: 'Veteran! +5 HP',
        color: '#f59e0b',
      });
    }

    // Melee attackers advance into cleared adjacent tile (if passable)
    const attackDist = Math.max(Math.abs(fromX - toX), Math.abs(fromY - toY));
    if (
      atkDef.range === 1 &&
      attackDist === 1 &&
      canUnitEnterTile(next, atk, next.tiles[targetTileIndex])
    ) {
      atk.tileIndex = targetTileIndex;
      atk.x = toX;
      atk.y = toY;
      const vision = next.tiles[targetTileIndex].terrain === 'mountain' ? 2 : 1;
      revealAround(
        next.tribes[atk.ownerId].explored,
        atk.x,
        atk.y,
        next.size,
        vision,
      );
      if (next.tiles[targetTileIndex].improvement === 'ruins') {
        claimAncientRuinsMut(next, atk, targetTileIndex);
      }
    }

    // Knight Persist: killing a unit resets attack so Knight can chain-attack!
    if (atkDef.persist) {
      atk.hasAttacked = false;
      atk.hasMoved = true;
      next.lastEvents.push({
        id: nextVisualEventId(),
        kind: 'levelup',
        fromX: atk.x,
        fromY: atk.y,
        toX: atk.x,
        toY: atk.y,
        label: 'Persist!',
        color: '#f97316',
      });
    } else if (atkDef.escape && !atk.hasEscaped) {
      atk.hasAttacked = true;
      // Rider Escape lets the Rider reposition once after attacking (even if it moved first!)
      atk.hasMoved = false;
      atk.hasEscaped = true;
      next.lastEvents.push({
        id: nextVisualEventId(),
        kind: 'move',
        fromX: atk.x,
        fromY: atk.y,
        toX: atk.x,
        toY: atk.y,
        label: 'Escape!',
        color: '#0ea5e9',
      });
    } else {
      atk.hasAttacked = true;
      atk.hasMoved = true;
    }
  } else {
    // Defender survived and retaliates
    atk.hp -= forecast.defenderDamageDealt;
    if (atk.hp <= 0) {
      delete next.units[atk.id];
      next.tribes[defUnit.ownerId].unitsDefeated += 1;
    } else {
      atk.hasAttacked = true;
      if (atkDef.escape && !atk.hasEscaped) {
        atk.hasMoved = false;
        atk.hasEscaped = true;
        next.lastEvents.push({
          id: nextVisualEventId(),
          kind: 'move',
          fromX: atk.x,
          fromY: atk.y,
          toX: atk.x,
          toY: atk.y,
          label: 'Escape!',
          color: '#0ea5e9',
        });
      } else {
        atk.hasMoved = true;
      }
    }
  }

  next.lastEvents.push({
    id: nextVisualEventId(),
    kind: 'attack',
    fromX,
    fromY,
    toX,
    toY,
    unitId: attackerId,
    damage: forecast.attackerDamageDealt,
    retaliation: forecast.defenderDamageDealt,
  });

  next.tribes[atk.ownerId].score = computeTribeScore(next, atk.ownerId);
  return next;
}

export function canCaptureAt(state: GameState, unitId: string): boolean {
  const unit = state.units[unitId];
  if (!unit || unit.hasMoved || unit.hasAttacked) return false;
  const tile = state.tiles[unit.tileIndex];
  if (tile.improvement === 'village') return true;
  if (tile.improvement === 'city') {
    const city = getCityAt(state, tile.index);
    return !!city && city.ownerId !== unit.ownerId;
  }
  return false;
}

export function captureSettlement(state: GameState, unitId: string): GameState {
  if (!canCaptureAt(state, unitId)) return state;

  const next = cloneGameState(state);
  const unit = next.units[unitId];
  const tile = next.tiles[unit.tileIndex];
  const tribe = next.tribes[unit.ownerId];
  const tribeDef = TRIBES[tribe.tribeId];

  if (tile.improvement === 'village') {
    tile.improvement = 'city';
    tile.biome = tribe.tribeId;

    const ownedCount = getTribeCities(next, unit.ownerId).length;
    const baseName =
      tribeDef.cityNames[ownedCount % tribeDef.cityNames.length] +
      (ownedCount >= tribeDef.cityNames.length
        ? ` ${Math.floor(ownedCount / tribeDef.cityNames.length) + 1}`
        : '');

    const cityId = `city_${next.nextEntityId++}`;
    const city: City = {
      id: cityId,
      name: baseName,
      ownerId: unit.ownerId,
      tileIndex: tile.index,
      x: tile.x,
      y: tile.y,
      level: 1,
      population: 0,
      populationTarget: 2,
      hasWall: false,
      hasWorkshop: false,
      borderRadius: 1,
      isCapital: false,
      founderTribe: tribe.tribeId,
    };
    next.cities[cityId] = city;
    claimCityBorders(next, city);
    tribe.citiesCaptured += 1;
    revealAround(tribe.explored, tile.x, tile.y, next.size, 2);

    next.lastEvents.push({
      id: nextVisualEventId(),
      kind: 'capture',
      fromX: tile.x,
      fromY: tile.y,
      toX: tile.x,
      toY: tile.y,
      label: `${baseName} Founded`,
      color: tribeDef.accentHex,
    });
  } else if (tile.improvement === 'city') {
    const city = getCityAt(next, tile.index);
    if (city && city.ownerId !== unit.ownerId) {
      const prevOwnerId = city.ownerId;
      const wasPrevCapital = city.isCapital;
      city.ownerId = unit.ownerId;
      city.isCapital = false;
      tribe.citiesCaptured += 1;
      revealAround(tribe.explored, tile.x, tile.y, next.size, 2);

      // If the conquering tribe somehow had no active capital, designate this city
      const conquerorCap =
        tribe.capitalCityId ? next.cities[tribe.capitalCityId] : null;
      if (!conquerorCap || conquerorCap.ownerId !== unit.ownerId) {
        city.isCapital = true;
        tribe.capitalCityId = city.id;
      }

      // Reassign homeCityId for orphaned enemy units belonging to this city
      for (const u of Object.values(next.units)) {
        if (u.homeCityId === city.id && u.ownerId === prevOwnerId) {
          u.homeCityId = null;
        }
      }

      // Check if previous owner has zero cities left -> defeated!
      const prevCities = getTribeCities(next, prevOwnerId);
      if (prevCities.length === 0) {
        next.tribes[prevOwnerId].isDefeated = true;
        next.tribes[prevOwnerId].capitalCityId = null;
        // Remove defeated tribe's remaining units
        for (const [uid, u] of Object.entries(next.units)) {
          if (u.ownerId === prevOwnerId) delete next.units[uid];
        }
      } else if (wasPrevCapital) {
        // Relocate defeated defender's capital to their oldest remaining city
        const fallbackCap = prevCities[0];
        fallbackCap.isCapital = true;
        next.tribes[prevOwnerId].capitalCityId = fallbackCap.id;
      }

      next.lastEvents.push({
        id: nextVisualEventId(),
        kind: 'capture',
        fromX: tile.x,
        fromY: tile.y,
        toX: tile.x,
        toY: tile.y,
        label: `${city.name} Captured!`,
        color: tribeDef.accentHex,
      });

      checkVictoryConditions(next);
    }
  }

  unit.hasMoved = true;
  unit.hasAttacked = true;
  tribe.score = computeTribeScore(next, unit.ownerId);
  return next;
}

export function claimCityBorders(state: GameState, city: City): void {
  const r = city.borderRadius;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const nx = city.x + dx;
      const ny = city.y + dy;
      if (!inBounds(nx, ny, state.size)) continue;
      const t = state.tiles[tileIdx(nx, ny, state.size)];
      if (!t.ownerCityId || t.index === city.tileIndex) {
        t.ownerCityId = city.id;
      }
    }
  }
}

export function healUnit(state: GameState, unitId: string): GameState {
  const unit = state.units[unitId];
  if (!unit || unit.hasMoved || unit.hasAttacked || unit.hp >= unit.maxHp) {
    return state;
  }
  const next = cloneGameState(state);
  const u = next.units[unitId];
  const tile = next.tiles[u.tileIndex];
  const tribe = next.tribes[u.ownerId];
  const inFriendlyTerritory =
    tile.ownerCityId && next.cities[tile.ownerCityId]?.ownerId === u.ownerId;
  let healAmt = inFriendlyTerritory ? 4 : 2;
  if (hasTech(tribe, 'philosophy')) healAmt += 2;
  const gained = Math.min(u.maxHp - u.hp, healAmt);
  u.hp += gained;
  u.hasMoved = true;
  u.hasAttacked = true;

  next.lastEvents.push({
    id: nextVisualEventId(),
    kind: 'heal',
    fromX: u.x,
    fromY: u.y,
    toX: u.x,
    toY: u.y,
    label: `+${gained} HP`,
    color: '#10b981',
  });
  return next;
}

export function upgradeBoatToBattleship(
  state: GameState,
  unitId: string,
): GameState {
  const unit = state.units[unitId];
  if (!unit || unit.type !== 'boat') return state;
  const tribe = state.tribes[unit.ownerId];
  if (!hasTech(tribe, 'navigation') || tribe.stars < 10) return state;

  const next = cloneGameState(state);
  const u = next.units[unitId];
  next.tribes[u.ownerId].stars -= 10;
  u.type = 'battleship';
  u.maxHp = Math.max(u.maxHp, 15);
  u.hp = Math.min(u.maxHp, u.hp + 5);

  next.lastEvents.push({
    id: nextVisualEventId(),
    kind: 'levelup',
    fromX: u.x,
    fromY: u.y,
    toX: u.x,
    toY: u.y,
    label: 'Battleship Launched!',
    color: '#0284c7',
  });
  return next;
}

export function getUnitDisbandRefund(unit: Unit): number {
  if (unit.type === 'boat') {
    const carriedCost = UNITS[unit.carriedType ?? 'warrior'].cost;
    return Math.floor(carriedCost / 2);
  }
  if (unit.type === 'battleship') {
    const carriedCost = UNITS[unit.carriedType ?? 'warrior'].cost;
    return Math.floor((UNITS.battleship.cost + carriedCost) / 2);
  }
  return Math.floor(UNITS[unit.type].cost / 2);
}

export function disbandUnit(state: GameState, unitId: string): GameState {
  const unit = state.units[unitId];
  if (!unit) return state;
  const next = cloneGameState(state);
  const refund = getUnitDisbandRefund(unit);
  if (refund > 0) {
    next.tribes[unit.ownerId].stars += refund;
  }
  delete next.units[unitId];
  return next;
}

export function addCityPopulation(
  state: GameState,
  cityId: string,
  amount: number,
  autoResolveAI = false,
): void {
  const city = state.cities[cityId];
  if (!city) return;
  city.population += amount;

  while (city.population >= city.populationTarget) {
    city.population -= city.populationTarget;
    city.level += 1;
    city.populationTarget = city.level + 1;

    const options = getUpgradeOptionsForLevel(city.level);
    const tribe = state.tribes[city.ownerId];

    state.lastEvents.push({
      id: nextVisualEventId(),
      kind: 'levelup',
      fromX: city.x,
      fromY: city.y,
      toX: city.x,
      toY: city.y,
      label: `${city.name} Lv.${city.level}`,
      color: '#f59e0b',
    });

    if (autoResolveAI || tribe.isAI) {
      // AI picks strong default automatically
      const choice =
        city.level >= 5
          ? 'giant'
          : city.level === 2
            ? 'workshop'
            : city.level === 3
              ? 'city_wall'
              : 'border_growth';
      applyUpgradeRewardMut(state, city.id, choice);
    } else {
      state.pendingUpgrades.push({
        cityId: city.id,
        newLevel: city.level,
        options,
      });
    }
  }
}

export function getUpgradeOptionsForLevel(level: number): CityUpgradeOption[] {
  if (level === 2) {
    return [
      {
        id: 'workshop',
        title: 'Workshop',
        subtitle: '+1 Star per turn permanently from this city',
      },
      {
        id: 'explorer',
        title: 'Explorer',
        subtitle: 'Reveal wide uncharted territory around the city',
      },
    ];
  }
  if (level === 3) {
    return [
      {
        id: 'city_wall',
        title: 'City Wall',
        subtitle: '4.0× defense bonus for garrisoned Fortify units',
      },
      {
        id: 'bonus_stars',
        title: 'Treasury Grant',
        subtitle: 'Receive +5 Stars immediately',
      },
    ];
  }
  if (level === 4) {
    return [
      {
        id: 'border_growth',
        title: 'Border Growth',
        subtitle: 'Expand city territory from 3×3 to 5×5 tiles',
      },
      {
        id: 'population_growth',
        title: 'Population Boom',
        subtitle: 'Gain +3 Population toward a Giant',
      },
    ];
  }
  return [
    {
      id: 'giant',
      title: 'Summon Giant',
      subtitle: 'Spawn a 40 HP colossal Super Unit at this city',
    },
  ];
}

function applyUpgradeRewardMut(
  state: GameState,
  cityId: string,
  reward: CityUpgradeRewardId,
): void {
  const city = state.cities[cityId];
  if (!city) return;
  const tribe = state.tribes[city.ownerId];

  if (reward === 'workshop') {
    city.hasWorkshop = true;
  } else if (reward === 'explorer') {
    revealAround(tribe.explored, city.x, city.y, state.size, 4);
  } else if (reward === 'city_wall') {
    city.hasWall = true;
  } else if (reward === 'bonus_stars') {
    tribe.stars += 5;
  } else if (reward === 'border_growth') {
    city.borderRadius = 2;
    claimCityBorders(state, city);
    revealAround(tribe.explored, city.x, city.y, state.size, 3);
  } else if (reward === 'population_growth') {
    addCityPopulation(state, city.id, 3, tribe.isAI);
  } else if (reward === 'giant') {
    spawnGiantAtCity(state, city);
  }
}

function spawnGiantAtCity(state: GameState, city: City): void {
  const findOpenLandNear = (maxRadius: number): { idx: number; x: number; y: number } | null => {
    for (let r = 1; r <= maxRadius; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = city.x + dx;
          const ny = city.y + dy;
          if (!inBounds(nx, ny, state.size)) continue;
          const nIdx = tileIdx(nx, ny, state.size);
          const nt = state.tiles[nIdx];
          if (
            nt.terrain !== 'deep_water' &&
            nt.terrain !== 'shallow_water' &&
            !getUnitAt(state, nIdx)
          ) {
            return { idx: nIdx, x: nx, y: ny };
          }
        }
      }
    }
    return null;
  };

  // Push existing unit on the city tile to an open nearby land tile (radius 1..2) if present
  const existing = getUnitAt(state, city.tileIndex);
  if (existing) {
    const pushSpot = findOpenLandNear(2);
    if (pushSpot) {
      existing.tileIndex = pushSpot.idx;
      existing.x = pushSpot.x;
      existing.y = pushSpot.y;
      createGiantUnit(state, city, city.tileIndex, city.x, city.y);
      return;
    }
    // Last resort: search wider radius up to 3 for an open land tile for the Giant
    const fallbackSpot = findOpenLandNear(3);
    if (fallbackSpot) {
      createGiantUnit(state, city, fallbackSpot.idx, fallbackSpot.x, fallbackSpot.y);
      return;
    }
    // If literally surrounded by ocean/units, relocate existing unit onto water as a Boat if possible
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = city.x + dx;
        const ny = city.y + dy;
        if (!inBounds(nx, ny, state.size)) continue;
        const nIdx = tileIdx(nx, ny, state.size);
        if (!getUnitAt(state, nIdx)) {
          existing.carriedType = existing.type;
          existing.type = 'boat';
          existing.tileIndex = nIdx;
          existing.x = nx;
          existing.y = ny;
          createGiantUnit(state, city, city.tileIndex, city.x, city.y);
          return;
        }
      }
    }
    return;
  }
  createGiantUnit(state, city, city.tileIndex, city.x, city.y);
}

function createGiantUnit(
  state: GameState,
  city: City,
  tIdx: number,
  x: number,
  y: number,
): void {
  const id = `unit_${state.nextEntityId++}`;
  state.units[id] = {
    id,
    type: 'giant',
    ownerId: city.ownerId,
    homeCityId: null, // Giants don't consume city unit slots!
    tileIndex: tIdx,
    x,
    y,
    hp: 40,
    maxHp: 40,
    kills: 0,
    isVeteran: false,
    hasMoved: true,
    hasAttacked: true,
  };
  state.lastEvents.push({
    id: nextVisualEventId(),
    kind: 'giant',
    fromX: x,
    fromY: y,
    toX: x,
    toY: y,
    label: 'GIANT SUMMONED!',
    color: '#f59e0b',
  });
}

export function resolveCityUpgrade(
  state: GameState,
  reward: CityUpgradeRewardId,
): GameState {
  if (state.pendingUpgrades.length === 0) return state;
  const next = cloneGameState(state);
  const pending = next.pendingUpgrades.shift()!;
  applyUpgradeRewardMut(next, pending.cityId, reward);
  const city = next.cities[pending.cityId];
  if (city) {
    next.tribes[city.ownerId].score = computeTribeScore(next, city.ownerId);
  }
  return next;
}

export function researchTech(
  state: GameState,
  tribeId: string,
  techId: TechId,
): GameState {
  if (!canResearchTech(state, tribeId, techId)) return state;
  const next = cloneGameState(state);
  const cost = getTechCost(next, tribeId, techId);
  const tribe = next.tribes[tribeId];
  tribe.stars -= cost;
  tribe.unlockedTechs.push(techId);
  tribe.score = computeTribeScore(next, tribeId);
  return next;
}

export function trainUnit(
  state: GameState,
  cityId: string,
  unitType: UnitType,
): GameState {
  const city = state.cities[cityId];
  if (!city) return state;
  const tribe = state.tribes[city.ownerId];
  const def = UNITS[unitType];
  const cost = getUnitTrainCost(tribe, unitType);
  if (!def.trainable) return state;
  if (def.techRequired && !hasTech(tribe, def.techRequired)) return state;
  if (tribe.stars < cost) return state;
  if (getUnitAt(state, city.tileIndex)) return state;
  if (getCityUnitCount(state, city.id) >= getCityUnitCap(state, city)) {
    return state;
  }

  const next = cloneGameState(state);
  next.tribes[city.ownerId].stars -= cost;
  const ferroHpBonus =
    tribe.tribeId === 'ferro' && unitType === 'swordsman' ? 2 : 0;
  const maxHp = def.maxHp + ferroHpBonus;
  const id = `unit_${next.nextEntityId++}`;
  next.units[id] = {
    id,
    type: unitType,
    ownerId: city.ownerId,
    homeCityId: city.id,
    tileIndex: city.tileIndex,
    x: city.x,
    y: city.y,
    hp: maxHp,
    maxHp,
    kills: 0,
    isVeteran: false,
    hasMoved: true,
    hasAttacked: true,
  };
  next.tribes[city.ownerId].score = computeTribeScore(next, city.ownerId);
  return next;
}

export function getTileActions(
  state: GameState,
  tribeId: string,
  tileIndex: number,
): TileAction[] {
  const tile = state.tiles[tileIndex];
  const tribe = state.tribes[tribeId];
  if (!tile || !tribe || !tribe.explored[tileIndex]) return [];

  const ownerCity = tile.ownerCityId ? state.cities[tile.ownerCityId] : null;
  const isOwned = ownerCity && ownerCity.ownerId === tribeId;
  const actions: TileAction[] = [];

  // Whaling works on owned OR neutral explored deep water
  if (tile.resource === 'whales' && (isOwned || !tile.ownerCityId)) {
    const unlocked = hasTech(tribe, 'navigation');
    actions.push({
      id: 'whale',
      label: 'Hunt Whales',
      cost: 0,
      starGain: 10,
      requiresTech: 'navigation',
      unlocked,
      affordable: true,
      description: 'Harvest whales for +10 Stars immediately.',
      kind: 'harvest',
    });
  }

  // Roads can be built on owned or neutral land
  if (
    !tile.hasRoad &&
    (tile.terrain === 'field' || tile.terrain === 'forest') &&
    (isOwned || !tile.ownerCityId)
  ) {
    const unlocked = hasTech(tribe, 'roads');
    actions.push({
      id: 'build_road',
      label: 'Build Road',
      cost: 2,
      requiresTech: 'roads',
      unlocked,
      affordable: tribe.stars >= 2,
      description: 'Connect tiles for 2× land movement speed.',
      kind: 'road',
    });
  }

  if (!isOwned) return actions;

  // Resource Harvesting
  if (tile.resource === 'fruit') {
    const unlocked = hasTech(tribe, 'organization');
    actions.push({
      id: 'harvest_fruit',
      label: 'Harvest Fruit',
      cost: 2,
      popGain: 1,
      requiresTech: 'organization',
      unlocked,
      affordable: tribe.stars >= 2,
      description: 'Gather orchard fruit (+1 City Population).',
      kind: 'harvest',
    });
  }
  if (tile.resource === 'game') {
    const unlocked = hasTech(tribe, 'hunting');
    actions.push({
      id: 'hunt_game',
      label: 'Hunt Game',
      cost: 2,
      popGain: 1,
      requiresTech: 'hunting',
      unlocked,
      affordable: tribe.stars >= 2,
      description: 'Hunt forest wildlife (+1 City Population).',
      kind: 'harvest',
    });
  }
  if (tile.resource === 'fish') {
    const unlocked = hasTech(tribe, 'fishing');
    actions.push({
      id: 'harvest_fish',
      label: 'Harvest Fish',
      cost: 2,
      popGain: 1,
      requiresTech: 'fishing',
      unlocked,
      affordable: tribe.stars >= 2,
      description: 'Catch coastal fish (+1 City Population).',
      kind: 'harvest',
    });
  }
  if (tile.resource === 'crop' && tile.improvement === 'none') {
    const unlocked = hasTech(tribe, 'farming');
    actions.push({
      id: 'build_farm',
      label: 'Build Farm',
      cost: 5,
      popGain: 2,
      requiresTech: 'farming',
      unlocked,
      affordable: tribe.stars >= 5,
      description:
        tribe.tribeId === 'solari'
          ? 'Build golden wheat Farm (+2 Pop · +1★/turn Golden Harvest).'
          : 'Build golden wheat Farm (+2 City Population).',
      kind: 'build',
    });
  }
  if (tile.resource === 'ore' && tile.improvement === 'none') {
    const unlocked = hasTech(tribe, 'mining');
    actions.push({
      id: 'build_mine',
      label: 'Build Mine',
      cost: 5,
      popGain: 2,
      requiresTech: 'mining',
      unlocked,
      affordable: tribe.stars >= 5,
      description: 'Extract mountain ore (+2 City Population).',
      kind: 'build',
    });
  }

  // Terrain Improvements
  if (tile.terrain === 'forest' && tile.improvement === 'none') {
    const archUnlocked = hasTech(tribe, 'archery');
    actions.push({
      id: 'build_lumber_hut',
      label: 'Lumber Hut',
      cost: 2,
      popGain: 1,
      requiresTech: 'archery',
      unlocked: archUnlocked,
      affordable: tribe.stars >= 2,
      description: 'Harvest timber sustainably (+1 City Population).',
      kind: 'build',
    });

    const clearUnlocked = hasTech(tribe, 'roads');
    actions.push({
      id: 'clear_forest',
      label: 'Clear Forest',
      cost: 0,
      starGain: 2,
      requiresTech: 'roads',
      unlocked: clearUnlocked,
      affordable: true,
      description: 'Fell forest into open field for +2 Stars.',
      kind: 'clear',
    });
  }

  if (tile.terrain === 'shallow_water' && tile.improvement === 'none') {
    const unlocked = hasTech(tribe, 'sailing');
    const portCost = tribe.tribeId === 'thalassa' ? 5 : 7;
    actions.push({
      id: 'build_port',
      label: 'Build Port',
      cost: portCost,
      popGain: 2,
      requiresTech: 'sailing',
      unlocked,
      affordable: tribe.stars >= portCost,
      description:
        tribe.tribeId === 'thalassa'
          ? 'Embark units into Boats (+2 Pop · Sea Kings 5★ discount).'
          : 'Embark units into Boats (+2 City Population).',
      kind: 'build',
    });
  }

  // Adjacency-boosting buildings & Special Landmarks on open Field
  if (
    tile.terrain === 'field' &&
    tile.improvement === 'none' &&
    tile.resource === 'none'
  ) {
    const adjFarms = countAdjacentImprovement(
      state,
      tile.x,
      tile.y,
      'farm',
      tribeId,
    );
    if (adjFarms > 0 || hasTech(tribe, 'shields')) {
      const meets = adjFarms > 0;
      actions.push({
        id: 'build_windmill',
        label: 'Windmill',
        cost: 5,
        popGain: meets ? adjFarms : undefined,
        requiresTech: 'shields',
        unlocked: hasTech(tribe, 'shields'),
        affordable: tribe.stars >= 5,
        meetsCriteria: meets,
        requirementNote: meets ? undefined : 'Needs adjacent Farm',
        description: meets
          ? `+${adjFarms} Pop (1 per adjacent Farm).`
          : 'Must be placed adjacent to at least 1 Farm.',
        kind: 'build',
      });
    }

    const adjHuts = countAdjacentImprovement(
      state,
      tile.x,
      tile.y,
      'lumber_hut',
      tribeId,
    );
    if (adjHuts > 0 || hasTech(tribe, 'mathematics')) {
      const meets = adjHuts > 0;
      actions.push({
        id: 'build_sawmill',
        label: 'Sawmill',
        cost: 5,
        popGain: meets ? adjHuts : undefined,
        requiresTech: 'mathematics',
        unlocked: hasTech(tribe, 'mathematics'),
        affordable: tribe.stars >= 5,
        meetsCriteria: meets,
        requirementNote: meets ? undefined : 'Needs adjacent Lumber Hut',
        description: meets
          ? `+${adjHuts} Pop (1 per adjacent Lumber Hut).`
          : 'Must be placed adjacent to at least 1 Lumber Hut.',
        kind: 'build',
      });
    }

    const adjMines = countAdjacentImprovement(
      state,
      tile.x,
      tile.y,
      'mine',
      tribeId,
    );
    if (adjMines > 0 || hasTech(tribe, 'smithery')) {
      const meets = adjMines > 0;
      actions.push({
        id: 'build_forge',
        label: 'Forge',
        cost: 5,
        popGain: meets ? adjMines * 2 : undefined,
        requiresTech: 'smithery',
        unlocked: hasTech(tribe, 'smithery'),
        affordable: tribe.stars >= 5,
        meetsCriteria: meets,
        requirementNote: meets ? undefined : 'Needs adjacent Mine',
        description: meets
          ? tribe.tribeId === 'ferro'
            ? `+${adjMines * 2} Pop & +2★/turn (Iron Guild).`
            : `+${adjMines * 2} Pop (2 per adjacent Mine).`
          : 'Must be placed adjacent to at least 1 Mine.',
        kind: 'build',
      });
    }

    const adjTrade =
      countAdjacentImprovement(state, tile.x, tile.y, 'port', tribeId) +
      countAdjacentImprovement(state, tile.x, tile.y, 'city', tribeId);
    if (adjTrade > 0 || hasTech(tribe, 'trade')) {
      const meets = adjTrade > 0;
      actions.push({
        id: 'build_market',
        label: 'Market',
        cost: 5,
        requiresTech: 'trade',
        unlocked: hasTech(tribe, 'trade'),
        affordable: tribe.stars >= 5,
        meetsCriteria: meets,
        requirementNote: meets ? undefined : 'Needs adjacent Port or City',
        description: meets
          ? `+${adjTrade * 2}★/turn (2★ per adj Port/City).`
          : 'Must be placed adjacent to at least 1 Port or City.',
        kind: 'build',
      });
    }

    // Plant Forest unlocked by Engineering (terraform empty field into forest!)
    if (hasTech(tribe, 'engineering')) {
      actions.push({
        id: 'plant_forest',
        label: 'Plant Forest',
        cost: 5,
        requiresTech: 'engineering',
        unlocked: true,
        affordable: tribe.stars >= 5,
        meetsCriteria: true,
        description: 'Grow a lush Forest for defense cover and Lumber Huts.',
        kind: 'build',
      });
    }

    // Unlocked & unbuilt Special Landmarks (+3 Population, free to place once!)
    const landmarks = getLandmarkStatuses(state, tribeId);
    for (const lm of landmarks) {
      if (lm.unlocked && !lm.built) {
        actions.push({
          id: `build_${lm.def.id}`,
          label: lm.def.name,
          cost: 0,
          popGain: lm.def.popGain,
          unlocked: true,
          affordable: true,
          meetsCriteria: true,
          description: `Special Landmark · +${lm.def.popGain} City Population (Free once unlocked).`,
          kind: 'landmark',
        });
      }
    }
  }

  return actions;
}

function countAdjacentImprovement(
  state: GameState,
  x: number,
  y: number,
  imp: Tile['improvement'],
  tribeId: string,
): number {
  let c = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (inBounds(nx, ny, state.size)) {
        const nt = state.tiles[tileIdx(nx, ny, state.size)];
        if (nt.improvement !== imp) continue;
        // Only count friendly structures owned by this tribe
        const ntCity =
          imp === 'city'
            ? getCityAt(state, nt.index)
            : nt.ownerCityId
              ? state.cities[nt.ownerCityId]
              : null;
        if (ntCity && ntCity.ownerId === tribeId) c++;
      }
    }
  }
  return c;
}

export function performTileAction(
  state: GameState,
  tribeId: string,
  tileIndex: number,
  actionId: string,
): GameState {
  const actions = getTileActions(state, tribeId, tileIndex);
  const action = actions.find((a) => a.id === actionId);
  if (
    !action ||
    !action.unlocked ||
    !action.affordable ||
    action.meetsCriteria === false
  ) {
    return state;
  }

  const next = cloneGameState(state);
  const tile = next.tiles[tileIndex];
  const tribe = next.tribes[tribeId];
  tribe.stars -= action.cost;

  if (action.starGain) {
    tribe.stars += action.starGain;
  }

  let builtLandmarkId: LandmarkId | null = null;
  switch (actionId) {
    case 'harvest_fruit':
    case 'hunt_game':
    case 'harvest_fish':
    case 'whale':
      tile.resource = 'none';
      break;
    case 'build_farm':
      tile.resource = 'none';
      tile.improvement = 'farm';
      break;
    case 'build_mine':
      tile.resource = 'none';
      tile.improvement = 'mine';
      break;
    case 'build_lumber_hut':
      tile.improvement = 'lumber_hut';
      break;
    case 'clear_forest':
      tile.terrain = 'field';
      tile.resource = 'none';
      break;
    case 'plant_forest':
      tile.terrain = 'forest';
      tile.resource = 'none';
      break;
    case 'build_port':
      tile.resource = 'none';
      tile.improvement = 'port';
      break;
    case 'build_road':
      tile.hasRoad = true;
      break;
    case 'build_windmill':
      tile.improvement = 'windmill';
      break;
    case 'build_sawmill':
      tile.improvement = 'sawmill';
      break;
    case 'build_forge':
      tile.improvement = 'forge';
      break;
    case 'build_market':
      tile.improvement = 'market';
      break;
    case 'build_landmark_network':
    case 'build_landmark_wisdom':
    case 'build_landmark_citadel':
    case 'build_landmark_valor':
    case 'build_landmark_eye': {
      const lmId = actionId.replace('build_', '') as LandmarkId;
      tile.improvement = lmId;
      if (!tribe.builtLandmarks) tribe.builtLandmarks = [];
      if (!tribe.builtLandmarks.includes(lmId)) {
        tribe.builtLandmarks.push(lmId);
      }
      builtLandmarkId = lmId;
      break;
    }
  }

  if (action.popGain && tile.ownerCityId) {
    addCityPopulation(next, tile.ownerCityId, action.popGain, tribe.isAI);
  }

  next.lastEvents.push({
    id: nextVisualEventId(),
    kind: builtLandmarkId ? 'levelup' : 'harvest',
    fromX: tile.x,
    fromY: tile.y,
    toX: tile.x,
    toY: tile.y,
    starsDelta: action.starGain ? action.starGain : -action.cost,
    label: builtLandmarkId
      ? `${LANDMARKS[builtLandmarkId].name} (+${action.popGain} Pop)`
      : action.popGain
        ? `+${action.popGain} Pop`
        : action.starGain
          ? `+${action.starGain}★`
          : action.label,
    color: builtLandmarkId ? LANDMARKS[builtLandmarkId].accentHex : '#f59e0b',
  });

  tribe.score = computeTribeScore(next, tribeId);
  return next;
}

export function checkVictoryConditions(state: GameState): void {
  const human = state.tribes[state.humanTribeId];
  if (human.isDefeated) {
    state.defeatState = true;
    return;
  }

  if (
    (state.gameMode === 'domination' || state.gameMode === 'glory') &&
    !state.endlessContinued
  ) {
    const aliveTribes = state.tribeOrder.filter(
      (id) => !state.tribes[id].isDefeated,
    );
    if (aliveTribes.length === 1 && aliveTribes[0] === state.humanTribeId) {
      state.winnerTribeId = state.humanTribeId;
      return;
    }

    // 30-Turn Glory Mode completion after Turn 30 concludes
    if (state.gameMode === 'glory' && state.turn > GLORY_TURN_LIMIT) {
      for (const id of state.tribeOrder) {
        if (!state.tribes[id].isDefeated) {
          state.tribes[id].score = computeTribeScore(state, id);
        }
      }
      const ranked = [...aliveTribes].sort(
        (a, b) => state.tribes[b].score - state.tribes[a].score,
      );
      const leaderId = ranked[0] ?? state.humanTribeId;
      state.winnerTribeId = leaderId;
      if (leaderId !== state.humanTribeId) {
        state.defeatState = true;
      }
    }
  }
}

export function startTribeTurn(state: GameState, tribeId: string): void {
  const tribe = state.tribes[tribeId];
  if (!tribe || tribe.isDefeated) return;
  const income = getTribeIncome(state, tribeId);
  tribe.stars += income;

  // Refresh units & auto-reveal around units
  for (const unit of Object.values(state.units)) {
    if (unit.ownerId === tribeId) {
      unit.hasMoved = false;
      unit.hasAttacked = false;
      unit.hasEscaped = false;
      const vision =
        state.tiles[unit.tileIndex].terrain === 'mountain' ? 2 : 1;
      revealAround(tribe.explored, unit.x, unit.y, state.size, vision);
    }
  }

  tribe.score = computeTribeScore(state, tribeId);
}

function buildSaveSummary(
  slot: SaveSlotIndex,
  state: GameState,
): SaveSlotSummary {
  const human = state.tribes[state.humanTribeId];
  const cities = getTribeCities(state, state.humanTribeId);
  const cap =
    (human?.capitalCityId && state.cities[human.capitalCityId]) || cities[0];
  return {
    slot,
    updatedAt: Date.now(),
    tribeId: human?.tribeId ?? 'solari',
    tribeName: human?.name ?? 'Solari',
    capitalName: cap?.name ?? 'Capital',
    turn: state.turn,
    citiesCount: cities.length,
    stars: human?.stars ?? 0,
    score: human?.score ?? 0,
    mapSize: state.size,
    gameMode: state.gameMode,
  };
}

function migrateLegacySaveIfNeeded(): void {
  try {
    const legacyRaw = localStorage.getItem(LEGACY_SAVE_KEY);
    if (!legacyRaw) return;
    const anySlotExists = ([0, 1, 2] as SaveSlotIndex[]).some(
      (s) => !!localStorage.getItem(`${SAVE_SLOT_PREFIX}${s}`),
    );
    if (!anySlotExists) {
      const parsed = JSON.parse(legacyRaw) as GameState;
      if (parsed && Array.isArray(parsed.tiles) && parsed.tribes) {
        saveGameToSlot(0, parsed);
      }
    }
    localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}

const PACK_TERRAIN: Tile['terrain'][] = [
  'deep_water',
  'shallow_water',
  'field',
  'forest',
  'mountain',
];
const PACK_BIOME: Tile['biome'][] = [
  'solari',
  'nordmark',
  'aurelian',
  'kuroshima',
  'thalassa',
  'ferro',
];
const PACK_RESOURCE: Tile['resource'][] = [
  'none',
  'fruit',
  'game',
  'fish',
  'whales',
  'crop',
  'ore',
];
const PACK_IMPROVEMENT: Tile['improvement'][] = [
  'none',
  'village',
  'city',
  'farm',
  'mine',
  'lumber_hut',
  'port',
  'windmill',
  'sawmill',
  'forge',
  'market',
  'landmark_network',
  'landmark_wisdom',
  'landmark_citadel',
  'landmark_valor',
  'landmark_eye',
  'ruins',
];

function encodeBitString(bits: number[]): string {
  const bytes = new Uint8Array(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) {
    if (bits[i]) bytes[i >> 3] |= 1 << (i & 7);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function decodeBitString(b64: string, length: number): number[] {
  const bin = atob(b64);
  const out = new Array<number>(length).fill(0);
  for (let i = 0; i < length; i++) {
    const byte = bin.charCodeAt(i >> 3) || 0;
    out[i] = (byte >> (i & 7)) & 1;
  }
  return out;
}

/**
 * Compact v2 save encoder (~8x smaller than raw JSON so even 3x 90x90 saves fit easily).
 */
export function serializeGameState(state: GameState): string {
  const cityIdList = Object.keys(state.cities);
  const cityIdToIdx = new Map<string, number>();
  cityIdList.forEach((cid, idx) => cityIdToIdx.set(cid, idx + 1));

  const packedTiles: number[] = new Array(state.tiles.length * 6);
  for (let i = 0; i < state.tiles.length; i++) {
    const t = state.tiles[i];
    const base = i * 6;
    packedTiles[base] = PACK_TERRAIN.indexOf(t.terrain);
    packedTiles[base + 1] = PACK_BIOME.indexOf(t.biome);
    packedTiles[base + 2] = PACK_RESOURCE.indexOf(t.resource);
    packedTiles[base + 3] = PACK_IMPROVEMENT.indexOf(t.improvement);
    packedTiles[base + 4] =
      (t.hasRoad ? 1 : 0) | ((Math.round(t.elevation * 100) & 127) << 1);
    packedTiles[base + 5] = t.ownerCityId
      ? (cityIdToIdx.get(t.ownerCityId) ?? 0)
      : 0;
  }

  const packedTribes: Record<string, unknown> = {};
  for (const [k, tr] of Object.entries(state.tribes)) {
    packedTribes[k] = {
      ...tr,
      explored: encodeBitString(tr.explored),
    };
  }

  return JSON.stringify({
    v: 2,
    id: state.id,
    seed: state.seed,
    turn: state.turn,
    size: state.size,
    mapType: state.mapType,
    gameMode: state.gameMode,
    endlessContinued: state.endlessContinued,
    activeTribeId: state.activeTribeId,
    humanTribeId: state.humanTribeId,
    cityIds: cityIdList,
    tiles: packedTiles,
    cities: state.cities,
    units: state.units,
    tribes: packedTribes,
    tribeOrder: state.tribeOrder,
    pendingUpgrades: state.pendingUpgrades,
    winnerTribeId: state.winnerTribeId,
    defeatState: state.defeatState,
    nextEntityId: state.nextEntityId,
    scoreHistory: state.scoreHistory,
  });
}

export function deserializeGameState(raw: string): GameState | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.tribes) return null;

    if (parsed.v === 2 && Array.isArray(parsed.tiles)) {
      const size = parsed.size as GameState['size'];
      const total = size * size;
      const cityIds: string[] = Array.isArray(parsed.cityIds)
        ? parsed.cityIds
        : [];
      const tiles: Tile[] = new Array(total);
      for (let i = 0; i < total; i++) {
        const base = i * 6;
        const flags = parsed.tiles[base + 4] ?? 0;
        const ownerNum = parsed.tiles[base + 5] ?? 0;
        tiles[i] = {
          index: i,
          x: i % size,
          y: Math.floor(i / size),
          terrain: PACK_TERRAIN[parsed.tiles[base]] ?? 'field',
          biome: PACK_BIOME[parsed.tiles[base + 1]] ?? 'solari',
          resource: PACK_RESOURCE[parsed.tiles[base + 2]] ?? 'none',
          improvement: PACK_IMPROVEMENT[parsed.tiles[base + 3]] ?? 'none',
          hasRoad: (flags & 1) === 1,
          elevation: ((flags >> 1) & 127) / 100,
          ownerCityId: ownerNum > 0 ? (cityIds[ownerNum - 1] ?? null) : null,
        };
      }

      const tribes: Record<string, TribeState> = {};
      for (const [k, v] of Object.entries(parsed.tribes)) {
        const tr = v as TribeState & { explored: string | number[] };
        tribes[k] = {
          ...tr,
          explored:
            typeof tr.explored === 'string'
              ? decodeBitString(tr.explored, total)
              : tr.explored,
          builtLandmarks: tr.builtLandmarks ?? [],
        };
      }

      return {
        id: parsed.id,
        seed: parsed.seed,
        turn: parsed.turn,
        size,
        mapType: parsed.mapType,
        gameMode: parsed.gameMode,
        endlessContinued: !!parsed.endlessContinued,
        activeTribeId: parsed.activeTribeId,
        humanTribeId: parsed.humanTribeId,
        tiles,
        cities: parsed.cities ?? {},
        units: parsed.units ?? {},
        tribes,
        tribeOrder: parsed.tribeOrder ?? Object.keys(tribes),
        pendingUpgrades: parsed.pendingUpgrades ?? [],
        winnerTribeId: parsed.winnerTribeId ?? null,
        defeatState: !!parsed.defeatState,
        nextEntityId: parsed.nextEntityId ?? 1,
        lastEvents: [],
        scoreHistory: parsed.scoreHistory,
      };
    }

    // Backwards-compatible v1 raw JSON save
    if (Array.isArray(parsed.tiles)) {
      return {
        ...(parsed as GameState),
        lastEvents: [],
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveGameToSlot(slot: SaveSlotIndex, state: GameState): boolean {
  try {
    const serialized = serializeGameState(state);
    localStorage.setItem(`${SAVE_SLOT_PREFIX}${slot}`, serialized);
    const summary = buildSaveSummary(slot, state);
    localStorage.setItem(`${SAVE_META_PREFIX}${slot}`, JSON.stringify(summary));
    return true;
  } catch {
    return false;
  }
}

export function loadGameFromSlot(slot: SaveSlotIndex): GameState | null {
  migrateLegacySaveIfNeeded();
  try {
    const raw = localStorage.getItem(`${SAVE_SLOT_PREFIX}${slot}`);
    if (!raw) return null;
    return deserializeGameState(raw);
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slot: SaveSlotIndex): void {
  try {
    localStorage.removeItem(`${SAVE_SLOT_PREFIX}${slot}`);
    localStorage.removeItem(`${SAVE_META_PREFIX}${slot}`);
  } catch {
    // ignore
  }
}

export function listSaveSlots(): (SaveSlotSummary | null)[] {
  migrateLegacySaveIfNeeded();
  const slots: SaveSlotIndex[] = [0, 1, 2];
  return slots.map((slot) => {
    try {
      const metaRaw = localStorage.getItem(`${SAVE_META_PREFIX}${slot}`);
      if (metaRaw) {
        const meta = JSON.parse(metaRaw) as SaveSlotSummary;
        if (meta && typeof meta.turn === 'number' && meta.tribeId) {
          return { ...meta, slot };
        }
      }
      const stateRaw = localStorage.getItem(`${SAVE_SLOT_PREFIX}${slot}`);
      if (!stateRaw) return null;
      const parsed = deserializeGameState(stateRaw);
      if (!parsed) return null;
      const summary = buildSaveSummary(slot, parsed);
      localStorage.setItem(`${SAVE_META_PREFIX}${slot}`, JSON.stringify(summary));
      return summary;
    } catch {
      return null;
    }
  });
}

export function findNextAvailableSaveSlot(): SaveSlotIndex {
  const slots = listSaveSlots();
  for (let i = 0; i < MAX_SAVE_SLOTS; i++) {
    if (!slots[i]) return i as SaveSlotIndex;
  }
  return 0;
}

export function hasTutorialCompleted(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markTutorialCompleted(): void {
  try {
    localStorage.setItem(TUTORIAL_DONE_KEY, '1');
  } catch {
    // ignore
  }
}

// Backwards-compatible aliases targeting slot 0
export function saveGameToStorage(state: GameState): void {
  saveGameToSlot(0, state);
}

export function loadGameFromStorage(): GameState | null {
  return loadGameFromSlot(0);
}

export function hasSavedGame(): boolean {
  return listSaveSlots().some((s) => s !== null);
}

export function clearSavedGame(): void {
  deleteSaveSlot(0);
}

