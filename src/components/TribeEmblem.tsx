import React from 'react';
import { TRIBES } from '../game/data';
import { TribeId } from '../game/types';

export const StarIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 2.4l2.82 5.72 6.31.92-4.56 4.45 1.08 6.29L12 16.8l-5.65 2.98 1.08-6.29-4.56-4.45 6.31-.92L12 2.4z" />
  </svg>
);

export const TribeEmblem: React.FC<{
  tribeId: TribeId;
  className?: string;
}> = ({ tribeId, className = 'w-7 h-7' }) => {
  const def = TRIBES[tribeId];
  return (
    <svg
      viewBox="0 0 36 36"
      className={className}
      aria-label={`${def.name} crest`}
    >
      <polygon
        points="18,2 33,10 33,26 18,34 3,26 3,10"
        fill={def.accentHex}
        stroke="#0f172a"
        strokeWidth="1.5"
      />
      {tribeId === 'solari' && (
        <g fill="#FEF3C7">
          <circle cx="18" cy="18" r="5.5" />
          <polygon points="18,6 20,11 16,11" />
          <polygon points="18,30 20,25 16,25" />
          <polygon points="6,18 11,20 11,16" />
          <polygon points="30,18 25,20 25,16" />
        </g>
      )}
      {tribeId === 'nordmark' && (
        <g fill="#E2E8F0">
          <polygon points="18,7 26,18 21,18 27,26 9,26 15,18 10,18" />
          <rect x="16.5" y="25" width="3" height="4" />
        </g>
      )}
      {tribeId === 'aurelian' && (
        <g fill="#FEF9C3">
          <polygon points="18,8 27,24 9,24" />
          <polygon points="18,14 22,22 14,22" fill={def.accentDarkHex} />
        </g>
      )}
      {tribeId === 'kuroshima' && (
        <g fill="#FCE7F3">
          <polygon points="18,9 28,25 8,25" />
          <polygon points="18,9 22,16 14,16" fill="#FFFFFF" />
        </g>
      )}
      {tribeId === 'thalassa' && (
        <g fill="#E0F2FE">
          <path d="M9 21 Q13.5 14 18 21 T27 21 L27 25 L9 25 Z" />
          <polygon points="18,8 23,16 13,16" />
        </g>
      )}
      {tribeId === 'ferro' && (
        <g fill="#EDE9FE">
          <polygon points="10,13 26,13 23,20 26,26 10,26 13,20" />
          <rect x="15" y="16" width="6" height="4" fill={def.accentDarkHex} />
        </g>
      )}
    </svg>
  );
};
