import React, { useEffect, useRef } from 'react';
import { TRIBES } from '../game/data';
import { GameState } from '../game/types';

interface MiniMapProps {
  state: GameState;
  onJumpToTile: (x: number, y: number) => void;
}

export const MiniMap: React.FC<MiniMapProps> = ({ state, onJumpToTile }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = state.size;
    const pxSize = 156;
    canvas.width = pxSize;
    canvas.height = pxSize;
    const cell = pxSize / size;
    const explored = state.tribes[state.humanTribeId].explored;

    // Bright misty cloud fog color
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(0, 0, pxSize, pxSize);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        if (!explored[idx]) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#e2eef8' : '#d5e6f5';
        } else {
          const t = state.tiles[idx];
          const b = TRIBES[t.biome];
          if (t.terrain === 'deep_water') ctx.fillStyle = '#0369a1';
          else if (t.terrain === 'shallow_water') ctx.fillStyle = '#22d3ee';
          else if (t.terrain === 'mountain') {
            ctx.fillStyle = `#${b.mountainColor.toString(16).padStart(6, '0')}`;
          } else if (t.terrain === 'forest') {
            ctx.fillStyle = `#${b.forestColor.toString(16).padStart(6, '0')}`;
          } else {
            ctx.fillStyle = `#${b.fieldColor.toString(16).padStart(6, '0')}`;
          }
        }
        ctx.fillRect(x * cell, y * cell, Math.ceil(cell), Math.ceil(cell));
        if (explored[idx] && state.tiles[idx].improvement === 'ruins') {
          ctx.fillStyle = '#c084fc';
          const rx = (x + 0.5) * cell;
          const ry = (y + 0.5) * cell;
          const rr = Math.max(2.1, cell * 0.38);
          ctx.beginPath();
          ctx.moveTo(rx, ry - rr);
          ctx.lineTo(rx + rr, ry);
          ctx.lineTo(rx, ry + rr);
          ctx.lineTo(rx - rr, ry);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }

    for (const c of Object.values(state.cities)) {
      if (!explored[c.tileIndex]) continue;
      const tribe = state.tribes[c.ownerId];
      ctx.fillStyle = TRIBES[tribe.tribeId].accentHex;
      const s = Math.max(c.isCapital ? 4.8 : 3.5, cell * (c.isCapital ? 1.65 : 1.35));
      ctx.fillRect(
        c.x * cell - (s - cell) / 2,
        c.y * cell - (s - cell) / 2,
        s,
        s,
      );
      ctx.strokeStyle = c.isCapital ? '#facc15' : '#ffffff';
      ctx.lineWidth = c.isCapital ? 1.8 : 1.2;
      ctx.strokeRect(
        c.x * cell - (s - cell) / 2,
        c.y * cell - (s - cell) / 2,
        s,
        s,
      );
    }

    for (const u of Object.values(state.units)) {
      if (!explored[u.tileIndex]) continue;
      const tribe = state.tribes[u.ownerId];
      ctx.fillStyle =
        u.ownerId === state.humanTribeId
          ? '#facc15'
          : TRIBES[tribe.tribeId].accentHex;
      ctx.beginPath();
      ctx.arc(
        (u.x + 0.5) * cell,
        (u.y + 0.5) * cell,
        Math.max(2, cell * 0.42),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }, [state]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const tx = Math.max(0, Math.min(state.size - 1, Math.floor(nx * state.size)));
    const ty = Math.max(0, Math.min(state.size - 1, Math.floor(ny * state.size)));
    onJumpToTile(tx, ty);
  };

  return (
    <div className="pointer-events-auto overflow-hidden rounded-2xl border-2 border-white border-b-[3px] border-b-slate-300 bg-white/95 p-2 shadow-xl">
      <div className="mb-1 flex items-center justify-between px-1 text-[11px] font-extrabold text-slate-800">
        <span>World Map</span>
        <span className="font-mono-num text-slate-500">
          {state.size}×{state.size}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        className="block h-[156px] w-[156px] cursor-crosshair rounded-lg border border-slate-200"
        title="Click to jump camera"
      />
    </div>
  );
};
