import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, ChevronRight, Coins, Dumbbell, Lock, Medal, Play, Sparkles, Target, Trophy } from 'lucide-react';
import { BALLON_DOR_AWARDS, BALLON_DOR_MASTERCLASS_CARDS } from '../data/ballonDorMasterclass';
import { buildClubFromUltimateTeam, calculateTeamRating } from '../engine/gameLogic';
import { RETRO_CLUBS } from '../data/retroDatabase';
import type { BallonDorRunProgress, MatchConfig, PlayerCard, UltimateTeamState } from '../types/game';
import { PlayerCardGraphic } from './PlayerCardGraphic';

interface BallonDorMasterclassProps {
  ut: UltimateTeamState;
  onUpdateUt: (next: UltimateTeamState) => void;
  onStartMatch: (config: MatchConfig) => void;
  onOpenStore: () => void;
}
type EventView = 'overview' | 'archive' | 'relive';
type ArchiveFilter = 'all' | 'men' | 'women';
const EMPTY_PROGRESS: BallonDorRunProgress = { matchesPlayed: 0, wins: 0, goals: 0, shotsOnTarget: 0, claimedQuests: [] };
const QUESTS = [
  { id:'debut',title:'First appearance',detail:'Complete your first Reliving the Run match.',target:1,metric:'matchesPlayed' as const,coins:1200,tp:5 },
  { id:'three-runs',title:'A run of form',detail:'Complete three matches with this winner.',target:3,metric:'matchesPlayed' as const,coins:2500,tp:12 },
  { id:'two-wins',title:'Make it count',detail:'Win two matches while reliving this run.',target:2,metric:'wins' as const,coins:3000,tp:15 },
  { id:'clinical',title:'The difference maker',detail:'Score eight team goals across this run.',target:8,metric:'goals' as const,coins:2800,tp:12 },
  { id:'on-target',title:'Keep testing the keeper',detail:'Record ten shots on target across this run.',target:10,metric:'shotsOnTarget' as const,coins:2000,tp:10 },
];
function getProgress(ut:UltimateTeamState,id:string):BallonDorRunProgress{return ut.ballonDorRunProgress?.[id]??EMPTY_PROGRESS;}
function awardLine(card:PlayerCard):string{return(card.awardCategory==='women'?'BALLON D’OR FÉMININ':'BALLON D’OR WINNER')+(card.awardYears?.length?' · '+card.awardYears.join(' · '):'');}

export const BallonDorMasterclass:React.FC<BallonDorMasterclassProps>=({ut,onUpdateUt,onStartMatch,onOpenStore})=>{
 const [view,setView]=useState<EventView>('overview');
 const [filter,setFilter]=useState<ArchiveFilter>('all');
 const [selectedId,setSelectedId]=useState('ballon_dor_messi_2012');
 const [opponentId,setOpponentId]=useState(RETRO_CLUBS[0]?.id??'');
 const visibleCards=useMemo(()=>BALLON_DOR_MASTERCLASS_CARDS.filter(c=>filter==='all'||c.awardCategory===filter),[filter]);
 const selected=BALLON_DOR_MASTERCLASS_CARDS.find(c=>c.id===selectedId)??BALLON_DOR_MASTERCLASS_CARDS[0];
 const progress=getProgress(ut,selected.id),claimed=new Set(progress.claimedQuests??[]);
 const totalMen=BALLON_DOR_AWARDS.filter(a=>a.category==='men').length,totalWomen=BALLON_DOR_AWARDS.filter(a=>a.category==='women').length;

 const claimQuest=(id:string)=>{
  const q=QUESTS.find(x=>x.id===id);
  if(!q||claimed.has(id)||(progress[q.metric]??0)<q.target)return;
  onUpdateUt({...ut,coins:ut.coins+q.coins,trainingPoints:(ut.trainingPoints??0)+q.tp,ballonDorRunProgress:{...(ut.ballonDorRunProgress??{}),[selected.id]:{...progress,claimedQuests:[...(progress.claimedQuests??[]),id]}}});
 };
 const startRun=()=>{
  const opponent=RETRO_CLUBS.find(c=>c.id===opponentId)??RETRO_CLUBS[0];
  if(!selected||!opponent)return;
  const home=buildClubFromUltimateTeam(ut),lineup=[...home.players];
  const exact=lineup.findIndex(p=>p.position===selected.position);
  const grouped=lineup.findIndex(p=>p.posGroup===selected.posGroup);
  const slot=exact>=0?exact:grouped>=0?grouped:9;
  lineup[slot]=selected;
  const homeClub={...home,players:lineup,ovr:calculateTeamRating(lineup),att:calculateTeamRating(lineup.slice(8,11)),mid:calculateTeamRating(lineup.slice(5,8)),def:calculateTeamRating(lineup.slice(0,5))};
  onStartMatch({mode:'ultimate_team',homeClub,awayClub:opponent,difficulty:'professional',halfDurationSec:90,eventId:'ballon_dor_masterclass',eventPlayerCardId:selected.id});
 };

 return <section className="bdm-event-shell anim-tab flex-1 min-h-0 overflow-y-auto">
  <div className="bdm-event-hero relative overflow-hidden p-5 md:p-7">
   <div className="bdm-hero-glass" aria-hidden="true"/>
   <div className="bdm-hero-orb" aria-hidden="true">
    <svg viewBox="0 0 120 120" role="presentation">
     <circle cx="60" cy="60" r="49" fill="#c9972e" stroke="#fff1b5" strokeWidth="2.4"/>
     <circle cx="60" cy="60" r="43" fill="none" stroke="#fff4c6" strokeOpacity=".7"/>
     <path d="M60 17 76 30 72 49 60 59 43 49 39 30Z M60 59 72 49 91 56 96 75 77 87 60 81 43 87 24 75 29 56 48 49Z M60 81 77 87 74 105 60 112 46 105 43 87Z" fill="#2a2113" stroke="#f9e7aa" strokeWidth="1.6"/>
     <path d="M39 30 24 20 M76 30 95 19 M29 56 13 51 M91 56 108 49 M24 75 12 87 M96 75 108 87" stroke="#fff3c6" strokeWidth="2" strokeLinecap="round"/>
     <ellipse cx="42" cy="29" rx="12" ry="5" fill="#fff8dc" opacity=".42" transform="rotate(-32 42 29)"/>
    </svg>
   </div>
   <div className="relative z-10 max-w-3xl">
    <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[.32em] text-[#f7df9c]"><Sparkles className="h-4 w-4"/>Ultimate Team · Limited-time archive</div>
    <h2 className="mt-3 font-display text-3xl md:text-5xl font-black uppercase leading-[.96] text-white">Ballon d’Or <span className="bdm-gold-text">Masterclass</span></h2>
    <p className="mt-3 max-w-xl text-xs md:text-sm leading-relaxed text-[#eee4ca]/85">Relive the defining seasons of football’s greatest award winners. Every card is marked with the year won and wrapped in gold, black glass and crystal reflections.</p>
    <div className="mt-5 flex flex-wrap gap-2">
     <button type="button" onClick={()=>setView('relive')} className="bdm-primary-button"><Play className="h-4 w-4 fill-current"/>Relive the Run</button>
     <button type="button" onClick={onOpenStore} className="bdm-glass-button"><Coins className="h-4 w-4"/>Open event packs</button>
     <button type="button" onClick={()=>setView('archive')} className="bdm-glass-button"><Medal className="h-4 w-4"/>Explore winners</button>
    </div>
    <div className="mt-5 flex flex-wrap gap-4 text-[10px] font-extrabold uppercase tracking-[.15em] text-[#eed9a1]">
     <span>{BALLON_DOR_MASTERCLASS_CARDS.length} player editions</span><span>{totalMen} men’s awards</span><span>{totalWomen} women’s awards</span><span>2020 · no award</span><span>103–109 OVR</span>
    </div>
   </div>
  </div>
  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d7bc78]/20 bg-[#090a0c] px-4 py-3">
   <div className="flex items-center gap-1.5">{([['overview','Event hub'],['archive','Winner archive'],['relive','Reliving the Run']] as Array<[EventView,string]>).map(([id,label])=><button key={id} type="button" onClick={()=>setView(id)} className={view===id?'bdm-tab active':'bdm-tab'}>{label}</button>)}</div>
   <div className="text-[10px] font-bold uppercase tracking-wider text-[#d9bd7a]">Collection archive · 1956–2021</div>
  </div>
  {view==='overview'&&<div className="grid grid-cols-1 xl:grid-cols-12 gap-4 p-4 md:p-5">
   <div className="xl:col-span-7 rounded-xl border border-[#d8b967]/25 bg-gradient-to-br from-[#1b1b1a] via-[#0b0c0e] to-[#080809] p-4 md:p-5">
    <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[.22em] text-[#d9bd7a]"><Award className="h-4 w-4"/>Featured editions</div>
    <h3 className="mt-2 font-display text-2xl md:text-3xl font-black uppercase text-white">Two eras. One legacy.</h3>
    <p className="mt-1 max-w-lg text-xs leading-relaxed text-slate-400">Messi and Cristiano Ronaldo each have two separate peak-run cards. Their ratings, attributes and signature PlayStyles are edition-specific.</p>
    <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">{['ballon_dor_messi_2012','ballon_dor_messi_2015','ballon_dor_ronaldo_2014','ballon_dor_ronaldo_2017'].map(id=>{const card=BALLON_DOR_MASTERCLASS_CARDS.find(c=>c.id===id);return card?<button key={id} type="button" onClick={()=>{setSelectedId(id);setView('relive');}} className="bdm-featured-card"><div className="bdm-featured-year">{card.awardYears?.[0]}</div><div className="font-display text-sm font-black uppercase text-white">{card.shortName}</div><div className="text-[9px] uppercase tracking-wider text-[#eedda9]">{card.ovr} OVR · view run</div></button>:null;})}</div>
   </div>
   <div className="xl:col-span-5 rounded-xl border border-white/10 bg-[#101214] p-4 md:p-5">
    <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[.22em] text-[#d9bd7a]"><Trophy className="h-4 w-4"/>The challenge</div>
    <h3 className="mt-2 font-display text-2xl font-black uppercase text-white">Reliving the Run</h3>
    <p className="mt-2 text-xs leading-relaxed text-slate-400">Choose a winner, put that edition into your starting XI, play matches and complete player-specific quests. Progress is saved separately for each card edition.</p>
    <div className="mt-4 space-y-2 text-xs text-slate-200"><div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-[#e7c979]"/>Match and win milestones</div><div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-[#e7c979]"/>Goals and shots-on-target quests</div><div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-[#e7c979]"/>Coins and Training Points rewards</div></div>
    <button type="button" onClick={()=>setView('relive')} className="bdm-primary-button mt-5">Choose a player <ChevronRight className="h-4 w-4"/></button>
   </div>
  </div>}
  {view==='archive'&&<div className="p-4 md:p-5">
   <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><div className="text-[10px] font-black uppercase tracking-[.22em] text-[#d9bd7a]">The complete archive</div><h3 className="mt-1 font-display text-2xl md:text-3xl font-black uppercase text-white">Every winner. Every era.</h3><p className="mt-1 text-xs text-slate-400">Repeat winners are grouped together, except Messi and Ronaldo’s separate peak-run editions.</p></div>
    <div className="flex gap-1 rounded-lg border border-[#d7bc78]/20 bg-black/40 p-1">{(['all','men','women'] as ArchiveFilter[]).map(value=><button key={value} type="button" onClick={()=>setFilter(value)} className={filter===value?'bdm-filter active':'bdm-filter'}>{value==='all'?'All':value==='men'?'Men':'Women'}</button>)}</div>
   </div>
   <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">{visibleCards.map(card=><button key={card.id} type="button" onClick={()=>{setSelectedId(card.id);setView('relive');}} className="bdm-archive-card text-left"><PlayerCardGraphic card={card} selected={selectedId===card.id}/><div className="mt-2 flex items-center justify-between gap-2 px-1"><span className="text-[10px] font-bold uppercase tracking-wide text-[#e6d4a5]">{awardLine(card)}</span><ChevronRight className="h-4 w-4 text-[#d9bd7a]"/></div></button>)}</div>
  </div>}
  {view==='relive'&&<div className="grid grid-cols-1 xl:grid-cols-12 gap-4 p-4 md:p-5">
   <div className="xl:col-span-5 space-y-3"><div className="rounded-xl border border-[#d8b967]/25 bg-[#0b0c0e] p-4">
    <div className="text-[10px] font-black uppercase tracking-[.22em] text-[#d9bd7a]">Select your legend</div>
    <select aria-label="Select a Ballon d’Or winner" value={selected.id} onChange={e=>setSelectedId(e.target.value)} className="mt-2 w-full rounded-lg border border-[#d3b56c]/30 bg-black/60 px-3 py-2.5 text-sm font-bold text-white">{BALLON_DOR_MASTERCLASS_CARDS.map(card=><option key={card.id} value={card.id}>{card.shortName} · {card.awardYears?.join('/')??'Winner'} · {card.ovr} OVR</option>)}</select>
    <div className="mt-3 mx-auto max-w-[280px]"><PlayerCardGraphic card={selected} selected/></div>
    <div className="mt-3 text-center text-[10px] font-black uppercase tracking-[.14em] text-[#e6d4a5]">{awardLine(selected)}</div>
    <p className="mt-2 text-center text-xs text-slate-400">All-time winning years: {selected.careerAwardYears?.join(', ')}.</p>
   </div></div>
   <div className="xl:col-span-7 space-y-4">
    <div className="rounded-xl border border-[#d8b967]/25 bg-gradient-to-br from-[#191816] via-[#0c0d0e] to-[#070809] p-4 md:p-5">
     <div className="flex flex-wrap items-center justify-between gap-3"><div><div className="text-[10px] font-black uppercase tracking-[.22em] text-[#d9bd7a]">Player-specific match series</div><h3 className="mt-1 font-display text-2xl md:text-3xl font-black uppercase text-white">Reliving the Run</h3></div><div className="rounded-lg border border-[#d9bd7a]/30 bg-black/45 px-3 py-2 text-right"><div className="text-[9px] uppercase tracking-wider text-[#d9bd7a]">Completed matches</div><div className="font-display text-2xl font-black text-white">{progress.matchesPlayed}</div></div></div>
     <div className="mt-4 grid grid-cols-3 gap-2"><div className="bdm-stat-tile"><div>Wins</div><strong>{progress.wins}</strong></div><div className="bdm-stat-tile"><div>Goals</div><strong>{progress.goals}</strong></div><div className="bdm-stat-tile"><div>Shots on target</div><strong>{progress.shotsOnTarget}</strong></div></div>
     <label className="mt-4 block text-[10px] font-black uppercase tracking-wider text-[#d9bd7a]">Choose your opponent</label>
     <select value={opponentId} onChange={e=>setOpponentId(e.target.value)} className="mt-1 w-full rounded-lg border border-[#d3b56c]/30 bg-black/60 px-3 py-2.5 text-sm font-bold text-white">{RETRO_CLUBS.map(club=><option key={club.id} value={club.id}>{club.name} · {club.eraSeason} · {club.ovr} OVR</option>)}</select>
     <button type="button" onClick={startRun} className="bdm-primary-button mt-4 w-full justify-center py-3 text-sm"><Play className="h-4 w-4 fill-current"/>Start this player’s run</button>
     <p className="mt-2 text-[10px] text-slate-500">The selected edition replaces a matching position in your starting XI for this match. Your saved squad is not overwritten.</p>
    </div>
    <div className="rounded-xl border border-white/10 bg-[#101214] p-4">
     <div className="mb-3 flex items-center justify-between gap-2"><div><div className="text-[10px] font-black uppercase tracking-[.22em] text-[#d9bd7a]">Run objectives</div><h4 className="mt-1 font-display text-xl font-black uppercase text-white">Quests &amp; rewards</h4></div><Target className="h-5 w-5 text-[#d9bd7a]"/></div>
     <div className="space-y-2">{QUESTS.map(q=>{const value=progress[q.metric]??0,complete=value>=q.target,done=claimed.has(q.id);return <div key={q.id} className="bdm-quest-row"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><strong className="text-xs font-black text-white">{q.title}</strong><span className="text-[10px] font-bold text-[#e4c779]">{Math.min(value,q.target)}/{q.target}</span></div><p className="mt-0.5 text-[10px] text-slate-400">{q.detail}</p><div className="bdm-quest-track"><span style={{width:(Math.min(1,value/q.target)*100)+'%'}}/></div><div className="mt-1 flex items-center gap-3 text-[9px] font-bold uppercase text-[#d9bd7a]"><span><Coins className="mr-1 inline h-3 w-3"/>{q.coins.toLocaleString()}</span><span><Dumbbell className="mr-1 inline h-3 w-3"/>{q.tp} TP</span></div></div><button type="button" disabled={!complete||done} onClick={()=>claimQuest(q.id)} className={complete&&!done?'bdm-claim-button ready':'bdm-claim-button'}>{done?<CheckCircle2 className="h-4 w-4"/>:complete?'Claim':<Lock className="h-3.5 w-3.5"/>}</button></div>;})}</div>
    </div>
   </div>
  </div>}
 </section>;
};
