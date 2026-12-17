import React from 'react';
import { PlayerCard } from '../types/game';

interface PlayerCardGraphicProps {
  card: PlayerCard;
  compact?: boolean;
  selected?: boolean;
  onClick?: () => void;
  footerAction?: React.ReactNode;
}

const RARITY_STYLES: Record<
  PlayerCard['rarity'],
  { bg: string; border: string; accent: string; text: string; label: string }
> = {
  bronze: {
    bg: 'bg-gradient-to-b from-[#784b2a] via-[#5c361c] to-[#3b2210]',
    border: 'border-[#c28e64]',
    accent: '#e7b98f',
    text: 'text-[#fef3c7]',
    label: 'BRONZE',
  },
  silver: {
    bg: 'bg-gradient-to-b from-[#cbd5e1] via-[#94a3b8] to-[#475569]',
    border: 'border-[#f1f5f9]',
    accent: '#0f172a',
    text: 'text-[#0f172a]',
    label: 'SILVER',
  },
  gold: {
    bg: 'bg-gradient-to-b from-[#facc15] via-[#d4af37] to-[#854d0e]',
    border: 'border-[#fef08a]',
    accent: '#1e1b08',
    text: 'text-[#1c1917]',
    label: 'GOLD',
  },
  totw: {
    bg: 'bg-gradient-to-b from-[#1e293b] via-[#0f172a] to-[#020617]',
    border: 'border-[#facc15]',
    accent: '#facc15',
    text: 'text-[#fef08a]',
    label: 'TOTW',
  },
  icon: {
    bg: 'bg-gradient-to-b from-[#f8fafc] via-[#e2d1a3] to-[#b89742]',
    border: 'border-[#ffffff]',
    accent: '#1e293b',
    text: 'text-[#0f172a]',
    label: 'ICON',
  },
};

export const PlayerCardGraphic: React.FC<PlayerCardGraphicProps> = ({
  card,
  compact = false,
  selected = false,
  onClick,
  footerAction,
}) => {
  const st = RARITY_STYLES[card.rarity];

  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`${card.name} ${card.ovr} ${card.position}`}
        className={`group relative flex flex-col items-center justify-between w-[100px] h-[122px] rounded-t-xl rounded-b-lg border-2 p-1.5 text-left transition-transform duration-150 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer ${st.bg} ${st.border} ${st.text} ${selected ? 'ring-2 ring-sky-400 scale-105' : ''}`}
      >
        <div className="w-full flex items-start justify-between leading-none">
          <div className="flex flex-col items-center">
            <span className="font-display text-2xl font-extrabold tabular-nums tracking-tight">
              {card.ovr}
            </span>
            <span className="text-[10px] font-bold tracking-wider opacity-90">
              {card.position}
            </span>
          </div>
          <div className="flex flex-col items-end text-[9px] font-bold opacity-85">
            <span>{card.nationCode}</span>
            <span>{card.clubShort}</span>
          </div>
        </div>

        {/* Silhouette Jersey Crest SVG */}
        <svg viewBox="0 0 48 44" className="w-10 h-9 my-0.5 drop-shadow-sm" aria-hidden="true">
          <path
            d="M14 6 L20 4 L24 8 L28 4 L34 6 L43 14 L38 22 L34 19 L34 40 L14 40 L14 19 L10 22 L5 14 Z"
            fill={card.rarity === 'totw' ? '#d4af37' : 'rgba(15,23,42,0.22)'}
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <text
            x="24"
            y="28"
            textAnchor="middle"
            fontSize="13"
            fontWeight="800"
            fill="currentColor"
          >
            {card.jerseyNumber}
          </text>
        </svg>

        <div className="w-full border-t border-current/25 pt-1 text-center">
          <div className="font-display text-sm font-bold uppercase tracking-wide truncate">
            {card.shortName}
          </div>
          <div className="text-[9px] opacity-75 truncate">{card.eraSeason}</div>
        </div>
      </button>
    );
  }

  return (
    <div
      className={`relative flex flex-col rounded-t-2xl rounded-b-xl border-2 p-3 transition-transform duration-150 ${st.bg} ${st.border} ${st.text} ${selected ? 'ring-2 ring-sky-400' : ''}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex flex-col leading-none">
          <span className="font-display text-4xl font-extrabold tabular-nums">
            {card.ovr}
          </span>
          <span className="text-xs font-bold tracking-wider mt-0.5">{card.position}</span>
          <span className="text-[10px] font-semibold opacity-75 mt-1">{card.nationCode}</span>
          <span className="text-[10px] font-bold opacity-85">{card.clubShort}</span>
        </div>

        <div className="flex flex-col items-end">
          <span className="text-[10px] font-bold tracking-widest opacity-80">
            {st.label} · {card.eraSeason}
          </span>
          <svg viewBox="0 0 64 56" className="w-16 h-14 mt-1" aria-hidden="true">
            <path
              d="M18 8 L26 5 L32 11 L38 5 L46 8 L58 18 L51 28 L46 24 L46 50 L18 50 L18 24 L13 28 L6 18 Z"
              fill={card.rarity === 'totw' ? '#d4af37' : 'rgba(15,23,42,0.18)'}
              stroke="currentColor"
              strokeWidth="2"
            />
            <text
              x="32"
              y="36"
              textAnchor="middle"
              fontSize="16"
              fontWeight="800"
              fill="currentColor"
            >
              {card.jerseyNumber}
            </text>
          </svg>
        </div>
      </div>

      <div className="mt-2 border-y border-current/25 py-1 text-center">
        <div className="font-display text-lg font-extrabold uppercase tracking-wide truncate">
          {card.name}
        </div>
        <div className="text-[11px] font-medium opacity-80 truncate">
          {card.clubName} · {card.skillMoves}★ SM
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs font-mono-tabular mt-2 px-1">
        <div className="flex justify-between">
          <span className="opacity-75">PAC</span>
          <span className="font-bold">{card.stats.pac}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">DRI</span>
          <span className="font-bold">{card.stats.dri}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">SHO</span>
          <span className="font-bold">{card.stats.sho}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">DEF</span>
          <span className="font-bold">{card.stats.def}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">PAS</span>
          <span className="font-bold">{card.stats.pas}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">PHY</span>
          <span className="font-bold">{card.stats.phy}</span>
        </div>
      </div>

      {footerAction && <div className="mt-2.5 pt-2 border-t border-current/20">{footerAction}</div>}
    </div>
  );
};
