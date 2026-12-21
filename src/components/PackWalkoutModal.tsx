import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward } from 'lucide-react';
import { soundEngine } from '../engine/audioEngine';
import { calculateQuickSellValue, getPackRevealTier } from '../engine/gameLogic';
import { PackEventId, PlayerCard } from '../types/game';
import { PlayerCardGraphic } from './PlayerCardGraphic';
import {
  PlayCanvasThemeWalkoutScene,
  WALKOUT_THEMES,
  WALKOUT_THEME_ORDER,
  phaseCaption,
  resolveWalkoutThemeId,
} from '../playcanvas/ThemeWalkoutScene.js';

interface PackWalkoutModalProps {
  packName: string;
  cards: PlayerCard[];
  onQuickSellCard: (card: PlayerCard, idx: number) => void;
  onClose: () => void;
  eventTheme?: PackEventId | null;
}

// The 5-phase walkout runs for 6.8 s, then the card stays interactive for a
// few seconds before the summary list opens by itself.
const SUMMARY_DELAY_MS = 13000;

function getWalkoutLabel(tier: 'standard' | 'board' | 'walkout', card: PlayerCard, eventTheme?: PackEventId | null) {
  const theme = eventTheme || card.eventId;
  if (theme === 'iconics') return 'ICONICS · LEGENDS OF THE GAME';
  if (theme === 'tropical_splash') return 'TROPICAL SPLASH · JOGA BONITO';
  if (theme === 'ballon_dor') return 'BALLON D’OR MASTERCLASS · LEGENDS OF THE RUN';
  if (card.rarity === 'tots') return 'TEAM OF THE SEASON WALKOUT';
  if (card.rarity === 'record_breaker') return 'RECORD BREAKER WALKOUT';
  if (card.rarity === 'fut_birthday') return 'FUT BIRTHDAY WALKOUT';
  if (card.rarity === 'ucl_hero') return 'UCL HERO WALKOUT';
  if (card.rarity === 'icon') return 'ICON WALKOUT';
  if (tier === 'walkout') return card.ovr >= 100 ? 'OVERDRIVE WALKOUT' : 'ELITE WALKOUT';
  if (tier === 'board') return 'BOARD DROP';
  return 'PACK REVEAL';
}

export const PackWalkoutModal: React.FC<PackWalkoutModalProps> = ({
  packName,
  cards,
  onQuickSellCard,
  onClose,
  eventTheme = null,
}) => {
  const topCard = cards[0];
  const tier = useMemo(() => getPackRevealTier(topCard), [topCard]);
  const walkoutLabel = useMemo(() => getWalkoutLabel(tier, topCard, eventTheme), [tier, topCard, eventTheme]);
  const initialThemeId = useMemo(
    () => resolveWalkoutThemeId(eventTheme || topCard?.eventId, topCard?.rarity),
    [eventTheme, topCard],
  );
  const sceneMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<PlayCanvasThemeWalkoutScene | null>(null);
  const summaryTimerRef = useRef<number | null>(null);
  const [themeId, setThemeId] = useState(initialThemeId);
  const [phase, setPhase] = useState(1);
  const [finished, setFinished] = useState(false);

  const armSummaryTimer = () => {
    if (summaryTimerRef.current) window.clearTimeout(summaryTimerRef.current);
    summaryTimerRef.current = window.setTimeout(() => {
      soundEngine.playMenuClick();
      setFinished(true);
    }, SUMMARY_DELAY_MS);
  };

  // PlayCanvas owns the complete 5-phase cinematic and the interactive card.
  useEffect(() => {
    const container = sceneMountRef.current;
    if (!container || !topCard) return;
    const scene = new PlayCanvasThemeWalkoutScene(container, topCard, tier, {
      theme: initialThemeId,
      onPhaseChange: (next: number) => setPhase(next),
    });
    sceneRef.current = scene;
    return () => {
      if (sceneRef.current === scene) sceneRef.current = null;
      scene.dispose();
    };
    // The scene is built once for each opened pack; theme swaps go through triggerWalkout().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topCard, tier]);

  useEffect(() => {
    armSummaryTimer();
    return () => {
      if (summaryTimerRef.current) window.clearTimeout(summaryTimerRef.current);
      summaryTimerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Space' || event.code === 'Enter' || event.code === 'Escape') {
        if (!finished) {
          event.preventDefault();
          soundEngine.playMenuClick();
          setFinished(true);
          if (summaryTimerRef.current) window.clearTimeout(summaryTimerRef.current);
        } else if (event.code === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finished, onClose]);

  // HUD theme button: morph the tunnel and replay the walkout with that event theme.
  const handleThemeSelect = (nextThemeId: string) => {
    if (!topCard) return;
    soundEngine.playMenuClick();
    setThemeId(nextThemeId);
    setPhase(1);
    setFinished(false);
    sceneRef.current?.triggerWalkout(nextThemeId, topCard);
    armSummaryTimer();
  };

  if (!topCard) return null;

  const themeLabel = WALKOUT_THEMES[themeId]?.label ?? 'Standard';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020610]/95 p-3 md:p-6 overflow-hidden select-none"
      role="dialog"
      aria-label={packName + ' Pack Opening'}
    >
      <div className={`relative w-full max-w-7xl h-[min(84vh,820px)] min-h-[420px] overflow-hidden rounded-3xl border border-amber-300/50 bg-[#050914] shadow-[0_0_90px_rgba(20,120,220,0.18)] ${finished ? 'hidden' : ''}`}>
        <div ref={sceneMountRef} className="absolute inset-0" />
        <div className="pointer-events-none absolute left-1/2 top-5 z-10 w-[min(72%,760px)] -translate-x-1/2 rounded-lg border border-white/15 bg-[#050914]/70 px-4 py-2 text-center backdrop-blur-sm">
          <div className="text-[10px] font-bold uppercase tracking-[0.28em] text-amber-300">
            {packName} · {themeLabel} · {walkoutLabel}
          </div>
          <div className="mt-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-300/80">
            Pack drop · Tunnel · Blast door · 3D card materialisation
          </div>
        </div>
        <div className="absolute bottom-5 left-1/2 z-10 -translate-x-1/2 text-center text-xs font-semibold uppercase tracking-[0.18em] text-white/75 pointer-events-none">
          {phaseCaption(phase)}
        </div>

        {/* Floating HUD theme bar: hot-swaps all 7 walkout themes live. */}
        <div className="absolute bottom-14 left-1/2 z-20 flex max-w-[94%] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#050914]/75 px-2.5 py-2 backdrop-blur-sm">
          {WALKOUT_THEME_ORDER.map((id) => {
            const theme = WALKOUT_THEMES[id];
            const active = id === themeId;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleThemeSelect(id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider transition-colors ${
                  active
                    ? 'border-amber-300 bg-white/15 text-white'
                    : 'border-white/15 bg-slate-950/60 text-slate-300 hover:border-white/40 hover:text-white'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-full border border-white/40"
                  style={{ background: theme.primary, boxShadow: `0 0 8px ${theme.primary}` }}
                />
                {theme.chip}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playMenuClick();
            setFinished(true);
            if (summaryTimerRef.current) window.clearTimeout(summaryTimerRef.current);
          }}
          className="absolute right-5 top-5 z-20 inline-flex items-center gap-2 rounded-lg border border-white/25 bg-slate-950/85 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-slate-800"
        >
          Skip Animation
          <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
            SPACE
          </span>
          <FastForward className="h-3.5 w-3.5" />
        </button>
      </div>

      {finished && (
        <div className="anim-modal w-full max-w-5xl max-h-[92vh] space-y-6 overflow-y-auto rounded-2xl border-2 border-amber-400 bg-[#0a1224] p-6 shadow-2xl">
          <div className="text-center">
            <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
              {packName} · {walkoutLabel}
            </div>
            <h3 className="mt-1 font-display text-4xl font-extrabold uppercase text-white">
              {topCard.ovr >= 86
                ? 'WALKOUT: ' + topCard.name + ' (' + topCard.ovr + ')'
                : topCard.ovr >= 83
                  ? 'BOARD DROP: ' + topCard.name + ' (' + topCard.ovr + ')'
                  : topCard.name + ' (' + topCard.ovr + ')'}
            </h3>
            <p className="mt-2 text-xs uppercase tracking-[0.18em] text-slate-400">
              {topCard.nationality} · {topCard.position} · {topCard.league} · {topCard.clubName}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {cards.map((card, idx) => (
              <div
                key={card.id + '_' + idx}
                className="anim-flip"
                style={{ animationDelay: idx * 35 + 'ms' }}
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
                      className="w-full cursor-pointer rounded bg-slate-950/80 py-1 text-[11px] font-bold text-white hover:bg-rose-900"
                    >
                      Quick Sell (+{calculateQuickSellValue(card).toLocaleString()})
                    </button>
                  }
                />
              </div>
            ))}
          </div>

          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                setFinished(false);
                setPhase(1);
                sceneRef.current?.triggerWalkout(themeId, topCard);
                armSummaryTimer();
              }}
              className="cursor-pointer rounded-lg border border-amber-300/50 px-6 py-3 font-display text-lg font-extrabold uppercase tracking-wider text-amber-200 transition-colors hover:bg-amber-400/10"
            >
              Replay Walkout
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onClose();
              }}
              className="cursor-pointer rounded-lg bg-amber-400 px-8 py-3 font-display text-xl font-extrabold uppercase tracking-wider text-slate-950 transition-transform duration-150 hover:-translate-y-0.5 hover:bg-amber-300"
            >
              Send All To Club
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
