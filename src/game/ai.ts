import { TECH_LIST, TRAINABLE_UNITS, UNITS } from './data';
import {
  attackUnit,
  canCaptureAt,
  canResearchTech,
  captureSettlement,
  cloneGameState,
  computeCombatForecast,
  getAttackableTargets,
  getCityUnitCap,
  getCityUnitCount,
  getReachableTiles,
  getTileActions,
  getTribeCities,
  getTribeUnits,
  getUnitAt,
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

  // Only surface AI visual events that occurred on tiles explored by the human player
  const humanExplored = current.tribes[current.humanTribeId].explored;
  current.lastEvents = collectedEvents.filter((ev) => {
    const idxTo = ev.toY * current.size + ev.toX;
    const idxFrom = ev.fromY * current.size + ev.fromX;
    return humanExplored[idxTo] === 1 || humanExplored[idxFrom] === 1;
  });

  return current;
}

function runSingleAITurn(
  initialState: GameState,
  tribeId: string,
): { state: GameState; events: VisualEvent[] } {
  let state = initialState;
  const events: VisualEvent[] = [];
  const tribe = state.tribes[tribeId];
  const diff = tribe.aiDifficulty;

  // Difficulty throttling: Easy AI occasionally skips economy/tech optimization
  const economyChance = diff === 'easy' ? 0.55 : diff === 'normal' ? 0.85 : 1.0;
  const techPriorityBudget = diff === 'hard' ? 2 : 1;

  // 1. Capture any neutral villages or enemy cities units are already standing on
  for (const unit of getTribeUnits(state, tribeId)) {
    if (canCaptureAt(state, unit.id)) {
      state = captureSettlement(state, unit.id);
      events.push(...state.lastEvents);
    }
  }

  // 2. Research valuable technologies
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
      // Slight bonus if we already have resources inside borders matching this tech
      if (hasMatchingResource(state, tribeId, tech.id)) score += 10;
      return { tech, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const pick = scored[0];
    if (pick && curTribe.stars >= 5 && Math.random() < economyChance) {
      state = researchTech(state, tribeId, pick.tech.id);
    }
  }

  // 3. Harvest resources & build improvements in owned cities
  const myCities = getTribeCities(state, tribeId);
  for (const city of myCities) {
    const r = city.borderRadius;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const nx = city.x + dx;
        const ny = city.y + dy;
        if (nx < 0 || ny < 0 || nx >= state.size || ny >= state.size) continue;
        const idx = ny * state.size + nx;
        const actions = getTileActions(state, tribeId, idx).filter(
          (a) =>
            a.unlocked &&
            a.affordable &&
            a.meetsCriteria !== false &&
            a.id !== 'clear_forest' &&
            a.id !== 'build_road',
        );
        if (actions.length > 0 && Math.random() < economyChance) {
          actions.sort((a, b) => (b.popGain ?? 0) - (a.popGain ?? 0));
          state = performTileAction(state, tribeId, idx, actions[0].id);
          events.push(...state.lastEvents);
        }
      }
    }
  }

  // 4. Move and fight with all units
  const unitIds = getTribeUnits(state, tribeId).map((u) => u.id);
  for (const uid of unitIds) {
    let unit = state.units[uid];
    if (!unit) continue;

    // Upgrade boat to battleship on Hard/Normal if rich
    if (
      unit.type === 'boat' &&
      diff !== 'easy' &&
      hasTech(state.tribes[tribeId], 'navigation') &&
      state.tribes[tribeId].stars >= 14
    ) {
      state = upgradeBoatToBattleship(state, uid);
      events.push(...state.lastEvents);
      unit = state.units[uid];
      if (!unit) continue;
    }

    // Heal critically wounded units if safe
    if (unit.hp <= Math.floor(unit.maxHp * 0.4) && !unit.hasMoved) {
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

  // 5. Train new units in open cities respecting population cap
  for (const city of getTribeCities(state, tribeId)) {
    if (getUnitAt(state, city.tileIndex)) continue;
    if (getCityUnitCount(state, city.id) >= getCityUnitCap(state, city)) {
      continue;
    }

    const curTribe = state.tribes[tribeId];
    const trainable = TRAINABLE_UNITS.filter(
      (u) =>
        (!u.techRequired || hasTech(curTribe, u.techRequired)) &&
        curTribe.stars >= u.cost,
    );
    if (trainable.length === 0) continue;

    // Pick strong unit mix based on stars & preference
    const preferredOrder: UnitType[] =
      diff === 'hard'
        ? ['knight', 'swordsman', 'catapult', 'defender', 'rider', 'archer', 'warrior']
        : ['swordsman', 'rider', 'archer', 'defender', 'warrior'];

    let chosen: UnitType = trainable[0].type;
    for (const p of preferredOrder) {
      if (trainable.some((t) => t.type === p)) {
        chosen = p;
        break;
      }
    }
    state = trainUnit(state, city.id, chosen);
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
  let best: { tileIndex: number; score: number; isKill: boolean } | null = null;
  for (const tIdx of targetTiles) {
    const def = getUnitAt(state, tIdx);
    if (!def) continue;
    const fc = computeCombatForecast(state, attackerId, def.id);
    if (!fc) continue;

    let score = fc.attackerDamageDealt * 2 - fc.defenderDamageDealt * 1.5;
    if (!fc.defenderSurvives) score += 25;
    if (!fc.attackerSurvives && fc.defenderSurvives) score -= 35;
    if (state.tiles[tIdx].improvement === 'city') score += 8;

    // Hard AI avoids suicidal trades
    if (diff === 'hard' && score < -4) continue;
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

  for (const city of Object.values(state.cities)) {
    if (city.ownerId !== unit.ownerId) {
      objectives.push({
        x: city.x,
        y: city.y,
        weight: city.isCapital ? 45 : 32,
      });
    }
  }

  // Sample neutral villages & enemies
  for (let i = 0; i < state.tiles.length; i++) {
    const t = state.tiles[i];
    if (t.improvement === 'village' && tribe.explored[i]) {
      objectives.push({ x: t.x, y: t.y, weight: 38 });
    }
  }

  for (const other of Object.values(state.units)) {
    if (other.ownerId !== unit.ownerId && tribe.explored[other.tileIndex]) {
      objectives.push({ x: other.x, y: other.y, weight: 22 });
    }
  }

  let bestIdx: number | null = null;
  let bestScore = -1e9;

  for (const rIdx of reachable) {
    const t = state.tiles[rIdx];
    let score = 0;

    // Immediate village or enemy city capture priority!
    if (t.improvement === 'village') {
      score += 120;
    } else if (t.improvement === 'city') {
      const c = Object.values(state.cities).find((ct) => ct.tileIndex === rIdx);
      if (c && c.ownerId !== unit.ownerId) score += 160;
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

    // Ranged units like staying 2 tiles from enemies rather than adjacent
    if (def.range >= 2 && t.terrain === 'forest') score += 3;

    // Small deterministic tiebreaker
    score += ((rIdx * 2654435761) % 100) * 0.01;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = rIdx;
    }
  }

  return bestIdx;
}
