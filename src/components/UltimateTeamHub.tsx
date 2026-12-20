import React, { useMemo, useState } from 'react';
import {
  Award,
  ChevronRight,
  Play,
  Trophy,
  CloudRain,
  Coins,
  Dumbbell,
  Flame,
  Lock,
  PackageOpen,
  Search,
  ShoppingBag,
  Snowflake,
  Sun,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { ICONICS_EVENT_CARDS, RETRO_CLUBS, TROPICAL_SPLASH_EVENT_CARDS } from '../data/retroDatabase';
import { soundEngine } from '../engine/audioEngine';
import {
  applyBotOverdriveClub,
  buildClubFromUltimateTeam,
  calculateQuickSellValue,
  calculateTeamChemistry,
  calculateTeamRating,
  createStarterOwnedPlayer,
  FORMATION_SLOTS,
  generateInitialMarket,
  generatePackCards,
  getEffectiveCard,
  getPlayStyleTier,
  MAX_PLAYER_LEVEL,
  openTpPack,
  PACK_CATALOG,
  PLAYSTYLE_CATALOG,
  PLAYSTYLE_GOLD_TP_COST,
  PLAYSTYLE_LIST,
  PLAYSTYLE_PLUS_PLUS_TP_COST,
  PLAYSTYLE_SILVER_TP_COST,
  PLAYSTYLE_UNLOCK_LEVEL,
  TP_PACK_CATALOG,
  trainOwnedPlayerLevel,
  trainOwnedPlayerPlayStyle,
} from '../engine/gameLogic';
import {
  FormationName,
  MarketListing,
  MatchConfig,
  MatchWeather,
  OwnedPlayer,
  PackEventId,
  PackType,
  PlayerCard,
  PlayerStats,
  PlayStyleId,
  PositionGroup,
  TpPackType,
  UltimateTeamState,
} from '../types/game';
import { PackWalkoutModal } from './PackWalkoutModal';
import { BallonDorMasterclass } from './BallonDorMasterclass';
import { BALLON_DOR_MASTERCLASS_CARDS } from '../data/ballonDorMasterclass';
import { PlayerCardGraphic, PlayerPortrait } from './PlayerCardGraphic';

interface UltimateTeamHubProps {
  ut: UltimateTeamState;
  onUpdateUt: (next: UltimateTeamState) => void;
  onStartFutMatch: (config: MatchConfig) => void;
  weather: MatchWeather;
  onChangeWeather: (weather: MatchWeather) => void;
  onClose: () => void;
}

type UtTab = 'home' | 'squad' | 'train' | 'store' | 'market' | 'events' | 'divisions';

const STAT_FOCUS_OPTIONS: Array<{ id: keyof PlayerStats | 'balanced'; label: string }> = [
  { id: 'balanced', label: 'Balanced (+1x3)' },
  { id: 'pac', label: 'PAC (+2/+1 DRI)' },
  { id: 'sho', label: 'SHO (+2/+1 PAC)' },
  { id: 'pas', label: 'PAS (+2/+1 DRI)' },
  { id: 'dri', label: 'DRI (+2/+1 PAS)' },
  { id: 'def', label: 'DEF (+2/+1 PHY)' },
  { id: 'phy', label: 'PHY (+2/+1 DEF)' },
];

function getLinkColor(a: PlayerCard | undefined, b: PlayerCard | undefined): string {
  if (!a || !b) return '#ef4444';
  if (a.clubName === b.clubName || (a.league === b.league && a.nationCode === b.nationCode)) {
    return '#22c55e';
  }
  if (
    a.league === b.league ||
    a.nationCode === b.nationCode ||
    a.rarity === 'icon' ||
    b.rarity === 'icon'
  ) {
    return '#eab308';
  }
  return '#ef4444';
}

export const UltimateTeamHub: React.FC<UltimateTeamHubProps> = ({
  ut,
  onUpdateUt,
  onStartFutMatch,
  weather,
  onChangeWeather,
  onClose,
}) => {
  const [tab, setTab] = useState<UtTab>('home');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(9);
  const [selectedTrainId, setSelectedTrainId] = useState<string>(
    () => ut.activeSquad[9] ?? ut.clubPlayers[0]?.instanceId ?? '',
  );
  const [statFocus, setStatFocus] = useState<keyof PlayerStats | 'balanced'>('balanced');
  const [openedPackCards, setOpenedPackCards] = useState<PlayerCard[] | null>(null);
  const [openedPackName, setOpenedPackName] = useState<string>('');
  const [openedPackEventTheme, setOpenedPackEventTheme] = useState<PackEventId | null>(null);
  const [iconicsCategory, setIconicsCategory] = useState<'ATT' | 'MID' | 'DEF'>('ATT');
  const [tpRewardModal, setTpRewardModal] = useState<{ packName: string; awardedTp: number } | null>(
    null,
  );
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [overdriveBot, setOverdriveBot] = useState<boolean>(false);

  // Market filters
  const [marketMode, setMarketMode] = useState<'buy' | 'sell'>('buy');
  const [searchQuery, setSearchQuery] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | PositionGroup>('ALL');
  const [minOvr, setMinOvr] = useState<number>(60);
  const [opponentClubId, setOpponentClubId] = useState<string>(RETRO_CLUBS[0].id);

  const playerMap = useMemo(
    () => new Map(ut.clubPlayers.map((p) => [p.instanceId, p])),
    [ut.clubPlayers],
  );

  const effectiveMap = useMemo(
    () => new Map(ut.clubPlayers.map((p) => [p.instanceId, getEffectiveCard(p)])),
    [ut.clubPlayers],
  );

  const activeCards: PlayerCard[] = useMemo(() => {
    return ut.activeSquad
      .map((id) => effectiveMap.get(id))
      .filter((c): c is PlayerCard => Boolean(c));
  }, [ut.activeSquad, effectiveMap]);

  const teamOvr = useMemo(() => calculateTeamRating(activeCards), [activeCards]);
  const teamChem = useMemo(
    () => calculateTeamChemistry(activeCards, ut.formation),
    [activeCards, ut.formation],
  );

  const activeIdSet = useMemo(() => new Set(ut.activeSquad), [ut.activeSquad]);
  const clubReserves = useMemo(
    () =>
      ut.clubPlayers
        .filter((p) => !activeIdSet.has(p.instanceId))
        .sort(
          (a, b) =>
            (effectiveMap.get(b.instanceId)?.ovr ?? b.card.ovr) -
            (effectiveMap.get(a.instanceId)?.ovr ?? a.card.ovr),
        ),
    [ut.clubPlayers, activeIdSet, effectiveMap],
  );

  const sortedTrainingRoster = useMemo(() => {
    return [...ut.clubPlayers].sort((a, b) => {
      const aOvr = effectiveMap.get(a.instanceId)?.ovr ?? a.card.ovr;
      const bOvr = effectiveMap.get(b.instanceId)?.ovr ?? b.card.ovr;
      if (bOvr !== aOvr) return bOvr - aOvr;
      const aStart = activeIdSet.has(a.instanceId) ? 1 : 0;
      const bStart = activeIdSet.has(b.instanceId) ? 1 : 0;
      return bStart - aStart;
    });
  }, [ut.clubPlayers, activeIdSet, effectiveMap]);

  const selectedTrainPlayer = useMemo(
    () => playerMap.get(selectedTrainId) ?? sortedTrainingRoster[0] ?? null,
    [playerMap, selectedTrainId, sortedTrainingRoster],
  );

  const selectedEffectiveCard = useMemo(
    () => (selectedTrainPlayer ? getEffectiveCard(selectedTrainPlayer) : null),
    [selectedTrainPlayer],
  );

  const inspectorSlotIdx = selectedSlotIdx ?? 9;
  const inspectorOwned = playerMap.get(ut.activeSquad[inspectorSlotIdx] ?? '') ?? null;
  const inspectorCard = inspectorOwned ? (effectiveMap.get(inspectorOwned.instanceId) ?? inspectorOwned.card) : null;

  const slots = FORMATION_SLOTS[ut.formation];
  const trainingPoints = ut.trainingPoints ?? 0;

  // Compute SVG node coordinates & chemistry link segments across pitch lines
  const pitchLinks = useMemo(() => {
    const coords = slots.map((s) => ({
      x: 50 + Math.max(-0.9, Math.min(0.9, s.zNorm)) * 39,
      y: 88 - ((s.xNorm + 0.95) / 1.9) * 74,
    }));

    const edges: Array<{ from: number; to: number }> = [];
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const d = Math.hypot(coords[i].x - coords[j].x, coords[i].y - coords[j].y);
        if (d < 46) {
          edges.push({ from: i, to: j });
        }
      }
    }

    return edges.slice(0, 22).map(({ from, to }) => ({
      key: `${from}-${to}`,
      x1: coords[from].x,
      y1: coords[from].y,
      x2: coords[to].x,
      y2: coords[to].y,
      color: getLinkColor(effectiveMap.get(ut.activeSquad[from]), effectiveMap.get(ut.activeSquad[to])),
    }));
  }, [slots, ut.activeSquad, effectiveMap]);

  const eventPacks = useMemo(() => PACK_CATALOG.filter((p) => p.isEvent), []);
  const standardPacks = useMemo(() => PACK_CATALOG.filter((p) => !p.isEvent), []);
  const iconicsPreviewCards = useMemo(() => {
    const categoryCards = ICONICS_EVENT_CARDS.filter((card) => card.eventCategory === iconicsCategory);
    const primeCards = categoryCards
      .filter((card) => card.eventEdition !== 'young')
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 2);
    const youngCard = categoryCards
      .filter((card) => card.eventEdition === 'young')
      .sort((a, b) => b.ovr - a.ovr)[0];
    return youngCard ? [...primeCards, youngCard] : primeCards;
  }, [iconicsCategory]);
  const tropicalPreviewCards = useMemo(
    () => [...TROPICAL_SPLASH_EVENT_CARDS].sort((a, b) => b.ovr - a.ovr).slice(0, 4),
    [],
  );

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => setFeedbackMsg(null), 2800);
  };

  const handleSwapPlayer = (reserveInstanceId: string) => {
    const targetSlot = selectedSlotIdx ?? 9;
    const nextSquad = [...ut.activeSquad];
    nextSquad[targetSlot] = reserveInstanceId;
    onUpdateUt({ ...ut, activeSquad: nextSquad });
    soundEngine.playMenuClick();
    showToast(`Swapped into ${slots[targetSlot]?.role ?? 'Squad'}!`);
  };

  const handleTrainLevels = (levelsToTrain: number) => {
    if (!selectedTrainPlayer) return;
    let current = selectedTrainPlayer;
    let tp = trainingPoints;
    let trained = 0;

    for (let i = 0; i < levelsToTrain; i++) {
      const res = trainOwnedPlayerLevel(current, statFocus, tp);
      if (!res) break;
      current = res.updated;
      tp = res.remainingTp;
      trained++;
    }

    if (trained === 0) {
      if ((selectedTrainPlayer.level ?? 0) >= MAX_PLAYER_LEVEL) {
        showToast(`${selectedTrainPlayer.card.shortName} is already at Max Level ${MAX_PLAYER_LEVEL}!`);
      } else {
        showToast('Not enough Training Points — Buy TP Packs in Store or win matches!');
      }
      return;
    }

    const oldLvl = selectedTrainPlayer.level ?? 0;
    const newLvl = current.level ?? 0;
    const ovrGained = Math.floor(newLvl / 5) - Math.floor(oldLvl / 5);
    const unlockedPlayStyles = oldLvl < PLAYSTYLE_UNLOCK_LEVEL && newLvl >= PLAYSTYLE_UNLOCK_LEVEL;

    onUpdateUt({
      ...ut,
      trainingPoints: tp,
      clubPlayers: ut.clubPlayers.map((p) => (p.instanceId === current.instanceId ? current : p)),
    });

    soundEngine.playWalkoutChime(ovrGained > 0 || unlockedPlayStyles);
    if (unlockedPlayStyles) {
      showToast(
        `${current.card.shortName} reached Lv ${newLvl}! PlayStyle Foundry UNLOCKED!`,
      );
    } else if (ovrGained > 0) {
      showToast(
        `${current.card.shortName} trained to Lv ${newLvl} (+${ovrGained} OVR)!`,
      );
    } else {
      showToast(`${current.card.shortName} trained +${trained} Lv (Lv ${newLvl}/${MAX_PLAYER_LEVEL})`);
    }
  };

  const handleTrainPlayStyle = (playStyleId: PlayStyleId) => {
    if (!selectedTrainPlayer) return;
    const res = trainOwnedPlayerPlayStyle(selectedTrainPlayer, playStyleId, trainingPoints);
    if (!res) {
      if ((selectedTrainPlayer.level ?? 0) < PLAYSTYLE_UNLOCK_LEVEL) {
        showToast(`Reach Level ${PLAYSTYLE_UNLOCK_LEVEL} first to unlock PlayStyles!`);
      } else if (
        PLAYSTYLE_CATALOG[playStyleId].eventExclusive &&
        !(selectedTrainPlayer.card.eventId === 'tropical_splash' &&
          [...(selectedTrainPlayer.card.playstyles ?? []), ...(selectedTrainPlayer.playstyles ?? [])].some((style) => style.id === playStyleId))
      ) {
        showToast('This PlayStyle is exclusive to Tropical Splash event cards.');
      } else {
        showToast('Insufficient Training Points or PlayStyle already ++');
      }
      return;
    }

    onUpdateUt({
      ...ut,
      trainingPoints: res.remainingTp,
      clubPlayers: ut.clubPlayers.map((p) =>
        p.instanceId === res.updated.instanceId ? res.updated : p,
      ),
    });

    soundEngine.playWalkoutChime(res.grantedTier === 'gold_plus', res.grantedTier === 'gold_plus');
    const tierText =
      res.grantedTier === 'gold_plus'
        ? 'PLAYSTYLE++'
        : res.grantedTier === 'gold'
          ? 'GOLD+'
          : 'SILVER';
    showToast(
      `${selectedTrainPlayer.card.shortName} unlocked ${PLAYSTYLE_CATALOG[playStyleId].name} (${tierText})!`,
    );
  };

  const handleOpenPack = (packType: PackType, useUnopenedIndex?: number) => {
    const def = PACK_CATALOG.find((p) => p.id === packType);
    if (!def) return;

    let nextCoins = ut.coins;
    const nextPacks = [...ut.unopenedPacks];

    if (useUnopenedIndex !== undefined) {
      nextPacks.splice(useUnopenedIndex, 1);
    } else {
      if (ut.coins < def.cost) {
        showToast(`Need ${def.cost.toLocaleString()} coins for ${def.name}`);
        return;
      }
      nextCoins -= def.cost;
    }

    const cards = generatePackCards(packType);
    const newOwned: OwnedPlayer[] = cards.map((c, idx) =>
      createStarterOwnedPlayer(
        c,
        `own_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      ),
    );

    onUpdateUt({
      ...ut,
      coins: nextCoins,
      unopenedPacks: nextPacks,
      clubPlayers: [...newOwned, ...ut.clubPlayers],
    });

    setOpenedPackName(def.name);
    setOpenedPackCards(cards);
    setOpenedPackEventTheme(def.eventTheme ?? null);
    soundEngine.playMenuClick();
  };

  const handleBuyTpPack = (tpPackId: TpPackType) => {
    const def = TP_PACK_CATALOG.find((p) => p.id === tpPackId) ?? TP_PACK_CATALOG[0];
    if (ut.coins < def.cost) {
      showToast(`Need ${def.cost.toLocaleString()} coins for ${def.name}`);
      return;
    }
    const res = openTpPack(tpPackId);
    onUpdateUt({
      ...ut,
      coins: ut.coins - res.pack.cost,
      trainingPoints: trainingPoints + res.awardedTp,
    });
    soundEngine.playTpReward();
    setTpRewardModal({ packName: res.pack.name, awardedTp: res.awardedTp });
  };

  const handleQuickSellCardFromPack = (card: PlayerCard, idx: number) => {
    if (!openedPackCards) return;
    const val = calculateQuickSellValue(card);
    const targetIdx = ut.clubPlayers.findIndex(
      (p) => p.card.id === card.id && !activeIdSet.has(p.instanceId),
    );
    const nextClub = [...ut.clubPlayers];
    if (targetIdx !== -1) {
      nextClub.splice(targetIdx, 1);
    }
    onUpdateUt({
      ...ut,
      coins: ut.coins + val,
      clubPlayers: nextClub,
    });
    const remaining = [...openedPackCards];
    remaining.splice(idx, 1);
    setOpenedPackCards(remaining.length > 0 ? remaining : null);
    showToast(`Quick sold ${card.shortName} for +${val.toLocaleString()} Coins`);
  };

  const filteredMarket = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ut.transferMarket
      .filter((m) => {
        if (posFilter !== 'ALL' && m.card.posGroup !== posFilter) return false;
        if (m.card.ovr < minOvr) return false;
        if (
          q &&
          !m.card.name.toLowerCase().includes(q) &&
          !m.card.clubName.toLowerCase().includes(q) &&
          !m.card.league.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.card.ovr - a.card.ovr);
  }, [ut.transferMarket, searchQuery, posFilter, minOvr]);

  const handleBuyNow = (listing: MarketListing) => {
    if (ut.coins < listing.buyNowPrice) {
      showToast('Not enough coins for Buy Now');
      return;
    }
    const owned = createStarterOwnedPlayer(
      listing.card,
      `own_mkt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    );
    onUpdateUt({
      ...ut,
      coins: ut.coins - listing.buyNowPrice,
      clubPlayers: [owned, ...ut.clubPlayers],
      transferMarket: ut.transferMarket.filter((m) => m.listingId !== listing.listingId),
    });
    soundEngine.playWalkoutChime(listing.card.ovr >= 85);
    showToast(`Signed ${listing.card.name} (${listing.card.ovr}) to your Club!`);
  };

  const handlePlaceBid = (listing: MarketListing) => {
    const nextBid = Math.round((listing.currentBid * 1.1) / 50) * 50;
    if (ut.coins < nextBid) {
      showToast('Insufficient coins to raise bid');
      return;
    }
    if (nextBid >= listing.buyNowPrice) {
      handleBuyNow(listing);
      return;
    }
    if (nextBid >= listing.buyNowPrice * 0.9) {
      const owned = createStarterOwnedPlayer(listing.card, `own_bid_${Date.now()}`);
      onUpdateUt({
        ...ut,
        coins: ut.coins - nextBid,
        clubPlayers: [owned, ...ut.clubPlayers],
        transferMarket: ut.transferMarket.filter((m) => m.listingId !== listing.listingId),
      });
      showToast(`Won bid for ${listing.card.name} at ${nextBid.toLocaleString()} Coins!`);
    } else {
      onUpdateUt({
        ...ut,
        transferMarket: ut.transferMarket.map((m) =>
          m.listingId === listing.listingId ? { ...m, currentBid: nextBid } : m,
        ),
      });
      showToast(`Bid placed: ${nextBid.toLocaleString()} Coins on ${listing.card.shortName}`);
    }
  };

  const handleSellClubPlayer = (owned: OwnedPlayer) => {
    if (activeIdSet.has(owned.instanceId)) {
      showToast('Swap this player out of your Starting XI before selling');
      return;
    }
    const salePrice = Math.max(
      calculateQuickSellValue(owned.card),
      Math.round((owned.card.basePrice * 0.85) / 50) * 50,
    );
    onUpdateUt({
      ...ut,
      coins: ut.coins + salePrice,
      clubPlayers: ut.clubPlayers.filter((p) => p.instanceId !== owned.instanceId),
    });
    showToast(`Sold ${owned.card.shortName} on Transfer Market for +${salePrice.toLocaleString()} Coins`);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060b16]/94 p-3 md:p-5">
      <div className="fut-hub-shell anim-modal w-full max-w-7xl h-[93vh] bg-[#0b1324] border border-white/15 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Top FIFA 22 FUT Header Bar */}
        <div className="fut-hub-header flex items-center justify-between px-5 py-3 border-b border-white/10 bg-[#070c18] gap-4 flex-wrap">
          <div className="flex items-center gap-5 flex-wrap">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Ultimate Team · Record {ut.futWins}W-{ut.futDraws}D-{ut.futLosses}L
              </div>
              <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white leading-none">
                {ut.clubName}
              </h2>
            </div>

            <div className="fut-hub-nav flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-white/10 flex-wrap">
              <button type="button" onClick={() => { soundEngine.playMenuClick(); setTab('home'); }} className={tab === 'home' ? 'flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider bg-[#d6b45d] text-slate-950 border-b-2 border-white' : 'flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider text-slate-300 hover:text-white border-b-2 border-transparent'}>Hub</button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playMenuClick();
                  setTab('squad');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer border-b-2 ${
                  tab === 'squad'
                    ? 'bg-amber-400 text-slate-950 border-white'
                    : 'text-slate-300 hover:text-white border-transparent'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Squad</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playMenuClick();
                  setTab('train');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer border-b-2 ${
                  tab === 'train'
                    ? 'bg-emerald-400 text-slate-950 border-white'
                    : 'text-slate-300 hover:text-white border-transparent'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5" />
                <span>Training Lab</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playMenuClick();
                  setTab('store');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer border-b-2 ${
                  tab === 'store'
                    ? 'bg-amber-400 text-slate-950 border-white'
                    : 'text-slate-300 hover:text-white border-transparent'
                }`}
              >
                <PackageOpen className="w-3.5 h-3.5" />
                <span>
                  Store &amp; TP Packs{ut.unopenedPacks.length > 0 ? ` (${ut.unopenedPacks.length})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playMenuClick();
                  setTab('market');
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer border-b-2 ${
                  tab === 'market'
                    ? 'bg-sky-400 text-slate-950 border-white'
                    : 'text-slate-300 hover:text-white border-transparent'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Transfer Market</span>
              </button>
              <button type="button" onClick={() => { soundEngine.playMenuClick(); setTab('events'); }} className={tab === 'events' ? 'flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider bg-[#d6b45d] text-slate-950 border-b-2 border-white' : 'flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider text-slate-300 hover:text-white border-b-2 border-transparent'}><Award className="w-3.5 h-3.5" /><span>Events</span></button>
              <button type="button" onClick={() => { soundEngine.playMenuClick(); setTab('divisions'); }} className={tab === 'divisions' ? 'flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider bg-[#d6b45d] text-slate-950 border-b-2 border-white' : 'flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold uppercase tracking-wider text-slate-300 hover:text-white border-b-2 border-transparent'}><Trophy className="w-3.5 h-3.5" /><span>Divisions</span></button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-3 text-xs font-mono-tabular">
              <div className="text-slate-300">
                OVR{' '}
                <span className={`text-base font-black ml-1 ${teamOvr >= 100 ? 'text-lime-300' : 'text-white'}`}>
                  {teamOvr}
                </span>
              </div>
              <div className="text-slate-300">
                CHEM <span className="text-base font-bold text-emerald-400 ml-1">{teamChem}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playMenuClick();
                  setTab('store');
                }}
                className="flex items-center gap-1.5 bg-slate-950 hover:bg-slate-900 border border-emerald-500/50 px-2.5 py-1.5 rounded-lg cursor-pointer"
                title="Buy TP Packs in Store or win matches"
              >
                <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-sm font-bold text-emerald-300">{trainingPoints} TP</span>
              </button>
              <div className="flex items-center gap-1.5 bg-slate-950 border border-amber-500/40 px-3 py-1.5 rounded-lg">
                <Coins className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-bold text-amber-300">
                  {ut.coins.toLocaleString()}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuClick();
                onClose();
              }}
              aria-label="Close Ultimate Team"
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {feedbackMsg && (
          <div className="anim-banner-pop bg-emerald-950 border-b border-emerald-600/60 px-6 py-2 text-xs font-semibold text-emerald-200">
            {feedbackMsg}
          </div>
        )}

        {tab === 'home' && (
          <div className="anim-tab flex-1 overflow-y-auto p-5 md:p-7 space-y-5">
            <div className="rounded-2xl border border-[#d6b45d]/25 bg-gradient-to-r from-[#1c1b17] via-[#101214] to-[#080a0d] p-5 md:p-7 relative overflow-hidden">
              <div className="absolute -right-10 -top-16 h-64 w-64 rounded-full border border-[#e5cb85]/20 bg-[#d6b45d]/[.06] shadow-[0_0_100px_rgba(219,180,91,.1)]" />
              <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
                <div><div className="text-[10px] font-black uppercase tracking-[.24em] text-[#d6b45d]">Ultimate Team · Club overview</div><h3 className="mt-2 font-display text-3xl md:text-5xl font-black uppercase text-white">{ut.clubName}</h3><p className="mt-2 text-xs md:text-sm text-slate-400">Your club hub. Jump into your gameplan, packs, live events, transfer market or division campaign.</p></div>
                <div className="flex gap-3 text-xs font-mono-tabular"><div className="rounded-xl border border-[#d6b45d]/25 bg-black/35 px-4 py-3"><div className="text-[9px] uppercase text-slate-400">Club OVR</div><strong className="text-2xl text-white">{teamOvr}</strong></div><div className="rounded-xl border border-emerald-400/20 bg-black/35 px-4 py-3"><div className="text-[9px] uppercase text-slate-400">Chemistry</div><strong className="text-2xl text-emerald-300">{teamChem}</strong></div></div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              <button type="button" onClick={() => setTab('squad')} className="bdm-hub-tile"><Users className="h-6 w-6 text-[#e3c677]" /><span><strong>Team &amp; Gameplan</strong><small>Starting XI · formation · chemistry · tactics</small></span><ChevronRight className="ml-auto h-5 w-5" /></button>
              <button type="button" onClick={() => setTab('store')} className="bdm-hub-tile"><PackageOpen className="h-6 w-6 text-[#e3c677]" /><span><strong>Packs &amp; TP</strong><small>Open player packs · Training Point vault</small></span><ChevronRight className="ml-auto h-5 w-5" /></button>
              <button type="button" onClick={() => setTab('events')} className="bdm-hub-tile bdm-hub-tile-feature"><Award className="h-6 w-6 text-[#f3d98b]" /><span><strong>Events</strong><small>Ballon d’Or Masterclass · Reliving the Run</small></span><ChevronRight className="ml-auto h-5 w-5" /></button>
              <button type="button" onClick={() => setTab('divisions')} className="bdm-hub-tile"><Trophy className="h-6 w-6 text-amber-300" /><span><strong>Divisions</strong><small>Earn wins · climb the division ladder</small></span><ChevronRight className="ml-auto h-5 w-5" /></button>
              <button type="button" onClick={() => setTab('train')} className="bdm-hub-tile"><Dumbbell className="h-6 w-6 text-emerald-300" /><span><strong>Training Lab</strong><small>Upgrade player ratings and PlayStyles</small></span><ChevronRight className="ml-auto h-5 w-5" /></button>
              <button type="button" onClick={() => setTab('market')} className="bdm-hub-tile"><ShoppingBag className="h-6 w-6 text-sky-300" /><span><strong>Transfer Market</strong><small>Find, bid for or sell players</small></span><ChevronRight className="ml-auto h-5 w-5" /></button>
            </div>
          </div>
        )}

        {/* TAB 1: FIFA 22 FUT PITCH        {/* TAB 1: FIFA 22 FUT PITCH + CHEMISTRY LINKS + RIGHT INSPECTOR + BOTTOM BENCH STRIP */}
        {tab === 'squad' && (
          <div className="anim-tab flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* Pitch Formation Canvas + Bench Strip */}
            <div className="lg:col-span-8 relative bg-gradient-to-b from-[#0b2f19] via-[#134e29] to-[#082413] p-3.5 overflow-hidden flex flex-col justify-between gap-2.5">
              {/* Top Squad Control Bar */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold uppercase text-emerald-200">Formation:</span>
                  {(['4-3-3', '4-2-3-1', '4-4-2', '4-1-2-1-2'] as FormationName[]).map((fm) => (
                    <button
                      key={fm}
                      type="button"
                      onClick={() => {
                        soundEngine.playMenuClick();
                        onUpdateUt({ ...ut, formation: fm });
                      }}
                      className={`px-2.5 py-1 rounded text-xs font-mono-tabular font-bold cursor-pointer ${
                        ut.formation === fm
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-950/65 text-slate-200 hover:bg-slate-900'
                      }`}
                    >
                      {fm}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    aria-label="Select FUT opponent"
                    value={opponentClubId}
                    onChange={(e) => setOpponentClubId(e.target.value)}
                    className="bg-slate-950/85 border border-emerald-700 rounded-lg px-2.5 py-1.5 text-xs text-white max-w-[215px]"
                  >
                    {RETRO_CLUBS.map((c) => (
                      <option key={c.id} value={c.id}>
                        vs {c.name} ({c.ovr})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playMenuClick();
                      setOverdriveBot((v) => !v);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold uppercase tracking-wider border cursor-pointer transition-colors ${
                      overdriveBot
                        ? 'bg-rose-600 border-amber-300 text-white shadow'
                        : 'bg-slate-950/75 border-slate-600 text-slate-300 hover:border-rose-400'
                    }`}
                    title="Boost opponent AI squad over 100 OVR & 100+ Stats"
                  >
                    <Flame className="w-3 h-3 inline mr-1" />
                    Bot 100+ {overdriveBot ? 'ON' : 'OFF'}
                  </button>

                  <div className="flex items-center gap-1 bg-slate-950/80 border border-slate-700 rounded-lg p-0.5" role="radiogroup" aria-label="FUT match weather">
                    {(['sunny', 'rain', 'snow'] as const).map((weatherId) => {
                      const active = weather === weatherId;
                      const Icon = weatherId === 'rain' ? CloudRain : weatherId === 'snow' ? Snowflake : Sun;
                      return (
                        <button
                          key={weatherId}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={`Weather ${weatherId}`}
                          title={`Weather: ${weatherId[0].toUpperCase()}${weatherId.slice(1)}`}
                          onClick={() => {
                            soundEngine.playMenuClick();
                            onChangeWeather(weatherId);
                          }}
                          className={`p-1.5 rounded cursor-pointer transition-colors ${
                            active
                              ? weatherId === 'sunny'
                                ? 'bg-amber-400/20 text-amber-200'
                                : weatherId === 'rain'
                                  ? 'bg-sky-500/25 text-sky-200'
                                  : 'bg-cyan-100/20 text-cyan-100'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const futHome = buildClubFromUltimateTeam(ut);
                      const baseOpp =
                        RETRO_CLUBS.find((c) => c.id === opponentClubId) ?? RETRO_CLUBS[0];
                      const opp = overdriveBot ? applyBotOverdriveClub(baseOpp, 104) : baseOpp;
                      onStartFutMatch({
                        mode: 'ultimate_team',
                        homeClub: futHome,
                        awayClub: opp,
                        difficulty: overdriveBot ? 'world-class' : 'professional',
                        halfDurationSec: 75,
                        weather,
                      });
                    }}
                    className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-lg font-extrabold uppercase tracking-wider cursor-pointer transition-transform hover:-translate-y-0.5"
                  >
                    Play FUT Match
                  </button>
                </div>
              </div>

              {/* Pitch Surface with Dynamic SVG Chemistry Link Lines */}
              <div className="relative flex-1 min-h-0 border border-white/25 rounded-xl bg-emerald-950/25 overflow-y-auto px-3 py-3 flex flex-col justify-center">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  {/* Crisp Pitch Markings */}
                  <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" />
                  <circle cx="50" cy="50" r="11" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" />
                  <rect x="28" y="0" width="44" height="14" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" />
                  <rect x="28" y="86" width="44" height="14" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" />

                  {/* Dynamic Chemistry Link Lines (Green / Amber / Red) */}
                  {pitchLinks.map((lnk) => (
                    <line
                      key={lnk.key}
                      x1={lnk.x1}
                      y1={lnk.y1}
                      x2={lnk.x2}
                      y2={lnk.y2}
                      stroke={lnk.color}
                      strokeWidth="1.05"
                      strokeOpacity="0.72"
                      strokeLinecap="round"
                    />
                  ))}
                </svg>

                <div className="relative z-10 flex flex-col justify-between gap-2 my-auto py-1">
                  {[
                    ut.activeSquad
                      .map((instId, idx) => ({ instId, idx, slot: slots[idx] }))
                      .filter((item) => item.slot && item.slot.xNorm >= 0.1),
                    ut.activeSquad
                      .map((instId, idx) => ({ instId, idx, slot: slots[idx] }))
                      .filter((item) => item.slot && item.slot.xNorm < 0.1 && item.slot.xNorm >= -0.45),
                    ut.activeSquad
                      .map((instId, idx) => ({ instId, idx, slot: slots[idx] }))
                      .filter((item) => item.slot && item.slot.xNorm < -0.45 && item.slot.xNorm > -0.85),
                    ut.activeSquad
                      .map((instId, idx) => ({ instId, idx, slot: slots[idx] }))
                      .filter((item) => item.slot && item.slot.xNorm <= -0.85),
                  ].map((row, rowIdx) => (
                    <div key={rowIdx} className="flex items-center justify-center gap-3 md:gap-5 flex-wrap">
                      {row.map(({ instId, idx, slot }) => {
                        const effCard = effectiveMap.get(instId);
                        if (!effCard) return null;
                        return (
                          <div key={`${instId}_${idx}`} className="flex flex-col items-center gap-0.5">
                            <span className="text-[10px] font-mono-tabular font-bold text-lime-200 bg-black/45 px-1.5 rounded">
                              {slot.role}
                            </span>
                            <PlayerCardGraphic
                              card={effCard}
                              compact
                              selected={inspectorSlotIdx === idx}
                              onClick={() => {
                                soundEngine.playMenuClick();
                                setSelectedSlotIdx(idx);
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom Bench / SUB Strip (replicating FIFA 22 FUT Squad bottom dock) */}
              <div className="bg-[#070d19]/90 border border-white/15 rounded-lg px-3 py-1.5 flex items-center gap-2.5 overflow-x-auto shrink-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 shrink-0 px-1">
                  SUB / RES
                </span>
                {clubReserves.slice(0, 7).map((owned) => {
                  const eff = effectiveMap.get(owned.instanceId) ?? owned.card;
                  return (
                    <button
                      key={owned.instanceId}
                      type="button"
                      onClick={() => handleSwapPlayer(owned.instanceId)}
                      title={`Swap ${eff.name} into slot ${slots[inspectorSlotIdx]?.role}`}
                      className="shrink-0 flex items-center gap-2 px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-white/15 hover:border-amber-400 text-left transition-transform hover:-translate-y-0.5 cursor-pointer"
                    >
                      <span className="font-display text-lg font-black text-amber-300 tabular-nums">
                        {eff.ovr}
                      </span>
                      <div className="leading-tight">
                        <div className="text-[11px] font-bold text-white whitespace-nowrap">
                          {eff.shortName}
                        </div>
                        <div className="text-[9px] text-slate-400 font-mono-tabular">
                          {eff.position} · Swap In
                        </div>
                      </div>
                    </button>
                  );
                })}
                {clubReserves.length === 0 && (
                  <span className="text-[11px] text-slate-400">
                    Open Store Packs or visit Market to add bench players
                  </span>
                )}
              </div>
            </div>

            {/* Right Sidebar: Selected Player Inspector + Reserve Swap Drawer */}
            <div className="lg:col-span-4 border-l border-white/10 bg-[#080f1e] flex flex-col overflow-hidden">
              {/* FIFA 22 Right Player Quick-Inspector */}
              {inspectorOwned && inspectorCard && (
                <div className="p-4 border-b border-white/10 bg-gradient-to-b from-[#0d1830] to-[#080f1e] space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-16 rounded-full bg-slate-900 border-2 border-amber-400/70 flex items-center justify-center shrink-0 overflow-hidden">
                      <PlayerPortrait card={inspectorCard} jerseyFill="#eab308" compact />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400">
                          {slots[inspectorSlotIdx]?.role} · {inspectorCard.clubShort}
                        </span>
                        <span className="text-[10px] font-mono-tabular text-emerald-300 font-bold">
                          LV {inspectorOwned.level ?? 0}/{MAX_PLAYER_LEVEL}
                        </span>
                      </div>
                      <div className="font-display text-2xl font-black uppercase text-white truncate">
                        {inspectorCard.name}
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span
                          className={`font-display text-2xl font-black tabular-nums ${
                            inspectorCard.ovr >= 100 ? 'text-lime-300' : 'text-amber-300'
                          }`}
                        >
                          {inspectorCard.ovr} OVR
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playMenuClick();
                            setSelectedTrainId(inspectorOwned.instanceId);
                            setTab('train');
                          }}
                          className="text-[11px] font-bold text-emerald-300 hover:text-emerald-200 underline underline-offset-2 cursor-pointer"
                        >
                          Train in Lab →
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 6 Stat Mini Bars matching FIFA 22 right column */}
                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono-tabular">
                    {(['pac', 'sho', 'pas', 'dri', 'def', 'phy'] as const).map((k) => {
                      const val = inspectorCard.stats[k];
                      return (
                        <div
                          key={k}
                          className="flex items-center justify-between bg-slate-950/70 border border-white/10 rounded px-2 py-1"
                        >
                          <span className="text-slate-400 uppercase">{k}</span>
                          <span className={`font-bold ${val >= 100 ? 'text-lime-300' : 'text-white'}`}>
                            {val}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Reserves List */}
              <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-white">
                    Club Reserves ({clubReserves.length})
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Click Swap In to replace {inspectorCard?.shortName ?? 'slot'}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {clubReserves.length === 0 ? (
                  <div className="text-xs text-slate-400 p-4 text-center border border-dashed border-slate-800 rounded-lg">
                    No players on the bench. Open packs in the Store or sign players on the Transfer Market!
                  </div>
                ) : (
                  clubReserves.map((owned) => {
                    const eff = effectiveMap.get(owned.instanceId) ?? owned.card;
                    return (
                      <div
                        key={owned.instanceId}
                        className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-lg px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-mono-tabular text-sm font-extrabold ${
                                eff.ovr >= 100 ? 'text-lime-300' : 'text-amber-400'
                              }`}
                            >
                              {eff.ovr}
                            </span>
                            <span className="text-xs font-bold text-slate-300">
                              {eff.position}
                            </span>
                            <span className="text-sm font-semibold text-white truncate">
                              {eff.name}
                            </span>
                            {(owned.level ?? 0) > 0 && (
                              <span className="text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/60">
                                LV {owned.level}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {eff.clubName} · {eff.eraSeason}
                            {(eff.playstyles?.length ?? 0) > 0
                              ? ` · ${eff.playstyles?.length} PlayStyle`
                              : ''}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSwapPlayer(owned.instanceId)}
                          className="ml-2 px-3 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shrink-0 cursor-pointer"
                        >
                          Swap In
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TRAINING LAB & 15 OUTFIELD / GK PLAYSTYLES (++ UPGRADES + 100+ UNCAPPED RATINGS) */}
        {tab === 'train' && (
          <div className="anim-tab flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* Roster List */}
            <div className="lg:col-span-4 border-r border-white/10 bg-slate-950/50 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-white/10">
                <div className="text-sm font-bold text-white">Select Club Player to Train</div>
                <div className="text-xs text-slate-400">
                  Uncapped Over-100 OVR · +1 OVR / 5 Lv · 15 Outfield & GK PlayStyles (Silver / Gold+ / ++)
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {sortedTrainingRoster.map((owned) => {
                  const eff = effectiveMap.get(owned.instanceId) ?? owned.card;
                  const isSelected = selectedTrainPlayer?.instanceId === owned.instanceId;
                  const isStarter = activeIdSet.has(owned.instanceId);
                  const lvl = owned.level ?? 0;
                  const psCount = eff.playstyles?.length ?? 0;
                  return (
                    <button
                      key={owned.instanceId}
                      type="button"
                      onClick={() => {
                        soundEngine.playMenuClick();
                        setSelectedTrainId(owned.instanceId);
                      }}
                      className={`w-full text-left flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-950/75 border-emerald-400 text-white'
                          : 'bg-slate-900/80 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono-tabular text-sm font-extrabold ${
                              eff.ovr >= 100 ? 'text-lime-300' : 'text-amber-400'
                            }`}
                          >
                            {eff.ovr}
                          </span>
                          <span className="text-[11px] font-bold text-slate-300">
                            {eff.position}
                          </span>
                          <span className="text-sm font-semibold truncate">{eff.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                          <span>{isStarter ? 'Starting XI' : 'Reserve'}</span>
                          <span>·</span>
                          <span className="text-emerald-300 font-mono-tabular font-semibold">
                            LV {lvl}/{MAX_PLAYER_LEVEL}
                          </span>
                          {psCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-fuchsia-300 font-semibold">
                                {psCount} PlayStyle{psCount > 1 ? 's' : ''}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Training Controls & PlayStyle++ Foundry */}
            {selectedTrainPlayer && selectedEffectiveCard && (
              <div className="lg:col-span-8 overflow-y-auto p-5 space-y-5 bg-slate-900/50">
                {(() => {
                  const lvl = selectedTrainPlayer.level ?? 0;
                  const up = selectedTrainPlayer.statUpgrades ?? {
                    pac: 0,
                    sho: 0,
                    pas: 0,
                    dri: 0,
                    def: 0,
                    phy: 0,
                  };
                  const ovrGained = Math.floor(lvl / 5);
                  const nextMilestone = Math.min(MAX_PLAYER_LEVEL, (Math.floor(lvl / 5) + 1) * 5);
                  const levelsLeftToMilestone = Math.max(1, nextMilestone - lvl);
                  const levelsLeftMax = MAX_PLAYER_LEVEL - lvl;
                  const fiveStepCount = Math.min(5, levelsLeftMax);
                  const unlockedFoundry = lvl >= PLAYSTYLE_UNLOCK_LEVEL;

                  return (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                        <div className="md:col-span-4 flex justify-center">
                          <div className="w-56">
                            <PlayerCardGraphic card={selectedEffectiveCard} />
                          </div>
                        </div>

                        <div className="md:col-span-8 space-y-4">
                          <div className="bg-slate-950/85 border border-white/10 rounded-xl p-4 space-y-2.5">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                                  Uncapped Progression (100+ Enabled) · {trainingPoints} TP Available
                                </div>
                                <div className="font-display text-2xl font-extrabold text-white">
                                  Level {lvl} / {MAX_PLAYER_LEVEL}{' '}
                                  <span className="text-sm font-sans font-bold text-amber-300 ml-1">
                                    (+{ovrGained} OVR)
                                  </span>
                                  {selectedEffectiveCard.ovr >= 100 && (
                                    <span className="ml-2 px-2 py-0.5 rounded bg-lime-400 text-slate-950 text-[10px] font-black uppercase">
                                      100+ OVERDRIVE
                                    </span>
                                  )}
                                </div>
                              </div>
                              {lvl < MAX_PLAYER_LEVEL && (
                                <div className="text-xs text-slate-300 font-mono-tabular">
                                  Next +1 OVR in {levelsLeftToMilestone} Lv (Lv {nextMilestone})
                                </div>
                              )}
                            </div>

                            <div className="h-2.5 w-full bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-emerald-500 via-amber-400 to-lime-300 transition-all duration-300"
                                style={{ width: `${(lvl / MAX_PLAYER_LEVEL) * 100}%` }}
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-1">
                              <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900 px-3 py-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Preferred foot</span>
                                <span className="text-xs font-extrabold uppercase text-white">
                                  {(selectedEffectiveCard.preferredFoot || 'right') === 'both'
                                    ? 'Both'
                                    : (selectedEffectiveCard.preferredFoot || 'right') === 'left' ? 'Left' : 'Right'}
                                </span>
                              </div>
                              <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900 px-3 py-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Weak foot</span>
                                <span className="text-xs font-extrabold text-amber-300">{selectedEffectiveCard.weakFoot}/5</span>
                              </div>
                            </div>

                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                              {(['pac', 'sho', 'pas', 'dri', 'def', 'phy'] as const).map((k) => {
                                const val = selectedEffectiveCard.stats[k];
                                const delta = up[k] ?? 0;
                                return (
                                  <div
                                    key={k}
                                    className={`rounded-lg px-2.5 py-2 text-center border ${
                                      val >= 100
                                        ? 'bg-lime-950/50 border-lime-400/60'
                                        : 'bg-slate-900 border-slate-800'
                                    }`}
                                  >
                                    <div className="text-[10px] font-bold uppercase text-slate-400">
                                      {k}
                                    </div>
                                    <div
                                      className={`font-mono-tabular text-lg font-extrabold ${
                                        val >= 100 ? 'text-lime-300' : 'text-white'
                                      }`}
                                    >
                                      {val}
                                    </div>
                                    <div className="text-[10px] font-mono-tabular font-bold text-emerald-400 h-3.5">
                                      {delta > 0 ? `+${delta}` : '—'}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <div>
                              <div className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">
                                Stat Training Focus (Applies to Live Gameplay)
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {STAT_FOCUS_OPTIONS.map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      soundEngine.playMenuClick();
                                      setStatFocus(opt.id);
                                    }}
                                    className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer border ${
                                      statFocus === opt.id
                                        ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 pt-1 flex-wrap">
                              <button
                                type="button"
                                disabled={lvl >= MAX_PLAYER_LEVEL || trainingPoints < 1}
                                onClick={() => handleTrainLevels(1)}
                                className={`px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                                  lvl < MAX_PLAYER_LEVEL && trainingPoints >= 1
                                    ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                }`}
                              >
                                Train +1 Level (1 TP)
                              </button>
                              <button
                                type="button"
                                disabled={lvl >= MAX_PLAYER_LEVEL || trainingPoints < fiveStepCount || fiveStepCount < 2}
                                onClick={() => handleTrainLevels(fiveStepCount)}
                                className={`px-4 py-2 rounded-lg text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                                  lvl < MAX_PLAYER_LEVEL && trainingPoints >= fiveStepCount && fiveStepCount >= 2
                                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                }`}
                              >
                                Train +{fiveStepCount} Levels ({fiveStepCount} TP)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.playMenuClick();
                                  setTab('store');
                                }}
                                className="px-3 py-2 rounded-lg bg-cyan-950/70 hover:bg-cyan-900 border border-cyan-500/50 text-cyan-200 text-xs font-bold uppercase cursor-pointer"
                              >
                                Buy TP Packs in Store
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 16 Outfield & Goalkeeper PlayStyles + PlayStyle++ Foundry (Lv 15+) */}
                      <div className="bg-slate-950/85 border border-white/10 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-amber-400" />
                            <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                              PlayStyle++ Foundry ({PLAYSTYLE_LIST.length} Styles · Silver → Gold+ → ++)
                            </h3>
                          </div>
                          <div
                            className={`px-3 py-1 rounded text-xs font-bold uppercase flex items-center gap-1.5 ${
                              unlockedFoundry
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/60'
                                : 'bg-slate-900 text-slate-400 border border-slate-700'
                            }`}
                          >
                            {!unlockedFoundry && <Lock className="w-3.5 h-3.5" />}
                            <span>
                              {unlockedFoundry
                                ? `Unlocked at Lv ${lvl} · Equip & Upgrade Any PlayStyle`
                                : `Reach Lv ${PLAYSTYLE_UNLOCK_LEVEL} to Unlock (${PLAYSTYLE_UNLOCK_LEVEL - lvl} Lv left)`}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          {[...PLAYSTYLE_LIST]
                            .sort((a, b) => {
                              const isGkSelected = selectedEffectiveCard.posGroup === 'GK';
                              const aMatch = isGkSelected ? (a.roleHint === 'gk' ? 0 : 1) : a.roleHint === 'gk' ? 1 : 0;
                              const bMatch = isGkSelected ? (b.roleHint === 'gk' ? 0 : 1) : b.roleHint === 'gk' ? 1 : 0;
                              return aMatch - bMatch;
                            })
                            .map((ps) => {
                            const tier = getPlayStyleTier(selectedEffectiveCard.playstyles, ps.id);
                            const isPlusPlus = tier === 'gold_plus';
                            const isGold = tier === 'gold';
                            const isSilver = tier === 'silver';
                            const tpCost = isGold
                              ? PLAYSTYLE_PLUS_PLUS_TP_COST
                              : isSilver
                                ? PLAYSTYLE_GOLD_TP_COST
                                : PLAYSTYLE_SILVER_TP_COST;
                            const isGoalkeeper = selectedEffectiveCard.posGroup === 'GK';
                            const roleAllowed = ps.roleHint === 'any' ||
                              (ps.roleHint === 'gk' && isGoalkeeper) ||
                              (ps.roleHint === 'outfield' && !isGoalkeeper);
                            const ownsExclusiveStyle = selectedTrainPlayer?.card.eventId === 'tropical_splash' &&
                              (selectedEffectiveCard.playstyles ?? []).some((style) => style.id === ps.id);
                            const canUpgrade =
                              unlockedFoundry && roleAllowed && (!ps.eventExclusive || ownsExclusiveStyle) && !isPlusPlus && trainingPoints >= tpCost;

                            return (
                              <div
                                key={ps.id}
                                className="rounded-lg border p-3 flex flex-col justify-between gap-2.5 bg-slate-900/90 transition-transform duration-150 hover:-translate-y-0.5"
                                style={{
                                  borderColor: isPlusPlus
                                    ? '#e879f9'
                                    : isGold
                                      ? '#f59e0b'
                                      : isSilver
                                        ? '#cbd5e1'
                                        : ps.roleHint === 'gk' && selectedEffectiveCard.posGroup === 'GK'
                                          ? '#1e3a5f'
                                          : '#1e293b',
                                }}
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span
                                        className="text-xs font-extrabold uppercase tracking-wider truncate"
                                        style={{ color: ps.accentColor }}
                                      >
                                        {ps.name}
                                      </span>
                                      {ps.roleHint !== 'any' && (
                                        <span className={`px-1 py-0.5 rounded border text-[9px] font-black uppercase ${
                                          ps.roleHint === 'gk'
                                            ? 'bg-sky-950 border-sky-500/50 text-sky-300'
                                            : 'bg-cyan-950 border-cyan-500/50 text-cyan-300'
                                        }`}>
                                          {ps.roleHint === 'gk' ? 'GK' : 'OUTFIELD'}
                                        </span>
                                      )}
                                      {ps.eventExclusive && (
                                        <span className="px-1 py-0.5 rounded border border-teal-500/50 bg-teal-950 text-[9px] font-black uppercase text-teal-200">
                                          EVENT ONLY
                                        </span>
                                      )}
                                    </div>
                                    {isPlusPlus ? (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-300 via-fuchsia-400 to-amber-300 text-slate-950 text-[10px] font-black uppercase">
                                        <Zap className="w-3 h-3" />
                                        PlayStyle++
                                      </span>
                                    ) : isGold ? (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                                        <Award className="w-3 h-3" />
                                        Gold+
                                      </span>
                                    ) : isSilver ? (
                                      <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-950 text-[10px] font-black uppercase">
                                        Silver
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-mono-tabular text-slate-500 uppercase">
                                        Unequipped
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                                    {ps.description}
                                  </p>
                                  <div className="mt-1.5 text-[10px] text-slate-400 space-y-0.5">
                                    <div>
                                      <strong className="text-slate-200">Silver:</strong>{' '}
                                      {ps.silverEffect}
                                    </div>
                                    <div>
                                      <strong className="text-amber-300">Gold+:</strong>{' '}
                                      {ps.goldEffect}
                                    </div>
                                    <div>
                                      <strong className="text-fuchsia-300">++:</strong>{' '}
                                      {ps.goldPlusEffect}
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={!canUpgrade}
                                  onClick={() => handleTrainPlayStyle(ps.id)}
                                  className={`w-full py-1.5 rounded text-[11px] font-extrabold uppercase tracking-wider cursor-pointer ${
                                    isPlusPlus
                                      ? 'bg-fuchsia-950/70 text-fuchsia-300 border border-fuchsia-500/50 cursor-default'
                                      : canUpgrade
                                        ? isGold
                                          ? 'bg-gradient-to-r from-amber-300 via-fuchsia-400 to-amber-300 text-slate-950 hover:brightness-110'
                                          : isSilver
                                            ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                            : 'bg-slate-200 hover:bg-white text-slate-950'
                                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  {isPlusPlus
                                    ? 'PlayStyle++ Maxed'
                                    : !roleAllowed
                                      ? (ps.roleHint === 'gk' ? 'Goalkeepers Only' : 'Outfield Players Only')
                                      : !unlockedFoundry
                                        ? `Unlock Lv ${PLAYSTYLE_UNLOCK_LEVEL}`
                                        : isGold
                                        ? `Upgrade ++ (${PLAYSTYLE_PLUS_PLUS_TP_COST} TP)`
                                        : isSilver
                                          ? `Upgrade Gold+ (${PLAYSTYLE_GOLD_TP_COST} TP)`
                                          : `Unlock Silver (${PLAYSTYLE_SILVER_TP_COST} TP)`}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: STORE (TP PACKS + EVENT PACKS + WALKOUT PACKS) */}
        {tab === 'store' && (
          <div className="anim-tab flex-1 overflow-y-auto p-6 space-y-7">
            {ut.unopenedPacks.length > 0 && (
              <div>
                <h3 className="font-display text-2xl font-bold text-white uppercase mb-3">
                  My Unopened Packs ({ut.unopenedPacks.length})
                </h3>
                <div className="flex items-center gap-3 flex-wrap">
                  {ut.unopenedPacks.map((packType, idx) => {
                    const def = PACK_CATALOG.find((p) => p.id === packType) ?? PACK_CATALOG[0];
                    return (
                      <div
                        key={`${packType}_${idx}`}
                        className="bg-slate-950 border border-amber-400/60 rounded-xl p-4 w-64 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-bold uppercase text-amber-400">
                            {def.badgeText ?? 'Earned Reward Pack'}
                          </div>
                          <div className="font-display text-xl font-extrabold text-white">
                            {def.name}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenPack(packType, idx)}
                          className="w-full py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold uppercase cursor-pointer"
                        >
                          Open Pack Now
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Buyable Training Point (TP) Packs */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Dumbbell className="w-5 h-5 text-emerald-400" />
                <h3 className="font-display text-2xl font-extrabold text-white uppercase">
                  Training Point (TP) Packs (Power Leveling &amp; PlayStyle++)
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {TP_PACK_CATALOG.map((tpPack) => {
                  const canAfford = ut.coins >= tpPack.cost;
                  return (
                    <div
                      key={tpPack.id}
                      className="rounded-xl p-4 flex flex-col justify-between gap-4 border-2 bg-gradient-to-br from-slate-950 via-[#091b24] to-slate-950 shadow-xl transition-transform duration-150 hover:-translate-y-1"
                      style={{ borderColor: tpPack.accentColor }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span
                            className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider text-slate-950"
                            style={{ backgroundColor: tpPack.accentColor }}
                          >
                            {tpPack.badgeText}
                          </span>
                          <span className="font-mono-tabular text-xs font-black text-emerald-300">
                            +{tpPack.minTp}–{tpPack.maxTp} TP
                          </span>
                        </div>
                        <div className="font-display text-2xl font-extrabold text-white uppercase">
                          {tpPack.name}
                        </div>
                        <p className="text-xs text-slate-300 mt-1">{tpPack.subtitle}</p>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-mono-tabular">
                          <span className="text-emerald-300">Instant Training Points</span>
                          <span className="font-bold text-amber-300">
                            {tpPack.cost.toLocaleString()} Coins
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => handleBuyTpPack(tpPack.id)}
                          className={`w-full py-2.5 rounded-lg text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                            canAfford
                              ? 'text-slate-950 hover:brightness-110'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                          style={canAfford ? { backgroundColor: tpPack.accentColor } : undefined}
                        >
                          {canAfford ? 'Buy & Claim TP Pack' : 'Need More Coins'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bespoke Event Packs */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-5 h-5 text-cyan-400" />
                <h3 className="font-display text-2xl font-extrabold text-white uppercase">
                  Limited Event Packs · Special Rosters & Themed Walkouts
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {eventPacks.map((pack) => {
                  const canAfford = ut.coins >= pack.cost;
                  return (
                    <div
                      key={pack.id}
                      className="rounded-xl p-4 flex flex-col justify-between gap-4 border-2 bg-gradient-to-br from-slate-950 via-[#0d162c] to-slate-950 shadow-xl transition-transform duration-150 hover:-translate-y-1"
                      style={{ borderColor: pack.accentColor }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span
                            className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider text-white"
                            style={{ backgroundColor: pack.accentColor }}
                          >
                            {pack.badgeText ?? 'EVENT PACK'}
                          </span>
                          <span className="text-[11px] font-mono-tabular font-bold text-amber-300">
                            {pack.guaranteedMinOvr}+ OVR
                          </span>
                        </div>
                        <div className="font-display text-2xl font-extrabold text-white uppercase leading-tight">
                          {pack.name}
                        </div>
                        <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                          {pack.subtitle}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-mono-tabular">
                          <span className="text-slate-300">{pack.cardCount} Players</span>
                          <span className="font-bold text-amber-300">
                            {pack.cost.toLocaleString()} Coins
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => handleOpenPack(pack.id)}
                          className={`w-full py-2.5 rounded-lg text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                            canAfford
                              ? 'text-white hover:brightness-110'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                          style={canAfford ? { backgroundColor: pack.accentColor } : undefined}
                        >
                          {canAfford ? 'Buy & Open Event Pack' : 'Need More Coins'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-5 rounded-xl border border-[#d8b967]/35 bg-gradient-to-r from-[#1b1914] via-[#0d0e10] to-[#070809] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3"><div><div className="text-[10px] font-black uppercase tracking-[.22em] text-[#e5cd8f]">103–109 OVR · Gold / Black / Crystal</div><h4 className="mt-1 font-display text-xl font-extrabold uppercase text-white">Ballon d’Or Masterclass</h4><p className="mt-1 text-[11px] text-slate-400">All winners before 2022 · Messi and Ronaldo have distinct peak-run editions.</p></div><button type="button" onClick={() => setTab('events')} className="bdm-glass-button">Open event <ChevronRight className="h-4 w-4" /></button></div>
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">{['ballon_dor_messi_2012','ballon_dor_messi_2015','ballon_dor_ronaldo_2014','ballon_dor_ronaldo_2017'].map((id) => { const card = BALLON_DOR_MASTERCLASS_CARDS.find((entry) => entry.id === id); return card ? <div key={id} className="min-w-0"><PlayerCardGraphic card={card} /></div> : null; })}</div>
              </div>
              <div className="mt-5 grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#d8c28a]/50 bg-gradient-to-br from-[#101012] via-[#171719] to-[#050505] p-4">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-[0.24em] text-[#e4d1a0]">Gold · Black · Royal White</div>
                      <h4 className="font-display text-xl font-extrabold uppercase text-white">Iconics · ATT / MID / DEF</h4>
                      <p className="text-[11px] text-slate-300 mt-1">101–106 OVR · Prime legends + Young Icon editions</p>
                    </div>
                    <span className="rounded-full border border-[#d8c28a]/50 px-2 py-1 text-[9px] font-black text-[#f4e5bc]">3 LANES</span>
                  </div>
                  <div className="flex gap-2 mb-3">
                    {(['ATT', 'MID', 'DEF'] as const).map((category) => (
                      <button
                        key={category}
                        type="button"
                        onClick={() => setIconicsCategory(category)}
                        className={`flex-1 rounded-lg border px-3 py-2 text-xs font-black tracking-wider transition-colors cursor-pointer ${
                          iconicsCategory === category
                            ? 'border-[#e4d1a0] bg-[#d8c28a] text-[#141414]'
                            : 'border-white/15 bg-black/30 text-slate-300 hover:border-[#d8c28a]/70'
                        }`}
                      >
                        {category}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {iconicsPreviewCards.map((card) => (
                      <div key={card.id} className="min-w-0">
                        <PlayerCardGraphic card={card} />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-[#45dcc9]/45 bg-gradient-to-br from-[#052f3c] via-[#075b62] to-[#052b38] p-4">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-[0.24em] text-[#f8df91]">Caribbean · Coast · Colour · Flair</div>
                      <h4 className="font-display text-xl font-extrabold uppercase text-white">Tropical Splash</h4>
                      <p className="text-[11px] text-teal-50/80 mt-1">99–105 OVR · 46 cards · 2020/21–2025/26 · No Argentina</p>
                    </div>
                    <span className="rounded-full border border-teal-100/30 px-2 py-1 text-[9px] font-black text-[#b9fff1]">LIMITED</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {tropicalPreviewCards.map((card) => (
                      <div key={card.id} className="min-w-0">
                        <PlayerCardGraphic card={card} />
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-[10px] leading-relaxed text-teal-50/75">
                    Brazilian, Uruguayan, Chilean and other South American flair, alongside selected Man City, Chelsea, Manchester United and Leicester stars. Joga Bonito and Island Engine remain event-exclusive.
                  </p>
                </div>
              </div>
            </div>

            {/* Standard FUT Packs */}
            <div>
              <h3 className="font-display text-2xl font-bold text-white uppercase mb-3">
                Standard FUT Store Packs
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {standardPacks.map((pack) => {
                  const canAfford = ut.coins >= pack.cost;
                  return (
                    <div
                      key={pack.id}
                      className="bg-slate-950/75 border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-4 transition-transform duration-150 hover:-translate-y-1"
                    >
                      <div>
                        <div
                          className="h-2 rounded-full mb-3"
                          style={{ backgroundColor: pack.accentColor }}
                        />
                        <div className="font-display text-2xl font-extrabold text-white uppercase leading-tight">
                          {pack.name}
                        </div>
                        <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                          {pack.subtitle}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-mono-tabular">
                          <span className="text-slate-400">{pack.cardCount} Players</span>
                          <span className="font-bold text-amber-300">
                            {pack.cost.toLocaleString()} Coins
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => handleOpenPack(pack.id)}
                          className={`w-full py-2.5 rounded-lg text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                            canAfford
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {canAfford ? 'Buy & Open' : 'Need More Coins'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'events' && (
          <BallonDorMasterclass ut={ut} onUpdateUt={onUpdateUt} onStartMatch={onStartFutMatch} onOpenStore={() => setTab('store')} />
        )}
        {tab === 'divisions' && (
          <div className="anim-tab flex-1 overflow-y-auto p-5 md:p-7">
            <div className="mx-auto max-w-5xl rounded-2xl border border-amber-300/20 bg-gradient-to-br from-[#201c13] via-[#101214] to-[#080a0d] p-5 md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4"><div><div className="text-[10px] font-black uppercase tracking-[.25em] text-amber-300">Ultimate Team competitive ladder</div><h3 className="mt-2 font-display text-3xl md:text-5xl font-black uppercase text-white">Division {Math.max(1,10-Math.floor(ut.futWins/5))}</h3><p className="mt-2 max-w-xl text-xs md:text-sm text-slate-400">Win matches to climb. Your division progress is based on your Ultimate Team wins.</p></div><Trophy className="h-14 w-14 text-amber-300" /></div>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3"><div className="bdm-stat-tile"><div>Wins</div><strong>{ut.futWins}</strong></div><div className="bdm-stat-tile"><div>Draws</div><strong>{ut.futDraws}</strong></div><div className="bdm-stat-tile"><div>Losses</div><strong>{ut.futLosses}</strong></div></div>
              <div className="mt-5 rounded-xl border border-white/10 bg-black/30 p-4"><div className="flex justify-between text-xs font-bold text-slate-300"><span>Promotion progress</span><span>{ut.futWins%5}/5 wins</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-100" style={{width:((ut.futWins%5)*20)+'%'}} /></div><div className="mt-2 text-[10px] text-slate-500">{5-(ut.futWins%5)} more win(s) to the next division.</div></div>
              <div className="mt-5 flex flex-wrap items-end gap-3"><label className="flex-1 min-w-[220px] text-[10px] font-black uppercase tracking-wider text-amber-200">Opponent club<select value={opponentClubId} onChange={(event) => setOpponentClubId(event.target.value)} className="mt-1 block w-full rounded-lg border border-white/15 bg-black/55 px-3 py-2.5 text-sm text-white">{RETRO_CLUBS.map((club) => <option key={club.id} value={club.id}>{club.name} · {club.eraSeason} · {club.ovr} OVR</option>)}</select></label><button type="button" onClick={() => { soundEngine.playMenuClick(); const opponent = RETRO_CLUBS.find((club) => club.id === opponentClubId) ?? RETRO_CLUBS[0]; onStartFutMatch({mode:'ultimate_team',homeClub:buildClubFromUltimateTeam(ut),awayClub:opponent,difficulty:'professional',halfDurationSec:90}); }} className="bdm-primary-button"><Play className="h-4 w-4 fill-current" /> Play Division Match</button></div>
            </div>
          </div>
        )}

        {/* TAB 4: TRANSFER MARKET */}        {/* TAB 4: TRANSFER MARKET */}
        {tab === 'market' && (
          <div className="anim-tab flex-1 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-white/10 bg-slate-950/40 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setMarketMode('buy');
                  }}
                  className={`px-3.5 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                    marketMode === 'buy'
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  Browse Listings ({ut.transferMarket.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playMenuClick();
                    setMarketMode('sell');
                  }}
                  className={`px-3.5 py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                    marketMode === 'sell'
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  Sell Club Players ({clubReserves.length})
                </button>
              </div>

              {marketMode === 'buy' && (
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search player or club..."
                      aria-label="Search transfer market"
                      className="bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white w-48"
                    />
                  </div>

                  <select
                    aria-label="Filter market position"
                    value={posFilter}
                    onChange={(e) => setPosFilter(e.target.value as 'ALL' | PositionGroup)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="ALL">All Positions</option>
                    <option value="FWD">Forwards</option>
                    <option value="MID">Midfielders</option>
                    <option value="DEF">Defenders</option>
                    <option value="GK">Goalkeepers</option>
                  </select>

                  <select
                    aria-label="Minimum OVR"
                    value={minOvr}
                    onChange={(e) => setMinOvr(Number(e.target.value))}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value={60}>Min 60 OVR</option>
                    <option value={75}>Min 75 (Gold)</option>
                    <option value={84}>Min 84 (Elite)</option>
                    <option value={88}>Min 88 (Walkout)</option>
                    <option value={90}>Min 90 (Event Cards)</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playMenuClick();
                      onUpdateUt({ ...ut, transferMarket: generateInitialMarket() });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Refresh Market
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {marketMode === 'buy' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {filteredMarket.map((listing) => (
                    <PlayerCardGraphic
                      key={listing.listingId}
                      card={listing.card}
                      footerAction={
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                            <span>Bid: {listing.currentBid.toLocaleString()}</span>
                            <span>Buy: {listing.buyNowPrice.toLocaleString()}</span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => handlePlaceBid(listing)}
                              className="py-1.5 rounded bg-slate-900/90 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Bid
                            </button>
                            <button
                              type="button"
                              onClick={() => handleBuyNow(listing)}
                              className="py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Buy Now
                            </button>
                          </div>
                        </div>
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {clubReserves.length === 0 ? (
                    <div className="col-span-full text-center text-sm text-slate-400 py-10">
                      Only bench/reserve players can be listed for transfer. Open packs to build tradeable stock.
                    </div>
                  ) : (
                    clubReserves.map((owned) => {
                      const eff = effectiveMap.get(owned.instanceId) ?? owned.card;
                      const salePrice = Math.max(
                        calculateQuickSellValue(owned.card),
                        Math.round((owned.card.basePrice * 0.85) / 50) * 50,
                      );
                      return (
                        <PlayerCardGraphic
                          key={owned.instanceId}
                          card={eff}
                          footerAction={
                            <button
                              type="button"
                              onClick={() => handleSellClubPlayer(owned)}
                              className="w-full py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                            >
                              Sell for {salePrice.toLocaleString()} Coins
                            </button>
                          }
                        />
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3-STAGE FIFA 22 PACK WALKOUT THEATER */}
      {openedPackCards && (
        <PackWalkoutModal
          packName={openedPackName}
          cards={openedPackCards}
          eventTheme={openedPackEventTheme}
          onQuickSellCard={handleQuickSellCardFromPack}
          onClose={() => {
            setOpenedPackCards(null);
            setOpenedPackEventTheme(null);
          }}
        />
      )}

      {/* ANIMATED TP VAULT REWARD MODAL */}
      {tpRewardModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040710]/90 p-6">
          <div className="anim-tp-burst w-full max-w-md bg-gradient-to-b from-[#0f2933] via-[#091524] to-[#050811] border-2 border-emerald-400 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
            <div className="mx-auto w-14 h-14 rounded-full bg-emerald-400/20 border border-emerald-400 flex items-center justify-center">
              <Dumbbell className="w-7 h-7 text-emerald-300" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                {tpRewardModal.packName} Opened
              </div>
              <div className="font-display text-5xl font-black text-white mt-1 tabular-nums">
                +{tpRewardModal.awardedTp} TP
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Added to your club balance ({trainingPoints} TP ready for Training Lab &amp; PlayStyle++).
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playMenuClick();
                  setTpRewardModal(null);
                  setTab('train');
                }}
                className="py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-lg font-extrabold uppercase cursor-pointer"
              >
                Go To Training Lab
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playMenuClick();
                  setTpRewardModal(null);
                }}
                className="py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-display text-lg font-extrabold uppercase cursor-pointer"
              >
                Keep Shopping
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
