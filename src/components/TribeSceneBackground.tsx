import React from 'react';
import { TribeId } from '../game/types';

interface TribeSceneBackgroundProps {
  tribeId: TribeId;
}

/**
 * Faceted low-poly animated diorama scene tailored to each of the 6 tribes.
 * Runs purely on GPU-composited SVG transforms/opacity.
 */
export const TribeSceneBackground: React.FC<TribeSceneBackgroundProps> = ({
  tribeId,
}) => {
  if (tribeId === 'solari') {
    return (
      <svg
        viewBox="0 0 260 150"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="solari-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#BAE6FD" />
          </linearGradient>
        </defs>
        <rect width="260" height="150" fill="url(#solari-sky)" />
        {/* Spinning Sun Rays */}
        <g transform="translate(212, 34)">
          <g className="anim-spin-slow">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <polygon
                key={deg}
                points="-3,-26 3,-26 0,-18"
                fill="#FDE047"
                opacity="0.85"
                transform={`rotate(${deg})`}
              />
            ))}
          </g>
          <circle r="13" fill="#FACC15" />
          <circle r="9" fill="#FEF08A" />
        </g>
        {/* Drifting low-poly cloud */}
        <g className="anim-bob" opacity="0.92">
          <polygon points="28,34 46,24 68,26 78,36 62,42 36,42" fill="#FFFFFF" />
          <polygon points="36,42 62,42 78,36 66,46 38,46" fill="#E0F2FE" />
        </g>
        {/* Faceted emerald meadows */}
        <polygon points="0,104 70,84 155,96 260,78 260,150 0,150" fill="#65A30D" />
        <polygon points="0,114 95,94 180,108 260,92 260,150 0,150" fill="#76B947" />
        <polygon points="0,126 115,112 260,124 260,150 0,150" fill="#4D7C0F" />
        {/* Sunlit Citadel */}
        <g transform="translate(132, 62)">
          <rect x="0" y="16" width="26" height="24" fill="#F1F5F9" />
          <rect x="26" y="16" width="14" height="24" fill="#CBD5E1" />
          <polygon points="-3,16 13,2 29,16" fill="#2563EB" />
          <polygon points="13,2 29,16 42,16 26,4" fill="#1D4ED8" />
          {/* Flag */}
          <rect x="12" y="-8" width="2" height="11" fill="#F59E0B" />
          <polygon className="anim-sway" points="14,-8 25,-5 14,-2" fill="#FACC15" />
        </g>
        {/* Swaying Orchard Fruit Trees */}
        <g transform="translate(52, 82)" className="anim-sway">
          <rect x="-3" y="16" width="6" height="14" fill="#8B5A2B" />
          <polygon points="0,-6 18,18 -18,18" fill="#16A34A" />
          <polygon points="0,-6 18,18 0,18" fill="#15803D" />
          <circle cx="-6" cy="11" r="2.6" fill="#F43F5E" />
          <circle cx="5" cy="7" r="2.6" fill="#F43F5E" />
          <circle cx="7" cy="14" r="2.3" fill="#FB7185" />
        </g>
        <g transform="translate(206, 74)" className="anim-sway" style={{ animationDelay: '-1.4s' }}>
          <rect x="-3" y="14" width="6" height="12" fill="#8B5A2B" />
          <polygon points="0,-4 15,16 -15,16" fill="#22C55E" />
          <circle cx="-4" cy="9" r="2.4" fill="#F43F5E" />
          <circle cx="5" cy="11" r="2.4" fill="#F43F5E" />
        </g>
      </svg>
    );
  }

  if (tribeId === 'nordmark') {
    return (
      <svg
        viewBox="0 0 260 150"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="nord-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E3A5F" />
            <stop offset="60%" stopColor="#3B82A6" />
            <stop offset="100%" stopColor="#BAE6FD" />
          </linearGradient>
        </defs>
        <rect width="260" height="150" fill="url(#nord-sky)" />
        {/* Alpine Snowcapped Peaks */}
        <polygon points="15,108 68,26 122,108" fill="#64748B" />
        <polygon points="68,26 122,108 74,108" fill="#475569" />
        <polygon points="48,56 68,26 88,56 76,50 68,58 58,50" fill="#F8FAFC" />
        <polygon points="120,108 184,18 248,108" fill="#7B8896" />
        <polygon points="184,18 248,108 190,108" fill="#526071" />
        <polygon points="161,51 184,18 207,51 194,45 184,54 172,45" fill="#FFFFFF" />
        {/* Snow-Blanketed Alpine Ground */}
        <polygon points="0,104 95,92 185,104 260,94 260,150 0,150" fill="#E2EFF9" />
        <polygon points="0,118 130,106 260,118 260,150 0,150" fill="#F8FBFF" />
        {/* Dark-Timber Snow-Roof Alpine Lodge with Rising Hearth Smoke */}
        <g transform="translate(114, 78)">
          <circle className="anim-spark" cx="22" cy="-2" r="4" fill="#E2E8F0" opacity="0.7" />
          <circle className="anim-spark" cx="25" cy="-6" r="3" fill="#F8FAFC" opacity="0.6" style={{ animationDelay: '-1.3s' }} />
          <rect x="2" y="12" width="30" height="18" fill="#5B3C25" />
          <polygon points="-4,14 17,-2 38,14" fill="#F8FBFF" />
          <rect x="8" y="18" width="6" height="6" fill="#FDE047" />
          <rect x="20" y="18" width="6" height="6" fill="#FDE047" />
        </g>
        {/* Swaying Pine Trees */}
        {[
          { x: 34, y: 84, s: 1.0, d: '0s' },
          { x: 66, y: 90, s: 0.85, d: '-1.1s' },
          { x: 204, y: 84, s: 1.05, d: '-0.6s' },
          { x: 232, y: 92, s: 0.82, d: '-1.8s' },
        ].map((tr, i) => (
          <g
            key={i}
            transform={`translate(${tr.x}, ${tr.y}) scale(${tr.s})`}
            className="anim-sway"
            style={{ animationDelay: tr.d }}
          >
            <rect x="-2.5" y="16" width="5" height="10" fill="#5C3A21" />
            <polygon points="0,-10 14,8 -14,8" fill="#14532D" />
            <polygon points="0,0 16,18 -16,18" fill="#166534" />
            <polygon points="0,-10 7,-1 -7,-1" fill="#E2E8F0" />
          </g>
        ))}
        {/* Falling Snow Flurries */}
        {[24, 62, 102, 146, 188, 228].map((sx, idx) => (
          <polygon
            key={sx}
            points={`${sx},10 ${sx + 3},13 ${sx},16 ${sx - 3},13`}
            fill="#FFFFFF"
            className="anim-snow"
            style={{ animationDelay: `${-idx * 0.7}s` }}
          />
        ))}
      </svg>
    );
  }

  if (tribeId === 'aurelian') {
    return (
      <svg
        viewBox="0 0 260 150"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="aur-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="55%" stopColor="#FCD34D" />
            <stop offset="100%" stopColor="#FEF3C7" />
          </linearGradient>
        </defs>
        <rect width="260" height="150" fill="url(#aur-sky)" />
        {/* Warm desert sun */}
        <circle cx="56" cy="40" r="20" fill="#FFFBEB" opacity="0.92" />
        {/* Sandstone Mesas */}
        <polygon points="150,92 170,48 214,48 238,92" fill="#C2783C" />
        <polygon points="214,48 238,92 198,92" fill="#9A5424" />
        {/* Layered Golden Dunes */}
        <polygon points="0,98 76,78 164,96 260,80 260,150 0,150" fill="#E0A954" />
        <polygon points="0,114 108,96 205,112 260,102 260,150 0,150" fill="#D99438" />
        {/* Sandstone Citadel Dome */}
        <g transform="translate(178, 56)">
          <rect x="0" y="18" width="28" height="20" fill="#FDE68A" />
          <rect x="28" y="18" width="12" height="20" fill="#D97706" />
          <polygon points="4,18 14,4 24,18" fill="#B45309" />
          <rect x="13" y="-4" width="2" height="9" fill="#FEF3C7" />
          <polygon className="anim-sway" points="15,-4 25,-1 15,2" fill="#EA580C" />
        </g>
        {/* Oasis Palm */}
        <g transform="translate(42, 82)" className="anim-sway">
          <rect x="-2" y="8" width="4" height="20" fill="#92400E" />
          <polygon points="0,8 -15,3 -6,12" fill="#65A30D" />
          <polygon points="0,8 16,2 7,12" fill="#4D7C0F" />
          <polygon points="0,6 -9,-4 2,5" fill="#84CC16" />
        </g>
        {/* Galloping Aurelian Rider Silhouette */}
        <g className="anim-gallop" transform="translate(40, 95)">
          <rect x="0" y="6" width="18" height="8" rx="1" fill="#78350F" />
          <rect x="14" y="1" width="6" height="8" fill="#78350F" />
          <rect x="2" y="13" width="3" height="7" fill="#451A03" />
          <rect x="13" y="13" width="3" height="7" fill="#451A03" />
          {/* Rider + Golden Lance */}
          <rect x="6" y="-3" width="7" height="10" fill="#D97706" />
          <circle cx="9.5" cy="-6" r="3" fill="#FEF3C7" />
          <polygon points="10,-2 28,-5 10,0" fill="#FFFBEB" />
          <polygon points="6,-2 -5,-5 3,1" fill="#DC2626" />
        </g>
      </svg>
    );
  }

  if (tribeId === 'kuroshima') {
    return (
      <svg
        viewBox="0 0 260 150"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="kuro-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F472B6" />
            <stop offset="50%" stopColor="#FBCFE8" />
            <stop offset="100%" stopColor="#FFF1F2" />
          </linearGradient>
        </defs>
        <rect width="260" height="150" fill="url(#kuro-sky)" />
        {/* Rising Crimson Sun */}
        <circle cx="130" cy="54" r="24" fill="#FEE2E2" opacity="0.9" />
        {/* Steep Volcanic Mountain */}
        <polygon points="56,110 130,22 204,110" fill="#52525B" />
        <polygon points="130,22 204,110 134,110" fill="#3F3F46" />
        <polygon points="106,51 130,22 154,51 140,46 130,54 118,46" fill="#FFFFFF" />
        {/* Lush Foothills */}
        <polygon points="0,104 90,90 175,104 260,92 260,150 0,150" fill="#65A30D" />
        <polygon points="0,118 120,108 260,120 260,150 0,150" fill="#4D7C0F" />
        {/* Curved Crimson Pagoda */}
        <g transform="translate(174, 62)">
          <rect x="8" y="22" width="24" height="16" fill="#F8FAFC" />
          <polygon points="0,24 20,14 40,24" fill="#DC2626" />
          <rect x="12" y="10" width="16" height="10" fill="#F8FAFC" />
          <polygon points="4,12 20,2 36,12" fill="#B91C1C" />
          <rect x="19" y="-5" width="2" height="8" fill="#F59E0B" />
        </g>
        {/* Vermilion Torii Gate */}
        <g transform="translate(116, 84)">
          <rect x="0" y="6" width="4" height="22" fill="#DC2626" />
          <rect x="22" y="6" width="4" height="22" fill="#DC2626" />
          <rect x="-4" y="10" width="34" height="3.5" fill="#DC2626" />
          <rect x="-6" y="4" width="38" height="4" fill="#B91C1C" />
          <rect x="-7" y="2" width="40" height="2.5" fill="#27272A" />
        </g>
        {/* Cherry Blossom Trees */}
        <g transform="translate(52, 80)" className="anim-sway">
          <rect x="-3" y="14" width="6" height="14" fill="#573B28" />
          <polygon points="0,-6 20,14 -20,14" fill="#F472B6" />
          <polygon points="-8,-2 10,-6 14,10 -12,12" fill="#F9A8D4" />
        </g>
        {/* Drifting Blossom Petals */}
        {[20, 66, 112, 158, 204].map((px, i) => (
          <polygon
            key={px}
            points={`${px},14 ${px + 5},16 ${px + 2},20 ${px - 2},17`}
            fill="#F43F5E"
            className="anim-petal"
            style={{ animationDelay: `${-i * 0.9}s` }}
          />
        ))}
      </svg>
    );
  }

  if (tribeId === 'thalassa') {
    return (
      <svg
        viewBox="0 0 260 150"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="thal-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284C7" />
            <stop offset="65%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#BAE6FD" />
          </linearGradient>
        </defs>
        <rect width="260" height="150" fill="url(#thal-sky)" />
        {/* Floating Clouds */}
        <g className="anim-bob">
          <polygon points="36,30 56,22 78,24 88,34 42,36" fill="#FFFFFF" opacity="0.9" />
          <polygon points="172,26 196,18 220,22 228,32 178,32" fill="#E0F2FE" opacity="0.85" />
        </g>
        {/* Emerald Temple Island & Glowing Coastal Portal Shrine */}
        <polygon points="154,96 190,78 242,84 260,96 260,110 150,110" fill="#CBD5E1" />
        <polygon points="166,92 196,80 234,86 244,94 166,94" fill="#2B8A3E" />
        <g transform="translate(184, 58)">
          <rect x="0" y="22" width="26" height="6" fill="#E2E8F0" />
          <rect x="3" y="8" width="4" height="15" fill="#F8FAFC" />
          <rect x="19" y="8" width="4" height="15" fill="#F8FAFC" />
          <rect x="0" y="4" width="26" height="4" fill="#FACC15" />
          <polygon points="13,9 18,16 13,22 8,16" fill="#22D3EE" />
        </g>
        <g transform="translate(226, 62)" className="anim-sway">
          <rect x="-2" y="12" width="4" height="18" fill="#7C4E24" />
          <polygon points="0,-2 16,14 -16,14" fill="#2B8A3E" />
          <polygon points="-6,2 10,-2 12,12 -10,12" fill="#40A64B" />
        </g>
        {/* Ocean Horizon */}
        <rect x="0" y="92" width="260" height="58" fill="#0369A1" />
        {/* Gliding Low-Poly Waves */}
        <g className="anim-wave">
          <polygon points="-20,104 20,96 60,104 100,96 140,104 180,96 220,104 280,96 280,150 -20,150" fill="#0284C7" />
        </g>
        {/* Bobbing Sailboat */}
        <g className="anim-bob" transform="translate(76, 66)">
          <polygon points="0,28 42,28 35,38 7,38" fill="#92400E" />
          <rect x="19" y="2" width="3" height="26" fill="#78350F" />
          <polygon points="22,4 42,24 22,24" fill="#FFFFFF" />
          <polygon points="19,8 5,24 19,24" fill="#E0F2FE" />
          <polygon points="22,2 32,5 22,8" fill="#0284C7" />
        </g>
        {/* Leaping Coastal Fish */}
        <g className="anim-fish" transform="translate(148, 102)">
          <polygon points="0,0 10,-4 16,0 10,4" fill="#BAE6FD" />
          <polygon points="0,0 -5,-4 -5,4" fill="#7DD3FC" />
        </g>
        {/* Foreground Waves */}
        <g className="anim-wave" style={{ animationDelay: '-1.6s' }}>
          <polygon points="-20,122 25,114 70,122 115,114 160,122 205,114 250,122 280,116 280,150 -20,150" fill="#0EA5E9" opacity="0.82" />
        </g>
      </svg>
    );
  }

  // Ferro (Mining & Basalt Highlands)
  return (
    <svg
      viewBox="0 0 260 150"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ferro-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#312E81" />
          <stop offset="55%" stopColor="#5B21B6" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <rect width="260" height="150" fill="url(#ferro-sky)" />
      {/* Basalt Crags */}
      <polygon points="0,114 58,34 118,114" fill="#475569" />
      <polygon points="58,34 118,114 62,114" fill="#334155" />
      <polygon points="134,114 202,26 260,104 260,114" fill="#475569" />
      <polygon points="202,26 260,104 204,114" fill="#1E293B" />
      {/* Sparkling Cyan Ore Veins */}
      <polygon className="anim-glint" points="48,74 56,64 62,76 54,82" fill="#38BDF8" />
      <polygon className="anim-glint" points="188,64 198,54 204,68 194,74" fill="#7DD3FC" style={{ animationDelay: '-1.1s' }} />
      <polygon className="anim-glint" points="214,82 222,74 228,86 218,90" fill="#38BDF8" style={{ animationDelay: '-0.5s' }} />
      {/* Basalt Plateau */}
      <polygon points="0,106 125,94 260,106 260,150 0,150" fill="#334155" />
      <polygon points="0,122 135,112 260,124 260,150 0,150" fill="#1E293B" />
      {/* Iron Citadel & Glowing Forge Hearth */}
      <g transform="translate(106, 68)">
        {/* Rising Forge Sparks */}
        <rect className="anim-spark" x="28" y="-2" width="3" height="3" fill="#FDE047" />
        <rect className="anim-spark" x="33" y="-6" width="3" height="3" fill="#FB923C" style={{ animationDelay: '-0.9s' }} />
        <rect className="anim-spark" x="24" y="-4" width="2.5" height="2.5" fill="#F97316" style={{ animationDelay: '-1.8s' }} />
        <rect x="0" y="14" width="36" height="24" fill="#64748B" />
        <rect x="26" y="4" width="10" height="34" fill="#475569" />
        <polygon points="-2,14 14,4 30,14" fill="#7C3AED" />
        {/* Glowing Emerald Forge Portal */}
        <rect x="10" y="24" width="12" height="14" fill="#10B981" />
        <rect x="13" y="27" width="6" height="11" fill="#A7F3D0" />
      </g>
    </svg>
  );
};
