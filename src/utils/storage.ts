import {
  createStarterUltimateTeam,
  DEFAULT_KEYBINDINGS,
  sanitizePlayerCard,
} from '../engine/gameLogic';
import {
  CameraPreset,
  KeyBindings,
  MatchWeather,
  StadiumId,
  TournamentState,
  UltimateTeamState,
} from '../types/game';

const KEYS = {
  KEYBINDINGS: 'gefc_keybindings_v2',
  ULTIMATE_TEAM: 'gefc_fut_v1',
  TOURNAMENT: 'gefc_tournament_v1',
  CAMERA: 'gefc_camera_v1',
  MUTED: 'gefc_muted_v1',
  WEATHER: 'gefc_weather_v1',
  STADIUM: 'gefc_stadium_v1',
};

export function loadKeyBindings(): KeyBindings {
  try {
    const raw = localStorage.getItem(KEYS.KEYBINDINGS);
    if (!raw) return { ...DEFAULT_KEYBINDINGS };
    return { ...DEFAULT_KEYBINDINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_KEYBINDINGS };
  }
}

export function saveKeyBindings(kb: KeyBindings): void {
  try {
    localStorage.setItem(KEYS.KEYBINDINGS, JSON.stringify(kb));
  } catch {
    // ignore storage quota errors
  }
}

export function loadUltimateTeam(): UltimateTeamState {
  try {
    const raw = localStorage.getItem(KEYS.ULTIMATE_TEAM);
    if (!raw) {
      const starter = createStarterUltimateTeam();
      saveUltimateTeam(starter);
      return starter;
    }
    const parsed = JSON.parse(raw) as UltimateTeamState;
    if (!parsed.clubPlayers || parsed.activeSquad?.length !== 11) {
      return createStarterUltimateTeam();
    }
    let changed = false;
    const clubPlayers = parsed.clubPlayers.map((player) => {
      const cleanCard = sanitizePlayerCard(player.card);
      if (cleanCard !== player.card) changed = true;
      return {
        ...player,
        card: cleanCard,
        level: typeof player.level === 'number' ? player.level : 0,
        statUpgrades: player.statUpgrades ?? { pac: 0, sho: 0, pas: 0, dri: 0, def: 0, phy: 0 },
        playstyles: Array.isArray(player.playstyles) ? player.playstyles : [],
      };
    });
    const transferMarket = Array.isArray(parsed.transferMarket)
      ? parsed.transferMarket.map((listing) => {
          const cleanCard = sanitizePlayerCard(listing.card);
          if (cleanCard !== listing.card) changed = true;
          return cleanCard === listing.card ? listing : { ...listing, card: cleanCard };
        })
      : [];
    const result: UltimateTeamState = {
      ...parsed,
      trainingPoints: typeof parsed.trainingPoints === 'number' ? parsed.trainingPoints : 5,
      clubPlayers,
      transferMarket,
    };
    if (changed) saveUltimateTeam(result);
    return result;
  } catch {
    return createStarterUltimateTeam();
  }
}

export function saveUltimateTeam(ut: UltimateTeamState): void {
  try {
    localStorage.setItem(KEYS.ULTIMATE_TEAM, JSON.stringify(ut));
  } catch {
    // ignore
  }
}

export function loadTournament(): TournamentState | null {
  try {
    const raw = localStorage.getItem(KEYS.TOURNAMENT);
    return raw ? (JSON.parse(raw) as TournamentState) : null;
  } catch {
    return null;
  }
}

export function saveTournament(t: TournamentState | null): void {
  try {
    if (!t) localStorage.removeItem(KEYS.TOURNAMENT);
    else localStorage.setItem(KEYS.TOURNAMENT, JSON.stringify(t));
  } catch {
    // ignore
  }
}

export function loadCameraPreset(): CameraPreset {
  try {
    const raw = localStorage.getItem(KEYS.CAMERA) as CameraPreset | null;
    if (raw === 'tele' || raw === 'broadcast' || raw === 'dynamic' || raw === 'pro') {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'tele';
}

export function saveCameraPreset(preset: CameraPreset): void {
  try {
    localStorage.setItem(KEYS.CAMERA, preset);
  } catch {
    // ignore
  }
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(KEYS.MUTED) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(KEYS.MUTED, muted ? '1' : '0');
  } catch {
    // ignore
  }
}


export function loadWeather(): MatchWeather {
  try {
    const raw = localStorage.getItem(KEYS.WEATHER) as MatchWeather | null;
    if (raw === 'sunny' || raw === 'rain' || raw === 'snow') return raw;
  } catch {
    // Ignore unavailable browser storage.
  }
  return 'sunny';
}

export function saveWeather(weather: MatchWeather): void {
  try {
    localStorage.setItem(KEYS.WEATHER, weather);
  } catch {
    // Ignore unavailable browser storage.
  }
}


export function loadStadium(): StadiumId {
  try {
    const raw = localStorage.getItem(KEYS.STADIUM);
    if (raw === 'classic' || raw === 'allianz_arena') return raw;
  } catch {
    // Ignore unavailable browser storage.
  }
  return 'classic';
}

export function saveStadium(stadium: StadiumId): void {
  try {
    localStorage.setItem(KEYS.STADIUM, stadium);
  } catch {
    // Ignore unavailable browser storage.
  }
}
