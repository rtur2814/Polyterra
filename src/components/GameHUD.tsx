import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Crown,
  Flag,
  GraduationCap,
  Heart,
  Home,
  Map as MapIcon,
  Menu,
  Minus,
  Plus,
  Shield,
  Ship,
  SkipForward,
  Swords,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LANDMARKS, TECHS, TRAINABLE_UNITS, TRIBES, UNITS } from '../game/data';
import {
  canCaptureAt,
  getCityAt,
  getCityUnitCap,
  getCityUnitCount,
  getLandmarkStatuses,
  getTileActions,
  getTribeCities,
  getTribeIncome,
  getTribeUnits,
  getUnitAt,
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

interface GameHUDProps {
  state: GameState;
  selectedTileIndex: number | null;
  highlightedCityId: string | null;
  activeSaveSlot: SaveSlotIndex | null;
  tutorialActive: boolean;
  combatForecast: CombatForecast | null;
  cityBadges: ProjectedCityBadge[];
  unitBadges: ProjectedUnitBadge[];
  floatTexts: ProjectedFloatText[];
  muted: boolean;
  onToggleMute: () => void;
  onOpenTechTree: () => void;
  onOpenLandmarks: () => void;
  onOpenMenu: () => void;
  onReturnToTitle: () => void;
  onToggleTutorial: () => void;
  onFocusCity: (cityId: string) => void;
  onEndTurn: () => void;
  onCenterCapital: () => void;
  onJumpToTile: (x: number, y: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onPerformTileAction: (tileIndex: number, actionId: string) => void;
  onTrainUnit: (cityId: string, unitType: UnitType) => void;
  onCaptureSettlement: (unitId: string) => void;
  onHealUnit: (unitId: string) => void;
  onUpgradeBattleship: (unitId: string) => void;
  onDisbandUnit: (unitId: string) => void;
  onCycleReadyUnit: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  state,
  selectedTileIndex,
  highlightedCityId,
  activeSaveSlot,
  tutorialActive,
  combatForecast,
  cityBadges,
  unitBadges,
  floatTexts,
  muted,
  onToggleMute,
  onOpenTechTree,
  onOpenLandmarks,
  onOpenMenu,
  onReturnToTitle,
  onToggleTutorial,
  onFocusCity,
  onEndTurn,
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
}) => {
  const [showMiniMap, setShowMiniMap] = useState(state.size >= 18);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') {
        setShowMiniMap((v) => !v);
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
  const readyUnitsCount = getTribeUnits(state, state.humanTribeId).filter(
    (u) => !u.hasMoved || (!u.hasAttacked && UNITS[u.type].dash),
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

  const isOwnedUnit = selUnit && selUnit.ownerId === state.humanTribeId;
  const isOwnedCity = selCity && selCity.ownerId === state.humanTribeId;
  const hasDockContent = selTile !== null && selExplored;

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
                backgroundColor: u.canAct ? '#FFFFFF' : 'rgba(241, 245, 249, 0.92)',
                borderColor: u.canAct ? '#14B8A6' : u.accentHex,
                color: '#0F172A',
              }}
            >
              <span className="font-mono-num">{u.hp}</span>
              {u.isVeteran && (
                <StarIcon className="h-2.5 w-2.5 text-amber-500" />
              )}
            </div>
          </div>
        ))}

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
        {/* TOP PERIMETER STRIP */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Sunlit Empire Status Bar */}
          <div className="pointer-events-auto flex items-center gap-3.5 rounded-2xl border-2 border-white/90 border-b-[3px] border-b-slate-300 bg-white/95 px-3.5 py-2 text-slate-900 shadow-lg">
            <div className="flex items-center gap-2">
              <TribeEmblem tribeId={human.tribeId} className="h-7 w-7 shrink-0" />
              <span className="font-display text-sm font-extrabold text-slate-900 whitespace-nowrap">
                {human.name}
              </span>
              <span className="hidden rounded-md bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-500 md:inline-block">
                {activeSaveSlot !== null ? `Slot ${activeSaveSlot + 1}` : 'Tutorial'}
              </span>
            </div>

            <div className="h-5 w-px bg-slate-200" />

            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <StarIcon className="h-4 w-4 text-amber-500" />
              <span className="font-mono-num text-sm font-extrabold text-slate-900">
                {human.stars}
              </span>
              <span className="font-mono-num text-xs font-bold text-emerald-700">
                (+{income}/turn)
              </span>
            </div>

            <div className="hidden h-5 w-px bg-slate-200 sm:block" />

            <div className="hidden items-center gap-2 text-xs font-semibold text-slate-600 sm:flex whitespace-nowrap">
              <span>
                Turn{' '}
                <strong className="font-mono-num text-slate-900">
                  {state.turn}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Cities{' '}
                <strong className="font-mono-num text-slate-900">
                  {totalCities}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Rivals{' '}
                <strong className="font-mono-num text-slate-900">
                  {aliveRivals}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Score{' '}
                <strong className="font-mono-num text-slate-900">
                  {human.score.toLocaleString()}
                </strong>
              </span>
            </div>
          </div>

          {/* Right: Warm Tactile Utility Buttons */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenTechTree}
              className="flex h-10 items-center gap-2 rounded-xl border-b-[3px] border-amber-600 bg-amber-400 px-4 text-xs font-extrabold text-slate-950 shadow-md transition-transform hover:bg-amber-300 active:translate-y-[1px] whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4" />
              <span>Tech Tree</span>
              <span className="font-mono-num text-amber-950/75">
                {human.unlockedTechs.length}/18
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenLandmarks}
              className={`relative flex h-10 items-center gap-1.5 rounded-xl border-b-[3px] px-3.5 text-xs font-extrabold shadow-md transition-transform active:translate-y-[1px] whitespace-nowrap ${
                landmarksReady > 0
                  ? 'border-emerald-700 bg-emerald-500 text-white hover:bg-emerald-400'
                  : 'border-slate-300 bg-white/95 text-slate-800 hover:bg-white'
              }`}
              title="Special Landmarks (+3 Population) (L)"
            >
              <Trophy className="h-4 w-4" />
              <span className="hidden sm:inline">Landmarks</span>
              <span
                className={`font-mono-num ${
                  landmarksReady > 0 ? 'text-emerald-100' : 'text-slate-500'
                }`}
              >
                {landmarksBuilt}/{landmarkStatuses.length}
              </span>
              {landmarksReady > 0 && (
                <span className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 font-mono-num text-[10px] font-black text-slate-950 shadow-xs">
                  +{landmarksReady}
                </span>
              )}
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
              className="flex h-10 w-10 items-center justify-center rounded-xl border-b-[3px] border-slate-300 bg-white/95 text-slate-700 shadow-md transition-transform hover:bg-white hover:text-slate-950 active:translate-y-[1px]"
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
              className={`flex h-10 w-10 items-center justify-center rounded-xl border-b-[3px] shadow-md transition-transform active:translate-y-[1px] ${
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
              onClick={onReturnToTitle}
              className="flex h-10 w-10 items-center justify-center rounded-xl border-b-[3px] border-slate-300 bg-white/95 text-slate-700 shadow-md transition-transform hover:bg-white hover:text-slate-950 active:translate-y-[1px]"
              title="Main Menu & Save Slots"
              aria-label="Return to Main Menu"
            >
              <Home className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenMenu}
              className="flex h-10 w-10 items-center justify-center rounded-xl border-b-[3px] border-slate-300 bg-white/95 text-slate-700 shadow-md transition-transform hover:bg-white hover:text-slate-950 active:translate-y-[1px]"
              title="New Match / Setup"
              aria-label="Open match setup"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* FLOATING DETERMINISTIC COMBAT FORECAST */}
        {combatForecast && (
          <div className="mx-auto my-2 flex items-center gap-3.5 rounded-xl border-2 border-rose-400 bg-white/96 px-4 py-2 text-xs text-slate-900 shadow-xl">
            <div className="flex items-center gap-1.5 font-extrabold text-rose-600">
              <Swords className="h-4 w-4" />
              <span>Combat Preview</span>
            </div>
            <span className="font-mono-num font-extrabold text-teal-700">
              Deal {combatForecast.attackerDamageDealt}
              {!combatForecast.defenderSurvives ? ' (Defeats!)' : ''}
            </span>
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
        )}

        {/* BOTTOM PERIMETER */}
        <div className="flex items-end justify-between gap-3">
          {/* Bottom-Left: Ready Units & Zoom */}
          <div className="pointer-events-auto flex flex-col gap-2">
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
                  {/* Selection Header with Miniature Portrait */}
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <div className="flex items-center gap-2.5 text-xs">
                      {selUnit ? (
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
                          {!selUnit && selCity?.isCapital && (
                            <Crown className="h-4 w-4 shrink-0 fill-amber-400 text-amber-600" />
                          )}
                          <span>
                            {selUnit
                              ? `${TRIBES[state.tribes[selUnit.ownerId].tribeId].name} ${UNITS[selUnit.type].name}`
                              : selCity
                                ? `${selCity.name}${selCity.isCapital ? ' · Capital' : ''} · Level ${selCity.level}`
                                : selTile!.improvement !== 'none'
                                  ? selTile!.improvement in LANDMARKS
                                    ? LANDMARKS[selTile!.improvement as LandmarkId].name
                                    : selTile!.improvement.replace('_', ' ')
                                  : selTile!.terrain.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600">
                          {selUnit && (
                            <span className="font-mono-num">
                              HP {selUnit.hp}/{selUnit.maxHp} · ATK{' '}
                              {UNITS[selUnit.type].atk} · DEF{' '}
                              {UNITS[selUnit.type].def} · RNG{' '}
                              {UNITS[selUnit.type].range}
                            </span>
                          )}
                          {!selUnit && selCity && (
                            <span className="font-mono-num">
                              Pop {selCity.population}/{selCity.populationTarget}{' '}
                              · Army {getCityUnitCount(state, selCity.id)}/
                              {getCityUnitCap(state, selCity)}
                            </span>
                          )}
                          {!selUnit && !selCity && selTile!.resource !== 'none' && (
                            <span className="capitalize text-amber-700">
                              Natural Resource: {selTile!.resource}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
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
                    {isOwnedUnit && selUnit && (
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
                          hasTech(human, 'navigation') && (
                            <button
                              type="button"
                              disabled={human.stars < 10}
                              onClick={() => onUpgradeBattleship(selUnit.id)}
                              className="flex items-center gap-2 rounded-xl border-b-[3px] border-sky-700 bg-sky-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition-transform hover:bg-sky-400 active:translate-y-[1px] disabled:opacity-45 whitespace-nowrap"
                            >
                              <Ship className="h-4 w-4" />
                              Upgrade Battleship · 10★
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => onDisbandUnit(selUnit.id)}
                          className="flex items-center gap-1.5 rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Disband
                        </button>
                      </>
                    )}

                    {/* 2. City Training Cards with Low-Poly Unit Portraits */}
                    {isOwnedCity && selCity && !selUnit && (
                      <>
                        {getCityUnitCount(state, selCity.id) >=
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
                            const canAfford = human.stars >= u.cost;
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
                                title={u.description}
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
                                  <div className="font-mono-num text-[11px] font-bold text-amber-600">
                                    {u.cost}★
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
