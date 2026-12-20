import { useCallback, useEffect, useRef, useState } from 'react';
import { ClubTournamentModal } from './components/ClubTournamentModal';
import { ControlsModal } from './components/ControlsModal';
import { MatchHUD } from './components/MatchHUD';
import { MatchResultModal } from './components/MatchResultModal';
import { PauseModal } from './components/PauseModal';
import { TitleScreen } from './components/TitleScreen';
import { UltimateTeamHub } from './components/UltimateTeamHub';
import { WalkoutOverlay } from './components/WalkoutOverlay';
import { RETRO_CLUBS } from './data/retroDatabase';
import { soundEngine } from './engine/audioEngine';
import { advanceTournamentRound, getMatchTrainingPoints } from './engine/gameLogic';
import type { HudSnapshot } from './engine/stadiumScene';
import { PlayCanvasMatchEngine } from './playcanvas/PlayCanvasMatchEngine.js';
import {
  AppScreen,
  CameraPreset,
  KeyBindings,
  MatchConfig,
  MatchStats,
  MatchWeather,
  StadiumId,
  PackType,
  TournamentState,
  UltimateTeamState,
} from './types/game';
import {
  loadCameraPreset,
  loadKeyBindings,
  loadMuted,
  loadStadium,
  loadWeather,
  loadTournament,
  loadUltimateTeam,
  saveCameraPreset,
  saveKeyBindings,
  saveMuted,
  saveStadium,
  saveWeather,
  saveTournament,
  saveUltimateTeam,
} from './utils/storage';

const INITIAL_HUD: HudSnapshot = {
  clockMinutes: 0,
  half: 1,
  homeGoals: 0,
  awayGoals: 0,
  activePlayerName: 'Messi',
  activePlayerNumber: 10,
  activePlayerPos: 'ST',
  activePlayerOvr: 94,
  activePlayerLevel: 0,
  activePlayStyles: [],
  activePlayStyleFlash: null,
  activeStamina: 100,
  shotPower: 0,
  finesseActive: false,
  powerShotActive: false,
  activeSkillLabel: null,
  bannerText: null,
  bannerSubtext: null,
  radarDots: [],
  ballNormX: 0,
  ballNormZ: 0,
  homePossessionPct: 50,
  chargingPass: false,
  ballCarrierName: null,
  ballCarrierNumber: null,
  nextPlayerName: null,
  nextPlayerNumber: null,
};

const DEFAULT_MATCH_CONFIG: MatchConfig = {
  mode: 'kickoff',
  homeClub: RETRO_CLUBS.find((c) => c.id === 'fcb_1011') ?? RETRO_CLUBS[0],
  awayClub: RETRO_CLUBS.find((c) => c.id === 'rma_1112') ?? RETRO_CLUBS[1],
  difficulty: 'professional',
  halfDurationSec: 90,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PlayCanvasMatchEngine | null>(null);

  const [screen, setScreen] = useState<AppScreen>('title');
  const [canvasMountGeneration, setCanvasMountGeneration] = useState(0);
  const [returnScreenAfterControls, setReturnScreenAfterControls] = useState<AppScreen>('title');
  const [keyBindings, setKeyBindings] = useState<KeyBindings>(() => loadKeyBindings());
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(() => loadCameraPreset());
  const [weather, setWeather] = useState<MatchWeather>(() => loadWeather());
  const [stadiumId, setStadiumId] = useState<StadiumId>(() => loadStadium());
  const startMatchFrameRef = useRef<number | null>(null);
  const [muted, setMuted] = useState<boolean>(() => {
    const m = loadMuted();
    soundEngine.setMuted(m);
    return m;
  });

  const [ut, setUt] = useState<UltimateTeamState>(() => loadUltimateTeam());
  const [tournament, setTournament] = useState<TournamentState | null>(() => loadTournament());

  const [activeMatch, setActiveMatch] = useState<MatchConfig>(() => ({ ...DEFAULT_MATCH_CONFIG, weather: loadWeather() }));
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [finalStats, setFinalStats] = useState<MatchStats | null>(null);
  const [lastRewards, setLastRewards] = useState<{ coins: number; tp: number; pack: PackType | null }>({
    coins: 0,
    tp: 0,
    pack: null,
  });

  // Refs for stable access inside WebGL callbacks
  const activeMatchRef = useRef(activeMatch);
  activeMatchRef.current = activeMatch;
  const utRef = useRef(ut);
  utRef.current = ut;
  const tournamentRef = useRef(tournament);
  tournamentRef.current = tournament;
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const keyBindingsRef = useRef(keyBindings);
  keyBindingsRef.current = keyBindings;
  const cameraPresetRef = useRef(cameraPreset);
  cameraPresetRef.current = cameraPreset;

  const handleChangeWeather = useCallback((next: MatchWeather) => {
    setWeather(next);
    saveWeather(next);
  }, []);

  const handleChangeStadium = useCallback((next: StadiumId) => {
    setStadiumId(next);
    saveStadium(next);
  }, []);

  const updateUtState = useCallback((next: UltimateTeamState) => {
    setUt(next);
    saveUltimateTeam(next);
  }, []);

  const updateTournamentState = useCallback((next: TournamentState | null) => {
    setTournament(next);
    saveTournament(next);
  }, []);

  const handleMatchEnd = useCallback(
    (stats: MatchStats) => {
      const cfg = activeMatchRef.current;
      const currentUt = utRef.current;
      const won = stats.homeGoals > stats.awayGoals;
      const drew = stats.homeGoals === stats.awayGoals;

      let coinsEarned = won ? 2200 : drew ? 1100 : 650;
      coinsEarned += stats.homeGoals * 250;
      let packEarned: PackType | null = null;

      if (cfg.mode === 'ultimate_team' && won) {
        coinsEarned += 1500;
        packEarned = stats.homeGoals - stats.awayGoals >= 2 ? 'gold' : 'silver';
      }

      let nextTournament = tournamentRef.current;
      if (cfg.mode === 'tournament' && cfg.tournamentMatchId && nextTournament) {
        const tm = nextTournament.matches.find((m) => m.id === cfg.tournamentMatchId);
        const userIsHome = tm ? tm.homeClubId === nextTournament.userClubId : true;
        nextTournament = advanceTournamentRound(
          nextTournament,
          cfg.tournamentMatchId,
          userIsHome ? stats.homeGoals : stats.awayGoals,
          userIsHome ? stats.awayGoals : stats.homeGoals,
        );
        updateTournamentState(nextTournament);
        if (nextTournament.championId === nextTournament.userClubId) {
          coinsEarned += 15000;
          packEarned = 'mega';
        }
      }

      const tpEarned = getMatchTrainingPoints(stats.homeGoals, stats.awayGoals, cfg.mode);

      const nextPacks = packEarned
        ? [...currentUt.unopenedPacks, packEarned]
        : currentUt.unopenedPacks;

      updateUtState({
        ...currentUt,
        coins: currentUt.coins + coinsEarned,
        trainingPoints: (currentUt.trainingPoints ?? 0) + tpEarned,
        unopenedPacks: nextPacks,
        futWins: cfg.mode === 'ultimate_team' && won ? currentUt.futWins + 1 : currentUt.futWins,
        futDraws: cfg.mode === 'ultimate_team' && drew ? currentUt.futDraws + 1 : currentUt.futDraws,
        futLosses:
          cfg.mode === 'ultimate_team' && !won && !drew
            ? currentUt.futLosses + 1
            : currentUt.futLosses,
        ballonDorRunProgress: cfg.eventId === 'ballon_dor_masterclass' && cfg.eventPlayerCardId
          ? {
              ...(currentUt.ballonDorRunProgress ?? {}),
              [cfg.eventPlayerCardId]: {
                ...(currentUt.ballonDorRunProgress?.[cfg.eventPlayerCardId] ?? { matchesPlayed: 0, wins: 0, goals: 0, shotsOnTarget: 0, claimedQuests: [] }),
                matchesPlayed: (currentUt.ballonDorRunProgress?.[cfg.eventPlayerCardId]?.matchesPlayed ?? 0) + 1,
                wins: (currentUt.ballonDorRunProgress?.[cfg.eventPlayerCardId]?.wins ?? 0) + (won ? 1 : 0),
                goals: (currentUt.ballonDorRunProgress?.[cfg.eventPlayerCardId]?.goals ?? 0) + stats.homeGoals,
                shotsOnTarget: (currentUt.ballonDorRunProgress?.[cfg.eventPlayerCardId]?.shotsOnTarget ?? 0) + stats.homeShotsOnTarget,
                claimedQuests: currentUt.ballonDorRunProgress?.[cfg.eventPlayerCardId]?.claimedQuests ?? [],
              },
            }
          : currentUt.ballonDorRunProgress,
      });

      setLastRewards({ coins: coinsEarned, tp: tpEarned, pack: packEarned });
      setFinalStats(stats);
      // PlayCanvas has already transitioned to gameover in its current update frame.
      setScreen('gameover');
    },
    [updateTournamentState, updateUtState],
  );

  const handleWalkoutComplete = useCallback(() => {
    setScreen((previous) => previous === 'walkout' ? 'playing' : previous);
  }, []);

  const handlePauseToggle = useCallback(() => {
    setScreen((prev) => {
      if (prev === 'playing') {
        engineRef.current?.setMode('paused');
        return 'paused';
      }
      if (prev === 'paused') {
        engineRef.current?.setMode('playing');
        return 'playing';
      }
      return prev;
    });
  }, []);

  // Sync document.body.dataset.state cleanly with the game state machine
  useEffect(() => {
    if (screen === 'walkout') {
      document.body.dataset.state = 'walkout';
    } else if (screen === 'playing') {
      document.body.dataset.state = 'playing';
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    } else if (screen === 'paused') {
      document.body.dataset.state = 'paused';
    } else if (screen === 'gameover') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'title';
    }
  }, [screen]);

  // Create WebGL only when a match starts or ?autostart=1 is requested.
  const ensureEngine = useCallback(() => {
    if (engineRef.current) return engineRef.current;
    const container = canvasMountRef.current;
    if (!container) return null;
    const engine = new PlayCanvasMatchEngine(
      container,
      {
        onHudUpdate: (snap: HudSnapshot) => setHud(snap),
        onMatchEnd: handleMatchEnd,
        onPauseToggle: handlePauseToggle,
        onWalkoutComplete: handleWalkoutComplete,
      },
      keyBindingsRef.current,
      cameraPresetRef.current,
    );
    engineRef.current = engine;
    return engine;
  }, [handleMatchEnd, handlePauseToggle, handleWalkoutComplete]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const weatherParam = params.get('weather');
      const bootWeather: MatchWeather =
        weatherParam === 'rain' || weatherParam === 'snow' || weatherParam === 'sunny'
          ? weatherParam
          : weather;
      const config = { ...DEFAULT_MATCH_CONFIG, weather: bootWeather };
      setWeather(bootWeather);
      saveWeather(bootWeather);
      setActiveMatch(config);
      ensureEngine()?.loadMatch(config, true);
      setScreen('walkout');
    }

    return () => {
      if (startMatchFrameRef.current !== null) cancelAnimationFrame(startMatchFrameRef.current);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // Refs provide the current settings without recreating the engine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cycleCamera = useCallback(() => {
    const order: CameraPreset[] = ['tele', 'broadcast', 'dynamic', 'pro'];
    const next = order[(order.indexOf(cameraPreset) + 1) % order.length];
    setCameraPreset(next);
    saveCameraPreset(next);
    engineRef.current?.setCameraPreset(next);
  }, [cameraPreset]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      saveMuted(next);
      return next;
    });
  }, []);

  // Global quick shortcuts during gameplay ([M] mute, [C] camera)
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (screenRef.current !== 'playing') return;
      if (e.code === 'KeyM') {
        toggleMute();
      } else if (e.code === 'KeyC') {
        cycleCamera();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [cycleCamera, toggleMute]);

  const startMatch = useCallback((config: MatchConfig, forceFreshEngine = false) => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();

    const selectedStadium = config.stadiumId ?? stadiumId;
    const matchConfig: MatchConfig = {
      ...config,
      stadiumId: selectedStadium,
      weather: config.weather ?? weather,
    };
    const rematchRequested = forceFreshEngine || screenRef.current === 'gameover';
    if (selectedStadium !== stadiumId) handleChangeStadium(selectedStadium);
    setActiveMatch(matchConfig);
    setFinalStats(null);
    setHud(INITIAL_HUD);
    if (rematchRequested) setLastRewards({ coins: 0, tp: 0, pack: null });
    setScreen('walkout');

    // Reuse the ready PlayCanvas session for a rematch. A completed match has
    // paused rendering, so restartMatch performs a complete reset and explicitly
    // reactivates the walkout/render loop on the existing canvas.
    const existingEngine = engineRef.current;
    if (rematchRequested && existingEngine?.restartMatch?.(matchConfig)) {
      // The result modal had hidden the canvas mount. Resize only after React
      // commits the walkout screen, then explicitly keep the new walkout running.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (engineRef.current !== existingEngine) return;
          existingEngine.onResize?.();
          existingEngine.setMode('walkout');
          existingEngine.onResize?.();
        });
      });
      return;
    }

    // Fallback for an engine that was still initializing or has already faulted.
    if (rematchRequested && existingEngine) {
      try {
        existingEngine.dispose();
      } catch (error) {
        console.warn('Previous match renderer cleanup failed:', error);
      }
      engineRef.current = null;
      setCanvasMountGeneration((generation) => generation + 1);
    }
    if (startMatchFrameRef.current !== null) cancelAnimationFrame(startMatchFrameRef.current);
    startMatchFrameRef.current = requestAnimationFrame(() => {
      startMatchFrameRef.current = requestAnimationFrame(() => {
        startMatchFrameRef.current = null;
        const container = canvasMountRef.current;
        if (!container?.isConnected) {
          console.error('Cannot start match: stadium canvas mount is not attached.');
          return;
        }
        const engine = ensureEngine();
        if (!engine) {
          console.error('Cannot start match: PlayCanvas engine could not be created.');
          return;
        }
        engine.onResize?.();
        engine.loadMatch(matchConfig, true);
        engine.setMode('walkout');
        engine.onResize?.();
      });
    });
  }, [ensureEngine, handleChangeStadium, stadiumId, weather]);

  const handleQuickKickOff = useCallback(() => {
    startMatch(DEFAULT_MATCH_CONFIG);
  }, [startMatch]);

  const handleSaveKeyBindings = useCallback((next: KeyBindings) => {
    setKeyBindings(next);
    keyBindingsRef.current = next;
    saveKeyBindings(next);
    engineRef.current?.updateKeyBindings(next);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090d16]">
      {/* Isolated 3D WebGL Stadium Canvas Container */}
      <div
        key={canvasMountGeneration}
        ref={canvasMountRef}
        data-testid="stadium-canvas-container"
        className={
          screen === 'walkout' || screen === 'playing' || screen === 'paused'
            ? 'absolute inset-0 w-full h-full'
            : 'hidden'
        }
      />

      {screen === 'title' && (
        <TitleScreen
          onQuickKickOff={handleQuickKickOff}
          stadiumId={stadiumId}
          onChangeStadium={handleChangeStadium}
          onOpenMatchSetup={() => setScreen('match_setup')}
          onOpenTournaments={() => setScreen('tournaments')}
          onOpenUltimateTeam={() => setScreen('ultimate_team')}
          onOpenControls={() => {
            setReturnScreenAfterControls('title');
            setScreen('controls');
          }}
          futCoins={ut.coins}
          futTrainingPoints={ut.trainingPoints ?? 0}
          futClubName={ut.clubName}
          keyBindings={keyBindings}
        />
      )}

      {(screen === 'match_setup' || screen === 'tournaments') && (
        <ClubTournamentModal
          initialTab={screen === 'tournaments' ? 'tournaments' : 'kickoff'}
          tournament={tournament}
          weather={weather}
          onChangeWeather={handleChangeWeather}
          stadiumId={stadiumId}
          onChangeStadium={handleChangeStadium}
          onUpdateTournament={updateTournamentState}
          onStartMatch={startMatch}
          onClose={() => setScreen('title')}
        />
      )}

      {screen === 'walkout' && (
        <WalkoutOverlay
          homeClub={activeMatch.homeClub}
          awayClub={activeMatch.awayClub}
          onSkip={() => engineRef.current?.skipWalkout()}
        />
      )}

      {screen === 'ultimate_team' && (
        <UltimateTeamHub
          ut={ut}
          onUpdateUt={updateUtState}
          onStartFutMatch={startMatch}
          weather={weather}
          onChangeWeather={handleChangeWeather}
          onClose={() => setScreen('title')}
        />
      )}

      {screen === 'controls' && (
        <ControlsModal
          bindings={keyBindings}
          onSave={handleSaveKeyBindings}
          onClose={() => setScreen(returnScreenAfterControls)}
        />
      )}

      {(screen === 'playing' || screen === 'paused') && (
        <MatchHUD
          hud={hud}
          homeClub={activeMatch.homeClub}
          awayClub={activeMatch.awayClub}
          cameraPreset={cameraPreset}
          weather={activeMatch.weather ?? weather}
          muted={muted}
          keyBindings={keyBindings}
          onCycleCamera={cycleCamera}
          onToggleMute={toggleMute}
          onPause={() => {
            engineRef.current?.setMode('paused');
            setScreen('paused');
          }}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          cameraPreset={cameraPreset}
          onChangeCamera={(preset) => {
            setCameraPreset(preset);
            saveCameraPreset(preset);
            engineRef.current?.setCameraPreset(preset);
          }}
          onResume={() => {
            engineRef.current?.setMode('playing');
            setScreen('playing');
          }}
          onOpenControls={() => {
            setReturnScreenAfterControls('paused');
            setScreen('controls');
          }}
          onRestart={() => startMatch(activeMatch)}
          onQuitToMenu={() => {
            engineRef.current?.setMode('title');
            setScreen('title');
          }}
        />
      )}

      {screen === 'gameover' && finalStats && (
        <MatchResultModal
          config={activeMatch}
          stats={finalStats}
          coinsEarned={lastRewards.coins}
          trainingPointsEarned={lastRewards.tp}
          packEarned={lastRewards.pack}
          onPlayAgain={() => startMatch(activeMatch, true)}
          onReturnHub={() => {
            engineRef.current?.setMode('title');
            if (activeMatch.mode === 'ultimate_team') {
              setScreen('ultimate_team');
            } else if (activeMatch.mode === 'tournament') {
              setScreen('tournaments');
            } else {
              setScreen('title');
            }
          }}
        />
      )}
    </div>
  );
}
