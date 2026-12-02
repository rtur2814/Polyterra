import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Crown,
  Flag,
  GraduationCap,
  Heart,
  HelpCircle,
  Home,
  Map as MapIcon,
  Menu,
  Minus,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Shield,
  Ship,
  SkipForward,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { LANDMARKS, TECHS, TRAINABLE_UNITS, TRIBES, UNITS } from '../game/data';
import {
  GLORY_TURN_LIMIT,
  canCaptureAt,
  canUnitAct,
  getCityAt,
  getCityUnitCap,
  getCityUnitCount,
  getLandmarkStatuses,
  getTileActions,
  getTribeCities,
  getTribeIncome,
  getTribeUnits,
  getUnitAt,
  getUnitDisbandRefund,
  getUnitEffectiveRange,
  getUnitTrainCost,
  hasTech,
} from '../game/engine';
import {
  CombatForecast,
  GameState,
  LandmarkId,
  SaveSlotIndex,
  UnitType,
} from '../game/types';
import {
  ProjectedCityBadge,
  ProjectedFloatText,
  ProjectedUnitBadge,
} from '../three/DioramaEngine';
import { ActionTileIcon, UnitPortraitIcon } from './GameIcons';
import { MiniMap } from './MiniMap';
import { StarIcon, TribeEmblem } from './TribeEmblem';

export interface TurnSummaryBanner {
  id: number;
  turn: number;
  income: number;
  headline: string;
  focusCoords?: { x: number; y: number };
}

export interface BattleshipDisembarkPrompt {
  unitId: string;
  targetTileIndex: number;
  carriedName: string;
}

interface GameHUDProps {
  state: GameState;
  selectedTileIndex: number | null;
  hoveredTileIndex: number | null;
  moveTiles: number[];
  highlightedCityId: string | null;
  activeSaveSlot: SaveSlotIndex | null;
  tutorialActive: boolean;
  combatForecast: CombatForecast | null;
  turnSummary: TurnSummaryBanner | null;
  saveWarning: string | null;
  canUndoMove: boolean;
  battleshipDisembarkPrompt: BattleshipDisembarkPrompt | null;
  cityBadges: ProjectedCityBadge[];
  unitBadges: ProjectedUnitBadge[];
  floatTexts: ProjectedFloatText[];
  muted: boolean;
  onToggleMute: () => void;
  onOpenTechTree: () => void;
  onOpenLandmarks: () => void;
  onOpenRivals: () => void;
  onOpenMenu: () => void;
  onReturnToTitle: () => void;
  onToggleTutorial: () => void;
  onFocusCity: (cityId: string) => void;
  onEndTurn: () => void;
  onUndoMove: () => void;
  onDismissTurnSummary: () => void;
  onDismissSaveWarning: () => void;
  onConfirmBattleshipDisembark: () => void;
  onCancelBattleshipDisembark: () => void;
  onCenterCapital: () => void;
  onJumpToTile: (x: number, y: number) => void;
  onPerformTileAction: (tileIndex: number, actionId: string) => void;
  onTrainUnit: (cityId: string, unitType: UnitType) => void;
  onCaptureSettlement: (unitId: string) => void;
  onHealUnit: (unitId: string) => void;
  onUpgradeBattleship: (unitId: string) => void;
  onDisbandUnit: (unitId: string) => void;
  onCycleReadyUnit: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onInspectCityTab?: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  state,
  selectedTileIndex,
  hoveredTileIndex,
  moveTiles,
  highlightedCityId,
  activeSaveSlot,
  tutorialActive,
  combatForecast,
  turnSummary,
  saveWarning,
  canUndoMove,
  battleshipDisembarkPrompt,
  cityBadges,
  unitBadges,
  floatTexts,
  muted,
  onToggleMute,
  onOpenTechTree,
  onOpenLandmarks,
  onOpenRivals,
  onOpenMenu,
  onReturnToTitle,
  onToggleTutorial,
  onFocusCity,
  onEndTurn,
  onUndoMove,
  onDismissTurnSummary,
  onDismissSaveWarning,
  onConfirmBattleshipDisembark,
  onCancelBattleshipDisembark,
  onCenterCapital,
  onJumpToTile,
  onZoomIn,
  onZoomOut,
  onPerformTileAction,
  onTrainUnit,
  onCaptureSettlement,
  onHealUnit,
  onUpgradeBattleship,
  onDisbandUnit,
  onCycleReadyUnit,
  onInspectCityTab,
}) => {
  const [showMiniMap, setShowMiniMap] = useState(state.size >= 18);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [dockMode, setDockMode] = useState<'unit' | 'city'>('unit');
  const [confirmDisbandId, setConfirmDisbandId] = useState<string | null>(null);

  // Reset dock mode and disband confirmation whenever selection changes
  useEffect(() => {
    setDockMode('unit');
    setConfirmDisbandId(null);
  }, [selectedTileIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'KeyM') {
        setShowMiniMap((v) => !v);
      } else if (e.key === '?') {
        setShowShortcuts((v) => !v);
      } else if (e.key === 'Escape') {
        setShowShortcuts(false);
        setShowMobileMenu(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const human = state.tribes[state.humanTribeId];
  const humanDef = TRIBES[human.tribeId];
  const income = getTribeIncome(state, state.humanTribeId);
  const aliveRivals = state.tribeOrder.filter(
    (id) => id !== state.humanTribeId && !state.tribes[id].isDefeated,
  ).length;
  const totalCities = getTribeCities(state, state.humanTribeId).length;
  const readyUnitsCount = getTribeUnits(state, state.humanTribeId).filter((u) =>
    canUnitAct(state, u),
  ).length;
  const landmarkStatuses = getLandmarkStatuses(state, state.humanTribeId);
  const landmarksBuilt = landmarkStatuses.filter((l) => l.built).length;
  const landmarksReady = landmarkStatuses.filter(
    (l) => l.unlocked && !l.built,
  ).length;

  const selTile =
    selectedTileIndex !== null ? state.tiles[selectedTileIndex] : null;
  const selExplored =
    selectedTileIndex !== null && human.explored[selectedTileIndex] === 1;
  const selUnit =
    selectedTileIndex !== null && selExplored
      ? getUnitAt(state, selectedTileIndex)
      : null;
  const selCity =
    selectedTileIndex !== null && selExplored
      ? getCityAt(state, selectedTileIndex)
      : null;
  const tileActions =
    selectedTileIndex !== null && selExplored
      ? getTileActions(state, state.humanTribeId, selectedTileIndex)
      : [];

  const selOwnerCity =
    selTile && selExplored && selTile.ownerCityId
      ? state.cities[selTile.ownerCityId] ?? null
      : null;

  const isOwnedUnit = !!(selUnit && selUnit.ownerId === state.humanTribeId);
  const isOwnedCity = !!(selCity && selCity.ownerId === state.humanTribeId);
  const hasBothUnitAndCity = isOwnedUnit && isOwnedCity;
  const showingCityPanel = isOwnedCity && (!selUnit || dockMode === 'city');
  const showingUnitPanel = isOwnedUnit && (!hasBothUnitAndCity || dockMode === 'unit');
  const hasDockContent = selTile !== null && selExplored;

  // Hovering a reachable neutral village or enemy city -> show Capture Next Turn callout
  const hoveredCaptureLabel = (() => {
    if (hoveredTileIndex === null || !moveTiles.includes(hoveredTileIndex)) {
      return null;
    }
    const ht = state.tiles[hoveredTileIndex];
    if (!ht) return null;
    if (ht.improvement === 'ruins') return 'Explore Ancient Ruins for immediate treasure or relic!';
    if (ht.improvement === 'village') return 'Move here to capture Village next turn';
    if (ht.improvement === 'city') {
      const hc = getCityAt(state, hoveredTileIndex);
      if (hc && hc.ownerId !== state.humanTribeId) {
        return `Move here to capture ${hc.name} next turn`;
      }
    }
    return null;
  })();

  // Projected screen position of hovered combat defender for on-board damage chip
  const hoveredDefenderBadge =
    combatForecast !== null
      ? unitBadges.find((u) => u.unitId === combatForecast.defenderId) ?? null
      : null;

  return (
    <>
      {/* 1. Projected 3D-to-Screen Semantic Labels Layer (Zero Pointer Blocking) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {cityBadges.map((c) => {
          const isHighlighted = highlightedCityId === c.cityId;
          const isParentOfChildTile =
            isHighlighted &&
            selTile !== null &&
            state.cities[c.cityId]?.tileIndex !== selTile.index;
          return (
            <div
              key={c.cityId}
              style={{
                transform: `translate3d(${c.screenX}px, ${c.screenY}px, 0) translate(-50%, 6px)${
                  isHighlighted ? ' scale(1.12)' : ''
                }`,
              }}
              className={`absolute left-0 top-0 flex flex-col items-center transition-transform duration-150 ${
                isHighlighted ? 'z-20' : ''
              }`}
            >
              {isParentOfChildTile && (
                <div className="mb-0.5 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-slate-950 uppercase shadow-sm whitespace-nowrap">
                  Owns Tile
                </div>
              )}
              <div
                className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-bold text-slate-900 whitespace-nowrap ${
                  isHighlighted
                    ? 'border-amber-400 bg-amber-50/98 ring-2 ring-amber-400/80 shadow-xl'
                    : c.isCapital
                      ? 'border-amber-400/90 bg-white/96 shadow-md'
                      : 'border-white/90 bg-white/94 shadow-md'
                }`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: c.accentHex }}
                />
                {c.isCapital && (
                  <Crown
                    className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-600"
                    aria-label="Capital"
                  />
                )}
                <span>{c.name}</span>
                <span className="font-mono-num text-amber-600">
                  Lv.{c.level}
                </span>
                {c.hasWall && <Shield className="h-3 w-3 text-sky-600" />}
              </div>
              {/* Population Progress Pips */}
              <div className="mt-0.5 flex gap-0.5 rounded bg-slate-900/55 px-1 py-0.5">
                {Array.from({ length: Math.min(8, c.populationTarget) }).map(
                  (_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 w-2.5 rounded-[1px] ${
                        i < c.population ? 'bg-amber-400' : 'bg-white/30'
                      }`}
                    />
                  ),
                )}
              </div>
            </div>
          );
        })}

        {unitBadges.map((u) => (
          <div
            key={u.unitId}
            style={{
              transform: `translate3d(${u.screenX}px, ${u.screenY}px, 0) translate(-50%, -100%)`,
            }}
            className="absolute left-0 top-0 whitespace-nowrap"
          >
            <div
              className="flex items-center gap-0.5 rounded-md border-2 px-1.5 py-0.5 text-[11px] font-extrabold shadow-md"
              style={{
                backgroundColor: u.canAct ? '#FFFFFF' : 'rgba(241, 245, 249, 0.9)',
                borderColor: u.canAct ? '#14B8A6' : u.accentHex,
                color: u.canAct ? '#0F172A' : '#475569',
              }}
            >
              <span className="font-mono-num">{u.hp}</span>
              {u.isVeteran && (
                <StarIcon className="h-2.5 w-2.5 text-amber-500" />
              )}
            </div>
          </div>
        ))}

        {/* On-board Combat Forecast Chip right above hovered enemy */}
        {combatForecast && hoveredDefenderBadge && (() => {
          const fcAtk = state.units[combatForecast.attackerId];
          const triggersVet =
            !!fcAtk &&
            !fcAtk.isVeteran &&
            fcAtk.type !== 'giant' &&
            fcAtk.kills === 2 &&
            !combatForecast.defenderSurvives;
          return (
            <div
              style={{
                transform: `translate3d(${hoveredDefenderBadge.screenX}px, ${hoveredDefenderBadge.screenY - 28}px, 0) translate(-50%, -100%)`,
              }}
              className={`absolute left-0 top-0 z-30 flex items-center gap-1.5 rounded-lg border-2 px-2 py-1 text-[11px] font-extrabold text-white shadow-xl whitespace-nowrap ${
                !combatForecast.defenderSurvives
                  ? 'border-amber-400 bg-rose-950/95'
                  : 'border-rose-500 bg-slate-900/95'
              }`}
            >
              {!combatForecast.defenderSurvives && (
                <Skull className="h-3 w-3 text-amber-300" />
              )}
              <span className="font-mono-num text-emerald-300">
                -{combatForecast.attackerDamageDealt}
                {!combatForecast.defenderSurvives ? ' ELIMINATES' : ''}
              </span>
              {triggersVet && (
                <span className="rounded bg-amber-400 px-1 py-0.2 text-[9px] font-black text-slate-950">
                  VET!
                </span>
              )}
              {combatForecast.defenderDamageDealt > 0 && (
                <>
                  <span className="text-slate-400">/</span>
                  <span className="font-mono-num text-rose-300">
                    ↩ -{combatForecast.defenderDamageDealt}
                  </span>
                </>
              )}
            </div>
          );
        })()}

        {floatTexts.map((fl) => (
          <div
            key={fl.id}
            style={{
              transform: `translate3d(${fl.screenX}px, ${fl.screenY}px, 0) translate(-50%, -50%)`,
              opacity: fl.alpha,
              color: fl.color,
            }}
            className="font-display absolute left-0 top-0 text-base font-extrabold drop-shadow-[0_2px_4px_rgba(15,23,42,0.75)] whitespace-nowrap"
          >
            {fl.text}
          </div>
        ))}
      </div>

      {/* 2. Bright Sunlit Perimeter HUD Layer (pointer-events-none wrapper, >=85% unobstructed board) */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 md:p-4">
        {/* TOP PERIMETER STRIP (Responsive Single Row) */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            {/* Left: Sunlit Empire Status Bar */}
            <div className="pointer-events-auto flex min-w-0 items-center gap-2.5 rounded-2xl border-2 border-white/90 border-b-[3px] border-b-slate-300 bg-white/95 px-3 py-1.5 text-slate-900 shadow-lg lg:gap-3 lg:px-3.5 lg:py-2">
              <div
                className="flex items-center gap-2"
                title={`${humanDef.passiveName}: ${humanDef.passiveDesc}`}
              >
                <TribeEmblem tribeId={human.tribeId} className="h-7 w-7 shrink-0" />
                <span className="font-display text-sm font-extrabold text-slate-900 whitespace-nowrap">
                  {human.name}
                </span>
                <span className="hidden rounded-md bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-500 xl:inline-block whitespace-nowrap">
                  {activeSaveSlot !== null ? `Slot ${activeSaveSlot + 1}` : 'Tutorial'}
                </span>
              </div>

              <div className="h-5 w-px bg-slate-200 shrink-0" />

              <div className="flex items-center gap-1 whitespace-nowrap">
                <StarIcon className="h-4 w-4 text-amber-500" />
                <span className="font-mono-num text-sm font-extrabold text-slate-900">
                  {human.stars}
                </span>
                <span className="font-mono-num text-xs font-bold text-emerald-700">
                  (+{income})
                </span>
              </div>

              <div className="hidden h-5 w-px bg-slate-200 md:block shrink-0" />

              <div className="hidden items-center gap-2 text-xs font-semibold text-slate-600 md:flex whitespace-nowrap">
                <span
                  className={
                    state.gameMode === 'glory' && state.turn >= GLORY_TURN_LIMIT - 4
                      ? 'rounded bg-violet-100 px-1.5 py-0.5 text-violet-900'
                      : ''
                  }
                  title={
                    state.gameMode === 'glory'
                      ? `30-Turn Glory Mode: highest score after Turn ${GLORY_TURN_LIMIT} wins`
                      : undefined
                  }
                >
                  T
                  <strong className="font-mono-num text-slate-900">
                    {state.turn}
                  </strong>
                  {state.gameMode === 'glory' && (
                    <span className="font-mono-num text-violet-700">
                      /{GLORY_TURN_LIMIT}
                    </span>
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Cities{' '}
                  <strong className="font-mono-num text-slate-900">
                    {totalCities}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenRivals}
                  className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 font-semibold text-slate-700 transition-colors hover:bg-sky-100 hover:text-sky-900"
                  title="View Empires & Standings"
                >
                  <Users className="h-3.5 w-3.5 text-sky-600" />
                  <span>
                    Rivals{' '}
                    <strong className="font-mono-num text-slate-900">
                      {aliveRivals}
                    </strong>
                  </span>
                </button>
                <span className="hidden lg:inline" aria-hidden="true">
                  ·
                </span>
                <span className="hidden lg:inline">
                  Score{' '}
                  <strong className="font-mono-num text-slate-900">
                    {human.score.toLocaleString()}
                  </strong>
                </span>
              </div>
            </div>

            {/* Right: Warm Tactile Utility Buttons */}
            <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 lg:gap-2">
              <button
                type="button"
                onClick={onOpenTechTree}
                className="flex h-10 items-center gap-1.5 rounded-xl border-b-[3px] border-amber-600 bg-amber-400 px-3 text-xs font-extrabold text-slate-950 shadow-md transition-transform hover:bg-amber-300 active:translate-y-[1px] lg:px-3.5 whitespace-nowrap"
              >
                <BookOpen className="h-4 w-4" />
                <span className="hidden sm:inline">Tech</span>
                <span className="font-mono-num text-amber-950/80">
                  {human.unlockedTechs.length}/18
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenLandmarks}
                className={`relative flex h-10 items-center gap-1.5 rounded-xl border-b-[3px] px-3 text-xs font-extrabold shadow-md transition-transform active:translate-y-[1px] whitespace-nowrap ${
                  landmarksReady > 0
                    ? 'border-emerald-700 bg-emerald-500 text-white hover:bg-emerald-400'
                    : 'border-slate-300 bg-white/95 text-slate-800 hover:bg-white'
                }`}
                title="Special Landmarks (+3 Population) (L)"
              >
                <Trophy className="h-4 w-4" />
                <span className="hidden xl:inline">Landmarks</span>
                <span
                  className={`font-mono-num ${
                    landmarksReady > 0 ? 'text-emerald-100' : 'text-slate-500'
                  }`}
                >
                  {landmarksBuilt}/{landmarkStatuses.length}
                </span>
                {landmarksReady > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[10px] font-black text-slate-950 shadow-xs">
                    +{landmarksReady}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenRivals}
                className="flex h-10 w-10 items-center justify-center rounded-xl border-b-[3px] border-slate-300 bg-white/95 text-slate-700 shadow-md transition-transform hover:bg-white hover:text-slate-950 active:translate-y-[1px] md:hidden"
                title="Empires & Standings"
                aria-label="Empires & Standings"
              >
                <Users className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onCenterCapital}
                className="flex h-10 w-10 items-center justify-center rounded-xl border-b-[3px] border-slate-300 bg-white/95 text-slate-700 shadow-md transition-transform hover:bg-white hover:text-slate-950 active:translate-y-[1px]"
                title="Center on Capital (C)"
                aria-label="Center on Capital"
              >
                <Crosshair className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setShowMiniMap((v) => !v)}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border-b-[3px] shadow-md transition-transform active:translate-y-[1px] ${
                  showMiniMap
                    ? 'border-teal-700 bg-teal-500 text-white'
                    : 'border-slate-300 bg-white/95 text-slate-700 hover:bg-white hover:text-slate-950'
                }`}
                title="Toggle World Mini-Map (M)"
                aria-label="Toggle Mini-Map"
              >
                <MapIcon className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onToggleMute}
                className="hidden h-10 w-10 items-center justify-center rounded-xl border-b-[3px] border-slate-300 bg-white/95 text-slate-700 shadow-md transition-transform hover:bg-white hover:text-slate-950 active:translate-y-[1px] md:flex"
                title={muted ? 'Unmute audio' : 'Mute audio'}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              >
                {muted ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>

              <button
                type="button"
                onClick={onToggleTutorial}
                className={`hidden h-10 w-10 items-center justify-center rounded-xl border-b-[3px] shadow-md transition-transform active:translate-y-[1px] md:flex ${
                  tutorialActive
                    ? 'border-amber-600 bg-amber-400 text-slate-950'
                    : 'border-slate-300 bg-white/95 text-slate-700 hover:bg-white hover:text-slate-950'
                }`}
                title="Toggle Guided Tutorial"
                aria-label="Toggle Guided Tutorial"
              >
                <GraduationCap className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setShowShortcuts((v) => !v)}
                className={`hidden h-10 w-10 items-center justify-center rounded-xl border-b-[3px] shadow-md transition-transform active:translate-y-[1px] md:flex ${
                  showShortcuts
                    ? 'border-sky-700 bg-sky-500 text-white'
                    : 'border-slate-300 bg-white/95 text-slate-700 hover:bg-white hover:text-slate-950'
                }`}
                title="Keyboard Shortcuts & Field Guide (?)"
                aria-label="Keyboard Shortcuts and Field Guide"
              >
                <HelpCircle className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onReturnToTitle}
                className="hidden h-10 w-10 items-center justify-center rounded-xl border-b-[3px] border-slate-300 bg-white/95 text-slate-700 shadow-md transition-transform hover:bg-white hover:text-slate-950 active:translate-y-[1px] md:flex"
                title="Main Menu & Save Slots"
                aria-label="Return to Main Menu"
              >
                <Home className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onOpenMenu}
                className="hidden h-10 w-10 items-center justify-center rounded-xl border-b-[3px] border-slate-300 bg-white/95 text-slate-700 shadow-md transition-transform hover:bg-white hover:text-slate-950 active:translate-y-[1px] md:flex"
                title="New Match / Setup"
                aria-label="Open match setup"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Compact Mobile Overflow Utility Trigger (< md) */}
              <button
                type="button"
                onClick={() => setShowMobileMenu((v) => !v)}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border-b-[3px] shadow-md transition-transform active:translate-y-[1px] md:hidden ${
                  showMobileMenu
                    ? 'border-slate-800 bg-slate-900 text-white'
                    : 'border-slate-300 bg-white/95 text-slate-700'
                }`}
                title="More Options"
                aria-label="More utility options"
              >
                <MoreHorizontal className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Mobile Compact Utility Menu Dropdown (< md) */}
          {showMobileMenu && (
            <div className="pointer-events-auto self-end rounded-2xl border-2 border-white border-b-[4px] border-b-slate-300 bg-white/98 p-2 text-xs font-bold text-slate-800 shadow-2xl w-52 md:hidden">
              <div className="mb-1.5 border-b border-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                Turn {state.turn}
                {state.gameMode === 'glory' ? `/${GLORY_TURN_LIMIT}` : ''} ·{' '}
                {totalCities} Cities · {human.score.toLocaleString()} pts
              </div>
              <button
                type="button"
                onClick={() => {
                  onToggleMute();
                  setShowMobileMenu(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-slate-100"
              >
                {muted ? <VolumeX className="h-4 w-4 text-slate-500" /> : <Volume2 className="h-4 w-4 text-sky-600" />}
                <span>{muted ? 'Unmute Audio' : 'Mute Audio'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleTutorial();
                  setShowMobileMenu(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-slate-100"
              >
                <GraduationCap className="h-4 w-4 text-amber-600" />
                <span>{tutorialActive ? 'Hide Tutorial' : 'Guided Tutorial'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowShortcuts(true);
                  setShowMobileMenu(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-slate-100"
              >
                <HelpCircle className="h-4 w-4 text-sky-600" />
                <span>Controls &amp; Tips</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onReturnToTitle();
                  setShowMobileMenu(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-slate-100"
              >
                <Home className="h-4 w-4 text-slate-600" />
                <span>Main Menu &amp; Saves</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenMenu();
                  setShowMobileMenu(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-slate-100"
              >
                <Menu className="h-4 w-4 text-slate-600" />
                <span>New Match Setup</span>
              </button>
            </div>
          )}

          {/* Compact Field Guide & Keyboard Shortcuts Popover */}
          {showShortcuts && (
            <div className="pointer-events-auto self-end rounded-2xl border-2 border-white border-b-[4px] border-b-slate-300 bg-white/98 p-4 text-xs text-slate-800 shadow-2xl w-[min(320px,calc(100vw-24px))]">
              <div className="mb-2.5 flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span className="font-display text-sm font-extrabold text-slate-900">
                  Controls & Tactical Tips
                </span>
                <button
                  type="button"
                  onClick={() => setShowShortcuts(false)}
                  className="rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close shortcuts"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] font-semibold">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">End Turn</span>
                  <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-800 border border-slate-200">
                    Space
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Next Unit</span>
                  <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-800 border border-slate-200">
                    Tab
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Tech Tree</span>
                  <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-800 border border-slate-200">
                    T
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Landmarks</span>
                  <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-800 border border-slate-200">
                    L
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Capital</span>
                  <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-800 border border-slate-200">
                    C
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Mini-Map</span>
                  <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-800 border border-slate-200">
                    M
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Undo Move</span>
                  <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-800 border border-slate-200">
                    Ctrl+Z
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Close</span>
                  <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-800 border border-slate-200">
                    Esc
                  </kbd>
                </div>
              </div>
              <div className="mt-2.5 space-y-1 border-t border-slate-200 pt-2 text-[11px] font-medium text-slate-600">
                <p>
                  • <strong className="text-emerald-700">{humanDef.name} ({humanDef.passiveName}):</strong>{' '}
                  {humanDef.passiveDesc}
                </p>
                <p>
                  • <strong className="text-violet-700">Ancient Ruins:</strong>{' '}
                  March any unit onto glowing ruins for +10★, a free tech, +3 Pop, or a Veteran Swordsman.
                </p>
                <p>
                  • <strong className="text-slate-800">Veterancy:</strong> 3 kills
                  promotes a unit to Veteran (+5 Max HP &amp; full heal).
                </p>
                <p>
                  • <strong className="text-slate-800">Naval HP:</strong> Embarked
                  Giants &amp; Veterans carry their full Max HP into Battleships.
                </p>
              </div>
            </div>
          )}

          {/* Floating Banners: Save Warning / Turn Summary / Battleship Disembark Confirmation */}
          <div className="flex flex-col items-center gap-1.5">
            {saveWarning && (
              <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border-2 border-rose-400 bg-rose-50/98 px-3.5 py-2 text-xs font-bold text-rose-900 shadow-lg">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{saveWarning}</span>
                <button
                  type="button"
                  onClick={onDismissSaveWarning}
                  className="rounded-md p-0.5 text-rose-600 hover:bg-rose-200/60"
                  aria-label="Dismiss save warning"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {battleshipDisembarkPrompt && (
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-2xl border-2 border-amber-400 border-b-[3px] border-b-amber-600 bg-white/98 px-4 py-2.5 text-xs text-slate-900 shadow-2xl">
                <div className="flex items-center gap-2 font-bold">
                  <Ship className="h-4 w-4 shrink-0 text-sky-600" />
                  <span>
                    Disembarking converts your{' '}
                    <strong className="text-sky-700">Battleship</strong> back
                    into a{' '}
                    <strong>{battleshipDisembarkPrompt.carriedName}</strong>{' '}
                    (10★ upgrade lost).
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onConfirmBattleshipDisembark}
                    className="rounded-lg border-b-2 border-amber-600 bg-amber-400 px-3 py-1 font-extrabold text-slate-950 hover:bg-amber-300"
                  >
                    Disembark Anyway
                  </button>
                  <button
                    type="button"
                    onClick={onCancelBattleshipDisembark}
                    className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {turnSummary && !combatForecast && !battleshipDisembarkPrompt && (
              <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white/95 px-3.5 py-1.5 text-xs font-bold text-slate-800 shadow-lg">
                <span className="font-mono-num rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                  Turn {turnSummary.turn}
                </span>
                <span className="font-mono-num text-emerald-700">
                  +{turnSummary.income}★
                </span>
                {turnSummary.headline && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-700">
                      {turnSummary.headline}
                    </span>
                  </>
                )}
                {turnSummary.focusCoords && (
                  <button
                    type="button"
                    onClick={() =>
                      onJumpToTile(
                        turnSummary.focusCoords!.x,
                        turnSummary.focusCoords!.y,
                      )
                    }
                    className="rounded-md bg-rose-100 px-2 py-0.5 text-[11px] font-extrabold text-rose-700 hover:bg-rose-200"
                  >
                    View
                  </button>
                )}
                <button
                  type="button"
                  onClick={onDismissTurnSummary}
                  className="rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Dismiss turn summary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* FLOATING DETERMINISTIC COMBAT FORECAST */}
            {combatForecast && (() => {
              const fcAtk = state.units[combatForecast.attackerId];
              const promotesVet =
                !!fcAtk &&
                !fcAtk.isVeteran &&
                fcAtk.type !== 'giant' &&
                fcAtk.kills === 2 &&
                !combatForecast.defenderSurvives;
              return (
                <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl border-2 border-rose-400 bg-white/96 px-4 py-2 text-xs text-slate-900 shadow-xl">
                  <div className="flex items-center gap-1.5 font-extrabold text-rose-600">
                    {!combatForecast.defenderSurvives ? (
                      <Skull className="h-4 w-4" />
                    ) : (
                      <Swords className="h-4 w-4" />
                    )}
                    <span>
                      {!combatForecast.defenderSurvives
                        ? 'Lethal Strike'
                        : 'Combat Preview'}
                    </span>
                  </div>
                  <span className="font-mono-num font-extrabold text-teal-700">
                    Deal {combatForecast.attackerDamageDealt}
                    {!combatForecast.defenderSurvives ? ' · ELIMINATES!' : ''}
                  </span>
                  {promotesVet && (
                    <span className="flex items-center gap-1 rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                      <Sparkles className="h-3 w-3" />
                      VETERAN +5 HP
                    </span>
                  )}
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-mono-num font-extrabold text-amber-700">
                    Take {combatForecast.defenderDamageDealt}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-semibold text-slate-600">
                    {combatForecast.defenseBonusLabel}
                  </span>
                </div>
              );
            })()}

            {/* Reachable Settlement Capture Hint */}
            {!combatForecast && hoveredCaptureLabel && (
              <div className="flex items-center gap-2 rounded-xl border-2 border-amber-400 bg-amber-50/96 px-3.5 py-1.5 text-xs font-extrabold text-amber-950 shadow-lg">
                <Flag className="h-3.5 w-3.5 text-amber-600" />
                <span>{hoveredCaptureLabel}</span>
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM PERIMETER */}
        <div className="flex items-end justify-between gap-3">
          {/* Bottom-Left: Ready Units, Undo Move & Zoom */}
          <div className="pointer-events-auto flex flex-col gap-2">
            {canUndoMove && (
              <button
                type="button"
                onClick={onUndoMove}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white/95 px-3 text-xs font-extrabold text-slate-800 shadow-md transition-transform hover:bg-slate-50 active:translate-y-[1px] whitespace-nowrap"
                title="Undo last non-scouting move"
              >
                <RotateCcw className="h-3.5 w-3.5 text-sky-600" />
                <span>Undo Move</span>
              </button>
            )}
            {readyUnitsCount > 0 && (
              <button
                type="button"
                onClick={onCycleReadyUnit}
                className="flex h-10 items-center gap-2 rounded-xl border-b-[3px] border-teal-700 bg-teal-500 px-3.5 text-xs font-extrabold text-white shadow-md transition-transform hover:bg-teal-400 active:translate-y-[1px] whitespace-nowrap"
                title="Jump to next ready unit (Tab)"
              >
                <span>Ready Units</span>
                <span className="font-mono-num rounded bg-teal-900/35 px-1.5 py-0.5 text-white">
                  {readyUnitsCount}
                </span>
              </button>
            )}
            <div className="flex items-center overflow-hidden rounded-xl border-b-[3px] border-slate-300 bg-white/95 shadow-md">
              <button
                type="button"
                onClick={onZoomOut}
                className="flex h-10 w-10 items-center justify-center text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
                aria-label="Zoom out"
                title="Zoom out"
              >
                <Minus className="h-4 w-4" />
              </button>
              <div className="h-5 w-px bg-slate-200" />
              <button
                type="button"
                onClick={onZoomIn}
                className="flex h-10 w-10 items-center justify-center text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
                aria-label="Zoom in"
                title="Zoom in"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Bottom-Center: Warm Illustrated Contextual Action Dock */}
          {hasDockContent && (
            <div className="pointer-events-auto flex max-w-[min(780px,calc(100vw-280px))] flex-col items-center">
              <button
                type="button"
                onClick={() => setDockCollapsed((v) => !v)}
                className="mb-1 flex items-center gap-1 rounded-lg border border-white/80 bg-white/92 px-3 py-0.5 text-[11px] font-bold text-slate-700 shadow-sm hover:bg-white hover:text-slate-950"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    Show Actions
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    Hide
                  </>
                )}
              </button>

              {!dockCollapsed && (
                <div className="w-full rounded-2xl border-2 border-white border-b-[4px] border-b-slate-300 bg-white/96 px-4 py-3 text-slate-900 shadow-2xl">
                  {/* Selection Header with Miniature Portrait + Dual Unit/City Switcher */}
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <div className="flex items-center gap-2.5 text-xs">
                      {selUnit && !showingCityPanel ? (
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 border border-slate-200">
                          <UnitPortraitIcon
                            unitType={selUnit.type}
                            accentHex={
                              TRIBES[state.tribes[selUnit.ownerId].tribeId]
                                .accentHex
                            }
                            className="h-7 w-7"
                          />
                        </div>
                      ) : selCity ? (
                        <TribeEmblem
                          tribeId={state.tribes[selCity.ownerId].tribeId}
                          className="h-8 w-8"
                        />
                      ) : null}

                      <div>
                        <div className="font-display flex items-center gap-1.5 text-sm font-extrabold text-slate-900 capitalize">
                          {showingCityPanel && selCity?.isCapital && (
                            <Crown className="h-4 w-4 shrink-0 fill-amber-400 text-amber-600" />
                          )}
                          <span>
                            {selUnit && !showingCityPanel
                              ? `${TRIBES[state.tribes[selUnit.ownerId].tribeId].name} ${UNITS[selUnit.type].name}`
                              : selCity
                                ? `${selCity.name}${selCity.isCapital ? ' · Capital' : ''} · Level ${selCity.level}`
                                  : selTile!.improvement !== 'none'
                                    ? selTile!.improvement === 'ruins'
                                      ? 'Ancient Ruins'
                                      : selTile!.improvement in LANDMARKS
                                        ? LANDMARKS[selTile!.improvement as LandmarkId].name
                                        : selTile!.improvement.replace('_', ' ')
                                    : selTile!.terrain.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600">
                          {selUnit && !showingCityPanel && (() => {
                            const effRange = getUnitEffectiveRange(state, selUnit);
                            const hasPeakRange = effRange > UNITS[selUnit.type].range;
                            return (
                              <span className="font-mono-num flex flex-wrap items-center gap-1.5">
                                <span>
                                  HP {selUnit.hp}/{selUnit.maxHp} · ATK{' '}
                                  {UNITS[selUnit.type].atk} · DEF{' '}
                                  {UNITS[selUnit.type].def} · RNG {effRange}
                                </span>
                                {hasPeakRange && (
                                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-800">
                                    Peak +1 RNG
                                  </span>
                                )}
                              {selUnit.type !== 'giant' && (
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                                    selUnit.isVeteran
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {selUnit.isVeteran
                                    ? '★ Veteran'
                                    : `Kills ${selUnit.kills}/3`}
                                </span>
                              )}
                              {UNITS[selUnit.type].persist &&
                                selUnit.hasMoved &&
                                !selUnit.hasAttacked && (
                                  <span className="flex items-center gap-0.5 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-extrabold text-orange-800">
                                    <Zap className="h-3 w-3" />
                                    Persist Chain Ready!
                                  </span>
                                )}
                              {UNITS[selUnit.type].escape &&
                                selUnit.hasAttacked &&
                                !selUnit.hasMoved && (
                                  <span className="flex items-center gap-0.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-800">
                                    <Zap className="h-3 w-3" />
                                    Escape Move Ready!
                                  </span>
                                )}
                              </span>
                            );
                          })()}
                          {showingCityPanel && selCity && (
                            <span className="font-mono-num">
                              Pop {selCity.population}/{selCity.populationTarget}{' '}
                              · Army {getCityUnitCount(state, selCity.id)}/
                              {getCityUnitCap(state, selCity)}
                            </span>
                          )}
                          {!selUnit && !selCity && selTile!.resource !== 'none' && (
                            <span className="capitalize text-amber-700">
                              Natural Resource: {selTile!.resource}
                              {selTile!.resource === 'whales' &&
                              !selTile!.ownerCityId
                                ? ' · Explored Ocean (Harvestable with Navigation)'
                                : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Dual Unit / City Switcher when a friendly unit occupies a friendly city */}
                      {hasBothUnitAndCity && (() => {
                        const canTrainMore =
                          selCity !== null &&
                          getCityUnitCount(state, selCity.id) <
                            getCityUnitCap(state, selCity) &&
                          human.stars >= 2;
                        return (
                          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-extrabold">
                            <button
                              type="button"
                              onClick={() => setDockMode('unit')}
                              className={`rounded-md px-2.5 py-0.5 transition-colors ${
                                dockMode === 'unit'
                                  ? 'bg-teal-500 text-white shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Unit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDockMode('city');
                                onInspectCityTab?.();
                              }}
                              className={`relative flex items-center gap-1 rounded-md px-2.5 py-0.5 transition-colors ${
                                dockMode === 'city'
                                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                              title={
                                canTrainMore
                                  ? 'City has open army capacity — move unit off to train'
                                  : 'Inspect City'
                              }
                            >
                              <span>City</span>
                              {canTrainMore && dockMode !== 'city' && (
                                <span
                                  className="h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-emerald-200"
                                  aria-label="Army capacity available"
                                />
                              )}
                            </button>
                          </div>
                        );
                      })()}

                      {selOwnerCity && (
                        <button
                          type="button"
                          onClick={() => onFocusCity(selOwnerCity.id)}
                          className="flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-950 transition-colors hover:bg-amber-100 whitespace-nowrap"
                          title={`Jump to ${selOwnerCity.name}`}
                        >
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                            style={{
                              backgroundColor:
                                TRIBES[state.tribes[selOwnerCity.ownerId].tribeId]
                                  .accentHex,
                            }}
                          />
                          {selOwnerCity.isCapital && (
                            <Crown className="h-3 w-3 shrink-0 fill-amber-400 text-amber-600" />
                          )}
                          <span>
                            {selCity?.id === selOwnerCity.id
                              ? `${selOwnerCity.name} ${selOwnerCity.isCapital ? 'Capital' : 'Center'}`
                              : `${selOwnerCity.isCapital ? 'Capital' : 'Village'}: ${selOwnerCity.name}`}
                          </span>
                        </button>
                      )}
                      <span className="font-mono-num text-[11px] font-semibold text-slate-400">
                        ({selTile!.x}, {selTile!.y})
                      </span>
                    </div>
                  </div>

                  {/* Tactile Illustrated Action Buttons Row */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* 1. Unit Actions */}
                    {showingUnitPanel && selUnit && (
                      <>
                        {canCaptureAt(state, selUnit.id) && (
                          <button
                            type="button"
                            onClick={() => onCaptureSettlement(selUnit.id)}
                            className="flex items-center gap-2 rounded-xl border-b-[3px] border-amber-600 bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-sm transition-transform hover:bg-amber-300 active:translate-y-[1px] whitespace-nowrap"
                          >
                            <Flag className="h-4 w-4" />
                            Capture{' '}
                            {selTile!.improvement === 'village'
                              ? 'Village'
                              : 'City'}
                          </button>
                        )}
                        {selTile!.resource === 'whales' &&
                          hasTech(human, 'navigation') && (
                            <button
                              type="button"
                              onClick={() =>
                                onPerformTileAction(selTile!.index, 'whale')
                              }
                              className="flex items-center gap-2 rounded-xl border-b-[3px] border-sky-700 bg-sky-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition-transform hover:bg-sky-400 active:translate-y-[1px] whitespace-nowrap"
                            >
                              <Sparkles className="h-4 w-4" />
                              Hunt Whales (+10★)
                            </button>
                          )}
                        {!selUnit.hasMoved &&
                          !selUnit.hasAttacked &&
                          selUnit.hp < selUnit.maxHp && (
                            <button
                              type="button"
                              onClick={() => onHealUnit(selUnit.id)}
                              className="flex items-center gap-2 rounded-xl border-b-[3px] border-emerald-700 bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition-transform hover:bg-emerald-400 active:translate-y-[1px] whitespace-nowrap"
                            >
                              <Heart className="h-4 w-4" />
                              Recover HP
                            </button>
                          )}
                        {selUnit.type === 'boat' &&
                          hasTech(human, 'navigation') && (() => {
                            const carriedName =
                              UNITS[selUnit.carriedType ?? 'warrior'].name;
                            const nextMaxHp = Math.max(selUnit.maxHp, 15);
                            const hpNote =
                              selUnit.maxHp > 15
                                ? `Keeps ${selUnit.maxHp} HP ${carriedName}`
                                : `${carriedName} · ${nextMaxHp} Hull HP`;
                            return (
                              <button
                                type="button"
                                disabled={human.stars < 10}
                                onClick={() => onUpgradeBattleship(selUnit.id)}
                                className="flex items-center gap-2 rounded-xl border-b-[3px] border-sky-700 bg-sky-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition-transform hover:bg-sky-400 active:translate-y-[1px] disabled:opacity-45 whitespace-nowrap"
                                title={`Upgrade Boat to Battleship (${hpNote})`}
                              >
                                <Ship className="h-4 w-4" />
                                <span>
                                  Upgrade Battleship · 10★{' '}
                                  <span className="font-semibold text-sky-100">
                                    ({hpNote})
                                  </span>
                                </span>
                              </button>
                            );
                          })()}

                        {/* Inline Disband Confirmation (accurate carried-unit refund!) */}
                        {(() => {
                          const refund = getUnitDisbandRefund(selUnit);
                          return confirmDisbandId === selUnit.id ? (
                            <div className="flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDisbandUnit(selUnit.id);
                                  setConfirmDisbandId(null);
                                }}
                                className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white hover:bg-rose-500 whitespace-nowrap"
                              >
                                Confirm Disband
                                {refund > 0 ? ` (+${refund}★)` : ''}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDisbandId(null)}
                                className="rounded-lg px-2 py-1 text-xs font-bold text-slate-600 hover:bg-white"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDisbandId(selUnit.id)}
                              className="flex items-center gap-1.5 rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Disband{refund > 0 ? ` (+${refund}★)` : ''}
                            </button>
                          );
                        })()}

                        {hasBothUnitAndCity && (
                          <span className="ml-1 text-[11px] font-semibold text-slate-500">
                            Standing in {selCity!.name} · Switch to{' '}
                            <button
                              type="button"
                              onClick={() => {
                                setDockMode('city');
                                onInspectCityTab?.();
                              }}
                              className="font-extrabold text-amber-700 underline hover:text-amber-900"
                            >
                              City
                            </button>{' '}
                            to inspect
                          </span>
                        )}
                      </>
                    )}

                    {/* 2. City Training Cards with Low-Poly Unit Portraits */}
                    {showingCityPanel && selCity && (
                      <>
                        {selUnit ? (
                          <span className="text-xs font-semibold text-amber-800">
                            Move your {UNITS[selUnit.type].name} off{' '}
                            {selCity.name} to train a new unit here. (Army{' '}
                            {getCityUnitCount(state, selCity.id)}/
                            {getCityUnitCap(state, selCity)})
                          </span>
                        ) : getCityUnitCount(state, selCity.id) >=
                          getCityUnitCap(state, selCity) ? (
                          <span className="text-xs font-semibold text-amber-800">
                            Army cap full ({getCityUnitCount(state, selCity.id)}
                            /{getCityUnitCap(state, selCity)}). Harvest
                            resources to level up {selCity.name}.
                          </span>
                        ) : (
                          TRAINABLE_UNITS.filter(
                            (u) =>
                              !u.techRequired || hasTech(human, u.techRequired),
                          ).map((u) => {
                            const trainCost = getUnitTrainCost(human, u.type);
                            const canAfford = human.stars >= trainCost;
                            const isDiscounted = trainCost < u.cost;
                            const isFerroSword =
                              human.tribeId === 'ferro' && u.type === 'swordsman';
                            return (
                              <button
                                key={u.type}
                                type="button"
                                disabled={!canAfford}
                                onClick={() => onTrainUnit(selCity.id, u.type)}
                                className={`flex items-center gap-2 rounded-xl border border-b-[3px] px-3 py-1.5 text-left transition-transform active:translate-y-[1px] whitespace-nowrap ${
                                  canAfford
                                    ? 'border-teal-300 border-b-teal-500 bg-teal-50 text-slate-900 hover:bg-teal-100'
                                    : 'border-slate-200 border-b-slate-300 bg-slate-100 text-slate-400'
                                }`}
                                title={
                                  isFerroSword
                                    ? `${u.description} Iron Guild: spawns with 17 HP.`
                                    : isDiscounted
                                      ? `${u.description} Desert Lancers: -1★ discount.`
                                      : u.description
                                }
                              >
                                <UnitPortraitIcon
                                  unitType={u.type}
                                  accentHex={humanDef.accentHex}
                                  className="h-7 w-7 shrink-0"
                                />
                                <div>
                                  <div className="text-xs font-extrabold leading-tight">
                                    {u.name}
                                  </div>
                                  <div className="flex items-center gap-1 font-mono-num text-[11px] font-bold text-amber-600">
                                    <span>{trainCost}★</span>
                                    {isFerroSword && (
                                      <span className="text-[10px] text-violet-700">
                                        17HP
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </>
                    )}

                    {/* 3. Tile Harvest, Improvement & Special Landmark Cards */}
                    {!selCity &&
                      tileActions.map((act) => {
                        const criteriaMet = act.meetsCriteria !== false;
                        const canExecute =
                          act.unlocked && act.affordable && criteriaMet;
                        const isLandmark = act.kind === 'landmark';
                        return (
                          <button
                            key={act.id}
                            type="button"
                            disabled={!canExecute}
                            onClick={() =>
                              onPerformTileAction(selectedTileIndex!, act.id)
                            }
                            className={`flex items-center gap-2 rounded-xl border border-b-[3px] px-3 py-1.5 text-left transition-transform active:translate-y-[1px] whitespace-nowrap ${
                              canExecute
                                ? isLandmark
                                  ? 'border-emerald-400 border-b-emerald-600 bg-gradient-to-r from-amber-50 to-emerald-50 text-slate-900 hover:from-amber-100 hover:to-emerald-100'
                                  : 'border-amber-300 border-b-amber-500 bg-amber-50 text-slate-900 hover:bg-amber-100'
                                : 'border-slate-200 border-b-slate-300 bg-slate-100 text-slate-500 opacity-75'
                            }`}
                            title={act.description}
                          >
                            <ActionTileIcon
                              actionId={act.id}
                              className="h-7 w-7 shrink-0"
                            />
                            <div>
                              <div className="text-xs font-extrabold leading-tight">
                                {act.label}
                              </div>
                              <div className="flex items-center gap-1.5 font-mono-num text-[11px] font-bold">
                                {isLandmark ? (
                                  <span className="font-sans text-[10px] font-extrabold text-amber-700">
                                    Free
                                  </span>
                                ) : (
                                  act.cost > 0 && (
                                    <span className="text-amber-700">
                                      {act.cost}★
                                    </span>
                                  )
                                )}
                                {act.popGain && (
                                  <span className="text-emerald-700">
                                    +{act.popGain} Pop
                                  </span>
                                )}
                                {act.starGain && (
                                  <span className="text-amber-700">
                                    +{act.starGain}★
                                  </span>
                                )}
                                {!act.unlocked && act.requiresTech && (
                                  <span className="font-sans text-[10px] text-rose-600">
                                    Needs {TECHS[act.requiresTech].name}
                                  </span>
                                )}
                                {act.unlocked &&
                                  !criteriaMet &&
                                  act.requirementNote && (
                                    <span className="font-sans text-[10px] text-rose-600">
                                      {act.requirementNote}
                                    </span>
                                  )}
                              </div>
                            </div>
                          </button>
                        );
                      })}

                    {/* Helpful guidance when no direct action is open */}
                    {!isOwnedUnit &&
                      !isOwnedCity &&
                      tileActions.length === 0 && (
                        <span className="text-xs font-medium text-slate-600">
                          {selUnit
                            ? 'Rival unit. Select an allied unit in range to see deterministic combat damage.'
                            : selTile!.improvement === 'ruins'
                              ? 'Ancient Ruins. Move any unit onto this tile to claim treasure, a free tech, +3 Pop, or a Veteran Swordsman.'
                              : selTile!.improvement === 'village'
                                ? 'Neutral village. Move a unit onto it and capture next turn to found a city.'
                                : 'Explore with scouts or expand city borders to harvest this tile.'}
                        </span>
                      )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom-Right: MiniMap & Primary Tactile End Turn Button */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            {showMiniMap && (
              <MiniMap state={state} onJumpToTile={onJumpToTile} />
            )}

            <button
              type="button"
              onClick={onEndTurn}
              className={`flex h-12 items-center gap-2 rounded-xl border-b-[4px] px-6 text-sm font-extrabold shadow-xl transition-transform active:translate-y-[1px] whitespace-nowrap ${
                readyUnitsCount === 0
                  ? 'border-amber-600 bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'border-slate-300 bg-white/96 text-slate-900 hover:bg-white'
              }`}
              title="End Turn (Space)"
            >
              <SkipForward className="h-4 w-4" />
              <span>End Turn</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

