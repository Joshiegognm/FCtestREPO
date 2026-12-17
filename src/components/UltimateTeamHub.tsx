import React, { useMemo, useState } from 'react';
import { Coins, PackageOpen, Search, ShoppingBag, Users, X } from 'lucide-react';
import { RETRO_CLUBS } from '../data/retroDatabase';
import { soundEngine } from '../engine/audioEngine';
import {
  buildClubFromUltimateTeam,
  calculateQuickSellValue,
  calculateTeamChemistry,
  calculateTeamRating,
  FORMATION_SLOTS,
  generateInitialMarket,
  generatePackCards,
  PACK_CATALOG,
} from '../engine/gameLogic';
import {
  FormationName,
  MarketListing,
  MatchConfig,
  OwnedPlayer,
  PackType,
  PlayerCard,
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

type UtTab = 'squad' | 'store' | 'market';

export const UltimateTeamHub: React.FC<UltimateTeamHubProps> = ({
  ut,
  onUpdateUt,
  onStartFutMatch,
  onClose,
}) => {
  const [tab, setTab] = useState<UtTab>('squad');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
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

  const activeCards: PlayerCard[] = useMemo(() => {
    return ut.activeSquad
      .map((id) => playerMap.get(id)?.card)
      .filter((c): c is PlayerCard => Boolean(c));
  }, [ut.activeSquad, playerMap]);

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
        .sort((a, b) => b.card.ovr - a.card.ovr),
    [ut.clubPlayers, activeIdSet],
  );

  const slots = FORMATION_SLOTS[ut.formation];

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => setFeedbackMsg(null), 2600);
  };

  const handleSwapPlayer = (reserveInstanceId: string) => {
    if (selectedSlotIdx === null) return;
    const nextSquad = [...ut.activeSquad];
    nextSquad[selectedSlotIdx] = reserveInstanceId;
    onUpdateUt({ ...ut, activeSquad: nextSquad });
    setSelectedSlotIdx(null);
    showToast('Squad updated!');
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
    const newOwned: OwnedPlayer[] = cards.map((c, idx) => ({
      instanceId: `own_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      card: c,
      acquiredAt: Date.now(),
      goalsScored: 0,
      matchesPlayed: 0,
    }));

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
    // Remove the most recently added matching card from clubPlayers
    const targetIdx = ut.clubPlayers.findIndex((p) => p.card.id === card.id);
    const nextClub = [...ut.clubPlayers];
    if (targetIdx !== -1 && !activeIdSet.has(nextClub[targetIdx].instanceId)) {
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
    const owned: OwnedPlayer = {
      instanceId: `own_mkt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      card: listing.card,
      acquiredAt: Date.now(),
      goalsScored: 0,
      matchesPlayed: 0,
    };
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
    // 55% chance instant bid wins if bid >= 90% of buyNow, else updates currentBid
    if (nextBid >= listing.buyNowPrice * 0.9) {
      const owned: OwnedPlayer = {
        instanceId: `own_bid_${Date.now()}`,
        card: listing.card,
        acquiredAt: Date.now(),
        goalsScored: 0,
        matchesPlayed: 0,
      };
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
          <div className="flex items-center gap-5">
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
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-bold uppercase tracking-wider cursor-pointer ${
                  tab === 'squad' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Squad</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('store')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-bold uppercase tracking-wider cursor-pointer ${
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
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-bold uppercase tracking-wider cursor-pointer ${
                  tab === 'market' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Transfer Market</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-4 text-xs font-mono-tabular">
              <div className="text-slate-300">
                OVR <span className="text-base font-bold text-white ml-1">{teamOvr}</span>
              </div>
              <div className="text-slate-300">
                CHEM <span className="text-base font-bold text-emerald-400 ml-1">{teamChem}</span>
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
              {/* Formation & Play Match Bar */}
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
                    Play FUT Match (+Coins)
                  </button>
                </div>
              </div>

              {/* 11-Slot Tactical Pitch Grid */}
              <div className="relative flex-1 min-h-0 border border-white/25 rounded-xl bg-emerald-950/20 overflow-y-auto p-3 flex flex-col justify-center">
                {/* Pitch markings SVG */}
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
                    // Attackers row (slots 8,9,10 or xNorm > 0.1)
                    ut.activeSquad
                      .map((instId, idx) => ({ instId, idx, slot: slots[idx] }))
                      .filter((item) => item.slot && item.slot.xNorm >= 0.1),
                    // Midfielders row
                    ut.activeSquad
                      .map((instId, idx) => ({ instId, idx, slot: slots[idx] }))
                      .filter((item) => item.slot && item.slot.xNorm < 0.1 && item.slot.xNorm >= -0.45),
                    // Defenders row
                    ut.activeSquad
                      .map((instId, idx) => ({ instId, idx, slot: slots[idx] }))
                      .filter((item) => item.slot && item.slot.xNorm < -0.45 && item.slot.xNorm > -0.85),
                    // Goalkeeper row
                    ut.activeSquad
                      .map((instId, idx) => ({ instId, idx, slot: slots[idx] }))
                      .filter((item) => item.slot && item.slot.xNorm <= -0.85),
                  ].map((row, rowIdx) => (
                    <div key={rowIdx} className="flex items-center justify-center gap-4 flex-wrap">
                      {row.map(({ instId, idx, slot }) => {
                        const owned = playerMap.get(instId);
                        if (!owned) return null;
                        return (
                          <div key={`${instId}_${idx}`} className="flex flex-col items-center gap-1">
                            <span className="text-[10px] font-mono-tabular font-bold text-emerald-200">
                              {slot.role}
                            </span>
                            <PlayerCardGraphic
                              card={owned.card}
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
                  clubReserves.map((owned) => (
                    <div
                      key={owned.instanceId}
                      className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded-lg px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-sm font-extrabold text-amber-400">
                            {owned.card.ovr}
                          </span>
                          <span className="text-xs font-bold text-slate-300">
                            {owned.card.position}
                          </span>
                          <span className="text-sm font-semibold text-white truncate">
                            {owned.card.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {owned.card.clubName} · {owned.card.eraSeason}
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
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: STORE & PACK OPENING */}
        {tab === 'store' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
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
                            Earned Reward Pack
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

            <div>
              <h3 className="font-display text-2xl font-bold text-white uppercase mb-3">
                FUT Store Packs
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {PACK_CATALOG.map((pack) => {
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

        {/* TAB 3: TRANSFER MARKET */}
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
                      const salePrice = Math.max(
                        calculateQuickSellValue(owned.card),
                        Math.round((owned.card.basePrice * 0.85) / 50) * 50,
                      );
                      return (
                        <PlayerCardGraphic
                          key={owned.instanceId}
                          card={owned.card}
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
