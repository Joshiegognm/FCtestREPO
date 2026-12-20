export type LeagueName =
  | 'Premier League'
  | 'La Liga'
  | 'Bundesliga'
  | 'Serie A'
  | 'Ligue 1'
  | 'Global Legends';

export type EraSeason =
  | '1965/66'
  | '1967/68'
  | '1970/71'
  | '1973/74'
  | '1981/82'
  | '1984/85'
  | '1986/87'
  | '1987/88'
  | '1989/90'
  | '1990/91'
  | '1993/94'
  | '1994/95'
  | '1997/98'
  | '2001/02'
  | '2002/03'
  | '2003/04'
  | '2005/06'
  | '2008/09'
  | '2009/10'
  | '2010/11'
  | '2011/12'
  | '2012/13'
  | '2013/14'
  | '2014/15'
  | '2015/16'
  | '2016/17'
  | '2020/21'
  | '2021/22'
  | '2022/23'
  | '2023/24'
  | '2024/25'
  | '2025/26';

export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'FWD';

export type SpecificPosition =
  | 'GK'
  | 'LB'
  | 'CB'
  | 'RB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LW'
  | 'RW'
  | 'ST';

export type CardRarity =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'totw'
  | 'icon'
  | 'tots'
  | 'ucl_hero'
  | 'record_breaker'
  | 'fut_birthday'
  | 'iconics'
  | 'tropical_splash'
  | 'ballon_dor';

export type PackEventId = 'iconics' | 'tropical_splash' | 'ballon_dor';

export type PlayStyleId =
  | 'finesse'
  | 'blitz_curler'
  | 'powershot'
  | 'rapid'
  | 'tikitaka'
  | 'technical'
  | 'bruiser'
  | 'trivela'
  | 'deadball'
  | 'intercept'
  | 'quickstep'
  | 'relentless'
  | 'far_reach'
  | 'footwork'
  | 'rush_out'
  | 'deflector'
  | 'silk_touch'
  | 'field_general'
  | 'aerial_threat'
  | 'joga_bonito'
  | 'island_engine'
  | 'shadow_hunt';

export type PlayStyleTier = 'silver' | 'gold' | 'gold_plus';

export interface PlayerPlayStyle {
  id: PlayStyleId;
  tier: PlayStyleTier;
}

export type FormationName = '4-3-3' | '4-2-3-1' | '4-4-2' | '4-1-2-1-2';

export interface PlayerStats {
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  phy: number;
}

export interface PlayerAppearance {
  skinTone: string;
  hairColor: string;
  hairStyle: 'short' | 'buzz' | 'afro' | 'slick' | 'long';
  bootColor: string;
}

export type PreferredFoot = 'left' | 'right' | 'both';

export interface PlayerCard {
  id: string;
  name: string;
  shortName: string;
  position: SpecificPosition;
  posGroup: PositionGroup;
  nationality: string;
  nationCode: string;
  league: LeagueName;
  clubName: string;
  clubShort: string;
  eraSeason: EraSeason;
  ovr: number;
  stats: PlayerStats;
  rarity: CardRarity;
  skillMoves: number; // 1-5
  weakFoot: number; // 1-5
  preferredFoot?: PreferredFoot;
  basePrice: number;
  jerseyNumber: number;
  appearance: PlayerAppearance;
  eventId?: PackEventId;
  eventCategory?: 'ATT' | 'MID' | 'DEF';
  eventEdition?: 'young' | 'prime';
  awardYears?: number[];
  careerAwardYears?: number[];
  awardCategory?: 'men' | 'women';
  playstyles?: PlayerPlayStyle[];
  level?: number;
}

export interface RetroClub {
  id: string;
  name: string;
  shortCode: string;
  league: LeagueName;
  eraSeason: EraSeason;
  ovr: number;
  att: number;
  mid: number;
  def: number;
  primaryColor: string;
  secondaryColor: string;
  shortsColor: string;
  socksColor: string;
  formation: FormationName;
  players: PlayerCard[]; // 11 starters in formation order (0 = GK ... 10 = FWD)
}

export interface OwnedPlayer {
  instanceId: string;
  card: PlayerCard;
  acquiredAt: number;
  goalsScored: number;
  matchesPlayed: number;
  level: number; // 0..40 (every 5 levels = +1 OVR)
  statUpgrades: PlayerStats;
  playstyles: PlayerPlayStyle[];
}

export interface MarketListing {
  listingId: string;
  card: PlayerCard;
  buyNowPrice: number;
  currentBid: number;
  sellerName: string;
  isUserListing?: boolean;
  instanceId?: string;
  expiresInMin: number;
}

export type PackType =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'mega'
  | 'legend'
  | 'event_ucl'
  | 'event_tots'
  | 'event_festival'
  | 'event_iconics'
  | 'event_tropical_splash'
  | 'event_ballon_dor';

export interface PackDefinition {
  id: PackType;
  name: string;
  subtitle: string;
  cost: number;
  cardCount: number;
  guaranteedMinOvr: number;
  accentColor: string;
  isEvent?: boolean;
  badgeText?: string;
  eventTheme?: PackEventId;
}

export type TpPackType = 'tp_academy' | 'tp_mastery' | 'tp_champions';

export interface TpPackDefinition {
  id: TpPackType;
  name: string;
  subtitle: string;
  cost: number;
  minTp: number;
  maxTp: number;
  accentColor: string;
  badgeText: string;
}

export interface KeyBindings {
  moveUp: string;
  moveDown: string;
  moveLeft: string;
  moveRight: string;
  sprint: string;
  pass: string;
  throughBall: string;
  shoot: string;
  lobCross: string;
  tackle: string;
  switchPlayer: string;
  skillStepover: string;
  skillRoulette: string;
  skillElastico: string;
  skillBallRoll: string;
  finesseMod: string;
  powerShotMod: string;
  mouseMoveEnabled: boolean;
  mouseAimEnabled: boolean;
  mouseClickPassShoot: boolean;
}

export type CameraPreset = 'tele' | 'broadcast' | 'dynamic' | 'pro';

export type SkillMoveType = 'stepover' | 'roulette' | 'elastico' | 'ballroll';

export type AppScreen =
  | 'title'
  | 'match_setup'
  | 'tournaments'
  | 'ultimate_team'
  | 'controls'
  | 'walkout'
  | 'playing'
  | 'paused'
  | 'gameover';

export type MatchMode = 'kickoff' | 'tournament' | 'ultimate_team';
export type StadiumId = 'classic' | 'allianz_arena';
export type MatchWeather = 'sunny' | 'rain' | 'snow';

export interface MatchConfig {
  mode: MatchMode;
  homeClub: RetroClub;
  awayClub: RetroClub;
  difficulty: 'semi-pro' | 'professional' | 'world-class';
  halfDurationSec: number; // real-time seconds per half (e.g. 90s = 45m game clock)
  tournamentMatchId?: string;
  eventId?: 'ballon_dor_masterclass';
  eventPlayerCardId?: string;
  weather?: MatchWeather;
  stadiumId?: StadiumId;
}

export interface MatchStats {
  homeGoals: number;
  awayGoals: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homePossessionTicks: number;
  awayPossessionTicks: number;
  homeTackles: number;
  awayTackles: number;
  goalScorers: Array<{
    team: 'home' | 'away';
    playerName: string;
    minute: number;
  }>;
}

export interface TournamentMatch {
  id: string;
  round: number; // 0 = QF, 1 = SF, 2 = Final
  homeClubId: string;
  awayClubId: string;
  homeGoals?: number;
  awayGoals?: number;
  winnerId?: string;
  played: boolean;
}

export interface TournamentState {
  id: string;
  name: string;
  userClubId: string;
  currentRound: number; // 0..2, 3 = finished
  eliminated: boolean;
  championId?: string;
  matches: TournamentMatch[];
}

export interface BallonDorRunProgress {
  matchesPlayed: number;
  wins: number;
  goals: number;
  shotsOnTarget: number;
  claimedQuests: string[];
}

export interface UltimateTeamState {
  clubName: string;
  coins: number;
  trainingPoints: number;
  formation: FormationName;
  clubPlayers: OwnedPlayer[];
  activeSquad: string[]; // length 11 array of OwnedPlayer.instanceId
  unopenedPacks: PackType[];
  transferMarket: MarketListing[];
  futWins: number;
  futLosses: number;
  futDraws: number;
  ballonDorRunProgress?: Record<string, BallonDorRunProgress>;
}
