import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Lock, Sparkles } from 'lucide-react';
import { TECH_BRANCH_NAMES, TECH_LIST, TECHS, TRIBES } from '../game/data';
import {
  canResearchTech,
  getTechCost,
  getTribeCities,
  hasTech,
} from '../game/engine';
import { GameState, TechId } from '../game/types';
import { TechBubbleIcon } from './GameIcons';
import { StarIcon, TribeEmblem } from './TribeEmblem';

const COVER_IMAGE_URL = '/src/assets/images/polyterra_cover_1796154538190.jpg';

const BRANCH_COLORS = [
  { line: '#22C55E', ring: '#16A34A', soft: '#DCFCE7', label: 'Harvest' },
  { line: '#10B981', ring: '#059669', soft: '#D1FAE5', label: 'Wilds' },
  { line: '#F59E0B', ring: '#D97706', soft: '#FEF3C7', label: 'Cavalry' },
  { line: '#EF4444', ring: '#DC2626', soft: '#FEE2E2', label: 'Peaks' },
  { line: '#0EA5E9', ring: '#0284C7', soft: '#E0F2FE', label: 'Seas' },
  { line: '#8B5CF6', ring: '#7C3AED', soft: '#EDE9FE', label: 'Forge' },
];

interface TechTreeModalProps {
  state: GameState;
  onClose: () => void;
  onResearch: (techId: TechId) => void;
}

interface BubbleNode {
  techId: TechId;
  branch: number;
  tier: 1 | 2 | 3;
  x: number; // percentage 0..100 inside square radial canvas
  y: number;
}

export const TechTreeModal: React.FC<TechTreeModalProps> = ({
  state,
  onClose,
  onResearch,
}) => {
  const tribe = state.tribes[state.humanTribeId];
  const tribeDef = TRIBES[tribe.tribeId];
  const cityCount = Math.max(1, getTribeCities(state, state.humanTribeId).length);
  const hasPhilosophy = hasTech(tribe, 'philosophy');
  const [coverFailed, setCoverFailed] = useState(false);

  // Pick a helpful initial selected tech (first affordable, or tribe starting tech)
  const initialSelection = useMemo<TechId>(() => {
    const firstBuyable = TECH_LIST.find((t) =>
      canResearchTech(state, state.humanTribeId, t.id),
    );
    return firstBuyable?.id ?? tribeDef.startingTech;
  }, [state, tribeDef.startingTech]);

  const [selectedTechId, setSelectedTechId] = useState<TechId>(initialSelection);

  // Compute radial bubble positions on a unified 800x680 coordinate plane
  // 6 evenly spaced branches radiating outward from center (400, 340)
  const nodes: BubbleNode[] = useMemo(() => {
    const cx = 400;
    const cy = 340;
    const radii: Record<1 | 2 | 3, number> = {
      1: 112,
      2: 205,
      3: 292,
    };
    const result: BubbleNode[] = [];
    for (const tech of TECH_LIST) {
      // Angle per branch (start top-left at -120 deg, 60 deg apart)
      const baseAngle = (-120 + tech.branch * 60) * (Math.PI / 180);
      // Slight gentle organic offset on tier 3 for lush tree silhouette
      const angle = baseAngle + (tech.tier === 3 ? 0.04 : 0);
      const r = radii[tech.tier];
      // Slight horizontal stretch so 6 branches fit 16:9 screens effortlessly
      const x = cx + Math.cos(angle) * r * 1.18;
      const y = cy + Math.sin(angle) * r * 0.94;
      result.push({
        techId: tech.id,
        branch: tech.branch,
        tier: tech.tier,
        x,
        y,
      });
    }
    return result;
  }, []);

  const nodeMap = useMemo(() => {
    const m = new Map<TechId, BubbleNode>();
    for (const n of nodes) m.set(n.techId, n);
    return m;
  }, [nodes]);

  const selTech = TECHS[selectedTechId];
  const selOwned = hasTech(tribe, selectedTechId);
  const selPrereqMet = !selTech.prereq || hasTech(tribe, selTech.prereq);
  const selCost = getTechCost(state, state.humanTribeId, selectedTechId);
  const selCanBuy = canResearchTech(state, state.humanTribeId, selectedTechId);
  const selBranchColor = BRANCH_COLORS[selTech.branch];

  const handleBubbleClick = (techId: TechId) => {
    if (selectedTechId === techId && canResearchTech(state, state.humanTribeId, techId)) {
      onResearch(techId);
    } else {
      setSelectedTechId(techId);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-gradient-to-br from-sky-400 via-sky-300 to-emerald-300">
      {/* Sunlit Polyterra Cover Art Backdrop */}
      {!coverFailed && (
        <img
          src={COVER_IMAGE_URL}
          alt="Polyterra sunlit diorama backdrop"
          referrerPolicy="no-referrer"
          onError={() => setCoverFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
      )}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(14, 116, 144, 0.52) 0%, rgba(15, 23, 42, 0.72) 100%)',
        }}
      />

      {/* Top Header */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 md:px-8">
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-2 rounded-xl border-b-[3px] border-slate-300 bg-white/95 px-4 py-2 text-xs font-bold text-slate-900 shadow-md transition-transform hover:bg-white active:translate-y-[1px]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to World
        </button>

        <div className="text-center">
          <h2 className="font-display text-xl font-extrabold text-white drop-shadow-[0_2px_6px_rgba(15,23,42,0.65)] md:text-2xl">
            Technology Tree
          </h2>
          <p className="text-xs font-medium text-sky-100 drop-shadow">
            {tribe.unlockedTechs.length}/18 Unlocked · Scaled for {cityCount}{' '}
            {cityCount === 1 ? 'City' : 'Cities'}
            {hasPhilosophy ? ' · Philosophy -25% active' : ''}
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-amber-300/70 bg-white/95 px-4 py-2 shadow-md">
          <StarIcon className="h-5 w-5 text-amber-500" />
          <span className="font-mono-num text-base font-extrabold text-slate-900">
            {tribe.stars}
          </span>
          <span className="text-xs font-semibold text-slate-500">Stars</span>
        </div>
      </header>

      {/* Main Content: One Unified Radial Bubble Tree + Warm Selected Tech Card */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 overflow-hidden px-4 pb-4 lg:flex-row lg:px-8">
        {/* Unified Radial Bubble Tree Canvas */}
        <div className="relative flex h-full max-h-[640px] w-full max-w-[820px] flex-1 items-center justify-center">
          <div className="relative aspect-[800/680] max-h-full w-full max-w-[780px]">
            {/* Branch Lines & Concentric Orbit Rings SVG */}
            <svg
              viewBox="0 0 800 680"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              {/* Soft subtle sunlit orbit guides */}
              <ellipse
                cx="400"
                cy="340"
                rx="132"
                ry="105"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="2"
                strokeDasharray="6 6"
              />
              <ellipse
                cx="400"
                cy="340"
                rx="242"
                ry="193"
                fill="none"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="2"
                strokeDasharray="6 6"
              />
              <ellipse
                cx="400"
                cy="340"
                rx="344"
                ry="274"
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="2"
                strokeDasharray="6 6"
              />

              {/* Glowing Tree Branches connecting Hub -> Tier 1 -> Tier 2 -> Tier 3 */}
              {nodes.map((node) => {
                const tech = TECHS[node.techId];
                const parentPos = tech.prereq
                  ? nodeMap.get(tech.prereq)
                  : { x: 400, y: 340 };
                if (!parentPos) return null;

                const owned = hasTech(tribe, node.techId);
                const prereqMet = !tech.prereq || hasTech(tribe, tech.prereq);
                const bColor = BRANCH_COLORS[node.branch];

                return (
                  <g key={`edge_${node.techId}`}>
                    {/* Outer soft glow for unlocked/available branches */}
                    {(owned || prereqMet) && (
                      <line
                        x1={parentPos.x}
                        y1={parentPos.y}
                        x2={node.x}
                        y2={node.y}
                        stroke={owned ? bColor.line : '#FDE047'}
                        strokeWidth={owned ? 10 : 6}
                        strokeLinecap="round"
                        opacity={owned ? 0.35 : 0.25}
                      />
                    )}
                    <line
                      x1={parentPos.x}
                      y1={parentPos.y}
                      x2={node.x}
                      y2={node.y}
                      stroke={
                        owned
                          ? bColor.line
                          : prereqMet
                            ? '#FFFFFF'
                            : 'rgba(255,255,255,0.38)'
                      }
                      strokeWidth={owned ? 5 : prereqMet ? 3.5 : 2.5}
                      strokeDasharray={prereqMet || owned ? undefined : '5 5'}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
            </svg>

            {/* Center Tribe Hub Bubble */}
            <div
              style={{ left: '50%', top: '50%' }}
              className="pointer-events-none absolute z-10 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-4 border-amber-300 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.35)] md:h-24 md:w-24"
            >
              <TribeEmblem tribeId={tribe.tribeId} className="h-11 w-11 md:h-12 md:w-12" />
              <span className="font-display -mt-0.5 text-[10px] font-extrabold text-slate-800">
                {tribe.name}
              </span>
            </div>

            {/* 18 Interactive Technology Bubbles */}
            {nodes.map((node) => {
              const tech = TECHS[node.techId];
              const owned = hasTech(tribe, node.techId);
              const prereqMet = !tech.prereq || hasTech(tribe, tech.prereq);
              const cost = getTechCost(state, state.humanTribeId, node.techId);
              const canBuy = canResearchTech(state, state.humanTribeId, node.techId);
              const isSelected = selectedTechId === node.techId;
              const bColor = BRANCH_COLORS[node.branch];

              const leftPct = `${(node.x / 800) * 100}%`;
              const topPct = `${(node.y / 680) * 100}%`;

              return (
                <button
                  key={node.techId}
                  type="button"
                  onClick={() => handleBubbleClick(node.techId)}
                  style={{
                    left: leftPct,
                    top: topPct,
                    borderColor: isSelected
                      ? '#FACC15'
                      : owned
                        ? bColor.ring
                        : canBuy
                          ? '#F59E0B'
                          : 'rgba(255,255,255,0.65)',
                    backgroundColor: owned
                      ? bColor.soft
                      : prereqMet
                        ? '#FFFFFF'
                        : 'rgba(241, 245, 249, 0.78)',
                  }}
                  className={`group absolute z-20 flex h-[70px] w-[70px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-[3px] shadow-lg transition-transform duration-150 hover:z-30 hover:scale-110 focus-visible:outline-none md:h-[82px] md:w-[82px] ${
                    isSelected
                      ? 'z-30 scale-110 ring-4 ring-amber-300/65 shadow-2xl'
                      : !prereqMet && !owned
                        ? 'opacity-80'
                        : ''
                  }`}
                  title={`${tech.name} (${owned ? 'Unlocked' : `${cost}★`})`}
                >
                  <TechBubbleIcon
                    techId={node.techId}
                    className={`h-7 w-7 md:h-8 md:w-8 ${
                      !prereqMet && !owned ? 'opacity-60' : ''
                    }`}
                  />
                  <span className="max-w-[72px] truncate text-[8.5px] font-extrabold tracking-tight leading-tight text-slate-900 md:text-[9.5px]">
                    {tech.name}
                  </span>

                  {/* Corner State Badge (Unlocked check / Star cost / Lock) */}
                  {owned ? (
                    <span
                      style={{ backgroundColor: bColor.ring }}
                      className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-white shadow"
                    >
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  ) : !prereqMet ? (
                    <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-slate-500 text-white shadow">
                      <Lock className="h-2.5 w-2.5" />
                    </span>
                  ) : (
                    <span
                      className={`font-mono-num absolute -bottom-2 flex items-center gap-0.5 rounded-full border border-white px-1.5 py-0.5 text-[10px] font-extrabold shadow ${
                        canBuy
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-700 text-white'
                      }`}
                    >
                      {cost}★
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right / Bottom Warm Tactile Tech Detail Card */}
        <aside className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border-2 border-white/85 bg-white/95 text-slate-900 shadow-2xl lg:w-80 lg:shrink-0">
          {/* Colorful Branch Header */}
          <div
            style={{ backgroundColor: selBranchColor.soft }}
            className="flex items-center gap-3.5 border-b border-slate-200 px-5 py-4"
          >
            <div
              style={{ borderColor: selBranchColor.ring }}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[3px] bg-white shadow-md"
            >
              <TechBubbleIcon techId={selTech.id} className="h-9 w-9" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-slate-600">
                {TECH_BRANCH_NAMES[selTech.branch]} Branch · Tier {selTech.tier}
              </div>
              <h3 className="font-display text-xl font-extrabold text-slate-900">
                {selTech.name}
              </h3>
            </div>
          </div>

          <div className="space-y-4 p-5">
            <p className="text-xs font-medium leading-relaxed text-slate-700">
              {selTech.summary}
            </p>

            {/* Unlocks List */}
            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-500">
                Unlocks
              </div>
              <div className="space-y-1.5">
                {selTech.unlocks.map((u) => (
                  <div
                    key={u}
                    className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-800"
                  >
                    <Sparkles
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: selBranchColor.ring }}
                    />
                    <span>{u}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Area */}
            <div className="pt-1">
              {selOwned ? (
                <div
                  style={{
                    backgroundColor: selBranchColor.soft,
                    color: selBranchColor.ring,
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-extrabold"
                >
                  <Check className="h-4 w-4 stroke-[3]" />
                  Already Unlocked
                </div>
              ) : !selPrereqMet && selTech.prereq ? (
                <button
                  type="button"
                  onClick={() => setSelectedTechId(selTech.prereq!)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-200 bg-slate-100 px-4 py-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Requires {TECHS[selTech.prereq].name} first
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!selCanBuy}
                  onClick={() => onResearch(selTech.id)}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl border-b-[3px] px-5 py-3 text-sm font-extrabold shadow-md transition-transform active:translate-y-[1px] ${
                    selCanBuy
                      ? 'border-amber-600 bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'border-slate-300 bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <span>Research {selTech.name}</span>
                  <span className="font-mono-num flex items-center gap-0.5">
                    · <StarIcon className="h-4 w-4" />
                    {selCost}
                  </span>
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
