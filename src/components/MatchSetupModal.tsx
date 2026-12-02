import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Compass,
  Crown,
  Flame,
  Infinity as InfinityIcon,
  Play,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { MAP_SIZE_PRESETS, TECHS, TRIBE_LIST, TRIBES } from '../game/data';
import {
  AIDifficulty,
  GameMode,
  MapSize,
  MapType,
  MatchConfig,
  SaveSlotIndex,
  SaveSlotSummary,
  TribeId,
} from '../game/types';
import { TribeEmblem } from './TribeEmblem';
import { TribeSceneBackground } from './TribeSceneBackground';

const COVER_IMAGE_URL = '/src/assets/images/polyterra_cover_1796154538190.jpg';

interface MatchSetupModalProps {
  saveSlots: (SaveSlotSummary | null)[];
  initialSlot: SaveSlotIndex;
  onClose: () => void;
  onStartMatch: (config: MatchConfig, targetSlot: SaveSlotIndex) => void;
}

const MapTerrainPreview: React.FC<{ type: MapType }> = ({ type }) => {
  if (type === 'continents') {
    return (
      <svg viewBox="0 0 64 42" className="h-9 w-14 shrink-0 rounded" aria-hidden="true">
        <rect width="64" height="42" fill="#0EA5E9" rx="4" />
        <polygon points="6,14 20,7 28,17 24,33 9,31" fill="#65A30D" />
        <polygon points="10,16 19,12 23,20 13,26" fill="#84CC16" />
        <polygon points="36,11 54,9 59,24 46,35 34,27" fill="#65A30D" />
        <polygon points="41,15 51,14 54,23 43,28" fill="#84CC16" />
      </svg>
    );
  }
  if (type === 'archipelago') {
    return (
      <svg viewBox="0 0 64 42" className="h-9 w-14 shrink-0 rounded" aria-hidden="true">
        <rect width="64" height="42" fill="#0284C7" rx="4" />
        <polygon points="8,11 19,8 22,18 11,20" fill="#34D399" />
        <polygon points="34,7 45,9 43,17 31,15" fill="#4ADE80" />
        <polygon points="46,23 58,21 57,33 44,32" fill="#34D399" />
        <polygon points="16,27 29,25 32,36 18,37" fill="#65A30D" />
        <circle cx="33" cy="23" r="2.5" fill="#FDE68A" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 42" className="h-9 w-14 shrink-0 rounded" aria-hidden="true">
      <rect width="64" height="42" fill="#D9A04E" rx="4" />
      <polygon points="0,24 22,14 44,22 64,12 64,42 0,42" fill="#EAB354" />
      <polygon points="12,18 22,9 32,18" fill="#B45309" />
      <polygon points="38,24 47,15 56,24" fill="#9A5424" />
      <ellipse cx="28" cy="31" rx="7" ry="4" fill="#38BDF8" />
    </svg>
  );
};

export const MatchSetupModal: React.FC<MatchSetupModalProps> = ({
  saveSlots,
  initialSlot,
  onClose,
  onStartMatch,
}) => {
  const [playerTribe, setPlayerTribe] = useState<TribeId>('solari');
  const [mapSize, setMapSize] = useState<MapSize>(14);
  const [mapType, setMapType] = useState<MapType>('continents');
  const [gameMode, setGameMode] = useState<GameMode>('domination');
  const [opponentCount, setOpponentCount] = useState<number>(3);
  const [aiDifficulty, setAiDifficulty] = useState<AIDifficulty>('normal');
  const [targetSlot, setTargetSlot] = useState<SaveSlotIndex>(initialSlot);
  const [coverFailed, setCoverFailed] = useState(false);

  const selectedTribeDef = TRIBES[playerTribe];
  const selectedStartTech = TECHS[selectedTribeDef.startingTech];
  const sizeIndex = MAP_SIZE_PRESETS.findIndex((p) => p.size === mapSize);
  const activeSizePreset = MAP_SIZE_PRESETS[sizeIndex] ?? MAP_SIZE_PRESETS[1];

  const previewRivals = TRIBE_LIST.filter((t) => t.id !== playerTribe);

  const handleSizeByIndex = (idx: number) => {
    const preset = MAP_SIZE_PRESETS[idx];
    if (!preset) return;
    setMapSize(preset.size);
    if (opponentCount > preset.maxAI) {
      setOpponentCount(preset.maxAI);
    }
  };

  const handleStart = () => {
    onStartMatch(
      {
        playerTribe,
        mapSize,
        mapType,
        gameMode,
        opponentCount,
        aiDifficulty,
      },
      targetSlot,
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-gradient-to-br from-sky-400 via-sky-300 to-teal-400 text-slate-900">
      {/* Full-Bleed Polyterra Cover Artwork Backdrop */}
      {!coverFailed && (
        <img
          src={COVER_IMAGE_URL}
          alt="Polyterra sunlit low-poly island world cover artwork"
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
      )}
      {/* Measured atmospheric readability scrim over cover art */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(15, 23, 42, 0.52) 0%, rgba(15, 23, 42, 0.34) 45%, rgba(15, 23, 42, 0.68) 100%)',
        }}
      />

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-5 py-4 md:px-8">
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-2 rounded-lg border border-white/25 bg-slate-900/82 px-3.5 py-2 text-xs font-semibold text-white shadow-md transition-colors hover:bg-slate-900 whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div className="text-center">
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(15,23,42,0.5)] md:text-3xl">
            Choose Your Tribe & World
          </h2>
        </div>

        <div className="w-[74px]" aria-hidden="true" />
      </header>

      {/* Main Content Stage */}
      <div className="poly-scroll relative z-10 flex-1 overflow-y-auto px-4 pb-6 md:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-5">
          {/* SECTION 1: 6 Live Animated Tribe Showcase Cards */}
          <section>
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2 px-1">
              <h3 className="font-display text-base font-bold text-white drop-shadow-[0_1px_4px_rgba(15,23,42,0.75)]">
                1. Pick Your Tribe
              </h3>
              <span className="text-xs font-medium text-white/95 drop-shadow-[0_1px_3px_rgba(15,23,42,0.85)]">
                {selectedTribeDef.name} · {selectedStartTech.name} ·{' '}
                <strong className="text-amber-300">
                  {selectedTribeDef.passiveName}:
                </strong>{' '}
                {selectedTribeDef.passiveDesc}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {TRIBE_LIST.map((t) => {
                const selected = playerTribe === t.id;
                const startTech = TECHS[t.startingTech];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPlayerTribe(t.id)}
                    className={`group relative h-36 overflow-hidden rounded-xl border-2 text-left shadow-lg transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 md:h-40 ${
                      selected
                        ? 'scale-[1.01] border-amber-300 ring-2 ring-amber-300/60 shadow-2xl'
                        : 'border-white/55 hover:border-white'
                    }`}
                  >
                    {/* Live Animated Tribe Diorama Background */}
                    <div className="absolute inset-0 transition-transform duration-300 group-hover:scale-105">
                      <TribeSceneBackground tribeId={t.id} />
                    </div>

                    {/* Measured bottom contrast scrim for crisp white typography */}
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(15,23,42,0.08) 0%, rgba(15,23,42,0.22) 45%, rgba(15,23,42,0.88) 100%)',
                      }}
                    />

                    {/* Top Row: Crest & Selected Check */}
                    <div className="relative z-10 flex items-start justify-between p-3">
                      <TribeEmblem
                        tribeId={t.id}
                        className="h-9 w-9 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                      />
                      {selected && (
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-md">
                          <Check className="h-4 w-4 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    {/* Bottom Info Overlay */}
                    <div className="absolute inset-x-0 bottom-0 z-10 p-3.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-lg font-extrabold leading-tight text-white drop-shadow">
                          {t.name}
                        </span>
                        <span className="text-xs font-bold text-amber-300 whitespace-nowrap drop-shadow">
                          {startTech.name}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[11px] font-medium text-slate-200/90">
                        {t.tagline}
                      </p>
                      <p className="mt-1 line-clamp-1 text-[11px] font-bold text-emerald-300 drop-shadow">
                        {t.passiveName}:{' '}
                        <span className="font-semibold text-white/95">
                          {t.passiveDesc}
                        </span>
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* SECTION 2: Bright, Visual, User-Friendly Match Settings Panel */}
          <section className="rounded-2xl border border-white/75 bg-white/92 p-5 shadow-2xl">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Column A: World Size Slider + Visual Map Scale */}
              <div className="flex flex-col justify-between gap-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-sm font-bold text-slate-900">
                    World Size
                  </span>
                  <span className="font-mono-num text-xs font-bold text-teal-700">
                    {activeSizePreset.label} · {activeSizePreset.size}×
                    {activeSizePreset.size}
                  </span>
                </div>

                {/* Friendly Range Slider with Snap Dots */}
                <div className="rounded-xl bg-slate-100 px-4 py-3">
                  <input
                    type="range"
                    min={0}
                    max={MAP_SIZE_PRESETS.length - 1}
                    step={1}
                    value={sizeIndex}
                    onChange={(e) => handleSizeByIndex(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-teal-600"
                    aria-label="Map Size"
                  />
                  <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    {MAP_SIZE_PRESETS.map((p, idx) => (
                      <button
                        key={p.size}
                        type="button"
                        onClick={() => handleSizeByIndex(idx)}
                        className={`transition-colors ${
                          idx === sizeIndex
                            ? 'font-bold text-slate-950'
                            : 'hover:text-slate-800'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Game Mode Visual Toggle */}
                <div>
                  <span className="font-display mb-2 block text-sm font-bold text-slate-900">
                    Play Mode
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setGameMode('domination')}
                      className={`flex flex-col items-start gap-1 rounded-xl border-2 px-2.5 py-2 text-left transition-colors ${
                        gameMode === 'domination'
                          ? 'border-amber-500 bg-amber-50 text-slate-900'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <Crown
                        className={`h-4 w-4 shrink-0 ${
                          gameMode === 'domination'
                            ? 'text-amber-600'
                            : 'text-slate-400'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-bold leading-tight">
                          Domination
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Conquer all
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGameMode('glory')}
                      className={`flex flex-col items-start gap-1 rounded-xl border-2 px-2.5 py-2 text-left transition-colors ${
                        gameMode === 'glory'
                          ? 'border-violet-500 bg-violet-50 text-slate-900'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <Trophy
                        className={`h-4 w-4 shrink-0 ${
                          gameMode === 'glory'
                            ? 'text-violet-600'
                            : 'text-slate-400'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-bold leading-tight">
                          Glory
                        </div>
                        <div className="text-[10px] text-slate-500">
                          30-turn score
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGameMode('endless')}
                      className={`flex flex-col items-start gap-1 rounded-xl border-2 px-2.5 py-2 text-left transition-colors ${
                        gameMode === 'endless'
                          ? 'border-teal-500 bg-teal-50 text-slate-900'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <InfinityIcon
                        className={`h-4 w-4 shrink-0 ${
                          gameMode === 'endless'
                            ? 'text-teal-600'
                            : 'text-slate-400'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-bold leading-tight">
                          Endless
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Sandbox
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              {/* Column B: Illustrated Map Terrain Thumbnails */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-slate-900">
                    World Terrain
                  </span>
                  <Compass className="h-4 w-4 text-sky-600" />
                </div>
                <div className="flex flex-col gap-2">
                  {(
                    [
                      {
                        id: 'continents',
                        label: 'Continents',
                        desc: 'Balanced seas & lush landmasses',
                      },
                      {
                        id: 'archipelago',
                        label: 'Archipelago',
                        desc: 'Scattered islands built for naval fleets',
                      },
                      {
                        id: 'drylands',
                        label: 'Drylands',
                        desc: 'Wide overland fronts & fast expansion',
                      },
                    ] as const
                  ).map((m) => {
                    const active = mapType === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMapType(m.id)}
                        className={`flex items-center gap-3 rounded-xl border-2 p-2 text-left transition-colors ${
                          active
                            ? 'border-sky-500 bg-sky-50 text-slate-900'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <MapTerrainPreview type={m.id} />
                        <div className="min-w-0">
                          <div className="text-xs font-bold">{m.label}</div>
                          <div className="truncate text-[11px] text-slate-500">
                            {m.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Column C: Visual Rival Tribe Slots & Friendly Difficulty */}
              <div className="flex flex-col justify-between gap-4">
                <div>
                  <div className="mb-2 flex items-baseline justify-between">
                    <span className="font-display text-sm font-bold text-slate-900">
                      Rival AI Tribes
                    </span>
                    <span className="font-mono-num text-xs font-bold text-slate-700">
                      {opponentCount} {opponentCount === 1 ? 'Rival' : 'Rivals'}{' '}
                      <span className="font-normal text-slate-400">
                        (max {activeSizePreset.maxAI})
                      </span>
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {previewRivals.map((rival, idx) => {
                      const countVal = idx + 1;
                      const disallowed = countVal > activeSizePreset.maxAI;
                      const included = !disallowed && countVal <= opponentCount;
                      return (
                        <button
                          key={rival.id}
                          type="button"
                          disabled={disallowed}
                          onClick={() => setOpponentCount(countVal)}
                          className={`flex flex-col items-center gap-1 rounded-xl border-2 py-2 transition-all ${
                            disallowed
                              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-300 opacity-35 grayscale'
                              : included
                                ? 'border-slate-800 bg-slate-900 text-white shadow-sm'
                                : 'border-slate-200 bg-slate-100 text-slate-400 opacity-55 hover:opacity-85'
                          }`}
                          title={
                            disallowed
                              ? `Choose a larger map size for ${countVal} rivals`
                              : `Play against ${countVal} AI ${
                                  countVal === 1 ? 'rival' : 'rivals'
                                }`
                          }
                        >
                          <TribeEmblem tribeId={rival.id} className="h-7 w-7" />
                          <span className="font-mono-num text-[11px] font-bold">
                            {countVal}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="font-display mb-2 block text-sm font-bold text-slate-900">
                    AI Challenge
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'easy', label: 'Easy', icon: Sparkles, activeCls: 'border-emerald-500 bg-emerald-50 text-emerald-900' },
                        { id: 'normal', label: 'Normal', icon: Shield, activeCls: 'border-amber-500 bg-amber-50 text-amber-900' },
                        { id: 'hard', label: 'Hard', icon: Flame, activeCls: 'border-rose-500 bg-rose-50 text-rose-900' },
                      ] as const
                    ).map((d) => {
                      const Icon = d.icon;
                      const active = aiDifficulty === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setAiDifficulty(d.id)}
                          className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 py-2.5 text-xs font-bold transition-colors ${
                            active
                              ? d.activeCls
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          <span>{d.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Bottom Launch Bar */}
      <footer className="relative z-10 border-t border-white/20 bg-slate-950/86 px-5 py-3.5 md:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-white">
            <TribeEmblem tribeId={playerTribe} className="h-9 w-9 shrink-0" />
            <div>
              <div className="font-display text-sm font-bold">
                {selectedTribeDef.name} · {selectedStartTech.name}
              </div>
              <div className="text-xs text-slate-300">
                {activeSizePreset.label} ({mapSize}×{mapSize}) {mapType} ·{' '}
                {opponentCount} AI ({aiDifficulty}) ·{' '}
                {gameMode === 'domination'
                  ? 'Domination'
                  : gameMode === 'glory'
                    ? '30-Turn Glory'
                    : 'Endless Sandbox'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Save Slot Target Selector */}
            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 p-1">
              {([0, 1, 2] as SaveSlotIndex[]).map((slotIdx) => {
                const existing = saveSlots[slotIdx];
                const active = targetSlot === slotIdx;
                return (
                  <button
                    key={slotIdx}
                    type="button"
                    onClick={() => setTargetSlot(slotIdx)}
                    className={`rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-amber-400 text-slate-950 shadow-xs'
                        : 'text-slate-200 hover:bg-white/15'
                    }`}
                    title={
                      existing
                        ? `Overwrite Slot ${slotIdx + 1} (${existing.tribeName}, Turn ${existing.turn})`
                        : `Save in empty Slot ${slotIdx + 1}`
                    }
                  >
                    <span className="font-mono-num">Slot {slotIdx + 1}</span>
                    <span
                      className={`ml-1.5 text-[10px] ${
                        active ? 'text-amber-950/80' : 'text-slate-400'
                      }`}
                    >
                      {existing ? `${existing.tribeName} T${existing.turn}` : 'Empty'}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleStart}
              className="flex items-center gap-2.5 rounded-xl border-b-[3px] border-amber-600 bg-amber-400 px-7 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition-transform hover:scale-[1.02] hover:bg-amber-300 active:translate-y-[1px] whitespace-nowrap"
            >
              <Swords className="h-4 w-4" />
              {saveSlots[targetSlot] ? `Start in Slot ${targetSlot + 1}` : 'Start Match'}
              <Play className="h-3.5 w-3.5 fill-current" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
