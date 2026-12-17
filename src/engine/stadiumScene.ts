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
  DEFAULT_KEYBINDINGS,
  FORMATION_SLOTS,
  getSkillMoveProfile,
  GOAL_DEPTH,
  GOAL_HEIGHT,
  HALF_GOAL_WIDTH,
  HALF_LENGTH,
  HALF_WIDTH,
  PITCH_LENGTH,
  PITCH_WIDTH,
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
  PlayerCard,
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
  stamina: number; // 0..100
  baseX: number;
  baseZ: number;
  stridePhase: number;
  kickTimer: number;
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
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  torso: THREE.Group;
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

  // Rich mowed pitch bands
  const stripes = 18;
  const stripeW = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f6f36' : '#267d3f';
    ctx.fillRect(i * stripeW, 0, stripeW + 1, canvas.height);
  }

  // Subtle organic grass micro-grain
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 6000; i++) {
    ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
  }

  // Pitch boundary margins inside texture (leave ~4% apron around pitch)
  const padX = canvas.width * 0.04;
  const padY = canvas.height * 0.06;
  const pw = canvas.width - padX * 2;
  const ph = canvas.height - padY * 2;

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 5;

  // Outer touchlines & goal lines
  ctx.strokeRect(padX, padY, pw, ph);

  // Halfway line
  const midX = padX + pw / 2;
  const midY = padY + ph / 2;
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
  ctx.arc(padX + penSpotOffset, midY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + penSpotOffset, midY, circleR, -0.64, 0.64);
  ctx.stroke();

  // Right box (Away)
  ctx.strokeRect(padX + pw - boxW, midY - boxH / 2, boxW, boxH);
  ctx.strokeRect(padX + pw - sixW, midY - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + pw - penSpotOffset, midY, 5, 0, Math.PI * 2);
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

  // Classic 2008-2017 panel bands
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 5;
  for (let x = 32; x < 512; x += 64) {
    for (let y = 32; y < 256; y += 64) {
      ctx.fillStyle = ((x + y) / 64) % 2 === 0 ? '#0f172a' : '#d4af37';
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  private chargingAction: 'shoot' | 'finesse' | 'power' | 'lob' | null = null;
  private chargeSource: 'mouse' | 'key' | null = null;
  private chargeAmount = 0;
  private mouseWorldX = 1;
  private mouseWorldZ = 0;
  private hasMouseMoved = false;
  private lastHudPush = 0;

  // Pooled burst particles (turf kicks / goal confetti)
  private particleMesh!: THREE.InstancedMesh;
  private particleCount = 72;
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
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1322);
    this.scene.fog = new THREE.FogExp2(0x0b1322, 0.0042);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 420);
    this.camera.position.set(0, 34, 48);
    this.camera.lookAt(0, 0, 0);

    // Mandatory studio PBR environment map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.shadowTex = createContactShadowTexture();
    this.buildLighting();
    this.buildStadium();
    this.buildBallAndIndicators();
    this.buildParticlePool();
    this.scene.add(this.playersGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private buildLighting() {
    // Cool twilight sky / turf bounce fill
    const hemi = new THREE.HemisphereLight(0x88b4e6, 0x163820, 0.72);
    this.scene.add(hemi);

    // Warm primary stadium floodlight key light
    const keyLight = new THREE.DirectionalLight(0xfff1db, 1.9);
    keyLight.position.set(36, 54, 42);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.left = -64;
    keyLight.shadow.camera.right = 64;
    keyLight.shadow.camera.top = 46;
    keyLight.shadow.camera.bottom = -46;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 145;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // Cool opposite rim light
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rimLight.position.set(-42, 32, -38);
    this.scene.add(rimLight);
  }

  private buildStadium() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Extended stadium ground skirt so outdoor horizon never looks like a floating slab
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 460),
      new THREE.MeshStandardMaterial({ color: 0x0f1a29, roughness: 0.95, metalness: 0 }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    this.scene.add(outerGround);

    // Track / technical apron around pitch
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH_LENGTH + 20, PITCH_WIDTH + 18),
      new THREE.MeshStandardMaterial({ color: 0x162a2c, roughness: 0.9, metalness: 0.05 }),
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
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH_LENGTH / 0.92, PITCH_WIDTH / 0.88),
      pitchMat,
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0;
    pitch.receiveShadow = true;
    this.scene.add(pitch);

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
    northBoard.position.set(0, 0.52, -HALF_WIDTH - 3.6);
    this.scene.add(northBoard);

    const southBoard = northBoard.clone();
    southBoard.position.z = HALF_WIDTH + 3.6;
    this.scene.add(southBoard);

    // Tiered Stadium Grandstands (North, South, West, East)
    const standConcreteMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82, metalness: 0.1 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.55 });
    const seatGeo = new THREE.BoxGeometry(1.1, 0.5, 0.9);
    const seatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });

    const crowdColors = [
      new THREE.Color(0xdc2626),
      new THREE.Color(0x2563eb),
      new THREE.Color(0xf8fafc),
      new THREE.Color(0xfacc15),
      new THREE.Color(0x475569),
    ];

    // Build 4 stands + crowd instancing
    const crowdMatrices: THREE.Matrix4[] = [];
    const crowdColorIndices: number[] = [];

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
        const cols = Math.floor(length / 2.2);
        for (let c = 0; c < cols; c++) {
          for (let r = 0; r < 2; r++) {
            const lx = -length / 2 + 1.2 + c * 2.2;
            const ly = 3.4 + tier * 3.1 + r * 0.55;
            const lz = 1.6 - tier * 4.8 - r * 1.4;
            _dummy.position.set(lx, ly, lz);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.set(0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.35, 1);
            _dummy.updateMatrix();
            // Convert local to world
            standGroup.updateMatrixWorld(true);
            const worldMat = new THREE.Matrix4().multiplyMatrices(standGroup.matrixWorld, _dummy.matrix);
            crowdMatrices.push(worldMat);
            crowdColorIndices.push(Math.floor(Math.random() * crowdColors.length));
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

    // Instanced Stadium Crowd (single draw call!)
    const crowdMesh = new THREE.InstancedMesh(seatGeo, seatMat, crowdMatrices.length);
    for (let i = 0; i < crowdMatrices.length; i++) {
      crowdMesh.setMatrixAt(i, crowdMatrices[i]);
      crowdMesh.setColorAt(i, crowdColors[crowdColorIndices[i]]);
    }
    crowdMesh.instanceMatrix.needsUpdate = true;
    if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
    crowdMesh.computeBoundingSphere();
    this.scene.add(crowdMesh);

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

      this.scene.add(tower);
    }
  }

  private buildGoal(sideSign: -1 | 1) {
    const goalGroup = new THREE.Group();
    const goalX = sideSign * HALF_LENGTH;
    goalGroup.position.set(goalX, 0, 0);

    const postMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.25,
      metalness: 0.65,
    });

    const postGeo = new THREE.CylinderGeometry(0.09, 0.09, GOAL_HEIGHT, 12);
    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(0, GOAL_HEIGHT / 2, -HALF_GOAL_WIDTH);
    leftPost.castShadow = !this.isSoftwareGl;
    goalGroup.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(0, GOAL_HEIGHT / 2, HALF_GOAL_WIDTH);
    rightPost.castShadow = !this.isSoftwareGl;
    goalGroup.add(rightPost);

    const crossbar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, HALF_GOAL_WIDTH * 2 + 0.18, 12),
      postMat,
    );
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(0, GOAL_HEIGHT, 0);
    crossbar.castShadow = !this.isSoftwareGl;
    goalGroup.add(crossbar);

    // Back stanchions
    const stanchionGeo = new THREE.CylinderGeometry(0.055, 0.055, GOAL_DEPTH, 8);
    for (const zOff of [-HALF_GOAL_WIDTH, HALF_GOAL_WIDTH]) {
      const topBar = new THREE.Mesh(stanchionGeo, postMat);
      topBar.rotation.z = Math.PI / 2;
      topBar.position.set(sideSign * (GOAL_DEPTH / 2), GOAL_HEIGHT, zOff);
      goalGroup.add(topBar);

      const backPost = new THREE.Mesh(postGeo, postMat);
      backPost.position.set(sideSign * GOAL_DEPTH, GOAL_HEIGHT / 2, zOff);
      goalGroup.add(backPost);
    }

    // Translucent crisp mesh net
    const netMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      side: THREE.DoubleSide,
    });
    const backNet = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF_GOAL_WIDTH * 2, GOAL_HEIGHT, 12, 6),
      netMat,
    );
    backNet.rotation.y = Math.PI / 2;
    backNet.position.set(sideSign * GOAL_DEPTH, GOAL_HEIGHT / 2, 0);
    goalGroup.add(backNet);

    const topNet = new THREE.Mesh(
      new THREE.PlaneGeometry(GOAL_DEPTH, HALF_GOAL_WIDTH * 2, 6, 12),
      netMat,
    );
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(sideSign * (GOAL_DEPTH / 2), GOAL_HEIGHT, 0);
    goalGroup.add(topNet);

    for (const zOff of [-HALF_GOAL_WIDTH, HALF_GOAL_WIDTH]) {
      const sideNet = new THREE.Mesh(
        new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT, 6, 6),
        netMat,
      );
      sideNet.position.set(sideSign * (GOAL_DEPTH / 2), GOAL_HEIGHT / 2, zOff);
      goalGroup.add(sideNet);
    }

    this.scene.add(goalGroup);
  }

  private buildBallAndIndicators() {
    const ballTex = createBallTexture();
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 20, 16),
      new THREE.MeshStandardMaterial({
        map: ballTex,
        color: 0xffffff,
        roughness: 0.35,
        metalness: 0.08,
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
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    torso: THREE.Group;
  } {
    const group = new THREE.Group();

    const jerseyColor = isGk ? '#10b981' : club.primaryColor;
    const trimColor = isGk ? '#064e3b' : club.secondaryColor;
    const shortsColor = isGk ? '#0f172a' : club.shortsColor;
    const socksColor = isGk ? '#10b981' : club.socksColor;

    const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.72, metalness: 0.05 });
    const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.55, metalness: 0.1 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: shortsColor, roughness: 0.78 });
    const socksMat = new THREE.MeshStandardMaterial({ color: socksColor, roughness: 0.75 });
    const skinMat = new THREE.MeshStandardMaterial({ color: card.appearance.skinTone, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: card.appearance.hairColor, roughness: 0.85 });
    const bootMat = new THREE.MeshStandardMaterial({ color: card.appearance.bootColor, roughness: 0.35, metalness: 0.25 });

    // Contact shadow disc grounded at bottom-center
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 16),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.48,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.015;
    group.add(contactShadow);

    // Torso assembly (chest, shoulders, collar, back trim stripe)
    const torso = new THREE.Group();
    torso.position.y = 0.96;

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.28), jerseyMat);
    chest.position.y = 0.29;
    chest.castShadow = !this.isSoftwareGl;
    torso.add(chest);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.3), trimMat);
    collar.position.y = 0.57;
    torso.add(collar);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, 0.295), trimMat);
    stripe.position.y = 0.29;
    torso.add(stripe);

    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.2, 0.27), shortsMat);
    hips.position.y = -0.05;
    torso.add(hips);

    // Head + Hair silhouette
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skinMat);
    head.position.y = 0.77;
    head.castShadow = !this.isSoftwareGl;
    torso.add(head);

    const hairScaleY = card.appearance.hairStyle === 'afro' ? 1.25 : 0.75;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.178, 10, 8), hairMat);
    hair.position.set(0, 0.83, -0.02);
    hair.scale.set(1.02, hairScaleY, 1.02);
    torso.add(hair);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.12, 0.44, 0.12);
    const sleeveGeo = new THREE.BoxGeometry(0.14, 0.18, 0.14);

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.3, 0.54, 0);
    const lSleeve = new THREE.Mesh(sleeveGeo, jerseyMat);
    lSleeve.position.y = -0.06;
    const lFore = new THREE.Mesh(armGeo, skinMat);
    lFore.position.y = -0.24;
    leftArm.add(lSleeve, lFore);
    torso.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.3, 0.54, 0);
    const rSleeve = new THREE.Mesh(sleeveGeo, jerseyMat);
    rSleeve.position.y = -0.06;
    const rFore = new THREE.Mesh(armGeo, skinMat);
    rFore.position.y = -0.24;
    rightArm.add(rSleeve, rFore);
    torso.add(rightArm);

    group.add(torso);

    // Articulated Legs (Shorts -> Thigh -> Sock -> Boot)
    const buildLeg = (xOffset: number): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(xOffset, 0.85, 0);

      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.34, 0.18), shortsMat);
      thigh.position.y = -0.17;
      leg.add(thigh);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.42, 8), socksMat);
      shin.position.y = -0.54;
      leg.add(shin);

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.24), bootMat);
      boot.position.set(0, -0.79, 0.04);
      boot.castShadow = !this.isSoftwareGl;
      leg.add(boot);

      return leg;
    };

    const leftLeg = buildLeg(-0.13);
    const rightLeg = buildLeg(0.13);
    group.add(leftLeg, rightLeg);

    return { group, leftLeg, rightLeg, leftArm, rightArm, torso };
  }

  public loadMatch(config: MatchConfig, startImmediately = true) {
    this.matchConfig = config;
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
          stamina: 100,
          baseX,
          baseZ,
          stridePhase: Math.random() * Math.PI * 2,
          kickTimer: 0,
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
    while (this.playersGroup.children.length > 0) {
      this.playersGroup.remove(this.playersGroup.children[0]);
    }
    this.players = [];
    this.lastControlPlayer = null;
  }

  private snapCameraToKickoff() {
    if (this.mode === 'title') return;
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
    this.justPressed.clear();
    this.hasMouseMoved = false;
    this.mouseWorldX = kickingTeam === 'home' ? 2 : -2;
    this.mouseWorldZ = 0;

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
      p.tackleTimer = 0;
      p.touchCooldown = 0;
      p.stumbleTimer = 0;
      p.aiDecisionTimer = 0;
      p.skillTimer = 0;
      p.skillType = null;
      p.facing = p.team === 'home' ? 0 : Math.PI;
      p.group.position.set(p.x, 0, p.z);
      p.group.rotation.y = Math.atan2(Math.cos(p.facing), Math.sin(p.facing));
      p.torso.rotation.set(0, 0, 0);
      p.leftLeg.rotation.x = 0;
      p.rightLeg.rotation.x = 0;
      p.leftArm.rotation.x = 0;
      p.rightArm.rotation.x = 0;
    }
    this.userControlledIdx = 9;
    this.ballMesh.position.set(0, BALL_RADIUS, 0);
    this.ballShadowMesh.position.set(0, 0.015, 0);
    this.updateIndicators();
    this.snapCameraToKickoff();
  }

  public setMode(mode: 'title' | 'playing' | 'paused' | 'gameover') {
    this.mode = mode;
    if (mode === 'title') {
      this.activeRingMesh.visible = false;
      this.nextSwitchRingMesh.visible = false;
      this.aimArrowMesh.visible = false;
      this.cursorRingMesh.visible = false;
      this.bannerText = null;
      this.bannerSubtext = null;
      this.camera.position.set(-28, 17, 36);
      this.camera.lookAt(8, 1.5, 0);
    } else if (mode === 'playing') {
      this.heldKeys.clear();
      this.justPressed.clear();
      this.chargingAction = null;
      this.chargeSource = null;
      this.chargeAmount = 0;
      this.updateIndicators();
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
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('mousemove', this.onMouseMove);
    dom.addEventListener('mousedown', this.onMouseDown);
    dom.addEventListener('mouseup', this.onMouseUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onWindowBlur = () => {
    this.heldKeys.clear();
    this.justPressed.clear();
    this.chargingAction = null;
    this.chargeSource = null;
    this.chargeAmount = 0;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.heldKeys.clear();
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
      if (user && this.isBallNearPlayer(user, 2.35)) {
        this.chargingAction = 'finesse';
        this.chargeSource = 'key';
        this.chargeAmount = 0.18;
      }
    } else if (e.code === this.keyBindings.powerShotMod && !this.chargingAction) {
      const user = this.getUserPlayer();
      if (user && this.isBallNearPlayer(user, 2.35)) {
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
    if (this.mode !== 'playing' || !this.keyBindings.mouseClickPassShoot) return;
    this.onMouseMove(e);
    const user = this.getUserPlayer();
    if (e.button === 0) {
      // Left click: Lob if Q held, Through if W held, Pass when on/near ball, Tackle when defending
      if (this.heldKeys.has(this.keyBindings.lobCross)) {
        this.chargingAction = null;
        this.chargeSource = null;
        this.chargeAmount = 0;
        this.justPressed.add('__MOUSE_LOB__');
      } else {
        this.justPressed.add('__MOUSE_PASS__');
      }
    } else if (e.button === 2) {
      // Right click: Charge Shoot (F=Finesse, R=Power Shot) when near ball, else Lunge Tackle on defense
      const nearBall = user ? this.isBallNearPlayer(user, 2.55) : false;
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
    if (this.mode !== 'playing' || !this.keyBindings.mouseClickPassShoot) return;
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

  private isBallNearPlayer(p: SimPlayer, radius = 1.35): boolean {
    const dist = Math.hypot(this.ball.x - p.x, this.ball.z - p.z);
    return dist < radius && this.ball.y < 1.65;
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

    const result = resolveTackleContest(
      {
        x: carrier.x,
        z: carrier.z,
        facing: carrier.facing,
        dri: carrier.card.stats.dri,
        phy: carrier.card.stats.phy,
        isShielding: carrierIsShielding,
      },
      {
        x: tackler.x,
        z: tackler.z,
        vx: tackler.vx,
        vz: tackler.vz,
        def: tackler.card.stats.def,
        phy: tackler.card.stats.phy,
        isLunging: tackler.tackleTimer > 0,
      },
      this.ball.x,
      this.ball.z,
    );

    if (result.outcome === 'won') {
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
        6,
        tackler.team === 'home' ? 0x86efac : 0xfca5a5,
        3.2,
      );
    } else if (result.outcome === 'shielded') {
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
    if (!user || !this.isBallNearPlayer(user, 2.35)) return;

    const aim = this.getUserAimVector(user);
    const shotMode: ShotMode =
      explicitMode ??
      (this.heldKeys.has(this.keyBindings.powerShotMod)
        ? 'power'
        : this.heldKeys.has(this.keyBindings.finesseMod)
          ? 'finesse'
          : 'normal');

    const vel = computeShotVelocity(
      user.x,
      user.z,
      HALF_LENGTH,
      aim.dx,
      aim.dz,
      power,
      user.card.stats.sho,
      shotMode,
    );

    this.ball.vx = vel.vx;
    this.ball.vy = vel.vy;
    this.ball.vz = vel.vz;
    this.ball.spinY = vel.spinY;
    this.ball.lastTouchTeam = 'home';
    this.ball.lastTouchPlayerName = user.card.shortName;
    this.lastControlPlayer = null;
    user.kickTimer = 0.28;
    user.touchCooldown = 0.26;
    this.stats.homeShots += 1;
    if (Math.abs(user.z) < 22) this.stats.homeShotsOnTarget += 1;

    if (shotMode === 'power') {
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
      soundEngine.playKick(1.0);
      this.spawnParticles(this.ball.x, 0.14, this.ball.z, 12, 0xf59e0b, 6.2);
    } else {
      soundEngine.playKick(Math.min(1, 0.55 + power * 0.45));
      this.spawnParticles(this.ball.x, 0.1, this.ball.z, 8, shotMode === 'finesse' ? 0xfacc15 : 0x86efac, 4.5);
    }
  }

  private executeChargedLob(power: number) {
    const user = this.getUserPlayer();
    if (!user || !this.isBallNearPlayer(user, 2.35)) return;

    const aim = this.getUserAimVector(user);
    const mates = this.players
      .filter((p) => p.team === 'home')
      .map((p) => ({ index: p.index, x: p.x, z: p.z, vx: p.vx, vz: p.vz }));

    const target = computePassTarget(user.x, user.z, aim.dx, aim.dz, mates, user.index);
    const spd = 15 + power * 13;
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
    this.ball.vy = 6.2 + power * 5.2;
    this.ball.lastTouchTeam = 'home';
    this.ball.lastTouchPlayerName = user.card.shortName;
    this.lastControlPlayer = null;
    user.kickTimer = 0.28;
    user.touchCooldown = 0.26;
    soundEngine.playKick(0.7);
  }

  private handleUserActions(dt: number) {
    const user = this.getUserPlayer();
    if (!user) return;

    if (this.autoSwitchCooldown > 0) this.autoSwitchCooldown -= dt;

    // Charge bar progression
    if (this.chargingAction) {
      this.chargeAmount = Math.min(1, this.chargeAmount + dt * 1.45);
    }

    const moveInput = this.getMovementInput(user);

    // Skill move shortcuts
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
        if (this.isBallNearPlayer(user, 1.8)) {
          this.spawnParticles(user.x, 0.1, user.z, 6, 0xfacc15, 3.2);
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
    const userHasBall = this.lastControlPlayer === activeUser || this.isBallNearPlayer(activeUser, 1.45);
    if (
      !switchPressed &&
      !userHasBall &&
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

    // Pass / Lob / Through Ball / Tackle
    const passPressed =
      this.justPressed.has(this.keyBindings.pass) ||
      this.justPressed.has('__MOUSE_PASS__');
    const lobClickPressed = this.justPressed.has('__MOUSE_LOB__');
    const throughPressed = this.justPressed.has(this.keyBindings.throughBall);
    const tacklePressed =
      this.justPressed.has(this.keyBindings.tackle) ||
      this.justPressed.has('__MOUSE_LUNGE__');

    const canKickBall = this.isBallNearPlayer(ctrlUser, 2.25) && ctrlUser.stumbleTimer <= 0;

    if (lobClickPressed && canKickBall) {
      this.executeChargedLob(0.42);
    } else if ((passPressed || throughPressed) && canKickBall) {
      const aim = this.getUserAimVector(ctrlUser);
      const mates = this.players
        .filter((p) => p.team === 'home')
        .map((p) => ({ index: p.index, x: p.x, z: p.z, vx: p.vx, vz: p.vz }));

      const target = computePassTarget(ctrlUser.x, ctrlUser.z, aim.dx, aim.dz, mates, ctrlUser.index);
      const speed = throughPressed ? 23 : 19.5;
      if (target) {
        const leadX = throughPressed ? target.targetX + 5.5 : target.targetX;
        const dx = leadX - this.ball.x;
        const dz = target.targetZ - this.ball.z;
        const dist = Math.hypot(dx, dz) || 1;
        const passSpd = Math.min(27, Math.max(13, dist * 1.15 + (throughPressed ? 4 : 0)));
        this.ball.vx = (dx / dist) * passSpd;
        this.ball.vz = (dz / dist) * passSpd;
        this.userControlledIdx = target.targetIndex;
        this.autoSwitchCooldown = 0.5;
      } else {
        this.ball.vx = aim.dx * speed;
        this.ball.vz = aim.dz * speed;
      }
      this.ball.vy = throughPressed ? 1.4 : 0.4;
      this.ball.lastTouchTeam = 'home';
      this.ball.lastTouchPlayerName = ctrlUser.card.shortName;
      this.lastControlPlayer = null;
      ctrlUser.kickTimer = 0.28;
      ctrlUser.touchCooldown = 0.24;
      soundEngine.playKick(0.45);
    } else if (
      (tacklePressed || (passPressed && !canKickBall)) &&
      this.lastControlPlayer !== ctrlUser
    ) {
      // Physical Lunge / Stand Tackle when defending or contesting loose ball
      if (ctrlUser.tackleTimer <= 0 && ctrlUser.stumbleTimer <= 0) {
        ctrlUser.tackleTimer = 0.34;
        const aim = this.getUserAimVector(ctrlUser);
        ctrlUser.vx += aim.dx * 7.4;
        ctrlUser.vz += aim.dz * 7.4;
        if (this.lastControlPlayer && this.lastControlPlayer.team !== 'home') {
          this.resolveDualContest(this.lastControlPlayer, ctrlUser, false);
        } else if (this.isBallNearPlayer(ctrlUser, 1.85)) {
          this.stats.homeTackles += 1;
          this.lastControlPlayer = null;
          this.ball.vx = aim.dx * 9.2;
          this.ball.vz = aim.dz * 9.2;
          this.ball.vy = 0.35;
          this.ball.lastTouchTeam = 'home';
          this.ball.lastTouchPlayerName = ctrlUser.card.shortName;
          ctrlUser.touchCooldown = 0.16;
          soundEngine.playKick(0.4);
          this.spawnParticles(this.ball.x, 0.1, this.ball.z, 6, 0x86efac, 3);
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
    const baseSpeed = 6.2 + (ctrlUser.card.stats.pac / 100) * 3.1;
    let maxSpeed = baseSpeed * (sprinting ? 1.32 : isShielding ? 0.68 : 1.0) * (throttle || 1);
    if (ctrlUser.stumbleTimer > 0) maxSpeed *= 0.35;

    if (ctrlUser.skillTimer > 0 && ctrlUser.skillType) {
      const prof = getSkillMoveProfile(ctrlUser.skillType);
      maxSpeed *= prof.speedBoost;
    }

    const targetVx = ix * maxSpeed;
    const targetVz = iz * maxSpeed;
    const accel = 1 - Math.exp(-12 * dt);
    ctrlUser.vx = THREE.MathUtils.lerp(ctrlUser.vx, targetVx, accel);
    ctrlUser.vz = THREE.MathUtils.lerp(ctrlUser.vz, targetVz, accel);

    if (sprinting) {
      ctrlUser.stamina = Math.max(0, ctrlUser.stamina - dt * 16);
    } else {
      ctrlUser.stamina = Math.min(100, ctrlUser.stamina + dt * 9);
    }

    if (inputLen > 0.1) {
      ctrlUser.facing = Math.atan2(iz, ix);
    }

    // Loose ball claim or active physical dribble touch for user (velocity-driven, no ball teleport)
    if (
      this.lastControlPlayer === null &&
      this.isBallNearPlayer(ctrlUser, 1.25) &&
      this.ball.y < 1.35 &&
      ctrlUser.kickTimer <= 0 &&
      ctrlUser.touchCooldown <= 0 &&
      ctrlUser.stumbleTimer <= 0
    ) {
      this.lastControlPlayer = ctrlUser;
      // First-touch cushion toward player's velocity
      this.ball.vx = this.ball.vx * 0.25 + ctrlUser.vx * 0.85;
      this.ball.vz = this.ball.vz * 0.25 + ctrlUser.vz * 0.85;
      this.ball.lastTouchTeam = 'home';
      this.ball.lastTouchPlayerName = ctrlUser.card.shortName;
    } else if (
      this.lastControlPlayer &&
      this.lastControlPlayer.team !== 'home' &&
      ctrlUser.touchCooldown <= 0 &&
      ctrlUser.stumbleTimer <= 0 &&
      this.isBallNearPlayer(ctrlUser, ctrlUser.tackleTimer > 0 ? 1.55 : 1.05)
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
      if (ctrlUser.skillTimer > 0 && ctrlUser.skillType) {
        const prof = getSkillMoveProfile(ctrlUser.skillType);
        lateral =
          Math.sin((ctrlUser.skillTimer / prof.duration) * Math.PI) *
          prof.lateralShift *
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
      });
      this.ball.vx = touch.vx;
      this.ball.vz = touch.vz;
      this.ball.lastTouchTeam = 'home';
      this.ball.lastTouchPlayerName = ctrlUser.card.shortName;
      this.stats.homePossessionTicks += 1;
    }

    this.justPressed.clear();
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
      if (p.kickTimer > 0) p.kickTimer -= dt;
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

        // Claim loose ball or contest carrier using physical tackle/shielding rules
        let justHandedToUser = false;
        if (
          !isGk &&
          p.kickTimer <= 0 &&
          p.touchCooldown <= 0 &&
          p.stumbleTimer <= 0 &&
          this.ball.y < 1.35 &&
          this.isBallNearPlayer(p, p.tackleTimer > 0 ? 1.55 : 1.18)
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
          const gkTarget = computeGkTarget(p.team, this.ball.x, this.ball.z, this.ball.vx, this.ball.vz);
          targetX = gkTarget.x;
          targetZ = gkTarget.z;
          aiSprint = Math.abs(this.ball.vx) > 10;

          // GK Shot-Stopping / Parry & Box Clearance
          if (
            this.lastControlPlayer?.team !== p.team &&
            p.kickTimer <= 0 &&
            Math.hypot(this.ball.x - p.x, this.ball.z - p.z) < 1.85 &&
            this.ball.y < GOAL_HEIGHT + 0.28
          ) {
            const shotSpeed = Math.hypot(this.ball.vx, this.ball.vz);
            const towardOwnGoal = this.ball.vx * attackSign < -2.5;
            if (shotSpeed > 11.5 && towardOwnGoal) {
              this.lastControlPlayer = null;
              this.ball.vx = attackSign * (9 + Math.random() * 6);
              this.ball.vz = (this.ball.z >= 0 ? 1 : -1) * (5.5 + Math.random() * 5.5);
              this.ball.vy = 2.6 + Math.random() * 1.5;
              this.ball.lastTouchTeam = p.team;
              this.ball.lastTouchPlayerName = p.card.shortName;
              p.kickTimer = 0.45;
              soundEngine.playKick(0.75);
              this.spawnParticles(this.ball.x, 0.9, this.ball.z, 8, 0xfacc15, 4);
            } else {
              const clearZ = p.z >= 0 ? 14 : -14;
              this.lastControlPlayer = null;
              this.ball.vx = attackSign * 22;
              this.ball.vy = 6.8;
              this.ball.vz = (clearZ - p.z) * 0.42;
              this.ball.lastTouchTeam = p.team;
              this.ball.lastTouchPlayerName = p.card.shortName;
              p.kickTimer = 0.65;
              soundEngine.playKick(0.65);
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
          for (const opp of this.players) {
            if (opp.team === p.team) continue;
            const odx = opp.x - p.x;
            const odz = opp.z - p.z;
            const od = Math.hypot(odx, odz);
            if (od < nearestOppDist) {
              nearestOppDist = od;
              nearestOppDx = odx;
              nearestOppDz = odz;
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
              p.kickTimer = 0.5;
              p.touchCooldown = 0.35;
              soundEngine.playKick(0.7);
            } else if (decision.action === 'shoot') {
              const aimDx = goalX - p.x;
              const aimDz = decision.aimCornerZ - p.z;
              const shot = computeShotVelocity(
                p.x,
                p.z,
                goalX,
                aimDx,
                aimDz,
                0.72 + Math.random() * 0.24,
                p.card.stats.sho,
                Math.random() > 0.5 ? 'finesse' : 'normal',
              );
              this.lastControlPlayer = null;
              this.ball.vx = shot.vx;
              this.ball.vy = shot.vy;
              this.ball.vz = shot.vz;
              this.ball.spinY = shot.spinY;
              this.ball.lastTouchTeam = p.team;
              this.ball.lastTouchPlayerName = p.card.shortName;
              p.kickTimer = 0.55;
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
                p.kickTimer = 0.45;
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
        const sprintBoost = aiSprint ? 1.18 : 0.94;
        let aiSpeed = (5.6 + (p.card.stats.pac / 100) * 2.9) * aiPaceScale * sprintBoost;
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

      // Update 3D Rig transform & stride animation synced to distance traveled
      const speed = Math.hypot(p.vx, p.vz);
      p.stridePhase += speed * dt * 2.1;
      const swing = Math.min(0.75, speed * 0.085) * Math.sin(p.stridePhase);

      p.group.position.set(p.x, 0, p.z);
      if (speed > 0.25) {
        p.group.rotation.y = Math.atan2(p.vx, p.vz);
      } else {
        p.group.rotation.y = Math.atan2(Math.cos(p.facing), Math.sin(p.facing));
      }

      if (p.skillTimer > 0 && p.skillType === 'roulette') {
        p.torso.rotation.y = (p.skillTimer / 0.52) * Math.PI * 2;
      } else {
        p.torso.rotation.y = 0;
      }

      if (p.kickTimer > 0) {
        p.rightLeg.rotation.x = -0.95;
        p.leftLeg.rotation.x = 0.35;
      } else if (p.tackleTimer > 0) {
        p.rightLeg.rotation.x = -1.1;
        p.torso.rotation.x = 0.25;
      } else if (p.stumbleTimer > 0) {
        p.leftLeg.rotation.x = swing * 0.5;
        p.rightLeg.rotation.x = -swing * 0.5;
        p.leftArm.rotation.x = -0.45;
        p.rightArm.rotation.x = 0.45;
        p.torso.rotation.x = 0.34;
      } else {
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        p.leftArm.rotation.x = -swing * 0.7;
        p.rightArm.rotation.x = swing * 0.7;
        p.torso.rotation.x = Math.min(0.18, speed * 0.015);
      }
    }

    // Physical PHY-weighted player-player body collision separation
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 1.0) {
          const phyA = a.card.stats.phy;
          const phyB = b.card.stats.phy;
          const totalPhy = phyA + phyB || 1;
          const push = 1.0 - d;
          const pushA = push * (phyB / totalPhy);
          const pushB = push * (phyA / totalPhy);
          const nx = dx / d;
          const nz = dz / d;
          a.x -= nx * pushA;
          a.z -= nz * pushA;
          b.x += nx * pushB;
          b.z += nz * pushB;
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
        const hop = Math.abs(Math.sin(this.celebrationElapsed * 9.5)) * 0.26;
        p.group.position.set(p.x, hop, p.z);
        if (spd > 0.3) p.group.rotation.y = Math.atan2(p.vx, p.vz);
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        // Both arms raised high in classic FIFA goal celebration!
        p.leftArm.rotation.x = -2.65 + Math.sin(this.celebrationElapsed * 12) * 0.22;
        p.rightArm.rotation.x = -2.65 - Math.sin(this.celebrationElapsed * 12) * 0.22;
        p.torso.rotation.x = -0.1;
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
        p.group.position.set(p.x, 0, p.z);
        if (spd > 0.3) p.group.rotation.y = Math.atan2(p.vx, p.vz);
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        p.leftArm.rotation.x = -2.2;
        p.rightArm.rotation.x = -2.2;
        p.torso.rotation.x = 0;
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
        p.leftArm.rotation.x = 0.1;
        p.rightArm.rotation.x = 0.1;
        p.torso.rotation.x = 0.22;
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
    this.ballShadowMesh.position.set(this.ball.x, 0.015, this.ball.z);
  }

  private updateBallAndRules(dt: number, isTitleDemo: boolean) {
    // Never evaluate goal/out-of-bounds triggers while celebrating a scored goal
    if (this.celebrationTeam !== null || this.goalCelebrationTimer > 0) {
      this.settleBallInGoal(dt * 0.5);
      return;
    }

    const res = stepBallPhysics(this.ball, dt);

    if (res.hitPost) {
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

    // Update 3D Ball transform & realistic spin
    this.ballMesh.position.set(this.ball.x, this.ball.y, this.ball.z);
    this.ballMesh.rotation.z -= this.ball.vx * dt * 2.5;
    this.ballMesh.rotation.x += this.ball.vz * dt * 2.5;

    this.ballShadowMesh.position.set(this.ball.x, 0.015, this.ball.z);
    const shadowScale = Math.max(0.45, 1 - (this.ball.y - BALL_RADIUS) * 0.12);
    this.ballShadowMesh.scale.setScalar(shadowScale);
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
        const damp = 1 - Math.exp(-6.5 * dt);
        this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, desiredX, damp);
        this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, desiredY, damp);
        this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, desiredZ, damp);
        if (this.shakeTrauma > 0) {
          const mag = this.shakeTrauma * this.shakeTrauma * 0.9;
          this.camera.position.x += (Math.random() - 0.5) * mag;
          this.camera.position.y += (Math.random() - 0.5) * mag;
          this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);
        }
        _vec3A.set(scorer.x, 1.15, scorer.z);
        this.camera.lookAt(_vec3A);
        return;
      }
    }

    const user = this.getUserPlayer();
    const focusX = user ? this.ball.x * 0.65 + user.x * 0.35 : this.ball.x;
    const focusZ = user ? this.ball.z * 0.65 + user.z * 0.35 : this.ball.z;

    let desiredX = focusX * 0.82;
    let desiredY = 23;
    let desiredZ = 34 + focusZ * 0.55;
    let lookX = focusX;
    let lookZ = focusZ * 0.75;

    if (this.cameraPreset === 'broadcast') {
      desiredX = focusX * 0.68;
      desiredY = 29;
      desiredZ = 42 + focusZ * 0.4;
    } else if (this.cameraPreset === 'dynamic') {
      desiredX = focusX * 0.88 - 3;
      desiredY = 14.5;
      desiredZ = 22 + focusZ * 0.62;
    } else if (this.cameraPreset === 'pro' && user) {
      desiredX = user.x - 14;
      desiredY = 7.2;
      desiredZ = user.z * 0.88;
      lookX = user.x + 16;
      lookZ = this.ball.z * 0.6 + user.z * 0.4;
    }

    const damp = 1 - Math.exp(-5.5 * dt);
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, desiredX, damp);
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, desiredY, damp);
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, desiredZ, damp);

    // Apply trauma^2 camera shake on goal/post impacts
    if (this.shakeTrauma > 0) {
      const mag = this.shakeTrauma * this.shakeTrauma * 0.9;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);
    }

    _vec3A.set(lookX, 0.8, lookZ);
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

    this.callbacks.onHudUpdate({
      clockMinutes,
      half: this.half,
      homeGoals: this.stats.homeGoals,
      awayGoals: this.stats.awayGoals,
      activePlayerName: user?.card.shortName ?? 'Player',
      activePlayerNumber: user?.card.jerseyNumber ?? 10,
      activePlayerPos: user?.card.position ?? 'ST',
      activePlayerOvr: user?.card.ovr ?? 85,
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
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.skillLabelTimer > 0) this.skillLabelTimer -= dt;

    if (this.mode === 'title') {
      // Live world ambient kickabout behind title overlay
      if (this.goalCelebrationTimer > 0 || this.celebrationTeam !== null) {
        const celStep = stepGoalCelebrationTimer(this.goalCelebrationTimer, this.celebrationElapsed, dt, 1.8);
        this.goalCelebrationTimer = celStep.nextTimer;
        if (celStep.shouldResetToKickoff) {
          const conceding = this.celebrationTeam === 'home' ? 'away' : 'home';
          this.resetKickoffPositions(conceding);
        } else {
          this.stepGoalCelebration(dt);
          this.settleBallInGoal(dt * 0.5);
        }
      } else {
        this.stepAiAndPlayers(dt, true);
        this.updateBallAndRules(dt, true);
      }
      this.updateParticles(dt);
      this.updateIndicators();
      this.updateCamera(dt);
    } else if (this.mode === 'playing') {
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
          this.updateIndicators();
          this.updateCamera(dt);
          this.pushHudSnapshot(false);
        }
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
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
    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(this.tick, 16);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.removeEventListener('mousemove', this.onMouseMove);
    dom.removeEventListener('mousedown', this.onMouseDown);
    dom.removeEventListener('mouseup', this.onMouseUp);
    dom.removeEventListener('contextmenu', this.onContextMenu);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
