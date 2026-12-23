'use strict';
const $=s=>document.querySelector(s);
const [show,options,players,bubble,result,pauseBtn,stopBtn,settings,era,country,clubs,caption]=
['#show','#options','#players','#bubble','#result','#pause','#stop','#settings','#era','#country','#clubs','#caption'].map($);
const previewMs=4000;
const pick=a=>a[Math.floor(Math.random()*a.length)];
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const club=(t,y)=>t==='ANA'&&y<2006?'Mighty Ducks of Anaheim':t==='UTA'&&y===2024?'Utah Hockey Club':teams[t];
const quizEras=['2005-2010','2010-2015','2015-2020','2020-2027','2026-27'];
function matchesEra(value,era){const y=parseInt(value,10);return era==='2020-2027'?y>=2020&&y<2027:eraOf(value)===era;}
function eraOf(value){
 const start=parseInt(value,10);if(start===2026)return '2026-27';
 return quizEras.find(range=>{const [lo,hi]=range.split('-').map(Number);return start>=lo&&start<hi})||'';
}
const season=eraOf;
const jerseyLabels={G:'G',D:'D',L:'LW',C:'C',R:'RW'};
// NHL roster shooting side guides left/right pairing. Both players remain defensemen.
const leftShots=new Set([8444919,8448769,8449137,8449957,8450824,8451224,8452353,8452371,8455805,8456531,8456547,8456793,8457063,8457191,8457403,8458052,8458172,8458202,8458454,8458517,8458522,8458543,8458544,8458595,8458637,8458715,8458838,8458929,8458938,8458940,8458942,8458951,8458984,8458986,8459008,8459065,8459174,8459424,8459433,8459443,8459458,8459462,8459466,8459484,8459493,8459538,8459558,8459628,8459636,8459670,8460051,8460254,8460492,8460493,8460503,8460521,8460548,8460555,8460561,8460580,8460626,8460757,8460770,8460782,8462032,8462033,8462034,8462040,8462045,8462050,8462051,8462115,8462213,8462225,8462258,8463638,8464956,8464962,8465005,8465009,8465012,8465042,8465122,8465168,8465185,8465200,8465250,8465914,8466142,8466144,8466158,8466182,8466203,8466285,8466309,8466333,8466381,8466443,8467304,8467331,8467332,8467343,8467344,8467348,8467349,8467352,8467354,8467365,8467369,8467378,8467392,8467400,8467422,8467436,8467439,8467450,8467452,8467469,8467478,8467496,8467519,8467531,8467558,8467580,8467583,8467883,8467890,8467896,8467909,8467917,8467918,8467928,8467939,8467949,8467956,8468090,8468105,8468114,8468184,8468213,8468309,8468427,8468484,8468487,8468493,8468498,8468501,8468502,8468509,8468513,8468534,8468542,8468544,8468568,8468577,8468597,8468598,8468613,8468636,8468639,8468682,8468745,8468747,8468846,8469044,8469465,8469470,8469472,8469476,8469477,8469480,8469484,8469488,8469492,8469505,8469509,8469515,8469516,8469531,8469534,8469535,8469555,8469561,8469564,8469575,8469593,8469615,8469619,8469626,8469665,8469668,8469689,8469714,8469765,8469919,8470054,8470058,8470061,8470085,8470088,8470110,8470119,8470136,8470137,8470151,8470170,8470208,8470268,8470281,8470309,8470310,8470318,8470324,8470329,8470346,8470378,8470578,8470600,8470601,8470602,8470614,8470623,8470624,8470632,8470634,8470640,8470643,8470652,8470656,8470678,8470681,8470685,8470699,8470724,8470743,8470760,8470784,8470787,8470828,8470839,8470843,8470886,8470905,8470935,8470966,8470996,8471004,8471187,8471188,8471200,8471216,8471222,8471223,8471236,8471240,8471241,8471256,8471269,8471274,8471279,8471282,8471284,8471288,8471296,8471303,8471314,8471327,8471348,8471358,8471359,8471385,8471396,8471413,8471429,8471436,8471482,8471508,8471671,8471677,8471684,8471686,8471692,8471693,8471696,8471701,8471704,8471705,8471709,8471710,8471711,8471729,8471735,8471748,8471752,8471756,8471761,8471765,8471769,8471803,8471810,8471848,8471879,8471978,8472262,8472370,8472375,8472382,8473385,8473416,8473426,8473433,8473440,8473459,8473501,8473510,8473525,8473550,8473565,8473582,8473584,8473589,8473647,8473658,8473673,8473700,8473722,8473827,8473916,8473921,8473923,8473953,8473991,8473992,8474013,8474019,8474029,8474032,8474048,8474063,8474066,8474076,8474090,8474113,8474125,8474151,8474162,8474163,8474166,8474184,8474207,8474518,8474519,8474520,8474531,8474557,8474579,8474581,8474584,8474585,8474600,8474601,8474604,8474605,8474606,8474611,8474618,8474631,8474638,8474659,8474660,8474661,8474673,8474697,8474717,8474748,8474749,8474818,8474837,8474873,8475060,8475073,8475104,8475115,8475128,8475148,8475153,8475155,8475167,8475171,8475174,8475177,8475179,8475181,8475186,8475188,8475194,8475199,8475200,8475208,8475218,8475246,8475248,8475274,8475279,8475294,8475332,8475342,8475395,8475430,8475455,8475567,8475598,8475625,8475640,8475641,8475648,8475716,8475747,8475750,8475759,8475762,8475764,8475797,8475815,8475857,8475868,8475869,8475990,8476208,8476224,8476279,8476300,8476303,8476368,8476372,8476388,8476397,8476403,8476411,8476416,8476422,8476426,8476441,8476443,8476449,8476452,8476463,8476464,8476467,8476470,8476472,8476476,8476478,8476779,8476792,8476798,8476799,8476827,8476850,8476852,8476853,8476854,8476869,8476874,8476875,8476884,8476886,8476890,8476891,8476902,8476906,8476917,8476931,8476953,8476958,8476967,8476979,8476987,8476989,8477018,8477033,8477034,8477041,8477043,8477046,8477073,8477082,8477085,8477091,8477214,8477215,8477220,8477289,8477300,8477337,8477355,8477369,8477419,8477433,8477435,8477447,8477452,8477453,8477462,8477467,8477471,8477472,8477498,8477504,8477507,8477509,8477541,8477634,8477642,8477810,8477814,8477851,8477865,8477938,8477948,8477969,8477971,8477997,8478013,8478021,8478038,8478055,8478073,8478136,8478176,8478396,8478399,8478407,8478408,8478415,8478425,8478430,8478450,8478452,8478460,8478465,8478468,8478469,8478476,8478491,8478500,8478502,8478506,8478563,8478567,8478841,8478842,8478846,8478854,8478859,8478882,8478906,8478915,8479252,8479320,8479321,8479324,8479333,8479338,8479341,8479345,8479348,8479355,8479372,8479376,8479378,8479387,8479388,8479395,8479398,8479402,8479410,8479413,8479416,8479421,8479439,8479462,8479482,8479483,8479523,8479534,8479595,8479602,8479729,8479755,8479945,8479976,8479980,8479983,8479998,8480001,8480036,8480041,8480049,8480056,8480058,8480063,8480071,8480073,8480081,8480143,8480147,8480157,8480158,8480160,8480161,8480163,8480196,8480222,8480231,8480293,8480426,8480771,8480796,8480800,8480807,8480814,8480817,8480820,8480823,8480828,8480839,8480860,8480873,8480874,8480883,8480887,8480935,8480945,8480948,8480955,8480990,8481006,8481014,8481056,8481059,8481072,8481105,8481122,8481161,8481178,8481206,8481219,8481425,8481461,8481486,8481489,8481524,8481525,8481537,8481541,8481546,8481552,8481555,8481564,8481567,8481568,8481570,8481572,8481581,8481593,8481598,8481600,8481605,8481607,8481609,8481614,8481629,8481701,8481708,8481743,8481812,8481849,8482067,8482072,8482087,8482094,8482095,8482100,8482105,8482126,8482131,8482138,8482141,8482165,8482166,8482171,8482176,8482187,8482192,8482247,8482369,8482448,8482470,8482482,8482511,8482641,8482655,8482671,8482684,8482700,8482711,8482731,8482762,8482781,8482803,8482807,8482824,8482858,8482873,8482929,8482964,8483017,8483398,8483407,8483425,8483435,8483457,8483466,8483467,8483485,8483490,8483546,8483619,8483678,8483683,8483686,8483709,8483760,8483763,8484152,8484169,8484254,8484304,8484386,8484798,8484806,8484859,8484873,8484987,8485366,8485957]),rightShots=new Set([8445550,8445739,8446053,8446407,8449924,8455666,8456283,8456588,8456595,8456850,8456852,8457222,8457384,8457421,8458468,8458494,8458519,8458527,8458541,8458546,8458954,8459002,8459004,8459053,8459181,8459406,8459469,8460500,8460517,8460540,8460661,8462176,8462177,8462196,8462416,8464959,8464966,8464981,8465058,8465202,8465210,8466145,8466146,8466162,8466215,8466353,8466995,8467096,8467345,8467350,8467387,8467408,8467540,8467856,8467887,8467889,8467910,8467915,8467927,8467931,8468035,8468101,8468113,8468478,8468520,8468599,8468617,8468650,8468674,8468750,8468927,8469143,8469442,8469460,8469598,8469623,8469684,8469710,8469760,8469770,8469795,8469798,8469992,8470023,8470086,8470104,8470121,8470187,8470192,8470222,8470265,8470273,8470317,8470335,8470575,8470607,8470613,8470630,8470642,8470672,8470698,8470714,8470729,8470774,8470780,8470798,8470804,8470834,8470988,8471011,8471242,8471253,8471321,8471392,8471452,8471683,8471700,8471702,8471714,8471717,8471724,8471741,8471742,8471746,8471786,8471816,8471846,8471873,8471895,8471911,8471958,8472338,8472394,8473415,8473438,8473446,8473468,8473507,8473539,8473560,8473571,8473580,8473610,8473611,8473913,8473924,8473931,8473933,8473981,8474000,8474002,8474005,8474027,8474031,8474046,8474056,8474074,8474134,8474135,8474145,8474164,8474218,8474222,8474497,8474511,8474563,8474565,8474567,8474568,8474574,8474575,8474578,8474590,8474594,8474597,8474602,8474612,8474628,8474629,8474649,8474662,8474688,8474698,8474707,8474716,8474722,8474730,8474743,8474772,8474774,8475068,8475118,8475162,8475176,8475182,8475197,8475203,8475206,8475222,8475227,8475233,8475270,8475275,8475324,8475462,8475613,8475690,8475718,8475729,8475730,8475732,8475753,8475755,8475774,8475782,8475790,8475795,8475796,8475825,8475829,8475841,8475902,8475906,8475982,8476162,8476166,8476191,8476244,8476289,8476302,8476312,8476331,8476379,8476394,8476407,8476418,8476429,8476431,8476450,8476457,8476462,8476465,8476473,8476525,8476807,8476856,8476877,8476879,8476885,8476892,8476923,8476941,8476983,8476988,8477009,8477127,8477205,8477244,8477335,8477343,8477346,8477359,8477365,8477384,8477463,8477474,8477488,8477495,8477499,8477506,8477845,8477850,8477932,8477945,8477950,8477972,8477981,8477986,8478004,8478011,8478017,8478031,8478049,8478062,8478178,8478397,8478416,8478443,8478451,8478454,8478467,8478507,8478562,8478584,8478840,8478851,8478868,8478911,8478963,8478970,8479026,8479268,8479289,8479323,8479325,8479329,8479369,8479371,8479425,8479442,8479458,8479576,8479578,8479597,8479639,8479734,8479982,8479984,8479985,8480035,8480043,8480054,8480069,8480070,8480075,8480084,8480145,8480172,8480184,8480192,8480246,8480274,8480306,8480336,8480434,8480439,8480466,8480467,8480727,8480761,8480803,8480831,8480834,8480847,8480865,8480871,8480878,8480879,8480884,8480891,8480913,8480940,8480943,8480950,8481003,8481030,8481167,8481442,8481479,8481521,8481527,8481542,8481563,8481575,8481599,8481606,8481630,8481679,8481719,8481806,8482073,8482107,8482111,8482122,8482142,8482158,8482169,8482174,8482178,8482245,8482399,8482459,8482516,8482624,8482666,8482730,8482733,8482861,8483429,8483430,8483460,8483472,8483482,8483495,8483506,8483510,8483521,8483565,8483620,8483679,8483732,8483766,8483768,8484148,8484150,8484220,8484240,8484256,8484258,8484287,8484305,8484321,8484759,8484768,8484783,8484805,8485404]);
const sideOf=p=>leftShots.has(p[0])?-1:rightShots.has(p[0])?1:0;
const iceSlots=['G','LD','RD','LW','C','RW'];
function arrangeIce(line){
 const d=line.filter(p=>p[2]==='D').sort((a,b)=>sideOf(a)-sideOf(b));
 const at=role=>line.find(p=>p[2]===role);
 return [at('G'),...d,at('L'),at('C'),at('R')];
}
const icePlayer=({player,year,ovr,team})=>[...player.slice(0,4),year,ovr,team];
const roleUpdates={"CBJ2024":{"8479944":"L"},"EDM2024":{"8475784":"L"},"FLA2024":{"8473419":"L"},"MIN2024":{"8474679":"R"},"PIT2024":{"8481577":"R"},"WSH2024":{"8483573":"R"},"SEA2024":{"8475768":"L"},"UTA2024":{"8479343":"R"},"CGY2023":{"8476456":"L"},"MIN2023":{"8475149":"L"},"NSH2023":{"8474679":"R"},"SEA2023":{"8475768":"L"},"CGY2022":{"8476456":"L"},"LAK2022":{"8482124":"R"},"MIN2022":{"8474679":"R","8475149":"L"},"MTL2022":{"8483549":"L"},"NSH2022":{"8481577":"R"},"TOR2022":{"8479944":"L"},"SEA2022":{"8475768":"L"},"ANA2021":{"8479944":"L"},"COL2021":{"8478106":"R"},"FLA2021":{"8481655":"R"},"LAK2021":{"8482124":"R"},"NJD2021":{"8478029":"L"},"NSH2021":{"8481577":"R"},"SEA2021":{"8475768":"L"},"COL2020":{"8477930":"L"},"EDM2020":{"8474589":"R"},"LAK2020":{"8482124":"R"},"MIN2020":{"8475149":"L"},"VGK2020":{"8478106":"R"},"BOS2019":{"8478046":"L"},"CGY2019":{"8476356":"L"},"COL2019":{"8477930":"L"},"DET2019":{"8477455":"L"},"EDM2019":{"8474589":"R"},"BOS2018":{"8478046":"L"},"DAL2018":{"8475692":"R"},"DET2018":{"8477455":"L"},"FLA2018":{"8477955":"L"},"SJS2018":{"8474679":"R"},"VGK2018":{"8475287":"L","8477930":"L"},"ANA2017":{"8475780":"R","8476400":"R"},"BOS2017":{"8478046":"L"},"FLA2017":{"8477955":"L"},"LAK2017":{"8476356":"L"},"VGK2017":{"8475287":"L","8477930":"L"},"ANA2016":{"8475780":"R","8476400":"R"},"BOS2016":{"8478046":"L"},"FLA2016":{"8477955":"L"},"MIN2016":{"8475287":"L"},"VAN2016":{"8477916":"R"},"WSH2016":{"8477482":"L"},"ANA2015":{"8475780":"R","8476158":"L"},"MIN2015":{"8475287":"L"},"TOR2015":{"8471476":"L"},"VAN2015":{"8477955":"L"},"WPG2015":{"8478029":"L"},"ARI2015":{"8474138":"L"},"ANA2014":{"8475780":"R"},"CGY2014":{"8474038":"L"},"MIN2014":{"8475287":"L"},"PIT2014":{"8471476":"L","8473970":"L"},"TOR2014":{"8471476":"L"},"WPG2014":{"8473482":"L"},"ANA2013":{"8471476":"L"},"CGY2013":{"8474038":"L"},"DAL2013":{"8474138":"L"},"MIN2013":{"8475287":"L"},"ANA2012":{"8471476":"L"},"CGY2012":{"8474038":"L"},"DET2012":{"8477059":"R"},"NYR2012":{"8473600":"R"},"SJS2012":{"8471842":"L"},"CGY2011":{"8474038":"L"},"BUF2010":{"8474038":"L"},"CHI2010":{"8468510":"L"},"FLA2010":{"8473564":"R"},"STL2010":{"8468504":"R"},"WSH2010":{"8470039":"L"},"CGY2009":{"8471283":"L"},"FLA2009":{"8473564":"R"},"STL2009":{"8468504":"R"},"WSH2009":{"8470039":"L"},"BOS2008":{"8473548":"R"},"CGY2008":{"8471283":"L"},"EDM2008":{"8471636":"L"},"FLA2008":{"8473564":"R"},"STL2008":{"8468504":"R"},"WSH2008":{"8470039":"L"},"BOS2007":{"8473548":"R"},"STL2007":{"8468504":"R"},"WSH2007":{"8470039":"L"},"BOS2006":{"8473548":"R"},"CGY2006":{"8471283":"L"},"PHI2006":{"8466266":"L"},"PIT2006":{"8469501":"R"},"STL2006":{"8468504":"R"},"WSH2006":{"8470039":"L"},"NYR2005":{"8468510":"L"},"WSH2005":{"8470039":"L"}};
for(const [team,y,,,forwards] of rosters){const roles=roleUpdates[team+y];if(roles)for(const p of forwards)if(roles[p[0]])p[2]=roles[p[0]]}
// Only rows with game statistics represent a recorded appearance.
const valid=rosters.map(([team,year,...units])=>[team,year,...units.map(unit=>unit.filter(p=>p.length>=6))]).filter(r=>r[1]>=2005&&r[1]<=2026&&r[2].length&&r[3].length>=2&&r[2].every(p=>p[2]==='G')&&r[3].every(p=>p[2]==='D')&&
 new Set(r.slice(2).flat().map(p=>p[0])).size===r.slice(2).flat().length&&
 ['L','C','R'].every(role=>r[4].some(p=>p[2]===role)));
const years=new Map();
for(const r of valid){
 if(!years.has(r[1]))years.set(r[1],[]);
 years.get(r[1]).push(r[0]);
}
let phase,elapsed,paused,round,line,answers,wrong,shown,notice,previous,prior=performance.now(),pool;
function reset(){
 SportsFaces.prime([]);
 document.body.classList.remove('browsingIce');
 window.track?.('stop');
 phase='idle';paused=false;elapsed=shown=wrong=notice=0;
 document.body.classList.remove('paused');$('#resume').hidden=true;options.inert=false;
 pauseBtn.disabled=stopBtn.disabled=true;pauseBtn.textContent='Ⅱ';pauseBtn.title='Pause';pauseBtn.setAttribute('aria-label','Pause');
 options.replaceChildren();options.className='';players.replaceChildren(...iceSlots.map(pos=>{const el=document.createElement("div");el.className="slot";el.dataset.pos=pos;return el}));
 bubble.textContent=caption.textContent='';bubble.className='';result.hidden=true;
 show.textContent='SHOW ME';show.disabled=false;
}
// Rank team-season peaks first. Use team statistics to break ties and fill unrated slots.
function compareIce(a,b){
 return b.ovr-a.ovr || b.primary-a.primary || b.secondary-a.secondary ||
        b.year-a.year || a.id-b.id;
}
// Group each appearance by the nationality on the card. Birthplace stays a club filter.
// Retain the original club and season for the rating, portrait, number and biography.
const featuredNations=['Canada','Russia','United States','Sweden','Finland','Czechia','Slovakia','Germany','Switzerland'];
const nationPools=new Map();
for(const [team,year,...units] of valid){
 const groups=new Map();
 for(const unit of units)for(const p of unit){
  const nation=iceProfile([...p.slice(0,4),year],team)?.nation;
  if(!nation)continue;
  if(!groups.has(nation))groups.set(nation,[]);
  groups.get(nation).push(p);
 }
 for(const [name,people] of groups){
  const key='nation:'+name;
  if(!nationPools.has(key)){
   const label=name==='United States'?'USA':name;
   nationPools.set(key,{key,name,label,rows:[],periods:new Set(['all'])});
  }
  const pool=nationPools.get(key);
  pool.rows.push([team,year,people]);
  for(const period of quizEras)if(matchesEra(year,period))pool.periods.add(period);
 }
}
function iceCandidates(team,period){
 // Store one peak per recorded role. A rating or position from another
 // season cannot be attached to this player-season record.
 const byRole={G:new Map(),D:new Map(),L:new Map(),C:new Map(),R:new Map()};
 const nation=nationPools.get(team);
 for(const [t,year,...units] of nation?.rows||valid){
  if((!nation&&t!==team)||(period!=='all'&&!matchesEra(year,period)))continue;
  for(const unit of units)for(const player of unit){
   const [id,,role,,primary=0,secondary=0]=player;
   const ovr=window.NHL_TEAM_OVR?.[t]?.[year]?.[id]||0;
   const entry={id,player,year,ovr,primary,secondary,team:t};
   const previous=byRole[role]?.get(id);
   if(!previous||compareIce(entry,previous)<0)byRole[role].set(id,entry);
  }
 }
 return Object.fromEntries(Object.entries(byRole).map(([role,entries])=>[role,[...entries.values()].sort(compareIce)]));
}
function iceRanked(team,period,starters=[]){
 // A starter's roster card describes the exact role and season on the ice.
 const roles=new Map(starters.map(p=>[p[0],p[2]])),seen=new Set();
 return Object.values(iceCandidates(team,period)).flat().sort(compareIce).filter(({id,player})=>{
  if(seen.has(id)||(roles.has(id)&&roles.get(id)!==player[2]))return false;
  seen.add(id);return true;
 });
}
function squad(team,period,birthplace=''){
 const pool=iceCandidates(team,period);
 const fromHere=p=>p.player[3]===birthplace;
 let best;
 function consider(entries){
  const sum=k=>entries.reduce((total,p)=>total+p[k],0);
  const score={entries,ovr:sum('ovr'),primary:sum('primary'),secondary:sum('secondary')};
  if(!best||(compareIce(entries[4],best.entries[4])||best.ovr-score.ovr||
     best.primary-score.primary||best.secondary-score.secondary)<0)best=score;
 }
 // Require a birthplace match in one real position at a time. The first
 // eligible centre wins, followed by the strongest distinct natural pair.
 for(const required of birthplace?['G','D','L','R','C']:['']){
  const options=role=>required===role?pool[role].filter(fromHere):pool[role];
  // Only five teammates can occupy an otherwise better candidate's spot.
  const left=options('L').slice(0,6),right=options('R').slice(0,6);
  const goalies=options('G'),defense=options('D');
  if(!left.length||!right.length||!goalies.length||!defense.length)continue;
  for(const centre of options('C')){
   if(best&&compareIce(centre,best.entries[4])>0)break;
   for(const lw of left)for(const rw of right){
    if(lw.id===centre.id||rw.id===centre.id||lw.id===rw.id)continue;
    const available=p=>p.id!==centre.id&&p.id!==lw.id&&p.id!==rw.id;
    const goalie=goalies.find(available);
    if(!goalie)continue;
    const d1=defense.find(p=>available(p)&&p.id!==goalie.id);
    if(!d1)continue;
    const d2=pool.D.find(p=>available(p)&&p.id!==goalie.id&&p.id!==d1.id);
    if(d2)consider([goalie,d1,d2,lw,centre,rw]);
   }
   if(best)break;
  }
 }
 if(!best)throw Error('No eligible NHL lineup for '+team+' '+period);
 const line=arrangeIce(best.entries.map(icePlayer));
 if(line.some(([id,,role,,year,ovr],i)=>role!=='GDDLCR'[i]||
    !pool[role].some(p=>p.id===id&&p.year===year&&p.ovr===ovr))||
    new Set(line.map(p=>p[0])).size!==6||(birthplace&&!line.some(p=>p[3]===birthplace)))
   throw Error('Invalid NHL eligibility for '+team+' '+period);
 return line;
}

// Reserve the best centre first. Any two other forwards can play the wings.
function nationalLine(key,period){
 const pool=iceCandidates(key,period),centre=pool.C[0];
 const forwards=[...pool.L,...pool.R,...pool.C].sort(compareIce);
 const used=new Set(centre?[centre.id]:[]);
 const wings=[];
 for(const p of forwards){
  if(used.has(p.id))continue;
  used.add(p.id);wings.push(p);
  if(wings.length===2)break;
 }
 let [left,right]=wings;
 if(left?.player[2]==='R'||right?.player[2]==='L')[left,right]=[right,left];
 const defence=pool.D.slice(0,2).sort((a,b)=>sideOf(a.player)-sideOf(b.player));
 return [pool.G[0],defence[0],defence[1],left,centre,right];
}
function nameplate(player,label){
 const card=document.createElement('div');
 card.hidden=true;
 const shirt=document.createElement('div');
 shirt.className='shirt';
 shirt.innerHTML='<svg aria-hidden="true" viewBox="0 0 100 86"><use href="#jersey"/></svg>';
 const position=document.createElement('b');
 position.textContent=label;
 if(position.textContent.length>1) position.className='wing';
 shirt.append(position);
 const plate=document.createElement('div');
 plate.className='plate';
 const last=player[1];
 function addSurname(name){
  const span=document.createElement('span');
  span.className='last';
  span.textContent=name;
  plate.append(span);
 }
 // Keep long compound surnames readable at phone widths.
 const split=last.length>10 && last.match(/^(.+?[- ])(.+)$/);
 if(split){addSurname(split[1].trim());addSurname(split[2])}
 else addSurname(last);
 card.append(shirt,plate);
 return card;
}
function fitNames(){
 if(!players.querySelector('.plate'))return;
 // Measure the full lineup once, so names stay still as other shirts appear.
 players.classList.add('measuring');
 const width=players.clientWidth,padding=10,gap=2;
 const cards=[...players.children].map(slot=>{
  const plate=slot.querySelector('.plate');
  if(!plate)return null;
  const x=parseFloat(getComputedStyle(slot).left);
  const text=[...plate.children].map(el=>({el,w:parseFloat(getComputedStyle(el).width)}));
  const outerLimit=2*(Math.min(x,width-x)-gap)-padding;
  return {plate,x,text,w:Math.min(outerLimit,Math.max(...text.map(t=>t.w)))};
 });
 players.classList.remove('measuring');
 for(const slots of [cards.slice(0,1),cards.slice(1,3),cards.slice(3)]){
  const row=slots.filter(Boolean);
  // Keep the borders clear and compress only the names that would collide.
  for(let i=1;i<row.length;i++){
   const a=row[i-1],b=row[i],space=2*(b.x-a.x-padding-gap);
   if(a.w+b.w<=space)continue;
   if(a.w<space/2)b.w=space-a.w;
   else if(b.w<space/2)a.w=space-b.w;
   else a.w=b.w=space/2;
  }
  for(const card of row){
   card.plate.style.width=(card.w+padding)+'px';
   for(const {el,w} of card.text)el.style.transform='scaleX('+Math.min(1,card.w/w)+')';
  }
 }
}
window.addEventListener('resize',fitNames);
document.fonts?.addEventListener('loadingdone',fitNames);
let reveals=[];
function iceOrder(line){
 // arrangeIce already places the goalie, defense and forwards bottom up, left to right.
 return RevealOrder.sequence(line,([,,,,year,ovr])=>ovr?{year,ovr}:null);
}
let rosterPeriod='all';
function showIceCard(player){
 const current=round,code=player[6],info=iceProfile(player,code);
 if(!info||PlayerCard.open||paused)return;
 const live=phase==='play';
 if(live)window.track('pause');
 PlayerCard.show(info,club(code,player[4]),player[4],code,()=>{
   prior=performance.now();
   if(live&&round===current&&!paused&&phase==='play')window.track('resume');
 });
}
$('#seeRoster').onclick=()=>{
 const code=round[0],starters=new Set(line.map(p=>p[0]));
 const nation=nationPools.get(code);
 const entries=iceRanked(code,rosterPeriod,line).map(entry=>({
   id:entry.id,info:iceProfile(icePlayer(entry),entry.team),season:entry.year,
   ovr:entry.ovr,starter:starters.has(entry.id),cardCode:entry.team,
   cardTeam:nation?club(entry.team,entry.year):teams[code]
 }));
 PlayerCard.list(nation?.label||teams[code],rosterPeriod,entries,code);
};

// Keep the six rink anchors but only reveal real players, even in a small national pool.
function mountLine(slots){
 line=slots.filter(Boolean);
 reveals=iceOrder(line);
 const faces=line.map(p=>iceProfile(p,p[6]));
 SportsFaces.prime(faces);
 let index=0;
 slots.forEach((player,i)=>{
   const slot=players.children[i];
   if(!player){slot.hidden=true;return}
   const label=i<3?jerseyLabels[player[2]]:iceSlots[i];
   slot.setAttribute('aria-label',iceSlots[i]+' '+player[1]);
   slot.append(nameplate(player,label));
   SportsFaces.mount(slot.querySelector('.shirt svg'),faces[index],label);
   reveals[index++].rinkSlot=i;
 });
 fitNames();
}
function openNation(key,period){
 const nation=nationPools.get(key);
 if(!nation?.periods.has(period))return;
 reset();
 rosterPeriod=period;round=[key];phase='explore';
 document.body.classList.add('browsingIce');
 mountLine(nationalLine(key,period).map(entry=>entry&&icePlayer(entry)));
 while(shown<line.length)reveal(true);
 caption.textContent=line.length<6?line.length+' of 6 positions filled':period==='all'?'BEST SINCE 2005':'';
}
function build(r,explore=false,period=eraOf(r[1])){
 rosterPeriod=period;
 reset();round=r;previous=r;line=squad(r[0],period,explore?country.value:'');
 document.body.classList.toggle('browsingIce',explore);
 if(line.map(p=>p[2]).join('')!=='GDDLCR'||new Set(line.map(p=>p[0])).size!==6)throw Error('Invalid ice positions');
 mountLine(line);
 const others=years.get(r[1]).filter(t=>t!==r[0]);
 answers=shuffle([r[0],...shuffle(others).slice(0,3)]);
 stopBtn.disabled=false;prior=performance.now();
 if(explore){while(shown<6)reveal(true);finish('explore');return}
 window.track('start');phase='preview';show.disabled=true;show.textContent='SHOW ME';pauseBtn.disabled=false;
 options.className='preview';addChoice();caption.textContent=season(r[1]);
}
function addChoice(){
 const i=options.children.length,b=document.createElement('button');
 b.innerHTML='<b>'+ 'ABCD'[i]+'</b><span>'+club(answers[i],round[1])+'</span>';
 b.disabled=true;b.onclick=()=>guess(i);options.append(b);
}
function reveal(preview=false){
 const entry=reveals[shown], slot=players.children[entry.rinkSlot];
 RevealOrder.mark(slot,entry,slot.getAttribute('aria-label'),preview);
 if(!shown)fitNames();
 slot.firstChild.hidden=false;
 slot.classList.add('up');
 PlayerCard.bind(slot,()=>showIceCard(line[entry.slot]));
 shown++;
}
function finish(reason){
 if(reason==='won'||reason==='lost')window.recordQuizResult(reason==='won');
 window.track('stop');phase=reason;elapsed=0;notice=0;pauseBtn.disabled=true;
 for(const [i,b] of [...options.children].entries()){b.disabled=true;if(answers[i]===round[0])b.className='win'}
 result.hidden=false;result.textContent=club(round[0],round[1])+'  '+season(round[1]);
 show.disabled=false;show.textContent='SHOW ME';caption.textContent='';
 bubble.textContent='';bubble.className='';
 if(reason==='won'){QuizSound.win();bubble.textContent='YES!';bubble.className='good'}
 if(reason==='lost')caption.textContent='Three guesses used';
}
function guess(i){
 if(paused||phase!=='play'||options.children[i].disabled||settings.open)return;
 if(answers[i]===round[0])return finish('won');
 let b=options.children[i];b.className='wrong';b.disabled=true;
 if(++wrong===3)return finish('lost');
 bubble.textContent='TRY AGAIN';bubble.className='bad';notice=elapsed+1100;
 caption.textContent=season(round[1])+' / '+(3-wrong)+' guesses left';
}
function update(dt){
 if(paused||settings.open||PlayerCard.open)return;
 elapsed+=dt;
 if(phase==='preview'){
  while(options.children.length<4&&elapsed>=options.children.length*440)addChoice();
  if(elapsed<previewMs)return;
  options.className='rail';
  phase='play';elapsed=0;for(const b of options.children)b.disabled=false;
  show.textContent='SELECT A LETTER';reveal();
 }
 if(phase==='play'){
  if(shown<6&&elapsed>=shown*1350)reveal();
  if(notice&&elapsed>=notice){bubble.textContent='';notice=0}
 }
 if((phase==='won'||phase==='lost')&&elapsed>=2000)reset();
}
function tick(now){const dt=Math.max(0,now-prior);prior=now;update(dt);requestAnimationFrame(tick)}
function pause(){
 if(pauseBtn.disabled)return;paused=!paused;window.track(paused?'pause':'resume');prior=performance.now();
 document.body.classList.toggle('paused',paused);
 pauseBtn.textContent=paused?'▶':'Ⅱ';pauseBtn.title=paused?'Resume':'Pause';pauseBtn.setAttribute('aria-label',pauseBtn.title);
 bubble.className='';bubble.textContent='';$('#resume').hidden=!paused;options.inert=paused;notice=0;
}
function randomRound(){country.value="";const choices=valid.filter(r=>r!==previous);build(pick(choices.length?choices:valid))}
show.onclick=randomRound;stopBtn.onclick=reset;pauseBtn.onclick=pause;$('#resume').onclick=()=>{if(paused)pause()};
document.addEventListener('keydown',e=>{
 if(PlayerCard.open||settings.open||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 const i='ABCD'.indexOf(e.key.toUpperCase());if(i>=0&&i<4)guess(i);
 if(e.key.toLowerCase()==='p')pause();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!PlayerCard.open&&!paused&&!settings.open)pause()});
const countries={CZE:'Czechia',FIN:'Finland',USA:'United States',CAN:'Canada',RUS:'Russia',NOR:'Norway',SWE:'Sweden',DEU:'Germany',DNK:'Denmark',SVK:'Slovakia',BLR:'Belarus',CHE:'Switzerland',AUT:'Austria',LVA:'Latvia',FRA:'France',AUS:'Australia',GBR:'United Kingdom',POL:'Poland',SVN:'Slovenia',NLD:'Netherlands',UZB:'Uzbekistan',BGR:'Bulgaria',KAZ:'Kazakhstan',EST:'Estonia',BEL:'Belgium',ITA:'Italy',UKR:'Ukraine',HRV:'Croatia',LTU:'Lithuania',BRA:'Brazil',BRN:'Brunei',NGA:'Nigeria',JPN:'Japan',BHS:'Bahamas',KOR:'South Korea',ZAF:'South Africa',IDN:'Indonesia',TZA:'Tanzania'};
const nationCodes=Object.fromEntries(Object.entries(countries).map(([id,name])=>[name,id]));
// Keep the featured order separate from the full, searchable archive.
const featuredPools=featuredNations.map(name=>nationPools.get('nation:'+name)).filter(Boolean);
const allPools=[...nationPools.values()].sort((a,b)=>a.label.localeCompare(b.label));
for(const {name,label} of featuredPools)country.add(new Option(label,nationCodes[name]));

window.sportBrowser={
 trigger:'filter',music:true,playing:()=>!pauseBtn.disabled&&!paused,
 years:quizEras,label:window.SquadBrowser.label,groups:{clubs:'NHL Teams',nations:'Popular Nations'},
 birthplaces:country.options,nationCodes,
 nations(y,all=true){
  return (all?allPools:featuredPools).filter(n=>n.periods.has(y||'all'));
 },
 available(key,period,filter){
  return nationPools.get(key)?.periods.has(period||'all')??this.clubs(period,filter).some(c=>c.team===key);
 },
 pause(){if(!pauseBtn.disabled&&!paused){pause();return true}},resume:pause,
 isPreview:()=>phase==='explore',reset,
 rows(y,g){return valid.filter(r=>(!y||matchesEra(r[1],y))&&(!g||r.slice(2).flat().some(p=>p[3]===g)))},
 nicknames:{
  sidneycrosby:['sidthekid','sid'],alexovechkin:['ovi','ovie','thegreat8','alexanderovechkin'],
  connormcdavid:['mcjesus'],evgenimalkin:['geno'],marcandrefleury:['flower'],
  henriklundqvist:['kinghenrik'],patrickkane:['kaner'],austonmatthews:['papi']
 },
 clubs(y,g){
  const clubs=new Map();
  for(const [team,year,...units] of this.rows(y,g)){
   if(!clubs.has(team))clubs.set(team,{team,label:teams[team],aliases:new Set(),eligible:g?new Set():null});
   const record=clubs.get(team);
   record.aliases.add(club(team,year));
   if(g)for(const unit of units)for(const p of unit)if(p[3]===g)record.eligible.add(p[0]);
  }
  return [...clubs.values()].sort((a,b)=>a.label.localeCompare(b.label));
 },
 people(team,period){
  return iceRanked(team,period).map(({id,player,year,ovr,team:source})=>{
   const info=iceProfile([...player.slice(0,4),year],source);
   return {id,ovr,name:info?.name||player[1],alias:player[1],number:info?.number,
    role:jerseyLabels[player[2]],season:year+'-'+String(year+1).slice(-2)};
  });
 },
 openPlayer(key,y){
  const [team,id]=key.split('|');
  const entry=iceRanked(team,y||'all').find(p=>p.id===Number(id));
  if(!entry)return;
  const info=iceProfile(icePlayer(entry),entry.team);
  PlayerCard.show(info,club(entry.team,entry.year),entry.year,entry.team);
 },
 open(t,y,g){
  if(nationPools.has(t))return openNation(t,y||'all');
  country.value=g||'';
  const r=this.rows(y,g).find(r=>r[0]===t);
  if(!r)return;
  build(r,true,y||'all');
  result.textContent=teams[t]+(y?'  '+this.label(y):'');
  if(!y)caption.textContent=g?'SINCE 2005 · '+countries[g]:'BEST SINCE 2005';
 }

};
reset();requestAnimationFrame(tick);
