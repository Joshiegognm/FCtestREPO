import React, { useEffect } from 'react';
import { KeyBindings } from '../types/game';

interface TitleScreenProps {
  onQuickKickOff: () => void;
  onOpenMatchSetup: () => void;
  onOpenTournaments: () => void;
  onOpenUltimateTeam: () => void;
  onOpenControls: () => void;
  futCoins: number;
  futClubName: string;
  keyBindings: KeyBindings;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onQuickKickOff,
  onOpenMatchSetup,
  onOpenTournaments,
  onOpenUltimateTeam,
  onOpenControls,
  futCoins,
  futClubName,
  keyBindings,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onQuickKickOff();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onQuickKickOff]);

  const keyLabel = (code: string) =>
    code.replace('Key', '').replace('Digit', '').replace('ShiftLeft', 'Shift');

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none select-none">
      {/* Contrast scrim on the left third only, leaving 65%+ of the live 3D stadium open */}
      <div
        className="absolute inset-y-0 left-0 w-[62%] max-w-2xl pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,13,22,0.92) 0%, rgba(9,13,22,0.72) 60%, rgba(9,13,22,0) 100%)',
        }}
      />

      {/* Upper-Left Hero Title Lockup + Primary CTA */}
      <div className="relative z-10 flex flex-col items-start px-10 pt-12 max-w-2xl pointer-events-auto">
        {/* Bespoke SVG Crest & Broadcast Title Lockup */}
        <div className="flex items-center gap-4 mb-5">
          <svg viewBox="0 0 64 72" className="w-14 h-16 shrink-0" aria-hidden="true">
            <defs>
              <linearGradient id="crestGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fde047" />
                <stop offset="50%" stopColor="#d4af37" />
                <stop offset="100%" stopColor="#a16207" />
              </linearGradient>
            </defs>
            <path
              d="M32 3 L58 13 V36 C58 53 45 64 32 69 C19 64 6 53 6 36 V13 Z"
              fill="#0f172a"
              stroke="url(#crestGold)"
              strokeWidth="3.5"
            />
            <path
              d="M32 10 L51 18 V36 C51 49 41 58 32 62 C23 58 13 49 13 36 V18 Z"
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1.2"
            />
            <circle cx="32" cy="34" r="11" fill="none" stroke="url(#crestGold)" strokeWidth="2.2" />
            <polygon
              points="32,25 38,30 36,38 28,38 26,30"
              fill="url(#crestGold)"
            />
            <text
              x="32"
              y="55"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="800"
              fill="#f8fafc"
              letterSpacing="1.5"
            >
              08–17
            </text>
          </svg>

          <div>
            <h1 className="font-display text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-none uppercase">
              Golden Era FC
            </h1>
            <p className="text-sm font-medium text-amber-300/90 mt-1.5 tracking-normal whitespace-nowrap">
              2008–2017 Top 5 Leagues · Classic Tournaments · Ultimate Team
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed max-w-md mb-7">
          Step onto the floodlit turf with iconic 2008–2017 retro squads, authentic FIFA 20 keyboard and mouse controls, knockout European cups, and a full Ultimate Team transfer market.
        </p>

        {/* Primary Kick Off CTA (<= 3 primary stack items + clean secondary action) */}
        <div className="flex flex-col gap-3 w-full max-w-sm">
          <button
            type="button"
            data-start="true"
            onClick={onQuickKickOff}
            className="w-full py-3.5 px-6 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-2xl font-extrabold uppercase tracking-wider transition-transform duration-150 active:scale-[0.99] cursor-pointer text-left flex items-center justify-between"
          >
            <span>Kick Off Match</span>
            <span className="text-xs font-sans font-bold tracking-normal bg-slate-950/15 px-2 py-0.5 rounded">
              Enter
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenMatchSetup}
              className="py-3 px-4 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white font-semibold text-sm transition-colors cursor-pointer text-left"
            >
              Retro Clubs
            </button>
            <button
              type="button"
              onClick={onOpenTournaments}
              className="py-3 px-4 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white font-semibold text-sm transition-colors cursor-pointer text-left"
            >
              Tournaments
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenUltimateTeam}
            className="w-full py-3 px-4 rounded-lg bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-600/60 text-emerald-100 font-semibold text-sm transition-colors cursor-pointer flex items-center justify-between"
          >
            <span>Ultimate Team · {futClubName}</span>
            <span className="font-mono-tabular text-xs font-bold text-amber-300">
              {futCoins.toLocaleString()} Coins
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenControls}
            className="self-start text-xs font-medium text-slate-300 hover:text-amber-300 underline underline-offset-4 py-1 cursor-pointer"
          >
            Customize Keyboard, Mouse & Skill Shortcuts
          </button>
        </div>
      </div>

      {/* Single flat bottom control hint line */}
      <div className="relative z-10 px-10 pb-5 flex items-center justify-between text-xs text-slate-300/90">
        <div className="tracking-wide">
          {keyLabel(keyBindings.moveUp)}
          {keyLabel(keyBindings.moveLeft)}
          {keyLabel(keyBindings.moveDown)}
          {keyLabel(keyBindings.moveRight)} Move · Mouse Aim ·{' '}
          {keyLabel(keyBindings.pass)} / LMB Pass · {keyLabel(keyBindings.shoot)} / RMB Shoot ·{' '}
          {keyLabel(keyBindings.sprint)} Sprint · {keyLabel(keyBindings.skillBallRoll)} / 1–3 Skills · Esc Pause
        </div>
      </div>
    </div>
  );
};
