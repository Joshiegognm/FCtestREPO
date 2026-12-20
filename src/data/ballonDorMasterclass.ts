import { ALL_PLAYER_CARDS } from './retroDatabase';
import type { PlayerCard, PlayerStats, PlayStyleId, PositionGroup, SpecificPosition } from '../types/game';

export interface BallonDorAward { year: number; player: string; category: 'men' | 'women'; }

const awardRows: Array<[number,string,'men'|'women']> = [
  [1956,'Stanley Matthews','men'],[1957,'Alfredo Di Stéfano','men'],[1958,'Raymond Kopa','men'],[1959,'Alfredo Di Stéfano','men'],
  [1960,'Luis Suárez','men'],[1961,'Omar Sívori','men'],[1962,'Josef Masopust','men'],[1963,'Lev Yashin','men'],[1964,'Denis Law','men'],[1965,'Eusébio','men'],
  [1966,'Bobby Charlton','men'],[1967,'Flórián Albert','men'],[1968,'George Best','men'],[1969,'Gianni Rivera','men'],[1970,'Gerd Müller','men'],
  [1971,'Johan Cruyff','men'],[1972,'Franz Beckenbauer','men'],[1973,'Johan Cruyff','men'],[1974,'Johan Cruyff','men'],[1975,'Oleh Blokhin','men'],
  [1976,'Franz Beckenbauer','men'],[1977,'Allan Simonsen','men'],[1978,'Kevin Keegan','men'],[1979,'Kevin Keegan','men'],[1980,'Karl-Heinz Rummenigge','men'],
  [1981,'Karl-Heinz Rummenigge','men'],[1982,'Paolo Rossi','men'],[1983,'Michel Platini','men'],[1984,'Michel Platini','men'],[1985,'Michel Platini','men'],
  [1986,'Ihor Belanov','men'],[1987,'Ruud Gullit','men'],[1988,'Marco van Basten','men'],[1989,'Marco van Basten','men'],[1990,'Lothar Matthäus','men'],
  [1991,'Jean-Pierre Papin','men'],[1992,'Marco van Basten','men'],[1993,'Roberto Baggio','men'],[1994,'Hristo Stoichkov','men'],[1995,'George Weah','men'],
  [1996,'Matthias Sammer','men'],[1997,'Ronaldo Nazário','men'],[1998,'Zinédine Zidane','men'],[1999,'Rivaldo','men'],[2000,'Luís Figo','men'],
  [2001,'Michael Owen','men'],[2002,'Ronaldo Nazário','men'],[2003,'Pavel Nedvěd','men'],[2004,'Andriy Shevchenko','men'],[2005,'Ronaldinho','men'],
  [2006,'Fabio Cannavaro','men'],[2007,'Kaká','men'],[2008,'Cristiano Ronaldo','men'],[2009,'Lionel Messi','men'],[2010,'Lionel Messi','men'],
  [2011,'Lionel Messi','men'],[2012,'Lionel Messi','men'],[2013,'Cristiano Ronaldo','men'],[2014,'Cristiano Ronaldo','men'],[2015,'Lionel Messi','men'],
  [2016,'Cristiano Ronaldo','men'],[2017,'Cristiano Ronaldo','men'],[2018,'Luka Modrić','men'],[2019,'Lionel Messi','men'],[2021,'Lionel Messi','men'],
  [2018,'Ada Hegerberg','women'],[2019,'Megan Rapinoe','women'],[2021,'Alexia Putellas','women'],
];
export const BALLON_DOR_AWARDS: BallonDorAward[] = awardRows.map(([year,player,category])=>({year,player,category}));

type Profile={nation:string;code:string;club:string;short:string;pos:SpecificPosition;rating:number};
const profileRows:Array<[string,string,string,string,string,SpecificPosition,number]>=[
 ['Stanley Matthews','England','ENG','Blackpool','BFC','RW',104],['Alfredo Di Stéfano','Spain','ESP','Real Madrid','RMA','ST',108],
 ['Raymond Kopa','France','FRA','Real Madrid','RMA','CAM',105],['Luis Suárez','Spain','ESP','Barcelona','FCB','ST',105],
 ['Omar Sívori','Italy','ITA','Juventus','JUV','ST',105],['Josef Masopust','Czechia','CZE','Dukla Praha','DUK','CM',104],
 ['Lev Yashin','Soviet Union','SUN','Dynamo Moscow','DYN','GK',108],['Denis Law','Scotland','SCO','Manchester United','MUN','ST',105],
 ['Eusébio','Portugal','POR','Benfica','BEN','ST',107],['Bobby Charlton','England','ENG','Manchester United','MUN','CAM',106],
 ['Flórián Albert','Hungary','HUN','Ferencváros','FTC','ST',104],['George Best','Northern Ireland','NIR','Manchester United','MUN','RW',107],
 ['Gianni Rivera','Italy','ITA','AC Milan','MIL','CAM',105],['Gerd Müller','Germany','GER','Bayern München','FCB','ST',108],
 ['Johan Cruyff','Netherlands','NED','Ajax','AJX','CAM',109],['Franz Beckenbauer','Germany','GER','Bayern München','FCB','CB',109],
 ['Oleh Blokhin','Ukraine','UKR','Dynamo Kyiv','DYN','LW',104],['Allan Simonsen','Denmark','DEN','Borussia Mönchengladbach','BMG','RW',104],
 ['Kevin Keegan','England','ENG','Hamburg','HSV','ST',105],['Karl-Heinz Rummenigge','Germany','GER','Bayern München','FCB','ST',107],
 ['Paolo Rossi','Italy','ITA','Juventus','JUV','ST',105],['Michel Platini','France','FRA','Juventus','JUV','CAM',109],
 ['Ihor Belanov','Ukraine','UKR','Dynamo Kyiv','DYN','ST',104],['Ruud Gullit','Netherlands','NED','AC Milan','MIL','CM',107],
 ['Marco van Basten','Netherlands','NED','AC Milan','MIL','ST',109],['Lothar Matthäus','Germany','GER','Inter Milan','INT','CM',107],
 ['Jean-Pierre Papin','France','FRA','Marseille','OM','ST',105],['Roberto Baggio','Italy','ITA','Juventus','JUV','CAM',108],
 ['Hristo Stoichkov','Bulgaria','BUL','Barcelona','FCB','LW',106],['George Weah','Liberia','LBR','AC Milan','MIL','ST',107],
 ['Matthias Sammer','Germany','GER','Borussia Dortmund','BVB','CB',105],['Ronaldo Nazário','Brazil','BRA','Real Madrid','RMA','ST',109],
 ['Zinédine Zidane','France','FRA','Juventus','JUV','CAM',109],['Rivaldo','Brazil','BRA','Barcelona','FCB','LW',107],
 ['Luís Figo','Portugal','POR','Real Madrid','RMA','RW',106],['Michael Owen','England','ENG','Liverpool','LIV','ST',105],
 ['Pavel Nedvěd','Czechia','CZE','Juventus','JUV','CM',106],['Andriy Shevchenko','Ukraine','UKR','AC Milan','MIL','ST',107],
 ['Ronaldinho','Brazil','BRA','Barcelona','FCB','LW',109],['Fabio Cannavaro','Italy','ITA','Real Madrid','RMA','CB',107],
 ['Kaká','Brazil','BRA','AC Milan','MIL','CAM',108],['Cristiano Ronaldo','Portugal','POR','Real Madrid','RMA','ST',109],
 ['Lionel Messi','Argentina','ARG','Barcelona','FCB','RW',109],['Luka Modrić','Croatia','CRO','Real Madrid','RMA','CM',107],
 ['Ada Hegerberg','Norway','NOR','Olympique Lyonnais','OL','ST',104],['Megan Rapinoe','United States','USA','OL Reign','REI','LW',104],
 ['Alexia Putellas','Spain','ESP','Barcelona','FCB','CM',107],
];
const profiles=new Map<string,Profile>(profileRows.map(([name,nation,code,club,short,pos,rating])=>[norm(name),{nation,code,club,short,pos,rating}]));
function norm(s:string){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');}
function posGroup(p:SpecificPosition):PositionGroup{return p==='GK'?'GK':['LB','CB','RB'].includes(p)?'DEF':['CDM','CM','CAM'].includes(p)?'MID':'FWD';}
function clamp(v:number){return Math.max(35,Math.min(110,Math.round(v)));}
function statsFor(pos:SpecificPosition,ovr:number):PlayerStats{
 const group=posGroup(pos);
 if(group==='GK')return{pac:58,sho:43,pas:clamp(ovr-1),dri:clamp(ovr-3),def:110,phy:clamp(ovr+1)};
 if(group==='DEF')return{pac:clamp(ovr-4),sho:clamp(ovr-16),pas:clamp(ovr),dri:clamp(ovr-2),def:110,phy:clamp(ovr+1)};
 if(group==='MID')return{pac:clamp(ovr+1),sho:clamp(ovr-2),pas:110,dri:clamp(ovr+1),def:clamp(ovr-12),phy:clamp(ovr-6)};
 return{pac:clamp(ovr+1),sho:110,pas:clamp(ovr-3),dri:110,def:clamp(ovr-58),phy:clamp(ovr-7)};
}
function sourceCard(name:string):PlayerCard|undefined{
 const aliases:Record<string,string[]>={ronaldonazario:['Ronaldo','Ronaldo Nazario'],ihorbelanov:['Igor Belanov'],olehblokhin:['Oleg Blokhin'],zinedinezidane:['Zinedine Zidane']};
 const names=[name,...(aliases[norm(name)]??[])].map(norm);
 return ALL_PLAYER_CARDS.find(c=>names.includes(norm(c.name))||names.includes(norm(c.shortName)));
}
const specialRuns: Array<{
 player:string; awardYear:number; id:string; rating:number; pos:SpecificPosition;
 stats:PlayerStats; styles:Array<{id:PlayStyleId;tier:'gold_plus'}>; club:string; short:string;
}> = [
 {player:'Lionel Messi',awardYear:2012,id:'ballon_dor_messi_2012',rating:109,pos:'RW' as const,stats:{pac:108,sho:110,pas:110,dri:110,def:46,phy:89},styles:[{id:'finesse',tier:'gold_plus' as const},{id:'technical',tier:'gold_plus' as const}],club:'Barcelona',short:'FCB'},
 {player:'Lionel Messi',awardYear:2015,id:'ballon_dor_messi_2015',rating:108,pos:'RW' as const,stats:{pac:110,sho:109,pas:109,dri:110,def:48,phy:91},styles:[{id:'blitz_curler',tier:'gold_plus' as const},{id:'tikitaka',tier:'gold_plus' as const}],club:'Barcelona',short:'FCB'},
 {player:'Cristiano Ronaldo',awardYear:2014,id:'ballon_dor_ronaldo_2014',rating:109,pos:'ST' as const,stats:{pac:110,sho:110,pas:102,dri:108,def:54,phy:110},styles:[{id:'powershot',tier:'gold_plus' as const},{id:'aerial_threat',tier:'gold_plus' as const}],club:'Real Madrid',short:'RMA'},
 {player:'Cristiano Ronaldo',awardYear:2017,id:'ballon_dor_ronaldo_2017',rating:108,pos:'ST' as const,stats:{pac:108,sho:110,pas:101,dri:107,def:53,phy:110},styles:[{id:'rapid',tier:'gold_plus' as const},{id:'quickstep',tier:'gold_plus' as const}],club:'Real Madrid',short:'RMA'},
];
const awardsByPlayer=new Map<string,{years:number[];category:'men'|'women'}>();
for(const [year,player,category] of awardRows){const rec=awardsByPlayer.get(player)??{years:[],category};rec.years.push(year);awardsByPlayer.set(player,rec);}
const specialNames=new Set(['Lionel Messi','Cristiano Ronaldo']);
const fallbackAppearance={skinTone:'#c99268',hairColor:'#241a16',hairStyle:'short' as const,bootColor:'#f8fafc'};
function makeCard(player:string,years:number[],category:'men'|'women',edition?:typeof specialRuns[number]):PlayerCard{
 const profile=profiles.get(norm(player)),source=sourceCard(player);
 const position=edition?.pos??profile?.pos??source?.position??'CAM',group=posGroup(position);
 const rating=edition?.rating??profile?.rating??103;
 const styles:PlayerCard['playstyles']=group==='GK'?[{id:'deflector',tier:'gold'},{id:'rush_out',tier:'gold'}]:group==='DEF'?[{id:'intercept',tier:'gold'},{id:'bruiser',tier:'gold'}]:group==='MID'?[{id:'tikitaka',tier:'gold'},{id:'field_general',tier:'gold'}]:[{id:'finesse',tier:'gold'},{id:'technical',tier:'gold'}];
 return {
  ...(source??{}),id:edition?.id??'ballon_dor_'+norm(player),name:player,shortName:source?.shortName??player.split(' ').at(-1)??player,
  position,posGroup:group,nationality:profile?.nation??source?.nationality??'Global Legends',nationCode:profile?.code??source?.nationCode??'GLB',
  league:source?.league??'Global Legends',clubName:edition?.club??profile?.club??source?.clubName??'Ballon d’Or Legends',
  clubShort:edition?.short??profile?.short??source?.clubShort??'BDO',eraSeason:source?.eraSeason??'2020/21',
  ovr:Math.max(103,Math.min(109,rating)),stats:edition?.stats??statsFor(position,rating),rarity:'ballon_dor',
  skillMoves:source?.skillMoves??(group==='GK'?1:5),weakFoot:source?.weakFoot??4,preferredFoot:source?.preferredFoot??'right',
  basePrice:Math.round(rating*3500),jerseyNumber:source?.jerseyNumber??(group==='GK'?1:10),
  appearance:source?.appearance??fallbackAppearance,eventId:'ballon_dor',
  eventCategory:group==='FWD'?'ATT':group==='MID'?'MID':'DEF',eventEdition:'prime',
  awardYears:edition?[edition.awardYear]:[...years].sort((a,b)=>a-b),careerAwardYears:[...years].sort((a,b)=>a-b),awardCategory:category,
  playstyles:edition?.styles??source?.playstyles??styles,
 };
}
const cards:PlayerCard[]=[];
for(const [player,record] of awardsByPlayer){if(!specialNames.has(player))cards.push(makeCard(player,record.years,record.category));}
for(const run of specialRuns){const record=awardsByPlayer.get(run.player);if(record)cards.push(makeCard(run.player,record.years,'men',run));}
export const BALLON_DOR_MASTERCLASS_CARDS=cards.sort((a,b)=>b.ovr-a.ovr||a.name.localeCompare(b.name)||(a.awardYears?.[0]??0)-(b.awardYears?.[0]??0));
