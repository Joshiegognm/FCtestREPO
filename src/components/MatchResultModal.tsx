import React from 'react';
import { Coins, Dumbbell, PackageOpen, Trophy } from 'lucide-react';
import { MatchConfig, MatchStats, PackType } from '../types/game';

interface MatchResultModalProps {
  config: MatchConfig;
  stats: MatchStats;
  coinsEarned: number;
  trainingPointsEarned: number;
  packEarned: PackType | null;
  onPlayAgain: () => void;
  onReturnHub: () => void;
}

export const MatchResultModal: React.FC<MatchResultModalProps> = ({
  config,
  stats,
  coinsEarned,
  trainingPointsEarned,
  packEarned,
  onPlayAgain,
  onReturnHub,
}) => {
  const totalPoss = stats.homePossessionTicks + stats.awayPossessionTicks;
  const homePoss = totalPoss > 0 ? Math.round((stats.homePossessionTicks / totalPoss) * 100) : 50;
  const awayPoss = 100 - homePoss;

  const outcomeLabel =
    stats.homeGoals > stats.awayGoals
      ? 'VICTORY'
      : stats.homeGoals < stats.awayGoals
        ? 'DEFEAT'
        : 'DRAW';

  return (
    <div className="fc23-dialog-backdrop fixed inset-0 z-30 flex items-center justify-center bg-[#090d16]/88 p-4">
      <div className="fc23-dialog anim-modal w-full max-w-xl bg-slate-900 border border-slate-700 rounded-xl p-6 space-y-5 shadow-2xl">
        <div className="text-center">
          <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
            Full Time · {config.mode === 'ultimate_team' ? 'Ultimate Team' : config.mode === 'tournament' ? 'Tournament Knockout' : 'Retro Kick Off'}
          </div>
          <h2 className="font-display text-4xl font-extrabold uppercase text-white mt-0.5">
            {outcomeLabel}
          </h2>
        </div>

        {/* Final Scoreline */}
        <div className="grid grid-cols-3 items-center text-center bg-slate-950/80 border border-slate-800 rounded-xl p-4">
          <div>
            <div className="font-display text-xl font-extrabold text-white">
              {config.homeClub.name}
            </div>
            <div className="text-xs text-slate-400">{config.homeClub.eraSeason}</div>
          </div>
          <div className="font-mono-tabular text-4xl font-extrabold text-amber-400">
            {stats.homeGoals} - {stats.awayGoals}
          </div>
          <div>
            <div className="font-display text-xl font-extrabold text-white">
              {config.awayClub.name}
            </div>
            <div className="text-xs text-slate-400">{config.awayClub.eraSeason}</div>
          </div>
        </div>

        {/* Match Stats Table */}
        <div className="space-y-2 text-xs font-mono-tabular bg-slate-950/40 border border-slate-800 rounded-lg p-4">
          <div className="flex justify-between text-slate-200">
            <span>{stats.homeShots}</span>
            <span className="font-sans text-slate-400 font-semibold">Total Shots</span>
            <span>{stats.awayShots}</span>
          </div>
          <div className="flex justify-between text-slate-200">
            <span>{stats.homeShotsOnTarget}</span>
            <span className="font-sans text-slate-400 font-semibold">On Target</span>
            <span>{stats.awayShotsOnTarget}</span>
          </div>
          <div className="flex justify-between text-slate-200">
            <span>{homePoss}%</span>
            <span className="font-sans text-slate-400 font-semibold">Possession</span>
            <span>{awayPoss}%</span>
          </div>
          <div className="flex justify-between text-slate-200">
            <span>{stats.homeTackles}</span>
            <span className="font-sans text-slate-400 font-semibold">Tackles</span>
            <span>{stats.awayTackles}</span>
          </div>
        </div>

        {/* Ultimate Team Rewards */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-950/50 border border-emerald-700/50 rounded-lg px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-300 font-mono-tabular">
            <Coins className="w-4 h-4 text-amber-400" />
            <span>+{coinsEarned.toLocaleString()} FUT Coins</span>
          </div>
          {trainingPointsEarned > 0 ? (
            <div className="flex items-center gap-1.5 text-sm font-bold text-sky-300 font-mono-tabular">
              <Dumbbell className="w-4 h-4 text-sky-400" />
              <span>+{trainingPointsEarned} Training Pts</span>
            </div>
          ) : (
            <div className="text-xs font-semibold text-slate-400">
              Win or Draw to earn Training Pts
            </div>
          )}
          {packEarned && (
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 uppercase">
              <PackageOpen className="w-4 h-4" />
              <span>+{packEarned} Pack</span>
            </div>
          )}
          {config.mode === 'tournament' && stats.homeGoals >= stats.awayGoals && (
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase">
              <Trophy className="w-4 h-4" />
              <span>Bracket Updated</span>
            </div>
          )}
        </div>

        {/* CTAs */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-extrabold uppercase tracking-wider cursor-pointer"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={onReturnHub}
            className="py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-display text-xl font-extrabold uppercase tracking-wider cursor-pointer"
          >
            {config.mode === 'ultimate_team'
              ? 'Ultimate Team'
              : config.mode === 'tournament'
                ? 'Tournament Bracket'
                : 'Main Menu'}
          </button>
        </div>
      </div>
    </div>
  );
};
