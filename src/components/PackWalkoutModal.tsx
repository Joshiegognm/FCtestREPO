import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward } from 'lucide-react';
import { soundEngine } from '../engine/audioEngine';
import { calculateQuickSellValue, getPackRevealTier } from '../engine/gameLogic';
import { PlayerCard } from '../types/game';
import { PlayerCardGraphic } from './PlayerCardGraphic';
import { PlayCanvasPackWalkoutScene } from '../playcanvas/PackWalkoutScene.js';

interface PackWalkoutModalProps {
  packName: string;
  cards: PlayerCard[];
  onQuickSellCard: (card: PlayerCard, idx: number) => void;
  onClose: () => void;
}

type RevealStage =
  | 'tunnel'
  | 'country'
  | 'position'
  | 'league'
  | 'club'
  | 'card'
  | 'summary';

function getWalkoutLabel(tier: 'standard' | 'board' | 'walkout', card: PlayerCard) {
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
}) => {
  const topCard = cards[0];
  const tier = useMemo(() => getPackRevealTier(topCard), [topCard]);
  const walkoutLabel = useMemo(() => getWalkoutLabel(tier, topCard), [tier, topCard]);
  const sceneMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<PlayCanvasPackWalkoutScene | null>(null);
  const [stage, setStage] = useState<RevealStage>('tunnel');
  const stageRef = useRef<RevealStage>(stage);
  stageRef.current = stage;

  // The entire walkout sequence is rendered by PlayCanvas. React only owns the
  // stage timing and the post-reveal pack-management controls.
  useEffect(() => {
    // Do not restart WebGL when the summary list changes after a quick sell.
    if (stageRef.current === 'summary') return;
    const container = sceneMountRef.current;
    if (!container || !topCard) return;

    const scene = new PlayCanvasPackWalkoutScene(container, topCard, tier);
    sceneRef.current = scene;
    return () => {
      if (sceneRef.current === scene) sceneRef.current = null;
      scene.dispose();
    };
  }, [topCard, tier]);

  useEffect(() => {
    if (stage === 'summary') {
      // Release WebGL as the summary appears; the stable mount node avoids
      // racing React removing the canvas parent during teardown.
      sceneRef.current?.dispose();
      sceneRef.current = null;
      return;
    }
    sceneRef.current?.setStage(stage);
  }, [stage]);

  useEffect(() => {
    setStage('tunnel');
    const transitions: Array<[number, RevealStage]> = [
      [950, 'country'],
      [2050, 'position'],
      [3150, 'league'],
      [4250, 'club'],
      [5450, 'card'],
      [8750, 'summary'],
    ];
    const timers = transitions.map(([delay, nextStage]) =>
      window.setTimeout(() => {
        if (nextStage === 'card') {
          soundEngine.playWalkoutChime(tier === 'walkout', tier === 'walkout');
        } else if (nextStage !== 'summary') {
          soundEngine.playBoardDrop();
        }
        setStage(nextStage);
      }, delay),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  // The modal is mounted once for each newly opened pack. Do not restart the cinematic when a card is quick-sold from the summary.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Space' || event.code === 'Enter' || event.code === 'Escape') {
        if (stage !== 'summary') {
          event.preventDefault();
          soundEngine.playMenuClick();
          setStage('summary');
        } else if (event.code === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, onClose]);

  if (!topCard) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020610]/95 p-3 md:p-6 overflow-hidden select-none"
      role="dialog"
      aria-label={packName + ' Pack Opening'}
    >
      <div className={`relative w-full max-w-7xl h-[min(84vh,820px)] min-h-[420px] overflow-hidden rounded-3xl border border-amber-300/50 bg-[#050914] shadow-[0_0_90px_rgba(20,120,220,0.18)] ${stage === 'summary' ? 'hidden' : ''}`}>
        <div ref={sceneMountRef} className="absolute inset-0" />
        <div className="absolute left-5 top-5 z-10 rounded-lg border border-white/15 bg-[#050914]/70 px-4 py-2 backdrop-blur-sm pointer-events-none">
          <div className="text-[10px] font-bold uppercase tracking-[0.28em] text-amber-300">
            {packName} · {walkoutLabel}
          </div>
          <div className="mt-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-300/80">
            Event tunnel · themed card reveal
          </div>
        </div>
        {stage === 'card' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(2,8,22,0.12)_0%,rgba(2,8,22,0.64)_68%,rgba(2,8,22,0.2)_100%)]" />
            <div className="relative w-[min(58vw,320px)] origin-center scale-[0.88] sm:scale-100 drop-shadow-[0_0_38px_rgba(255,207,90,0.38)]">
              <PlayerCardGraphic card={topCard} />
            </div>
          </div>
        )}
        <div className="absolute bottom-5 left-5 z-10 text-xs font-semibold uppercase tracking-[0.18em] text-white/75 pointer-events-none">
          {stage === 'tunnel' && 'Entering the stadium'}
          {stage === 'country' && 'Country identified'}
          {stage === 'position' && 'Position identified'}
          {stage === 'league' && 'League identified'}
          {stage === 'club' && 'Club identified'}
          {stage === 'card' && 'Event card revealed'}
        </div>
        <button
          type="button"
          onClick={() => {
            soundEngine.playMenuClick();
            setStage('summary');
          }}
          className="absolute bottom-5 right-5 z-20 inline-flex items-center gap-2 rounded-lg border border-white/25 bg-slate-950/85 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-slate-800"
        >
          Skip Animation
          <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-slate-950">
            SPACE
          </span>
          <FastForward className="h-3.5 w-3.5" />
        </button>
      </div>

      {stage === 'summary' && (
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

          <div className="flex justify-center">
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
