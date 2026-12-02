import { TECH_LIST, TRAINABLE_UNITS, UNITS } from './data';
import {
  attackUnit,
  canCaptureAt,
  canResearchTech,
  captureSettlement,
  checkVictoryConditions,
  cloneGameState,
  computeCombatForecast,
  computeTribeScore,
  getAttackableTargets,
  getCityUnitCap,
  getCityUnitCount,
  getReachableTiles,
  getTileActions,
  getTribeCities,
  getTribeUnits,
  getUnitAt,
  getUnitTrainCost,
  hasTech,
  healUnit,
  moveUnit,
  performTileAction,
  researchTech,
  startTribeTurn,
  trainUnit,
  upgradeBoatToBattleship,
} from './engine';
import { GameState, TechId, UnitType, VisualEvent } from './types';

export function runAllAITurns(state: GameState): GameState {
  let current = cloneGameState(state);
  const collectedEvents: VisualEvent[] = [];

  for (const tribeId of current.tribeOrder) {
    if (tribeId === current.humanTribeId) continue;
    const tribe = current.tribes[tribeId];
    if (!tribe || tribe.isDefeated) continue;

    startTribeTurn(current, tribeId);
    const result = runSingleAITurn(current, tribeId);
    current = result.state;
    collectedEvents.push(...result.events);
  }

  // Advance round counter and start human turn
  current.turn += 1;
  current.activeTribeId = current.humanTribeId;
  startTribeTurn(current, current.humanTribeId);

  // Record Empire Score History for post-match growth chart
  if (!current.scoreHistory) current.scoreHistory = {};
  for (const tid of current.tribeOrder) {
    const tr = current.tribes[tid];
    if (!tr) continue;
    if (!tr.isDefeated) {
      tr.score = computeTribeScore(current, tid);
    }
    if (!current.scoreHistory[tid]) current.scoreHistory[tid] = [];
    current.scoreHistory[tid].push(tr.isDefeated ? 0 : tr.score);
  }

  // Check Domination / 30-Turn Glory victory conditions at round transition
  checkVictoryConditions(current);

  // Only surface AI visual events that occurred on tiles explored by the human player
  const humanExplored = current.tribes[current.humanTribeId].explored;
  current.lastEvents = collectedEvents.filter((ev) => {
    const idxTo = ev.toY * current.size + ev.toX;
    const idxFrom = ev.fromY * current.size + ev.fromX;
    return humanExplored[idxTo] === 1 || humanExplored[idxFrom] === 1;
  });

  return current;
}

/** Deterministic seeded pseudo-random in [0, 1) so replaying a seed yields reproducible AI turns */
function aiRand(
  seed: number,
  turn: number,
  tribeId: string,
  salt: number,
): number {
  let h = (seed ^ (turn * 374761393) ^ (salt * 668265263)) >>> 0;
  for (let i = 0; i < tribeId.length; i++) {
    h = Math.imul(h ^ tribeId.charCodeAt(i), 2246822519) >>> 0;
  }
  h ^= h >>> 15;
  h = Math.imul(h, 3266489917) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function runSingleAITurn(
  initialState: GameState,
  tribeId: string,
): { state: GameState; events: VisualEvent[] } {
  let state = initialState;
  const events: VisualEvent[] = [];
  const tribe = state.tribes[tribeId];
  const diff = tribe.aiDifficulty;
  let randSalt = 1;
  const nextRand = () => aiRand(state.seed, state.turn, tribeId, randSalt++);

  // Honest difficulty scaling across economy, tech, and military tempo
  const economyChance = diff === 'easy' ? 0.55 : diff === 'normal' ? 0.88 : 1.0;
  const techPriorityBudget = diff === 'hard' ? 2 : 1;
  const maxUnitsTrainedPerTurn =
    diff === 'easy' ? 1 : diff === 'normal' ? 3 : 6;
  let unitsTrainedThisTurn = 0;

  // 1. Capture any neutral villages or enemy cities units are already standing on
  for (const unit of getTribeUnits(state, tribeId)) {
    if (canCaptureAt(state, unit.id)) {
      state = captureSettlement(state, unit.id);
      events.push(...state.lastEvents);
    }
  }

  // 1b. Harvest any explored neutral/owned Whales immediately when Navigation is unlocked (+10★)
  if (hasTech(state.tribes[tribeId], 'navigation')) {
    const explored = state.tribes[tribeId].explored;
    for (let i = 0; i < state.tiles.length; i++) {
      const t = state.tiles[i];
      if (t.resource === 'whales' && explored[i]) {
        const ownerCity = t.ownerCityId ? state.cities[t.ownerCityId] : null;
        if (!ownerCity || ownerCity.ownerId === tribeId) {
          state = performTileAction(state, tribeId, i, 'whale');
          events.push(...state.lastEvents);
        }
      }
    }
  }

  // Helper: pick an elite-aware, diverse unit for an open city
  const pickUnitForCity = (
    curState: GameState,
    availableStars: number,
  ): UnitType | null => {
    const curTribe = curState.tribes[tribeId];
    const trainable = TRAINABLE_UNITS.filter(
      (u) =>
        (!u.techRequired || hasTech(curTribe, u.techRequired)) &&
        availableStars >= getUnitTrainCost(curTribe, u.type),
    );
    if (trainable.length === 0) return null;

    const myUnits = getTribeUnits(curState, tribeId);
    const countOf = (t: UnitType) => myUnits.filter((u) => u.type === t).length;
    const totalUnits = myUnits.length;

    // Easy AI sticks mostly to lighter troops so beginners aren't overwhelmed
    if (diff === 'easy') {
      const easyOrder: UnitType[] = ['rider', 'archer', 'defender', 'warrior'];
      for (const p of easyOrder) {
        if (trainable.some((t) => t.type === p)) {
          if (p === 'archer' && countOf('archer') >= 2) continue;
          if (p === 'defender' && countOf('defender') >= 2) continue;
          return p;
        }
      }
      return trainable[0].type;
    }

    // Normal & Hard build combined-arms armies (Knights, Catapults, Swordsmen, Archers, Defenders, Riders)
    const candidates: { type: UnitType; weight: number }[] = [];
    for (const u of trainable) {
      let w = u.cost * 2.2;
      if (u.type === 'knight') {
        w = diff === 'hard' ? 30 : 20;
        if (countOf('knight') >= 3) w -= 10;
      } else if (u.type === 'catapult') {
        w = diff === 'hard' ? 24 : 16;
        if (countOf('catapult') >= Math.max(1, Math.floor(totalUnits / 4))) {
          w -= 14;
        }
      } else if (u.type === 'swordsman') {
        w = 23 - countOf('swordsman') * 1.5;
      } else if (u.type === 'archer') {
        w = 17 - countOf('archer') * 2.5;
      } else if (u.type === 'defender') {
        w = 15 - countOf('defender') * 2.5;
      } else if (u.type === 'rider') {
        w = totalUnits < 3 ? 20 : 14 - countOf('rider') * 2;
      } else if (u.type === 'warrior') {
        w = totalUnits < 2 ? 12 : 4;
      }
      w += nextRand() * 3.5;
      candidates.push({ type: u.type, weight: w });
    }

    candidates.sort((a, b) => b.weight - a.weight);
    return candidates[0]?.type ?? null;
  };

  // Compute protected military star reserve so Normal/Hard AI doesn't starve unit training & Battleships
  const openCitiesCount = getTribeCities(state, tribeId).filter(
    (c) =>
      !getUnitAt(state, c.tileIndex) &&
      getCityUnitCount(state, c.id) < getCityUnitCap(state, c),
  ).length;
  const hasUpgradeableBoat =
    diff !== 'easy' &&
    hasTech(state.tribes[tribeId], 'navigation') &&
    getTribeUnits(state, tribeId).some((u) => u.type === 'boat');

  let militaryReserve = 0;
  if (diff === 'hard') {
    if (hasUpgradeableBoat) militaryReserve = Math.max(militaryReserve, 10);
    if (openCitiesCount > 0) {
      const wantsElite =
        hasTech(state.tribes[tribeId], 'chivalry') ||
        hasTech(state.tribes[tribeId], 'mathematics');
      const wantsMid =
        hasTech(state.tribes[tribeId], 'smithery') ||
        hasTech(state.tribes[tribeId], 'archery') ||
        hasTech(state.tribes[tribeId], 'shields');
      militaryReserve = Math.max(
        militaryReserve,
        wantsElite ? 8 : wantsMid ? 5 : 3,
      );
    }
  } else if (diff === 'normal') {
    if (hasUpgradeableBoat) militaryReserve = Math.max(militaryReserve, 10);
    if (openCitiesCount > 0) {
      const wantsMid =
        hasTech(state.tribes[tribeId], 'smithery') ||
        hasTech(state.tribes[tribeId], 'archery') ||
        hasTech(state.tribes[tribeId], 'shields');
      militaryReserve = Math.max(militaryReserve, wantsMid ? 5 : 3);
    }
  }

  // 2. Research valuable technologies (respecting military reserve when army is small)
  for (let attempt = 0; attempt < techPriorityBudget; attempt++) {
    const curTribe = state.tribes[tribeId];
    const available = TECH_LIST.filter((t) =>
      canResearchTech(state, tribeId, t.id),
    );
    if (available.length === 0) break;

    const scored = available.map((tech) => {
      let score = 10 - tech.tier * 2;
      if (tech.id === 'riding' || tech.id === 'archery' || tech.id === 'smithery') {
        score += 9;
      }
      if (tech.id === 'chivalry' || tech.id === 'shields' || tech.id === 'sailing') {
        score += 7;
      }
      if (tech.id === 'organization' || tech.id === 'hunting' || tech.id === 'farming' || tech.id === 'mining') {
        score += 8;
      }
      if (tech.id === 'navigation' && state.mapType === 'archipelago') {
        score += 12;
      }
      if (hasMatchingResource(state, tribeId, tech.id)) score += 10;
      return { tech, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const pick = scored[0];
    const unitCount = getTribeUnits(state, tribeId).length;
    const minStarsAfterTech = unitCount < 2 ? 2 : 0;
    if (
      pick &&
      curTribe.stars >= 5 + minStarsAfterTech &&
      nextRand() < economyChance
    ) {
      state = researchTech(state, tribeId, pick.tech.id);
    }
  }

  // 3. Upgrade Boats to Battleships & train priority combined-arms units BEFORE burning leftover Stars on tiles
  if (diff !== 'easy' && hasTech(state.tribes[tribeId], 'navigation')) {
    for (const u of getTribeUnits(state, tribeId)) {
      if (u.type === 'boat' && state.tribes[tribeId].stars >= 10) {
        state = upgradeBoatToBattleship(state, u.id);
        events.push(...state.lastEvents);
      }
    }
  }

  if (diff !== 'easy') {
    for (const city of getTribeCities(state, tribeId)) {
      if (unitsTrainedThisTurn >= maxUnitsTrainedPerTurn) break;
      if (getUnitAt(state, city.tileIndex)) continue;
      if (getCityUnitCount(state, city.id) >= getCityUnitCap(state, city)) {
        continue;
      }
      const curStars = state.tribes[tribeId].stars;
      const chosen = pickUnitForCity(state, curStars);
      if (chosen && (UNITS[chosen].cost >= 3 || chosen === 'rider')) {
        state = trainUnit(state, city.id, chosen);
        unitsTrainedThisTurn++;
      }
    }
  }

  // 4. Harvest resources & build improvements in owned cities (with smart Port cap & strategic Roads)
  const myCities = getTribeCities(state, tribeId);
  let roadsBuiltThisTurn = 0;
  for (const city of myCities) {
    const r = city.borderRadius;
    let cityPorts = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = city.x + dx;
        const ny = city.y + dy;
        if (nx < 0 || ny < 0 || nx >= state.size || ny >= state.size) continue;
        const t = state.tiles[ny * state.size + nx];
        if (t.ownerCityId === city.id && t.improvement === 'port') cityPorts++;
      }
    }

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = city.x + dx;
        const ny = city.y + dy;
        if (nx < 0 || ny < 0 || nx >= state.size || ny >= state.size) continue;
        const idx = ny * state.size + nx;
        const curStars = state.tribes[tribeId].stars;
        const actions = getTileActions(state, tribeId, idx).filter((a) => {
          if (!a.unlocked || !a.affordable || a.meetsCriteria === false) {
            return false;
          }
          if (a.id === 'clear_forest' || a.id === 'plant_forest') return false;
          if (a.id === 'build_port' && cityPorts >= 2) return false;
          // Preserve military reserve if we haven't trained yet and have open cities
          if (
            a.cost > 0 &&
            unitsTrainedThisTurn === 0 &&
            openCitiesCount > 0 &&
            curStars - a.cost < militaryReserve
          ) {
            return false;
          }
          if (a.id === 'build_road') {
            if (
              roadsBuiltThisTurn >= 1 ||
              myCities.length < 2 ||
              curStars < 7
            ) {
              return false;
            }
            let connects = false;
            for (let rdy = -1; rdy <= 1 && !connects; rdy++) {
              for (let rdx = -1; rdx <= 1 && !connects; rdx++) {
                if (rdx === 0 && rdy === 0) continue;
                const rx = nx + rdx;
                const ry = ny + rdy;
                if (rx < 0 || ry < 0 || rx >= state.size || ry >= state.size) continue;
                const rt = state.tiles[ry * state.size + rx];
                if (rt.hasRoad || rt.improvement === 'city') connects = true;
              }
            }
            return connects;
          }
          return true;
        });
        if (actions.length > 0 && nextRand() < economyChance) {
          actions.sort((a, b) => (b.popGain ?? 0) - (a.popGain ?? 0));
          const chosenId = actions[0].id;
          state = performTileAction(state, tribeId, idx, chosenId);
          if (chosenId === 'build_port') cityPorts++;
          if (chosenId === 'build_road') roadsBuiltThisTurn++;
          events.push(...state.lastEvents);
        }
      }
    }
  }

  // 5. Move and fight with all units
  const unitIds = getTribeUnits(state, tribeId).map((u) => u.id);
  for (const uid of unitIds) {
    let unit = state.units[uid];
    if (!unit) continue;

    // Upgrade newly embarked boat to battleship on Hard/Normal if rich
    if (
      unit.type === 'boat' &&
      diff !== 'easy' &&
      hasTech(state.tribes[tribeId], 'navigation') &&
      state.tribes[tribeId].stars >= 10
    ) {
      state = upgradeBoatToBattleship(state, uid);
      events.push(...state.lastEvents);
      unit = state.units[uid];
      if (!unit) continue;
    }

    // Heal critically wounded units if safe (Normal & Hard)
    if (
      diff !== 'easy' &&
      unit.hp <= Math.floor(unit.maxHp * 0.4) &&
      !unit.hasMoved
    ) {
      const immediateTargets = getAttackableTargets(state, uid);
      if (immediateTargets.length === 0) {
        state = healUnit(state, uid);
        continue;
      }
    }

    // Try attacking first if a favorable kill is already in range
    const preTargets = getAttackableTargets(state, uid);
    const bestPre = pickBestTarget(state, uid, preTargets, diff);
    if (bestPre && bestPre.isKill) {
      state = attackUnit(state, uid, bestPre.tileIndex);
      events.push(...state.lastEvents);
      unit = state.units[uid];
      if (!unit) continue;
    }

    // Move toward best objective (village > enemy city > enemy unit > fog)
    if (!unit.hasMoved) {
      const reachable = getReachableTiles(state, uid);
      if (reachable.length > 0) {
        const bestTile = pickBestMoveTile(state, uid, reachable);
        if (bestTile !== null) {
          state = moveUnit(state, uid, bestTile);
          events.push(...state.lastEvents);
          unit = state.units[uid];
          if (!unit) continue;
        }
      }
    }

    // Attack after moving (supporting Knight Persist chain attacks!)
    let chainGuard = 0;
    while (unit && !unit.hasAttacked && chainGuard < 5) {
      chainGuard++;
      const postTargets = getAttackableTargets(state, uid);
      const bestPost = pickBestTarget(state, uid, postTargets, diff);
      if (!bestPost) break;
      state = attackUnit(state, uid, bestPost.tileIndex);
      events.push(...state.lastEvents);
      unit = state.units[uid];
    }
  }

  // 6. Train reinforcements in any remaining open cities (now open after units marched out!)
  for (const city of getTribeCities(state, tribeId)) {
    if (unitsTrainedThisTurn >= maxUnitsTrainedPerTurn) break;
    if (getUnitAt(state, city.tileIndex)) continue;
    if (getCityUnitCount(state, city.id) >= getCityUnitCap(state, city)) {
      continue;
    }

    const curStars = state.tribes[tribeId].stars;
    const chosen = pickUnitForCity(state, curStars);
    if (!chosen) continue;

    // Easy AI occasionally skips extra recruitment so early pressure stays gentle
    if (diff === 'easy' && getTribeUnits(state, tribeId).length >= 3 && nextRand() < 0.5) {
      continue;
    }

    state = trainUnit(state, city.id, chosen);
    unitsTrainedThisTurn++;
  }

  return { state, events };
}

function hasMatchingResource(
  state: GameState,
  tribeId: string,
  techId: TechId,
): boolean {
  const cities = getTribeCities(state, tribeId);
  const ownedIds = new Set(cities.map((c) => c.id));
  for (const t of state.tiles) {
    if (!t.ownerCityId || !ownedIds.has(t.ownerCityId)) continue;
    if (techId === 'organization' && t.resource === 'fruit') return true;
    if (techId === 'hunting' && t.resource === 'game') return true;
    if (techId === 'fishing' && t.resource === 'fish') return true;
    if (techId === 'farming' && t.resource === 'crop') return true;
    if (techId === 'mining' && t.resource === 'ore') return true;
  }
  return false;
}

function pickBestTarget(
  state: GameState,
  attackerId: string,
  targetTiles: number[],
  diff: 'easy' | 'normal' | 'hard',
): { tileIndex: number; score: number; isKill: boolean } | null {
  const atk = state.units[attackerId];
  let best: { tileIndex: number; score: number; isKill: boolean } | null = null;
  for (const tIdx of targetTiles) {
    const def = getUnitAt(state, tIdx);
    if (!def) continue;
    const fc = computeCombatForecast(state, attackerId, def.id);
    if (!fc) continue;

    const onEnemyCity = state.tiles[tIdx].improvement === 'city';
    let score = fc.attackerDamageDealt * 2 - fc.defenderDamageDealt * 1.5;
    if (!fc.defenderSurvives) score += 25;
    if (!fc.attackerSurvives && fc.defenderSurvives) score -= 35;
    if (onEnemyCity) score += 12;

    // Count nearby friendly units supporting a city siege so Hard AI commits to cracking fortified capitals
    let siegeSupport = 0;
    if (onEnemyCity && atk) {
      for (const ally of Object.values(state.units)) {
        if (ally.ownerId === atk.ownerId && ally.id !== atk.id) {
          if (Math.max(Math.abs(ally.x - def.x), Math.abs(ally.y - def.y)) <= 2) {
            siegeSupport++;
          }
        }
      }
      if (siegeSupport >= 1) score += 6;
    }

    // Hard AI avoids suicidal open-field trades, but presses coordinated city sieges
    const tradeFloor = onEnemyCity && siegeSupport >= 1 ? -12 : -4;
    if (diff === 'hard' && score < tradeFloor) continue;
    if (!best || score > best.score) {
      best = { tileIndex: tIdx, score, isKill: !fc.defenderSurvives };
    }
  }
  return best;
}

function pickBestMoveTile(
  state: GameState,
  unitId: string,
  reachable: number[],
): number | null {
  const unit = state.units[unitId];
  const tribe = state.tribes[unit.ownerId];
  const def = UNITS[unit.type];

  // Gather candidate targets across map
  const objectives: { x: number; y: number; weight: number }[] = [];
  const enemyUnits: { x: number; y: number }[] = [];
  let hasNearbyLandObjective = false;

  for (const city of Object.values(state.cities)) {
    // Respect Fog of War: AI only targets enemy cities it has actually explored
    if (city.ownerId !== unit.ownerId && tribe.explored[city.tileIndex]) {
      objectives.push({
        x: city.x,
        y: city.y,
        weight: city.isCapital ? 45 : 32,
      });
      if (Math.max(Math.abs(city.x - unit.x), Math.abs(city.y - unit.y)) <= 4) {
        hasNearbyLandObjective = true;
      }
    }
  }

  // Sample neutral villages & Ancient Ruins
  for (let i = 0; i < state.tiles.length; i++) {
    const t = state.tiles[i];
    if (!tribe.explored[i]) continue;
    if (t.improvement === 'village') {
      objectives.push({ x: t.x, y: t.y, weight: 38 });
      if (Math.max(Math.abs(t.x - unit.x), Math.abs(t.y - unit.y)) <= 4) {
        hasNearbyLandObjective = true;
      }
    } else if (t.improvement === 'ruins') {
      objectives.push({ x: t.x, y: t.y, weight: 42 });
      if (Math.max(Math.abs(t.x - unit.x), Math.abs(t.y - unit.y)) <= 4) {
        hasNearbyLandObjective = true;
      }
    }
  }

  for (const other of Object.values(state.units)) {
    if (other.ownerId !== unit.ownerId && tribe.explored[other.tileIndex]) {
      objectives.push({ x: other.x, y: other.y, weight: 22 });
      enemyUnits.push({ x: other.x, y: other.y });
    }
  }

  const canEmbark = !def.isNaval && hasTech(tribe, 'sailing');

  let bestIdx: number | null = null;
  let bestScore = -1e9;

  for (const rIdx of reachable) {
    const t = state.tiles[rIdx];
    let score = 0;

    // Immediate village, Ancient Ruins, or enemy city capture priority!
    if (t.improvement === 'ruins') {
      score += 135;
    } else if (t.improvement === 'village') {
      score += 120;
    } else if (t.improvement === 'city') {
      const c = Object.values(state.cities).find((ct) => ct.tileIndex === rIdx);
      if (c && c.ownerId !== unit.ownerId) score += 160;
    }

    // Archipelago / Overseas Port Embarkation: encourage land units to board Boats when island is cleared!
    if (
      canEmbark &&
      t.improvement === 'port' &&
      t.terrain === 'shallow_water'
    ) {
      if (!hasNearbyLandObjective) {
        score += state.mapType === 'archipelago' ? 32 : 16;
      } else if (state.mapType === 'archipelago') {
        score += 10;
      }
    }

    // Fog exploration reward
    let newlyRevealed = 0;
    const vr = t.terrain === 'mountain' ? 2 : 1;
    for (let dy = -vr; dy <= vr; dy++) {
      for (let dx = -vr; dx <= vr; dx++) {
        const nx = t.x + dx;
        const ny = t.y + dy;
        if (nx >= 0 && ny >= 0 && nx < state.size && ny < state.size) {
          if (!tribe.explored[ny * state.size + nx]) newlyRevealed++;
        }
      }
    }
    score += newlyRevealed * 5.5;

    // Move closer to best objective
    let bestObjPull = 0;
    for (const obj of objectives) {
      const dist = Math.hypot(t.x - obj.x, t.y - obj.y);
      const pull = obj.weight / (dist + 1.2);
      if (pull > bestObjPull) bestObjPull = pull;
    }
    score += bestObjPull * 2.4;

    // Smart Ranged / Catapult kiting: hold optimal firing distance (2..range) & avoid stepping into melee!
    if (def.range >= 2 && !def.isNaval) {
      let minEnemyCheb = 999;
      for (const e of enemyUnits) {
        const ch = Math.max(Math.abs(t.x - e.x), Math.abs(t.y - e.y));
        if (ch < minEnemyCheb) minEnemyCheb = ch;
      }
      const effRange =
        tribe.tribeId === 'kuroshima' && t.terrain === 'mountain'
          ? def.range + 1
          : def.range;
      if (minEnemyCheb === 1) {
        score -= unit.type === 'catapult' ? 28 : 13;
      } else if (minEnemyCheb >= 2 && minEnemyCheb <= effRange) {
        score += unit.type === 'catapult' ? 22 : 16;
      }
      if (t.terrain === 'forest') score += 3;
      if (tribe.tribeId === 'kuroshima' && t.terrain === 'mountain') score += 6;
    }

    // Small deterministic tiebreaker
    score += ((rIdx * 2654435761) % 100) * 0.01;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = rIdx;
    }
  }

  return bestIdx;
}
