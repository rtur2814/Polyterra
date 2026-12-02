import React from 'react';
import { getCityIncome } from '../game/engine';
import { CityUpgradeRewardId, GameState, PendingCityUpgrade } from '../game/types';
import { CityRewardIcon } from './GameIcons';
import { StarIcon } from './TribeEmblem';
import { TribeSceneBackground } from './TribeSceneBackground';

interface CityUpgradeModalProps {
  state: GameState;
  pending: PendingCityUpgrade;
  onSelectReward: (reward: CityUpgradeRewardId) => void;
}

export const CityUpgradeModal: React.FC<CityUpgradeModalProps> = ({
  state,
  pending,
  onSelectReward,
}) => {
  const city = state.cities[pending.cityId];
  if (!city) return null;

  const tribe = state.tribes[city.ownerId];
  const newIncome = getCityIncome(state, { ...city, level: pending.newLevel });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border-2 border-white bg-white text-slate-900 shadow-2xl">
        {/* Animated Tribe Diorama Celebration Header */}
        <div className="relative h-36 overflow-hidden">
          <TribeSceneBackground tribeId={tribe.tribeId} />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(15,23,42,0.18) 0%, rgba(15,23,42,0.82) 100%)',
            }}
          />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">
            <div className="text-xs font-bold text-amber-300">
              City Level Up!
            </div>
            <h2 className="font-display text-2xl font-extrabold leading-tight drop-shadow">
              {city.name} · Level {pending.newLevel}
            </h2>
            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-slate-100">
              <span>Now yields</span>
              <span className="font-mono-num inline-flex items-center gap-0.5 font-extrabold text-amber-300">
                <StarIcon className="h-3.5 w-3.5" />+{newIncome}/turn
              </span>
              <span>and supports more units.</span>
            </p>
          </div>
        </div>

        {/* Visual Reward Selection Cards */}
        <div className="space-y-3 bg-slate-50 p-5">
          <div className="text-xs font-bold text-slate-500">
            Choose your upgrade reward
          </div>
          {pending.options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectReward(opt.id)}
              className="group flex w-full items-center gap-4 rounded-xl border-2 border-slate-200 border-b-[4px] border-b-slate-300 bg-white px-4 py-3.5 text-left transition-all hover:border-amber-400 hover:border-b-amber-500 hover:bg-amber-50/50 active:translate-y-[1px]"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 border border-amber-200 transition-transform group-hover:scale-105">
                <CityRewardIcon rewardId={opt.id} className="h-9 w-9" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-base font-extrabold text-slate-900">
                  {opt.title}
                </div>
                <div className="mt-0.5 text-xs font-medium text-slate-600">
                  {opt.subtitle}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
