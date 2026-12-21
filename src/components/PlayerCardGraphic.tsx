import React from 'react';
import { PLAYSTYLE_CATALOG } from '../engine/gameLogic';
import { PlayerCard, PlayerPlayStyle } from '../types/game';
import { getTeamKit } from '../data/teamKits';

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
  iconics: {
    bg: 'bg-gradient-to-b from-[#f5f0df] via-[#1a1a1c] to-[#050505]',
    border: 'border-[#d8c28a]',
    accent: '#e7d7ad',
    text: 'text-[#fff9e8]',
    label: 'ICONICS',
    jerseyFill: '#101014',
    badgeBg: 'bg-[#d8c28a]/25 text-[#fff2cf]',
    isEvent: true,
  },
  tropical_splash: {
    bg: 'bg-gradient-to-b from-[#0d9693] via-[#064c5a] to-[#041c29]',
    border: 'border-[#7af0d7]',
    accent: '#fce28d',
    text: 'text-[#e8fff9]',
    label: 'TROPICAL',
    jerseyFill: '#07a5a0',
    badgeBg: 'bg-[#5de7d1]/25 text-[#d2fff6]',
    isEvent: true,
  },
  ballon_dor: {
    bg: 'bg-gradient-to-br from-[#f6e8b8] via-[#171613] to-[#030405]',
    border: 'border-[#f3d98b]',
    accent: '#f9e7b3',
    text: 'text-[#fff7dc]',
    label: 'BALLON D’OR',
    jerseyFill: 'rgba(13,12,9,0.32)',
    badgeBg: 'bg-[#d6b45d]/25 text-[#fff0bd]',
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
  if (rarity === 'iconics') {
    return (
      <svg viewBox="0 0 100 120" className="absolute inset-0 w-full h-full opacity-25 pointer-events-none" aria-hidden="true">
        <path d="M16 105 C4 82 10 52 30 33 C26 56 31 79 45 98" fill="none" stroke="#e5d2a0" strokeWidth="2" />
        <path d="M84 105 C96 82 90 52 70 33 C74 56 69 79 55 98" fill="none" stroke="#e5d2a0" strokeWidth="2" />
        <path d="M30 74 Q50 62 70 74 M27 56 Q50 45 73 56 M35 36 Q50 25 65 36" fill="none" stroke="#e5d2a0" strokeWidth="1.2" />
        <path d="M50 8 L56 20 L70 22 L60 32 L62 46 L50 39 L38 46 L40 32 L30 22 L44 20 Z" fill="none" stroke="#f9f2df" strokeWidth="1.5" />
      </svg>
    );
  }
  if (rarity === 'tropical_splash') {
    return (
      <svg viewBox="0 0 100 120" className="absolute inset-0 w-full h-full opacity-25 pointer-events-none" aria-hidden="true">
        <circle cx="50" cy="38" r="19" fill="none" stroke="#ffe99c" strokeWidth="1.8" />
        <path d="M5 78 Q24 65 43 78 T81 78 T119 78 M-6 92 Q13 79 32 92 T70 92 T108 92" fill="none" stroke="#65f1d5" strokeWidth="2" />
        <path d="M18 78 Q25 58 14 43 Q30 48 34 62 Q36 44 50 35 Q49 55 39 69 Q54 57 67 61 Q51 78 36 80" fill="none" stroke="#b8f39a" strokeWidth="1.8" />
        <path d="M79 79 Q87 58 77 45 Q92 49 96 63 Q96 46 109 39 Q108 57 99 69" fill="none" stroke="#b8f39a" strokeWidth="1.8" />
      </svg>
    );
  }
  return null;
}

const PlayStyleChip: React.FC<{ ps: PlayerPlayStyle; compact?: boolean }> = ({ ps, compact }) => {
  const meta = PLAYSTYLE_CATALOG[ps.id];
  const isPlusPlus = ps.tier === 'gold_plus';
  const isGold = ps.tier === 'gold';
  return (
    <span
      title={`${meta.name} (${isPlusPlus ? 'PlayStyle++' : isGold ? 'Gold PlayStyle+' : 'Silver PlayStyle'})`}
      className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-mono-tabular font-extrabold uppercase leading-none border ${
        isPlusPlus
          ? 'bg-gradient-to-r from-amber-300 via-fuchsia-400 to-amber-300 text-slate-950 border-white shadow-sm'
          : isGold
            ? 'bg-amber-400/95 text-slate-950 border-amber-200'
            : 'bg-slate-200/90 text-slate-900 border-white/70'
      } ${compact ? 'text-[7px]' : 'text-[9px]'}`}
    >
      <span>{meta.shortLabel}</span>
      {isPlusPlus ? <span className="font-black">++</span> : isGold ? <span>+</span> : null}
    </span>
  );
};

export const PlayerPortrait: React.FC<{ card: PlayerCard; jerseyFill: string; compact?: boolean }> = ({
  card,
  jerseyFill,
  compact = false,
}) => {
  const isAfro = card.appearance.hairStyle === 'afro';
  const isLong = card.appearance.hairStyle === 'long';
  const isSlick = card.appearance.hairStyle === 'slick';
  return (
    <svg
      viewBox="0 0 100 100"
      className={compact ? 'relative z-10 w-11 h-11 drop-shadow-md' : 'relative z-10 w-24 h-24 drop-shadow-lg'}
      aria-hidden="true"
    >
      <ellipse cx="50" cy="96" rx="39" ry="4" fill="rgba(2,6,23,0.28)" />
      <path d="M13 96 Q15 74 31 68 L40 64 H60 L69 68 Q85 74 87 96 Z" fill={jerseyFill} stroke="currentColor" strokeWidth="1.6" />
      <path d="M31 72 L43 79 L50 74 L57 79 L69 72" fill="none" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.6" />
      <path d="M42 54 H58 V70 Q50 78 42 70 Z" fill={card.appearance.skinTone} />
      <ellipse cx="28.5" cy="43" rx="5" ry="8" fill={card.appearance.skinTone} />
      <ellipse cx="71.5" cy="43" rx="5" ry="8" fill={card.appearance.skinTone} />
      <ellipse cx="50" cy="42" rx="20" ry="25" fill={card.appearance.skinTone} stroke="rgba(15,23,42,0.4)" strokeWidth="1" />
      {isAfro ? (
        <path d="M29 39 Q25 17 43 12 Q62 5 72 23 Q78 32 71 42 Q70 22 53 22 Q39 20 30 42 Z" fill={card.appearance.hairColor} />
      ) : (
        <path d={isSlick
          ? 'M29 39 Q26 17 43 14 Q60 8 71 24 Q77 31 70 41 Q65 28 53 26 Q42 24 31 40 Z'
          : isLong
            ? 'M29 40 Q25 18 43 14 Q61 8 71 25 L75 75 Q69 72 66 55 L68 36 Q50 25 31 42 L33 75 Q26 69 25 54 Z'
            : 'M30 40 Q26 19 43 14 Q60 9 70 25 L70 38 Q61 27 51 27 Q39 26 30 41 Z'}
          fill={card.appearance.hairColor}
        />
      )}
      {isSlick && <path d="M40 18 Q54 8 67 20 Q59 21 50 25 Q43 25 40 18 Z" fill={card.appearance.hairColor} />}
      {isAfro && <g fill={card.appearance.hairColor}>
        <circle cx="35" cy="20" r="6" /><circle cx="45" cy="13" r="6" /><circle cx="56" cy="14" r="6" /><circle cx="66" cy="22" r="6" />
      </g>}
      <ellipse cx="42" cy="44" rx="2.2" ry="1.7" fill="#f8fafc" />
      <ellipse cx="58" cy="44" rx="2.2" ry="1.7" fill="#f8fafc" />
      <circle cx="42" cy="44" r="1.15" fill="#172033" />
      <circle cx="58" cy="44" r="1.15" fill="#172033" />
      <path d="M48 47 L50 52 L52 47" fill="none" stroke="rgba(70,35,25,0.62)" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M44 58 Q50 61 56 58" fill="none" stroke="rgba(91,44,39,0.72)" strokeWidth="1.3" strokeLinecap="round" />
      {!compact && (
        <text x="50" y="89" textAnchor="middle" fontSize="9" fontWeight="900" fill="currentColor" stroke="rgba(15,23,42,0.45)" strokeWidth="0.5">
          {card.jerseyNumber}
        </text>
      )}
    </svg>
  );
};


const BallonDorOrb: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className={compact ? 'ballon-dor-orb is-compact' : 'ballon-dor-orb'} aria-hidden="true">
    <svg viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="44" fill="#c79a38" stroke="#fff1b7" strokeWidth="2.4" />
      <circle cx="50" cy="50" r="39" fill="none" stroke="#fff6d2" strokeOpacity=".76" />
      <g className="ballon-dor-orb-rotation" fill="#2a2418" stroke="#f8e7ae" strokeWidth="1.25">
        <path d="M50 33 62 42 58 57 42 57 38 42Z" />
        <path d="M50 33 50 12 69 18 62 42Z" /><path d="M38 42 20 31 31 15 50 12Z" />
        <path d="M62 42 80 31 69 15 50 12Z" /><path d="M42 57 26 68 20 50 38 42Z" />
        <path d="M58 57 74 68 80 50 62 42Z" /><path d="M42 57 50 79 66 68 58 57Z" />
        <path d="M42 57 34 83 18 68 26 68Z" /><path d="M58 57 66 83 82 68 74 68Z" />
      </g>
      <ellipse cx="34" cy="25" rx="14" ry="5" fill="#fff9df" opacity=".58" transform="rotate(-33 34 25)" />
      <path d="M18 64 Q48 86 82 63" fill="none" stroke="#fff0b1" strokeWidth="1.2" opacity=".7" />
    </svg>
  </div>
);

export const PlayerCardGraphic: React.FC<PlayerCardGraphicProps> = ({
  card,
  compact = false,
  selected = false,
  onClick,
  footerAction,
}) => {
  const st = RARITY_STYLES[card.rarity];
  // The portrait wears the team's kit from the shared kit registry.
  const jerseyFill = getTeamKit(card.clubName, card.clubShort).shirt;
  const level = card.level ?? 0;
  const playstyles = card.playstyles ?? [];
  const isOver100 = card.ovr >= 100;

  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`${card.name} ${card.ovr} ${card.position}`}
        className={`group relative overflow-hidden flex flex-col items-center justify-between w-[104px] h-[128px] rounded-t-xl rounded-b-lg border-2 p-1.5 text-left transition-transform duration-150 hover:-translate-y-1.5 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer ${st.bg} ${st.border} ${st.text} ${
          selected ? 'ring-2 ring-lime-300 scale-105 shadow-lg' : ''
        } ${isOver100 ? 'shadow-[0_0_16px_rgba(250,204,21,0.35)]' : ''} ${card.rarity === 'ballon_dor' ? 'ballon-dor-card' : ''}`}
      >
        {st.isEvent && renderEventWatermark(card.rarity)}
        {card.rarity === 'ballon_dor' && <BallonDorOrb compact />}
        <div className="relative z-10 w-full flex items-start justify-between leading-none">
          <div className="flex flex-col items-center">
            <span
              className={`font-display font-extrabold tabular-nums tracking-tight ${
                isOver100 ? 'text-xl text-lime-200 drop-shadow' : 'text-2xl'
              }`}
            >
              {card.ovr}
            </span>
            <span className="text-[10px] font-bold tracking-wider opacity-90">
              {card.position}
            </span>
          </div>
          <div className="flex flex-col items-end text-[9px] font-bold opacity-90 gap-0.5">
            <span>{card.nationCode}</span>
            <span>{card.clubShort}</span>
            <span>{(card.preferredFoot || 'right').toUpperCase()} FOOT</span>
            {level > 0 && (
              <span className="px-1 py-0.5 rounded bg-emerald-500 text-slate-950 text-[8px] font-extrabold leading-none">
                LV{level}
              </span>
            )}
          </div>
        </div>

        <PlayerPortrait card={card} jerseyFill={jerseyFill} compact />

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
            {card.rarity === 'ballon_dor' ? (card.awardYears ?? []).join(' · ') + ' WINNER' : card.eventEdition === 'young' ? 'YOUNG ICON' : st.isEvent ? st.label : card.eraSeason}
          </div>
        </div>
      </button>
    );
  }

  return (
    <div
      className={`relative overflow-hidden flex flex-col rounded-t-2xl rounded-b-xl border-2 p-3 transition-transform duration-150 hover:-translate-y-0.5 ${st.bg} ${st.border} ${st.text} ${
        selected ? 'ring-2 ring-lime-300' : ''
      } ${isOver100 ? 'shadow-[0_0_24px_rgba(250,204,21,0.3)]' : ''} ${card.rarity === 'ballon_dor' ? 'ballon-dor-card' : ''}`}
    >
      {st.isEvent && renderEventWatermark(card.rarity)}
      {card.rarity === 'ballon_dor' && <BallonDorOrb />}

      <div className="relative z-10 flex items-start justify-between">
        <div className="flex flex-col leading-none">
          <span
            className={`font-display font-extrabold tabular-nums ${
              isOver100 ? 'text-3xl sm:text-4xl text-lime-200 drop-shadow' : 'text-4xl'
            }`}
          >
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
            {st.label} · {card.rarity === 'ballon_dor' ? (card.awardYears ?? []).join(' / ') : card.eraSeason}
          </span>
          <PlayerPortrait card={card} jerseyFill={jerseyFill} />
        </div>
      </div>

      <div className="relative z-10 mt-2 border-y border-current/25 py-1 text-center">
        <div className="font-display text-lg font-extrabold uppercase tracking-wide truncate">
          {card.name}
        </div>
        <div className="text-[11px] font-medium opacity-80 truncate">
          {card.clubName} · {card.skillMoves}★ SM
        </div>
        {card.eventEdition === 'young' && (
          <div className="mt-1 inline-flex items-center rounded-full border border-[#e4d1a0]/70 bg-black/35 px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.18em] text-[#f6e7bd]">
            Young Icon · Early Career
          </div>
        )}
        {card.rarity === 'ballon_dor' && <div className="mt-1 text-[9px] font-black uppercase tracking-[.18em] text-[#f5dfa0]">{card.awardCategory === 'women' ? 'Ballon d’Or Féminin' : 'Ballon d’Or Winner'} · {(card.awardYears ?? []).join(' / ')}</div>}
        <div className="flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-wider mt-1">
          <span className="opacity-70">Preferred foot</span>
          <span>{(card.preferredFoot || 'right') === 'both' ? 'Both' : (card.preferredFoot || 'right') === 'left' ? 'Left' : 'Right'}</span>
          <span className="opacity-50">·</span>
          <span className="opacity-70">Weak foot {card.weakFoot}/5</span>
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
          <span className={`font-bold ${card.stats.pac >= 100 ? 'text-lime-300' : ''}`}>{card.stats.pac}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">DRI</span>
          <span className={`font-bold ${card.stats.dri >= 100 ? 'text-lime-300' : ''}`}>{card.stats.dri}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">SHO</span>
          <span className={`font-bold ${card.stats.sho >= 100 ? 'text-lime-300' : ''}`}>{card.stats.sho}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">DEF</span>
          <span className={`font-bold ${card.stats.def >= 100 ? 'text-lime-300' : ''}`}>{card.stats.def}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">PAS</span>
          <span className={`font-bold ${card.stats.pas >= 100 ? 'text-lime-300' : ''}`}>{card.stats.pas}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">PHY</span>
          <span className={`font-bold ${card.stats.phy >= 100 ? 'text-lime-300' : ''}`}>{card.stats.phy}</span>
        </div>
      </div>

      {footerAction && <div className="relative z-10 mt-2.5 pt-2 border-t border-current/20">{footerAction}</div>}
    </div>
  );
};
