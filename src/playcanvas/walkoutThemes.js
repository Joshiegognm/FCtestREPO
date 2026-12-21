// Theme registry for the 7-theme pack walkout and tunnel sequence.
// This module has no engine imports so tests and UI can read it cheaply.

export const WALKOUT_THEME_ORDER = [
  'UCL_HERO',
  'FUT_BIRTHDAY',
  'TOTS_CHAMPIONS_VAULT',
  'ICONICS_THREE_GENERATIONS',
  'TROPICAL_SPLASH_JOGA_BONITO',
  'BALLON_DOR_MASTERCLASS',
  'DEFAULT_STANDARD',
];

/**
 * Every theme fully describes the tunnel arch style, materials, lighting,
 * particles, floor, blast door, card frame and card backing artwork.
 * @type {Record<string, any>}
 */
export const WALKOUT_THEMES = {
  UCL_HERO: {
    id: 'UCL_HERO',
    label: 'UCL Hero',
    chip: 'UCL HERO',
    sky: '#060B28',
    floor: '#07090D',
    runway: '#0a1740',
    primary: '#00D4FF',
    secondary: '#4B1D95',
    accent: '#E8F1FF',
    fogColor: '#060B28',
    fogDensity: 0.011,
    ambient: [0.12, 0.17, 0.34],
    directional: { color: '#cfe6ff', intensity: 0.75 },
    arch: {
      kind: 'star', glow: '#00D4FF', glowAlt: '#7c5cff', glowIntensity: 2.2,
      metal: '#22305a', metalGloss: 0.78, metalness: 0.85, twist: 0.22, scale: 1, bend: 0.35,
    },
    particles: { kind: 'star', colors: ['#00D4FF', '#E8F1FF', '#7c5cff'], count: 44, speed: 0.9 },
    card: { rim: '#dfe7fb', rim2: '#2447a8', inner: '#060B28', glow: '#00D4FF', backdrop: 'nebula', emblem: 'starball' },
    vaultDoor: false,
  },
  FUT_BIRTHDAY: {
    id: 'FUT_BIRTHDAY',
    label: 'FUT Birthday',
    chip: 'FUT BIRTHDAY',
    sky: '#260a22',
    floor: '#120716',
    runway: '#2c1036',
    primary: '#FF1E8E',
    secondary: '#00F5D4',
    accent: '#FEE440',
    fogColor: '#2a0d28',
    fogDensity: 0.009,
    ambient: [0.26, 0.14, 0.26],
    directional: { color: '#ffe6fb', intensity: 0.8 },
    arch: {
      kind: 'hoop', glow: '#FF1E8E', glowAlt: '#00F5D4', glowIntensity: 2.0,
      metal: '#2b1235', metalGloss: 0.72, metalness: 0.45, twist: -0.2, scale: 1.04, bend: 0.55,
    },
    particles: { kind: 'ribbon', colors: ['#FF1E8E', '#00F5D4', '#FEE440', '#ffffff'], count: 48, speed: 1.25 },
    card: { rim: '#ffffff', rim2: '#FF1E8E', inner: '#1b0720', glow: '#00F5D4', backdrop: 'popart', emblem: 'crown' },
    vaultDoor: false,
  },
  TOTS_CHAMPIONS_VAULT: {
    id: 'TOTS_CHAMPIONS_VAULT',
    label: 'TOTS Vault',
    chip: 'TOTS VAULT',
    sky: '#0A0B0E',
    floor: '#070809',
    runway: '#121006',
    primary: '#FFD700',
    secondary: '#0D2B6B',
    accent: '#F5E6C8',
    fogColor: '#0b0906',
    fogDensity: 0.010,
    ambient: [0.22, 0.17, 0.08],
    directional: { color: '#ffe3a0', intensity: 0.85 },
    arch: {
      kind: 'gear', glow: '#FFD700', glowAlt: '#0D2B6B', glowIntensity: 1.8,
      metal: '#c9a64a', metalGloss: 0.85, metalness: 0.95, twist: 0.1, scale: 1, bend: 0.0,
    },
    particles: { kind: 'dust', colors: ['#FFD700', '#F5E6C8', '#B8860B'], count: 42, speed: 0.45 },
    card: { rim: '#FFD700', rim2: '#8a6a1e', inner: '#0D2B6B', glow: '#FFD700', backdrop: 'vault', emblem: 'gears' },
    vaultDoor: true,
  },
  ICONICS_THREE_GENERATIONS: {
    id: 'ICONICS_THREE_GENERATIONS',
    label: 'Iconics · 3 Generations',
    chip: 'ICONICS',
    sky: '#2b2620',
    floor: '#1b1712',
    runway: '#2a2318',
    primary: '#D4AF37',
    secondary: '#8C6239',
    accent: '#F7F5F0',
    fogColor: '#2a241c',
    fogDensity: 0.007,
    ambient: [0.28, 0.25, 0.2],
    directional: { color: '#fff2d2', intensity: 1.0 },
    arch: {
      kind: 'column', glow: '#FFFDF7', glowAlt: '#D4AF37', glowIntensity: 1.6,
      metal: '#e9e2d2', metalGloss: 0.32, metalness: 0.08, twist: 0.0, scale: 1, bend: 0.0,
    },
    particles: { kind: 'petal', colors: ['#D4AF37', '#F7F5F0', '#8C6239'], count: 34, speed: 0.5 },
    card: { rim: '#D4AF37', rim2: '#f7f5f0', inner: '#f7f5f0', glow: '#FFFDF7', backdrop: 'marble', emblem: 'laurel' },
    vaultDoor: false,
  },
  TROPICAL_SPLASH_JOGA_BONITO: {
    id: 'TROPICAL_SPLASH_JOGA_BONITO',
    label: 'Tropical Splash',
    chip: 'JOGA BONITO',
    sky: '#0b3b47',
    floor: '#0d5a52',
    runway: '#0c6f6a',
    primary: '#FF6B00',
    secondary: '#00C853',
    accent: '#00B8D4',
    fogColor: '#0d4a50',
    fogDensity: 0.008,
    ambient: [0.2, 0.28, 0.26],
    directional: { color: '#ffe0a8', intensity: 1.05 },
    arch: {
      kind: 'wave', glow: '#FFD600', glowAlt: '#00B8D4', glowIntensity: 1.7,
      metal: '#0f8c8a', metalGloss: 0.8, metalness: 0.6, twist: 0.12, scale: 1, bend: 0.9,
    },
    particles: { kind: 'droplet', colors: ['#00B8D4', '#FF6B00', '#FFD600', '#00C853'], count: 42, speed: 0.8 },
    card: { rim: '#00B8D4', rim2: '#FF6B00', inner: '#063846', glow: '#FFD600', backdrop: 'wave', emblem: 'sunburst' },
    vaultDoor: false,
  },
  BALLON_DOR_MASTERCLASS: {
    id: 'BALLON_DOR_MASTERCLASS',
    label: 'Ballon d’Or',
    chip: 'BALLON D’OR',
    sky: '#0a0806',
    floor: '#050507',
    runway: '#3a0a0f',
    primary: '#FFCF40',
    secondary: '#B8860B',
    accent: '#FFF8E7',
    fogColor: '#0c0906',
    fogDensity: 0.009,
    ambient: [0.2, 0.16, 0.1],
    directional: { color: '#ffe9b8', intensity: 0.9 },
    arch: {
      kind: 'deco', glow: '#FFCF40', glowAlt: '#B8860B', glowIntensity: 1.9,
      metal: '#0c0b0a', metalGloss: 0.95, metalness: 0.6, twist: 0.0, scale: 1, bend: 0.0,
    },
    particles: { kind: 'foil', colors: ['#FFCF40', '#B8860B', '#FFF8E7'], count: 38, speed: 0.5 },
    card: { rim: '#FFCF40', rim2: '#050507', inner: '#07060a', glow: '#FFCF40', backdrop: 'deco', emblem: 'trophy' },
    vaultDoor: false,
  },
  DEFAULT_STANDARD: {
    id: 'DEFAULT_STANDARD',
    label: 'Standard',
    chip: 'STANDARD',
    sky: '#1b2128',
    floor: '#1E242B',
    runway: '#262d35',
    primary: '#EAECEF',
    secondary: '#95A5A6',
    accent: '#2ECC71',
    fogColor: '#1c232b',
    fogDensity: 0.008,
    ambient: [0.24, 0.26, 0.28],
    directional: { color: '#f2f6fb', intensity: 0.9 },
    arch: {
      kind: 'portal', glow: '#EAECEF', glowAlt: '#2ECC71', glowIntensity: 1.0,
      metal: '#3a4149', metalGloss: 0.35, metalness: 0.35, twist: 0.0, scale: 1, bend: 0.0,
    },
    particles: { kind: 'smoke', colors: ['#EAECEF', '#ffffff'], count: 22, speed: 0.4 },
    card: { rim: '#95A5A6', rim2: '#1E242B', inner: '#1E242B', glow: '#EAECEF', backdrop: 'classic', emblem: 'classic' },
    vaultDoor: false,
  },
};

const THEME_ALIASES = {
  ucl_hero: 'UCL_HERO',
  ucl: 'UCL_HERO',
  fut_birthday: 'FUT_BIRTHDAY',
  festival: 'FUT_BIRTHDAY',
  event_festival: 'FUT_BIRTHDAY',
  tots: 'TOTS_CHAMPIONS_VAULT',
  tots_champions_vault: 'TOTS_CHAMPIONS_VAULT',
  event_tots: 'TOTS_CHAMPIONS_VAULT',
  iconics: 'ICONICS_THREE_GENERATIONS',
  iconics_three_generations: 'ICONICS_THREE_GENERATIONS',
  event_iconics: 'ICONICS_THREE_GENERATIONS',
  icon: 'ICONICS_THREE_GENERATIONS',
  tropical_splash: 'TROPICAL_SPLASH_JOGA_BONITO',
  tropical_splash_joga_bonito: 'TROPICAL_SPLASH_JOGA_BONITO',
  event_tropical_splash: 'TROPICAL_SPLASH_JOGA_BONITO',
  ballon_dor: 'BALLON_DOR_MASTERCLASS',
  ballon_dor_masterclass: 'BALLON_DOR_MASTERCLASS',
  event_ballon_dor: 'BALLON_DOR_MASTERCLASS',
  default: 'DEFAULT_STANDARD',
  default_standard: 'DEFAULT_STANDARD',
  standard: 'DEFAULT_STANDARD',
};

const themeKey = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/** Theme id for a pack event, card event id or card rarity. Always returns one of the 7 themes. */
export function resolveWalkoutThemeId(eventTheme, rarity) {
  for (const candidate of [eventTheme, rarity]) {
    const key = themeKey(candidate);
    if (!key) continue;
    if (WALKOUT_THEMES[String(candidate)]) return String(candidate);
    const mapped = THEME_ALIASES[key];
    if (mapped) return mapped;
  }
  return 'DEFAULT_STANDARD';
}

/** Theme definition for a pack event, card event id or card rarity. */
export function resolveWalkoutTheme(eventTheme, rarity) {
  return WALKOUT_THEMES[resolveWalkoutThemeId(eventTheme, rarity)];
}
