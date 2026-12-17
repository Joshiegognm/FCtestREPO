import React from 'react';
import { Camera, Pause, Volume2, VolumeX } from 'lucide-react';
import { PLAYSTYLE_CATALOG } from '../engine/gameLogic';
import type { HudSnapshot } from '../engine/stadiumScene';
import { CameraPreset, KeyBindings, RetroClub } from '../types/game';

interface MatchHUDProps {
  hud: HudSnapshot;
  homeClub: RetroClub;
  awayClub: RetroClub;
  cameraPreset: CameraPreset;
  muted: boolean;
  keyBindings: KeyBindings;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

const keyText = (code: string) =>
  code
    .replace('Key', '')
    .replace('Digit', '')
    .replace('ShiftLeft', 'L-Shift')
    .replace('Space', 'Space');

export const MatchHUD: React.FC<MatchHUDProps> = ({
  hud,
  homeClub,
  awayClub,
  cameraPreset,
  muted,
  keyBindings,
  onCycleCamera,
  onToggleMute,
  onPause,
}) => {
  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none flex flex-col justify-between p-4 md:p-5">
      {/* TOP ROW: Broadcast Scorebug (Left) & Utility Controls (Right) */}
      <div className="flex items-start justify-between">
        {/* Classic FIFA Broadcast Scorebug */}
        <div className="flex items-center bg-[#090d16]/90 border border-white/15 rounded-md overflow-hidden shadow-lg">
          {/* Half & Clock */}
          <div className="bg-amber-400 text-slate-950 px-2.5 py-1.5 font-mono-tabular text-xs font-extrabold flex items-center gap-1.5">
            <span>{hud.half === 1 ? '1H' : '2H'}</span>
            <span>{String(hud.clockMinutes).padStart(2, '0')}&apos;</span>
          </div>

          {/* Home Club */}
          <div className="flex items-center gap-2 px-3 py-1.5">
            <span
              className="w-1.5 h-4 rounded-xs shrink-0"
              style={{ backgroundColor: homeClub.primaryColor }}
            />
            <span className="font-display text-base font-extrabold tracking-wide text-white">
              {homeClub.shortCode}
            </span>
          </div>

          {/* Score */}
          <div className="bg-slate-800/95 px-3 py-1.5 font-mono-tabular text-base font-bold text-white border-x border-white/10">
            {hud.homeGoals} - {hud.awayGoals}
          </div>

          {/* Away Club */}
          <div className="flex items-center gap-2 px-3 py-1.5">
            <span className="font-display text-base font-extrabold tracking-wide text-white">
              {awayClub.shortCode}
            </span>
            <span
              className="w-1.5 h-4 rounded-xs shrink-0"
              style={{ backgroundColor: awayClub.primaryColor }}
            />
          </div>
        </div>

        {/* Top-Right Compact Utility Buttons */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            aria-label={`Camera angle: ${cameraPreset}`}
            title={`Camera: ${cameraPreset.toUpperCase()}`}
            className="h-9 px-2.5 rounded-md bg-[#090d16]/88 hover:bg-slate-800 border border-white/15 text-slate-200 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
          >
            <Camera className="w-4 h-4 text-amber-400" />
            <span className="uppercase">{cameraPreset}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-9 h-9 rounded-md bg-[#090d16]/88 hover:bg-slate-800 border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause match"
            className="w-9 h-9 rounded-md bg-[#090d16]/88 hover:bg-slate-800 border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Transient Goal / Kickoff / Skill / PlayStyle Broadcast Banner */}
      {(hud.bannerText || hud.activeSkillLabel || hud.activePlayStyleFlash) && (
        <div className="self-center flex flex-col items-center gap-1.5 my-auto">
          {hud.bannerText && (
            <div className="anim-banner-pop bg-[#090d16]/92 border-2 border-amber-400 px-8 py-3 rounded-md text-center shadow-2xl">
              <div className="font-display text-4xl font-extrabold tracking-wider text-amber-400 uppercase">
                {hud.bannerText}
              </div>
              {hud.bannerSubtext && (
                <div className="text-sm font-semibold text-white mt-0.5">
                  {hud.bannerSubtext}
                </div>
              )}
            </div>
          )}
          {hud.activePlayStyleFlash && !hud.bannerText && (
            <div
              className={`anim-banner-pop px-4 py-1 rounded border text-xs font-extrabold uppercase tracking-wider shadow-lg ${
                hud.activePlayStyleFlash.tier === 'gold_plus'
                  ? 'bg-gradient-to-r from-amber-300 via-fuchsia-400 to-amber-300 text-slate-950 border-white'
                  : hud.activePlayStyleFlash.tier === 'gold'
                    ? 'bg-amber-400 text-slate-950 border-amber-200'
                    : 'bg-slate-200 text-slate-950 border-white'
              }`}
            >
              {hud.activePlayStyleFlash.label}
              {hud.activePlayStyleFlash.tier === 'gold_plus'
                ? '++'
                : hud.activePlayStyleFlash.tier === 'gold'
                  ? '+'
                  : ''}{' '}
              ACTIVATED
            </div>
          )}
          {hud.activeSkillLabel && !hud.bannerText && (
            <div className="anim-banner-pop bg-[#090d16]/85 border border-sky-400/60 px-3.5 py-1 rounded text-xs font-bold uppercase tracking-wider text-sky-300">
              {hud.activeSkillLabel}
            </div>
          )}
        </div>
      )}

      {/* BOTTOM ROW: Active Player Card + Power/Stamina (Left) & Tactical Radar (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left Active Player Readout & Skill Move Strip */}
        <div className="flex flex-col gap-1.5 max-w-md">
          <div className="bg-[#090d16]/90 border border-white/15 rounded-md px-3.5 py-2.5 min-w-[245px] max-w-xs">
            <div className="mb-1 text-[9px] font-extrabold tracking-[0.22em] text-amber-300/80 uppercase">
              Selected footballer
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-xs font-bold text-amber-400">
                  #{hud.activePlayerNumber}
                </span>
                <span className="font-display text-lg font-extrabold text-white uppercase tracking-wide">
                  {hud.activePlayerName}
                </span>
              </div>
              <span className="text-xs font-mono-tabular text-slate-300">
                {hud.activePlayerPos} · {hud.activePlayerOvr}
                {hud.activePlayerLevel > 0 ? ` · LV${hud.activePlayerLevel}` : ''}
              </span>
            </div>

            {/* Active Player PlayStyles (Silver, Gold+, & ++) */}
            {hud.activePlayStyles.length > 0 && (
              <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                {hud.activePlayStyles.map((ps) => {
                  const meta = PLAYSTYLE_CATALOG[ps.id];
                  const isPlusPlus = ps.tier === 'gold_plus';
                  const isGold = ps.tier === 'gold';
                  return (
                    <span
                      key={ps.id}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono-tabular font-extrabold uppercase border ${
                        isPlusPlus
                          ? 'bg-gradient-to-r from-amber-300 via-fuchsia-400 to-amber-300 text-slate-950 border-white'
                          : isGold
                            ? 'bg-amber-400 text-slate-950 border-amber-200'
                            : 'bg-slate-200 text-slate-900 border-white/70'
                      }`}
                    >
                      {meta.shortLabel}
                      {isPlusPlus ? '++' : isGold ? '+' : ''}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <div className="rounded border border-emerald-400/25 bg-emerald-950/35 px-2 py-1">
                <div className="text-[9px] font-extrabold tracking-widest text-emerald-300">ON BALL</div>
                <div className="text-xs font-bold text-white">
                  {hud.ballCarrierName
                    ? `#${hud.ballCarrierNumber ?? '—'} ${hud.ballCarrierName}`
                    : 'Loose ball'}
                </div>
              </div>
              <div className="rounded border border-sky-400/25 bg-sky-950/35 px-2 py-1">
                <div className="text-[9px] font-extrabold tracking-widest text-sky-300">NEXT SELECT</div>
                <div className="text-xs font-bold text-white">
                  {hud.nextPlayerName
                    ? `#${hud.nextPlayerNumber ?? '—'} ${hud.nextPlayerName}`
                    : '—'}
                </div>
              </div>
            </div>

            {/* Stamina Bar */}
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-[10px] font-semibold text-slate-400 w-7">STM</span>
              <div className="flex-1 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                <div
                  className="h-full transition-transform duration-75 origin-left"
                  style={{
                    transform: `scaleX(${Math.max(0, hud.activeStamina / 100)})`,
                    backgroundColor: hud.activeStamina > 30 ? '#22c55e' : '#ef4444',
                  }}
                />
              </div>
            </div>

            {/* Shot Power Bar */}
            <div className="mt-1 flex items-center gap-2">
              <span className="text-[10px] font-semibold text-slate-400 w-7">{hud.chargingPass ? 'PASS' : 'PWR'}</span>
              <div className="flex-1 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                <div
                  className="h-full origin-left"
                  style={{
                    transform: `scaleX(${hud.shotPower})`,
                    backgroundColor: hud.shotPower > 0.78 ? '#ef4444' : '#facc15',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Mouse & Keyboard Shortcuts + Switch/Shot Modifiers */}
          <div className="bg-[#090d16]/88 border border-white/10 rounded px-2.5 py-1 text-[11px] text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5 max-w-xl">
            {keyBindings.mouseMoveEnabled && (
              <>
                <span className="text-emerald-300 font-semibold">Mouse Move · L-Hold Pass · R-Hold Shoot · MMB Press</span>
                <span className="text-slate-500">|</span>
              </>
            )}
            <span>[{keyText(keyBindings.sprint)}] Sprint</span>
            <span>·</span>
            <span>[{keyText(keyBindings.lobCross)}] Lob</span>
            <span>·</span>
            <span>[{keyText(keyBindings.throughBall)}] Through</span>
            <span>·</span>
            <span>[{keyText(keyBindings.finesseMod)}] Finesse</span>
            <span>·</span>
            <span>[{keyText(keyBindings.pass)}] Hold Pass</span>
            <span>·</span>
            <span>[{keyText(keyBindings.powerShotMod)}] Power</span>
            <span>·</span>
            <span className="text-sky-300 font-semibold">[{keyText(keyBindings.switchPlayer)}] Switch</span>
            <span>·</span>
            <span>[{keyText(keyBindings.skillBallRoll)}-4] Skills</span>
            {hud.finesseActive && (
              <span className="text-amber-300 font-bold ml-1">FINESSE</span>
            )}
            {hud.powerShotActive && (
              <span className="text-orange-400 font-bold ml-1">POWER SHOT</span>
            )}
          </div>
        </div>

        {/* Bottom-Right Tactical Pitch Radar */}
        <div className="bg-[#090d16]/90 border border-white/15 rounded-md p-2">
          <svg
            viewBox="-62 -42 124 84"
            className="w-40 h-26 md:w-48 md:h-32"
            aria-label="Tactical pitch radar"
          >
            {/* Pitch surface */}
            <rect x="-60" y="-40" width="120" height="80" fill="#14532d" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
            <line x1="0" y1="-40" x2="0" y2="40" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
            <circle cx="0" cy="0" r="9" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
            <rect x="-60" y="-20" width="16" height="40" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
            <rect x="44" y="-20" width="16" height="40" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />

            {/* 22 Players */}
            {hud.radarDots.map((d, i) => (
              <circle
                key={i}
                cx={d.x * 60}
                cy={d.z * 40}
                r={d.isUser ? 2.8 : d.hasBall ? 2.5 : d.isNext ? 2.3 : 1.9}
                fill={
                  d.isUser ? '#facc15'
                    : d.hasBall ? '#f8fafc'
                      : d.isNext ? '#38bdf8'
                        : d.team === 'home' ? homeClub.primaryColor : awayClub.primaryColor
                }
                stroke={d.hasBall ? '#22c55e' : d.isUser ? '#090d16' : 'rgba(255,255,255,0.7)'}
                strokeWidth={d.hasBall || d.isUser || d.isNext ? 0.9 : 0.5}
              />
            ))}

            {/* Ball */}
            <circle
              cx={hud.ballNormX * 60}
              cy={hud.ballNormZ * 40}
              r={2.1}
              fill="#ffffff"
              stroke="#090d16"
              strokeWidth="0.7"
            />
          </svg>
        </div>
      </div>
    </div>
  );
};
