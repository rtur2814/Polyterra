import React from 'react';
import { BookOpen, Cloud, Crown, Shield, Skull, Users, X } from 'lucide-react';
import { TRIBES } from '../game/data';
import { GLORY_TURN_LIMIT, getTribeCities, getTribeUnits } from '../game/engine';
import { GameState } from '../game/types';
import { TribeEmblem } from './TribeEmblem';

interface RivalsModalProps {
  state: GameState;
  onClose: () => void;
  onFocusTile?: (x: number, y: number) => void;
}

export const RivalsModal: React.FC<RivalsModalProps> = ({
  state,
  onClose,
  onFocusTile,
}) => {
  const humanExplored = state.tribes[state.humanTribeId].explored;

  const rows = state.tribeOrder
    .map((id) => {
      const tribe = state.tribes[id];
      const cities = getTribeCities(state, id);
      const units = getTribeUnits(state, id);
      const isHuman = id === state.humanTribeId;

      // A rival is discovered once the player has explored any of its cities or units
      const discovered =
        isHuman ||
        tribe.isDefeated ||
        cities.some((c) => humanExplored[c.tileIndex] === 1) ||
        units.some((u) => humanExplored[u.tileIndex] === 1);

      const cap =
        (tribe.capitalCityId && state.cities[tribe.capitalCityId]) ||
        cities[0] ||
        null;
      const canJump =
        discovered && !!cap && humanExplored[cap.tileIndex] === 1;

      return {
        id,
        tribe,
        def: TRIBES[tribe.tribeId],
        citiesCount: cities.length,
        isHuman,
        discovered,
        cap,
        canJump,
      };
    })
    .sort((a, b) => {
      if (a.tribe.isDefeated !== b.tribe.isDefeated) {
        return a.tribe.isDefeated ? 1 : -1;
      }
      return b.tribe.score - a.tribe.score;
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rivals-modal-title"
    >
      <div className="relative flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border-2 border-white border-b-[5px] border-b-slate-300 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-sky-200 bg-gradient-to-r from-sky-50 via-white to-amber-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border-b-[3px] border-sky-700 bg-sky-500 text-white shadow-sm">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="rivals-modal-title"
                className="font-display text-xl font-extrabold text-slate-900"
              >
                Empires & Standings
              </h2>
              <p className="text-xs font-semibold text-slate-600">
                Turn {state.turn}
                {state.gameMode === 'glory' ? `/${GLORY_TURN_LIMIT} · Glory Race` : ''} ·{' '}
                {rows.filter((r) => !r.tribe.isDefeated).length}/{rows.length}{' '}
                tribes standing
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950"
            aria-label="Close Empires"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Domination Progress Strip */}
        {(() => {
          const allCities = Object.values(state.cities);
          const humanCitiesCount = allCities.filter(
            (c) => c.ownerId === state.humanTribeId,
          ).length;
          const totalCitiesCount = Math.max(1, allCities.length);
          const pct = Math.round((humanCitiesCount / totalCitiesCount) * 100);
          const rivalsLeft = rows.filter(
            (r) => !r.isHuman && !r.tribe.isDefeated,
          ).length;
          return (
            <div className="border-b border-slate-200 bg-slate-50/90 px-6 py-3">
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700">
                  Domination Progress ·{' '}
                  <strong className="font-mono-num text-slate-950">
                    {humanCitiesCount}/{totalCitiesCount}
                  </strong>{' '}
                  Cities Controlled
                </span>
                <span className="font-mono-num text-sky-700">
                  {rivalsLeft === 0
                    ? 'Total Victory!'
                    : `${rivalsLeft} rival${rivalsLeft === 1 ? '' : 's'} remaining`}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-500 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })()}

        {/* Standings List */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
          {rows.map((row, idx) => (
            <div
              key={row.id}
              className={`flex items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 ${
                row.isHuman
                  ? 'border-amber-400 bg-amber-50/75 shadow-xs'
                  : row.tribe.isDefeated
                    ? 'border-slate-200 bg-slate-50 opacity-65'
                    : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="font-mono-num w-5 text-center text-xs font-black text-slate-400">
                  #{idx + 1}
                </span>

                {row.discovered ? (
                  <TribeEmblem
                    tribeId={row.tribe.tribeId}
                    className={`h-10 w-10 shrink-0 ${
                      row.tribe.isDefeated ? 'grayscale opacity-60' : ''
                    }`}
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-100 text-slate-400">
                    <Cloud className="h-5 w-5" />
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display truncate text-sm font-extrabold text-slate-900">
                      {row.discovered ? row.tribe.name : 'Uncharted Tribe'}
                    </span>
                    {row.isHuman && (
                      <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950 uppercase">
                        You
                      </span>
                    )}
                    {row.tribe.isDefeated && (
                      <span className="flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                        <Skull className="h-3 w-3" />
                        Defeated
                      </span>
                    )}
                  </div>

                  {row.discovered ? (
                    <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px] font-semibold text-slate-500">
                      <span className="flex items-center gap-1">
                        <Crown className="h-3 w-3 text-amber-500" />
                        {row.citiesCount}{' '}
                        {row.citiesCount === 1 ? 'City' : 'Cities'}
                      </span>
                      <span className="flex items-center gap-1">
                        <BookOpen className="h-3 w-3 text-sky-500" />
                        {row.tribe.unlockedTechs.length}/18 Techs
                      </span>
                      {!row.isHuman && (
                        <span className="flex items-center gap-1 capitalize">
                          <Shield className="h-3 w-3 text-slate-400" />
                          {row.tribe.aiDifficulty} AI
                        </span>
                      )}
                      <span
                        className="rounded bg-emerald-50 px-1.5 py-0.2 text-[10px] font-bold text-emerald-800 border border-emerald-200/80"
                        title={row.def.passiveDesc}
                      >
                        {row.def.passiveName}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-0.5 text-[11px] font-medium text-slate-400">
                      Explore the clouds to discover this empire
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                {row.canJump && row.cap && onFocusTile && (
                  <button
                    type="button"
                    onClick={() => {
                      onFocusTile(row.cap!.x, row.cap!.y);
                      onClose();
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950"
                  >
                    Locate
                  </button>
                )}
                <div className="text-right">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">
                    Score
                  </div>
                  <div className="font-mono-num text-sm font-extrabold text-slate-900">
                    {row.discovered ? row.tribe.score.toLocaleString() : '???'}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-100 bg-slate-50 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border-b-[3px] border-slate-800 bg-slate-900 px-5 py-2 text-xs font-extrabold text-white shadow-sm transition-transform hover:bg-slate-800 active:translate-y-[1px]"
          >
            Back to World
          </button>
        </div>
      </div>
    </div>
  );
};
