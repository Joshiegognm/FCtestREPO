import {
  EraSeason,
  LeagueName,
  PlayerAppearance,
  PlayerCard,
  PlayerPlayStyle,
  PositionGroup,
  RetroClub,
  SpecificPosition,
} from '../types/game';

const APPEARANCE_PRESETS: Record<string, PlayerAppearance> = {
  euroLight: { skinTone: '#f1c29b', hairColor: '#3b281e', hairStyle: 'short', bootColor: '#f43f5e' },
  mediterranean: { skinTone: '#dfa880', hairColor: '#1e1b18', hairStyle: 'slick', bootColor: '#38bdf8' },
  afroDark: { skinTone: '#6b4228', hairColor: '#141414', hairStyle: 'buzz', bootColor: '#facc15' },
  nordicBlonde: { skinTone: '#f5cfb0', hairColor: '#d4af37', hairStyle: 'short', bootColor: '#22c55e' },
  brazilian: { skinTone: '#c68858', hairColor: '#181412', hairStyle: 'short', bootColor: '#fb923c' },
  longHair: { skinTone: '#e8b994', hairColor: '#2b1d14', hairStyle: 'long', bootColor: '#e11d48' },
  afroTall: { skinTone: '#7a4b2c', hairColor: '#121212', hairStyle: 'afro', bootColor: '#38bdf8' },
};

const LEFT_FOOTED_NAMES = new Set([
  'angel di maria', 'arjen robben', 'david silva', 'diego maradona',
  'gareth bale', 'james rodriguez',
  'lionel messi', 'marcelo', 'mesut ozil', 'mohamed salah',
  'robin van persie', 'roberto carlos', 'ryan giggs', 'rivaldo',
  'stoichkov', 'recoba',
]);
const TWO_FOOTED_NAMES = new Set(['santi cazorla', 'ousmane dembele']);

function preferredFootFor(name: string): PlayerCard['preferredFoot'] {
  const normalized = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (TWO_FOOTED_NAMES.has(normalized)) return 'both';
  return LEFT_FOOTED_NAMES.has(normalized) ? 'left' : 'right';
}

function posGroupOf(pos: SpecificPosition): PositionGroup {
  if (pos === 'GK') return 'GK';
  if (pos === 'LB' || pos === 'CB' || pos === 'RB') return 'DEF';
  if (pos === 'CDM' || pos === 'CM' || pos === 'CAM') return 'MID';
  return 'FWD';
}

function makePlayer(
  id: string,
  name: string,
  position: SpecificPosition,
  nationCode: string,
  nationality: string,
  league: LeagueName,
  clubName: string,
  clubShort: string,
  eraSeason: EraSeason,
  ovr: number,
  stats: [number, number, number, number, number, number],
  jerseyNumber: number,
  appearanceKey: keyof typeof APPEARANCE_PRESETS,
  skillMoves = 3,
  rarityOverride?: PlayerCard['rarity'],
  playstylesOverride?: PlayerPlayStyle[],
): PlayerCard {
  const parts = name.split(' ');
  const shortName = parts.length > 1 ? parts[parts.length - 1] : name;
  const rarity: PlayerCard['rarity'] =
    rarityOverride ?? (ovr >= 75 ? 'gold' : ovr >= 65 ? 'silver' : 'bronze');
  const isEventRarity =
    rarity === 'tots' ||
    rarity === 'ucl_hero' ||
    rarity === 'record_breaker' ||
    rarity === 'fut_birthday' ||
    rarity === 'iconics' ||
    rarity === 'tropical_splash';
  const basePrice =
    rarity === 'icon'
      ? Math.round(120000 + (ovr - 85) * 45000)
      : isEventRarity
        ? Math.round(95000 + Math.max(0, ovr - 89) * 38000)
        : rarity === 'totw'
          ? Math.round(35000 + (ovr - 80) * 18000)
          : ovr >= 88
            ? Math.round(45000 + (ovr - 87) * 26000)
            : ovr >= 83
              ? Math.round(7500 + (ovr - 82) * 5500)
              : ovr >= 75
                ? Math.round(900 + (ovr - 74) * 550)
                : ovr >= 65
                  ? Math.round(350 + (ovr - 64) * 60)
                  : 200;
  const resolvedPlaystyles: PlayerPlayStyle[] | undefined =
    playstylesOverride ??
    (position === 'GK'
      ? ovr >= 100
        ? [
            { id: 'far_reach', tier: 'gold_plus' },
            { id: 'footwork', tier: 'gold_plus' },
            { id: 'rush_out', tier: 'gold' },
            { id: 'deflector', tier: 'gold' },
          ]
        : ovr >= 88
          ? [
              { id: 'far_reach', tier: 'gold' },
              { id: 'footwork', tier: 'silver' },
              { id: 'rush_out', tier: 'silver' },
            ]
          : ovr >= 84
            ? [
                { id: 'far_reach', tier: 'silver' },
                { id: 'deflector', tier: 'silver' },
              ]
            : undefined
      : undefined);

  return {
    id,
    name,
    shortName,
    position,
    posGroup: posGroupOf(position),
    nationality,
    nationCode,
    league,
    clubName,
    clubShort,
    eraSeason,
    ovr,
    stats: {
      pac: stats[0],
      sho: stats[1],
      pas: stats[2],
      dri: stats[3],
      def: stats[4],
      phy: stats[5],
    },
    rarity,
    skillMoves,
    weakFoot: ovr >= 90 ? 5 : ovr >= 86 ? 4 : 3,
    preferredFoot: preferredFootFor(name),
    basePrice,
    jerseyNumber,
    appearance: APPEARANCE_PRESETS[appearanceKey] || APPEARANCE_PRESETS.euroLight,
    ...(resolvedPlaystyles ? { playstyles: resolvedPlaystyles } : {}),
  };
}

function buildClub(
  id: string,
  name: string,
  shortCode: string,
  league: LeagueName,
  eraSeason: EraSeason,
  primaryColor: string,
  secondaryColor: string,
  shortsColor: string,
  socksColor: string,
  formation: RetroClub['formation'],
  specs: Array<[string, SpecificPosition, string, string, number, [number, number, number, number, number, number], number, keyof typeof APPEARANCE_PRESETS, number?]>,
): RetroClub {
  const players = specs.map((s, idx) =>
    makePlayer(
      `${id}_p${idx}`,
      s[0],
      s[1],
      s[2],
      s[3],
      league,
      name,
      shortCode,
      eraSeason,
      s[4],
      s[5],
      s[6],
      s[7],
      s[8] ?? (s[1] === 'LW' || s[1] === 'RW' || s[1] === 'CAM' || s[1] === 'ST' ? 4 : 3),
    ),
  );
  const att = Math.round(
    players.filter((p) => p.posGroup === 'FWD').reduce((a, b) => a + b.ovr, 0) /
      Math.max(1, players.filter((p) => p.posGroup === 'FWD').length),
  );
  const mid = Math.round(
    players.filter((p) => p.posGroup === 'MID').reduce((a, b) => a + b.ovr, 0) /
      Math.max(1, players.filter((p) => p.posGroup === 'MID').length),
  );
  const def = Math.round(
    players.filter((p) => p.posGroup === 'DEF' || p.posGroup === 'GK').reduce((a, b) => a + b.ovr, 0) /
      Math.max(1, players.filter((p) => p.posGroup === 'DEF' || p.posGroup === 'GK').length),
  );
  const ovr = Math.round((att + mid + def) / 3);

  return {
    id,
    name,
    shortCode,
    league,
    eraSeason,
    ovr,
    att,
    mid,
    def,
    primaryColor,
    secondaryColor,
    shortsColor,
    socksColor,
    formation,
    players,
  };
}

export const RETRO_CLUBS: RetroClub[] = [
  // ================= PREMIER LEAGUE (2008-2017) =================
  buildClub(
    'mun_0809',
    'Manchester Utd 08/09',
    'MUN',
    'Premier League',
    '2008/09',
    '#b91c1c',
    '#ffffff',
    '#ffffff',
    '#111827',
    '4-3-3',
    [
      ['Edwin van der Sar', 'GK', 'NED', 'Netherlands', 87, [85, 84, 82, 87, 50, 86], 1, 'euroLight', 1],
      ['Patrice Evra', 'LB', 'FRA', 'France', 85, [86, 62, 78, 82, 83, 81], 3, 'afroDark', 3],
      ['Nemanja Vidic', 'CB', 'SRB', 'Serbia', 89, [72, 54, 68, 65, 91, 91], 15, 'euroLight', 2],
      ['Rio Ferdinand', 'CB', 'ENG', 'England', 88, [78, 52, 76, 72, 89, 86], 5, 'brazilian', 2],
      ['Wes Brown', 'RB', 'ENG', 'England', 80, [77, 50, 71, 70, 82, 82], 6, 'brazilian', 2],
      ['Paul Scholes', 'CM', 'ENG', 'England', 86, [66, 85, 92, 82, 74, 78], 18, 'euroLight', 3],
      ['Michael Carrick', 'CDM', 'ENG', 'England', 83, [68, 72, 86, 78, 81, 79], 16, 'euroLight', 3],
      ['Ryan Giggs', 'CM', 'WAL', 'Wales', 85, [82, 79, 87, 87, 62, 72], 11, 'euroLight', 4],
      ['Cristiano Ronaldo', 'LW', 'POR', 'Portugal', 92, [94, 91, 83, 93, 42, 84], 7, 'mediterranean', 5],
      ['Wayne Rooney', 'ST', 'ENG', 'England', 90, [85, 90, 84, 86, 56, 89], 10, 'euroLight', 4],
      ['Carlos Tevez', 'RW', 'ARG', 'Argentina', 87, [85, 86, 79, 87, 52, 86], 32, 'mediterranean', 4],
    ],
  ),
  buildClub(
    'che_0910',
    'Chelsea FC 09/10',
    'CHE',
    'Premier League',
    '2009/10',
    '#1d4ed8',
    '#ffffff',
    '#1d4ed8',
    '#ffffff',
    '4-3-3',
    [
      ['Petr Cech', 'GK', 'CZE', 'Czechia', 87, [84, 83, 78, 86, 50, 86], 1, 'euroLight', 1],
      ['Ashley Cole', 'LB', 'ENG', 'England', 86, [86, 65, 79, 81, 85, 80], 3, 'afroDark', 3],
      ['John Terry', 'CB', 'ENG', 'England', 87, [65, 62, 75, 68, 90, 89], 26, 'euroLight', 2],
      ['Ricardo Carvalho', 'CB', 'POR', 'Portugal', 85, [76, 52, 74, 72, 88, 81], 6, 'mediterranean', 2],
      ['Branislav Ivanovic', 'RB', 'SRB', 'Serbia', 83, [76, 68, 73, 71, 84, 88], 2, 'euroLight', 2],
      ['Frank Lampard', 'CM', 'ENG', 'England', 88, [72, 89, 88, 82, 74, 82], 8, 'euroLight', 3],
      ['Michael Essien', 'CDM', 'GHA', 'Ghana', 86, [82, 80, 81, 80, 85, 90], 5, 'afroDark', 3],
      ['Michael Ballack', 'CM', 'GER', 'Germany', 85, [70, 84, 85, 79, 78, 86], 13, 'euroLight', 3],
      ['Florent Malouda', 'LW', 'FRA', 'France', 84, [84, 80, 82, 85, 58, 78], 15, 'afroDark', 4],
      ['Didier Drogba', 'ST', 'CIV', 'Ivory Coast', 88, [82, 89, 77, 82, 52, 93], 11, 'afroDark', 4],
      ['Nicolas Anelka', 'RW', 'FRA', 'France', 85, [87, 84, 77, 85, 42, 78], 39, 'afroDark', 4],
    ],
  ),
  buildClub(
    'ars_0809',
    'Arsenal 08/09',
    'ARS',
    'Premier League',
    '2008/09',
    '#dc2626',
    '#ffffff',
    '#ffffff',
    '#dc2626',
    '4-2-3-1',
    [
      ['Manuel Almunia', 'GK', 'ESP', 'Spain', 80, [78, 77, 74, 80, 45, 78], 1, 'nordicBlonde', 1],
      ['Gael Clichy', 'LB', 'FRA', 'France', 83, [90, 58, 76, 80, 80, 74], 22, 'brazilian', 3],
      ['William Gallas', 'CB', 'FRA', 'France', 84, [78, 55, 72, 70, 86, 83], 10, 'afroDark', 2],
      ['Kolo Toure', 'CB', 'CIV', 'Ivory Coast', 84, [81, 60, 72, 70, 85, 86], 5, 'afroDark', 2],
      ['Bacary Sagna', 'RB', 'FRA', 'France', 83, [83, 60, 75, 75, 83, 82], 3, 'afroDark', 2],
      ['Cesc Fabregas', 'CM', 'ESP', 'Spain', 88, [74, 81, 92, 86, 68, 73], 4, 'mediterranean', 4],
      ['Alex Song', 'CDM', 'CMR', 'Cameroon', 81, [75, 68, 80, 77, 81, 84], 17, 'afroDark', 3],
      ['Andrey Arshavin', 'LW', 'RUS', 'Russia', 85, [86, 82, 84, 89, 44, 66], 23, 'euroLight', 4],
      ['Samir Nasri', 'CAM', 'FRA', 'France', 84, [83, 78, 85, 88, 50, 68], 8, 'mediterranean', 4],
      ['Theo Walcott', 'RW', 'ENG', 'England', 82, [95, 77, 74, 83, 38, 66], 14, 'brazilian', 4],
      ['Robin van Persie', 'ST', 'NED', 'Netherlands', 87, [82, 89, 84, 87, 45, 77], 11, 'euroLight', 4],
    ],
  ),
  buildClub(
    'mci_1112',
    'Man City 11/12',
    'MCI',
    'Premier League',
    '2011/12',
    '#38bdf8',
    '#ffffff',
    '#ffffff',
    '#38bdf8',
    '4-2-3-1',
    [
      ['Joe Hart', 'GK', 'ENG', 'England', 85, [83, 82, 76, 85, 48, 83], 25, 'nordicBlonde', 1],
      ['Gael Clichy', 'LB', 'FRA', 'France', 82, [88, 58, 75, 79, 80, 74], 22, 'brazilian', 3],
      ['Vincent Kompany', 'CB', 'BEL', 'Belgium', 87, [77, 58, 75, 72, 89, 89], 4, 'afroDark', 2],
      ['Joleon Lescott', 'CB', 'ENG', 'England', 81, [71, 52, 68, 64, 83, 85], 6, 'afroDark', 2],
      ['Pablo Zabaleta', 'RB', 'ARG', 'Argentina', 82, [78, 64, 76, 76, 83, 83], 5, 'mediterranean', 3],
      ['Yaya Toure', 'CDM', 'CIV', 'Ivory Coast', 87, [79, 84, 86, 83, 81, 91], 42, 'afroDark', 4],
      ['Gareth Barry', 'CM', 'ENG', 'England', 82, [65, 74, 83, 76, 81, 80], 18, 'euroLight', 3],
      ['David Silva', 'CAM', 'ESP', 'Spain', 88, [80, 78, 90, 91, 48, 64], 21, 'mediterranean', 4],
      ['Samir Nasri', 'LW', 'FRA', 'France', 85, [83, 79, 86, 88, 49, 68], 19, 'mediterranean', 4],
      ['Mario Balotelli', 'RW', 'ITA', 'Italy', 84, [84, 86, 74, 84, 42, 84], 45, 'afroDark', 4],
      ['Sergio Aguero', 'ST', 'ARG', 'Argentina', 88, [89, 89, 78, 90, 38, 75], 16, 'mediterranean', 4],
    ],
  ),
  buildClub(
    'liv_1314',
    'Liverpool 13/14',
    'LIV',
    'Premier League',
    '2013/14',
    '#dc2626',
    '#facc15',
    '#dc2626',
    '#dc2626',
    '4-3-3',
    [
      ['Simon Mignolet', 'GK', 'BEL', 'Belgium', 82, [80, 79, 72, 83, 45, 80], 22, 'euroLight', 1],
      ['Jon Flanagan', 'LB', 'ENG', 'England', 76, [75, 55, 70, 71, 77, 77], 38, 'euroLight', 2],
      ['Martin Skrtel', 'CB', 'SVK', 'Slovakia', 82, [71, 56, 66, 62, 84, 86], 37, 'euroLight', 2],
      ['Mamadou Sakho', 'CB', 'FRA', 'France', 81, [74, 48, 70, 66, 83, 85], 17, 'afroDark', 2],
      ['Glen Johnson', 'RB', 'ENG', 'England', 80, [82, 68, 75, 78, 78, 77], 2, 'brazilian', 3],
      ['Steven Gerrard', 'CDM', 'ENG', 'England', 86, [72, 87, 90, 81, 77, 84], 8, 'euroLight', 3],
      ['Jordan Henderson', 'CM', 'ENG', 'England', 81, [77, 73, 82, 79, 77, 82], 14, 'euroLight', 3],
      ['Philippe Coutinho', 'CM', 'BRA', 'Brazil', 83, [83, 79, 84, 88, 46, 63], 10, 'brazilian', 4],
      ['Raheem Sterling', 'LW', 'ENG', 'England', 82, [92, 73, 74, 86, 44, 62], 31, 'afroDark', 4],
      ['Luis Suarez', 'ST', 'URU', 'Uruguay', 90, [86, 91, 83, 91, 48, 83], 7, 'mediterranean', 4],
      ['Daniel Sturridge', 'RW', 'ENG', 'England', 85, [89, 85, 74, 85, 38, 74], 15, 'afroDark', 4],
    ],
  ),
  buildClub(
    'lei_1516',
    'Leicester 15/16',
    'LEI',
    'Premier League',
    '2015/16',
    '#1e40af',
    '#facc15',
    '#1e40af',
    '#1e40af',
    '4-4-2',
    [
      ['Kasper Schmeichel', 'GK', 'DEN', 'Denmark', 82, [80, 79, 78, 83, 46, 81], 1, 'nordicBlonde', 1],
      ['Christian Fuchs', 'LB', 'AUT', 'Austria', 79, [76, 70, 80, 75, 78, 79], 28, 'euroLight', 3],
      ['Wes Morgan', 'CB', 'JAM', 'Jamaica', 80, [64, 48, 62, 58, 82, 88], 5, 'afroDark', 2],
      ['Robert Huth', 'CB', 'GER', 'Germany', 80, [60, 56, 63, 57, 83, 88], 6, 'euroLight', 2],
      ['Danny Simpson', 'RB', 'ENG', 'England', 77, [79, 54, 70, 72, 78, 76], 17, 'brazilian', 2],
      ['Marc Albrighton', 'CM', 'ENG', 'England', 78, [79, 71, 80, 78, 64, 72], 11, 'euroLight', 3],
      ['N\'Golo Kante', 'CDM', 'FRA', 'France', 85, [84, 65, 78, 81, 86, 85], 14, 'afroDark', 3],
      ['Danny Drinkwater', 'CM', 'ENG', 'England', 80, [72, 70, 82, 77, 77, 79], 4, 'euroLight', 3],
      ['Riyad Mahrez', 'RW', 'ALG', 'Algeria', 84, [86, 80, 82, 90, 40, 62], 26, 'mediterranean', 5],
      ['Jamie Vardy', 'ST', 'ENG', 'England', 84, [93, 84, 70, 80, 46, 81], 9, 'euroLight', 3],
      ['Shinji Okazaki', 'ST', 'JPN', 'Japan', 79, [80, 78, 72, 79, 55, 78], 20, 'mediterranean', 3],
    ],
  ),
  buildClub(
    'tot_1617',
    'Tottenham 16/17',
    'TOT',
    'Premier League',
    '2016/17',
    '#f8fafc',
    '#1e293b',
    '#1e293b',
    '#f8fafc',
    '4-2-3-1',
    [
      ['Hugo Lloris', 'GK', 'FRA', 'France', 88, [86, 84, 76, 89, 50, 84], 1, 'euroLight', 1],
      ['Danny Rose', 'LB', 'ENG', 'England', 82, [86, 65, 75, 79, 81, 80], 3, 'afroDark', 3],
      ['Jan Vertonghen', 'CB', 'BEL', 'Belgium', 85, [75, 64, 77, 75, 87, 83], 5, 'euroLight', 2],
      ['Toby Alderweireld', 'CB', 'BEL', 'Belgium', 86, [74, 62, 80, 73, 88, 84], 4, 'euroLight', 2],
      ['Kyle Walker', 'RB', 'ENG', 'England', 84, [92, 66, 76, 79, 81, 83], 2, 'brazilian', 3],
      ['Mousa Dembele', 'CM', 'BEL', 'Belgium', 84, [78, 72, 82, 88, 80, 87], 19, 'afroDark', 4],
      ['Victor Wanyama', 'CDM', 'KEN', 'Kenya', 81, [73, 68, 74, 73, 83, 89], 12, 'afroDark', 2],
      ['Christian Eriksen', 'CAM', 'DEN', 'Denmark', 86, [77, 82, 90, 86, 52, 68], 23, 'nordicBlonde', 4],
      ['Dele Alli', 'LW', 'ENG', 'England', 84, [80, 82, 80, 84, 66, 79], 20, 'brazilian', 4],
      ['Heung-Min Son', 'RW', 'KOR', 'South Korea', 84, [88, 85, 78, 85, 42, 73], 7, 'mediterranean', 4],
      ['Harry Kane', 'ST', 'ENG', 'England', 87, [76, 89, 80, 82, 48, 85], 10, 'nordicBlonde', 3],
    ],
  ),

  // ================= LA LIGA (2008-2017) =================
  buildClub(
    'fcb_1011',
    'FC Barcelona 10/11',
    'BAR',
    'La Liga',
    '2010/11',
    '#991b1b',
    '#1d4ed8',
    '#1d4ed8',
    '#991b1b',
    '4-3-3',
    [
      ['Victor Valdes', 'GK', 'ESP', 'Spain', 85, [83, 82, 80, 86, 48, 82], 1, 'mediterranean', 1],
      ['Eric Abidal', 'LB', 'FRA', 'France', 83, [82, 55, 76, 76, 84, 82], 22, 'afroDark', 2],
      ['Carles Puyol', 'CB', 'ESP', 'Spain', 88, [76, 56, 74, 70, 90, 89], 5, 'longHair', 2],
      ['Gerard Pique', 'CB', 'ESP', 'Spain', 87, [74, 62, 79, 75, 88, 86], 3, 'euroLight', 2],
      ['Dani Alves', 'RB', 'BRA', 'Brazil', 87, [89, 76, 84, 86, 80, 77], 2, 'brazilian', 4],
      ['Sergio Busquets', 'CDM', 'ESP', 'Spain', 85, [65, 66, 86, 82, 85, 82], 16, 'mediterranean', 3],
      ['Xavi Hernandez', 'CM', 'ESP', 'Spain', 92, [74, 78, 95, 91, 72, 72], 6, 'mediterranean', 4],
      ['Andres Iniesta', 'CM', 'ESP', 'Spain', 91, [80, 79, 92, 94, 64, 68], 8, 'euroLight', 4],
      ['David Villa', 'LW', 'ESP', 'Spain', 88, [86, 89, 81, 87, 40, 72], 7, 'mediterranean', 4],
      ['Lionel Messi', 'ST', 'ARG', 'Argentina', 94, [92, 93, 89, 96, 36, 68], 10, 'mediterranean', 5],
      ['Pedro Rodriguez', 'RW', 'ESP', 'Spain', 84, [87, 81, 79, 85, 45, 68], 17, 'mediterranean', 4],
    ],
  ),
  buildClub(
    'fcb_1415',
    'FC Barcelona 14/15',
    'BAR',
    'La Liga',
    '2014/15',
    '#b91c1c',
    '#1e40af',
    '#1e40af',
    '#b91c1c',
    '4-3-3',
    [
      ['Claudio Bravo', 'GK', 'CHI', 'Chile', 84, [82, 81, 80, 85, 46, 81], 13, 'mediterranean', 1],
      ['Jordi Alba', 'LB', 'ESP', 'Spain', 84, [92, 68, 80, 83, 80, 74], 18, 'mediterranean', 3],
      ['Javier Mascherano', 'CB', 'ARG', 'Argentina', 85, [76, 62, 79, 75, 87, 84], 14, 'mediterranean', 2],
      ['Gerard Pique', 'CB', 'ESP', 'Spain', 86, [72, 62, 78, 74, 88, 86], 3, 'euroLight', 2],
      ['Dani Alves', 'RB', 'BRA', 'Brazil', 85, [86, 74, 83, 85, 79, 76], 22, 'brazilian', 4],
      ['Sergio Busquets', 'CDM', 'ESP', 'Spain', 86, [62, 66, 87, 83, 86, 82], 5, 'mediterranean', 3],
      ['Ivan Rakitic', 'CM', 'CRO', 'Croatia', 85, [74, 83, 87, 82, 74, 78], 4, 'nordicBlonde', 3],
      ['Andres Iniesta', 'CM', 'ESP', 'Spain', 89, [78, 76, 90, 92, 62, 67], 8, 'euroLight', 4],
      ['Neymar Jr', 'LW', 'BRA', 'Brazil', 89, [91, 84, 81, 94, 36, 64], 11, 'brazilian', 5],
      ['Luis Suarez', 'ST', 'URU', 'Uruguay', 90, [84, 91, 82, 89, 48, 83], 9, 'mediterranean', 4],
      ['Lionel Messi', 'RW', 'ARG', 'Argentina', 94, [91, 93, 89, 96, 34, 67], 10, 'mediterranean', 5],
    ],
  ),
  buildClub(
    'rma_1112',
    'Real Madrid 11/12',
    'RMA',
    'La Liga',
    '2011/12',
    '#ffffff',
    '#d4af37',
    '#ffffff',
    '#ffffff',
    '4-2-3-1',
    [
      ['Iker Casillas', 'GK', 'ESP', 'Spain', 89, [88, 85, 78, 90, 50, 86], 1, 'mediterranean', 1],
      ['Marcelo', 'LB', 'BRA', 'Brazil', 84, [86, 73, 81, 88, 79, 78], 12, 'afroTall', 4],
      ['Sergio Ramos', 'CB', 'ESP', 'Spain', 88, [82, 68, 76, 76, 89, 87], 4, 'mediterranean', 3],
      ['Pepe', 'CB', 'POR', 'Portugal', 86, [80, 55, 70, 68, 88, 87], 3, 'mediterranean', 2],
      ['Alvaro Arbeloa', 'RB', 'ESP', 'Spain', 81, [77, 58, 74, 72, 82, 80], 17, 'mediterranean', 2],
      ['Xabi Alonso', 'CDM', 'ESP', 'Spain', 87, [65, 81, 91, 80, 82, 81], 14, 'euroLight', 3],
      ['Sami Khedira', 'CM', 'GER', 'Germany', 83, [74, 74, 79, 77, 83, 86], 6, 'mediterranean', 3],
      ['Mesut Ozil', 'CAM', 'GER', 'Germany', 87, [80, 77, 91, 89, 40, 64], 10, 'mediterranean', 4],
      ['Cristiano Ronaldo', 'LW', 'POR', 'Portugal', 93, [94, 93, 83, 92, 38, 85], 7, 'mediterranean', 5],
      ['Angel Di Maria', 'RW', 'ARG', 'Argentina', 86, [90, 79, 84, 88, 52, 68], 22, 'mediterranean', 4],
      ['Karim Benzema', 'ST', 'FRA', 'France', 86, [84, 86, 79, 85, 38, 79], 9, 'mediterranean', 4],
    ],
  ),
  buildClub(
    'rma_1617',
    'Real Madrid 16/17',
    'RMA',
    'La Liga',
    '2016/17',
    '#ffffff',
    '#6366f1',
    '#ffffff',
    '#ffffff',
    '4-3-3',
    [
      ['Keylor Navas', 'GK', 'CRC', 'Costa Rica', 86, [85, 82, 76, 87, 48, 83], 1, 'mediterranean', 1],
      ['Marcelo', 'LB', 'BRA', 'Brazil', 87, [84, 74, 84, 90, 80, 80], 12, 'afroTall', 5],
      ['Sergio Ramos', 'CB', 'ESP', 'Spain', 90, [79, 70, 77, 76, 90, 88], 4, 'mediterranean', 3],
      ['Raphael Varane', 'CB', 'FRA', 'France', 85, [85, 50, 72, 70, 86, 82], 5, 'brazilian', 2],
      ['Dani Carvajal', 'RB', 'ESP', 'Spain', 85, [84, 62, 79, 80, 83, 82], 2, 'mediterranean', 3],
      ['Casemiro', 'CDM', 'BRA', 'Brazil', 85, [68, 74, 78, 74, 86, 88], 14, 'brazilian', 2],
      ['Luka Modric', 'CM', 'CRO', 'Croatia', 90, [78, 78, 90, 91, 76, 72], 19, 'longHair', 4],
      ['Toni Kroos', 'CM', 'GER', 'Germany', 89, [62, 83, 92, 84, 75, 75], 8, 'nordicBlonde', 3],
      ['Cristiano Ronaldo', 'LW', 'POR', 'Portugal', 94, [92, 94, 82, 91, 36, 85], 7, 'mediterranean', 5],
      ['Karim Benzema', 'ST', 'FRA', 'France', 87, [81, 87, 81, 87, 38, 79], 9, 'mediterranean', 4],
      ['Gareth Bale', 'RW', 'WAL', 'Wales', 90, [94, 89, 84, 87, 56, 84], 11, 'longHair', 4],
    ],
  ),
  buildClub(
    'atm_1314',
    'Atlético Madrid 13/14',
    'ATM',
    'La Liga',
    '2013/14',
    '#dc2626',
    '#ffffff',
    '#1d4ed8',
    '#dc2626',
    '4-4-2',
    [
      ['Thibaut Courtois', 'GK', 'BEL', 'Belgium', 87, [84, 84, 76, 88, 50, 86], 13, 'euroLight', 1],
      ['Filipe Luis', 'LB', 'BRA', 'Brazil', 84, [82, 66, 79, 80, 84, 79], 3, 'longHair', 3],
      ['Diego Godin', 'CB', 'URU', 'Uruguay', 87, [70, 56, 70, 65, 89, 87], 2, 'mediterranean', 2],
      ['Joao Miranda', 'CB', 'BRA', 'Brazil', 85, [76, 52, 70, 67, 87, 84], 23, 'brazilian', 2],
      ['Juanfran', 'RB', 'ESP', 'Spain', 83, [83, 62, 78, 77, 82, 79], 20, 'mediterranean', 3],
      ['Koke', 'CM', 'ESP', 'Spain', 84, [75, 76, 86, 82, 75, 78], 6, 'mediterranean', 3],
      ['Gabi', 'CDM', 'ESP', 'Spain', 83, [68, 74, 83, 77, 82, 81], 14, 'mediterranean', 3],
      ['Tiago', 'CM', 'POR', 'Portugal', 81, [66, 74, 81, 76, 80, 79], 5, 'mediterranean', 3],
      ['Arda Turan', 'LW', 'TUR', 'Turkey', 85, [80, 78, 84, 88, 56, 79], 10, 'mediterranean', 4],
      ['Diego Costa', 'ST', 'ESP', 'Spain', 86, [84, 86, 72, 82, 46, 90], 19, 'mediterranean', 3],
      ['David Villa', 'ST', 'ESP', 'Spain', 84, [82, 86, 79, 84, 40, 71], 9, 'mediterranean', 4],
    ],
  ),

  // ================= BUNDESLIGA (2008-2017) =================
  buildClub(
    'bay_1213',
    'Bayern Munich 12/13',
    'BAY',
    'Bundesliga',
    '2012/13',
    '#b91c1c',
    '#facc15',
    '#b91c1c',
    '#b91c1c',
    '4-2-3-1',
    [
      ['Manuel Neuer', 'GK', 'GER', 'Germany', 90, [88, 86, 85, 90, 56, 88], 1, 'nordicBlonde', 1],
      ['David Alaba', 'LB', 'AUT', 'Austria', 84, [86, 76, 82, 81, 82, 79], 27, 'afroDark', 3],
      ['Dante', 'CB', 'BRA', 'Brazil', 84, [72, 56, 74, 68, 86, 86], 4, 'afroTall', 2],
      ['Jerome Boateng', 'CB', 'GER', 'Germany', 84, [80, 54, 75, 69, 85, 86], 17, 'brazilian', 2],
      ['Philipp Lahm', 'RB', 'GER', 'Germany', 88, [82, 62, 85, 84, 88, 74], 21, 'euroLight', 3],
      ['Bastian Schweinsteiger', 'CM', 'GER', 'Germany', 88, [70, 82, 88, 83, 82, 86], 31, 'nordicBlonde', 3],
      ['Javi Martinez', 'CDM', 'ESP', 'Spain', 85, [68, 70, 80, 75, 86, 87], 8, 'mediterranean', 2],
      ['Thomas Muller', 'CAM', 'GER', 'Germany', 86, [79, 85, 83, 82, 58, 77], 25, 'euroLight', 3],
      ['Franck Ribery', 'LW', 'FRA', 'France', 90, [91, 82, 86, 93, 42, 72], 7, 'euroLight', 5],
      ['Arjen Robben', 'RW', 'NED', 'Netherlands', 89, [92, 87, 82, 91, 38, 70], 10, 'euroLight', 4],
      ['Mario Mandzukic', 'ST', 'CRO', 'Croatia', 85, [78, 85, 72, 78, 52, 87], 9, 'euroLight', 3],
    ],
  ),
  buildClub(
    'bvb_1213',
    'Dortmund 12/13',
    'BVB',
    'Bundesliga',
    '2012/13',
    '#facc15',
    '#111827',
    '#111827',
    '#facc15',
    '4-2-3-1',
    [
      ['Roman Weidenfeller', 'GK', 'GER', 'Germany', 83, [81, 80, 72, 84, 46, 82], 1, 'euroLight', 1],
      ['Marcel Schmelzer', 'LB', 'GER', 'Germany', 80, [80, 62, 74, 74, 80, 78], 29, 'euroLight', 2],
      ['Mats Hummels', 'CB', 'GER', 'Germany', 86, [71, 60, 80, 74, 88, 85], 15, 'mediterranean', 2],
      ['Neven Subotic', 'CB', 'SRB', 'Serbia', 83, [72, 52, 68, 63, 85, 85], 4, 'euroLight', 2],
      ['Lukasz Piszczek', 'RB', 'POL', 'Poland', 83, [85, 66, 76, 77, 82, 81], 26, 'euroLight', 3],
      ['Ilkay Gundogan', 'CM', 'GER', 'Germany', 84, [76, 78, 86, 86, 73, 74], 8, 'mediterranean', 4],
      ['Sven Bender', 'CDM', 'GER', 'Germany', 82, [70, 64, 76, 73, 83, 84], 6, 'euroLight', 2],
      ['Mario Gotze', 'CAM', 'GER', 'Germany', 86, [84, 80, 86, 90, 44, 66], 10, 'euroLight', 4],
      ['Marco Reus', 'LW', 'GER', 'Germany', 86, [90, 85, 83, 87, 44, 69], 11, 'nordicBlonde', 4],
      ['Jakub Blaszczykowski', 'RW', 'POL', 'Poland', 83, [89, 76, 78, 82, 52, 74], 16, 'euroLight', 4],
      ['Robert Lewandowski', 'ST', 'POL', 'Poland', 87, [82, 88, 76, 85, 44, 84], 9, 'euroLight', 4],
    ],
  ),
  buildClub(
    'bay_1516',
    'Bayern Munich 15/16',
    'BAY',
    'Bundesliga',
    '2015/16',
    '#dc2626',
    '#ffffff',
    '#dc2626',
    '#dc2626',
    '4-3-3',
    [
      ['Manuel Neuer', 'GK', 'GER', 'Germany', 91, [89, 87, 86, 91, 56, 89], 1, 'nordicBlonde', 1],
      ['David Alaba', 'LB', 'AUT', 'Austria', 86, [86, 77, 84, 83, 84, 80], 27, 'afroDark', 3],
      ['Jerome Boateng', 'CB', 'GER', 'Germany', 88, [82, 56, 79, 72, 89, 88], 17, 'brazilian', 2],
      ['Medhi Benatia', 'CB', 'MAR', 'Morocco', 84, [74, 52, 70, 66, 86, 85], 5, 'mediterranean', 2],
      ['Philipp Lahm', 'RB', 'GER', 'Germany', 88, [80, 62, 86, 84, 88, 74], 21, 'euroLight', 3],
      ['Arturo Vidal', 'CDM', 'CHI', 'Chile', 87, [78, 82, 82, 82, 85, 89], 23, 'mediterranean', 3],
      ['Thiago Alcantara', 'CM', 'ESP', 'Spain', 86, [78, 76, 88, 90, 68, 68], 6, 'brazilian', 5],
      ['Thomas Muller', 'CM', 'GER', 'Germany', 87, [78, 86, 84, 82, 58, 77], 25, 'euroLight', 3],
      ['Douglas Costa', 'LW', 'BRA', 'Brazil', 85, [93, 78, 80, 89, 44, 68], 11, 'brazilian', 5],
      ['Robert Lewandowski', 'ST', 'POL', 'Poland', 90, [82, 91, 78, 87, 44, 85], 9, 'euroLight', 4],
      ['Arjen Robben', 'RW', 'NED', 'Netherlands', 89, [91, 88, 82, 91, 38, 70], 10, 'euroLight', 4],
    ],
  ),

  // ================= SERIE A (2008-2017) =================
  buildClub(
    'int_0910',
    'Inter Milan 09/10',
    'INT',
    'Serie A',
    '2009/10',
    '#1d4ed8',
    '#0f172a',
    '#0f172a',
    '#0f172a',
    '4-2-3-1',
    [
      ['Julio Cesar', 'GK', 'BRA', 'Brazil', 87, [85, 84, 78, 88, 48, 84], 12, 'brazilian', 1],
      ['Cristian Chivu', 'LB', 'ROU', 'Romania', 82, [78, 66, 78, 75, 83, 81], 26, 'euroLight', 2],
      ['Lucio', 'CB', 'BRA', 'Brazil', 86, [77, 64, 74, 70, 88, 88], 6, 'brazilian', 2],
      ['Walter Samuel', 'CB', 'ARG', 'Argentina', 86, [68, 52, 68, 63, 89, 89], 25, 'mediterranean', 2],
      ['Maicon', 'RB', 'BRA', 'Brazil', 88, [88, 79, 83, 83, 83, 86], 13, 'brazilian', 4],
      ['Javier Zanetti', 'CM', 'ARG', 'Argentina', 85, [80, 68, 83, 82, 85, 84], 4, 'mediterranean', 3],
      ['Esteban Cambiasso', 'CDM', 'ARG', 'Argentina', 85, [70, 74, 84, 79, 85, 82], 19, 'euroLight', 3],
      ['Wesley Sneijder', 'CAM', 'NED', 'Netherlands', 88, [79, 86, 91, 86, 52, 70], 10, 'euroLight', 4],
      ['Samuel Eto\'o', 'LW', 'CMR', 'Cameroon', 89, [91, 88, 79, 87, 46, 79], 9, 'afroDark', 4],
      ['Goran Pandev', 'RW', 'MKD', 'N. Macedonia', 82, [82, 80, 78, 83, 45, 73], 27, 'euroLight', 3],
      ['Diego Milito', 'ST', 'ARG', 'Argentina', 87, [81, 89, 76, 84, 42, 80], 22, 'mediterranean', 3],
    ],
  ),
  buildClub(
    'acm_1011',
    'AC Milan 10/11',
    'MIL',
    'Serie A',
    '2010/11',
    '#b91c1c',
    '#0f172a',
    '#ffffff',
    '#0f172a',
    '4-1-2-1-2',
    [
      ['Christian Abbiati', 'GK', 'ITA', 'Italy', 82, [80, 78, 72, 83, 46, 81], 32, 'mediterranean', 1],
      ['Gianluca Zambrotta', 'LB', 'ITA', 'Italy', 81, [80, 64, 77, 77, 81, 78], 19, 'mediterranean', 3],
      ['Thiago Silva', 'CB', 'BRA', 'Brazil', 88, [82, 58, 77, 75, 90, 86], 33, 'brazilian', 2],
      ['Alessandro Nesta', 'CB', 'ITA', 'Italy', 86, [72, 48, 72, 68, 90, 83], 13, 'longHair', 2],
      ['Ignazio Abate', 'RB', 'ITA', 'Italy', 80, [91, 58, 72, 75, 78, 77], 20, 'nordicBlonde', 3],
      ['Andrea Pirlo', 'CDM', 'ITA', 'Italy', 86, [64, 80, 94, 85, 68, 70], 21, 'longHair', 4],
      ['Gennaro Gattuso', 'CM', 'ITA', 'Italy', 83, [72, 64, 74, 72, 85, 89], 8, 'mediterranean', 2],
      ['Kevin-Prince Boateng', 'CAM', 'GHA', 'Ghana', 83, [82, 82, 78, 82, 66, 84], 27, 'afroDark', 4],
      ['Robinho', 'LW', 'BRA', 'Brazil', 84, [87, 79, 80, 89, 36, 62], 70, 'brazilian', 5],
      ['Zlatan Ibrahimovic', 'ST', 'SWE', 'Sweden', 90, [80, 91, 83, 88, 42, 92], 11, 'longHair', 5],
      ['Alexandre Pato', 'ST', 'BRA', 'Brazil', 85, [92, 84, 75, 87, 36, 70], 7, 'brazilian', 4],
    ],
  ),
  buildClub(
    'juv_1415',
    'Juventus 14/15',
    'JUV',
    'Serie A',
    '2014/15',
    '#ffffff',
    '#0f172a',
    '#ffffff',
    '#ffffff',
    '4-1-2-1-2',
    [
      ['Gianluigi Buffon', 'GK', 'ITA', 'Italy', 88, [85, 84, 76, 88, 50, 87], 1, 'mediterranean', 1],
      ['Patrice Evra', 'LB', 'FRA', 'France', 82, [80, 62, 76, 78, 82, 79], 33, 'afroDark', 3],
      ['Giorgio Chiellini', 'CB', 'ITA', 'Italy', 87, [76, 52, 68, 65, 90, 89], 3, 'mediterranean', 2],
      ['Leonardo Bonucci', 'CB', 'ITA', 'Italy', 85, [72, 56, 79, 70, 87, 84], 19, 'mediterranean', 2],
      ['Stephan Lichtsteiner', 'RB', 'SUI', 'Switzerland', 83, [83, 66, 76, 75, 82, 83], 26, 'euroLight', 2],
      ['Andrea Pirlo', 'CDM', 'ITA', 'Italy', 87, [56, 82, 94, 85, 65, 68], 21, 'longHair', 4],
      ['Paul Pogba', 'CM', 'FRA', 'France', 86, [82, 83, 84, 87, 76, 88], 6, 'afroDark', 5],
      ['Claudio Marchisio', 'CM', 'ITA', 'Italy', 85, [77, 80, 85, 83, 79, 80], 8, 'mediterranean', 3],
      ['Arturo Vidal', 'CAM', 'CHI', 'Chile', 86, [79, 82, 82, 81, 84, 88], 23, 'mediterranean', 3],
      ['Carlos Tevez', 'ST', 'ARG', 'Argentina', 87, [85, 88, 80, 87, 50, 86], 10, 'mediterranean', 4],
      ['Alvaro Morata', 'ST', 'ESP', 'Spain', 82, [85, 82, 72, 81, 38, 79], 9, 'mediterranean', 3],
    ],
  ),
  buildClub(
    'nap_1617',
    'Napoli 16/17',
    'NAP',
    'Serie A',
    '2016/17',
    '#0284c7',
    '#ffffff',
    '#ffffff',
    '#0284c7',
    '4-3-3',
    [
      ['Pepe Reina', 'GK', 'ESP', 'Spain', 83, [81, 80, 81, 84, 46, 81], 25, 'mediterranean', 1],
      ['Faouzi Ghoulam', 'LB', 'ALG', 'Algeria', 81, [83, 66, 78, 77, 78, 80], 31, 'mediterranean', 3],
      ['Kalidou Koulibaly', 'CB', 'SEN', 'Senegal', 85, [80, 48, 68, 66, 87, 90], 26, 'afroDark', 2],
      ['Raul Albiol', 'CB', 'ESP', 'Spain', 82, [68, 48, 72, 66, 84, 82], 33, 'mediterranean', 2],
      ['Elseid Hysaj', 'RB', 'ALB', 'Albania', 80, [81, 56, 74, 75, 80, 77], 2, 'euroLight', 2],
      ['Jorginho', 'CDM', 'ITA', 'Italy', 82, [68, 68, 87, 81, 76, 72], 8, 'mediterranean', 3],
      ['Marek Hamsik', 'CM', 'SVK', 'Slovakia', 87, [76, 84, 87, 85, 72, 78], 17, 'euroLight', 4],
      ['Allan', 'CM', 'BRA', 'Brazil', 82, [77, 68, 79, 82, 82, 84], 5, 'brazilian', 3],
      ['Lorenzo Insigne', 'LW', 'ITA', 'Italy', 85, [88, 81, 84, 90, 38, 56], 24, 'mediterranean', 4],
      ['Dries Mertens', 'ST', 'BEL', 'Belgium', 86, [90, 86, 82, 90, 40, 62], 14, 'euroLight', 4],
      ['Jose Callejon', 'RW', 'ESP', 'Spain', 83, [86, 80, 79, 81, 54, 72], 7, 'mediterranean', 3],
    ],
  ),

  // ================= LIGUE 1 (2008-2017) =================
  buildClub(
    'psg_1516',
    'Paris SG 15/16',
    'PSG',
    'Ligue 1',
    '2015/16',
    '#0f172a',
    '#dc2626',
    '#0f172a',
    '#0f172a',
    '4-3-3',
    [
      ['Kevin Trapp', 'GK', 'GER', 'Germany', 83, [82, 80, 76, 84, 46, 81], 16, 'euroLight', 1],
      ['Maxwell', 'LB', 'BRA', 'Brazil', 81, [77, 66, 80, 79, 80, 74], 17, 'brazilian', 3],
      ['Thiago Silva', 'CB', 'BRA', 'Brazil', 89, [81, 58, 79, 75, 91, 86], 2, 'brazilian', 2],
      ['David Luiz', 'CB', 'BRA', 'Brazil', 84, [78, 74, 79, 76, 84, 84], 32, 'afroTall', 3],
      ['Serge Aurier', 'RB', 'CIV', 'Ivory Coast', 82, [86, 66, 75, 77, 81, 84], 19, 'afroDark', 3],
      ['Thiago Motta', 'CDM', 'ITA', 'Italy', 83, [56, 72, 86, 78, 82, 82], 8, 'mediterranean', 3],
      ['Marco Verratti', 'CM', 'ITA', 'Italy', 86, [72, 64, 88, 90, 79, 72], 6, 'mediterranean', 4],
      ['Blaise Matuidi', 'CM', 'FRA', 'France', 85, [82, 74, 80, 81, 83, 85], 14, 'afroDark', 3],
      ['Angel Di Maria', 'LW', 'ARG', 'Argentina', 87, [88, 81, 86, 89, 50, 68], 11, 'mediterranean', 5],
      ['Zlatan Ibrahimovic', 'ST', 'SWE', 'Sweden', 90, [76, 92, 84, 87, 42, 92], 10, 'longHair', 4],
      ['Edinson Cavani', 'RW', 'URU', 'Uruguay', 86, [83, 87, 74, 81, 50, 85], 9, 'longHair', 3],
    ],
  ),
  buildClub(
    'mon_1617',
    'AS Monaco 16/17',
    'MON',
    'Ligue 1',
    '2016/17',
    '#dc2626',
    '#ffffff',
    '#ffffff',
    '#dc2626',
    '4-4-2',
    [
      ['Danijel Subasic', 'GK', 'CRO', 'Croatia', 83, [81, 80, 74, 84, 46, 82], 1, 'euroLight', 1],
      ['Benjamin Mendy', 'LB', 'FRA', 'France', 81, [86, 62, 77, 78, 78, 84], 23, 'afroDark', 3],
      ['Kamil Glik', 'CB', 'POL', 'Poland', 83, [64, 52, 66, 60, 85, 89], 25, 'euroLight', 2],
      ['Jemerson', 'CB', 'BRA', 'Brazil', 80, [77, 48, 68, 65, 82, 81], 5, 'brazilian', 2],
      ['Djibril Sidibe', 'RB', 'FRA', 'France', 81, [84, 66, 75, 78, 79, 80], 19, 'afroDark', 3],
      ['Thomas Lemar', 'LW', 'FRA', 'France', 83, [85, 78, 84, 86, 52, 68], 27, 'brazilian', 4],
      ['Fabinho', 'CDM', 'BRA', 'Brazil', 83, [76, 73, 81, 79, 83, 85], 2, 'brazilian', 3],
      ['Tiemoue Bakayoko', 'CM', 'FRA', 'France', 81, [75, 64, 76, 77, 81, 86], 14, 'afroDark', 3],
      ['Bernardo Silva', 'RW', 'POR', 'Portugal', 85, [81, 78, 86, 91, 52, 64], 10, 'mediterranean', 4],
      ['Radamel Falcao', 'ST', 'COL', 'Colombia', 85, [78, 88, 74, 82, 44, 81], 9, 'mediterranean', 3],
      ['Kylian Mbappe', 'ST', 'FRA', 'France', 84, [95, 83, 76, 88, 38, 74], 29, 'brazilian', 5],
    ],
  ),
  buildClub(
    'lyo_0809',
    'Olympique Lyon 08/09',
    'OL',
    'Ligue 1',
    '2008/09',
    '#ffffff',
    '#1d4ed8',
    '#ffffff',
    '#1d4ed8',
    '4-3-3',
    [
      ['Hugo Lloris', 'GK', 'FRA', 'France', 84, [83, 80, 74, 85, 48, 80], 1, 'euroLight', 1],
      ['Fabio Grosso', 'LB', 'ITA', 'Italy', 81, [78, 66, 78, 77, 80, 78], 11, 'mediterranean', 3],
      ['Cris', 'CB', 'BRA', 'Brazil', 84, [72, 54, 70, 66, 86, 86], 3, 'brazilian', 2],
      ['Jean-Alain Boumsong', 'CB', 'FRA', 'France', 79, [71, 48, 65, 60, 81, 84], 4, 'afroDark', 2],
      ['Anthony Reveillere', 'RB', 'FRA', 'France', 80, [80, 60, 75, 74, 80, 78], 2, 'euroLight', 2],
      ['Jeremy Toulalan', 'CDM', 'FRA', 'France', 84, [70, 64, 80, 76, 86, 85], 28, 'euroLight', 2],
      ['Juninho Pernambucano', 'CM', 'BRA', 'Brazil', 86, [72, 88, 92, 85, 60, 72], 8, 'brazilian', 4],
      ['Jean Makoun', 'CM', 'CMR', 'Cameroon', 80, [75, 70, 78, 76, 80, 82], 17, 'afroDark', 3],
      ['Ederson', 'LW', 'BRA', 'Brazil', 80, [82, 77, 79, 83, 44, 68], 7, 'brazilian', 4],
      ['Karim Benzema', 'ST', 'FRA', 'France', 86, [86, 86, 77, 86, 38, 79], 10, 'mediterranean', 4],
      ['Sidney Govou', 'RW', 'FRA', 'France', 81, [85, 77, 74, 80, 48, 77], 14, 'afroDark', 3],
    ],
  ),

  // ================= 100+ OVR OVERDRIVE ALL-STAR BOT CLUBS =================
  buildClub(
    'bot_galacticos_102',
    'Galacticos Legends XI',
    'GLX',
    'La Liga',
    '2011/12',
    '#1e1b4b',
    '#facc15',
    '#1e1b4b',
    '#facc15',
    '4-3-3',
    [
      ['Iker Casillas', 'GK', 'ESP', 'Spain', 101, [98, 97, 94, 102, 62, 98], 1, 'euroLight', 1],
      ['Marcelo', 'LB', 'BRA', 'Brazil', 101, [104, 88, 99, 105, 96, 94], 12, 'afroTall', 5],
      ['Sergio Ramos', 'CB', 'ESP', 'Spain', 103, [98, 86, 95, 94, 106, 106], 4, 'mediterranean', 3],
      ['Thiago Silva', 'CB', 'BRA', 'Brazil', 102, [96, 74, 94, 91, 105, 102], 2, 'brazilian', 3],
      ['Dani Alves', 'RB', 'BRA', 'Brazil', 101, [105, 91, 101, 102, 96, 92], 22, 'brazilian', 4],
      ['Xabi Alonso', 'CDM', 'ESP', 'Spain', 102, [84, 96, 108, 98, 101, 98], 14, 'euroLight', 3],
      ['Luka Modric', 'CM', 'CRO', 'Croatia', 103, [94, 96, 107, 108, 94, 89], 10, 'longHair', 4],
      ['Zinedine Zidane', 'CM', 'FRA', 'France', 104, [96, 101, 108, 109, 88, 97], 5, 'euroLight', 5],
      ['Cristiano Ronaldo', 'LW', 'POR', 'Portugal', 106, [108, 110, 99, 106, 52, 102], 7, 'mediterranean', 5],
      ['Zlatan Ibrahimovic', 'ST', 'SWE', 'Sweden', 104, [95, 109, 98, 103, 56, 110], 9, 'longHair', 5],
      ['Gareth Bale', 'RW', 'WAL', 'Wales', 103, [111, 105, 97, 101, 74, 99], 11, 'euroLight', 4],
    ],
  ),
  buildClub(
    'bot_era_prime_104',
    'European All-Stars',
    'EAS',
    'Premier League',
    '2014/15',
    '#0f172a',
    '#38bdf8',
    '#0f172a',
    '#38bdf8',
    '4-3-3',
    [
      ['Manuel Neuer', 'GK', 'GER', 'Germany', 104, [101, 99, 104, 105, 68, 103], 1, 'nordicBlonde', 1],
      ['Philipp Lahm', 'LB', 'GER', 'Germany', 102, [100, 82, 103, 102, 105, 95], 21, 'euroLight', 3],
      ['Virgil van Dijk', 'CB', 'NED', 'Netherlands', 104, [101, 81, 94, 92, 108, 110], 4, 'afroDark', 3],
      ['Giorgio Chiellini', 'CB', 'ITA', 'Italy', 102, [94, 72, 86, 84, 107, 108], 3, 'mediterranean', 2],
      ['Javier Zanetti', 'RB', 'ARG', 'Argentina', 102, [102, 84, 99, 101, 104, 100], 4, 'mediterranean', 3],
      ["N'Golo Kante", 'CDM', 'FRA', 'France', 103, [102, 86, 98, 100, 108, 105], 7, 'afroDark', 3],
      ['Andres Iniesta', 'CM', 'ESP', 'Spain', 105, [95, 94, 110, 112, 82, 88], 8, 'euroLight', 5],
      ['Kevin De Bruyne', 'CM', 'BEL', 'Belgium', 104, [96, 104, 111, 105, 84, 97], 17, 'nordicBlonde', 4],
      ['Neymar Jr', 'LW', 'BRA', 'Brazil', 105, [109, 102, 103, 113, 48, 86], 11, 'brazilian', 5],
      ['Luis Suarez', 'ST', 'URU', 'Uruguay', 105, [101, 110, 101, 106, 62, 104], 9, 'mediterranean', 4],
      ['Lionel Messi', 'RW', 'ARG', 'Argentina', 107, [108, 112, 111, 115, 52, 88], 10, 'mediterranean', 5],
    ],
  ),
];

export const RETRO_ICONS_AND_SPECIALS: PlayerCard[] = [
  makePlayer('icon_dinho', 'Ronaldinho', 'CAM', 'BRA', 'Brazil', 'La Liga', 'Golden Era Icons', 'ICO', '2008/09', 93, [91, 88, 91, 96, 38, 79], 10, 'longHair', 5, 'icon', [
    { id: 'technical', tier: 'gold_plus' },
    { id: 'finesse', tier: 'gold' },
    { id: 'trivela', tier: 'silver' },
  ]),
  makePlayer('icon_henry', 'Thierry Henry', 'ST', 'FRA', 'France', 'Premier League', 'Golden Era Icons', 'ICO', '2008/09', 92, [94, 91, 84, 90, 42, 81], 14, 'afroDark', 4, 'icon', [
    { id: 'finesse', tier: 'gold_plus' },
    { id: 'rapid', tier: 'gold' },
    { id: 'quickstep', tier: 'silver' },
  ]),
  makePlayer('icon_kaka', 'Kaka', 'CAM', 'BRA', 'Brazil', 'Serie A', 'Golden Era Icons', 'ICO', '2008/09', 91, [91, 86, 88, 91, 44, 76], 22, 'mediterranean', 5, 'icon', [
    { id: 'rapid', tier: 'gold' },
    { id: 'quickstep', tier: 'gold' },
    { id: 'tikitaka', tier: 'silver' },
  ]),
  makePlayer('icon_torres', 'Fernando Torres', 'ST', 'ESP', 'Spain', 'Premier League', 'Liverpool 08/09', 'LIV', '2008/09', 89, [91, 90, 77, 86, 40, 81], 9, 'nordicBlonde', 4, 'totw', [
    { id: 'rapid', tier: 'silver' },
    { id: 'quickstep', tier: 'silver' },
  ]),
  makePlayer('icon_zlatan', 'Zlatan Ibrahimovic', 'ST', 'SWE', 'Sweden', 'Serie A', 'Inter 08/09', 'INT', '2008/09', 91, [82, 92, 83, 89, 42, 93], 8, 'longHair', 5, 'totw', [
    { id: 'powershot', tier: 'gold_plus' },
    { id: 'trivela', tier: 'gold' },
    { id: 'bruiser', tier: 'silver' },
  ]),
  makePlayer('icon_lahm', 'Philipp Lahm', 'RB', 'GER', 'Germany', 'Bundesliga', 'Golden Era Icons', 'ICO', '2012/13', 90, [84, 64, 87, 86, 90, 76], 21, 'euroLight', 3, 'icon', [
    { id: 'intercept', tier: 'gold_plus' },
    { id: 'tikitaka', tier: 'gold' },
    { id: 'relentless', tier: 'gold' },
  ]),
  makePlayer('icon_delpiero', 'Alessandro Del Piero', 'CAM', 'ITA', 'Italy', 'Serie A', 'Juventus 08/09', 'JUV', '2008/09', 89, [79, 90, 88, 90, 40, 70], 10, 'mediterranean', 4, 'icon', [
    { id: 'finesse', tier: 'gold' },
    { id: 'deadball', tier: 'gold' },
  ]),
  makePlayer('icon_hazard', 'Eden Hazard', 'LW', 'BEL', 'Belgium', 'Premier League', 'Chelsea 14/15', 'CHE', '2014/15', 90, [91, 83, 86, 94, 38, 69], 10, 'euroLight', 4, 'totw', [
    { id: 'technical', tier: 'gold' },
    { id: 'finesse', tier: 'silver' },
    { id: 'quickstep', tier: 'silver' },
  ]),
  makePlayer('icon_bale_totw', 'Gareth Bale', 'LW', 'WAL', 'Wales', 'Premier League', 'Tottenham 12/13', 'TOT', '2012/13', 88, [95, 88, 83, 86, 62, 84], 11, 'euroLight', 4, 'totw', [
    { id: 'rapid', tier: 'gold' },
    { id: 'powershot', tier: 'silver' },
    { id: 'trivela', tier: 'silver' },
  ]),
  makePlayer('icon_buffon_91', 'Gianluigi Buffon', 'GK', 'ITA', 'Italy', 'Serie A', 'Golden Era Icons', 'ICO', '2008/09', 91, [88, 84, 78, 90, 55, 90], 1, 'mediterranean', 1, 'icon'),
];

// Top Event Cards (90-97 OVR) with bespoke card designs & innate Silver/Gold/++ PlayStyles out of the pack
export const RETRO_EVENT_CARDS: PlayerCard[] = [
  makePlayer('evt_tots_messi', 'Lionel Messi', 'RW', 'ARG', 'Argentina', 'La Liga', 'FC Barcelona 14/15', 'BAR', '2014/15', 97, [95, 96, 94, 98, 38, 72], 10, 'mediterranean', 5, 'tots', [
    { id: 'finesse', tier: 'gold_plus' },
    { id: 'technical', tier: 'gold_plus' },
    { id: 'tikitaka', tier: 'gold' },
    { id: 'deadball', tier: 'silver' },
  ]),
  makePlayer('evt_rb_ronaldo', 'Cristiano Ronaldo', 'LW', 'POR', 'Portugal', 'La Liga', 'Real Madrid 11/12', 'RMA', '2011/12', 96, [95, 96, 86, 93, 38, 86], 7, 'mediterranean', 5, 'record_breaker', [
    { id: 'powershot', tier: 'gold_plus' },
    { id: 'quickstep', tier: 'gold_plus' },
    { id: 'rapid', tier: 'gold' },
    { id: 'finesse', tier: 'silver' },
  ]),
  makePlayer('evt_ucl_robben', 'Arjen Robben', 'RW', 'NED', 'Netherlands', 'Bundesliga', 'Bayern Munich 12/13', 'BAY', '2012/13', 94, [95, 92, 86, 94, 38, 74], 10, 'euroLight', 4, 'ucl_hero', [
    { id: 'finesse', tier: 'gold_plus' },
    { id: 'rapid', tier: 'gold' },
    { id: 'trivela', tier: 'gold' },
    { id: 'technical', tier: 'silver' },
  ]),
  makePlayer('evt_bday_neymar', 'Neymar Jr', 'LW', 'BRA', 'Brazil', 'La Liga', 'FC Barcelona 14/15', 'BAR', '2014/15', 93, [94, 88, 87, 96, 36, 68], 11, 'brazilian', 5, 'fut_birthday', [
    { id: 'technical', tier: 'gold_plus' },
    { id: 'quickstep', tier: 'gold' },
    { id: 'trivela', tier: 'gold' },
    { id: 'finesse', tier: 'silver' },
  ]),
  makePlayer('evt_tots_suarez', 'Luis Suarez', 'ST', 'URU', 'Uruguay', 'La Liga', 'FC Barcelona 15/16', 'BAR', '2015/16', 94, [88, 95, 86, 91, 44, 88], 9, 'mediterranean', 4, 'tots', [
    { id: 'trivela', tier: 'gold_plus' },
    { id: 'finesse', tier: 'gold' },
    { id: 'powershot', tier: 'gold' },
    { id: 'relentless', tier: 'silver' },
  ]),
  makePlayer('evt_ucl_gerrard', 'Steven Gerrard', 'CM', 'ENG', 'England', 'Premier League', 'Liverpool 08/09', 'LIV', '2008/09', 91, [82, 91, 93, 86, 82, 88], 8, 'euroLight', 3, 'ucl_hero', [
    { id: 'powershot', tier: 'gold_plus' },
    { id: 'deadball', tier: 'gold' },
    { id: 'relentless', tier: 'gold' },
    { id: 'tikitaka', tier: 'silver' },
  ]),
  makePlayer('evt_rb_ramos', 'Sergio Ramos', 'CB', 'ESP', 'Spain', 'La Liga', 'Real Madrid 13/14', 'RMA', '2013/14', 92, [82, 72, 80, 78, 93, 92], 4, 'mediterranean', 3, 'record_breaker', [
    { id: 'bruiser', tier: 'gold_plus' },
    { id: 'intercept', tier: 'gold' },
    { id: 'relentless', tier: 'silver' },
  ]),
  makePlayer('evt_bday_sneijder', 'Wesley Sneijder', 'CAM', 'NED', 'Netherlands', 'Serie A', 'Inter Milan 09/10', 'INT', '2009/10', 90, [82, 90, 94, 89, 54, 73], 10, 'euroLight', 4, 'fut_birthday', [
    { id: 'deadball', tier: 'gold_plus' },
    { id: 'finesse', tier: 'gold' },
    { id: 'tikitaka', tier: 'gold' },
  ]),
  makePlayer('evt_tots_neuer_95', 'Manuel Neuer', 'GK', 'GER', 'Germany', 'Bundesliga', 'Bayern Munich 12/13', 'BAY', '2012/13', 95, [92, 86, 91, 94, 62, 91], 1, 'nordicBlonde', 1, 'tots'),
  makePlayer('evt_ucl_casillas_93', 'Iker Casillas', 'GK', 'ESP', 'Spain', 'La Liga', 'Real Madrid 11/12', 'RMA', '2011/12', 93, [91, 86, 82, 93, 56, 90], 1, 'mediterranean', 1, 'ucl_hero'),
];


/**
 * ICONICS EVENT — three position lanes. This is a separate event pool:
 * ATT = forwards/attacking creators, MID = midfield conductors,
 * DEF = defenders and goalkeepers. Ratings are intentionally 101–106.
 */
const markIconic = (
  card: PlayerCard,
  category: 'ATT' | 'MID' | 'DEF',
  edition: 'young' | 'prime' = 'prime',
): PlayerCard => ({
  ...card,
  eventId: 'iconics',
  eventCategory: category,
  eventEdition: edition,
});

export const ICONICS_EVENT_CARDS: PlayerCard[] = [
  // ATT
  markIconic(makePlayer('evt_iconics_cruyff', 'Johan Cruyff', 'ST', 'NED', 'Netherlands', 'Global Legends', 'Iconics XI', 'ICN', '1973/74', 106, [110, 108, 112, 116, 48, 91], 14, 'longHair', 5, 'iconics', [
    { id: 'silk_touch', tier: 'gold_plus' }, { id: 'field_general', tier: 'gold' }, { id: 'finesse', tier: 'gold' },
  ]), 'ATT'),
  markIconic(makePlayer('evt_iconics_pele', 'Pele', 'ST', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '1970/71', 106, [112, 116, 108, 113, 54, 99], 10, 'brazilian', 5, 'iconics', [
    { id: 'aerial_threat', tier: 'gold_plus' }, { id: 'finesse', tier: 'gold' }, { id: 'technical', tier: 'gold' },
  ]), 'ATT'),
  markIconic(makePlayer('evt_iconics_maradona', 'Diego Maradona', 'CAM', 'ARG', 'Argentina', 'Global Legends', 'Iconics XI', 'ICN', '1986/87', 106, [108, 110, 116, 120, 42, 88], 10, 'longHair', 5, 'iconics', [
    { id: 'silk_touch', tier: 'gold_plus' }, { id: 'technical', tier: 'gold_plus' }, { id: 'finesse', tier: 'gold' },
  ]), 'ATT'),
  markIconic(makePlayer('evt_iconics_ronaldo', 'Ronaldo Nazario', 'ST', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '1997/98', 105, [118, 114, 96, 118, 42, 101], 9, 'brazilian', 5, 'iconics', [
    { id: 'aerial_threat', tier: 'gold_plus' }, { id: 'rapid', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' },
  ]), 'ATT'),
  markIconic(makePlayer('evt_iconics_ronaldinho', 'Ronaldinho', 'LW', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '2005/06', 105, [110, 104, 113, 120, 42, 90], 10, 'longHair', 5, 'iconics', [
    { id: 'silk_touch', tier: 'gold_plus' }, { id: 'technical', tier: 'gold_plus' }, { id: 'trivela', tier: 'gold' },
  ]), 'ATT'),
  markIconic(makePlayer('evt_iconics_henry', 'Thierry Henry', 'ST', 'FRA', 'France', 'Global Legends', 'Iconics XI', 'ICN', '2003/04', 104, [116, 110, 101, 112, 50, 93], 14, 'afroDark', 5, 'iconics', [
    { id: 'aerial_threat', tier: 'gold' }, { id: 'rapid', tier: 'gold_plus' }, { id: 'finesse', tier: 'gold' },
  ]), 'ATT'),
  markIconic(makePlayer('evt_iconics_eusebio', 'Eusebio', 'ST', 'POR', 'Portugal', 'Global Legends', 'Iconics XI', 'ICN', '1965/66', 103, [112, 113, 101, 108, 48, 93], 13, 'afroDark', 5, 'iconics', [
    { id: 'powershot', tier: 'gold_plus' }, { id: 'rapid', tier: 'gold' }, { id: 'finesse', tier: 'gold' },
  ]), 'ATT'),
  markIconic(makePlayer('evt_iconics_best', 'George Best', 'RW', 'NIR', 'Northern Ireland', 'Global Legends', 'Iconics XI', 'ICN', '1967/68', 103, [113, 105, 104, 118, 44, 84], 7, 'longHair', 5, 'iconics', [
    { id: 'silk_touch', tier: 'gold' }, { id: 'technical', tier: 'gold_plus' }, { id: 'rapid', tier: 'gold' },
  ]), 'ATT'),
  markIconic(makePlayer('evt_iconics_zico', 'Zico', 'CAM', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '1981/82', 102, [101, 109, 114, 111, 45, 83], 10, 'brazilian', 5, 'iconics', [
    { id: 'field_general', tier: 'gold_plus' }, { id: 'finesse', tier: 'gold_plus' }, { id: 'deadball', tier: 'gold' },
  ]), 'ATT'),

  // MID
  markIconic(makePlayer('evt_iconics_zidane', 'Zinedine Zidane', 'CAM', 'FRA', 'France', 'Global Legends', 'Iconics XI', 'ICN', '2001/02', 106, [101, 108, 119, 118, 76, 98], 10, 'mediterranean', 5, 'iconics', [
    { id: 'silk_touch', tier: 'gold_plus' }, { id: 'field_general', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' },
  ]), 'MID'),
  markIconic(makePlayer('evt_iconics_platini', 'Michel Platini', 'CAM', 'FRA', 'France', 'Global Legends', 'Iconics XI', 'ICN', '1984/85', 105, [99, 114, 119, 109, 56, 86], 10, 'euroLight', 5, 'iconics', [
    { id: 'field_general', tier: 'gold_plus' }, { id: 'deadball', tier: 'gold_plus' }, { id: 'finesse', tier: 'gold' },
  ]), 'MID'),
  markIconic(makePlayer('evt_iconics_matthaus', 'Lothar Matthaus', 'CM', 'GER', 'Germany', 'Global Legends', 'Iconics XI', 'ICN', '1990/91', 104, [105, 102, 108, 105, 103, 108], 10, 'euroLight', 4, 'iconics', [
    { id: 'field_general', tier: 'gold_plus' }, { id: 'bruiser', tier: 'gold' }, { id: 'aerial_threat', tier: 'gold' },
  ]), 'MID'),
  markIconic(makePlayer('evt_iconics_gullit', 'Ruud Gullit', 'CM', 'NED', 'Netherlands', 'Global Legends', 'Iconics XI', 'ICN', '1987/88', 104, [108, 106, 107, 108, 94, 115], 10, 'afroDark', 5, 'iconics', [
    { id: 'aerial_threat', tier: 'gold_plus' }, { id: 'bruiser', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' },
  ]), 'MID'),
  markIconic(makePlayer('evt_iconics_xavi', 'Xavi Hernandez', 'CM', 'ESP', 'Spain', 'Global Legends', 'Iconics XI', 'ICN', '2008/09', 104, [91, 90, 124, 116, 79, 82], 6, 'mediterranean', 4, 'iconics', [
    { id: 'field_general', tier: 'gold_plus' }, { id: 'tikitaka', tier: 'gold_plus' }, { id: 'silk_touch', tier: 'gold' },
  ]), 'MID'),
  markIconic(makePlayer('evt_iconics_iniesta', 'Andres Iniesta', 'CM', 'ESP', 'Spain', 'Global Legends', 'Iconics XI', 'ICN', '2010/11', 103, [99, 91, 118, 121, 73, 79], 8, 'euroLight', 5, 'iconics', [
    { id: 'silk_touch', tier: 'gold_plus' }, { id: 'technical', tier: 'gold_plus' }, { id: 'field_general', tier: 'gold' },
  ]), 'MID'),
  markIconic(makePlayer('evt_iconics_pirlo', 'Andrea Pirlo', 'CDM', 'ITA', 'Italy', 'Global Legends', 'Iconics XI', 'ICN', '2011/12', 102, [84, 96, 122, 104, 88, 80], 21, 'longHair', 4, 'iconics', [
    { id: 'field_general', tier: 'gold_plus' }, { id: 'deadball', tier: 'gold_plus' }, { id: 'tikitaka', tier: 'gold' },
  ]), 'MID'),
  markIconic(makePlayer('evt_iconics_vieira', 'Patrick Vieira', 'CDM', 'FRA', 'France', 'Global Legends', 'Iconics XI', 'ICN', '2003/04', 102, [99, 87, 101, 98, 112, 115], 4, 'afroDark', 4, 'iconics', [
    { id: 'aerial_threat', tier: 'gold_plus' }, { id: 'bruiser', tier: 'gold_plus' }, { id: 'field_general', tier: 'gold' },
  ]), 'MID'),

  // DEF (including elite goalkeepers)
  markIconic(makePlayer('evt_iconics_beckenbauer', 'Franz Beckenbauer', 'CB', 'GER', 'Germany', 'Global Legends', 'Iconics XI', 'ICN', '1973/74', 106, [107, 90, 117, 108, 120, 112], 5, 'euroLight', 4, 'iconics', [
    { id: 'field_general', tier: 'gold_plus' }, { id: 'aerial_threat', tier: 'gold_plus' }, { id: 'intercept', tier: 'gold' },
  ]), 'DEF'),
  markIconic(makePlayer('evt_iconics_maldini', 'Paolo Maldini', 'CB', 'ITA', 'Italy', 'Global Legends', 'Iconics XI', 'ICN', '1993/94', 105, [104, 75, 104, 101, 122, 108], 3, 'mediterranean', 3, 'iconics', [
    { id: 'silk_touch', tier: 'gold' }, { id: 'intercept', tier: 'gold_plus' }, { id: 'bruiser', tier: 'gold' },
  ]), 'DEF'),
  markIconic(makePlayer('evt_iconics_baresi', 'Franco Baresi', 'CB', 'ITA', 'Italy', 'Global Legends', 'Iconics XI', 'ICN', '1989/90', 104, [97, 66, 112, 96, 125, 103], 6, 'mediterranean', 3, 'iconics', [
    { id: 'field_general', tier: 'gold_plus' }, { id: 'aerial_threat', tier: 'gold' }, { id: 'intercept', tier: 'gold_plus' },
  ]), 'DEF'),
  markIconic(makePlayer('evt_iconics_roberto_carlos', 'Roberto Carlos', 'LB', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '2001/02', 104, [119, 102, 107, 110, 104, 102], 3, 'brazilian', 5, 'iconics', [
    { id: 'powershot', tier: 'gold_plus' }, { id: 'rapid', tier: 'gold_plus' }, { id: 'deadball', tier: 'gold' },
  ]), 'DEF'),
  markIconic(makePlayer('evt_iconics_cafu', 'Cafu', 'RB', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '2001/02', 104, [116, 91, 105, 108, 108, 104], 2, 'brazilian', 4, 'iconics', [
    { id: 'rapid', tier: 'gold_plus' }, { id: 'relentless', tier: 'gold_plus' }, { id: 'field_general', tier: 'gold' },
  ]), 'DEF'),
  markIconic(makePlayer('evt_iconics_nesta', 'Alessandro Nesta', 'CB', 'ITA', 'Italy', 'Global Legends', 'Iconics XI', 'ICN', '2002/03', 103, [99, 66, 102, 97, 122, 105], 13, 'mediterranean', 3, 'iconics', [
    { id: 'intercept', tier: 'gold_plus' }, { id: 'aerial_threat', tier: 'gold' }, { id: 'bruiser', tier: 'gold' },
  ]), 'DEF'),
  markIconic(makePlayer('evt_iconics_cannavaro', 'Fabio Cannavaro', 'CB', 'ITA', 'Italy', 'Global Legends', 'Iconics XI', 'ICN', '2005/06', 103, [104, 72, 98, 99, 125, 105], 5, 'mediterranean', 3, 'iconics', [
    { id: 'aerial_threat', tier: 'gold_plus' }, { id: 'intercept', tier: 'gold_plus' }, { id: 'bruiser', tier: 'gold' },
  ]), 'DEF'),
  markIconic(makePlayer('evt_iconics_lahm', 'Philipp Lahm', 'RB', 'GER', 'Germany', 'Global Legends', 'Iconics XI', 'ICN', '2012/13', 102, [106, 74, 114, 110, 114, 87], 21, 'euroLight', 4, 'iconics', [
    { id: 'field_general', tier: 'gold_plus' }, { id: 'silk_touch', tier: 'gold' }, { id: 'intercept', tier: 'gold' },
  ]), 'DEF'),
  markIconic(makePlayer('evt_iconics_yashin', 'Lev Yashin', 'GK', 'URS', 'Soviet Union', 'Global Legends', 'Iconics XI', 'ICN', '1965/66', 104, [102, 99, 106, 104, 63, 105], 1, 'euroLight', 1, 'iconics', [
    { id: 'far_reach', tier: 'gold_plus' }, { id: 'footwork', tier: 'gold_plus' }, { id: 'rush_out', tier: 'gold' },
  ]), 'DEF'),
  markIconic(makePlayer('evt_iconics_schmeichel', 'Peter Schmeichel', 'GK', 'DEN', 'Denmark', 'Global Legends', 'Iconics XI', 'ICN', '1994/95', 103, [99, 98, 103, 101, 60, 108], 1, 'nordicBlonde', 1, 'iconics', [
    { id: 'far_reach', tier: 'gold' }, { id: 'footwork', tier: 'gold_plus' }, { id: 'deflector', tier: 'gold' },
  ]), 'DEF'),
  markIconic(makePlayer('evt_iconics_buffon', 'Gianluigi Buffon', 'GK', 'ITA', 'Italy', 'Global Legends', 'Iconics XI', 'ICN', '2002/03', 103, [101, 100, 103, 104, 61, 105], 1, 'mediterranean', 1, 'iconics', [
    { id: 'far_reach', tier: 'gold_plus' }, { id: 'footwork', tier: 'gold' }, { id: 'rush_out', tier: 'gold' },
  ]), 'DEF'),
  // Additional prime-era legends
  markIconic(makePlayer('evt_iconics_garrincha', 'Garrincha', 'RW', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '1965/66', 104, [114, 103, 105, 119, 40, 82], 7, 'brazilian', 5, 'iconics', [{ id: 'silk_touch', tier: 'gold_plus' }, { id: 'technical', tier: 'gold_plus' }, { id: 'rapid', tier: 'gold' }]), 'ATT'),
  markIconic(makePlayer('evt_iconics_gerd_muller', 'Gerd Muller', 'ST', 'GER', 'Germany', 'Global Legends', 'Iconics XI', 'ICN', '1970/71', 105, [101, 118, 92, 104, 52, 108], 9, 'euroLight', 4, 'iconics', [{ id: 'aerial_threat', tier: 'gold_plus' }, { id: 'finesse', tier: 'gold' }, { id: 'powershot', tier: 'gold' }]), 'ATT'),
  markIconic(makePlayer('evt_iconics_weah', 'George Weah', 'ST', 'LBR', 'Liberia', 'Global Legends', 'Iconics XI', 'ICN', '1994/95', 103, [113, 109, 98, 109, 48, 103], 14, 'afroDark', 5, 'iconics', [{ id: 'rapid', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' }, { id: 'aerial_threat', tier: 'gold' }]), 'ATT'),
  markIconic(makePlayer('evt_iconics_stoichkov', 'Hristo Stoichkov', 'ST', 'BUL', 'Bulgaria', 'Global Legends', 'Iconics XI', 'ICN', '1993/94', 103, [108, 113, 104, 108, 54, 99], 8, 'euroLight', 5, 'iconics', [{ id: 'powershot', tier: 'gold_plus' }, { id: 'finesse', tier: 'gold' }, { id: 'technical', tier: 'gold' }]), 'ATT'),
  markIconic(makePlayer('evt_iconics_rivaldo', 'Rivaldo', 'LW', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '2001/02', 104, [105, 114, 108, 113, 44, 90], 10, 'brazilian', 5, 'iconics', [{ id: 'trivela', tier: 'gold_plus' }, { id: 'powershot', tier: 'gold' }, { id: 'silk_touch', tier: 'gold' }]), 'ATT'),
  markIconic(makePlayer('evt_iconics_figo', 'Luis Figo', 'RW', 'POR', 'Portugal', 'Global Legends', 'Iconics XI', 'ICN', '2001/02', 103, [106, 101, 111, 115, 48, 85], 7, 'mediterranean', 5, 'iconics', [{ id: 'silk_touch', tier: 'gold_plus' }, { id: 'field_general', tier: 'gold' }, { id: 'technical', tier: 'gold' }]), 'ATT'),
  markIconic(makePlayer('evt_iconics_kaka', 'Kaka', 'CAM', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '2005/06', 104, [112, 106, 109, 114, 43, 92], 22, 'brazilian', 5, 'iconics', [{ id: 'rapid', tier: 'gold_plus' }, { id: 'field_general', tier: 'gold' }, { id: 'technical', tier: 'gold' }]), 'ATT'),
  markIconic(makePlayer('evt_iconics_socrates', 'Socrates', 'CAM', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '1981/82', 103, [91, 108, 117, 108, 80, 102], 8, 'brazilian', 4, 'iconics', [{ id: 'field_general', tier: 'gold_plus' }, { id: 'aerial_threat', tier: 'gold' }, { id: 'deadball', tier: 'gold' }]), 'MID'),
  markIconic(makePlayer('evt_iconics_rijkaard', 'Frank Rijkaard', 'CDM', 'NED', 'Netherlands', 'Global Legends', 'Iconics XI', 'ICN', '1987/88', 104, [96, 91, 108, 101, 114, 113], 8, 'mediterranean', 4, 'iconics', [{ id: 'field_general', tier: 'gold_plus' }, { id: 'bruiser', tier: 'gold_plus' }, { id: 'intercept', tier: 'gold' }]), 'MID'),
  markIconic(makePlayer('evt_iconics_beckham', 'David Beckham', 'CM', 'ENG', 'England', 'Global Legends', 'Iconics XI', 'ICN', '2001/02', 103, [91, 94, 121, 99, 76, 82], 7, 'euroLight', 4, 'iconics', [{ id: 'field_general', tier: 'gold_plus' }, { id: 'deadball', tier: 'gold_plus' }, { id: 'tikitaka', tier: 'gold' }]), 'MID'),
  markIconic(makePlayer('evt_iconics_seedorf', 'Clarence Seedorf', 'CM', 'NED', 'Netherlands', 'Global Legends', 'Iconics XI', 'ICN', '2005/06', 102, [96, 99, 105, 104, 101, 105], 20, 'afroDark', 4, 'iconics', [{ id: 'field_general', tier: 'gold' }, { id: 'bruiser', tier: 'gold' }, { id: 'silk_touch', tier: 'gold' }]), 'MID'),
  markIconic(makePlayer('evt_iconics_carlos_alberto', 'Carlos Alberto', 'RB', 'BRA', 'Brazil', 'Global Legends', 'Iconics XI', 'ICN', '1970/71', 104, [107, 88, 104, 108, 111, 106], 4, 'brazilian', 4, 'iconics', [{ id: 'field_general', tier: 'gold_plus' }, { id: 'rapid', tier: 'gold' }, { id: 'intercept', tier: 'gold' }]), 'DEF'),
  markIconic(makePlayer('evt_iconics_bobby_moore', 'Bobby Moore', 'CB', 'ENG', 'England', 'Global Legends', 'Iconics XI', 'ICN', '1970/71', 103, [89, 58, 109, 92, 122, 94], 6, 'euroLight', 3, 'iconics', [{ id: 'field_general', tier: 'gold_plus' }, { id: 'intercept', tier: 'gold_plus' }, { id: 'silk_touch', tier: 'gold' }]), 'DEF'),
  markIconic(makePlayer('evt_iconics_jaap_stam', 'Jaap Stam', 'CB', 'NED', 'Netherlands', 'Global Legends', 'Iconics XI', 'ICN', '1994/95', 102, [91, 62, 81, 80, 119, 118], 6, 'euroLight', 2, 'iconics', [{ id: 'bruiser', tier: 'gold_plus' }, { id: 'aerial_threat', tier: 'gold_plus' }, { id: 'intercept', tier: 'gold' }]), 'DEF'),
  markIconic(makePlayer('evt_iconics_thuram', 'Lilian Thuram', 'CB', 'FRA', 'France', 'Global Legends', 'Iconics XI', 'ICN', '2002/03', 103, [104, 61, 94, 91, 116, 111], 15, 'mediterranean', 3, 'iconics', [{ id: 'rapid', tier: 'gold_plus' }, { id: 'intercept', tier: 'gold_plus' }, { id: 'bruiser', tier: 'gold' }]), 'DEF'),

  // Young Icon editions: earlier, less-developed versions of the same legends.
  markIconic(makePlayer('evt_iconics_young_cruyff', 'Johan Cruyff', 'CAM', 'NED', 'Netherlands', 'Global Legends', 'Ajax', 'AJA', '1967/68', 103, [105, 102, 108, 113, 45, 84], 14, 'longHair', 5, 'iconics', [{ id: 'silk_touch', tier: 'gold' }, { id: 'field_general', tier: 'silver' }, { id: 'technical', tier: 'gold' }]), 'ATT', 'young'),
  markIconic(makePlayer('evt_iconics_young_pele', 'Pele', 'ST', 'BRA', 'Brazil', 'Global Legends', 'Santos', 'SAN', '1965/66', 103, [108, 109, 102, 108, 48, 94], 10, 'brazilian', 5, 'iconics', [{ id: 'aerial_threat', tier: 'gold' }, { id: 'technical', tier: 'gold' }, { id: 'finesse', tier: 'silver' }]), 'ATT', 'young'),
  markIconic(makePlayer('evt_iconics_young_maradona', 'Diego Maradona', 'CAM', 'ARG', 'Argentina', 'Global Legends', 'Barcelona', 'BAR', '1981/82', 103, [103, 105, 108, 115, 38, 80], 10, 'longHair', 5, 'iconics', [{ id: 'silk_touch', tier: 'gold' }, { id: 'technical', tier: 'gold_plus' }, { id: 'finesse', tier: 'silver' }]), 'ATT', 'young'),
  markIconic(makePlayer('evt_iconics_young_ronaldo', 'Ronaldo Nazario', 'ST', 'BRA', 'Brazil', 'Global Legends', 'PSV Eindhoven', 'PSV', '1994/95', 102, [113, 108, 93, 111, 38, 94], 9, 'brazilian', 5, 'iconics', [{ id: 'rapid', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' }, { id: 'aerial_threat', tier: 'silver' }]), 'ATT', 'young'),
  markIconic(makePlayer('evt_iconics_young_ronaldinho', 'Ronaldinho', 'LW', 'BRA', 'Brazil', 'Global Legends', 'Paris Saint-Germain', 'PSG', '2001/02', 102, [107, 102, 104, 116, 37, 82], 21, 'longHair', 5, 'iconics', [{ id: 'silk_touch', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' }, { id: 'trivela', tier: 'silver' }]), 'ATT', 'young'),
  markIconic(makePlayer('evt_iconics_young_henry', 'Thierry Henry', 'ST', 'FRA', 'France', 'Global Legends', 'Arsenal', 'ARS', '2001/02', 102, [112, 105, 96, 106, 43, 88], 14, 'afroDark', 5, 'iconics', [{ id: 'rapid', tier: 'gold_plus' }, { id: 'finesse', tier: 'gold' }, { id: 'aerial_threat', tier: 'silver' }]), 'ATT', 'young'),
  markIconic(makePlayer('evt_iconics_young_zidane', 'Zinedine Zidane', 'CAM', 'FRA', 'France', 'Global Legends', 'Bordeaux', 'BOR', '1993/94', 102, [92, 99, 110, 112, 68, 88], 10, 'mediterranean', 5, 'iconics', [{ id: 'silk_touch', tier: 'gold' }, { id: 'field_general', tier: 'gold' }, { id: 'technical', tier: 'silver' }]), 'MID', 'young'),
  markIconic(makePlayer('evt_iconics_young_beckenbauer', 'Franz Beckenbauer', 'CB', 'GER', 'Germany', 'Global Legends', 'Bayern Munich', 'BAY', '1965/66', 103, [99, 73, 108, 102, 115, 104], 5, 'euroLight', 4, 'iconics', [{ id: 'field_general', tier: 'gold_plus' }, { id: 'intercept', tier: 'gold' }, { id: 'aerial_threat', tier: 'silver' }]), 'DEF', 'young'),
  markIconic(makePlayer('evt_iconics_young_maldini', 'Paolo Maldini', 'LB', 'ITA', 'Italy', 'Global Legends', 'AC Milan', 'MIL', '1987/88', 102, [103, 66, 96, 99, 117, 101], 3, 'mediterranean', 3, 'iconics', [{ id: 'intercept', tier: 'gold_plus' }, { id: 'silk_touch', tier: 'gold' }, { id: 'rapid', tier: 'silver' }]), 'DEF', 'young'),
  markIconic(makePlayer('evt_iconics_young_pirlo', 'Andrea Pirlo', 'CM', 'ITA', 'Italy', 'Global Legends', 'AC Milan', 'MIL', '2001/02', 101, [78, 84, 115, 100, 74, 70], 21, 'longHair', 4, 'iconics', [{ id: 'field_general', tier: 'gold_plus' }, { id: 'deadball', tier: 'gold' }, { id: 'tikitaka', tier: 'silver' }]), 'MID', 'young'),
  markIconic(makePlayer('evt_iconics_young_xavi', 'Xavi Hernandez', 'CM', 'ESP', 'Spain', 'Global Legends', 'FC Barcelona', 'BAR', '2002/03', 102, [85, 82, 116, 108, 76, 73], 6, 'mediterranean', 4, 'iconics', [{ id: 'field_general', tier: 'gold_plus' }, { id: 'tikitaka', tier: 'gold' }, { id: 'silk_touch', tier: 'silver' }]), 'MID', 'young'),
  markIconic(makePlayer('evt_iconics_young_iniesta', 'Andres Iniesta', 'CM', 'ESP', 'Spain', 'Global Legends', 'FC Barcelona', 'BAR', '2005/06', 101, [93, 81, 111, 114, 67, 70], 24, 'euroLight', 5, 'iconics', [{ id: 'silk_touch', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' }, { id: 'field_general', tier: 'silver' }]), 'MID', 'young'),
  markIconic(makePlayer('evt_iconics_young_cafu', 'Cafu', 'RB', 'BRA', 'Brazil', 'Global Legends', 'AS Roma', 'ROM', '1994/95', 102, [107, 72, 99, 100, 108, 104], 2, 'brazilian', 4, 'iconics', [{ id: 'rapid', tier: 'gold_plus' }, { id: 'relentless', tier: 'gold' }, { id: 'field_general', tier: 'silver' }]), 'DEF', 'young'),

];

/**
 * TROPICAL SPLASH — all entries are 2020/21–2025/26 players and all are
 * non-Argentinian. South American talent is the majority of the pool; the
 * remaining slots represent the blue-kit clubs named for this event.
 */
export const TROPICAL_SPLASH_EVENT_CARDS: PlayerCard[] = [
  // South America: Brazil, Uruguay, Chile, Colombia and Ecuador
  { ...makePlayer('evt_tropical_neymar', 'Neymar Jr', 'LW', 'BRA', 'Brazil', 'Ligue 1', 'Paris Saint-Germain', 'PSG', '2021/22', 104, [111, 108, 109, 118, 42, 82], 10, 'brazilian', 5, 'tropical_splash', [
    { id: 'joga_bonito', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' }, { id: 'trivela', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_vinicius', 'Vinicius Jr', 'LW', 'BRA', 'Brazil', 'La Liga', 'Real Madrid', 'RMA', '2024/25', 105, [120, 108, 101, 120, 38, 85], 7, 'brazilian', 5, 'tropical_splash', [
    { id: 'joga_bonito', tier: 'gold_plus' }, { id: 'rapid', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_raphinha', 'Raphinha', 'RW', 'BRA', 'Brazil', 'La Liga', 'FC Barcelona', 'BAR', '2024/25', 104, [111, 108, 109, 113, 54, 88], 11, 'brazilian', 5, 'tropical_splash', [
    { id: 'joga_bonito', tier: 'gold' }, { id: 'finesse', tier: 'gold' }, { id: 'rapid', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_rodrygo', 'Rodrygo', 'RW', 'BRA', 'Brazil', 'La Liga', 'Real Madrid', 'RMA', '2024/25', 102, [110, 103, 101, 112, 42, 77], 11, 'brazilian', 5, 'tropical_splash', [
    { id: 'joga_bonito', tier: 'gold' }, { id: 'technical', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_martinelli', 'Gabriel Martinelli', 'LW', 'BRA', 'Brazil', 'Premier League', 'Arsenal', 'ARS', '2022/23', 101, [114, 100, 93, 107, 48, 82], 11, 'brazilian', 4, 'tropical_splash', [
    { id: 'island_engine', tier: 'gold' }, { id: 'rapid', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_casemiro', 'Casemiro', 'CDM', 'BRA', 'Brazil', 'Premier League', 'Manchester Utd', 'MUN', '2022/23', 102, [91, 96, 101, 97, 108, 111], 18, 'brazilian', 3, 'tropical_splash', [
    { id: 'island_engine', tier: 'gold_plus' }, { id: 'bruiser', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_ederson', 'Ederson', 'GK', 'BRA', 'Brazil', 'Premier League', 'Man City', 'MCI', '2022/23', 102, [105, 98, 111, 104, 66, 99], 31, 'brazilian', 1, 'tropical_splash'), eventId: 'tropical_splash' },

  { ...makePlayer('evt_tropical_valverde', 'Federico Valverde', 'CM', 'URU', 'Uruguay', 'La Liga', 'Real Madrid', 'RMA', '2024/25', 104, [113, 105, 108, 107, 97, 111], 8, 'mediterranean', 4, 'tropical_splash', [
    { id: 'island_engine', tier: 'gold_plus' }, { id: 'rapid', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_suarez', 'Luis Suarez', 'ST', 'URU', 'Uruguay', 'La Liga', 'Atletico Madrid', 'ATM', '2020/21', 104, [99, 113, 106, 106, 54, 107], 9, 'mediterranean', 4, 'tropical_splash', [
    { id: 'aerial_threat', tier: 'gold' }, { id: 'finesse', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_darwin', 'Darwin Nunez', 'ST', 'URU', 'Uruguay', 'Premier League', 'Liverpool', 'LIV', '2022/23', 102, [115, 106, 92, 105, 42, 106], 27, 'brazilian', 4, 'tropical_splash', [
    { id: 'island_engine', tier: 'gold' }, { id: 'aerial_threat', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_araujo', 'Ronald Araujo', 'CB', 'URU', 'Uruguay', 'La Liga', 'FC Barcelona', 'BAR', '2023/24', 102, [105, 69, 92, 91, 112, 113], 4, 'mediterranean', 3, 'tropical_splash', [
    { id: 'island_engine', tier: 'gold' }, { id: 'bruiser', tier: 'gold_plus' },
  ]), eventId: 'tropical_splash' },

  { ...makePlayer('evt_tropical_alexis', 'Alexis Sanchez', 'LW', 'CHI', 'Chile', 'Serie A', 'Inter Milan', 'INT', '2020/21', 101, [107, 101, 102, 110, 50, 78], 7, 'mediterranean', 5, 'tropical_splash', [
    { id: 'joga_bonito', tier: 'gold' }, { id: 'technical', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_vidal', 'Arturo Vidal', 'CM', 'CHI', 'Chile', 'Serie A', 'Inter Milan', 'INT', '2020/21', 100, [94, 99, 103, 99, 106, 111], 22, 'mediterranean', 4, 'tropical_splash', [
    { id: 'island_engine', tier: 'gold' }, { id: 'bruiser', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_bravo', 'Claudio Bravo', 'GK', 'CHI', 'Chile', 'La Liga', 'Real Betis', 'BET', '2020/21', 99, [99, 97, 101, 101, 58, 97], 1, 'mediterranean', 1, 'tropical_splash'), eventId: 'tropical_splash' },

  { ...makePlayer('evt_tropical_luis_diaz', 'Luis Diaz', 'LW', 'COL', 'Colombia', 'Premier League', 'Liverpool', 'LIV', '2023/24', 103, [114, 101, 99, 113, 48, 84], 7, 'brazilian', 5, 'tropical_splash', [
    { id: 'joga_bonito', tier: 'gold_plus' }, { id: 'rapid', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_james', 'James Rodriguez', 'CAM', 'COL', 'Colombia', 'Premier League', 'Everton', 'EVE', '2020/21', 100, [91, 104, 112, 105, 51, 74], 19, 'mediterranean', 5, 'tropical_splash', [
    { id: 'field_general', tier: 'gold' }, { id: 'joga_bonito', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_caicedo', 'Moises Caicedo', 'CDM', 'ECU', 'Ecuador', 'Premier League', 'Chelsea', 'CHE', '2025/26', 102, [102, 80, 104, 103, 110, 105], 25, 'afroDark', 3, 'tropical_splash', [
    { id: 'island_engine', tier: 'gold_plus' }, { id: 'intercept', tier: 'gold' },
  ]), eventId: 'tropical_splash' },

  // Blue-kit club selections named for the event
  { ...makePlayer('evt_tropical_debruyne', 'Kevin De Bruyne', 'CM', 'BEL', 'Belgium', 'Premier League', 'Man City', 'MCI', '2022/23', 105, [99, 111, 123, 111, 76, 98], 17, 'nordicBlonde', 4, 'tropical_splash', [
    { id: 'field_general', tier: 'gold_plus' }, { id: 'deadball', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_haaland', 'Erling Haaland', 'ST', 'NOR', 'Norway', 'Premier League', 'Man City', 'MCI', '2022/23', 105, [118, 121, 93, 108, 46, 119], 9, 'nordicBlonde', 4, 'tropical_splash', [
    { id: 'aerial_threat', tier: 'gold_plus' }, { id: 'island_engine', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_foden', 'Phil Foden', 'RW', 'ENG', 'England', 'Premier League', 'Man City', 'MCI', '2025/26', 104, [110, 103, 108, 116, 61, 81], 47, 'euroLight', 5, 'tropical_splash', [
    { id: 'joga_bonito', tier: 'gold' }, { id: 'silk_touch', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_palmer', 'Cole Palmer', 'CAM', 'ENG', 'England', 'Premier League', 'Chelsea', 'CHE', '2024/25', 104, [101, 114, 109, 111, 62, 91], 20, 'euroLight', 4, 'tropical_splash', [
    { id: 'field_general', tier: 'gold' }, { id: 'finesse', tier: 'gold_plus' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_reece_james', 'Reece James', 'RB', 'ENG', 'England', 'Premier League', 'Chelsea', 'CHE', '2025/26', 101, [105, 82, 97, 99, 106, 108], 24, 'euroLight', 3, 'tropical_splash', [
    { id: 'island_engine', tier: 'gold' }, { id: 'bruiser', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_bruno', 'Bruno Fernandes', 'CAM', 'POR', 'Portugal', 'Premier League', 'Manchester Utd', 'MUN', '2025/26', 103, [98, 112, 115, 110, 72, 93], 18, 'mediterranean', 4, 'tropical_splash', [
    { id: 'field_general', tier: 'gold_plus' }, { id: 'deadball', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_rashford', 'Marcus Rashford', 'LW', 'ENG', 'England', 'Premier League', 'Manchester Utd', 'MUN', '2022/23', 102, [116, 106, 93, 107, 42, 92], 10, 'afroDark', 4, 'tropical_splash', [
    { id: 'island_engine', tier: 'gold' }, { id: 'rapid', tier: 'gold_plus' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_vardy', 'Jamie Vardy', 'ST', 'ENG', 'England', 'Premier League', 'Leicester City', 'LEI', '2020/21', 101, [116, 106, 86, 98, 46, 91], 9, 'euroLight', 3, 'tropical_splash', [
    { id: 'island_engine', tier: 'gold' }, { id: 'rapid', tier: 'gold' },
  ]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_tielemans', 'Youri Tielemans', 'CM', 'BEL', 'Belgium', 'Premier League', 'Leicester City', 'LEI', '2020/21', 101, [90, 100, 111, 101, 81, 96], 8, 'euroLight', 3, 'tropical_splash', [
    { id: 'field_general', tier: 'gold' }, { id: 'island_engine', tier: 'silver' },
  ]), eventId: 'tropical_splash' },
  // Expanded South American Joga Bonito generation
  { ...makePlayer('evt_tropical_alisson', 'Alisson Becker', 'GK', 'BRA', 'Brazil', 'Premier League', 'Liverpool', 'LIV', '2024/25', 103, [105, 95, 108, 105, 64, 101], 1, 'brazilian', 1, 'tropical_splash'), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_marquinhos', 'Marquinhos', 'CB', 'BRA', 'Brazil', 'Ligue 1', 'Paris Saint-Germain', 'PSG', '2024/25', 102, [101, 69, 100, 99, 112, 106], 5, 'brazilian', 3, 'tropical_splash', [{ id: 'island_engine', tier: 'gold' }, { id: 'intercept', tier: 'gold_plus' }, { id: 'field_general', tier: 'silver' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_richarlison', 'Richarlison', 'ST', 'BRA', 'Brazil', 'Premier League', 'Tottenham Hotspur', 'TOT', '2022/23', 101, [108, 103, 91, 100, 54, 105], 9, 'brazilian', 4, 'tropical_splash', [{ id: 'joga_bonito', tier: 'gold' }, { id: 'aerial_threat', tier: 'gold' }, { id: 'island_engine', tier: 'silver' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_gabriel_jesus', 'Gabriel Jesus', 'ST', 'BRA', 'Brazil', 'Premier League', 'Arsenal', 'ARS', '2022/23', 101, [108, 100, 95, 108, 47, 85], 9, 'brazilian', 5, 'tropical_splash', [{ id: 'joga_bonito', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' }, { id: 'rapid', tier: 'gold' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_bruno_g', 'Bruno Guimaraes', 'CM', 'BRA', 'Brazil', 'Premier League', 'Newcastle United', 'NEW', '2024/25', 102, [94, 91, 108, 104, 105, 108], 39, 'brazilian', 4, 'tropical_splash', [{ id: 'island_engine', tier: 'gold_plus' }, { id: 'field_general', tier: 'gold' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_paqueta', 'Lucas Paqueta', 'CAM', 'BRA', 'Brazil', 'Premier League', 'West Ham United', 'WHU', '2023/24', 101, [94, 98, 107, 110, 74, 90], 10, 'brazilian', 5, 'tropical_splash', [{ id: 'joga_bonito', tier: 'gold_plus' }, { id: 'silk_touch', tier: 'gold' }, { id: 'field_general', tier: 'silver' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_ugarte', 'Manuel Ugarte', 'CDM', 'URU', 'Uruguay', 'Premier League', 'Manchester Utd', 'MUN', '2024/25', 101, [96, 72, 97, 94, 111, 108], 25, 'mediterranean', 3, 'tropical_splash', [{ id: 'island_engine', tier: 'gold_plus' }, { id: 'intercept', tier: 'gold' }, { id: 'bruiser', tier: 'silver' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_piero', 'Piero Hincapie', 'CB', 'ECU', 'Ecuador', 'Bundesliga', 'Bayer Leverkusen', 'B04', '2023/24', 101, [105, 61, 92, 95, 108, 102], 3, 'afroDark', 3, 'tropical_splash', [{ id: 'island_engine', tier: 'gold' }, { id: 'rapid', tier: 'gold' }, { id: 'intercept', tier: 'silver' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_enner', 'Enner Valencia', 'ST', 'ECU', 'Ecuador', 'Global Legends', 'Fenerbahce', 'FEN', '2023/24', 100, [103, 104, 89, 98, 44, 99], 13, 'brazilian', 4, 'tropical_splash', [{ id: 'island_engine', tier: 'gold' }, { id: 'aerial_threat', tier: 'silver' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_ben', 'Ben Brereton Diaz', 'ST', 'CHI', 'Chile', 'Premier League', 'Sheffield United', 'SHU', '2023/24', 99, [103, 99, 88, 95, 48, 94], 11, 'mediterranean', 4, 'tropical_splash', [{ id: 'island_engine', tier: 'gold' }, { id: 'joga_bonito', tier: 'silver' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_davinson', 'Davinson Sanchez', 'CB', 'COL', 'Colombia', 'Premier League', 'Tottenham Hotspur', 'TOT', '2020/21', 100, [101, 58, 82, 83, 109, 108], 6, 'brazilian', 2, 'tropical_splash', [{ id: 'island_engine', tier: 'gold' }, { id: 'bruiser', tier: 'gold' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_yerry', 'Yerry Mina', 'CB', 'COL', 'Colombia', 'Premier League', 'Everton', 'EVE', '2020/21', 100, [88, 65, 77, 77, 108, 115], 13, 'afroDark', 2, 'tropical_splash', [{ id: 'aerial_threat', tier: 'gold_plus' }, { id: 'island_engine', tier: 'silver' }, { id: 'bruiser', tier: 'gold' }]), eventId: 'tropical_splash' },

  // More stars from the blue-kit clubs requested for Tropical Splash
  { ...makePlayer('evt_tropical_bernardo', 'Bernardo Silva', 'CM', 'POR', 'Portugal', 'Premier League', 'Man City', 'MCI', '2022/23', 103, [100, 91, 115, 119, 68, 76], 20, 'mediterranean', 5, 'tropical_splash', [{ id: 'joga_bonito', tier: 'gold' }, { id: 'silk_touch', tier: 'gold_plus' }, { id: 'field_general', tier: 'gold' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_rodri', 'Rodri', 'CDM', 'ESP', 'Spain', 'Premier League', 'Man City', 'MCI', '2023/24', 105, [86, 87, 118, 102, 112, 114], 16, 'mediterranean', 4, 'tropical_splash', [{ id: 'field_general', tier: 'gold_plus' }, { id: 'island_engine', tier: 'gold' }, { id: 'intercept', tier: 'gold' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_doku', 'Jeremy Doku', 'LW', 'BEL', 'Belgium', 'Premier League', 'Man City', 'MCI', '2024/25', 101, [119, 91, 92, 117, 36, 69], 11, 'euroLight', 5, 'tropical_splash', [{ id: 'joga_bonito', tier: 'gold_plus' }, { id: 'rapid', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_nkunku', 'Christopher Nkunku', 'CAM', 'FRA', 'France', 'Premier League', 'Chelsea', 'CHE', '2023/24', 102, [108, 104, 104, 112, 49, 81], 18, 'mediterranean', 5, 'tropical_splash', [{ id: 'joga_bonito', tier: 'gold' }, { id: 'technical', tier: 'gold' }, { id: 'finesse', tier: 'gold' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_nicolas_jackson', 'Nicolas Jackson', 'ST', 'SEN', 'Senegal', 'Premier League', 'Chelsea', 'CHE', '2024/25', 101, [111, 100, 87, 104, 42, 96], 15, 'afroDark', 4, 'tropical_splash', [{ id: 'island_engine', tier: 'gold' }, { id: 'rapid', tier: 'gold' }, { id: 'joga_bonito', tier: 'silver' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_amad', 'Amad Diallo', 'RW', 'CIV', 'Ivory Coast', 'Premier League', 'Manchester Utd', 'MUN', '2024/25', 101, [110, 96, 97, 114, 48, 72], 16, 'afroDark', 5, 'tropical_splash', [{ id: 'joga_bonito', tier: 'gold_plus' }, { id: 'technical', tier: 'gold' }, { id: 'rapid', tier: 'gold' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_maddison', 'James Maddison', 'CAM', 'ENG', 'England', 'Premier League', 'Leicester City', 'LEI', '2020/21', 101, [91, 101, 110, 108, 62, 82], 10, 'euroLight', 4, 'tropical_splash', [{ id: 'field_general', tier: 'gold_plus' }, { id: 'finesse', tier: 'gold' }, { id: 'deadball', tier: 'silver' }]), eventId: 'tropical_splash' },
  { ...makePlayer('evt_tropical_harvey', 'Harvey Barnes', 'LW', 'ENG', 'England', 'Premier League', 'Leicester City', 'LEI', '2020/21', 100, [111, 97, 86, 105, 48, 81], 15, 'euroLight', 4, 'tropical_splash', [{ id: 'island_engine', tier: 'gold' }, { id: 'rapid', tier: 'gold_plus' }]), eventId: 'tropical_splash' },

];

export const ALL_PLAYER_CARDS: PlayerCard[] = [
  ...RETRO_CLUBS.flatMap((c) => c.players),
  ...RETRO_ICONS_AND_SPECIALS,
  ...RETRO_EVENT_CARDS,
  ...ICONICS_EVENT_CARDS,
  ...TROPICAL_SPLASH_EVENT_CARDS,
  // Additional Silver & Bronze retro squad depth for Ultimate Team starter packs & market variety & Bronze retro squad depth for Ultimate Team starter packs & market variety
  makePlayer('sil_1', 'Micah Richards', 'RB', 'ENG', 'England', 'Premier League', 'Man City 11/12', 'MCI', '2011/12', 74, [84, 58, 68, 70, 74, 84], 2, 'afroDark', 2, 'silver'),
  makePlayer('sil_2', 'Bojan Krkic', 'ST', 'ESP', 'Spain', 'La Liga', 'FC Barcelona 09/10', 'BAR', '2009/10', 74, [83, 74, 71, 80, 35, 58], 11, 'mediterranean', 4, 'silver'),
  makePlayer('sil_3', 'Shinji Kagawa', 'CAM', 'JPN', 'Japan', 'Bundesliga', 'Dortmund 11/12', 'BVB', '2011/12', 74, [81, 72, 76, 82, 42, 60], 23, 'mediterranean', 4, 'silver'),
  makePlayer('sil_4', 'Stephan El Shaarawy', 'LW', 'ITA', 'Italy', 'Serie A', 'AC Milan 12/13', 'MIL', '2012/13', 74, [87, 73, 71, 81, 40, 62], 92, 'mediterranean', 4, 'silver'),
  makePlayer('sil_5', 'Yoann Gourcuff', 'CM', 'FRA', 'France', 'Ligue 1', 'Lyon 10/11', 'OL', '2010/11', 73, [72, 74, 80, 78, 54, 68], 29, 'euroLight', 4, 'silver'),
  makePlayer('sil_6', 'Phil Bardsley', 'LB', 'SCO', 'Scotland', 'Premier League', 'Sunderland 11/12', 'SUN', '2011/12', 71, [74, 58, 66, 65, 72, 76], 2, 'euroLight', 2, 'silver'),
  makePlayer('sil_7', 'Chris Samba', 'CB', 'CGO', 'Congo', 'Premier League', 'Blackburn 10/11', 'BLK', '2010/11', 74, [70, 54, 60, 58, 76, 89], 4, 'afroDark', 2, 'silver'),
  makePlayer('sil_8', 'Sebastian Rode', 'CDM', 'GER', 'Germany', 'Bundesliga', 'Frankfurt 13/14', 'FRA', '2013/14', 73, [74, 66, 73, 72, 74, 77], 20, 'euroLight', 3, 'silver'),
  makePlayer('sil_9', 'Federico Macheda', 'ST', 'ITA', 'Italy', 'Premier League', 'Manchester Utd 08/09', 'MUN', '2008/09', 70, [76, 72, 62, 72, 34, 70], 41, 'mediterranean', 3, 'silver'),
  makePlayer('brz_1', 'Jay Spearing', 'CDM', 'ENG', 'England', 'Premier League', 'Liverpool 10/11', 'LIV', '2010/11', 63, [64, 55, 65, 63, 64, 69], 26, 'euroLight', 2, 'bronze'),
  makePlayer('brz_2', 'Tomas Mejias', 'GK', 'ESP', 'Spain', 'La Liga', 'Real Madrid 11/12', 'RMA', '2011/12', 64, [63, 62, 58, 64, 38, 63], 25, 'mediterranean', 1, 'bronze'),
  makePlayer('brz_3', 'Breno Borges', 'CB', 'BRA', 'Brazil', 'Bundesliga', 'Bayern Munich 09/10', 'BAY', '2009/10', 64, [68, 44, 55, 56, 66, 74], 33, 'brazilian', 2, 'bronze'),
  makePlayer('brz_4', 'Davide Santon', 'LB', 'ITA', 'Italy', 'Serie A', 'Inter Milan 09/10', 'INT', '2009/10', 64, [75, 50, 62, 65, 64, 65], 39, 'mediterranean', 3, 'bronze'),
  makePlayer('brz_5', 'Yaya Sanogo', 'ST', 'FRA', 'France', 'Ligue 1', 'Auxerre 10/11', 'AUX', '2010/11', 63, [76, 64, 52, 61, 32, 72], 19, 'afroDark', 2, 'bronze'),
];
