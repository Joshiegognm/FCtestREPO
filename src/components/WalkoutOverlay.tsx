import type { RetroClub } from '../types/game';

interface WalkoutOverlayProps {
  homeClub: RetroClub;
  awayClub: RetroClub;
  onSkip: () => void;
}

export function WalkoutOverlay({ homeClub, awayClub, onSkip }: WalkoutOverlayProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex flex-col justify-between bg-gradient-to-b from-slate-950/45 via-transparent to-slate-950/60 text-white">
      <div className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-10 sm:pt-8">
        <div className="rounded-sm border border-white/15 bg-slate-950/65 px-4 py-3 shadow-2xl backdrop-blur-md">
          <div className="text-[10px] font-semibold uppercase tracking-[0.34em] text-sky-300">Matchday presentation</div>
          <div className="mt-1 text-sm font-bold tracking-[0.16em] sm:text-base">THE TEAMS ARE WALKING OUT</div>
          <div className="mt-1 text-[10px] uppercase tracking-[0.18em] text-white/65">Player entrance · Tunnel to pitch</div>
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto rounded-sm border border-white/25 bg-slate-950/70 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.22em] text-white shadow-lg backdrop-blur-md transition hover:border-sky-300 hover:bg-slate-900"
        >
          Skip intro <span className="ml-2 text-sky-300">»</span>
        </button>
      </div>

      <div className="mx-auto mb-8 w-[min(900px,calc(100%-28px))] border border-white/15 bg-slate-950/75 px-5 py-4 shadow-2xl backdrop-blur-lg sm:px-8 sm:py-5">
        <div className="mb-4 flex items-center justify-center gap-3 text-[9px] font-bold uppercase tracking-[0.34em] text-white/55">
          <span className="h-px flex-1 bg-white/20" />
          <span>Kick-off presentation</span>
          <span className="h-px flex-1 bg-white/20" />
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-12 w-12 shrink-0 place-items-center border border-white/20 text-xs font-black" style={{ background: homeClub.primaryColor, color: homeClub.secondaryColor }}>
              {homeClub.shortCode}
            </div>
            <div className="min-w-0">
              <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-sky-300">Home</div>
              <div className="truncate text-sm font-black uppercase tracking-wide sm:text-lg">{homeClub.name}</div>
              <div className="text-[9px] uppercase tracking-[0.16em] text-white/45">{homeClub.eraSeason} · {homeClub.league}</div>
            </div>
          </div>
          <div className="text-xl font-black italic tracking-[0.14em] text-white/85 sm:text-3xl">VS</div>
          <div className="flex min-w-0 flex-row-reverse items-center gap-3 text-right">
            <div className="grid h-12 w-12 shrink-0 place-items-center border border-white/20 text-xs font-black" style={{ background: awayClub.primaryColor, color: awayClub.secondaryColor }}>
              {awayClub.shortCode}
            </div>
            <div className="min-w-0">
              <div className="text-[9px] font-bold uppercase tracking-[0.22em] text-amber-300">Away</div>
              <div className="truncate text-sm font-black uppercase tracking-wide sm:text-lg">{awayClub.name}</div>
              <div className="text-[9px] uppercase tracking-[0.16em] text-white/45">{awayClub.eraSeason} · {awayClub.league}</div>
            </div>
          </div>
        </div>
        <div className="mt-4 h-[2px] overflow-hidden bg-white/10">
          <div className="h-full w-1/3 bg-gradient-to-r from-sky-400 via-white to-amber-300" />
        </div>
      </div>
    </div>
  );
}
