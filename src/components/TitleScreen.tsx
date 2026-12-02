import React, { useEffect, useState } from 'react';
import {
  Clock,
  GraduationCap,
  Play,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TRIBES } from '../game/data';
import { SaveSlotIndex, SaveSlotSummary } from '../game/types';
import { StarIcon, TribeEmblem } from './TribeEmblem';

interface TitleScreenProps {
  saveSlots: (SaveSlotSummary | null)[];
  tutorialCompleted: boolean;
  muted: boolean;
  modalOpen: boolean;
  onToggleMute: () => void;
  onNewMatch: (targetSlot?: SaveSlotIndex) => void;
  onLoadSlot: (slot: SaveSlotIndex) => void;
  onDeleteSlot: (slot: SaveSlotIndex) => void;
  onStartTutorial: () => void;
}

function formatSavedTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  saveSlots,
  tutorialCompleted,
  muted,
  modalOpen,
  onToggleMute,
  onNewMatch,
  onLoadSlot,
  onDeleteSlot,
  onStartTutorial,
}) => {
  const [confirmDeleteSlot, setConfirmDeleteSlot] =
    useState<SaveSlotIndex | null>(null);

  const hasAnySave = saveSlots.some((s) => s !== null);

  useEffect(() => {
    if (modalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        const active = document.activeElement;
        if (
          active &&
          (active.tagName === 'BUTTON' ||
            active.tagName === 'A' ||
            active.tagName === 'INPUT')
        ) {
          return;
        }
        e.preventDefault();
        onNewMatch();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [modalOpen, onNewMatch]);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 md:p-8">
      {/* Top Row: Tactile Audio Toggle */}
      <div className="flex items-start justify-end">
        <button
          type="button"
          onClick={onToggleMute}
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-xl border-b-[3px] border-slate-300 bg-white/95 text-slate-800 shadow-md transition-transform hover:bg-white active:translate-y-[1px]"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          title={muted ? 'Unmute audio' : 'Mute audio'}
        >
          {muted ? (
            <VolumeX className="h-4 w-4" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Upper-Center Negative Space: Bespoke SVG Lockup + Tactile Sunlit CTAs */}
      <div className="mx-auto -mt-8 flex max-w-xl flex-col items-center text-center md:-mt-14">
        <div className="mb-2 flex items-center justify-center">
          <svg
            viewBox="0 0 360 88"
            className="h-14 w-auto drop-shadow-[0_4px_14px_rgba(15,23,42,0.18)] sm:h-16 md:h-20"
            role="img"
            aria-label="Polyterra"
          >
            <g transform="translate(12, 10)">
              <polygon points="32,4 60,20 32,36 4,20" fill="#76B947" />
              <polygon points="4,20 32,36 32,62 4,46" fill="#2563EB" />
              <polygon points="60,20 32,36 32,62 60,46" fill="#1D4ED8" />
              <polygon points="32,10 46,18 32,26 18,18" fill="#FACC15" />
              <polygon points="32,4 42,16 32,20 22,16" fill="#FDE047" />
            </g>
            <text
              x="86"
              y="58"
              fill="#0F172A"
              fontFamily="Outfit, sans-serif"
              fontWeight="800"
              fontSize="48"
              letterSpacing="-1.2"
            >
              POLYTERRA
            </text>
          </svg>
        </div>

        <p className="mb-5 max-w-md text-xs font-bold text-slate-900/85 sm:text-sm md:text-base">
          Explore shrouded square worlds, level up cities with Stars, unlock technologies, and conquer rival tribes.
        </p>

        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onNewMatch()}
            className="flex items-center gap-2.5 rounded-xl border-b-[4px] border-amber-600 bg-amber-400 px-7 py-3 text-sm font-extrabold text-slate-950 shadow-xl transition-transform hover:scale-[1.02] hover:bg-amber-300 active:translate-y-[1px] whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            New Match
          </button>

          <button
            type="button"
            onClick={onStartTutorial}
            className={`relative flex items-center gap-2 rounded-xl border-b-[4px] px-6 py-3 text-sm font-extrabold shadow-lg transition-transform hover:scale-[1.02] active:translate-y-[1px] whitespace-nowrap shrink-0 ${
              !tutorialCompleted && !hasAnySave
                ? 'border-teal-700 bg-teal-500 text-white hover:bg-teal-400'
                : 'border-slate-300 bg-white/95 text-slate-900 hover:bg-white'
            }`}
          >
            <GraduationCap
              className={`h-4 w-4 ${
                !tutorialCompleted && !hasAnySave
                  ? 'text-amber-200'
                  : 'text-teal-600'
              }`}
            />
            <span>Guided Tutorial</span>
            {!tutorialCompleted && !hasAnySave && (
              <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950 uppercase">
                New
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Bottom Area: 3 Saved Game Slots + Flat Control Hint Line */}
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-3">
        <div className="pointer-events-auto w-full">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="font-display text-xs font-extrabold tracking-wider text-slate-900/80 uppercase drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
              Saved Worlds (3 Slots)
            </span>
            <span className="text-[11px] font-bold text-slate-800/75">
              Click a slot to load or start a campaign
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {([0, 1, 2] as SaveSlotIndex[]).map((slotIdx) => {
              const summary = saveSlots[slotIdx];
              const isConfirming = confirmDeleteSlot === slotIdx;

              if (!summary) {
                return (
                  <button
                    key={slotIdx}
                    type="button"
                    onClick={() => onNewMatch(slotIdx)}
                    className="group flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-white/85 bg-white/75 px-4 py-3 text-slate-700 shadow-md transition-all hover:border-amber-400 hover:bg-white/95 hover:text-slate-950 active:translate-y-[1px]"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-xs transition-colors group-hover:border-amber-300 group-hover:bg-amber-50 group-hover:text-amber-600">
                      <Plus className="h-4 w-4" />
                    </div>
                    <div className="font-display text-xs font-extrabold text-slate-800">
                      Slot {slotIdx + 1} · Empty
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500">
                      Start new world here
                    </div>
                  </button>
                );
              }

              const tribeDef = TRIBES[summary.tribeId];
              return (
                <div
                  key={slotIdx}
                  className="relative flex min-h-[96px] flex-col justify-between overflow-hidden rounded-2xl border-2 border-white/95 border-b-[4px] border-b-slate-300 bg-white/96 shadow-lg transition-transform hover:-translate-y-0.5"
                >
                  {/* Tribe Color Accent Strip */}
                  <div
                    className="h-1.5 w-full"
                    style={{ backgroundColor: tribeDef.accentHex }}
                  />

                  <div className="flex flex-1 flex-col justify-between px-3.5 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onLoadSlot(slotIdx)}
                        className="flex flex-1 items-center gap-2.5 text-left"
                      >
                        <TribeEmblem
                          tribeId={summary.tribeId}
                          className="h-9 w-9 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-num text-[10px] font-extrabold text-slate-400 uppercase">
                              Slot {slotIdx + 1}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="truncate text-[11px] font-bold text-slate-500 capitalize">
                              {summary.gameMode}
                            </span>
                          </div>
                          <div className="font-display truncate text-sm font-extrabold text-slate-900">
                            {summary.tribeName} · {summary.capitalName}
                          </div>
                        </div>
                      </button>

                      {/* Inline Safe Delete Controls */}
                      {isConfirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteSlot(slotIdx);
                              setConfirmDeleteSlot(null);
                            }}
                            className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-extrabold text-white hover:bg-rose-500"
                          >
                            Erase
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlot(null)}
                            className="rounded-lg bg-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-300"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlot(slotIdx)}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                          title={`Delete Slot ${slotIdx + 1}`}
                          aria-label={`Delete Slot ${slotIdx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Footer Stats & Load Tap Target */}
                    <button
                      type="button"
                      onClick={() => onLoadSlot(slotIdx)}
                      className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px] font-bold text-slate-600 hover:text-slate-950"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-slate-900">
                          T{summary.turn}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span>
                          {summary.citiesCount}{' '}
                          {summary.citiesCount === 1 ? 'City' : 'Cities'}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-0.5 font-mono-num text-amber-600">
                          {summary.stars}
                          <StarIcon className="h-3 w-3" />
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono-num">
                          {summary.mapSize}×{summary.mapSize}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                        <Clock className="h-3 w-3" />
                        {formatSavedTime(summary.updatedAt)}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-white/80 bg-white/90 px-4 py-1.5 text-[11px] font-bold tracking-wide text-slate-700 shadow-sm">
          Drag Pan · Scroll Zoom · Click Select · Space End Turn
        </div>
      </div>
    </div>
  );
};
