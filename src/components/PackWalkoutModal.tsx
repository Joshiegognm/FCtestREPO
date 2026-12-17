import React, { useEffect, useMemo, useState } from 'react';
import { FastForward, Flame, Sparkles } from 'lucide-react';
import { soundEngine } from '../engine/audioEngine';
import { calculateQuickSellValue, getPackRevealTier } from '../engine/gameLogic';
import { PlayerCard } from '../types/game';
import { PlayerCardGraphic, PlayerPortrait } from './PlayerCardGraphic';

interface PackWalkoutModalProps {
  packName: string;
  cards: PlayerCard[];
  onQuickSellCard: (card: PlayerCard, idx: number) => void;
  onClose: () => void;
}

type RevealStage = 'tunnel' | 'boards' | 'walkout' | 'summary';

function getNationFlagColors(code: string): [string, string, string] {
  switch (code) {
    case 'ARG':
      return ['#7dd3fc', '#f8fafc', '#7dd3fc'];
    case 'POR':
      return ['#15803d', '#dc2626', '#facc15'];
    case 'BRA':
      return ['#16a34a', '#facc15', '#1d4ed8'];
    case 'FRA':
      return ['#1d4ed8', '#f8fafc', '#dc2626'];
    case 'ESP':
      return ['#dc2626', '#facc15', '#dc2626'];
    case 'ENG':
      return ['#f8fafc', '#dc2626', '#f8fafc'];
    case 'GER':
      return ['#0f172a', '#dc2626', '#facc15'];
    case 'ITA':
      return ['#16a34a', '#f8fafc', '#dc2626'];
    case 'NED':
      return ['#dc2626', '#f8fafc', '#1d4ed8'];
    case 'BEL':
      return ['#0f172a', '#facc15', '#dc2626'];
    case 'SWE':
      return ['#2563eb', '#facc15', '#2563eb'];
    case 'CRO':
      return ['#dc2626', '#f8fafc', '#1d4ed8'];
    case 'URU':
      return ['#38bdf8', '#f8fafc', '#facc15'];
    case 'CHI':
      return ['#1d4ed8', '#f8fafc', '#dc2626'];
    case 'POL':
      return ['#f8fafc', '#dc2626', '#f8fafc'];
    case 'WAL':
      return ['#dc2626', '#f8fafc', '#16a34a'];
    default:
      return ['#38bdf8', '#f8fafc', '#eab308'];
  }
}

function getStageTheme(tier: 'standard' | 'board' | 'walkout', card: PlayerCard) {
  if (card.rarity === 'tots') {
    return {
      primary: '#38bdf8',
      secondary: '#facc15',
      glow: 'rgba(56,189,248,0.45)',
      pillarBg: 'from-[#0c2766] via-[#1e3a8a] to-[#050b24]',
      label: 'TOTS EVENT WALKOUT',
      flame: '#38bdf8',
    };
  }
  if (card.rarity === 'record_breaker') {
    return {
      primary: '#ef4444',
      secondary: '#fbbf24',
      glow: 'rgba(239,68,68,0.5)',
      pillarBg: 'from-[#7f1d1d] via-[#450a0a] to-[#140406]',
      label: 'RECORD BREAKER WALKOUT',
      flame: '#f97316',
    };
  }
  if (card.rarity === 'fut_birthday') {
    return {
      primary: '#f472b6',
      secondary: '#38bdf8',
      glow: 'rgba(244,114,182,0.5)',
      pillarBg: 'from-[#831843] via-[#4c1d95] to-[#0f172a]',
      label: 'BIRTHDAY ICONIC WALKOUT',
      flame: '#ec4899',
    };
  }
  if (card.rarity === 'ucl_hero') {
    return {
      primary: '#a78bfa',
      secondary: '#c4b5fd',
      glow: 'rgba(167,139,250,0.48)',
      pillarBg: 'from-[#2e1065] via-[#1e1b4b] to-[#090821]',
      label: 'UCL HERO WALKOUT',
      flame: '#8b5cf6',
    };
  }
  if (card.rarity === 'icon') {
    return {
      primary: '#fef08a',
      secondary: '#ffffff',
      glow: 'rgba(254,240,138,0.5)',
      pillarBg: 'from-[#fef3c7] via-[#d4af37] to-[#78350f]',
      label: 'LEGENDARY ICON WALKOUT',
      flame: '#fde047',
    };
  }
  if (tier === 'walkout') {
    return {
      primary: '#facc15',
      secondary: '#fb923c',
      glow: 'rgba(250,204,21,0.48)',
      pillarBg: 'from-[#ca8a04] via-[#9a3412] to-[#1c1917]',
      label: card.ovr >= 100 ? 'OVERDRIVE 100+ WALKOUT' : '86+ ELITE WALKOUT',
      flame: '#f97316',
    };
  }
  if (tier === 'board') {
    return {
      primary: '#f59e0b',
      secondary: '#fde68a',
      glow: 'rgba(245,158,11,0.34)',
      pillarBg: 'from-[#78350f] via-[#451a03] to-[#1c1917]',
      label: '83–85 BOARD DROP',
      flame: '#f59e0b',
    };
  }
  return {
    primary: '#cbd5e1',
    secondary: '#94a3b8',
    glow: 'rgba(148,163,184,0.28)',
    pillarBg: 'from-[#475569] via-[#1e293b] to-[#0f172a]',
    label: 'PACK REVEAL',
    flame: '#cbd5e1',
  };
}

export const PackWalkoutModal: React.FC<PackWalkoutModalProps> = ({
  packName,
  cards,
  onQuickSellCard,
  onClose,
}) => {
  const topCard = cards[0];
  const tier = useMemo(() => getPackRevealTier(topCard), [topCard]);
  const theme = useMemo(() => getStageTheme(tier, topCard), [tier, topCard]);
  const flagColors = useMemo(() => getNationFlagColors(topCard.nationCode), [topCard.nationCode]);

  const [stage, setStage] = useState<RevealStage>('tunnel');

  useEffect(() => {
    setStage('tunnel');

    if (tier === 'standard') {
      const t1 = window.setTimeout(() => {
        soundEngine.playBoardDrop();
        setStage('walkout');
      }, 650);
      const t2 = window.setTimeout(() => {
        setStage('summary');
      }, 1750);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    const t1 = window.setTimeout(() => {
      soundEngine.playBoardDrop();
      setStage('boards');
    }, 780);
    const t2 = window.setTimeout(() => {
      soundEngine.playWalkoutChime(tier === 'walkout', tier === 'walkout');
      setStage('walkout');
    }, 1750);
    const t3 = window.setTimeout(() => {
      setStage('summary');
    }, tier === 'walkout' ? 3550 : 2850);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [packName, cards, tier]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
        if (stage !== 'summary') {
          e.preventDefault();
          soundEngine.playMenuClick();
          setStage('summary');
        } else if (e.code === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040710]/96 p-4 md:p-6 overflow-hidden select-none"
      role="dialog"
      aria-label={`${packName} Pack Opening`}
    >
      {/* Animated Stadium Truss + Volumetric Spotlights (Stages 1-3) */}
      {stage !== 'summary' && (
        <div
          className="relative w-full max-w-5xl h-[540px] rounded-2xl border overflow-hidden flex flex-col items-center justify-between p-6 shadow-2xl"
          style={{
            borderColor: theme.primary,
            background: `radial-gradient(ellipse at 50% 35%, ${theme.glow}, #050914 74%)`,
          }}
        >
          {/* SVG Overhead Stadium Truss & Angular Facets (matching reference Walkout Stage) */}
          <svg
            viewBox="0 0 1000 540"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
            aria-hidden="true"
          >
            {/* Overhead truss chords */}
            <polygon points="120,0 880,0 770,130 230,130" fill="none" stroke={theme.primary} strokeWidth="2.2" opacity="0.65" />
            <line x1="200" y1="0" x2="290" y2="130" stroke={theme.secondary} strokeWidth="1.4" opacity="0.45" />
            <line x1="350" y1="0" x2="420" y2="130" stroke={theme.secondary} strokeWidth="1.4" opacity="0.45" />
            <line x1="500" y1="0" x2="500" y2="130" stroke={theme.secondary} strokeWidth="1.8" opacity="0.55" />
            <line x1="650" y1="0" x2="580" y2="130" stroke={theme.secondary} strokeWidth="1.4" opacity="0.45" />
            <line x1="800" y1="0" x2="710" y2="130" stroke={theme.secondary} strokeWidth="1.4" opacity="0.45" />

            {/* Left & Right Angular Truss Walls */}
            <polygon points="0,250 180,290 180,430 0,460" fill="none" stroke={theme.primary} strokeWidth="1.8" opacity="0.45" />
            <polygon points="1000,250 820,290 820,430 1000,460" fill="none" stroke={theme.primary} strokeWidth="1.8" opacity="0.45" />

            {/* Sweeping Volumetric Spotlights */}
            <polygon points="140,0 240,0 560,540 340,540" fill={theme.primary} opacity="0.11" />
            <polygon points="860,0 760,0 660,540 440,540" fill={theme.secondary} opacity="0.11" />

            {/* Turf Foreground */}
            <rect x="0" y="445" width="1000" height="95" fill="#0d351b" opacity="0.88" />
            <line x1="0" y1="455" x2="1000" y2="455" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
          </svg>

          {/* Header Pill / Pack Announcement */}
          <div className="relative z-10 flex items-center gap-2 px-4 py-1.5 rounded bg-black/55 border border-white/15">
            {tier === 'walkout' ? (
              <Flame className="w-4 h-4 text-amber-400" />
            ) : (
              <Sparkles className="w-4 h-4 text-sky-300" />
            )}
            <span className="text-xs font-mono-tabular font-extrabold uppercase tracking-widest text-amber-300">
              {packName} · {theme.label}
            </span>
          </div>

          {/* Center Stage: Tunnel -> Boards -> Walkout */}
          <div className="relative z-10 flex-1 w-full flex items-center justify-center">
            {stage === 'tunnel' && (
              <div className="anim-walkout-tunnel flex flex-col items-center gap-3">
                <div
                  className="w-36 h-48 rounded-t-2xl rounded-b-xl border-4 flex flex-col items-center justify-center shadow-2xl"
                  style={{
                    borderColor: theme.primary,
                    background: `linear-gradient(160deg, ${theme.primary}44, #090d16 70%)`,
                  }}
                >
                  <Sparkles className="w-12 h-12 text-white animate-pulse" />
                  <div className="mt-2 font-display text-lg font-extrabold tracking-widest text-white uppercase">
                    {tier === 'walkout' ? 'WALKOUT INCOMING' : tier === 'board' ? 'BOARD DROP' : 'OPENING PACK'}
                  </div>
                </div>
              </div>
            )}

            {(stage === 'boards' || stage === 'walkout') && (
              <div className="w-full max-w-4xl flex items-end justify-center gap-4 md:gap-8 relative pb-6">
                {/* Left Stage Pillar (OVR / Nation Flag / Club) */}
                {tier !== 'standard' && (
                  <div
                    className={`anim-board-drop w-28 md:w-36 h-56 md:h-64 rounded-t-lg border-2 bg-gradient-to-b ${theme.pillarBg} p-3 flex flex-col items-center justify-between shadow-2xl relative overflow-hidden`}
                    style={{ borderColor: theme.primary }}
                  >
                    <div className="text-center">
                      <div className="font-display text-4xl md:text-5xl font-black text-white leading-none tabular-nums">
                        {topCard.ovr}
                      </div>
                      <div className="text-xs font-extrabold tracking-widest text-amber-200">
                        {topCard.position}
                      </div>
                    </div>

                    <div className="px-2 py-1 rounded bg-black/45 border border-white/20 text-xs font-extrabold text-white tracking-wider">
                      {topCard.clubShort}
                    </div>

                    <div className="w-full space-y-1">
                      <div className="h-6 w-full rounded overflow-hidden border border-white/30 flex">
                        <span className="flex-1" style={{ backgroundColor: flagColors[0] }} />
                        <span className="flex-1" style={{ backgroundColor: flagColors[1] }} />
                        <span className="flex-1" style={{ backgroundColor: flagColors[2] }} />
                      </div>
                      <div className="text-[10px] font-mono-tabular font-bold text-center text-white/90">
                        {topCard.nationCode}
                      </div>
                    </div>
                  </div>
                )}

                {/* Pyro Flame Column Left (Walkout / Board Tier) */}
                {tier !== 'standard' && (
                  <svg
                    viewBox="0 0 48 160"
                    className={`anim-pyro w-9 md:w-12 ${tier === 'walkout' ? 'h-48' : 'h-28'} shrink-0`}
                    aria-hidden="true"
                  >
                    <path
                      d="M24 2 L32 40 L40 28 L37 78 L45 72 L36 122 L33 158 L15 158 L12 122 L3 72 L11 78 L8 28 L16 40 Z"
                      fill={theme.flame}
                      opacity="0.9"
                    />
                    <path
                      d="M24 38 L30 74 L35 66 L29 124 L27 158 L21 158 L19 124 L13 66 L18 74 Z"
                      fill="#fef08a"
                      opacity="0.96"
                    />
                  </svg>
                )}

                {/* Center Shield Card + Illuminated Stage Steps */}
                <div className="flex flex-col items-center">
                  {stage === 'boards' ? (
                    <div
                      className={`anim-board-drop w-48 md:w-56 h-72 rounded-t-3xl rounded-b-2xl border-4 bg-gradient-to-b ${theme.pillarBg} p-4 flex flex-col items-center justify-center shadow-2xl`}
                      style={{ borderColor: theme.primary }}
                    >
                      <div className="font-display text-6xl font-black text-white tabular-nums">
                        {topCard.ovr}
                      </div>
                      <div className="text-lg font-extrabold tracking-widest text-amber-200 uppercase">
                        {topCard.position} · {topCard.nationCode}
                      </div>
                      <div className="mt-3 px-3 py-1 rounded bg-black/50 text-xs font-bold uppercase tracking-widest text-white">
                        {topCard.clubName}
                      </div>
                    </div>
                  ) : (
                    <div className="anim-board-drop relative flex items-center justify-center">
                      <div className="w-52 md:w-56 shadow-[0_0_50px_rgba(250,204,21,0.38)]">
                        <PlayerCardGraphic card={topCard} />
                      </div>
                      {tier === 'walkout' && (
                        <div className="anim-walkout-stride hidden sm:flex flex-col items-center absolute -right-24 bottom-1">
                          <div className="rounded-full bg-[#091224] border-2 border-amber-300 p-1.5 shadow-2xl">
                            <PlayerPortrait card={topCard} jerseyFill={theme.primary} />
                          </div>
                          <span className="mt-1 px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-display text-[11px] font-black uppercase tracking-wider shadow-lg">
                            WALKOUT STAR
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Illuminated Walkout Steps (recreated natively with SVG/CSS gradients) */}
                  <div
                    className="mt-2 w-64 md:w-80 h-7 rounded-sm border-t-2 flex flex-col justify-between p-1"
                    style={{
                      borderColor: theme.primary,
                      background: `linear-gradient(180deg, ${theme.primary}88, #0f172a)`,
                    }}
                  >
                    <div className="h-0.5 w-full bg-white/60" />
                    <div className="h-0.5 w-[92%] mx-auto bg-white/45" />
                    <div className="h-0.5 w-[84%] mx-auto bg-white/30" />
                  </div>
                </div>

                {/* Pyro Flame Column Right */}
                {tier !== 'standard' && (
                  <svg
                    viewBox="0 0 48 160"
                    className={`anim-pyro w-9 md:w-12 ${tier === 'walkout' ? 'h-48' : 'h-28'} shrink-0`}
                    aria-hidden="true"
                  >
                    <path
                      d="M24 2 L32 40 L40 28 L37 78 L45 72 L36 122 L33 158 L15 158 L12 122 L3 72 L11 78 L8 28 L16 40 Z"
                      fill={theme.flame}
                      opacity="0.9"
                    />
                    <path
                      d="M24 38 L30 74 L35 66 L29 124 L27 158 L21 158 L19 124 L13 66 L18 74 Z"
                      fill="#fef08a"
                      opacity="0.96"
                    />
                  </svg>
                )}

                {/* Right Stage Pillar */}
                {tier !== 'standard' && (
                  <div
                    className={`anim-board-drop w-28 md:w-36 h-56 md:h-64 rounded-t-lg border-2 bg-gradient-to-b ${theme.pillarBg} p-3 flex flex-col items-center justify-between shadow-2xl relative overflow-hidden`}
                    style={{ borderColor: theme.primary }}
                  >
                    <div className="text-center">
                      <div className="font-display text-4xl md:text-5xl font-black text-white leading-none tabular-nums">
                        {topCard.ovr}
                      </div>
                      <div className="text-xs font-extrabold tracking-widest text-amber-200">
                        {topCard.position}
                      </div>
                    </div>

                    <div className="px-2 py-1 rounded bg-black/45 border border-white/20 text-xs font-extrabold text-white tracking-wider">
                      {topCard.clubShort}
                    </div>

                    <div className="w-full space-y-1">
                      <div className="h-6 w-full rounded overflow-hidden border border-white/30 flex">
                        <span className="flex-1" style={{ backgroundColor: flagColors[0] }} />
                        <span className="flex-1" style={{ backgroundColor: flagColors[1] }} />
                        <span className="flex-1" style={{ backgroundColor: flagColors[2] }} />
                      </div>
                      <div className="text-[10px] font-mono-tabular font-bold text-center text-white/90">
                        {topCard.nationCode}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Skip Control */}
          <div className="relative z-10 w-full flex items-center justify-between text-xs text-slate-300">
            <span className="uppercase tracking-wider font-semibold text-slate-300">
              {stage === 'walkout' ? topCard.name : 'Scanning Tunnel...'}
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                setStage('summary');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-slate-900/90 hover:bg-slate-800 border border-white/25 text-white font-bold uppercase tracking-wider cursor-pointer"
            >
              <span>Skip Animation</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono-tabular text-[10px] font-black">
                SPACE
              </span>
              <FastForward className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Stage 4: Staggered 3D Flip-In Card Reveal Summary */}
      {stage === 'summary' && (
        <div className="anim-modal w-full max-w-5xl bg-[#0a1224] border-2 border-amber-400 rounded-2xl p-6 space-y-6 shadow-2xl max-h-[92vh] overflow-y-auto">
          <div className="text-center">
            <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
              {packName} · {theme.label}
            </div>
            <h3 className="font-display text-4xl font-extrabold text-white uppercase mt-1">
              {topCard.ovr >= 86
                ? `WALKOUT: ${topCard.name} (${topCard.ovr})`
                : topCard.ovr >= 83
                  ? `BOARD DROP: ${topCard.name} (${topCard.ovr})`
                  : `${topCard.name} (${topCard.ovr})`}
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {cards.map((card, idx) => (
              <div
                key={`${card.id}_${idx}`}
                className="anim-flip"
                style={{ animationDelay: `${idx * 35}ms` }}
              >
                <PlayerCardGraphic
                  card={card}
                  footerAction={
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playMenuClick();
                        onQuickSellCard(card, idx);
                      }}
                      className="w-full py-1 rounded bg-slate-950/80 hover:bg-rose-900 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Quick Sell (+{calculateQuickSellValue(card).toLocaleString()})
                    </button>
                  }
                />
              </div>
            ))}
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onClose();
              }}
              className="px-8 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-extrabold uppercase tracking-wider cursor-pointer transition-transform duration-150 hover:-translate-y-0.5"
            >
              Send All To Club
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
