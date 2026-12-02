import React from 'react';
import { CityUpgradeRewardId, LandmarkId, TechId, UnitType } from '../game/types';

/**
 * Colorful low-poly geometric SVG icons for all 18 Technologies
 */
export const TechBubbleIcon: React.FC<{ techId: TechId; className?: string }> = ({
  techId,
  className = 'w-8 h-8',
}) => {
  switch (techId) {
    case 'organization':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect x="18" y="25" width="4" height="10" fill="#8B5A2B" />
          <polygon points="20,6 32,26 8,26" fill="#22C55E" />
          <polygon points="20,6 32,26 20,26" fill="#16A34A" />
          <circle cx="15" cy="20" r="3" fill="#F43F5E" />
          <circle cx="24" cy="17" r="3" fill="#F43F5E" />
          <circle cx="21" cy="23" r="2.6" fill="#FB7185" />
        </svg>
      );
    case 'farming':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="6,28 20,21 34,28 20,35" fill="#A16207" />
          <polygon points="10,25 14,10 18,25" fill="#FACC15" />
          <polygon points="17,27 21,8 25,27" fill="#EAB308" />
          <polygon points="24,25 28,12 31,25" fill="#FDE047" />
        </svg>
      );
    case 'shields':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="20,5 33,10 31,25 20,35 9,25 7,10" fill="#2563EB" />
          <polygon points="20,5 33,10 31,25 20,35" fill="#1D4ED8" />
          <polygon points="20,10 27,13 26,23 20,29 14,23 13,13" fill="#E2E8F0" />
          <polygon points="20,14 23,19 20,24 17,19" fill="#F59E0B" />
        </svg>
      );
    case 'hunting':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="11,24 27,20 29,27 13,29" fill="#B45309" />
          <polygon points="25,20 31,13 34,16 28,23" fill="#D97706" />
          <polygon points="29,12 26,6 30,9 33,5 32,12" fill="#FEF3C7" />
          <rect x="13" y="28" width="3" height="7" fill="#78350F" />
          <rect x="24" y="26" width="3" height="8" fill="#78350F" />
        </svg>
      );
    case 'archery':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <path d="M13 8 Q27 20 13 32" fill="none" stroke="#92400E" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="13" y1="9" x2="13" y2="31" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="8" y1="20" x2="31" y2="20" stroke="#78350F" strokeWidth="2.5" />
          <polygon points="35,20 28,16 28,24" fill="#64748B" />
          <polygon points="6,17 11,20 6,23" fill="#10B981" />
        </svg>
      );
    case 'mathematics':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect x="8" y="24" width="24" height="5" fill="#92400E" />
          <circle cx="13" cy="30" r="4.5" fill="#475569" />
          <circle cx="27" cy="30" r="4.5" fill="#475569" />
          <line x1="18" y1="25" x2="29" y2="11" stroke="#B45309" strokeWidth="3.5" strokeLinecap="round" />
          <polygon points="26,8 33,7 34,13 28,15" fill="#94A3B8" />
        </svg>
      );
    case 'riding':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="9,23 26,20 28,27 11,28" fill="#9A5424" />
          <polygon points="23,20 31,10 35,14 27,23" fill="#B45309" />
          <rect x="11" y="27" width="3" height="8" fill="#78350F" />
          <rect x="23" y="26" width="3" height="9" fill="#78350F" />
          <polygon points="15,15 22,15 21,21 15,21" fill="#F59E0B" />
          <polygon points="20,16 36,11 21,19" fill="#E2E8F0" />
        </svg>
      );
    case 'roads':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="15,7 25,7 34,34 6,34" fill="#94A3B8" />
          <polygon points="18,9 22,9 23,14 17,14" fill="#FEF08A" />
          <polygon points="17.5,18 22.5,18 24,24 16,24" fill="#FEF08A" />
          <polygon points="16.5,27 23.5,27 25,33 15,33" fill="#FEF08A" />
        </svg>
      );
    case 'chivalry':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="14,13 27,13 29,29 12,29" fill="#CBD5E1" />
          <polygon points="20,13 27,13 29,29 20,29" fill="#94A3B8" />
          <rect x="16" y="19" width="11" height="3.5" fill="#1E293B" />
          <polygon points="17,13 21,5 28,8 23,13" fill="#DC2626" />
          <polygon points="11,28 29,28 26,34 14,34" fill="#F59E0B" />
        </svg>
      );
    case 'climbing':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="5,33 20,7 35,33" fill="#64748B" />
          <polygon points="20,7 35,33 21,33" fill="#475569" />
          <polygon points="14,17 20,7 26,17 22,15 20,18 17,15" fill="#FFFFFF" />
        </svg>
      );
    case 'trade':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <rect x="9" y="19" width="22" height="14" fill="#FEF3C7" />
          <polygon points="6,19 13,10 27,10 34,19" fill="#DC2626" />
          <polygon points="13,19 16,10 24,10 27,19" fill="#F59E0B" />
          <circle cx="20" cy="26" r="4" fill="#EAB308" />
        </svg>
      );
    case 'philosophy':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="9,11 20,8 31,11 31,31 20,28 9,31" fill="#FEF9C3" />
          <polygon points="20,8 31,11 31,31 20,28" fill="#FDE68A" />
          <line x1="20" y1="8" x2="20" y2="28" stroke="#D97706" strokeWidth="1.8" />
          <polygon points="20,13 23,19 20,24 17,19" fill="#8B5CF6" />
        </svg>
      );
    case 'fishing':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="11,20 23,12 33,20 23,28" fill="#38BDF8" />
          <polygon points="11,20 23,20 33,20 23,28" fill="#0284C7" />
          <polygon points="12,20 6,14 6,26" fill="#0EA5E9" />
          <circle cx="26" cy="18" r="1.8" fill="#FFFFFF" />
        </svg>
      );
    case 'sailing':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="7,26 33,26 28,33 12,33" fill="#92400E" />
          <rect x="19" y="8" width="2.5" height="18" fill="#78350F" />
          <polygon points="21.5,9 33,24 21.5,24" fill="#FFFFFF" />
          <polygon points="19,12 10,24 19,24" fill="#E0F2FE" />
        </svg>
      );
    case 'navigation':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <circle cx="20" cy="20" r="14" fill="#0284C7" />
          <circle cx="20" cy="20" r="10.5" fill="#E0F2FE" />
          <polygon points="20,9 23.5,20 20,20 16.5,20" fill="#DC2626" />
          <polygon points="20,31 23.5,20 20,20 16.5,20" fill="#1E293B" />
          <circle cx="20" cy="20" r="2.2" fill="#F59E0B" />
        </svg>
      );
    case 'mining':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="7,31 20,12 33,31" fill="#475569" />
          <polygon points="18,22 25,16 29,24 22,29" fill="#38BDF8" />
          <polygon points="11,26 16,21 19,28 13,30" fill="#7DD3FC" />
          <line x1="10" y1="11" x2="24" y2="25" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
          <path d="M8 16 Q13 8 21 9" fill="none" stroke="#E2E8F0" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'smithery':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="29,7 33,11 18,26 14,22" fill="#E2E8F0" />
          <polygon points="31,9 33,11 18,26 16,24" fill="#94A3B8" />
          <rect x="10" y="21" width="12" height="3.5" transform="rotate(45 16 23)" fill="#F59E0B" />
          <rect x="9" y="26" width="4" height="7" transform="rotate(45 11 29)" fill="#78350F" />
        </svg>
      );
    case 'engineering':
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <polygon points="10,12 16,12 16,16 24,16 24,12 30,12 30,32 10,32" fill="#64748B" />
          <polygon points="20,16 30,12 30,32 20,32" fill="#475569" />
          <rect x="16" y="22" width="8" height="10" fill="#1E293B" />
          <polygon points="20,6 24,11 20,14 16,11" fill="#F59E0B" />
        </svg>
      );
  }
};

/**
 * Low-poly unit portrait icon for training & inspector buttons
 */
export const UnitPortraitIcon: React.FC<{
  unitType: UnitType;
  accentHex?: string;
  className?: string;
}> = ({ unitType, accentHex = '#2563EB', className = 'w-7 h-7' }) => {
  if (unitType === 'warrior') {
    return (
      <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
        <rect x="12" y="16" width="12" height="12" fill={accentHex} rx="1" />
        <rect x="13" y="8" width="10" height="8" fill="#F4CFA8" />
        <polygon points="11,9 18,4 25,9" fill="#CBD5E1" />
        <rect x="6" y="16" width="6" height="10" fill="#F8FAFC" stroke={accentHex} strokeWidth="1.5" />
        <rect x="26" y="10" width="3" height="15" fill="#E2E8F0" />
      </svg>
    );
  }
  if (unitType === 'rider') {
    return (
      <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
        <polygon points="8,21 24,18 26,25 10,26" fill="#9A5424" />
        <polygon points="22,18 28,10 31,13 25,20" fill="#B45309" />
        <rect x="13" y="11" width="7" height="9" fill={accentHex} />
        <circle cx="16.5" cy="8" r="3" fill="#F4CFA8" />
        <line x1="18" y1="15" x2="33" y2="11" stroke="#E2E8F0" strokeWidth="2.2" />
      </svg>
    );
  }
  if (unitType === 'archer') {
    return (
      <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
        <rect x="11" y="17" width="11" height="12" fill={accentHex} />
        <rect x="12" y="9" width="9" height="8" fill="#F4CFA8" />
        <polygon points="10,10 17,4 23,10" fill={accentHex} />
        <path d="M23 9 Q31 18 23 27" fill="none" stroke="#92400E" strokeWidth="2.6" />
        <line x1="18" y1="18" x2="32" y2="18" stroke="#CBD5E1" strokeWidth="1.8" />
      </svg>
    );
  }
  if (unitType === 'defender') {
    return (
      <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
        <polygon points="18,6 29,11 27,25 18,32 9,25 7,11" fill="#CBD5E1" />
        <polygon points="18,9 25,13 24,23 18,28 12,23 11,13" fill={accentHex} />
        <polygon points="18,14 21,18 18,22 15,18" fill="#FACC15" />
      </svg>
    );
  }
  if (unitType === 'swordsman') {
    return (
      <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
        <rect x="11" y="15" width="14" height="14" fill="#94A3B8" />
        <rect x="13" y="8" width="10" height="8" fill="#CBD5E1" />
        <rect x="14" y="11" width="8" height="2" fill="#F59E0B" />
        <rect x="8" y="15" width="4" height="6" fill={accentHex} />
        <rect x="24" y="15" width="4" height="6" fill={accentHex} />
        <polygon points="27,5 30,5 29,23 26,23" fill="#F8FAFC" />
      </svg>
    );
  }
  if (unitType === 'catapult') {
    return (
      <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
        <rect x="7" y="21" width="22" height="5" fill="#92400E" />
        <circle cx="12" cy="27" r="4" fill="#334155" />
        <circle cx="24" cy="27" r="4" fill="#334155" />
        <line x1="16" y1="22" x2="27" y2="9" stroke="#B45309" strokeWidth="3" />
        <circle cx="28" cy="9" r="3.5" fill="#94A3B8" />
      </svg>
    );
  }
  if (unitType === 'knight') {
    return (
      <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
        <polygon points="7,20 25,18 27,26 9,27" fill="#CBD5E1" />
        <rect x="11" y="20" width="12" height="6" fill={accentHex} />
        <rect x="13" y="10" width="8" height="9" fill="#94A3B8" />
        <polygon points="15,10 18,4 24,7 20,10" fill={accentHex} />
        <polygon points="19,14 35,10 20,17" fill="#FACC15" />
      </svg>
    );
  }
  if (unitType === 'boat' || unitType === 'battleship') {
    return (
      <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
        <polygon points="6,23 30,23 26,30 10,30" fill={unitType === 'battleship' ? '#334155' : '#92400E'} />
        <rect x="17" y="7" width="2.5" height="16" fill="#78350F" />
        <polygon points="19.5,8 30,21 19.5,21" fill="#FFFFFF" />
        <polygon points="19.5,14 27,18 19.5,18" fill={accentHex} />
      </svg>
    );
  }
  // Giant
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect x="9" y="14" width="18" height="16" fill={accentHex} />
      <rect x="12" y="6" width="12" height="9" fill="#E5B887" />
      <rect x="11" y="4" width="14" height="3.5" fill="#FACC15" />
      <circle cx="7" cy="17" r="4" fill="#64748B" />
      <circle cx="29" cy="17" r="4" fill="#64748B" />
    </svg>
  );
};

/**
 * Low-poly golden monument icons for all 5 Special Landmarks (+3 Population)
 */
export const LandmarkIcon: React.FC<{
  landmarkId: LandmarkId;
  className?: string;
}> = ({ landmarkId, className = 'w-8 h-8' }) => {
  if (landmarkId === 'landmark_network') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <rect x="6" y="29" width="28" height="5" rx="1" fill="#E2E8F0" />
        <rect x="10" y="16" width="5" height="14" fill="#CBD5E1" />
        <rect x="25" y="16" width="5" height="14" fill="#CBD5E1" />
        <rect x="8" y="13" width="24" height="4.5" rx="1" fill="#F59E0B" />
        <polygon points="20,3 23.5,9 20,13 16.5,9" fill="#FACC15" />
        <circle cx="20" cy="23" r="3" fill="#F59E0B" />
      </svg>
    );
  }
  if (landmarkId === 'landmark_wisdom') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <rect x="8" y="30" width="24" height="4" rx="1" fill="#CBD5E1" />
        <polygon points="13,30 15,15 25,15 27,30" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
        <polygon points="12,16 20,7 28,16" fill="#2563EB" />
        <rect x="11" y="15" width="18" height="2.8" fill="#FACC15" />
        <polygon points="20,2 23,6 20,9 17,6" fill="#38BDF8" />
      </svg>
    );
  }
  if (landmarkId === 'landmark_citadel') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <rect x="5" y="29" width="30" height="5" rx="1" fill="#10B981" />
        <rect x="10" y="18" width="20" height="11" fill="#F8FAFC" />
        <rect x="12" y="15" width="16" height="5" fill="#8B5CF6" />
        <polygon points="9,16 20,6 31,16" fill="#FACC15" />
        <polygon points="20,2 22.5,5.5 20,8.5 17.5,5.5" fill="#A855F7" />
      </svg>
    );
  }
  if (landmarkId === 'landmark_valor') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <rect x="6" y="30" width="28" height="4" fill="#94A3B8" />
        <rect x="9" y="11" width="7" height="19" fill="#E2E8F0" />
        <rect x="24" y="11" width="7" height="19" fill="#E2E8F0" />
        <rect x="7" y="8" width="26" height="4.5" rx="1" fill="#FACC15" />
        <rect x="11" y="14" width="3" height="11" fill="#EF4444" />
        <rect x="26" y="14" width="3" height="11" fill="#EF4444" />
        <polygon points="20,17 23.5,24 20,28 16.5,24" fill="#F97316" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <ellipse cx="20" cy="31" rx="14" ry="4" fill="#CBD5E1" />
      <line x1="12" y1="30" x2="18" y2="15" stroke="#F59E0B" strokeWidth="2.8" />
      <line x1="28" y1="30" x2="22" y2="15" stroke="#F59E0B" strokeWidth="2.8" />
      <circle cx="20" cy="12" r="7" fill="#10B981" />
      <polygon points="20,7 23,12 20,17 17,12" fill="#A7F3D0" />
    </svg>
  );
};

/**
 * Low-poly visual icon for tile actions (Harvest Fruit/Game/Fish/Whales, Build Farm/Mine/Port/Landmarks)
 */
export const ActionTileIcon: React.FC<{ actionId: string; className?: string }> = ({
  actionId,
  className = 'w-6 h-6',
}) => {
  if (actionId.startsWith('build_landmark_')) {
    const landmarkId = actionId.replace('build_', '') as LandmarkId;
    return <LandmarkIcon landmarkId={landmarkId} className={className} />;
  }
  const mapToTech: Record<string, TechId> = {
    harvest_fruit: 'organization',
    hunt_game: 'hunting',
    harvest_fish: 'fishing',
    whale: 'navigation',
    build_farm: 'farming',
    build_mine: 'mining',
    build_lumber_hut: 'archery',
    build_port: 'sailing',
    build_road: 'roads',
    build_windmill: 'shields',
    build_sawmill: 'mathematics',
    build_forge: 'smithery',
    build_market: 'trade',
    clear_forest: 'roads',
    plant_forest: 'engineering',
  };
  const techId = mapToTech[actionId] ?? 'organization';
  return <TechBubbleIcon techId={techId} className={className} />;
};

/**
 * Low-poly visual badge for City Level-Up Rewards
 */
export const CityRewardIcon: React.FC<{
  rewardId: CityUpgradeRewardId;
  className?: string;
}> = ({ rewardId, className = 'w-10 h-10' }) => {
  if (rewardId === 'workshop') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <rect x="7" y="18" width="26" height="15" fill="#D97706" rx="2" />
        <polygon points="5,19 20,8 35,19" fill="#92400E" />
        <polygon points="20,19 22,24 27,24.5 23,28 24,33 20,30.5 16,33 17,28 13,24.5 18,24" fill="#FDE047" />
      </svg>
    );
  }
  if (rewardId === 'explorer') {
    return <TechBubbleIcon techId="navigation" className={className} />;
  }
  if (rewardId === 'city_wall') {
    return <TechBubbleIcon techId="engineering" className={className} />;
  }
  if (rewardId === 'bonus_stars') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <polygon points="20,4 24.5,14 35,15.5 27.5,23 29.5,33.5 20,28.5 10.5,33.5 12.5,23 5,15.5 15.5,14" fill="#FACC15" />
        <polygon points="20,8 23,15 30,16 25,21 26.5,28 20,24.5" fill="#F59E0B" />
      </svg>
    );
  }
  if (rewardId === 'border_growth') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <rect x="6" y="6" width="28" height="28" rx="4" fill="#DCFCE7" stroke="#16A34A" strokeWidth="2.5" strokeDasharray="4 2" />
        <rect x="13" y="13" width="14" height="14" rx="2" fill="#22C55E" />
      </svg>
    );
  }
  if (rewardId === 'population_growth') {
    return <TechBubbleIcon techId="farming" className={className} />;
  }
  return <UnitPortraitIcon unitType="giant" accentHex="#F59E0B" className={className} />;
};
