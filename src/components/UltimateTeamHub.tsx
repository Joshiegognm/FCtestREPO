import React, { useMemo, useState } from 'react';
import {
  Award,
  Coins,
  Dumbbell,
  Lock,
  PackageOpen,
  Search,
  ShoppingBag,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { RETRO_CLUBS } from '../data/retroDatabase';
import { soundEngine } from '../engine/audioEngine';
import {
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
  PACK_CATALOG,
  PLAYSTYLE_CATALOG,
  PLAYSTYLE_GOLD_TP_COST,
  PLAYSTYLE_LIST,
  PLAYSTYLE_SILVER_TP_COST,
  PLAYSTYLE_UNLOCK_LEVEL,
  trainOwnedPlayerLevel,
  trainOwnedPlayerPlayStyle,
} from '../engine/gameLogic';
import {
  FormationName,
  MarketListing,
  MatchConfig,
  OwnedPlayer,
  PackType,
  PlayerCard,
  PlayerStats,
  PlayStyleId,
  PositionGroup,
  UltimateTeamState,
} from '../types/game';
import { PlayerCardGraphic } from './PlayerCardGraphic';

interface UltimateTeamHubProps {
  ut: UltimateTeamState;
  onUpdateUt: (next: UltimateTeamState) => void;
  onStartFutMatch: (config: MatchConfig) => void;
  onClose: () => void;
}

type UtTab = 'squad' | 'train' | 'store' | 'market';

const STAT_FOCUS_OPTIONS: Array<{ id: keyof PlayerStats | 'balanced'; label: string }> = [
  { id: 'balanced', label: 'Balanced (+1x3)' },
  { id: 'pac', label: 'PAC (+2/+1 DRI)' },
  { id: 'sho', label: 'SHO (+2/+1 PAC)' },
  { id: 'pas', label: 'PAS (+2/+1 DRI)' },
  { id: 'dri', label: 'DRI (+2/+1 PAS)' },
  { id: 'def', label: 'DEF (+2/+1 PHY)' },
  { id: 'phy', label: 'PHY (+2/+1 DEF)' },
];

export const UltimateTeamHub: React.FC<UltimateTeamHubProps> = ({
  ut,
  onUpdateUt,
  onStartFutMatch,
  onClose,
}) => {
  const [tab, setTab] = useState<UtTab>('squad');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const [selectedTrainId, setSelectedTrainId] = useState<string>(
    () => ut.activeSquad[9] ?? ut.clubPlayers[0]?.instanceId ?? '',
  );
  const [statFocus, setStatFocus] = useState<keyof PlayerStats | 'balanced'>('balanced');
  const [openedPackCards, setOpenedPackCards] = useState<PlayerCard[] | null>(null);
  const [openedPackName, setOpenedPackName] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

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
      const aStart = activeIdSet.has(a.instanceId) ? 1 : 0;
      const bStart = activeIdSet.has(b.instanceId) ? 1 : 0;
      if (aStart !== bStart) return bStart - aStart;
      const aOvr = effectiveMap.get(a.instanceId)?.ovr ?? a.card.ovr;
      const bOvr = effectiveMap.get(b.instanceId)?.ovr ?? b.card.ovr;
      return bOvr - aOvr;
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

  const slots = FORMATION_SLOTS[ut.formation];
  const trainingPoints = ut.trainingPoints ?? 0;

  const eventPacks = useMemo(() => PACK_CATALOG.filter((p) => p.isEvent), []);
  const standardPacks = useMemo(() => PACK_CATALOG.filter((p) => !p.isEvent), []);

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => setFeedbackMsg(null), 2800);
  };

  const handleSwapPlayer = (reserveInstanceId: string) => {
    if (selectedSlotIdx === null) return;
    const nextSquad = [...ut.activeSquad];
    nextSquad[selectedSlotIdx] = reserveInstanceId;
    onUpdateUt({ ...ut, activeSquad: nextSquad });
    setSelectedSlotIdx(null);
    showToast('Squad updated!');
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
        showToast('Not enough Training Points — Win or Draw matches to earn TP!');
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
      } else {
        showToast('Insufficient Training Points or PlayStyle already Gold+');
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

    soundEngine.playWalkoutChime(res.grantedTier === 'gold');
    showToast(
      `${selectedTrainPlayer.card.shortName} unlocked ${PLAYSTYLE_CATALOG[playStyleId].name} (${
        res.grantedTier === 'gold' ? 'GOLD+' : 'SILVER'
      })!`,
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
    soundEngine.playWalkoutChime(cards[0]?.ovr >= 85);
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
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090d16]/92 p-3 md:p-5">
      <div className="w-full max-w-7xl h-[92vh] bg-slate-900 border border-slate-700 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Top Club Header Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/60 gap-4 flex-wrap">
          <div className="flex items-center gap-5 flex-wrap">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Ultimate Team · Record {ut.futWins}W-{ut.futDraws}D-{ut.futLosses}L
              </div>
              <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white leading-none">
                {ut.clubName}
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setTab('squad')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider cursor-pointer ${
                  tab === 'squad' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Squad</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('train')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider cursor-pointer ${
                  tab === 'train' ? 'bg-emerald-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5" />
                <span>Training Lab</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('store')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider cursor-pointer ${
                  tab === 'store' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <PackageOpen className="w-3.5 h-3.5" />
                <span>
                  Store{ut.unopenedPacks.length > 0 ? ` (${ut.unopenedPacks.length})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTab('market')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider cursor-pointer ${
                  tab === 'market' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Transfer Market</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-3 text-xs font-mono-tabular">
              <div className="text-slate-300">
                OVR <span className="text-base font-bold text-white ml-1">{teamOvr}</span>
              </div>
              <div className="text-slate-300">
                CHEM <span className="text-base font-bold text-emerald-400 ml-1">{teamChem}</span>
              </div>
              <div
                className="flex items-center gap-1.5 bg-slate-950 border border-emerald-500/45 px-2.5 py-1.5 rounded-lg"
                title="Earn Training Points by winning or drawing matches"
              >
                <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-sm font-bold text-emerald-300">{trainingPoints} TP</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-950 border border-amber-500/40 px-3 py-1.5 rounded-lg">
                <Coins className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-bold text-amber-300">
                  {ut.coins.toLocaleString()}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ultimate Team"
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {feedbackMsg && (
          <div className="bg-emerald-950 border-b border-emerald-600/60 px-6 py-2 text-xs font-semibold text-emerald-200">
            {feedbackMsg}
          </div>
        )}

        {/* TAB 1: SQUAD BUILDER & FUT MATCH LAUNCH */}
        {tab === 'squad' && (
          <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* Pitch Formation Canvas */}
            <div className="lg:col-span-8 relative bg-gradient-to-b from-[#0d3b1e] via-[#14532d] to-[#0b2e17] p-4 overflow-y-auto flex flex-col justify-between">
              <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase text-emerald-200">Formation:</span>
                  {(['4-3-3', '4-2-3-1', '4-4-2', '4-1-2-1-2'] as FormationName[]).map((fm) => (
                    <button
                      key={fm}
                      type="button"
                      onClick={() => onUpdateUt({ ...ut, formation: fm })}
                      className={`px-2.5 py-1 rounded text-xs font-mono-tabular font-bold cursor-pointer ${
                        ut.formation === fm
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-950/60 text-slate-200 hover:bg-slate-900'
                      }`}
                    >
                      {fm}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Select FUT opponent"
                    value={opponentClubId}
                    onChange={(e) => setOpponentClubId(e.target.value)}
                    className="bg-slate-950/85 border border-emerald-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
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
                      const futHome = buildClubFromUltimateTeam(ut);
                      const opp = RETRO_CLUBS.find((c) => c.id === opponentClubId) ?? RETRO_CLUBS[0];
                      onStartFutMatch({
                        mode: 'ultimate_team',
                        homeClub: futHome,
                        awayClub: opp,
                        difficulty: 'professional',
                        halfDurationSec: 75,
                      });
                    }}
                    className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-lg font-extrabold uppercase tracking-wider cursor-pointer"
                  >
                    Play FUT Match (+Coins & TP)
                  </button>
                </div>
              </div>

              <div className="relative flex-1 min-h-0 border border-white/25 rounded-xl bg-emerald-950/20 overflow-y-auto p-3 flex flex-col justify-center">
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none opacity-25"
                  aria-hidden="true"
                >
                  <line x1="0" y1="50" x2="100" y2="50" stroke="#fff" strokeWidth="0.4" />
                  <circle cx="50" cy="50" r="11" fill="none" stroke="#fff" strokeWidth="0.4" />
                  <rect x="28" y="0" width="44" height="14" fill="none" stroke="#fff" strokeWidth="0.4" />
                  <rect x="28" y="86" width="44" height="14" fill="none" stroke="#fff" strokeWidth="0.4" />
                </svg>

                <div className="relative z-10 flex flex-col justify-between gap-2 py-1">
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
                    <div key={rowIdx} className="flex items-center justify-center gap-4 flex-wrap">
                      {row.map(({ instId, idx, slot }) => {
                        const effCard = effectiveMap.get(instId);
                        if (!effCard) return null;
                        return (
                          <div key={`${instId}_${idx}`} className="flex flex-col items-center gap-1">
                            <span className="text-[10px] font-mono-tabular font-bold text-emerald-200">
                              {slot.role}
                            </span>
                            <PlayerCardGraphic
                              card={effCard}
                              compact
                              selected={selectedSlotIdx === idx}
                              onClick={() =>
                                setSelectedSlotIdx(selectedSlotIdx === idx ? null : idx)
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Sidebar: Club Reserves / Swap Drawer */}
            <div className="lg:col-span-4 border-l border-slate-800 bg-slate-950/50 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800">
                <div className="text-sm font-bold text-white">
                  {selectedSlotIdx !== null
                    ? `Swap Slot #${selectedSlotIdx + 1} (${slots[selectedSlotIdx]?.role})`
                    : `Club Inventory (${ut.clubPlayers.length} Players)`}
                </div>
                <div className="text-xs text-slate-400">
                  {selectedSlotIdx !== null
                    ? 'Click any reserve player below to move them into your Starting XI'
                    : 'Click any player on the pitch to swap with a reserve'}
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
                            <span className="font-mono-tabular text-sm font-extrabold text-amber-400">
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

                        {selectedSlotIdx !== null && (
                          <button
                            type="button"
                            onClick={() => handleSwapPlayer(owned.instanceId)}
                            className="ml-2 px-3 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shrink-0 cursor-pointer"
                          >
                            Swap In
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TRAINING LAB & PLAYSTYLE FOUNDRY */}
        {tab === 'train' && (
          <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* Roster List */}
            <div className="lg:col-span-4 border-r border-slate-800 bg-slate-950/50 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800">
                <div className="text-sm font-bold text-white">Select Club Player to Train</div>
                <div className="text-xs text-slate-400">
                  Max Level {MAX_PLAYER_LEVEL} · +1 OVR every 5 Levels · PlayStyles unlock at Lv{' '}
                  {PLAYSTYLE_UNLOCK_LEVEL}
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
                      onClick={() => setSelectedTrainId(owned.instanceId)}
                      className={`w-full text-left flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-950/70 border-emerald-400 text-white'
                          : 'bg-slate-900/80 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-sm font-extrabold text-amber-400">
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
                              <span className="text-purple-300 font-semibold">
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

            {/* Training Controls & PlayStyle Foundry */}
            {selectedTrainPlayer && selectedEffectiveCard && (
              <div className="lg:col-span-8 overflow-y-auto p-5 space-y-5 bg-slate-900/60">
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
                          {/* Level Progress Bar */}
                          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-2.5">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                                  Player Progression · Training Points Available: {trainingPoints} TP
                                </div>
                                <div className="font-display text-2xl font-extrabold text-white">
                                  Level {lvl} / {MAX_PLAYER_LEVEL}{' '}
                                  <span className="text-sm font-sans font-bold text-amber-300 ml-1">
                                    (+{ovrGained} OVR Gained)
                                  </span>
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
                                className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
                                style={{ width: `${(lvl / MAX_PLAYER_LEVEL) * 100}%` }}
                              />
                            </div>

                            {/* Live Stat Breakdown */}
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                              {(['pac', 'sho', 'pas', 'dri', 'def', 'phy'] as const).map((k) => {
                                const val = selectedEffectiveCard.stats[k];
                                const delta = up[k] ?? 0;
                                return (
                                  <div
                                    key={k}
                                    className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-center"
                                  >
                                    <div className="text-[10px] font-bold uppercase text-slate-400">
                                      {k}
                                    </div>
                                    <div className="font-mono-tabular text-lg font-extrabold text-white">
                                      {val}
                                    </div>
                                    <div className="text-[10px] font-mono-tabular font-bold text-emerald-400 h-3.5">
                                      {delta > 0 ? `+${delta}` : '—'}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Focus Selector */}
                            <div>
                              <div className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">
                                Stat Training Focus (Applies to In-Match Performance)
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {STAT_FOCUS_OPTIONS.map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setStatFocus(opt.id)}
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

                            {/* Level-Up Buttons */}
                            <div className="flex items-center gap-3 pt-1 flex-wrap">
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
                              <span className="text-[11px] text-slate-400">
                                Win or draw matches to earn more Training Points.
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* PlayStyle Foundry (Lv 15+) */}
                      <div className="bg-slate-950/85 border border-slate-800 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-amber-400" />
                            <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                              PlayStyle Foundry (Silver & Gold+)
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
                                ? `Unlocked at Lv ${lvl} · Equip Any PlayStyle`
                                : `Reach Lv ${PLAYSTYLE_UNLOCK_LEVEL} to Unlock (${PLAYSTYLE_UNLOCK_LEVEL - lvl} Lv left)`}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          {PLAYSTYLE_LIST.map((ps) => {
                            const tier = getPlayStyleTier(selectedEffectiveCard.playstyles, ps.id);
                            const isGold = tier === 'gold';
                            const isSilver = tier === 'silver';
                            const tpCost = isSilver ? PLAYSTYLE_GOLD_TP_COST : PLAYSTYLE_SILVER_TP_COST;
                            const canUpgrade =
                              unlockedFoundry && !isGold && trainingPoints >= tpCost;

                            return (
                              <div
                                key={ps.id}
                                className="rounded-lg border p-3 flex flex-col justify-between gap-2.5 bg-slate-900/90"
                                style={{
                                  borderColor: isGold
                                    ? '#f59e0b'
                                    : isSilver
                                      ? '#cbd5e1'
                                      : '#1e293b',
                                }}
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      className="text-xs font-extrabold uppercase tracking-wider"
                                      style={{ color: ps.accentColor }}
                                    >
                                      {ps.name}
                                    </span>
                                    {isGold ? (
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
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={!canUpgrade}
                                  onClick={() => handleTrainPlayStyle(ps.id)}
                                  className={`w-full py-1.5 rounded text-[11px] font-extrabold uppercase tracking-wider cursor-pointer ${
                                    isGold
                                      ? 'bg-amber-950/60 text-amber-300 border border-amber-500/40 cursor-default'
                                      : canUpgrade
                                        ? isSilver
                                          ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                          : 'bg-slate-200 hover:bg-white text-slate-950'
                                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  {isGold
                                    ? 'Gold+ Active'
                                    : !unlockedFoundry
                                      ? `Unlock Lv ${PLAYSTYLE_UNLOCK_LEVEL}`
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

        {/* TAB 3: STORE & PACK OPENING */}
        {tab === 'store' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-7">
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

            {/* Bespoke Event Packs */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-5 h-5 text-cyan-400" />
                <h3 className="font-display text-2xl font-extrabold text-white uppercase">
                  Limited Event Packs (90–97 OVR + Innate PlayStyles)
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {eventPacks.map((pack) => {
                  const canAfford = ut.coins >= pack.cost;
                  return (
                    <div
                      key={pack.id}
                      className="rounded-xl p-4 flex flex-col justify-between gap-4 border-2 bg-gradient-to-br from-slate-950 via-[#0d162c] to-slate-950 shadow-xl"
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
                      className="bg-slate-950/75 border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-4"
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

        {/* TAB 4: TRANSFER MARKET */}
        {tab === 'market' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-slate-950/40 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMarketMode('buy')}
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
                  onClick={() => setMarketMode('sell')}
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
                    onClick={() =>
                      onUpdateUt({ ...ut, transferMarket: generateInitialMarket() })
                    }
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

      {/* DRAMATIC PACK OPENING WALKOUT MODAL */}
      {openedPackCards && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#050811]/95 p-6">
          <div className="w-full max-w-5xl bg-slate-900 border-2 border-amber-400 rounded-2xl p-6 space-y-6 shadow-2xl">
            <div className="text-center">
              <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
                {openedPackName} Walkout Reveal
              </div>
              <h3 className="font-display text-4xl font-extrabold text-white uppercase mt-1">
                {openedPackCards[0]?.ovr >= 85
                  ? `ELITE WALKOUT: ${openedPackCards[0].name} (${openedPackCards[0].ovr})`
                  : `${openedPackCards[0]?.name} (${openedPackCards[0]?.ovr})`}
              </h3>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
              {openedPackCards.map((card, idx) => (
                <PlayerCardGraphic
                  key={`${card.id}_${idx}`}
                  card={card}
                  footerAction={
                    <button
                      type="button"
                      onClick={() => handleQuickSellCardFromPack(card, idx)}
                      className="w-full py-1 rounded bg-slate-950/80 hover:bg-rose-900 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Quick Sell (+{calculateQuickSellValue(card).toLocaleString()})
                    </button>
                  }
                />
              ))}
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setOpenedPackCards(null)}
                className="px-8 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-extrabold uppercase tracking-wider cursor-pointer"
              >
                Send All To Club
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

