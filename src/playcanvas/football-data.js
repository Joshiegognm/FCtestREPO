export const SEASONS = Array.from({ length: 16 }, (_, index) => {
    const start = 2008 + index;
    return `${start}/${String(start + 1).slice(-2)}`;
});

export const LEAGUES = [
    { id: 'premier-league', name: 'Premier League', country: 'England' },
    { id: 'la-liga', name: 'La Liga', country: 'Spain' },
    { id: 'bundesliga', name: 'Bundesliga', country: 'Germany' },
    { id: 'serie-a', name: 'Serie A', country: 'Italy' },
    { id: 'ligue-1', name: 'Ligue 1', country: 'France' }
];

// Club names are historical selection data; official marks and kits are intentionally not bundled.
export const CLUBS = [
    ...[
        ['Arsenal', '#d71920', '#ffffff'], ['Aston Villa', '#7a003c', '#8fd3f4'],
        ['Chelsea', '#034694', '#ffffff'], ['Everton', '#003399', '#ffffff'],
        ['Liverpool', '#c8102e', '#f6eb61'], ['Manchester City', '#6caddf', '#ffffff'],
        ['Manchester United', '#da291c', '#fbe122'], ['Newcastle United', '#241f20', '#ffffff'],
        ['Tottenham Hotspur', '#ffffff', '#132257'], ['West Ham United', '#7a263a', '#80bfff']
    ].map(([name, primary, secondary]) => ({ id: slug(name), name, league: 'premier-league', primary, secondary })),
    ...[
        ['Athletic Club', '#e30613', '#ffffff'], ['Atlético Madrid', '#cb3524', '#ffffff'],
        ['Barcelona', '#a50044', '#004d98'], ['Real Madrid', '#ffffff', '#febd11'],
        ['Real Sociedad', '#0067b1', '#ffffff'], ['Sevilla', '#ffffff', '#d71920'],
        ['Valencia', '#ffffff', '#f5a623'], ['Villarreal', '#ffeb00', '#00529f']
    ].map(([name, primary, secondary]) => ({ id: slug(name), name, league: 'la-liga', primary, secondary })),
    ...[
        ['Bayern Munich', '#dc052d', '#ffffff'], ['Borussia Dortmund', '#fbe122', '#111111'],
        ['Bayer Leverkusen', '#e32219', '#111111'], ['RB Leipzig', '#dd013f', '#ffffff'],
        ['Schalke 04', '#004d9d', '#ffffff'], ['VfL Wolfsburg', '#65b32e', '#ffffff'],
        ['Werder Bremen', '#00865e', '#ffffff'], ['VfB Stuttgart', '#e32219', '#ffffff']
    ].map(([name, primary, secondary]) => ({ id: slug(name), name, league: 'bundesliga', primary, secondary })),
    ...[
        ['AC Milan', '#fb090b', '#111111'], ['Atalanta', '#0050a4', '#111111'],
        ['Fiorentina', '#482e92', '#ffffff'], ['Inter', '#00529f', '#111111'],
        ['Juventus', '#111111', '#ffffff'], ['Lazio', '#87d8f7', '#ffffff'],
        ['Napoli', '#12a0d7', '#ffffff'], ['Roma', '#8e1f2f', '#f0ad35']
    ].map(([name, primary, secondary]) => ({ id: slug(name), name, league: 'serie-a', primary, secondary })),
    ...[
        ['Bordeaux', '#001f5b', '#ffffff'], ['Lille', '#e21e26', '#00529f'],
        ['Lyon', '#ffffff', '#004899'], ['Marseille', '#ffffff', '#00a3e0'],
        ['Monaco', '#e21e26', '#ffffff'], ['Paris Saint-Germain', '#004170', '#e30613'],
        ['Rennes', '#e21e26', '#111111'], ['Saint-Étienne', '#008b5a', '#ffffff']
    ].map(([name, primary, secondary]) => ({ id: slug(name), name, league: 'ligue-1', primary, secondary }))
];

export const TOURNAMENTS = [
    { id: 'league-season', name: 'Classic League Season', description: 'A full domestic league campaign with a title race.' },
    { id: 'continental-cup', name: 'Continental Champions Cup', description: 'Group stage followed by a knockout bracket.' },
    { id: 'european-cup', name: 'European Cup Nights', description: 'A classic two-leg knockout tournament.' },
    { id: 'domestic-cup', name: 'Domestic Cup', description: 'Single-match knockout football.' },
    { id: 'retro-world-cup', name: 'International Legends Cup', description: 'A compact international-style tournament.' }
];

// Original demo footballers are used until licensed historical player datasets are added.
export const DEMO_PLAYERS = [
    ['Niko Valen', 'ST', 91, 94, 90, 82, 88], ['Tariq Mensah', 'LW', 89, 95, 86, 80, 87],
    ['Luca Ferran', 'CAM', 90, 82, 88, 94, 91], ['Mateo Silva', 'CM', 87, 78, 82, 91, 88],
    ['Jonas Keller', 'CDM', 86, 74, 77, 85, 90], ['Elias Varga', 'CB', 88, 76, 48, 67, 90],
    ['Rafael Costa', 'CB', 86, 79, 52, 65, 87], ['Noah Okoye', 'RB', 85, 90, 61, 78, 84],
    ['Ibrahim Sane', 'LB', 84, 91, 59, 79, 83], ['Milan Petrov', 'GK', 89, 76, 88, 84, 92],
    ['Ari Navarro', 'RW', 85, 92, 82, 84, 80], ['Samuel Adeyemi', 'ST', 84, 89, 86, 72, 81],
    ['Daniel Moreau', 'CM', 83, 75, 78, 88, 84], ['Kai Lindholm', 'CAM', 82, 81, 76, 87, 82],
    ['Tomasz Ziel', 'CB', 81, 72, 44, 61, 85], ['Enzo Marino', 'GK', 82, 70, 84, 80, 85]
].map(([name, position, rating, pace, shooting, passing, defending]) => ({
    name, position, rating, pace, shooting, passing, defending, cardType: rating >= 88 ? 'elite' : rating >= 84 ? 'gold' : 'silver'
}));

function slug(value) {
    return value.toLowerCase().normalize('NFD')
        .split('')
        .filter((character) => {
            const code = character.charCodeAt(0);
            return code < 768 || code > 879;
        })
        .join('')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

export function clubsForLeague(leagueId) {
    return CLUBS.filter((club) => club.league === leagueId);
}
