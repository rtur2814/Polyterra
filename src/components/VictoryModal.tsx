import React, { useState } from 'react';
import {
  Crown,
  Home,
  Infinity as InfinityIcon,
  RotateCcw,
  Skull,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { TRIBES } from '../game/data';
import { GLORY_TURN_LIMIT, getTribeCities } from '../game/engine';
import { GameState } from '../game/types';
import { TribeEmblem } from './TribeEmblem';

const COVER_IMAGE_URL = '/src/assets/images/polyterra_cover_1796154538190.jpg';

interface VictoryModalProps {
  state: GameState;
  onContinueEndless: () => void;
  onNewMatch: () => void;
  onReturnToTitle: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  state,
  onContinueEndless,
  onNewMatch,
  onReturnToTitle,
}) => {
  const [coverFailed, setCoverFailed] = useState(false);
  const isVictory = state.winnerTribeId === state.humanTribeId;
  const isGloryEnd =
    state.gameMode === 'glory' && state.turn > GLORY_TURN_LIMIT;
  const human = state.tribes[state.humanTribeId];
  const winnerTribe = state.winnerTribeId
    ? state.tribes[state.winnerTribeId]
    : null;
  const citiesOwned = getTribeCities(state, state.humanTribeId).length;

  const rankedTribes = [...state.tribeOrder]
    .map((id) => state.tribes[id])
    .filter(Boolean)
    .sort((a, b) => {
      if (a.isDefeated !== b.isDefeated) return a.isDefeated ? 1 : -1;
      return b.score - a.score;
    });
  const humanRank =
    rankedTribes.findIndex((t) => t.id === state.humanTribeId) + 1;

  // Prepare Empire Growth SVG chart data
  const history = state.scoreHistory ?? {};
  const series = state.tribeOrder.map((tid) => {
    const tr = state.tribes[tid];
    const pts = history[tid] && history[tid].length >= 2
      ? history[tid]
      : [520, tr?.score ?? 520];
    return {
      id: tid,
      name: tr?.name ?? tid,
      color: tr ? TRIBES[tr.tribeId].accentHex : '#64748b',
      isHuman: tid === state.humanTribeId,
      points: pts,
      finalScore: tr?.score ?? 0,
    };
  });
  const maxTurns = Math.max(2, ...series.map((s) => s.points.length));
  const maxScore = Math.max(
    1000,
    ...series.flatMap((s) => s.points),
  );
  const chartW = 380;
  const chartH = 112;
  const padX = 12;
  const padY = 10;

  const toPolyline = (pts: number[]) =>
    pts
      .map((val, idx) => {
        const x =
          padX +
          (idx / Math.max(1, maxTurns - 1)) * (chartW - padX * 2);
        const y =
          chartH -
          padY -
          (Math.max(0, val) / maxScore) * (chartH - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const displayTurns = isGloryEnd ? GLORY_TURN_LIMIT : state.turn;
  const headline = isVictory
    ? isGloryEnd
      ? 'Glory Victory!'
      : 'Domination Victory!'
    : isGloryEnd
      ? `Glory Complete · #${humanRank} Place`
      : 'Empire Fallen';

  const subtitle = isVictory
    ? isGloryEnd
      ? `The ${human.name} empire finished Turn ${GLORY_TURN_LIMIT} at #1 with ${human.score.toLocaleString()} points.`
      : `The ${human.name} tribe conquered every rival city across the square world.`
    : isGloryEnd
      ? `${winnerTribe?.name ?? 'A rival'} claimed the Turn ${GLORY_TURN_LIMIT} crown with ${(winnerTribe?.score ?? 0).toLocaleString()} points.`
      : `Your final city fell on Turn ${state.turn}.`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-gradient-to-br from-sky-400 via-sky-300 to-teal-400 p-4">
      {!coverFailed && (
        <img
          src={COVER_IMAGE_URL}
          alt="Polyterra cover backdrop"
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
      )}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(15, 23, 42, 0.32) 0%, rgba(15, 23, 42, 0.72) 100%)',
        }}
      />

      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border-2 border-white bg-white/96 text-slate-900 shadow-2xl">
        <div
          className={`px-6 py-5 text-center ${
            isVictory
              ? isGloryEnd
                ? 'bg-violet-50/95'
                : 'bg-amber-50/90'
              : 'bg-rose-50/90'
          }`}
        >
          <div className="mx-auto mb-2.5 flex items-center justify-center gap-3">
            <TribeEmblem tribeId={human.tribeId} className="h-12 w-12" />
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-white shadow-md ${
                isVictory
                  ? isGloryEnd
                    ? 'bg-violet-500 text-white'
                    : 'bg-amber-400 text-slate-950'
                  : isGloryEnd
                    ? 'bg-slate-700 text-amber-300'
                    : 'bg-rose-500 text-white'
              }`}
            >
              {isVictory ? (
                isGloryEnd ? (
                  <Trophy className="h-6 w-6" />
                ) : (
                  <Crown className="h-6 w-6" />
                )
              ) : isGloryEnd ? (
                <Trophy className="h-6 w-6" />
              ) : (
                <Skull className="h-6 w-6" />
              )}
            </div>
          </div>
          <h2 className="font-display text-2xl font-extrabold text-slate-900">
            {headline}
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-600">{subtitle}</p>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] font-bold text-slate-500">Turns</div>
              <div className="font-mono-num mt-0.5 text-base font-extrabold text-slate-900">
                {displayTurns}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5">
              <div className="text-[10px] font-bold text-amber-800">Score</div>
              <div className="font-mono-num mt-0.5 text-base font-extrabold text-amber-700">
                {human.score.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] font-bold text-slate-500">Cities</div>
              <div className="font-mono-num mt-0.5 text-base font-extrabold text-slate-900">
                {citiesOwned}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] font-bold text-slate-500">
                Defeated
              </div>
              <div className="font-mono-num mt-0.5 text-base font-extrabold text-slate-900">
                {human.unitsDefeated}
              </div>
            </div>
          </div>

          {/* Empire Score Growth Graph */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-extrabold text-slate-700">
              <span className="flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-sky-600" />
                Empire Growth Over Time
              </span>
              <span className="font-mono-num text-[10px] font-bold text-slate-400">
                Peak {maxScore.toLocaleString()} pts
              </span>
            </div>
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="h-28 w-full overflow-visible rounded-lg bg-white border border-slate-200/80"
              role="img"
              aria-label="Empire score progression chart"
            >
              {[0.25, 0.5, 0.75].map((frac) => {
                const gy = padY + frac * (chartH - padY * 2);
                return (
                  <line
                    key={frac}
                    x1={padX}
                    y1={gy}
                    x2={chartW - padX}
                    y2={gy}
                    stroke="#e2e8f0"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                );
              })}
              {series.map((s) => (
                <polyline
                  key={s.id}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={s.isHuman ? 3 : 2}
                  strokeOpacity={s.isHuman ? 1 : 0.72}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={toPolyline(s.points)}
                />
              ))}
            </svg>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] font-bold">
              {series.map((s) => (
                <span key={s.id} className="flex items-center gap-1 text-slate-700">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span>
                    {s.name}
                    {s.isHuman ? ' (You)' : ''}
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-500">
                    {s.finalScore.toLocaleString()}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 p-4">
          {(isVictory || isGloryEnd) && !human.isDefeated && (
            <button
              type="button"
              onClick={onContinueEndless}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-b-[3px] border-teal-700 bg-teal-500 px-5 py-2.5 text-sm font-extrabold text-white shadow-md transition-transform hover:bg-teal-400 active:translate-y-[1px]"
            >
              <InfinityIcon className="h-4 w-4" />
              Continue in Endless Mode
            </button>
          )}
          <button
            type="button"
            onClick={onNewMatch}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-b-[3px] border-amber-600 bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-md transition-transform hover:bg-amber-300 active:translate-y-[1px]"
          >
            <RotateCcw className="h-4 w-4" />
            Start New Match
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white px-5 py-2 text-xs font-extrabold text-slate-700 shadow-xs transition-transform hover:bg-slate-100 hover:text-slate-950 active:translate-y-[1px]"
          >
            <Home className="h-4 w-4" />
            Main Menu & Save Slots
          </button>
        </div>
      </div>
    </div>
  );
};
