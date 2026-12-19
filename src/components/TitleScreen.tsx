import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  Coins,
  Dumbbell,
  Play,
  SlidersHorizontal,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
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
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('button, input, select, textarea, a, [contenteditable="true"]')
      ) return;
      e.preventDefault();
      soundEngine.playMenuClick();
      onQuickKickOff();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onQuickKickOff]);

  const keyLabel = (code: string) =>
    code.replace('Key', '').replace('Digit', '').replace('ShiftLeft', 'Shift');

  const open = (action: () => void) => {
    soundEngine.playMenuClick();
    action();
  };

  return (
    <div className="fifa23-menu fixed inset-0 z-20 flex flex-col overflow-hidden pointer-events-none select-none">
      <div className="fifa23-menu-glow absolute inset-0 pointer-events-none" />
      <div className="fifa23-pitch-horizon absolute inset-x-0 bottom-0 h-[38%] pointer-events-none" />
      <div className="fifa23-light-beam absolute -top-28 left-[10%] h-[76%] w-40 pointer-events-none" />
      <div className="fifa23-light-beam fifa23-light-beam-right absolute -top-28 right-[12%] h-[72%] w-48 pointer-events-none" />

      <header className="relative z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 md:px-9 pt-4 pb-3 pointer-events-auto">
        <div className="flex items-center gap-5 min-w-0">
          <div className="flex items-center gap-3 shrink-0">
            <div className="fifa23-crest w-11 h-12 flex items-center justify-center">
              <svg viewBox="0 0 64 72" className="w-10 h-11" aria-hidden="true">
                <path d="M32 3 58 13v23c0 17-13 28-26 33C19 64 6 53 6 36V13Z" fill="#101b24" stroke="#c9f542" strokeWidth="3" />
                <path d="m32 17 4.8 10 11 .9-8.2 7.4 2.4 10.7L32 40.4l-10 5.6 2.4-10.7-8.2-7.4 11-.9Z" fill="#c9f542" />
                <text x="32" y="59" textAnchor="middle" fontSize="9" fontWeight="900" fill="#f8fafc">08–17</text>
              </svg>
            </div>
            <div className="min-w-0">
              <div className="font-display text-2xl md:text-3xl leading-none font-black tracking-wide text-white uppercase whitespace-nowrap">
                Golden Era <span className="text-lime-300">FC</span>
              </div>
              <div className="text-[9px] md:text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mt-1">
                Football. Rewound.
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-1.5 md:gap-3" aria-label="Main sections">
            {(['HOME', 'PLAY', 'CUSTOMISE'] as HubNav[]).map((nav) => (
              <button
                key={nav}
                type="button"
                aria-pressed={activeNav === nav}
                onClick={() => {
                  soundEngine.playMenuClick();
                  setActiveNav(nav);
                }}
                className={activeNav === nav ? 'fifa23-nav-btn active' : 'fifa23-nav-btn'}
              >
                {nav}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 md:gap-3 ml-auto">
          <div className="hidden sm:flex items-center gap-3 fifa23-resource-strip">
            <div className="flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-lime-300" />
              <span className="font-mono-tabular text-xs font-extrabold text-white">{futCoins.toLocaleString()}</span>
            </div>
            <div className="w-px h-5 bg-white/15" />
            <div className="flex items-center gap-1.5">
              <Dumbbell className="w-4 h-4 text-cyan-300" />
              <span className="font-mono-tabular text-xs font-extrabold text-white">{futTrainingPoints} TP</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => open(onQuickKickOff)}
            className="fifa23-primary-btn hidden sm:flex items-center gap-2 px-4 py-2.5 text-xs"
            data-start="true"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Quick Play
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-5 md:px-9 py-3 md:py-5 flex flex-col justify-center overflow-y-auto pointer-events-auto">
        {activeNav === 'PLAY' && (
          <div className="anim-tab grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4">
            <section className="fifa23-feature-hero lg:col-span-8 min-h-[360px] md:min-h-[390px] rounded-2xl p-5 md:p-8 flex flex-col justify-between relative overflow-hidden">
              <div className="fifa23-hero-pitch-lines absolute inset-0 pointer-events-none" />
              <div className="relative z-10 flex items-start justify-between gap-4">
                <div>
                  <div className="fifa23-eyebrow flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-lime-300" />
                    Retro football · 2008–2017
                  </div>
                  <div className="font-display text-5xl sm:text-6xl md:text-7xl xl:text-8xl leading-[0.86] font-black tracking-tight text-white uppercase mt-5">
                    Make history.
                    <span className="block text-lime-300">Again.</span>
                  </div>
                  <p className="text-xs md:text-sm text-slate-300 max-w-lg leading-relaxed mt-4">
                    The squads. The rivalries. The nights you remember. Bring the greatest teams of the era back onto the pitch.
                  </p>
                </div>
                <div className="hidden sm:flex flex-col items-end gap-1 text-right shrink-0">
                  <span className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-400">Season archive</span>
                  <span className="font-display text-3xl font-black text-white">08 <span className="text-lime-300">/</span> 17</span>
                  <span className="text-[9px] uppercase tracking-widest text-slate-500">The golden years</span>
                </div>
              </div>

              <div className="relative z-10 mt-6">
                <div className="fifa23-fixture-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5 md:py-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="fifa23-team-mark bg-[#9d174d]">FCB</div>
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-[0.15em] text-slate-400">Home · 2010/11</div>
                      <div className="font-display text-lg md:text-xl font-black uppercase text-white leading-none">Barcelona</div>
                    </div>
                  </div>
                  <div className="fifa23-vs-mark">VS</div>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="text-right">
                      <div className="text-[9px] font-bold uppercase tracking-[0.15em] text-slate-400">Away · 2011/12</div>
                      <div className="font-display text-lg md:text-xl font-black uppercase text-white leading-none">Real Madrid</div>
                    </div>
                    <div className="fifa23-team-mark bg-slate-100 text-slate-950">RMA</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => open(onQuickKickOff)}
                    className="fifa23-primary-btn flex items-center justify-center gap-2 px-6 py-3.5 text-sm"
                    data-start="true"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Kick Off
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => open(onOpenMatchSetup)}
                    className="fifa23-glass-btn flex items-center gap-2 px-5 py-3.5 text-xs"
                  >
                    Choose Teams <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="text-[9px] text-slate-400 uppercase tracking-wider ml-1">Enter to start · Mouse &amp; keyboard</span>
                </div>
              </div>
            </section>

            <div className="lg:col-span-4 grid grid-rows-2 gap-3 md:gap-4">
              <button
                type="button"
                onClick={() => open(onOpenUltimateTeam)}
                className="fifa23-ut-feature min-h-[190px] rounded-2xl p-5 md:p-6 text-left relative overflow-hidden group"
              >
                <div className="absolute inset-0 pointer-events-none bg-gradient-to-br from-lime-300/10 via-transparent to-cyan-300/10" />
                <div className="relative z-10 flex flex-col justify-between h-full gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="fifa23-eyebrow text-lime-200">Build your legacy</span>
                    <ArrowUpRight className="w-5 h-5 text-lime-300 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                  </div>
                  <div>
                    <div className="font-display text-3xl md:text-4xl font-black uppercase leading-none text-white">Ultimate Team</div>
                    <div className="text-[10px] font-semibold text-slate-300 mt-2">{futClubName} · Chemistry · PlayStyles++</div>
                  </div>
                  <div className="flex items-end justify-between gap-3">
                    <div className="flex items-center gap-3 text-[10px] font-extrabold uppercase tracking-wide">
                      <span className="text-lime-300">{futCoins.toLocaleString()} Coins</span>
                      <span className="text-cyan-300">{futTrainingPoints} TP</span>
                    </div>
                    <div className="fifa23-pack-stack" aria-hidden="true">
                      <div className="fifa23-mini-pack pack-back">RARE<br />GOLD</div>
                      <div className="fifa23-mini-pack pack-front">ICON<br />SERIES</div>
                    </div>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => open(onOpenTournaments)}
                className="fifa23-cup-feature min-h-[145px] rounded-2xl p-5 text-left flex items-center justify-between gap-4 group"
              >
                <div>
                  <div className="fifa23-eyebrow text-cyan-200">Road to glory</div>
                  <div className="font-display text-3xl md:text-4xl font-black uppercase text-white leading-none mt-2">European<br />Nights</div>
                  <div className="text-[10px] text-slate-300 mt-2">Retro cups · Knockout tournaments</div>
                </div>
                <div className="fifa23-cup-icon"><Trophy className="w-8 h-8" /></div>
              </button>
            </div>

            <button
              type="button"
              onClick={() => open(onOpenMatchSetup)}
              className="fifa23-bottom-tile lg:col-span-4 min-h-[104px] p-4 flex items-center justify-between text-left group"
            >
              <div>
                <div className="fifa23-eyebrow">Club database</div>
                <div className="font-display text-2xl font-black uppercase text-white mt-1">Retro Clubs</div>
                <div className="text-[10px] text-slate-400 mt-1">Premier League · La Liga · Bundesliga · Serie A · Ligue 1</div>
              </div>
              <Users className="w-7 h-7 text-slate-300 group-hover:text-lime-300 transition-colors" />
            </button>

            <div className="fifa23-bottom-tile lg:col-span-4 min-h-[104px] p-4 flex flex-col justify-center gap-2">
              <div className="fifa23-eyebrow">Choose your arena</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="title-stadium-classic"
                  aria-pressed={stadiumId === 'classic'}
                  onClick={() => onChangeStadium('classic')}
                  className={stadiumId === 'classic' ? 'fifa23-stadium-btn active' : 'fifa23-stadium-btn'}
                >
                  FC Stadium
                </button>
                <button
                  type="button"
                  data-testid="title-stadium-allianz"
                  aria-pressed={stadiumId === 'allianz_arena'}
                  onClick={() => onChangeStadium('allianz_arena')}
                  className={stadiumId === 'allianz_arena' ? 'fifa23-stadium-btn active' : 'fifa23-stadium-btn'}
                >
                  Allianz Arena
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => open(onOpenControls)}
              className="fifa23-bottom-tile lg:col-span-4 min-h-[104px] p-4 flex items-center justify-between text-left group"
            >
              <div>
                <div className="fifa23-eyebrow">Make it yours</div>
                <div className="font-display text-2xl font-black uppercase text-white mt-1">Controls &amp; Skills</div>
                <div className="text-[10px] text-slate-400 mt-1">Custom keybinds · Mouse controls · Skill moves</div>
              </div>
              <SlidersHorizontal className="w-7 h-7 text-slate-300 group-hover:text-lime-300 transition-colors" />
            </button>
          </div>
        )}

        {activeNav === 'HOME' && (
          <div className="anim-tab grid grid-cols-1 md:grid-cols-3 gap-4">
            <button type="button" data-start="true" onClick={() => open(onQuickKickOff)} className="fifa23-home-card fifa23-home-card-primary">
              <span className="fifa23-eyebrow">Instant exhibition</span>
              <span className="font-display text-4xl font-black uppercase">Quick Kick Off</span>
              <span className="text-xs font-semibold">Barcelona 2010/11 vs Real Madrid 2011/12 · Enter</span>
            </button>
            <button type="button" onClick={() => open(onOpenUltimateTeam)} className="fifa23-home-card">
              <span className="fifa23-eyebrow text-lime-300">{futClubName}</span>
              <span className="font-display text-4xl font-black uppercase">Ultimate Team</span>
              <span className="text-xs text-slate-300">{futCoins.toLocaleString()} Coins · {futTrainingPoints} TP</span>
            </button>
            <button type="button" onClick={() => open(onOpenTournaments)} className="fifa23-home-card">
              <Trophy className="w-8 h-8 text-cyan-300" />
              <span className="font-display text-4xl font-black uppercase">European Cups</span>
              <span className="text-xs text-slate-300">Build a run through classic knockout brackets.</span>
            </button>
          </div>
        )}

        {activeNav === 'CUSTOMISE' && (
          <div className="anim-tab max-w-5xl mx-auto w-full grid grid-cols-1 md:grid-cols-2 gap-4">
            <button type="button" onClick={() => open(onOpenControls)} className="fifa23-home-card fifa23-home-card-primary min-h-[245px]">
              <span className="fifa23-eyebrow">Player settings</span>
              <span className="font-display text-4xl md:text-5xl font-black uppercase">Keyboard &amp; Mouse</span>
              <span className="text-xs font-semibold">Customise pass, shoot, finesse, power shot, sprint and skill moves.</span>
              <span className="flex items-center gap-2 text-xs font-black uppercase mt-3">Edit Controls <ArrowUpRight className="w-4 h-4" /></span>
            </button>
            <button type="button" onClick={() => open(onOpenMatchSetup)} className="fifa23-home-card min-h-[245px]">
              <span className="fifa23-eyebrow text-cyan-300">Match settings</span>
              <span className="font-display text-4xl md:text-5xl font-black uppercase">Rules &amp; Difficulty</span>
              <span className="text-xs text-slate-300">Choose the era, clubs, weather, stadium and match challenge.</span>
              <span className="flex items-center gap-2 text-xs font-black uppercase mt-3 text-lime-300">Open Match Setup <ArrowUpRight className="w-4 h-4" /></span>
            </button>
          </div>
        )}
      </main>

      <footer className="relative z-10 px-5 md:px-9 pb-3 pt-1 flex flex-wrap items-center justify-between gap-2 text-[9px] md:text-[10px] text-slate-400 pointer-events-none">
        <div className="uppercase tracking-[0.12em] truncate">
          <Zap className="w-3 h-3 inline mr-1 text-lime-300" />
          {keyLabel(keyBindings.pass)} Pass · {keyLabel(keyBindings.shoot)} Shoot · {keyLabel(keyBindings.finesseMod)} Finesse · {keyLabel(keyBindings.powerShotMod)} Power · {keyLabel(keyBindings.sprint)} Sprint · 1–4 Skills
        </div>
        <div className="hidden md:block uppercase tracking-[0.2em] text-slate-500">
          Golden Era FC <span className="text-lime-300">•</span> The next chapter is yours
        </div>
      </footer>
    </div>
  );
};
