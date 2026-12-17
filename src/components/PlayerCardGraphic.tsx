import React from 'react';
import { PLAYSTYLE_CATALOG } from '../engine/gameLogic';
import { PlayerCard, PlayerPlayStyle } from '../types/game';

interface PlayerCardGraphicProps {
  card: PlayerCard;
  compact?: boolean;
  selected?: boolean;
  onClick?: () => void;
  footerAction?: React.ReactNode;
}

const RARITY_STYLES: Record<
  PlayerCard['rarity'],
  {
    bg: string;
    border: string;
    accent: string;
    text: string;
    label: string;
    jerseyFill: string;
    badgeBg: string;
    isEvent?: boolean;
  }
> = {
  bronze: {
    bg: 'bg-gradient-to-b from-[#784b2a] via-[#5c361c] to-[#3b2210]',
    border: 'border-[#c28e64]',
    accent: '#e7b98f',
    text: 'text-[#fef3c7]',
    label: 'BRONZE',
    jerseyFill: 'rgba(15,23,42,0.22)',
    badgeBg: 'bg-black/30 text-amber-100',
  },
  silver: {
    bg: 'bg-gradient-to-b from-[#cbd5e1] via-[#94a3b8] to-[#475569]',
    border: 'border-[#f1f5f9]',
    accent: '#0f172a',
    text: 'text-[#0f172a]',
    label: 'SILVER',
    jerseyFill: 'rgba(15,23,42,0.16)',
    badgeBg: 'bg-slate-950/20 text-slate-950',
  },
  gold: {
    bg: 'bg-gradient-to-b from-[#facc15] via-[#d4af37] to-[#854d0e]',
    border: 'border-[#fef08a]',
    accent: '#1e1b08',
    text: 'text-[#1c1917]',
    label: 'GOLD',
    jerseyFill: 'rgba(15,23,42,0.18)',
    badgeBg: 'bg-amber-950/20 text-stone-900',
  },
  totw: {
    bg: 'bg-gradient-to-b from-[#1e293b] via-[#0f172a] to-[#020617]',
    border: 'border-[#facc15]',
    accent: '#facc15',
    text: 'text-[#fef08a]',
    label: 'TOTW',
    jerseyFill: '#d4af37',
    badgeBg: 'bg-amber-400/20 text-amber-200',
  },
  icon: {
    bg: 'bg-gradient-to-b from-[#f8fafc] via-[#e2d1a3] to-[#b89742]',
    border: 'border-[#ffffff]',
    accent: '#1e293b',
    text: 'text-[#0f172a]',
    label: 'ICON',
    jerseyFill: 'rgba(15,23,42,0.16)',
    badgeBg: 'bg-slate-900/15 text-slate-900',
  },
  tots: {
    bg: 'bg-gradient-to-b from-[#0c2766] via-[#091844] to-[#050b24]',
    border: 'border-[#38bdf8]',
    accent: '#facc15',
    text: 'text-[#e0f2fe]',
    label: 'TOTS',
    jerseyFill: '#1d4ed8',
    badgeBg: 'bg-sky-400/20 text-amber-300',
    isEvent: true,
  },
  ucl_hero: {
    bg: 'bg-gradient-to-b from-[#2e1065] via-[#1e1b4b] to-[#090821]',
    border: 'border-[#a78bfa]',
    accent: '#c4b5fd',
    text: 'text-[#f3e8ff]',
    label: 'UCL HERO',
    jerseyFill: '#6d28d9',
    badgeBg: 'bg-violet-400/20 text-violet-200',
    isEvent: true,
  },
  record_breaker: {
    bg: 'bg-gradient-to-b from-[#7f1d1d] via-[#450a0a] to-[#180408]',
    border: 'border-[#fbbf24]',
    accent: '#fcd34d',
    text: 'text-[#fef2f2]',
    label: 'REC BRK',
    jerseyFill: '#b91c1c',
    badgeBg: 'bg-amber-400/25 text-amber-200',
    isEvent: true,
  },
  fut_birthday: {
    bg: 'bg-gradient-to-b from-[#831843] via-[#3b0764] to-[#0f172a]',
    border: 'border-[#f472b6]',
    accent: '#f9a8d4',
    text: 'text-[#fdf2f8]',
    label: 'BIRTHDAY',
    jerseyFill: '#be185d',
    badgeBg: 'bg-pink-400/25 text-pink-200',
    isEvent: true,
  },
};

function renderEventWatermark(rarity: PlayerCard['rarity']) {
  if (rarity === 'tots') {
    return (
      <svg viewBox="0 0 100 120" className="absolute inset-0 w-full h-full opacity-20 pointer-events-none" aria-hidden="true">
        <polygon points="50,6 92,36 78,108 22,108 8,36" fill="none" stroke="#facc15" strokeWidth="1.5" />
        <polygon points="50,18 80,42 70,96 30,96 20,42" fill="none" stroke="#38bdf8" strokeWidth="1" />
      </svg>
    );
  }
  if (rarity === 'ucl_hero') {
    return (
      <svg viewBox="0 0 100 120" className="absolute inset-0 w-full h-full opacity-20 pointer-events-none" aria-hidden="true">
        <circle cx="50" cy="54" r="36" fill="none" stroke="#c4b5fd" strokeWidth="1.2" strokeDasharray="4 3" />
        <polygon points="50,22 57,42 78,42 61,54 67,74 50,62 33,74 39,54 22,42 43,42" fill="none" stroke="#a78bfa" strokeWidth="1.4" />
      </svg>
    );
  }
  if (rarity === 'record_breaker') {
    return (
      <svg viewBox="0 0 100 120" className="absolute inset-0 w-full h-full opacity-20 pointer-events-none" aria-hidden="true">
        <line x1="12" y1="110" x2="88" y2="12" stroke="#fbbf24" strokeWidth="1.6" />
        <line x1="25" y1="114" x2="95" y2="24" stroke="#fca5a5" strokeWidth="1" />
        <polygon points="50,14 86,54 50,94 14,54" fill="none" stroke="#fbbf24" strokeWidth="1.4" />
      </svg>
    );
  }
  if (rarity === 'fut_birthday') {
    return (
      <svg viewBox="0 0 100 120" className="absolute inset-0 w-full h-full opacity-20 pointer-events-none" aria-hidden="true">
        <path d="M10 34 Q50 10 90 34" fill="none" stroke="#f472b6" strokeWidth="1.8" />
        <path d="M10 86 Q50 110 90 86" fill="none" stroke="#38bdf8" strokeWidth="1.8" />
        <circle cx="24" cy="24" r="2.2" fill="#facc15" />
        <circle cx="78" cy="26" r="2.2" fill="#38bdf8" />
        <circle cx="74" cy="96" r="2.2" fill="#f472b6" />
      </svg>
    );
  }
  return null;
}

const PlayStyleChip: React.FC<{ ps: PlayerPlayStyle; compact?: boolean }> = ({ ps, compact }) => {
  const meta = PLAYSTYLE_CATALOG[ps.id];
  const isGold = ps.tier === 'gold';
  return (
    <span
      title={`${meta.name} (${isGold ? 'Gold PlayStyle+' : 'Silver PlayStyle'})`}
      className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-mono-tabular font-extrabold uppercase leading-none border ${
        isGold
          ? 'bg-amber-400/95 text-slate-950 border-amber-200'
          : 'bg-slate-200/90 text-slate-900 border-white/70'
      } ${compact ? 'text-[7px]' : 'text-[9px]'}`}
    >
      <span>{meta.shortLabel}</span>
      {isGold && <span>+</span>}
    </span>
  );
};

export const PlayerCardGraphic: React.FC<PlayerCardGraphicProps> = ({
  card,
  compact = false,
  selected = false,
  onClick,
  footerAction,
}) => {
  const st = RARITY_STYLES[card.rarity];
  const level = card.level ?? 0;
  const playstyles = card.playstyles ?? [];

  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`${card.name} ${card.ovr} ${card.position}`}
        className={`group relative overflow-hidden flex flex-col items-center justify-between w-[104px] h-[132px] rounded-t-xl rounded-b-lg border-2 p-1.5 text-left transition-transform duration-150 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer ${st.bg} ${st.border} ${st.text} ${selected ? 'ring-2 ring-sky-400 scale-105' : ''}`}
      >
        {st.isEvent && renderEventWatermark(card.rarity)}
        <div className="relative z-10 w-full flex items-start justify-between leading-none">
          <div className="flex flex-col items-center">
            <span className="font-display text-2xl font-extrabold tabular-nums tracking-tight">
              {card.ovr}
            </span>
            <span className="text-[10px] font-bold tracking-wider opacity-90">
              {card.position}
            </span>
          </div>
          <div className="flex flex-col items-end text-[9px] font-bold opacity-90 gap-0.5">
            <span>{card.nationCode}</span>
            <span>{card.clubShort}</span>
            {level > 0 && (
              <span className="px-1 py-0.5 rounded bg-emerald-500 text-slate-950 text-[8px] font-extrabold leading-none">
                LV{level}
              </span>
            )}
          </div>
        </div>

        {/* Silhouette Jersey Crest SVG */}
        <svg viewBox="0 0 48 44" className="relative z-10 w-9 h-8 my-0.5 drop-shadow-sm" aria-hidden="true">
          <path
            d="M14 6 L20 4 L24 8 L28 4 L34 6 L43 14 L38 22 L34 19 L34 40 L14 40 L14 19 L10 22 L5 14 Z"
            fill={st.jerseyFill}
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

        {playstyles.length > 0 && (
          <div className="relative z-10 flex items-center justify-center gap-0.5 flex-wrap max-w-full">
            {playstyles.slice(0, 2).map((ps) => (
              <PlayStyleChip key={ps.id} ps={ps} compact />
            ))}
          </div>
        )}

        <div className="relative z-10 w-full border-t border-current/25 pt-0.5 text-center">
          <div className="font-display text-sm font-bold uppercase tracking-wide truncate">
            {card.shortName}
          </div>
          <div className="text-[8px] opacity-80 truncate">
            {st.isEvent ? st.label : card.eraSeason}
          </div>
        </div>
      </button>
    );
  }

  return (
    <div
      className={`relative overflow-hidden flex flex-col rounded-t-2xl rounded-b-xl border-2 p-3 transition-transform duration-150 ${st.bg} ${st.border} ${st.text} ${selected ? 'ring-2 ring-sky-400' : ''}`}
    >
      {st.isEvent && renderEventWatermark(card.rarity)}

      <div className="relative z-10 flex items-start justify-between">
        <div className="flex flex-col leading-none">
          <span className="font-display text-4xl font-extrabold tabular-nums">
            {card.ovr}
          </span>
          <span className="text-xs font-bold tracking-wider mt-0.5">{card.position}</span>
          <span className="text-[10px] font-semibold opacity-75 mt-1">{card.nationCode}</span>
          <span className="text-[10px] font-bold opacity-85">{card.clubShort}</span>
          {level > 0 && (
            <span className="mt-1.5 inline-block px-1.5 py-0.5 rounded bg-emerald-400 text-slate-950 text-[10px] font-mono-tabular font-extrabold w-fit">
              LV {level}/40
            </span>
          )}
        </div>

        <div className="flex flex-col items-end">
          <span className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-widest ${st.badgeBg}`}>
            {st.label} · {card.eraSeason}
          </span>
          <svg viewBox="0 0 64 56" className="w-16 h-14 mt-1" aria-hidden="true">
            <path
              d="M18 8 L26 5 L32 11 L38 5 L46 8 L58 18 L51 28 L46 24 L46 50 L18 50 L18 24 L13 28 L6 18 Z"
              fill={st.jerseyFill}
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

      <div className="relative z-10 mt-2 border-y border-current/25 py-1 text-center">
        <div className="font-display text-lg font-extrabold uppercase tracking-wide truncate">
          {card.name}
        </div>
        <div className="text-[11px] font-medium opacity-80 truncate">
          {card.clubName} · {card.skillMoves}★ SM
        </div>
      </div>

      {playstyles.length > 0 && (
        <div className="relative z-10 flex items-center justify-center gap-1 flex-wrap mt-2">
          {playstyles.map((ps) => (
            <PlayStyleChip key={ps.id} ps={ps} />
          ))}
        </div>
      )}

      <div className="relative z-10 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs font-mono-tabular mt-2 px-1">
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

      {footerAction && <div className="relative z-10 mt-2.5 pt-2 border-t border-current/20">{footerAction}</div>}
    </div>
  );
};
