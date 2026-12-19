import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, Trophy, Users } from 'lucide-react';
import { soundEngine } from '../engine/audioEngine';
import { KeyBindings, StadiumId } from '../types/game';

interface TitleScreenProps {
  onQuickKickOff: () => void;
  stadiumId: StadiumId;
  onChangeStadium: (stadium: StadiumId) => void;
  onOpenMatchSetup: () => void;
  onOpenTournaments: () => void;
  onOpenUltimateTeam: () => void;
  onOpenControls: () => void;
  futCoins: number;
  futTrainingPoints: number;
  futClubName: string;
  keyBindings: KeyBindings;
}

type HubNav = 'HOME' | 'PLAY' | 'CUSTOMISE';

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onQuickKickOff,
  stadiumId,
  onChangeStadium,
  onOpenMatchSetup,
  onOpenTournaments,
  onOpenUltimateTeam,
  onOpenControls,
  futCoins,
  futTrainingPoints,
  futClubName,
  keyBindings,
}) => {
  const [activeNav, setActiveNav] = useState<HubNav>('PLAY');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' && e.code !== 'Space') return;
      if (e.target instanceof HTMLElement &&
          e.target.closest('button, input, select, textarea, a, [contenteditable="true"]')) return;
      e.preventDefault();
      soundEngine.playMenuClick();
      onQuickKickOff();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onQuickKickOff]);

  const keyLabel = (code: string) =>
    code.replace('Key', '').replace('Digit', '').replace('ShiftLeft', 'Shift');

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none select-none overflow-hidden">
      {/* Lightweight CSS stadium-inspired floodlight backdrop; no WebGL scene runs behind menus. */}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-br from-[#060b19] via-[#0c1a3a] to-[#061816]" />

      {/* Animated Floodlight Volumetric Cones */}
      <div
        className="anim-spotlight absolute -top-24 left-[14%] w-56 h-[120%] pointer-events-none opacity-45"
        style={{
          background: 'linear-gradient(180deg, rgba(186,230,253,0.22) 0%, rgba(56,189,248,0) 75%)',
          clipPath: 'polygon(35% 0%, 65% 0%, 100% 100%, 0% 100%)',
        }}
      />
      <div
        className="anim-spotlight absolute -top-24 right-[16%] w-64 h-[120%] pointer-events-none opacity-45"
        style={{
          animationDelay: '1.6s',
          background: 'linear-gradient(180deg, rgba(253,224,71,0.18) 0%, rgba(250,204,21,0) 75%)',
          clipPath: 'polygon(35% 0%, 65% 0%, 100% 100%, 0% 100%)',
        }}
      />

      {/* TOP BAR: Brand Crest + FIFA 22 Nav Tabs + Live Club Status Chip */}
      <header className="relative z-10 px-6 md:px-10 pt-5 flex items-center justify-between gap-4 flex-wrap pointer-events-auto">
        <div className="flex items-center gap-6 flex-wrap">
          {/* Crest & Title */}
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 64 72" className="w-10 h-11 shrink-0" aria-hidden="true">
              <defs>
                <linearGradient id="hubCrestGold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde047" />
                  <stop offset="50%" stopColor="#d4af37" />
                  <stop offset="100%" stopColor="#a16207" />
                </linearGradient>
              </defs>
              <path
                d="M32 3 L58 13 V36 C58 53 45 64 32 69 C19 64 6 53 6 36 V13 Z"
                fill="#0f172a"
                stroke="url(#hubCrestGold)"
                strokeWidth="3.5"
              />
              <polygon points="32,20 40,28 37,40 27,40 24,28" fill="url(#hubCrestGold)" />
              <text x="32" y="57" textAnchor="middle" fontSize="9" fontWeight="900" fill="#f8fafc">
                08–17
              </text>
            </svg>
            <div>
              <h1 className="font-display text-3xl md:text-4xl font-black tracking-tight text-white uppercase leading-none">
                Golden Era FC
              </h1>
              <div className="text-[11px] font-semibold tracking-wider text-amber-300/90 uppercase">
                2008–2017 Retro Football &amp; Ultimate Team
              </div>
            </div>
          </div>

          {/* FIFA 22 Underline Nav Bar (HOME | PLAY | CUSTOMISE) */}
          <nav className="flex items-center gap-1 bg-[#0b1326]/90 border border-white/15 rounded-md p-1" aria-label="Main Hub Sections">
            {(['HOME', 'PLAY', 'CUSTOMISE'] as HubNav[]).map((nav) => {
              const active = activeNav === nav;
              return (
                <button
                  key={nav}
                  type="button"
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setActiveNav(nav);
                  }}
                  className={`px-4 py-1.5 rounded text-xs font-extrabold uppercase tracking-widest transition-all duration-150 cursor-pointer border-b-2 ${
                    active
                      ? 'bg-[#172554]/90 text-white border-rose-500'
                      : 'text-slate-300 hover:text-white border-transparent'
                  }`}
                >
                  {nav}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 rounded-md border border-white/15 bg-[#0b1326]/90 px-3 py-2 pointer-events-auto">
          <span className="hidden sm:inline text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">Stadium</span>
          <button type="button" data-testid="title-stadium-classic" aria-pressed={stadiumId === 'classic'}
            onClick={() => onChangeStadium('classic')}
            className={`rounded px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wide transition-colors ${stadiumId === 'classic' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
            FC Stadium
          </button>
          <button type="button" data-testid="title-stadium-allianz" aria-pressed={stadiumId === 'allianz_arena'}
            onClick={() => onChangeStadium('allianz_arena')}
            className={`rounded px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wide transition-colors ${stadiumId === 'allianz_arena' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
            Allianz Arena
          </button>
        </div>

        {/* Right Club Currency & Enter Shortcut Pill */}
        <div className="flex items-center gap-2 bg-[#0b1326]/90 border border-white/15 rounded-md overflow-hidden shadow-lg">
          <div className="px-3 py-1.5 text-xs font-mono-tabular flex items-center gap-3">
            <span className="font-bold text-white uppercase">{futClubName}</span>
            <span className="text-amber-300 font-extrabold">{futCoins.toLocaleString()} Coins</span>
            <span className="text-emerald-300 font-extrabold">{futTrainingPoints} TP</span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playMenuClick();
              onQuickKickOff();
            }}
            className="bg-[#bef264] hover:bg-[#d9f99d] text-slate-950 font-display text-sm font-black uppercase px-3 py-2 cursor-pointer"
          >
            PLAY NOW
          </button>
        </div>
      </header>

      {/* CENTER FIFA 22 ASYMMETRIC BENTO GRID */}
      <main className="relative z-10 px-6 md:px-10 my-auto max-w-6xl w-full mx-auto pointer-events-auto">
        {activeNav === 'PLAY' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            {/* Tile 1: Left Featured Era Card (3 cols) */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenMatchSetup();
              }}
              style={{ animationDelay: '40ms' }}
              className="anim-tile md:col-span-3 h-48 md:h-56 rounded-lg bg-[#0d172f]/92 hover:bg-[#132142] border border-white/15 hover:border-sky-400/70 p-4 flex flex-col justify-between text-left relative overflow-hidden group transition-all duration-150 hover:-translate-y-1 cursor-pointer shadow-xl"
            >
              <div className="text-xs font-extrabold uppercase tracking-widest text-slate-200">
                2008–17 SEASON
              </div>
              <svg viewBox="0 0 120 120" className="w-24 h-24 mx-auto transition-transform duration-300 group-hover:scale-110" aria-hidden="true">
                <defs>
                  <linearGradient id="eraHexGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#1d4ed8" />
                  </linearGradient>
                </defs>
                <polygon points="60,8 106,34 106,86 60,112 14,86 14,34" fill="url(#eraHexGrad)" opacity="0.24" stroke="#60a5fa" strokeWidth="2.5" />
                <polygon points="60,22 92,40 92,80 60,98 28,80 28,40" fill="none" stroke="#facc15" strokeWidth="2" />
                <text x="60" y="67" textAnchor="middle" fontSize="22" fontWeight="900" fill="#ffffff">
                  08–17
                </text>
              </svg>
              <div>
                <div className="font-display text-xl font-black text-white uppercase leading-none">
                  Retro Era Setup
                </div>
                <div className="text-[11px] text-sky-300 mt-0.5">
                  Top 5 Leagues · 100+ Overdrive Bots
                </div>
              </div>
            </button>

            {/* Tile 2: Center Champions League / Cup Square (3 cols) */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenTournaments();
              }}
              style={{ animationDelay: '90ms' }}
              className="anim-tile md:col-span-3 h-48 md:h-56 rounded-lg bg-[#091229]/94 hover:bg-[#0f1c3d] border border-white/15 hover:border-amber-300/70 p-4 flex flex-col justify-between text-center relative overflow-hidden group transition-all duration-150 hover:-translate-y-1 cursor-pointer shadow-xl"
            >
              <div className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300 text-left">
                EUROPEAN CUP
              </div>
              <svg viewBox="0 0 100 100" className="w-24 h-24 mx-auto transition-transform duration-300 group-hover:rotate-12" aria-hidden="true">
                <circle cx="50" cy="50" r="36" fill="none" stroke="#e2e8f0" strokeWidth="2" strokeDasharray="7 5" />
                <polygon points="50,18 57,38 78,38 61,51 67,72 50,59 33,72 39,51 22,38 43,38" fill="#f8fafc" />
              </svg>
              <div>
                <div className="font-display text-2xl font-black text-white uppercase tracking-wide leading-none">
                  CHAMPIONS
                </div>
                <div className="text-xs font-extrabold tracking-widest text-slate-300 uppercase">
                  KNOCKOUT TOURNAMENT
                </div>
              </div>
            </button>

            {/* Tile 3: Wide Right ULTIMATE TEAM with 3 Animated Fanned Pack SVGs (6 cols) */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenUltimateTeam();
              }}
              style={{ animationDelay: '140ms' }}
              className="anim-tile md:col-span-6 h-48 md:h-56 rounded-lg bg-gradient-to-br from-[#0e172e]/95 via-[#111c3a]/95 to-[#0b1326]/95 hover:border-amber-300 border border-white/15 p-5 flex items-center justify-between text-left relative overflow-hidden group transition-all duration-150 hover:-translate-y-1 cursor-pointer shadow-2xl"
            >
              {/* Diagonal crimson/amber accents matching FIFA 22 FUT Hero tile */}
              <div
                className="absolute right-0 bottom-0 w-72 h-40 opacity-30 pointer-events-none"
                style={{
                  background: 'repeating-linear-gradient(-35deg, #f97316, #f97316 14px, transparent 14px, transparent 28px)',
                }}
              />

              <div className="relative z-10 flex flex-col justify-between h-full">
                <div>
                  <div className="font-display text-3xl md:text-4xl font-black text-white uppercase tracking-wide leading-none">
                    ULTIMATE TEAM™
                  </div>
                  <div className="mt-2 inline-block px-2.5 py-1 rounded bg-white/10 border border-white/15 text-[11px] font-bold text-slate-100 whitespace-nowrap">
                    Chemistry · PlayStyles++ · Walkouts
                  </div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs font-mono-tabular font-bold text-amber-300">
                    {futCoins.toLocaleString()} FUT Coins · {futTrainingPoints} Training Points
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider">
                    Enter FUT Hub &amp; TP Pack Store →
                  </div>
                </div>
              </div>

              {/* 3 Fanned Animated Pack Graphics (Silver, Gold Center Hero, Event Bronze/Orange) */}
              <div className="relative z-10 flex items-end justify-center w-48 h-40 shrink-0 mr-2">
                {/* Left Silver Pack */}
                <div className="anim-pack-float w-20 h-28 rounded-md bg-gradient-to-b from-slate-200 via-slate-400 to-slate-600 border-2 border-white shadow-xl -rotate-6 -mr-6 p-1.5 flex flex-col justify-between text-slate-900">
                  <span className="text-[8px] font-black uppercase">SILVER</span>
                  <span className="font-display text-lg font-black text-center leading-none">FUT<br />ERA</span>
                  <span className="text-[7px] font-bold text-center">RARE PLAYERS</span>
                </div>
                {/* Center Hero Gold Pack */}
                <div
                  className="anim-pack-float w-24 h-34 rounded-md bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-700 border-2 border-yellow-100 shadow-2xl z-10 p-2 flex flex-col justify-between text-slate-950 group-hover:scale-105 transition-transform"
                  style={{ animationDelay: '0.4s' }}
                >
                  <span className="text-[8px] font-black uppercase tracking-wider">WALKOUT</span>
                  <span className="font-display text-2xl font-black text-center leading-none">FUT<br />22</span>
                  <span className="text-[8px] font-black text-center bg-slate-950/15 rounded py-0.5">86+ GUARANTEED</span>
                </div>
                {/* Right Event / TP Pack */}
                <div
                  className="anim-pack-float w-20 h-28 rounded-md bg-gradient-to-b from-cyan-400 via-blue-700 to-slate-950 border-2 border-cyan-200 shadow-xl rotate-6 -ml-6 p-1.5 flex flex-col justify-between text-white"
                  style={{ animationDelay: '0.8s' }}
                >
                  <span className="text-[8px] font-black uppercase text-amber-300">TOTS/TP</span>
                  <span className="font-display text-lg font-black text-center leading-none">PRO<br />++</span>
                  <span className="text-[7px] font-bold text-center text-cyan-200">90-104 OVR</span>
                </div>
              </div>
            </button>

            {/* ROW 2: Bottom Left Wide KICK OFF Tile (6 cols) */}
            <button
              type="button"
              data-start="true"
              onClick={() => {
                soundEngine.playMenuClick();
                onQuickKickOff();
              }}
              style={{ animationDelay: '180ms' }}
              className="anim-tile md:col-span-6 h-32 rounded-lg bg-[#0d172f]/94 hover:bg-[#142244] border-2 border-amber-400/75 hover:border-amber-300 px-5 py-3.5 flex flex-col justify-between text-left transition-all duration-150 hover:-translate-y-1 cursor-pointer shadow-xl"
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-display text-2xl font-black text-white uppercase tracking-wide">
                  KICK OFF MATCH
                </span>
                <span className="px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[11px] font-black uppercase">
                  PRESS ENTER
                </span>
              </div>

              <div className="flex items-center justify-center gap-5 w-full">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded bg-[#a50044] border border-amber-300 flex items-center justify-center font-display text-xs font-black text-white">
                    FCB
                  </span>
                  <span className="font-display text-lg font-bold text-white uppercase">
                    FC BARCELONA &apos;11
                  </span>
                </div>
                <span className="w-7 h-7 rounded-full border border-white/30 flex items-center justify-center font-display text-xs font-black text-amber-300">
                  VS
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-display text-lg font-bold text-white uppercase">
                    REAL MADRID &apos;12
                  </span>
                  <span className="w-8 h-8 rounded bg-slate-100 border border-amber-400 flex items-center justify-center font-display text-xs font-black text-slate-900">
                    RMA
                  </span>
                </div>
              </div>
            </button>

            {/* ROW 2: Bottom Center RETRO CLUBS (4 cols) */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenMatchSetup();
              }}
              style={{ animationDelay: '220ms' }}
              className="anim-tile md:col-span-4 h-32 rounded-lg bg-[#0d172f]/92 hover:bg-[#142244] border border-white/15 hover:border-white/40 px-5 py-3.5 flex items-center justify-between text-left transition-all duration-150 hover:-translate-y-1 cursor-pointer shadow-xl"
            >
              <div>
                <div className="font-display text-2xl font-black text-white uppercase">
                  RETRO CLUBS
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  Premier League, La Liga, Bundesliga, Serie A &amp; Overdrive 104 Bots
                </div>
              </div>
              <Users className="w-10 h-10 text-slate-400 shrink-0 ml-3" />
            </button>

            {/* ROW 2: Bottom Right FIFA 22 VOLT-LIME CONTROLS & SKILLS TILE (2 cols) */}
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenControls();
              }}
              style={{ animationDelay: '260ms' }}
              className="anim-tile md:col-span-2 h-32 rounded-lg bg-[#bef264] hover:bg-[#d9f99d] border-2 border-[#ecfccb] px-4 py-3.5 flex flex-col justify-between text-left text-slate-950 transition-all duration-150 hover:-translate-y-1 cursor-pointer shadow-xl"
            >
              <div className="font-display text-xl font-black uppercase leading-none">
                CONTROLS &amp; SKILLS
              </div>
              <div className="flex items-end justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider">
                  KEYBINDS
                </span>
                <SlidersHorizontal className="w-7 h-7 text-slate-900" />
              </div>
            </button>
          </div>
        )}

        {activeNav === 'HOME' && (
          <div className="anim-tab grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              data-start="true"
              onClick={() => {
                soundEngine.playMenuClick();
                onQuickKickOff();
              }}
              className="h-56 rounded-lg bg-gradient-to-br from-amber-400 to-amber-500 text-slate-950 p-6 flex flex-col justify-between text-left transition-transform duration-150 hover:-translate-y-1 cursor-pointer shadow-2xl"
            >
              <div className="text-xs font-black uppercase tracking-widest">INSTANT EXHIBITION</div>
              <div className="font-display text-4xl font-black uppercase">QUICK KICK OFF</div>
              <div className="text-xs font-bold">FC Barcelona 2010/11 vs Real Madrid 2011/12 · Enter</div>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenUltimateTeam();
              }}
              className="h-56 rounded-lg bg-[#0e172e]/95 border border-emerald-400/50 hover:border-emerald-300 text-white p-6 flex flex-col justify-between text-left transition-transform duration-150 hover:-translate-y-1 cursor-pointer shadow-xl"
            >
              <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">{futClubName}</div>
              <div className="font-display text-4xl font-black uppercase">ULTIMATE TEAM HUB</div>
              <div className="text-xs font-mono-tabular text-amber-300">
                {futCoins.toLocaleString()} Coins · {futTrainingPoints} Training Points
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenTournaments();
              }}
              className="h-56 rounded-lg bg-[#0e172e]/95 border border-sky-400/40 hover:border-sky-300 text-white p-6 flex flex-col justify-between text-left transition-transform duration-150 hover:-translate-y-1 cursor-pointer shadow-xl"
            >
              <Trophy className="w-8 h-8 text-amber-400" />
              <div className="font-display text-4xl font-black uppercase">KNOCKOUT CUPS</div>
              <div className="text-xs text-slate-300">2008–2017 European Champions Bracket</div>
            </button>
          </div>
        )}

        {activeNav === 'CUSTOMISE' && (
          <div className="anim-tab grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenControls();
              }}
              className="h-44 rounded-lg bg-[#bef264] hover:bg-[#d9f99d] text-slate-950 p-6 flex flex-col justify-between text-left transition-transform duration-150 hover:-translate-y-1 cursor-pointer shadow-2xl"
            >
              <div className="text-xs font-black uppercase tracking-widest">FIFA 20 LAYOUT</div>
              <div className="font-display text-3xl font-black uppercase">KEYBOARD &amp; MOUSE BINDINGS</div>
              <div className="text-xs font-bold">Customize Pass, Shoot, Finesse, PowerShot, Sprint &amp; Skills</div>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onOpenMatchSetup();
              }}
              className="h-44 rounded-lg bg-[#0d172f]/95 border border-white/20 hover:border-amber-300 text-white p-6 flex flex-col justify-between text-left transition-transform duration-150 hover:-translate-y-1 cursor-pointer shadow-xl"
            >
              <div className="text-xs font-bold uppercase tracking-widest text-amber-300">MATCH RULES</div>
              <div className="font-display text-3xl font-black uppercase">BOT 100+ OVERDRIVE &amp; DIFFICULTY</div>
              <div className="text-xs text-slate-300">Select Match Length, World Class AI, &amp; Overdrive 104 Boss Clubs</div>
            </button>
          </div>
        )}
      </main>

      {/* Bottom Clean Inline Hint Line */}
      <footer className="relative z-10 px-6 md:px-10 pb-4 flex items-center justify-between text-xs text-slate-300/90">
        <div className="tracking-wide truncate">
          Mouse Move &amp; Aim · {keyLabel(keyBindings.pass)} / L-Click Pass · {keyLabel(keyBindings.shoot)} / R-Click Shoot ·{' '}
          {keyLabel(keyBindings.finesseMod)} Finesse · {keyLabel(keyBindings.powerShotMod)} Power ·{' '}
          {keyLabel(keyBindings.sprint)} Sprint · 1–4 Skills · Enter Quick Match
        </div>
      </footer>
    </div>
  );
};
