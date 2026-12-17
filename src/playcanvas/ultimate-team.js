import { DEMO_PLAYERS } from './football-data.js';

const STORAGE_KEY = 'fc-stadium-lab-profile';
let cardSequence = 0;

function createId(prefix = 'card') {
    cardSequence += 1;
    return `${prefix}-${Date.now().toString(36)}-${cardSequence.toString(36)}`;
}

function makeCard(template) {
    return { ...template, id: createId(), acquiredAt: Date.now() };
}

export function loadProfile() {
    try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        if (stored && Array.isArray(stored.collection) && Array.isArray(stored.squad)) {
            return {
                clubName: 'FC Studio',
                coins: 1200,
                collection: [],
                squad: [],
                listings: [],
                matchesPlayed: 0,
                wins: 0,
                starterPackClaimed: false,
                ...stored
            };
        }
    } catch {
        // A damaged local save is replaced with a clean profile.
    }

    const profile = {
        clubName: 'FC Studio',
        coins: 1200,
        collection: [],
        squad: [],
        listings: [],
        matchesPlayed: 0,
        wins: 0,
        starterPackClaimed: false
    };
    saveProfile(profile);
    return profile;
}

export function saveProfile(profile) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

function drawPlayers(count) {
    const weightedPool = DEMO_PLAYERS.flatMap((player) => {
        const weight = player.rating >= 88 ? 1 : player.rating >= 84 ? 3 : 5;
        return Array.from({ length: weight }, () => player);
    });
    const picked = [];
    for (let index = 0; index < count; index += 1) {
        picked.push(makeCard(weightedPool[Math.floor(Math.random() * weightedPool.length)]));
    }
    return picked;
}

export function openPack(profile, kind = 'premium') {
    if (kind === 'starter') {
        if (profile.starterPackClaimed) return { ok: false, message: 'The starter pack has already been claimed.' };
        profile.starterPackClaimed = true;
        const cards = drawPlayers(5);
        profile.collection.push(...cards);
        saveProfile(profile);
        return { ok: true, cards, message: 'Starter pack opened: five players added to your club.' };
    }

    const price = 750;
    if (profile.coins < price) return { ok: false, message: 'Not enough coins. Play a match to earn more.' };
    profile.coins -= price;
    const cards = drawPlayers(3);
    profile.collection.push(...cards);
    saveProfile(profile);
    return { ok: true, cards, message: 'Premium pack opened: three players added to your club.' };
}

export function addToSquad(profile, cardId) {
    if (profile.squad.includes(cardId)) return { ok: false, message: 'That player is already in your squad.' };
    if (profile.squad.length >= 11) return { ok: false, message: 'Your matchday squad has 11 places. Remove a player first.' };
    if (!profile.collection.some((card) => card.id === cardId)) return { ok: false, message: 'Player card not found.' };
    profile.squad.push(cardId);
    saveProfile(profile);
    return { ok: true, message: 'Player added to your matchday squad.' };
}

export function removeFromSquad(profile, cardId) {
    profile.squad = profile.squad.filter((id) => id !== cardId);
    saveProfile(profile);
}

export function getMarketListings() {
    return DEMO_PLAYERS.slice(2, 10).map((player, index) => ({
        id: `market-${index + 1}`,
        ...player,
        price: Math.round(player.rating * 18 + index * 35)
    }));
}

export function buyMarketPlayer(profile, listingId) {
    const listing = getMarketListings().find((item) => item.id === listingId);
    if (!listing) return { ok: false, message: 'This transfer listing is no longer available.' };
    if (profile.coins < listing.price) return { ok: false, message: 'Not enough coins for this transfer.' };
    profile.coins -= listing.price;
    const card = makeCard(listing);
    profile.collection.push(card);
    saveProfile(profile);
    return { ok: true, card, message: `${card.name} signed for your club.` };
}

export function listCardForSale(profile, cardId) {
    const card = profile.collection.find((item) => item.id === cardId);
    if (!card) return { ok: false, message: 'Player card not found.' };
    if (profile.squad.includes(cardId)) return { ok: false, message: 'Remove the player from your squad before listing.' };
    if (profile.listings.some((item) => item.cardId === cardId)) return { ok: false, message: 'That player is already listed.' };
    const price = Math.max(250, Math.round(card.rating * 16));
    profile.listings.push({ id: createId('listing'), cardId, name: card.name, rating: card.rating, position: card.position, price });
    saveProfile(profile);
    return { ok: true, message: `${card.name} listed for ${price} coins.` };
}

export function awardMatch(profile, outcome) {
    const reward = outcome === 'win' ? 450 : outcome === 'draw' ? 300 : 180;
    profile.coins += reward;
    profile.matchesPlayed += 1;
    if (outcome === 'win') profile.wins += 1;
    saveProfile(profile);
    return reward;
}
