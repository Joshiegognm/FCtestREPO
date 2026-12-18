import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BALL_RADIUS,
  BallState,
  computeAiTacticalAction,
  computeBestSwitchTarget,
  computeDribbleTouch,
  computeGkTarget,
  computePassTarget,
  computeShotVelocity,
  computeSmoothCameraTarget,
  DEFAULT_KEYBINDINGS,
  FORMATION_SLOTS,
  getPlayStyleTier,
  getSkillMoveProfile,
  getWeatherProfile,
  GOAL_DEPTH,
  GOAL_HEIGHT,
  HALF_GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  PITCH_LENGTH,
  PITCH_WIDTH,
  PLAYSTYLE_CATALOG,
  resolveGkSaveContest,
  resolveTackleContest,
  type ShotMode,
  stepBallPhysics,
  stepGoalCelebrationTimer,
  type SwitchCandidate,
} from './gameLogic';
import { soundEngine } from './audioEngine';
import {
  CameraPreset,
  KeyBindings,
  MatchConfig,
  MatchStats,
  MatchWeather,
  PlayerCard,
  PlayerPlayStyle,
  PlayStyleTier,
  RetroClub,
  SkillMoveType,
} from '../types/game';

export interface RadarDot {
  x: number; // -1..1 normalized pitch X
  z: number; // -1..1 normalized pitch Z
  team: 'home' | 'away';
  isUser: boolean;
}

export interface HudSnapshot {
  clockMinutes: number;
  half: 1 | 2;
  homeGoals: number;
  awayGoals: number;
  activePlayerName: string;
  activePlayerNumber: number;
  activePlayerPos: string;
  activePlayerOvr: number;
  activePlayerLevel: number;
  activePlayStyles: PlayerPlayStyle[];
  activePlayStyleFlash: { label: string; tier: PlayStyleTier; color: string } | null;
  activeStamina: number; // 0..100
  shotPower: number; // 0..1
  finesseActive: boolean;
  powerShotActive: boolean;
  activeSkillLabel: string | null;
  bannerText: string | null;
  bannerSubtext: string | null;
  radarDots: RadarDot[];
  ballNormX: number;
  ballNormZ: number;
  homePossessionPct: number;
}

export interface StadiumEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnd: (stats: MatchStats) => void;
  onPauseToggle: () => void;
}

interface SimPlayer {
  index: number;
  team: 'home' | 'away';
  card: PlayerCard;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number; // radians
  visualYaw: number; // smoothed 3D facing angle
  turnRate: number; // angular turn velocity for banking
  stamina: number; // 0..100
  baseX: number;
  baseZ: number;
  stridePhase: number;
  kickTimer: number;
  kickDuration: number;
  kickFoot: -1 | 1;
  kickStyle: 'shot' | 'pass' | 'lob' | 'clear';
  keeperDiveTimer: number;
  keeperDiveSide: -1 | 1;
  keeperDiveForward: -1 | 1;
  keeperDiveReach: number;
  tackleTimer: number;
  touchCooldown: number;
  stumbleTimer: number;
  aiDecisionTimer: number;
  skillTimer: number;
  skillType: SkillMoveType | null;
  skillDir: number;
  // 3D Rig references
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  torso: THREE.Group;
  headRig: THREE.Group;
  contactShadow: THREE.Mesh;
}

// Module-scope zero-GC scratch math objects
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _mouseNdc = new THREE.Vector2();
const _turfPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _turfHit = new THREE.Vector3();
const _dummy = new THREE.Object3D();

function createPitchTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Rich dual-tone manicured turf stripes + subtle cross-mow weave
  const stripes = 20;
  const stripeW = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#245f3a' : '#2b7045';
    ctx.fillRect(i * stripeW, 0, stripeW + 1, canvas.height);
  }
  const crossBands = 10;
  const bandH = canvas.height / crossBands;
  for (let j = 0; j < crossBands; j++) {
    if (j % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      ctx.fillRect(0, j * bandH, canvas.width, bandH);
    }
  }

  // Layered turf grain: fine flecks plus short directional grass fibers.
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = i % 4 === 0 ? 'rgba(12, 43, 23, 0.16)' : 'rgba(226, 244, 220, 0.035)';
    const size = 1 + Math.random() * 1.4;
    ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, size, size);
  }
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(9, 48, 24, 0.16)' : 'rgba(225, 246, 220, 0.075)';
    ctx.lineWidth = 0.55 + Math.random() * 0.35;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 1.5 + Math.random() * 2.2, y - 1.5 - Math.random() * 2.5);
    ctx.stroke();
  }

  // Pitch boundary margins inside texture (leave ~4% apron around pitch)
  const padX = canvas.width * 0.04;
  const padY = canvas.height * 0.06;
  const pw = canvas.width - padX * 2;
  const ph = canvas.height - padY * 2;
  const midX = padX + pw / 2;
  const midY = padY + ph / 2;

  // Subtle realistic goalmouth turf wear inside 6-yard boxes
  for (const gx of [padX + pw * 0.025, padX + pw - pw * 0.025]) {
    const wear = ctx.createRadialGradient(gx, midY, 6, gx, midY, ph * 0.14);
    wear.addColorStop(0, 'rgba(104, 92, 54, 0.24)');
    wear.addColorStop(1, 'rgba(104, 92, 54, 0)');
    ctx.fillStyle = wear;
    ctx.beginPath();
    ctx.arc(gx, midY, ph * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.lineWidth = 5;

  // Outer touchlines & goal lines
  ctx.strokeRect(padX, padY, pw, ph);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(midX, padY);
  ctx.lineTo(midX, padY + ph);
  ctx.stroke();

  // Center circle & spot
  const circleR = ph * 0.135;
  ctx.beginPath();
  ctx.arc(midX, midY, circleR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(midX, midY, 7, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes & 6-yard boxes
  const boxW = pw * 0.158;
  const boxH = ph * 0.59;
  const sixW = pw * 0.053;
  const sixH = ph * 0.27;
  const penSpotOffset = pw * 0.105;

  // Left box (Home)
  ctx.strokeRect(padX, midY - boxH / 2, boxW, boxH);
  ctx.strokeRect(padX, midY - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + penSpotOffset, midY, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + penSpotOffset, midY, circleR, -0.64, 0.64);
  ctx.stroke();

  // Right box (Away)
  ctx.strokeRect(padX + pw - boxW, midY - boxH / 2, boxW, boxH);
  ctx.strokeRect(padX + pw - sixW, midY - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + pw - penSpotOffset, midY, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + pw - penSpotOffset, midY, circleR, Math.PI - 0.64, Math.PI + 0.64);
  ctx.stroke();

  // Corner arcs
  const cR = 18;
  const corners: Array<[number, number, number, number]> = [
    [padX, padY, 0, Math.PI / 2],
    [padX + pw, padY, Math.PI / 2, Math.PI],
    [padX + pw, padY + ph, Math.PI, Math.PI * 1.5],
    [padX, padY + ph, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, sa, ea] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, cR, sa, ea);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle thermal-bonded seam shading
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Iconic 2008-2017 European star/pentagon tournament panels
  for (let x = 32; x < 512; x += 64) {
    for (let y = 32; y < 256; y += 64) {
      const dark = ((x + y) / 64) % 2 === 0;
      ctx.fillStyle = dark ? '#0f172a' : '#2563eb';
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const ang = (k * Math.PI * 2) / 5 - Math.PI / 2;
        const r = 17;
        const px = x + Math.cos(ang) * r;
        const py = y + Math.sin(ang) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoalNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.lineWidth = 3;
  const step = 16;
  for (let i = 0; i <= 128; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createAdBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const items = [
    { bg: '#0f172a', fg: '#d4af37', text: 'GOLDEN ERA FC  ·  2008–2017' },
    { bg: '#1e293b', fg: '#f8fafc', text: 'CHAMPIONS RETRO CUP' },
    { bg: '#14532d', fg: '#bbf7d0', text: 'ULTIMATE TEAM MARKET' },
    { bg: '#7f1d1d', fg: '#fef2f2', text: 'TOP 5 LEAGUES CLASSIC' },
  ];
  const segW = canvas.width / items.length;
  items.forEach((it, idx) => {
    ctx.fillStyle = it.bg;
    ctx.fillRect(idx * segW, 0, segW, canvas.height);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.strokeRect(idx * segW + 4, 4, segW - 8, canvas.height - 8);
    ctx.fillStyle = it.fg;
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(it.text, idx * segW + segW / 2, canvas.height / 2);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function createKitFabricTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e6e6e6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Fine interlaced knit pattern; the material's team colour supplies the actual kit colour.
  for (let y = 0; y < canvas.height; y += 2) {
    ctx.strokeStyle = y % 4 === 0 ? 'rgba(30, 35, 40, 0.055)' : 'rgba(255, 255, 255, 0.075)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(canvas.width, y + 0.5);
    ctx.stroke();
  }
  for (let x = 0; x < canvas.width; x += 3) {
    ctx.strokeStyle = x % 6 === 0 ? 'rgba(30, 35, 40, 0.045)' : 'rgba(255, 255, 255, 0.055)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, canvas.height);
    ctx.stroke();
  }
  for (let i = 0; i < 900; i++) {
    const tone = i % 2 === 0 ? 'rgba(15, 23, 42, 0.045)' : 'rgba(255, 255, 255, 0.06)';
    ctx.fillStyle = tone;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 1, 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

export class StadiumMatchEngine {
  private container: HTMLElement;
  private callbacks: StadiumEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;

  private mode: 'title' | 'playing' | 'paused' | 'gameover' = 'title';
  private cameraPreset: CameraPreset = 'tele';
  private keyBindings: KeyBindings = { ...DEFAULT_KEYBINDINGS };

  // Match & physics state
  private matchConfig: MatchConfig | null = null;
  private players: SimPlayer[] = [];
  private playersGroup = new THREE.Group();
  private ballMesh!: THREE.Mesh;
  private ballShadowMesh!: THREE.Mesh;
  private activeRingMesh!: THREE.Mesh;
  private nextSwitchRingMesh!: THREE.Mesh;
  private aimArrowMesh!: THREE.Mesh;
  private cursorRingMesh!: THREE.Mesh;
  private ball: BallState = {
    x: 0,
    y: BALL_RADIUS,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spinY: 0,
    lastTouchTeam: null,
    lastTouchPlayerName: '',
  };

  private userControlledIdx = 9;
  private lastControlPlayer: SimPlayer | null = null;
  private autoSwitchCooldown = 0;
  private matchElapsedSec = 0;
  private half: 1 | 2 = 1;
  private bannerTimer = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private goalCelebrationTimer = 0;
  private celebrationTeam: 'home' | 'away' | null = null;
  private celebrationScorerIdx = 9;
  private celebrationElapsed = 0;
  private celebrationTargetX = 0;
  private celebrationTargetZ = 0;
  private celebrationConfettiTimer = 0;
  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private activeSkillLabel: string | null = null;
  private skillLabelTimer = 0;
  private playStyleFlash: { label: string; tier: PlayStyleTier; color: string } | null = null;
  private playStyleFlashTimer = 0;
  private ballTrailTimer = 0;
  private ballTrailColor = 0xfacc15;
  private ballTrailAccum = 0;
  private rapidTrailAccum = 0;
  private quickstepBurstTimer = 0;
  private wasSprintingLastFrame = false;
  private lastShotPowerTier: PlayStyleTier | null = null;
  private lastShotFinesseTier: PlayStyleTier | null = null;
  private switchCandidatesScratch: SwitchCandidate[] = [];

  private stats: MatchStats = {
    homeGoals: 0,
    awayGoals: 0,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homePossessionTicks: 0,
    awayPossessionTicks: 0,
    homeTackles: 0,
    awayTackles: 0,
    goalScorers: [],
  };

  // Input tracking
  private heldKeys = new Set<string>();
  private justPressed = new Set<string>();
  private passBufferTimer = 0;
  private passBufferMode: 'pass' | 'through' | 'lob' = 'pass';
  private chargingAction: 'shoot' | 'finesse' | 'power' | 'lob' | null = null;
  private chargeSource: 'mouse' | 'key' | null = null;
  private chargeAmount = 0;
  private mouseWorldX = 2;
  private mouseWorldZ = 0;
  private hasMouseMoved = false;
  private lastHudPush = 0;

  // Pooled burst particles (turf kicks / goal confetti / PlayStyle ball trails)
  private particleMesh!: THREE.InstancedMesh;
  private particleCount = 120;
  private particles: Array<{
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    color: THREE.Color;
  }> = [];

  private shadowTex: THREE.CanvasTexture;
  private fabricTex: THREE.CanvasTexture;
  private snowTex: THREE.CanvasTexture | null = null;
  private currentWeather: MatchWeather = 'sunny';
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private sidelineFill!: THREE.DirectionalLight;
  private pitchMat!: THREE.MeshStandardMaterial;
  private outerGroundMat!: THREE.MeshStandardMaterial;
  private apronMat!: THREE.MeshStandardMaterial;
  private standConcreteMat!: THREE.MeshStandardMaterial;
  private roofMat!: THREE.MeshStandardMaterial;
  private snowOverlayMat!: THREE.MeshStandardMaterial;
  private snowOverlayMesh!: THREE.Mesh;
  private rainMesh!: THREE.InstancedMesh;
  private snowMesh!: THREE.InstancedMesh;
  private rainCount = 340;
  private snowCount = 260;
  private weatherTime = 0;
  private weatherDummy = new THREE.Object3D();
  private rainDrops: Array<{ x: number; y: number; z: number; speed: number; len: number }> = [];
  private snowFlakes: Array<{ x: number; y: number; z: number; speed: number; phase: number; size: number }> = [];
  private ballImpactTimer = 0;
  private ballImpactStrength = 0;
  private camFocusX = 0;
  private camFocusZ = 0;
  private camLookX = 0;
  private camLookZ = 0;
  private lastTime = performance.now();
  private titleAngle = 0;

  constructor(
    container: HTMLElement,
    callbacks: StadiumEngineCallbacks,
    initialKeyBindings: KeyBindings,
    initialCamera: CameraPreset,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.keyBindings = { ...initialKeyBindings };
    this.cameraPreset = initialCamera;

    // Software WebGL detection per threejs skill
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x101a27);
    this.scene.fog = new THREE.FogExp2(0x101a27, 0.0037);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 420);
    this.camera.position.set(0, 34, 48);
    this.camera.lookAt(0, 0, 0);

    // Mandatory studio PBR environment map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.shadowTex = createContactShadowTexture();
    this.fabricTex = createKitFabricTexture();
    this.fabricTex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.buildLighting();
    this.buildStadium();
    this.buildWeatherSystem();
    this.buildBallAndIndicators();
    this.buildParticlePool();
    this.applyWeather('sunny');
    this.scene.add(this.playersGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
  }

  private buildLighting() {
    // Cool twilight sky / emerald turf bounce fill
    const hemi = new THREE.HemisphereLight(0x9bc8f5, 0x173d27, 0.86);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    // Warm primary stadium floodlight key light (2048px crisp shadow map on GPU)
    const keyLight = new THREE.DirectionalLight(0xfff0dc, 1.9);
    keyLight.position.set(36, 54, 42);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = this.isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.mapSize.height = this.isSoftwareGl ? 1024 : 2048;
    keyLight.shadow.camera.left = -64;
    keyLight.shadow.camera.right = 64;
    keyLight.shadow.camera.top = 46;
    keyLight.shadow.camera.bottom = -46;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 145;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    this.keyLight = keyLight;
    this.scene.add(keyLight);

    // Cool opposite rim light to sculpt athletic jersey/shoulder silhouettes
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.92);
    rimLight.position.set(-42, 32, -38);
    this.rimLight = rimLight;
    this.scene.add(rimLight);

    // Low, cool stadium-side fill separates dark kits from the stands without flattening shadows.
    const sidelineFill = new THREE.DirectionalLight(0x8dbdff, 0.34);
    sidelineFill.position.set(8, 18, -34);
    this.sidelineFill = sidelineFill;
    this.scene.add(sidelineFill);

    keyLight.shadow.radius = this.isSoftwareGl ? 2 : 3;
    keyLight.shadow.bias = -0.00028;
    keyLight.shadow.normalBias = 0.024;
    keyLight.shadow.camera.updateProjectionMatrix();
  }

  private buildStadium() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Extended stadium ground skirt so outdoor horizon never looks like a floating slab
    this.outerGroundMat = new THREE.MeshStandardMaterial({ color: 0x0f1a29, roughness: 0.95, metalness: 0 });
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 460),
      this.outerGroundMat,
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    this.scene.add(outerGround);

    // Track / technical apron around pitch
    this.apronMat = new THREE.MeshStandardMaterial({ color: 0x162a2c, roughness: 0.9, metalness: 0.05 });
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH_LENGTH + 20, PITCH_WIDTH + 18),
      this.apronMat,
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.02;
    apron.receiveShadow = true;
    this.scene.add(apron);

    // Mowed Pitch Surface (includes 4% apron baked into texture)
    const pitchTex = createPitchTexture();
    pitchTex.anisotropy = maxAniso;
    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.02,
    });
    this.pitchMat = pitchMat;
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH_LENGTH / 0.92, PITCH_WIDTH / 0.88),
      pitchMat,
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0;
    pitch.receiveShadow = true;
    this.scene.add(pitch);

    // Subtle frosted snow dusting overlay (visible only in Snow weather)
    const snowCanvas = document.createElement('canvas');
    snowCanvas.width = 256;
    snowCanvas.height = 192;
    const sCtx = snowCanvas.getContext('2d')!;
    sCtx.fillStyle = 'rgba(241, 247, 255, 0.55)';
    sCtx.fillRect(0, 0, 256, 192);
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 192;
      const r = 4 + Math.random() * 14;
      const grad = sCtx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, i % 3 === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(220,235,248,0.28)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      sCtx.fillStyle = grad;
      sCtx.beginPath();
      sCtx.arc(x, y, r, 0, Math.PI * 2);
      sCtx.fill();
    }
    this.snowTex = new THREE.CanvasTexture(snowCanvas);
    this.snowTex.colorSpace = THREE.SRGBColorSpace;
    this.snowOverlayMat = new THREE.MeshStandardMaterial({
      map: this.snowTex,
      color: 0xf1f7ff,
      transparent: true,
      opacity: 0,
      roughness: 0.96,
      metalness: 0,
      depthWrite: false,
    });
    this.snowOverlayMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH_LENGTH / 0.92, PITCH_WIDTH / 0.88),
      this.snowOverlayMat,
    );
    this.snowOverlayMesh.rotation.x = -Math.PI / 2;
    this.snowOverlayMesh.position.y = 0.008;
    this.snowOverlayMesh.receiveShadow = true;
    this.snowOverlayMesh.visible = false;
    this.scene.add(this.snowOverlayMesh);

    // 3D Goals at -HALF_LENGTH and +HALF_LENGTH
    this.buildGoal(-1);
    this.buildGoal(1);

    // Perimeter LED Ad Boards (multi-part frames)
    const adTex = createAdBoardTexture();
    adTex.anisotropy = maxAniso;
    const adMat = new THREE.MeshStandardMaterial({
      map: adTex,
      emissive: 0x222222,
      emissiveMap: adTex,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });

    const northBoard = new THREE.Mesh(new THREE.BoxGeometry(PITCH_LENGTH + 4, 1.05, 0.35), adMat);
    northBoard.position.set(0, 0.52, -HALF_WIDTH - 4.4);
    this.scene.add(northBoard);

    const southBoard = northBoard.clone();
    southBoard.position.z = HALF_WIDTH + 4.4;
    this.scene.add(southBoard);

    // Tiered Stadium Grandstands (North, South, West, East)
    const standConcreteMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82, metalness: 0.1 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.55 });
    this.standConcreteMat = standConcreteMat;
    this.roofMat = roofMat;
    const crowdBodyGeo = new THREE.CapsuleGeometry(0.22, 0.48, 3, 7);
    const crowdHeadGeo = new THREE.SphereGeometry(0.115, 9, 7);
    const crowdBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
    const crowdHeadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });

    const crowdColors = [
      new THREE.Color(0xb91c1c),
      new THREE.Color(0x1d4ed8),
      new THREE.Color(0xf8fafc),
      new THREE.Color(0xeab308),
      new THREE.Color(0x334155),
      new THREE.Color(0x047857),
      new THREE.Color(0x7c3aed),
      new THREE.Color(0xf97316),
    ];
    const crowdSkinColors = [
      new THREE.Color(0xf1c7a5),
      new THREE.Color(0xd9a27d),
      new THREE.Color(0xb97850),
      new THREE.Color(0x875333),
      new THREE.Color(0x603b2b),
    ];

    // Build 4 stands with lightweight instanced human silhouettes.
    const crowdBodyMatrices: THREE.Matrix4[] = [];
    const crowdHeadMatrices: THREE.Matrix4[] = [];
    const crowdColorIndices: number[] = [];
    const crowdSkinColorIndices: number[] = [];

    const addStand = (
      x: number,
      z: number,
      length: number,
      rotY: number,
    ) => {
      const standGroup = new THREE.Group();
      standGroup.position.set(x, 0, z);
      standGroup.rotation.y = rotY;

      // 3 stepped concrete tiers
      for (let tier = 0; tier < 3; tier++) {
        const tierMesh = new THREE.Mesh(
          new THREE.BoxGeometry(length, 3.2, 5.4),
          standConcreteMat,
        );
        tierMesh.position.set(0, 1.6 + tier * 3.1, -tier * 4.8);
        standGroup.add(tierMesh);

        // Crowd seats on each tier
        const cols = Math.floor(length / 3.2);
        for (let c = 0; c < cols; c++) {
          for (let r = 0; r < 2; r++) {
            const lx = -length / 2 + 1.6 + c * 3.2;
            const ly = 3.4 + tier * 3.1 + r * 0.55;
            const lz = 1.6 - tier * 4.8 - r * 1.4;
            const bodyLean = (Math.random() - 0.5) * 0.16;
            _dummy.position.set(lx, ly + 0.46, lz);
            _dummy.rotation.set(bodyLean, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.12);
            _dummy.scale.set(0.82 + Math.random() * 0.12, 0.82 + Math.random() * 0.16, 0.72 + Math.random() * 0.12);
            _dummy.updateMatrix();
            // Transform each individual spectator into stadium/world space.
            standGroup.updateMatrixWorld(true);
            const bodyWorldMat = new THREE.Matrix4().multiplyMatrices(standGroup.matrixWorld, _dummy.matrix);
            crowdBodyMatrices.push(bodyWorldMat);

            _dummy.position.set(lx, ly + 1.02, lz + 0.015);
            _dummy.rotation.set(0, (Math.random() - 0.5) * 0.5, 0);
            _dummy.scale.set(0.92, 0.96, 0.92);
            _dummy.updateMatrix();
            const headWorldMat = new THREE.Matrix4().multiplyMatrices(standGroup.matrixWorld, _dummy.matrix);
            crowdHeadMatrices.push(headWorldMat);
            crowdColorIndices.push(Math.floor(Math.random() * crowdColors.length));
            crowdSkinColorIndices.push(Math.floor(Math.random() * crowdSkinColors.length));
          }
        }
      }

      // Cantilever stadium roof & front fascia
      const roof = new THREE.Mesh(new THREE.BoxGeometry(length + 4, 0.9, 15), roofMat);
      roof.position.set(0, 15.5, -5.5);
      roof.rotation.x = 0.08;
      standGroup.add(roof);

      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(length + 4, 0.7, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.3, metalness: 0.75 }),
      );
      fascia.position.set(0, 15.0, 2.0);
      standGroup.add(fascia);

      this.scene.add(standGroup);
    };

    addStand(0, -HALF_WIDTH - 12, PITCH_LENGTH + 18, 0);
    addStand(0, HALF_WIDTH + 12, PITCH_LENGTH + 18, Math.PI);
    addStand(-HALF_LENGTH - 13, 0, PITCH_WIDTH + 16, Math.PI / 2);
    addStand(HALF_LENGTH + 13, 0, PITCH_WIDTH + 16, -Math.PI / 2);

    // Instanced crowd bodies and heads: detailed enough to read as people at match distance.
    const crowdBodies = new THREE.InstancedMesh(crowdBodyGeo, crowdBodyMat, crowdBodyMatrices.length);
    const crowdHeads = new THREE.InstancedMesh(crowdHeadGeo, crowdHeadMat, crowdHeadMatrices.length);
    for (let i = 0; i < crowdBodyMatrices.length; i++) {
      crowdBodies.setMatrixAt(i, crowdBodyMatrices[i]);
      crowdBodies.setColorAt(i, crowdColors[crowdColorIndices[i]]);
      crowdHeads.setMatrixAt(i, crowdHeadMatrices[i]);
      crowdHeads.setColorAt(i, crowdSkinColors[crowdSkinColorIndices[i]]);
    }
    crowdBodies.instanceMatrix.needsUpdate = true;
    crowdHeads.instanceMatrix.needsUpdate = true;
    if (crowdBodies.instanceColor) crowdBodies.instanceColor.needsUpdate = true;
    if (crowdHeads.instanceColor) crowdHeads.instanceColor.needsUpdate = true;
    crowdBodies.computeBoundingSphere();
    crowdHeads.computeBoundingSphere();
    this.scene.add(crowdBodies, crowdHeads);

    // 4 Corner Floodlight Towers (multi-part composite pylons + glowing lamp heads)
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.7 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e7,
      emissive: 0xfff3d1,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const corners: Array<[number, number]> = [
      [-HALF_LENGTH - 15, -HALF_WIDTH - 14],
      [HALF_LENGTH + 15, -HALF_WIDTH - 14],
      [-HALF_LENGTH - 15, HALF_WIDTH + 14],
      [HALF_LENGTH + 15, HALF_WIDTH + 14],
    ];
    for (const [tx, tz] of corners) {
      const tower = new THREE.Group();
      tower.position.set(tx, 0, tz);
      tower.lookAt(0, 0, 0);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 30, 8), pylonMat);
      mast.position.y = 15;
      tower.add(mast);

      const head = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.2, 0.8), pylonMat);
      head.position.set(0, 30.5, 0.4);
      head.rotation.x = 0.42;
      tower.add(head);

      const lamps = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.5, 0.25), lampMat);
      lamps.position.set(0, 30.4, 0.85);
      lamps.rotation.x = 0.42;
      tower.add(lamps);

      const halo = new THREE.Mesh(
        new THREE.CircleGeometry(6.2, 16),
        new THREE.MeshBasicMaterial({
          color: 0xfff3d1,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        }),
      );
      halo.position.set(0, 30.4, 1.05);
      halo.rotation.x = 0.42;
      tower.add(halo);

      this.scene.add(tower);
    }

    // 4 Corner Flagpoles with fluttering triangular pennants
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.4 });
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0);
    flagShape.lineTo(0.45, -0.14);
    flagShape.lineTo(0, -0.28);
    flagShape.closePath();
    const flagGeo = new THREE.ShapeGeometry(flagShape);

    const pitchCorners: Array<[number, number, number]> = [
      [-HALF_LENGTH, -HALF_WIDTH, 0.3],
      [HALF_LENGTH, -HALF_WIDTH, Math.PI - 0.3],
      [-HALF_LENGTH, HALF_WIDTH, -0.3],
      [HALF_LENGTH, HALF_WIDTH, -Math.PI + 0.3],
    ];
    for (const [fx, fz, fyRot] of pitchCorners) {
      const poleGroup = new THREE.Group();
      poleGroup.position.set(fx, 0, fz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.55, 8), poleMat);
      pole.position.y = 0.775;
      poleGroup.add(pole);

      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.position.set(0, 1.52, 0);
      flag.rotation.y = fyRot;
      poleGroup.add(flag);
      this.scene.add(poleGroup);
    }

    // Technical Area Team Dugouts along far touchline (north side so camera view stays unobstructed)
    const dugoutFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
    const dugoutGlassMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.35,
      roughness: 0.15,
      metalness: 0.2,
    });
    const dugoutSeatMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    for (const sideX of [-11.5, 11.5]) {
      const dugout = new THREE.Group();
      dugout.position.set(sideX, 0, -HALF_WIDTH - 2.65);

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.9, 0.15), dugoutGlassMat);
      backWall.position.set(0, 0.95, -0.7);
      dugout.add(backWall);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.1, 1.65), dugoutFrameMat);
      roof.position.set(0, 1.95, -0.05);
      roof.rotation.x = 0.12;
      dugout.add(roof);

      const bench = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.42, 0.55), dugoutSeatMat);
      bench.position.set(0, 0.32, -0.22);
      dugout.add(bench);

      for (const sx of [-3.35, 3.35]) {
        const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.9, 1.5), dugoutFrameMat);
        sidePanel.position.set(sx, 0.95, -0.05);
        dugout.add(sidePanel);
      }

      this.scene.add(dugout);
    }
  }

  private buildGoal(sideSign: -1 | 1) {
    const goalGroup = new THREE.Group();
    const goalX = sideSign * HALF_LENGTH;
    goalGroup.position.set(goalX, 0, 0);

    const postMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.22,
      metalness: 0.68,
    });

    const postGeo = new THREE.CylinderGeometry(0.095, 0.095, GOAL_HEIGHT, 14);
    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(0, GOAL_HEIGHT / 2, -HALF_GOAL_WIDTH);
    leftPost.castShadow = !this.isSoftwareGl;
    goalGroup.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(0, GOAL_HEIGHT / 2, HALF_GOAL_WIDTH);
    rightPost.castShadow = !this.isSoftwareGl;
    goalGroup.add(rightPost);

    const crossbar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, HALF_GOAL_WIDTH * 2 + 0.19, 14),
      postMat,
    );
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(0, GOAL_HEIGHT, 0);
    crossbar.castShadow = !this.isSoftwareGl;
    goalGroup.add(crossbar);

    // Back stanchions & base frame
    const stanchionGeo = new THREE.CylinderGeometry(0.055, 0.055, GOAL_DEPTH, 10);
    for (const zOff of [-HALF_GOAL_WIDTH, HALF_GOAL_WIDTH]) {
      const topBar = new THREE.Mesh(stanchionGeo, postMat);
      topBar.rotation.z = Math.PI / 2;
      topBar.position.set(sideSign * (GOAL_DEPTH / 2), GOAL_HEIGHT, zOff);
      goalGroup.add(topBar);

      const groundBar = new THREE.Mesh(stanchionGeo, postMat);
      groundBar.rotation.z = Math.PI / 2;
      groundBar.position.set(sideSign * (GOAL_DEPTH / 2), 0.05, zOff);
      goalGroup.add(groundBar);

      const backPost = new THREE.Mesh(postGeo, postMat);
      backPost.position.set(sideSign * GOAL_DEPTH, GOAL_HEIGHT / 2, zOff);
      goalGroup.add(backPost);
    }

    const backBaseBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, HALF_GOAL_WIDTH * 2, 10),
      postMat,
    );
    backBaseBar.rotation.x = Math.PI / 2;
    backBaseBar.position.set(sideSign * GOAL_DEPTH, 0.05, 0);
    goalGroup.add(backBaseBar);

    // Crisp woven goal net mesh texture
    const backNetTex = createGoalNetTexture();
    backNetTex.repeat.set(16, 6);
    const backNetMat = new THREE.MeshStandardMaterial({
      map: backNetTex,
      transparent: true,
      alphaTest: 0.12,
      roughness: 0.7,
      side: THREE.DoubleSide,
    });

    const sideNetTex = createGoalNetTexture();
    sideNetTex.repeat.set(6, 6);
    const sideNetMat = new THREE.MeshStandardMaterial({
      map: sideNetTex,
      transparent: true,
      alphaTest: 0.12,
      roughness: 0.7,
      side: THREE.DoubleSide,
    });

    const backNet = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF_GOAL_WIDTH * 2, GOAL_HEIGHT),
      backNetMat,
    );
    backNet.rotation.y = Math.PI / 2;
    backNet.position.set(sideSign * GOAL_DEPTH, GOAL_HEIGHT / 2, 0);
    goalGroup.add(backNet);

    const topNet = new THREE.Mesh(
      new THREE.PlaneGeometry(GOAL_DEPTH, HALF_GOAL_WIDTH * 2),
      backNetMat,
    );
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(sideSign * (GOAL_DEPTH / 2), GOAL_HEIGHT, 0);
    goalGroup.add(topNet);

    for (const zOff of [-HALF_GOAL_WIDTH, HALF_GOAL_WIDTH]) {
      const sideNet = new THREE.Mesh(
        new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT),
        sideNetMat,
      );
      sideNet.position.set(sideSign * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, zOff);
      goalGroup.add(sideNet);
    }

    this.scene.add(goalGroup);
  }

  private buildBallAndIndicators() {
    const ballTex = createBallTexture();
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 24, 18),
      new THREE.MeshStandardMaterial({
        map: ballTex,
        color: 0xffffff,
        roughness: 0.28,
        metalness: 0.12,
      }),
    );
    this.ballMesh.castShadow = !this.isSoftwareGl;
    this.ballMesh.position.set(0, BALL_RADIUS, 0);
    this.scene.add(this.ballMesh);

    this.ballShadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(BALL_RADIUS * 1.65, 16),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      }),
    );
    this.ballShadowMesh.rotation.x = -Math.PI / 2;
    this.ballShadowMesh.position.y = 0.015;
    this.ballShadowMesh.renderOrder = 1;
    this.scene.add(this.ballShadowMesh);

    // Active Player Selection Ring
    this.activeRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.92, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }),
    );
    this.activeRingMesh.rotation.x = -Math.PI / 2;
    this.activeRingMesh.position.y = 0.025;
    this.scene.add(this.activeRingMesh);

    // Next-Switch Target Ring (subtle cyan ring showing who Switch Player will select)
    this.nextSwitchRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.72, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    this.nextSwitchRingMesh.rotation.x = -Math.PI / 2;
    this.nextSwitchRingMesh.position.y = 0.022;
    this.nextSwitchRingMesh.visible = false;
    this.scene.add(this.nextSwitchRingMesh);

    // FIFA 20 Mouse/Directional Aim Chevron
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.35);
    arrowShape.lineTo(0.85, 0);
    arrowShape.lineTo(0, -0.35);
    arrowShape.lineTo(0.22, 0);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    arrowGeo.rotateX(-Math.PI / 2);
    this.aimArrowMesh = new THREE.Mesh(
      arrowGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.aimArrowMesh.position.y = 0.03;
    this.scene.add(this.aimArrowMesh);

    // Subtle mouse turf steering reticle
    this.cursorRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.36, 20),
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    this.cursorRingMesh.rotation.x = -Math.PI / 2;
    this.cursorRingMesh.position.y = 0.024;
    this.cursorRingMesh.visible = false;
    this.scene.add(this.cursorRingMesh);
  }

  private buildParticlePool() {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, this.particleCount);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push({
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        color: new THREE.Color(0xffffff),
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);
  }

  private spawnParticles(x: number, y: number, z: number, count: number, colorHex: number, speed = 5) {
    let spawned = 0;
    for (let i = 0; i < this.particleCount && spawned < count; i++) {
      const p = this.particles[i];
      if (p.life <= 0) {
        p.x = x;
        p.y = y;
        p.z = z;
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.35 + Math.random() * 0.85) * speed;
        p.vx = Math.cos(ang) * spd;
        p.vy = 2.5 + Math.random() * speed * 0.9;
        p.vz = Math.sin(ang) * spd;
        p.maxLife = 0.45 + Math.random() * 0.55;
        p.life = p.maxLife;
        p.color.setHex(colorHex);
        spawned++;
      }
    }
  }

  private createPlayerMesh(card: PlayerCard, club: RetroClub, isGk: boolean): {
    group: THREE.Group;
    contactShadow: THREE.Mesh;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    leftShin: THREE.Group;
    rightShin: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftForearm: THREE.Group;
    rightForearm: THREE.Group;
    torso: THREE.Group;
    headRig: THREE.Group;
  } {
    const group = new THREE.Group();
    const faceSeed = Array.from(card.id).reduce(
      (seed, character) => (Math.imul(seed, 31) + character.charCodeAt(0)) >>> 0,
      17,
    );
    const buildScale = 0.96 + (faceSeed % 6) * 0.016;
    group.scale.set(buildScale, 0.975 + ((faceSeed >>> 3) % 5) * 0.014, buildScale);

    const jerseyColor = isGk ? '#10b981' : club.primaryColor;
    const trimColor = isGk ? '#064e3b' : club.secondaryColor;
    const shortsColor = isGk ? '#0f172a' : club.shortsColor;
    const socksColor = isGk ? '#10b981' : club.socksColor;

    // Distinct PBR roughness contrast: matte cotton/poly fabric vs mid-sheen skin vs glossy synthetic boots
    const jerseyMat = new THREE.MeshStandardMaterial({
      color: jerseyColor,
      map: this.fabricTex,
      bumpMap: this.fabricTex,
      bumpScale: 0.012,
      roughness: 0.88,
      metalness: 0.0,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.48, metalness: 0.08 });
    const shortsMat = new THREE.MeshStandardMaterial({
      color: shortsColor,
      map: this.fabricTex,
      bumpMap: this.fabricTex,
      bumpScale: 0.01,
      roughness: 0.9,
      metalness: 0.0,
    });
    const socksMat = new THREE.MeshStandardMaterial({
      color: socksColor,
      map: this.fabricTex,
      roughness: 0.9,
      metalness: 0.0,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: card.appearance.skinTone, roughness: 0.68, metalness: 0.0 });
    const hairMat = new THREE.MeshStandardMaterial({ color: card.appearance.hairColor, roughness: 0.88, metalness: 0.02 });
    const bootMat = new THREE.MeshStandardMaterial({ color: card.appearance.bootColor, roughness: 0.24, metalness: 0.35 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.32, metalness: 0.55 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.46, metalness: 0.05 });

    // Grounded contact shadow disc
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.58, 18),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.015;
    group.add(contactShadow);

    // Sculpted Athletic Torso (V-tapered chest, deltoid shoulders, collar ring, sash/panel, waist)
    const torso = new THREE.Group();
    torso.position.y = 0.94;

    const chestProfile = [
      new THREE.Vector2(0.145, -0.025),
      new THREE.Vector2(0.17, 0.015),
      new THREE.Vector2(0.185, 0.12),
      new THREE.Vector2(0.215, 0.28),
      new THREE.Vector2(0.238, 0.43),
      new THREE.Vector2(0.225, 0.53),
      new THREE.Vector2(0.17, 0.58),
      new THREE.Vector2(0, 0.58),
    ];
    const chest = new THREE.Mesh(new THREE.LatheGeometry(chestProfile, 20), jerseyMat);
    chest.position.y = 0.02;
    chest.scale.set(1.04, 1.0, 0.76);
    chest.castShadow = !this.isSoftwareGl;
    torso.add(chest);

    const shoulderGeo = new THREE.SphereGeometry(0.092, 10, 8);
    const lShoulder = new THREE.Mesh(shoulderGeo, jerseyMat);
    lShoulder.position.set(-0.24, 0.52, 0);
    const rShoulder = new THREE.Mesh(shoulderGeo, jerseyMat);
    rShoulder.position.set(0.24, 0.52, 0);
    torso.add(lShoulder, rShoulder);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.024, 8, 16), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.58, 0.01);
    torso.add(collar);

    const shirtPanel = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.43, 0.012), trimMat);
    shirtPanel.position.set(0.13, 0.30, 0.174);
    shirtPanel.rotation.z = -0.05;
    torso.add(shirtPanel);

    const clubBadge = new THREE.Mesh(
      new THREE.CircleGeometry(0.043, 18),
      new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.62, metalness: 0.08 }),
    );
    clubBadge.position.set(-0.105, 0.39, 0.188);
    torso.add(clubBadge);

    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.195, 0.21, 18), shortsMat);
    hips.position.y = -0.04;
    hips.scale.set(1.1, 1.0, 0.72);
    torso.add(hips);

    // Sculpted Neck, Cranium, Jaw & Styled Hair
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.074, 0.11, 14), skinMat);
    neck.position.y = 0.62;
    torso.add(neck);

    // Head is mounted on its own pivot so it can counter-rotate during sprints and turns.
    const headRig = new THREE.Group();
    headRig.position.y = 0.78;
    torso.add(headRig);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 28, 20), skinMat);
    const headWidth = 0.88 + (faceSeed % 7) * 0.018;
    const headHeight = 1.02 + ((faceSeed >>> 4) % 6) * 0.025;
    head.scale.set(headWidth, headHeight, 0.96 + ((faceSeed >>> 7) % 4) * 0.018);
    head.castShadow = !this.isSoftwareGl;
    headRig.add(head);

    // Small facial landmarks and subtle per-player proportions prevent cloned faces.
    const earGeo = new THREE.SphereGeometry(0.037, 10, 8);
    const leftEar = new THREE.Mesh(earGeo, skinMat);
    leftEar.position.set(-0.151 * headWidth, 0, 0.008);
    leftEar.scale.set(0.78, 1.18, 0.62);
    const rightEar = leftEar.clone();
    rightEar.position.x *= -1;
    headRig.add(leftEar, rightEar);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 12), skinMat);
    nose.position.set(0, -0.015, 0.156);
    nose.scale.set(0.52 + (faceSeed % 4) * 0.045, 0.86, 0.82);
    headRig.add(nose);

    const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34 });
    const irisPalette = [0x4b3022, 0x3b2418, 0x526b45, 0x54758a, 0x6b4934];
    const irisMat = new THREE.MeshStandardMaterial({
      color: irisPalette[(faceSeed >>> 5) % irisPalette.length],
      roughness: 0.42,
    });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.32 });
    const eyeGeo = new THREE.SphereGeometry(0.023, 10, 8);
    const irisGeo = new THREE.SphereGeometry(0.011, 8, 7);
    const pupilGeo = new THREE.SphereGeometry(0.0055, 7, 6);
    const browGeo = new THREE.CapsuleGeometry(0.009, 0.045, 2, 5);
    const eyeSpacing = 0.052 + ((faceSeed >>> 2) % 4) * 0.003;
    for (const eyeX of [-eyeSpacing, eyeSpacing]) {
      const eye = new THREE.Mesh(eyeGeo, eyeWhiteMat);
      eye.position.set(eyeX, 0.035, 0.137);
      eye.scale.set(1.0, 0.78 + (faceSeed % 3) * 0.04, 0.5);
      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(eyeX, 0.035, 0.151);
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(eyeX, 0.035, 0.16);
      const brow = new THREE.Mesh(browGeo, hairMat);
      brow.position.set(eyeX, 0.074, 0.133);
      brow.rotation.z = eyeX < 0 ? 0.12 : -0.12;
      brow.rotation.x = ((faceSeed % 3) - 1) * 0.08;
      headRig.add(eye, iris, pupil, brow);
    }

    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.008, 0.008),
      new THREE.MeshStandardMaterial({ color: 0x713f36, roughness: 0.82 }),
    );
    mouth.position.set(0, -0.085, 0.151);
    headRig.add(mouth);

    // A light moustache or short beard is deterministic per card, not random per match.
    const facialHairStyle = faceSeed % 5;
    if (facialHairStyle === 1 || facialHairStyle === 3) {
      const facialHairMat = new THREE.MeshStandardMaterial({
        color: card.appearance.hairColor,
        roughness: 0.94,
      });
      const moustache = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.012, 0.032, 2, 6),
        facialHairMat,
      );
      moustache.position.set(0, -0.055, 0.153);
      headRig.add(moustache);
    } else if (facialHairStyle === 2 || facialHairStyle === 4) {
      const facialHair = new THREE.Mesh(
        new THREE.SphereGeometry(0.157, 18, 12, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.39),
        new THREE.MeshStandardMaterial({ color: card.appearance.hairColor, roughness: 0.94 }),
      );
      facialHair.scale.set(0.96, 1.02, 1.025);
      facialHair.position.set(0, -0.012, 0.004);
      headRig.add(facialHair);
    }

    const style = card.appearance.hairStyle;
    const hairCapGeo = new THREE.SphereGeometry(0.176, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
    hairCap.position.set(0, 0.062, -0.012);
    if (style === 'afro') {
      hairCap.scale.set(1.15, 1.12, 1.12);
      headRig.add(hairCap);
      // Curled silhouette on top of the base cap.
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * Math.PI * 2;
        const radius = i % 3 === 0 ? 0.105 : 0.078;
        const curl = new THREE.Mesh(new THREE.SphereGeometry(0.039, 8, 7), hairMat);
        curl.position.set(Math.cos(angle) * radius, 0.13 + (i % 4) * 0.012, -0.012 + Math.sin(angle) * radius * 0.82);
        headRig.add(curl);
      }
    } else {
      if (style === 'buzz') {
        hairCap.scale.set(0.97, 0.60, 0.98);
      } else if (style === 'slick') {
        hairCap.scale.set(1.02, 0.76, 1.12);
      } else if (style === 'long') {
        hairCap.scale.set(1.02, 0.94, 1.04);
      } else {
        hairCap.scale.set(0.99, 0.78, 1.02);
      }
      headRig.add(hairCap);

      if (style === 'slick') {
        const sweptLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.13, 3, 7), hairMat);
        sweptLock.position.set(0.015, 0.136, 0.048);
        sweptLock.rotation.x = 0.28;
        sweptLock.rotation.z = -0.22;
        headRig.add(sweptLock);
      }
      if (style === 'long') {
        const backHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.31, 4, 8), hairMat);
        backHair.position.set(0, -0.10, -0.115);
        backHair.rotation.x = 0.16;
        headRig.add(backHair);
        for (const side of [-1, 1]) {
          const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.19, 3, 7), hairMat);
          sideLock.position.set(side * 0.135, -0.05, -0.015);
          sideLock.rotation.z = side * -0.08;
          headRig.add(sideLock);
        }
      }
    }

    // Shirt numbers are textured rather than floating geometric lettering.
    const numberCanvas = document.createElement('canvas');
    numberCanvas.width = 128;
    numberCanvas.height = 128;
    const numberCtx = numberCanvas.getContext('2d');
    if (numberCtx) {
      numberCtx.clearRect(0, 0, 128, 128);
      numberCtx.font = '900 82px Arial, sans-serif';
      numberCtx.textAlign = 'center';
      numberCtx.textBaseline = 'middle';
      numberCtx.lineWidth = 10;
      numberCtx.strokeStyle = 'rgba(5, 10, 18, 0.72)';
      numberCtx.strokeText(String(card.jerseyNumber), 64, 66);
      numberCtx.fillStyle = '#ffffff';
      numberCtx.fillText(String(card.jerseyNumber), 64, 66);
    }
    const numberTexture = new THREE.CanvasTexture(numberCanvas);
    numberTexture.colorSpace = THREE.SRGBColorSpace;
    const numberMaterial = new THREE.MeshBasicMaterial({
      map: numberTexture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    numberMaterial.userData.ownedTexture = numberTexture;
    const frontNumber = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.14), numberMaterial);
    frontNumber.position.set(0, 0.29, 0.181);
    torso.add(frontNumber);
    const backNumber = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.17), numberMaterial);
    backNumber.position.set(0, 0.29, -0.181);
    backNumber.rotation.y = Math.PI;
    torso.add(backNumber);

    // 2-Segment Articulated Arms (Upper Sleeve + Forearm + Hand / GK Glove)
    const buildArm = (xOffset: number): { arm: THREE.Group; forearm: THREE.Group } => {
      const arm = new THREE.Group();
      arm.position.set(xOffset, 0.52, 0);

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.056, 0.21, 14), jerseyMat);
      upper.position.y = -0.10;
      upper.castShadow = !this.isSoftwareGl;
      arm.add(upper);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.032, 10), trimMat);
      cuff.position.y = -0.20;
      arm.add(cuff);

      const forearm = new THREE.Group();
      forearm.position.y = -0.22;

      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.22, 14), skinMat);
      lower.position.y = -0.11;
      lower.castShadow = !this.isSoftwareGl;
      forearm.add(lower);

      const hand = new THREE.Mesh(
        isGk ? new THREE.BoxGeometry(0.11, 0.14, 0.13) : new THREE.SphereGeometry(0.048, 8, 8),
        isGk ? gloveMat : skinMat,
      );
      hand.position.set(0, -0.24, isGk ? 0.015 : 0);
      forearm.add(hand);

      arm.add(forearm);
      torso.add(arm);
      return { arm, forearm };
    };

    const { arm: leftArm, forearm: leftForearm } = buildArm(-0.275);
    const { arm: rightArm, forearm: rightForearm } = buildArm(0.275);

    group.add(torso);

    // 2-Segment Articulated Legs (Shorts Thigh + Knee-hinged Calf Sock + Multi-Part Boot)
    const buildLeg = (xOffset: number): { leg: THREE.Group; shin: THREE.Group } => {
      const leg = new THREE.Group();
      leg.position.set(xOffset, 0.86, 0);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.076, 0.35, 14), shortsMat);
      thigh.position.y = -0.17;
      thigh.castShadow = !this.isSoftwareGl;
      leg.add(thigh);

      const kneeSkin = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), skinMat);
      kneeSkin.position.y = -0.35;
      leg.add(kneeSkin);

      const shin = new THREE.Group();
      shin.position.y = -0.36;

      const sockBand = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.055, 10), trimMat);
      sockBand.position.y = -0.05;
      shin.add(sockBand);

      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.05, 0.36, 14), socksMat);
      calf.position.y = -0.23;
      calf.castShadow = !this.isSoftwareGl;
      shin.add(calf);

      // Sculpted Football Boot (upper + rounded toe cap + metallic stud soleplate)
      const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.088, 0.21), bootMat);
      bootUpper.position.set(0, -0.445, 0.035);
      bootUpper.castShadow = !this.isSoftwareGl;
      shin.add(bootUpper);

      const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), bootMat);
      bootToe.position.set(0, -0.452, 0.13);
      bootToe.scale.set(1.0, 0.72, 1.15);
      shin.add(bootToe);

      const soleplate = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.025, 0.25), soleMat);
      soleplate.position.set(0, -0.492, 0.045);
      shin.add(soleplate);

      const laceMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
      for (let lace = 0; lace < 3; lace++) {
        const laceBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.006, 0.009), laceMat);
        laceBar.position.set(0, -0.405 - lace * 0.014, 0.083 - lace * 0.012);
        shin.add(laceBar);
      }
      const studMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.38, metalness: 0.42 });
      for (const studX of [-0.038, 0, 0.038]) {
        for (const studZ of [-0.045, 0.025, 0.09]) {
          const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.018, 7), studMat);
          stud.position.set(studX, -0.516, studZ + 0.045);
          shin.add(stud);
        }
      }

      leg.add(shin);
      return { leg, shin };
    };

    const { leg: leftLeg, shin: leftShin } = buildLeg(-0.128);
    const { leg: rightLeg, shin: rightShin } = buildLeg(0.128);
    group.add(leftLeg, rightLeg);

    // The major kit and body surfaces receive the stadium key/fill lighting.
    // Keep the already-selected low-poly body parts as the main shadow casters.
    group.traverse((object) => {
      if (object instanceof THREE.Mesh && object !== contactShadow) {
        object.receiveShadow = !this.isSoftwareGl;
      }
    });

    return {
      group,
      contactShadow,
      leftLeg,
      rightLeg,
      leftShin,
      rightShin,
      leftArm,
      rightArm,
      leftForearm,
      rightForearm,
      torso,
      headRig,
    };
  }

  private buildWeatherSystem() {
    this.rainCount = this.isSoftwareGl ? 170 : 360;
    this.snowCount = this.isSoftwareGl ? 140 : 280;

    const rainGeo = new THREE.BoxGeometry(0.035, 1.15, 0.035);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xcbe4ff,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, this.rainCount);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.scene.add(this.rainMesh);

    const snowGeo = new THREE.SphereGeometry(0.11, 5, 4);
    const snowMat = new THREE.MeshBasicMaterial({
      color: 0xf4f9ff,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    });
    this.snowMesh = new THREE.InstancedMesh(snowGeo, snowMat, this.snowCount);
    this.snowMesh.frustumCulled = false;
    this.snowMesh.visible = false;
    this.scene.add(this.snowMesh);

    this.rainDrops = [];
    for (let i = 0; i < this.rainCount; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 96,
        y: Math.random() * 28,
        z: (Math.random() - 0.5) * 66,
        speed: 25 + Math.random() * 11,
        len: 0.85 + Math.random() * 0.7,
      });
    }

    this.snowFlakes = [];
    for (let i = 0; i < this.snowCount; i++) {
      this.snowFlakes.push({
        x: (Math.random() - 0.5) * 98,
        y: Math.random() * 26,
        z: (Math.random() - 0.5) * 68,
        speed: 2.2 + Math.random() * 2.0,
        phase: Math.random() * Math.PI * 2,
        size: 0.7 + Math.random() * 0.9,
      });
    }
  }

  public applyWeather(weather: MatchWeather) {
    this.currentWeather = weather;
    const prof = getWeatherProfile(weather);
    this.scene.background = new THREE.Color(prof.skyHex);
    this.scene.fog = new THREE.FogExp2(prof.fogHex, prof.fogDensity);
    this.renderer.toneMappingExposure = prof.exposure;

    this.hemiLight.color.setHex(prof.hemiSkyHex);
    this.hemiLight.groundColor.setHex(prof.hemiGroundHex);
    this.hemiLight.intensity = prof.hemiIntensity;

    this.keyLight.color.setHex(prof.keyHex);
    this.keyLight.intensity = prof.keyIntensity;
    this.keyLight.position.set(prof.keyPos[0], prof.keyPos[1], prof.keyPos[2]);

    this.rimLight.color.setHex(prof.rimHex);
    this.rimLight.intensity = prof.rimIntensity;

    this.sidelineFill.color.setHex(prof.sidelineFillHex);
    this.sidelineFill.intensity = prof.sidelineFillIntensity;

    this.pitchMat.color.setHex(prof.pitchTintHex);
    this.pitchMat.roughness = prof.pitchRoughness;
    this.pitchMat.metalness = prof.pitchMetalness;
    this.pitchMat.needsUpdate = true;

    this.outerGroundMat.color.setHex(prof.outerGroundHex);
    this.apronMat.color.setHex(prof.apronHex);
    this.standConcreteMat.color.setHex(prof.standConcreteHex);
    this.roofMat.color.setHex(prof.roofHex);

    this.snowOverlayMat.opacity = prof.snowOverlayOpacity;
    this.snowOverlayMesh.visible = prof.snowOverlayOpacity > 0.01;

    this.rainMesh.visible = prof.particleMode === 'rain';
    this.snowMesh.visible = prof.particleMode === 'snow';
    this.updateWeather(0);
  }

  private updateWeather(dt: number) {
    this.weatherTime += dt;
    const prof = getWeatherProfile(this.currentWeather);
    if (prof.particleMode === 'none') return;

    const anchorX = Math.max(-24, Math.min(24, this.camFocusX * 0.55));
    const anchorZ = Math.max(-14, Math.min(14, this.camFocusZ * 0.45));

    if (prof.particleMode === 'rain') {
      for (let i = 0; i < this.rainCount; i++) {
        const d = this.rainDrops[i];
        d.y -= d.speed * dt;
        d.x -= 4.2 * dt;
        if (d.y < 0.2) {
          d.y = 22 + Math.random() * 8;
          d.x = (Math.random() - 0.5) * 96;
          d.z = (Math.random() - 0.5) * 66;
        }
        this.weatherDummy.position.set(anchorX + d.x, d.y, anchorZ + d.z);
        this.weatherDummy.rotation.set(0, 0, -0.16);
        this.weatherDummy.scale.set(1, d.len, 1);
        this.weatherDummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.weatherDummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    } else if (prof.particleMode === 'snow') {
      for (let i = 0; i < this.snowCount; i++) {
        const f = this.snowFlakes[i];
        f.y -= f.speed * dt;
        const swayX = Math.sin(this.weatherTime * 1.3 + f.phase) * 1.15;
        const swayZ = Math.cos(this.weatherTime * 0.9 + f.phase) * 0.8;
        if (f.y < 0.15) {
          f.y = 20 + Math.random() * 7;
          f.x = (Math.random() - 0.5) * 98;
          f.z = (Math.random() - 0.5) * 68;
        }
        this.weatherDummy.position.set(anchorX + f.x + swayX, f.y, anchorZ + f.z + swayZ);
        this.weatherDummy.rotation.set(0, 0, 0);
        this.weatherDummy.scale.setScalar(f.size);
        this.weatherDummy.updateMatrix();
        this.snowMesh.setMatrixAt(i, this.weatherDummy.matrix);
      }
      this.snowMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public loadMatch(config: MatchConfig, startImmediately = true) {
    this.matchConfig = config;
    this.applyWeather(config.weather ?? 'sunny');
    this.clearPlayers();

    this.stats = {
      homeGoals: 0,
      awayGoals: 0,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homePossessionTicks: 0,
      awayPossessionTicks: 0,
      homeTackles: 0,
      awayTackles: 0,
      goalScorers: [],
    };
    this.matchElapsedSec = 0;
    this.half = 1;
    this.goalCelebrationTimer = 0;
    this.celebrationTeam = null;
    this.lastControlPlayer = null;
    this.autoSwitchCooldown = 0;
    this.bannerTimer = startImmediately ? 1.1 : 0;
    this.bannerText = startImmediately ? 'KICK OFF' : null;
    this.bannerSubtext = startImmediately
      ? `${config.homeClub.name} vs ${config.awayClub.name}`
      : null;

    const spawnTeam = (club: RetroClub, team: 'home' | 'away') => {
      const slots = FORMATION_SLOTS[club.formation] ?? FORMATION_SLOTS['4-3-3'];
      const sign = team === 'home' ? 1 : -1;

      club.players.forEach((card, idx) => {
        const slot = slots[idx] ?? slots[9];
        const baseX = slot.xNorm * (HALF_LENGTH - 3) * sign;
        const baseZ = slot.zNorm * (HALF_WIDTH - 3) * sign;

        const rig = this.createPlayerMesh(card, club, idx === 0);
        // Kickoff formation positions: stay in own half
        const startX = team === 'home' ? Math.min(-2, baseX * 0.72) : Math.max(2, baseX * 0.72);
        const startZ = baseZ * 0.85;
        rig.group.position.set(startX, 0, startZ);
        rig.group.rotation.y = team === 'home' ? Math.PI / 2 : -Math.PI / 2;
        this.playersGroup.add(rig.group);

        this.players.push({
          index: idx,
          team,
          card,
          x: startX,
          z: startZ,
          vx: 0,
          vz: 0,
          facing: team === 'home' ? 0 : Math.PI,
          visualYaw: team === 'home' ? Math.PI / 2 : -Math.PI / 2,
          turnRate: 0,
          stamina: 100,
          baseX,
          baseZ,
          stridePhase: Math.random() * Math.PI * 2,
          kickTimer: 0,
          kickDuration: 0.28,
          kickFoot: 1,
          kickStyle: 'shot',
          keeperDiveTimer: 0,
          keeperDiveSide: 1,
          keeperDiveForward: 1,
          keeperDiveReach: 0.6,
          tackleTimer: 0,
          touchCooldown: 0,
          stumbleTimer: 0,
          aiDecisionTimer: Math.random() * 0.15,
          skillTimer: 0,
          skillType: null,
          skillDir: 1,
          ...rig,
        });
      });
    };

    spawnTeam(config.homeClub, 'home');
    spawnTeam(config.awayClub, 'away');
    this.resetKickoffPositions('home');

    if (startImmediately) {
      this.setMode('playing');
      soundEngine.playWhistle(false);
    }
    this.pushHudSnapshot(true);
  }

  private clearPlayers() {
    // Dispose per-match model assets before rebuilding the 22-player scene.
    // The contact-shadow texture is shared by the whole engine, so only textures
    // explicitly marked as player-owned are released here.
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const ownedTextures = new Set<THREE.Texture>();

    this.playersGroup.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of objectMaterials) {
        materials.add(material);
        const ownedTexture = material.userData.ownedTexture;
        if (ownedTexture instanceof THREE.Texture) ownedTextures.add(ownedTexture);
      }
    });

    this.playersGroup.clear();
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    ownedTextures.forEach((texture) => texture.dispose());

    this.players = [];
    this.lastControlPlayer = null;
  }

  private snapCameraToKickoff() {
    if (this.mode === 'title') return;
    this.camFocusX = 0;
    this.camFocusZ = 0;
    this.camLookX = 0;
    this.camLookZ = 0;
    if (this.cameraPreset === 'broadcast') {
      this.camera.position.set(0, 29, 42);
    } else if (this.cameraPreset === 'dynamic') {
      this.camera.position.set(-3, 14.5, 22);
    } else if (this.cameraPreset === 'pro') {
      this.camera.position.set(-15, 7.2, 0);
    } else {
      this.camera.position.set(0, 23, 34);
    }
    this.camera.lookAt(0, 0.8, 0);
  }

  private resetKickoffPositions(kickingTeam: 'home' | 'away') {
    this.ball.x = 0;
    this.ball.y = BALL_RADIUS;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.spinY = 0;
    this.ball.lastTouchTeam = null;
    this.lastControlPlayer = null;
    this.celebrationTeam = null;
    this.goalCelebrationTimer = 0;
    this.celebrationElapsed = 0;
    this.hitstopTimer = 0;
    this.autoSwitchCooldown = 0.25;
    this.chargingAction = null;
    this.chargeSource = null;
    this.chargeAmount = 0;
    this.passBufferTimer = 0;
    this.justPressed.clear();
    this.mouseWorldX = kickingTeam === 'home' ? 2 : -2;
    this.mouseWorldZ = 0;
    this.ballTrailTimer = 0;
    this.lastShotPowerTier = null;
    this.lastShotFinesseTier = null;
    this.ballImpactTimer = 0;
    this.ballImpactStrength = 0;
    this.ballMesh.scale.setScalar(1);

    for (const p of this.players) {
      if (p.team === kickingTeam && p.index === 9) {
        p.x = kickingTeam === 'home' ? -0.9 : 0.9;
        p.z = 0;
      } else if (p.team === kickingTeam && p.index === 10) {
        p.x = kickingTeam === 'home' ? -1.9 : 1.9;
        p.z = 2.6;
      } else {
        const halfClamp = p.team === 'home' ? Math.min(-3, p.baseX * 0.72) : Math.max(3, p.baseX * 0.72);
        p.x = halfClamp;
        p.z = p.baseZ * 0.85;
      }
      p.vx = 0;
      p.vz = 0;
      p.kickTimer = 0;
      p.kickDuration = 0.28;
      p.keeperDiveTimer = 0;
      p.keeperDiveSide = 1;
      p.keeperDiveForward = 1;
      p.keeperDiveReach = 0.6;
      p.tackleTimer = 0;
      p.touchCooldown = 0;
      p.stumbleTimer = 0;
      p.aiDecisionTimer = 0;
      p.skillTimer = 0;
      p.skillType = null;
      p.facing = p.team === 'home' ? 0 : Math.PI;
      p.visualYaw = Math.atan2(Math.cos(p.facing), Math.sin(p.facing));
      p.turnRate = 0;
      p.group.position.set(p.x, 0, p.z);
      p.group.rotation.set(0, p.visualYaw, 0);
      p.torso.rotation.set(0, 0, 0);
      p.headRig.rotation.set(0, 0, 0);
      p.contactShadow.scale.setScalar(1);
      (p.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.52;
      p.leftLeg.rotation.x = 0;
      p.rightLeg.rotation.x = 0;
      p.leftShin.rotation.x = 0;
      p.rightShin.rotation.x = 0;
      p.leftArm.rotation.x = 0;
      p.rightArm.rotation.x = 0;
      p.leftForearm.rotation.x = -0.35;
      p.rightForearm.rotation.x = -0.35;
    }
    this.userControlledIdx = 9;
    this.ballMesh.position.set(0, BALL_RADIUS, 0);
    this.ballShadowMesh.position.set(0, 0.015, 0);
    this.updateIndicators();
    this.snapCameraToKickoff();
  }

  public setMode(mode: 'title' | 'playing' | 'paused' | 'gameover') {
    this.mode = mode;
    if (mode === 'title' || mode === 'gameover') {
      this.stopLoop();
      this.activeRingMesh.visible = false;
      this.nextSwitchRingMesh.visible = false;
      this.aimArrowMesh.visible = false;
      this.cursorRingMesh.visible = false;
      this.bannerText = null;
      this.bannerSubtext = null;
    } else if (mode === 'paused') {
      this.stopLoop();
      this.renderer.render(this.scene, this.camera);
    } else if (mode === 'playing') {
      this.heldKeys.clear();
      this.justPressed.clear();
      this.passBufferTimer = 0;
      this.chargingAction = null;
      this.chargeSource = null;
      this.chargeAmount = 0;
      this.onResize();
      this.lastTime = performance.now();
      this.updateIndicators();
      if (!this.frameId) {
        this.startLoop();
      }
    }
  }

  public setCameraPreset(preset: CameraPreset) {
    this.cameraPreset = preset;
  }

  public updateKeyBindings(kb: KeyBindings) {
    this.keyBindings = { ...kb };
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onResize = () => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onWindowBlur = () => {
    this.heldKeys.clear();
    this.justPressed.clear();
    this.passBufferTimer = 0;
    this.chargingAction = null;
    this.chargeSource = null;
    this.chargeAmount = 0;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.heldKeys.clear();
      this.passBufferTimer = 0;
      this.chargingAction = null;
      this.chargeSource = null;
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.mode !== 'playing') return;
    if (
      e.code === 'Space' ||
      e.code === 'Tab' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === this.keyBindings.switchPlayer
    ) {
      e.preventDefault();
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      this.callbacks.onPauseToggle();
      return;
    }
    if (!this.heldKeys.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.heldKeys.add(e.code);

    if (e.repeat) return;

    // Direct keyboard charge / shot shortcuts & lob pass
    if (e.code === this.keyBindings.shoot) {
      this.chargingAction = this.heldKeys.has(this.keyBindings.powerShotMod)
        ? 'power'
        : this.heldKeys.has(this.keyBindings.finesseMod)
          ? 'finesse'
          : 'shoot';
      this.chargeSource = 'key';
      this.chargeAmount = 0.16;
    } else if (e.code === this.keyBindings.finesseMod && !this.chargingAction) {
      const user = this.getUserPlayer();
      if (user && this.isBallNearPlayer(user, 2.55, 2.0)) {
        this.chargingAction = 'finesse';
        this.chargeSource = 'key';
        this.chargeAmount = 0.18;
      }
    } else if (e.code === this.keyBindings.powerShotMod && !this.chargingAction) {
      const user = this.getUserPlayer();
      if (user && this.isBallNearPlayer(user, 2.55, 2.0)) {
        this.chargingAction = 'power';
        this.chargeSource = 'key';
        this.chargeAmount = 0.22;
      }
    } else if (e.code === this.keyBindings.lobCross && !this.chargingAction) {
      this.chargingAction = 'lob';
      this.chargeSource = 'key';
      this.chargeAmount = 0.18;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
    if (this.mode !== 'playing') return;

    if (this.chargeSource === 'key') {
      if (
        e.code === this.keyBindings.shoot &&
        (this.chargingAction === 'shoot' || this.chargingAction === 'finesse' || this.chargingAction === 'power')
      ) {
        const mode: ShotMode = this.chargingAction === 'shoot' ? 'normal' : this.chargingAction;
        this.executeChargedShot(this.chargeAmount, mode);
        this.chargingAction = null;
        this.chargeSource = null;
        this.chargeAmount = 0;
      } else if (e.code === this.keyBindings.finesseMod && this.chargingAction === 'finesse') {
        this.executeChargedShot(this.chargeAmount, 'finesse');
        this.chargingAction = null;
        this.chargeSource = null;
        this.chargeAmount = 0;
      } else if (e.code === this.keyBindings.powerShotMod && this.chargingAction === 'power') {
        this.executeChargedShot(this.chargeAmount, 'power');
        this.chargingAction = null;
        this.chargeSource = null;
        this.chargeAmount = 0;
      } else if (e.code === this.keyBindings.lobCross && this.chargingAction === 'lob') {
        this.executeChargedLob(this.chargeAmount);
        this.chargingAction = null;
        this.chargeSource = null;
        this.chargeAmount = 0;
      }
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.mode === 'playing') e.preventDefault();
  };

  private isInteractiveUiTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(target.closest('button, a, input, select, textarea, [role="dialog"]'));
  }

  private onMouseMove = (e: MouseEvent) => {
    if (this.mode !== 'playing') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    _mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_mouseNdc, this.camera);
    if (_raycaster.ray.intersectPlane(_turfPlane, _turfHit)) {
      this.mouseWorldX = THREE.MathUtils.clamp(_turfHit.x, -HALF_LENGTH - 3, HALF_LENGTH + 3);
      this.mouseWorldZ = THREE.MathUtils.clamp(_turfHit.z, -HALF_WIDTH - 3, HALF_WIDTH + 3);
      this.hasMouseMoved = true;
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.mode !== 'playing') return;
    if (this.isInteractiveUiTarget(e.target)) return;
    if (this.keyBindings.mouseClickPassShoot === false) return;

    this.onMouseMove(e);
    const user = this.getUserPlayer();
    if (e.button === 0) {
      // Left click: Lob if Q held, Through Ball if W held, Pass when on/approaching ball (buffered!)
      if (this.heldKeys.has(this.keyBindings.lobCross)) {
        this.chargingAction = null;
        this.chargeSource = null;
        this.chargeAmount = 0;
        this.justPressed.add('__MOUSE_LOB__');
        this.passBufferMode = 'lob';
        this.passBufferTimer = 0.24;
      } else if (this.heldKeys.has(this.keyBindings.throughBall)) {
        this.justPressed.add('__MOUSE_PASS__');
        this.passBufferMode = 'through';
        this.passBufferTimer = 0.24;
      } else {
        this.justPressed.add('__MOUSE_PASS__');
        this.passBufferMode = 'pass';
        this.passBufferTimer = 0.24;
      }
    } else if (e.button === 2) {
      // Right click: Charge Shoot (F=Finesse, R=Power Shot) when near ball/in possession, else Lunge Tackle on defense
      const nearBall = user ? this.isBallNearPlayer(user, 2.85, 2.05) : false;
      if (nearBall || this.lastControlPlayer?.team === 'home') {
        const mode: 'shoot' | 'finesse' | 'power' = this.heldKeys.has(this.keyBindings.powerShotMod)
          ? 'power'
          : this.heldKeys.has(this.keyBindings.finesseMod)
            ? 'finesse'
            : 'shoot';
        this.chargingAction = mode;
        this.chargeSource = 'mouse';
        this.chargeAmount = Math.max(this.chargeAmount, 0.2);
      } else {
        this.justPressed.add('__MOUSE_LUNGE__');
      }
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (this.mode !== 'playing' || this.keyBindings.mouseClickPassShoot === false) return;
    if (
      e.button === 2 &&
      this.chargeSource === 'mouse' &&
      (this.chargingAction === 'shoot' || this.chargingAction === 'finesse' || this.chargingAction === 'power')
    ) {
      const mode: ShotMode = this.chargingAction === 'shoot' ? 'normal' : this.chargingAction;
      this.executeChargedShot(this.chargeAmount, mode);
      this.chargingAction = null;
      this.chargeSource = null;
      this.chargeAmount = 0;
    }
  };

  private getUserPlayer(): SimPlayer | null {
    return (
      this.players.find((p) => p.team === 'home' && p.index === this.userControlledIdx) ??
      this.players[0] ??
      null
    );
  }

  private getUserAimVector(user: SimPlayer): { dx: number; dz: number } {
    if (this.keyBindings.mouseAimEnabled && this.hasMouseMoved) {
      const dx = this.mouseWorldX - user.x;
      const dz = this.mouseWorldZ - user.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.35) return { dx: dx / len, dz: dz / len };
    }
    return { dx: Math.cos(user.facing), dz: Math.sin(user.facing) };
  }

  private isBallNearPlayer(p: SimPlayer, radius = 1.35, maxHeight = 1.75): boolean {
    const dist = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
    return dist < radius && this.ball.y < maxHeight;
  }

  private triggerPlayStyleFlash(label: string, tier: PlayStyleTier, color: string) {
    this.playStyleFlash = { label, tier, color };
    this.playStyleFlashTimer = 1.35;
  }

  private getNextSwitchTarget(user: SimPlayer, inputDirX: number, inputDirZ: number): number {
    this.switchCandidatesScratch.length = 0;
    for (const p of this.players) {
      if (p.team === 'home' && p.index !== 0) {
        this.switchCandidatesScratch.push({ index: p.index, x: p.x, z: p.z });
      }
    }
    return computeBestSwitchTarget(
      user.index,
      user.x,
      user.z,
      this.ball.x,
      this.ball.z,
      this.ball.vx,
      this.ball.vz,
      -HALF_LENGTH,
      inputDirX,
      inputDirZ,
      this.switchCandidatesScratch,
    );
  }

  private getMovementInput(user?: SimPlayer | null): {
    ix: number;
    iz: number;
    len: number;
    throttle: number;
  } {
    let ix = 0;
    let iz = 0;
    if (this.heldKeys.has(this.keyBindings.moveUp) || this.heldKeys.has('ArrowUp')) iz -= 1;
    if (this.heldKeys.has(this.keyBindings.moveDown) || this.heldKeys.has('ArrowDown')) iz += 1;
    if (this.heldKeys.has(this.keyBindings.moveRight) || this.heldKeys.has('ArrowRight')) ix += 1;
    if (this.heldKeys.has(this.keyBindings.moveLeft) || this.heldKeys.has('ArrowLeft')) ix -= 1;

    // In Pro behind-player camera, Up pushes +X (toward Away goal), Right pushes +Z
    if (this.cameraPreset === 'pro') {
      const forward = -iz;
      const strafe = ix;
      ix = forward;
      iz = strafe;
    }

    const kbLen = Math.hypot(ix, iz);
    if (kbLen > 0) {
      return { ix: ix / kbLen, iz: iz / kbLen, len: 1, throttle: 1 };
    }

    // Mouse-driven movement & dribbling: steer toward cursor point on the 3D turf
    if (this.keyBindings.mouseMoveEnabled && this.hasMouseMoved && user) {
      const dx = this.mouseWorldX - user.x;
      const dz = this.mouseWorldZ - user.z;
      const dist = Math.hypot(dx, dz);
      const deadzone = 0.58;
      if (dist <= deadzone) {
        return { ix: 0, iz: 0, len: 0, throttle: 0 };
      }
      const throttle = THREE.MathUtils.clamp((dist - deadzone) / 2.2, 0.25, 1.0);
      return { ix: dx / dist, iz: dz / dist, len: 1, throttle };
    }

    return { ix: 0, iz: 0, len: 0, throttle: 0 };
  }

  private resolveDualContest(carrier: SimPlayer, tackler: SimPlayer, isTitleDemo: boolean) {
    const carrierIsShielding =
      !isTitleDemo &&
      carrier.team === 'home' &&
      carrier.index === this.userControlledIdx &&
      this.heldKeys.has(this.keyBindings.tackle);

    const carrierBruiser = getPlayStyleTier(carrier.card.playstyles, 'bruiser');
    const tacklerBruiser = getPlayStyleTier(tackler.card.playstyles, 'bruiser');

    const result = resolveTackleContest(
      {
        x: carrier.x,
        z: carrier.z,
        facing: carrier.facing,
        dri: carrier.card.stats.dri,
        phy: carrier.card.stats.phy,
        isShielding: carrierIsShielding,
        bruiserTier: carrierBruiser,
      },
      {
        x: tackler.x,
        z: tackler.z,
        vx: tackler.vx,
        vz: tackler.vz,
        def: tackler.card.stats.def,
        phy: tackler.card.stats.phy,
        isLunging: tackler.tackleTimer > 0,
        bruiserTier: tacklerBruiser,
      },
      this.ball.x,
      this.ball.z,
    );

    if (result.outcome === 'won') {
      if (!isTitleDemo && tackler.team === 'home' && tacklerBruiser) {
        this.triggerPlayStyleFlash('BRUISER', tacklerBruiser, '#ef4444');
      }
      carrier.stumbleTimer = result.carrierStumble;
      carrier.touchCooldown = 0.45;
      tackler.stumbleTimer = result.tacklerStumble;
      // Physical knock-free so ball visibly deflects off the challenge instead of warping
      const isHeavyKnock = Math.hypot(result.knockVx, result.knockVz) > 6.4;
      this.ball.vx = result.knockVx;
      this.ball.vz = result.knockVz;
      this.ball.vy = isHeavyKnock ? 0.55 : 0.25;
      this.ball.lastTouchTeam = tackler.team;
      this.ball.lastTouchPlayerName = tackler.card.shortName;
      if (isHeavyKnock) {
        this.lastControlPlayer = null;
        tackler.touchCooldown = 0.14;
      } else {
        this.lastControlPlayer = tackler;
        if (!isTitleDemo && tackler.team === 'home') {
          this.userControlledIdx = tackler.index;
          this.autoSwitchCooldown = 0.45;
        }
      }
      if (tackler.team === 'home') this.stats.homeTackles += 1;
      else this.stats.awayTackles += 1;
      soundEngine.playKick(0.42);
      this.spawnParticles(
        this.ball.x,
        0.1,
        this.ball.z,
        tacklerBruiser ? 10 : 6,
        tacklerBruiser ? 0xef4444 : tackler.team === 'home' ? 0x86efac : 0xfca5a5,
        3.5,
      );
    } else if (result.outcome === 'shielded') {
      if (!isTitleDemo && carrier.team === 'home' && carrierBruiser) {
        this.triggerPlayStyleFlash('BRUISER', carrierBruiser, '#ef4444');
      }
      tackler.touchCooldown = 0.36;
      tackler.stumbleTimer = result.tacklerStumble;
      this.ball.vx = carrier.vx + result.knockVx * 0.35;
      this.ball.vz = carrier.vz + result.knockVz * 0.35;
    } else {
      tackler.touchCooldown = 0.26;
      if (result.tacklerStumble > 0) tackler.stumbleTimer = result.tacklerStumble;
    }
  }

  private executeChargedShot(power: number, explicitMode?: ShotMode) {
    const user = this.getUserPlayer();
    if (!user || (!this.isBallNearPlayer(user, 2.85, 2.1) && this.lastControlPlayer !== user)) return;

    const aim = this.getUserAimVector(user);
    const shotMode: ShotMode =
      explicitMode ??
      (this.heldKeys.has(this.keyBindings.powerShotMod)
        ? 'power'
        : this.heldKeys.has(this.keyBindings.finesseMod)
          ? 'finesse'
          : 'normal');

    const finesseTier = getPlayStyleTier(user.card.playstyles, 'finesse');
    const powerTier = getPlayStyleTier(user.card.playstyles, 'powershot');
    const trivelaTier = getPlayStyleTier(user.card.playstyles, 'trivela');

    const vel = computeShotVelocity(
      user.x,
      user.z,
      HALF_LENGTH,
      aim.dx,
      aim.dz,
      power,
      user.card.stats.sho,
      shotMode,
      Math.random,
      user.card.playstyles,
    );

    this.ball.vx = vel.vx;
    this.ball.vy = vel.vy;
    this.ball.vz = vel.vz;
    this.ball.spinY = vel.spinY;
    this.ball.lastTouchTeam = 'home';
    this.ball.lastTouchPlayerName = user.card.shortName;
    this.lastControlPlayer = null;
    this.passBufferTimer = 0;
    this.triggerKickAnimation(user, 0.38, 'shot');
    user.touchCooldown = 0.26;
    this.stats.homeShots += 1;
    if (Math.abs(user.z) < 22) this.stats.homeShotsOnTarget += 1;

    this.lastShotPowerTier = shotMode !== 'finesse' ? powerTier : null;
    this.lastShotFinesseTier = shotMode === 'finesse' ? (finesseTier ?? trivelaTier) : shotMode === 'normal' ? trivelaTier : null;

    if (shotMode === 'finesse') {
      const fTier = finesseTier ?? trivelaTier;
      this.ballTrailTimer = fTier === 'gold_plus' ? 1.45 : fTier ? 1.15 : 0.72;
      this.ballTrailColor = finesseTier ? 0xc084fc : trivelaTier ? 0x38bdf8 : 0xfacc15;
      if (finesseTier) this.triggerPlayStyleFlash('FINESSE SHOT', finesseTier, '#c084fc');
      else if (trivelaTier) this.triggerPlayStyleFlash('TRIVELA', trivelaTier, '#38bdf8');
      soundEngine.playKick(Math.min(1, 0.58 + power * 0.42));
      this.spawnParticles(this.ball.x, 0.14, this.ball.z, fTier === 'gold_plus' ? 18 : fTier ? 14 : 8, this.ballTrailColor, 5.4);
    } else if (shotMode === 'power' || powerTier) {
      this.ballTrailTimer = powerTier === 'gold_plus' ? 1.25 : powerTier ? 0.95 : 0.55;
      this.ballTrailColor = 0xf97316;
      if (powerTier) this.triggerPlayStyleFlash('POWER SHOT', powerTier, '#f97316');
      this.shakeTrauma = Math.min(1, this.shakeTrauma + (powerTier === 'gold_plus' ? 0.62 : powerTier === 'gold' ? 0.48 : 0.32));
      soundEngine.playKick(1.0);
      this.spawnParticles(this.ball.x, 0.14, this.ball.z, powerTier === 'gold_plus' ? 18 : 14, 0xf59e0b, 7.0);
    } else if (trivelaTier) {
      this.ballTrailTimer = trivelaTier === 'gold_plus' ? 1.15 : 0.88;
      this.ballTrailColor = 0x38bdf8;
      this.triggerPlayStyleFlash('TRIVELA', trivelaTier, '#38bdf8');
      soundEngine.playKick(Math.min(1, 0.62 + power * 0.38));
      this.spawnParticles(this.ball.x, 0.14, this.ball.z, trivelaTier === 'gold_plus' ? 16 : 11, 0x38bdf8, 5.6);
    } else {
      soundEngine.playKick(Math.min(1, 0.55 + power * 0.45));
      this.spawnParticles(this.ball.x, 0.1, this.ball.z, 8, 0x86efac, 4.5);
    }
  }

  private executeChargedLob(power: number) {
    const user = this.getUserPlayer();
    if (!user || (!this.isBallNearPlayer(user, 2.85, 2.1) && this.lastControlPlayer !== user)) return;

    const aim = this.getUserAimVector(user);
    const mates = this.players
      .filter((p) => p.team === 'home')
      .map((p) => ({ index: p.index, x: p.x, z: p.z, vx: p.vx, vz: p.vz }));

    const target = computePassTarget(user.x, user.z, aim.dx, aim.dz, mates, user.index);
    const deadballTier = getPlayStyleTier(user.card.playstyles, 'deadball');
    const dbMult = deadballTier === 'gold_plus' ? 1.24 : deadballTier === 'gold' ? 1.15 : deadballTier === 'silver' ? 1.07 : 1.0;
    const pasBonus = 0.9 + (user.card.stats.pas / 100) * 0.22;
    const spd = (15 + power * 13) * pasBonus * dbMult;
    if (target) {
      const dx = target.targetX - this.ball.x;
      const dz = target.targetZ - this.ball.z;
      const dist = Math.hypot(dx, dz) || 1;
      this.ball.vx = (dx / dist) * spd;
      this.ball.vz = (dz / dist) * spd;
      this.userControlledIdx = target.targetIndex;
      this.autoSwitchCooldown = 0.5;
    } else {
      this.ball.vx = aim.dx * spd;
      this.ball.vz = aim.dz * spd;
    }
    this.ball.vy = (6.2 + power * 5.2) * (deadballTier ? 1.06 : 1.0);
    // Dead Ball PlayStyle adds whipped lateral curl onto crosses & lofted passes
    this.ball.spinY = deadballTier
      ? (user.z >= 0 ? -1 : 1) * (deadballTier === 'gold_plus' ? 18 : deadballTier === 'gold' ? 13 : 8.5)
      : 0;
    this.ball.lastTouchTeam = 'home';
    this.ball.lastTouchPlayerName = user.card.shortName;
    this.lastControlPlayer = null;
    this.passBufferTimer = 0;
    this.lastShotPowerTier = null;
    this.lastShotFinesseTier = null;
    this.triggerKickAnimation(user, 0.34, 'lob');
    user.touchCooldown = 0.26;
    soundEngine.playKick(0.7);
    if (deadballTier) {
      this.ballTrailTimer = deadballTier === 'gold_plus' ? 1.05 : 0.78;
      this.ballTrailColor = 0xf59e0b;
      this.triggerPlayStyleFlash('DEAD BALL', deadballTier, '#f59e0b');
      this.spawnParticles(this.ball.x, 0.25, this.ball.z, deadballTier === 'gold_plus' ? 14 : 9, 0xf59e0b, 5.2);
    }
  }

  private handleUserActions(dt: number) {
    const user = this.getUserPlayer();
    if (!user) return;

    if (this.autoSwitchCooldown > 0) this.autoSwitchCooldown -= dt;
    if (this.passBufferTimer > 0) this.passBufferTimer = Math.max(0, this.passBufferTimer - dt);

    // Charge bar progression
    if (this.chargingAction) {
      this.chargeAmount = Math.min(1, this.chargeAmount + dt * 1.45);
    }

    const moveInput = this.getMovementInput(user);

    // Skill move shortcuts
    const techTier = getPlayStyleTier(user.card.playstyles, 'technical');
    const skillTriggers: Array<[string, SkillMoveType]> = [
      [this.keyBindings.skillBallRoll, 'ballroll'],
      [this.keyBindings.skillStepover, 'stepover'],
      [this.keyBindings.skillRoulette, 'roulette'],
      [this.keyBindings.skillElastico, 'elastico'],
    ];

    for (const [code, move] of skillTriggers) {
      if (this.justPressed.has(code) && user.skillTimer <= 0 && user.stumbleTimer <= 0) {
        const prof = getSkillMoveProfile(move);
        user.skillTimer = prof.duration;
        user.skillType = move;
        user.skillDir = Math.random() > 0.5 ? 1 : -1;
        this.activeSkillLabel = prof.label;
        this.skillLabelTimer = 1.1;
        if (techTier) this.triggerPlayStyleFlash('TECHNICAL', techTier, '#ec4899');
        if (this.isBallNearPlayer(user, 2.0)) {
          this.spawnParticles(user.x, 0.1, user.z, techTier ? 10 : 6, techTier ? 0xec4899 : 0xfacc15, 3.6);
        }
      }
    }

    // Smart Player Switching (KeyE or Tab; directional toward input/mouse cursor when off-ball)
    const switchPressed =
      this.justPressed.has(this.keyBindings.switchPlayer) ||
      this.justPressed.has('Tab');
    if (switchPressed) {
      const targetIdx = this.getNextSwitchTarget(user, moveInput.ix, moveInput.iz);
      if (targetIdx !== user.index) {
        this.userControlledIdx = targetIdx;
        this.autoSwitchCooldown = 0.55;
      }
    }
    const activeUser = this.getUserPlayer() ?? user;

    // Auto-switch on defense when ball is far from user & moving toward another defender
    const userHasBall = this.lastControlPlayer === activeUser || this.isBallNearPlayer(activeUser, 1.85);
    if (
      !switchPressed &&
      !userHasBall &&
      this.passBufferTimer <= 0 &&
      activeUser.kickTimer <= 0 &&
      this.autoSwitchCooldown <= 0 &&
      this.lastControlPlayer?.team !== 'home'
    ) {
      const predX = this.ball.x + this.ball.vx * 0.36;
      const predZ = this.ball.z + this.ball.vz * 0.36;
      const userDist = Math.hypot(activeUser.x - predX, activeUser.z - predZ);
      const ballSpeed = Math.hypot(this.ball.vx, this.ball.vz);
      if (userDist > 12.5 && (this.ball.lastTouchTeam === 'away' || ballSpeed > 4.5)) {
        const autoIdx = this.getNextSwitchTarget(activeUser, 0, 0);
        const autoCand = this.players.find((p) => p.team === 'home' && p.index === autoIdx);
        if (autoCand) {
          const candDist = Math.hypot(autoCand.x - predX, autoCand.z - predZ);
          if (candDist < userDist - 4.5) {
            this.userControlledIdx = autoIdx;
            this.autoSwitchCooldown = 0.65;
          }
        }
      }
    }

    const ctrlUser = this.getUserPlayer() ?? activeUser;
    const ctrlMove = this.getMovementInput(ctrlUser);

    // Pass / Lob / Through Ball / Tackle (with 240ms Left-Click input buffer so passes NEVER fizzle!)
    const kbPass = this.justPressed.has(this.keyBindings.pass);
    const kbThrough = this.justPressed.has(this.keyBindings.throughBall);
    if (kbPass) {
      this.passBufferMode = 'pass';
      this.passBufferTimer = 0.24;
    } else if (kbThrough) {
      this.passBufferMode = 'through';
      this.passBufferTimer = 0.24;
    }

    const passPressed =
      kbPass ||
      this.justPressed.has('__MOUSE_PASS__') ||
      (this.passBufferTimer > 0 && (this.passBufferMode === 'pass' || this.passBufferMode === 'through'));
    const lobClickPressed =
      this.justPressed.has('__MOUSE_LOB__') ||
      (this.passBufferTimer > 0 && this.passBufferMode === 'lob');
    const throughActive = kbThrough || (passPressed && this.passBufferMode === 'through');
    const tacklePressed =
      this.justPressed.has(this.keyBindings.tackle) ||
      this.justPressed.has('__MOUSE_LUNGE__');

    const canKickBall =
      (this.isBallNearPlayer(ctrlUser, 2.85, 2.05) || this.lastControlPlayer === ctrlUser) &&
      ctrlUser.stumbleTimer <= 0;

    if (lobClickPressed && canKickBall) {
      this.executeChargedLob(0.44);
    } else if ((passPressed || throughActive) && canKickBall) {
      const aim = this.getUserAimVector(ctrlUser);
      const mates = this.players
        .filter((p) => p.team === 'home')
        .map((p) => ({ index: p.index, x: p.x, z: p.z, vx: p.vx, vz: p.vz }));

      const target = computePassTarget(ctrlUser.x, ctrlUser.z, aim.dx, aim.dz, mates, ctrlUser.index);
      const pasFactor = 0.88 + (ctrlUser.card.stats.pas / 100) * 0.26;
      const tikiTier = getPlayStyleTier(ctrlUser.card.playstyles, 'tikitaka');
      const tikiSpeedMult =
        tikiTier === 'gold_plus' ? 1.38 : tikiTier === 'gold' ? 1.24 : tikiTier === 'silver' ? 1.12 : 1.0;

      const baseSpd = (throughActive ? 23 : 19.5) * pasFactor * tikiSpeedMult;
      if (target) {
        const leadX = throughActive ? target.targetX + aim.dx * 5.2 : target.targetX;
        const leadZ = throughActive ? target.targetZ + aim.dz * 5.2 : target.targetZ;
        const dx = leadX - this.ball.x;
        const dz = leadZ - this.ball.z;
        const dist = Math.hypot(dx, dz) || 1;
        const passSpd = Math.min(34, Math.max(14, dist * 1.15 * pasFactor * tikiSpeedMult + (throughActive ? 4 : 0)));
        this.ball.vx = (dx / dist) * passSpd;
        this.ball.vz = (dz / dist) * passSpd;
        this.userControlledIdx = target.targetIndex;
        this.autoSwitchCooldown = 0.5;
      } else {
        this.ball.vx = aim.dx * baseSpd;
        this.ball.vz = aim.dz * baseSpd;
      }
      this.ball.vy = throughActive ? 1.45 : 0.38;
      this.ball.spinY = 0;
      this.ball.lastTouchTeam = 'home';
      this.ball.lastTouchPlayerName = ctrlUser.card.shortName;
      this.lastControlPlayer = null;
      this.passBufferTimer = 0;
      this.lastShotPowerTier = null;
      this.lastShotFinesseTier = null;
      this.triggerKickAnimation(ctrlUser, throughActive ? 0.36 : 0.30, 'pass');
      ctrlUser.touchCooldown = 0.22;
      soundEngine.playKick(0.45);
      if (tikiTier) {
        this.ballTrailTimer = tikiTier === 'gold_plus' ? 0.8 : 0.55;
        this.ballTrailColor = 0x10b981;
        this.triggerPlayStyleFlash('TIKI-TAKA', tikiTier, '#10b981');
        this.spawnParticles(this.ball.x, 0.22, this.ball.z, tikiTier === 'gold_plus' ? 12 : 8, 0x10b981, 4.6);
      }
    } else if (
      (tacklePressed ||
        (this.justPressed.has('__MOUSE_PASS__') &&
          !canKickBall &&
          this.lastControlPlayer?.team === 'away')) &&
      this.lastControlPlayer !== ctrlUser
    ) {
      // Physical Lunge / Stand Tackle ONLY when defending against opponent or explicitly pressing Tackle
      this.passBufferTimer = 0;
      if (ctrlUser.tackleTimer <= 0 && ctrlUser.stumbleTimer <= 0) {
        ctrlUser.tackleTimer = 0.34;
        const aim = this.getUserAimVector(ctrlUser);
        const defScale = 1 + (ctrlUser.card.stats.def / 100) * 0.2;
        ctrlUser.vx += aim.dx * 7.4 * defScale;
        ctrlUser.vz += aim.dz * 7.4 * defScale;
        const userInterceptTier = getPlayStyleTier(ctrlUser.card.playstyles, 'intercept');
        const tackleReach =
          userInterceptTier === 'gold_plus'
            ? 2.5
            : userInterceptTier === 'gold'
              ? 2.28
              : userInterceptTier === 'silver'
                ? 2.1
                : 1.95;
        if (this.lastControlPlayer && this.lastControlPlayer.team !== 'home') {
          this.resolveDualContest(this.lastControlPlayer, ctrlUser, false);
        } else if (this.isBallNearPlayer(ctrlUser, tackleReach)) {
          this.stats.homeTackles += 1;
          this.lastControlPlayer = null;
          this.ball.vx = aim.dx * 9.2;
          this.ball.vz = aim.dz * 9.2;
          this.ball.vy = 0.35;
          this.ball.lastTouchTeam = 'home';
          this.ball.lastTouchPlayerName = ctrlUser.card.shortName;
          ctrlUser.touchCooldown = 0.16;
          soundEngine.playKick(0.4);
          if (userInterceptTier) {
            this.triggerPlayStyleFlash('INTERCEPT', userInterceptTier, '#14b8a6');
            this.spawnParticles(this.ball.x, 0.12, this.ball.z, 10, 0x14b8a6, 4.2);
          } else {
            this.spawnParticles(this.ball.x, 0.1, this.ball.z, 6, 0x86efac, 3);
          }
        }
      }
    }

    const { ix, iz, len: inputLen, throttle } = ctrlMove;
    const isShielding =
      this.lastControlPlayer === ctrlUser && this.heldKeys.has(this.keyBindings.tackle);
    const sprinting =
      !isShielding &&
      this.heldKeys.has(this.keyBindings.sprint) &&
      ctrlUser.stamina > 8 &&
      inputLen > 0.1 &&
      throttle > 0.65;

    const rapidTier = getPlayStyleTier(ctrlUser.card.playstyles, 'rapid');
    const quickstepTier = getPlayStyleTier(ctrlUser.card.playstyles, 'quickstep');
    const relentlessTier = getPlayStyleTier(ctrlUser.card.playstyles, 'relentless');
    const interceptTier = getPlayStyleTier(ctrlUser.card.playstyles, 'intercept');

    if (this.quickstepBurstTimer > 0) {
      this.quickstepBurstTimer = Math.max(0, this.quickstepBurstTimer - dt);
    }
    if (sprinting && !this.wasSprintingLastFrame && quickstepTier) {
      this.quickstepBurstTimer = 0.65;
      this.triggerPlayStyleFlash('QUICK STEP', quickstepTier, '#84cc16');
      this.spawnParticles(ctrlUser.x, 0.18, ctrlUser.z, quickstepTier === 'gold_plus' ? 12 : 8, 0x84cc16, 4.6);
    }
    this.wasSprintingLastFrame = sprinting;

    const rapidMult =
      rapidTier === 'gold_plus' ? 1.22 : rapidTier === 'gold' ? 1.14 : rapidTier === 'silver' ? 1.07 : 1.0;
    const quickstepBurstMult =
      sprinting && this.quickstepBurstTimer > 0 && quickstepTier
        ? quickstepTier === 'gold_plus'
          ? 1.18
          : quickstepTier === 'gold'
            ? 1.12
            : 1.07
        : 1.0;

    const baseSpeed = 6.2 + (ctrlUser.card.stats.pac / 100) * 3.3;
    let maxSpeed =
      baseSpeed *
      (sprinting ? 1.32 * rapidMult * quickstepBurstMult : isShielding ? 0.68 : 1.0) *
      (throttle || 1);
    if (ctrlUser.stumbleTimer > 0) maxSpeed *= 0.35;

    if (ctrlUser.skillTimer > 0 && ctrlUser.skillType) {
      const prof = getSkillMoveProfile(ctrlUser.skillType);
      const ctrlTechTier = getPlayStyleTier(ctrlUser.card.playstyles, 'technical');
      const techBoost =
        ctrlTechTier === 'gold_plus' ? 1.22 : ctrlTechTier === 'gold' ? 1.14 : ctrlTechTier === 'silver' ? 1.07 : 1.0;
      maxSpeed *= prof.speedBoost * techBoost;
    }

    const targetVx = ix * maxSpeed;
    const targetVz = iz * maxSpeed;
    const quickstepTurnBonus =
      quickstepTier === 'gold_plus' ? 10 : quickstepTier === 'gold' ? 6.5 : quickstepTier === 'silver' ? 3.5 : 0;
    const turnResponsiveness = 11.5 + (ctrlUser.card.stats.dri / 100) * 3.5 + quickstepTurnBonus;
    const accel = 1 - Math.exp(-turnResponsiveness * dt);
    ctrlUser.vx = THREE.MathUtils.lerp(ctrlUser.vx, targetVx, accel);
    ctrlUser.vz = THREE.MathUtils.lerp(ctrlUser.vz, targetVz, accel);

    const relentlessRecMult =
      relentlessTier === 'gold_plus' ? 2.5 : relentlessTier === 'gold' ? 1.85 : relentlessTier === 'silver' ? 1.4 : 1.0;
    const relentlessDrainMult =
      relentlessTier === 'gold_plus' ? 0.25 : relentlessTier === 'gold' ? 0.45 : relentlessTier === 'silver' ? 0.68 : 1.0;
    const phyRecovery = (8.5 + (ctrlUser.card.stats.phy / 100) * 3.5) * relentlessRecMult;
    const rapidDrainFactor =
      (rapidTier === 'gold_plus' ? 0.38 : rapidTier === 'gold' ? 0.55 : rapidTier === 'silver' ? 0.72 : 1.0) *
      relentlessDrainMult;
    if (sprinting) {
      ctrlUser.stamina = Math.max(0, ctrlUser.stamina - dt * 15 * rapidDrainFactor);
      if (rapidTier) {
        this.rapidTrailAccum += dt;
        if (this.rapidTrailAccum >= 0.09) {
          this.rapidTrailAccum = 0;
          this.spawnParticles(ctrlUser.x, 0.15, ctrlUser.z, rapidTier === 'gold_plus' ? 3 : 2, 0x06b6d4, 2.5);
        }
      }
    } else {
      ctrlUser.stamina = Math.min(100, ctrlUser.stamina + dt * phyRecovery);
    }

    if (inputLen > 0.1) {
      ctrlUser.facing = Math.atan2(iz, ix);
    }

    // Loose ball claim or active physical dribble touch for user (velocity-driven, no ball teleport)
    const interceptReach =
      interceptTier === 'gold_plus' ? 2.35 : interceptTier === 'gold' ? 1.95 : interceptTier === 'silver' ? 1.65 : 1.35;
    if (
      this.lastControlPlayer === null &&
      this.isBallNearPlayer(ctrlUser, interceptReach) &&
      this.ball.y < 1.45 &&
      ctrlUser.kickTimer <= 0 &&
      ctrlUser.touchCooldown <= 0 &&
      ctrlUser.stumbleTimer <= 0
    ) {
      const wasAwayBall = this.ball.lastTouchTeam === 'away';
      this.lastControlPlayer = ctrlUser;
      const tikiFirstTouch = getPlayStyleTier(ctrlUser.card.playstyles, 'tikitaka');
      const retain =
        tikiFirstTouch === 'gold_plus' ? 0.04 : tikiFirstTouch === 'gold' ? 0.1 : tikiFirstTouch === 'silver' ? 0.16 : 0.25;
      // First-touch cushion toward player's velocity
      this.ball.vx = this.ball.vx * retain + ctrlUser.vx * 0.85;
      this.ball.vz = this.ball.vz * retain + ctrlUser.vz * 0.85;
      this.ball.lastTouchTeam = 'home';
      this.ball.lastTouchPlayerName = ctrlUser.card.shortName;
      if (wasAwayBall && interceptTier) {
        this.triggerPlayStyleFlash('INTERCEPT', interceptTier, '#14b8a6');
        this.spawnParticles(this.ball.x, 0.2, this.ball.z, interceptTier === 'gold_plus' ? 12 : 8, 0x14b8a6, 4.4);
      }
    } else if (
      this.lastControlPlayer &&
      this.lastControlPlayer.team !== 'home' &&
      ctrlUser.touchCooldown <= 0 &&
      ctrlUser.stumbleTimer <= 0 &&
      this.isBallNearPlayer(
        ctrlUser,
        (ctrlUser.tackleTimer > 0 ? 1.55 : 1.05) +
          (interceptTier === 'gold_plus' ? 0.52 : interceptTier === 'gold' ? 0.34 : interceptTier === 'silver' ? 0.18 : 0),
      )
    ) {
      this.resolveDualContest(this.lastControlPlayer, ctrlUser, false);
    }

    if (
      this.lastControlPlayer === ctrlUser &&
      ctrlUser.kickTimer <= 0 &&
      ctrlUser.stumbleTimer <= 0 &&
      !this.chargingAction
    ) {
      let lateral = 0;
      const ctrlTechTier = getPlayStyleTier(ctrlUser.card.playstyles, 'technical');
      if (ctrlUser.skillTimer > 0 && ctrlUser.skillType) {
        const prof = getSkillMoveProfile(ctrlUser.skillType);
        const techLat =
          ctrlTechTier === 'gold_plus' ? 1.45 : ctrlTechTier === 'gold' ? 1.3 : ctrlTechTier === 'silver' ? 1.15 : 1.0;
        lateral =
          Math.sin((ctrlUser.skillTimer / prof.duration) * Math.PI) *
          prof.lateralShift *
          techLat *
          ctrlUser.skillDir;
      }

      const touch = computeDribbleTouch({
        playerX: ctrlUser.x,
        playerZ: ctrlUser.z,
        playerVx: ctrlUser.vx,
        playerVz: ctrlUser.vz,
        facing: ctrlUser.facing,
        ballX: this.ball.x,
        ballZ: this.ball.z,
        ballVx: this.ball.vx,
        ballVz: this.ball.vz,
        driStat: ctrlUser.card.stats.dri,
        isSprinting: sprinting,
        lateralOffset: lateral,
        dt,
        technicalTier: ctrlTechTier,
        rapidTier,
      });
      this.ball.vx = touch.vx;
      this.ball.vz = touch.vz;
      this.ball.lastTouchTeam = 'home';
      this.ball.lastTouchPlayerName = ctrlUser.card.shortName;
      this.stats.homePossessionTicks += 1;
    }

    this.justPressed.clear();
  }

  private triggerBallImpact(strength: number) {
    this.ballImpactTimer = 0.18;
    this.ballImpactStrength = Math.max(
      this.ballImpactStrength,
      THREE.MathUtils.clamp(strength, 0, 1),
    );
  }

  private updateBallImpactVisual(dt: number) {
    if (this.ballImpactTimer > 0) {
      this.ballImpactTimer = Math.max(0, this.ballImpactTimer - dt);
    }
    const progress = 1 - this.ballImpactTimer / 0.18;
    const pulse = this.ballImpactTimer > 0
      ? Math.sin(Math.PI * THREE.MathUtils.clamp(progress, 0, 1)) * this.ballImpactStrength
      : 0;
    this.ballMesh.scale.setScalar(1 + pulse * 0.075);
    if (this.ballImpactTimer <= 0) this.ballImpactStrength = 0;
  }

  private triggerKickAnimation(
    player: SimPlayer,
    duration: number,
    style: SimPlayer['kickStyle'],
  ) {
    player.kickTimer = duration;
    player.kickDuration = duration;
    player.kickStyle = style;
    // Alternate the plant/kicking foot using the player's current running phase.
    player.kickFoot = Math.sin(player.stridePhase) >= 0 ? 1 : -1;
    const impactStrength = style === 'shot' ? 0.9 : style === 'clear' ? 0.82 : style === 'lob' ? 0.68 : 0.48;
    this.triggerBallImpact(impactStrength);
  }

  private startGoalkeeperDive(player: SimPlayer) {
    const rightZ = -Math.sin(player.visualYaw);
    const forwardX = Math.sin(player.visualYaw);
    const sideFallback = player.team === 'home' ? -1 : 1;
    const forwardFallback = player.team === 'home' ? 1 : -1;
    const sideSign = Math.sign((this.ball.z - player.z) * (Math.abs(rightZ) > 0.35 ? rightZ : sideFallback));
    const forwardSign = Math.sign((this.ball.x - player.x) * (Math.abs(forwardX) > 0.35 ? forwardX : forwardFallback));

    player.keeperDiveSide = (sideSign || sideFallback) as -1 | 1;
    player.keeperDiveForward = (forwardSign || 1) as -1 | 1;
    player.keeperDiveReach = THREE.MathUtils.clamp(
      Math.hypot(this.ball.x - player.x, this.ball.z - player.z) / 2.1,
      0.4,
      1,
    );
    player.keeperDiveTimer = 0.92;
  }

  private stepAiAndPlayers(dt: number, isTitleDemo: boolean) {
    const difficulty = this.matchConfig?.difficulty ?? 'professional';
    const aiPaceScale = difficulty === 'world-class' ? 1.06 : difficulty === 'professional' ? 0.96 : 0.84;

    // Release control tracker if player is genuinely separated from ball or ball lofts high
    if (this.lastControlPlayer) {
      const distCarrier = Math.hypot(
        this.ball.x - this.lastControlPlayer.x,
        this.ball.z - this.lastControlPlayer.z,
      );
      if (
        distCarrier > 1.85 ||
        this.ball.y > 1.55 ||
        this.lastControlPlayer.stumbleTimer > 0
      ) {
        this.lastControlPlayer = null;
      }
    }

    // Identify nearest AI chaser per team & opposing GK lateral coordinates
    let nearestHomeIdx = -1;
    let nearestHomeDist = Infinity;
    let nearestAwayIdx = -1;
    let nearestAwayDist = Infinity;
    let homeGkZ = 0;
    let awayGkZ = 0;

    for (const p of this.players) {
      if (p.index === 0) {
        if (p.team === 'home') homeGkZ = p.z;
        else awayGkZ = p.z;
        continue;
      }
      const d = Math.hypot(p.x - this.ball.x, p.z - this.ball.z);
      if (p.team === 'home' && (isTitleDemo || p.index !== this.userControlledIdx) && d < nearestHomeDist) {
        nearestHomeDist = d;
        nearestHomeIdx = p.index;
      }
      if (p.team === 'away' && d < nearestAwayDist) {
        nearestAwayDist = d;
        nearestAwayIdx = p.index;
      }
    }

    for (const p of this.players) {
      if (p.kickTimer > 0) p.kickTimer = Math.max(0, p.kickTimer - dt);
      if (p.keeperDiveTimer > 0) p.keeperDiveTimer = Math.max(0, p.keeperDiveTimer - dt);
      if (p.tackleTimer > 0) p.tackleTimer -= dt;
      if (p.touchCooldown > 0) p.touchCooldown -= dt;
      if (p.stumbleTimer > 0) p.stumbleTimer -= dt;
      if (p.aiDecisionTimer > 0) p.aiDecisionTimer -= dt;
      if (p.skillTimer > 0) {
        p.skillTimer -= dt;
        if (p.skillTimer <= 0) p.skillType = null;
      }

      const isUser = !isTitleDemo && p.team === 'home' && p.index === this.userControlledIdx;
      if (!isUser) {
        const isGk = p.index === 0;
        const attackSign: 1 | -1 = p.team === 'home' ? 1 : -1;
        const isChaser =
          (p.team === 'home' && p.index === nearestHomeIdx) ||
          (p.team === 'away' && p.index === nearestAwayIdx);

        // Claim loose ball or contest carrier using physical tackle/shielding + Intercept PlayStyle rules
        const aiInterceptTier = getPlayStyleTier(p.card.playstyles, 'intercept');
        const aiClaimReach =
          p.tackleTimer > 0
            ? 1.55 + (aiInterceptTier === 'gold_plus' ? 0.55 : aiInterceptTier ? 0.28 : 0)
            : 1.18 + (aiInterceptTier === 'gold_plus' ? 0.72 : aiInterceptTier === 'gold' ? 0.45 : aiInterceptTier === 'silver' ? 0.22 : 0);
        let justHandedToUser = false;
        if (
          !isGk &&
          p.kickTimer <= 0 &&
          p.touchCooldown <= 0 &&
          p.stumbleTimer <= 0 &&
          this.ball.y < 1.35 &&
          this.isBallNearPlayer(p, aiClaimReach)
        ) {
          if (this.lastControlPlayer === null) {
            this.lastControlPlayer = p;
            this.ball.vx = this.ball.vx * 0.28 + p.vx * 0.85;
            this.ball.vz = this.ball.vz * 0.28 + p.vz * 0.85;
            this.ball.lastTouchTeam = p.team;
            this.ball.lastTouchPlayerName = p.card.shortName;
            if (!isTitleDemo && p.team === 'home') {
              this.userControlledIdx = p.index;
              this.autoSwitchCooldown = 0.45;
              justHandedToUser = true;
            }
          } else if (this.lastControlPlayer.team !== p.team) {
            this.resolveDualContest(this.lastControlPlayer, p, isTitleDemo);
            if (!isTitleDemo && p.team === 'home' && this.lastControlPlayer === p) {
              this.userControlledIdx = p.index;
              this.autoSwitchCooldown = 0.45;
              justHandedToUser = true;
            }
          }
        }
        if (justHandedToUser) {
          p.aiDecisionTimer = 0.25;
        }

        let targetX = p.baseX;
        let targetZ = p.baseZ;
        let aiSprint = false;

        if (isGk) {
          const gkRushTier = getPlayStyleTier(p.card.playstyles, 'rush_out');
          const gkFarReachTier = getPlayStyleTier(p.card.playstyles, 'far_reach');
          const gkTarget = computeGkTarget(
            p.team,
            this.ball.x,
            this.ball.z,
            this.ball.vx,
            this.ball.vz,
            gkRushTier,
          );
          targetX = gkTarget.x;
          targetZ = gkTarget.z;
          aiSprint =
            (Math.abs(this.ball.vx) > 7 && Math.abs(this.ball.vx) < 19) ||
            Boolean(gkRushTier);

          const gkReachRadius =
            1.35 +
            (gkFarReachTier === 'gold_plus'
              ? 0.55
              : gkFarReachTier === 'gold'
                ? 0.35
                : gkFarReachTier === 'silver'
                  ? 0.18
                  : 0);

          // Realistic GK Shot-Stopping / Reflex Dive Contest & Box Clearance (with GK PlayStyles!)
          if (
            this.lastControlPlayer?.team !== p.team &&
            p.kickTimer <= 0 &&
            p.touchCooldown <= 0 &&
            Math.hypot(this.ball.x - p.x, this.ball.z - p.z) < gkReachRadius &&
            this.ball.y < GOAL_HEIGHT + 0.25
          ) {
            const gkRes = resolveGkSaveContest({
              gkX: p.x,
              gkZ: p.z,
              gkOvr: p.card.ovr,
              gkPlayStyles: p.card.playstyles,
              ballX: this.ball.x,
              ballY: this.ball.y,
              ballZ: this.ball.z,
              ballVx: this.ball.vx,
              ballVy: this.ball.vy,
              ballVz: this.ball.vz,
              ballSpinY: this.ball.spinY,
              attackSign,
              difficulty,
              shotPowerStyleTier: this.lastShotPowerTier,
              shotFinesseStyleTier: this.lastShotFinesseTier,
            });

            if (gkRes.outcome === 'parried') {
              this.startGoalkeeperDive(p);
              this.lastControlPlayer = null;
              this.ball.vx = gkRes.parryVx;
              this.ball.vy = gkRes.parryVy;
              this.ball.vz = gkRes.parryVz;
              this.ball.lastTouchTeam = p.team;
              this.ball.lastTouchPlayerName = p.card.shortName;
              p.kickTimer = 0.45;
              p.tackleTimer = 0.32;
              p.touchCooldown = 0.3;
              soundEngine.playKick(0.75);
              if (gkRes.triggeredPlayStyle) {
                const meta = PLAYSTYLE_CATALOG[gkRes.triggeredPlayStyle.id];
                const hex = new THREE.Color(meta.accentColor).getHex();
                this.spawnParticles(this.ball.x, 1.0, this.ball.z, 12, hex, 4.8);
                if (p.team === 'home') {
                  this.triggerPlayStyleFlash(meta.shortLabel, gkRes.triggeredPlayStyle.tier, meta.accentColor);
                }
              } else {
                this.spawnParticles(this.ball.x, 0.9, this.ball.z, 8, 0xfacc15, 4);
              }
            } else if (gkRes.outcome === 'caught') {
              this.startGoalkeeperDive(p);
              const clearZ = p.z >= 0 ? 14 : -14;
              this.lastControlPlayer = null;
              this.ball.vx = attackSign * 22;
              this.ball.vy = 6.8;
              this.ball.vz = (clearZ - p.z) * 0.42;
              this.ball.lastTouchTeam = p.team;
              this.ball.lastTouchPlayerName = p.card.shortName;
              p.kickTimer = 0.65;
              p.touchCooldown = 0.4;
              soundEngine.playKick(0.65);
              if (gkRes.triggeredPlayStyle) {
                const meta = PLAYSTYLE_CATALOG[gkRes.triggeredPlayStyle.id];
                const hex = new THREE.Color(meta.accentColor).getHex();
                this.spawnParticles(this.ball.x, 1.0, this.ball.z, 12, hex, 4.6);
                if (p.team === 'home') {
                  this.triggerPlayStyleFlash(meta.shortLabel, gkRes.triggeredPlayStyle.tier, meta.accentColor);
                }
              }
            } else {
              // GK beaten by pace, curl, or corner placement — dive but let shot pass into net!
              this.startGoalkeeperDive(p);
              p.tackleTimer = 0.36;
              p.touchCooldown = 0.42;
            }
          }
        } else {
          const hasBall = this.lastControlPlayer === p;
          const teamHasBall =
            this.lastControlPlayer?.team === p.team ||
            (!this.lastControlPlayer && this.ball.lastTouchTeam === p.team);

          let nearestOppDist = 99;
          let nearestOppDx = 0;
          let nearestOppDz = 0;
          let nearestMateDist = 99;
          let nearestMateDx = 0;
          let nearestMateDz = 0;
          for (const other of this.players) {
            if (other === p || other.index === 0) continue;
            const odx = other.x - p.x;
            const odz = other.z - p.z;
            const od = Math.hypot(odx, odz);
            if (other.team !== p.team) {
              if (od < nearestOppDist) {
                nearestOppDist = od;
                nearestOppDx = odx;
                nearestOppDz = odz;
              }
            } else if (od < nearestMateDist) {
              nearestMateDist = od;
              nearestMateDx = odx;
              nearestMateDz = odz;
            }
          }

          let hasForwardOption = false;
          if (hasBall) {
            for (const m of this.players) {
              if (m.team !== p.team || m.index === p.index || m.index === 0) continue;
              const mdx = (m.x - p.x) * attackSign;
              const md = Math.hypot(m.x - p.x, m.z - p.z);
              if (mdx > 2.5 && md < 36) {
                hasForwardOption = true;
                break;
              }
            }
          }

          const decision = computeAiTacticalAction({
            playerX: p.x,
            playerZ: p.z,
            attackSign,
            hasBall,
            teamHasBall,
            isChaser,
            baseX: p.baseX,
            baseZ: p.baseZ,
            ballX: this.ball.x,
            ballZ: this.ball.z,
            ballVx: this.ball.vx,
            ballVz: this.ball.vz,
            nearestOpponentDist: nearestOppDist,
            nearestOpponentDx: nearestOppDx,
            nearestOpponentDz: nearestOppDz,
            nearestTeammateDist: nearestMateDist,
            nearestTeammateDx: nearestMateDx,
            nearestTeammateDz: nearestMateDz,
            opposingGkZ: p.team === 'home' ? awayGkZ : homeGkZ,
            hasForwardPassOption: hasForwardOption,
            difficulty,
          });

          targetX = decision.moveTargetX;
          targetZ = decision.moveTargetZ;
          aiSprint = decision.sprint;

          // Execute tactical ball action when cooled down
          if (hasBall && !justHandedToUser && p.kickTimer <= 0 && p.stumbleTimer <= 0 && p.aiDecisionTimer <= 0) {
            if (p.team === 'away') this.stats.awayPossessionTicks += 1;
            else this.stats.homePossessionTicks += 1;

            const goalX = attackSign * HALF_LENGTH;
            if (decision.action === 'clear') {
              this.lastControlPlayer = null;
              this.ball.vx = attackSign * 24;
              this.ball.vy = 6.2;
              this.ball.vz = (p.z >= 0 ? 1 : -1) * 8;
              this.ball.lastTouchTeam = p.team;
              this.ball.lastTouchPlayerName = p.card.shortName;
              this.triggerKickAnimation(p, 0.48, 'clear');
              p.touchCooldown = 0.35;
              soundEngine.playKick(0.7);
            } else if (decision.action === 'shoot') {
              const aimDx = goalX - p.x;
              const aimDz = decision.aimCornerZ - p.z;
              const aiFinesse = getPlayStyleTier(p.card.playstyles, 'finesse');
              const aiPower = getPlayStyleTier(p.card.playstyles, 'powershot');
              const aiShotMode: ShotMode = aiPower ? 'power' : aiFinesse || Math.random() > 0.5 ? 'finesse' : 'normal';
              const shot = computeShotVelocity(
                p.x,
                p.z,
                goalX,
                aimDx,
                aimDz,
                0.72 + Math.random() * 0.24,
                p.card.stats.sho,
                aiShotMode,
                Math.random,
                p.card.playstyles,
              );
              this.lastShotPowerTier = aiShotMode !== 'finesse' ? aiPower : null;
              this.lastShotFinesseTier = aiShotMode === 'finesse' ? (aiFinesse ?? getPlayStyleTier(p.card.playstyles, 'trivela')) : null;
              this.lastControlPlayer = null;
              this.ball.vx = shot.vx;
              this.ball.vy = shot.vy;
              this.ball.vz = shot.vz;
              this.ball.spinY = shot.spinY;
              this.ball.lastTouchTeam = p.team;
              this.ball.lastTouchPlayerName = p.card.shortName;
              this.triggerKickAnimation(p, 0.42, 'shot');
              p.touchCooldown = 0.35;
              if (p.team === 'away') {
                this.stats.awayShots += 1;
                this.stats.awayShotsOnTarget += 1;
              } else {
                this.stats.homeShots += 1;
              }
              soundEngine.playKick(0.85);
            } else if (decision.action === 'pass') {
              const mates = this.players
                .filter((m) => m.team === p.team)
                .map((m) => ({ index: m.index, x: m.x, z: m.z, vx: m.vx, vz: m.vz }));
              const target = computePassTarget(p.x, p.z, attackSign, (Math.random() - 0.5) * 0.5, mates, p.index);
              if (target) {
                const pdx = target.targetX - this.ball.x;
                const pdz = target.targetZ - this.ball.z;
                const pdist = Math.hypot(pdx, pdz) || 1;
                const spd = Math.min(24, Math.max(13, pdist * 1.15));
                this.lastControlPlayer = null;
                this.ball.vx = (pdx / pdist) * spd;
                this.ball.vz = (pdz / pdist) * spd;
                this.ball.vy = 0.45;
                this.ball.lastTouchTeam = p.team;
                this.ball.lastTouchPlayerName = p.card.shortName;
                this.triggerKickAnimation(p, 0.30, 'pass');
                p.touchCooldown = 0.32;
                soundEngine.playKick(0.5);
              } else {
                p.aiDecisionTimer = 0.18;
              }
            } else {
              p.aiDecisionTimer = 0.14;
            }
          } else if (decision.action === 'tackle' && p.tackleTimer <= 0 && p.touchCooldown <= 0 && p.stumbleTimer <= 0) {
            // AI chaser launches a real stand/lunge tackle resolved via tackle contest!
            p.tackleTimer = 0.34;
            const tdx = this.ball.x - p.x;
            const tdz = this.ball.z - p.z;
            const tdist = Math.hypot(tdx, tdz) || 1;
            p.vx += (tdx / tdist) * 6.5;
            p.vz += (tdz / tdist) * 6.5;
            if (this.lastControlPlayer && this.lastControlPlayer.team !== p.team) {
              this.resolveDualContest(this.lastControlPlayer, p, isTitleDemo);
            } else if (this.isBallNearPlayer(p, 1.75)) {
              if (p.team === 'away') this.stats.awayTackles += 1;
              else this.stats.homeTackles += 1;
              this.lastControlPlayer = null;
              this.ball.vx = (tdx / tdist) * 7.5;
              this.ball.vz = (tdz / tdist) * 7.5;
              this.ball.lastTouchTeam = p.team;
              this.ball.lastTouchPlayerName = p.card.shortName;
              p.touchCooldown = 0.16;
              soundEngine.playKick(0.42);
              this.spawnParticles(this.ball.x, 0.1, this.ball.z, 6, 0xfca5a5, 3.2);
            }
          }

          // Physical velocity-driven dribble touch when AI still controls the ball
          if (this.lastControlPlayer === p && p.kickTimer <= 0 && p.stumbleTimer <= 0) {
            if (p.team === 'away') this.stats.awayPossessionTicks += 1;
            else this.stats.homePossessionTicks += 1;
            const touch = computeDribbleTouch({
              playerX: p.x,
              playerZ: p.z,
              playerVx: p.vx,
              playerVz: p.vz,
              facing: p.facing,
              ballX: this.ball.x,
              ballZ: this.ball.z,
              ballVx: this.ball.vx,
              ballVz: this.ball.vz,
              driStat: p.card.stats.dri,
              isSprinting: aiSprint,
              lateralOffset: 0,
              dt,
              technicalTier: getPlayStyleTier(p.card.playstyles, 'technical'),
              rapidTier: getPlayStyleTier(p.card.playstyles, 'rapid'),
            });
            this.ball.vx = touch.vx;
            this.ball.vz = touch.vz;
            this.ball.lastTouchTeam = p.team;
            this.ball.lastTouchPlayerName = p.card.shortName;
          }
        }

        const dx = targetX - p.x;
        const dz = targetZ - p.z;
        const dist = Math.hypot(dx, dz);
        const aiRapid = getPlayStyleTier(p.card.playstyles, 'rapid');
        const aiQuickstep = getPlayStyleTier(p.card.playstyles, 'quickstep');
        const aiRapidMult = aiRapid === 'gold_plus' ? 1.15 : aiRapid === 'gold' ? 1.09 : aiRapid === 'silver' ? 1.04 : 1.0;
        const aiQsMult = aiQuickstep === 'gold_plus' ? 1.08 : aiQuickstep ? 1.04 : 1.0;
        const sprintBoost = (aiSprint ? 1.18 : 0.94) * (aiSprint ? aiRapidMult * aiQsMult : 1.0);
        let aiSpeed = (5.6 + (p.card.stats.pac / 100) * 2.9) * aiPaceScale * sprintBoost;
        if (isGk) {
          const gkRush = getPlayStyleTier(p.card.playstyles, 'rush_out');
          const rushSpeedBonus =
            gkRush === 'gold_plus' ? 1.2 : gkRush === 'gold' ? 0.78 : gkRush === 'silver' ? 0.4 : 0;
          aiSpeed = Math.min(aiSpeed * 0.72, 6.2 + Math.max(0, p.card.ovr - 95) * 0.08) + rushSpeedBonus;
        }
        if (p.stumbleTimer > 0) aiSpeed *= 0.35;

        if (dist > 0.35) {
          const desiredVx = (dx / dist) * Math.min(aiSpeed, dist * 3.8);
          const desiredVz = (dz / dist) * Math.min(aiSpeed, dist * 3.8);
          const damp = 1 - Math.exp(-9 * dt);
          p.vx = THREE.MathUtils.lerp(p.vx, desiredVx, damp);
          p.vz = THREE.MathUtils.lerp(p.vz, desiredVz, damp);
          p.facing = Math.atan2(p.vz, p.vx);
        } else {
          p.vx *= 0.84;
          p.vz *= 0.84;
          if (isGk) p.facing = p.team === 'home' ? 0 : Math.PI;
        }
      }

      // Integrate player position and clamp inside stadium apron
      p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -HALF_LENGTH - 2.5, HALF_LENGTH + 2.5);
      p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -HALF_WIDTH - 2.5, HALF_WIDTH + 2.5);

      // Update 3D Rig transform, smooth turning, body lean & 2-segment stride kinematics
      const speed = Math.hypot(p.vx, p.vz);
      const sprintFactor = THREE.MathUtils.clamp((speed - 5.8) / 3.6, 0, 1);
      p.stridePhase += speed * dt * (2.05 + sprintFactor * 0.62);
      const swing = Math.min(0.94, speed * (0.084 + sprintFactor * 0.014)) * Math.sin(p.stridePhase);
      const strideLift =
        speed > 1.2
          ? Math.pow(Math.max(0, Math.sin(p.stridePhase * 2)), 1.65) * Math.min(0.078, speed * 0.0067)
          : 0;

      // Shortest-angle smooth yaw damping prevents abrupt 180-deg facing pops
      const targetYaw =
        speed > 0.3
          ? Math.atan2(p.vx, p.vz)
          : Math.atan2(Math.cos(p.facing), Math.sin(p.facing));
      let angleDiff = targetYaw - p.visualYaw;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      const yawDamp = 1 - Math.exp(-13 * dt);
      p.visualYaw += angleDiff * yawDamp;
      p.turnRate = THREE.MathUtils.lerp(
        p.turnRate,
        THREE.MathUtils.clamp(angleDiff * 0.42 * (speed / 7.5), -0.26, 0.26),
        1 - Math.exp(-10 * dt),
      );

      p.group.position.set(p.x, strideLift, p.z);
      p.group.rotation.set(0, p.visualYaw, 0);

      if (p.skillTimer > 0 && p.skillType === 'roulette') {
        p.torso.rotation.y = (p.skillTimer / 0.52) * Math.PI * 2;
      } else {
        p.torso.rotation.y = 0;
      }
      p.torso.rotation.z = -p.turnRate;

      if (p.keeperDiveTimer > 0) {
        // Goalkeeper full-extension dive. Root translation is visual-only; game coordinates stay authoritative.
        const diveProgress = THREE.MathUtils.clamp(1 - p.keeperDiveTimer / 0.92, 0, 1);
        const diveEnvelope = Math.sin(Math.PI * diveProgress);
        const rightX = Math.cos(p.visualYaw);
        const rightZ = -Math.sin(p.visualYaw);
        const forwardX = Math.sin(p.visualYaw);
        const forwardZ = Math.cos(p.visualYaw);
        const lateralReach = p.keeperDiveSide * p.keeperDiveReach * 0.72 * diveEnvelope;
        const forwardReach = p.keeperDiveForward * 0.16 * diveEnvelope;
        p.group.position.set(
          p.x + rightX * lateralReach + forwardX * forwardReach,
          0.025 + diveEnvelope * 0.12,
          p.z + rightZ * lateralReach + forwardZ * forwardReach,
        );
        p.torso.rotation.set(-0.16 * p.keeperDiveForward - diveEnvelope * 0.12, 0, -p.keeperDiveSide * (0.18 + 0.92 * diveEnvelope));
        p.leftArm.rotation.set(-0.78, 0, -0.92 - diveEnvelope * 0.12);
        p.rightArm.rotation.set(-0.78, 0, 0.92 + diveEnvelope * 0.12);
        p.leftForearm.rotation.x = -0.76 - diveEnvelope * 0.2;
        p.rightForearm.rotation.x = -0.76 - diveEnvelope * 0.2;
        p.leftLeg.rotation.x = 0.32 + diveEnvelope * 0.48;
        p.rightLeg.rotation.x = -0.26 - diveEnvelope * 0.35;
        p.leftLeg.rotation.z = -p.keeperDiveSide * 0.18;
        p.rightLeg.rotation.z = -p.keeperDiveSide * 0.18;
        p.leftShin.rotation.x = 0.52 + diveEnvelope * 0.16;
        p.rightShin.rotation.x = 0.34 + diveEnvelope * 0.22;
      } else if (p.kickTimer > 0) {
        // A three-stage wind-up, contact and follow-through using the selected striking foot.
        const kickProgress = THREE.MathUtils.clamp(1 - p.kickTimer / Math.max(0.01, p.kickDuration), 0, 1);
        const windUp = Math.sin(THREE.MathUtils.clamp(kickProgress / 0.52, 0, 1) * Math.PI * 0.5);
        const followThrough = Math.sin(THREE.MathUtils.clamp((kickProgress - 0.22) / 0.78, 0, 1) * Math.PI * 0.5);
        const powerScale = p.kickStyle === 'shot' ? 1 : p.kickStyle === 'clear' ? 1.08 : p.kickStyle === 'lob' ? 0.88 : 0.72;
        const strikingLeg = p.kickFoot > 0 ? p.rightLeg : p.leftLeg;
        const supportLeg = p.kickFoot > 0 ? p.leftLeg : p.rightLeg;
        const strikingShin = p.kickFoot > 0 ? p.rightShin : p.leftShin;
        const supportShin = p.kickFoot > 0 ? p.leftShin : p.rightShin;
        const strikingArm = p.kickFoot > 0 ? p.leftArm : p.rightArm;
        const counterArm = p.kickFoot > 0 ? p.rightArm : p.leftArm;
        const strikingForearm = p.kickFoot > 0 ? p.leftForearm : p.rightForearm;
        const counterForearm = p.kickFoot > 0 ? p.rightForearm : p.leftForearm;
        strikingLeg.rotation.x = -0.12 - windUp * 0.72 * powerScale + followThrough * 1.36 * powerScale;
        strikingShin.rotation.x = 0.12 + windUp * 0.18 + followThrough * 0.62;
        supportLeg.rotation.x = 0.22 + windUp * 0.18 - followThrough * 0.12;
        supportShin.rotation.x = 0.28 + windUp * 0.08;
        strikingArm.rotation.x = -0.55 - followThrough * 0.35;
        counterArm.rotation.x = 0.36 + followThrough * 0.28;
        strikingForearm.rotation.x = -0.5;
        counterForearm.rotation.x = -0.34;
        p.torso.rotation.x = -0.08 - windUp * 0.09 + followThrough * 0.08;
      } else if (p.tackleTimer > 0) {
        p.rightLeg.rotation.x = -1.12;
        p.rightShin.rotation.x = 0.14;
        p.leftLeg.rotation.x = 0.48;
        p.leftShin.rotation.x = 0.85;
        p.leftArm.rotation.x = 0.5;
        p.rightArm.rotation.x = -0.5;
        p.torso.rotation.x = 0.32;
      } else if (p.stumbleTimer > 0) {
        p.leftLeg.rotation.x = swing * 0.45;
        p.rightLeg.rotation.x = -swing * 0.45;
        p.leftShin.rotation.x = 0.35;
        p.rightShin.rotation.x = 0.35;
        p.leftArm.rotation.x = -0.55;
        p.rightArm.rotation.x = 0.55;
        p.leftForearm.rotation.x = -0.7;
        p.rightForearm.rotation.x = -0.7;
        p.torso.rotation.x = 0.34;
      } else {
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        // Realistic athletic knee flexion on backswing/recovery leg
        p.leftShin.rotation.x = Math.max(0.06, -swing * 1.18) + Math.max(0, swing) * 0.16;
        p.rightShin.rotation.x = Math.max(0.06, swing * 1.18) + Math.max(0, -swing) * 0.16;
        p.leftArm.rotation.x = -swing * (0.72 + sprintFactor * 0.12);
        p.rightArm.rotation.x = swing * (0.72 + sprintFactor * 0.12);
        p.leftArm.rotation.z = -0.035 - sprintFactor * 0.045;
        p.rightArm.rotation.z = 0.035 + sprintFactor * 0.045;
        p.leftForearm.rotation.x = -0.38 - Math.max(0, swing) * 0.25 - sprintFactor * 0.08;
        p.rightForearm.rotation.x = -0.38 - Math.max(0, -swing) * 0.25 - sprintFactor * 0.08;
        p.torso.rotation.x = Math.min(0.34, speed * 0.028);
      }

      // The head stays comparatively level while the torso banks and pitches.
      p.headRig.rotation.x = -p.torso.rotation.x * 0.34;
      p.headRig.rotation.y = -p.torso.rotation.y * 0.82;
      p.headRig.rotation.z = p.turnRate * 0.42;
      p.torso.position.y = 0.94 + strideLift * 0.18;
      const diveOpacity = p.keeperDiveTimer > 0 ? 0.12 : 0;
      const shadowHeight = p.group.position.y;
      p.contactShadow.scale.setScalar(1 + shadowHeight * 1.35);
      (p.contactShadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(0.52 - shadowHeight * 1.25 - diveOpacity, 0.12, 0.52);
    }

    // Physical PHY-weighted player-player collision separation & shoulder-barge momentum transfer
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 1.02) {
          const phyA = a.card.stats.phy;
          const phyB = b.card.stats.phy;
          const totalPhy = phyA + phyB || 1;
          const push = 1.02 - d;
          const shareA = phyB / totalPhy;
          const shareB = phyA / totalPhy;
          const nx = dx / d;
          const nz = dz / d;
          a.x -= nx * push * shareA;
          a.z -= nz * push * shareA;
          b.x += nx * push * shareB;
          b.z += nz * push * shareB;

          // Shoulder-to-shoulder momentum impulse along contact normal
          const relVn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (relVn < 0) {
            const impulse = -relVn * 0.55;
            a.vx -= nx * impulse * shareA * 1.4;
            a.vz -= nz * impulse * shareA * 1.4;
            b.vx += nx * impulse * shareB * 1.4;
            b.vz += nz * impulse * shareB * 1.4;
          }
        }
      }
    }
  }

  private stepGoalCelebration(dt: number) {
    if (!this.celebrationTeam) return;
    this.celebrationElapsed += dt;
    this.celebrationConfettiTimer -= dt;

    const scorer =
      this.players.find((p) => p.team === this.celebrationTeam && p.index === this.celebrationScorerIdx) ??
      this.players.find((p) => p.team === this.celebrationTeam && p.index === 9);

    if (scorer && this.celebrationConfettiTimer <= 0) {
      this.celebrationConfettiTimer = 0.22;
      this.spawnParticles(scorer.x, 1.4, scorer.z, 10, 0xfacc15, 5.5);
    }

    for (const p of this.players) {
      const isScorer = scorer && p === scorer;
      const isCelebratingMate = p.team === this.celebrationTeam && p.index !== 0;

      if (isScorer) {
        const dx = this.celebrationTargetX - p.x;
        const dz = this.celebrationTargetZ - p.z;
        const dist = Math.hypot(dx, dz);
        const runSpd = 8.4;
        if (dist > 0.8) {
          p.vx = (dx / dist) * runSpd;
          p.vz = (dz / dist) * runSpd;
        } else {
          p.vx *= 0.8;
          p.vz *= 0.8;
        }
        p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -HALF_LENGTH - 2, HALF_LENGTH + 2);
        p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -HALF_WIDTH - 2, HALF_WIDTH + 2);

        const spd = Math.hypot(p.vx, p.vz);
        p.stridePhase += spd * dt * 2.4;
        const swing = Math.min(0.75, spd * 0.09) * Math.sin(p.stridePhase);
        const arrived = dist <= 0.95;
        const celebrationBeat = this.celebrationElapsed * 8.8;
        const hop = arrived ? Math.pow(Math.max(0, Math.sin(celebrationBeat)), 1.45) * 0.3 : 0;
        const faceSeed = Array.from(p.card.id).reduce(
          (seed, character) => (Math.imul(seed, 31) + character.charCodeAt(0)) >>> 0,
          11,
        );
        const celebrationStyle = faceSeed % 3;
        p.group.position.set(p.x, hop, p.z);
        if (spd > 0.3) p.group.rotation.set(0, Math.atan2(p.vx, p.vz), 0);
        p.leftLeg.rotation.x = arrived ? -hop * 1.5 : swing;
        p.rightLeg.rotation.x = arrived ? hop * 1.2 : -swing;
        p.leftShin.rotation.x = arrived ? 0.18 + hop * 0.8 : Math.max(0.1, -swing * 1.1);
        p.rightShin.rotation.x = arrived ? 0.12 + hop * 0.65 : Math.max(0.1, swing * 1.1);

        if (!arrived) {
          // Natural running arm counter-swing while the scorer approaches the celebration point.
          p.leftArm.rotation.set(-swing * 0.72, 0, -0.035);
          p.rightArm.rotation.set(swing * 0.72, 0, 0.035);
          p.leftForearm.rotation.x = -0.42;
          p.rightForearm.rotation.x = -0.42;
          p.torso.rotation.set(-0.08, 0, 0);
        } else if (celebrationStyle === 0) {
          // Two-arm skyward celebration with a small rhythmic fist pump.
          const pump = Math.sin(celebrationBeat * 1.45) * 0.18;
          p.leftArm.rotation.set(-2.55 + pump, 0, -0.12);
          p.rightArm.rotation.set(-2.55 - pump, 0, 0.12);
          p.leftForearm.rotation.x = -0.38;
          p.rightForearm.rotation.x = -0.38;
          p.torso.rotation.set(-0.14 - hop * 0.35, 0, 0);
        } else if (celebrationStyle === 1) {
          // Arms-wide airplane run with the chest lifted and a slight shoulder roll.
          const wing = Math.sin(celebrationBeat) * 0.12;
          p.leftArm.rotation.set(-1.62, 0, -0.86 - wing);
          p.rightArm.rotation.set(-1.62, 0, 0.86 + wing);
          p.leftForearm.rotation.x = -0.22;
          p.rightForearm.rotation.x = -0.22;
          p.torso.rotation.set(-0.08, Math.sin(celebrationBeat * 0.5) * 0.22, 0);
        } else {
          // One-arm punch and a bent opposite arm for a more individual goal reaction.
          p.leftArm.rotation.set(-2.35, 0, -0.18);
          p.rightArm.rotation.set(-0.92, 0, 0.42);
          p.leftForearm.rotation.x = -0.28;
          p.rightForearm.rotation.x = -1.12 + Math.sin(celebrationBeat) * 0.12;
          p.torso.rotation.set(-0.12, Math.sin(celebrationBeat * 0.55) * 0.16, 0.05);
        }
        p.headRig.rotation.x = -p.torso.rotation.x * 0.24;
        p.headRig.rotation.y = -p.torso.rotation.y * 0.5;
        p.contactShadow.scale.setScalar(1 + hop * 1.5);
        (p.contactShadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(0.52 - hop * 1.2, 0.16, 0.52);
      } else if (isCelebratingMate && scorer) {
        const dx = scorer.x - p.x;
        const dz = scorer.z - p.z;
        const dist = Math.hypot(dx, dz);
        const followSpd = dist < 18 ? 7.2 : 4.5;
        if (dist > 2.2) {
          p.vx = (dx / dist) * followSpd;
          p.vz = (dz / dist) * followSpd;
        } else {
          p.vx *= 0.82;
          p.vz *= 0.82;
        }
        p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -HALF_LENGTH - 2, HALF_LENGTH + 2);
        p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -HALF_WIDTH - 2, HALF_WIDTH + 2);
        const spd = Math.hypot(p.vx, p.vz);
        p.stridePhase += spd * dt * 2.1;
        const swing = Math.min(0.7, spd * 0.085) * Math.sin(p.stridePhase);
        const teammateArrived = dist <= 2.2;
        const teammateStyle = p.index % 3;
        const teammateBounce = teammateArrived ? Math.pow(Math.max(0, Math.sin(this.celebrationElapsed * 8.1 + p.index)), 1.35) * 0.2 : 0;
        p.group.position.set(p.x, teammateBounce, p.z);
        if (spd > 0.3) p.group.rotation.set(0, Math.atan2(p.vx, p.vz), 0);
        p.leftLeg.rotation.x = teammateArrived ? -teammateBounce : swing;
        p.rightLeg.rotation.x = teammateArrived ? teammateBounce : -swing;
        p.leftShin.rotation.x = Math.max(0.08, -swing);
        p.rightShin.rotation.x = Math.max(0.08, swing);

        if (!teammateArrived) {
          p.leftArm.rotation.set(-swing * 0.72, 0, -0.04);
          p.rightArm.rotation.set(swing * 0.72, 0, 0.04);
          p.leftForearm.rotation.x = -0.4;
          p.rightForearm.rotation.x = -0.4;
        } else if (teammateStyle === 0) {
          p.leftArm.rotation.x = -2.25;
          p.rightArm.rotation.x = -2.25;
          p.leftArm.rotation.z = -0.08;
          p.rightArm.rotation.z = 0.08;
          p.leftForearm.rotation.x = -0.3;
          p.rightForearm.rotation.x = -0.3;
        } else if (teammateStyle === 1) {
          p.leftArm.rotation.set(-1.7, 0, -0.82);
          p.rightArm.rotation.set(-0.85, 0, 0.28);
          p.leftForearm.rotation.x = -0.25;
          p.rightForearm.rotation.x = -0.9;
        } else {
          p.leftArm.rotation.set(-0.85, 0, -0.25);
          p.rightArm.rotation.set(-2.1, 0, 0.2);
          p.leftForearm.rotation.x = -0.78;
          p.rightForearm.rotation.x = -0.32;
        }
        p.torso.rotation.set(-teammateBounce * 0.3, 0, 0);
        p.headRig.rotation.x = -p.torso.rotation.x * 0.25;
        p.contactShadow.scale.setScalar(1 + teammateBounce * 1.2);
        (p.contactShadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(0.52 - teammateBounce, 0.18, 0.52);
      } else {
        // Conceding players walk back toward center with disappointed slump
        const dx = -p.x * 0.3;
        const dz = p.baseZ * 0.5 - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1) {
          p.vx = (dx / dist) * 2.2;
          p.vz = (dz / dist) * 2.2;
        } else {
          p.vx = 0;
          p.vz = 0;
        }
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        const spd = Math.hypot(p.vx, p.vz);
        p.stridePhase += spd * dt * 2;
        const swing = Math.min(0.4, spd * 0.08) * Math.sin(p.stridePhase);
        p.group.position.set(p.x, 0, p.z);
        if (spd > 0.2) p.group.rotation.y = Math.atan2(p.vx, p.vz);
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        p.leftShin.rotation.x = 0.08;
        p.rightShin.rotation.x = 0.08;
        p.leftArm.rotation.x = 0.1;
        p.rightArm.rotation.x = 0.1;
        p.leftForearm.rotation.x = -0.2;
        p.rightForearm.rotation.x = -0.2;
        p.torso.rotation.set(0.22, 0, 0);
        p.headRig.rotation.set(0.22, 0, 0);
        p.contactShadow.scale.setScalar(1);
        (p.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.52;
      }
    }
  }

  private settleBallInGoal(dt: number) {
    const damp = Math.exp(-4.5 * dt);
    this.ball.vx *= damp;
    this.ball.vz *= damp;
    this.ball.vy -= 19.6 * dt;
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.z += this.ball.vz * dt;
    if (this.ball.y <= BALL_RADIUS) {
      this.ball.y = BALL_RADIUS;
      this.ball.vy = Math.abs(this.ball.vy) > 1.2 ? -this.ball.vy * 0.35 : 0;
    }
    this.ballMesh.position.set(this.ball.x, this.ball.y, this.ball.z);
    this.updateBallImpactVisual(dt);
    this.ballShadowMesh.position.set(this.ball.x, 0.015, this.ball.z);
    const shadowScale = Math.max(0.42, 1 - (this.ball.y - BALL_RADIUS) * 0.12);
    this.ballShadowMesh.scale.setScalar(shadowScale);
    (this.ballShadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * shadowScale;
  }

  private updateBallAndRules(dt: number, isTitleDemo: boolean) {
    // Never evaluate goal/out-of-bounds triggers while celebrating a scored goal
    if (this.celebrationTeam !== null || this.goalCelebrationTimer > 0) {
      this.settleBallInGoal(dt * 0.5);
      return;
    }

    const res = stepBallPhysics(this.ball, dt, this.currentWeather);

    if (res.hitPost) {
      this.triggerBallImpact(0.95);
      soundEngine.playPostClang();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
      this.hitstopTimer = 0.045;
    }

    if (res.goalScored && this.goalCelebrationTimer <= 0) {
      const scoringTeam = res.goalScored;
      this.lastControlPlayer = null;
      this.celebrationTeam = scoringTeam;
      this.celebrationElapsed = 0;
      this.celebrationConfettiTimer = 0;

      // Identify the scoring player on scoringTeam
      const scorer =
        this.players.find(
          (p) =>
            p.team === scoringTeam &&
            this.ball.lastTouchTeam === scoringTeam &&
            p.card.shortName === this.ball.lastTouchPlayerName,
        ) ??
        this.players.find((p) => p.team === scoringTeam && p.index === 9) ??
        this.players[0];

      this.celebrationScorerIdx = scorer ? scorer.index : 9;
      const goalSign = scoringTeam === 'home' ? 1 : -1;
      this.celebrationTargetX = goalSign * (HALF_LENGTH - 5.5);
      this.celebrationTargetZ = scorer && scorer.z >= 0 ? HALF_WIDTH - 4.5 : -HALF_WIDTH + 4.5;

      if (!isTitleDemo) {
        if (scoringTeam === 'home') this.stats.homeGoals += 1;
        else this.stats.awayGoals += 1;

        const halfDuration = this.matchConfig?.halfDurationSec ?? 90;
        const minute = Math.min(
          90,
          Math.max(1, Math.round((this.matchElapsedSec / (halfDuration * 2)) * 90)),
        );
        const scorerName =
          this.ball.lastTouchTeam === scoringTeam && this.ball.lastTouchPlayerName
            ? this.ball.lastTouchPlayerName
            : scorer?.card.shortName ?? 'Striker';

        this.stats.goalScorers.push({
          team: scoringTeam,
          playerName: scorerName,
          minute,
        });

        this.bannerText = 'GOAL!';
        this.bannerSubtext = `${scorerName} (${minute}')`;
        this.hitstopTimer = 0.065;
        this.shakeTrauma = 0.85;
        soundEngine.playGoalRoar();
        this.spawnParticles(this.ball.x, 1.2, this.ball.z, 26, 0xfacc15, 9);
      }

      this.goalCelebrationTimer = isTitleDemo ? 1.1 : this.isSoftwareGl ? 1.55 : 2.35;
      this.pushHudSnapshot(true);
    } else if (res.outOfBounds) {
      this.lastControlPlayer = null;
      // Quick throw-in / goal-kick / corner restart near edge
      if (res.outOfBounds === 'touchline') {
        this.ball.z = Math.sign(this.ball.z) * (HALF_WIDTH - 1.2);
        this.ball.vx *= 0.2;
        this.ball.vz = -Math.sign(this.ball.z) * 8;
        this.ball.vy = 2.5;
      } else {
        // Corner or Goal kick back into play
        const fromRight = this.ball.x > 0;
        this.ball.x = fromRight ? HALF_LENGTH - 5.5 : -HALF_LENGTH + 5.5;
        this.ball.z = THREE.MathUtils.clamp(this.ball.z, -12, 12);
        this.ball.vx = fromRight ? -15 : 15;
        this.ball.vy = 4.5;
        this.ball.vz = -this.ball.z * 0.35;
      }
      soundEngine.playWhistle(false);
    }

    // Update 3D Ball transform & physical rolling + Magnus spin + PlayStyle ball flight trails
    if (this.ballTrailTimer > 0) {
      this.ballTrailTimer -= dt;
      this.ballTrailAccum += dt;
      const trailStep = this.isSoftwareGl ? 0.04 : 0.018;
      if (this.ballTrailAccum >= trailStep && Math.hypot(this.ball.vx, this.ball.vz) > 10) {
        this.ballTrailAccum = 0;
        this.spawnParticles(this.ball.x, this.ball.y, this.ball.z, 2, this.ballTrailColor, 1.4);
      }
    }

    this.ballMesh.position.set(this.ball.x, this.ball.y, this.ball.z);
    this.updateBallImpactVisual(dt);
    const spinRate = 1 / BALL_RADIUS;
    this.ballMesh.rotation.z -= this.ball.vx * dt * spinRate;
    this.ballMesh.rotation.x += this.ball.vz * dt * spinRate;
    this.ballMesh.rotation.y += this.ball.spinY * dt * 0.65;

    this.ballShadowMesh.position.set(this.ball.x, 0.015, this.ball.z);
    const shadowScale = Math.max(0.42, 1 - (this.ball.y - BALL_RADIUS) * 0.12);
    this.ballShadowMesh.scale.setScalar(shadowScale);
    (this.ballShadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * shadowScale;
  }

  private updateCamera(dt: number) {
    if (this.mode === 'title') {
      this.titleAngle += dt * 0.16;
      const r = 48;
      const camX = Math.cos(this.titleAngle) * r;
      const camZ = Math.sin(this.titleAngle) * r * 0.72;
      this.camera.position.set(camX, 22 + Math.sin(this.titleAngle * 1.4) * 4, camZ);
      this.camera.lookAt(0, 1.5, 0);
      return;
    }

    // Broadcast celebration close-up camera swoop onto scoring player
    if (this.goalCelebrationTimer > 0 && this.celebrationTeam) {
      const scorer =
        this.players.find((p) => p.team === this.celebrationTeam && p.index === this.celebrationScorerIdx) ??
        this.getUserPlayer();
      if (scorer) {
        const goalSign = this.celebrationTeam === 'home' ? 1 : -1;
        const zOffset = scorer.z > 0 ? -11.5 : 11.5;
        const desiredX = scorer.x - goalSign * 4.5;
        const desiredY = 6.2;
        const desiredZ = scorer.z + zOffset;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 6.2, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 6.2, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 6.2, dt);
        this.camLookX = THREE.MathUtils.damp(this.camLookX, scorer.x, 8.5, dt);
        this.camLookZ = THREE.MathUtils.damp(this.camLookZ, scorer.z, 8.5, dt);
        if (this.shakeTrauma > 0) {
          const mag = this.shakeTrauma * this.shakeTrauma * 0.9;
          this.camera.position.x += (Math.random() - 0.5) * mag;
          this.camera.position.y += (Math.random() - 0.5) * mag;
          this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);
        }
        _vec3A.set(this.camLookX, 1.15, this.camLookZ);
        this.camera.lookAt(_vec3A);
        return;
      }
    }

    const user = this.getUserPlayer();
    const camState = computeSmoothCameraTarget({
      ballX: this.ball.x,
      ballZ: this.ball.z,
      ballVx: this.ball.vx,
      ballVz: this.ball.vz,
      userX: user ? user.x : null,
      userZ: user ? user.z : null,
      curFocusX: this.camFocusX,
      curFocusZ: this.camFocusZ,
      curLookX: this.camLookX,
      curLookZ: this.camLookZ,
      preset: this.cameraPreset,
      dt,
    });
    this.camFocusX = camState.focusX;
    this.camFocusZ = camState.focusZ;
    this.camLookX = camState.lookX;
    this.camLookZ = camState.lookZ;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camState.desiredX, 6.4, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camState.desiredY, 5.2, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camState.desiredZ, 6.0, dt);

    // Apply trauma^2 camera shake on goal/post impacts
    if (this.shakeTrauma > 0) {
      const mag = this.shakeTrauma * this.shakeTrauma * 0.9;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);
    }

    _vec3A.set(this.camLookX, 0.85, this.camLookZ);
    this.camera.lookAt(_vec3A);
  }

  private updateParticles(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= 14 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.05) {
          p.y = 0.05;
          p.vy *= -0.4;
        }
        const s = Math.max(0, (p.life / p.maxLife) * 1.1);
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.life * 6, p.life * 4, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        this.particleMesh.setColorAt(i, p.color);
        dirty = true;
      } else if (p.y > -5) {
        p.y = -10;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        dirty = true;
      }
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateIndicators() {
    const user = this.getUserPlayer();
    if (!user || this.mode === 'title' || this.goalCelebrationTimer > 0) {
      this.activeRingMesh.visible = false;
      this.nextSwitchRingMesh.visible = false;
      this.aimArrowMesh.visible = false;
      this.cursorRingMesh.visible = false;
      return;
    }
    this.activeRingMesh.visible = true;
    this.activeRingMesh.position.set(user.x, 0.025, user.z);

    if (this.keyBindings.mouseMoveEnabled && this.hasMouseMoved) {
      this.cursorRingMesh.visible = true;
      this.cursorRingMesh.position.set(this.mouseWorldX, 0.024, this.mouseWorldZ);
    } else {
      this.cursorRingMesh.visible = false;
    }

    // Show subtle next-switch ring beneath best switch target when off the ball
    const userHasBall = this.lastControlPlayer === user || this.isBallNearPlayer(user, 1.45);
    if (!userHasBall) {
      const nextIdx = this.getNextSwitchTarget(user, 0, 0);
      const nextPlayer = this.players.find((p) => p.team === 'home' && p.index === nextIdx);
      if (nextPlayer && nextPlayer !== user) {
        this.nextSwitchRingMesh.visible = true;
        this.nextSwitchRingMesh.position.set(nextPlayer.x, 0.022, nextPlayer.z);
      } else {
        this.nextSwitchRingMesh.visible = false;
      }
    } else {
      this.nextSwitchRingMesh.visible = false;
    }

    const aim = this.getUserAimVector(user);
    this.aimArrowMesh.visible = true;
    this.aimArrowMesh.position.set(user.x + aim.dx * 1.15, 0.03, user.z + aim.dz * 1.15);
    this.aimArrowMesh.rotation.y = -Math.atan2(aim.dz, aim.dx);
  }

  private pushHudSnapshot(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 100) return; // <= 10Hz React HUD updates
    this.lastHudPush = now;

    const user = this.getUserPlayer();
    const halfDur = this.matchConfig?.halfDurationSec ?? 90;
    const totalMatchSec = halfDur * 2;
    const clockMinutes = Math.min(
      90,
      Math.floor((this.matchElapsedSec / totalMatchSec) * 90),
    );
    const totalPoss = this.stats.homePossessionTicks + this.stats.awayPossessionTicks;
    const homePossessionPct = totalPoss > 0 ? Math.round((this.stats.homePossessionTicks / totalPoss) * 100) : 50;

    this.container.dataset.matchMode = this.mode;
    this.container.dataset.celebrating = this.celebrationTeam ? '1' : '0';
    this.container.dataset.homeGoals = String(this.stats.homeGoals);
    this.container.dataset.awayGoals = String(this.stats.awayGoals);
    this.container.dataset.ballX = this.ball.x.toFixed(2);
    this.container.dataset.ballZ = this.ball.z.toFixed(2);
    this.container.dataset.activePlayerIdx = String(this.userControlledIdx);

    this.callbacks.onHudUpdate({
      clockMinutes,
      half: this.half,
      homeGoals: this.stats.homeGoals,
      awayGoals: this.stats.awayGoals,
      activePlayerName: user?.card.shortName ?? 'Player',
      activePlayerNumber: user?.card.jerseyNumber ?? 10,
      activePlayerPos: user?.card.position ?? 'ST',
      activePlayerOvr: user?.card.ovr ?? 85,
      activePlayerLevel: user?.card.level ?? 0,
      activePlayStyles: user?.card.playstyles ?? [],
      activePlayStyleFlash: this.playStyleFlashTimer > 0 ? this.playStyleFlash : null,
      activeStamina: Math.round(user?.stamina ?? 100),
      shotPower: this.chargeAmount,
      finesseActive:
        this.heldKeys.has(this.keyBindings.finesseMod) || this.chargingAction === 'finesse',
      powerShotActive:
        this.heldKeys.has(this.keyBindings.powerShotMod) || this.chargingAction === 'power',
      activeSkillLabel: this.skillLabelTimer > 0 ? this.activeSkillLabel : null,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      radarDots: this.players.map((p) => ({
        x: THREE.MathUtils.clamp(p.x / HALF_LENGTH, -1, 1),
        z: THREE.MathUtils.clamp(p.z / HALF_WIDTH, -1, 1),
        team: p.team,
        isUser: p.team === 'home' && p.index === this.userControlledIdx,
      })),
      ballNormX: THREE.MathUtils.clamp(this.ball.x / HALF_LENGTH, -1, 1),
      ballNormZ: THREE.MathUtils.clamp(this.ball.z / HALF_WIDTH, -1, 1),
      homePossessionPct,
    });
  }

  private tick = () => {
    if (this.disposed || this.mode !== 'playing') {
      this.frameId = 0;
      return;
    }

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.skillLabelTimer > 0) this.skillLabelTimer -= dt;
    if (this.playStyleFlashTimer > 0) {
      this.playStyleFlashTimer -= dt;
      if (this.playStyleFlashTimer <= 0) this.playStyleFlash = null;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateCamera(dt);
      this.updateParticles(dt);
    } else if (this.goalCelebrationTimer > 0 || this.celebrationTeam !== null) {
      const celStep = stepGoalCelebrationTimer(this.goalCelebrationTimer, this.celebrationElapsed, dt, 2.8);
      this.goalCelebrationTimer = celStep.nextTimer;
      if (celStep.shouldResetToKickoff) {
        const conceding = this.celebrationTeam === 'home' ? 'away' : 'home';
        this.resetKickoffPositions(conceding);
        this.bannerText = 'KICK OFF';
        this.bannerSubtext = `${this.stats.homeGoals} - ${this.stats.awayGoals}`;
        this.bannerTimer = 0.75;
        soundEngine.playWhistle(false);
        this.pushHudSnapshot(true);
      } else {
        this.stepGoalCelebration(dt);
        this.settleBallInGoal(dt * 0.5);
        this.pushHudSnapshot(false);
      }
      this.updateParticles(dt);
      this.updateIndicators();
      this.updateCamera(dt);
    } else {
      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) {
          this.bannerText = null;
          this.bannerSubtext = null;
        }
      }
      const halfDur = this.matchConfig?.halfDurationSec ?? 90;
      this.matchElapsedSec += dt;

      // Halftime transition
      if (this.half === 1 && this.matchElapsedSec >= halfDur) {
        this.half = 2;
        this.bannerText = 'SECOND HALF';
        this.bannerSubtext = `${this.stats.homeGoals} - ${this.stats.awayGoals}`;
        this.bannerTimer = 1.1;
        this.resetKickoffPositions('away');
        soundEngine.playWhistle(false);
        this.pushHudSnapshot(true);
      } else if (this.matchElapsedSec >= halfDur * 2) {
        // Full Time
        this.setMode('gameover');
        this.bannerText = 'FULL TIME';
        this.bannerSubtext = `${this.stats.homeGoals} - ${this.stats.awayGoals}`;
        soundEngine.playWhistle(true);
        this.pushHudSnapshot(true);
        this.callbacks.onMatchEnd({ ...this.stats });
      } else {
        this.handleUserActions(dt);
        this.stepAiAndPlayers(dt, false);
        this.updateBallAndRules(dt, false);
        this.updateParticles(dt);
        this.updateWeather(dt);
        this.updateIndicators();
        this.updateCamera(dt);
        this.pushHudSnapshot(false);
      }
    }

    if (this.mode !== 'playing') {
      this.frameId = 0;
      return;
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    if (this.disposed || this.mode !== 'playing') {
      this.frameId = 0;
      return;
    }
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.mode !== 'playing') {
        if (sync) gl.deleteSync(sync);
        this.frameId = 0;
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    if (this.disposed || this.mode !== 'playing') return;
    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(this.tick, 16);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private stopLoop() {
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.frameId = 0;
    }
  }

  public dispose() {
    this.disposed = true;
    this.stopLoop();

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.fabricTex.dispose();
    this.shadowTex.dispose();
    this.snowTex?.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
