import type { RetroClub } from '../types/game';

/**
 * Kit registry: one shirt / shorts / socks / trim definition for every team
 * that appears in the game, so match players and pack-walkout card portraits
 * always wear the right kit.
 *
 * Pattern tokens match the procedural kit parts in src/playcanvas/player-body.js:
 *   plain    - solid shirt with trim collar and cuffs
 *   stripes  - vertical stripes
 *   sash     - diagonal sash
 *   chest    - horizontal chest band + trimmed sleeve cuffs
 *   shoulder - coloured shoulder panels
 *   side     - side panels
 */
export type KitPattern = 'plain' | 'stripes' | 'sash' | 'chest' | 'shoulder' | 'side';

export interface TeamKit {
  id: string;
  name: string;
  short: string;
  shirt: string;
  trim: string;
  shorts: string;
  socks: string;
  pattern: KitPattern;
}

interface KitDefinition extends TeamKit {
  aliases?: string[];
}

/** Retro clubs (Premier League, La Liga, Bundesliga, Serie A, Ligue 1 and the two bot XIs). */
const RETRO_KITS: KitDefinition[] = [
  // Premier League
  { id: 'mun', name: 'Manchester Utd', short: 'MUN', shirt: '#b91c1c', trim: '#ffffff', shorts: '#ffffff', socks: '#111827', pattern: 'shoulder', aliases: ['Manchester United', 'Man Utd', 'Man United'] },
  { id: 'che', name: 'Chelsea FC', short: 'CHE', shirt: '#1d4ed8', trim: '#ffffff', shorts: '#1d4ed8', socks: '#ffffff', pattern: 'shoulder', aliases: ['Chelsea'] },
  { id: 'ars', name: 'Arsenal', short: 'ARS', shirt: '#dc2626', trim: '#ffffff', shorts: '#ffffff', socks: '#dc2626', pattern: 'shoulder' },
  { id: 'mci', name: 'Man City', short: 'MCI', shirt: '#38bdf8', trim: '#ffffff', shorts: '#ffffff', socks: '#38bdf8', pattern: 'side', aliases: ['Manchester City'] },
  { id: 'liv', name: 'Liverpool', short: 'LIV', shirt: '#dc2626', trim: '#facc15', shorts: '#dc2626', socks: '#dc2626', pattern: 'side' },
  { id: 'lei', name: 'Leicester', short: 'LEI', shirt: '#1e40af', trim: '#facc15', shorts: '#1e40af', socks: '#1e40af', pattern: 'chest', aliases: ['Leicester City'] },
  { id: 'tot', name: 'Tottenham', short: 'TOT', shirt: '#f8fafc', trim: '#1e293b', shorts: '#1e293b', socks: '#f8fafc', pattern: 'side', aliases: ['Tottenham Hotspur'] },
  // La Liga
  { id: 'bar', name: 'FC Barcelona', short: 'BAR', shirt: '#991b1b', trim: '#1d4ed8', shorts: '#1d4ed8', socks: '#991b1b', pattern: 'stripes', aliases: ['Barcelona', 'Barça', 'Barca', 'FCB Barcelona'] },
  { id: 'rma', name: 'Real Madrid', short: 'RMA', shirt: '#ffffff', trim: '#d4af37', shorts: '#ffffff', socks: '#ffffff', pattern: 'shoulder' },
  { id: 'atm', name: 'Atlético Madrid', short: 'ATM', shirt: '#dc2626', trim: '#ffffff', shorts: '#1d4ed8', socks: '#dc2626', pattern: 'stripes', aliases: ['Atletico Madrid', 'Atletico de Madrid'] },
  // Bundesliga
  { id: 'bay', name: 'Bayern Munich', short: 'BAY', shirt: '#dc2626', trim: '#ffffff', shorts: '#dc2626', socks: '#dc2626', pattern: 'shoulder', aliases: ['Bayern München', 'Bayern Munchen', 'FC Bayern', 'FC Bayern München'] },
  { id: 'bvb', name: 'Dortmund', short: 'BVB', shirt: '#facc15', trim: '#111827', shorts: '#111827', socks: '#facc15', pattern: 'chest', aliases: ['Borussia Dortmund'] },
  // Serie A
  { id: 'int', name: 'Inter Milan', short: 'INT', shirt: '#1d4ed8', trim: '#0f172a', shorts: '#0f172a', socks: '#0f172a', pattern: 'stripes', aliases: ['Inter', 'Internazionale'] },
  { id: 'mil', name: 'AC Milan', short: 'MIL', shirt: '#b91c1c', trim: '#0f172a', shorts: '#ffffff', socks: '#0f172a', pattern: 'stripes', aliases: ['Milan'] },
  { id: 'juv', name: 'Juventus', short: 'JUV', shirt: '#ffffff', trim: '#0f172a', shorts: '#ffffff', socks: '#ffffff', pattern: 'stripes', aliases: ['Juve'] },
  { id: 'nap', name: 'Napoli', short: 'NAP', shirt: '#0284c7', trim: '#ffffff', shorts: '#ffffff', socks: '#0284c7', pattern: 'side', aliases: ['SSC Napoli'] },
  // Ligue 1
  { id: 'psg', name: 'Paris SG', short: 'PSG', shirt: '#0f172a', trim: '#dc2626', shorts: '#0f172a', socks: '#0f172a', pattern: 'chest', aliases: ['Paris Saint-Germain', 'Paris Saint Germain', 'PSG'] },
  { id: 'mon', name: 'AS Monaco', short: 'MON', shirt: '#dc2626', trim: '#ffffff', shorts: '#ffffff', socks: '#dc2626', pattern: 'sash', aliases: ['Monaco'] },
  { id: 'lyo', name: 'Olympique Lyon', short: 'OL', shirt: '#ffffff', trim: '#1d4ed8', shorts: '#ffffff', socks: '#1d4ed8', pattern: 'side', aliases: ['Lyon', 'Olympique Lyonnais'] },
  // Bot XIs (Overdrive / tournament opponents)
  { id: 'glx', name: 'Galacticos Legends XI', short: 'GLX', shirt: '#1e1b4b', trim: '#facc15', shorts: '#1e1b4b', socks: '#facc15', pattern: 'sash', aliases: ['Galacticos XI'] },
  { id: 'eas', name: 'European All-Stars', short: 'EAS', shirt: '#0f172a', trim: '#38bdf8', shorts: '#0f172a', socks: '#38bdf8', pattern: 'shoulder' },
];

/** Clubs that only appear on event cards (Iconics, Tropical Splash, silver/bronze and Ballon d'Or winners). */
const EVENT_KITS: KitDefinition[] = [
  // Event / legend squads
  { id: 'icn', name: 'Iconics XI', short: 'ICN', shirt: '#111114', trim: '#e4d1a0', shorts: '#111114', socks: '#111114', pattern: 'sash' },
  { id: 'ico', name: 'Golden Era Icons', short: 'ICO', shirt: '#f4efe2', trim: '#d4af37', shorts: '#f4efe2', socks: '#f4efe2', pattern: 'side' },
  { id: 'gei', name: 'Golden Era XI', short: 'GEI', shirt: '#d4af37', trim: '#0f172a', shorts: '#0f172a', socks: '#d4af37', pattern: 'sash' },
  // Tropical Splash
  { id: 'eve', name: 'Everton', short: 'EVE', shirt: '#1d4ed8', trim: '#ffffff', shorts: '#ffffff', socks: '#1d4ed8', pattern: 'plain' },
  { id: 'bet', name: 'Real Betis', short: 'BET', shirt: '#1c8a4b', trim: '#ffffff', shorts: '#ffffff', socks: '#1c8a4b', pattern: 'stripes' },
  { id: 'new', name: 'Newcastle United', short: 'NEW', shirt: '#111827', trim: '#ffffff', shorts: '#111827', socks: '#111827', pattern: 'stripes', aliases: ['Newcastle'] },
  { id: 'whu', name: 'West Ham United', short: 'WHU', shirt: '#7a263a', trim: '#38bdf8', shorts: '#ffffff', socks: '#7a263a', pattern: 'shoulder', aliases: ['West Ham'] },
  { id: 'b04', name: 'Bayer Leverkusen', short: 'B04', shirt: '#dc2626', trim: '#111827', shorts: '#111827', socks: '#dc2626', pattern: 'side', aliases: ['Leverkusen'] },
  { id: 'fen', name: 'Fenerbahce', short: 'FEN', shirt: '#facc15', trim: '#0f172a', shorts: '#0f172a', socks: '#facc15', pattern: 'stripes', aliases: ['Fenerbahçe'] },
  { id: 'shu', name: 'Sheffield United', short: 'SHU', shirt: '#d21e2b', trim: '#ffffff', shorts: '#111827', socks: '#d21e2b', pattern: 'stripes' },
  // Lower-league and historic clubs on silver / bronze / Iconics cards
  { id: 'sun', name: 'Sunderland', short: 'SUN', shirt: '#d21e2b', trim: '#ffffff', shorts: '#111827', socks: '#d21e2b', pattern: 'stripes' },
  { id: 'blk', name: 'Blackburn', short: 'BLK', shirt: '#1d4ed8', trim: '#ffffff', shorts: '#ffffff', socks: '#1d4ed8', pattern: 'shoulder', aliases: ['Blackburn Rovers'] },
  { id: 'fra', name: 'Frankfurt', short: 'FRA', shirt: '#111827', trim: '#dc2626', shorts: '#111827', socks: '#111827', pattern: 'sash', aliases: ['Eintracht Frankfurt'] },
  { id: 'aux', name: 'Auxerre', short: 'AUX', shirt: '#ffffff', trim: '#dc2626', shorts: '#1d4ed8', socks: '#ffffff', pattern: 'shoulder', aliases: ['AJ Auxerre'] },
  // Ballon d'Or Masterclass clubs
  { id: 'ajx', name: 'Ajax', short: 'AJA', shirt: '#ffffff', trim: '#d2122e', shorts: '#ffffff', socks: '#d2122e', pattern: 'chest', aliases: ['AFC Ajax', 'AJX'] },
  { id: 'san', name: 'Santos', short: 'SAN', shirt: '#ffffff', trim: '#111827', shorts: '#ffffff', socks: '#ffffff', pattern: 'sash', aliases: ['Santos FC'] },
  { id: 'psv', name: 'PSV Eindhoven', short: 'PSV', shirt: '#dc2626', trim: '#ffffff', shorts: '#111827', socks: '#dc2626', pattern: 'shoulder', aliases: ['PSV'] },
  { id: 'bor', name: 'Bordeaux', short: 'BOR', shirt: '#0b1f4b', trim: '#ffffff', shorts: '#ffffff', socks: '#0b1f4b', pattern: 'chest', aliases: ['Girondins de Bordeaux'] },
  { id: 'rom', name: 'AS Roma', short: 'ROM', shirt: '#8e1b2e', trim: '#f0a12b', shorts: '#ffffff', socks: '#8e1b2e', pattern: 'shoulder', aliases: ['Roma'] },
  { id: 'dyn_kyiv', name: 'Dynamo Kyiv', short: 'DYN', shirt: '#ffffff', trim: '#1d4ed8', shorts: '#1d4ed8', socks: '#ffffff', pattern: 'side', aliases: ['Dynamo Kiev', 'FC Dynamo Kyiv'] },
  { id: 'dyn_moscow', name: 'Dynamo Moscow', short: 'DYN', shirt: '#ffffff', trim: '#1d4ed8', shorts: '#1d4ed8', socks: '#1d4ed8', pattern: 'chest', aliases: ['FC Dynamo Moscow'] },
  { id: 'ben', name: 'Benfica', short: 'BEN', shirt: '#dc2626', trim: '#ffffff', shorts: '#ffffff', socks: '#dc2626', pattern: 'plain', aliases: ['SL Benfica'] },
  { id: 'om', name: 'Marseille', short: 'OM', shirt: '#ffffff', trim: '#38bdf8', shorts: '#ffffff', socks: '#ffffff', pattern: 'side', aliases: ['Olympique Marseille', 'Olympique de Marseille'] },
  { id: 'hsv', name: 'Hamburg', short: 'HSV', shirt: '#ffffff', trim: '#dc2626', shorts: '#1d4ed8', socks: '#1d4ed8', pattern: 'shoulder', aliases: ['Hamburger SV'] },
  { id: 'bmg', name: 'Borussia Mönchengladbach', short: 'BMG', shirt: '#ffffff', trim: '#111827', shorts: '#111827', socks: '#ffffff', pattern: 'plain', aliases: ['Borussia Monchengladbach', 'Monchengladbach'] },
  { id: 'ftc', name: 'Ferencváros', short: 'FTC', shirt: '#15803d', trim: '#ffffff', shorts: '#ffffff', socks: '#15803d', pattern: 'chest', aliases: ['Ferencvaros'] },
  { id: 'duk', name: 'Dukla Praha', short: 'DUK', shirt: '#facc15', trim: '#dc2626', shorts: '#dc2626', socks: '#facc15', pattern: 'plain', aliases: ['Dukla Prague'] },
  { id: 'rei', name: 'OL Reign', short: 'REI', shirt: '#14213d', trim: '#e11d48', shorts: '#14213d', socks: '#14213d', pattern: 'sash' },
  { id: 'bfc', name: 'Blackpool', short: 'BFC', shirt: '#ff6b00', trim: '#ffffff', shorts: '#ffffff', socks: '#ff6b00', pattern: 'plain' },
];

export const TEAM_KITS: TeamKit[] = [...RETRO_KITS, ...EVENT_KITS].map(({ aliases: _aliases, ...kit }) => kit);

/** Lowercase, accent-free team name without a season suffix ("11/12") or boost suffix ("(100+)"). */
export function normalizeTeamName(name: unknown): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s*\(\d+\+?\)\s*$/, '')
    .replace(/\s+\d{2}\s*\/\s*\d{2}\s*$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const nameIndex = new Map<string, TeamKit>();
const shortIndex = new Map<string, TeamKit>();

for (const kit of [...RETRO_KITS, ...EVENT_KITS]) {
  const { aliases, ...clean } = kit;
  nameIndex.set(normalizeTeamName(kit.name), clean);
  for (const alias of aliases || []) nameIndex.set(normalizeTeamName(alias), clean);
}
// Short codes are a fallback only: some clubs share a code (DYN, FCB), so a
// full name always wins and a shared code keeps the first registered team.
for (const kit of [...RETRO_KITS, ...EVENT_KITS]) {
  const { aliases: _aliases, ...clean } = kit;
  const code = normalizeTeamName(kit.short);
  if (code && !shortIndex.has(code)) shortIndex.set(code, clean);
}

const PALETTE: Array<Omit<TeamKit, 'id' | 'name' | 'short'>> = [
  { shirt: '#b91c1c', trim: '#ffffff', shorts: '#ffffff', socks: '#b91c1c', pattern: 'plain' },
  { shirt: '#1d4ed8', trim: '#ffffff', shorts: '#ffffff', socks: '#1d4ed8', pattern: 'plain' },
  { shirt: '#ffffff', trim: '#111827', shorts: '#111827', socks: '#ffffff', pattern: 'shoulder' },
  { shirt: '#facc15', trim: '#111827', shorts: '#111827', socks: '#facc15', pattern: 'sash' },
  { shirt: '#0f172a', trim: '#38bdf8', shorts: '#0f172a', socks: '#38bdf8', pattern: 'stripes' },
  { shirt: '#15803d', trim: '#ffffff', shorts: '#ffffff', socks: '#15803d', pattern: 'side' },
  { shirt: '#7c3aed', trim: '#facc15', shorts: '#1e1b4b', socks: '#facc15', pattern: 'chest' },
  { shirt: '#0e7490', trim: '#ffffff', shorts: '#0f172a', socks: '#0e7490', pattern: 'shoulder' },
];
const PATTERNS: KitPattern[] = ['plain', 'stripes', 'sash', 'chest', 'shoulder', 'side'];
const generatedKits = new Map<string, TeamKit>();

function hashString(value: string): number {
  let hash = 7;
  for (let i = 0; i < value.length; i += 1) hash = (Math.imul(hash, 31) + value.charCodeAt(i)) >>> 0;
  return hash;
}

/** Deterministic kit for a team that has no registry entry yet, so no team is ever left without colours. */
function buildFallbackKit(name: string, short: string): TeamKit {
  const cleanName = String(name || 'Unknown Club').replace(/\s*\(\d+\+?\)\s*$/, '').trim();
  const key = normalizeTeamName(cleanName) || 'unknown club';
  const cached = generatedKits.get(key);
  if (cached) return cached;
  const hash = hashString(key);
  const base = PALETTE[hash % PALETTE.length];
  const kit: TeamKit = {
    id: 'gen_' + (short || cleanName.slice(0, 3)).toLowerCase(),
    name: cleanName,
    short: String(short || cleanName.slice(0, 3)).toUpperCase(),
    shirt: base.shirt,
    trim: base.trim,
    shorts: base.shorts,
    socks: base.socks,
    pattern: PATTERNS[(hash >>> 5) % PATTERNS.length],
  };
  generatedKits.set(key, kit);
  return kit;
}

/** Registry lookup by full team name, alias or short code. Returns null when the team has no authored kit. */
export function findTeamKit(teamName: unknown, shortCode?: unknown): TeamKit | null {
  const name = normalizeTeamName(teamName);
  if (name && nameIndex.has(name)) return nameIndex.get(name)!;
  const code = normalizeTeamName(shortCode);
  if (code && shortIndex.has(code)) return shortIndex.get(code)!;
  if (name && shortIndex.has(name)) return shortIndex.get(name)!;
  return null;
}

/** Kit for any team name or card club. Always returns a kit: registry first, generated kit otherwise. */
export function getTeamKit(teamName: unknown, shortCode?: unknown): TeamKit {
  return findTeamKit(teamName, shortCode) || buildFallbackKit(String(teamName || ''), String(shortCode || ''));
}

/**
 * Kit for a match club. Authored clubs use their registry kit; custom clubs
 * (Ultimate Team, Overdrive bots, edited colours) keep the colours on the club.
 */
export function getClubKit(club: Partial<RetroClub> | null | undefined): TeamKit {
  const authored = findTeamKit(club?.name, club?.shortCode || club?.id);
  const fallback = authored || buildFallbackKit(String(club?.name || 'Club'), String(club?.shortCode || ''));
  if (!club?.primaryColor) return fallback;
  // A match club can carry season-specific shades and custom overrides, so its
  // own colours win; the registry supplies the pattern (and any missing colour).
  const hash = hashString(normalizeTeamName(club.name || club.id || 'club'));
  return {
    ...fallback,
    id: String(club.id || fallback.id),
    shirt: club.primaryColor,
    trim: club.secondaryColor || fallback.trim,
    shorts: club.shortsColor || club.secondaryColor || fallback.shorts,
    socks: club.socksColor || club.secondaryColor || club.primaryColor,
    pattern: authored ? authored.pattern : PATTERNS[(hash >>> 5) % PATTERNS.length],
  };
}
