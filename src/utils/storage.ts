import {
  createStarterUltimateTeam,
  DEFAULT_KEYBINDINGS,
} from '../engine/gameLogic';
import {
  CameraPreset,
  KeyBindings,
  TournamentState,
  UltimateTeamState,
} from '../types/game';

const KEYS = {
  KEYBINDINGS: 'gefc_keybindings_v2',
  ULTIMATE_TEAM: 'gefc_fut_v1',
  TOURNAMENT: 'gefc_tournament_v1',
  CAMERA: 'gefc_camera_v1',
  MUTED: 'gefc_muted_v1',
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
    return {
      ...parsed,
      trainingPoints: typeof parsed.trainingPoints === 'number' ? parsed.trainingPoints : 5,
      clubPlayers: parsed.clubPlayers.map((p) => ({
        ...p,
        level: typeof p.level === 'number' ? p.level : 0,
        statUpgrades: p.statUpgrades ?? { pac: 0, sho: 0, pas: 0, dri: 0, def: 0, phy: 0 },
        playstyles: Array.isArray(p.playstyles) ? p.playstyles : [],
      })),
    };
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
