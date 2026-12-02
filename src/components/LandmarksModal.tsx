import React from 'react';
import { CheckCircle2, Crosshair, Lock, Sparkles, Trophy, X } from 'lucide-react';
import { getLandmarkStatuses } from '../game/engine';
import { GameState } from '../game/types';
import { LandmarkIcon } from './GameIcons';

interface LandmarksModalProps {
  state: GameState;
  onClose: () => void;
  onJumpToValidTile?: () => void;
}

export const LandmarksModal: React.FC<LandmarksModalProps> = ({
  state,
  onClose,
  onJumpToValidTile,
}) => {
  const statuses = getLandmarkStatuses(state, state.humanTribeId);
  const builtCount = statuses.filter((s) => s.built).length;
  const readyCount = statuses.filter((s) => s.unlocked && !s.built).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="landmarks-modal-title"
    >
      <div className="relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-white border-b-[5px] border-b-slate-300 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-200 bg-gradient-to-r from-amber-50 via-yellow-50 to-emerald-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border-b-[3px] border-amber-600 bg-amber-400 text-slate-950 shadow-sm">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="landmarks-modal-title"
                className="font-display text-xl font-extrabold text-slate-900"
              >
                Special Landmarks
              </h2>
              <p className="text-xs font-semibold text-slate-600">
                Complete empire milestones to unlock free monuments that grant{' '}
                <strong className="text-emerald-700">+3 Population</strong> when
                built on an empty field.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950"
            aria-label="Close Landmarks"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary Ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-6 py-2.5 text-xs font-bold text-slate-700">
          <span>
            Built:{' '}
            <strong className="font-mono-num text-slate-950">
              {builtCount}/{statuses.length}
            </strong>
          </span>
          {readyCount > 0 ? (
            <span className="flex items-center gap-1.5 text-emerald-700">
              <Sparkles className="h-3.5 w-3.5" />
              {readyCount} ready to place — select any empty field inside your
              borders!
            </span>
          ) : (
            <span className="text-slate-500">
              Each Landmark can be placed once per empire for 0★
            </span>
          )}
        </div>

        {/* Landmark Cards List */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {statuses.map((item) => {
            const pct = Math.min(
              100,
              Math.round((item.current / Math.max(1, item.target)) * 100),
            );
            const isReady = item.unlocked && !item.built;

            return (
              <div
                key={item.def.id}
                className={`flex items-center gap-4 rounded-2xl border-2 p-4 transition-colors ${
                  isReady
                    ? 'border-amber-400 bg-amber-50/75 shadow-sm'
                    : item.built
                      ? 'border-emerald-300 bg-emerald-50/60'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 bg-white shadow-xs"
                  style={{
                    borderColor: item.unlocked ? item.def.accentHex : '#CBD5E1',
                  }}
                >
                  <LandmarkIcon
                    landmarkId={item.def.id}
                    className={`h-10 w-10 ${item.unlocked ? '' : 'opacity-45 grayscale'}`}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-extrabold text-slate-900">
                        {item.def.name}
                      </h3>
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono-num text-[11px] font-extrabold text-emerald-800">
                        +{item.def.popGain} Pop
                      </span>
                    </div>

                    {item.built ? (
                      <span className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Built
                      </span>
                    ) : isReady ? (
                      <div className="flex items-center gap-1.5">
                        <span className="flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950">
                          <Sparkles className="h-3.5 w-3.5" />
                          Ready
                        </span>
                        {onJumpToValidTile && (
                          <button
                            type="button"
                            onClick={onJumpToValidTile}
                            className="flex items-center gap-1 rounded-lg border-b-2 border-emerald-700 bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-xs transition-transform hover:bg-emerald-400 active:translate-y-[1px]"
                          >
                            <Crosshair className="h-3 w-3" />
                            Jump to Tile
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500">
                        <Lock className="h-3 w-3" />
                        Locked
                      </span>
                    )}
                  </div>

                  <p className="mt-0.5 text-xs font-bold text-slate-800">
                    {item.def.milestoneLabel}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {item.def.description}
                  </p>

                  {/* Progress bar */}
                  <div className="mt-2.5 flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${item.built ? 100 : pct}%`,
                          backgroundColor: item.built
                            ? '#10B981'
                            : item.def.accentHex,
                        }}
                      />
                    </div>
                    <span className="font-mono-num text-[11px] font-extrabold text-slate-700 whitespace-nowrap">
                      {item.progressText}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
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
