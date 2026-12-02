import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { CityUpgradeModal } from './components/CityUpgradeModal';
import {
  BattleshipDisembarkPrompt,
  GameHUD,
  TurnSummaryBanner,
} from './components/GameHUD';
import { LandmarksModal } from './components/LandmarksModal';
import { MatchSetupModal } from './components/MatchSetupModal';
import { RivalsModal } from './components/RivalsModal';
import { TechTreeModal } from './components/TechTreeModal';
import { TitleScreen } from './components/TitleScreen';
import {
  TutorialOverlay,
  TutorialStepProgress,
} from './components/TutorialOverlay';
import { VictoryModal } from './components/VictoryModal';
import { runAllAITurns } from './game/ai';
import { UNITS } from './game/data';
import {
  attackUnit,
  canUnitAct,
  captureSettlement,
  cloneGameState,
  computeCombatForecast,
  deleteSaveSlot,
  disbandUnit,
  findNextAvailableSaveSlot,
  getAttackableTargets,
  getCityAt,
  getReachableTiles,
  getTribeIncome,
  getTribeUnits,
  getUnitAt,
  hasTutorialCompleted,
  healUnit,
  listSaveSlots,
  loadGameFromSlot,
  markTutorialCompleted,
  moveUnit,
  performTileAction,
  researchTech,
  resolveCityUpgrade,
  saveGameToSlot,
  trainUnit,
  upgradeBoatToBattleship,
} from './game/engine';
import { generateMatch, generateTutorialMatch } from './game/mapGen';
import {
  CityUpgradeRewardId,
  CombatForecast,
  GameState,
  MatchConfig,
  SaveSlotIndex,
  SaveSlotSummary,
  TechId,
  UnitType,
} from './game/types';
import {
  DioramaEngine,
  ProjectedCityBadge,
  ProjectedFloatText,
  ProjectedUnitBadge,
} from './three/DioramaEngine';

const EMPTY_TUTORIAL_PROGRESS: TutorialStepProgress = {
  selectedUnit: false,
  movedUnit: false,
  harvestedResource: false,
  interactedCity: false,
  openedTechTree: false,
  endedTurn: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DioramaEngine | null>(null);

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [saveSlots, setSaveSlots] = useState<(SaveSlotSummary | null)[]>(() =>
    listSaveSlots(),
  );
  const [activeSaveSlot, setActiveSaveSlot] = useState<SaveSlotIndex | null>(
    null,
  );
  const [setupTargetSlot, setSetupTargetSlot] = useState<SaveSlotIndex>(() =>
    findNextAvailableSaveSlot(),
  );
  const [showSetup, setShowSetup] = useState(false);
  const [showTechTree, setShowTechTree] = useState(false);
  const [showLandmarks, setShowLandmarks] = useState(false);
  const [showRivals, setShowRivals] = useState(false);
  const [selectedTile, setSelectedTile] = useState<number | null>(null);
  const [hoveredTile, setHoveredTile] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);

  // UX feedback banners, Undo snapshot, and Battleship disembark guard
  const [turnSummary, setTurnSummary] = useState<TurnSummaryBanner | null>(null);
  const [saveWarning, setSaveWarning] = useState<string | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<{
    state: GameState;
    selectedTile: number | null;
  } | null>(null);
  const [battleshipDisembarkPrompt, setBattleshipDisembarkPrompt] =
    useState<BattleshipDisembarkPrompt | null>(null);

  // Interactive Guided Tutorial state
  const [tutorialActive, setTutorialActive] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [tutorialProgress, setTutorialProgress] =
    useState<TutorialStepProgress>(EMPTY_TUTORIAL_PROGRESS);
  const [tutorialCompleted, setTutorialCompleted] = useState(() =>
    hasTutorialCompleted(),
  );

  // 3D-to-screen projected DOM labels
  const [cityBadges, setCityBadges] = useState<ProjectedCityBadge[]>([]);
  const [unitBadges, setUnitBadges] = useState<ProjectedUnitBadge[]>([]);
  const [floatTexts, setFloatTexts] = useState<ProjectedFloatText[]>([]);

  // Refs for latest state inside Three.js pointer callbacks (avoids tearing down WebGL)
  const stateRef = useRef<GameState | null>(null);
  const selectedTileRef = useRef<number | null>(null);
  const moveTilesRef = useRef<number[]>([]);
  const attackTilesRef = useRef<number[]>([]);
  const activeSaveSlotRef = useRef<SaveSlotIndex | null>(null);

  stateRef.current = gameState;
  selectedTileRef.current = selectedTile;
  activeSaveSlotRef.current = activeSaveSlot;

  // Derived movement & attack highlights for currently selected friendly unit
  const { moveTiles, attackTiles, selectedUnit } = useMemo(() => {
    if (!gameState || selectedTile === null) {
      return {
        moveTiles: [] as number[],
        attackTiles: [] as number[],
        selectedUnit: null,
      };
    }
    const unit = getUnitAt(gameState, selectedTile);
    if (!unit || unit.ownerId !== gameState.humanTribeId) {
      return {
        moveTiles: [] as number[],
        attackTiles: [] as number[],
        selectedUnit: null,
      };
    }
    return {
      moveTiles: getReachableTiles(gameState, unit.id),
      attackTiles: getAttackableTargets(gameState, unit.id),
      selectedUnit: unit,
    };
  }, [gameState, selectedTile]);

  moveTilesRef.current = moveTiles;
  attackTilesRef.current = attackTiles;

  // Respective village/city highlight when interacting with (selecting or hovering) any owned tile
  const { highlightedCityId, tetherFromTile } = useMemo(() => {
    if (!gameState) {
      return { highlightedCityId: null, tetherFromTile: null };
    }
    const explored = gameState.tribes[gameState.humanTribeId].explored;

    if (selectedTile !== null && explored[selectedTile]) {
      const st = gameState.tiles[selectedTile];
      if (st?.ownerCityId && gameState.cities[st.ownerCityId]) {
        return {
          highlightedCityId: st.ownerCityId,
          tetherFromTile: selectedTile,
        };
      }
    }

    if (hoveredTile !== null && explored[hoveredTile]) {
      const ht = gameState.tiles[hoveredTile];
      if (ht?.ownerCityId && gameState.cities[ht.ownerCityId]) {
        return {
          highlightedCityId: ht.ownerCityId,
          tetherFromTile: hoveredTile,
        };
      }
    }

    return { highlightedCityId: null, tetherFromTile: null };
  }, [gameState, selectedTile, hoveredTile]);

  // Deterministic hover combat preview
  const combatForecast: CombatForecast | null = useMemo(() => {
    if (!gameState || !selectedUnit || hoveredTile === null) return null;
    if (!attackTiles.includes(hoveredTile)) return null;
    const defender = getUnitAt(gameState, hoveredTile);
    if (!defender) return null;
    return computeCombatForecast(gameState, selectedUnit.id, defender.id);
  }, [gameState, selectedUnit, hoveredTile, attackTiles]);

  const markTutorialAction = useCallback(
    (key: keyof TutorialStepProgress, autoAdvanceFromStep: number) => {
      setTutorialProgress((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
      setTutorialStep((cur) =>
        cur === autoAdvanceFromStep ? autoAdvanceFromStep + 1 : cur,
      );
    },
    [],
  );

  const commitState = useCallback(
    (
      next: GameState,
      isNewMatch = false,
      slotOverride?: SaveSlotIndex | null,
    ) => {
      setGameState(next);
      const slot =
        slotOverride !== undefined ? slotOverride : activeSaveSlotRef.current;
      if (slot !== null) {
        const ok = saveGameToSlot(slot, next);
        if (!ok) {
          setSaveWarning(
            'Browser storage is full — this turn could not be saved. Delete an unused save slot on the title screen to free space.',
          );
        } else {
          setSaveWarning(null);
        }
        setSaveSlots(listSaveSlots());
      }
      engineRef.current?.syncState(next, isNewMatch);
    },
    [],
  );

  // Tile click handler routed from DioramaEngine
  const handleTileClick = useCallback(
    (tileIndex: number) => {
      const cur = stateRef.current;
      if (
        !cur ||
        cur.pendingUpgrades.length > 0 ||
        cur.winnerTribeId ||
        cur.defeatState
      ) {
        return;
      }

      setTurnSummary(null);
      setBattleshipDisembarkPrompt(null);

      const prevSel = selectedTileRef.current;
      const prevUnit = prevSel !== null ? getUnitAt(cur, prevSel) : null;

      // 1. If a friendly unit is selected and user clicks a valid attack target -> Execute Attack!
      if (
        prevUnit &&
        prevUnit.ownerId === cur.humanTribeId &&
        attackTilesRef.current.includes(tileIndex)
      ) {
        setUndoSnapshot(null);
        const next = attackUnit(cur, prevUnit.id, tileIndex);
        soundEngine.playAttack();
        const movedAttacker = next.units[prevUnit.id];
        setSelectedTile(movedAttacker ? movedAttacker.tileIndex : null);
        commitState(next);
        return;
      }

      // 2. If a friendly unit is selected and user clicks a valid move tile -> Execute Move!
      if (
        prevUnit &&
        prevUnit.ownerId === cur.humanTribeId &&
        moveTilesRef.current.includes(tileIndex)
      ) {
        const destTile = cur.tiles[tileIndex];
        const destIsLand =
          destTile.terrain !== 'shallow_water' &&
          destTile.terrain !== 'deep_water';

        // Guard accidental 15-star Battleship scuttle onto land
        if (prevUnit.type === 'battleship' && destIsLand) {
          soundEngine.playTap();
          setBattleshipDisembarkPrompt({
            unitId: prevUnit.id,
            targetTileIndex: tileIndex,
            carriedName: UNITS[prevUnit.carriedType ?? 'warrior'].name,
          });
          return;
        }

        const beforeExplored = cur.tribes[cur.humanTribeId].explored.reduce(
          (acc, v) => acc + v,
          0,
        );
        const next = moveUnit(cur, prevUnit.id, tileIndex);
        const afterExplored = next.tribes[next.humanTribeId].explored.reduce(
          (acc, v) => acc + v,
          0,
        );
        const movedUnit = next.units[prevUnit.id];
        const revealedFog = afterExplored > beforeExplored;
        const changedForm = movedUnit && movedUnit.type !== prevUnit.type;
        const claimedRuins = next.lastEvents.some((ev) => ev.kind === 'ruins');

        if (!revealedFog && !changedForm && !claimedRuins) {
          setUndoSnapshot({ state: cur, selectedTile: prevSel });
        } else {
          setUndoSnapshot(null);
        }

        if (claimedRuins) {
          soundEngine.playLevelUp();
        } else {
          soundEngine.playMove();
        }
        setSelectedTile(tileIndex);
        markTutorialAction('movedUnit', 1);
        commitState(next);
        return;
      }

      // 3. Otherwise select clicked tile (or deselect if clicking the same tile)
      soundEngine.playTap();
      const nextSel = tileIndex === prevSel ? null : tileIndex;
      setSelectedTile(nextSel);

      if (nextSel !== null) {
        const clickedUnit = getUnitAt(cur, nextSel);
        if (clickedUnit && clickedUnit.ownerId === cur.humanTribeId) {
          markTutorialAction('selectedUnit', 0);
        }
        const clickedCity = getCityAt(cur, nextSel);
        if (
          clickedCity &&
          clickedCity.ownerId === cur.humanTribeId &&
          !clickedUnit
        ) {
          markTutorialAction('interactedCity', 3);
        }
      }
    },
    [commitState, markTutorialAction],
  );

  // Initialize Three.js DioramaEngine ONCE in isolated mount container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new DioramaEngine(mount, {
      onTileClick: (idx) => handleTileClick(idx),
      onTileHover: (idx) => setHoveredTile(idx),
      onProjections: (cities, units, floats) => {
        setCityBadges(cities);
        setUnitBadges(units);
        setFloatTexts(floats);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleTileClick]);

  // Sync 3D tile, hover movement path preview & owning-village highlights
  useEffect(() => {
    engineRef.current?.setHighlights(
      selectedTile,
      moveTiles,
      attackTiles,
      highlightedCityId,
      tetherFromTile,
      hoveredTile,
    );
  }, [
    selectedTile,
    moveTiles,
    attackTiles,
    highlightedCityId,
    tetherFromTile,
    hoveredTile,
  ]);

  // Match Start, Save Slot Load/Delete, Return to Title, & Tutorial Start
  const handleOpenSetup = useCallback((targetSlot?: SaveSlotIndex) => {
    setSetupTargetSlot(targetSlot ?? findNextAvailableSaveSlot());
    setShowSetup(true);
  }, []);

  const handleStartMatch = useCallback(
    (config: MatchConfig, targetSlot: SaveSlotIndex) => {
      const fresh = generateMatch(config);
      soundEngine.playCapture();
      setActiveSaveSlot(targetSlot);
      activeSaveSlotRef.current = targetSlot;
      setShowSetup(false);
      setShowTechTree(false);
      setShowLandmarks(false);
      setShowRivals(false);
      setTutorialActive(false);
      setSelectedTile(null);
      setUndoSnapshot(null);
      setTurnSummary(null);
      setBattleshipDisembarkPrompt(null);
      commitState(fresh, true, targetSlot);
    },
    [commitState],
  );

  const handleLoadSlot = useCallback(
    (slot: SaveSlotIndex) => {
      const loaded = loadGameFromSlot(slot);
      if (!loaded) return;
      soundEngine.playTap();
      setActiveSaveSlot(slot);
      activeSaveSlotRef.current = slot;
      setShowSetup(false);
      setShowTechTree(false);
      setShowLandmarks(false);
      setShowRivals(false);
      setTutorialActive(false);
      setSelectedTile(null);
      setUndoSnapshot(null);
      setTurnSummary(null);
      setBattleshipDisembarkPrompt(null);
      commitState(loaded, true, slot);
    },
    [commitState],
  );

  const handleDeleteSlot = useCallback((slot: SaveSlotIndex) => {
    deleteSaveSlot(slot);
    setSaveSlots(listSaveSlots());
    setSaveWarning(null);
    soundEngine.playTap();
  }, []);

  const handleStartTutorial = useCallback(() => {
    const tutState = generateTutorialMatch();
    soundEngine.playCapture();
    setActiveSaveSlot(null);
    activeSaveSlotRef.current = null;
    setShowSetup(false);
    setShowTechTree(false);
    setShowLandmarks(false);
    setShowRivals(false);
    setSelectedTile(null);
    setUndoSnapshot(null);
    setTurnSummary(null);
    setBattleshipDisembarkPrompt(null);
    setTutorialProgress(EMPTY_TUTORIAL_PROGRESS);
    setTutorialStep(0);
    setTutorialActive(true);
    commitState(tutState, true, null);
  }, [commitState]);

  const handleFinishTutorial = useCallback(() => {
    setTutorialActive(false);
    markTutorialCompleted();
    setTutorialCompleted(true);
    // Preserve tutorial match in an empty save slot if one is available when continuing
    const cur = stateRef.current;
    if (cur && activeSaveSlotRef.current === null) {
      const slots = listSaveSlots();
      const emptyIdx = slots.findIndex((s) => s === null);
      if (emptyIdx !== -1) {
        const slot = emptyIdx as SaveSlotIndex;
        setActiveSaveSlot(slot);
        activeSaveSlotRef.current = slot;
        saveGameToSlot(slot, cur);
        setSaveSlots(listSaveSlots());
      }
    }
    soundEngine.playTap();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    soundEngine.playTap();
    setShowSetup(false);
    setShowTechTree(false);
    setShowLandmarks(false);
    setShowRivals(false);
    setTutorialActive(false);
    setSelectedTile(null);
    setHoveredTile(null);
    setUndoSnapshot(null);
    setTurnSummary(null);
    setSaveWarning(null);
    setBattleshipDisembarkPrompt(null);
    setGameState(null);
    setSaveSlots(listSaveSlots());
    engineRef.current?.setTitleMode(true);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  // Empire & Unit Action Handlers
  const handlePerformTileAction = useCallback(
    (tileIndex: number, actionId: string) => {
      if (!gameState) return;
      const next = performTileAction(
        gameState,
        gameState.humanTribeId,
        tileIndex,
        actionId,
      );
      if (next !== gameState) {
        setUndoSnapshot(null);
        setTurnSummary(null);
        setBattleshipDisembarkPrompt(null);
        if (next.pendingUpgrades.length > gameState.pendingUpgrades.length) {
          soundEngine.playLevelUp();
        } else if (
          actionId.startsWith('build_') ||
          actionId === 'plant_forest'
        ) {
          soundEngine.playBuild();
        } else {
          soundEngine.playHarvest();
        }
        markTutorialAction('harvestedResource', 2);
        commitState(next);
      }
    },
    [gameState, commitState, markTutorialAction],
  );

  const handleTrainUnit = useCallback(
    (cityId: string, unitType: UnitType) => {
      if (!gameState) return;
      const next = trainUnit(gameState, cityId, unitType);
      if (next !== gameState) {
        setUndoSnapshot(null);
        setTurnSummary(null);
        setBattleshipDisembarkPrompt(null);
        soundEngine.playBuild();
        markTutorialAction('interactedCity', 3);
        commitState(next);
      }
    },
    [gameState, commitState, markTutorialAction],
  );

  const handleCaptureSettlement = useCallback(
    (unitId: string) => {
      if (!gameState) return;
      const next = captureSettlement(gameState, unitId);
      if (next !== gameState) {
        setUndoSnapshot(null);
        setTurnSummary(null);
        setBattleshipDisembarkPrompt(null);
        if (next.winnerTribeId === next.humanTribeId) {
          soundEngine.playVictory();
        } else {
          soundEngine.playCapture();
        }
        commitState(next);
      }
    },
    [gameState, commitState],
  );

  const handleHealUnit = useCallback(
    (unitId: string) => {
      if (!gameState) return;
      const next = healUnit(gameState, unitId);
      if (next !== gameState) {
        setUndoSnapshot(null);
        setTurnSummary(null);
        setBattleshipDisembarkPrompt(null);
        soundEngine.playHarvest();
        commitState(next);
      }
    },
    [gameState, commitState],
  );

  const handleUpgradeBattleship = useCallback(
    (unitId: string) => {
      if (!gameState) return;
      const next = upgradeBoatToBattleship(gameState, unitId);
      if (next !== gameState) {
        setUndoSnapshot(null);
        setTurnSummary(null);
        setBattleshipDisembarkPrompt(null);
        soundEngine.playLevelUp();
        commitState(next);
      }
    },
    [gameState, commitState],
  );

  const handleDisbandUnit = useCallback(
    (unitId: string) => {
      if (!gameState) return;
      const next = disbandUnit(gameState, unitId);
      if (next !== gameState) {
        setUndoSnapshot(null);
        setTurnSummary(null);
        setBattleshipDisembarkPrompt(null);
        soundEngine.playTap();
        setSelectedTile(null);
        commitState(next);
      }
    },
    [gameState, commitState],
  );

  const handleUndoMove = useCallback(() => {
    if (!undoSnapshot) return;
    soundEngine.playTap();
    const { state: prevState, selectedTile: prevSel } = undoSnapshot;
    setUndoSnapshot(null);
    setBattleshipDisembarkPrompt(null);
    setSelectedTile(prevSel);
    commitState(prevState);
  }, [undoSnapshot, commitState]);

  const handleConfirmBattleshipDisembark = useCallback(() => {
    if (!gameState || !battleshipDisembarkPrompt) return;
    const { unitId, targetTileIndex } = battleshipDisembarkPrompt;
    setBattleshipDisembarkPrompt(null);
    setUndoSnapshot(null);
    const next = moveUnit(gameState, unitId, targetTileIndex);
    soundEngine.playMove();
    setSelectedTile(targetTileIndex);
    commitState(next);
  }, [gameState, battleshipDisembarkPrompt, commitState]);

  const handleOpenTechTree = useCallback(() => {
    setShowTechTree(true);
    markTutorialAction('openedTechTree', 4);
  }, [markTutorialAction]);

  const handleResearchTech = useCallback(
    (techId: TechId) => {
      if (!gameState) return;
      const next = researchTech(gameState, gameState.humanTribeId, techId);
      if (next !== gameState) {
        setUndoSnapshot(null);
        setTurnSummary(null);
        soundEngine.playTechUnlock();
        markTutorialAction('openedTechTree', 4);
        commitState(next);
      }
    },
    [gameState, commitState, markTutorialAction],
  );

  const handleResolveUpgrade = useCallback(
    (reward: CityUpgradeRewardId) => {
      if (!gameState) return;
      const next = resolveCityUpgrade(gameState, reward);
      setUndoSnapshot(null);
      if (reward === 'giant') {
        soundEngine.playGiant();
      } else {
        soundEngine.playHarvest();
      }
      markTutorialAction('interactedCity', 3);
      commitState(next);
    },
    [gameState, commitState, markTutorialAction],
  );

  const handleEndTurn = useCallback(() => {
    if (
      !gameState ||
      gameState.pendingUpgrades.length > 0 ||
      gameState.winnerTribeId ||
      gameState.defeatState
    ) {
      return;
    }
    soundEngine.playEndTurn();
    setUndoSnapshot(null);
    setBattleshipDisembarkPrompt(null);
    const next = runAllAITurns(gameState);
    setSelectedTile(null);
    markTutorialAction('endedTurn', 5);

    // Build concise turn summary & pan to visible enemy action if any occurred
    const explored = next.tribes[next.humanTribeId]?.explored;
    const isExploredTile = (x: number, y: number) =>
      explored ? explored[y * next.size + x] === 1 : false;

    const visibleCaptures = next.lastEvents.filter(
      (ev) => ev.kind === 'capture' && isExploredTile(ev.toX, ev.toY),
    );
    const visibleAttacks = next.lastEvents.filter(
      (ev) => ev.kind === 'attack' && isExploredTile(ev.toX, ev.toY),
    );

    const priorityEvent = visibleCaptures[0] ?? visibleAttacks[0] ?? null;
    let headline = 'Quiet turn across explored lands';
    if (visibleCaptures.length > 0) {
      const capCity = Object.values(next.cities).find(
        (c) => c.x === visibleCaptures[0].toX && c.y === visibleCaptures[0].toY,
      );
      headline = capCity
        ? `${capCity.name} changed hands`
        : `${visibleCaptures.length} settlement captured`;
    } else if (visibleAttacks.length > 0) {
      headline = `${visibleAttacks.length} rival skirmish${
        visibleAttacks.length > 1 ? 'es' : ''
      } spotted`;
    }

    if (!next.winnerTribeId && !next.defeatState) {
      setTurnSummary({
        id: next.turn,
        turn: next.turn,
        income: getTribeIncome(next, next.humanTribeId),
        headline,
        focusCoords: priorityEvent
          ? { x: priorityEvent.toX, y: priorityEvent.toY }
          : undefined,
      });
    } else {
      setTurnSummary(null);
      if (next.winnerTribeId === next.humanTribeId) {
        soundEngine.playVictory();
      }
    }

    commitState(next);

    if (priorityEvent && !next.winnerTribeId && !next.defeatState) {
      engineRef.current?.focusTile(priorityEvent.toX, priorityEvent.toY);
    }
  }, [gameState, commitState, markTutorialAction]);

  const handleContinueEndless = useCallback(() => {
    if (!gameState) return;
    const next = cloneGameState(gameState);
    next.endlessContinued = true;
    next.winnerTribeId = null;
    next.defeatState = false;
    next.gameMode = 'endless';
    soundEngine.playTap();
    commitState(next);
  }, [gameState, commitState]);

  const handleFocusCity = useCallback(
    (cityId: string) => {
      if (!gameState) return;
      const city = gameState.cities[cityId];
      if (!city) return;
      engineRef.current?.focusTile(city.x, city.y);
      setSelectedTile(city.tileIndex);
      soundEngine.playTap();
    },
    [gameState],
  );

  const handleCenterCapital = useCallback(() => {
    if (!gameState) return;
    const capId = gameState.tribes[gameState.humanTribeId]?.capitalCityId;
    const cap = capId ? gameState.cities[capId] : null;
    const fallback = Object.values(gameState.cities).find(
      (c) => c.ownerId === gameState.humanTribeId,
    );
    const target = cap ?? fallback;
    if (target) {
      engineRef.current?.focusTile(target.x, target.y);
      setSelectedTile(target.tileIndex);
    }
  }, [gameState]);

  const handleCycleReadyUnit = useCallback(() => {
    if (!gameState) return;
    const ready = getTribeUnits(gameState, gameState.humanTribeId).filter((u) =>
      canUnitAct(gameState, u),
    );
    if (ready.length === 0) return;
    const curIdx = ready.findIndex((u) => u.tileIndex === selectedTile);
    const nextUnit = ready[(curIdx + 1) % ready.length];
    engineRef.current?.focusTile(nextUnit.x, nextUnit.y);
    setSelectedTile(nextUnit.tileIndex);
    soundEngine.playTap();
  }, [gameState, selectedTile]);

  const handleTutorialFocusUnit = useCallback(() => {
    if (!gameState) return;
    const units = getTribeUnits(gameState, gameState.humanTribeId);
    const target = units.find((u) => canUnitAct(gameState, u)) ?? units[0];
    if (!target) return;
    engineRef.current?.focusTile(target.x, target.y);
    // Only pre-select after Step 1 so the player practices clicking their warrior first
    if (tutorialProgress.selectedUnit) {
      setSelectedTile(target.tileIndex);
    }
    soundEngine.playTap();
  }, [gameState, tutorialProgress.selectedUnit]);

  const handleTutorialFocusCapital = useCallback(() => {
    if (!gameState) return;
    const capId = gameState.tribes[gameState.humanTribeId]?.capitalCityId;
    const cap = capId ? gameState.cities[capId] : null;
    if (!cap) return;
    engineRef.current?.focusTile(cap.x, cap.y);
    setSelectedTile(cap.tileIndex);
    soundEngine.playTap();
  }, [gameState]);

  const handleFocusTutorialFruit = useCallback(() => {
    if (!gameState) return;
    const humanCities = Object.values(gameState.cities).filter(
      (c) => c.ownerId === gameState.humanTribeId,
    );
    const ownedIds = new Set(humanCities.map((c) => c.id));
    const fruitTile =
      gameState.tiles.find(
        (t) =>
          t.ownerCityId &&
          ownedIds.has(t.ownerCityId) &&
          t.resource === 'fruit',
      ) ??
      gameState.tiles.find(
        (t) =>
          t.ownerCityId &&
          ownedIds.has(t.ownerCityId) &&
          t.resource !== 'none',
      );
    if (fruitTile) {
      engineRef.current?.focusTile(fruitTile.x, fruitTile.y);
      setSelectedTile(fruitTile.index);
      soundEngine.playTap();
    }
  }, [gameState]);

  const handleJumpToLandmarkTile = useCallback(() => {
    if (!gameState) return;
    const ownedCityIds = new Set(
      Object.values(gameState.cities)
        .filter((c) => c.ownerId === gameState.humanTribeId)
        .map((c) => c.id),
    );
    const validField =
      gameState.tiles.find(
        (t) =>
          t.ownerCityId &&
          ownedCityIds.has(t.ownerCityId) &&
          t.terrain === 'field' &&
          t.improvement === 'none' &&
          t.resource === 'none' &&
          !getUnitAt(gameState, t.index),
      ) ??
      gameState.tiles.find(
        (t) =>
          t.ownerCityId &&
          ownedCityIds.has(t.ownerCityId) &&
          t.terrain === 'field' &&
          t.improvement === 'none' &&
          t.resource === 'none',
      );
    setShowLandmarks(false);
    if (validField) {
      engineRef.current?.focusTile(validField.x, validField.y);
      setSelectedTile(validField.index);
      soundEngine.playTap();
    }
  }, [gameState]);

  // Keyboard shortcuts during active gameplay
  useEffect(() => {
    if (!gameState) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        gameState.winnerTribeId ||
        gameState.defeatState ||
        gameState.pendingUpgrades.length > 0
      ) {
        return;
      }
      if (
        showSetup ||
        showTechTree ||
        showLandmarks ||
        showRivals ||
        battleshipDisembarkPrompt
      ) {
        if (e.key === 'Escape') {
          setShowSetup(false);
          setShowTechTree(false);
          setShowLandmarks(false);
          setShowRivals(false);
          setBattleshipDisembarkPrompt(null);
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleEndTurn();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        handleCycleReadyUnit();
      } else if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ' && undoSnapshot) {
        e.preventDefault();
        handleUndoMove();
      } else if (e.code === 'KeyT') {
        handleOpenTechTree();
      } else if (e.code === 'KeyL') {
        setShowLandmarks(true);
      } else if (e.code === 'KeyC') {
        handleCenterCapital();
      } else if (e.code === 'Escape') {
        setSelectedTile(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    gameState,
    showSetup,
    showTechTree,
    showLandmarks,
    showRivals,
    battleshipDisembarkPrompt,
    undoSnapshot,
    handleEndTurn,
    handleCycleReadyUnit,
    handleUndoMove,
    handleCenterCapital,
    handleOpenTechTree,
  ]);

  const activePendingUpgrade =
    gameState && gameState.pendingUpgrades.length > 0
      ? gameState.pendingUpgrades[0]
      : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#3ec8f5]">
      {/* Isolated WebGL Three.js Canvas Mount (Never re-renders on React HUD state updates) */}
      <div
        ref={canvasMountRef}
        className="h-full w-full"
        aria-label="Polyterra 3D Isometric World"
      />

      {/* Title Screen Shell with 3 Saved Game Slots & Guided Tutorial */}
      {!gameState && (
        <TitleScreen
          saveSlots={saveSlots}
          tutorialCompleted={tutorialCompleted}
          muted={muted}
          modalOpen={showSetup}
          onToggleMute={handleToggleMute}
          onNewMatch={handleOpenSetup}
          onLoadSlot={handleLoadSlot}
          onDeleteSlot={handleDeleteSlot}
          onStartTutorial={handleStartTutorial}
        />
      )}

      {/* Active Gameplay HUD */}
      {gameState && (
        <GameHUD
          state={gameState}
          selectedTileIndex={selectedTile}
          hoveredTileIndex={hoveredTile}
          moveTiles={moveTiles}
          highlightedCityId={highlightedCityId}
          activeSaveSlot={activeSaveSlot}
          tutorialActive={tutorialActive}
          combatForecast={combatForecast}
          turnSummary={turnSummary}
          saveWarning={saveWarning}
          canUndoMove={undoSnapshot !== null}
          battleshipDisembarkPrompt={battleshipDisembarkPrompt}
          cityBadges={cityBadges}
          unitBadges={unitBadges}
          floatTexts={floatTexts}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenTechTree={handleOpenTechTree}
          onOpenLandmarks={() => setShowLandmarks(true)}
          onOpenRivals={() => setShowRivals(true)}
          onOpenMenu={() => handleOpenSetup()}
          onReturnToTitle={handleReturnToTitle}
          onToggleTutorial={() => setTutorialActive((v) => !v)}
          onFocusCity={handleFocusCity}
          onEndTurn={handleEndTurn}
          onUndoMove={handleUndoMove}
          onDismissTurnSummary={() => setTurnSummary(null)}
          onDismissSaveWarning={() => setSaveWarning(null)}
          onConfirmBattleshipDisembark={handleConfirmBattleshipDisembark}
          onCancelBattleshipDisembark={() =>
            setBattleshipDisembarkPrompt(null)
          }
          onCenterCapital={handleCenterCapital}
          onJumpToTile={(x, y) => engineRef.current?.focusTile(x, y)}
          onZoomIn={() => engineRef.current?.adjustZoom(1.22)}
          onZoomOut={() => engineRef.current?.adjustZoom(0.82)}
          onPerformTileAction={handlePerformTileAction}
          onTrainUnit={handleTrainUnit}
          onCaptureSettlement={handleCaptureSettlement}
          onHealUnit={handleHealUnit}
          onUpgradeBattleship={handleUpgradeBattleship}
          onDisbandUnit={handleDisbandUnit}
          onCycleReadyUnit={handleCycleReadyUnit}
          onInspectCityTab={() => markTutorialAction('interactedCity', 3)}
        />
      )}

      {/* Interactive Guided Tutorial Overlay */}
      {gameState &&
        tutorialActive &&
        !showTechTree &&
        !showLandmarks &&
        !showRivals &&
        !showSetup && (
        <TutorialOverlay
          step={tutorialStep}
          progress={tutorialProgress}
          onStepChange={setTutorialStep}
          onFocusUnit={handleTutorialFocusUnit}
          onFocusFruit={handleFocusTutorialFruit}
          onFocusCapital={handleTutorialFocusCapital}
          onOpenTechTree={handleOpenTechTree}
          onFinishTutorial={handleFinishTutorial}
          onStartNewMatch={() => {
            handleFinishTutorial();
            handleOpenSetup();
          }}
        />
      )}

      {/* Modals */}
      {gameState && showTechTree && (
        <TechTreeModal
          state={gameState}
          onClose={() => setShowTechTree(false)}
          onResearch={handleResearchTech}
        />
      )}

      {gameState && showLandmarks && (
        <LandmarksModal
          state={gameState}
          onClose={() => setShowLandmarks(false)}
          onJumpToValidTile={handleJumpToLandmarkTile}
        />
      )}

      {gameState && showRivals && (
        <RivalsModal
          state={gameState}
          onClose={() => setShowRivals(false)}
          onFocusTile={(x, y) => {
            setShowRivals(false);
            engineRef.current?.focusTile(x, y);
          }}
        />
      )}

      {gameState && activePendingUpgrade && (
        <CityUpgradeModal
          state={gameState}
          pending={activePendingUpgrade}
          onSelectReward={handleResolveUpgrade}
        />
      )}

      {gameState && !showSetup && (gameState.winnerTribeId || gameState.defeatState) && (
        <VictoryModal
          state={gameState}
          onContinueEndless={handleContinueEndless}
          onNewMatch={() => handleOpenSetup()}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {showSetup && (
        <MatchSetupModal
          saveSlots={saveSlots}
          initialSlot={setupTargetSlot}
          onClose={() => setShowSetup(false)}
          onStartMatch={handleStartMatch}
        />
      )}
    </div>
  );
}
