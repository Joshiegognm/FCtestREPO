import * as pc from 'playcanvas';
import { animatePlayerUnit, buildStadium } from './stadium-generator.js';
import { attachPlayerCharacter, loadPlayerCharacterModels } from './player-model-pipeline.js';
import {
  BALL_RADIUS,
  DEFAULT_KEYBINDINGS,
  FORMATION_SLOTS,
  HALF_GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  chooseStrikeFoot,
  computePassAimPoint,
  computePressureInterceptTarget,
  computeMouseMoveIntent,
  computeAdaptiveRenderScale,
  shouldUseHighDetailPlayer,
  computePassVelocity,
  computeAcceleratedVelocity,
  computeAiTacticalAction,
  computeBestSwitchTarget,
  computeBrakingLimitedSpeed,
  computeDribbleTouch,
  computeGkTarget,
  computePassTarget,
  computeShotVelocity,
  getMatchLoopPolicy,
  computeSmoothCameraTarget,
  getPlayStyleTier,
  getWeatherProfile,
  resolveGkSaveContest,
  resolveTackleContest,
  getSkillMoveProfile,
  stepBallPhysics,
} from '../engine/gameLogic';
import { soundEngine } from '../engine/audioEngine';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const damp = (current, target, smoothing, dt) =>
  current + (target - current) * (1 - Math.exp(-smoothing * dt));
const freshStats = () => ({
  homeGoals: 0, awayGoals: 0, homeShots: 0, awayShots: 0,
  homeShotsOnTarget: 0, awayShotsOnTarget: 0,
  homePossessionTicks: 0, awayPossessionTicks: 0,
  homeTackles: 0, awayTackles: 0, goalScorers: [],
});
const emptyBall = () => ({
  x: 0, y: BALL_RADIUS, z: 0, vx: 0, vy: 0, vz: 0,
  spinY: 0, topSpin: 0, rollingDeceleration: 3.0, landingRetention: 0.48,
  lastTouchTeam: null, lastTouchPlayerName: '',
});
const hexColor = (value) => {
  const hex = String(value || '#ffffff').replace('#', '');
  return new pc.Color(
    parseInt(hex.slice(0, 2), 16) / 255,
    parseInt(hex.slice(2, 4), 16) / 255,
    parseInt(hex.slice(4, 6), 16) / 255
  );
};

/**
 * PlayCanvas implementation of the original StadiumMatchEngine contract.
 * It deliberately reuses the original football rules, player database,
 * formations, card attributes, and React HUD callbacks.
 */
const PLAYSTYLE_BADGE_MARKS = {
  finesse: { short: 'FIN', path: 'M3 16c4-8 8-10 18-10M15 3l6 3-4 5' },
  blitz_curler: { short: 'BLITZ', path: 'M3 18c5-11 10-14 18-12M15 3l6 3-3 6M4 21h16' },
  powershot: { short: 'PWR', path: 'M13 2L5 14h6l-1 8 9-12h-6l1-8z' },
  tikitaka: { short: 'TIKI', path: 'M4 7h12l-3-3m3 3-3 3M20 17H8l3-3m-3 3 3 3' },
  technical: { short: 'TEC', path: 'M12 2l7 7-7 13L5 9zM5 9h14' },
  bruiser: { short: 'BRU', path: 'M12 2l8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5zM8 12h8' },
  trivela: { short: 'TRI', path: 'M4 17c2-9 9-13 16-10M15 4l5 3-4 4' },
  deadball: { short: 'DB', path: 'M4 18c4-12 11-14 16-9M15 5l5 4-5 3M4 21h16' },
  intercept: { short: 'INT', path: 'M3 12h18M12 3l-5 9 5 9 5-9z' },
  rapid: { short: 'RPD', path: 'M2 8h12M5 12h13M2 16h12M16 5l5 7-5 7' },
  quickstep: { short: 'QK', path: 'M5 19l4-8 3 4 7-11M14 4h5v5' },
  relentless: { short: 'REL', path: 'M12 3a9 9 0 1 0 9 9M12 7v5l4 2M17 3h4v4' },
};

export class PlayCanvasMatchEngine {
  constructor(container, callbacks, initialKeyBindings, initialCamera) {
    this.container = container;
    this.callbacks = callbacks;
    this.keyBindings = { ...DEFAULT_KEYBINDINGS, ...initialKeyBindings };
    this.cameraPreset = initialCamera || 'tele';
    this.mode = 'title';
    this.matchConfig = null;
    this.stats = freshStats();
    this.ball = emptyBall();
    this.players = [];
    this.home = [];
    this.away = [];
    this.owner = null;
    this.characterModelCatalog = [];
    this.characterModelsLoading = false;
    this.middlePressing = false;
    this.currentWeather = 'sunny';
    this.weatherParticles = [];
    this.weatherTime = 0;
    this.snowOverlay = null;
    this.rainOverlay = null;
    this.rainPuddles = [];
    this.nextSelectionIndex = null;
    this.keeperHoldElapsed = 0;
    this.ballPickupGraceTimer = 0;
    this.aiChasers = { home: -1, away: -1 };
    // Renderer entities are kept separately from simulation player states.
    this.homeEntities = [];
    this.awayEntities = [];
    this.walkoutRequested = false;
    this.walkoutSkipRequested = false;
    this.walkoutState = null;
    this.activeIndex = 9;
    this.heldKeys = new Set();
    this.justPressed = new Set();
    this.mouseTarget = { x: 2, z: 0, valid: false };
    this.mouseMoved = false;
    this.pointerClientX = 0;
    this.pointerClientY = 0;
    this.pointerPositionValid = false;
    this.shotCharge = 0;
    this.chargingAction = null;
    this.chargeSource = null;
    this.passBufferMode = null;
    this.passBufferTimer = 0;
    this.autoSwitchCooldown = 0;
    this.lastShotPowerTier = null;
    this.lastShotFinesseTier = null;
    this.lastShotWasBlitzCurler = false;
    this.lastShotPlayerName = '';
    this.ballTrailTimer = 0;
    this.ballTrailAccum = 0;
    this.playStyleFlash = null;
    this.playStyleFlashTimer = 0;
    this.playStyleBadgePlayer = null;
    this.playStyleBadgeTimer = 0;
    this.playStyleBadgeElement = null;
    this.shielding = false;
    this.elapsed = 0;
    this.matchElapsed = 0;
    this.half = 1;
    this.goalTimer = 0;
    this.celebrationTimer = 0;
    this.celebrationElapsed = 0;
    this.celebrationPlayer = null;
    this.celebrationTeam = null;
    this.bannerTimer = 0;
    this.bannerText = null;
    this.bannerSubtext = null;
    this.skillLabel = null;
    this.skillTimer = 0;
    this.lastHudPush = 0;
    this.disposed = false;
    this.ready = false;
    this.pendingReset = false;
    this.lastFrameTime = 0;
    this.cameraAngle = 0;
    this.cameraEntity = null;
    this.cameraFocusX = 0;
    this.cameraFocusZ = 0;
    this.cameraLookX = 0;
    this.cameraLookZ = 0;
    this.stadium = null;
    this.app = null;
    this.graphicsDevice = null;
    // Keep high-DPI displays from rendering at a needlessly expensive native pixel ratio.
    this.renderScale = Math.min(1, Math.max(0.7, window.devicePixelRatio || 1));
    this.renderScaleMin = 0.7;
    this.renderScaleMax = 1.15;
    this.renderSampleElapsed = 0;
    this.renderSampleFrames = 0;
    this.renderStableWindows = 0;
    this.lastAdaptiveFps = 0;
    this.particles = [];
    this.particlePool = [];
    this.particleMaterials = new Map();
    // Reuse player material variants across cards with matching appearance colours.
    this.playerMaterialVariantCache = new WeakMap();
    this.playerMaterialVariantCount = 0;
    this.playerLodTimer = 0;
    this.runtimeFaulted = false;
    this.runtimePhase = 'startup';
    this.frameCount = 0;
    this.onUpdateFrame = (dt) => this.runFrame(dt);
    this.updateFrameHandle = null;
    this.ballBaseScale = 0.58;
    this.ballImpactTimer = 0;
    this.ballImpactStrength = 0;
    this.ballTrailTimer = 0;
    this.ballTrailAccum = 0;
    this.ballTrailColor = 0xfacc15;
    this.ballTrailStyle = 'normal';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pc-match-canvas';
    this.canvas.setAttribute('aria-label', 'PlayCanvas 3D football match');
    Object.assign(this.canvas.style, {
      display: 'block', width: '100%', height: '100%',
      position: 'absolute', inset: '0', outline: 'none',
    });
    this.container.style.position = 'relative';
    this.container.appendChild(this.canvas);
    this.playStyleBadgeLayer = document.createElement('div');
    Object.assign(this.playStyleBadgeLayer.style, {
      position: 'absolute', inset: '0', overflow: 'hidden',
      pointerEvents: 'none', zIndex: '6',
    });
    this.container.appendChild(this.playStyleBadgeLayer);
    this.errorOverlay = document.createElement('pre');
    this.errorOverlay.setAttribute('role', 'alert');
    Object.assign(this.errorOverlay.style, {
      display: 'none',
      position: 'absolute',
      zIndex: '10000',
      top: '12px',
      left: '12px',
      right: '12px',
      maxHeight: '35%',
      overflow: 'auto',
      margin: '0',
      padding: '12px 14px',
      border: '1px solid #ef4444',
      borderRadius: '8px',
      background: 'rgba(20, 8, 12, 0.96)',
      color: '#fecaca',
      font: '12px/1.5 ui-monospace, monospace',
      whiteSpace: 'pre-wrap',
      pointerEvents: 'none',
    });
    this.container.appendChild(this.errorOverlay);

    this.onResize = () => {
      if (this.app) this.app.resizeCanvas();
    };
    this.onKeyDown = (event) => this.handleKeyDown(event);
    this.onKeyUp = (event) => this.handleKeyUp(event);
    this.onPointerMove = (event) => this.handlePointerMove(event);
    this.onPointerLeave = () => {
      this.pointerPositionValid = false;
      this.mouseMoved = false;
    };
    this.onPointerDown = (event) => this.handlePointerDown(event);
    this.onPointerUp = (event) => this.handlePointerUp(event);
    this.onContextMenu = (event) => event.preventDefault();
    this.onWindowBlur = () => {
      this.heldKeys.clear();
      this.justPressed.clear();
      this.chargingAction = null;
      this.chargeSource = null;
      this.shotCharge = 0;
      this.passBufferTimer = 0;
      this.passBufferMode = null;
      this.shielding = false;
      this.middlePressing = false;
    };
    this.onVisibilityChange = () => {
      if (document.hidden) this.onWindowBlur();
    };

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);

    this.initialise().catch((error) => {
      this.failRuntime(error, 'graphics initialisation');
    });
  }

  async initialise() {
    let device;
    try {
      // WebGL 2 is the safer default across Chromebook GPUs and browser drivers.
      // WebGPU remains available as a fallback when WebGL 2 cannot be created.
      device = await pc.createGraphicsDevice(this.canvas, {
        deviceTypes: [pc.DEVICETYPE_WEBGL2, pc.DEVICETYPE_WEBGPU],
        antialias: false,
        powerPreference: 'high-performance',
      });
    } catch (firstError) {
      console.warn('WebGL 2/WebGPU selection failed; retrying WebGPU directly.', firstError);
      device = await pc.createGraphicsDevice(this.canvas, {
        deviceTypes: [pc.DEVICETYPE_WEBGPU],
        antialias: false,
        powerPreference: 'high-performance',
      });
    }
    if (this.disposed) {
      device.destroy();
      return;
    }

    this.graphicsDevice = device;
    const options = new pc.AppOptions();
    options.graphicsDevice = device;
    options.componentSystems = [
      pc.RenderComponentSystem,
      pc.CameraComponentSystem,
      pc.LightComponentSystem,
      pc.AnimComponentSystem,
    ];
    options.resourceHandlers = [
      pc.ContainerHandler,
      pc.TextureHandler,
    ];
    this.app = new pc.AppBase(this.canvas);
    this.app.init(options);
    device.maxPixelRatio = this.renderScale;
    this.app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
    this.app.maxDeltaTime = 0.05;
    this.app.resizeCanvas();

    const camera = new pc.Entity('Broadcast camera');
    camera.addComponent('camera', {
      fov: 44,
      nearClip: 0.1,
      farClip: 420,
      clearColor: new pc.Color(0.035, 0.055, 0.075),
    });
    this.app.root.addChild(camera);
    this.cameraEntity = camera;

    this.stadium = buildStadium(this.app);
    // loadMatch() can arrive before async graphics initialization finishes.
    this.stadium.setVenue?.(this.matchConfig?.stadiumId || 'classic');
    this.buildWeatherSystem();
    // loadMatch can select the weather before asynchronous WebGL initialization completes.
    // Apply it again now that the scene and weather-specific stadium layers exist.
    this.applyWeather(this.matchConfig?.weather ?? this.currentWeather ?? 'sunny');
    const initialBallScale = this.stadium.ball.getLocalScale();
    this.ballBaseScale = initialBallScale.x;
    this.homeEntities = [...this.stadium.homePlayers, this.stadium.player];
    this.awayEntities = [...this.stadium.opponents];
    this.updateFrameHandle = this.app.on('update', this.onUpdateFrame);
    // AppBase owns one continuous RAF loop. Match modes pause/resume its renderer
    // and this engine's update subscription instead of trying to stop/restart it.
    this.app.start();
    this.ready = true;
    this.container.dataset.engine = 'playcanvas';
    this.container.dataset.renderer = device.isWebGPU ? 'webgpu' : 'webgl2';
    this.container.dataset.engineError = '';
    const matchStateReady = this.safeResetMatch();
    if (matchStateReady && this.walkoutRequested) this.beginWalkout();
    else this.setAppLoopActive();
    // Use the main-branch procedural player model by default. Imported GLB rigs remain
    // available as an explicit opt-in with ?playerModels=1, but must not replace it silently.
    if (new URLSearchParams(window.location.search).get('playerModels') === '1') {
      void this.loadCharacterModels();
    }
  }

  createPlayerStates() {
    const fallback = this.matchConfig;
    if (!fallback?.homeClub || !fallback?.awayClub) {
      throw new TypeError('Match setup is missing a home or away club.');
    }

    const validateRoster = (club, label) => {
      if (!Array.isArray(club.players) || club.players.length !== 11) {
        throw new TypeError(label + ' club must contain exactly 11 player cards.');
      }
      for (let index = 0; index < club.players.length; index += 1) {
        const card = club.players[index];
        if (!card || !card.stats || !Number.isFinite(card.stats.pac) ||
            !Number.isFinite(card.stats.sho) || !Number.isFinite(card.stats.pas) ||
            !Number.isFinite(card.stats.dri) || !Number.isFinite(card.stats.def) ||
            !Number.isFinite(card.stats.phy)) {
          throw new TypeError(label + ' club has an invalid player card at squad position ' + (index + 1) + '.');
        }
      }
    };

    const makeTeamStates = (entities, team, club) => {
      if (!Array.isArray(entities) || entities.length !== 11) {
        throw new TypeError(team + ' renderer must provide exactly 11 player entities.');
      }
      const formation = FORMATION_SLOTS[club.formation] || FORMATION_SLOTS['4-3-3'];
      return entities.map((entity, index) => {
        if (!entity || typeof entity.setPosition !== 'function') {
          throw new TypeError(team + ' renderer entity ' + (index + 1) + ' is missing or invalid.');
        }
        const card = club.players[index];
        const slot = formation[index] || formation[9];
        const sign = team === 'home' ? 1 : -1;
        const baseX = slot.xNorm * (HALF_LENGTH - 3) * sign;
        const baseZ = slot.zNorm * (HALF_WIDTH - 3) * sign;
        return {
          index, team, card, entity,
          x: 0, z: 0, vx: 0, vz: 0,
          baseX, baseZ, facing: team === 'home' ? 0 : Math.PI,
          visualYaw: team === 'home' ? Math.PI / 2 : -Math.PI / 2,
          turnRate: 0,
          stamina: 100, stride: Math.random() * Math.PI * 2,
          decisionTimer: Math.random() * 0.25,
          aiDecisionTimer: Math.random() * 0.18,
          touchCooldown: 0,
          actionCooldown: 0, kickTimer: 0, kickDuration: 0, kickStyle: 'pass',
          kickFoot: 1, skillDir: 1, diveTimer: 0,
          tackleTimer: 0, skillTimer: 0, skillKind: null, stumbleTimer: 0,
          diveSide: 1, diveForward: 1, diveReach: 1, diveDuration: 0.92,
          aiTargetX: null, aiTargetZ: null, aiSprint: false, aiAction: 'position', aiAimCornerZ: 0,
        };
      });
    };

    validateRoster(fallback.homeClub, 'Home');
    validateRoster(fallback.awayClub, 'Away');

    // The formation/reset methods and game simulation operate on player-state objects.
    // Keep the underlying PlayCanvas entities in separate arrays and wrap them on every reset.
    this.home = makeTeamStates(this.homeEntities, 'home', fallback.homeClub);
    this.away = makeTeamStates(this.awayEntities, 'away', fallback.awayClub);
    this.players = [...this.home, ...this.away];

    for (const player of this.players) {
      const club = player.team === 'home' ? fallback.homeClub : fallback.awayClub;
      this.applyPlayerCardAppearance(player, club);
    }
    if (this.characterModelCatalog.length) this.applyCharacterModels();
    this.updatePlayerDetailLevels(true);
  }

  async loadCharacterModels() {
    if (this.characterModelsLoading || this.disposed || !this.app) return;
    this.characterModelsLoading = true;
    try {
      const catalog = await loadPlayerCharacterModels(this.app);
      if (this.disposed) return;
      this.characterModelCatalog = catalog;
      this.applyCharacterModels();
      this.container.dataset.playerModels = String(catalog.length);
      if (catalog.length) {
        console.info('Loaded ' + catalog.length + ' skinned player model variant(s).');
      }
    } catch (error) {
      console.warn('Player model catalog unavailable; procedural footballers remain active.', error);
      this.container.dataset.playerModels = '0';
    } finally {
      this.characterModelsLoading = false;
    }
  }

  applyCharacterModels() {
    if (!this.characterModelCatalog.length || !this.players.length) return;
    const outfield = this.characterModelCatalog.filter((entry) => entry.role === 'outfield');
    const goalkeepers = this.characterModelCatalog.filter((entry) => entry.role === 'goalkeeper');
    const standardHeight = 1.94;

    for (const player of this.players) {
      const pool = player.index === 0 ? goalkeepers : outfield;
      if (!pool.length || player.entity?.__fcImportedCharacter) continue;
      const teamOffset = player.team === 'away' ? 1 : 0;
      const model = pool[(player.index + teamOffset) % pool.length];
      try {
        attachPlayerCharacter(player.entity, model, standardHeight);
      } catch (error) {
        console.warn('Could not attach player model ' + model.id + '; using procedural fallback.', error);
      }
    }
  }

  getPlayerMaterialVariant(source, diffuseColor, emissiveColor = null) {
    if (!source || typeof source.clone !== 'function') return source;
    const diffuseKey = String(diffuseColor || '').toLowerCase();
    const emissiveKey = String(emissiveColor || '').toLowerCase();
    const key = diffuseKey + '|' + emissiveKey;
    let variants = this.playerMaterialVariantCache.get(source);
    if (!variants) {
      variants = new Map();
      this.playerMaterialVariantCache.set(source, variants);
    }
    const cached = variants.get(key);
    if (cached) return cached;

    const material = source.clone();
    if (diffuseColor) material.diffuse = hexColor(diffuseColor);
    if (emissiveColor !== null) material.emissive = hexColor(emissiveColor);
    material.update();
    variants.set(key, material);
    this.playerMaterialVariantCount += 1;
    return material;
  }

  applyPlayerCardAppearance(player, club) {
    const unit = player.entity;
    // Restore authored visibility before recalculating the current card's hair/kit details.
    for (const part of unit.__fcLodParts || []) {
      if (part.__fcLodBaseEnabled !== undefined) part.enabled = part.__fcLodBaseEnabled;
    }
    const name = unit.name;
    const isKeeper = player.index === 0;
    const skin = player.card.appearance?.skinTone;
    const keeperColour = player.team === 'home' ? '#f59e0b' : '#38bdf8';
    const kitColour = isKeeper ? keeperColour : club.primaryColor;
    const shortsColour = isKeeper ? '#0f172a' : (club.shortsColor || club.secondaryColor);
    const sockColour = isKeeper ? keeperColour : (club.socksColor || club.secondaryColor);
    const tintChild = (suffix, color) => {
      const child = unit.findByName(name + suffix);
      if (!child?.render?.material || !color) return;
      const source = child.__fcBaseMaterial || child.render.material;
      child.__fcBaseMaterial = source;
      child.render.material = this.getPlayerMaterialVariant(source, color);
    };
    tintChild(' torso / jersey', kitColour);
    tintChild(' waist / lower torso', kitColour);
    tintChild(' abdomen', kitColour);
    tintChild(' chest', kitColour);
    tintChild(' lower jersey hem', club.secondaryColor || '#ffffff');
    tintChild(' jersey collar', club.secondaryColor || '#ffffff');
    tintChild(' chest seam', club.secondaryColor || '#ffffff');
    tintChild(' left clavicle', kitColour);
    tintChild(' right clavicle', kitColour);
    tintChild(' left upper arm', kitColour);
    tintChild(' right upper arm', kitColour);
    tintChild(' shorts', shortsColour);
    tintChild(' head', skin);
    tintChild(' jaw', skin);
    tintChild(' chin', skin);
    tintChild(' left cheek', skin);
    tintChild(' right cheek', skin);
    tintChild(' nose', skin);
    tintChild(' nose bridge', skin);
    tintChild(' nose tip', skin);
    tintChild(' upper lip', skin);
    tintChild(' chin detail', skin);
    tintChild(' neck', skin);
    tintChild(' left ear', skin);
    tintChild(' right ear', skin);
    tintChild(' left elbow', skin);
    tintChild(' right elbow', skin);
    tintChild(' left forearm', skin);
    tintChild(' right forearm', skin);
    tintChild(' left hand', skin);
    tintChild(' right hand', skin);
    tintChild(' left lower leg', skin);
    tintChild(' right lower leg', skin);
    tintChild(' hair', player.card.appearance?.hairColor);
    tintChild(' hair fringe', player.card.appearance?.hairColor);
    tintChild(' hair volume', player.card.appearance?.hairColor);
    tintChild(' long hair back', player.card.appearance?.hairColor);
    tintChild(' left sideburn', player.card.appearance?.hairColor);
    tintChild(' right sideburn', player.card.appearance?.hairColor);
    tintChild(' moustache', player.card.appearance?.hairColor);
    tintChild(' chin beard', player.card.appearance?.hairColor);
    tintChild(' left eyebrow', player.card.appearance?.hairColor);
    tintChild(' right eyebrow', player.card.appearance?.hairColor);
    tintChild(' left boot', player.card.appearance?.bootColor);
    tintChild(' right boot', player.card.appearance?.bootColor);
    tintChild(' left boot stripe', player.card.appearance?.bootColor);
    tintChild(' right boot stripe', player.card.appearance?.bootColor);
    tintChild(' left shoulder cap', kitColour);
    tintChild(' right shoulder cap', kitColour);
    tintChild(' left sock', sockColour);
    tintChild(' right sock', sockColour);
    tintChild(' front shirt panel', isKeeper ? (player.team === 'home' ? '#92400e' : '#075985') : club.secondaryColor);
    const patternName = String(club.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const code = String(club.shortCode || club.id || '').toLowerCase();
    let pattern = 'sash';
    if (isKeeper) pattern = 'keeper';
    else if (/barcelona|atletico|inter|milan|juventus/.test(patternName)) pattern = 'stripes';
    else if (/arsenal|liverpool|manchester (united|utd)|bayern|chelsea/.test(patternName)) pattern = 'chest';
    else if (/real madrid|paris|man city|tottenham/.test(patternName)) pattern = 'shoulder';
    else {
      const hash = Array.from(code).reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7);
      pattern = ['stripes', 'sash', 'chest', 'shoulder', 'side'][hash % 5];
    }
    const patternParts = [
      [' kit vertical stripe left', 'stripes'], [' kit vertical stripe right', 'stripes'],
      [' kit centre stripe', 'stripes'], [' kit chest band', 'chest'],
      [' kit sash', 'sash'], [' kit shoulder left', 'shoulder'],
      [' kit shoulder right', 'shoulder'], [' kit side panel left', 'side'],
      [' kit side panel right', 'side'], [' kit sleeve cuff left', 'chest'],
      [' kit sleeve cuff right', 'chest'], [' kit badge', 'badge'],
    ];
    for (const [suffix, style] of patternParts) {
      const part = unit.findByName(name + suffix);
      if (part) part.enabled = style === pattern || style === 'badge';
      if (part) {
        const trimColor = isKeeper ? (player.team === 'home' ? '#facc15' : '#38bdf8') : (club.secondaryColor || '#ffffff');
        const source = part.__fcBaseMaterial || part.render?.material;
        if (source && part.render) {
          part.__fcBaseMaterial = source;
          const diffuseColor = style === 'badge' ? (isKeeper ? '#ffffff' : trimColor) : trimColor;
          const emissiveColor = isKeeper && style !== 'badge' ? trimColor : '#000000';
          part.render.material = this.getPlayerMaterialVariant(source, diffuseColor, emissiveColor);
        }
      }
    }
    const faceSeed = Array.from(player.card.id || player.card.name || name).reduce(
      (seed, character) => (Math.imul(seed, 31) + character.charCodeAt(0)) >>> 0,
      17,
    );
    const bodyWidth = 0.96 + (faceSeed % 6) * 0.016;
    const bodyHeight = 0.975 + ((faceSeed >>> 3) % 5) * 0.014;
    unit.setLocalScale(0.70 * bodyWidth, 0.70 * bodyHeight, 0.70 * bodyWidth);
    const head = unit.findByName(name + ' head');
    if (head) {
      head.setLocalScale(
        0.35 * (0.88 + (faceSeed % 7) * 0.018),
        0.43 * (1.02 + ((faceSeed >>> 4) % 6) * 0.025),
        0.32 * (0.96 + ((faceSeed >>> 7) % 4) * 0.018),
      );
    }
    const hair = unit.findByName(name + ' hair');
    const hairStyle = player.card.appearance?.hairStyle || 'short';
    const hairFringe = unit.findByName(name + ' hair fringe');
    const hairVolume = unit.findByName(name + ' hair volume');
    const longHair = unit.findByName(name + ' long hair back');
    const leftSideburn = unit.findByName(name + ' left sideburn');
    const rightSideburn = unit.findByName(name + ' right sideburn');
    const moustache = unit.findByName(name + ' moustache');
    const chinBeard = unit.findByName(name + ' chin beard');
    const facialHairStyle = faceSeed % 5;
    if (moustache) moustache.enabled = facialHairStyle === 1 || facialHairStyle === 3;
    if (chinBeard) chinBeard.enabled = facialHairStyle === 2 || facialHairStyle === 4;
    const headPivot = unit.findByName(name + ' head pivot');
    if (hairStyle === 'afro' && headPivot && !unit.__fcAfroCurls && hair?.render?.material) {
      unit.__fcAfroCurls = [];
      for (let curl = 0; curl < 18; curl += 1) {
        const angle = (curl / 18) * Math.PI * 2;
        const radius = curl % 3 === 0 ? 0.105 : 0.078;
        const curlEntity = new pc.Entity(name + ' afro curl ' + curl);
        curlEntity.addComponent('render', { type: 'sphere', material: hair.render.material });
        curlEntity.setLocalPosition(
          Math.cos(angle) * radius,
          0.13 + (curl % 4) * 0.012,
          -0.012 + Math.sin(angle) * radius * 0.82,
        );
        curlEntity.setLocalScale(0.078, 0.078, 0.078);
        headPivot.addChild(curlEntity);
        unit.__fcAfroCurls.push(curlEntity);
      }
    }
    for (const curl of unit.__fcAfroCurls || []) {
      if (hair?.render?.material) curl.render.material = hair.render.material;
      curl.enabled = hairStyle === 'afro';
    }
    if (hairFringe) hairFringe.enabled = hairStyle !== 'buzz';
    if (hairVolume) hairVolume.enabled = hairStyle === 'afro';
    if (longHair) longHair.enabled = hairStyle === 'long';
    if (leftSideburn) leftSideburn.enabled = hairStyle === 'slick' || hairStyle === 'long';
    if (rightSideburn) rightSideburn.enabled = hairStyle === 'slick' || hairStyle === 'long';
    if (hair) {
      const styleScale = {
        short: [1, 0.82, 1],
        buzz: [0.98, 0.58, 0.98],
        afro: [1.2, 1.18, 1.18],
        slick: [1.04, 0.76, 1.12],
        long: [1.04, 0.96, 1.05],
      }[player.card.appearance?.hairStyle] || [1, 0.82, 1];
      // Preserve the authored head-scale proportions and apply hairstyle shape as a multiplier.
      const baseScale = hair.__fcBaseScale || (() => {
        const scale = hair.getLocalScale();
        return [scale.x, scale.y, scale.z];
      })();
      hair.__fcBaseScale = baseScale;
      hair.setLocalScale(
        baseScale[0] * styleScale[0],
        baseScale[1] * styleScale[1],
        baseScale[2] * styleScale[2]
      );
    }
    this.preparePlayerDetailLod(player);
  }

  preparePlayerDetailLod(player) {
    const unit = player.entity;
    if (!unit) return;
    const fineDetailTokens = [
      ' eye socket', ' eye white', ' left eye', ' right eye', ' pupil',
      ' eyebrow', ' nose bridge', ' nose tip', ' nostril', ' mouth',
      ' upper lip', ' chin detail', ' left cheek', ' right cheek',
      ' left ear', ' right ear', ' afro curl ', ' hair fringe',
      ' hair volume', ' sideburn', ' moustache', ' chin beard',
      ' kit vertical stripe', ' kit centre stripe', ' kit chest band',
      ' kit sash', ' kit shoulder', ' kit side panel', ' kit sleeve cuff',
      ' kit badge', ' finger ', ' thumb', ' wrist', ' boot stripe',
      ' boot sole', ' boot stud', ' quadriceps', ' knee cap', ' calf',
    ];
    const details = [];
    const visit = (parent) => {
      for (const child of parent.children || []) {
        if (child.render && fineDetailTokens.some((token) => child.name.includes(token))) {
          child.__fcLodBaseEnabled = child.enabled !== false;
          details.push(child);
        }
        visit(child);
      }
    };
    visit(unit);
    unit.__fcLodParts = details;
    unit.__fcHighDetail = null;
  }

  updatePlayerDetailLevels(force = false) {
    if (!this.cameraEntity || !this.players.length) return;
    const cameraPosition = this.cameraEntity.getPosition();
    for (const player of this.players) {
      const unit = player.entity;
      const details = unit?.__fcLodParts;
      if (!details?.length) continue;
      const position = unit.getPosition();
      const distance = Math.hypot(
        position.x - cameraPosition.x,
        position.y - cameraPosition.y,
        position.z - cameraPosition.z,
      );
      const selected = player.team === 'home' && player.index === this.activeIndex;
      const highDetail = shouldUseHighDetailPlayer(distance, selected, this.owner === player, 34);
      if (!force && unit.__fcHighDetail === highDetail) continue;
      unit.__fcHighDetail = highDetail;
      for (const part of details) {
        part.enabled = highDetail && part.__fcLodBaseEnabled;
      }
    }
  }

  recolourKits() {
    if (!this.stadium || !this.matchConfig) return;
    const mats = this.stadium.materials;
    const home = this.matchConfig.homeClub;
    const away = this.matchConfig.awayClub;
    mats.homeKit.diffuse = hexColor(home.primaryColor);
    mats.homeKit.update();
    mats.homeShorts.diffuse = hexColor(home.shortsColor || home.secondaryColor);
    mats.homeShorts.update();
    mats.controlledKit.diffuse = hexColor(home.primaryColor);
    mats.controlledKit.update();
    mats.controlledShorts.diffuse = hexColor(home.shortsColor || home.secondaryColor);
    mats.controlledShorts.update();
    mats.awayKit.diffuse = hexColor(away.primaryColor);
    mats.awayKit.update();
    mats.awayShorts.diffuse = hexColor(away.shortsColor || away.secondaryColor);
    mats.awayShorts.update();
  }

  restartMatch(config) {
    if (!this.ready || this.disposed || !this.app || !this.stadium) return false;
    this.loadMatch(config, true);
    if (this.mode !== 'walkout' || !this.walkoutState) {
      this.failRuntime(new Error('The rematch reset did not enter the walkout state.'), 'rematch reset');
      return false;
    }
    this.app.timeScale = 1;
    this.app.autoRender = true;
    this.onResize?.();
    return true;
  }

  loadMatch(config, startImmediately = true) {
    this.matchConfig = config;
    this.stadium?.setVenue?.(config.stadiumId || 'classic');
    this.applyWeather(config.weather ?? 'sunny');
    this.stats = freshStats();
    this.matchElapsed = 0;
    this.half = 1;
    this.goalTimer = 0;
    this.walkoutRequested = Boolean(startImmediately);
    this.walkoutSkipRequested = false;
    this.walkoutState = null;
    this.bannerText = startImmediately ? 'TEAM WALKOUT' : null;
    this.bannerSubtext = startImmediately ? config.homeClub.name + '  •  ' + config.awayClub.name : null;
    this.bannerTimer = 0;
    this.mode = startImmediately ? 'walkout' : 'title';
    this.pendingReset = true;
    if (this.ready) {
      if (this.safeResetMatch() && this.walkoutRequested) this.beginWalkout();
      else this.setAppLoopActive();
    } else if (this.stadium?.walkout) {
      this.stadium.walkout.enabled = false;
    }
  }

  safeResetMatch() {
    try {
      this.resetMatch();
      return true;
    } catch (error) {
      this.failRuntime(error, 'match setup / player roster');
      return false;
    }
  }

  resetMatch() {
    if (!this.ready || !this.matchConfig || !this.stadium) return;
    this.createPlayerStates();
    this.recolourKits();
    this.activeIndex = 9;
    this.owner = this.home[this.activeIndex] || this.home[10] || null;
    this.middlePressing = false;
    this.nextSelectionIndex = null;
    this.keeperHoldElapsed = 0;
    this.aiChasers = { home: -1, away: -1 };
    this.justPressed.clear();
    this.passBufferTimer = 0;
    this.passBufferMode = null;
    this.autoSwitchCooldown = 0.25;
    this.chargingAction = null;
    this.chargeSource = null;
    this.shotCharge = 0;
    this.lastShotPowerTier = null;
    this.lastShotFinesseTier = null;
    this.lastShotWasBlitzCurler = false;
    this.lastShotPlayerName = '';
    this.ball = emptyBall();
    this.ballPickupGraceTimer = 0;
    this.ballTrailTimer = 0;
    this.ballTrailAccum = 0;
    this.ballTrailStyle = 'normal';
    this.elapsed = 0;
    this.matchElapsed = 0;
    this.half = 1;
    this.goalTimer = 0;
    this.celebrationTimer = 0;
    this.celebrationElapsed = 0;
    this.celebrationPlayer = null;
    this.celebrationTeam = null;
    this.bannerTimer = 0;
    this.bannerText = null;
    this.bannerSubtext = null;
    this.skillLabel = null;
    this.skillTimer = 0;
    this.playStyleFlash = null;
    this.playStyleFlashTimer = 0;
    this.playStyleBadgePlayer = null;
    this.playStyleBadgeTimer = 0;
    this.playStyleBadgeElement?.remove();
    this.playStyleBadgeElement = null;
    this.shotCharge = 0;
    this.chargingShot = false;
    this.heldKeys.clear();
    this.justPressed.clear();
    this.pointerPositionValid = false;
    this.mouseMoved = false;
    this.stats = freshStats();
    this.home.forEach((p, index) => this.placeAtFormation(p, index, 'home'));
    this.away.forEach((p, index) => this.placeAtFormation(p, index, 'away'));
    if (this.owner) {
      this.owner.x = -0.9;
      this.owner.z = 0;
      this.owner.entity.setPosition(this.owner.x, 0, this.owner.z);
      this.owner.facing = 0;
      this.owner.entity.setEulerAngles(0, 90, 0);
    }
    this.ball.x = this.owner ? this.owner.x + 0.72 : 0;
    this.ball.z = this.owner ? this.owner.z : 0;
    this.ball.lastTouchTeam = 'home';
    this.ball.lastTouchPlayerName = this.owner ? this.owner.card.name : '';
    this.syncBall();
    this.cameraAngle = 0;
    this.updateCamera(0.016);
    this.pushHud(true);
    this.pendingReset = false;
  }

  placeAtFormation(player, index, team) {
    const club = team === 'home' ? this.matchConfig.homeClub : this.matchConfig.awayClub;
    const slots = FORMATION_SLOTS[club.formation] || FORMATION_SLOTS['4-3-3'];
    const slot = slots[index] || slots[9];
    if (!player?.entity || typeof player.entity.setPosition !== 'function') {
      throw new TypeError(
        'Cannot place ' + team + ' player ' + (index + 1) +
        ': expected a player state containing a valid PlayCanvas entity.'
      );
    }
    const homeSideSign = this.half === 1 ? 1 : -1;
    const teamSideSign = team === 'home' ? homeSideSign : -homeSideSign;
    const rawX = slot.xNorm * (HALF_LENGTH - 3) * teamSideSign;
    player.x = teamSideSign > 0 ? Math.min(-2, rawX * 0.72) : Math.max(2, rawX * 0.72);
    player.baseX = slot.xNorm * (HALF_LENGTH - 3) * teamSideSign;
    player.baseZ = slot.zNorm * (HALF_WIDTH - 3) * teamSideSign;
    player.z = player.baseZ * 0.85;
    player.vx = 0;
    player.vz = 0;
    player.facing = teamSideSign > 0 ? 0 : Math.PI;
    player.visualYaw = teamSideSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    player.turnRate = 0;
    player.dribbleTurnRate = 0;
    player.stamina = 100;
    player.decisionTimer = 0.12 + Math.random() * 0.25;
    player.aiDecisionTimer = 0.12 + Math.random() * 0.18;
    player.aiTargetX = null;
    player.aiTargetZ = null;
    player.aiSprint = false;
    player.aiAction = 'position';
    player.aiAimCornerZ = 0;
    player.touchCooldown = 0;
    player.actionCooldown = 0;
    player.kickTimer = 0;
    player.kickDuration = 0;
    player.kickStyle = 'pass';
    player.kickFoot = Math.sin(player.stride) >= 0 ? 1 : -1;
    player.diveTimer = 0;
    player.tackleTimer = 0;
    player.skillTimer = 0;
    player.skillKind = null;
    player.stumbleTimer = 0;
    player.diveSide = 1;
    player.diveForward = 1;
    player.diveReach = 1;
    player.diveDuration = 0.92;
    player.entity.setPosition(player.x, 0, player.z);
    player.entity.setEulerAngles(0, teamSideSign > 0 ? 90 : -90, 0);
  }

  beginWalkout() {
    if (!this.ready || !this.stadium?.walkout || !this.home.length || !this.away.length) return;
    this.mode = 'walkout';
    this.setAppLoopActive();
    this.walkoutRequested = true;
    this.walkoutState = { elapsed: 0, duration: 17.5 };
    this.stadium.walkout.enabled = true;
    if (this.stadium?.aimMarker) this.stadium.aimMarker.enabled = false;
    for (const player of this.players) {
      const indicators = player.entity?.__fcIndicators;
      if (indicators) {
        indicators.selected.enabled = false;
        indicators.possession.enabled = false;
        indicators.next.enabled = false;
      }
      const laneX = player.team === 'home' ? -3.7 : 3.7;
      const queueZ = 58 + player.index * 2.65;
      player.x = laneX;
      player.z = queueZ;
      player.vx = 0;
      player.vz = -3.8;
      player.facing = -Math.PI / 2;
      player.visualYaw = Math.PI;
      player.turnRate = 0;
      player.stride = player.index * 0.41;
      player.entity.setPosition(laneX, 0, queueZ);
      player.entity.setEulerAngles(0, 180, 0);
      animatePlayerUnit(player.entity, player.stride, 0.8, 'walkout');
    }

    const current = this.cameraEntity.getPosition();
    this.cameraEntity.setPosition(current.x || 0, 3.8, 82);
    this.cameraEntity.lookAt(new pc.Vec3(0, 2.0, 38));
    if (this.walkoutSkipRequested) {
      this.finishWalkout();
      return;
    }
    this.callbacks.onHudUpdate?.({
      clockMinutes: 0, half: 1, homeGoals: 0, awayGoals: 0,
      activePlayerName: 'TEAM WALKOUT', activePlayerNumber: 0,
      activePlayerPos: 'MATCH INTRO', activePlayerOvr: 0,
      activePlayerLevel: 0, activePlayStyles: [], activePlayStyleFlash: null,
      activeStamina: 100, shotPower: 0, finesseActive: false,
      powerShotActive: false, activeSkillLabel: null,
      bannerText: 'TEAM WALKOUT', bannerSubtext: this.matchConfig.homeClub.name + '  •  ' + this.matchConfig.awayClub.name,
      radarDots: [], ballNormX: 0, ballNormZ: 0, homePossessionPct: 50,
    });
  }

  updateWalkout(dt) {
    if (!this.walkoutState || !this.stadium?.walkout) return;
    this.walkoutState.elapsed += dt;
    const elapsed = this.walkoutState.elapsed;
    for (const player of this.players) {
      const laneX = player.team === 'home' ? -3.7 : 3.7;
      const initialZ = 58 + player.index * 2.65;
      const walkElapsed = Math.max(0, elapsed - player.index * 0.14);
      const movingZ = Math.max(32, initialZ - walkElapsed * 4.35);
      const exitBlend = clamp((42 - movingZ) / 10, 0, 1);
      const targetX = player.team === 'home'
        ? -13 + player.index * 2.6
        : 13 - player.index * 2.6;
      const targetZ = player.team === 'home' ? 23.5 : 29;
      const previousX = player.x;
      const previousZ = player.z;
      player.x = laneX + (targetX - laneX) * exitBlend;
      player.z = movingZ + (targetZ - movingZ) * exitBlend;
      player.vx = (player.x - previousX) / Math.max(0.001, dt);
      player.vz = (player.z - previousZ) / Math.max(0.001, dt);
      player.facing = -Math.PI / 2;
      player.visualYaw = Math.PI;
      player.entity.setPosition(player.x, 0, player.z);
      player.entity.setEulerAngles(0, 180, 0);
      const hasReachedLineup = movingZ <= 32.01 && exitBlend >= 0.999;
      animatePlayerUnit(
        player.entity,
        elapsed * 3.8 + player.index * 0.38,
        hasReachedLineup ? 0.12 : 0.82,
        hasReachedLineup ? 'lineup' : 'walkout'
      );
    }
    this.updateWalkoutCamera(dt, elapsed);
    if (elapsed >= this.walkoutState.duration) this.finishWalkout();
  }

  updateWalkoutCamera(dt, elapsed) {
    if (!this.cameraEntity) return;
    let targetPosition;
    let lookAt;
    if (elapsed < 4.2) {
      targetPosition = new pc.Vec3(0, 3.8, 82 - elapsed * 0.7);
      lookAt = new pc.Vec3(0, 2.1, 36);
    } else if (elapsed < 10.8) {
      targetPosition = new pc.Vec3(0, 6.5, 53 - (elapsed - 4.2) * 0.75);
      lookAt = new pc.Vec3(0, 1.7, 27);
    } else {
      targetPosition = new pc.Vec3(-25, 19, 48);
      lookAt = new pc.Vec3(0, 1.4, 25);
    }
    const current = this.cameraEntity.getPosition();
    this.cameraEntity.setPosition(
      damp(current.x, targetPosition.x, 2.2, dt),
      damp(current.y, targetPosition.y, 2.2, dt),
      damp(current.z, targetPosition.z, 2.2, dt)
    );
    this.cameraEntity.lookAt(lookAt);
  }

  finishWalkout() {
    if (!this.walkoutState) return;
    this.walkoutState = null;
    this.walkoutRequested = false;
    this.walkoutSkipRequested = false;
    if (this.stadium?.walkout) this.stadium.walkout.enabled = false;
    this.mode = 'playing';
    this.matchElapsed = 0;
    this.resetMatch();
    this.bannerText = 'KICK OFF';
    this.bannerSubtext = this.matchConfig.homeClub.name + ' vs ' + this.matchConfig.awayClub.name;
    this.bannerTimer = 1.35;
    this.updateCamera(0.016);
    this.pushHud(true);
    this.callbacks.onWalkoutComplete?.();
  }

  skipWalkout() {
    if (this.mode !== 'walkout') return;
    if (!this.walkoutState) {
      this.walkoutSkipRequested = true;
      return;
    }
    this.finishWalkout();
  }

  setAppLoopActive() {
    if (!this.app || !this.ready || this.disposed) return;
    const policy = getMatchLoopPolicy(this.mode);
    this.app.timeScale = policy.simulation ? 1 : 0;
    // Keep the frozen stadium visible while the pause menu is open.
    this.app.autoRender = policy.render;
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'playing' && this.pendingReset && this.ready) this.safeResetMatch();
    if (!this.app || !this.ready || this.disposed) return;
    if (mode === 'playing' || mode === 'walkout') this.onResize();
    this.setAppLoopActive();
  }

  setCameraPreset(preset) {
    this.cameraPreset = preset;
    this.updateCamera(0.016);
  }

  updateKeyBindings(bindings) {
    this.keyBindings = { ...bindings };
  }

  teamAttackSign(team) {
    const homeSign = this.half === 1 ? 1 : -1;
    return team === 'home' ? homeSign : -homeSign;
  }

  currentUser() {
    return this.home[this.activeIndex] || this.home[9] || null;
  }

  pointerToPitch(event = null) {
    if (event && Number.isFinite(event.clientX) && Number.isFinite(event.clientY)) {
      this.pointerClientX = event.clientX;
      this.pointerClientY = event.clientY;
      this.pointerPositionValid = true;
    }
    if (!this.pointerPositionValid || !this.cameraEntity?.camera) return;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // screenToWorld uses CSS pixels relative to the canvas top-left. Re-project
    // the stored pointer each frame because the broadcast camera moves during play.
    const sx = this.pointerClientX - rect.left;
    const sy = this.pointerClientY - rect.top;
    const near = new pc.Vec3();
    const far = new pc.Vec3();
    this.cameraEntity.camera.screenToWorld(sx, sy, 0.1, near);
    this.cameraEntity.camera.screenToWorld(sx, sy, 200, far);
    const dy = far.y - near.y;
    if (Math.abs(dy) < 0.0001) return;
    const t = -near.y / dy;
    if (t < 0) return;
    this.mouseTarget.x = near.x + (far.x - near.x) * t;
    this.mouseTarget.z = near.z + (far.z - near.z) * t;
    this.mouseTarget.x = clamp(this.mouseTarget.x, -HALF_LENGTH + 1, HALF_LENGTH - 1);
    this.mouseTarget.z = clamp(this.mouseTarget.z, -HALF_WIDTH + 1, HALF_WIDTH - 1);
    this.mouseTarget.valid = true;
    this.mouseMoved = true;
  }

  handlePointerMove(event) {
    if (this.mode !== 'playing') return;
    this.pointerToPitch(event);
  }

  requestPass(type = 'pass') {
    this.passBufferMode = type;
    this.passBufferTimer = 0.24;
  }

  beginCharge(mode, source) {
    if (this.chargingAction) return;
    this.chargingAction = mode;
    this.chargeSource = source;
    this.shotCharge = mode === 'power' ? 0.22 : mode === 'finesse' ? 0.18 : 0.16;
  }

  finishCharge(source) {
    if (!this.chargingAction || this.chargeSource !== source) return;
    const mode = this.chargingAction;
    const power = this.shotCharge;
    const user = this.currentUser();
    if (['pass', 'through', 'lob', 'finesse-pass', 'finesse-through', 'finesse-lob'].includes(mode)) {
      if (user && (this.owner === user || this.canUserPlayBall(user))) this.executePass(user, mode, power);
    } else if (user && (this.owner === user || this.canUserPlayBall(user))) {
      this.executeShot(user, power, mode === 'shoot' ? 'normal' : mode);
    }
    this.chargingAction = null;
    this.chargeSource = null;
    this.shotCharge = 0;
  }

  canUserPlayBall(user) {
    return Boolean(
      user &&
      (!this.owner || this.owner === user) &&
      Math.hypot(this.ball.x - user.x, this.ball.z - user.z) < 2.85 + (
        getPlayStyleTier(user.card.playstyles || [], 'aerial_threat') === 'gold_plus' ? 0.70 :
        getPlayStyleTier(user.card.playstyles || [], 'aerial_threat') === 'gold' ? 0.45 :
        getPlayStyleTier(user.card.playstyles || [], 'aerial_threat') === 'silver' ? 0.25 : 0
      ) &&
      this.ball.y < 2.05 + (
        getPlayStyleTier(user.card.playstyles || [], 'aerial_threat') === 'gold_plus' ? 0.70 :
        getPlayStyleTier(user.card.playstyles || [], 'aerial_threat') === 'gold' ? 0.45 :
        getPlayStyleTier(user.card.playstyles || [], 'aerial_threat') === 'silver' ? 0.25 : 0
      )
    );
  }

  handlePointerDown(event) {
    if (this.mode !== 'playing') return;
    if (event.button === 1 || event.button === 2) event.preventDefault();
    this.canvas.focus();
    this.pointerToPitch(event);

    if (event.button === 1) {
      this.middlePressing = true;
      return;
    }
    if (!this.keyBindings.mouseClickPassShoot) return;

    const user = this.currentUser();
    if (event.button === 0) {
      if (this.owner && this.owner.team === 'away') {
        this.justPressed.add('__MOUSE_LUNGE__');
        return;
      }
      const baseType = this.heldKeys.has(this.keyBindings.lobCross)
        ? 'lob'
        : this.heldKeys.has(this.keyBindings.throughBall) ? 'through' : 'pass';
      const type = this.heldKeys.has(this.keyBindings.finesseMod) ? 'finesse-' + baseType : baseType;
      if (this.chargingAction === 'finesse' && this.chargeSource === 'key') {
        this.chargingAction = type.startsWith('finesse-') ? type : 'finesse-' + baseType;
        this.chargeSource = 'mouse-left';
      } else if (user && (this.owner === user || this.canUserPlayBall(user))) this.beginCharge(type, 'mouse-left');
      else this.requestPass(type);
      return;
    }

    if (event.button === 2) {
      if (user && (this.owner === user || this.canUserPlayBall(user))) {
        const mode = this.heldKeys.has(this.keyBindings.powerShotMod)
          ? 'power'
          : this.heldKeys.has(this.keyBindings.finesseMod) ? 'finesse' : 'shoot';
        this.beginCharge(mode, 'mouse-right');
      } else {
        this.justPressed.add('__MOUSE_LUNGE__');
      }
    }
  }

  handlePointerUp(event) {
    if (event.type === 'pointercancel') {
      this.middlePressing = false;
      if (this.chargeSource === 'mouse-left' || this.chargeSource === 'mouse-right') {
        this.chargingAction = null;
        this.chargeSource = null;
        this.shotCharge = 0;
      }
      return;
    }
    if (event.button === 1) this.middlePressing = false;
    if (event.button === 0 && this.keyBindings.mouseClickPassShoot) this.finishCharge('mouse-left');
    if (event.button === 2 && this.keyBindings.mouseClickPassShoot) this.finishCharge('mouse-right');
  }

  handleKeyDown(event) {
    const code = event.code;
    if (this.mode === 'playing' && (code === 'Escape' || code === 'KeyP')) {
      event.preventDefault();
      this.callbacks.onPauseToggle();
      return;
    }
    if (this.mode !== 'playing') return;

    if (
      code === 'Space' || code === 'Tab' ||
      code === this.keyBindings.moveUp || code === this.keyBindings.moveDown ||
      code === this.keyBindings.moveLeft || code === this.keyBindings.moveRight ||
      code === this.keyBindings.switchPlayer
    ) event.preventDefault();

    if (!this.heldKeys.has(code)) this.justPressed.add(code);
    this.heldKeys.add(code);
    if (event.repeat) return;

    const kb = this.keyBindings;
    const user = this.currentUser();

    if (code === kb.switchPlayer || code === 'Tab') this.switchPlayer();
    if (code === kb.pass) {
      const type = this.heldKeys.has(kb.finesseMod) ? 'finesse-pass' : 'pass';
      if (this.chargingAction === 'finesse' && this.chargeSource === 'key') this.chargingAction = 'finesse-pass';
      else if (user && (this.owner === user || this.canUserPlayBall(user))) this.beginCharge(type, 'key');
      else this.requestPass(type);
    }
    if (code === kb.throughBall) {
      const type = this.heldKeys.has(kb.finesseMod) ? 'finesse-through' : 'through';
      if (this.chargingAction === 'finesse' && this.chargeSource === 'key') this.chargingAction = 'finesse-through';
      else if (user && (this.owner === user || this.canUserPlayBall(user))) this.beginCharge(type, 'key');
      else this.requestPass(type);
    }

    if (code === kb.shoot) {
      const mode = this.heldKeys.has(kb.powerShotMod)
        ? 'power'
        : this.heldKeys.has(kb.finesseMod) ? 'finesse' : 'shoot';
      this.beginCharge(mode, 'key');
    } else if (code === kb.finesseMod && this.chargingAction === 'shoot' && ['key', 'mouse-right'].includes(this.chargeSource)) {
      this.chargingAction = 'finesse';
    } else if (code === kb.finesseMod && ['pass', 'through', 'lob'].includes(this.chargingAction)) {
      this.chargingAction = 'finesse-' + this.chargingAction;
    } else if (code === kb.finesseMod && user && (this.owner === user || this.canUserPlayBall(user))) {
      this.beginCharge('finesse', 'key');
    } else if (code === kb.powerShotMod && user && (this.owner === user || this.canUserPlayBall(user))) {
      this.beginCharge('power', 'key');
    } else if (code === kb.lobCross) {
      const type = this.heldKeys.has(kb.finesseMod) ? 'finesse-lob' : 'lob';
      if (this.chargingAction === 'finesse' && this.chargeSource === 'key') this.chargingAction = 'finesse-lob';
      else this.beginCharge(type, 'key');
    }

    if (code === kb.tackle) {
      if (this.owner === user) this.shielding = true;
      else this.justPressed.add(kb.tackle);
    }
    if (code === kb.skillBallRoll) this.performSkill('ballroll');
    if (code === kb.skillStepover) this.performSkill('stepover');
    if (code === kb.skillRoulette) this.performSkill('roulette');
    if (code === kb.skillElastico) this.performSkill('elastico');
  }

  handleKeyUp(event) {
    const code = event.code;
    this.heldKeys.delete(code);
    if (code === this.keyBindings.tackle) {
      this.shielding = false;
      this.justPressed.add('__SHIELD_RELEASE__');
    }
    if (this.mode !== 'playing' || this.chargeSource !== 'key') return;
    const mode = this.chargingAction;
    if (!mode) return;

    // Releasing the finesse modifier while the pass key remains held changes it back
    // to a standard delivery; releasing the pass key performs the charged action.
    if (code === this.keyBindings.finesseMod && mode.startsWith('finesse-')) {
      const baseType = mode.slice('finesse-'.length);
      const keyForType = baseType === 'through'
        ? this.keyBindings.throughBall
        : baseType === 'lob' ? this.keyBindings.lobCross : this.keyBindings.pass;
      if (this.heldKeys.has(keyForType)) this.chargingAction = baseType;
      else this.finishCharge('key');
      return;
    }

    const isPass = ['pass', 'through', 'lob', 'finesse-pass', 'finesse-through', 'finesse-lob'].includes(mode);
    const basePassType = mode.replace('finesse-', '');
    const passKey = basePassType === 'through'
      ? this.keyBindings.throughBall
      : basePassType === 'lob' ? this.keyBindings.lobCross : this.keyBindings.pass;
    const shouldFinishShot =
      (code === this.keyBindings.shoot && ['shoot', 'finesse', 'power'].includes(mode)) ||
      (code === this.keyBindings.finesseMod && mode === 'finesse') ||
      (code === this.keyBindings.powerShotMod && mode === 'power');
    if (shouldFinishShot || (isPass && code === passKey)) this.finishCharge('key');
  }

  shotMode() {
    if (this.heldKeys.has(this.keyBindings.powerShotMod)) return 'power';
    if (this.heldKeys.has(this.keyBindings.finesseMod)) return 'finesse';
    return 'normal';
  }

  switchPlayer() {
    const user = this.currentUser();
    if (!user) return;
    let inputX = 0;
    let inputZ = 0;
    inputX = (this.heldKeys.has(this.keyBindings.moveRight) ? 1 : 0) -
      (this.heldKeys.has(this.keyBindings.moveLeft) ? 1 : 0);
    inputZ = (this.heldKeys.has(this.keyBindings.moveDown) ? 1 : 0) -
      (this.heldKeys.has(this.keyBindings.moveUp) ? 1 : 0);
    if (this.cameraPreset === 'pro') {
      const forward = -inputZ;
      const strafe = inputX;
      inputX = forward;
      inputZ = strafe;
    }
    if (Math.hypot(inputX, inputZ) <= 0.1 &&
        this.keyBindings.mouseMoveEnabled && this.keyBindings.mouseAimEnabled &&
        this.mouseTarget.valid && this.mouseMoved) {
      inputX = this.mouseTarget.x - user.x;
      inputZ = this.mouseTarget.z - user.z;
    }
    const target = computeBestSwitchTarget(
      this.activeIndex, user.x, user.z, this.ball.x, this.ball.z,
      this.ball.vx, this.ball.vz, -this.teamAttackSign('home') * HALF_LENGTH,
      inputX, inputZ, this.home.map((p) => ({ index: p.index, x: p.x, z: p.z }))
    );
    this.activeIndex = target;
  }

  performSkill(kind) {
    const user = this.currentUser();
    if (!user || this.owner !== user || Math.hypot(this.ball.x - user.x, this.ball.z - user.z) > 2.3) return;
    const direction = kind === 'ballroll'
      ? { x: -Math.sin(user.facing), z: Math.cos(user.facing) }
      : kind === 'roulette'
        ? { x: Math.cos(user.facing + 0.95), z: Math.sin(user.facing + 0.95) }
        : kind === 'elastico'
          ? { x: Math.cos(user.facing + 0.68), z: Math.sin(user.facing + 0.68) }
          : { x: Math.cos(user.facing), z: Math.sin(user.facing) };
    const boost = kind === 'roulette' ? 7.2 : kind === 'ballroll' ? 4.2 : 6.1;
    user.vx = direction.x * boost;
    user.vz = direction.z * boost;
    user.x = clamp(user.x + direction.x * 0.32, -HALF_LENGTH + 1, HALF_LENGTH - 1);
    user.z = clamp(user.z + direction.z * 0.32, -HALF_WIDTH + 1, HALF_WIDTH - 1);
    user.facing = Math.atan2(direction.z, direction.x);
    const jogaTier = getPlayStyleTier(user.card.playstyles || [], 'joga_bonito');
    const jogaBurstTier = jogaTier === 'gold_plus' ? 0.14 : jogaTier === 'gold' ? 0.09 : jogaTier === 'silver' ? 0.04 : 0;
    user.actionCooldown = Math.max(0.36, 0.55 - jogaBurstTier * 0.75);
    user.skillTimer = 0.62 + jogaBurstTier;
    user.skillKind = kind;
    user.skillDir = Math.random() > 0.5 ? 1 : -1;
    this.skillLabel = kind.toUpperCase();
    this.skillTimer = 0.8;
    const technicalTier = getPlayStyleTier(user.card.playstyles || [], 'technical');
    if (technicalTier) this.triggerPlayStyleFlash('TECHNICAL', technicalTier, '#ec4899', 'technical', user);
    if (jogaTier) this.triggerPlayStyleFlash('JOGA BONITO', jogaTier, '#22d3a6', 'joga_bonito', user);
  }

  updatePlayerFacing(player, target, dt, movingSpeed = 0) {
    let desiredFacing = player.facing;
    if (target) {
      const dx = target.x - player.x;
      const dz = target.z - player.z;
      if (Math.hypot(dx, dz) > 0.15) desiredFacing = Math.atan2(dz, dx);
      else if (movingSpeed > 0.18) desiredFacing = Math.atan2(player.vz, player.vx);
    } else if (movingSpeed > 0.18) {
      desiredFacing = Math.atan2(player.vz, player.vx);
    }

    let facingDelta = desiredFacing - player.facing;
    while (facingDelta > Math.PI) facingDelta -= Math.PI * 2;
    while (facingDelta < -Math.PI) facingDelta += Math.PI * 2;

    // Players must plant, decelerate and rotate through their hips instead of snapping
    // instantly toward a new target. Sprinting reduces the available turn rate.
    const agility = clamp((player.card.stats.dri || 70) / 100, 0.45, 1.05);
    const silkTier = getPlayStyleTier(player.card.playstyles || [], 'silk_touch');
    const silkTurn = this.owner === player
      ? silkTier === 'gold_plus' ? 1.18 : silkTier === 'gold' ? 1.12 : silkTier === 'silver' ? 1.06 : 1
      : 1;
    const speedPenalty = movingSpeed > 6 ? 0.62 : movingSpeed > 4.2 ? 0.78 : 1;
    const maxTurnRate = (2.15 + agility * 1.25) * speedPenalty * silkTurn;
    const appliedFacingStep = clamp(facingDelta, -maxTurnRate * dt, maxTurnRate * dt);
    player.facing += appliedFacingStep;
    // Keep a smoothed physical yaw rate for the inside-foot dribble controller.
    player.dribbleTurnRate = damp(
      player.dribbleTurnRate || 0,
      appliedFacingStep / Math.max(0.001, dt),
      9.5,
      dt
    );

    const targetYaw = Math.atan2(Math.cos(player.facing), Math.sin(player.facing));
    let angleDiff = targetYaw - player.visualYaw;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    player.visualYaw += angleDiff * (1 - Math.exp(-6.2 * dt));
    const desiredTurnRate = clamp(angleDiff * 0.24 * (movingSpeed / 6.5), -0.20, 0.20);
    player.turnRate = damp(player.turnRate, desiredTurnRate, 5.8, dt);
    player.entity.__turnRate = player.turnRate;
    player.entity.setEulerAngles(0, player.visualYaw * (180 / Math.PI), 0);
  }

  movePlayer(player, targetX, targetZ, sprint, dt, faceTarget = null, inputThrottle = 1) {
    const dx = targetX - player.x;
    const dz = targetZ - player.z;
    const distance = Math.hypot(dx, dz);
    const pace = player.card.stats.pac || 75;
    const rapidTier = getPlayStyleTier(player.card.playstyles || [], 'rapid');
    const quickstepTier = getPlayStyleTier(player.card.playstyles || [], 'quickstep');
    const relentlessTier = getPlayStyleTier(player.card.playstyles || [], 'relentless');
    const islandTier = getPlayStyleTier(player.card.playstyles || [], 'island_engine');
    const jogaTier = getPlayStyleTier(player.card.playstyles || [], 'joga_bonito');
    const shadowHuntTier = getPlayStyleTier(player.card.playstyles || [], 'shadow_hunt');
    const opponentHasPossession = this.owner
      ? this.owner.team !== player.team
      : this.ball.lastTouchTeam !== player.team;
    const isDefensiveChaser = opponentHasPossession &&
      (player === this.currentUser() || player.__isBallChaser === true);
    const sprinting = sprint && player.stamina > 8;

    const rapidMultiplier =
      rapidTier === 'gold_plus' ? 1.12 :
      rapidTier === 'gold' ? 1.08 :
      rapidTier === 'silver' ? 1.04 : 1;
    const quickstepMultiplier =
      sprinting && quickstepTier === 'gold_plus' ? 1.09 :
      sprinting && quickstepTier === 'gold' ? 1.06 :
      sprinting && quickstepTier === 'silver' ? 1.03 : 1;
    const fatigueMultiplier = player.stamina < 15 ? 0.86 : player.stamina < 35 ? 0.93 : 1;
    const paceFactor = clamp(pace / 100, 0.45, 1.05);

    // Football locomotion has a planted acceleration phase, controlled turning and
    // decisive braking. The feet must keep pace with the body's ground speed.
    const islandPace = sprinting
      ? islandTier === 'gold_plus' ? 1.06 : islandTier === 'gold' ? 1.04 : islandTier === 'silver' ? 1.02 : 1
      : 1;
    const shadowHuntMultiplier = isDefensiveChaser && sprinting
      ? shadowHuntTier === 'gold_plus' ? 1.15
        : shadowHuntTier === 'gold' ? 1.10
          : shadowHuntTier === 'silver' ? 1.06 : 1
      : 1;
    const shadowAccelerationMultiplier = isDefensiveChaser && sprinting
      ? shadowHuntTier === 'gold_plus' ? 1.08
        : shadowHuntTier === 'gold' ? 1.05
          : shadowHuntTier === 'silver' ? 1.02 : 1
      : 1;
    let maxSpeed = (4.10 + paceFactor * 1.45) *
      (sprinting ? 1.40 * rapidMultiplier * quickstepMultiplier * islandPace * shadowHuntMultiplier : 1) *
      fatigueMultiplier * clamp(inputThrottle, 0, 1);
    if (player === this.currentUser() && this.shielding) maxSpeed *= 0.72;
    if (player.index === 0) {
      const rushTier = getPlayStyleTier(player.card.playstyles || [], 'rush_out');
      const rushMultiplier = rushTier === 'gold_plus' ? 1.30 : rushTier === 'gold' ? 1.20 : rushTier === 'silver' ? 1.10 : 1;
      maxSpeed = Math.min(maxSpeed * 0.78 * rushMultiplier, 5.35 * rushMultiplier);
    }
    if (player.stumbleTimer > 0) maxSpeed *= 0.34;
    if (player.skillTimer > 0 && player.skillKind) {
      const skillMultiplier = player.skillKind === 'roulette' ? 1.16
        : player.skillKind === 'elastico' ? 1.12
          : player.skillKind === 'stepover' ? 1.08 : 1.04;
      const jogaBurst = jogaTier === 'gold_plus' ? 1.13 : jogaTier === 'gold' ? 1.08 : jogaTier === 'silver' ? 1.04 : 1;
      maxSpeed *= skillMultiplier * jogaBurst;
    }

    // Stop inside the remaining distance using a kinematic braking envelope rather
    // than the old distance*3.8 shortcut which made direction changes arcade-snappy.
    const brakingAcceleration = sprinting ? 8.2 : 9.0;
    const targetSpeed = distance < 0.08
      ? 0
      : computeBrakingLimitedSpeed(maxSpeed, distance, brakingAcceleration);
    const desiredX = distance > 0.001 ? (dx / distance) * targetSpeed : 0;
    const desiredZ = distance > 0.001 ? (dz / distance) * targetSpeed : 0;

    // When the requested direction changes sharply, plant and shed lateral momentum
    // before accelerating into the new run line. This removes the ice-skate drift.
    const currentSpeed = Math.hypot(player.vx, player.vz);
    const headingDot = currentSpeed > 0.4 && distance > 0.1
      ? (player.vx * dx + player.vz * dz) / (currentSpeed * distance)
      : 1;
    const sharpDirectionChange = headingDot < 0.38 && currentSpeed > 1.0;
    const isBraking = targetSpeed < currentSpeed - 0.08 || sharpDirectionChange;
    const maxAcceleration = (isBraking
      ? sharpDirectionChange ? 10.2 : 8.6
      : sprinting ? 5.15 : 6.0) * shadowAccelerationMultiplier;
    const accelerated = computeAcceleratedVelocity(
      player.vx, player.vz, desiredX, desiredZ, maxAcceleration, dt
    );
    player.vx = accelerated.vx;
    player.vz = accelerated.vz;

    player.x = clamp(player.x + player.vx * dt, -HALF_LENGTH - 2.5, HALF_LENGTH + 2.5);
    player.z = clamp(player.z + player.vz * dt, -HALF_WIDTH - 2.5, HALF_WIDTH + 2.5);

    const moving = Math.hypot(player.vx, player.vz);
    this.updatePlayerFacing(player, faceTarget, dt, moving);

    // Match the main-branch cadence: cadence rises only with sprint speed, not
    // at a fixed treadmill rate when the player is jogging or changing direction.
    const sprintFactor = clamp((moving - 5.8) / 3.6, 0, 1);
    player.stride += moving * dt * (2.05 + sprintFactor * 0.62);
    // Keep the root planted on the turf: the hips, knees and ankles create the
    // running lift locally, instead of bouncing the whole footballer above the grass.
    let visualX = player.x;
    let visualY = 0;
    let visualZ = player.z;
    if (player.diveTimer > 0) {
      const progress = clamp(1 - player.diveTimer / Math.max(0.01, player.diveDuration), 0, 1);
      const envelope = Math.sin(Math.PI * progress);
      const rightX = Math.cos(player.visualYaw);
      const rightZ = -Math.sin(player.visualYaw);
      const forwardX = Math.sin(player.visualYaw);
      const forwardZ = Math.cos(player.visualYaw);
      const lateralReach = player.diveSide * player.diveReach * 0.72 * envelope;
      const forwardReach = player.diveForward * 0.16 * envelope;
      visualX += rightX * lateralReach + forwardX * forwardReach;
      visualZ += rightZ * lateralReach + forwardZ * forwardReach;
      visualY = 0.025 + envelope * 0.12;
    }
    player.entity.setPosition(visualX, visualY, visualZ);
    const locomotionAction = moving < 0.35 ? 'idle'
      : moving < 2.8 ? 'walk'
        : moving < 5.9 ? 'jog'
          : 'sprint';
    const action = player.diveTimer > 0
      ? 'dive'
      : player.stumbleTimer > 0
        ? 'stumble'
        : player.tackleTimer > 0
          ? 'tackle'
          : player.kickTimer > 0
            ? 'kick'
            : player.skillTimer > 0
              ? 'skill'
              : this.owner === player && moving > 0.35
                ? 'dribble'
                : locomotionAction;
    const actionPhase = player.diveTimer > 0
      ? clamp(1 - player.diveTimer / Math.max(0.01, player.diveDuration), 0, 1)
      : player.kickTimer > 0
        ? clamp(1 - player.kickTimer / Math.max(0.01, player.kickDuration), 0, 1)
        : player.stride;
    animatePlayerUnit(
      player.entity,
      actionPhase,
      clamp(moving / Math.max(0.1, maxSpeed), 0, 1),
      action,
      player.diveSide,
      {
        progress: actionPhase,
        foot: player.kickFoot,
        style: player.kickStyle,
        diveForward: player.diveForward,
        diveReach: player.diveReach,
        speed: moving,
      }
    );

    const relentlessRecovery =
      relentlessTier === 'gold_plus' ? 2.5 :
      relentlessTier === 'gold' ? 1.85 :
      relentlessTier === 'silver' ? 1.4 : 1;
    const relentlessDrain =
      relentlessTier === 'gold_plus' ? 0.25 :
      relentlessTier === 'gold' ? 0.45 :
      relentlessTier === 'silver' ? 0.68 : 1;
    const rapidDrain =
      rapidTier === 'gold_plus' ? 0.38 :
      rapidTier === 'gold' ? 0.55 :
      rapidTier === 'silver' ? 0.72 : 1;
    const islandDrain =
      islandTier === 'gold_plus' ? 0.68 :
      islandTier === 'gold' ? 0.80 :
      islandTier === 'silver' ? 0.88 : 1;
    if (sprinting && moving > 4) {
      player.stamina = Math.max(0, player.stamina - dt * 9.2 * rapidDrain * relentlessDrain * islandDrain);
    } else {
      const recovery = 8.5 + ((player.card.stats.phy || 60) / 100) * 3.5;
      player.stamina = Math.min(100, player.stamina + dt * recovery * relentlessRecovery);
    }

    player.actionCooldown = Math.max(0, player.actionCooldown - dt);
    player.kickTimer = Math.max(0, player.kickTimer - dt);
    player.diveTimer = Math.max(0, player.diveTimer - dt);
    player.tackleTimer = Math.max(0, player.tackleTimer - dt);
    player.skillTimer = Math.max(0, player.skillTimer - dt);
    player.stumbleTimer = Math.max(0, player.stumbleTimer - dt);
  }

  nearestToBall(players, exclude = null) {
    let best = null;
    let bestDistance = Infinity;
    for (const player of players) {
      if (player === exclude || player.index === 0) continue;
      const distance = Math.hypot(player.x - this.ball.x, player.z - this.ball.z);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = player;
      }
    }
    return best;
  }

  nearestOpponent(player) {
    const opponents = player.team === 'home' ? this.away : this.home;
    let best = null;
    let distance = Infinity;
    for (const other of opponents) {
      const d = Math.hypot(other.x - player.x, other.z - player.z);
      if (d < distance) { distance = d; best = other; }
    }
    return { player: best, distance };
  }

  resolvePlayerCollisions() {
    // PHY-weighted body separation prevents players from occupying the same space.
    for (let i = 0; i < this.players.length; i += 1) {
      for (let j = i + 1; j < this.players.length; j += 1) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distance = Math.hypot(dx, dz);
        if (distance < 0.001 || distance >= 0.84) continue;

        const strengthA = Math.max(30, a.card.stats.phy || 60);
        const strengthB = Math.max(30, b.card.stats.phy || 60);
        const total = strengthA + strengthB;
        const penetration = 0.84 - distance;
        const nx = dx / distance;
        const nz = dz / distance;
        const shareA = strengthB / total;
        const shareB = strengthA / total;

        a.x = clamp(a.x - nx * penetration * shareA, -HALF_LENGTH - 2.5, HALF_LENGTH + 2.5);
        a.z = clamp(a.z - nz * penetration * shareA, -HALF_WIDTH - 2.5, HALF_WIDTH + 2.5);
        b.x = clamp(b.x + nx * penetration * shareB, -HALF_LENGTH - 2.5, HALF_LENGTH + 2.5);
        b.z = clamp(b.z + nz * penetration * shareB, -HALF_WIDTH - 2.5, HALF_WIDTH + 2.5);

        const relativeNormalSpeed = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (relativeNormalSpeed < 0) {
          const impulse = -relativeNormalSpeed * 0.42;
          a.vx -= nx * impulse * shareA;
          a.vz -= nz * impulse * shareA;
          b.vx += nx * impulse * shareB;
          b.vz += nz * impulse * shareB;
        }
        const aSpeed = Math.hypot(a.vx, a.vz);
        const bSpeed = Math.hypot(b.vx, b.vz);
        // Collision separation adjusts ground-plane coordinates only. Never reapply
        // stride lift to the whole character after movePlayer has planted the root.
        if (a.diveTimer <= 0) a.entity.setPosition(a.x, 0, a.z);
        if (b.diveTimer <= 0) b.entity.setPosition(b.x, 0, b.z);
      }
    }
  }

  triggerKickAnimation(player, duration, style, strikingFoot = null) {
    if (!player) return;
    player.kickTimer = duration;
    player.kickDuration = duration;
    player.kickStyle = style;
    player.kickFoot = strikingFoot
      ? (strikingFoot === 'left' ? -1 : 1)
      : Math.sin(player.stride) >= 0 ? 1 : -1;
    const impactStrength = style === 'shot' ? 0.9 : style === 'clear' ? 0.82 : style === 'lob' ? 0.68 : 0.48;
    this.triggerBallImpact(impactStrength);
  }

  triggerBallImpact(strength = 0.5) {
    this.ballImpactTimer = 0.18;
    this.ballImpactStrength = Math.max(this.ballImpactStrength, clamp(strength, 0, 1));
  }

  updateBallImpact(dt) {
    if (!this.stadium?.ball) return;
    this.ballImpactTimer = Math.max(0, this.ballImpactTimer - dt);
    const progress = 1 - this.ballImpactTimer / 0.18;
    const pulse = this.ballImpactTimer > 0
      ? Math.sin(Math.PI * clamp(progress, 0, 1)) * this.ballImpactStrength
      : 0;
    const scale = this.ballBaseScale * (1 + pulse * 0.075);
    this.stadium.ball.setLocalScale(scale, scale, scale);
    if (this.ballImpactTimer <= 0) this.ballImpactStrength = 0;
  }

  executePass(passer, type = 'pass', power01 = 0.5) {
    if (!passer || (this.owner && this.owner !== passer)) return;
    if (!this.owner && !this.canUserPlayBall(passer)) return;
    this.owner = passer;

    const team = passer.team === 'home' ? this.home : this.away;
    const attackSign = this.teamAttackSign(passer.team);
    const finessePass = String(type).startsWith('finesse-');
    const rawType = finessePass ? String(type).slice('finesse-'.length) : type;
    const passType = ['through', 'lob', 'keeper'].includes(rawType) ? rawType : 'pass';
    const userAiming = passer.team === 'home' && passer.index === this.activeIndex &&
      passer.index !== 0 && this.keyBindings.mouseAimEnabled && this.mouseTarget.valid;

    let aimX = attackSign;
    let aimZ = 0;
    if (userAiming) {
      aimX = this.mouseTarget.x - passer.x;
      aimZ = this.mouseTarget.z - passer.z;
    }
    const aimPoint = userAiming ? { x: this.mouseTarget.x, z: this.mouseTarget.z } : undefined;
    const target = computePassTarget(
      passer.x, passer.z, aimX, aimZ,
      team.map((p) => ({ index: p.index, x: p.x, z: p.z, vx: p.vx, vz: p.vz })),
      passer.index, aimPoint
    );

    let targetX = aimPoint?.x ?? passer.x + aimX;
    let targetZ = aimPoint?.z ?? passer.z + aimZ;
    if (!aimPoint && !target) {
      const aimLength = Math.hypot(aimX, aimZ) || 1;
      targetX = passer.x + (aimX / aimLength) * 18;
      targetZ = passer.z + (aimZ / aimLength) * 18;
    }
    const receiver = target
      ? team.find((player) => player.index === target.targetIndex) || null
      : null;
    const destination = computePassAimPoint(
      passer.x, passer.z, targetX, targetZ,
      receiver ? { x: receiver.x, z: receiver.z, vx: receiver.vx, vz: receiver.vz } : null,
      passType, attackSign, Boolean(aimPoint),
    );
    targetX = destination.x;
    targetZ = destination.z;

    targetX = clamp(targetX, -HALF_LENGTH + 1, HALF_LENGTH - 1);
    targetZ = clamp(targetZ, -HALF_WIDTH + 1, HALF_WIDTH - 1);
    const startX = passer.x + Math.cos(passer.facing) * 0.62;
    const startZ = passer.z + Math.sin(passer.facing) * 0.62;
    const dx = targetX - startX;
    const dz = targetZ - startZ;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.1) {
      targetX = startX + attackSign * 8;
      targetZ = startZ;
    }

    const tikiTier = getPlayStyleTier(passer.card.playstyles || [], 'tikitaka');
    const deadballTier = getPlayStyleTier(passer.card.playstyles || [], 'deadball');
    const fieldGeneralTier = getPlayStyleTier(passer.card.playstyles || [], 'field_general');
    const tikiSpeed = tikiTier === 'gold_plus' ? 1.08
      : tikiTier === 'gold' ? 1.05 : tikiTier === 'silver' ? 1.02 : 1;
    const deadballSpeed = passType === 'lob' || passType === 'keeper'
      ? deadballTier === 'gold_plus' ? 1.06 : deadballTier === 'gold' ? 1.04
        : deadballTier === 'silver' ? 1.02 : 1
      : 1;
    const fieldGeneralSpeed = fieldGeneralTier === 'gold_plus' ? 1.06
      : fieldGeneralTier === 'gold' ? 1.04 : fieldGeneralTier === 'silver' ? 1.02 : 1;
    const styleSpeed = tikiSpeed * deadballSpeed * fieldGeneralSpeed;
    if (fieldGeneralTier && passType !== 'keeper') {
      this.triggerPlayStyleFlash('FIELD GENERAL', fieldGeneralTier, '#e4d6ad', 'field_general', passer);
    }
    const lateralDelta = targetZ - passer.z;
    const inwardFallback = Math.abs(passer.z) > 1 ? -Math.sign(passer.z) : 0;
    const lateralIntent = Math.abs(lateralDelta) > 0.15 ? lateralDelta : inwardFallback;
    const curveDirection = Math.sign(lateralIntent * Math.sign(dx || attackSign));
    const curveSpin = finessePass
      ? curveDirection * (9.5 + clamp(power01, 0.12, 1) * 3.0)
      : deadballTier && (passType === 'lob' || passType === 'keeper')
        ? curveDirection * (deadballTier === 'gold_plus' ? 7.2 : deadballTier === 'gold' ? 5.8 : 4.4)
        : 0;

    const velocity = computePassVelocity(
      targetX - startX,
      targetZ - startZ,
      power01,
      passer.card.stats.pas,
      passType,
      curveSpin,
      styleSpeed,
    );

    this.ball.x = startX;
    this.ball.y = BALL_RADIUS;
    this.ball.z = startZ;
    this.ball.vx = velocity.vx;
    this.ball.vy = velocity.vy;
    this.ball.vz = velocity.vz;
    this.ball.spinY = velocity.spinY;
    this.ball.topSpin = 0;
    this.ballTrailStyle = 'normal';
    this.ball.rollingDeceleration = velocity.rollingDeceleration;
    this.ball.landingRetention = velocity.landingRetention;
    this.ball.lastTouchTeam = passer.team;
    this.ball.lastTouchPlayerName = passer.card.name;
    this.owner = null;
    this.ballPickupGraceTimer = Math.max(this.ballPickupGraceTimer, 0.24);
    this.passBufferTimer = 0;
    this.passBufferMode = null;
    this.lastShotPowerTier = null;
    this.lastShotFinesseTier = null;
    this.lastShotWasBlitzCurler = false;
    this.lastShotPlayerName = '';
    this.keeperHoldElapsed = 0;

    const strikingFoot = chooseStrikeFoot(attackSign, passer.z, passer.card.preferredFoot || 'right');
    const kickAnimation = passType === 'lob' || passType === 'keeper' ? 'lob' : 'pass';
    this.triggerKickAnimation(
      passer,
      passType === 'lob' || passType === 'keeper' ? 0.42 : 0.30,
      passType === 'keeper' ? 'clear' : kickAnimation,
      strikingFoot,
    );
    if (tikiTier && passType !== 'keeper') {
      this.triggerPlayStyleFlash('TIKI-TAKA', tikiTier, '#10b981', 'tikitaka', passer);
    } else if (deadballTier && (passType === 'lob' || passType === 'keeper')) {
      this.triggerPlayStyleFlash('DEAD BALL', deadballTier, '#eab308', 'deadball', passer);
    }
    if (finessePass) {
      this.ballTrailTimer = 0.72;
      this.ballTrailColor = 0xa78bfa;
    } else if (curveSpin !== 0) {
      this.ballTrailTimer = 0.60;
      this.ballTrailColor = 0xeab308;
    } else {
      this.ballTrailTimer = 0;
    }
    this.ballTrailAccum = 0;
    soundEngine.playKick(passType === 'lob' || passType === 'keeper' ? 0.72 : 0.56);
    this.syncBall();
  }

  executeShot(shooter, power01 = 0.68, mode = 'normal') {
    if (!shooter || (this.owner && this.owner !== shooter)) return;
    if (!this.owner && !this.canUserPlayBall(shooter)) return;
    this.owner = shooter;
    const attackSign = this.teamAttackSign(shooter.team);
    // Launch from the ball's real close-control position, including inside-foot cut touches.
    const shotOriginX = this.ball.x;
    const shotOriginZ = this.ball.z;
    let aimX = attackSign;
    let aimZ = this.mouseTarget.valid && this.keyBindings.mouseAimEnabled
      ? this.mouseTarget.z - shotOriginZ
      : (this.ball.z > 0 ? -0.65 : 0.65);
    if (this.mouseTarget.valid && this.keyBindings.mouseAimEnabled) {
      const dx = this.mouseTarget.x - shotOriginX;
      const dz = this.mouseTarget.z - shotOriginZ;
      if (Math.hypot(dx, dz) > 0.25) {
        aimX = dx;
        aimZ = dz;
      }
    }
    const finesseTier = getPlayStyleTier(shooter.card.playstyles || [], 'finesse');
    const powerTier = getPlayStyleTier(shooter.card.playstyles || [], 'powershot');
    const trivelaTier = getPlayStyleTier(shooter.card.playstyles || [], 'trivela');
    const strikingFoot = chooseStrikeFoot(attackSign, shooter.z, shooter.card.preferredFoot || 'right');
    const aerialVolley = this.ball.y > BALL_RADIUS + 0.72;
    const velocity = computeShotVelocity(
      shotOriginX, shotOriginZ, attackSign * HALF_LENGTH, aimX, aimZ,
      clamp(power01, 0.15, 1), shooter.card.stats.sho, mode,
      Math.random, shooter.card.playstyles, strikingFoot
    );
    const aerialTier = getPlayStyleTier(shooter.card.playstyles || [], 'aerial_threat');
    if (aerialTier && aerialVolley) {
      const volleyPower = aerialTier === 'gold_plus' ? 1.12 : aerialTier === 'gold' ? 1.08 : 1.04;
      velocity.vx *= volleyPower;
      velocity.vy *= volleyPower;
      velocity.vz *= volleyPower;
      this.triggerPlayStyleFlash('AERIAL THREAT', aerialTier, '#f0d18b', 'aerial_threat', shooter);
    }
    this.lastShotPowerTier = powerTier;
    this.lastShotFinesseTier = finesseTier;
    this.lastShotWasBlitzCurler = Boolean(velocity.blitzCurler);
    this.lastShotPlayerName = shooter.card.name;
    this.ballTrailStyle = velocity.blitzCurler ? 'blitz' : 'normal';
    if (mode === 'power' && powerTier) this.triggerPlayStyleFlash('POWER SHOT', powerTier, '#f97316', 'powershot', shooter);
    if (mode === 'finesse' && finesseTier && !velocity.blitzCurler) this.triggerPlayStyleFlash('FINESSE', finesseTier, '#a78bfa', 'finesse', shooter);
    if (mode === 'finesse' && velocity.blitzCurler) {
      this.ballTrailTimer = 1.55;
      this.ballTrailColor = 0x22d3ee;
      this.triggerPlayStyleFlash('BLITZ CURLER', 'signature', '#22d3ee', 'blitz_curler', shooter, false);
    } else if (mode === 'finesse') {
      this.ballTrailTimer = finesseTier === 'gold_plus' ? 1.45 : finesseTier ? 1.15 : 0.72;
      this.ballTrailColor = finesseTier ? 0xc084fc : trivelaTier ? 0x38bdf8 : 0xfacc15;
    } else if (mode === 'power') {
      this.ballTrailTimer = powerTier === 'gold_plus' ? 1.25 : powerTier ? 0.95 : 0.55;
      this.ballTrailColor = 0xf97316;
    } else if (trivelaTier) {
      this.ballTrailTimer = trivelaTier === 'gold_plus' ? 1.15 : 0.88;
      this.ballTrailColor = 0x38bdf8;
    } else {
      this.ballTrailTimer = 0.34;
      this.ballTrailColor = 0xfacc15;
    }
    this.ballTrailAccum = 0;
    this.ball.x = shotOriginX;
    this.ball.y = BALL_RADIUS + 0.08;
    this.ball.z = shotOriginZ;
    this.ball.vx = velocity.vx;
    this.ball.vy = velocity.vy;
    this.ball.vz = velocity.vz;
    this.ball.spinY = velocity.spinY;
    this.ball.topSpin = velocity.topSpin || 0;
    this.ball.rollingDeceleration = mode === 'power' ? 3.5 : 3.1;
    this.ball.landingRetention = mode === 'power' ? 0.34 : mode === 'finesse' ? 0.46 : 0.42;
    this.ball.lastTouchTeam = shooter.team;
    this.ball.lastTouchPlayerName = shooter.card.name;
    this.owner = null;
    this.passBufferTimer = 0;
    this.passBufferMode = null;
    this.triggerKickAnimation(shooter, mode === 'power' ? 0.48 : 0.42, 'shot', strikingFoot);
    soundEngine.playKick(mode === 'power' ? 0.9 : 0.82);
    if (shooter.team === 'home') {
      this.stats.homeShots += 1;
      if (Math.abs(aimZ) < 0.82) this.stats.homeShotsOnTarget += 1;
    } else {
      this.stats.awayShots += 1;
      if (Math.abs(aimZ) < 0.82) this.stats.awayShotsOnTarget += 1;
    }
    this.syncBall();
  }

  tryTackle(tackler, lunging = false) {
    if (!tackler || !this.owner || this.owner.team === tackler.team || tackler.actionCooldown > 0) return;
    const carrier = this.owner;
    const carrierDx = carrier.x - tackler.x;
    const carrierDz = carrier.z - tackler.z;
    const carrierDistance = Math.hypot(carrierDx, carrierDz);
    if (lunging && carrierDistance > 1.48) {
      const pressTarget = this.middlePressing
        ? computePressureInterceptTarget(
            tackler.x, tackler.z,
            carrier.x, carrier.z,
            carrier.vx, carrier.vz,
            carrier.facing,
          )
        : null;
      const useMouseAim = !this.middlePressing && this.mouseTarget.valid && this.keyBindings.mouseAimEnabled;
      const targetDx = pressTarget
        ? pressTarget.x - tackler.x
        : useMouseAim ? this.mouseTarget.x - tackler.x : carrierDx;
      const targetDz = pressTarget
        ? pressTarget.z - tackler.z
        : useMouseAim ? this.mouseTarget.z - tackler.z : carrierDz;
      const targetLength = Math.hypot(targetDx, targetDz) || 1;
      const defensiveBoost = 1 + (tackler.card.stats.def / 100) * 0.2;
      tackler.vx += (targetDx / targetLength) * 7.4 * defensiveBoost;
      tackler.vz += (targetDz / targetLength) * 7.4 * defensiveBoost;
      tackler.tackleTimer = 0.34;
      tackler.actionCooldown = 0.14;
      return;
    }
    const carrierIsShielding =
      this.shielding && carrier.team === 'home' && carrier.index === this.activeIndex;
    const carrierBruiser = getPlayStyleTier(carrier.card.playstyles || [], 'bruiser');
    const tacklerBruiser = getPlayStyleTier(tackler.card.playstyles || [], 'bruiser');
    const result = resolveTackleContest(
      {
        x: carrier.x, z: carrier.z, facing: carrier.facing,
        dri: carrier.card.stats.dri, phy: carrier.card.stats.phy,
        isShielding: carrierIsShielding,
        bruiserTier: carrierBruiser,
      },
      {
        x: tackler.x, z: tackler.z, vx: tackler.vx, vz: tackler.vz,
        def: tackler.card.stats.def, phy: tackler.card.stats.phy,
        isLunging: lunging || tackler.tackleTimer > 0,
        bruiserTier: tacklerBruiser,
      },
      this.ball.x, this.ball.z
    );

    if (result.outcome === 'won') {
      if (tackler.team === 'home' && tacklerBruiser) {
        this.triggerPlayStyleFlash('BRUISER', tacklerBruiser, '#ef4444', 'bruiser', tackler);
      }
      carrier.stumbleTimer = Math.max(carrier.stumbleTimer, result.carrierStumble);
      carrier.touchCooldown = 0.45;
      tackler.stumbleTimer = Math.max(tackler.stumbleTimer, result.tacklerStumble);
      const heavyKnock = Math.hypot(result.knockVx, result.knockVz) > 6.4;
      this.ball.vx = result.knockVx;
      this.ball.vz = result.knockVz;
      this.ball.vy = heavyKnock ? 0.55 : 0.25;
      this.ball.lastTouchTeam = tackler.team;
      this.ball.lastTouchPlayerName = tackler.card.shortName;
      if (heavyKnock) {
        this.owner = null;
        tackler.touchCooldown = 0.14;
      } else {
        this.owner = tackler;
        if (tackler.team === 'home') {
          this.activeIndex = tackler.index;
          this.autoSwitchCooldown = 0.45;
        }
      }
      if (tackler.team === 'home') this.stats.homeTackles += 1;
      else this.stats.awayTackles += 1;
      soundEngine.playKick(0.42);
      this.spawnParticles(
        this.ball.x, 0.1, this.ball.z, tacklerBruiser ? 10 : 6,
        tacklerBruiser ? 0xef4444 : tackler.team === 'home' ? 0x86efac : 0xfca5a5,
        3.5
      );
    } else if (result.outcome === 'shielded') {
      if (carrier.team === 'home' && carrierBruiser) {
        this.triggerPlayStyleFlash('BRUISER', carrierBruiser, '#ef4444', 'bruiser', carrier);
      }
      tackler.touchCooldown = 0.36;
      tackler.stumbleTimer = Math.max(tackler.stumbleTimer, result.tacklerStumble);
      this.ball.vx = carrier.vx + result.knockVx * 0.35;
      this.ball.vz = carrier.vz + result.knockVz * 0.35;
    } else {
      tackler.touchCooldown = 0.26;
      if (result.tacklerStumble > 0) tackler.stumbleTimer = result.tacklerStumble;
    }
    tackler.actionCooldown = lunging ? 0.85 : 0.55;
    tackler.tackleTimer = result.outcome === 'missed' ? 0.12 : (lunging ? 0.42 : 0.28);
  }

  tryCollectLooseBall(player) {
    if (!player || this.owner || this.ballPickupGraceTimer > 0) return;
    const aerialTier = getPlayStyleTier(player.card.playstyles || [], 'aerial_threat');
    const aerialReach = aerialTier === 'gold_plus' ? 0.70 : aerialTier === 'gold' ? 0.45 : aerialTier === 'silver' ? 0.25 : 0;
    const distance = Math.hypot(this.ball.x - player.x, this.ball.z - player.z);
    if (distance < 2.25 + aerialReach && this.ball.y < 2.2 + aerialReach) {
      this.owner = player;
      this.ball.vx = this.ball.vy = this.ball.vz = 0;
      this.ball.lastTouchTeam = player.team;
      this.ball.lastTouchPlayerName = player.card.name;
    }
  }

  closestChaser(team) {
    return this.nearestToBall(team);
  }

  updateAi(dt) {
    const difficulty = this.matchConfig?.difficulty || 'professional';
    let nearestHomeIndex = -1;
    let nearestHomeDistance = Infinity;
    let nearestAwayIndex = -1;
    let nearestAwayDistance = Infinity;
    const homeGoalkeeperZ = this.home[0]?.z || 0;
    const awayGoalkeeperZ = this.away[0]?.z || 0;

    // Only the defending side sends a dedicated presser; attacking teammates retain
    // their shape and provide passing lanes instead of converging on the ball.
    for (const player of this.players) {
      if (player.index === 0) continue;
      const distance = Math.hypot(player.x - this.ball.x, player.z - this.ball.z);
      if ((!this.owner || this.owner.team !== 'home') &&
          player.team === 'home' && player.index !== this.activeIndex && distance < nearestHomeDistance) {
        nearestHomeDistance = distance;
        nearestHomeIndex = player.index;
      } else if ((!this.owner || this.owner.team !== 'away') &&
          player.team === 'away' && distance < nearestAwayDistance) {
        nearestAwayDistance = distance;
        nearestAwayIndex = player.index;
      }
    }

    const holdChaser = (team, list, previousIndex, candidateIndex, nearestDistance) => {
      if (candidateIndex < 0) return -1;
      const incumbent = list.find((player) => player.index === previousIndex);
      if (!incumbent || (team === 'home' && incumbent.index === this.activeIndex)) return candidateIndex;
      const incumbentDistance = Math.hypot(incumbent.x - this.ball.x, incumbent.z - this.ball.z);
      return incumbentDistance <= nearestDistance + 2.6 ? incumbent.index : candidateIndex;
    };
    nearestHomeIndex = holdChaser('home', this.home, this.aiChasers.home, nearestHomeIndex, nearestHomeDistance);
    nearestAwayIndex = holdChaser('away', this.away, this.aiChasers.away, nearestAwayIndex, nearestAwayDistance);
    this.aiChasers.home = nearestHomeIndex;
    this.aiChasers.away = nearestAwayIndex;

    for (const player of this.players) {
      player.touchCooldown = Math.max(0, player.touchCooldown - dt);
      player.aiDecisionTimer = Math.max(0, player.aiDecisionTimer - dt);

      // The user-controlled footballer is driven exclusively by the mouse/keyboard controller.
      if (player.team === 'home' && player.index === this.activeIndex) continue;
      if (player.index === 0) continue; // Goalkeepers use the dedicated tactical/save controller.

      const isChaser = player.team === 'home'
        ? player.index === nearestHomeIndex
        : player.index === nearestAwayIndex;
      player.__isBallChaser = isChaser;
      const interceptTier = getPlayStyleTier(player.card.playstyles || [], 'intercept');
      const aerialTier = getPlayStyleTier(player.card.playstyles || [], 'aerial_threat');
      const aerialReach = aerialTier === 'gold_plus' ? 0.70 : aerialTier === 'gold' ? 0.45 : aerialTier === 'silver' ? 0.25 : 0;
      const claimReach = player.tackleTimer > 0
        ? 1.55 + (interceptTier === 'gold_plus' ? 0.55 : interceptTier ? 0.28 : 0) + aerialReach
        : 1.18 + (interceptTier === 'gold_plus' ? 0.72 : interceptTier === 'gold' ? 0.45 : interceptTier === 'silver' ? 0.22 : 0) + aerialReach;

      let justHandedToUser = false;
      if (
        !this.owner &&
        this.ballPickupGraceTimer <= 0 &&
        player.kickTimer <= 0 &&
        player.touchCooldown <= 0 &&
        player.stumbleTimer <= 0 &&
        this.ball.y < 1.35 + aerialReach &&
        Math.hypot(this.ball.x - player.x, this.ball.z - player.z) < claimReach
      ) {
        this.owner = player;
        this.ball.vx = this.ball.vx * 0.28 + player.vx * 0.85;
        this.ball.vz = this.ball.vz * 0.28 + player.vz * 0.85;
        this.ball.lastTouchTeam = player.team;
        this.ball.lastTouchPlayerName = player.card.shortName;
        if (player.team === 'home') {
          this.activeIndex = player.index;
          this.autoSwitchCooldown = 0.45;
          justHandedToUser = true;
        }
      } else if (
        this.owner &&
        this.owner.team !== player.team &&
        isChaser &&
        player.actionCooldown <= 0 &&
        player.kickTimer <= 0 &&
        player.stumbleTimer <= 0 &&
        Math.hypot(this.owner.x - player.x, this.owner.z - player.z) < claimReach + 0.35
      ) {
        // The previous engine resolved shoulder/body contests even without a held tackle;
        // lunging still changes the contest when the AI is already in its tackle phase.
        this.tryTackle(player, player.tackleTimer > 0);
      }

      const hasBall = this.owner === player;
      const teamHasBall = this.owner?.team === player.team ||
        (!this.owner && this.ball.lastTouchTeam === player.team);
      let nearestOpponentDistance = 99;
      let nearestOpponentDx = 0;
      let nearestOpponentDz = 0;
      let nearestTeammateDistance = 99;
      let nearestTeammateDx = 0;
      let nearestTeammateDz = 0;

      for (const other of this.players) {
        if (other === player || other.index === 0) continue;
        const dx = other.x - player.x;
        const dz = other.z - player.z;
        const distance = Math.hypot(dx, dz);
        if (other.team !== player.team) {
          if (distance < nearestOpponentDistance) {
            nearestOpponentDistance = distance;
            nearestOpponentDx = dx;
            nearestOpponentDz = dz;
          }
        } else if (distance < nearestTeammateDistance) {
          nearestTeammateDistance = distance;
          nearestTeammateDx = dx;
          nearestTeammateDz = dz;
        }
      }

      let hasForwardPassOption = false;
      const attackSign = this.teamAttackSign(player.team);
      if (hasBall) {
        const teammates = player.team === 'home' ? this.home : this.away;
        for (const mate of teammates) {
          if (mate === player || mate.index === 0) continue;
          const forwardDistance = (mate.x - player.x) * attackSign;
          const distance = Math.hypot(mate.x - player.x, mate.z - player.z);
          if (forwardDistance > 2.5 && distance < 36) {
            hasForwardPassOption = true;
            break;
          }
        }
      }

      const decisionDue = player.aiDecisionTimer <= 0 ||
        player.aiTargetX === null || player.aiTargetZ === null;
      if (decisionDue) {
        const nextDecision = computeAiTacticalAction({
          playerX: player.x,
          playerZ: player.z,
          attackSign,
          hasBall,
          teamHasBall,
          isChaser,
          baseX: player.baseX,
          baseZ: player.baseZ,
          ballX: this.ball.x,
          ballZ: this.ball.z,
          ballVx: this.ball.vx,
          ballVz: this.ball.vz,
          nearestOpponentDist: nearestOpponentDistance,
          nearestOpponentDx,
          nearestOpponentDz,
          nearestTeammateDist: nearestTeammateDistance,
          nearestTeammateDx,
          nearestTeammateDz,
          opposingGkZ: player.team === 'home' ? awayGoalkeeperZ : homeGoalkeeperZ,
          hasForwardPassOption,
          difficulty,
        });
        player.aiTargetX = nextDecision.moveTargetX;
        player.aiTargetZ = nextDecision.moveTargetZ;
        player.aiSprint = nextDecision.sprint;
        player.aiAction = nextDecision.action;
        player.aiAimCornerZ = nextDecision.aimCornerZ;
      }
      const decision = {
        moveTargetX: player.aiTargetX ?? player.x,
        moveTargetZ: player.aiTargetZ ?? player.z,
        sprint: player.aiSprint,
        action: player.aiAction,
        aimCornerZ: player.aiAimCornerZ,
      };
      const targetX = decision.moveTargetX;
      const targetZ = decision.moveTargetZ;
      const aiSprint = decision.sprint;

      // Execute original tactical possession decisions with card-based shot and pass calculations.
      if (
        hasBall &&
        !justHandedToUser &&
        player.kickTimer <= 0 &&
        player.stumbleTimer <= 0 &&
        player.touchCooldown <= 0 &&
        decisionDue
      ) {
        const goalX = attackSign * HALF_LENGTH;
        if (decision.action === 'clear') {
          this.owner = null;
          this.ball.vx = attackSign * 24;
          this.ball.vy = 6.2;
          this.ball.vz = (player.z >= 0 ? 1 : -1) * 8;
          this.ball.lastTouchTeam = player.team;
          this.ball.lastTouchPlayerName = player.card.shortName;
          this.triggerKickAnimation(player, 0.48, 'clear');
          player.touchCooldown = 0.35;
          soundEngine.playKick(0.7);
          this.syncBall();
        } else if (decision.action === 'shoot') {
          const shotOriginX = this.ball.x;
          const shotOriginZ = this.ball.z;
          const aimDx = goalX - shotOriginX;
          const aimDz = decision.aimCornerZ - shotOriginZ;
          const finesseTier = getPlayStyleTier(player.card.playstyles || [], 'finesse');
          const blitzCurlerTier = getPlayStyleTier(player.card.playstyles || [], 'blitz_curler');
          const powerTier = getPlayStyleTier(player.card.playstyles || [], 'powershot');
          const shotMode = powerTier
            ? 'power'
            : blitzCurlerTier || finesseTier || Math.random() > 0.5 ? 'finesse' : 'normal';
          const shot = computeShotVelocity(
            shotOriginX, shotOriginZ, goalX, aimDx, aimDz,
            0.72 + Math.random() * 0.24,
            player.card.stats.sho,
            shotMode,
            Math.random,
            player.card.playstyles
          );
          this.lastShotPowerTier = shotMode !== 'finesse' ? powerTier : null;
          this.lastShotFinesseTier = shotMode === 'finesse'
            ? (finesseTier || getPlayStyleTier(player.card.playstyles || [], 'trivela'))
            : null;
          this.lastShotWasBlitzCurler = Boolean(shot.blitzCurler);
          this.lastShotPlayerName = player.card.shortName;
          this.owner = null;
          this.ball.x = shotOriginX;
          this.ball.y = BALL_RADIUS + 0.08;
          this.ball.z = shotOriginZ;
          this.ball.vx = shot.vx;
          this.ball.vy = shot.vy;
          this.ball.vz = shot.vz;
          this.ball.spinY = shot.spinY;
          this.ball.topSpin = shot.topSpin || 0;
          this.ballTrailStyle = shot.blitzCurler ? 'blitz' : 'normal';
          if (shot.blitzCurler) {
            this.ballTrailTimer = 1.4;
            this.ballTrailColor = 0x22d3ee;
            this.triggerPlayStyleFlash('BLITZ CURLER', 'signature', '#22d3ee', 'blitz_curler', player, false);
          }
          this.ball.lastTouchTeam = player.team;
          this.ball.lastTouchPlayerName = player.card.shortName;
          this.triggerKickAnimation(player, 0.42, 'shot');
          player.touchCooldown = 0.35;
          if (player.team === 'home') {
            this.stats.homeShots += 1;
            if (Math.abs(aimDz) < 0.82) this.stats.homeShotsOnTarget += 1;
          } else {
            this.stats.awayShots += 1;
            this.stats.awayShotsOnTarget += 1;
          }
          soundEngine.playKick(0.85);
          this.syncBall();
        } else if (decision.action === 'pass') {
          const teammates = (player.team === 'home' ? this.home : this.away)
            .map((mate) => ({
              index: mate.index, x: mate.x, z: mate.z, vx: mate.vx, vz: mate.vz,
            }));
          const target = computePassTarget(
            player.x, player.z, attackSign,
            (Math.random() - 0.5) * 0.5,
            teammates,
            player.index
          );
          if (target) {
            const dx = target.targetX - this.ball.x;
            const dz = target.targetZ - this.ball.z;
            const distance = Math.hypot(dx, dz) || 1;
            const speed = Math.min(24, Math.max(13, distance * 1.15));
            this.owner = null;
            this.ballPickupGraceTimer = Math.max(this.ballPickupGraceTimer, 0.24);
            this.ball.vx = (dx / distance) * speed;
            this.ball.vz = (dz / distance) * speed;
            this.ball.vy = 0.45;
            this.ball.lastTouchTeam = player.team;
            this.ball.lastTouchPlayerName = player.card.shortName;
            this.triggerKickAnimation(player, 0.30, 'pass');
            player.touchCooldown = 0.32;
            soundEngine.playKick(0.5);
            this.syncBall();
          } else {
            player.aiDecisionTimer = 0.18;
          }
        } else {
          player.aiDecisionTimer = 0.14;
        }
      } else if (
        decisionDue &&
        decision.action === 'tackle' &&
        player.tackleTimer <= 0 &&
        player.touchCooldown <= 0 &&
        player.stumbleTimer <= 0
      ) {
        player.tackleTimer = 0.34;
        const dx = this.ball.x - player.x;
        const dz = this.ball.z - player.z;
        const distance = Math.hypot(dx, dz) || 1;
        player.vx += (dx / distance) * 6.5;
        player.vz += (dz / distance) * 6.5;
        if (this.owner && this.owner.team !== player.team) {
          this.tryTackle(player, true);
        } else if (!this.owner && Math.hypot(dx, dz) < 1.75) {
          if (player.team === 'home') this.stats.homeTackles += 1;
          else this.stats.awayTackles += 1;
          this.ball.vx = (dx / distance) * 7.5;
          this.ball.vz = (dz / distance) * 7.5;
          this.ball.vy = 0.35;
          this.ball.lastTouchTeam = player.team;
          this.ball.lastTouchPlayerName = player.card.shortName;
          player.touchCooldown = 0.16;
          soundEngine.playKick(0.42);
          this.spawnParticles(this.ball.x, 0.1, this.ball.z, 6, 0xfca5a5, 3.2);
        }
      }

      if (decisionDue && player.aiDecisionTimer <= 0) {
        player.aiDecisionTimer = 0.22 + Math.random() * 0.12;
      }
      this.movePlayer(player, targetX, targetZ, aiSprint, dt);
    }
  }

  updateUser(dt) {
    this.autoSwitchCooldown = Math.max(0, this.autoSwitchCooldown - dt);
    this.passBufferTimer = Math.max(0, this.passBufferTimer - dt);
    if (this.chargingAction) {
      this.shotCharge = Math.min(1, this.shotCharge + dt * 1.45);
    }

    let user = this.currentUser();
    if (!user) return;

    // Smart defensive auto-switch: select the defender best placed to intercept the predicted ball path.
    const defending = this.owner?.team === 'away' ||
      (!this.owner && this.ball.lastTouchTeam === 'away');
    if (defending && this.autoSwitchCooldown <= 0 && !this.middlePressing) {
      const predictedX = this.ball.x + this.ball.vx * 0.36;
      const predictedZ = this.ball.z + this.ball.vz * 0.36;
      const userDistance = Math.hypot(user.x - predictedX, user.z - predictedZ);
      const ballSpeed = Math.hypot(this.ball.vx, this.ball.vz);
      if (userDistance > 12.5 && (this.owner?.team === 'away' || ballSpeed > 4.5)) {
        const nextIndex = computeBestSwitchTarget(
          this.activeIndex, user.x, user.z,
          predictedX, predictedZ, this.ball.vx, this.ball.vz,
          -this.teamAttackSign('home') * HALF_LENGTH, 0, 0,
          this.home.map((player) => ({ index: player.index, x: player.x, z: player.z }))
        );
        const candidate = this.home.find((player) => player.index === nextIndex);
        if (candidate) {
          const candidateDistance = Math.hypot(candidate.x - predictedX, candidate.z - predictedZ);
          if (candidateDistance < userDistance - 4.5) {
            this.activeIndex = nextIndex;
            this.autoSwitchCooldown = 0.65;
            user = this.currentUser();
          }
        }
      }
    }

    // The broadcast camera follows the action. Keep the cursor's pitch position
    // current even when the physical pointer is stationary on the screen.
    if (this.pointerPositionValid) this.pointerToPitch();

    const kb = this.keyBindings;
    let xInput = (this.heldKeys.has(kb.moveRight) ? 1 : 0) - (this.heldKeys.has(kb.moveLeft) ? 1 : 0);
    let zInput = (this.heldKeys.has(kb.moveDown) ? 1 : 0) - (this.heldKeys.has(kb.moveUp) ? 1 : 0);
    if (this.cameraPreset === 'pro') {
      const forward = -zInput;
      const strafe = xInput;
      xInput = forward;
      zInput = strafe;
    }
    const keyboardActive = Math.hypot(xInput, zInput) > 0.1;

    // Consume buffered pass input only when the controlled player can actually reach the ball.
    const canKickBall = this.canUserPlayBall(user);
    if (this.passBufferTimer > 0 && canKickBall && this.passBufferMode) {
      const passType = this.passBufferMode;
      this.executePass(user, passType, 0.46);
      this.passBufferTimer = 0;
      this.passBufferMode = null;
    }

    // Mouse-left/Space are one-off lunges; middle mouse keeps the selected defender pressing.
    const tacklePressed = this.justPressed.has(kb.tackle) ||
      this.justPressed.has('__MOUSE_LUNGE__');
    const pressureCarrier = this.middlePressing && this.owner?.team === 'away' ? this.owner : null;
    const pressureBall = this.middlePressing && !this.owner && this.ball.lastTouchTeam === 'away';
    if (pressureCarrier && Math.hypot(pressureCarrier.x - user.x, pressureCarrier.z - user.z) < 2.45 && user.actionCooldown <= 0) {
      this.tryTackle(user, true);
    }
    if (tacklePressed && this.owner && this.owner.team === 'away' && this.owner !== user) {
      this.tryTackle(user, true);
    } else if (tacklePressed && !this.owner && canKickBall) {
      const aimX = this.mouseTarget.valid && this.keyBindings.mouseAimEnabled
        ? this.mouseTarget.x - user.x : Math.cos(user.facing);
      const aimZ = this.mouseTarget.valid && this.keyBindings.mouseAimEnabled
        ? this.mouseTarget.z - user.z : Math.sin(user.facing);
      const length = Math.hypot(aimX, aimZ) || 1;
      this.ball.vx = (aimX / length) * 9.2;
      this.ball.vy = 0.35;
      this.ball.vz = (aimZ / length) * 9.2;
      this.ball.lastTouchTeam = 'home';
      this.ball.lastTouchPlayerName = user.card.shortName;
      user.tackleTimer = 0.30;
      this.stats.homeTackles += 1;
    }

    const pressureTarget = pressureCarrier
      ? computePressureInterceptTarget(
          user.x,
          user.z,
          pressureCarrier.x,
          pressureCarrier.z,
          pressureCarrier.vx,
          pressureCarrier.vz,
          pressureCarrier.facing,
        )
      : pressureBall
        ? {
            x: clamp(this.ball.x + this.ball.vx * 0.24, -HALF_LENGTH + 1, HALF_LENGTH - 1),
            z: clamp(this.ball.z + this.ball.vz * 0.24, -HALF_WIDTH + 1, HALF_WIDTH - 1),
          }
        : null;
    // Mouse Move & Dribble is a separate setting from mouse aiming. Match the
    // main-branch cursor steering: a 0.58m dead-zone and progressive throttle.
    const mouseIntent = !keyboardActive && !pressureTarget
      ? computeMouseMoveIntent(
          user.x, user.z,
          this.mouseTarget.x, this.mouseTarget.z,
          this.keyBindings.mouseMoveEnabled,
          this.mouseTarget.valid && this.mouseMoved,
        )
      : { ix: 0, iz: 0, len: 0, throttle: 0 };
    const movementX = keyboardActive ? xInput : mouseIntent.ix;
    const movementZ = keyboardActive ? zInput : mouseIntent.iz;
    const inputThrottle = keyboardActive || pressureTarget ? 1 : mouseIntent.throttle;

    // MMB pressing takes priority, keyboard overrides cursor steering, and otherwise
    // the selected player runs in the direction of the pitch cursor.
    const targetX = pressureTarget?.x ?? (user.x + movementX * 8);
    const targetZ = pressureTarget?.z ?? (user.z + movementZ * 8);
    const sprint = (this.heldKeys.has(kb.sprint) || Boolean(pressureTarget)) && user.stamina > 8;
    user.aiSprint = sprint;
    const mouseFacingTarget = pressureTarget || (!keyboardActive && this.keyBindings.mouseAimEnabled &&
      this.mouseTarget.valid && this.mouseMoved ? { x: this.mouseTarget.x, z: this.mouseTarget.z } : null);

    const switchDirX = keyboardActive ? xInput : this.mouseTarget.valid ? this.mouseTarget.x - user.x : 0;
    const switchDirZ = keyboardActive ? zInput : this.mouseTarget.valid ? this.mouseTarget.z - user.z : 0;
    const nextIndex = computeBestSwitchTarget(
      this.activeIndex, user.x, user.z, this.ball.x, this.ball.z,
      this.ball.vx, this.ball.vz, -this.teamAttackSign('home') * HALF_LENGTH,
      switchDirX, switchDirZ, this.home.map((player) => ({ index: player.index, x: player.x, z: player.z }))
    );
    this.nextSelectionIndex = nextIndex === this.activeIndex ? null : nextIndex;

    if (this.owner === user && this.shielding) {
      this.updatePlayerFacing(user, mouseFacingTarget, dt, 0);
      user.vx *= Math.exp(-8 * dt);
      user.vz *= Math.exp(-8 * dt);
      user.entity.setPosition(user.x, 0, user.z);
      animatePlayerUnit(user.entity, this.elapsed * 5, 0.04, 'shield');
    } else {
      this.movePlayer(user, targetX, targetZ, sprint, dt, mouseFacingTarget, inputThrottle);
    }

    const interceptTier = getPlayStyleTier(user.card.playstyles || [], 'intercept');
    if (
      !this.owner &&
      Math.hypot(this.ball.x - user.x, this.ball.z - user.z) <
        (interceptTier === 'gold_plus' ? 2.35 : interceptTier === 'gold' ? 1.95 : interceptTier === 'silver' ? 1.65 : 1.35) &&
      this.ball.y < 1.45 &&
      user.kickTimer <= 0 &&
      user.touchCooldown <= 0 &&
      user.stumbleTimer <= 0
    ) {
      const wasAwayBall = this.ball.lastTouchTeam === 'away';
      this.owner = user;
      const retain = getPlayStyleTier(user.card.playstyles || [], 'tikitaka') === 'gold_plus' ? 0.04
        : getPlayStyleTier(user.card.playstyles || [], 'tikitaka') === 'gold' ? 0.10
          : getPlayStyleTier(user.card.playstyles || [], 'tikitaka') === 'silver' ? 0.16 : 0.25;
      this.ball.vx = this.ball.vx * retain + user.vx * 0.85;
      this.ball.vz = this.ball.vz * retain + user.vz * 0.85;
      this.ball.lastTouchTeam = 'home';
      this.ball.lastTouchPlayerName = user.card.shortName;
      if (wasAwayBall && interceptTier) {
        this.triggerPlayStyleFlash('INTERCEPT', interceptTier, '#14b8a6', 'intercept', user);
        this.spawnParticles(this.ball.x, 0.2, this.ball.z, interceptTier === 'gold_plus' ? 12 : 8, 0x14b8a6, 4.4);
      }
    } else if (
      this.owner?.team === 'away' &&
      user.touchCooldown <= 0 &&
      user.stumbleTimer <= 0 &&
      Math.hypot(this.ball.x - user.x, this.ball.z - user.z) <
        (user.tackleTimer > 0 ? 1.55 : 1.05) +
          (interceptTier === 'gold_plus' ? 0.52 : interceptTier === 'gold' ? 0.34 : interceptTier === 'silver' ? 0.18 : 0)
    ) {
      this.tryTackle(user, user.tackleTimer > 0);
    }

    if (this.owner !== user && this.owner?.team === 'away') {
      const gap = Math.hypot(this.owner.x - user.x, this.owner.z - user.z);
      if (gap < 2.45 && user.actionCooldown <= 0 && (user.tackleTimer > 0 || this.middlePressing)) {
        this.tryTackle(user, this.middlePressing);
      } else if (gap < 1.7 && user.actionCooldown <= 0 && this.heldKeys.has(kb.tackle)) {
        this.tryTackle(user, true);
      }
    }

    this.justPressed.clear();
  }

  updateKeeper(players, team, dt) {
    const keeper = players[0];
    if (!keeper) return;
    if (this.owner === keeper) {
      this.keeperHoldElapsed += dt;
      if (this.keeperHoldElapsed >= 0.95 && keeper.kickTimer <= 0) this.executePass(keeper, 'keeper', 0.88);
      return;
    }
    // A caught ball belongs to the other goalkeeper; don't reset that keeper's release timer.
    if (this.owner?.index === 0) return;
    this.keeperHoldElapsed = 0;

    const goalEndTeam = this.teamAttackSign(team) > 0 ? 'home' : 'away';
    const rushOutTier = getPlayStyleTier(keeper.card.playstyles || [], 'rush_out');
    const target = computeGkTarget(
      goalEndTeam, this.ball.x, this.ball.z, this.ball.vx, this.ball.vz, rushOutTier
    );
    const ownGoal = -this.teamAttackSign(team) * HALF_LENGTH;
    const minX = ownGoal < 0 ? -HALF_LENGTH + 2 : HALF_LENGTH - 8;
    const maxX = ownGoal < 0 ? -HALF_LENGTH + 8 : HALF_LENGTH - 2;
    const sprintRead = (Math.abs(this.ball.vx) > 8 && Math.abs(this.ball.vx) < 18) ||
      (rushOutTier !== null && Math.abs(this.ball.x - ownGoal) < 18);
    this.movePlayer(keeper, clamp(target.x, minX, maxX), target.z, sprintRead, dt);
  }

  updateBall(dt) {
    if (this.ballTrailTimer > 0) {
      this.ballTrailTimer = Math.max(0, this.ballTrailTimer - dt);
      this.ballTrailAccum += dt;
      const blitzTrail = this.ballTrailStyle === 'blitz';
      const interval = blitzTrail ? 0.022 : 0.04;
      if (this.ballTrailAccum >= interval && Math.hypot(this.ball.vx, this.ball.vz) > 10) {
        this.ballTrailAccum = blitzTrail ? this.ballTrailAccum % interval : 0;
        if (blitzTrail) this.spawnBallTrailPoint();
        else this.spawnParticles(this.ball.x, this.ball.y, this.ball.z, 2, this.ballTrailColor, 1.4);
      }
      if (this.ballTrailTimer <= 0) this.ballTrailStyle = 'normal';
    }
    if (this.owner) {
      const player = this.owner;
      if (player.team === 'home' && player.index !== this.activeIndex) this.activeIndex = player.index;

      const technicalTier = getPlayStyleTier(player.card.playstyles || [], 'technical');
      const skillProfile = player.skillTimer > 0 && player.skillKind
        ? getSkillMoveProfile(player.skillKind)
        : null;
      const skillOffset = skillProfile
        ? Math.sin((player.skillTimer / skillProfile.duration) * Math.PI) *
          skillProfile.lateralShift *
          (technicalTier === 'gold_plus' ? 1.45 : technicalTier === 'gold' ? 1.3 : technicalTier === 'silver' ? 1.15 : 1) *
          (player.skillDir || 1)
        : 0;
      const isUser = player === this.currentUser();
      const sprinting = isUser
        ? this.heldKeys.has(this.keyBindings.sprint) && player.stamina > 8
        : Boolean(player.aiSprint) && player.stamina > 8;

      // One shared touch controller handles human and AI possession. The ball is
      // allowed to roll from its velocity; it is no longer teleported to a fixed
      // position in front of the carrier every frame.
      const touch = computeDribbleTouch({
        playerX: player.x,
        playerZ: player.z,
        playerVx: player.vx,
        playerVz: player.vz,
        facing: player.facing,
        ballX: this.ball.x,
        ballZ: this.ball.z,
        ballVx: this.ball.vx,
        ballVz: this.ball.vz,
        driStat: player.card.stats.dri,
        isSprinting: sprinting,
        lateralOffset: skillOffset,
        turnRate: player.dribbleTurnRate || 0,
        dt,
        technicalTier,
        rapidTier: getPlayStyleTier(player.card.playstyles || [], 'rapid'),
      });
      this.ball.vx = touch.vx;
      this.ball.vz = touch.vz;
      this.ball.x += this.ball.vx * dt;
      this.ball.z += this.ball.vz * dt;
      this.ball.y = BALL_RADIUS;
      this.ball.vy = 0;
      this.ball.spinY *= Math.exp(-3 * dt);
      this.ball.topSpin = (this.ball.topSpin || 0) * Math.exp(-3 * dt);
      this.ball.lastTouchTeam = player.team;
      this.ball.lastTouchPlayerName = player.card.name;
      this.stats[player.team === 'home' ? 'homePossessionTicks' : 'awayPossessionTicks'] += dt;
    } else {
      const result = stepBallPhysics(this.ball, dt, this.currentWeather || 'sunny');
      if (result.hitPost) {
        soundEngine.playPostClang();
        this.spawnParticles(this.ball.x, this.ball.y, this.ball.z, 8, 0xe2e8f0, 3.2);
      }
      const keeperSaved = this.checkKeeperContact();
      if (!keeperSaved && result.goalScored && this.goalTimer <= 0) {
        // The side whose goal line was crossed is the scoring team; the last touch only identifies the scorer.
        const homeAttacksRight = this.teamAttackSign('home') > 0;
        const scoringTeam = result.goalScored === 'home'
          ? (homeAttacksRight ? 'home' : 'away')
          : (homeAttacksRight ? 'away' : 'home');
        this.registerGoal(scoringTeam);
      } else if (result.outOfBounds && this.goalTimer <= 0) {
        // Stop at the boundary and let nearby players contest the restart. The old
        // throw-in/corner impulse launched a second uncontrolled ball trajectory.
        this.owner = null;
        this.lastShotPowerTier = null;
        this.lastShotFinesseTier = null;
        this.ball.vx = 0;
        this.ball.vy = 0;
        this.ball.vz = 0;
        this.ball.spinY = 0;
        this.ball.topSpin = 0;
        this.ballTrailStyle = 'normal';
        this.ball.y = BALL_RADIUS;
        this.ball.rollingDeceleration = 3.2;
        this.ball.landingRetention = 0.46;
        if (result.outOfBounds === 'touchline') {
          this.ball.z = Math.sign(this.ball.z || 1) * (HALF_WIDTH - 0.18);
          this.ball.x = clamp(this.ball.x, -HALF_LENGTH + 0.3, HALF_LENGTH - 0.3);
        } else {
          const atRightGoalLine = result.outOfBounds === 'corner_home';
          this.ball.x = atRightGoalLine ? HALF_LENGTH - 0.18 : -HALF_LENGTH + 0.18;
          this.ball.z = clamp(this.ball.z, -HALF_WIDTH + 0.3, HALF_WIDTH - 0.3);
        }
        soundEngine.playWhistle(false);
      }
      if (!this.owner && this.goalTimer <= 0 && this.ballPickupGraceTimer <= 0) {
        const nearestHome = this.nearestToBall(this.home);
        const nearestAway = this.nearestToBall(this.away);
        const homeDistance = nearestHome ? Math.hypot(nearestHome.x - this.ball.x, nearestHome.z - this.ball.z) : Infinity;
        const awayDistance = nearestAway ? Math.hypot(nearestAway.x - this.ball.x, nearestAway.z - this.ball.z) : Infinity;
        const speed = Math.hypot(this.ball.vx, this.ball.vz);
        if (this.ball.y < 1.8 && speed < 16) {
          if (homeDistance < 1.1 && homeDistance <= awayDistance) this.owner = nearestHome;
          else if (awayDistance < 1.1) this.owner = nearestAway;
          if (this.owner) {
            this.ball.vx = this.ball.vy = this.ball.vz = 0;
            this.ball.lastTouchTeam = this.owner.team;
            this.ball.lastTouchPlayerName = this.owner.card.name;
          }
        }
      }
    }

    // Roll the ball from its real velocity and Magnus spin; keep a soft ground shadow beneath it.
    if (this.stadium?.ball) {
      const spinRate = 1 / BALL_RADIUS;
      this.stadium.ball.rotate(
        this.ball.vz * dt * spinRate,
        this.ball.spinY * dt * 0.65,
        -this.ball.vx * dt * spinRate + (this.ball.topSpin || 0) * dt * 0.06
      );
    }
    if (this.stadium?.ballShadow) {
      const shadowScale = Math.max(0.42, 1 - (this.ball.y - BALL_RADIUS) * 0.12);
      this.stadium.ballShadow.setPosition(this.ball.x, 0.028, this.ball.z);
      this.stadium.ballShadow.setLocalScale(0.9 * shadowScale, 0.028, 0.9 * shadowScale);
    }
    this.syncBall();
  }

  startGoalkeeperDive(player) {
    const rightZ = -Math.sin(player.visualYaw);
    const forwardX = Math.sin(player.visualYaw);
    const sideFallback = player.team === 'home' ? -1 : 1;
    const forwardFallback = player.team === 'home' ? 1 : -1;
    const sideSign = Math.sign(
      (this.ball.z - player.z) * (Math.abs(rightZ) > 0.35 ? rightZ : sideFallback)
    );
    const forwardSign = Math.sign(
      (this.ball.x - player.x) * (Math.abs(forwardX) > 0.35 ? forwardX : forwardFallback)
    );
    player.diveSide = sideSign || sideFallback;
    player.diveForward = forwardSign || 1;
    player.diveReach = clamp(
      Math.hypot(this.ball.x - player.x, this.ball.z - player.z) / 2.1,
      0.4,
      1
    );
    player.diveTimer = 0.92;
    player.diveDuration = 0.92;
  }

  checkKeeperContact() {
    if (Math.abs(this.ball.x) < HALF_LENGTH - 13) return false;
    const shootingTeam = this.ball.lastTouchTeam || (this.ball.x > 0 ? 'home' : 'away');
    const attackSign = this.teamAttackSign(shootingTeam);
    const keeperTeam = attackSign > 0 ? 'away' : 'home';
    const keeper = keeperTeam === 'home' ? this.home[0] : this.away[0];
    if (!keeper) return false;
    const farReachTier = getPlayStyleTier(keeper.card.playstyles || [], 'far_reach');
    const farReachBonus = farReachTier === 'gold_plus' ? 0.52
      : farReachTier === 'gold' ? 0.34 : farReachTier === 'silver' ? 0.18 : 0;
    if (Math.hypot(this.ball.x - keeper.x, this.ball.z - keeper.z) > 1.35 + farReachBonus) return false;
    const result = resolveGkSaveContest({
      gkX: keeper.x, gkZ: keeper.z, gkOvr: keeper.card.ovr,
      gkPlayStyles: keeper.card.playstyles || [],
      ballX: this.ball.x, ballY: this.ball.y, ballZ: this.ball.z,
      ballVx: this.ball.vx, ballVy: this.ball.vy, ballVz: this.ball.vz,
      ballSpinY: this.ball.spinY, attackSign,
      difficulty: this.matchConfig.difficulty,
      shotPowerStyleTier: this.lastShotPowerTier,
      shotFinesseStyleTier: this.lastShotFinesseTier,
      blitzCurler: this.lastShotWasBlitzCurler && this.ball.lastTouchPlayerName === this.lastShotPlayerName,
    });
    if (result.triggeredPlayStyle) {
      const triggered = result.triggeredPlayStyle;
      const styleVisuals = {
        far_reach: ['FAR REACH', '#38bdf8', 0x38bdf8],
        footwork: ['FOOTWORK', '#22d3ee', 0x22d3ee],
        rush_out: ['RUSH OUT', '#0ea5e9', 0x0ea5e9],
        deflector: ['DEFLECTOR', '#6366f1', 0x6366f1],
      };
      const [label, color, particleColor] = styleVisuals[triggered.id] || ['GOALKEEPER', '#38bdf8', 0x38bdf8];
      this.spawnParticles(this.ball.x, this.ball.y, this.ball.z, 10, particleColor, 3.8);
      if (keeper.team === 'home') this.triggerPlayStyleFlash(label, triggered.tier, color, triggered.id, keeper);
    }
    if (result.outcome === 'caught') {
      this.owner = keeper;
      this.keeperHoldElapsed = 0;
      this.ball.vx = this.ball.vy = this.ball.vz = 0;
      this.startGoalkeeperDive(keeper);
      this.spawnParticles(this.ball.x, this.ball.y, this.ball.z, 9, 0x93c5fd, 3.6);
      return true;
    } else if (result.outcome === 'parried') {
      this.ball.vx = result.parryVx;
      this.ball.vy = result.parryVy;
      this.ball.vz = result.parryVz;
      this.startGoalkeeperDive(keeper);
      this.spawnParticles(this.ball.x, this.ball.y, this.ball.z, 12, 0x93c5fd, 4.2);
      return true;
    }
    if (result.outcome === 'beaten') this.startGoalkeeperDive(keeper);
    return false;
  }

  registerGoal(team) {
    if (team === 'home') this.stats.homeGoals += 1;
    else this.stats.awayGoals += 1;

    const ownGoal = Boolean(this.ball.lastTouchTeam && this.ball.lastTouchTeam !== team);
    const lastTouchPlayer = this.players.find(
      (player) => player.team === this.ball.lastTouchTeam &&
        player.card.name === this.ball.lastTouchPlayerName
    );
    const scorer = !ownGoal
      ? lastTouchPlayer
      : null;
    const scorerName = ownGoal
      ? 'Own Goal' + (lastTouchPlayer ? ' · ' + lastTouchPlayer.card.shortName : '')
      : this.ball.lastTouchPlayerName || 'Unknown scorer';
    const minute = Math.min(
      90,
      Math.max(1, Math.round((this.matchElapsed / (this.matchConfig.halfDurationSec * 2)) * 90))
    );
    const club = team === 'home' ? this.matchConfig.homeClub : this.matchConfig.awayClub;

    this.bannerText = ownGoal ? 'OWN GOAL!' : 'GOAL!';
    this.bannerSubtext = scorerName + ' (' + minute + "') · " + club.name.toUpperCase();
    this.stats.goalScorers.push({ team, playerName: scorerName, minute });
    this.goalTimer = 2.35;
    this.celebrationTimer = 2.35;
    this.celebrationElapsed = 0;
    this.celebrationTeam = team;
    this.celebrationPlayer = scorer ||
      this.players.find((player) => player.team === team && player.index === 9) || null;
    this.bannerTimer = 2.35;
    this.owner = null;
    this.ball.vx *= 0.12;
    this.ball.vy = 0;
    this.ball.vz *= 0.12;
    this.spawnParticles(this.ball.x, 1.2, this.ball.z, 26, 0xfacc15, 8.5);
    soundEngine.playGoalRoar();
    this.pushHud(true);
  }

  resetKickoff(kickingTeam = 'home') {
    this.owner = null;
    this.ball = emptyBall();
    this.home.forEach((player, index) => this.placeAtFormation(player, index, 'home'));
    this.away.forEach((player, index) => this.placeAtFormation(player, index, 'away'));
    const team = kickingTeam === 'home' ? this.home : this.away;
    const striker = team[9] || team[10];
    if (striker) {
      const attackSign = this.teamAttackSign(kickingTeam);
      striker.x = -attackSign * 0.8;
      striker.z = 0;
      striker.entity.setPosition(striker.x, 0, striker.z);
      striker.facing = attackSign > 0 ? 0 : Math.PI;
      striker.visualYaw = attackSign > 0 ? Math.PI / 2 : -Math.PI / 2;
      striker.turnRate = 0;
      striker.entity.setEulerAngles(0, attackSign > 0 ? 90 : -90, 0);
      this.owner = striker;
      this.activeIndex = kickingTeam === 'home' ? striker.index : this.activeIndex;
      this.ball.x = striker.x + attackSign * 0.65;
      this.ball.lastTouchTeam = kickingTeam;
      this.ball.lastTouchPlayerName = striker.card.name;
    }
    this.goalTimer = 0;
    this.celebrationTimer = 0;
    this.celebrationElapsed = 0;
    this.celebrationPlayer = null;
    this.celebrationTeam = null;
    this.bannerTimer = 0.8;
    this.bannerText = 'KICK OFF';
    this.bannerSubtext = this.stats.homeGoals + ' - ' + this.stats.awayGoals;
    this.syncBall();
  }

  syncBall() {
    if (this.stadium && this.stadium.ball) {
      this.stadium.ball.setPosition(this.ball.x, Math.max(BALL_RADIUS, this.ball.y), this.ball.z);
    }
  }

  updateCamera(dt) {
    if (!this.cameraEntity) return;
    const user = this.currentUser();
    if (this.mode === 'title') {
      this.cameraAngle += dt * 0.045;
      const x = Math.cos(this.cameraAngle) * 76;
      const z = Math.sin(this.cameraAngle) * 54;
      const current = this.cameraEntity.getPosition();
      this.cameraEntity.setPosition(
        damp(current.x, x, 2.8, dt),
        damp(current.y, 34, 2.8, dt),
        damp(current.z, z, 2.8, dt)
      );
      this.cameraEntity.lookAt(new pc.Vec3(0, 0.8, 0));
      return;
    }

    // Reuse the original camera focus/velocity lead and all four camera presets.
    const cameraState = computeSmoothCameraTarget({
      ballX: this.ball.x,
      ballZ: this.ball.z,
      ballVx: this.ball.vx,
      ballVz: this.ball.vz,
      userX: user ? user.x : null,
      userZ: user ? user.z : null,
      curFocusX: this.cameraFocusX,
      curFocusZ: this.cameraFocusZ,
      curLookX: this.cameraLookX,
      curLookZ: this.cameraLookZ,
      preset: this.cameraPreset,
      dt,
    });
    this.cameraFocusX = cameraState.focusX;
    this.cameraFocusZ = cameraState.focusZ;
    this.cameraLookX = cameraState.lookX;
    this.cameraLookZ = cameraState.lookZ;

    const current = this.cameraEntity.getPosition();
    this.cameraEntity.setPosition(
      damp(current.x, cameraState.desiredX, 4.5, dt),
      damp(current.y, cameraState.desiredY * 1.08, 4.5, dt),
      damp(current.z, cameraState.desiredZ * 1.08, 4.5, dt)
    );
    this.cameraEntity.lookAt(new pc.Vec3(cameraState.lookX, 0.8, cameraState.lookZ));
  }

  failRuntime(error, phase = this.runtimePhase || 'unknown') {
    if (this.runtimeFaulted) return;
    this.runtimeFaulted = true;
    this.mode = 'paused';
    this.pendingReset = false;
    this.container.dataset.engineError = error?.message || String(error);
    console.error('PlayCanvas match engine failed in phase ' + phase + ':', error);
    this.showRuntimeError(error, phase);
  }

  showRuntimeError(error, phase = this.runtimePhase || 'unknown') {
    const name = error?.name || 'RuntimeError';
    const message = error?.message || String(error);
    const stack = typeof error?.stack === 'string'
      ? '\n' + error.stack.split('\n').slice(0, 4).join('\n')
      : '';
    if (this.errorOverlay) {
      this.errorOverlay.textContent =
        '3D MATCH ENGINE STOPPED\n' +
        'Phase: ' + phase + '\n' +
        name + ': ' + message + stack;
      this.errorOverlay.style.display = 'block';
    }
  }

  runFrame(dt) {
    if (this.disposed || !this.ready || this.runtimeFaulted) return;
    if (!getMatchLoopPolicy(this.mode).simulation) return;
    this.runtimePhase = 'match update';
    try {
      this.update(dt);
      this.frameCount += 1;
      this.container.dataset.engineFrames = String(this.frameCount);
    } catch (error) {
      this.failRuntime(error, this.runtimePhase);
    }
  }

  updateAdaptiveRenderScale(dt) {
    if (!this.app || !this.graphicsDevice ||
        (this.mode !== 'playing' && this.mode !== 'walkout')) return;

    this.renderSampleElapsed += dt;
    this.renderSampleFrames += 1;
    if (this.renderSampleElapsed < 1.25) return;

    const averageFps = this.renderSampleFrames / this.renderSampleElapsed;
    this.lastAdaptiveFps = averageFps;
    this.renderStableWindows = averageFps >= 58 ? this.renderStableWindows + 1 : 0;
    const nextScale = computeAdaptiveRenderScale(
      this.renderScale,
      averageFps,
      this.renderStableWindows,
    );
    if (Math.abs(nextScale - this.renderScale) >= 0.005) {
      this.renderScale = nextScale;
      this.graphicsDevice.maxPixelRatio = this.renderScale;
      this.app.resizeCanvas();
      this.container.dataset.renderScale = this.renderScale.toFixed(2);
    }
    this.container.dataset.renderFps = String(Math.round(averageFps));
    this.renderSampleElapsed = 0;
    this.renderSampleFrames = 0;
  }

  update(dt) {
    if (this.disposed || !this.ready) return;
    dt = clamp(dt, 0.001, 0.05);
    this.ballPickupGraceTimer = Math.max(0, this.ballPickupGraceTimer - dt);
    this.updateAdaptiveRenderScale(dt);
    this.elapsed += dt;
    this.runtimePhase = 'particles / ball effects';
    this.updateParticles(dt);
    this.stadium?.updateProps?.(dt);
    this.updateWeather(dt);
    this.updateBallImpact(dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) { this.bannerText = null; this.bannerSubtext = null; }
    }
    if (this.skillTimer > 0) this.skillTimer = Math.max(0, this.skillTimer - dt);
    if (this.playStyleFlashTimer > 0) {
      this.playStyleFlashTimer = Math.max(0, this.playStyleFlashTimer - dt);
      if (this.playStyleFlashTimer === 0) this.playStyleFlash = null;
    }
    if (this.playStyleBadgeTimer > 0) {
      this.playStyleBadgeTimer = Math.max(0, this.playStyleBadgeTimer - dt);
      if (this.playStyleBadgeTimer === 0) {
        this.playStyleBadgePlayer = null;
        this.playStyleBadgeElement?.remove();
        this.playStyleBadgeElement = null;
      }
    }

    if (this.mode === 'walkout') {
      this.updateWalkout(dt);
      return;
    }

    if (this.mode === 'playing') {
      if (this.goalTimer > 0) {
        this.goalTimer -= dt;
        this.celebrationElapsed += dt;
        this.celebrationTimer = Math.max(0, this.celebrationTimer - dt);
        const scorer = this.celebrationPlayer ||
          this.players.find((player) => player.team === this.celebrationTeam && player.index === 9);
        for (const player of this.players) {
          if (player === scorer) {
            animatePlayerUnit(player.entity, this.celebrationElapsed * 7, 1, 'celebrate');
          } else if (scorer && player.team === this.celebrationTeam && player.index !== 0) {
            const dx = scorer.x - player.x;
            const dz = scorer.z - player.z;
            const distance = Math.hypot(dx, dz);
            if (distance > 2.2) {
              this.movePlayer(player, scorer.x - Math.sign(dx || 1) * 1.4, scorer.z - Math.sign(dz || 1) * 1.4, true, dt);
            } else {
              player.stride += dt * 2.8;
              animatePlayerUnit(player.entity, this.celebrationElapsed * 6 + player.index, 0.8, 'celebrate');
            }
          } else {
            const targetX = -player.x * 0.3;
            const targetZ = player.baseZ * 0.5;
            this.movePlayer(player, targetX, targetZ, false, dt);
            animatePlayerUnit(player.entity, player.stride + this.celebrationElapsed, 0.18, 'disappoint');
          }
        }
        if (this.goalTimer <= 0) this.resetKickoff(this.celebrationTeam === 'home' ? 'away' : 'home');
      } else {
        this.matchElapsed += dt;
        const halfDuration = this.matchConfig.halfDurationSec || 90;
        if (this.half === 1 && this.matchElapsed >= halfDuration) {
          this.half = 2;
          this.resetKickoff('away');
          this.bannerText = 'HALF TIME';
          this.bannerSubtext = 'SECOND HALF';
          this.bannerTimer = 1.8;
          soundEngine.playWhistle(false);
        } else if (this.matchElapsed >= halfDuration * 2) {
          this.mode = 'gameover';
          soundEngine.playWhistle(true);
          this.pushHud(true);
          this.callbacks.onMatchEnd({ ...this.stats, goalScorers: [...this.stats.goalScorers] });
        } else {
          this.runtimePhase = 'controlled player';
          this.updateUser(dt);
          this.runtimePhase = 'team AI';
          this.updateAi(dt);
          this.runtimePhase = 'goalkeepers';
          this.updateKeeper(this.home, 'home', dt);
          this.updateKeeper(this.away, 'away', dt);
          this.runtimePhase = 'player collisions';
          this.resolvePlayerCollisions();
          this.runtimePhase = 'ball physics';
          this.updateBall(dt);
        }
      }
    } else {
      for (const player of this.players) {
        animatePlayerUnit(player.entity, this.elapsed * 1.8 + player.index * 0.3, 0.025, 'run');
      }
    }
    this.updateCamera(dt);
    this.playerLodTimer += dt;
    if (this.playerLodTimer >= 0.25) {
      this.playerLodTimer = 0;
      this.updatePlayerDetailLevels();
    }
    this.updatePitchIndicators();
    this.pushHud(false);
    if (this.mode === 'gameover' && this.app) this.setAppLoopActive();
  }

  buildWeatherSystem() {
    if (!this.stadium?.root || this.weatherParticles.length) return;
    const rainMaterial = new pc.StandardMaterial();
    rainMaterial.diffuse = hexColor('#a9c9e2');
    rainMaterial.emissive = hexColor('#223c55');
    rainMaterial.opacity = 0.42;
    rainMaterial.blendType = pc.BLEND_NORMAL;
    rainMaterial.depthWrite = false;
    rainMaterial.update();

    const snowMaterial = new pc.StandardMaterial();
    snowMaterial.diffuse = hexColor('#edf7ff');
    snowMaterial.emissive = hexColor('#9aaec0');
    snowMaterial.opacity = 0.78;
    snowMaterial.blendType = pc.BLEND_NORMAL;
    snowMaterial.depthWrite = false;
    snowMaterial.update();

    const snowOverlayMaterial = new pc.StandardMaterial();
    snowOverlayMaterial.diffuse = hexColor('#dcebe8');
    snowOverlayMaterial.opacity = 0.13;
    snowOverlayMaterial.blendType = pc.BLEND_NORMAL;
    snowOverlayMaterial.depthWrite = false;
    snowOverlayMaterial.shininess = 8;
    snowOverlayMaterial.update();
    this.snowOverlay = new pc.Entity('Winter frost veil over pitch');
    this.snowOverlay.addComponent('render', { type: 'box', material: snowOverlayMaterial });
    this.snowOverlay.setPosition(0, 0.083, 0);
    this.snowOverlay.setLocalScale(120, 0.008, 80);
    this.snowOverlay.enabled = false;
    this.stadium.root.addChild(this.snowOverlay);

    const rainSheenMaterial = new pc.StandardMaterial();
    rainSheenMaterial.diffuse = hexColor('#78949a');
    rainSheenMaterial.emissive = hexColor('#172a32');
    rainSheenMaterial.opacity = 0.12;
    rainSheenMaterial.shininess = 100;
    rainSheenMaterial.blendType = pc.BLEND_NORMAL;
    rainSheenMaterial.depthWrite = false;
    rainSheenMaterial.update();
    this.rainOverlay = new pc.Entity('Rain soaked reflective pitch film');
    this.rainOverlay.addComponent('render', { type: 'box', material: rainSheenMaterial });
    this.rainOverlay.setPosition(0, 0.079, 0);
    this.rainOverlay.setLocalScale(120, 0.006, 80);
    this.rainOverlay.enabled = false;
    this.stadium.root.addChild(this.rainOverlay);

    const puddleMaterial = new pc.StandardMaterial();
    puddleMaterial.diffuse = hexColor('#9ab6bf');
    puddleMaterial.emissive = hexColor('#1a313a');
    puddleMaterial.opacity = 0.20;
    puddleMaterial.shininess = 100;
    puddleMaterial.blendType = pc.BLEND_NORMAL;
    puddleMaterial.depthWrite = false;
    puddleMaterial.update();
    this.rainPuddles = [];
    for (let index = 0; index < 14; index += 1) {
      const puddle = new pc.Entity('Rain water patch ' + index);
      puddle.addComponent('render', { type: 'sphere', material: puddleMaterial });
      puddle.setLocalScale(1.0 + Math.random() * 1.6, 0.012, 0.42 + Math.random() * 0.62);
      puddle.setPosition((Math.random() - 0.5) * 100, 0.084, (Math.random() - 0.5) * 64);
      puddle.enabled = false;
      this.stadium.root.addChild(puddle);
      this.rainPuddles.push(puddle);
    }

    const createDrops = (mode, count, material) => {
      for (let index = 0; index < count; index += 1) {
        const entity = new pc.Entity(mode + ' weather particle ' + index);
        entity.addComponent('render', { type: mode === 'rain' ? 'box' : 'sphere', material });
        const size = mode === 'rain'
          ? [0.018, 0.42 + Math.random() * 0.35, 0.018]
          : [0.045 + Math.random() * 0.035, 0.045 + Math.random() * 0.035, 0.045 + Math.random() * 0.035];
        entity.setLocalScale(size[0], size[1], size[2]);
        entity.setEulerAngles(0, 0, mode === 'rain' ? 9 : 0);
        const x = (Math.random() - 0.5) * 52;
        const y = 2.5 + Math.random() * 18;
        const z = (Math.random() - 0.5) * 44;
        entity.setPosition(x, y, z);
        entity.enabled = false;
        this.stadium.root.addChild(entity);
        this.weatherParticles.push({
          entity, mode, x, y, z,
          fallSpeed: mode === 'rain' ? 13 + Math.random() * 7 : 0.85 + Math.random() * 0.8,
          drift: (Math.random() - 0.5) * (mode === 'rain' ? 2.8 : 0.9),
          phase: Math.random() * Math.PI * 2,
        });
      }
    };
    // Weather remains visible, but fewer individual render components avoid
    // hundreds of tiny draw calls on integrated Chromebook GPUs.
    createDrops('rain', 64, rainMaterial);
    createDrops('snow', 48, snowMaterial);
  }

  applyWeather(weather = 'sunny') {
    this.currentWeather = weather;
    if (!this.app?.scene || !this.stadium) return;
    const profile = getWeatherProfile(weather);
    const asColor = (value) => new pc.Color(
      ((value >> 16) & 255) / 255,
      ((value >> 8) & 255) / 255,
      (value & 255) / 255
    );
    const scene = this.app.scene;
    scene.fog = pc.FOG_EXP2;
    scene.fogColor = asColor(profile.fogHex);
    scene.fogDensity = profile.fogDensity;
    const isAllianzArena = this.matchConfig?.stadiumId === 'allianz_arena';
    scene.exposure = profile.exposure * (isAllianzArena ? 0.98 : 1);
    const ambientLight = asColor(profile.hemiSkyHex);
    const keyLight = asColor(profile.keyHex);
    if (isAllianzArena) {
      // Slightly cool the daylight at Allianz without changing other venues.
      ambientLight.r *= 0.94;
      ambientLight.g *= 0.985;
      ambientLight.b = Math.min(1, ambientLight.b * 1.025);
      keyLight.r *= 0.94;
      keyLight.g *= 0.985;
      keyLight.b = Math.min(1, keyLight.b * 1.025);
    }
    scene.ambientLight = ambientLight;
    if (this.cameraEntity?.camera) this.cameraEntity.camera.clearColor = asColor(profile.skyHex);
    if (this.stadium.sun?.light) {
      this.stadium.sun.light.color = keyLight;
      this.stadium.sun.light.intensity = profile.keyIntensity * (isAllianzArena ? 0.96 : 1);
    }
    const mats = this.stadium.materials || {};
    const setMaterial = (material, colour, shininess) => {
      if (!material) return;
      material.diffuse = asColor(colour);
      if (shininess !== undefined) material.shininess = shininess;
      material.update();
    };
    const pitchShininess = weather === 'rain' ? 92 : weather === 'snow' ? 9 : 28;
    setMaterial(mats.grass, profile.pitchTintHex, pitchShininess);
    setMaterial(mats.grassAlt, profile.pitchTintHex, pitchShininess);
    setMaterial(mats.grassDark, profile.outerGroundHex, 18);
    setMaterial(mats.ground, profile.outerGroundHex, 12);
    setMaterial(mats.concourse, profile.apronHex, weather === 'rain' ? 76 : 20);
    setMaterial(mats.seatBlue, profile.standConcreteHex, 20);
    setMaterial(mats.seatRed, profile.standConcreteHex, 20);
    setMaterial(mats.seatDark, profile.standConcreteHex, 20);
    setMaterial(mats.roof, profile.roofHex, weather === 'rain' ? 85 : 26);
    setMaterial(mats.roofEdge, profile.roofHex, weather === 'rain' ? 95 : 32);
    setMaterial(mats.structure, profile.standConcreteHex, 34);
    if (this.snowOverlay) this.snowOverlay.enabled = weather === 'snow';
    if (this.rainOverlay) this.rainOverlay.enabled = weather === 'rain';
    for (const puddle of this.rainPuddles) puddle.enabled = weather === 'rain';
    if (mats.walkoutFloor) {
      mats.walkoutFloor.diffuse = asColor(weather === 'rain' ? 0x172a35 : weather === 'snow' ? 0x9aacbb : 0x253746);
      mats.walkoutFloor.shininess = weather === 'rain' ? 88 : weather === 'snow' ? 12 : 24;
      mats.walkoutFloor.update();
    }
    if (mats.walkoutWall) {
      mats.walkoutWall.diffuse = asColor(weather === 'snow' ? 0x536475 : weather === 'rain' ? 0x111c28 : 0x172431);
      mats.walkoutWall.update();
    }
    if (mats.walkoutLight) {
      mats.walkoutLight.diffuse = asColor(weather === 'snow' ? 0xb7e4ff : weather === 'rain' ? 0x6abde0 : 0x6bd5ff);
      mats.walkoutLight.emissive = asColor(weather === 'snow' ? 0x6a9bbf : weather === 'rain' ? 0x235d84 : 0x2ba6ff);
      mats.walkoutLight.update();
    }
    for (const particle of this.weatherParticles) {
      particle.entity.enabled = particle.mode === profile.particleMode;
    }
    this.container.dataset.weather = weather;
  }

  updateWeather(dt) {
    if (!this.weatherParticles.length || this.currentWeather === 'sunny') return;
    this.weatherTime += dt;
    const focus = this.cameraEntity?.getPosition?.() || this.ball;
    const focusX = Number.isFinite(focus.x) ? focus.x : this.ball.x;
    const focusZ = Number.isFinite(focus.z) ? focus.z : this.ball.z;
    const activeMode = this.currentWeather;
    for (const particle of this.weatherParticles) {
      if (!particle.entity.enabled || particle.mode !== activeMode) continue;
      const sway = particle.mode === 'snow'
        ? Math.sin(this.weatherTime * 0.8 + particle.phase) * 0.75
        : particle.drift * 0.28;
      let x = particle.x + (particle.drift * dt) + (particle.mode === 'snow' ? sway * dt : 0.22 * dt);
      let y = particle.y - particle.fallSpeed * dt;
      let z = particle.z + (particle.mode === 'rain' ? 1.05 : Math.cos(this.weatherTime + particle.phase) * 0.24) * dt;
      const tooFar = Math.hypot(x - focusX, z - focusZ) > 33;
      if (y < 0.25 || tooFar) {
        x = focusX + (Math.random() - 0.5) * 52;
        y = 10 + Math.random() * 13;
        z = focusZ + (Math.random() - 0.5) * 44;
      }
      particle.x = x;
      particle.y = y;
      particle.z = z;
      particle.entity.setPosition(x, y, z);
    }
  }

  particleMaterial(color) {
    const key = typeof color === 'number'
      ? color >>> 0
      : parseInt(String(color).replace('#', ''), 16) >>> 0;
    if (this.particleMaterials.has(key)) return this.particleMaterials.get(key);
    const material = new pc.StandardMaterial();
    const shade = new pc.Color(
      ((key >> 16) & 255) / 255,
      ((key >> 8) & 255) / 255,
      (key & 255) / 255
    );
    material.diffuse = shade;
    material.emissive = new pc.Color(shade.r * 0.42, shade.g * 0.42, shade.b * 0.42);
    material.update();
    this.particleMaterials.set(key, material);
    return material;
  }

  spawnBallTrailPoint() {
    if (!this.app || this.disposed) return;
    const maxActive = 64;
    if (this.particles.length >= maxActive) {
      const oldest = this.particles.shift();
      oldest.entity.enabled = false;
      this.particlePool.push(oldest);
    }
    let particle = this.particlePool.pop();
    const material = this.particleMaterial(this.ballTrailColor);
    if (!particle) {
      const entity = new pc.Entity('Blitz Curler trail point');
      entity.addComponent('render', { type: 'sphere', material });
      this.app.root.addChild(entity);
      particle = { entity, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.28, baseSize: 0.06 };
    }
    const size = 0.055 + Math.random() * 0.012;
    particle.entity.render.material = material;
    particle.entity.enabled = true;
    particle.entity.setLocalScale(size, size, size);
    particle.x = this.ball.x;
    particle.y = this.ball.y;
    particle.z = this.ball.z;
    particle.vx = 0;
    particle.vy = 0;
    particle.vz = 0;
    particle.life = 0.28;
    particle.maxLife = 0.28;
    particle.baseSize = size;
    particle.entity.setPosition(particle.x, particle.y, particle.z);
    this.particles.push(particle);
  }

  spawnParticles(x, y, z, count = 8, color = 0xfacc15, speed = 3.5) {
    if (!this.app || this.disposed) return;
    const maxActive = 64;
    const safeCount = Math.max(0, Math.min(26, Math.floor(count)));
    const material = this.particleMaterial(color);
    for (let index = 0; index < safeCount; index += 1) {
      if (this.particles.length >= maxActive) {
        const oldest = this.particles.shift();
        oldest.entity.enabled = false;
        this.particlePool.push(oldest);
      }

      let particle = this.particlePool.pop();
      if (!particle) {
        const entity = new pc.Entity('Match feedback particle');
        entity.addComponent('render', { type: 'sphere', material });
        this.app.root.addChild(entity);
        particle = { entity, x, y, z, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.72, baseSize: 0.07 };
      }
      const entity = particle.entity;
      entity.render.material = material;
      entity.enabled = true;
      const size = 0.055 + Math.random() * 0.035;
      entity.setLocalScale(size, size, size);
      entity.setPosition(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const horizontal = speed * (0.28 + Math.random() * 0.72);
      particle.x = x;
      particle.y = y;
      particle.z = z;
      particle.vx = Math.cos(angle) * horizontal;
      particle.vy = 0.8 + Math.random() * speed * 0.7;
      particle.vz = Math.sin(angle) * horizontal;
      particle.life = 0.34 + Math.random() * 0.38;
      particle.maxLife = 0.72;
      particle.baseSize = size;
      this.particles.push(particle);
    }
  }

  updateParticles(dt) {
    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index];
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.entity.enabled = false;
        this.particles.splice(index, 1);
        this.particlePool.push(particle);
        continue;
      }
      particle.vy -= 7.8 * dt;
      particle.x += particle.vx * dt;
      particle.y = Math.max(0.035, particle.y + particle.vy * dt);
      particle.z += particle.vz * dt;
      particle.entity.setPosition(particle.x, particle.y, particle.z);
      const scale = particle.baseSize * Math.max(0.2, particle.life / particle.maxLife);
      particle.entity.setLocalScale(scale, scale, scale);
    }
  }

  triggerPlayStyleFlash(label, tier, color, styleId = 'technical', player = this.currentUser(), showParticles = true) {
    this.playStyleFlash = { label, tier, color };
    this.playStyleFlashTimer = 1.15;
    this.playStyleBadgePlayer = player || null;
    this.playStyleBadgeTimer = 1.15;
    if (player) {
      const icon = PLAYSTYLE_BADGE_MARKS[styleId] || PLAYSTYLE_BADGE_MARKS.technical;
      const badge = document.createElement('div');
      Object.assign(badge.style, {
        position: 'absolute', left: '0', top: '0',
        display: 'flex', alignItems: 'center', gap: '6px',
        padding: '5px 8px 5px 6px', minHeight: '34px',
        border: '1px solid ' + color,
        borderRadius: '9px',
        background: 'linear-gradient(135deg, rgba(8,16,28,.96), rgba(22,32,48,.92))',
        boxShadow: '0 0 16px ' + color + '66, 0 5px 18px rgba(0,0,0,.45)',
        color: '#f8fafc', font: '800 10px/1 ui-sans-serif, system-ui',
        letterSpacing: '.08em', whiteSpace: 'nowrap',
        transform: 'translate(-50%, -100%)',
        transition: 'opacity .12s ease',
        willChange: 'left, top, opacity',
      });
      const mark = document.createElement('span');
      mark.style.cssText = 'width:24px;height:24px;display:grid;place-items:center;border-radius:6px;background:' + color + '22;color:' + color + ';';
      mark.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + icon.path + '"/></svg>';
      const name = document.createElement('span');
      name.textContent = icon.short;
      const tierMark = document.createElement('span');
      tierMark.textContent = tier === 'signature' ? 'SHOWTIME' : tier === 'gold_plus' ? '++' : tier === 'gold' ? '+' : 'S';
      tierMark.style.cssText = 'font-size:9px;color:' + (tier === 'gold_plus' ? '#fbbf24' : tier === 'gold' ? '#fcd34d' : '#cbd5e1') + ';';
      badge.append(mark, name, tierMark);
      this.playStyleBadgeElement = badge;
      this.playStyleBadgeLayer.replaceChildren(badge);
      if (showParticles) this.spawnParticles(player.x, 2.05, player.z, tier === 'gold_plus' ? 8 : tier === 'gold' ? 6 : 4, color, 2.4);
    }
  }

  updatePitchIndicators() {
    const aimMarker = this.stadium?.aimMarker;
    const showAim = this.mode === 'playing' && this.pointerPositionValid &&
      this.mouseTarget.valid && this.keyBindings.mouseAimEnabled;
    if (aimMarker) {
      aimMarker.enabled = showAim;
      if (showAim) aimMarker.setPosition(this.mouseTarget.x, 0.075, this.mouseTarget.z);
    }
    for (const player of this.players) {
      const indicators = player.entity?.__fcIndicators;
      if (!indicators) continue;
      indicators.selected.enabled = player.team === 'home' && player.index === this.activeIndex;
      indicators.possession.enabled = this.owner === player;
      indicators.next.enabled = player.team === 'home' &&
        player.index === this.nextSelectionIndex && player.index !== this.activeIndex;
    }
    this.updatePlayStyleBadgePosition();
  }

  updatePlayStyleBadgePosition() {
    const badge = this.playStyleBadgeElement;
    const player = this.playStyleBadgePlayer;
    if (!badge || !player || this.playStyleBadgeTimer <= 0 || this.mode !== 'playing') {
      if (badge) badge.style.display = 'none';
      return;
    }
    const camera = this.cameraEntity?.camera;
    if (!camera || typeof camera.worldToScreen !== 'function') {
      badge.style.display = 'none';
      return;
    }
    const bounds = this.canvas.getBoundingClientRect();
    const worldPosition = player.entity.getPosition().clone();
    worldPosition.y += 2.28;
    const screenPosition = new pc.Vec3();
    const viewPosition = new pc.Vec3();
    camera.worldToScreen(worldPosition, screenPosition);
    camera.viewMatrix.transformPoint(worldPosition, viewPosition);
    // worldToScreen already returns CSS pixels relative to the canvas element.
    const left = screenPosition.x;
    const top = screenPosition.y;
    const visible = viewPosition.z < 0 && Number.isFinite(left) && Number.isFinite(top) &&
      left >= -80 && left <= bounds.width + 80 && top >= -70 && top <= bounds.height + 30;
    badge.style.display = visible ? 'flex' : 'none';
    if (visible) {
      badge.style.left = left + 'px';
      badge.style.top = top + 'px';
      badge.style.opacity = String(Math.min(1, this.playStyleBadgeTimer / 0.18));
    }
  }

  pushHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 100) return;
    this.lastHudPush = now;
    const user = this.currentUser();
    const total = this.stats.homePossessionTicks + this.stats.awayPossessionTicks;
    const nextPlayer = this.nextSelectionIndex === null
      ? null : this.home.find((player) => player.index === this.nextSelectionIndex) || null;
    const clockMinutes = Math.min(90, Math.floor((this.matchElapsed / Math.max(1, (this.matchConfig?.halfDurationSec || 90) * 2)) * 90));
    this.callbacks.onHudUpdate({
      clockMinutes,
      half: this.half,
      homeGoals: this.stats.homeGoals,
      awayGoals: this.stats.awayGoals,
      activePlayerName: user?.card.shortName || 'Player',
      activePlayerNumber: user?.card.jerseyNumber || 10,
      activePlayerPos: user?.card.position || 'ST',
      activePlayerOvr: user?.card.ovr || 85,
      activePlayerLevel: user?.card.level || 0,
      activePlayStyles: user?.card.playstyles || [],
      activePlayStyleFlash: null,
      activeStamina: Math.round(user?.stamina ?? 100),
      shotPower: this.shotCharge,
      chargingPass: ['pass', 'through', 'lob', 'finesse-pass', 'finesse-through', 'finesse-lob'].includes(this.chargingAction),
      ballCarrierName: this.owner?.card.shortName || null,
      ballCarrierNumber: this.owner?.card.jerseyNumber ?? null,
      nextPlayerName: nextPlayer?.card.shortName || null,
      nextPlayerNumber: nextPlayer?.card.jerseyNumber ?? null,
      finesseActive: this.heldKeys.has(this.keyBindings.finesseMod) || this.chargingAction === 'finesse',
      powerShotActive: this.heldKeys.has(this.keyBindings.powerShotMod) || this.chargingAction === 'power',
      activeSkillLabel: this.skillTimer > 0 ? this.skillLabel : null,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      radarDots: this.players.map((p) => ({
        x: clamp(p.x / HALF_LENGTH, -1, 1),
        z: clamp(p.z / HALF_WIDTH, -1, 1),
        team: p.team,
        isUser: p.team === 'home' && p.index === this.activeIndex,
        isNext: p.team === 'home' && p.index === this.nextSelectionIndex,
        hasBall: this.owner === p,
      })),
      ballNormX: clamp(this.ball.x / HALF_LENGTH, -1, 1),
      ballNormZ: clamp(this.ball.z / HALF_WIDTH, -1, 1),
      homePossessionPct: total > 0 ? Math.round((this.stats.homePossessionTicks / total) * 100) : 50,
    });
  }

  dispose() {
    this.disposed = true;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    this.updateFrameHandle?.off();
    this.updateFrameHandle = null;
    this.errorOverlay?.remove();
    this.playStyleBadgeLayer?.remove();
    for (const particle of this.particles) particle.entity.destroy();
    for (const particle of this.particlePool) particle.entity.destroy();
    this.particles = [];
    this.particlePool = [];
    for (const material of this.particleMaterials.values()) material.destroy();
    this.particleMaterials.clear();
    if (this.app) {
      this.app.destroy();
      this.app = null;
    } else if (this.graphicsDevice) {
      this.graphicsDevice.destroy();
    }
    this.canvas.remove();
  }
}
