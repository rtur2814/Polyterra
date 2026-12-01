import React, { useState } from 'react';
import { Crown, Home, RotateCcw, Infinity as InfinityIcon, Skull } from 'lucide-react';
import { getTribeCities } from '../game/engine';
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
  const human = state.tribes[state.humanTribeId];
  const citiesOwned = getTribeCities(state, state.humanTribeId).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-gradient-to-br from-sky-400 via-sky-300 to-teal-400 p-4">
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

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border-2 border-white bg-white/96 text-slate-900 shadow-2xl">
        <div
          className={`px-6 py-6 text-center ${
            isVictory ? 'bg-amber-50/90' : 'bg-rose-50/90'
          }`}
        >
          <div className="mx-auto mb-3 flex items-center justify-center gap-3">
            <TribeEmblem tribeId={human.tribeId} className="h-12 w-12" />
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-white shadow-md ${
                isVictory
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-rose-500 text-white'
              }`}
            >
              {isVictory ? (
                <Crown className="h-6 w-6" />
              ) : (
                <Skull className="h-6 w-6" />
              )}
            </div>
          </div>
          <h2 className="font-display text-2xl font-extrabold text-slate-900">
            {isVictory ? 'Domination Victory!' : 'Empire Fallen'}
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-600">
            {isVictory
              ? `The ${human.name} tribe conquered every rival capital across the square world.`
              : `Your final city fell on Turn ${state.turn}.`}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 p-5 text-center">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold text-slate-500">Turns</div>
            <div className="font-mono-num mt-0.5 text-lg font-extrabold text-slate-900">
              {state.turn}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <div className="text-[11px] font-bold text-amber-800">
              Empire Score
            </div>
            <div className="font-mono-num mt-0.5 text-lg font-extrabold text-amber-700">
              {human.score.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold text-slate-500">
              Cities Held
            </div>
            <div className="font-mono-num mt-0.5 text-lg font-extrabold text-slate-900">
              {citiesOwned}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold text-slate-500">
              Units Defeated
            </div>
            <div className="font-mono-num mt-0.5 text-lg font-extrabold text-slate-900">
              {human.unitsDefeated}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 border-t border-slate-200 bg-slate-50 p-5">
          {isVictory && (
            <button
              type="button"
              onClick={onContinueEndless}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-b-[3px] border-teal-700 bg-teal-500 px-5 py-3 text-sm font-extrabold text-white shadow-md transition-transform hover:bg-teal-400 active:translate-y-[1px]"
            >
              <InfinityIcon className="h-4 w-4" />
              Continue in Endless Mode
            </button>
          )}
          <button
            type="button"
            onClick={onNewMatch}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-b-[3px] border-amber-600 bg-amber-400 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-md transition-transform hover:bg-amber-300 active:translate-y-[1px]"
          >
            <RotateCcw className="h-4 w-4" />
            Start New Match
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 border-b-[3px] border-b-slate-300 bg-white px-5 py-2.5 text-xs font-extrabold text-slate-700 shadow-xs transition-transform hover:bg-slate-100 hover:text-slate-950 active:translate-y-[1px]"
          >
            <Home className="h-4 w-4" />
            Main Menu & Save Slots
          </button>
        </div>
      </div>
    </div>
  );
};
