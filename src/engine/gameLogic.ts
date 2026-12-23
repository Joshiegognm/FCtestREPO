import { ALL_PLAYER_CARDS, ICONICS_EVENT_CARDS, RETRO_CLUBS, RETRO_EVENT_CARDS, TROPICAL_SPLASH_EVENT_CARDS } from '../data/retroDatabase';
import { BALLON_DOR_MASTERCLASS_CARDS } from '../data/ballonDorMasterclass';
import {
  FormationName,
  KeyBindings,
  MarketListing,
  MatchMode,
  MatchWeather,
  OwnedPlayer,
  PackDefinition,
  PackType,
  PlayerCard,
  PlayerPlayStyle,
  PlayerStats,
  PlayStyleId,
  RetroClub,
  PlayStyleTier,
  PreferredFoot,
  SkillMoveType,
  SpecificPosition,
  TournamentMatch,
  TournamentState,
  TpPackDefinition,
  TpPackType,
  UltimateTeamState,
} from '../types/game';

export const PITCH_LENGTH = 120; // X: -60 to +60
export const PITCH_WIDTH = 80; // Z: -40 to +40
export const HALF_LENGTH = PITCH_LENGTH / 2; // 60
export const HALF_WIDTH = PITCH_WIDTH / 2; // 40
export const GOAL_WIDTH = 7.32; // Regulation goal-mouth width (metres)
export const HALF_GOAL_WIDTH = GOAL_WIDTH / 2;
export const GOAL_HEIGHT = 2.44; // Regulation crossbar height (metres)
export const GOAL_DEPTH = 2.4;
export const GOAL_FRAME_RADIUS = 0.06; // 120mm goal frame diameter
export const BALL_RADIUS = 0.125; // Slightly enlarged game-visible match ball (250mm diameter)
export const BALL_AIR_DRAG = 0.08;
export const BALL_GROUND_DECELERATION = 3.0;

export interface WeatherProfile {
  id: MatchWeather; label: string; shortDesc: string;
  skyHex: number; fogHex: number; fogDensity: number; exposure: number;
  hemiSkyHex: number; hemiGroundHex: number; hemiIntensity: number;
  keyHex: number; keyIntensity: number; rimHex: number; rimIntensity: number;
  pitchTintHex: number; pitchRoughness: number; pitchMetalness: number;
  outerGroundHex: number; apronHex: number; standConcreteHex: number; roofHex: number;
  snowOverlayOpacity: number; turfDragMult: number; airDragMult: number;
  particleMode: 'none' | 'rain' | 'snow';
}
export const WEATHER_OPTIONS: Array<{ id: MatchWeather; label: string; shortDesc: string }> = [
  { id: 'sunny', label: 'Sunny', shortDesc: 'Bright daylight & crisp turf' },
  { id: 'rain', label: 'Rain', shortDesc: 'Storm mist & slick fast pitch' },
  { id: 'snow', label: 'Snow', shortDesc: 'Frosty flurries & heavy turf' },
];
export function getWeatherProfile(weather: MatchWeather = 'sunny'): WeatherProfile {
  if (weather === 'rain') return {
    id: 'rain', label: 'Rain', shortDesc: 'Overcast storm daylight, rainfall and a saturated reflective pitch',
    skyHex: 0x192b3c, fogHex: 0x526a7a, fogDensity: 0.0035, exposure: 0.97,
    hemiSkyHex: 0x8699ab, hemiGroundHex: 0x172820, hemiIntensity: 0.84,
    keyHex: 0xb5cadd, keyIntensity: 1.20, rimHex: 0x7799b8, rimIntensity: 0.68,
    pitchTintHex: 0x7e9e8e, pitchRoughness: 0.26, pitchMetalness: 0.08,
    outerGroundHex: 0x15231f, apronHex: 0x20313a, standConcreteHex: 0x293642, roofHex: 0x252f3a,
    snowOverlayOpacity: 0, turfDragMult: 0.78, airDragMult: 1.05, particleMode: 'rain',
  };
  if (weather === 'snow') return {
    id: 'snow', label: 'Snow', shortDesc: 'Clear cold winter daylight, falling snow and a naturally snow-covered pitch',
    skyHex: 0xa7bfd2, fogHex: 0xcbd9e5, fogDensity: 0.0044, exposure: 0.98,
    hemiSkyHex: 0xddeaf4, hemiGroundHex: 0x93a7b5, hemiIntensity: 1.05,
    keyHex: 0xe9f2fa, keyIntensity: 1.18, rimHex: 0xcbdce9, rimIntensity: 0.62,
    pitchTintHex: 0xc3d5ce, pitchRoughness: 0.92, pitchMetalness: 0,
    outerGroundHex: 0x9badba, apronHex: 0x8399a9, standConcreteHex: 0x65788a, roofHex: 0xd9e3eb,
    snowOverlayOpacity: 0, turfDragMult: 1.28, airDragMult: 1.08, particleMode: 'snow',
  };
  return {
    id: 'sunny', label: 'Sunny', shortDesc: 'Cool natural daylight and clean dry turf',
    skyHex: 0x376b9d, fogHex: 0x6792b7, fogDensity: 0.0014, exposure: 1.0,
    hemiSkyHex: 0xb6d1e8, hemiGroundHex: 0x285a34, hemiIntensity: 1.02,
    keyHex: 0xfff3df, keyIntensity: 2.15, rimHex: 0x9fc9ed, rimIntensity: 0.68,
    pitchTintHex: 0xffffff, pitchRoughness: 0.86, pitchMetalness: 0.02,
    outerGroundHex: 0x26482e, apronHex: 0x1b382e, standConcreteHex: 0x2a394b, roofHex: 0x435366,
    snowOverlayOpacity: 0, turfDragMult: 1, airDragMult: 1, particleMode: 'none',
  };
}

/**
 * Move a 2D velocity vector toward a desired velocity without exceeding the
 * available acceleration for this frame. Units are metres and seconds.
 */
export function computeAcceleratedVelocity(
  currentVx: number,
  currentVz: number,
  desiredVx: number,
  desiredVz: number,
  maxAcceleration: number,
  dt: number,
): { vx: number; vz: number } {
  const deltaX = desiredVx - currentVx;
  const deltaZ = desiredVz - currentVz;
  const deltaLength = Math.hypot(deltaX, deltaZ);
  const maxDelta = Math.max(0, maxAcceleration) * Math.max(0, dt);
  if (deltaLength <= maxDelta || deltaLength < 0.000001) {
    return { vx: desiredVx, vz: desiredVz };
  }
  const scale = maxDelta / deltaLength;
  return {
    vx: currentVx + deltaX * scale,
    vz: currentVz + deltaZ * scale,
  };
}

/** Limit target speed to the distance from which the player can actually brake. */
export function computeBrakingLimitedSpeed(
  maxSpeed: number,
  distance: number,
  deceleration: number,
): number {
  const safeMaxSpeed = Math.max(0, maxSpeed);
  const safeDistance = Math.max(0, distance);
  const safeDeceleration = Math.max(0, deceleration);
  return Math.min(safeMaxSpeed, Math.sqrt(2 * safeDeceleration * safeDistance));
}

export const DEFAULT_KEYBINDINGS: KeyBindings = {
  moveUp: 'ArrowUp',
  moveDown: 'ArrowDown',
  moveLeft: 'ArrowLeft',
  moveRight: 'ArrowRight',
  sprint: 'ShiftLeft',
  pass: 'KeyJ',
  throughBall: 'KeyW',
  shoot: 'KeyK',
  lobCross: 'KeyQ',
  tackle: 'Space',
  switchPlayer: 'KeyE',
  finesseMod: 'KeyF',
  powerShotMod: 'KeyR',
  skillBallRoll: 'Digit1',
  skillStepover: 'Digit2',
  skillRoulette: 'Digit3',
  skillElastico: 'Digit4',
  mouseMoveEnabled: true,
  mouseAimEnabled: true,
  mouseClickPassShoot: true,
};

export interface FormationSlot {
  role: SpecificPosition;
  xNorm: number; // -1 (own goal) to +1 (opponent goal)
  zNorm: number; // -1 (left wing) to +1 (right wing)
}

export const FORMATION_SLOTS: Record<FormationName, FormationSlot[]> = {
  '4-3-3': [
    { role: 'GK', xNorm: -0.92, zNorm: 0 },
    { role: 'LB', xNorm: -0.62, zNorm: -0.72 },
    { role: 'CB', xNorm: -0.68, zNorm: -0.26 },
    { role: 'CB', xNorm: -0.68, zNorm: 0.26 },
    { role: 'RB', xNorm: -0.62, zNorm: 0.72 },
    { role: 'CDM', xNorm: -0.34, zNorm: 0 },
    { role: 'CM', xNorm: -0.14, zNorm: -0.45 },
    { role: 'CM', xNorm: -0.14, zNorm: 0.45 },
    { role: 'LW', xNorm: 0.32, zNorm: -0.68 },
    { role: 'ST', xNorm: 0.42, zNorm: 0 },
    { role: 'RW', xNorm: 0.32, zNorm: 0.68 },
  ],
  '4-2-3-1': [
    { role: 'GK', xNorm: -0.92, zNorm: 0 },
    { role: 'LB', xNorm: -0.64, zNorm: -0.72 },
    { role: 'CB', xNorm: -0.7, zNorm: -0.25 },
    { role: 'CB', xNorm: -0.7, zNorm: 0.25 },
    { role: 'RB', xNorm: -0.64, zNorm: 0.72 },
    { role: 'CDM', xNorm: -0.36, zNorm: -0.28 },
    { role: 'CDM', xNorm: -0.36, zNorm: 0.28 },
    { role: 'CAM', xNorm: 0.05, zNorm: 0 },
    { role: 'LW', xNorm: 0.14, zNorm: -0.68 },
    { role: 'RW', xNorm: 0.14, zNorm: 0.68 },
    { role: 'ST', xNorm: 0.44, zNorm: 0 },
  ],
  '4-4-2': [
    { role: 'GK', xNorm: -0.92, zNorm: 0 },
    { role: 'LB', xNorm: -0.64, zNorm: -0.72 },
    { role: 'CB', xNorm: -0.68, zNorm: -0.25 },
    { role: 'CB', xNorm: -0.68, zNorm: 0.25 },
    { role: 'RB', xNorm: -0.64, zNorm: 0.72 },
    { role: 'LW', xNorm: -0.08, zNorm: -0.72 },
    { role: 'CM', xNorm: -0.2, zNorm: -0.24 },
    { role: 'CM', xNorm: -0.2, zNorm: 0.24 },
    { role: 'RW', xNorm: -0.08, zNorm: 0.72 },
    { role: 'ST', xNorm: 0.36, zNorm: -0.24 },
    { role: 'ST', xNorm: 0.36, zNorm: 0.24 },
  ],
  '4-1-2-1-2': [
    { role: 'GK', xNorm: -0.92, zNorm: 0 },
    { role: 'LB', xNorm: -0.62, zNorm: -0.72 },
    { role: 'CB', xNorm: -0.68, zNorm: -0.25 },
    { role: 'CB', xNorm: -0.68, zNorm: 0.25 },
    { role: 'RB', xNorm: -0.62, zNorm: 0.72 },
    { role: 'CDM', xNorm: -0.38, zNorm: 0 },
    { role: 'CM', xNorm: -0.14, zNorm: -0.46 },
    { role: 'CM', xNorm: -0.14, zNorm: 0.46 },
    { role: 'CAM', xNorm: 0.12, zNorm: 0 },
    { role: 'ST', xNorm: 0.38, zNorm: -0.24 },
    { role: 'ST', xNorm: 0.38, zNorm: 0.24 },
  ],
};

export const PACK_CATALOG: PackDefinition[] = [
  {
    id: 'bronze',
    name: 'Classic Bronze Pack',
    subtitle: '3 Players · Mix of Bronze & Silver Retro Squad Depth',
    cost: 400,
    cardCount: 3,
    guaranteedMinOvr: 62,
    accentColor: '#b45309',
  },
  {
    id: 'silver',
    name: 'Premier Silver Pack',
    subtitle: '4 Players · Guaranteed 70+ OVR Top-5 League Talent',
    cost: 2500,
    cardCount: 4,
    guaranteedMinOvr: 70,
    accentColor: '#94a3b8',
  },
  {
    id: 'gold',
    name: 'Premium Gold Pack',
    subtitle: '5 Players · Guaranteed 80+ OVR Golden Era Star',
    cost: 7500,
    cardCount: 5,
    guaranteedMinOvr: 80,
    accentColor: '#eab308',
  },
  {
    id: 'mega',
    name: 'Rare Mega Pack',
    subtitle: '6 Players · Guaranteed 85+ OVR & High TOTW Odds',
    cost: 25000,
    cardCount: 6,
    guaranteedMinOvr: 85,
    accentColor: '#0ea5e9',
  },
  {
    id: 'legend',
    name: 'Golden Era Icon Pack',
    subtitle: '5 Players · Guaranteed 88+ OVR Icon / TOTW Walkout',
    cost: 50000,
    cardCount: 5,
    guaranteedMinOvr: 88,
    accentColor: '#f59e0b',
  },
  {
    id: 'event_ucl',
    name: 'UCL Hero Event Pack',
    subtitle: '5 Players · Guaranteed 90-97 Event / UCL Hero Star + PlayStyles',
    cost: 35000,
    cardCount: 5,
    guaranteedMinOvr: 90,
    accentColor: '#6366f1',
    isEvent: true,
    badgeText: 'UCL HERO EVENT',
  },
  {
    id: 'event_festival',
    name: 'FUT Birthday Era Pack',
    subtitle: '6 Players · Guaranteed 90-97 Birthday / Event Star + PlayStyle+',
    cost: 48000,
    cardCount: 6,
    guaranteedMinOvr: 90,
    accentColor: '#ec4899',
    isEvent: true,
    badgeText: 'BIRTHDAY EVENT',
  },
  {
    id: 'event_tots',
    name: 'TOTS Champions Vault',
    subtitle: '5 Players · Guaranteed 92-97 TOTS / Record Breaker + Gold PlayStyle+',
    cost: 65000,
    cardCount: 5,
    guaranteedMinOvr: 92,
    accentColor: '#2563eb',
    isEvent: true,
    badgeText: '90-97 TOTS EVENT',
  },
  {
    id: 'event_iconics',
    name: 'Iconics · Three Generations',
    subtitle: '5 Legends · 101–106 OVR · ATT / MID / DEF representation',
    cost: 82000,
    cardCount: 5,
    guaranteedMinOvr: 101,
    accentColor: '#d4af37',
    isEvent: true,
    badgeText: 'ICONICS · 101–106',
    eventTheme: 'iconics',
  },
  {
    id: 'event_tropical_splash',
    name: 'Tropical Splash · Joga Bonito',
    subtitle: '5 Players · 99–105 OVR · Caribbean colour, South American flair',
    cost: 76000,
    cardCount: 5,
    guaranteedMinOvr: 99,
    accentColor: '#13c9c2',
    isEvent: true,
    badgeText: 'TROPICAL SPLASH · 99–105',
    eventTheme: 'tropical_splash',
  },
  {
    id: 'event_ballon_dor',
    name: 'Ballon d’Or Masterclass Pack',
    subtitle: '3 Golden Ball legends · Guaranteed 103–109 OVR Ballon d’Or winners',
    cost: 85000,
    cardCount: 3,
    guaranteedMinOvr: 103,
    accentColor: '#d4af37',
    isEvent: true,
    badgeText: 'BALLON D’OR · 103–109',
    eventTheme: 'ballon_dor',
  },
];

export const TP_PACK_CATALOG: TpPackDefinition[] = [
  {
    id: 'tp_academy',
    name: 'Academy Drill TP Pack',
    subtitle: 'Instant club drill boost · Grants 5–8 Training Points immediately',
    cost: 2000,
    minTp: 5,
    maxTp: 8,
    accentColor: '#10b981',
    badgeText: '+5–8 TP',
  },
  {
    id: 'tp_mastery',
    name: 'Tactical Mastery TP Vault',
    subtitle: 'Elite coaching session · Grants 15–20 Training Points for PlayStyles & Levels',
    cost: 5200,
    minTp: 15,
    maxTp: 20,
    accentColor: '#0ea5e9',
    badgeText: '+15–20 TP',
  },
  {
    id: 'tp_champions',
    name: 'Champions TP Super Crate',
    subtitle: 'Maximum overdrive vault · Grants 34–44 Training Points to push 100+ OVR & ++',
    cost: 11000,
    minTp: 34,
    maxTp: 44,
    accentColor: '#a855f7',
    badgeText: '+34–44 TP',
  },
];

export function openTpPack(
  packId: TpPackType,
  rng: () => number = Math.random,
): { pack: TpPackDefinition; awardedTp: number } {
  const pack = TP_PACK_CATALOG.find((p) => p.id === packId) ?? TP_PACK_CATALOG[0];
  const span = pack.maxTp - pack.minTp + 1;
  const awardedTp = pack.minTp + Math.min(span - 1, Math.floor(rng() * span));
  return { pack, awardedTp };
}

export type PackRevealTier = 'standard' | 'board' | 'walkout';

export function getPackRevealTier(card: PlayerCard): PackRevealTier {
  const isSpecial =
    card.rarity === 'icon' ||
    card.rarity === 'totw' ||
    card.rarity === 'tots' ||
    card.rarity === 'ucl_hero' ||
    card.rarity === 'record_breaker' ||
    card.rarity === 'fut_birthday' ||
    card.rarity === 'iconics' ||
    card.rarity === 'tropical_splash';
  if (card.ovr >= 86 || isSpecial) return 'walkout';
  if (card.ovr >= 83) return 'board';
  return 'standard';
}

// ================= PLAYER LEVELING & PLAYSTYLES =================

export const MAX_PLAYER_LEVEL = 40;
export const MAX_STAT_RATING = 135;
export const MAX_OVR_RATING = 125;
export const PLAYSTYLE_UNLOCK_LEVEL = 15;
export const PLAYSTYLE_SILVER_TP_COST = 2;
export const PLAYSTYLE_GOLD_TP_COST = 3;
export const PLAYSTYLE_PLUS_PLUS_TP_COST = 5;

export interface PlayStyleMeta {
  id: PlayStyleId;
  name: string;
  shortLabel: string;
  description: string;
  silverEffect: string;
  goldEffect: string;
  goldPlusEffect: string;
  accentColor: string;
  roleHint: 'outfield' | 'gk' | 'any';
  eventExclusive?: boolean;
}

export const PLAYSTYLE_CATALOG: Record<PlayStyleId, PlayStyleMeta> = {
  finesse: {
    id: 'finesse',
    name: 'Finesse Shot',
    shortLabel: 'FINESSE',
    description: 'Whipped curving shots around the keeper into the top corner',
    silverEffect: '+48% bend curl & curve targeting',
    goldEffect: '+92% extreme swerve curl & corner whip speed',
    goldPlusEffect: '++140% unstoppable top-bin bend & pinpoint far-post placement',
    accentColor: '#a855f7',
    roleHint: 'outfield',
  },
  blitz_curler: {
    id: 'blitz_curler',
    name: 'Blitz Curler',
    shortLabel: 'BLITZ CURLER',
    description: 'A rare, charged finesse strike with a fierce outside-to-inside bend and sudden topspin drop.',
    silverEffect: 'Unlocks signature curl at 50%+ shot charge within 35m',
    goldEffect: '+12% stronger lateral bend and later downward dip',
    goldPlusEffect: '++18% maximum side-spin and topspin with the tightest curve control',
    accentColor: '#22d3ee',
    roleHint: 'outfield',
  },
  powershot: {
    id: 'powershot',
    name: 'Power Shot',
    shortLabel: 'PWR SHOT',
    description: 'Thunderous rockets that punch through keeper reflexes',
    silverEffect: '+12% shot velocity & keeper pierce',
    goldEffect: '+22% blistering shot speed & fierce knockback',
    goldPlusEffect: '++34% supersonic cannonball velocity & massive GK pierce',
    accentColor: '#f97316',
    roleHint: 'outfield',
  },
  rapid: {
    id: 'rapid',
    name: 'Rapid',
    shortLabel: 'RAPID',
    description: 'Explosive sprint pace with silky knock-on speed dribbling',
    silverEffect: '+7% sprint speed & 28% less stamina drain',
    goldEffect: '+14% blistering sprint & 45% stamina save',
    goldPlusEffect: '++22% supersonic top speed & 62% sprint stamina preservation',
    accentColor: '#06b6d4',
    roleHint: 'outfield',
  },
  tikitaka: {
    id: 'tikitaka',
    name: 'Tiki-Taka',
    shortLabel: 'TIKI-TAKA',
    description: 'Laser-crisp first-time passing & magnetic first touch',
    silverEffect: '+15% pass crispness & soft first touch',
    goldEffect: '+28% surgical one-touch pass & instant control',
    goldPlusEffect: '++42% warp-speed pinpoint passes & dead-stop velcro control',
    accentColor: '#10b981',
    roleHint: 'any',
  },
  technical: {
    id: 'technical',
    name: 'Technical',
    shortLabel: 'TECHNICAL',
    description: 'Razor-sharp close control dribble & amplified skill moves',
    silverEffect: '+8 DRI control stiffness & +15% skill burst',
    goldEffect: '+16 DRI velvet touch & +30% skill burst',
    goldPlusEffect: '++26 DRI glue-to-boots weave & +48% explosive skill breakaway',
    accentColor: '#ec4899',
    roleHint: 'outfield',
  },
  bruiser: {
    id: 'bruiser',
    name: 'Bruiser',
    shortLabel: 'BRUISER',
    description: 'Dominant shoulder-barge strength & ball-winning tackles',
    silverEffect: '+8 tackle/shield power & heavy barge impulse',
    goldEffect: '+16 ironclad challenge win & shielding strength',
    goldPlusEffect: '++26 unstoppable physical dominance & clean dispossession knock',
    accentColor: '#ef4444',
    roleHint: 'outfield',
  },
  trivela: {
    id: 'trivela',
    name: 'Trivela',
    shortLabel: 'TRIVELA',
    description: 'Signature outside-of-boot whip bend on driven shots and switches',
    silverEffect: 'Outer-boot lateral curl on standard & finesse shots',
    goldEffect: 'Pronounced outside-boot swerve & +10% whip pace',
    goldPlusEffect: '++Extreme reverse-banana trivela bend & +18% shot velocity',
    accentColor: '#38bdf8',
    roleHint: 'outfield',
  },
  deadball: {
    id: 'deadball',
    name: 'Dead Ball',
    shortLabel: 'DEAD BALL',
    description: 'Whipped curling lofted passes, switches & driven box deliveries',
    silverEffect: '+16% loft/cross accuracy curve & swift kick release',
    goldEffect: '+28% curving guided crosses & pinpoint lob speed',
    goldPlusEffect: '++40% curling whip lofted passes with automatic box-runner curve',
    accentColor: '#eab308',
    roleHint: 'any',
  },
  intercept: {
    id: 'intercept',
    name: 'Intercept',
    shortLabel: 'INTERCEPT',
    description: 'Magnetized passing-lane reads & extended loose-ball capture reach',
    silverEffect: '+0.45m loose ball & pass-lane capture radius',
    goldEffect: '+0.85m sweeping interception reach & instant ball trap',
    goldPlusEffect: '++1.35m hawk-like lane interception magnet & auto-step steal',
    accentColor: '#14b8a6',
    roleHint: 'any',
  },
  quickstep: {
    id: 'quickstep',
    name: 'Quick Step',
    shortLabel: 'QUICK STEP',
    description: 'Turbo-charged first 3 strides of acceleration & razor cut-ins',
    silverEffect: '+22% sprint burst acceleration & crisp direction snap',
    goldEffect: '+40% lightning first-step takeoff & turn agility',
    goldPlusEffect: '++62% instant zero-to-max takeoff burst & electric agility',
    accentColor: '#84cc16',
    roleHint: 'outfield',
  },
  relentless: {
    id: 'relentless',
    name: 'Relentless',
    shortLabel: 'RELENTLESS',
    description: 'Tireless box-to-box engine with rapid stamina regeneration',
    silverEffect: '-32% stamina drain & +45% stamina recovery rate',
    goldEffect: '-54% stamina drain & +90% fast breath recovery',
    goldPlusEffect: '++Near-infinite lungs (-75% drain & +160% turbo regeneration)',
    accentColor: '#f43f5e',
    roleHint: 'outfield',
  },

  far_reach: {
    id: 'far_reach', name: 'Far Reach', shortLabel: 'FAR REACH',
    description: 'Elastic fingertip dive extension against top-corner & curling shots',
    silverEffect: '+0.18m dive reach & +10% high/curl save boost',
    goldEffect: '+0.34m full-stretch dive & +18% top-bin save boost',
    goldPlusEffect: '++0.52m miraculous fingertip reach & +28% curl stop mastery',
    accentColor: '#38bdf8', roleHint: 'gk',
  },
  footwork: {
    id: 'footwork', name: 'Footwork', shortLabel: 'FOOTWORK',
    description: 'Lightning close-range boot & reflex blocks on driven low shots',
    silverEffect: '+12% close-range & low-driven reflex save chance',
    goldEffect: '+22% rapid boot saves & strong power-shot resistance',
    goldPlusEffect: '++34% brick-wall reflex stops & elite 1v1 foot saves',
    accentColor: '#22d3ee', roleHint: 'gk',
  },
  rush_out: {
    id: 'rush_out', name: 'Rush Out', shortLabel: 'RUSH OUT',
    description: 'Aggressive sweeper-keeper positioning to smother 1v1 breakaways',
    silverEffect: '+0.55m angle-narrowing step-out & faster GK sprint',
    goldEffect: '+1.05m commanding box rush & +12% 1v1 smother boost',
    goldPlusEffect: '++1.6m sweeper-keeper dominance & blazing rush speed',
    accentColor: '#0ea5e9', roleHint: 'gk',
  },
  deflector: {
    id: 'deflector', name: 'Deflector', shortLabel: 'DEFLECTOR',
    description: 'Safe wide parries toward the touchline and clean catch control',
    silverEffect: '30% chance to catch cleanly & safer wide parry angles',
    goldEffect: '52% clean catch rate & danger-free corner deflections',
    goldPlusEffect: '++72% magnetized catches & pinpoint wide touchline parries',
    accentColor: '#6366f1', roleHint: 'gk',
  },
  silk_touch: {
    id: 'silk_touch', name: 'Silk Touch', shortLabel: 'SILK TOUCH',
    description: 'Velvet first touch, close carries and refined control while changing direction',
    silverEffect: '+6% close-control turn response and a softer first cushion',
    goldEffect: '+12% close-control turning and tighter ball proximity',
    goldPlusEffect: '++18% tight-turn response with the cleanest first touch',
    accentColor: '#d8cba8', roleHint: 'outfield',
  },
  field_general: {
    id: 'field_general', name: 'Field General', shortLabel: 'FIELD GENERAL',
    description: 'Composed passing range, vision and control of the match tempo',
    silverEffect: '+3% pass pace and slightly steadier target selection',
    goldEffect: '+6% pass pace and reduced aim variance',
    goldPlusEffect: '++9% pass pace with the tightest target consistency',
    accentColor: '#e4d6ad', roleHint: 'any',
  },
  aerial_threat: {
    id: 'aerial_threat', name: 'Aerial Threat', shortLabel: 'AERIAL THREAT',
    description: 'Dominant timing and contact on headers, volleys and high balls',
    silverEffect: '+0.25m aerial control reach and +4% volley power',
    goldEffect: '+0.45m aerial control reach and +8% volley power',
    goldPlusEffect: '++0.70m aerial control reach and +12% volley power',
    accentColor: '#f0d18b', roleHint: 'outfield',
  },
  joga_bonito: {
    id: 'joga_bonito', name: 'Joga Bonito', shortLabel: 'JOGA BONITO',
    description: 'Expressive flair, elastic skill bursts and confident attacking improvisation',
    silverEffect: '+4% skill-move exit burst',
    goldEffect: '+8% skill-move exit burst',
    goldPlusEffect: '++13% skill-move exit burst and quicker recovery',
    accentColor: '#22d3a6', roleHint: 'outfield', eventExclusive: true,
  },
  island_engine: {
    id: 'island_engine', name: 'Island Engine', shortLabel: 'ISLAND ENGINE',
    description: 'Relentless tropical pace with efficient sustained running and recovery',
    silverEffect: '-12% sprint stamina drain',
    goldEffect: '-22% sprint stamina drain',
    goldPlusEffect: '++32% sprint stamina drain reduction',
    accentColor: '#2dd4bf', roleHint: 'outfield', eventExclusive: true,
  },
  shadow_hunt: {
    id: 'shadow_hunt', name: 'Shadow Hunt', shortLabel: 'SHADOW HUNT',
    description: 'Explosive defensive pursuit that closes space on loose balls and opponents in possession',
    silverEffect: '+6% sprint speed when actively chasing in defence',
    goldEffect: '+10% chase speed and +5% first-step acceleration',
    goldPlusEffect: '++15% chase speed and +8% first-step acceleration',
    accentColor: '#a3e635', roleHint: 'outfield',
  }
};

export const PLAYSTYLE_LIST: PlayStyleMeta[] = Object.values(PLAYSTYLE_CATALOG);

const CANONICAL_CARD_BY_ID = new Map(ALL_PLAYER_CARDS.map((card) => [card.id, card]));

/** Restore the authentic footballer name when loading older or boosted saves. */
export function sanitizePlayerName(raw: string): string {
  let cleaned = (raw ?? '').trim();
  if (!cleaned) return cleaned;
  cleaned = cleaned.replace(/^(?:Prime|Overdrive|Era Boss|Boss|Icon XI|Legend|Event)\s+/i, '');
  cleaned = cleaned.replace(/\s+(?:Overdrive|Prime|Era Boss|Icon XI|Boss|Legend|\(\s*100\+\s*\))$/i, '');
  cleaned = cleaned.replace(/\s+\d{2,3}$/, '');
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  return cleaned || raw.trim();
}

export function getShortPlayerName(fullName: string): string {
  const clean = sanitizePlayerName(fullName);
  const parts = clean.split(' ');
  return parts.length > 1 ? parts[parts.length - 1] : clean;
}

export function sanitizePlayerCard(card: PlayerCard): PlayerCard {
  const canonical = CANONICAL_CARD_BY_ID.get(card.id);
  const cleanName = canonical ? canonical.name : sanitizePlayerName(card.name);
  const cleanShortName = canonical ? canonical.shortName : getShortPlayerName(cleanName);
  const cleanClubName = (card.clubName ?? '')
    .replace(/\s*\(100\+\)\s*/gi, '')
    .replace(/\s+Overdrive\b/gi, '')
    .replace(/\s+10[0-9]$/, '')
    .trim();
  if (cleanName === card.name && cleanShortName === card.shortName && cleanClubName === card.clubName) {
    return card;
  }
  return {
    ...card,
    name: cleanName,
    shortName: cleanShortName,
    clubName: cleanClubName || card.clubName,
  };
}

const PLAYSTYLE_TIER_RANK: Record<PlayStyleTier, number> = {
  silver: 1,
  gold: 2,
  gold_plus: 3,
};

export function mergePlayStyles(
  innate?: PlayerPlayStyle[],
  trained?: PlayerPlayStyle[],
): PlayerPlayStyle[] {
  const byId = new Map<PlayStyleId, PlayStyleTier>();
  for (const ps of innate ?? []) {
    byId.set(ps.id, ps.tier);
  }
  for (const ps of trained ?? []) {
    const existing = byId.get(ps.id);
    if (!existing || PLAYSTYLE_TIER_RANK[ps.tier] > PLAYSTYLE_TIER_RANK[existing]) {
      byId.set(ps.id, ps.tier);
    }
  }
  return Array.from(byId.entries()).map(([id, tier]) => ({ id, tier }));
}

export function getPlayStyleTier(
  playstyles: PlayerPlayStyle[] | undefined,
  id: PlayStyleId,
): PlayStyleTier | null {
  if (!playstyles || playstyles.length === 0) return null;
  const found = playstyles.find((p) => p.id === id);
  return found ? found.tier : null;
}

export function getMatchTrainingPoints(
  homeGoals: number,
  awayGoals: number,
  mode: MatchMode,
): number {
  if (homeGoals < awayGoals) return 0; // Only wins & draws earn Training Points
  if (homeGoals === awayGoals) {
    return mode === 'ultimate_team' || mode === 'tournament' ? 5 : 4;
  }
  const marginBonus = Math.min(3, Math.max(0, homeGoals - awayGoals - 1));
  const baseWin = mode === 'ultimate_team' || mode === 'tournament' ? 10 : 8;
  return baseWin + marginBonus;
}

const PAIRED_STAT: Record<keyof PlayerStats, keyof PlayerStats> = {
  pac: 'dri',
  sho: 'pac',
  pas: 'dri',
  dri: 'pas',
  def: 'phy',
  phy: 'def',
};

const BALANCED_CYCLE: Array<keyof PlayerStats> = ['pac', 'sho', 'pas', 'dri', 'def', 'phy'];

export function getEffectiveCard(owned: OwnedPlayer): PlayerCard {
  const lvl = Math.min(MAX_PLAYER_LEVEL, Math.max(0, owned.level ?? 0));
  const ovrBoost = Math.floor(lvl / 5); // Every 5 levels increases OVR by +1 (max +8 at Lv 40, uncapped past 100!)
  const up = owned.statUpgrades ?? { pac: 0, sho: 0, pas: 0, dri: 0, def: 0, phy: 0 };

  return {
    ...owned.card,
    ovr: Math.min(MAX_OVR_RATING, owned.card.ovr + ovrBoost),
    level: lvl,
    stats: {
      pac: Math.min(MAX_STAT_RATING, owned.card.stats.pac + (up.pac ?? 0)),
      sho: Math.min(MAX_STAT_RATING, owned.card.stats.sho + (up.sho ?? 0)),
      pas: Math.min(MAX_STAT_RATING, owned.card.stats.pas + (up.pas ?? 0)),
      dri: Math.min(MAX_STAT_RATING, owned.card.stats.dri + (up.dri ?? 0)),
      def: Math.min(MAX_STAT_RATING, owned.card.stats.def + (up.def ?? 0)),
      phy: Math.min(MAX_STAT_RATING, owned.card.stats.phy + (up.phy ?? 0)),
    },
    playstyles: mergePlayStyles(owned.card.playstyles, owned.playstyles),
  };
}

export function trainOwnedPlayerLevel(
  owned: OwnedPlayer,
  focusStat: keyof PlayerStats | 'balanced',
  availableTp: number,
): { updated: OwnedPlayer; remainingTp: number } | null {
  const currentLevel = owned.level ?? 0;
  if (currentLevel >= MAX_PLAYER_LEVEL || availableTp < 1) return null;

  const up: PlayerStats = {
    pac: owned.statUpgrades?.pac ?? 0,
    sho: owned.statUpgrades?.sho ?? 0,
    pas: owned.statUpgrades?.pas ?? 0,
    dri: owned.statUpgrades?.dri ?? 0,
    def: owned.statUpgrades?.def ?? 0,
    phy: owned.statUpgrades?.phy ?? 0,
  };

  if (focusStat === 'balanced') {
    const start = currentLevel % BALANCED_CYCLE.length;
    for (let i = 0; i < 3; i++) {
      const key = BALANCED_CYCLE[(start + i * 2) % BALANCED_CYCLE.length];
      if (owned.card.stats[key] + up[key] < MAX_STAT_RATING) up[key] += 1;
    }
  } else {
    const pair = PAIRED_STAT[focusStat];
    up[focusStat] = Math.min(MAX_STAT_RATING - owned.card.stats[focusStat], up[focusStat] + 2);
    up[pair] = Math.min(MAX_STAT_RATING - owned.card.stats[pair], up[pair] + 1);
  }

  return {
    updated: {
      ...owned,
      level: currentLevel + 1,
      statUpgrades: up,
    },
    remainingTp: availableTp - 1,
  };
}

export function trainOwnedPlayerPlayStyle(
  owned: OwnedPlayer,
  playStyleId: PlayStyleId,
  availableTp: number,
): { updated: OwnedPlayer; remainingTp: number; grantedTier: PlayStyleTier } | null {
  const currentLevel = owned.level ?? 0;
  if (currentLevel < PLAYSTYLE_UNLOCK_LEVEL) return null;
  const styleMeta = PLAYSTYLE_CATALOG[playStyleId];
  const alreadyOwnsExclusiveStyle = owned.card.eventId === 'tropical_splash' &&
    [...(owned.card.playstyles ?? []), ...(owned.playstyles ?? [])].some((style) => style.id === playStyleId);
  if (styleMeta.eventExclusive && !alreadyOwnsExclusiveStyle) return null;
  const styleRole = styleMeta.roleHint;
  const isGoalkeeper = owned.card.position === 'GK' || owned.card.posGroup === 'GK';
  if ((styleRole === 'outfield' && isGoalkeeper) || (styleRole === 'gk' && !isGoalkeeper)) return null;

  const merged = mergePlayStyles(owned.card.playstyles, owned.playstyles);
  const currentTier = getPlayStyleTier(merged, playStyleId);

  if (currentTier === 'gold_plus') return null;

  const targetTier: PlayStyleTier =
    currentTier === 'gold' ? 'gold_plus' : currentTier === 'silver' ? 'gold' : 'silver';
  const cost =
    targetTier === 'silver'
      ? PLAYSTYLE_SILVER_TP_COST
      : targetTier === 'gold'
        ? PLAYSTYLE_GOLD_TP_COST
        : PLAYSTYLE_PLUS_PLUS_TP_COST;
  if (availableTp < cost) return null;

  const nextTrained = [...(owned.playstyles ?? [])].filter((p) => p.id !== playStyleId);
  nextTrained.push({ id: playStyleId, tier: targetTier });

  return {
    updated: {
      ...owned,
      playstyles: nextTrained,
    },
    remainingTp: availableTp - cost,
    grantedTier: targetTier,
  };
}

/** Boost any bot club over 100 OVR & 100+ stats (for Overdrive World-Class AI challenges) */
export function applyBotOverdriveClub(club: RetroClub, targetFloorOvr = 104): RetroClub {
  const boostDelta = Math.max(12, targetFloorOvr - club.ovr);
  const boostedPlayers: PlayerCard[] = club.players.map((p, idx) => {
    const newOvr = Math.min(MAX_OVR_RATING, Math.max(101, p.ovr + boostDelta));
    const statBoost = boostDelta + 2;
    const rolePlayStyles: PlayerPlayStyle[] =
      idx === 0
        ? [
            { id: 'far_reach', tier: 'gold_plus' },
            { id: 'footwork', tier: 'gold_plus' },
            { id: 'rush_out', tier: 'gold' },
            { id: 'deflector', tier: 'gold' },
          ]
        : idx <= 4
          ? [{ id: 'bruiser', tier: 'gold_plus' }, { id: 'intercept', tier: 'gold_plus' }]
          : idx <= 7
            ? [{ id: 'tikitaka', tier: 'gold_plus' }, { id: 'relentless', tier: 'gold_plus' }]
            : [{ id: 'finesse', tier: 'gold_plus' }, { id: 'quickstep', tier: 'gold_plus' }, { id: 'trivela', tier: 'gold' }];

    return {
      ...p,
      ovr: newOvr,
      stats: {
        pac: Math.min(MAX_STAT_RATING, p.stats.pac + statBoost),
        sho: Math.min(MAX_STAT_RATING, p.stats.sho + statBoost),
        pas: Math.min(MAX_STAT_RATING, p.stats.pas + statBoost),
        dri: Math.min(MAX_STAT_RATING, p.stats.dri + statBoost),
        def: Math.min(MAX_STAT_RATING, p.stats.def + statBoost),
        phy: Math.min(MAX_STAT_RATING, p.stats.phy + statBoost),
      },
      playstyles: mergePlayStyles(p.playstyles, rolePlayStyles),
    };
  });
  const ovr = calculateTeamRating(boostedPlayers);
  return {
    ...club,
    name: `${club.name} (100+)`,
    ovr,
    att: calculateTeamRating(boostedPlayers.filter((p) => p.posGroup === 'FWD')),
    mid: calculateTeamRating(boostedPlayers.filter((p) => p.posGroup === 'MID')),
    def: calculateTeamRating(boostedPlayers.filter((p) => p.posGroup === 'DEF')),
    players: boostedPlayers,
  };
}

// ================= BALL & FOOTBALL PHYSICS =================

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinY: number; // Magnus lateral curve spin
  topSpin?: number; // extra forward spin for a controlled-shot dip
  rollingDeceleration?: number;
  landingRetention?: number;
  lastTouchTeam: 'home' | 'away' | null;
  lastTouchPlayerName: string;
}

export interface BallStepResult {
  goalScored: 'home' | 'away' | null;
  outOfBounds: 'touchline' | 'corner_home' | 'corner_away' | null;
  hitPost: boolean;
}

export function getMatchLoopPolicy(mode: string): { simulation: boolean; render: boolean } {
  const simulation = mode === 'playing' || mode === 'walkout';
  return { simulation, render: simulation || mode === 'paused' };
}

export function stepBallPhysics(ball: BallState, dt: number, weather: MatchWeather = 'sunny'): BallStepResult {
  // Substep fast-moving balls so the posts and crossbar cannot be skipped between frames.
  const frameDt = Math.max(0, dt);
  const steps = Math.max(1, Math.ceil(frameDt / 0.008));
  const stepDt = frameDt / steps;
  const gravity = 9.81;
  const weatherProfile = getWeatherProfile(weather);
  let hitPost = false;

  for (let step = 0; step < steps; step += 1) {
    const speedXZ = Math.hypot(ball.vx, ball.vz);
    // An upward rebound is airborne even before it has climbed 2.5cm.
    // Checking vertical velocity prevents the next substep from flattening a low bounce.
    const airborne = ball.y > BALL_RADIUS + 0.002 || ball.vy > 0.01;

    // Magnus side-spin bends the ball sideways. Blitz Curler carries a stronger,
    // longer-lived spin than an ordinary finesse strike.
    if (Math.abs(ball.spinY) > 0.01 && speedXZ > 1.5) {
      const curveAccel = Math.max(-8.5, Math.min(8.5, ball.spinY * 0.085)) *
        (airborne ? 1 : 0.34);
      const nx = -ball.vz / speedXZ;
      const nz = ball.vx / speedXZ;
      ball.vx += nx * curveAccel * stepDt;
      ball.vz += nz * curveAccel * stepDt;
      ball.spinY *= Math.exp(-(airborne ? 0.55 : 1.2) * stepDt);
    } else {
      ball.spinY *= Math.exp(-1.9 * stepDt);
    }

    // Forward topspin makes a controlled curler dip sharply after its flight apex.
    const topSpin = Math.max(0, ball.topSpin ?? 0);
    if (airborne && topSpin > 0.1 && speedXZ > 12) {
      ball.vy -= Math.min(4.8, topSpin * 0.045) * stepDt;
      ball.topSpin = topSpin * Math.exp(-0.42 * stepDt);
    } else {
      ball.topSpin = topSpin * Math.exp(-1.6 * stepDt);
    }

    // Ordinary fast shots retain a small extra dip, separate from signature topspin.
    if (airborne && speedXZ > 22) {
      const dipAccel = Math.min(1.15, (speedXZ - 22) * 0.045);
      ball.vy -= dipAccel * stepDt;
    }

    if (airborne) {
      ball.vy -= gravity * stepDt;
      const airDrag = Math.exp(-BALL_AIR_DRAG * weatherProfile.airDragMult * stepDt);
      ball.vx *= airDrag;
      ball.vz *= airDrag;
    }

    ball.x += ball.vx * stepDt;
    ball.y += ball.vy * stepDt;
    ball.z += ball.vz * stepDt;

    // Short grass: bounce first, then apply rolling resistance only once the ball settles.
    if (ball.y <= BALL_RADIUS) {
      ball.y = BALL_RADIUS;
      const bounced = ball.vy < -1.25;
      if (bounced) {
        const impactSpeed = Math.abs(ball.vy);
        ball.vy = impactSpeed * 0.30;
        const landingRetention = Math.max(0.20, Math.min(0.72, ball.landingRetention ?? 0.48));
        ball.vx *= landingRetention;
        ball.vz *= landingRetention;
        ball.spinY *= 0.78;
      } else {
        ball.vy = 0;
      }

      // Do not drag the ball horizontally on the very substep that launches a rebound.
      if (!bounced) {
        const groundSpeed = Math.hypot(ball.vx, ball.vz);
        const rollingDeceleration = Math.max(0.8, Math.min(6.0, ball.rollingDeceleration ?? BALL_GROUND_DECELERATION)) *
          weatherProfile.turfDragMult;
        const nextSpeed = Math.max(0, groundSpeed - rollingDeceleration * stepDt);
        const frictionScale = groundSpeed > 0.0001 ? nextSpeed / groundSpeed : 0;
        ball.vx *= frictionScale;
        ball.vz *= frictionScale;
        ball.spinY *= Math.exp(-1.7 * stepDt);
        if (nextSpeed < 0.035 && ball.vy === 0) {
          ball.vx = 0;
          ball.vz = 0;
        }
      }
    }

    // Posts are treated as rounded cylinders; the crossbar as a rounded horizontal cylinder.
    for (const goalSign of [-1, 1]) {
      const goalX = goalSign * HALF_LENGTH;
      for (const postZ of [-(HALF_GOAL_WIDTH + GOAL_FRAME_RADIUS), HALF_GOAL_WIDTH + GOAL_FRAME_RADIUS]) {
        const dx = ball.x - goalX;
        const dz = ball.z - postZ;
        const dist = Math.hypot(dx, dz);
        const minDist = BALL_RADIUS + GOAL_FRAME_RADIUS;
        if (dist < minDist && ball.y < GOAL_HEIGHT + GOAL_FRAME_RADIUS + BALL_RADIUS && dist > 0.0001) {
          const nx = dx / dist;
          const nz = dz / dist;
          ball.x = goalX + nx * minDist;
          ball.z = postZ + nz * minDist;
          const dot = ball.vx * nx + ball.vz * nz;
          if (dot < 0) {
            ball.vx -= 1.55 * dot * nx;
            ball.vz -= 1.55 * dot * nz;
            hitPost = true;
          }
        }
      }

      if (Math.abs(ball.z) <= HALF_GOAL_WIDTH + GOAL_FRAME_RADIUS) {
        const dx = ball.x - goalX;
        const dy = ball.y - (GOAL_HEIGHT + GOAL_FRAME_RADIUS);
        const dist = Math.hypot(dx, dy);
        const minDist = BALL_RADIUS + GOAL_FRAME_RADIUS;
        if (dist < minDist && dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          ball.x = goalX + nx * minDist;
          ball.y = GOAL_HEIGHT + GOAL_FRAME_RADIUS + ny * minDist;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 1.55 * dot * nx;
            ball.vy -= 1.55 * dot * ny;
            hitPost = true;
          }
        }
      }
    }

    // The whole ball must clear the frame before a goal counts.
    const clearHalfWidth = HALF_GOAL_WIDTH - BALL_RADIUS;
    const clearHeight = GOAL_HEIGHT - BALL_RADIUS;
    if (Math.abs(ball.z) < clearHalfWidth && ball.y < clearHeight) {
      if (ball.x > HALF_LENGTH + BALL_RADIUS) {
        ball.vx *= 0.22;
        ball.vz *= 0.3;
        if (ball.x > HALF_LENGTH + GOAL_DEPTH - BALL_RADIUS) {
          ball.x = HALF_LENGTH + GOAL_DEPTH - BALL_RADIUS;
          ball.vx = -Math.abs(ball.vx) * 0.15;
        }
        ball.z = Math.max(-clearHalfWidth, Math.min(clearHalfWidth, ball.z));
        return { goalScored: 'home', outOfBounds: null, hitPost };
      }
      if (ball.x < -HALF_LENGTH - BALL_RADIUS) {
        ball.vx *= 0.22;
        ball.vz *= 0.3;
        if (ball.x < -HALF_LENGTH - GOAL_DEPTH + BALL_RADIUS) {
          ball.x = -HALF_LENGTH - GOAL_DEPTH + BALL_RADIUS;
          ball.vx = Math.abs(ball.vx) * 0.15;
        }
        ball.z = Math.max(-clearHalfWidth, Math.min(clearHalfWidth, ball.z));
        return { goalScored: 'away', outOfBounds: null, hitPost };
      }
    }

    if (Math.abs(ball.z) > HALF_WIDTH + 0.6) {
      return { goalScored: null, outOfBounds: 'touchline', hitPost };
    }
    if (ball.x > HALF_LENGTH + 0.6) {
      return { goalScored: null, outOfBounds: 'corner_home', hitPost };
    }
    if (ball.x < -HALF_LENGTH - 0.6) {
      return { goalScored: null, outOfBounds: 'corner_away', hitPost };
    }
  }

  return { goalScored: null, outOfBounds: null, hitPost };
}
export interface CelebrationStepResult {
  nextTimer: number;
  shouldResetToKickoff: boolean;
  shouldRunMatchBallPhysics: boolean;
}

export function stepGoalCelebrationTimer(
  timerSec: number,
  elapsedSec: number,
  dt: number,
  maxFallbackSec = 2.8,
): CelebrationStepResult {
  const nextTimer = timerSec - dt;
  const expired = nextTimer <= 0 || elapsedSec + dt >= maxFallbackSec;
  return {
    nextTimer: expired ? 0 : nextTimer,
    shouldResetToKickoff: expired,
    shouldRunMatchBallPhysics: false,
  };
}

// ================= PASSING, SHOOTING, SWITCHING & TACTICAL AI =================

export interface PassCandidate {
  index: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export type PassTrajectoryType = 'pass' | 'through' | 'lob' | 'keeper';

/**
 * Creates a distance-aware launch. Ground deliveries are sized for a controlled
 * roll-out at the intended zone; aerial deliveries are solved against gravity
 * and air drag so goal kicks do not carry full speed after landing.
 */
export function computePassVelocity(
  dx: number,
  dz: number,
  power01: number,
  passingStat: number,
  type: PassTrajectoryType = 'pass',
  curveSpin = 0,
  speedMultiplier = 1,
): {
  vx: number;
  vy: number;
  vz: number;
  spinY: number;
  flightTime: number;
  rollingDeceleration: number;
  landingRetention: number;
} {
  const distance = Math.max(0.1, Math.hypot(dx, dz));
  const power = Math.max(0.12, Math.min(1, power01));
  const statFactor = 0.93 + Math.max(35, Math.min(120, passingStat)) / 100 * 0.10;
  const styleFactor = Math.max(0.94, Math.min(1.08, speedMultiplier));
  const dirX = dx / distance;
  const dirZ = dz / distance;
  const normalX = -dirZ;
  const normalZ = dirX;
  const spinY = Math.max(-16, Math.min(16, curveSpin));

  let speed = 0;
  let vy = 0;
  let flightTime = 0;
  let rollingDeceleration = BALL_GROUND_DECELERATION;
  let landingRetention = 0.48;

  if (type === 'lob' || type === 'keeper') {
    // Stronger passing turns the aerial delivery into a slightly flatter, more driven arc.
    const qualityFactor = (0.93 + power * 0.07) * statFactor * styleFactor;
    const nominalFlightTime = Math.min(2.25, Math.max(0.95, 0.68 + distance / 38));
    flightTime = Math.min(2.25, Math.max(0.88, nominalFlightTime / Math.sqrt(qualityFactor)));
    vy = 9.81 * flightTime * 0.5;
    rollingDeceleration = type === 'keeper' ? 3.0 : 2.5;
    landingRetention = type === 'keeper' ? 0.56 : 0.68;

    // A lob has two low, diminishing turf contacts before it settles into a roll.
    // Solve launch speed for the complete flight + bounce + roll distance, rather
    // than landing at the receiver and then losing all remaining travel on impact.
    const bounceRestitution = 0.30;
    const firstBounceFlight = flightTime * bounceRestitution;
    const secondBounceFlight = firstBounceFlight * bounceRestitution;
    const effectiveAirTime = (1 - Math.exp(-BALL_AIR_DRAG * flightTime)) / BALL_AIR_DRAG;
    const firstBounceAirTime = (1 - Math.exp(-BALL_AIR_DRAG * firstBounceFlight)) / BALL_AIR_DRAG;
    const secondBounceAirTime = (1 - Math.exp(-BALL_AIR_DRAG * secondBounceFlight)) / BALL_AIR_DRAG;
    const firstBounceSpeedFactor = landingRetention * Math.exp(-BALL_AIR_DRAG * flightTime);
    const secondBounceSpeedFactor =
      firstBounceSpeedFactor * landingRetention * Math.exp(-BALL_AIR_DRAG * firstBounceFlight);
    const finalRollSpeedFactor = secondBounceSpeedFactor * Math.exp(-BALL_AIR_DRAG * secondBounceFlight);
    const airTravelPerLaunchSpeed =
      effectiveAirTime +
      firstBounceSpeedFactor * firstBounceAirTime +
      secondBounceSpeedFactor * secondBounceAirTime;
    const rollDistancePerLaunchSpeedSquared =
      (finalRollSpeedFactor * finalRollSpeedFactor) / (2 * rollingDeceleration);
    const discriminant = airTravelPerLaunchSpeed * airTravelPerLaunchSpeed +
      4 * rollDistancePerLaunchSpeedSquared * distance;
    speed = 2 * distance /
      (airTravelPerLaunchSpeed + Math.sqrt(discriminant));
    speed = Math.max(4, Math.min(type === 'keeper' ? 26 : 35, speed));
  } else {
    rollingDeceleration = type === 'through' ? 3.0 : 2.9;
    const arrivalSpeed = (type === 'through' ? 3.1 : 2.2) *
      (0.90 + power * 0.10) * statFactor * styleFactor;
    speed = Math.sqrt(arrivalSpeed * arrivalSpeed + 2 * rollingDeceleration * distance);
    speed = Math.max(6.4, Math.min(type === 'through' ? 19.5 : 18.0, speed));
    flightTime = Math.max(0.1, (speed - arrivalSpeed) / rollingDeceleration);
    vy = 0; // Ground through balls stay driven; only lob/keeper types use a real aerial arc.
    landingRetention = 0.48;
  }

  // Compensate for the small Magnus displacement in the initial direction, not by steering later.
  const curveAcceleration = Math.max(-1.28, Math.min(1.28, spinY * 0.08)) *
    (type === 'lob' || type === 'keeper' ? 1 : 0.55);
  const curveDecay = type === 'lob' || type === 'keeper' ? 0.36 : 0.72;
  const t = Math.min(flightTime, 2.9);
  const compensation = curveDecay > 0
    ? curveAcceleration / (curveDecay * curveDecay) *
      (curveDecay * t - (1 - Math.exp(-curveDecay * t)))
    : 0;
  const launchX = dx - normalX * compensation;
  const launchZ = dz - normalZ * compensation;
  const launchLength = Math.hypot(launchX, launchZ) || 1;

  return {
    vx: (launchX / launchLength) * speed,
    vy,
    vz: (launchZ / launchLength) * speed,
    spinY,
    flightTime,
    rollingDeceleration,
    landingRetention,
  };
}

export interface PassReceiverMotion {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

/**
 * Resolves a pass destination without snapping a cursor-directed through ball
 * back onto a receiver standing behind the point the player actually aimed at.
 */
export function computePassAimPoint(
  passerX: number,
  passerZ: number,
  directTargetX: number,
  directTargetZ: number,
  receiver: PassReceiverMotion | null,
  passType: PassTrajectoryType,
  attackSign: number,
  cursorAimed: boolean,
): { x: number; z: number; usedReceiver: boolean } {
  if (!receiver) return { x: directTargetX, z: directTargetZ, usedReceiver: false };

  const cursorDistance = Math.hypot(receiver.x - directTargetX, receiver.z - directTargetZ);
  const receiverAssistRadius = passType === 'through' ? 8.5 : 7.5;
  const receiverIntent = !cursorAimed || cursorDistance <= receiverAssistRadius;
  if (!receiverIntent) {
    return { x: directTargetX, z: directTargetZ, usedReceiver: false };
  }

  const runDistance = Math.hypot(receiver.x - passerX, receiver.z - passerZ);
  const nominalSpeed = passType === 'lob' ? 18 : passType === 'through' ? 21 : passType === 'keeper' ? 23 : 16;
  const leadTime = Math.max(0, Math.min(
    passType === 'through' ? 1.15 : 0.72,
    runDistance / nominalSpeed * 0.72,
  ));
  let x = receiver.x + receiver.vx * leadTime;
  let z = receiver.z + receiver.vz * leadTime;
  if (cursorAimed) {
    const cursorWeight = passType === 'through' ? 0.78 : passType === 'lob' ? 0.34 : 0.24;
    x += (directTargetX - receiver.x) * cursorWeight;
    z += (directTargetZ - receiver.z) * cursorWeight;
  }
  if (passType === 'through') {
    x += (attackSign >= 0 ? 1 : -1) * Math.min(2.2, leadTime * 1.8);
  }
  return { x, z, usedReceiver: true };
}

/**
 * Selects the natural inside-foot strike for a player relative to their direction of attack:
 * the left foot on the attacker's right flank, and the right foot on the left flank.
 */
export function chooseStrikeFoot(
  attackSign: number,
  shooterZ: number,
  preferredFoot: PreferredFoot = 'both',
): 'left' | 'right' {
  if (preferredFoot === 'left' || preferredFoot === 'right') return preferredFoot;
  return shooterZ * (attackSign >= 0 ? 1 : -1) >= 0 ? 'left' : 'right';
}

/**
 * Builds a target-seeking pass velocity. Lofted passes use a ballistic vertical component;
 * finesse passes add a small, pre-compensated Magnus curve rather than a homing correction.
 */
export function computePassTarget(
  passerX: number,
  passerZ: number,
  aimDirX: number,
  aimDirZ: number,
  teammates: PassCandidate[],
  passerIndex: number,
  aimPoint?: { x: number; z: number },
): { targetIndex: number; targetX: number; targetZ: number } | null {
  const aimLen = Math.hypot(aimDirX, aimDirZ);
  const ax = aimLen > 0.01 ? aimDirX / aimLen : 1;
  const az = aimLen > 0.01 ? aimDirZ / aimLen : 0;
  const eligible: Array<{
    mate: PassCandidate;
    alignment: number;
    distance: number;
    cursorDistance: number;
  }> = [];

  for (const mate of teammates) {
    if (mate.index === passerIndex) continue;
    const dx = mate.x - passerX;
    const dz = mate.z - passerZ;
    const distance = Math.hypot(dx, dz);
    if (distance < 1.5 || distance > 72) continue;

    const alignment = (dx / distance) * ax + (dz / distance) * az;
    const cursorDistance = aimPoint
      ? Math.hypot(mate.x - aimPoint.x, mate.z - aimPoint.z)
      : Infinity;
    // If the cursor is actually on a teammate, honour that choice even for a
    // backward pass. Direction limits apply only to assisted/open-space passes.
    const directlyTargeted = Boolean(aimPoint && cursorDistance <= 7.5);
    if (alignment < (directlyTargeted ? -1.01 : aimPoint ? -0.55 : -0.15)) continue;
    eligible.push({ mate, alignment, distance, cursorDistance });
  }

  if (!eligible.length) return null;

  // A teammate close to the cursor is the intended receiver. Resolve this first
  // so a slightly better lane angle cannot steal the pass from the selected player.
  if (aimPoint) {
    const cursorTargets = eligible
      .filter((candidate) => candidate.cursorDistance <= 7.5)
      .sort((a, b) => {
        const scoreA = a.cursorDistance + (1 - a.alignment) * 1.6 + a.distance * 0.015;
        const scoreB = b.cursorDistance + (1 - b.alignment) * 1.6 + b.distance * 0.015;
        return scoreA - scoreB;
      });
    if (cursorTargets.length) {
      const selected = cursorTargets[0].mate;
      return { targetIndex: selected.index, targetX: selected.x, targetZ: selected.z };
    }
  }

  let bestScore = -Infinity;
  let best: PassCandidate | null = null;
  for (const candidate of eligible) {
    // Outside the direct cursor lock radius, directional assist chooses a lane.
    const distPenalty = candidate.distance * 0.008;
    const cursorBias = aimPoint
      ? Math.max(-1.6, 1.8 - candidate.cursorDistance * 0.13)
      : 0;
    const score =
      candidate.alignment * (aimPoint ? 2.0 : 2.4) -
      distPenalty +
      cursorBias;
    if (score > bestScore) {
      bestScore = score;
      best = candidate.mate;
    }
  }

  if (!best) return null;
  return { targetIndex: best.index, targetX: best.x, targetZ: best.z };
}

export interface SwitchCandidate {
  index: number;
  x: number;
  z: number;
}

export function computeBestSwitchTarget(
  currentIdx: number,
  currentX: number,
  currentZ: number,
  ballX: number,
  ballZ: number,
  ballVx: number,
  ballVz: number,
  ownGoalX: number,
  inputDirX: number,
  inputDirZ: number,
  candidates: SwitchCandidate[],
): number {
  const predX = ballX + ballVx * 0.36;
  const predZ = ballZ + ballVz * 0.36;
  const inputLen = Math.hypot(inputDirX, inputDirZ);
  const hasDirInput = inputLen > 0.25;
  const dirX = hasDirInput ? inputDirX / inputLen : 0;
  const dirZ = hasDirInput ? inputDirZ / inputLen : 0;
  const fieldCandidates = candidates.filter((candidate) =>
    candidate.index !== currentIdx &&
    candidate.index !== 0 &&
    Number.isFinite(candidate.x) &&
    Number.isFinite(candidate.z)
  );
  if (!fieldCandidates.length) return currentIdx;

  const nearestBallDistance = Math.min(...fieldCandidates.map((candidate) =>
    Math.hypot(candidate.x - predX, candidate.z - predZ)
  ));

  let bestIdx = currentIdx;
  let bestCost = Infinity;

  for (const candidate of fieldCandidates) {
    const distToBallPred = Math.hypot(candidate.x - predX, candidate.z - predZ);
    let cost = distToBallPred * (hasDirInput ? 0.5 : 1.0);

    // Defensive goal-side priority: favor players positioned between the ball and own goal.
    const candidateGoalDist = Math.abs(candidate.x - ownGoalX);
    const ballGoalDist = Math.abs(predX - ownGoalX);
    const goalSideWeight = hasDirInput ? 1.5 : 4.5;
    const behindBallPenalty = hasDirInput ? 0.8 : 2.5;
    if (candidateGoalDist <= ballGoalDist + 1.5) cost -= goalSideWeight;
    else cost += behindBallPenalty;

    if (hasDirInput) {
      const toCandidateX = candidate.x - currentX;
      const toCandidateZ = candidate.z - currentZ;
      const toCandidateLength = Math.hypot(toCandidateX, toCandidateZ);
      if (toCandidateLength > 0.5) {
        const alignment = (toCandidateX / toCandidateLength) * dirX +
          (toCandidateZ / toCandidateLength) * dirZ;
        // Directional switching is useful only among players who are still credible
        // options for the ball. A remote teammate must not beat a nearby defender
        // merely because they happen to sit farther along the input direction.
        const withinSelectionBand = distToBallPred <= nearestBallDistance + 10;
        if (withinSelectionBand && alignment > 0.3) {
          cost -= alignment * 26.0;
        } else if (withinSelectionBand && alignment < -0.1) {
          cost += 16.0;
        }
      }
    }

    if (cost < bestCost) {
      bestCost = cost;
      bestIdx = candidate.index;
    }
  }

  return bestIdx;
}

export interface AiTacticalContext {
  playerX: number;
  playerZ: number;
  attackSign: 1 | -1;
  hasBall: boolean;
  teamHasBall: boolean;
  isChaser: boolean;
  baseX: number;
  baseZ: number;
  ballX: number;
  ballZ: number;
  ballVx: number;
  ballVz: number;
  nearestOpponentDist: number;
  nearestOpponentDx: number;
  nearestOpponentDz: number;
  nearestTeammateDist?: number;
  nearestTeammateDx?: number;
  nearestTeammateDz?: number;
  opposingGkZ: number;
  hasForwardPassOption: boolean;
  difficulty: 'semi-pro' | 'professional' | 'world-class';
}

export interface AiTacticalDecision {
  moveTargetX: number;
  moveTargetZ: number;
  sprint: boolean;
  action: 'dribble' | 'shoot' | 'pass' | 'clear' | 'tackle' | 'position';
  aimCornerZ: number;
}

export function computeAiTacticalAction(
  ctx: AiTacticalContext,
  rng: () => number = Math.random,
): AiTacticalDecision {
  const goalX = ctx.attackSign * HALF_LENGTH;
  const ownGoalX = -ctx.attackSign * HALF_LENGTH;
  const distToGoal = Math.hypot(goalX - ctx.playerX, ctx.playerZ);
  const distToOwnGoal = Math.hypot(ownGoalX - ctx.playerX, ctx.playerZ);
  const aimCornerZ = ctx.opposingGkZ >= 0 ? -HALF_GOAL_WIDTH * 0.68 : HALF_GOAL_WIDTH * 0.68;

  // 1. AI has possession of the ball
  if (ctx.hasBall) {
    // Urgent clearance if heavily pressured inside own defensive penalty box
    if (distToOwnGoal < 19 && ctx.nearestOpponentDist < 4.0) {
      return {
        moveTargetX: goalX,
        moveTargetZ: ctx.playerZ * 0.6,
        sprint: true,
        action: 'clear',
        aimCornerZ,
      };
    }

    // Shooting opportunity inside realistic range & angle
    if (distToGoal < 25 && Math.abs(ctx.playerZ) < 20) {
      const diffBoost = ctx.difficulty === 'world-class' ? 0.14 : ctx.difficulty === 'professional' ? 0.08 : 0.03;
      const closeBoost = distToGoal < 15 ? 0.28 : 0.06;
      if (rng() < diffBoost + closeBoost) {
        return {
          moveTargetX: goalX,
          moveTargetZ: aimCornerZ,
          sprint: true,
          action: 'shoot',
          aimCornerZ,
        };
      }
    }

    // Tactical forward pass when pressed or when an open runner is ahead
    const pressThreshold = ctx.difficulty === 'world-class' ? 4.8 : 3.8;
    const passChance = ctx.difficulty === 'world-class' ? 0.14 : ctx.difficulty === 'professional' ? 0.09 : 0.05;
    if (
      ctx.hasForwardPassOption &&
      ((ctx.nearestOpponentDist < pressThreshold && distToGoal > 13) || (distToGoal > 24 && rng() < passChance))
    ) {
      return {
        moveTargetX: goalX,
        moveTargetZ: ctx.playerZ,
        sprint: false,
        action: 'pass',
        aimCornerZ,
      };
    }

    // Drive forward toward opponent goal, steering laterally around closing defender
    let targetX = goalX - ctx.attackSign * 5.5;
    let targetZ = ctx.playerZ * 0.72; // gradually tuck toward central shooting lane
    if (ctx.nearestOpponentDist < 6.2 && ctx.nearestOpponentDx * ctx.attackSign > -0.5) {
      const evadeSign = ctx.nearestOpponentDz >= 0 ? -1 : 1;
      targetZ = Math.max(-HALF_WIDTH + 4, Math.min(HALF_WIDTH - 4, ctx.playerZ + evadeSign * 5.5));
      targetX = ctx.playerX + ctx.attackSign * 8;
    }

    return {
      moveTargetX: targetX,
      moveTargetZ: targetZ,
      sprint: distToGoal > 16 || ctx.nearestOpponentDist < 6.5,
      action: 'dribble',
      aimCornerZ,
    };
  }

  // 2. Primary chaser without the ball (press / intercept / tackle)
  if (ctx.isChaser) {
    const predBallX = ctx.ballX + ctx.ballVx * 0.24;
    const predBallZ = ctx.ballZ + ctx.ballVz * 0.24;
    const distToBall = Math.hypot(ctx.ballX - ctx.playerX, ctx.ballZ - ctx.playerZ);

    // If opponent has the ball and chaser is in tackle reach, attempt active tackle
    if (!ctx.teamHasBall && distToBall < 1.95) {
      const tackleRate = ctx.difficulty === 'world-class' ? 0.34 : ctx.difficulty === 'professional' ? 0.22 : 0.12;
      if (rng() < tackleRate) {
        return {
          moveTargetX: ctx.ballX,
          moveTargetZ: ctx.ballZ,
          sprint: true,
          action: 'tackle',
          aimCornerZ,
        };
      }
    }

    // Approach slightly goal-side of predicted ball spot
    const goalSideOffset = -ctx.attackSign * 0.65;
    return {
      moveTargetX: Math.max(-HALF_LENGTH + 1, Math.min(HALF_LENGTH - 1, predBallX + goalSideOffset)),
      moveTargetZ: Math.max(-HALF_WIDTH + 1, Math.min(HALF_WIDTH - 1, predBallZ)),
      sprint: !ctx.teamHasBall || distToBall > 8,
      action: 'position',
      aimCornerZ,
    };
  }

  // 3. Supporting teammates off the ball (role-aware attack runs & compact defensive block)
  const roleDepth = ctx.baseX * ctx.attackSign; // -35 (CB) .. +24 (ST)
  const ballDepth = ctx.ballX * ctx.attackSign; // -52 (own goal) .. +52 (opp goal)

  // Anti-bunching spacing offset from closest teammate so attackers/defenders maintain passing lanes
  let sepX = 0;
  let sepZ = 0;
  if (
    ctx.nearestTeammateDist !== undefined &&
    ctx.nearestTeammateDist < 6.5 &&
    ctx.nearestTeammateDist > 0.01 &&
    ctx.nearestTeammateDx !== undefined &&
    ctx.nearestTeammateDz !== undefined
  ) {
    const pushFactor = ((6.5 - ctx.nearestTeammateDist) / 6.5) * 4.8;
    sepX = -(ctx.nearestTeammateDx / ctx.nearestTeammateDist) * pushFactor;
    sepZ = -(ctx.nearestTeammateDz / ctx.nearestTeammateDist) * pushFactor;
  }

  if (ctx.teamHasBall) {
    let targetX: number;
    let targetZ: number;

    if (roleDepth > 10) {
      // Forwards & Wingers: penetrate channels ahead of the ball & attack far-post on crosses
      const leadForward = ballDepth > 22 ? 9 : 16;
      const desiredDepth = Math.min(HALF_LENGTH - 5.5, Math.max(roleDepth + 6, ballDepth + leadForward));
      targetX = desiredDepth * ctx.attackSign;

      const isWinger = Math.abs(ctx.baseZ) > 13;
      if (isWinger) {
        const sameWingAsBall = ctx.baseZ * ctx.ballZ > 0;
        // Far-side winger tucks in slightly toward far post when ball approaches final third
        const tuckRatio = !sameWingAsBall && ballDepth > 16 ? 0.62 : 1.06;
        targetZ = ctx.baseZ * tuckRatio + ctx.ballZ * 0.08;
      } else {
        // Central striker shades slightly opposite the ball carrier to open a clean through-ball lane
        const laneShift = Math.abs(ctx.ballZ) < 10 ? -Math.sign(ctx.ballZ || 1) * 4.5 : 0;
        targetZ = ctx.baseZ * 0.72 + laneShift;
      }
    } else if (roleDepth >= -12) {
      // Midfielders: offer angled passing triangles ahead or slightly behind the ball carrier
      const midDepth = Math.min(
        HALF_LENGTH - 13,
        Math.max(-18, ballDepth * 0.68 + roleDepth * 0.55 + 4),
      );
      targetX = midDepth * ctx.attackSign;
      // Avoid sitting directly inline with ballZ so forward & square passes stay clear
      const sameLane = Math.abs(ctx.baseZ - ctx.ballZ) < 5;
      const laneNudge = sameLane ? (ctx.baseZ >= 0 ? 5.5 : -5.5) : 0;
      targetZ = ctx.baseZ * 0.88 + ctx.ballZ * 0.16 + laneNudge;
    } else {
      // Defenders: hold smart rest-defense shape around halfway to stop counter-attacks
      const restDepth = Math.min(4, Math.max(-HALF_LENGTH + 11, ballDepth * 0.48 - 13));
      targetX = restDepth * ctx.attackSign;
      targetZ = ctx.baseZ * 0.72 + ctx.ballZ * 0.22;
    }

    targetX = Math.max(-HALF_LENGTH + 4.5, Math.min(HALF_LENGTH - 4.5, targetX + sepX));
    targetZ = Math.max(-HALF_WIDTH + 3, Math.min(HALF_WIDTH - 3, targetZ + sepZ));
    return {
      moveTargetX: targetX,
      moveTargetZ: targetZ,
      sprint: Math.hypot(targetX - ctx.playerX, targetZ - ctx.playerZ) > 9.5,
      action: 'position',
      aimCornerZ,
    };
  }

  // Defending shape: compact goal-side block shifting laterally with ball zone
  let defDepth: number;
  let defZ: number;

  if (roleDepth < -12) {
    // Back line holds cohesive goal-side depth & tucks weak-side fullback inside to protect back post
    defDepth = Math.max(-HALF_LENGTH + 6.5, Math.min(6, ballDepth * 0.56 - 13));
    const weakSide = ctx.baseZ * ctx.ballZ < -20;
    defZ = ctx.baseZ * (weakSide ? 0.48 : 0.62) + ctx.ballZ * 0.36;
  } else if (roleDepth <= 10) {
    // Midfield screens central lanes between ball and back four
    defDepth = Math.max(-HALF_LENGTH + 14, Math.min(ballDepth - 4, ballDepth * 0.62 - 5));
    defZ = ctx.baseZ * 0.58 + ctx.ballZ * 0.38;
  } else {
    // Forwards conserve energy & poise around midfield as counter-attack outlets
    defDepth = Math.max(-10, Math.min(18, ballDepth * 0.48 + 7));
    defZ = ctx.baseZ * 0.65 + ctx.ballZ * 0.22;
  }

  const targetX = Math.max(-HALF_LENGTH + 4, Math.min(HALF_LENGTH - 4, defDepth * ctx.attackSign + sepX * 0.6));
  const targetZ = Math.max(-HALF_WIDTH + 3, Math.min(HALF_WIDTH - 3, defZ + sepZ * 0.6));
  return {
    moveTargetX: targetX,
    moveTargetZ: targetZ,
    sprint: Math.hypot(targetX - ctx.playerX, targetZ - ctx.playerZ) > 11,
    action: 'position',
    aimCornerZ,
  };
}

export interface SmoothCameraInput {
  ballX: number;
  ballZ: number;
  ballVx: number;
  ballVz: number;
  userX: number | null;
  userZ: number | null;
  curFocusX: number;
  curFocusZ: number;
  curLookX: number;
  curLookZ: number;
  preset: 'tele' | 'broadcast' | 'dynamic' | 'pro';
  dt: number;
}

export interface SmoothCameraState {
  focusX: number;
  focusZ: number;
  lookX: number;
  lookZ: number;
  desiredX: number;
  desiredY: number;
  desiredZ: number;
}

export function computeSmoothCameraTarget(input: SmoothCameraInput): SmoothCameraState {
  const rawFocusX = input.userX !== null ? input.ballX * 0.68 + input.userX * 0.32 : input.ballX;
  const rawFocusZ = input.userZ !== null ? input.ballZ * 0.68 + input.userZ * 0.32 : input.ballZ;

  // Frame-rate-independent damping prevents abrupt camera jumps on player switching or long passes
  const focusDamp = 1 - Math.exp(-4.6 * input.dt);
  const focusX = input.curFocusX + (rawFocusX - input.curFocusX) * focusDamp;
  const focusZ = input.curFocusZ + (rawFocusZ - input.curFocusZ) * focusDamp;

  // Subtle velocity lead + gentle dynamic zoom breath on fast counter-attacks
  const leadX = Math.max(-5.5, Math.min(5.5, input.ballVx * 0.16));
  const leadZ = Math.max(-2.6, Math.min(2.6, input.ballVz * 0.12));
  const ballSpeed = Math.hypot(input.ballVx, input.ballVz);
  const speedBreath = Math.min(2.6, ballSpeed * 0.08);

  let desiredX = focusX * 0.82 + leadX * 0.35;
  let desiredY = 23 + speedBreath * 0.45;
  let desiredZ = 34 + focusZ * 0.55 + speedBreath * 0.65;
  let targetLookX = focusX + leadX * 0.45;
  let targetLookZ = focusZ * 0.74 + leadZ * 0.35;

  if (input.preset === 'broadcast') {
    desiredX = focusX * 0.68 + leadX * 0.3;
    desiredY = 29 + speedBreath * 0.35;
    desiredZ = 42 + focusZ * 0.42 + speedBreath * 0.5;
  } else if (input.preset === 'dynamic') {
    desiredX = focusX * 0.88 - 3 + leadX * 0.4;
    desiredY = 14.5 + speedBreath * 0.35;
    desiredZ = 22 + focusZ * 0.62 + speedBreath * 0.55;
  } else if (input.preset === 'pro' && input.userX !== null && input.userZ !== null) {
    desiredX = input.userX - 14;
    desiredY = 7.2;
    desiredZ = input.userZ * 0.88;
    targetLookX = input.userX + 16;
    targetLookZ = input.ballZ * 0.6 + input.userZ * 0.4;
  }

  const lookDamp = 1 - Math.exp(-6.2 * input.dt);
  const lookX = input.curLookX + (targetLookX - input.curLookX) * lookDamp;
  const lookZ = input.curLookZ + (targetLookZ - input.curLookZ) * lookDamp;

  return {
    focusX,
    focusZ,
    lookX,
    lookZ,
    desiredX,
    desiredY,
    desiredZ,
  };
}

export function computeGkTarget(
  team: 'home' | 'away', ballX: number, ballZ: number, ballVx: number, ballVz: number,
  rushOutTier?: PlayStyleTier | null,
): { x: number; z: number } {
  const sign = team === 'home' ? 1 : -1;
  const ownGoalX = team === 'home' ? -HALF_LENGTH : HALF_LENGTH;
  const distFromGoal = Math.abs(ballX - ownGoalX);
  const rushBonus = rushOutTier === 'gold_plus' ? 1.6 : rushOutTier === 'gold' ? 1.05 :
    rushOutTier === 'silver' ? 0.55 : 0;
  const stepOut = distFromGoal < 14 + rushBonus * 2.5 && Math.abs(ballZ) < 12 + rushBonus * 2
    ? Math.min(4.6 + rushBonus, Math.max(1.8,
      (14 + rushBonus * 2.5 - distFromGoal) * 0.34 + 1.6 + rushBonus * 0.45))
    : 1.9 + rushBonus * 0.25;
  const ballSpeed = Math.hypot(ballVx, ballVz);
  const predZ = ballSpeed < 15 ? ballZ + ballVz * 0.1 : ballZ;
  const maxLat = 2.65 + rushBonus * 0.35;
  return {
    x: ownGoalX + sign * stepOut,
    z: Math.max(-maxLat, Math.min(maxLat, predZ * (0.44 + rushBonus * 0.06))),
  };
}


/**
 * Predicts a MMB pressure run. A defender trailing the carrier targets a
 * point goal-side and across the carrier's path, rather than following their
 * current coordinates from behind. The result is always clamped to the pitch.
 */
export function computePressureInterceptTarget(
  userX: number,
  userZ: number,
  carrierX: number,
  carrierZ: number,
  carrierVx: number,
  carrierVz: number,
  carrierFacing: number,
): { x: number; z: number; behind: boolean } {
  const carrierSpeed = Math.hypot(carrierVx, carrierVz);
  const forwardX = carrierSpeed > 0.85 ? carrierVx / carrierSpeed : Math.cos(carrierFacing);
  const forwardZ = carrierSpeed > 0.85 ? carrierVz / carrierSpeed : Math.sin(carrierFacing);
  const sideX = -forwardZ;
  const sideZ = forwardX;
  const relativeX = userX - carrierX;
  const relativeZ = userZ - carrierZ;
  const relativeLength = Math.hypot(relativeX, relativeZ) || 1;
  const longitudinal = (relativeX * forwardX + relativeZ * forwardZ) / relativeLength;
  const lateral = relativeX * sideX + relativeZ * sideZ;
  const runTime = Math.max(0.12, Math.min(
    0.34,
    Math.hypot(relativeX, relativeZ) / Math.max(6.0, carrierSpeed + 4.8),
  ));
  const futureX = carrierX + carrierVx * runTime;
  const futureZ = carrierZ + carrierVz * runTime;

  if (longitudinal < -0.08) {
    const crossLane = lateral >= 0 ? -0.48 : 0.48;
    return {
      x: Math.max(-HALF_LENGTH + 1, Math.min(HALF_LENGTH - 1, futureX + forwardX * 1.05 + sideX * crossLane)),
      z: Math.max(-HALF_WIDTH + 1, Math.min(HALF_WIDTH - 1, futureZ + forwardZ * 1.05 + sideZ * crossLane)),
      behind: true,
    };
  }

  const nearSide = lateral >= 0 ? 0.38 : -0.38;
  return {
    x: Math.max(-HALF_LENGTH + 1, Math.min(HALF_LENGTH - 1, futureX - forwardX * 0.28 + sideX * nearSide)),
    z: Math.max(-HALF_WIDTH + 1, Math.min(HALF_WIDTH - 1, futureZ - forwardZ * 0.28 + sideZ * nearSide)),
    behind: false,
  };
}


export interface MouseMoveIntent {
  ix: number;
  iz: number;
  len: number;
  throttle: number;
}

/** Matches the main-branch cursor movement dead-zone and progressive throttle. */
export function computeMouseMoveIntent(
  playerX: number,
  playerZ: number,
  cursorX: number,
  cursorZ: number,
  enabled: boolean,
  hasMouseMoved: boolean,
): MouseMoveIntent {
  if (!enabled || !hasMouseMoved) return { ix: 0, iz: 0, len: 0, throttle: 0 };
  const dx = cursorX - playerX;
  const dz = cursorZ - playerZ;
  const distance = Math.hypot(dx, dz);
  const deadzone = 0.58;
  if (distance <= deadzone) return { ix: 0, iz: 0, len: 0, throttle: 0 };
  return {
    ix: dx / distance,
    iz: dz / distance,
    len: 1,
    throttle: Math.max(0.25, Math.min(1, (distance - deadzone) / 2.2)),
  };
}


/**
 * Adapt render resolution to sustained frame rate without touching simulation
 * timing. Low FPS lowers the pixel ratio quickly; recovery is deliberately
 * slower to avoid resolution oscillation on variable Chromebook workloads.
 */
export function computeAdaptiveRenderScale(
  currentScale: number,
  averageFps: number,
  stableWindows = 0,
): number {
  const scale = Math.max(0.7, Math.min(1.15, Number.isFinite(currentScale) ? currentScale : 1));
  if (!Number.isFinite(averageFps) || averageFps <= 0) return scale;
  if (averageFps < 36) return Math.max(0.7, scale - 0.1);
  if (averageFps < 46) return Math.max(0.7, scale - 0.06);
  if (averageFps < 52) return Math.max(0.7, scale - 0.03);
  if (averageFps >= 58 && stableWindows >= 3) return Math.min(1.15, scale + 0.025);
  return scale;
}


export interface PlayerGaitPose {
  swingRadians: number;
  leftKneeRadians: number;
  rightKneeRadians: number;
  strideLift: number;
  sprintFactor: number;
  torsoLeanRadians: number;
}

/** Speed-scaled gait matching the Three.js reference player's stride kinematics. */
export function computePlayerGait(speed: number, phase: number): PlayerGaitPose {
  const safeSpeed = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  const safePhase = Number.isFinite(phase) ? phase : 0;
  const sprintFactor = Math.max(0, Math.min(1, (safeSpeed - 5.8) / 3.6));
  const swingAmplitude = Math.min(0.94, safeSpeed * (0.084 + sprintFactor * 0.014));
  const swingRadians = swingAmplitude * Math.sin(safePhase);
  const leftKneeRadians =
    Math.max(0.08, -swingRadians * 1.18) + Math.max(0, swingRadians) * 0.16;
  const rightKneeRadians =
    Math.max(0.08, swingRadians * 1.18) + Math.max(0, -swingRadians) * 0.16;
  const strideLift = safeSpeed > 1.2
    ? Math.pow(Math.max(0, Math.sin(safePhase * 2)), 1.65) * Math.min(0.078, safeSpeed * 0.0067)
    : 0;
  return {
    swingRadians,
    leftKneeRadians,
    rightKneeRadians,
    strideLift,
    sprintFactor,
    torsoLeanRadians: Math.min(0.34, safeSpeed * 0.028),
  };
}

/** Keep detailed player features on selected/ball-carrying and nearby players only. */
export function shouldUseHighDetailPlayer(
  cameraDistance: number,
  isSelected: boolean,
  hasBall: boolean,
  detailDistance = 34,
): boolean {
  return Boolean(isSelected || hasBall ||
    (Number.isFinite(cameraDistance) && cameraDistance <= Math.max(0, detailDistance)));
}

export const BLITZ_CURLER_CONVERSION_RATE = 0.989;

export interface GkSaveInput {
  gkX: number; gkZ: number; gkOvr: number; gkPlayStyles?: PlayerPlayStyle[];
  ballX: number; ballY: number; ballZ: number;
  ballVx: number; ballVy: number; ballVz: number; ballSpinY: number;
  attackSign: 1 | -1;
  difficulty: 'semi-pro' | 'professional' | 'world-class';
  shotPowerStyleTier?: PlayStyleTier | null; shotFinesseStyleTier?: PlayStyleTier | null;
  blitzCurler?: boolean;
}
export interface GkSaveResult {
  outcome: 'caught' | 'parried' | 'beaten';
  parryVx: number; parryVy: number; parryVz: number;
  triggeredPlayStyle?: PlayerPlayStyle;
}
export function resolveGkSaveContest(
  input: GkSaveInput, rng: () => number = Math.random,
): GkSaveResult {
  if (input.ballY > GOAL_HEIGHT + 0.16) {
    return { outcome: 'beaten', parryVx: 0, parryVy: 0, parryVz: 0 };
  }
  const farReach = getPlayStyleTier(input.gkPlayStyles, 'far_reach');
  const footwork = getPlayStyleTier(input.gkPlayStyles, 'footwork');
  const rushOut = getPlayStyleTier(input.gkPlayStyles, 'rush_out');
  const deflector = getPlayStyleTier(input.gkPlayStyles, 'deflector');
  const reachBonus = farReach === 'gold_plus' ? 0.52 : farReach === 'gold' ? 0.34 : farReach === 'silver' ? 0.18 : 0;
  const distance = Math.hypot(input.ballX - input.gkX, input.ballZ - input.gkZ);
  const maxReach = 1.28 + reachBonus;
  if (distance > maxReach) return { outcome: 'beaten', parryVx: 0, parryVy: 0, parryVz: 0 };
  const speed = Math.hypot(input.ballVx, input.ballVz);
  const towardGoal = input.ballVx * input.attackSign < -2;
  if (speed <= 11.5 || !towardGoal) return { outcome: 'caught', parryVx: 0, parryVy: 0, parryVz: 0 };
  const footBonus = (speed > 22 || input.ballY <= 1.15 || distance < 0.72) && footwork
    ? footwork === 'gold_plus' ? 0.34 : footwork === 'gold' ? 0.22 : 0.12 : 0;
  const reachSaveBonus = (input.ballY > 1.05 || Math.abs(input.ballSpinY) > 6 || distance > 0.7) && farReach
    ? farReach === 'gold_plus' ? 0.28 : farReach === 'gold' ? 0.18 : 0.10 : 0;
  const rushBonus = distance < 0.85 && rushOut
    ? rushOut === 'gold_plus' ? 0.18 : rushOut === 'gold' ? 0.12 : 0.06 : 0;
  const catchChance = deflector === 'gold_plus' ? 0.72 : deflector === 'gold' ? 0.52 : deflector === 'silver' ? 0.30 : 0;
  const triggered = (): PlayerPlayStyle | undefined => {
    if (reachSaveBonus && farReach) return { id: 'far_reach', tier: farReach };
    if (footBonus && footwork) return { id: 'footwork', tier: footwork };
    if (deflector) return { id: 'deflector', tier: deflector };
    if (rushBonus && rushOut) return { id: 'rush_out', tier: rushOut };
    return undefined;
  };
  // A valid Blitz Curler has a 98.9% conversion rate when the keeper reaches it.
  // The remaining 1.1% is reserved for an exceptional goalkeeper parry.
  if (input.blitzCurler) {
    if (rng() < BLITZ_CURLER_CONVERSION_RATE) {
      return { outcome: 'beaten', parryVx: 0, parryVy: 0, parryVz: 0 };
    }
    return {
      outcome: 'parried',
      parryVx: input.attackSign * 9,
      parryVy: 2.6,
      parryVz: (input.ballZ >= input.gkZ ? 1 : -1) * 5,
      triggeredPlayStyle: triggered(),
    };
  }
  if (distance < 0.4 && input.ballY < 1.65) {
    const pierceChance = footwork === 'gold_plus' ? 0.92 : footwork === 'gold' ? 0.82 : 0.72;
    if (speed > 34 && rng() > pierceChance) return { outcome: 'beaten', parryVx: 0, parryVy: 0, parryVz: 0 };
    if (catchChance > 0 && rng() < catchChance * 0.8) {
      return { outcome: 'caught', parryVx: 0, parryVy: 0, parryVz: 0,
        triggeredPlayStyle: deflector ? { id: 'deflector', tier: deflector } : triggered() };
    }
    return {
      outcome: 'parried', parryVx: input.attackSign * (7 + rng() * 5), parryVy: 2 + rng() * 1.4,
      parryVz: (input.ballZ >= input.gkZ ? 1 : -1) * (4.5 + rng() * 4.5 + (deflector ? 3.5 : 0)),
      triggeredPlayStyle: footwork ? { id: 'footwork', tier: footwork } : triggered(),
    };
  }
  const difficultyEdge = input.difficulty === 'world-class' ? 0.1 : input.difficulty === 'professional' ? -0.06 : -0.22;
  const skill = Math.min(0.32, (input.gkOvr - 75) * 0.0075);
  const distancePenalty = ((distance - 0.4) / Math.max(0.45, maxReach - 0.4)) * 0.42;
  const speedPenalty = Math.max(0, (speed - 20) / 26) * 0.48;
  const spinPenalty = Math.min(0.32, Math.abs(input.ballSpinY) * 0.014);
  const heightPenalty = input.ballY > 1.35 ? (input.ballY - 1.35) * 0.28 : 0;
  const powerEdge = input.shotPowerStyleTier === 'gold_plus' ? 0.27 : input.shotPowerStyleTier === 'gold' ? 0.18 : input.shotPowerStyleTier === 'silver' ? 0.09 : 0;
  const finesseEdge = input.shotFinesseStyleTier === 'gold_plus' ? 0.25 : input.shotFinesseStyleTier === 'gold' ? 0.16 : input.shotFinesseStyleTier === 'silver' ? 0.08 : 0;
  const saveProbability = Math.max(0.04, Math.min(0.92,
    0.66 + difficultyEdge + skill + reachSaveBonus + footBonus + rushBonus -
    distancePenalty - speedPenalty - spinPenalty - heightPenalty - powerEdge - finesseEdge));
  if (rng() <= saveProbability) {
    if (catchChance > 0 && rng() < catchChance) {
      return { outcome: 'caught', parryVx: 0, parryVy: 0, parryVz: 0,
        triggeredPlayStyle: deflector ? { id: 'deflector', tier: deflector } : triggered() };
    }
    const wide = deflector === 'gold_plus' ? 5.2 : deflector === 'gold' ? 3.4 : deflector === 'silver' ? 1.8 : 0;
    return {
      outcome: 'parried', parryVx: input.attackSign * (8.5 + rng() * 6), parryVy: 2.4 + rng() * 1.6,
      parryVz: (input.ballZ >= input.gkZ ? 1 : -1) * (5.2 + rng() * 5.8 + wide),
      triggeredPlayStyle: triggered(),
    };
  }
  return { outcome: 'beaten', parryVx: 0, parryVy: 0, parryVz: 0 };
}


export type ShotMode = 'normal' | 'finesse' | 'power';

export interface DribbleTouchInput {
  playerX: number;
  playerZ: number;
  playerVx: number;
  playerVz: number;
  facing: number;
  ballX: number;
  ballZ: number;
  ballVx: number;
  ballVz: number;
  driStat: number;
  isSprinting: boolean;
  lateralOffset: number;
  dt: number;
  turnRate?: number;
  technicalTier?: PlayStyleTier | null;
  rapidTier?: PlayStyleTier | null;
}

export function computeDribbleTouch(input: DribbleTouchInput): { vx: number; vz: number } {
  const fX = Math.cos(input.facing);
  const fZ = Math.sin(input.facing);
  const pX = -fZ;
  const pZ = fX;

  // Close control keeps ball tighter to boots; 100+ DRI & Technical++/Rapid++ push agility even higher
  const techBonus =
    input.technicalTier === 'gold_plus'
      ? 26
      : input.technicalTier === 'gold'
        ? 16
        : input.technicalTier === 'silver'
          ? 8
          : 0;
  const effectiveDri = Math.min(160, input.driStat + techBonus);
  const driNorm = Math.max(0.4, effectiveDri / 100);
  const playerSpeed = Math.hypot(input.playerVx, input.playerVz);
  const rapidTighten =
    input.rapidTier === 'gold_plus'
      ? 0.19
      : input.rapidTier === 'gold'
        ? 0.14
        : input.rapidTier === 'silver'
          ? 0.08
          : 0;
  // Turn rate is the player's real yaw velocity in radians per second. During a cut,
  // shift the next touch toward the inside foot and pull the ball slightly closer.
  const turnRate = Math.max(-3.4, Math.min(3.4, input.turnRate || 0));
  const turnIntensity = Math.min(1, Math.abs(turnRate) / 2.35);
  const turnSign = Math.sign(turnRate);
  const baseLeadDist = input.isSprinting
    ? Math.max(0.68, 0.92 + (1 - Math.min(1.15, driNorm)) * 0.22 - rapidTighten)
    : Math.min(0.68, 0.48 + playerSpeed * 0.025);
  const leadDist = Math.max(0.38, baseLeadDist - turnIntensity * (0.10 + Math.min(0.06, playerSpeed * 0.008)));
  const insideFootOffset = turnSign * turnIntensity * (0.16 + Math.min(0.12, playerSpeed * 0.018));
  const lateralTouchOffset = input.lateralOffset + insideFootOffset;

  const targetX = input.playerX + fX * leadDist + pX * lateralTouchOffset;
  const targetZ = input.playerZ + fZ * leadDist + pZ * lateralTouchOffset;

  const errX = targetX - input.ballX;
  const errZ = targetZ - input.ballZ;

  // Responsive touch spring (velocity-driven so ball rolls naturally across turf instead of teleporting)
  const stiffness = 12 + driNorm * 8.5 + (techBonus > 0 ? 3 : 0);
  const desiredVx = input.playerVx * 1.02 + errX * stiffness;
  const desiredVz = input.playerVz * 1.02 + errZ * stiffness;

  const maxTouchSpeed = Math.max(7.2, playerSpeed * 1.48 + 4.8);
  const desiredSpd = Math.hypot(desiredVx, desiredVz);
  const clampScale = desiredSpd > maxTouchSpeed ? maxTouchSpeed / desiredSpd : 1;

  const blend = 1 - Math.exp(-(12 + driNorm * 8) * input.dt);
  return {
    vx: input.ballVx + (desiredVx * clampScale - input.ballVx) * blend,
    vz: input.ballVz + (desiredVz * clampScale - input.ballVz) * blend,
  };
}

export interface TackleContestCarrier {
  x: number;
  z: number;
  facing: number;
  dri: number;
  phy: number;
  isShielding: boolean;
  bruiserTier?: PlayStyleTier | null;
}

export interface TackleContestTackler {
  x: number;
  z: number;
  vx: number;
  vz: number;
  def: number;
  phy: number;
  isLunging: boolean;
  bruiserTier?: PlayStyleTier | null;
}

export interface TackleContestResult {
  outcome: 'won' | 'shielded' | 'missed';
  knockVx: number;
  knockVz: number;
  carrierStumble: number;
  tacklerStumble: number;
}

export function resolveTackleContest(
  carrier: TackleContestCarrier,
  tackler: TackleContestTackler,
  ballX: number,
  ballZ: number,
  rng: () => number = Math.random,
): TackleContestResult {
  const tacklerBallDist = Math.hypot(ballX - tackler.x, ballZ - tackler.z);
  const carrierDistance = Math.hypot(carrier.x - tackler.x, carrier.z - tackler.z);
  const ballReach = tackler.isLunging ? 1.62 : 1.08;
  // Ball reach alone allowed a player to steal from well over a body length away.
  // Require both a reachable ball and visible player-to-player contact.
  const contactReach = tackler.isLunging ? 1.48 : 1.05;
  if (tacklerBallDist > ballReach || carrierDistance > contactReach) {
    return {
      outcome: 'missed',
      knockVx: 0,
      knockVz: 0,
      carrierStumble: 0,
      tacklerStumble: tackler.isLunging ? 0.28 : 0,
    };
  }

  // Check if tackler is trying to tackle directly through the carrier's shielded back
  const fX = Math.cos(carrier.facing);
  const fZ = Math.sin(carrier.facing);
  const toCarrierX = carrier.x - tackler.x;
  const toCarrierZ = carrier.z - tackler.z;
  const toCarrierLen = Math.hypot(toCarrierX, toCarrierZ) || 1;
  // Positive dot means tackler is behind carrier pushing toward carrier's back
  const behindDot = (toCarrierX / toCarrierLen) * fX + (toCarrierZ / toCarrierLen) * fZ;
  if (behindDot > 0.55 && tacklerBallDist > 0.72) {
    return {
      outcome: 'shielded',
      knockVx: fX * 3.2,
      knockVz: fZ * 3.2,
      carrierStumble: 0,
      tacklerStumble: 0.3,
    };
  }

  const carrierBallDist = Math.hypot(ballX - carrier.x, ballZ - carrier.z);
  const closerBonus = tacklerBallDist < carrierBallDist ? 16 : 0;
  const carrierBruiserBonus =
    carrier.bruiserTier === 'gold_plus'
      ? 24
      : carrier.bruiserTier === 'gold'
        ? 14
        : carrier.bruiserTier === 'silver'
          ? 7
          : 0;
  const tacklerBruiserBonus =
    tackler.bruiserTier === 'gold_plus'
      ? 26
      : tackler.bruiserTier === 'gold'
        ? 16
        : tackler.bruiserTier === 'silver'
          ? 8
          : 0;

  const holdScore =
    carrier.dri * 0.52 +
    carrier.phy * 0.48 +
    (carrier.isShielding ? 20 : 0) +
    carrierBruiserBonus;
  const tackleScore =
    tackler.def * 0.58 +
    tackler.phy * 0.42 +
    (tackler.isLunging ? 18 : 6) +
    closerBonus +
    tacklerBruiserBonus;

  const roll = (rng() - 0.5) * 20;
  if (tackleScore + roll >= holdScore) {
    // Dispossession! Knock the ball physically into open space in the tackle direction
    const tvLen = Math.hypot(tackler.vx, tackler.vz);
    let dirX = tvLen > 0.4 ? tackler.vx / tvLen : (ballX - tackler.x) / (tacklerBallDist || 1);
    let dirZ = tvLen > 0.4 ? tackler.vz / tvLen : (ballZ - tackler.z) / (tacklerBallDist || 1);
    const norm = Math.hypot(dirX, dirZ) || 1;
    dirX /= norm;
    dirZ /= norm;

    const knockSpeed = tackler.isLunging ? 8.2 : 4.8;
    return {
      outcome: 'won',
      knockVx: dirX * knockSpeed,
      knockVz: dirZ * knockSpeed,
      carrierStumble: 0.46,
      tacklerStumble: 0.08,
    };
  }

  return {
    outcome: 'shielded',
    knockVx: fX * 2.8,
    knockVz: fZ * 2.8,
    carrierStumble: 0,
    tacklerStumble: tackler.isLunging ? 0.38 : 0.24,
  };
}

export function computeShotVelocity(
  shooterX: number,
  shooterZ: number,
  targetGoalX: number,
  aimDirX: number,
  aimDirZ: number,
  power01: number,
  shootingStat: number,
  shotModeOrFinesse: ShotMode | boolean,
  rng: () => number = Math.random,
  playstyles?: PlayerPlayStyle[],
  strikingFoot: 'left' | 'right' = 'right',
): { vx: number; vy: number; vz: number; spinY: number; topSpin: number; blitzCurler: boolean } {
  const mode: ShotMode =
    typeof shotModeOrFinesse === 'boolean'
      ? shotModeOrFinesse ? 'finesse' : 'normal'
      : shotModeOrFinesse;
  const finesseTier = getPlayStyleTier(playstyles, 'finesse');
  const blitzCurlerTier = getPlayStyleTier(playstyles, 'blitz_curler');
  const powerTier = getPlayStyleTier(playstyles, 'powershot');
  const trivelaTier = getPlayStyleTier(playstyles, 'trivela');
  const clampedPower = Math.max(0.15, Math.min(1, power01));
  const statFactor = 0.86 + (shootingStat / 100) * 0.28;
  let modeSpeedMult = mode === 'power' ? 1.04 : mode === 'finesse' ? 0.96 : 1;
  if (mode === 'power' || mode === 'normal') {
    if (powerTier === 'gold_plus') modeSpeedMult *= 1.08;
    else if (powerTier === 'gold') modeSpeedMult *= 1.05;
    else if (powerTier === 'silver') modeSpeedMult *= 1.025;
  } else if (mode === 'finesse') {
    if (finesseTier === 'gold_plus') modeSpeedMult *= 1.06;
    else if (finesseTier === 'gold') modeSpeedMult *= 1.04;
    else if (finesseTier === 'silver') modeSpeedMult *= 1.02;
  }
  if (trivelaTier && mode !== 'power') {
    modeSpeedMult *= trivelaTier === 'gold_plus' ? 1.06 : trivelaTier === 'gold' ? 1.04 : 1.02;
  }
  const baseSpeed = (12 + clampedPower * 10) * statFactor * modeSpeedMult;
  const aimLen = Math.hypot(aimDirX, aimDirZ) || 1;
  const ax = aimDirX / aimLen;
  const az = aimDirZ / aimLen;
  const toGoalX = targetGoalX - shooterX;
  const attackDirection = Math.sign(toGoalX) || 1;
  const facingGoal = toGoalX * ax > 0 && Math.abs(ax) > 0.15;
  const projectedZ = facingGoal
    ? shooterZ + (az / ax) * toGoalX
    : shooterZ + az * 8;
  const desiredGoalZ = Math.max(-HALF_GOAL_WIDTH * 0.94,
    Math.min(HALF_GOAL_WIDTH * 0.94, projectedZ));
  const lateralTarget = desiredGoalZ - shooterZ;
  const goalDist = Math.hypot(toGoalX, lateralTarget) || 1;

  // Blitz Curler is a separate PlayStyle: Finesse input alone cannot grant it.
  const blitzCurler = Boolean(blitzCurlerTier) &&
    mode === 'finesse' && clampedPower >= 0.5 &&
    goalDist <= 35 && facingGoal;
  const finesseMultiplier = finesseTier === 'gold_plus' ? 2.35 :
    finesseTier === 'gold' ? 1.62 : finesseTier === 'silver' ? 1 : 0.24;
  const trivelaMultiplier = trivelaTier === 'gold_plus' ? 2 :
    trivelaTier === 'gold' ? 1.48 : trivelaTier === 'silver' ? 1 : 0;
  const blitzTierMultiplier = blitzCurlerTier === 'gold_plus' ? 1.18 :
    blitzCurlerTier === 'gold' ? 1.12 : blitzCurlerTier === 'silver' ? 1.05 : 1;
  // The world-space sign mirrors for shots toward either goal and always bends toward the target.
  const curveDirection = Math.sign(lateralTarget) || (shooterZ > 0 ? -1 : 1);
  const spinY = mode === 'finesse'
    ? attackDirection * curveDirection *
      (blitzCurler ? (72 + clampedPower * 28) * blitzTierMultiplier :
        (13 + clampedPower * 5.5) * finesseMultiplier)
    : mode === 'power' ? (rng() - 0.5) * 0.55
      : trivelaTier
        ? -attackDirection * (strikingFoot === 'left' ? -1 : 1) *
          (12 + clampedPower * 5) * trivelaMultiplier
        : (rng() - 0.5) * 1.2;
  const topSpin = blitzCurler ? (58 + clampedPower * 24) * blitzTierMultiplier : 0;

  const estimatedFlightTime = Math.max(0.35, Math.min(2.2, goalDist / baseSpeed));
  const curveAcceleration = Math.max(-8.5, Math.min(8.5, spinY * 0.085 * attackDirection));
  const curveDecay = blitzCurler ? 0.55 : 0.36;
  const curveDisplacement = curveAcceleration / (curveDecay * curveDecay) *
    (curveDecay * estimatedFlightTime - (1 - Math.exp(-curveDecay * estimatedFlightTime)));
  const launchGoalZ = Math.max(-HALF_GOAL_WIDTH * 1.35,
    Math.min(HALF_GOAL_WIDTH * 1.35, desiredGoalZ - curveDisplacement));
  const launchDistance = Math.hypot(toGoalX, launchGoalZ - shooterZ) || 1;
  const gx = toGoalX / launchDistance;
  const gz = (launchGoalZ - shooterZ) / launchDistance;
  const forwardDot = gx * ax + gz * az;
  let dirX = blitzCurler ? gx : forwardDot > 0.15 ? gx * 0.58 + ax * 0.42 : ax;
  let dirZ = blitzCurler ? gz : forwardDot > 0.15 ? gz * 0.58 + az * 0.42 : az;

  const precisionMult = blitzCurler ? 0.04 :
    mode === 'finesse' && finesseTier === 'gold_plus' ? 0.22 :
    mode === 'finesse' && finesseTier === 'gold' ? 0.4 :
    mode === 'finesse' && finesseTier === 'silver' ? 0.68 : 1;
  const clampedStatSpread = Math.max(4, 100 - Math.min(96, shootingStat));
  dirZ += (clampedStatSpread / 100) * 0.07 * precisionMult * (rng() - 0.5);
  const norm = Math.hypot(dirX, dirZ) || 1;
  dirX /= norm;
  dirZ /= norm;

  const shotFlightTime = Math.max(0.38, Math.min(1.85, launchDistance / Math.max(1, baseSpeed) * 1.05));
  const targetBallHeight = blitzCurler ? 1.12 : mode === 'finesse' ? 1.08 : mode === 'power' ? 0.92 : 0.98;
  const launchBallHeight = BALL_RADIUS + 0.08;
  const topSpinAccel = Math.min(4.8, topSpin * 0.045);
  const topSpinDecay = 0.42;
  const topSpinDisplacement = topSpinAccel > 0
    ? topSpinAccel / (topSpinDecay * topSpinDecay) *
      (topSpinDecay * shotFlightTime - (1 - Math.exp(-topSpinDecay * shotFlightTime)))
    : 0;
  const ballisticLift = (targetBallHeight - launchBallHeight +
    0.5 * 9.81 * shotFlightTime * shotFlightTime + topSpinDisplacement) / shotFlightTime;
  const loft = Math.max(mode === 'power' ? 3.5 : 3.4,
    Math.min(blitzCurler ? 11.8 : mode === 'finesse' ? 9.2 : 8.8, ballisticLift));

  return { vx: dirX * baseSpeed, vy: loft, vz: dirZ * baseSpeed, spinY, topSpin, blitzCurler };
}

export interface SkillMoveProfile {
  type: SkillMoveType;
  label: string;
  duration: number;
  speedBoost: number;
  lateralShift: number;
  minSkillRating: number;
}

export const SKILL_MOVE_PROFILES: Record<SkillMoveType, SkillMoveProfile> = {
  ballroll: {
    type: 'ballroll',
    label: 'Ball Roll',
    duration: 0.34,
    speedBoost: 1.08,
    lateralShift: 1.15,
    minSkillRating: 1,
  },
  stepover: {
    type: 'stepover',
    label: 'Stepover Burst',
    duration: 0.44,
    speedBoost: 1.32,
    lateralShift: 0.65,
    minSkillRating: 2,
  },
  roulette: {
    type: 'roulette',
    label: '360 Roulette',
    duration: 0.52,
    speedBoost: 1.24,
    lateralShift: 0.9,
    minSkillRating: 3,
  },
  elastico: {
    type: 'elastico',
    label: 'Elastico Whip',
    duration: 0.48,
    speedBoost: 1.38,
    lateralShift: 1.45,
    minSkillRating: 4,
  },
};

export function getSkillMoveProfile(type: SkillMoveType): SkillMoveProfile {
  return SKILL_MOVE_PROFILES[type];
}

// ================= ULTIMATE TEAM & MARKET LOGIC =================

export function calculateQuickSellValue(card: PlayerCard): number {
  if (
    card.rarity === 'tots' ||
    card.rarity === 'ucl_hero' ||
    card.rarity === 'record_breaker' ||
    card.rarity === 'fut_birthday'
  ) {
    return 22000;
  }
  if (card.rarity === 'icon') return 15000;
  if (card.rarity === 'totw') return 6500;
  if (card.ovr >= 86) return 2400;
  if (card.rarity === 'gold') return Math.max(300, Math.round(card.ovr * 8));
  if (card.rarity === 'silver') return Math.max(150, Math.round(card.ovr * 3));
  return 65;
}

export function calculateTeamRating(cards: PlayerCard[]): number {
  if (cards.length === 0) return 0;
  const avg = cards.reduce((sum, c) => sum + c.ovr, 0) / cards.length;
  return Math.round(avg);
}

export function calculateTeamChemistry(
  squadCards: PlayerCard[],
  formation: FormationName,
): number {
  if (squadCards.length === 0) return 0;
  const slots = FORMATION_SLOTS[formation];
  let chem = 0;

  squadCards.forEach((card, idx) => {
    const slot = slots[idx];
    if (!slot) return;
    // Position match bonus (0-4 points per player)
    if (card.position === slot.role) {
      chem += 4;
    } else if (
      (card.posGroup === 'DEF' && (slot.role === 'LB' || slot.role === 'CB' || slot.role === 'RB')) ||
      (card.posGroup === 'MID' && (slot.role === 'CDM' || slot.role === 'CM' || slot.role === 'CAM')) ||
      (card.posGroup === 'FWD' && (slot.role === 'LW' || slot.role === 'ST' || slot.role === 'RW'))
    ) {
      chem += 2.5;
    } else {
      chem += 1;
    }

    // League & nation links with squad mates
    const leagueLinks = squadCards.filter((other) => other.id !== card.id && other.league === card.league).length;
    const nationLinks = squadCards.filter((other) => other.id !== card.id && other.nationality === card.nationality).length;
    const isSpecialLink =
      card.rarity === 'icon' ||
      card.rarity === 'tots' ||
      card.rarity === 'ucl_hero' ||
      card.rarity === 'record_breaker' ||
      card.rarity === 'fut_birthday' ||
      card.rarity === 'iconics' ||
      card.rarity === 'tropical_splash' ||
      card.rarity === 'ballon_dor';
    const iconBonus = isSpecialLink ? 5 : 0;
    chem += Math.min(5, leagueLinks * 1.1 + nationLinks * 1.4 + iconBonus);
  });

  return Math.min(100, Math.round(chem));
}

export function generatePackCards(
  packType: PackType,
  rng: () => number = Math.random,
): PlayerCard[] {
  const packDef = PACK_CATALOG.find((p) => p.id === packType) ?? PACK_CATALOG[0];
  const indexFrom = <T,>(pool: T[]): number =>
    Math.max(0, Math.min(pool.length - 1, Math.floor(rng() * pool.length)));
  const pick = <T,>(pool: T[]): T | undefined =>
    pool.length ? pool[indexFrom(pool)] : undefined;

  if (packType === 'event_ballon_dor') {
    const remainingPool = [...BALLON_DOR_MASTERCLASS_CARDS];
    const picked: PlayerCard[] = [];
    while (picked.length < packDef.cardCount && remainingPool.length) {
      const chosen = pick(remainingPool);
      if (!chosen) break;
      picked.push(chosen);
      remainingPool.splice(remainingPool.findIndex((card) => card.id === chosen.id), 1);
    }
    return picked.sort((a, b) => b.ovr - a.ovr);
  }

  // These event packs are sealed pools. They must never leak into a regular
  // pack, market rotation or the other event's player list.
  if (packType === 'event_iconics') {
    const picked: PlayerCard[] = [];
    const used = new Set<string>();
    for (const category of ['ATT', 'MID', 'DEF'] as const) {
      const categoryPool = ICONICS_EVENT_CARDS.filter(
        (card) => card.eventCategory === category,
      );
      const chosen = pick(categoryPool);
      if (chosen && !used.has(chosen.id)) {
        picked.push(chosen);
        used.add(chosen.id);
      }
    }
    const remainingPool = ICONICS_EVENT_CARDS.filter((card) => !used.has(card.id));
    while (picked.length < packDef.cardCount && remainingPool.length) {
      const chosen = pick(remainingPool);
      if (!chosen) break;
      picked.push(chosen);
      used.add(chosen.id);
      remainingPool.splice(remainingPool.findIndex((card) => card.id === chosen.id), 1);
    }
    return picked.sort((a, b) => b.ovr - a.ovr);
  }

  if (packType === 'event_tropical_splash') {
    const remainingPool = [...TROPICAL_SPLASH_EVENT_CARDS];
    const picked: PlayerCard[] = [];
    while (picked.length < packDef.cardCount && remainingPool.length) {
      const chosen = pick(remainingPool);
      if (!chosen) break;
      picked.push(chosen);
      remainingPool.splice(remainingPool.findIndex((card) => card.id === chosen.id), 1);
    }
    return picked.sort((a, b) => b.ovr - a.ovr);
  }

  const ordinaryCards = ALL_PLAYER_CARDS.filter(
    (card) => card.eventId !== 'iconics' && card.eventId !== 'tropical_splash',
  );
  const guaranteedPool = ordinaryCards.filter((card) => {
    if (packType === 'event_tots') {
      return (card.rarity === 'tots' || card.rarity === 'record_breaker') && card.ovr >= 90;
    }
    if (packType === 'event_ucl') {
      return (card.rarity === 'ucl_hero' || card.rarity === 'record_breaker' || card.rarity === 'tots') && card.ovr >= 90;
    }
    if (packType === 'event_festival') {
      return (card.rarity === 'fut_birthday' || card.rarity === 'tots' || card.rarity === 'ucl_hero') && card.ovr >= 90;
    }
    if (packType === 'legend') return card.ovr >= 88 || card.rarity === 'icon' || card.rarity === 'totw' || RETRO_EVENT_CARDS.includes(card);
    if (packType === 'mega') return card.ovr >= 85;
    if (packType === 'gold') return card.ovr >= 80;
    if (packType === 'silver') return card.ovr >= 70 && card.ovr <= 82;
    return card.ovr >= 62 && card.ovr <= 74;
  });

  const secondaryPool = ordinaryCards.filter((card) => {
    if (packType === 'event_tots' || packType === 'event_festival' || packType === 'event_ucl') {
      return card.ovr >= 83;
    }
    if (packType === 'legend') return card.ovr >= 82;
    if (packType === 'mega') return card.ovr >= 78;
    if (packType === 'gold') return card.ovr >= 74;
    if (packType === 'silver') return card.ovr >= 64 && card.ovr <= 78;
    return card.ovr <= 73;
  });

  const picked: PlayerCard[] = [];
  const usedIds = new Set<string>();
  const firstPool = guaranteedPool.length ? guaranteedPool : ordinaryCards;
  const firstCard = pick(firstPool);
  if (firstCard) {
    picked.push(firstCard);
    usedIds.add(firstCard.id);
  }

  const isExistingEventPack = packType === 'event_ucl' || packType === 'event_tots' || packType === 'event_festival';
  if (isExistingEventPack && rng() < 0.35 && RETRO_EVENT_CARDS.length > 1) {
    const extraEventPool = RETRO_EVENT_CARDS.filter((card) => !usedIds.has(card.id));
    const extra = pick(extraEventPool);
    if (extra && picked.length < packDef.cardCount) {
      picked.push(extra);
      usedIds.add(extra.id);
    }
  }

  const remainingPool = [...(secondaryPool.length ? secondaryPool : ordinaryCards)]
    .filter((card) => !usedIds.has(card.id));
  while (picked.length < packDef.cardCount && remainingPool.length) {
    const candidate = pick(remainingPool);
    if (!candidate) break;
    picked.push(candidate);
    usedIds.add(candidate.id);
    remainingPool.splice(remainingPool.findIndex((card) => card.id === candidate.id), 1);
  }

  return picked.sort((a, b) => b.ovr - a.ovr);
}

export function generateInitialMarket(rng: () => number = Math.random): MarketListing[] {
  const uniqueCards = new Map<string, PlayerCard>();
  for (const c of ALL_PLAYER_CARDS) {
    if (c.eventId === 'iconics' || c.eventId === 'tropical_splash') continue;
    if (!uniqueCards.has(c.id)) uniqueCards.set(c.id, c);
  }
  // Always seed 3 top Event Cards into the market alongside 33 shuffled stars so players can scout events immediately
  const eventSample = [...RETRO_EVENT_CARDS].sort(() => rng() - 0.5).slice(0, 3);
  const eventIds = new Set(eventSample.map((c) => c.id));
  const others = Array.from(uniqueCards.values())
    .filter((c) => !eventIds.has(c.id))
    .sort(() => rng() - 0.5)
    .slice(0, 33);
  const listings = [...eventSample, ...others];

  return listings.map((card, i) => {
    const variance = 0.88 + rng() * 0.28;
    const buyNowPrice = Math.max(250, Math.round((card.basePrice * variance) / 50) * 50);
    const currentBid = Math.max(150, Math.round((buyNowPrice * 0.78) / 50) * 50);
    return {
      listingId: `mkt_${card.id}_${i}`,
      card,
      buyNowPrice,
      currentBid,
      sellerName: ['RetroFC', 'Galactico09', 'HighburyXI', 'SanSiroKings', 'BavariaClub'][i % 5],
      expiresInMin: 12 + Math.floor(rng() * 48),
    };
  });
}

export function createStarterOwnedPlayer(card: PlayerCard, instanceId: string): OwnedPlayer {
  return {
    instanceId,
    card,
    acquiredAt: Date.now(),
    goalsScored: 0,
    matchesPlayed: 0,
    level: 0,
    statUpgrades: { pac: 0, sho: 0, pas: 0, dri: 0, def: 0, phy: 0 },
    playstyles: card.playstyles ? [...card.playstyles] : [],
  };
}

export function createStarterUltimateTeam(rng: () => number = Math.random): UltimateTeamState {
  // Give a balanced starter XI (1 GK, 4 DEF, 3 MID, 3 FWD) with 1 gold captain & silver/bronze gems
  const starterIds = [
    'brz_2', // GK
    'sil_6', // LB
    'sil_7', // CB
    'brz_3', // CB
    'sil_1', // RB
    'sil_8', // CDM
    'sil_5', // CM
    'sil_3', // CAM
    'sil_4', // LW
    'sil_9', // ST
    'sil_2', // ST/RW
  ];

  const byId = new Map(ALL_PLAYER_CARDS.map((c) => [c.id, c]));
  const clubPlayers: OwnedPlayer[] = starterIds.map((id, idx) => {
    const card = byId.get(id) ?? ALL_PLAYER_CARDS[idx];
    return createStarterOwnedPlayer(card, `own_starter_${idx}_${id}`);
  });

  // Add one marquee 85+ retro captain gift to club so player starts excited!
  const marquee = ALL_PLAYER_CARDS.find((c) => c.name === 'Fernando Torres') ?? ALL_PLAYER_CARDS[0];
  const marqueeOwned = createStarterOwnedPlayer(marquee, 'own_starter_marquee');
  clubPlayers.push(marqueeOwned);

  // Swap marquee into ST slot (index 9)
  const activeSquad = clubPlayers.slice(0, 11).map((p) => p.instanceId);
  activeSquad[9] = marqueeOwned.instanceId;

  return {
    clubName: 'Golden Era XI',
    coins: 12500, // Enough to buy a Gold Pack or bid on the Transfer Market right away!
    trainingPoints: 5, // Starter training points; earn more from Wins & Draws!
    formation: '4-3-3',
    clubPlayers,
    activeSquad,
    unopenedPacks: ['gold', 'silver'],
    transferMarket: generateInitialMarket(rng),
    futWins: 0,
    futLosses: 0,
    futDraws: 0,
  };
}

export function buildClubFromUltimateTeam(ut: UltimateTeamState): RetroClub {
  const playerMap = new Map(ut.clubPlayers.map((p) => [p.instanceId, getEffectiveCard(p)]));
  const lineup: PlayerCard[] = ut.activeSquad.map(
    (id, idx) => sanitizePlayerCard(playerMap.get(id) ?? ALL_PLAYER_CARDS[idx]),
  );
  const ovr = calculateTeamRating(lineup);
  const att = calculateTeamRating(lineup.slice(8, 11));
  const mid = calculateTeamRating(lineup.slice(5, 8));
  const def = calculateTeamRating(lineup.slice(0, 5));

  return {
    id: 'fut_user_club',
    name: ut.clubName || 'Golden Era XI',
    shortCode: (ut.clubName || 'FUT').slice(0, 3).toUpperCase(),
    league: 'Premier League',
    eraSeason: '2014/15',
    ovr,
    att,
    mid,
    def,
    primaryColor: '#d4af37',
    secondaryColor: '#0f172a',
    shortsColor: '#0f172a',
    socksColor: '#d4af37',
    formation: ut.formation,
    players: lineup,
  };
}

// ================= TOURNAMENT BRACKET LOGIC =================

export function createTournamentBracket(
  name: string,
  userClubId: string,
  rng: () => number = Math.random,
): TournamentState {
  const others = RETRO_CLUBS.filter((c) => c.id !== userClubId).sort(() => rng() - 0.5).slice(0, 7);
  const participants = [userClubId, ...others.map((c) => c.id)];

  // 4 Quarterfinal matches (round 0)
  const matches: TournamentMatch[] = [];
  for (let i = 0; i < 4; i++) {
    matches.push({
      id: `qf_${i}`,
      round: 0,
      homeClubId: participants[i * 2],
      awayClubId: participants[i * 2 + 1],
      played: false,
    });
  }

  return {
    id: `tourn_${Date.now()}`,
    name,
    userClubId,
    currentRound: 0,
    eliminated: false,
    matches,
  };
}

export function advanceTournamentRound(
  tournament: TournamentState,
  userMatchId: string,
  userHomeGoals: number,
  userAwayGoals: number,
  rng: () => number = Math.random,
): TournamentState {
  const clubMap = new Map(RETRO_CLUBS.map((c) => [c.id, c]));
  const updatedMatches = tournament.matches.map((m) => ({ ...m }));

  // Resolve all matches in currentRound
  const roundMatches = updatedMatches.filter((m) => m.round === tournament.currentRound);
  const roundWinners: string[] = [];
  let userEliminated = tournament.eliminated;

  for (const m of roundMatches) {
    if (m.id === userMatchId) {
      let hg = userHomeGoals;
      let ag = userAwayGoals;
      // Tiebreaker simulation (penalties) if knockout draw
      if (hg === ag) {
        if (rng() > 0.45) hg += 1;
        else ag += 1;
      }
      m.homeGoals = hg;
      m.awayGoals = ag;
      m.winnerId = hg > ag ? m.homeClubId : m.awayClubId;
      m.played = true;
      if (m.winnerId !== tournament.userClubId) {
        userEliminated = true;
      }
      roundWinners.push(m.winnerId);
    } else if (!m.played) {
      const homeOvr = clubMap.get(m.homeClubId)?.ovr ?? 84;
      const awayOvr = clubMap.get(m.awayClubId)?.ovr ?? 84;
      const homeEdge = (homeOvr - awayOvr) * 0.06;
      let hg = Math.max(0, Math.round(1.2 + homeEdge + (rng() - 0.35) * 2.2));
      let ag = Math.max(0, Math.round(1.1 - homeEdge + (rng() - 0.35) * 2.2));
      if (hg === ag) {
        if (rng() + homeEdge * 0.2 > 0.5) hg += 1;
        else ag += 1;
      }
      m.homeGoals = hg;
      m.awayGoals = ag;
      m.winnerId = hg > ag ? m.homeClubId : m.awayClubId;
      m.played = true;
      roundWinners.push(m.winnerId);
    } else if (m.winnerId) {
      roundWinners.push(m.winnerId);
    }
  }

  const nextRound = tournament.currentRound + 1;
  let championId = tournament.championId;

  if (nextRound <= 2 && roundWinners.length >= 2) {
    const prefix = nextRound === 1 ? 'sf' : 'final';
    for (let i = 0; i < roundWinners.length; i += 2) {
      updatedMatches.push({
        id: `${prefix}_${i / 2}`,
        round: nextRound,
        homeClubId: roundWinners[i],
        awayClubId: roundWinners[i + 1],
        played: false,
      });
    }
  } else if (nextRound === 3 && roundWinners.length === 1) {
    championId = roundWinners[0];
  }

  return {
    ...tournament,
    currentRound: nextRound,
    eliminated: userEliminated,
    championId,
    matches: updatedMatches,
  };
}
