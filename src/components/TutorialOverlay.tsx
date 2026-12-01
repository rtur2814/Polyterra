import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Compass,
  Crosshair,
  Crown,
  GraduationCap,
  SkipForward,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';

export interface TutorialStepProgress {
  selectedUnit: boolean;
  movedUnit: boolean;
  harvestedResource: boolean;
  interactedCity: boolean;
  openedTechTree: boolean;
  endedTurn: boolean;
}

interface TutorialOverlayProps {
  step: number;
  progress: TutorialStepProgress;
  onStepChange: (nextStep: number) => void;
  onFocusUnit: () => void;
  onFocusFruit: () => void;
  onFocusCapital: () => void;
  onOpenTechTree: () => void;
  onFinishTutorial: () => void;
  onStartNewMatch: () => void;
}

interface TutorialStepDef {
  title: string;
  badge: string;
  body: string;
  goalText: string;
  actionLabel?: string;
  actionKind?: 'unit' | 'fruit' | 'capital' | 'tech';
  icon: React.ReactNode;
  isComplete: (p: TutorialStepProgress) => boolean;
}

export const TUTORIAL_STEP_COUNT = 7;

const STEPS: TutorialStepDef[] = [
  {
    title: 'Select Your Starter Unit',
    badge: 'Basics',
    body: 'Drag the board to pan and scroll to zoom. Click your Warrior standing in your capital to see where it can march.',
    goalText: 'Click your glowing Warrior on the map',
    actionLabel: 'Focus Warrior',
    actionKind: 'unit',
    icon: <Crosshair className="h-4 w-4 text-teal-600" />,
    isComplete: (p) => p.selectedUnit,
  },
  {
    title: 'Explore Through the Clouds',
    badge: 'Explore',
    body: 'Teal rings mark every reachable tile. Click a highlighted tile to move your unit, clear the Fog of War, and spot neutral villages.',
    goalText: 'Move your Warrior onto a teal tile',
    actionLabel: 'Focus Warrior',
    actionKind: 'unit',
    icon: <Compass className="h-4 w-4 text-sky-600" />,
    isComplete: (p) => p.movedUnit,
  },
  {
    title: 'Harvest Resources with Stars',
    badge: 'Exploit',
    body: 'Click a Fruit orchard inside your borders. Notice the golden beacon and arc highlighting the village it belongs to—then press Harvest Fruit!',
    goalText: 'Harvest a resource tile for +1 Population',
    actionLabel: 'Focus Fruit Tile',
    actionKind: 'fruit',
    icon: <Sparkles className="h-4 w-4 text-amber-600" />,
    isComplete: (p) => p.harvestedResource,
  },
  {
    title: 'Level Up Cities & Train Armies',
    badge: 'Expand',
    body: 'Filling a city’s population bar levels it up, boosting your Star income per turn and Army Cap. Click your Capital to train a unit.',
    goalText: 'Click your Capital to inspect or train units',
    actionLabel: 'Focus Capital',
    actionKind: 'capital',
    icon: <Crown className="h-4 w-4 text-amber-600" />,
    isComplete: (p) => p.interactedCity,
  },
  {
    title: 'Unlock New Technologies',
    badge: 'Tech Tree',
    body: 'Spend Stars in the Tech Tree to unlock farms, riding, sailing, and stronger troops. Tech costs scale up with each city you own.',
    goalText: 'Open the Tech Tree in the top-right bar',
    actionLabel: 'Open Tech Tree',
    actionKind: 'tech',
    icon: <BookOpen className="h-4 w-4 text-indigo-600" />,
    isComplete: (p) => p.openedTechTree,
  },
  {
    title: 'Collect Income & End Turn',
    badge: 'Turn Loop',
    body: 'When your units finish acting, click End Turn (or press Space) to earn Stars from your cities and let rival tribes make their move.',
    goalText: 'Press End Turn to advance to Turn 2',
    icon: <SkipForward className="h-4 w-4 text-emerald-600" />,
    isComplete: (p) => p.endedTurn,
  },
  {
    title: 'Capture Villages & Conquer',
    badge: 'Exterminate',
    body: 'March onto neutral villages to found new cities, hover enemies to preview exact zero-RNG combat damage, and capture every rival capital to win!',
    goalText: 'You know all the essentials — ready to rule!',
    icon: <Swords className="h-4 w-4 text-rose-600" />,
    isComplete: () => true,
  },
];

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  step,
  progress,
  onStepChange,
  onFocusUnit,
  onFocusFruit,
  onFocusCapital,
  onOpenTechTree,
  onFinishTutorial,
  onStartNewMatch,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const clampedStep = Math.max(0, Math.min(STEPS.length - 1, step));
  const current = STEPS[clampedStep];
  const isFinal = clampedStep === STEPS.length - 1;
  const done = current.isComplete(progress);

  const handleQuickAction = () => {
    if (current.actionKind === 'unit') onFocusUnit();
    else if (current.actionKind === 'fruit') onFocusFruit();
    else if (current.actionKind === 'capital') onFocusCapital();
    else if (current.actionKind === 'tech') onOpenTechTree();
  };

  if (collapsed) {
    return (
      <div className="pointer-events-auto fixed left-3 top-16 z-30 md:left-4 md:top-[68px]">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-2 rounded-xl border-2 border-amber-400 border-b-[3px] border-b-amber-600 bg-white/96 px-3 py-2 text-xs font-extrabold text-slate-900 shadow-lg hover:bg-amber-50"
        >
          <GraduationCap className="h-4 w-4 text-amber-600" />
          <span>
            Guide {clampedStep + 1}/{STEPS.length}: {current.title}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto fixed left-3 top-16 z-30 w-[min(352px,calc(100vw-24px))] md:left-4 md:top-[68px]">
      <div className="overflow-hidden rounded-2xl border-2 border-amber-400 border-b-[4px] border-b-amber-600 bg-white/96 text-slate-900 shadow-2xl">
        {/* Header Strip */}
        <div className="flex items-center justify-between border-b border-amber-200/80 bg-amber-50/95 px-3.5 py-2">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-400 text-slate-950 shadow-xs">
              <GraduationCap className="h-3.5 w-3.5" />
            </span>
            <span className="font-display text-xs font-extrabold tracking-wide text-slate-900 uppercase">
              Guided Tutorial
            </span>
            <span className="font-mono-num rounded-md bg-white px-1.5 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200">
              {clampedStep + 1}/{STEPS.length}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-amber-100 hover:text-slate-900"
              title="Minimize guide"
              aria-label="Minimize guide"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onFinishTutorial}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-100 hover:text-rose-700"
              title="Close tutorial"
              aria-label="Close tutorial"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Step Progress Bar */}
        <div className="flex gap-1 bg-slate-100 px-3.5 py-1.5">
          {STEPS.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onStepChange(idx)}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                idx < clampedStep
                  ? 'bg-emerald-500'
                  : idx === clampedStep
                    ? 'bg-amber-500'
                    : 'bg-slate-300'
              }`}
              aria-label={`Go to step ${idx + 1}`}
            />
          ))}
        </div>

        {/* Body Content */}
        <div className="px-3.5 py-3">
          <div className="mb-1.5 flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
              {current.icon}
            </div>
            <div>
              <div className="text-[10px] font-extrabold tracking-wider text-amber-700 uppercase">
                {current.badge}
              </div>
              <h3 className="font-display text-sm font-extrabold leading-tight text-slate-900">
                {current.title}
              </h3>
            </div>
          </div>

          <p className="mb-2.5 text-xs leading-relaxed font-medium text-slate-600">
            {current.body}
          </p>

          {/* Live Objective Row */}
          <div
            className={`mb-3 flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-bold ${
              done
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50/70 text-slate-800'
            }`}
          >
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${
                done ? 'text-emerald-600' : 'text-amber-500'
              }`}
            />
            <span className="leading-snug">{current.goalText}</span>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {clampedStep > 0 && (
                <button
                  type="button"
                  onClick={() => onStepChange(clampedStep - 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 border-b-2 border-b-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  aria-label="Previous step"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              {current.actionLabel && (
                <button
                  type="button"
                  onClick={handleQuickAction}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-teal-300 border-b-2 border-b-teal-500 bg-teal-50 px-2.5 text-xs font-extrabold text-teal-900 transition-transform hover:bg-teal-100 active:translate-y-[1px]"
                >
                  <Crosshair className="h-3.5 w-3.5 text-teal-600" />
                  <span>{current.actionLabel}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {!isFinal ? (
                <button
                  type="button"
                  onClick={() => onStepChange(clampedStep + 1)}
                  className={`flex h-8 items-center gap-1 rounded-lg border-b-2 px-3 text-xs font-extrabold transition-transform active:translate-y-[1px] ${
                    done
                      ? 'border-emerald-700 bg-emerald-500 text-white hover:bg-emerald-400'
                      : 'border-amber-600 bg-amber-400 text-slate-950 hover:bg-amber-300'
                  }`}
                >
                  <span>{done ? 'Next Step' : 'Next'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onStartNewMatch}
                    className="flex h-8 items-center gap-1 rounded-lg border border-slate-200 border-b-2 border-b-slate-300 bg-slate-100 px-2.5 text-xs font-bold text-slate-800 hover:bg-slate-200"
                  >
                    New Match
                  </button>
                  <button
                    type="button"
                    onClick={onFinishTutorial}
                    className="flex h-8 items-center gap-1 rounded-lg border-b-2 border-emerald-700 bg-emerald-500 px-3 text-xs font-extrabold text-white hover:bg-emerald-400"
                  >
                    <span>Keep Playing</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
