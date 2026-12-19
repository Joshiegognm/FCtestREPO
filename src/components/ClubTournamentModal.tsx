import React, { useMemo, useState } from 'react';
import { CloudRain, Flame, Snowflake, Sun, Trophy, X } from 'lucide-react';
import { RETRO_CLUBS } from '../data/retroDatabase';
import { applyBotOverdriveClub, createTournamentBracket, WEATHER_OPTIONS } from '../engine/gameLogic';
import {
  EraSeason,
  LeagueName,
  MatchConfig,
  MatchWeather,
  RetroClub,
  StadiumId,
  TournamentState,
} from '../types/game';

interface ClubTournamentModalProps {
  initialTab: 'kickoff' | 'tournaments';
  tournament: TournamentState | null;
  weather: MatchWeather;
  onChangeWeather: (weather: MatchWeather) => void;
  stadiumId: StadiumId;
  onChangeStadium: (stadium: StadiumId) => void;
  onUpdateTournament: (t: TournamentState | null) => void;
  onStartMatch: (config: MatchConfig) => void;
  onClose: () => void;
}

const LEAGUES: Array<'All' | LeagueName> = [
  'All',
  'Premier League',
  'La Liga',
  'Bundesliga',
  'Serie A',
  'Ligue 1',
];

const ERAS: Array<'All' | EraSeason> = [
  'All',
  '2008/09',
  '2009/10',
  '2010/11',
  '2011/12',
  '2012/13',
  '2013/14',
  '2014/15',
  '2015/16',
  '2016/17',
];

const TOURNAMENT_PRESETS = [
  { name: 'Champions Retro Cup (2008–17)', reward: '15,000 Coins + Rare Mega Pack' },
  { name: 'Golden Era Super League', reward: '10,000 Coins + Premium Gold Pack' },
  { name: 'Classic European Masters', reward: '25,000 Coins + Legend Icon Pack' },
];

export const ClubTournamentModal: React.FC<ClubTournamentModalProps> = ({
  initialTab,
  tournament,
  weather,
  onChangeWeather,
  stadiumId,
  onChangeStadium,
  onUpdateTournament,
  onStartMatch,
  onClose,
}) => {
  const [tab, setTab] = useState<'kickoff' | 'tournaments'>(initialTab);
  const [leagueFilter, setLeagueFilter] = useState<'All' | LeagueName>('All');
  const [eraFilter, setEraFilter] = useState<'All' | EraSeason>('All');
  const [pickSide, setPickSide] = useState<'home' | 'away'>('home');
  const [homeClub, setHomeClub] = useState<RetroClub>(
    RETRO_CLUBS.find((c) => c.id === 'fcb_1011') ?? RETRO_CLUBS[0],
  );
  const [awayClub, setAwayClub] = useState<RetroClub>(
    RETRO_CLUBS.find((c) => c.id === 'rma_1112') ?? RETRO_CLUBS[1],
  );
  const [difficulty, setDifficulty] = useState<MatchConfig['difficulty']>('professional');
  const [overdriveAway, setOverdriveAway] = useState<boolean>(false);
  const [halfDurationSec, setHalfDurationSec] = useState<number>(90);
  const [selectedTournName, setSelectedTournName] = useState<string>(TOURNAMENT_PRESETS[0].name);
  const [selectedTournClubId, setSelectedTournClubId] = useState<string>(RETRO_CLUBS[0].id);

  const filteredClubs = useMemo(() => {
    return RETRO_CLUBS.filter((c) => {
      if (leagueFilter !== 'All' && c.league !== leagueFilter) return false;
      if (eraFilter !== 'All' && c.eraSeason !== eraFilter) return false;
      return true;
    });
  }, [leagueFilter, eraFilter]);

  const clubMap = useMemo(() => new Map(RETRO_CLUBS.map((c) => [c.id, c])), []);

  const nextUserTournamentMatch = useMemo(() => {
    if (!tournament || tournament.eliminated || tournament.currentRound > 2) return null;
    return (
      tournament.matches.find(
        (m) =>
          m.round === tournament.currentRound &&
          !m.played &&
          (m.homeClubId === tournament.userClubId || m.awayClubId === tournament.userClubId),
      ) ?? null
    );
  }, [tournament]);

  return (
    <div className="fc23-dialog-backdrop fixed inset-0 z-30 flex items-center justify-center bg-[#090d16]/90 p-4">
      <div className="fc23-dialog anim-modal w-full max-w-6xl h-[90vh] bg-slate-900 border border-slate-700 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 gap-6">
          <div className="flex items-center gap-6">
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white whitespace-nowrap">
              2008–2017 Retro Clubs
            </h2>
            <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setTab('kickoff')}
                className={`px-4 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'kickoff'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Kick Off Match
              </button>
              <button
                type="button"
                onClick={() => setTab('tournaments')}
                className={`px-4 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'tournaments'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Classic Tournaments
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 p-1">
            <span className="px-2 text-[9px] font-bold uppercase tracking-wider text-slate-500">Venue</span>
            <button type="button" aria-pressed={stadiumId === 'classic'} data-testid="setup-stadium-classic"
              onClick={() => onChangeStadium('classic')}
              className={`rounded px-2.5 py-1.5 text-[9px] font-extrabold uppercase ${stadiumId === 'classic' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}>FC Stadium</button>
            <button type="button" aria-pressed={stadiumId === 'allianz_arena'} data-testid="setup-stadium-allianz"
              onClick={() => onChangeStadium('allianz_arena')}
              className={`rounded px-2.5 py-1.5 text-[9px] font-extrabold uppercase ${stadiumId === 'allianz_arena' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}>Allianz Arena</button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close club selector"
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {tab === 'kickoff' ? (
          <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* Left/Center Club Browser */}
            <div className="lg:col-span-7 flex flex-col border-r border-slate-800 overflow-hidden">
              {/* League & Season Filters */}
              <div className="p-4 border-b border-slate-800 space-y-2.5 bg-slate-950/40">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {LEAGUES.map((lg) => (
                    <button
                      key={lg}
                      type="button"
                      onClick={() => setLeagueFilter(lg)}
                      className={`px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                        leagueFilter === lg
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {lg}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Assigning:</span>
                    <button
                      type="button"
                      onClick={() => setPickSide('home')}
                      className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                        pickSide === 'home'
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Home ({homeClub.shortCode})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickSide('away')}
                      className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                        pickSide === 'away'
                          ? 'bg-rose-500 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Away ({awayClub.shortCode})
                    </button>
                  </div>

                  <select
                    aria-label="Filter by season era"
                    value={eraFilter}
                    onChange={(e) => setEraFilter(e.target.value as 'All' | EraSeason)}
                    className="bg-slate-800 border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-200"
                  >
                    {ERAS.map((er) => (
                      <option key={er} value={er}>
                        {er === 'All' ? 'All Seasons (08–17)' : er}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Club Grid */}
              <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 content-start">
                {filteredClubs.map((club) => {
                  const isHome = club.id === homeClub.id;
                  const isAway = club.id === awayClub.id;
                  return (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => {
                        if (pickSide === 'home') setHomeClub(club);
                        else setAwayClub(club);
                      }}
                      className={`flex items-center justify-between p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        isHome
                          ? 'bg-sky-950/60 border-sky-400'
                          : isAway
                            ? 'bg-rose-950/60 border-rose-400'
                            : 'bg-slate-950/50 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-md border border-white/20 shrink-0 flex items-center justify-center font-display text-sm font-extrabold"
                          style={{
                            backgroundColor: club.primaryColor,
                            color: club.secondaryColor,
                          }}
                        >
                          {club.shortCode}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{club.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {club.league} · {club.formation}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <div className="font-mono-tabular text-lg font-extrabold text-amber-400">
                          {club.ovr}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono-tabular">
                          {isHome ? 'HOME' : isAway ? 'AWAY' : `${club.att}/${club.mid}/${club.def}`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Matchup Preview, Starting XI & Launch */}
            <div className="lg:col-span-5 flex flex-col justify-between p-5 bg-slate-950/40 overflow-y-auto">
              <div>
                {/* Matchup Header */}
                <div className="grid grid-cols-3 items-center text-center bg-slate-900 border border-slate-800 rounded-xl p-4 mb-4">
                  <div>
                    <div
                      className="w-12 h-12 mx-auto rounded-lg border border-white/20 flex items-center justify-center font-display text-lg font-extrabold"
                      style={{ backgroundColor: homeClub.primaryColor, color: homeClub.secondaryColor }}
                    >
                      {homeClub.shortCode}
                    </div>
                    <div className="text-sm font-bold text-white mt-1.5 truncate">{homeClub.name}</div>
                    <div className="text-xs font-mono-tabular text-amber-400">OVR {homeClub.ovr}</div>
                  </div>

                  <div className="font-display text-2xl font-extrabold text-slate-500">VS</div>

                  <div>
                    <div
                      className="w-12 h-12 mx-auto rounded-lg border border-white/20 flex items-center justify-center font-display text-lg font-extrabold"
                      style={{ backgroundColor: awayClub.primaryColor, color: awayClub.secondaryColor }}
                    >
                      {awayClub.shortCode}
                    </div>
                    <div className="text-sm font-bold text-white mt-1.5 truncate">{awayClub.name}</div>
                    <div className="text-xs font-mono-tabular text-amber-400">OVR {awayClub.ovr}</div>
                  </div>
                </div>

                {/* Key Retro Stars Preview */}
                <div className="mb-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    {homeClub.name} Key Stars ({homeClub.formation})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {homeClub.players
                      .slice()
                      .sort((a, b) => b.ovr - a.ovr)
                      .slice(0, 6)
                      .map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between bg-slate-900/90 border border-slate-800 rounded px-2.5 py-1.5 text-xs"
                        >
                          <span className="text-slate-200 truncate">{p.shortName}</span>
                          <span className="font-mono-tabular font-bold text-amber-400 ml-2">
                            {p.position} {p.ovr}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Match Settings */}
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">AI Difficulty</label>
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value as MatchConfig['difficulty'])}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-semibold text-white"
                    >
                      <option value="semi-pro">Semi-Pro</option>
                      <option value="professional">Professional</option>
                      <option value="world-class">World Class</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Match Length</label>
                    <select
                      value={halfDurationSec}
                      onChange={(e) => setHalfDurationSec(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-semibold text-white"
                    >
                      <option value={45}>Fast (1.5 min)</option>
                      <option value={90}>Standard (3 min)</option>
                      <option value={150}>Classic (5 min)</option>
                    </select>
                  </div>
                </div>


                <div className="mt-3 mb-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-slate-400">Weather</span>
                    <span className="text-[11px] font-medium text-sky-300">
                      {WEATHER_OPTIONS.find((option) => option.id === weather)?.shortDesc}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Match weather">
                    {WEATHER_OPTIONS.map((option) => {
                      const active = weather === option.id;
                      const Icon = option.id === 'rain' ? CloudRain : option.id === 'snow' ? Snowflake : Sun;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`weather-option-${option.id}`}
                          onClick={() => onChangeWeather(option.id)}
                          className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider cursor-pointer transition-all ${
                            active
                              ? option.id === 'sunny'
                                ? 'bg-amber-400/20 border-amber-400 text-amber-200 shadow-sm'
                                : option.id === 'rain'
                                  ? 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-sm'
                                  : 'bg-cyan-100/20 border-cyan-200 text-white shadow-sm'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                          }`}
                        >
                          <Icon className={`w-3.5 h-3.5 ${
                            option.id === 'sunny' ? 'text-amber-300'
                              : option.id === 'rain' ? 'text-sky-300' : 'text-cyan-200'
                          }`} />
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3 mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Match venue</span>
                    <span className="text-[10px] font-mono-tabular text-amber-300">STADIUM SELECT</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Choose match stadium">
                    <button type="button" role="radio" aria-checked={stadiumId === 'classic'} onClick={() => onChangeStadium('classic')}
                      className={`rounded-lg border p-3 text-left transition-colors ${stadiumId === 'classic' ? 'border-amber-400 bg-amber-400/10' : 'border-slate-700 bg-slate-900 hover:border-slate-500'}`}>
                      <div className="text-sm font-extrabold text-white">FC Stadium</div>
                      <div className="mt-1 text-[10px] text-slate-400">Classic generated venue</div>
                      <div className={`mt-2 text-[10px] font-bold uppercase ${stadiumId === 'classic' ? 'text-amber-300' : 'text-slate-500'}`}>{stadiumId === 'classic' ? 'Selected' : 'Select venue'}</div>
                    </button>
                    <button type="button" role="radio" aria-checked={stadiumId === 'allianz_arena'} onClick={() => onChangeStadium('allianz_arena')}
                      className={`rounded-lg border p-3 text-left transition-colors ${stadiumId === 'allianz_arena' ? 'border-amber-400 bg-amber-400/10' : 'border-slate-700 bg-slate-900 hover:border-slate-500'}`}>
                      <div className="text-sm font-extrabold text-white">Allianz Arena</div>
                      <div className="mt-1 text-[10px] text-slate-400">Imported stadium model · Munich</div>
                      <div className={`mt-2 text-[10px] font-bold uppercase ${stadiumId === 'allianz_arena' ? 'text-amber-300' : 'text-slate-500'}`}>{stadiumId === 'allianz_arena' ? 'Selected' : 'Select venue'}</div>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setOverdriveAway((v) => !v)}
                  className={`w-full mb-4 px-3 py-2 rounded-lg border text-xs font-extrabold uppercase tracking-wider flex items-center justify-between cursor-pointer transition-colors ${
                    overdriveAway
                      ? 'bg-rose-950/80 border-rose-400 text-rose-100'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-rose-400" />
                    Away Bot 100+ Overdrive (104 OVR &amp; PlayStyle++)
                  </span>
                  <span className={overdriveAway ? 'text-amber-300' : 'text-slate-500'}>
                    {overdriveAway ? 'ACTIVE' : 'OFF'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  onStartMatch({
                    mode: 'kickoff',
                    homeClub,
                    awayClub: overdriveAway ? applyBotOverdriveClub(awayClub, 104) : awayClub,
                    difficulty: overdriveAway ? 'world-class' : difficulty,
                    halfDurationSec,
                    weather,
                    stadiumId,
                  })
                }
                className="w-full py-3.5 px-6 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-2xl font-extrabold uppercase tracking-wider cursor-pointer transition-transform hover:-translate-y-0.5"
              >
                Kick Off Match
              </button>
            </div>
          </div>
        ) : (
          /* CLASSIC TOURNAMENTS TAB */
          <div className="flex-1 overflow-y-auto p-6">
            {!tournament ? (
              <div className="max-w-3xl mx-auto space-y-6">
                <div>
                  <h3 className="font-display text-2xl font-bold text-white uppercase">
                    Enter Classic Knockout Cup
                  </h3>
                  <p className="text-sm text-slate-400 mt-1">
                    Win 3 knockout rounds (Quarterfinals, Semifinals, Final) against iconic 2008–2017 clubs to lift the trophy and earn Ultimate Team coins &amp; packs.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {TOURNAMENT_PRESETS.map((tp) => (
                    <button
                      key={tp.name}
                      type="button"
                      onClick={() => setSelectedTournName(tp.name)}
                      className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                        selectedTournName === tp.name
                          ? 'bg-amber-400/10 border-amber-400 text-white'
                          : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <Trophy className="w-6 h-6 text-amber-400 mb-2" />
                      <div className="font-bold text-sm">{tp.name}</div>
                      <div className="text-xs text-emerald-400 mt-1">{tp.reward}</div>
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Select Your Retro Club
                  </label>
                  <select
                    value={selectedTournClubId}
                    onChange={(e) => setSelectedTournClubId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-3 text-sm font-semibold text-white"
                  >
                    {RETRO_CLUBS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.league} · OVR {c.ovr})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const created = createTournamentBracket(selectedTournName, selectedTournClubId);
                    onUpdateTournament(created);
                  }}
                  className="px-6 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-extrabold uppercase tracking-wider cursor-pointer"
                >
                  Generate Knockout Bracket
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-center justify-between flex-wrap gap-4 pb-4 border-b border-slate-800">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                      Active Tournament · {clubMap.get(tournament.userClubId)?.name}
                    </div>
                    <h3 className="font-display text-3xl font-extrabold text-white uppercase">
                      {tournament.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-3">
                    {nextUserTournamentMatch && (
                      <button
                        type="button"
                        onClick={() => {
                          const hClub = clubMap.get(nextUserTournamentMatch.homeClubId) ?? RETRO_CLUBS[0];
                          const aClub = clubMap.get(nextUserTournamentMatch.awayClubId) ?? RETRO_CLUBS[1];
                          const userIsHome = hClub.id === tournament.userClubId;
                          onStartMatch({
                            mode: 'tournament',
                            homeClub: userIsHome ? hClub : aClub,
                            awayClub: userIsHome ? aClub : hClub,
                            difficulty,
                            halfDurationSec: 75,
                            tournamentMatchId: nextUserTournamentMatch.id,
                            weather,
                          });
                        }}
                        className="px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-lg font-extrabold uppercase tracking-wider cursor-pointer"
                      >
                        Play Next Tie
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onUpdateTournament(null)}
                      className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      New Tournament
                    </button>
                  </div>
                </div>

                {tournament.championId && (
                  <div className="bg-amber-400/15 border border-amber-400 rounded-xl p-5 flex items-center gap-4">
                    <Trophy className="w-10 h-10 text-amber-400 shrink-0" />
                    <div>
                      <div className="font-display text-2xl font-extrabold text-amber-300 uppercase">
                        Champions: {clubMap.get(tournament.championId)?.name}
                      </div>
                      <div className="text-sm text-slate-200">
                        {tournament.championId === tournament.userClubId
                          ? 'Congratulations! Trophy secured and +15,000 Ultimate Team Coins awarded.'
                          : 'Tournament complete. Start a new bracket to challenge for the cup.'}
                      </div>
                    </div>
                  </div>
                )}

                {tournament.eliminated && !tournament.championId && (
                  <div className="bg-rose-950/50 border border-rose-500/60 rounded-xl p-4 text-sm text-rose-200">
                    Your club was eliminated from the knockout bracket. Start a new tournament to try again.
                  </div>
                )}

                {/* Bracket Rounds */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {[
                    { round: 0, title: 'Quarterfinals' },
                    { round: 1, title: 'Semifinals' },
                    { round: 2, title: 'Final' },
                  ].map((col) => {
                    const matches = tournament.matches.filter((m) => m.round === col.round);
                    return (
                      <div key={col.round} className="space-y-3">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          {col.title}
                        </div>
                        {matches.length === 0 ? (
                          <div className="border border-dashed border-slate-800 rounded-lg p-4 text-xs text-slate-500">
                            Awaiting previous round
                          </div>
                        ) : (
                          matches.map((m) => {
                            const h = clubMap.get(m.homeClubId);
                            const a = clubMap.get(m.awayClubId);
                            const involvesUser =
                              m.homeClubId === tournament.userClubId ||
                              m.awayClubId === tournament.userClubId;
                            return (
                              <div
                                key={m.id}
                                className={`rounded-lg border p-3 space-y-2 ${
                                  involvesUser
                                    ? 'bg-slate-800/80 border-amber-400/70'
                                    : 'bg-slate-950/60 border-slate-800'
                                }`}
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span
                                    className={`font-semibold ${
                                      m.winnerId === m.homeClubId ? 'text-amber-300' : 'text-slate-200'
                                    }`}
                                  >
                                    {h?.name ?? m.homeClubId}
                                  </span>
                                  <span className="font-mono-tabular font-bold text-white">
                                    {m.played ? m.homeGoals : '-'}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                  <span
                                    className={`font-semibold ${
                                      m.winnerId === m.awayClubId ? 'text-amber-300' : 'text-slate-200'
                                    }`}
                                  >
                                    {a?.name ?? m.awayClubId}
                                  </span>
                                  <span className="font-mono-tabular font-bold text-white">
                                    {m.played ? m.awayGoals : '-'}
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
