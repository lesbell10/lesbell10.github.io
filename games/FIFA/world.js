'use strict';

const quizEras=['2005-2010','2010-2015','2015-2020','2020-2027','2026-27'];
function matchesEra(value,era){const y=parseInt(value,10);return era==='2020-2027'?y>=2020&&y<2027:eraOf(value)===era;}
function eraOf(value){
 const start=parseInt(value,10);if(start===2026)return '2026-27';
 return quizEras.find(range=>{const [lo,hi]=range.split('-').map(Number);return start>=lo&&start<hi})||'';
}
function createWorld({ read, write, shuffle, showPitch, leavePitch }) {
  const $ = id=>document.getElementById(id);
  const groups = new Map(WORLD.groups.map(g=>[g.slug,g]));
  const refreshed = new Set();
  const cached = new Map(), teamDirectory = new Map(), requests=new Map(), viewed=new Map();
  const byId = (g,id)=>g.teams.find(t=>t[0]===id);
  const good = s=>s && groups.has(s.league) && typeof s.id==='string' &&
    (pastTeam(s) || byId(groups.get(s.league),s.id.slice(5)) ||
      groups.get(s.league).original?.some(t=>t[0]===s.id.slice(5))) && Array.isArray(s.players) && s.players.length===11 &&
    s.players.every(p=>Array.isArray(p) && typeof p[0]==='string' && typeof p[5]==='string' &&
      Number.isFinite(p[2]) && Number.isFinite(p[3]) && /^\d+$/.test(p[4])) && s.players[0][1]==='GK';
  function indexTeams() {
    teamDirectory.clear();
    for (const g of groups.values()) for (const [id,name] of g.teams) {
      if (!teamDirectory.has(id)) teamDirectory.set(id,{id,name,groups:[]});
      teamDirectory.get(id).groups.push(g);
    }
  }
  indexTeams();
  const records=[], bySeason=new Map(), directory=new Map();
  const yearOf=s=>String(s.year || s.era).slice(0,4);
  const dates=Array.from({length:22},(_,n)=>String(2026-n));
  const seasonLabel=(slug,y)=>['eng.1','ita.1','esp.1','fra.1','ger.1','ned.1','por.1'].includes(slug)?y+'–'+String(+y+1).slice(-2):y;
  function makeXI(slug,id,year,all) {
    const list=[...all].sort((a,b)=>b[4]-a[4]);
    const match=WORLD.historicalMatches?.[slug+':'+id+':'+year];
    if(match) {
      const existing=new Set(list.map(p=>p[0]));
      for(const [name,role,,,pid,short] of match.players) {
        if(!existing.has(pid))list.push([pid,name,short,role,0]);
      }
      return {...match,league:slug,id:'espn-'+id,year,era:seasonLabel(slug,year),full:list};
    }
    const pool=list.map(([id,name,short,pos,appearances,detail])=>({id,name,short,pos,appearances,detail}));
    const result=Football.selectLineup(pool,year);
    if(!result)return null;
    return {league:slug,id:'espn-'+id,year,era:seasonLabel(slug,year),...result,selection:true,full:list};
  }
  for (const [year,leagues] of Object.entries(HISTORY.years)) for(const [slug,data] of Object.entries(leagues)) {
    if(!dates.includes(year)||!groups.has(slug)) continue;
    const teams=data.teams.map(([id,name])=>[id,Football.teamName(name)]);
    directory.set(slug+':'+year,teams);
    for(const [id,all] of Object.entries(data.entries)){
      const s=makeXI(slug,id,year,all);
      if(s && teams.some(t=>t[0]===id)){
        records.push(s);bySeason.set(slug+':'+id+':'+year,s);
      }
    }
  }
  function historicalIndex(){
    for(const [k,teams] of directory){
      const g=groups.get(k.split(':')[0]);
      for(const [id,name] of teams){
        if (!teamDirectory.has(id))teamDirectory.set(id,{id,name,groups:[]});
        const t=teamDirectory.get(id);if(!t.groups.includes(g))t.groups.push(g);
      }
    }
  }
  historicalIndex();
  function pastTeam(s){return directory.get(s.league+':'+yearOf(s))?.some(t=>'espn-'+t[0]===s.id);}
  async function seasonData(g,id,year,token,preferMatch=false){
    const saved=bySeason.get(g.slug+':'+id+':'+year) || WORLD.squads.find(s=>s.league===g.slug && s.id==='espn-'+id && yearOf(s)===year);
    if(saved && !saved.grouped)return saved;
    if(!navigator.onLine || +id>=90000000)return saved;
    const path=g.slug+'/teams/'+id+'/';
    let backup=saved;
    const data=saved?.full?null:await get(path+'roster?season='+year).catch(()=>null);
    if(data && String(data.season?.year)===year && String(data.team?.id)===id){
      const all=Football.roster(data).map(p=>[p.id,p.name,p.short,p.pos,p.appearances,p.detail]);
      const s=saved?.event && !saved.grouped ? {...saved,full:all.length?all:undefined} : makeXI(g.slug,id,year,all);
      if(s && !s.grouped){bySeason.set(g.slug+':'+id+':'+year,s);return s;}
      if(s)backup=s;
    }
    if(saved && !saved.grouped)return saved;
    if(token && !token())return null;
    const schedule=await get(path+'schedule?season='+year).catch(()=>null);
    const games=(schedule?.events||[]).filter(e=>e.competitions?.[0]?.status?.type?.completed && /^\d+$/.test(e.id) && [+year,+year+1].includes(+e.date.slice(0,4)));
    for(const match of games.slice(0,2)){
      if(token && !token())return null;
      const event=await get(g.slug+'/summary?event='+match.id).catch(()=>null);
      if(String(event?.header?.season?.year)!==year)continue;
      const s=Football.fromMatch(event,g.slug,id);
      if(!s || s.grouped)continue;
      const reported={...s,year,era:seasonLabel(g.slug,year),full:backup?.full};
      bySeason.set(g.slug+':'+id+':'+year,reported);
      return reported;
    }
    return backup;
  }
  try {
    for (const s of JSON.parse(read('world-xis','[]'))) {
      if (s?.positionVersion!==2) continue;
      if (good(s)) cached.set(s.league+s.id,s);
    }
  } catch { /* A bad storage entry cannot block a game. */ }
  const allSaved=()=>[...new Map([...WORLD.squads,...cached.values(),...records].map(s=>[s.league+s.id+yearOf(s),s])).values()];
  async function get(key) {
    if (!navigator.onLine) throw Error('Offline');
    if (requests.has(key)) return requests.get(key);
    const req=(async()=>{
      const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),8500);
      try {
        const r=await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/'+key,{signal:ctrl.signal,credentials:'omit'});
        if (!r.ok) throw Error('No football data');
        const data=await r.json();
        online=true;
        return data;
      } finally {clearTimeout(timer);}
    })();
    requests.set(key,req);
    try {return await req;} finally {requests.delete(key);}
  }
  function node(tag,text,cls) {
    const el=document.createElement(tag);
    if (cls) el.className=cls;
    el.textContent=text; return el;
  }
  function row(label,sub,action,chosen=false) {
    const b=node('button','','listing'); b.type='button';
    const text=node('span','');
    text.append(node('strong',label),node('small',sub));
    b.append(text,node('span',chosen?'✓':'›','chevron'));
    if (chosen) b.setAttribute('aria-current','true');
    b.onclick=action;
    return b;
  }

  let online=false,level=2,visit=0,selectedTeam,selectedSquad,previous='';
  function validXI(s){
    const a=s?.players;
    if(a?.length!==11 || new Set(a.map(p=>p[4]||p[0])).size!==11 || a[0][1]!=='GK')return false;
    if(new Set(a.map(p=>p[2]+','+p[3])).size!==11)return false;
    const field=a.slice(1);
    return field.every(([,r,x,y])=> /^(LB|CB|RB|DM|CM|AM|LW|RW|FW|ST|DEF|MID|FWD)$/.test(r)
      && x>0 && x<1080 && y>0 && y<a[0][3] && (!['LB','LW'].includes(r)||x<540) && (!['RB','RW'].includes(r)||x>540))
      && field.filter(p=>['LB','RB','CB','DEF'].includes(p[1])).length>=3;
  }
  const clubIds='382 86 160 83 132 363 110 359 111 364 103 360 104'.split(' ');
  const countryIds='478 164 205 448 202 481 162 482 449 459'.split(' ');
  const featured=[...clubIds,...countryIds];
  // Qualifiers and international tournaments also list teams missing from the friendlies.
  // Classify all of them before limiting the selection, so none appear as clubs.
  const womensInternationals=new Set(['fifa.wwc','fifa.friendly.w','uefa.weuro','uefa.w.nations',
    'afc.w.asian.cup','caf.w.nations','conmebol.america.femenina','concacaf.womens.championship']);
  const nationalIds=new Set([...teamDirectory.values()]
    .filter(t=>t.groups.some(g=>g.group==='International'||womensInternationals.has(g.slug)))
    .map(t=>t.id));
  const playableTeam=id=>!nationalIds.has(id)||countryIds.includes(id);
  const saved=[...positionArchive,...allSaved().filter(s=>!positionArchive.some(a=>a.id===s.id&&yearOf(a)===yearOf(s)))].filter(s=>validXI(s)&&dates.includes(yearOf(s)));
  const byTeam=new Map();
  for(const s of saved){
    const id=s.id.slice(5);
    if(!teamDirectory.has(id))continue;
    if(!byTeam.has(id))byTeam.set(id,[]);
    byTeam.get(id).push(s);
  }
  const levels=[['Debutant',0],['Beginner',25],['Average',50],['Advanced',100],['Expert',0]];
  function pick(list){return list[Math.floor(Math.random()*list.length)]}
  const leagues=['eng.1','esp.1','ita.1','ger.1','fra.1','por.1','ned.1','bra.1','arg.1','usa.1'];
  const clubCounts=[0,3,5,10];
  let lastKind=null;
  const preferred=rows=>{
    const indexed=rows.filter(s=>s.source==='FIFAIndex');
    return indexed.length?indexed:rows;
  };
  function seasonMask(period){
    if(period==='all'||!period)return (1<<22)-1;
    const [start,end]=period==='2026-27'?[2026,2027]:period.split('-').map(Number);
    return ((1<<(end-start))-1)<<(start-2005);
  }
  // Only reconsider complete CM trios in a flexible midfield row. The
  // positions of actual match sheets and existing DMs stay as recorded.
  function checkMidfield(team,period,shape,roster,slots,order,roles){
    const middle=Football.formations[shape].slots.findIndex(s=>s==='HOLD'||s==='CENTRE');
    if(middle<0)return shape;
    const trio=[middle-1,middle,middle+1];
    if(!trio.every(i=>roles[i]==='CM'))return shape;
    const candidates=trio.map(i=>({
      i,fit:window.footballMidfieldFit(team.id,period,roster[slots[i][0]]?.[0])
    }));
    function use(role,destination){
      const best=candidates.filter(p=>p.fit[role]>0).sort((a,b)=>
        b.fit[role]-a.fit[role]||Math.abs(a.i-destination)-Math.abs(b.i-destination))[0];
      if(!best)return false;
      // Retain the left-to-right order of the two remaining CMs.
      const indices=trio.filter(i=>i!==best.i);
      indices.splice(destination-trio[0],0,best.i);
      order.splice(trio[0],3,...indices);
      roles[destination]=role;
      return true;
    }
    if(use('DM',middle)||shape!=='4-3-3')return shape;
    return use('AM',middle+1)?'4-2-1-3':'4-3-3 Flat';
  }
  // One fixed XI per team and period for both the browser and the quiz.
  // Player IDs are unique within a lineup. Each peak belongs to its own role.
  // Keep the unmodified source role separate from the shorter display label.
  function ratedXI(team,period){
    const data=window.RATED_TEAMS?.[team.id],entry=data?.[1][period];
    if(!entry)return null;
    const [shape,sourceSlots]=entry,roster=data[0],mask=seasonMask(period);
    const original=Football.formations[shape]?.slots;
    if(original?.length!==11||sourceSlots.length!==11)return null;
    // Move the full player record with its rating, role and season. Keep the
    // source index stable for existing saves and deterministic Cup questions.
    const order=Football.centreBackOrder(shape,i=>{
      const cell=sourceSlots[i],p=cell&&roster[cell[0]];
      return p&&cell[1]==='CB'&&window.footballPreferredFoot({id:team.id,league:'ratings'},p[0],p[1])==='left';
    });
    const roles=order.map(i=>sourceSlots[i]?.[1]||'-');
    const formation=checkMidfield(team,period,shape,roster,sourceSlots,order,roles);
    const layout=Football.formations[formation].slots;
    const slots=order.map(i=>sourceSlots[i]);
    const used=new Set(),proof=[];
    const ordered=slots.map((cell,j)=>{
      if(!cell)return {id:'vacant-'+j,name:''};
      const [ix,listed,ovr,year,raw,source,level]=cell,p=roster[ix],role=roles[j];
      const bit=1<<(year-2005);
      if(!p||used.has(p[0])||!Number.isInteger(year)||year<2005||year>2026||
          !(mask&bit)||!(p[2]&bit)||!Football.acceptsRole(shape,original[order[j]],raw)||
          Football.displayRole(raw)!==listed||!Football.acceptsRole(formation,layout[j],role===listed?raw:role)||
          !['EA','FI','FM','XI','match','season'].includes(source)||
          (source==='FM'&&(year!==2026||!Number.isInteger(level)||level<15||level>20)))return null;
      used.add(p[0]);
      proof.push({pid:p[0],slot:layout[j],sourceIndex:order[j],role,year,raw,source,level,ovr});
      return {id:p[0],name:p[1],short:p[1]};
    });
    const placed=Football.place(formation,ordered,roles);
    if(!placed)return null;
    const players=placed.filter((p,i)=>!!slots[i]);
    const peaks=proof.map(p=>p.ovr?{year:p.year,ovr:p.ovr}:null);
    const full=roster.filter(p=>period==='all'||(p[2]&mask)).map(([id,name])=>[id,name,name]);
    const era=period==='all'?'Since 2005':period;
    return {id:'espn-'+team.id,team:team.name,formation,players,full,peaks,period,era,roleProof:proof,
      year:period,league:'ratings',competition:players.length===11?(peaks.every(Boolean)?'Best rated XI':'Best available XI'):
      players.length?players.length+'/11 verified':'Roster only',badge:''};
  }
  // Undated lists and generic position groups stay searchable without invented assignments.
  function rosterOnly(s){
    return {...s,full:s.full||s.players.map(p=>[p[4],p[0],p[5]]),players:[],competition:'Roster only'};
  }
  function recordedMatch(s){
    const spec=Football.formations[s.formation];
    if(!s.event||s.grouped||s.uncertain||s.inferred||!spec||!s.players.every((p,i)=>
      Football.acceptsRole(s.formation,spec.slots[i],p[1])))return rosterOnly(s);
    return Football.arrange(s);
  }

  // Only archive and cached ESPN rosters need a name check. The rated pool
  // already uses team/season player IDs and the Editor uses registrations.
  const summerDepartures={"5":["mauriciobenitez","mauricioleonelbenitez","mbenitez","gonzalogelini","juanbarinaga","juanignaciobarinaga","jbarinaga","kevinzenon","kevinandreszenon","kzenon","exequielzeballos","oscarexequielzeballos","ezeballos"],"10":["alejandromartinez","amartinez"],"11":["maximilianogutierrez","facundovaldez","gabrielavalos","gabrielavalosstumpfs","gavalos","kevinlomonaco","kevinjoellomonaco","klomonaco"],"12":["nicolasclaa","nclaa","marianogerez","marianorubengerez","mgerez","dylanaquino","dylanfabricioaquino","daquino"],"15":["gastonmartirena","gastonnicolasmartirenatorres","gmartirena","santiagosolari","santiagogermansolariferreyra","ssolari","tobiasrubio","tobiasjavierrubio","trubio"],"16":["joaquinfreitas","germanalejopezzella","germanpezzella","germanalejandropezzella","gpezzella","fabriciotomasbustossein","fabriciobustos","fabriciobustossein","fbustos","giulianogaloppo","ggaloppo","matiasgalarza","matiasgalarzafonda","mgalarza","mgalarzafonda"],"17":["fabriciooviedo","foviedo"],"18":["matiasreali","mreali","orlandogill","orlandodanielgillnoldin","ogill","lautaromontenegro"],"83":["guillefernandez","guillermofernandezcasino","tonifernandez","antoniofernandezcasino","alvarocortes","alvarocortesmoyano","marccasado","marccasadotorras","hectorfort","hectorfortgarcia"],"84":["mateumorey","mateujaumemoreybauza"],"86":["manuelangel","manuelangelmoranibanez"],"88":["rubensanchez","rubensanchezsaez"],"89":["mikelgoti","mikelgotilopez","karrikaburu","jonkarrikaburu","jonkarrikaburujaimerena"],"90":["teungijselhart","joseangel","joseangeljuradodelatorre","charliepatino","charliemichaelpatino","cpatino","ericpuerto","ericpuertohuerta"],"94":["andrealmeida","domingosandreribeiroalmeida","rubeniranzo","rubeniranzolendinez","albertomari","albertomarisanchez"],"98":["dinkohorkas","dhorkas"],"99":["danisanchez","danielrodriguezsanchez","juancruz","juancruzdiazesposito"],"101":["etienneetoo","etienneetoopineda","diegomendez","diegomendezmolero"],"102":["willykambwala","willykambwalandengushi","wkambwala"],"103":["christophernkunku","christopheralannkunku","cnkunku","rafaelleao","rafaeldaconceicaoleao","rafaelalexandreconceicaoleao","rafaelalexandredaconceicaoleao","santiagogimenez","santiagotomasgimenez","sgimenez","youssouffofana","yfofana","samuelericci","sricci","kevinzeroli","kzeroli"],"104":["robiniovaz","rvaz","mattiamannini","mmannini","neilelaynaoui","nelaynaoui","anasssalaheddine","asalaheddine","janziolkowski","jziolkowski"],"107":["jesperkarlsson","karljesperkarlsson","jkarlsson","jonathanrowe","jonathandavidhenryrowe","jrowe"],"109":["emankospo","ekospo","rolandomandragora","rmandragora","moisekean","moisebiotykean","mkean","antoninbarak","abarak","albertgumundsson","agumundsson","mbalanzola","mnzola","giovannifabbian","gfabbian"],"110":["lukatopalovic","kristjanasllani","kasllani","yanismassolin","ymassolin"],"111":["mattiaperin","mperin","micheledigregorio","mdigregorio","jonathandavid","jonathanchristiandavid","jdavid","fabiomiretti","fmiretti"],"112":["gabrieleartistico","gartistico","patric","patriciogabarrongil","alessioromagnoli","aromagnoli","samuelgigot","samuelflorentthomasgigot","sgigot","boulayedia","bdia","petarratkov","pratkov"],"113":["owenkouassi","christowenkouassibathele","okouassi","lameckbanda","lbanda"],"114":["nosaedwardobaretin","nobaretin","nosaobaretin","lorenzosgarbi","lsgarbi","pasqualemazzocchi","pmazzocchi","jenslyscajuste","jenscajuste","jenslysmichelcajuste","jcajuste","jesperlindstrom","jespergraengelindstrom","jlindstrom","cyrilngonge","cngonge","walidcheddira","wcheddira","michaelfolorunsho","michaelijemuanfolorunsho","mfolorunsho"],"115":["oliversorensen","oliversorensenjensen","osorensen","botondbalogh","bbalogh","rachidkouda","rkouda","peteramoran","pamoran"],"118":["sabagoglichidze","sgoglichidze","branimirmlacic","bmlacic","ruimodesto","ruimanuelmuatimodesto"],"119":["christiancorradi","isaac","isaacaguiartomich","ioanvermesan","juanmanuelcruz","jcruz","danieloyegoke","danieloladeleakinbiyioyegoke","doyegoke","rafikbelghali","rbelghali","charlys","charlysmatheuslimapontes"],"123":["yusufwardak","tedtattermusch","tedjonathantattermusch","ttattermusch"],"126":["karlsteinmann","noahatubolu","natubolu"],"128":["dariondubuisigebuhr","dgebuhr","dariogebuhr"],"130":["erikwekesser","ewekesser"],"132":["felipechavez","palhinha","joaopalhinha","joaomariapalhinhagoncalves","joaomarialoboalvespalhinhagoncalves","arijonibrahimovic","aibrahimovic","bryanzaragoza","bryan","bryanzaragozamartinez"],"133":["dylanleonard","christiangomis","christianpierrelouisgomis","cgomis","martinwasinski","mwasinski"],"134":["chema","chemaandres","josemariaandresbaixauli","mirzacatovic","mcatovic","lazarjovanovic","ljovanovic","badredinebouanani","bbouanani","jeremyarevalomera","jeremy","jeremyalbertoarevalomera","jeremyarevalo"],"137":["samuelmbangula","samuelgermainkinduelumbangulatshifunda","smbangula","patricecovic","pcovic","dawidkownacki","dawidigorkownacki","dkownacki","julianmalatini","jmalatini"],"138":["erykgrzywacz","erykarturgrzywacz","egrzywacz","christianeriksen","christiandannemanneriksen","ceriksen","kamilgrabara","kamilmieczyslawgrabara","kgrabara","denisvavro","dvavro","moritzjenz","mjenz","mohamedamoura","mohamedelamineamoura","mamoura"],"139":["paulreverson","paulpetersreverson","preverson","youriregeer","youripieterregeer","yregeer","tristangooijer","tgooijer","mahercarrizo","mahermauriciocarrizo","mcarrizo"],"145":["noamemeran","noamfritzemeran","nemeran"],"146":["luukbrouwers","lbrouwers","nikolaihopland","nikolaisoysethopland","nhopland"],"147":["samiouaissa","souaissa","yousrisbai","ysbai","vitovancrooij","vvancrooij","brayannpereira","brayannleanceleychristvapereira","bpereira"],"151":["ayonisantos","asantos","younesjaberelmeftahi","youneselmeftahi","nokkvithorisson","nokkvithorissonnokkvitheyrthorisson","nthorisson","nokkvitheyrthorisson"],"152":["guilhermepeixoto","guilhermemartinhopeixoto","arnoverschueren","averschueren","samadrianusmartinuslammers","samlammers","slammers","issamelmaach","ielmaach","taylorbooth","tayloranthonybooth","tbooth","meesvictorjosephhilgers","meeshilgers","mhilgers","mathiaskjolo","mathiasullerengkjolo","mkjolo"],"153":["michaelbrouwer","mbrouwer","davidmin","dmin","zidaneiqbal","ziqbal"],"156":["lasseabildgaard"],"160":["yoramzague","yzague","ibrahimmbaye","imbaye","renatojuniorluzsanches","renatosanches","bradleybarcola","bbarcola"],"165":["baherebaguirassy","bguirassy","herbaguirassy","bahmeddeuff","bdeuff","sachaziani","hugolamy","mostafamohamed","mostafamohamedahmedabdalla","mostafamohamedahmedabdallah","mmohamed","yassinebenhattab","ybenhattab"],"169":["sekomohamedfofana","sekofofana","sfofana","lilianbrassier","lbrassier","aliduseidu","aseidu"],"172":["franciscosierralta","franciscoandressierraltacarvallo","fsierralta","theloniusalstonbradleybair","theobair","theloniusbair","tbair","erosmaddy","eroshoratioemmanuelmaddy","emaddy","josuecasimir","jcasimir","lassocoulibaly","lcoulibaly"],"174":["thilokehrer","janthilokehrer","tkehrer","yannlienard","yannfrancoislienard","ylienard"],"175":["rayanfofana","rfofana"],"177":["edouardsoumahabbad","habibdiallo","habiboumouhamadoudiallo","hdiallo"],"178":["djyliannguessan","dnguessan","ebenezerannan","eannan","strahinjastojkovic","sstojkovic","mickaelnade","mnade","pierreekwah","pierreekwahelimby","pierreemmanuelekwahelimby","pekwah","aimenmoueffek","amoueffek","lucasstassin","lucasfredericstassin","lstassin"],"179":["mathissaka","msaka","mariosauer","msauer","enzofaty","efaty","yanngboho","gnantinyanngboho","yannalexandregbohognantin","ygboho","yliesaradj","yaradj"],"180":["miloslukovic","mlukovic","mathisamougou","mamougou","papediong","papedaoudadiong","pdiong","idrissasabaly","benchilwell","benjaminjameschilwell","bchilwell","soumailacoulibaly","scoulibaly","andrewomobamidele","andrewabiolaomobamidele","aomobamidele","abakarsylla","abakarloubadhesylla","loubadheabakarsylla","asylla","gueladoue","gdoue"],"182":["christophercupps","ccupps","viktorradojevic","vradojevic","joelwaterman","joelrobertwaterman","jwaterman"],"183":["owenpresthus","danielgazdag","dgazdag"],"184":["brycejamison","sydneywathuta","dantesealy","danteisiahsealy","dsealy","rafaelnavarro","rafaelnavarroleal"],"185":["danielbaran","dbaran","enzonewman","enewman","jaidyncontreras","kakascabin","dondeedsonlouicius","louiciusdondeedson","dlouicius","louiciusdeedson","geovanejesus","geovanedejesusrocha"],"187":["gabrielpec","rubenramosjr","rramosjr","rubenramos","edwincerrillo"],"193":["cadenclark","cadenchristopherclark","cclark","garrisontubbs","garrisonisaiahtubbs","gtubbs"],"226":["axlpadilla"],"227":["patriciosalas","sebastiancaceres","sebastianenzocaceresramos","scaceres","santiagonaveda","santiagonavedalara","snaveda","estebanlozano"],"229":["ricardomonreal"],"231":["emilianogomez"],"234":["eliasmontiel","alanmozo","alanmozorodriguez","amozo"],"235":["brunosepulveda","brunochristiansepulveda","bsepulveda"],"239":["comebianaybalcot","comebianay","alieunjie","alieueybinjie","anjie","aaronciammaglichella","aciammaglichella","marcodallavecchia","mdallavecchia","albertopaleari","albertoandreapaleari","apaleari","marcuspedersen","marcusholmgrenpedersen","mpedersen","tinoanjorin","faustinoadebolarasheedanjorin","tanjorin","faustinoanjorin","ivanilic","iilic","alibinadembele","adembele","alidembele"],"243":["joaquinmartinezgauna","adriapedrosa","adriaginerpedrosa"],"244":["gonzalopetit","gonzaloezequielpetitabad","gpetit","pablogarcia","pablogarciafernandez"],"250":["peterurminsky","purminsky"],"254":["alfredoagyeman","aagyeman","tomlang","tlang"],"256":["reohatate","rhatate","michelangebalikwisha","mbalikwisha","johnnykenny","jkenny"],"257":["connorbarron","cbarron","theloaasgaard","thelogerardaasgaard","theloniousgerardaasgaard","taasgaard","lyallcameron","lcameron","clintonnsiala","clintonnsialamakengo","cnsiala"],"258":["jacobmacintyre","jmacintyre","warrenohora","warrenpatrickohora","wohora","alasanamanneh","amanneh","joshcampbell","jcampbell","rudimolotnikov","rudiallanmolotnikov","rmolotnikov"],"260":["ethanschiltebrown","eschiltebrown","jackthomson","jthomson"],"261":["ethancrombie","charleyoosenbrugh"],"263":["nicksuman","nicholassuman","nsuman","kusiniyengi","kusinibojayengi","kyengi","kenanbilalovic","kbilalovic"],"264":["vickosevelj","vsevelj","juliuseskesen","jeskesen","millerthomson","mthomson"],"266":["zandermcallister","apostolosstamatelopoulos","apostolosvasiliosstamatelopoulos","astamatelopoulos","lucaross","lross","ollywhyte"],"267":["craighepburn","jackbaird","jbaird","louislloyd"],"269":["justinvonderhitz","justinkaivonderhitz","jvonderhitz"],"273":["enzogenton","jeremyhatchi","jhatchi"],"274":["juniorndiaye","jndiaye","enzotchato","enzotchatombiayi","enzogiannitchatombiayi","etchato","khalilfayad","kfayad","yanisissoufou","yanisaliissoufou","yissoufou"],"280":["willwright","williamwright","wwright"],"285":["jacktaylor","jamiereid","jamestyrrellreid","jamietyrrellreid","jreid","danbutler","danielbutler","dbutler","jovanmalcolm","jovananthonymalcolm","jmalcolm","filipmarschall","fmarschall"],"301":["georgesaville","georgealansaville","gsaville","jerryyates","jerryarronyates","jyates","tomholmes","thomasholmes","thomasrichardholmes","tholmes","lassenordas","lasseselvagnordas","lnordas"],"306":["babajidedavidakintola","davidakintola","bakintola","liammillar","liamalanmillar","lmillar","mattyjacob","matthewjamesjacob","mjacob","codydrameh","codycallumpierredrameh","cdrameh","tyrellsellarsfleming"],"308":["promiseomochere","promiseosazeeomochere","pomochere"],"309":["tyreeqbakinson","tbakinson","dylanlevitt","dylanjameschristopherlevitt","dlevitt","zechobiero","zechariahnahumobiero","zobiero"],"311":["marselinoferdinan","briandekeersmaecker","bdekeersmaecker","stanleymills","smills"],"314":["jamescollins","jamesstevencollins","jcollins","adamjackson","adamlewisjackson","ajackson"],"315":["markshelton","markjohnshelton","mshelton"],"318":["florianbianchini","fbianchini","zeidaneinoussa","zinoussa","leowalta","lwalta"],"324":["kieranwilson","kwilson","jaydenwareham","jaydendarrengeorgewareham","jwareham"],"331":["igor","igorjulio","igorjuliodossantosdepaulo","eiranjoecashin","eirancashin","ecashin","amariocozierduberry","acozierduberry","carlosbaleba","carlosnoomquomahbaleba","cbaleba","markomahony","momahony","caylanvickers","caylandavidvickers","cvickers","kamaridoyle","kamariolivierdoyle","kdoyle"],"332":["jackstevens","jstevens"],"333":["emilriis"],"334":["kieranmorgan","kmorgan","ziyadlarkeche","zlarkeche"],"336":["sorbathomas","benjaminsorbawilliamthomas","sthomas"],"337":["ethanpinnock","ethanrupertpinnock","epinnock","jaydenmeghoma","jaydenadetrindademeghoma","jmeghoma"],"340":["jodijones","jodijayfelicejones","jjones"],"343":["lukebutterfield","lbutterfield"],"346":["kyliankouassi","kylianprinceemmanueltresorkouassi","kkouassi"],"347":["kionetete","kionreeceetete","ketete","eliking","elijosefking","eking"],"349":["remyreesdottin","willdennis","williamjonathandennis","wdennis","mataiakinmboni","makinmboni"],"350":["ronandarcy","ronanthomasdarcy","rdarcy"],"357":["samchambers","samuelnicholaschambers","schambers","lucasperri","lucasestellaperri","largieramazani","lramazani","wilfriedgnonto","degnandwilfriedgnonto","wgnonto"],"358":["charliewarren","cwarren","cyruschristie","cyrussylvesterfrederickchristie","cchristie","joelrandall","joeljohnrandall","jrandall"],"359":["tommysetford","gabrielfernandodejesus","gabrieljesus","reissnelson","reisslukenelson","rnelson","gabrielmartinelli","gabrielteodoromartinellisilva","fabiovieira","fabiodanielferreiravieira","ethannwaneri","ethanchidieberenwaneri","enwaneri"],"360":["ethanwheatley","ethanjosephwheatley","ewheatley","chidoobi","chidozieobimartin","cobi","tobycollyer","tobiaschristophercollyer","tcollyer","danielgore","dgore"],"361":["leoshahar","seanneave","nickwoltemade","nwoltemade"],"362":["benbroggio","tristonrowe","trowe","bradleyburrowes","bburrowes","aidanborland","damianemilianomartinezromero","emilianomartinez","damianmartinez","damianemilianomartinez","emartinez","olliewatkins","olivergeorgearthurwatkins","owatkins","leonbailey","leonbaileybutler","leonpatrickbaileybutler","lbailey","tommioreilly","tommidylanbrooklynoreilly","toreilly","joshuafeeney","joshfeeney","jfeeney"],"363":["shumairamheuka","tosinadarabioyo","oluwatosinadarabioyo","abdulnasiroluwatosinoluwadoyinsolamiadarabioyo","tadarabioyo","robertsanchez","robertlynchsanchez","axeldisasi","axelarthurdisasi","adisasi","mykhailomudryk","mmudryk","mykhaylomudryk","enzofernandez","enzojeremiasfernandez","efernandez","liamdelap","liamrorydelap","ldelap","nicolasjackson","njackson","daviddatrofofana","dfofana","datrofofana","darioessugo","dariocassialuisessugo","mamadousarr","msarr","marcguiu","marcguiupaz"],"364":["harveyelliott","harveyscottelliott","helliott","calvinramsay","calvinwilliamramsay","cramsay","stefanbajcetic","stefanbajceticmaquieira"],"365":["axelhenriksson","ahenriksson","igortyjon","ityjon","sidneitavares","sidneiwilsonvdtavare","georgepratt","connororiordan","connorpatrickoriordan","coriordan"],"366":["simonadingra","sadingra","jensonseelt","jseelt"],"367":["mikeymoore","mikeystevendannymoore","mmoore","georgeabbott","georgebenedictabbott","gabbott","oliverirow","souza","joaovictordesouzamenezes","kevindanso","kdanso","papematarsarr","psarr","danescarlett","danepharrellscarlett","dscarlett","kotatakai","ktakai","jamiedonley","jamiepauldonley","jdonley"],"369":["morganwhittaker","morganreecewhittaker","mwhittaker","abdoulayekante","abdoulayeraslankante","akante"],"370":["lucdefougerolles","lucrolletdefougerolles","ldefougerolles"],"371":["jamesmichaeledwardwardprowse","jameswardprowse","jwardprowse","jeanclairdimitrirogertodibo","jeanclairtodibo","jtodibo","elhadjimalickdiouf","ediouf","kaelancasey","kaelencasey","kcasey"],"374":["oweneames","kenzogoudmijn","kgoudmijn"],"375":["michaelgolding","michaelheinzgolding","mgolding","stephyalvaromavididi","stephymavididi","smavididi","hamzachoudhury","hamzadewanchoudhury","hchoudhury","woutfaes","woutfelixlinafaes","wfaes","oliverskipp","oliverwilliamskipp","oskipp"],"376":["benbreretondiaz","benbrereton","benjaminanthonybreretondiaz","bbreretondiaz","yukinarisugawara","ysugawara","gavinbazunu","gavinokeroghenebazunu","gbazunu","taylorharwoodbellis","taylorjayharwoodbellis","tharwoodbellis","camerondesmondarcher","cameronarcher","carcher","juanlarios","juanlarioslopez","joshuaquarshie","jquarshie","damiondowns","damionlamardowns","ddowns"],"379":["joeworrall","josephadrianworrall","jworrall","zianflemming","zflemming","lylefoster","lylebrentfoster","lfoster"],"380":["pedrolima","pedrohenriquecardosodelima","samjohnstone","samuellukejohnstone","sjohnstone","hwangheechan","heechanhwang","santiagobueno","santiagoignaciobuenosciutto","sbueno","sasakalajdzic","skalajdzic","kijanahoever","kijanadelanohoever","khoever","davidmollerwolfe","dwolfe"],"382":["jumabah","abdulaijumabah","abah","jeremymonga","stephenmfuni","jadenheskey","jackgrealish","jackpetergrealish","jgrealish","issakabore","ikabore","nicogonzalez","nicolasgonzaleziglesias","omarmarmoush","omarkhaledmohamedmarmoush","omarmoush","savinho","savio","saviomoreiradeoliveira","claudioecheverri","claudiojeremiasecheverri","cecheverri"],"383":["alexwilliams","awilliams","krystianbielik","kbielik"],"384":["justindevenny","jdevenny","danielmunoz","danielmunozmejia","dmunoz","bornasosa","bsosa","jesurunraksakyi","jraksakyi","matheusfranca","matheusfrancadeoliveira","joewhitworth","josephwhitworth","josephcharleswhitworth","jwhitworth","romainesse","romainjoykouakouesse","resse","davidozoh","davidikechukwuozoh","dozoh"],"385":["haydenmatthews","haydenjohnmatthews","hmatthews","tayosingerr","joshknight","joshuamichaelknight","jknight","josefbursik","josefjohnbursik","jbursik","joebursik","lukeleroux","lukegarethleroux","lleroux","jacobfarrell","jacobbrettfarrell","jfarrell"],"387":["joewright","josephharriswright","jwright"],"388":["brau","miguelangelbraublanquez","miguelangelbrau","liamkitching","liamjameskitching","lkitching","raphael","raphaelborgesrodrigues","rborgesrodrigues","oliverdovin","oliverlukasdozaennonyeludovin","odovin","kaiandrews","kandrews"],"389":["ashleymaynardbrewer","amaynardbrewer"],"391":["ajaymatthews","amatthews","raeesbangurawilliams","rbangurawilliams","femiazeez","oluwafemijavierazeez","fazeez"],"392":["jackrobinson","jrobinson","kanyafujimoto","kfujimoto"],"393":["ericdasilvamoreira","ericemanueldasilvamoreira","edasilvamoreira","zachabbott","zachmacfarlaneabbott","zabbott","dilanebakwa","dbakwa","morato","feliperodriguesdasilva","omarihutchinson","omarigiraudhutchinson","omarielijahgiraudhutchinson","ohutchinson","tylerbindon","tylergrantbindon","tbindon"],"395":["imranlouza","ilouza","michaeladupoku","madupoku"],"396":["philcroker","pcroker"],"397":["coreyokeeffe","coreyjamesjohnokeeffe","cokeeffe","kelechinwakali","knwakali","joshearl","joshuajohnfrancisearl","jearl","kacperlopata","kacpermieczyslawlopata","klopata"],"398":["nilszatterstrom","nzatterstrom","callumlukeohare","callumohare","cohare","ivogrbic","igrbic"],"432":["victornelsson","victorenoknelsson","vnelsson"],"435":["christosmouzakitis","cmouzakitis","isidoroskoutsidis","rodinei","rodineimarcelodealmeida","danigarcia","danielgarciacarrillo","mehditaremi","mtaremi"],"436":["andersontalisca","andersonsouzaconceicao","talisca","diegocarlos","diegocarlossantossilva","sofyanamrabat","samrabat","caglarsoyuncu","csoyuncu","cengizunder","cunder","rodrigobecao","rodrigonascimentofranca","dominiklivakovic","dlivakovic","emredemir","edemir"],"437":["stepheneustaquio","stephenantuneseustaquio","denizgul","dgul"],"440":["oleksiygusev","oleksiyhusiev","maksymbragaru","mbragaru","maksymbraharu","vladislavblanuta","vblanuta","maksymdiachuk","maksymdyachuk","mdyachuk","angeltorres","angelyesidtorresquinones","atorres"],"443":["georgioskyriopoulos","gkyriopoulos","giorgoskyriopoulos","milospantovic","mpantovic","tonnyvilhena","tonnytrindadedevilhena","tonnyemiliotrindadedevilhena","tvilhena","anastasiosbakasetas","abakasetas","tasosbakasetas","ahmedtouba","atouba","adamgnezdacerin","acerin","anasszaroury","azaroury"],"484":["florintanase","florinluciantanase","ftanase","octavianpopescu","octaviangeorgepopescu","opopescu","danielbirligea","georgedanielbirligea","dbirligea"],"489":["noaskoko","frankaracic","fkaracic","rokaspukstas","rpukstas","nikosigur","nikokristiansigur","nsigur","mihaelzaper","mzaper"],"493":["antonhluschenko","antonglushchenko","ahluschenko","antonhlushchenko","diegoarroyo","diegojuniorarroyomaldonado","darroyo"],"502":["miskaylitolva","mylitolva"],"510":["rubenalte","rubenkristensenalte","ralte","olavisted","edvinaustbo","eaustbo"],"529":["frodearonsson","faronsson","rufaimohammed","rmohammed","timerlandsson","timandersjuniorerlandsson","terlandsson","frederikihler","frederikdahlihler","fihler"],"559":["thomashenry","thenry","timothenkada","timotheralpholivierzogonkada","tnkada","boskosutalo","bsutalo"],"570":["gustafnilsson","hakangustafnilsson","gnilsson"],"572":["liamselin","edwardchilufya","echilufya","adamgabriel","agabriel","valdemarbyskov","valdemarbyskovandreasen","vbyskov","danisilva","danielsilva","danielfilipebandeiraesilva","franculino","franculinodju","franculinogludadju","darioosorio","darioestebanosorioosorio","dosorio"],"575":["mathiasjensen","mjensen","philipsondergaard","seanklaiber","seandesmondklaiber","sklaiber","rasmuslauritsen","rasmussteensbaeklauritsen","rlauritsen","benjamintahirovic","btahirovic"],"597":["markozebic"],"605":["konstantinosthymianis","kthymianis","kostasthymianis","alexanderjeremejeff","alexanderthomasjeremejeff","ajeremejeff","jonathangermangomez","jonathangermangomezmendoza","jgomez","jonathangomez"],"606":["afonsopatrao","afonsodacruzpatrao","karolborys"],"607":["simonstuker","sstuker","callummccowatt","callumwilliammccowatt","cmccowatt","younesbakiz","ybakiz","alexandersimmelhack","alexanderillumsimmelhack","asimmelhack"],"615":["rhysbrennan","rbrennan"],"620":["larsremmem","larsbjornerudremmem","lremmem","denzelderoeve","dderoeve","cheikhmbackediop"],"789":["amincherni","mohammedamincherni","acherni"],"793":["majedabdullah","mabdullah","hishamaldubais","haldubais","hussainalsibyani","hussainalsebyani","hussainkhaledalialsabiyani","hsibyani","halsibyani","mubarakalrajih","mubarakabdulrahmanalrajeh","mubarakabdulrahmanmubarakalrajeh","malrajih","mubarakalrajeh"],"817":["abdulmalikaljaber","aaljaber","abdullahalhamdan","abdullahabdulrahmanalhamdan","aalhamdan","alialhassan","alisadiqnasseralhassan","aalhassan"],"887":["niclaseliassonsantana","niclaseliasson","neliasson"],"909":["dominiksarapata","dsarapata","liamwest","liamchristopherwest","lwest","jordanlarsson","carlhenrikjordanlarsson","jlarsson","youssoufamoukoko","ymoukoko","dominikkotarski","dkotarski","gabrielpereira","gabrielpereiramagalhaes","gabrielpereiramagalhaesdossantos"],"929":["karimbenzema","kbenzema","alihadimohammedalbulaihi","alialbulayhi","alihadialbulaihi","aalbulayhi"],"977":["saulomineiro","saulorodriguesdasilva"],"987":["haraldwoxen"],"995":["sametyalcin","syalcin","mikdatcil","habibkeita","habibalikeita","hkeita"],"996":["moussakyabou","mkyabou","ensarkemaloglu","ekemaloglu","dilhandemir","ddemir","beratcansebat","emirhanunal","zanzuzek","zzuzek"],"997":["renemitongo","renemitongomuteba","rmitongomuteba","johndavidlundstram","johnlundstram","jlundstram","denismihaidragus","denisdragus","ddragus","goktangurpuz","ggurpuz"],"1068":["aleksapuric","javibonar","javierbonarfranco","javierbonar","ikerluque","ikerluquesierra","thomaslemar","tlemar","josegimenez","josemariagimenez","josemariagimenezdevargas","jgimenez","carlosmartin","carlosmartindominguez","rayanebelaid","rayanebelaidkhelil"],"1538":["tayabed","danimartin","danielmartinrodriguez","martinwilhelmkrug","mkrug","martinkrug","kareemtunde","kareemtunderuiz","carlosalvarez","carlosalvarezrivera","xavigrande","xaviergrandesanchez"],"1895":["fahrikeremay","fahriay","elanricardo","joaomario","costaeduardo","joaomarionavalcostaeduardo","joaomarionavaldacostaeduardo","joaomarioncostaeduardo","felixuduokhai","ohisfelixuduokhai","fuduokhai","amirhadziahmetovic","ahadziahmetovic","alialmusrati","alimusrati","almoatasembellahalimohamedalmusrati","aalmusrati","emrecanuzunhan","euzunhan","yakupardakilic"],"1929":["bruma","armindotuenabangna","richardrios","richardriosmontoya","rrios"],"2250":["joaovirginia","joaomanuelnevesvirginia","pedrogoncalves","pedroantoniopereiragoncalves","pote","danielbraganca","danielsantosbraganca"],"2276":["mateoborrell","mborrell","stephanekeller","fawazalsagour","fawazalsagourq","fawazkhreesalsqoor","falsagour","fawazalsoqoor","abdulrahmanalobud","abdulrahmanalihassanalaboud","aalobud","moussadiaby","mdiaby","bryantortega","bryantjesusortegacarmona","bortega","abdulellahhawsawi","abdulelahhawsawi","abdulelahmohammedsaeedhawsawi","ahawsawi","talalhaji","talalabubakrabdullahhaji","thaji"],"2495":["bjornhedlof"],"2506":["robertsuldrikis","ruldrikis","jeredyhilterman","jeredyharrydrieshilterman","jhilterman"],"2556":["sebastianclemmensen","sebastiansennahounouclemmensen","sclemmensen","alfonsboren","aboren","filipottosson","karlfilipottosson","fottosson","rasmusnaforsdahlin"],"2564":["alexnoonan","anoonan","maleaceasamoah","maleacekobbyafriyieasamoah","masamoah"],"2566":["stanhenderikx","shenderikx","nolanmartens","nmartens","mathijstielemans","mtielemans"],"2567":["tyreseshade","tshade","tomaskalinauskas"],"2573":["gadypierrebeyuku","gadypierrebeyukubowutankoyi","gbeyuku","gadybeyuku","pedromendes","pedromanuelmineiromendes","pedromanuellobopeixotomineiromendes"],"2574":["lorenzotosto","ltosto","thomascampaniello","tcampaniello","federicobrancolini","fbrancolini","flaviobianchi","flaviojuniorbianchi","fbianchi"],"2594":["jaywilliams","jwilliams","benradcliffe","williambenjamincallisterradcliffe","bradcliffe"],"2670":["santiagodelvalle"],"2671":["matiasperez","matiasdamianperez","mperez"],"2683":["andresmadruga","kevinrodriguez"],"2697":["milanrobin","mrobin"],"2712":["barrycotter","barrynoelcotter","bcotter"],"2720":["omarkrajina","erikbotheim","ebotheim"],"2734":["jordanferri","jferri","alessandrobellemo","abellemo","antoninolagumina","alagumina","simoneghidotti","sghidotti","alessandropioriccio","ariccio","alessandroriccio"],"2790":["mauritskjaergaard","mkjaergaard","hendryblank","hendryaronblank","hblank"],"2922":["ismaelbekhoucha","ismaelbekhouchalemlal","ibekhoucha","javimunoz","javiermunozjimenez","yvanneyou","yvanneyounoupa","yneyou","berrocal","juanberrocalgonzalez","juanberrocal","alexsancris","alejandrosancristobal","alejandrosancristobalsanchez"],"2923":["matteobrunori","matteoluigibrunori","mbrunori","jeremyledouaron","jledouaron"],"2925":["kingstonemutandwa","kmutandwa","agustinalbarracin","agustinalbarracinbasil","aalbarracin","sebastianoesposito","sesposito","gennaroborrelli","gborrelli","gabrielezappa","gzappa","nicolocavuoti","ncavuoti","matteoprati","mprati"],"2980":["mikkelbrohansen","danielbassi","danieljoshuabassijakobsen","dbassi"],"2990":["bartoszmrozek","bmrozek","bryanfiabema","bryanbenjaminsolhaugfiabema","bfiabema"],"2994":["jonatasnoro","jonatasxaviernoro","luisinho","luisteixeirapinto","leonardolelo","leonardofilipecruzlelo","leonardofilipedacruzlelo"],"3017":["vincentjohansson","vjohansson"],"3024":["valmirmatoshi","vmatoshi","laytonstewart","laytonrhysstewart","lstewart"],"3039":["oskarohlenschlaeger","oskarskovbjergohlenschlaeger","oohlenschlaeger","oysteinovretveit","oovretveit"],"3052":["zakariasravik","charlierosenqvist","casperandersson","candersson"],"3076":["timothyfayulu","timothybrucefayulu","tfayulu"],"3101":["levynene","biyouanlevyzacharianene","lnene"],"3132":["maxalbaek","malbaek","aminalhamawi","aalhamawi","musatoure","mtoure"],"3153":["osmanaddo","bilalbrahimi","bbrahimi","srdankuzmic","srdjankuzmic","skuzmic"],"3243":["soumailasylla","ssylla","theosonjordansiebatcheu","jordansiebatcheu","theosonjordansiebatcheupefok","jsiebatcheu","yohandemoncy","ydemoncy","keitonakamura","knakamura","redajousefkhadra","redakhadra","rkhadra","oumardiakite","odiakite"],"3257":["giovannivolpe","ervinbashi","ebashi","sayhaseha","goncaloesteves","goncalodolagopontesesteves","filippopittarello","filippomariapittarello","fpittarello"],"3263":["ernestaslysionok","elysionok","aaron","aaronmartin","aaronmartincaricol","brookenortoncuffy","brookedionnelsonnortoncuffy","bnortoncuffy","alanmatturro","alanmatturroromero","alanagustinmatturroromero","amatturro"],"3267":["brandonbokangu","bbokangu"],"3307":["nickbatzner","nbatzner","kennedyokpala","kennedyonyedikaokpala","kokpala"],"3308":["alexanderhahn","ahahn","andyvisser","avisser"],"3337":["simonepieraccini","marcoolivieri","molivieri"],"3345":["marioravasio","alessandrocapello","acapello","muhamedserifovareladjamanca","muhameddjamanca","muhamedvareladjamanca"],"3346":["ferdinandodelsole","fdelsole"],"3457":["vandofelix","vandobaifasfelix","charles","charlesmarcelodasilva"],"3585":["oscarmandrup","sebastianhausner","sebastianlundhausner","shausner","kristiankirkegaard","kkirkegaard"],"3611":["hugogambor","hgambor","atsukiito","aito"],"3699":["facundoagustincaseres","fcaseres","facundocaseres","carloseduardo","carloseduardoborgesparente"],"3735":["soufianehetli","shetli"],"3746":["mauricemalone","mauricemaximilianmalone","mmalone","amadycamara","acamara"],"3747":["oscarnaasei","oscarnaaseioppong","onaaseioppong"],"3751":["rafanunez","rafaelleonardonunez","johndonald","johnchetauyadonald","johnchetauyanwankwodonaldokeh","johnnwankwochetauyadonaldokeh","johnchetauya","davidaffengruber","davidleopoldaffengruber","daffengruber"],"3769":["jakoblewald","jlewald","nikolasagrafiotis","nagrafiotis"],"3802":["juniornkeng","antwoinehackford","ahackford"],"3822":["rafaellobato","rafaelgenuinolobato"],"3841":["kevenschlotterbeck","kschlotterbeck","nathanaelmbuku","nmbuku","kristijanjakic","kjakic","thomaskastanaras","tkastanaras"],"3842":["joaquingonzalez","joaquinfelipegonzalezrodriguez","rominiguekouame","rominiguekouamenguessan","rkouame","ikerrecio","ikerrecioortega","jeronimodomina","jdomina","delarosa","joseantoniodelarosagarrido","joseantoniodelarosa"],"3952":["jacopobacci","jbacci","tommasobordoni","alejandrogomez","alejandrodariogomez","agomez","giuliofavale","gfavale"],"3956":["emanuelvignato","evignato","adriansemper","asemper","malthehojholt","mhojholt","nicholasbonfanti","nbonfanti","henrikmeister","henrikwendelmeister","hmeister"],"3975":["francescodamore","enricopiovanello","cristianandreoni","candreoni","emanueletorrasi","gregoriomorachioli","gmorachioli"],"3988":["filippoliberati","vincenzofiorillo","vfiorillo","bartoszsalamon","bsalamon","filippomelegoni","fmelegoni","marcoimperiale","mimperiale"],"3991":["cesarfalletti","cesaralejandrofallettidossantos","cfalletti","leonardomancuso","lmancuso","zanmajer","zmajer","davismensah","dmensah"],"3997":["flaviorusso","frusso","gioelezacchi","gzacchi","andreapinamonti","apinamonti","fabriziocaligara","fcaligara","riccardociervo","rciervo","filippomissori","fmissori","edoardoiannoni","eiannoni","patrickamoakonuamah","pnuamah","patricknuamah","kevinmiranda","kmiranda"],"4007":["filippodellicarri","fdellicarri","nicolasgalazzi","ngalazzi","semuelpizzignacco","spizzignacco"],"4050":["francescofolino","ffolino","gianlucasaro","gsaro"],"4057":["jeremyoyono","jeremyoyonoomvatorque","joyono","kevinbarcella","kbarcella","filippogrosso","sergiokalaj","skalaj","iliaskoutsoupias","ikoutsoupias","niccolocorrado","ncorrado"],"4059":["jacopomanconi","jmanconi"],"4138":["danielpina"],"4422":["julianfernandez"],"4438":["marcolivierdoue","marcolivierdouesene","mdoue","douglasaurelio"],"4471":["niclasduhring","marcniclasduhring","mduhring"],"4691":["kadirseven","kseven"],"4703":["rosairelongelo","rosairelongelombule","rlongelo","joshausterfield","joshuajamesausterfield","jausterfield"],"4771":["luisrivera","chancecowell","giovilla","juangiovannivilla","maxkerkvliet","omarmarquez","owenanderson","jesusbarea","jesusrafaelbareabarroso","antonioriquelme","vanparker","pabloruiz","pabloenriqueruiz","pruiz","victorolatunji","victoroluyemiolatunji","volatunji","griffindillon"],"5321":["malualnichola","mnichola"],"5322":["adamjaketaggart","adamtaggart","ataggart"],"5326":["jamesdurrington"],"5327":["aarongurd","aaronbradleygurd","agurd","mitchglasson","mglasson","mitchellglasson","zacdejesus","zacharypaynedejesus","zdejesus","zacharydejesus"],"5484":["dewarvictoria","dewarstevenvictoriapalacios","dvictoria"],"5579":["tobeleysen","tleysen"],"5786":["bryanadinany"],"6047":["aulioliveros","aulialexanderoliverosestrada","aoliveros","jeysonchura","jeysonarielchuraalmanza","jchura","saulseveriche","saulseverichecuellar","sseveriche"],"6077":["eriksviatchenko","esviatchenko","samvines","samuelmarquslloydvines","svines","ondrejlingr","olingr","jackmcglynn","jackryanmcglynn","jmcglynn"],"6086":["raul","rauljonassteffens","raulsteffens","ythallo","ythalloryckelmrodriguesoliveira","santiagorodriguez","santiagomarianorodriguezmolina","srodriguez"],"6672":["sanderkilen","sanderhestetunkilen","skilen"],"6750":["jaspersilvatorkildsen","jtorkildsen","jaspertorkildsen","jamesampofo","jampofo","lukasgausdal","terrybenjamin"],"6832":["nelsonmonte","nelsonmacedomonte","alexpozo","alejandropozopozo"],"6851":["tuomasollila","tollila"],"6870":["burakgultekin","mamadoufall","mfall","ramazanozkanli","taylanutkuaydin","taydin","taylanaydin"],"6972":["songminkyu","minkyusong"],"7013":["lukasbornschein","davidkopacz","davidpeterkopacz","dkopacz"],"7017":["jonasoehmichen","joehmichen"],"7120":["seomyeongkwan","myeongkwanseo"],"7138":["robertzulj","rzulj","peterzulj","pzulj"],"7318":["henrywingo","hwingo","deandrekerr","deandrechristopherkerr","dkerr"],"7648":["kaanakyazi","kakyazi","blazkramer","bkramer"],"7656":["habilozbakir","mamemorfaye","mfaye"],"7672":["fotispseftis","fpseftis"],"7767":["jalilelias","jaliljuanjoseelias","jelias","nahuelbanegas","nahueleugeniobanegas","nbanegas"],"7834":["sandersngabo","sngabo"],"7853":["richmondgyamfi","youssouphbadji","youssouphmamadoubadji","ybadji","jonasjensenabbew","jjensenabbew"],"7879":["moncefzekri","lovrogolic","lgolic"],"7884":["markoivezic","mivezic","marcusmuller","mmuller"],"7911":["arthurchaves","arthurlargurachaves","alessandrovogt","avogt","dennisgeiger","dgeiger"],"8109":["kevinangulo","kangulo","luismina","dylanborrero","dylanfelipeborrerocaicedo","dborrero"],"8180":["michalsynos","robertomassimo","rmassimo","michalrakoczy","mrakoczy","taofeekismaheel","taofeekajibadeismaheel","tismaheel"],"8186":["matiasalvarado"],"8221":["oskarcotton","ocotton","rasmusbergvall"],"8222":["ibrahimdiabate","ibrahimyalatifdiabate","idiabate","keessims","keesedwardsmidssims","ksims"],"8346":["ricardomathias","ricardomathiasdasilva"],"8363":["mohaunkota","mnkota","awaddahal","adahal","belalaldoaa","belamousaalialdawaa","baldoaa","belalaldawaa","faresalghamdi","falghamdi","farisalghamdi"],"8547":["villystrindlundlarsen","noelmilleskog","nmilleskog","augustljungberg","augustjohanljungberg","aljungberg"],"9078":["yusufkaragoz","ykaragoz","umitakdag","uakdag","batuhanyavuz","byavuz"],"9693":["eojeongwon","jeongwoneo"],"9705":["gianlucaswajkowski","gswajkowski","maltebruning","mbruning"],"9720":["owengrahamroache","ograhamroache","aleksandrguboglo","yurialeksandrguboglo","aguboglo"],"9723":["kevinkelsy","kevinjesuskelsygenez","kkelsy"],"9739":["guillermoenrique","guillermonicolasenrique","genrique"],"9812":["kimminsu","minsu","minsukim","papadameba","papaba","viktortsygankov","vtsygankov","azzedineounahi","aounahi","arnaumartinez","arnaumartinezlopez","dawdacamara","dawdacamarasankhare","dcamara","gabrielmisehouy","antalyaakobishvili","ayaakobishvili"],"9867":["zidansertdemir","batuhanzidansertdemir","zsertdemir"],"9967":["santiagoramosmingo","sramosmingo"],"9999":["andresromero","alexandergonzalez","alexandernicolasgonzalezperez","agonzalez"],"10125":["christiancastillo"],"10388":["jasonceka","jceka"],"10414":["danibolt","daniellimadecastro","abdellahzoubir","azoubir","mateuszkochalski","mkochalski"],"10678":["giovaniversini","gversini"],"11139":["jacopomartini","jmartini","alessandrovimercati","fredericveseli","fredericshtjefanveseli","fveseli","danielecasiraghi","dcasiraghi","silviomerkaj","smerkaj"],"11143":["lachiecharles"],"11420":["joyeuxmasankabungi","jmasankabungi","sulemansani","ayodelethomas","delethomas","elchadaillebitshiabu","ebitshiabu","arthurdenisvermeeren","arthurvermeeren","avermeeren","conradharder","conradharderweibelschandorf","charder"],"11429":["ebrimaceesay","eceesay","tahsinbulbul","alibadradiabate","toniborevkovic","tborevkovic","mariusmouandilmadji","mmouandilmadji","antoinemakoumbou","amakoumbou","richieomorowa","efosarichieomorowa","romorowa"],"11706":["davidkrcik","sebastianbohac","matejvalenta","mvalenta"],"12215":["sidneylima","sidneypenadelima","sidneyalexssanderpenadelima","joaocosta","joaopedroaugustomouraocosta","joaopedroaugustomcosta","hiagosantos","hiagosouzalimasantos","hiago","diogocalila","diogodossantoscabral","rildo","rildogoncalvesdeamorimfilho","rildogdeamorimfilho"],"12698":["gonzalopastor","gonzalopastorsanchez","renansantana","renan","rudialmeida","rudidanielsilvaalmeida"],"13033":["fawazalhamad","hussainqasim","hussainsalehqasimsalem","hussainsalehqassemsalem","hqasim","hsalem","hussainqassem","saeedbaetaih","saeedkhalidbaattia","sbaetaih","saeedbaattia"],"13450":["danterigo","drigo"],"15360":["jameesejoseph","manakahayashi"],"15362":["deynacastellanos","deynacristinacastellanosnaujenis","dcastellanos"],"15365":["rebecabernal","rebecabernalrodriguez","rbernal"],"15784":["nicomantl","nicoalexandermantl","nmantl"],"17362":["dariusrandell","kenyelmichel","dominikfitz","dfitz","devinpadelford","dpadelford"],"17491":["dominicschmidt","dschmidt"],"17492":["raphaelott","rott","samuelecarella","scarella"],"17530":["alvinobinnaokoro","emilbohinen","ebohinen","calixteligue","calixtepaulligue","cligue","juniorligue","markofarji","markolawkfarji","mfarji"],"17534":["benjaminpauwels","bpauwels","alfredgothler","melero","gonzalomeleromanzanares","gonzalojulianmeleromanzanares","gonzalomelero","robertolopez","robertolopezalcaide"],"17606":["seymourreid","sreid"],"17997":["kevinyoke","matiashernandez","luismatiashernandezmiruena","mati","jaiquitongo","rowllinborges","rborges","dfarooq","danishfarooqbhat","dfarooqbhat","danishfarooq","sachinsuresh","ssuresh","nihalsudeesh","nsudeesh"],"17998":["delgado","carlosdelgado","carlosjavierdelgadorodriguez"],"18000":["ankitmukherjee","amukherjee","kingsleefernandes","kfernandes","devanshdabas","ddabas"],"18002":["jorgepereyradiaz","jorgerolandopereyradiaz","jpereyradiaz","jonikauko","joniensiokauko","jkauko","jorgeortiz","jorgeortizmendoza"],"18003":["daniellalhlimpuia","dlalhlimpuia","hrithiktiwari","htiwari"],"18004":["ankithpadmanabhan","apadmanabhan","lalbiakdikavanlalvunga","lvanlalvunga","lalbiakdika","fredychawngthansanga","fchawngthansanga","bekeyoram","boram"],"18066":["axeldrouhin","adrouhin","nolanferro","benhamedtoure","btoure"],"18206":["gabinunes","gabrielanunesdasilva","annamoorhouse","amoorhouse"],"18267":["mattmiazga","matthewmiazga","mmiazga","stivenjimenez","sjimenez"],"18418":["stianrodegregersen","stiangregersen","sgregersen","ronaldhernandez","ronaldjosehernandezpimentel","rhernandez"],"18459":["moustaphasembene","msembene","ibrahimalshuayl","ibrahimfahadalshuayl","ibrahimfahdibrahimalshuail","ialshuayl","ibrahimalshuail","fahadalrashidi","fahadayidhalrashidi","falrashidi","ahmedbahusayn","ahmedsalehbahusayn","abahusayn","turkialjaadi"],"18966":["davidmartinez","davidemmanuelmartinezmorales","davidenmanuelmartinezmorales","dmartinez"],"18986":["woobenspacius","christopherapplewhite","capplewhite","chrisapplewhite","jordanknight","charlesemilebrunet","zidaneyanez","zidaneantonioyanez","zyanez"],"19257":["taraohanlon"],"19425":["fernandosaucedo","fernandojaviersaucedopereyra","fsaucedo"],"19968":["batchebalouis","blouis"],"19970":["jorjafox","jfox"],"19972":["elliejones"],"20070":["florinstefan","florinbogdanstefan","fstefan"],"20107":["juditpujols","juditpujolsparera"],"20232":["noahallen","noahjamesallen","nallen","davidruiz","davidantonioochoaposas","druiz"],"20301":["borkbangkittilsen","borkclassonnbangkittilsen","bbangkittilsen"],"20729":["calegari","lucasfelipecalegari","lucascalegari"],"20830":["beatrizcameirao","beatrizisabelmorgadocameirao","rakelengesvik"],"20856":["ziyadsalifu","zsalifu","alexanderberisson","olleleonardsson","eriklindell","erikkristianlindell","elindell"],"20906":["jaydennelson","jnelson","owenwolff","owolff","cjfodrey","calvinfodrey","calvinjayfodrey","cfodrey"],"21035":["marymcateer"],"21300":["aronjohn"],"21423":["jordanfusco"],"21424":["millaraycortes"],"21581":["koredeosundina","oluwakorededavidosundina","keliannsona","keliannsonawasaka","knsona","claumendes","claudiomendesvicente","raulblanco","raulblancojuncal","iyadmohamed","imohamed"],"21607":["simaosilva","brunosimaomacedosilva","tomassilva","tomastavaresdasilva","dominiksteczyk","dsteczyk"],"21613":["abderrahmanesoumare","asoumare","stephanediarra","stephaneimaddiarra","sdiarra","marcoessimi","marcorachidessimiateba","messimi"],"21685":["giuliagalli","martinacherubini"],"21827":["silvereganvoula","silvereganvoulamboussy","sganvoula"],"21829":["hussainalsultan","halsultan"],"21833":["hazimalzahrani","hazimhassanalzahrani","halzahrani"],"21964":["youssoufoumarou","youssoufaliooumarou","khaledalsubaie","khalidmohammedalsubaie","kalsubaie","khalidalsubaie"],"21965":["marzouqtombakti","marzouqhussainmarzouqtambakti","mtombakti","marzouqtambakti","lucaramirez","lucaianramirez","lramirez","ahmedkhatir","akhatir","abdulazizalasbahi","aalasbahi","khaledalasbahi","kalasbahi","hussainalshuwaysh","husseinshuwaish","halshuwaysh","yahiaalshehri","yahyaalshehri","yehyaalshehri","yahiasulaimanalshehri","yahyasulaimanalialshehri","yehyasulaimanalialshehri","yalshehri","saudzaidan","saudsaadzidan","saudsaadabdullahzidan","szaidan","saudbinzaydan","mohammedsuhluli","mohammedsahlouli","muhammadahmedyahyasahlouli","msahlouli"],"22022":["aaronmartin","aaronmartinluis","otavio","otavioedmilsondasilvamonteiro","ibrahimmahnashi","imahnashi","cameronmitchelpuertascastro","puertas","cameronpuertascastro","cpuertas","cameronpuertas","souffianelkarouani","selkarouani","ikeralmena","ikeralmenahorcajo"],"22028":["abdulazizalolewah","abdulazizsaudalelewai","aalolewah","abdulazizalelewa"],"22069":["sergiollamas","sergiollamaspardo","prasanthkaruthadathkuni","pkaruthadathkuni","prasanthk","nishukumar","nishukumartashni","nkumar","davidhumanes","davidhumanesmunoz"],"22093":["heidiellingsen"],"22163":["mikkelladefoged","musababdimohamud"],"22529":["lucabombino","lbombino","lewismorgan","lmorgan","bryceduke","bduke"],"130899":["thameralkhaibari","thamerfathialkhaibri","talkhaibari","thameralkhaibri","riyadhsharahili","riyadhmohammedmohammedhusamisharahili","rsharahili","raedazybi","raedhussainmohammedozaybi","razybi","raedozaybi","muhammaddakhilallahaldawsari","maldawsari","mohammedaldosari"],"131235":["samuelgueulette","sgueulette","mohamedguindo","mguindo","mohammedguindo","samilahssaini","slahssaini"],"131552":["noahchristoffersson","nchristoffersson"],"131746":["hussainalzarie","faisalalmutairi","falmutairi","salehalrahmani","georgeskevinnkoudou","georgeskevinnkoudoumbida","gnkoudou","omarcolley","ocolley"],"132427":["filiprejczyk","frejczyk"]};
  function leftClub(id,name){
    return summerDepartures[id]?.includes(Football.clean(name).toLowerCase().replace(/[^a-z0-9]/g,''))||false;
  }
  function currentArchive(s){
    if(!s||yearOf(s)!=='2026')return s;
    const id=s.id.slice(5);
    if(!summerDepartures[id])return s;
    if(s.players.some(([name])=>leftClub(id,name)))return null;
    return s.full?{...s,full:s.full.filter(([,name])=>!leftClub(id,name))}:s;
  }

  function fixedArchive(rows){
    return preferred(rows.map(currentArchive).filter(Boolean)).slice().sort((a,b)=>Number(yearOf(b))-Number(yearOf(a))||
      a.league.localeCompare(b.league)||String(a.event||'').localeCompare(String(b.event||'')))[0];
  }
  const playable=new Map(Object.entries(window.RATED_TEAMS||{}).filter(([id])=>playableTeam(id)).map(([id,[,periods]])=>
    [id,Object.keys(periods).filter(k=>periods[k][1].length===11&&periods[k][1].every(Boolean))]));
  if (window.createCupFixtures) {
    window.CupFixtures = window.createCupFixtures({
      teamDirectory, featured, leagues, nationOrder, nationalIds, playable, ratedXI, validXI
    });
  }
  function next(){
    const limit=levels[level][1],allowed=leagues.slice(0,clubCounts[level]);
    const nations=countryIds;
    const clubs=level===0?clubIds:[...byTeam.keys()].filter(id=>!nationalIds.has(id)&&byTeam.get(id).some(s=>limit?allowed.includes(s.league):!s.league.includes('.w.')&&!s.league.startsWith('fifa.')));
    const nation=lastKind===null?Math.random()<.5:!lastKind; lastKind=nation;
    const ids=(nation?nations:clubs).filter(id=>playable.get(id)?.length);
    const pool=ids.length>1?ids.filter(i=>i!==previous):ids, indexed=pool.filter(i=>featured.includes(i)); const id=pick(indexed.length && Math.random()<.5?indexed:pool);previous=id;
    const selected=teamDirectory.get(id),team=selected.name;
    const options=(pool,n)=>shuffle([...new Set(pool.map(i=>teamDirectory.get(i).name))].filter(name=>name!==team)).slice(0,n);
    const rivals=[...options(clubs,nation?2:1),...options(nations,nation?1:2)];
    const periods=playable.get(id);
    const rated=periods.filter(k=>window.RATED_TEAMS[id][1][k][1].every(cell=>cell[2]>0));
    const xi=ratedXI(selected,pick(rated.length?rated:periods));
    if(!validXI(xi))throw Error('Incomplete or unsupported XI for '+id);
    return {...xi,rivals};
  }
  function chooseLevel(){
    const box=$('levelList');box.replaceChildren();
    $('closeLevels').hidden=level===null;
    levels.forEach(([name,n],i)=>{
      const b=row(name,(i===0?'Top 13 clubs':n?'Clubs · Top '+clubCounts[i]+' leagues':'Clubs · Worldwide')+'    /    10 nations',()=>{
        level=i;previous='';$('levelName').textContent=name.toUpperCase();
        $('level').title=name;$('level').setAttribute('aria-label','Level, '+name);
        $('levels').close();
      },i===level);
      b.dataset.level=name.toLowerCase();box.append(b);
    });
    $('levels').showModal();
  }
  $('levels').oncancel=e=>{if(level===null)e.preventDefault()};
  $('closeLevels').onclick=()=>{if(level!==null)$('levels').close()};
  $('level').onclick=chooseLevel;
  // Best XIs are editorial selections, in Football.place order.
  // Club shapes use available 2013-26 match counts. Nations use StatsBomb
  // World Cups 2018/22, Euros 2020/24 and Copa America 2024.
  const bestSince2005={
    // SSC Napoli
    114: ["4-3-3", [
      "Pepe Reina", // Pepe Reina
      "Faouzi Ghoulam", // Faouzi Ghoulam
      "Kalidou Koulibaly", // Kalidou Koulibaly
      "Raul Albiol", // Raul Albiol
      "Giovanni Di Lorenzo", // Giovanni Di Lorenzo
      "Marek Hamsik", // Marek Hamsik
      "Stanislav Lobotka", // Stanislav Lobotka
      "Piotr Zielinski", // Piotr Zielinski
      "Khvicha Kvaratskhelia", // Khvicha Kvaratskhelia
      "Victor Osimhen", // Victor Osimhen
      "Jose Callejon", // Jose Callejon
    ]],
    // Atletico Madrid
    1068: ["4-4-2", [
      "Jan Oblak", // Jan Oblak
      "Filipe Luis", // Filipe Luis
      "Diego Godin", // Diego Godin
      "Jose Gimenez", // Jose Gimenez
      "Juanfran", // Juanfran
      "Koke", // Koke
      "Gabi", // Gabi
      "Saul Niguez", // Saul Niguez
      "Arda Turan", // Arda Turan
      "Antoine Griezmann", // Antoine Griezmann
      "Radamel Falcao", // Radamel Falcao
    ]],
    // Tottenham Hotspur
    367: ["4-2-3-1", [
      "Hugo Lloris", // Hugo Lloris
      "Danny Rose", // Danny Rose
      "Jan Vertonghen", // Jan Vertonghen
      "Toby Alderweireld", // Toby Alderweireld
      "Kyle Walker", // Kyle Walker
      "Mousa Dembele", // Mousa Dembele
      "Luka Modric", // Luka Modric
      "Son Heung-min", // Son Heung-min
      "Christian Eriksen", // Christian Eriksen
      "Gareth Bale", // Gareth Bale
      "Harry Kane", // Harry Kane
    ]],

    // Manchester City
    382: ["4-3-3", [
      "Ederson", // Ederson
      "Gael Clichy", // Gael Clichy
      "Vincent Kompany", // Vincent Kompany
      "Ruben Dias", // Ruben Dias
      "Kyle Walker", // Kyle Walker
      "David Silva", // David Silva
      "Rodri", // Rodri
      "Kevin De Bruyne", // Kevin De Bruyne
      "Raheem Sterling", // Raheem Sterling
      "Sergio Aguero", // Sergio Aguero
      "Riyad Mahrez", // Riyad Mahrez
    ]],
    // Real Madrid
    86: ["4-3-3", [
      "Iker Casillas", // Iker Casillas
      "Marcelo", // Marcelo
      "Sergio Ramos", // Sergio Ramos
      "Pepe", // Pepe
      "Dani Carvajal", // Dani Carvajal
      "Toni Kroos", // Toni Kroos
      "Casemiro", // Casemiro
      "Luka Modric", // Luka Modric
      "Cristiano Ronaldo", // Cristiano Ronaldo
      "Karim Benzema", // Karim Benzema
      "Gareth Bale", // Gareth Bale
    ]],
    // Paris Saint-Germain
    160: ["4-3-3", [
      "Keylor Navas", // Keylor Navas
      "Nuno Mendes", // Nuno Mendes
      "Thiago Silva", // Thiago Silva
      "Marquinhos", // Marquinhos
      "Achraf Hakimi", // Achraf Hakimi
      "Marco Verratti", // Marco Verratti
      "Thiago Motta", // Thiago Motta
      "Vitinha", // Vitinha
      "Neymar", // Neymar
      "Kylian Mbappe", // Kylian Mbappe
      "Angel Di Maria", // Angel Di Maria
    ]],
    // FC Barcelona
    83: ["4-3-3", [
      "Victor Valdes", // Victor Valdes
      "Jordi Alba", // Jordi Alba
      "Carles Puyol", // Carles Puyol
      "Gerard Pique", // Gerard Pique
      "Dani Alves", // Dani Alves
      "Andres Iniesta", // Andres Iniesta
      "Sergio Busquets", // Sergio Busquets
      "Xavi", // Xavi
      "Ronaldinho", // Ronaldinho
      "Luis Suarez", // Luis Suarez
      "Lionel Messi", // Lionel Messi
    ]],
    // Bayern Munich
    132: ["4-2-3-1", [
      "Manuel Neuer", // Manuel Neuer
      "David Alaba", // David Alaba
      "Mats Hummels", // Mats Hummels
      "Jerome Boateng", // Jerome Boateng
      "Philipp Lahm", // Philipp Lahm
      "Javi Martinez", // Javi Martinez
      "Bastian Schweinsteiger", // Bastian Schweinsteiger
      "Franck Ribery", // Franck Ribery
      "Thomas Muller", // Thomas Muller
      "Arjen Robben", // Arjen Robben
      "Robert Lewandowski", // Robert Lewandowski
    ]],
    // Chelsea
    363: ["4-2-3-1", [
      "Petr Cech", // Petr Cech
      "Ashley Cole", // Ashley Cole
      "John Terry", // John Terry
      "Ricardo Carvalho", // Ricardo Carvalho
      "Branislav Ivanovic", // Branislav Ivanovic
      "N'Golo Kante", // N'Golo Kante
      "Frank Lampard", // Frank Lampard
      "Eden Hazard", // Eden Hazard
      "Juan Mata", // Juan Mata
      "Willian", // Willian
      "Didier Drogba", // Didier Drogba
    ]],
    // Inter Milan
    110: ["3-5-2", [
      "Julio Cesar", // Julio Cesar
      "Alessandro Bastoni", // Alessandro Bastoni
      "Walter Samuel", // Walter Samuel
      "Lucio", // Lucio
      "Federico Dimarco", // Federico Dimarco
      "Wesley Sneijder", // Wesley Sneijder
      "Esteban Cambiasso", // Esteban Cambiasso
      "Nicolo Barella", // Nicolo Barella
      "Javier Zanetti", // Javier Zanetti
      "Lautaro Martinez", // Lautaro Martinez
      "Diego Milito", // Diego Milito
    ],["GK","CB","CB","CB","LB","AM","DM","CM","RB","ST","ST"]],
    // Arsenal
    359: ["4-2-3-1", [
      "Jens Lehmann", // Jens Lehmann
      "Gael Clichy", // Gael Clichy
      "Gabriel Magalhaes", // Gabriel Magalhaes
      "William Saliba", // William Saliba
      "Bacary Sagna", // Bacary Sagna
      "Declan Rice", // Declan Rice
      "Cesc Fabregas", // Cesc Fabregas
      "Alexis Sanchez", // Alexis Sanchez
      "Mesut Ozil", // Mesut Ozil
      "Bukayo Saka", // Bukayo Saka
      "Thierry Henry", // Thierry Henry
    ]],
    // Juventus
    111: ["3-5-2", [
      "Gianluigi Buffon", // Gianluigi Buffon
      "Giorgio Chiellini", // Giorgio Chiellini
      "Leonardo Bonucci", // Leonardo Bonucci
      "Andrea Barzagli", // Andrea Barzagli
      "Alex Sandro", // Alex Sandro
      "Paul Pogba", // Paul Pogba
      "Andrea Pirlo", // Andrea Pirlo
      "Arturo Vidal", // Arturo Vidal
      "Juan Cuadrado", // Juan Cuadrado
      "Alessandro Del Piero", // Alessandro Del Piero
      "Cristiano Ronaldo", // Cristiano Ronaldo
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","FW","ST"]],
    // Liverpool
    364: ["4-3-3", [
      "Alisson", // Alisson
      "Andy Robertson", // Andy Robertson
      "Virgil van Dijk", // Virgil van Dijk
      "Jamie Carragher", // Jamie Carragher
      "Trent Alexander-Arnold", // Trent Alexander-Arnold
      "Xabi Alonso", // Xabi Alonso
      "Fabinho", // Fabinho
      "Steven Gerrard", // Steven Gerrard
      "Sadio Mane", // Sadio Mane
      "Luis Suarez", // Luis Suarez
      "Mohamed Salah", // Mohamed Salah
    ]],
    // AC Milan
    103: ["4-2-3-1", [
      "Dida", // Dida
      "Theo Hernandez", // Theo Hernandez
      "Paolo Maldini", // Paolo Maldini
      "Alessandro Nesta", // Alessandro Nesta
      "Cafu", // Cafu
      "Gennaro Gattuso", // Gennaro Gattuso
      "Andrea Pirlo", // Andrea Pirlo
      "Rafael Leao", // Rafael Leao
      "Kaka", // Kaka
      "Alexandre Pato", // Alexandre Pato
      "Zlatan Ibrahimovic", // Zlatan Ibrahimovic
    ]],
    // Manchester United
    360: ["4-2-3-1", [
      "Edwin van der Sar", // Edwin van der Sar
      "Patrice Evra", // Patrice Evra
      "Nemanja Vidic", // Nemanja Vidic
      "Rio Ferdinand", // Rio Ferdinand
      "Gary Neville", // Gary Neville
      "Michael Carrick", // Michael Carrick
      "Paul Scholes", // Paul Scholes
      "Ryan Giggs", // Ryan Giggs
      "Wayne Rooney", // Wayne Rooney
      "Cristiano Ronaldo", // Cristiano Ronaldo
      "Robin van Persie", // Robin van Persie
    ]],
    // AS Roma
    104: ["3-4-2-1", [
      "Alisson", // Alisson
      "Juan", // Juan
      "Philippe Mexes", // Philippe Mexes
      "Kostas Manolas", // Kostas Manolas
      "Aleksandar Kolarov", // Aleksandar Kolarov
      "Daniele De Rossi", // Daniele De Rossi
      "Radja Nainggolan", // Radja Nainggolan
      "Maicon", // Maicon
      "Francesco Totti", // Francesco Totti
      "Paulo Dybala", // Paulo Dybala
      "Edin Dzeko", // Edin Dzeko
    ]],
    // France
    478: ["4-2-3-1", [
      "Hugo Lloris", // Hugo Lloris
      "Patrice Evra", // Patrice Evra
      "Samuel Umtiti", // Samuel Umtiti
      "Raphael Varane", // Raphael Varane
      "Willy Sagnol", // Willy Sagnol
      "N'Golo Kante", // N'Golo Kante
      "Paul Pogba", // Paul Pogba
      "Antoine Griezmann", // Antoine Griezmann
      "Zinedine Zidane", // Zinedine Zidane
      "Kylian Mbappe", // Kylian Mbappe
      "Thierry Henry", // Thierry Henry
    ]],
    // Spain
    164: ["4-3-3", [
      "Iker Casillas", // Iker Casillas
      "Jordi Alba", // Jordi Alba
      "Carles Puyol", // Carles Puyol
      "Sergio Ramos", // Sergio Ramos
      "Dani Carvajal", // Dani Carvajal
      "Andres Iniesta", // Andres Iniesta
      "Sergio Busquets", // Sergio Busquets
      "Xavi", // Xavi
      "David Villa", // David Villa
      "Fernando Torres", // Fernando Torres
      "David Silva", // David Silva
    ]],
    // Brazil
    205: ["4-2-3-1", [
      "Julio Cesar", // Julio Cesar
      "Marcelo", // Marcelo
      "Thiago Silva", // Thiago Silva
      "Lucio", // Lucio
      "Dani Alves", // Dani Alves
      "Casemiro", // Casemiro
      "Paulinho", // Paulinho
      "Neymar", // Neymar
      "Kaka", // Kaka
      "Raphinha", // Raphinha
      "Ronaldo", // Ronaldo
    ]],
    // England
    448: ["4-2-3-1", [
      "Jordan Pickford", // Jordan Pickford
      "Ashley Cole", // Ashley Cole
      "John Terry", // John Terry
      "Rio Ferdinand", // Rio Ferdinand
      "Kyle Walker", // Kyle Walker
      "Declan Rice", // Declan Rice
      "Steven Gerrard", // Steven Gerrard
      "Raheem Sterling", // Raheem Sterling
      "Wayne Rooney", // Wayne Rooney
      "Bukayo Saka", // Bukayo Saka
      "Harry Kane", // Harry Kane
    ]],
    // Argentina
    202: ["4-4-2", [
      "Emiliano Martinez", // Emiliano Martinez
      "Nicolas Tagliafico", // Nicolas Tagliafico
      "Nicolas Otamendi", // Nicolas Otamendi
      "Cristian Romero", // Cristian Romero
      "Pablo Zabaleta", // Pablo Zabaleta
      "Angel Di Maria", // Angel Di Maria
      "Javier Mascherano", // Javier Mascherano
      "Rodrigo De Paul", // Rodrigo De Paul
      "Maxi Rodriguez", // Maxi Rodriguez
      "Lionel Messi", // Lionel Messi
      "Sergio Aguero", // Sergio Aguero
    ]],
    // Germany
    481: ["4-2-3-1", [
      "Manuel Neuer", // Manuel Neuer
      "Jonas Hector", // Jonas Hector
      "Mats Hummels", // Mats Hummels
      "Jerome Boateng", // Jerome Boateng
      "Philipp Lahm", // Philipp Lahm
      "Sami Khedira", // Sami Khedira
      "Bastian Schweinsteiger", // Bastian Schweinsteiger
      "Lukas Podolski", // Lukas Podolski
      "Mesut Ozil", // Mesut Ozil
      "Thomas Muller", // Thomas Muller
      "Miroslav Klose", // Miroslav Klose
    ]],
    // Italy
    162: ["4-3-3", [
      "Gianluigi Buffon", // Gianluigi Buffon
      "Fabio Grosso", // Fabio Grosso
      "Giorgio Chiellini", // Giorgio Chiellini
      "Fabio Cannavaro", // Fabio Cannavaro
      "Gianluca Zambrotta", // Gianluca Zambrotta
      "Daniele De Rossi", // Daniele De Rossi
      "Andrea Pirlo", // Andrea Pirlo
      "Gennaro Gattuso", // Gennaro Gattuso
      "Lorenzo Insigne", // Lorenzo Insigne
      "Luca Toni", // Luca Toni
      "Federico Chiesa", // Federico Chiesa
    ]],
    // Portugal
    482: ["4-3-3", [
      "Rui Patricio", // Rui Patricio
      "Raphael Guerreiro", // Raphael Guerreiro
      "Ricardo Carvalho", // Ricardo Carvalho
      "Pepe", // Pepe
      "Joao Cancelo", // Joao Cancelo
      "Joao Moutinho", // Joao Moutinho
      "Danilo Pereira", // Danilo Pereira
      "Bruno Fernandes", // Bruno Fernandes
      "Cristiano Ronaldo", // Cristiano Ronaldo
      "Pauleta", // Pauleta
      "Bernardo Silva", // Bernardo Silva
    ]],
    // Netherlands
    449: ["3-4-1-2", [
      "Edwin van der Sar", // Edwin van der Sar
      "Nathan Ake", // Nathan Ake
      "Virgil van Dijk", // Virgil van Dijk
      "Stefan de Vrij", // Stefan de Vrij
      "Giovanni van Bronckhorst", // Giovanni van Bronckhorst
      "Nigel de Jong", // Nigel de Jong
      "Frenkie de Jong", // Frenkie de Jong
      "Denzel Dumfries", // Denzel Dumfries
      "Wesley Sneijder", // Wesley Sneijder
      "Robin van Persie", // Robin van Persie
      "Arjen Robben", // Arjen Robben
    ],["GK","CB","CB","CB","LB","DM","CM","RB","AM","ST","FW"]],
    // Belgium
    459: ["3-4-2-1", [
      "Thibaut Courtois", // Thibaut Courtois
      "Jan Vertonghen", // Jan Vertonghen
      "Vincent Kompany", // Vincent Kompany
      "Toby Alderweireld", // Toby Alderweireld
      "Yannick Carrasco", // Yannick Carrasco
      "Axel Witsel", // Axel Witsel
      "Mousa Dembele", // Mousa Dembele
      "Thomas Meunier", // Thomas Meunier
      "Eden Hazard", // Eden Hazard
      "Kevin De Bruyne", // Kevin De Bruyne
      "Romelu Lukaku", // Romelu Lukaku
    ]],
  };
  // Additional historical selections. Broad position groups are kept when exact roles are unavailable.
  // Sources: club minutes and scoring, international caps, World Cup appearances,
  // historical game ratings and ESPN season rosters. Preserve the curated XIs above.
  Object.assign(bestSince2005, {
    3: ["4-3-3", [
      "A. Martin Arias", // A. Martin Arias
      "E. Gomez", // E. Gomez
      "L. Villalba", // L. Villalba
      "M. Torren", // M. Torren
      "M. Angeleri", // M. Angeleri
      "F. Redondo", // F. Redondo
      "F. Moyano", // F. Moyano
      "A. Rodriguez", // A. Rodriguez
      "G. Hauche", // G. Hauche
      "G. Avalos", // G. Avalos
      "D. Batallini", // D. Batallini
    ],null],
    5: ["3-4-3", [
      "E. Andrada", // E. Andrada
      "M. Rojo", // M. Rojo
      "C. Izquierdoz", // C. Izquierdoz
      "L. Lopez", // L. Lopez
      "F. Fabra", // F. Fabra
      "D. De Rossi", // D. De Rossi
      "F. Gago", // F. Gago
      "J. Buffarini", // J. Buffarini
      "S. Villa", // S. Villa
      "C. Tevez", // C. Tevez
      "E. Salvio", // E. Salvio
    ],null],
    6: ["4-3-3", [
      "C. Campestrini", // C. Campestrini
      "L. Montoya", // L. Montoya
      "G. Re", // G. Re
      "S. Gorga", // S. Gorga
      "N. Menendez", // N. Menendez
      "M. Gonzalez", // M. Gonzalez
      "C. Erbes", // C. Erbes
      "A. Modula", // A. Modula
      "J. Mendoza", // J. Mendoza
      "I. Protti", // I. Protti
      "J. Imbert", // J. Imbert
    ],null],
    9: ["3-5-2", [
      "M. Garcia", // M. Garcia
      "L. Morales", // L. Morales
      "P. Goltz", // P. Goltz
      "O. Alderete", // O. Alderete
      "M. Melluso", // M. Melluso
      "B. Aleman", // B. Aleman
      "F. Rinaudo", // F. Rinaudo
      "V. Ayala", // V. Ayala
      "M. Caire", // M. Caire
      "L. Rodriguez", // L. Rodriguez
      "C. Tarragona", // C. Tarragona
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    10: ["4-4-2", [
      "M. Diaz", // M. Diaz
      "P. Alvarez", // P. Alvarez
      "R. Echeverria", // R. Echeverria
      "M. Nervo", // M. Nervo
      "G. Bettini", // G. Bettini
      "R. Gomez", // R. Gomez
      "F. Fattori", // F. Fattori
      "L. Faravelli", // L. Faravelli
      "J. Angulo", // J. Angulo
      "R. Abila", // R. Abila
      "A. Chavez", // A. Chavez
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    11: ["3-5-2", [
      "M. Campana", // M. Campana
      "V. Cuesta", // V. Cuesta
      "A. Franco", // A. Franco
      "A. Barboza", // A. Barboza
      "N. Tagliafico", // N. Tagliafico
      "F. Mancuello", // F. Mancuello
      "D. Rodriguez", // D. Rodriguez
      "P. Hernandez", // P. Hernandez
      "F. Bustos", // F. Bustos
      "S. Romero", // S. Romero
      "E. Gigliotti", // E. Gigliotti
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    12: ["4-3-3", [
      "F. Monetti", // F. Monetti
      "M. Velazquez", // M. Velazquez
      "C. Lema", // C. Lema
      "D. Braghieri", // D. Braghieri
      "J. Gomez", // J. Gomez
      "R. Martinez", // R. Martinez
      "I. Marcone", // I. Marcone
      "M. Almiron", // M. Almiron
      "L. Acosta", // L. Acosta
      "J. Sand", // J. Sand
      "P. De la Vega", // P. De la Vega
    ],null],
    14: ["4-3-3", [
      "A. Aguerre", // A. Aguerre
      "M. Bittolo", // M. Bittolo
      "C. Lema", // C. Lema
      "V. Lopez", // V. Lopez
      "I. Piris", // I. Piris
      "L. Bernardi", // L. Bernardi
      "D. Mateo", // D. Mateo
      "P. Perez", // P. Perez
      "M. Rodriguez", // M. Rodriguez
      "Luis Leal", // Luis Leal
      "S. Palacios", // S. Palacios
    ],null],
    15: ["3-4-3", [
      "G. Arias", // G. Arias
      "L. Sigali", // L. Sigali
      "A. Donatti", // A. Donatti
      "G. Piovi", // G. Piovi
      "E. Insua", // E. Insua
      "M. Diaz", // M. Diaz
      "J. Gomez", // J. Gomez
      "I. Pillud", // I. Pillud
      "R. Centurion", // R. Centurion
      "L. Lopez", // L. Lopez
      "O. Romero", // O. Romero
    ],null],
    16: ["3-5-2", [
      "F. Armani", // F. Armani
      "J. Pinola", // J. Pinola
      "L. Gonzalez Pirez", // L. Gonzalez Pirez
      "P. Diaz", // P. Diaz
      "M. Casco", // M. Casco
      "I. Fernandez", // I. Fernandez
      "E. Perez", // E. Perez
      "N. De la Cruz", // N. De la Cruz
      "G. Montiel", // G. Montiel
      "L. Pratto", // L. Pratto
      "M. Suarez", // M. Suarez
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    17: ["4-3-3", [
      "J. Broun", // J. Broun
      "C. Villagra", // C. Villagra
      "J. Pinola", // J. Pinola
      "M. Caruzzo", // M. Caruzzo
      "D. Martinez", // D. Martinez
      "G. Colman", // G. Colman
      "F. Rinaudo", // F. Rinaudo
      "W. Montoya", // W. Montoya
      "F. Carrizo", // F. Carrizo
      "T. Gutierrez", // T. Gutierrez
      "C. Rius", // C. Rius
    ],null],
    18: ["4-3-3", [
      "S. Torrico", // S. Torrico
      "E. Mas", // E. Mas
      "G. Rodriguez", // G. Rodriguez
      "F. Coloccini", // F. Coloccini
      "J. Buffarini", // J. Buffarini
      "A. Costa", // A. Costa
      "F. Mussis", // F. Mussis
      "J. Elias", // J. Elias
      "I. Piatti", // I. Piatti
      "N. Fernandez", // N. Fernandez
      "E. Cerutti", // E. Cerutti
    ],null],
    19: ["3-5-2", [
      "G. Herrera", // G. Herrera
      "M. Catalan", // M. Catalan
      "J. Komar", // J. Komar
      "J. Velazquez", // J. Velazquez
      "E. Diaz", // E. Diaz
      "A. Cubas", // A. Cubas
      "R. Villagra", // R. Villagra
      "J. Ramirez", // J. Ramirez
      "G. Benavidez", // G. Benavidez
      "N. Bustos", // N. Bustos
      "C. Auzqui", // C. Auzqui
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    20: ["4-3-3", [
      "S. Moyano", // S. Moyano
      "C. Corvalan", // C. Corvalan
      "Y. Gomez Andrade", // Y. Gomez Andrade
      "E. Britez", // E. Britez
      "D. Martinez", // D. Martinez
      "E. Canete", // E. Canete
      "N. Acevedo", // N. Acevedo
      "E. Roldan", // E. Roldan
      "G. Carabajal", // G. Carabajal
      "W. Bou", // W. Bou
      "J. Cabrera", // J. Cabrera
    ],null],
    21: ["4-4-2", [
      "L. Burian", // L. Burian
      "B. Cufre", // B. Cufre
      "D. Godin", // D. Godin
      "L. Giannetti", // L. Giannetti
      "G. Diaz", // G. Diaz
      "L. Janson", // L. Janson
      "S. Caseres", // S. Caseres
      "J. Mendez", // J. Mendez
      "R. Centurion", // R. Centurion
      "L. Pratto", // L. Pratto
      "W. Bou", // W. Bou
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    84: ["4-3-3", [
      "Manolo Reina", // Manolo Reina
      "Jaume Costa", // Jaume Costa
      "David Costas", // David Costas
      "M. Valjent", // M. Valjent
      "Pablo Maffeo", // Pablo Maffeo
      "Sergi Darder", // Sergi Darder
      "Samu Costa", // Samu Costa
      "Omar Mascarell", // Omar Mascarell
      "Marco Asensio", // Marco Asensio
      "Fer Nino", // Fer Nino
      "Jordi Mboula", // Jordi Mboula
    ],null],
    87: ["4-2-3-1", [
      "Raul Fernandez", // Raul Fernandez
      "Saul", // Saul
      "Juanpe", // Juanpe
      "German", // German
      "David Carmona", // David Carmona
      "Fausto Tienza", // Fausto Tienza
      "C. Grenier", // C. Grenier
      "Inigo Vicente", // Inigo Vicente
      "Miguelez", // Miguelez
      "Jordi Mboula", // Jordi Mboula
      "David Barral", // David Barral
    ],null],
    88: ["4-3-1-2", [
      "Pau Lopez", // Pau Lopez
      "Adria Pedrosa", // Adria Pedrosa
      "Alvaro", // Alvaro
      "Mario Hermoso", // Mario Hermoso
      "Aleix Vidal", // Aleix Vidal
      "Sergi Darder", // Sergi Darder
      "Marc Roca", // Marc Roca
      "Alex Fernandez", // Alex Fernandez
      "Marco Asensio", // Marco Asensio
      "Gerard Moreno", // Gerard Moreno
      "Raul de Tomas", // Raul de Tomas
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","ST","ST"]],
    89: ["4-2-3-1", [
      "Alex Remiro", // Alex Remiro
      "Aihen Munoz", // Aihen Munoz
      "Igor Zubeldia", // Igor Zubeldia
      "Robin Le Normand", // Robin Le Normand
      "Joseba Zaldua", // Joseba Zaldua
      "Martin Zubimendi", // Martin Zubimendi
      "Mikel Merino", // Mikel Merino
      "Ander Barrenetxea", // Ander Barrenetxea
      "Brais Mendez", // Brais Mendez
      "Takefusa Kubo", // Takefusa Kubo
      "Mikel Oyarzabal", // Mikel Oyarzabal
    ],null],
    91: ["4-2-3-1", [
      "Leo Franco", // Leo Franco
      "Abraham Minero", // Abraham Minero
      "Cristian Sapunaru", // Cristian Sapunaru
      "Glenn Loovens", // Glenn Loovens
      "Edu Oriol", // Edu Oriol
      "Jose Maria Movilla", // Jose Maria Movilla
      "Apono", // Apono
      "Paco Montanes", // Paco Montanes
      "Victor Rodriguez", // Victor Rodriguez
      "Ruben Rochina", // Ruben Rochina
      "Helder Postiga", // Helder Postiga
    ],null],
    92: ["4-2-3-1", [
      "Aaron Escandell", // Aaron Escandell
      "Rahim Alhassane", // Rahim Alhassane
      "Eric Bailly", // Eric Bailly
      "David Carmo", // David Carmo
      "Nacho Vidal", // Nacho Vidal
      "Leander Dendoncker", // Leander Dendoncker
      "Santi Cazorla", // Santi Cazorla
      "Ilyas Chaira", // Ilyas Chaira
      "Luka Ilic", // Luka Ilic
      "Haissem Hassan", // Haissem Hassan
      "Federico Vinas", // Federico Vinas
    ],null],
    93: ["4-3-3", [
      "Unai Simon", // Unai Simon
      "Yuri Berchiche", // Yuri Berchiche
      "Inigo Martinez", // Inigo Martinez
      "Unai Nunez", // Unai Nunez
      "Ander Capa", // Ander Capa
      "Ander Herrera", // Ander Herrera
      "Mikel San Jose", // Mikel San Jose
      "Unai Vencedor", // Unai Vencedor
      "Alex Berenguer", // Alex Berenguer
      "Inaki Williams", // Inaki Williams
      "Nico Williams", // Nico Williams
    ],null],
    94: ["4-4-2", [
      "Giorgi Mamardashvili", // Giorgi Mamardashvili
      "Jose Gaya", // Jose Gaya
      "Gabriel Paulista", // Gabriel Paulista
      "Mouctar Diakhaby", // Mouctar Diakhaby
      "Joao Cancelo", // Joao Cancelo
      "Goncalo Guedes", // Goncalo Guedes
      "Dani Parejo", // Dani Parejo
      "Carlos Soler", // Carlos Soler
      "Diego Lopez", // Diego Lopez
      "Rodrigo", // Rodrigo
      "Santi Mina", // Santi Mina
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    95: ["4-4-2", [
      "Jordi Masip", // Jordi Masip
      "Nacho Martinez", // Nacho Martinez
      "Javi Sanchez", // Javi Sanchez
      "Mohammed Salisu", // Mohammed Salisu
      "Antonio Rukavina", // Antonio Rukavina
      "Toni Villa", // Toni Villa
      "Ruben Alcaraz", // Ruben Alcaraz
      "Michel Herrero", // Michel Herrero
      "Oscar Plano", // Oscar Plano
      "Enes Unal", // Enes Unal
      "Sergi Guardiola", // Sergi Guardiola
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    97: ["3-4-3", [
      "Sergio Herrera", // Sergio Herrera
      "Raul Navas", // Raul Navas
      "Miguel Flano", // Miguel Flano
      "Unai Garcia", // Unai Garcia
      "Cote", // Cote
      "Mikel Merino", // Mikel Merino
      "Moi Gomez", // Moi Gomez
      "Ruben Pena", // Ruben Pena
      "Jony", // Jony
      "Sergio Leon", // Sergio Leon
      "Roberto Torres", // Roberto Torres
    ],null],
    98: ["4-2-3-1", [
      "Alvaro Valles", // Alvaro Valles
      "Dani Castellano", // Dani Castellano
      "Mika Marmol", // Mika Marmol
      "Pedro Bigas", // Pedro Bigas
      "David Simon", // David Simon
      "Maximo Perrone", // Maximo Perrone
      "Roque Mesa", // Roque Mesa
      "Alberto Moleiro", // Alberto Moleiro
      "Jonathan Viera", // Jonathan Viera
      "Nabil El Zhar", // Nabil El Zhar
      "Willian Jose", // Willian Jose
    ],null],
    99: ["4-2-3-1", [
      "Carlos Kameni", // Carlos Kameni
      "Antunes", // Antunes
      "Weligton", // Weligton
      "Martin Demichelis", // Martin Demichelis
      "Roberto Rosales", // Roberto Rosales
      "Ignacio Camacho", // Ignacio Camacho
      "Pablo Fornals", // Pablo Fornals
      "Juanmi", // Juanmi
      "Isco", // Isco
      "Joaquin", // Joaquin
      "Roque Santa Cruz", // Roque Santa Cruz
    ],null],
    100: ["4-2-3-1", [
      "Munir", // Munir
      "Ripa", // Ripa
      "Dani Calvo", // Dani Calvo
      "Pichu Atienza", // Pichu Atienza
      "Unai Medina", // Unai Medina
      "Inigo Perez", // Inigo Perez
      "Gus Ledes", // Gus Ledes
      "Marc Mateu", // Marc Mateu
      "Fran Villalba", // Fran Villalba
      "Pere Milla", // Pere Milla
      "Manu Del Moral", // Manu Del Moral
    ],null],
    101: ["4-2-3-1", [
      "Stole Dimitrievski", // Stole Dimitrievski
      "Fran Garcia", // Fran Garcia
      "Florian Lejeune", // Florian Lejeune
      "Alejandro Catena", // Alejandro Catena
      "Ivan Balliu", // Ivan Balliu
      "Giannelli Imbula", // Giannelli Imbula
      "Saul Niguez", // Saul Niguez
      "Alvaro Garcia", // Alvaro Garcia
      "Oscar Trejo", // Oscar Trejo
      "Jorge de Frutos", // Jorge de Frutos
      "Raul de Tomas", // Raul de Tomas
    ],null],
    102: ["4-4-2", [
      "Sergio Asenjo", // Sergio Asenjo
      "Alfonso Pedraza", // Alfonso Pedraza
      "Pau Torres", // Pau Torres
      "Raul Albiol", // Raul Albiol
      "Mario Gaspar", // Mario Gaspar
      "Alex Baena", // Alex Baena
      "Manu Trigueros", // Manu Trigueros
      "Dani Parejo", // Dani Parejo
      "Samuel Chukwueze", // Samuel Chukwueze
      "Gerard Moreno", // Gerard Moreno
      "Carlos Bacca", // Carlos Bacca
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    105: ["3-4-3", [
      "M. Sportiello", // M. Sportiello
      "Rafael Toloi", // Rafael Toloi
      "B. Djimsiti", // B. Djimsiti
      "M. Skrtel", // M. Skrtel
      "R. Gosens", // R. Gosens
      "M. de Roon", // M. de Roon
      "T. Koopmeiners", // T. Koopmeiners
      "H. Hateboer", // H. Hateboer
      "J. Boga", // J. Boga
      "D. Zapata", // D. Zapata
      "E. Rigoni", // E. Rigoni
    ],null],
    107: ["4-3-3", [
      "A. Mirante", // A. Mirante
      "A. Masina", // A. Masina
      "S. De Maio", // S. De Maio
      "Danilo", // Danilo
      "S. Posch", // S. Posch
      "Matuzalem", // Matuzalem
      "R. Freuler", // R. Freuler
      "A. Poli", // A. Poli
      "J. Karlsson", // J. Karlsson
      "M. Arnautovic", // M. Arnautovic
      "A. Saelemaekers", // A. Saelemaekers
    ],null],
    109: ["4-3-3", [
      "P. Terracciano", // P. Terracciano
      "Marcos Alonso", // Marcos Alonso
      "G. Rodriguez", // G. Rodriguez
      "D. Astori", // D. Astori
      "Pol Lirola", // Pol Lirola
      "Gerson", // Gerson
      "L. Torreira", // L. Torreira
      "Mario Suarez", // Mario Suarez
      "K. Mirallas", // K. Mirallas
      "Arthur Cabral", // Arthur Cabral
      "Jose Callejon", // Jose Callejon
    ],null],
    112: ["4-3-3", [
      "Pepe Reina", // Pepe Reina
      "A. Marusic", // A. Marusic
      "Mario Gila", // Mario Gila
      "Bastos", // Bastos
      "M. Lazzari", // M. Lazzari
      "S. Milinkovic-Savic", // S. Milinkovic-Savic
      "Lucas Leiva", // Lucas Leiva
      "M. Guendouzi", // M. Guendouzi
      "Nani", // Nani
      "Pedro Neto", // Pedro Neto
      "Felipe Anderson", // Felipe Anderson
    ],null],
    113: ["4-3-3", [
      "W. Falcone", // W. Falcone
      "G. Pezzella", // G. Pezzella
      "S. Umtiti", // S. Umtiti
      "F. Baschirotto", // F. Baschirotto
      "V. Gendrey", // V. Gendrey
      "Joan Gonzalez", // Joan Gonzalez
      "M. Hjulmand", // M. Hjulmand
      "P. Tachtsidis", // P. Tachtsidis
      "F. Di Francesco", // F. Di Francesco
      "Diego Farias", // Diego Farias
      "Gabriel Strefezza", // Gabriel Strefezza
    ],null],
    115: ["3-4-3", [
      "G. Buffon", // G. Buffon
      "G. Paletta", // G. Paletta
      "Y. Osorio", // Y. Osorio
      "A. Lucarelli", // A. Lucarelli
      "C. Ansaldi", // C. Ansaldi
      "Hernani", // Hernani
      "Adrian Bernabe", // Adrian Bernabe
      "M. Darmian", // M. Darmian
      "Gervinho", // Gervinho
      "R. Inglese", // R. Inglese
      "Felix Correia", // Felix Correia
    ],null],
    118: ["3-5-2", [
      "Juan Musso", // Juan Musso
      "Danilo", // Danilo
      "Rodrigo Becao", // Rodrigo Becao
      "Samir Caetano", // Samir Caetano
      "Destiny Udogie", // Destiny Udogie
      "Rodrigo De Paul", // Rodrigo De Paul
      "Bruno Fernandes", // Bruno Fernandes
      "Roberto Pereyra", // Roberto Pereyra
      "Nahuel Molina", // Nahuel Molina
      "Antonio Di Natale", // Antonio Di Natale
      "Duvan Zapata", // Duvan Zapata
    ],["GK","CB","CB","CB","LB","CM","AM","CM","RB","ST","ST"]],
    119: ["3-4-2-1", [
      "Lorenzo Montipo", // Lorenzo Montipo
      "Diego Coppola", // Diego Coppola
      "Koray Gunter", // Koray Gunter
      "Vangelis Moras", // Vangelis Moras
      "Federico Dimarco", // Federico Dimarco
      "Adrien Tameze", // Adrien Tameze
      "Ondrej Duda", // Ondrej Duda
      "Davide Faraoni", // Davide Faraoni
      "Antonin Barak", // Antonin Barak
      "Tomas Suslov", // Tomas Suslov
      "Luca Toni", // Luca Toni
    ],null],
    120: ["4-3-3", [
      "F. Benussi", // F. Benussi
      "S. D'Elia", // S. D'Elia
      "C. Zaccardo", // C. Zaccardo
      "T. Manfredini", // T. Manfredini
      "R. Pucino", // R. Pucino
      "N. Bellomo", // N. Bellomo
      "M. Pazienza", // M. Pazienza
      "F. Signori", // F. Signori
      "S. Giacomelli", // S. Giacomelli
      "F. Raicevic", // F. Raicevic
      "C. Galano", // C. Galano
    ],null],
    121: ["4-2-3-1", [
      "Manuel Riemann", // Manuel Riemann
      "Danilo Soares", // Danilo Soares
      "Erhan Masovic", // Erhan Masovic
      "Ivan Ordets", // Ivan Ordets
      "Cristian Gamboa", // Cristian Gamboa
      "Anthony Losilla", // Anthony Losilla
      "Matus Bero", // Matus Bero
      "Gerrit Holtmann", // Gerrit Holtmann
      "Kevin Stoger", // Kevin Stoger
      "Takuma Asano", // Takuma Asano
      "Philipp Hofmann", // Philipp Hofmann
    ],null],
    123: ["4-2-3-1", [
      "A. Spahic", // A. Spahic
      "L. Schluter", // L. Schluter
      "M. Stein", // M. Stein
      "J. Matuwila", // J. Matuwila
      "A. Startsev", // A. Startsev
      "D. Stanese", // D. Stanese
      "Marcelo Freitas", // Marcelo Freitas
      "F. Viteritti", // F. Viteritti
      "M. Zimmer", // M. Zimmer
      "K. Weidlich", // K. Weidlich
      "S. Mamba", // S. Mamba
    ],null],
    124: ["4-2-3-1", [
      "Gregor Kobel", // Gregor Kobel
      "Raphael Guerreiro", // Raphael Guerreiro
      "Mats Hummels", // Mats Hummels
      "Emre Can", // Emre Can
      "Lukasz Piszczek", // Lukasz Piszczek
      "Axel Witsel", // Axel Witsel
      "Henrikh Mkhitaryan", // Henrikh Mkhitaryan
      "Jadon Sancho", // Jadon Sancho
      "Marco Reus", // Marco Reus
      "Karim Adeyemi", // Karim Adeyemi
      "Pierre-Emerick Aubameyang", // Pierre-Emerick Aubameyang
    ],null],
    125: ["3-4-2-1", [
      "Kevin Trapp", // Kevin Trapp
      "Evan Ndicka", // Evan Ndicka
      "Makoto Hasebe", // Makoto Hasebe
      "Tuta", // Tuta
      "Bastian Oczipka", // Bastian Oczipka
      "Djibril Sow", // Djibril Sow
      "Sebastian Rode", // Sebastian Rode
      "Timothy Chandler", // Timothy Chandler
      "Daichi Kamada", // Daichi Kamada
      "Mario Gotze", // Mario Gotze
      "Hugo Ekitike", // Hugo Ekitike
    ],["GK","CB","CB","CB","LB","CM","CM","RB","AM","AM","ST"]],
    126: ["4-4-2", [
      "Noah Atubolu", // Noah Atubolu
      "Christian Gunter", // Christian Gunter
      "Matthias Ginter", // Matthias Ginter
      "Philipp Lienhart", // Philipp Lienhart
      "Jonathan Schmid", // Jonathan Schmid
      "Vincenzo Grifo", // Vincenzo Grifo
      "Nicolas Hofler", // Nicolas Hofler
      "Maximilian Eggestein", // Maximilian Eggestein
      "Ritsu Doan", // Ritsu Doan
      "Lucas Holer", // Lucas Holer
      "Nils Petersen", // Nils Petersen
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    128: ["4-2-3-1", [
      "M. Kolke", // M. Kolke
      "A. Lucoqui", // A. Lucoqui
      "O. Husing", // O. Husing
      "J. David", // J. David
      "N. Neidhart", // N. Neidhart
      "S. Vasiliadis", // S. Vasiliadis
      "Lee Dong Kyeong", // Lee Dong Kyeong
      "C. Kinsombi", // C. Kinsombi
      "S. Thill", // S. Thill
      "K. Proger", // K. Proger
      "Junior Brumado", // Junior Brumado
    ],null],
    130: ["4-4-2", [
      "A. Luthe", // A. Luthe
      "C. Lowe", // C. Lowe
      "Ewerton", // Ewerton
      "M. Correia", // M. Correia
      "E. Durm", // E. Durm
      "R. Jenssen", // R. Jenssen
      "M. Karl", // M. Karl
      "C. Moritz", // C. Moritz
      "Z. Stieber", // Z. Stieber
      "T. Boyd", // T. Boyd
      "L. Spalvis", // L. Spalvis
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    133: ["4-2-3-1", [
      "Ralf Fahrmann", // Ralf Fahrmann
      "Bastian Oczipka", // Bastian Oczipka
      "Joel Matip", // Joel Matip
      "Benedikt Howedes", // Benedikt Howedes
      "Atsuto Uchida", // Atsuto Uchida
      "Nabil Bentaleb", // Nabil Bentaleb
      "Leon Goretzka", // Leon Goretzka
      "Julian Draxler", // Julian Draxler
      "Max Meyer", // Max Meyer
      "Leroy Sane", // Leroy Sane
      "Klaas-Jan Huntelaar", // Klaas-Jan Huntelaar
    ],null],
    134: ["4-2-3-1", [
      "Alexander Nubel", // Alexander Nubel
      "Maximilian Mittelstadt", // Maximilian Mittelstadt
      "Waldemar Anton", // Waldemar Anton
      "Antonio Rudiger", // Antonio Rudiger
      "Josha Vagnoman", // Josha Vagnoman
      "Angelo Stiller", // Angelo Stiller
      "Christian Gentner", // Christian Gentner
      "Chris Fuhrich", // Chris Fuhrich
      "Enzo Millot", // Enzo Millot
      "Jamie Leweling", // Jamie Leweling
      "Timo Werner", // Timo Werner
    ],null],
    137: ["3-5-2", [
      "Jiri Pavlenka", // Jiri Pavlenka
      "Milos Veljkovic", // Milos Veljkovic
      "Marco Friedl", // Marco Friedl
      "Niklas Moisander", // Niklas Moisander
      "Ludwig Augustinsson", // Ludwig Augustinsson
      "Maximilian Eggestein", // Maximilian Eggestein
      "Kevin De Bruyne", // Kevin De Bruyne
      "Zlatko Junuzovic", // Zlatko Junuzovic
      "Theodor Gebre Selassie", // Theodor Gebre Selassie
      "Serge Gnabry", // Serge Gnabry
      "Marvin Ducksch", // Marvin Ducksch
    ],["GK","CB","CB","CB","LB","CM","AM","CM","RB","FW","ST"]],
    138: ["4-2-3-1", [
      "Koen Casteels", // Koen Casteels
      "Jerome Roussillon", // Jerome Roussillon
      "Maxence Lacroix", // Maxence Lacroix
      "Robin Knoche", // Robin Knoche
      "Ridle Baku", // Ridle Baku
      "Josuha Guilavogui", // Josuha Guilavogui
      "Maximilian Arnold", // Maximilian Arnold
      "Ivan Perisic", // Ivan Perisic
      "Kevin De Bruyne", // Kevin De Bruyne
      "Patrick Wimmer", // Patrick Wimmer
      "Wout Weghorst", // Wout Weghorst
    ],null],
    139: ["4-3-3", [
      "Andre Onana", // Andre Onana
      "Nicolas Tagliafico", // Nicolas Tagliafico
      "Daley Blind", // Daley Blind
      "Matthijs de Ligt", // Matthijs de Ligt
      "Jurrien Timber", // Jurrien Timber
      "Davy Klaassen", // Davy Klaassen
      "Lasse Schone", // Lasse Schone
      "Donny van de Beek", // Donny van de Beek
      "Mika Godts", // Mika Godts
      "Brian Brobbey", // Brian Brobbey
      "Dusan Tadic", // Dusan Tadic
    ],null],
    140: ["4-3-3", [
      "Marco Bizot", // Marco Bizot
      "Owen Wijndal", // Owen Wijndal
      "Pantelis Hatzidiakos", // Pantelis Hatzidiakos
      "Jeffrey Gouweleeuw", // Jeffrey Gouweleeuw
      "Yukinari Sugawara", // Yukinari Sugawara
      "Tijjani Reijnders", // Tijjani Reijnders
      "Teun Koopmeiners", // Teun Koopmeiners
      "Fredrik Midtsjo", // Fredrik Midtsjo
      "Jesper Karlsson", // Jesper Karlsson
      "Vangelis Pavlidis", // Vangelis Pavlidis
      "Alireza Jahanbakhsh", // Alireza Jahanbakhsh
    ],null],
    141: ["4-3-3", [
      "Jelle ten Rouwelaar", // Jelle ten Rouwelaar
      "Angelino", // Angelino
      "Jordy Buijs", // Jordy Buijs
      "Eric Botteghin", // Eric Botteghin
      "Sepp De Roover", // Sepp De Roover
      "Kamal Sowah", // Kamal Sowah
      "Max Balard", // Max Balard
      "Lewis Holtby", // Lewis Holtby
      "Leo Sauer", // Leo Sauer
      "Sydney van Hooijdonk", // Sydney van Hooijdonk
      "Jeffrey Sarpong", // Jeffrey Sarpong
    ],null],
    142: ["4-3-3", [
      "Justin Bijlow", // Justin Bijlow
      "Tyrell Malacia", // Tyrell Malacia
      "David Hancko", // David Hancko
      "Stefan de Vrij", // Stefan de Vrij
      "Lutsharel Geertruida", // Lutsharel Geertruida
      "Tonny Vilhena", // Tonny Vilhena
      "Orkun Kokcu", // Orkun Kokcu
      "Quinten Timber", // Quinten Timber
      "Igor Paixao", // Igor Paixao
      "Santiago Gimenez", // Santiago Gimenez
      "Steven Berghuis", // Steven Berghuis
    ],["GK","LB","CB","CB","RB","CM","CM","CM","LW","ST","RW"]],
    143: ["4-3-3", [
      "I. Pandur", // I. Pandur
      "Mica Pinto", // Mica Pinto
      "Rodrigo Guth", // Rodrigo Guth
      "D. Siovas", // D. Siovas
      "Ivo Pinto", // Ivo Pinto
      "O. Ozyakup", // O. Ozyakup
      "L. Rosier", // L. Rosier
      "Alex Carbonell", // Alex Carbonell
      "Andre Vidigal", // Andre Vidigal
      "B. Yilmaz", // B. Yilmaz
      "Lisandro Semedo", // Lisandro Semedo
    ],null],
    144: ["4-3-3", [
      "H. Jurjus", // H. Jurjus
      "J. Tutuarima", // J. Tutuarima
      "S. Nieuwpoort", // S. Nieuwpoort
      "T. van de Pavert", // T. van de Pavert
      "M. Abena", // M. Abena
      "E. Bakker", // E. Bakker
      "J. Vet", // J. Vet
      "R. Klaasen", // R. Klaasen
      "M. Hamdaoui", // M. Hamdaoui
      "N. Kabasele", // N. Kabasele
      "D. van Mieghem", // D. van Mieghem
    ],null],
    145: ["4-3-3", [
      "Sergio Padt", // Sergio Padt
      "Gabriel Gudmundsson", // Gabriel Gudmundsson
      "Virgil van Dijk", // Virgil van Dijk
      "Mike te Wierik", // Mike te Wierik
      "Hans Hateboer", // Hans Hateboer
      "Luciano Valente", // Luciano Valente
      "Maikel Kieftenbeld", // Maikel Kieftenbeld
      "Juninho Bacuna", // Juninho Bacuna
      "Mimoun Mahi", // Mimoun Mahi
      "Michael de Leeuw", // Michael de Leeuw
      "Ritsu Doan", // Ritsu Doan
    ],null],
    146: ["4-3-3", [
      "Erwin Mulder", // Erwin Mulder
      "Mats Kohlert", // Mats Kohlert
      "Pawel Bochniewicz", // Pawel Bochniewicz
      "Sven Botman", // Sven Botman
      "Denzel Dumfries", // Denzel Dumfries
      "Joey Veerman", // Joey Veerman
      "Marten de Roon", // Marten de Roon
      "Morten Thorsby", // Morten Thorsby
      "Arber Zeneli", // Arber Zeneli
      "Alfred Finnbogason", // Alfred Finnbogason
      "Hakim Ziyech", // Hakim Ziyech
    ],null],
    147: ["4-3-3", [
      "Jasper Cillessen", // Jasper Cillessen
      "Calvin Verdonk", // Calvin Verdonk
      "Philippe Sandler", // Philippe Sandler
      "Rens van Eijden", // Rens van Eijden
      "Bart van Rooij", // Bart van Rooij
      "Kodai Sano", // Kodai Sano
      "Dirk Proper", // Dirk Proper
      "Magnus Mattsson", // Magnus Mattsson
      "Basar Onal", // Basar Onal
      "Koki Ogawa", // Koki Ogawa
      "Sami Ouaissa", // Sami Ouaissa
    ],null],
    148: ["4-3-3", [
      "Jeroen Zoet", // Jeroen Zoet
      "Mauro Junior", // Mauro Junior
      "Olivier Boscagli", // Olivier Boscagli
      "Jetro Willems", // Jetro Willems
      "Santiago Arias", // Santiago Arias
      "Joey Veerman", // Joey Veerman
      "Ibrahim Sangare", // Ibrahim Sangare
      "Georginio Wijnaldum", // Georginio Wijnaldum
      "Cody Gakpo", // Cody Gakpo
      "Luuk de Jong", // Luuk de Jong
      "Johan Bakayoko", // Johan Bakayoko
    ],null],
    149: ["4-3-3", [
      "Benjamin van Leer", // Benjamin van Leer
      "Ard van Peppen", // Ard van Peppen
      "Danilo Pereira", // Danilo Pereira
      "Adil Auassar", // Adil Auassar
      "Henk Dijkhuizen", // Henk Dijkhuizen
      "Mitchell Donald", // Mitchell Donald
      "Anouar Kali", // Anouar Kali
      "Tom Van Hyfte", // Tom Van Hyfte
      "Kristoffer Peterson", // Kristoffer Peterson
      "Dani Schahin", // Dani Schahin
      "Guus Hupperts", // Guus Hupperts
    ],null],
    151: ["4-3-3", [
      "Nick Olij", // Nick Olij
      "Mica Pinto", // Mica Pinto
      "Bart Vriends", // Bart Vriends
      "Dirk Abels", // Dirk Abels
      "Denzel Dumfries", // Denzel Dumfries
      "Abdou Harroui", // Abdou Harroui
      "Joshua Kitolano", // Joshua Kitolano
      "Jonathan de Guzman", // Jonathan de Guzman
      "Shunsuke Mito", // Shunsuke Mito
      "Tobias Lauritsen", // Tobias Lauritsen
      "Mitchell van Bergen", // Mitchell van Bergen
    ],null],
    152: ["4-2-3-1", [
      "L. Unnerstall", // L. Unnerstall
      "G. Smal", // G. Smal
      "Bruno Uvini", // Bruno Uvini
      "R. Propper", // R. Propper
      "J. Brenet", // J. Brenet
      "M. Sadilek", // M. Sadilek
      "F. Gutierrez", // F. Gutierrez
      "O. Assaidi", // O. Assaidi
      "Javier Espinosa", // Javier Espinosa
      "Aitor", // Aitor
      "L. Castaignos", // L. Castaignos
    ],null],
    153: ["4-3-3", [
      "Vasilios Barkas", // Vasilios Barkas
      "Souffian El Karouani", // Souffian El Karouani
      "Willem Janssen", // Willem Janssen
      "Mike van der Hoorn", // Mike van der Hoorn
      "Mark van der Maarel", // Mark van der Maarel
      "Yassin Ayoub", // Yassin Ayoub
      "Sofyan Amrabat", // Sofyan Amrabat
      "Adam Maher", // Adam Maher
      "Othmane Boussaid", // Othmane Boussaid
      "Sebastien Haller", // Sebastien Haller
      "Gyrano Kerk", // Gyrano Kerk
    ],null],
    155: ["4-3-3", [
      "Etienne Vaessen", // Etienne Vaessen
      "Thierry Lutonda", // Thierry Lutonda
      "Jurien Gaari", // Jurien Gaari
      "Shawn Adewoye", // Shawn Adewoye
      "Said Bakari", // Said Bakari
      "Yassin Oukili", // Yassin Oukili
      "Vurnon Anita", // Vurnon Anita
      "Tijjani Reijnders", // Tijjani Reijnders
      "Chris Lokesa", // Chris Lokesa
      "Michiel Kramer", // Michiel Kramer
      "Florian Jozefzoon", // Florian Jozefzoon
    ],null],
    156: ["3-4-3", [
      "T. Wellenreuther", // T. Wellenreuther
      "S. Holmen", // S. Holmen
      "J. Peters", // J. Peters
      "Joao Queiros", // Joao Queiros
      "D. Tshimanga", // D. Tshimanga
      "Pol Llonch", // Pol Llonch
      "B. Rienstra", // B. Rienstra
      "P. van Anholt", // P. van Anholt
      "D. Avdijaj", // D. Avdijaj
      "Fran Sol", // Fran Sol
      "A. Ozbiliz", // A. Ozbiliz
    ],null],
    165: ["4-2-3-1", [
      "Alban Lafont", // Alban Lafont
      "Quentin Merlin", // Quentin Merlin
      "Diego Carlos", // Diego Carlos
      "Nicolas Pallois", // Nicolas Pallois
      "Leo Dubois", // Leo Dubois
      "Pedro Chirivella", // Pedro Chirivella
      "Valentin Rongier", // Valentin Rongier
      "Moses Simon", // Moses Simon
      "Florent Mollet", // Florent Mollet
      "Ludovic Blas", // Ludovic Blas
      "Randal Kolo Muani", // Randal Kolo Muani
    ],null],
    166: ["4-3-3", [
      "Leo Jardim", // Leo Jardim
      "Ismaily", // Ismaily
      "Tiago Djalo", // Tiago Djalo
      "Jose Fonte", // Jose Fonte
      "Tiago Santos", // Tiago Santos
      "Renato Sanches", // Renato Sanches
      "Xeka", // Xeka
      "Thiago Mendes", // Thiago Mendes
      "Luiz Araujo", // Luiz Araujo
      "Rafael Leao", // Rafael Leao
      "Rony Lopes", // Rony Lopes
    ],null],
    169: ["4-3-3", [
      "Benoit Costil", // Benoit Costil
      "Adrien Truffert", // Adrien Truffert
      "Nayef Aguerd", // Nayef Aguerd
      "Arthur Theate", // Arthur Theate
      "Hamari Traore", // Hamari Traore
      "Benjamin Bourigeaud", // Benjamin Bourigeaud
      "Benjamin Andre", // Benjamin Andre
      "Eduardo Camavinga", // Eduardo Camavinga
      "Martin Terrier", // Martin Terrier
      "Amine Gouiri", // Amine Gouiri
      "Desire Doue", // Desire Doue
    ],null],
    170: ["3-4-3", [
      "G. Gallon", // G. Gallon
      "Rincon", // Rincon
      "O. Vizcarrondo", // O. Vizcarrondo
      "Y. Salmier", // Y. Salmier
      "Abdu Conte", // Abdu Conte
      "Metinho", // Metinho
      "R. Kouame", // R. Kouame
      "O. El Hajjam", // O. El Hajjam
      "Gerson Rodrigues", // Gerson Rodrigues
      "Mama Balde", // Mama Balde
      "Rony Lopes", // Rony Lopes
    ],null],
    171: ["4-3-3", [
      "R. Salin", // R. Salin
      "Marcal", // Marcal
      "Philipe Sampaio", // Philipe Sampaio
      "C. Kerbrat", // C. Kerbrat
      "J. Ikoko", // J. Ikoko
      "L. Blas", // L. Blas
      "A. Romao", // A. Romao
      "E. Didot", // E. Didot
      "M. Coco", // M. Coco
      "J. Briand", // J. Briand
      "Y. Salibur", // Y. Salibur
    ],null],
    172: ["5-4-1", [
      "Donovan Leon", // Donovan Leon
      "Gideon Mensah", // Gideon Mensah
      "Sinaly Diomande", // Sinaly Diomande
      "Jubal", // Jubal
      "Clement Akpa", // Clement Akpa
      "Ki-Jana Hoever", // Ki-Jana Hoever
      "Hamed Traore", // Hamed Traore
      "Elisha Owusu", // Elisha Owusu
      "Kevin Danois", // Kevin Danois
      "Gaetan Perrin", // Gaetan Perrin
      "Lassine Sinayoko", // Lassine Sinayoko
    ],null],
    174: ["4-2-3-1", [
      "Danijel Subasic", // Danijel Subasic
      "Caio Henrique", // Caio Henrique
      "Kamil Glik", // Kamil Glik
      "Axel Disasi", // Axel Disasi
      "Djibril Sidibe", // Djibril Sidibe
      "Aurelien Tchouameni", // Aurelien Tchouameni
      "Youri Tielemans", // Youri Tielemans
      "Takumi Minamino", // Takumi Minamino
      "Bernardo Silva", // Bernardo Silva
      "Maghnes Akliouche", // Maghnes Akliouche
      "Wissam Ben Yedder", // Wissam Ben Yedder
    ],null],
    175: ["3-4-2-1", [
      "Brice Samba", // Brice Samba
      "Facundo Medina", // Facundo Medina
      "Kevin Danso", // Kevin Danso
      "Jonathan Gradit", // Jonathan Gradit
      "Deiver Machado", // Deiver Machado
      "Cheick Doucoure", // Cheick Doucoure
      "Seko Fofana", // Seko Fofana
      "Przemyslaw Frankowski", // Przemyslaw Frankowski
      "David Da Costa", // David Da Costa
      "Wesley Said", // Wesley Said
      "Florian Sotoca", // Florian Sotoca
    ],["GK","CB","CB","CB","LB","DM","CM","RB","AM","FW","ST"]],
    177: ["4-2-3-1", [
      "Alexandre Oukidja", // Alexandre Oukidja
      "Matthieu Udol", // Matthieu Udol
      "Dylan Bronn", // Dylan Bronn
      "Jean-Philippe Gbamin", // Jean-Philippe Gbamin
      "Fabien Centonze", // Fabien Centonze
      "Habib Maiga", // Habib Maiga
      "Pape Matar Sarr", // Pape Matar Sarr
      "Opa Nguette", // Opa Nguette
      "Farid Boulaya", // Farid Boulaya
      "Ismaila Sarr", // Ismaila Sarr
      "Habib Diallo", // Habib Diallo
    ],null],
    178: ["4-2-3-1", [
      "Stephane Ruffier", // Stephane Ruffier
      "Franck Tabanou", // Franck Tabanou
      "Loic Perrin", // Loic Perrin
      "William Saliba", // William Saliba
      "Francois Clerc", // Francois Clerc
      "Fabien Lemoine", // Fabien Lemoine
      "Mahdi Camara", // Mahdi Camara
      "Wahbi Khazri", // Wahbi Khazri
      "Remy Cabella", // Remy Cabella
      "Arnaud Nordin", // Arnaud Nordin
      "Romain Hamouma", // Romain Hamouma
    ],null],
    179: ["4-2-3-1", [
      "Guillaume Restes", // Guillaume Restes
      "Issiaga Sylla", // Issiaga Sylla
      "Issa Diop", // Issa Diop
      "Rasmus Nicolaisen", // Rasmus Nicolaisen
      "Serge Aurier", // Serge Aurier
      "Ibrahim Sangare", // Ibrahim Sangare
      "Etienne Didot", // Etienne Didot
      "Yann Gboho", // Yann Gboho
      "Oscar Trejo", // Oscar Trejo
      "Zakaria Aboukhlal", // Zakaria Aboukhlal
      "Wissam Ben Yedder", // Wissam Ben Yedder
    ],null],
    180: ["4-3-3", [
      "M. Sels", // M. Sels
      "A. Caci", // A. Caci
      "A. Djiku", // A. Djiku
      "G. Nyamsi", // G. Nyamsi
      "K. Lala", // K. Lala
      "A. Thomasson", // A. Thomasson
      "S. Prcic", // S. Prcic
      "J. Martin", // J. Martin
      "K. Zohi", // K. Zohi
      "Nuno da Costa", // Nuno da Costa
      "M. Waris", // M. Waris
    ],null],
    182: ["3-4-3", [
      "K. Kronholm", // K. Kronholm
      "Joao Meira", // Joao Meira
      "R. Czichos", // R. Czichos
      "J. Kappelhof", // J. Kappelhof
      "B. Vincent", // B. Vincent
      "G. Gimenez", // G. Gimenez
      "B. Schweinsteiger", // B. Schweinsteiger
      "A. Souquet", // A. Souquet
      "A. Katai", // A. Katai
      "N. Nikolic", // N. Nikolic
      "P. Frankowski", // P. Frankowski
    ],null],
    183: ["3-4-2-1", [
      "E. Room", // E. Room
      "J. Williams", // J. Williams
      "E. Pogatetz", // E. Pogatetz
      "M. Degenek", // M. Degenek
      "M. Valenzuela", // M. Valenzuela
      "Artur", // Artur
      "D. Nagbe", // D. Nagbe
      "H. Afful", // H. Afful
      "L. Zelarayan", // L. Zelarayan
      "F. Higuain", // F. Higuain
      "Cucho Hernandez", // Cucho Hernandez
    ],null],
    184: ["4-3-3", [
      "T. Howard", // T. Howard
      "E. Castillo", // E. Castillo
      "A. Maxso", // A. Maxso
      "A. Sjoberg", // A. Sjoberg
      "K. Rosenberry", // K. Rosenberry
      "Marcelo Sarvas", // Marcelo Sarvas
      "Jose Mari", // Jose Mari
      "K. Acosta", // K. Acosta
      "S. Gashi", // S. Gashi
      "Rafael Navarro", // Rafael Navarro
      "Yaya Toure", // Yaya Toure
    ],null],
    185: ["4-3-3", [
      "M. Paes", // M. Paes
      "Marquinhos Pedroso", // Marquinhos Pedroso
      "Bressan", // Bressan
      "M. Hedges", // M. Hedges
      "Nanu", // Nanu
      "Illarramendi", // Illarramendi
      "Thiago Santos", // Thiago Santos
      "B. Acosta", // B. Acosta
      "A. Velasco", // A. Velasco
      "Jesus Jimenez", // Jesus Jimenez
      "M. Barrios", // M. Barrios
    ],null],
    186: ["4-3-3", [
      "T. Melia", // T. Melia
      "Luis Martins", // Luis Martins
      "Nuno Andre Coelho", // Nuno Andre Coelho
      "Fontas", // Fontas
      "C. Myers", // C. Myers
      "F. Gutierrez", // F. Gutierrez
      "Ilie Sanchez", // Ilie Sanchez
      "B. Feilhaber", // B. Feilhaber
      "D. Salloi", // D. Salloi
      "A. Pulido", // A. Pulido
      "Gerso", // Gerso
    ],null],
    187: ["3-4-3", [
      "J. Penedo", // J. Penedo
      "J. Van Damme", // J. Van Damme
      "G. Gonzalez", // G. Gonzalez
      "O. Gonzalez", // O. Gonzalez
      "A. Cole", // A. Cole
      "Riqui Puig", // Riqui Puig
      "S. Gerrard", // S. Gerrard
      "Calegari", // Calegari
      "C. Pavon", // C. Pavon
      "Z. Ibrahimovic", // Z. Ibrahimovic
      "R. Alessandrini", // R. Alessandrini
    ],["GK","CB","CB","CB","LB","CM","CM","RB","LW","ST","RW"]],
    191: ["3-4-3", [
      "Daniel", // Daniel
      "G. Kashia", // G. Kashia
      "Rodrigues", // Rodrigues
      "F. Jungwirth", // F. Jungwirth
      "M. Trauco", // M. Trauco
      "C. Gruezo", // C. Gruezo
      "Jamiro Monteiro", // Jamiro Monteiro
      "Akapo", // Akapo
      "J. Hyka", // J. Hyka
      "I. Emeghara", // I. Emeghara
      "Yannick Djalo", // Yannick Djalo
    ],null],
    193: ["4-4-2", [
      "B. Hamid", // B. Hamid
      "Marquinhos Pedroso", // Marquinhos Pedroso
      "S. Birnbaum", // S. Birnbaum
      "A. Najar", // A. Najar
      "L. Jara", // L. Jara
      "L. Rodriguez", // L. Rodriguez
      "R. Canouse", // R. Canouse
      "M. Klich", // M. Klich
      "J. Gressel", // J. Gressel
      "W. Rooney", // W. Rooney
      "O. Kamara", // O. Kamara
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    203: ["4-3-3", [
      "Guillermo Ochoa", // Guillermo Ochoa
      "Jesus Gallardo", // Jesus Gallardo
      "Hector Moreno", // Hector Moreno
      "Cesar Montes", // Cesar Montes
      "Miguel Layun", // Miguel Layun
      "Hector Herrera", // Hector Herrera
      "Edson Alvarez", // Edson Alvarez
      "Andres Guardado", // Andres Guardado
      "Hirving Lozano", // Hirving Lozano
      "Santiago Gimenez", // Santiago Gimenez
      "Carlos Vela", // Carlos Vela
    ],null],
    204: ["4-3-1-2", [
      "Carlos Lampe", // Carlos Lampe
      "Marcelo Timoran", // Marcelo Timoran
      "Jose Sagredo", // Jose Sagredo
      "Luis Haquin", // Luis Haquin
      "Diego Medina", // Diego Medina
      "Gabriel Villamil", // Gabriel Villamil
      "Hector Cuellar", // Hector Cuellar
      "Moises Villarroel", // Moises Villarroel
      "Ramiro Vaca", // Ramiro Vaca
      "Carmelo Algaranaz", // Carmelo Algaranaz
      "Victor Abrego", // Victor Abrego
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","ST","ST"]],
    206: ["4-4-2", [
      "Milan Borjan", // Milan Borjan
      "Alphonso Davies", // Alphonso Davies
      "Kamal Miller", // Kamal Miller
      "Steven Vitoria", // Steven Vitoria
      "Richie Laryea", // Richie Laryea
      "Liam Millar", // Liam Millar
      "Atiba Hutchinson", // Atiba Hutchinson
      "Stephen Eustaquio", // Stephen Eustaquio
      "Tajon Buchanan", // Tajon Buchanan
      "Jonathan David", // Jonathan David
      "Cyle Larin", // Cyle Larin
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    207: ["4-2-3-1", [
      "Claudio Bravo", // Claudio Bravo
      "Jean Beausejour", // Jean Beausejour
      "Gonzalo Jara", // Gonzalo Jara
      "Guillermo Maripan", // Guillermo Maripan
      "Mauricio Isla", // Mauricio Isla
      "Marcelo Diaz", // Marcelo Diaz
      "Arturo Vidal", // Arturo Vidal
      "Mark Gonzalez", // Mark Gonzalez
      "Javier Altamirano", // Javier Altamirano
      "Dario Osorio", // Dario Osorio
      "Eduardo Vargas", // Eduardo Vargas
    ],null],
    208: ["4-2-3-1", [
      "David Ospina", // David Ospina
      "Pablo Armero", // Pablo Armero
      "Davinson Sanchez", // Davinson Sanchez
      "Yerry Mina", // Yerry Mina
      "Santiago Arias", // Santiago Arias
      "Jefferson Lerma", // Jefferson Lerma
      "Gustavo Puerta", // Gustavo Puerta
      "Jose Izquierdo", // Jose Izquierdo
      "James Rodriguez", // James Rodriguez
      "Juan Cuadrado", // Juan Cuadrado
      "Radamel Falcao", // Radamel Falcao
    ],null],
    209: ["5-3-2", [
      "Hernan Galindez", // Hernan Galindez
      "Pervis Estupinan", // Pervis Estupinan
      "Piero Hincapie", // Piero Hincapie
      "Willian Pacho", // Willian Pacho
      "Felix Torres", // Felix Torres
      "Antonio Valencia", // Antonio Valencia
      "Christian Noboa", // Christian Noboa
      "Moises Caicedo", // Moises Caicedo
      "Jose Cifuentes", // Jose Cifuentes
      "John Yeboah", // John Yeboah
      "Enner Valencia", // Enner Valencia
    ],null],
    210: ["4-2-3-1", [
      "Justo Villar", // Justo Villar
      "Alexandro Maidana", // Alexandro Maidana
      "Fabian Balbuena", // Fabian Balbuena
      "Omar Alderete", // Omar Alderete
      "Juan Jose Caceres", // Juan Jose Caceres
      "Cristian Riveros", // Cristian Riveros
      "Damian Bobadilla", // Damian Bobadilla
      "Matias Galarza", // Matias Galarza
      "Julio Enciso", // Julio Enciso
      "Miguel Almiron", // Miguel Almiron
      "Roque Santa Cruz", // Roque Santa Cruz
    ],null],
    211: ["5-3-2", [
      "Pedro Gallese", // Pedro Gallese
      "Miguel Trauco", // Miguel Trauco
      "Carlos Zambrano", // Carlos Zambrano
      "Anderson Santamaria", // Anderson Santamaria
      "Luis Abram", // Luis Abram
      "Luis Advincula", // Luis Advincula
      "Yoshimar Yotun", // Yoshimar Yotun
      "Renato Tapia", // Renato Tapia
      "Andre Carrillo", // Andre Carrillo
      "Paolo Guerrero", // Paolo Guerrero
      "Edison Flores", // Edison Flores
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    212: ["4-1-4-1", [
      "Fernando Muslera", // Fernando Muslera
      "Mathias Olivera", // Mathias Olivera
      "Diego Godin", // Diego Godin
      "Jose Maria Gimenez", // Jose Maria Gimenez
      "Guillermo Varela", // Guillermo Varela
      "Rodrigo Bentancur", // Rodrigo Bentancur
      "Brian Rodriguez", // Brian Rodriguez
      "Federico Valverde", // Federico Valverde
      "Matias Vecino", // Matias Vecino
      "Nahitan Nandez", // Nahitan Nandez
      "Darwin Nunez", // Darwin Nunez
    ],null],
    213: ["5-4-1", [
      "Jose Contreras", // Jose Contreras
      "Luis Balbo", // Luis Balbo
      "Wilker Angel", // Wilker Angel
      "Jhon Chancellor", // Jhon Chancellor
      "Christian Makoun", // Christian Makoun
      "Roberto Rosales", // Roberto Rosales
      "Yeferson Soteldo", // Yeferson Soteldo
      "Tomas Rincon", // Tomas Rincon
      "Yangel Herrera", // Yangel Herrera
      "Jhon Murillo", // Jhon Murillo
      "Salomon Rondon", // Salomon Rondon
    ],null],
    214: ["3-4-1-2", [
      "Keylor Navas", // Keylor Navas
      "Kendall Waston", // Kendall Waston
      "Francisco Calvo", // Francisco Calvo
      "Oscar Duarte", // Oscar Duarte
      "Joseph Mora", // Joseph Mora
      "Orlando Galo", // Orlando Galo
      "Celso Borges", // Celso Borges
      "Cristian Gamboa", // Cristian Gamboa
      "Bryan Ruiz", // Bryan Ruiz
      "Joel Campbell", // Joel Campbell
      "Anthony Contreras", // Anthony Contreras
    ],null],
    215: ["4-2-3-1", [
      "Edrick Menjivar", // Edrick Menjivar
      "Maynor Figueroa", // Maynor Figueroa
      "Brayan Beckeles", // Brayan Beckeles
      "Luis Vega", // Luis Vega
      "Andy Najar", // Andy Najar
      "Wilson Palacios", // Wilson Palacios
      "Roger Espinoza", // Roger Espinoza
      "Carlos Mejia", // Carlos Mejia
      "Alexander Lopez", // Alexander Lopez
      "Edwin Rodriguez", // Edwin Rodriguez
      "Jorge Benguche", // Jorge Benguche
    ],null],
    216: ["4-3-3", [
      "J. Hernandez", // J. Hernandez
      "J. Angulo", // J. Angulo
      "L. Jimenez", // L. Jimenez
      "W. Kannemann", // W. Kannemann
      "J. Abella", // J. Abella
      "A. Gonzalez", // A. Gonzalez
      "L. Reyes", // L. Reyes
      "R. Salinas", // R. Salinas
      "A. Andrade", // A. Andrade
      "J. Furch", // J. Furch
      "R. Ibarra", // R. Ibarra
    ],null],
    218: ["3-4-2-1", [
      "J. Corona", // J. Corona
      "P. Aguilar", // P. Aguilar
      "E. Roco", // E. Roco
      "I. Lichnovsky", // I. Lichnovsky
      "A. Aldrete", // A. Aldrete
      "Stephen Eustaquio", // Stephen Eustaquio
      "F. Belluschi", // F. Belluschi
      "J. Garcia", // J. Garcia
      "Victor Vazquez", // Victor Vazquez
      "G. Fernandez", // G. Fernandez
      "J. Rodriguez", // J. Rodriguez
    ],null],
    219: ["4-2-3-1", [
      "J. Rodriguez", // J. Rodriguez
      "M. Ponce", // M. Ponce
      "H. Mier", // H. Mier
      "J. Pereira", // J. Pereira
      "J. Sanchez", // J. Sanchez
      "J. Vazquez", // J. Vazquez
      "E. Torres", // E. Torres
      "U. Antuna", // U. Antuna
      "M. Fabian", // M. Fabian
      "I. Brizuela", // I. Brizuela
      "J. Macias", // J. Macias
    ],null],
    220: ["4-2-3-1", [
      "E. Andrada", // E. Andrada
      "L. Vangioni", // L. Vangioni
      "J. Basanta", // J. Basanta
      "H. Moreno", // H. Moreno
      "M. Layun", // M. Layun
      "C. Ortiz", // C. Ortiz
      "C. Rodriguez", // C. Rodriguez
      "Lucas Ocampos", // Lucas Ocampos
      "R. Pizarro", // R. Pizarro
      "C. Sanchez", // C. Sanchez
      "R. Funes Mori", // R. Funes Mori
    ],null],
    222: ["4-4-2", [
      "Tiago Volpi", // Tiago Volpi
      "M. Samudio", // M. Samudio
      "J. Forlin", // J. Forlin
      "J. Velazquez", // J. Velazquez
      "G. Corral", // G. Corral
      "F. Castillo", // F. Castillo
      "J. Guemez", // J. Guemez
      "K. Balanta", // K. Balanta
      "Danilinho", // Danilinho
      "Everaldo", // Everaldo
      "J. Dos Santos", // J. Dos Santos
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    223: ["4-3-3", [
      "A. Talavera", // A. Talavera
      "C. Borja", // C. Borja
      "J. Maidana", // J. Maidana
      "S. Garcia", // S. Garcia
      "R. Lopez", // R. Lopez
      "J. Mendez", // J. Mendez
      "A. Rios", // A. Rios
      "P. Gonzalez", // P. Gonzalez
      "Diego Rigonato", // Diego Rigonato
      "E. Gigliotti", // E. Gigliotti
      "R. Sambueza", // R. Sambueza
    ],null],
    227: ["4-2-3-1", [
      "G. Ochoa", // G. Ochoa
      "L. Fuentes", // L. Fuentes
      "P. Goltz", // P. Goltz
      "S. Caceres", // S. Caceres
      "P. Aguilar", // P. Aguilar
      "G. Rodriguez", // G. Rodriguez
      "M. Uribe", // M. Uribe
      "R. Sambueza", // R. Sambueza
      "G. dos Santos", // G. dos Santos
      "R. Ibarra", // R. Ibarra
      "R. Martinez", // R. Martinez
    ],null],
    228: ["3-4-3", [
      "R. Cota", // R. Cota
      "W. Tesillo", // W. Tesillo
      "G. Burdisso", // G. Burdisso
      "S. Barreiro", // S. Barreiro
      "J. Cornejo", // J. Cornejo
      "Derley", // Derley
      "L. Montes", // L. Montes
      "F. Navarro", // F. Navarro
      "J. Meneses", // J. Meneses
      "J. Campbell", // J. Campbell
      "E. Hernandez", // E. Hernandez
    ],null],
    229: ["4-3-3", [
      "M. Barovero", // M. Barovero
      "A. Oliveros", // A. Oliveros
      "L. Hernandez", // L. Hernandez
      "Unai Bilbao", // Unai Bilbao
      "J. Gonzalez", // J. Gonzalez
      "M. Fernandez", // M. Fernandez
      "M. Iturra", // M. Iturra
      "C. Baeza", // C. Baeza
      "B. Carvallo", // B. Carvallo
      "M. Quiroga", // M. Quiroga
      "E. Puch", // E. Puch
    ],null],
    231: ["4-1-4-1", [
      "N. Vikonis", // N. Vikonis
      "B. Angulo", // B. Angulo
      "R. Juarez", // R. Juarez
      "J. Segovia", // J. Segovia
      "A. Paganoni", // A. Paganoni
      "D. Guerrero", // D. Guerrero
      "D. Alvarez", // D. Alvarez
      "A. Chumacero", // A. Chumacero
      "P. Gonzalez", // P. Gonzalez
      "A. Acosta", // A. Acosta
      "L. Cavallini", // L. Cavallini
    ],null],
    232: ["4-2-3-1", [
      "N. Guzman", // N. Guzman
      "J. Duenas", // J. Duenas
      "T. Kolodziejczak", // T. Kolodziejczak
      "C. Salcedo", // C. Salcedo
      "L. Rodriguez", // L. Rodriguez
      "Rafael Carioca", // Rafael Carioca
      "J. Vigon", // J. Vigon
      "J. Aquino", // J. Aquino
      "E. Vargas", // E. Vargas
      "F. Thauvin", // F. Thauvin
      "A. Gignac", // A. Gignac
    ],null],
    233: ["4-3-3", [
      "A. Talavera", // A. Talavera
      "L. Fuentes", // L. Fuentes
      "G. Alcoba", // G. Alcoba
      "D. Veron", // D. Veron
      "A. Garcia", // A. Garcia
      "Abraham Gonzalez", // Abraham Gonzalez
      "Higor Meritao", // Higor Meritao
      "M. Diaz", // M. Diaz
      "Saul Berjon", // Saul Berjon
      "J. Dinenno", // J. Dinenno
      "J. Iturbe", // J. Iturbe
    ],null],
    234: ["4-2-3-1", [
      "R. Rey", // R. Rey
      "E. Garcia", // E. Garcia
      "M. Perez", // M. Perez
      "O. Murillo", // O. Murillo
      "R. Salinas", // R. Salinas
      "J. Hernandez", // J. Hernandez
      "E. Gutierrez", // E. Gutierrez
      "H. Lozano", // H. Lozano
      "E. Cardona", // E. Cardona
      "K. Honda", // K. Honda
      "F. Jara", // F. Jara
    ],null],
    235: ["3-4-3", [
      "I. Arboleda", // I. Arboleda
      "R. Civelli", // R. Civelli
      "S. Vittor", // S. Vittor
      "J. Rodriguez", // J. Rodriguez
      "C. Bravo", // C. Bravo
      "N. Domingo", // N. Domingo
      "B. Aleman", // B. Aleman
      "G. Bettini", // G. Bettini
      "N. Bertolo", // N. Bertolo
      "D. Cvitanich", // D. Cvitanich
      "J. Alvarez", // J. Alvarez
    ],null],
    236: ["4-4-2", [
      "A. Sanchez", // A. Sanchez
      "M. Arias", // M. Arias
      "A. Masuero", // A. Masuero
      "N. Sainz", // N. Sainz
      "M. Galarza", // M. Galarza
      "L. Prichoda", // L. Prichoda
      "D. Lemos", // D. Lemos
      "F. De la Fuente", // F. De la Fuente
      "A. Gagliardi", // A. Gagliardi
      "R. Lentini", // R. Lentini
      "M. Carrasco", // M. Carrasco
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    239: ["3-5-2", [
      "Vanja Milinkovic-Savic", // Vanja Milinkovic-Savic
      "Bremer", // Bremer
      "Emiliano Moretti", // Emiliano Moretti
      "Alessandro Buongiorno", // Alessandro Buongiorno
      "Cristian Ansaldi", // Cristian Ansaldi
      "Daniele Baselli", // Daniele Baselli
      "Samuele Ricci", // Samuele Ricci
      "Sasa Lukic", // Sasa Lukic
      "Matteo Darmian", // Matteo Darmian
      "Andrea Belotti", // Andrea Belotti
      "Ciro Immobile", // Ciro Immobile
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    243: ["4-2-3-1", [
      "Sergio Rico", // Sergio Rico
      "Sergio Escudero", // Sergio Escudero
      "Diego Carlos", // Diego Carlos
      "Clement Lenglet", // Clement Lenglet
      "Jules Kounde", // Jules Kounde
      "Steven Nzonzi", // Steven Nzonzi
      "Ivan Rakitic", // Ivan Rakitic
      "Lucas Ocampos", // Lucas Ocampos
      "Pablo Sarabia", // Pablo Sarabia
      "Jesus Navas", // Jesus Navas
      "Youssef En-Nesyri", // Youssef En-Nesyri
    ],null],
    244: ["4-2-3-1", [
      "Pau Lopez", // Pau Lopez
      "Miranda", // Miranda
      "Marc Bartra", // Marc Bartra
      "Jordi Amat", // Jordi Amat
      "Hector Bellerin", // Hector Bellerin
      "William Carvalho", // William Carvalho
      "A. Guardado", // A. Guardado
      "Ayoze Perez", // Ayoze Perez
      "Isco", // Isco
      "Joaquin", // Joaquin
      "Borja Iglesias", // Borja Iglesias
    ],null],
    245: ["4-2-3-1", [
      "Jacobo", // Jacobo
      "Nacho", // Nacho
      "Hugo Alvarez", // Hugo Alvarez
      "Jorge Saenz", // Jorge Saenz
      "Aitor Bunuel", // Aitor Bunuel
      "Luis Milla", // Luis Milla
      "Alex Corredera", // Alex Corredera
      "Paco Montanes", // Paco Montanes
      "Borja Lasso", // Borja Lasso
      "Roberto Lopez", // Roberto Lopez
      "Joselu", // Joselu
    ],null],
    247: ["4-2-3-1", [
      "Tomas Cerny", // Tomas Cerny
      "Callum Booth", // Callum Booth
      "Liam Lindsay", // Liam Lindsay
      "Conrad Balatoni", // Conrad Balatoni
      "Christie Elliott", // Christie Elliott
      "Sean Welsh", // Sean Welsh
      "Abdul Osman", // Abdul Osman
      "Declan McDaid", // Declan McDaid
      "Chris Erskine", // Chris Erskine
      "Steven Lawless", // Steven Lawless
      "Kris Doolan", // Kris Doolan
    ],null],
    248: ["4-4-2", [
      "Harry Stone", // Harry Stone
      "Scott McKenna", // Scott McKenna
      "Leon King", // Leon King
      "Jack Baird", // Jack Baird
      "Liam Smith", // Liam Smith
      "Declan McDaid", // Declan McDaid
      "Robbie Crawford", // Robbie Crawford
      "Cole McKinnon", // Cole McKinnon
      "Jay Henderson", // Jay Henderson
      "Cammy Smith", // Cammy Smith
      "Craig Moore", // Craig Moore
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    249: ["4-4-2", [
      "Ross Munro", // Ross Munro
      "Callum Booth", // Callum Booth
      "Ewan Wilson", // Ewan Wilson
      "Callum Crane", // Callum Crane
      "David Smith", // David Smith
      "Jordan Thompson", // Jordan Thompson
      "Shaun Byrne", // Shaun Byrne
      "Kyle Turner", // Kyle Turner
      "Adam King", // Adam King
      "Esmael Goncalves", // Esmael Goncalves
      "Ryan Hardie", // Ryan Hardie
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    250: ["3-5-2", [
      "Jak Alnwick", // Jak Alnwick
      "Alex Gogic", // Alex Gogic
      "Marc McAusland", // Marc McAusland
      "Joe Shaughnessy", // Joe Shaughnessy
      "Scott Tanser", // Scott Tanser
      "John McGinn", // John McGinn
      "Mark O'Hara", // Mark O'Hara
      "Kenny McLean", // Kenny McLean
      "Marcus Fraser", // Marcus Fraser
      "Steven Thompson", // Steven Thompson
      "Mikael Mandron", // Mikael Mandron
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    251: ["4-4-2", [
      "Ross Laidlaw", // Ross Laidlaw
      "George Harmon", // George Harmon
      "Scott Boyd", // Scott Boyd
      "Andrew Davies", // Andrew Davies
      "Marcus Fraser", // Marcus Fraser
      "Michael Gardyne", // Michael Gardyne
      "Jackson Irvine", // Jackson Irvine
      "Iain Vigurs", // Iain Vigurs
      "Richard Brittain", // Richard Brittain
      "Liam Boyce", // Liam Boyce
      "Jordan White", // Jordan White
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    252: ["4-4-2", [
      "Marc McCallum", // Marc McCallum
      "Aldin El-Zubaidi", // Aldin El-Zubaidi
      "Craig Watson", // Craig Watson
      "Dylan Smith", // Dylan Smith
      "Brooklyn Kabongolo", // Brooklyn Kabongolo
      "Scott Bitsindou", // Scott Bitsindou
      "Findlay Marshall", // Findlay Marshall
      "Scott Martin", // Scott Martin
      "Jacob MacIntyre", // Jacob MacIntyre
      "Simon Murray", // Simon Murray
      "Jack Hamilton", // Jack Hamilton
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    253: ["4-2-3-1", [
      "Owain Fon Williams", // Owain Fon Williams
      "Carl Tremarco", // Carl Tremarco
      "Ross Draper", // Ross Draper
      "Gary Warren", // Gary Warren
      "David Raven", // David Raven
      "Graeme Shinnie", // Graeme Shinnie
      "Greg Tansey", // Greg Tansey
      "Richie Foran", // Richie Foran
      "Andrew Shinnie", // Andrew Shinnie
      "Aaron Doran", // Aaron Doran
      "Billy McKay", // Billy McKay
    ],null],
    254: ["4-2-3-1", [
      "Scott Bain", // Scott Bain
      "Leon McCann", // Leon McCann
      "Liam Henderson", // Liam Henderson
      "Connor Allan", // Connor Allan
      "Filip Lissah", // Filip Lissah
      "Brad Spencer", // Brad Spencer
      "Dylan Tait", // Dylan Tait
      "Calvin Miller", // Calvin Miller
      "Finn Yeats", // Finn Yeats
      "Kyrell Wilson", // Kyrell Wilson
      "Barney Stewart", // Barney Stewart
    ],null],
    256: ["4-2-3-1", [
      "Craig Gordon", // Craig Gordon
      "Kieran Tierney", // Kieran Tierney
      "Virgil van Dijk", // Virgil van Dijk
      "Kristoffer Ajer", // Kristoffer Ajer
      "Mikael Lustig", // Mikael Lustig
      "Callum McGregor", // Callum McGregor
      "Scott Brown", // Scott Brown
      "Daizen Maeda", // Daizen Maeda
      "Kris Commons", // Kris Commons
      "James Forrest", // James Forrest
      "Odsonne Edouard", // Odsonne Edouard
    ],null],
    257: ["4-3-3", [
      "Allan McGregor", // Allan McGregor
      "Borna Barisic", // Borna Barisic
      "Connor Goldson", // Connor Goldson
      "Calvin Bassey", // Calvin Bassey
      "James Tavernier", // James Tavernier
      "Joe Aribo", // Joe Aribo
      "Nicolas Raskin", // Nicolas Raskin
      "Scott Arfield", // Scott Arfield
      "Ryan Kent", // Ryan Kent
      "Alfredo Morelos", // Alfredo Morelos
      "Daniel Candeias", // Daniel Candeias
    ],null],
    258: ["4-4-2", [
      "Ofir Marciano", // Ofir Marciano
      "Lewis Stevenson", // Lewis Stevenson
      "Paul Hanlon", // Paul Hanlon
      "Ryan Porteous", // Ryan Porteous
      "Chris Cadden", // Chris Cadden
      "Elie Youan", // Elie Youan
      "Joe Newell", // Joe Newell
      "John McGinn", // John McGinn
      "Paul Cairney", // Paul Cairney
      "Martin Boyle", // Martin Boyle
      "Christian Doidge", // Christian Doidge
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    259: ["4-2-3-1", [
      "Maksymilian Stryjek", // Maksymilian Stryjek
      "James Penrice", // James Penrice
      "Ayo Obileye", // Ayo Obileye
      "Jack Fitzwater", // Jack Fitzwater
      "Nicky Devlin", // Nicky Devlin
      "Marvin Bartley", // Marvin Bartley
      "Jason Holt", // Jason Holt
      "Cristian Montano", // Cristian Montano
      "Scott Pittman", // Scott Pittman
      "Steven Lawless", // Steven Lawless
      "Joel Nouble", // Joel Nouble
    ],null],
    260: ["4-4-2", [
      "Jamie MacDonald", // Jamie MacDonald
      "Greg Taylor", // Greg Taylor
      "Stuart Findlay", // Stuart Findlay
      "Lewis Mayo", // Lewis Mayo
      "Stephen O'Donnell", // Stephen O'Donnell
      "Jordan Jones", // Jordan Jones
      "Gary Dicker", // Gary Dicker
      "Alan Power", // Alan Power
      "Rory McKenzie", // Rory McKenzie
      "Kris Boyd", // Kris Boyd
      "Eamonn Brophy", // Eamonn Brophy
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    261: ["4-2-3-1", [
      "Scott Bain", // Scott Bain
      "Owen Beck", // Owen Beck
      "Kevin Holt", // Kevin Holt
      "Darren O'Dea", // Darren O'Dea
      "Cammy Kerr", // Cammy Kerr
      "Mark O'Hara", // Mark O'Hara
      "Paul McGowan", // Paul McGowan
      "Scott Tiffoney", // Scott Tiffoney
      "Gary Harkins", // Gary Harkins
      "Paul McMullan", // Paul McMullan
      "Greg Stewart", // Greg Stewart
    ],null],
    262: ["4-4-2", [
      "Craig Gordon", // Craig Gordon
      "Stephen Kingsley", // Stephen Kingsley
      "John Souttar", // John Souttar
      "Craig Halkett", // Craig Halkett
      "Michael Smith", // Michael Smith
      "Jamie Walker", // Jamie Walker
      "Beni Baningime", // Beni Baningime
      "Arnaud Djoum", // Arnaud Djoum
      "Don Cowie", // Don Cowie
      "Lawrence Shankland", // Lawrence Shankland
      "Callum Paterson", // Callum Paterson
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    263: ["4-2-3-1", [
      "Joe Lewis", // Joe Lewis
      "Jack MacKenzie", // Jack MacKenzie
      "Andy Considine", // Andy Considine
      "Mark Reynolds", // Mark Reynolds
      "Shay Logan", // Shay Logan
      "Graeme Shinnie", // Graeme Shinnie
      "Lewis Ferguson", // Lewis Ferguson
      "Niall McGinn", // Niall McGinn
      "James Maddison", // James Maddison
      "Jonny Hayes", // Jonny Hayes
      "Adam Rooney", // Adam Rooney
    ],null],
    264: ["4-2-3-1", [
      "Radoslaw Cierzniak", // Radoslaw Cierzniak
      "Andrew Robertson", // Andrew Robertson
      "Sean Dillon", // Sean Dillon
      "John Souttar", // John Souttar
      "Keith Watson", // Keith Watson
      "Paul Paton", // Paul Paton
      "John Rankin", // John Rankin
      "Gary Mackay-Steven", // Gary Mackay-Steven
      "Ryan Gauld", // Ryan Gauld
      "Ryan Dow", // Ryan Dow
      "Nadir Ciftci", // Nadir Ciftci
    ],null],
    266: ["4-4-2", [
      "Liam Kelly", // Liam Kelly
      "Stevie Hammell", // Stevie Hammell
      "Stephen McManus", // Stephen McManus
      "Bevis Mugabi", // Bevis Mugabi
      "Stephen O'Donnell", // Stephen O'Donnell
      "Marvin Johnson", // Marvin Johnson
      "Keith Lasley", // Keith Lasley
      "Allan Campbell", // Allan Campbell
      "Lionel Ainsworth", // Lionel Ainsworth
      "Scott McDonald", // Scott McDonald
      "Louis Moult", // Louis Moult
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    267: ["4-4-2", [
      "Alan Mannus", // Alan Mannus
      "Brian Easton", // Brian Easton
      "Steven Anderson", // Steven Anderson
      "Joe Shaughnessy", // Joe Shaughnessy
      "Dave Mackay", // Dave Mackay
      "Graham Carey", // Graham Carey
      "Liam Craig", // Liam Craig
      "Murray Davidson", // Murray Davidson
      "Michael O'Halloran", // Michael O'Halloran
      "Steven MacLean", // Steven MacLean
      "Stevie May", // Stevie May
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    268: ["4-4-2", [
      "Yann Sommer", // Yann Sommer
      "Oscar Wendt", // Oscar Wendt
      "Nico Elvedi", // Nico Elvedi
      "Matthias Ginter", // Matthias Ginter
      "Tony Jantschke", // Tony Jantschke
      "Fabian Johnson", // Fabian Johnson
      "Christoph Kramer", // Christoph Kramer
      "Florian Neuhaus", // Florian Neuhaus
      "Patrick Herrmann", // Patrick Herrmann
      "Alassane Plea", // Alassane Plea
      "Marcus Thuram", // Marcus Thuram
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    270: ["3-4-3", [
      "Nikola Vasilj", // Nikola Vasilj
      "Eric Smith", // Eric Smith
      "Hauke Wahl", // Hauke Wahl
      "Karol Mets", // Karol Mets
      "Louis Oppie", // Louis Oppie
      "Joel Chima Fujita", // Joel Chima Fujita
      "Jackson Irvine", // Jackson Irvine
      "Philipp Treu", // Philipp Treu
      "Mathias Pereira Lage", // Mathias Pereira Lage
      "Johannes Eggestein", // Johannes Eggestein
      "Morgan Guilavogui", // Morgan Guilavogui
    ],["GK","CB","CB","CB","LB","CM","CM","RB","LW","ST","RW"]],
    272: ["5-3-2", [
      "Y. Pele", // Y. Pele
      "A. Ndour", // A. Ndour
      "J. Mignot", // J. Mignot
      "Josema", // Josema
      "Rafa Paez", // Rafa Paez
      "Rafa Navarro", // Rafa Navarro
      "J. Ramare", // J. Ramare
      "J. Lopy", // J. Lopy
      "R. Pereira de Sa", // R. Pereira de Sa
      "F. Andriatsima", // F. Andriatsima
      "K. Toko Ekambi", // K. Toko Ekambi
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    273: ["4-4-2", [
      "Benjamin Lecomte", // Benjamin Lecomte
      "Raphael Guerreiro", // Raphael Guerreiro
      "Montassar Talbi", // Montassar Talbi
      "Lamine Kone", // Lamine Kone
      "Lamine Gassama", // Lamine Gassama
      "Armand Lauriente", // Armand Lauriente
      "Laurent Abergel", // Laurent Abergel
      "Enzo Le Fee", // Enzo Le Fee
      "Yann Jouffre", // Yann Jouffre
      "Terem Moffi", // Terem Moffi
      "Yoane Wissa", // Yoane Wissa
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    274: ["4-4-2", [
      "B. Lecomte", // B. Lecomte
      "J. Roussillon", // J. Roussillon
      "Hilton", // Hilton
      "Pedro Mendes", // Pedro Mendes
      "R. Aguilar", // R. Aguilar
      "S. Mavididi", // S. Mavididi
      "J. Ferri", // J. Ferri
      "M. Sanson", // M. Sanson
      "A. Nordin", // A. Nordin
      "A. Delort", // A. Delort
      "G. Laborde", // G. Laborde
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    279: ["4-2-3-1", [
      "P. Dahlberg", // P. Dahlberg
      "R. James", // R. James
      "A. Butler", // A. Butler
      "M. Baudry", // M. Baudry
      "K. Knoyle", // K. Knoyle
      "B. Whiteman", // B. Whiteman
      "A. Crawford", // A. Crawford
      "T. Rowe", // T. Rowe
      "J. Coppinger", // J. Coppinger
      "J. Taylor", // J. Taylor
      "J. Marquis", // J. Marquis
    ],null],
    280: ["3-5-2", [
      "J. Stephens", // J. Stephens
      "Ricardo Santos", // Ricardo Santos
      "B. Dembele", // B. Dembele
      "M. Nelson", // M. Nelson
      "E. Johnson", // E. Johnson
      "Ruben Bover", // Ruben Bover
      "S. Togwell", // S. Togwell
      "R. Watson", // R. Watson
      "R. Brindley", // R. Brindley
      "A. McLean", // A. McLean
      "J. Akinde", // J. Akinde
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    282: ["4-2-3-1", [
      "Robert Sanchez", // Robert Sanchez
      "J. Mills", // J. Mills
      "J. Moore-Taylor", // J. Moore-Taylor
      "F. Rawson", // F. Rawson
      "F. Dabo", // F. Dabo
      "D. Davis", // D. Davis
      "L. James", // L. James
      "J. Garrick", // J. Garrick
      "M. Peart-Harris", // M. Peart-Harris
      "K. McAllister", // K. McAllister
      "T. Deeney", // T. Deeney
    ],null],
    284: ["4-4-2", [
      "C. Weale", // C. Weale
      "R. Dickson", // R. Dickson
      "S. Nelson", // S. Nelson
      "S. Arthurworrey", // S. Arthurworrey
      "B. Moloney", // B. Moloney
      "O. Khan", // O. Khan
      "J. Bailey", // J. Bailey
      "J. Edwards", // J. Edwards
      "K. Dawson", // K. Dawson
      "I. McLeod", // I. McLeod
      "F. Zoko", // F. Zoko
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    285: ["4-4-2", [
      "T. Ashby-Hammond", // T. Ashby-Hammond
      "K. Ntlhe", // K. Ntlhe
      "S. Cuthbert", // S. Cuthbert
      "N. Thompson", // N. Thompson
      "L. James-Wildin", // L. James-Wildin
      "J. McAnuff", // J. McAnuff
      "H. Neal", // H. Neal
      "J. Smith", // J. Smith
      "C. Whelpdale", // C. Whelpdale
      "E. List", // E. List
      "J. Reid", // J. Reid
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    301: ["3-4-2-1", [
      "Thomas Kaminski", // Thomas Kaminski
      "Teden Mengi", // Teden Mengi
      "Reece Burke", // Reece Burke
      "Gabriel Osho", // Gabriel Osho
      "Ryan Giles", // Ryan Giles
      "Ross Barkley", // Ross Barkley
      "Albert Sambi Lokonga", // Albert Sambi Lokonga
      "Issa Kabore", // Issa Kabore
      "Tahith Chong", // Tahith Chong
      "Fred Onyedinma", // Fred Onyedinma
      "Carlton Morris", // Carlton Morris
    ],["GK","CB","CB","CB","LB","CM","CM","RB","AM","AM","ST"]],
    302: ["4-4-2", [
      "M. Marosi", // M. Marosi
      "J. Shipley", // J. Shipley
      "M. Sadler", // M. Sadler
      "C. Dunkley", // C. Dunkley
      "E. Bennett", // E. Bennett
      "Moha", // Moha
      "A. Grant", // A. Grant
      "L. Leahy", // L. Leahy
      "S. Whalley", // S. Whalley
      "S. Cosgrove", // S. Cosgrove
      "S. Morison", // S. Morison
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    303: ["4-2-3-1", [
      "Robert Sanchez", // Robert Sanchez
      "T. Kennedy", // T. Kennedy
      "D. Daniels", // D. Daniels
      "K. Keane", // K. Keane
      "J. Rafferty", // J. Rafferty
      "J. Ryan", // J. Ryan
      "D. Perkins", // D. Perkins
      "O. Rathbone", // O. Rathbone
      "C. Malley", // C. Malley
      "N. Mendez-Laing", // N. Mendez-Laing
      "S. Davies", // S. Davies
    ],null],
    304: ["4-4-2", [
      "C. Logan", // C. Logan
      "S. McLaughlin", // S. McLaughlin
      "A. Flint", // A. Flint
      "M. Preston", // M. Preston
      "J. Riley", // J. Riley
      "A. Potter", // A. Potter
      "L. Reed", // L. Reed
      "N. Bishop", // N. Bishop
      "P. Anderson", // P. Anderson
      "K. Hemmings", // K. Hemmings
      "N. Maynard", // N. Maynard
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    306: ["4-4-2", [
      "Allan McGregor", // Allan McGregor
      "Andrew Robertson", // Andrew Robertson
      "Harry Maguire", // Harry Maguire
      "Curtis Davies", // Curtis Davies
      "Ahmed Elmohamady", // Ahmed Elmohamady
      "Robbie Brady", // Robbie Brady
      "Tom Huddlestone", // Tom Huddlestone
      "David Meyler", // David Meyler
      "Jarrod Bowen", // Jarrod Bowen
      "Nikica Jelavic", // Nikica Jelavic
      "Abel Hernandez", // Abel Hernandez
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    307: ["3-5-2", [
      "M. Cooper", // M. Cooper
      "Pleguezuelo", // Pleguezuelo
      "D. Scarr", // D. Scarr
      "M. Gillesphey", // M. Gillesphey
      "C. Grant", // C. Grant
      "Panutche Camara", // Panutche Camara
      "J. Houghton", // J. Houghton
      "L. MacLeod", // L. MacLeod
      "J. Edwards", // J. Edwards
      "D. Goodwillie", // D. Goodwillie
      "R. Hardie", // R. Hardie
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    308: ["4-4-2", [
      "A. Jaakkola", // A. Jaakkola
      "L. Brown", // L. Brown
      "T. Lockyer", // T. Lockyer
      "J. Wilson", // J. Wilson
      "M. Little", // M. Little
      "K. Bennett", // K. Bennett
      "R. Woods", // R. Woods
      "C. Lines", // C. Lines
      "S. Sinclair", // S. Sinclair
      "J. Brown", // J. Brown
      "A. Collins", // A. Collins
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    309: ["4-2-3-1", [
      "A. Cisak", // A. Cisak
      "C. Wood", // C. Wood
      "T. Mezague", // T. Mezague
      "Y. Erichot", // Y. Erichot
      "T. James", // T. James
      "I. El Mizouni", // I. El Mizouni
      "R. Vincelot", // R. Vincelot
      "J. McAnuff", // J. McAnuff
      "G. Moncur", // G. Moncur
      "J. Graham", // J. Graham
      "J. Simpson", // J. Simpson
    ],null],
    310: ["4-4-2", [
      "D. Bentley", // D. Bentley
      "B. Coker", // B. Coker
      "A. Ferdinand", // A. Ferdinand
      "M. Turner", // M. Turner
      "J. Demetriou", // J. Demetriou
      "M. Kightly", // M. Kightly
      "R. Leonard", // R. Leonard
      "L. Hyam", // L. Hyam
      "S. McLaughlin", // S. McLaughlin
      "S. Cox", // S. Cox
      "M. Fortune", // M. Fortune
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    313: ["4-4-2", [
      "M. Gilks", // M. Gilks
      "C. Borthwick-Jackson", // C. Borthwick-Jackson
      "M. Wallace", // M. Wallace
      "R. McArdle", // R. McArdle
      "J. Clarke", // J. Clarke
      "J. Morris", // J. Morris
      "J. Perch", // J. Perch
      "F. Ojo", // F. Ojo
      "A. Gilliead", // A. Gilliead
      "L. Novak", // L. Novak
      "K. van Veen", // K. van Veen
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    314: ["4-2-3-1", [
      "A. Palmer", // A. Palmer
      "J. Robson", // J. Robson
      "J. Shackell", // J. Shackell
      "M. Bostwick", // M. Bostwick
      "S. Long", // S. Long
      "L. Bridcutt", // L. Bridcutt
      "E. Erhahon", // E. Erhahon
      "J. Grant", // J. Grant
      "J. Payne", // J. Payne
      "C. Maguire", // C. Maguire
      "T. Walker", // T. Walker
    ],null],
    315: ["4-4-2", [
      "S. Flinders", // S. Flinders
      "D. Tutonda", // D. Tutonda
      "K. Lowe", // K. Lowe
      "D. Winfield", // D. Winfield
      "E. Nolan", // E. Nolan
      "M. Coulson", // M. Coulson
      "L. Summerfield", // L. Summerfield
      "J. Berrett", // J. Berrett
      "J. Carson", // J. Carson
      "W. Fletcher", // W. Fletcher
      "R. Thompson", // R. Thompson
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    318: ["4-2-3-1", [
      "Lukasz Fabianski", // Lukasz Fabianski
      "Neil Taylor", // Neil Taylor
      "Ashley Williams", // Ashley Williams
      "Federico Fernandez", // Federico Fernandez
      "Angel Rangel", // Angel Rangel
      "Sung-yueng Ki", // Sung-yueng Ki
      "Jonjo Shelvey", // Jonjo Shelvey
      "Wayne Routledge", // Wayne Routledge
      "Gylfi Sigurdsson", // Gylfi Sigurdsson
      "Nathan Dyer", // Nathan Dyer
      "Wilfried Bony", // Wilfried Bony
    ],null],
    320: ["5-3-2", [
      "L. Southwood", // L. Southwood
      "C. Hussey", // C. Hussey
      "W. Boyle", // W. Boyle
      "L. Freestone", // L. Freestone
      "C. Davies", // C. Davies
      "S. Long", // S. Long
      "J. Taylor", // J. Taylor
      "E. Bonds", // E. Bonds
      "L. Sercombe", // L. Sercombe
      "A. May", // A. May
      "K. Vassell", // K. Vassell
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    322: ["4-3-3", [
      "J. Andresson", // J. Andresson
      "J. Armer", // J. Armer
      "S. Brisley", // S. Brisley
      "P. Huntington", // P. Huntington
      "K. Mellor", // K. Mellor
      "O. Moxon", // O. Moxon
      "C. Guy", // C. Guy
      "D. Furman", // D. Furman
      "M. Jones", // M. Jones
      "S. Maguire", // S. Maguire
      "J. Gibson", // J. Gibson
    ],null],
    323: ["4-4-2", [
      "S. Flinders", // S. Flinders
      "J. Carroll", // J. Carroll
      "R. Jones", // R. Jones
      "M. Bates", // M. Bates
      "S. Parnaby", // S. Parnaby
      "N. Thomas", // N. Thomas
      "N. Featherstone", // N. Featherstone
      "M. Woods", // M. Woods
      "J. Hastie", // J. Hastie
      "L. Alessandra", // L. Alessandra
      "B. Paynter", // B. Paynter
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    324: ["4-4-2", [
      "J. Blackman", // J. Blackman
      "D. Mitchell", // D. Mitchell
      "T. Parkes", // T. Parkes
      "T. Archibald-Henville", // T. Archibald-Henville
      "R. Williams", // R. Williams
      "N. Law", // N. Law
      "J. Tillson", // J. Tillson
      "L. James", // L. James
      "J. Grant", // J. Grant
      "J. Brown", // J. Brown
      "J. Stockley", // J. Stockley
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    331: ["4-2-3-1", [
      "Bart Verbruggen", // Bart Verbruggen
      "Pervis Estupinan", // Pervis Estupinan
      "Lewis Dunk", // Lewis Dunk
      "Jan Paul van Hecke", // Jan Paul van Hecke
      "Joel Veltman", // Joel Veltman
      "Moises Caicedo", // Moises Caicedo
      "Pascal Gro", // Pascal Gro
      "Kaoru Mitoma", // Kaoru Mitoma
      "Adam Lallana", // Adam Lallana
      "Solly March", // Solly March
      "Danny Welbeck", // Danny Welbeck
    ],null],
    332: ["4-4-2", [
      "J. Placide", // J. Placide
      "J. Mills", // J. Mills
      "D. Wheater", // D. Wheater
      "P. Clarke", // P. Clarke
      "B. Wilson", // B. Wilson
      "Q. Menig", // Q. Menig
      "C. Missilou", // C. Missilou
      "J. Byrne", // J. Byrne
      "D. Bahamboula", // D. Bahamboula
      "B. McKay", // B. McKay
      "Urko Vera", // Urko Vera
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    333: ["4-2-3-1", [
      "D. Bentley", // D. Bentley
      "J. Dasilva", // J. Dasilva
      "A. Flint", // A. Flint
      "R. Dickie", // R. Dickie
      "E. Pisano", // E. Pisano
      "A. Nagy", // A. Nagy
      "J. Brownhill", // J. Brownhill
      "C. O'Dowda", // C. O'Dowda
      "L. Tomlin", // L. Tomlin
      "N. Eliasson", // N. Eliasson
      "A. Weimann", // A. Weimann
    ],null],
    334: ["4-4-2", [
      "Rob Green", // Rob Green
      "Armand Traore", // Armand Traore
      "Rio Ferdinand", // Rio Ferdinand
      "Nedum Onuoha", // Nedum Onuoha
      "Bosingwa", // Bosingwa
      "Junior Hoilett", // Junior Hoilett
      "Stephane Mbia", // Stephane Mbia
      "Adel Taarabt", // Adel Taarabt
      "Shaun Wright-Phillips", // Shaun Wright-Phillips
      "Charlie Austin", // Charlie Austin
      "Bobby Zamora", // Bobby Zamora
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    335: ["4-2-3-1", [
      "Jonas Lossl", // Jonas Lossl
      "Chris Lowe", // Chris Lowe
      "Christopher Schindler", // Christopher Schindler
      "Terence Kongolo", // Terence Kongolo
      "Erik Durm", // Erik Durm
      "Jon Gorenc Stankovic", // Jon Gorenc Stankovic
      "Aaron Mooy", // Aaron Mooy
      "Rajiv van La Parra", // Rajiv van La Parra
      "Alex Pritchard", // Alex Pritchard
      "Florent Hadergjonaj", // Florent Hadergjonaj
      "Steve Mounie", // Steve Mounie
    ],null],
    336: ["4-2-3-1", [
      "Asmir Begovic", // Asmir Begovic
      "Konstantinos Stafylidis", // Konstantinos Stafylidis
      "Ryan Shawcross", // Ryan Shawcross
      "Erik Pieters", // Erik Pieters
      "Glen Johnson", // Glen Johnson
      "Steven Nzonzi", // Steven Nzonzi
      "Charlie Adam", // Charlie Adam
      "Matthew Etherington", // Matthew Etherington
      "Xherdan Shaqiri", // Xherdan Shaqiri
      "Jonathan Walters", // Jonathan Walters
      "Marko Arnautovic", // Marko Arnautovic
    ],null],
    337: ["3-5-2", [
      "David Raya", // David Raya
      "Nathan Collins", // Nathan Collins
      "Ethan Pinnock", // Ethan Pinnock
      "Kristoffer Ajer", // Kristoffer Ajer
      "Rico Henry", // Rico Henry
      "Yegor Yarmolyuk", // Yegor Yarmolyuk
      "Vitaly Janelt", // Vitaly Janelt
      "Mathias Jensen", // Mathias Jensen
      "Michael Kayode", // Michael Kayode
      "Yoane Wissa", // Yoane Wissa
      "Ivan Toney", // Ivan Toney
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    338: ["4-4-2", [
      "Adam Federici", // Adam Federici
      "Nicky Shorey", // Nicky Shorey
      "Adrian Mariappa", // Adrian Mariappa
      "Sean Morrison", // Sean Morrison
      "Chris Gunter", // Chris Gunter
      "Jobi McAnuff", // Jobi McAnuff
      "Mikele Leigertwood", // Mikele Leigertwood
      "Danny Guthrie", // Danny Guthrie
      "Garath McCleary", // Garath McCleary
      "Pavel Pogrebnyak", // Pavel Pogrebnyak
      "Adam Le Fondre", // Adam Le Fondre
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    339: ["4-2-3-1", [
      "D. Gerken", // D. Gerken
      "K. Vincent-Young", // K. Vincent-Young
      "T. Smith", // T. Smith
      "G. Elokobi", // G. Elokobi
      "M. Egbo", // M. Egbo
      "D. Wright", // D. Wright
      "M. Longstaff", // M. Longstaff
      "B. Dickenson", // B. Dickenson
      "S. Szmodics", // S. Szmodics
      "C. Senior", // C. Senior
      "F. Nouble", // F. Nouble
    ],null],
    340: ["4-4-2", [
      "R. Carroll", // R. Carroll
      "D. Jones", // D. Jones
      "S. Brisley", // S. Brisley
      "L. Laing", // L. Laing
      "M. Tootle", // M. Tootle
      "J. Forte", // J. Forte
      "D. Vaughan", // D. Vaughan
      "K. Nolan", // K. Nolan
      "J. Grant", // J. Grant
      "D. McGoldrick", // D. McGoldrick
      "M. Langstaff", // M. Langstaff
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    341: ["3-5-2", [
      "L. McCormick", // L. McCormick
      "Raphael Rossi", // Raphael Rossi
      "N. Thompson", // N. Thompson
      "M. Baudry", // M. Baudry
      "J. Grounds", // J. Grounds
      "S. Murray", // S. Murray
      "M. Taylor", // M. Taylor
      "Y. Kasim", // Y. Kasim
      "D. Furlong", // D. Furlong
      "M. Smith", // M. Smith
      "H. Ojamaa", // H. Ojamaa
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    342: ["4-4-2", [
      "C. Pym", // C. Pym
      "H. Burrows", // H. Burrows
      "N. Thompson", // N. Thompson
      "M. Beevers", // M. Beevers
      "J. Ward", // J. Ward
      "G. Boyd", // G. Boyd
      "A. Woodyard", // A. Woodyard
      "J. Taylor", // J. Taylor
      "Leonardo Lopes", // Leonardo Lopes
      "J. Clarke-Harris", // J. Clarke-Harris
      "J. Marriott", // J. Marriott
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    343: ["4-4-2", [
      "T. Lee", // T. Lee
      "D. Jones", // D. Jones
      "C. Herd", // C. Herd
      "S. Hird", // S. Hird
      "P. McGinn", // P. McGinn
      "L. Novak", // L. Novak
      "S. Morsy", // S. Morsy
      "Angel Martinez", // Angel Martinez
      "G. Ariyibi", // G. Ariyibi
      "S. Ebanks-Blake", // S. Ebanks-Blake
      "C. O'Grady", // C. O'Grady
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    344: ["4-2-3-1", [
      "M. Stryjek", // M. Stryjek
      "J. Obita", // J. Obita
      "R. Tafazolli", // R. Tafazolli
      "J. Jacobson", // J. Jacobson
      "J. McCarthy", // J. McCarthy
      "J. Scowen", // J. Scowen
      "L. Leahy", // L. Leahy
      "A. Mehmeti", // A. Mehmeti
      "D. Wheeler", // D. Wheeler
      "D. Horgan", // D. Horgan
      "S. Vokes", // S. Vokes
    ],null],
    345: ["4-4-2", [
      "S. Davies", // S. Davies
      "L. Ridehalgh", // L. Ridehalgh
      "M. Monthe", // M. Monthe
      "J. Turnbull", // J. Turnbull
      "J. Dacres-Cogley", // J. Dacres-Cogley
      "C. Jennings", // C. Jennings
      "J. Spearing", // J. Spearing
      "O. Banks", // O. Banks
      "C. McManaman", // C. McManaman
      "K. Dennis", // K. Dennis
      "K. Hemmings", // K. Hemmings
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    346: ["4-4-2", [
      "Bailey Peacock-Farrell", // Bailey Peacock-Farrell
      "Zac Ashworth", // Zac Ashworth
      "Ben Heneghan", // Ben Heneghan
      "Odeluga Offiah", // Odeluga Offiah
      "Danny Imray", // Danny Imray
      "Emil Hansson", // Emil Hansson
      "Tom Trybull", // Tom Trybull
      "Joe Willock", // Joe Willock
      "Bukayo Saka", // Bukayo Saka
      "Nathan Delfouneso", // Nathan Delfouneso
      "Ellis Simms", // Ellis Simms
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    347: ["4-2-3-1", [
      "Neil Etheridge", // Neil Etheridge
      "Joe Bennett", // Joe Bennett
      "Steven Caulker", // Steven Caulker
      "Bruno Ecuele Manga", // Bruno Ecuele Manga
      "Lee Peltier", // Lee Peltier
      "Gary Medel", // Gary Medel
      "Victor Camarasa", // Victor Camarasa
      "Wilfried Zaha", // Wilfried Zaha
      "Bobby De Cordova-Reid", // Bobby De Cordova-Reid
      "Peter Odemwingie", // Peter Odemwingie
      "Fraizer Campbell", // Fraizer Campbell
    ],null],
    348: ["4-4-2", [
      "C. Ripley", // C. Ripley
      "Kiko", // Kiko
      "C. Mac-Intosch", // C. Mac-Intosch
      "A. Iacovitti", // A. Iacovitti
      "M. Clark", // M. Clark
      "J. Thomas", // J. Thomas
      "F. Ojo", // F. Ojo
      "Paulo Tavares", // Paulo Tavares
      "D. Worrall", // D. Worrall
      "E. Harrison", // E. Harrison
      "T. Pope", // T. Pope
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    349: ["4-2-3-1", [
      "Kepa Arrizabalaga", // Kepa Arrizabalaga
      "Milos Kerkez", // Milos Kerkez
      "Nathan Ake", // Nathan Ake
      "Steve Cook", // Steve Cook
      "Adam Smith", // Adam Smith
      "Jefferson Lerma", // Jefferson Lerma
      "Lewis Cook", // Lewis Cook
      "Ryan Fraser", // Ryan Fraser
      "Marcus Tavernier", // Marcus Tavernier
      "Antoine Semenyo", // Antoine Semenyo
      "Joshua King", // Joshua King
    ],null],
    350: ["4-3-1-2", [
      "Ali Al-Habsi", // Ali Al-Habsi
      "Jean Beausejour", // Jean Beausejour
      "Gary Caldwell", // Gary Caldwell
      "Ivan Ramis", // Ivan Ramis
      "Emmerson Boyce", // Emmerson Boyce
      "James McCarthy", // James McCarthy
      "Paul Scharner", // Paul Scharner
      "James McArthur", // James McArthur
      "Shaun Maloney", // Shaun Maloney
      "Arouna Kone", // Arouna Kone
      "Ivan Toney", // Ivan Toney
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","ST","ST"]],
    351: ["4-4-2", [
      "D. Forde", // D. Forde
      "H. Dunk", // H. Dunk
      "R. Bennett", // R. Bennett
      "L. Jones", // L. Jones
      "G. Williams", // G. Williams
      "J. Hughes", // J. Hughes
      "J. Cousins", // J. Cousins
      "L. Berry", // L. Berry
      "D. Amoo", // D. Amoo
      "S. Smith", // S. Smith
      "J. Ironside", // J. Ironside
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    352: ["5-3-2", [
      "A. Okonkwo", // A. Okonkwo
      "J. McClean", // J. McClean
      "W. Boyle", // W. Boyle
      "B. Tozer", // B. Tozer
      "A. Hayden", // A. Hayden
      "A. Forde", // A. Forde
      "A. Cannon", // A. Cannon
      "G. Evans", // G. Evans
      "J. Davies", // J. Davies
      "P. Mullin", // P. Mullin
      "S. Fletcher", // S. Fletcher
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    353: ["4-4-2", [
      "A. Smith", // A. Smith
      "N. Adams", // N. Adams
      "J. Guthrie", // J. Guthrie
      "A. Taylor", // A. Taylor
      "B. Moloney", // B. Moloney
      "S. Hoskins", // S. Hoskins
      "M. Taylor", // M. Taylor
      "Y. Kasim", // Y. Kasim
      "P. Anderson", // P. Anderson
      "K. van Veen", // K. van Veen
      "M. Richards", // M. Richards
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    357: ["4-2-3-1", [
      "Illan Meslier", // Illan Meslier
      "Junior Firpo", // Junior Firpo
      "Pascal Struijk", // Pascal Struijk
      "Robin Koch", // Robin Koch
      "Luke Ayling", // Luke Ayling
      "Kalvin Phillips", // Kalvin Phillips
      "Weston McKennie", // Weston McKennie
      "Raphinha", // Raphinha
      "Brenden Aaronson", // Brenden Aaronson
      "Daniel James", // Daniel James
      "Rodrigo", // Rodrigo
    ],null],
    358: ["4-2-3-1", [
      "A. Bogdan", // A. Bogdan
      "Casado", // Casado
      "M. Beevers", // M. Beevers
      "D. Wheater", // D. Wheater
      "P. Olkowski", // P. Olkowski
      "M. Kamara", // M. Kamara
      "J. Spearing", // J. Spearing
      "Y. Wildschut", // Y. Wildschut
      "M. Davies", // M. Davies
      "Wellington Silva", // Wellington Silva
      "A. Le Fondre", // A. Le Fondre
    ],null],
    361: ["4-3-3", [
      "Martin Dubravka", // Martin Dubravka
      "Lewis Hall", // Lewis Hall
      "Fabian Schar", // Fabian Schar
      "Jamaal Lascelles", // Jamaal Lascelles
      "Kieran Trippier", // Kieran Trippier
      "Bruno Guimaraes", // Bruno Guimaraes
      "Sandro Tonali", // Sandro Tonali
      "Joelinton", // Joelinton
      "Anthony Gordon", // Anthony Gordon
      "Alexander Isak", // Alexander Isak
      "Miguel Almiron", // Miguel Almiron
    ],null],
    362: ["4-2-3-1", [
      "Emiliano Martinez", // Emiliano Martinez
      "Lucas Digne", // Lucas Digne
      "Ezri Konsa", // Ezri Konsa
      "Tyrone Mings", // Tyrone Mings
      "Matty Cash", // Matty Cash
      "Boubacar Kamara", // Boubacar Kamara
      "Douglas Luiz", // Douglas Luiz
      "Jack Grealish", // Jack Grealish
      "Morgan Rogers", // Morgan Rogers
      "Leon Bailey", // Leon Bailey
      "Ollie Watkins", // Ollie Watkins
    ],null],
    365: ["3-4-2-1", [
      "Balazs Toth", // Balazs Toth
      "Jan Paul van Hecke", // Jan Paul van Hecke
      "James Hill", // James Hill
      "Tosin Adarabioyo", // Tosin Adarabioyo
      "Yuri Ribeiro", // Yuri Ribeiro
      "Adam Wharton", // Adam Wharton
      "Yasin Ayari", // Yasin Ayari
      "Lewis Miller", // Lewis Miller
      "Harvey Elliott", // Harvey Elliott
      "Sammie Szmodics", // Sammie Szmodics
      "Joshua King", // Joshua King
    ],null],
    366: ["4-1-4-1", [
      "Jordan Pickford", // Jordan Pickford
      "Patrick van Aanholt", // Patrick van Aanholt
      "John O'Shea", // John O'Shea
      "Marcos Alonso", // Marcos Alonso
      "Nordi Mukiele", // Nordi Mukiele
      "Granit Xhaka", // Granit Xhaka
      "Fabio Borini", // Fabio Borini
      "Sebastian Larsson", // Sebastian Larsson
      "Enzo Le Fee", // Enzo Le Fee
      "Adam Johnson", // Adam Johnson
      "Jermain Defoe", // Jermain Defoe
    ],null],
    368: ["3-4-2-1", [
      "Jordan Pickford", // Jordan Pickford
      "Phil Jagielka", // Phil Jagielka
      "Michael Keane", // Michael Keane
      "Sylvain Distin", // Sylvain Distin
      "Leighton Baines", // Leighton Baines
      "Phil Neville", // Phil Neville
      "Leon Osman", // Leon Osman
      "Seamus Coleman", // Seamus Coleman
      "Tim Cahill", // Tim Cahill
      "Steven Pienaar", // Steven Pienaar
      "Dominic Calvert-Lewin", // Dominic Calvert-Lewin
    ],null],
    369: ["4-2-3-1", [
      "Victor Valdes", // Victor Valdes
      "George Friend", // George Friend
      "Calum Chambers", // Calum Chambers
      "Bernardo Espinosa", // Bernardo Espinosa
      "Antonio Barragan", // Antonio Barragan
      "Marten de Roon", // Marten de Roon
      "Adam Clayton", // Adam Clayton
      "Stewart Downing", // Stewart Downing
      "Morgan Rogers", // Morgan Rogers
      "Adama Traore", // Adama Traore
      "Alvaro Negredo", // Alvaro Negredo
    ],null],
    370: ["4-2-3-1", [
      "Bernd Leno", // Bernd Leno
      "Antonee Robinson", // Antonee Robinson
      "Joachim Andersen", // Joachim Andersen
      "Calvin Bassey", // Calvin Bassey
      "Timothy Castagne", // Timothy Castagne
      "Joao Palhinha", // Joao Palhinha
      "Andreas Pereira", // Andreas Pereira
      "Alex Iwobi", // Alex Iwobi
      "Emile Smith Rowe", // Emile Smith Rowe
      "Harry Wilson", // Harry Wilson
      "Aleksandar Mitrovic", // Aleksandar Mitrovic
    ],null],
    371: ["4-2-3-1", [
      "Lukasz Fabianski", // Lukasz Fabianski
      "Aaron Cresswell", // Aaron Cresswell
      "Angelo Ogbonna", // Angelo Ogbonna
      "Issa Diop", // Issa Diop
      "Vladimir Coufal", // Vladimir Coufal
      "Tomas Soucek", // Tomas Soucek
      "Declan Rice", // Declan Rice
      "Said Benrahma", // Said Benrahma
      "Lucas Paqueta", // Lucas Paqueta
      "Jarrod Bowen", // Jarrod Bowen
      "Michail Antonio", // Michail Antonio
    ],null],
    372: ["3-3-3-1", [
      "Ashley Maynard-Brewer", // Ashley Maynard-Brewer
      "James Abankwah", // James Abankwah
      "Zach Mitchell", // Zach Mitchell
      "Amari'i Bell", // Amari'i Bell
      "Allan Campbell", // Allan Campbell
      "Fredrik Ulvestad", // Fredrik Ulvestad
      "Astrit Ajdarevic", // Astrit Ajdarevic
      "Ademola Lookman", // Ademola Lookman
      "Scott Fraser", // Scott Fraser
      "Ricardo Vaz Te", // Ricardo Vaz Te
      "Karlan Grant", // Karlan Grant
    ],null],
    373: ["4-2-3-1", [
      "Arijanet Muric", // Arijanet Muric
      "Leif Davis", // Leif Davis
      "Dara O'Shea", // Dara O'Shea
      "Jacob Greaves", // Jacob Greaves
      "Ben Johnson", // Ben Johnson
      "Kalvin Phillips", // Kalvin Phillips
      "Sam Morsy", // Sam Morsy
      "Jack Clarke", // Jack Clarke
      "Omari Hutchinson", // Omari Hutchinson
      "Chiedozie Ogbene", // Chiedozie Ogbene
      "Liam Delap", // Liam Delap
    ],null],
    374: ["4-2-3-1", [
      "Jacob Widell Zetterstrom", // Jacob Widell Zetterstrom
      "Max Lowe", // Max Lowe
      "Michael Keane", // Michael Keane
      "Eiran Cashin", // Eiran Cashin
      "Andre Wisdom", // Andre Wisdom
      "Julien De Sart", // Julien De Sart
      "Bradley Johnson", // Bradley Johnson
      "Ikechi Anya", // Ikechi Anya
      "Jesse Lingard", // Jesse Lingard
      "Harry Wilson", // Harry Wilson
      "Darren Bent", // Darren Bent
    ],null],
    375: ["4-2-3-1", [
      "Kasper Schmeichel", // Kasper Schmeichel
      "Ben Chilwell", // Ben Chilwell
      "Caglar Soyuncu", // Caglar Soyuncu
      "Harry Maguire", // Harry Maguire
      "Ricardo Pereira", // Ricardo Pereira
      "Wilfred Ndidi", // Wilfred Ndidi
      "Youri Tielemans", // Youri Tielemans
      "Harvey Barnes", // Harvey Barnes
      "James Maddison", // James Maddison
      "Riyad Mahrez", // Riyad Mahrez
      "Jamie Vardy", // Jamie Vardy
    ],null],
    376: ["4-4-2", [
      "Fraser Forster", // Fraser Forster
      "Ryan Bertrand", // Ryan Bertrand
      "Jan Bednarek", // Jan Bednarek
      "Virgil van Dijk", // Virgil van Dijk
      "Kyle Walker-Peters", // Kyle Walker-Peters
      "Sadio Mane", // Sadio Mane
      "Oriol Romeu", // Oriol Romeu
      "James Ward-Prowse", // James Ward-Prowse
      "Nathan Redmond", // Nathan Redmond
      "Shane Long", // Shane Long
      "Che Adams", // Che Adams
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    379: ["4-4-2", [
      "Nick Pope", // Nick Pope
      "Charlie Taylor", // Charlie Taylor
      "James Tarkowski", // James Tarkowski
      "Ben Mee", // Ben Mee
      "Matthew Lowton", // Matthew Lowton
      "Dwight McNeil", // Dwight McNeil
      "Jack Cork", // Jack Cork
      "Josh Brownhill", // Josh Brownhill
      "Johann Berg Gudmundsson", // Johann Berg Gudmundsson
      "Chris Wood", // Chris Wood
      "Ashley Barnes", // Ashley Barnes
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    380: ["3-5-2", [
      "Jose Sa", // Jose Sa
      "Conor Coady", // Conor Coady
      "Maximilian Kilman", // Maximilian Kilman
      "Toti", // Toti
      "Rayan Ait-Nouri", // Rayan Ait-Nouri
      "Joao Moutinho", // Joao Moutinho
      "Ruben Neves", // Ruben Neves
      "Jean-Ricner Bellegarde", // Jean-Ricner Bellegarde
      "Nelson Semedo", // Nelson Semedo
      "Hee-chan Hwang", // Hee-chan Hwang
      "Raul Jimenez", // Raul Jimenez
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    381: ["4-2-3-1", [
      "Tim Krul", // Tim Krul
      "Martin Olsson", // Martin Olsson
      "Sebastien Bassong", // Sebastien Bassong
      "Russell Martin", // Russell Martin
      "Max Aarons", // Max Aarons
      "Alexander Tettey", // Alexander Tettey
      "Jonathan Howson", // Jonathan Howson
      "Emiliano Buendia", // Emiliano Buendia
      "Todd Cantwell", // Todd Cantwell
      "Nathan Redmond", // Nathan Redmond
      "Teemu Pukki", // Teemu Pukki
    ],null],
    383: ["4-1-4-1", [
      "Ben Foster", // Ben Foster
      "Kieran Gibbs", // Kieran Gibbs
      "Craig Dawson", // Craig Dawson
      "Gareth McAuley", // Gareth McAuley
      "Allan Nyom", // Allan Nyom
      "Claudio Yacob", // Claudio Yacob
      "James McClean", // James McClean
      "Chris Brunt", // Chris Brunt
      "James Morrison", // James Morrison
      "Matt Phillips", // Matt Phillips
      "Romelu Lukaku", // Romelu Lukaku
    ],null],
    384: ["4-3-3", [
      "Vicente Guaita", // Vicente Guaita
      "Tyrick Mitchell", // Tyrick Mitchell
      "Marc Guehi", // Marc Guehi
      "Joachim Andersen", // Joachim Andersen
      "Joel Ward", // Joel Ward
      "James McArthur", // James McArthur
      "Luka Milivojevic", // Luka Milivojevic
      "Jason Puncheon", // Jason Puncheon
      "Wilfried Zaha", // Wilfried Zaha
      "Jean-Philippe Mateta", // Jean-Philippe Mateta
      "Michael Olise", // Michael Olise
    ],null],
    385: ["4-2-3-1", [
      "C. MacGillivray", // C. MacGillivray
      "C. Ogilvie", // C. Ogilvie
      "S. Raggett", // S. Raggett
      "M. Morrison", // M. Morrison
      "M. Romeo", // M. Romeo
      "M. Pack", // M. Pack
      "J. Morrell", // J. Morrell
      "M. Jacobs", // M. Jacobs
      "G. Roberts", // G. Roberts
      "J. Lowe", // J. Lowe
      "C. Bishop", // C. Bishop
    ],null],
    386: ["4-1-4-1", [
      "J. McKeown", // J. McKeown
      "P. Dixon", // P. Dixon
      "N. Clarke", // N. Clarke
      "K. Osborne", // K. Osborne
      "B. Davies", // B. Davies
      "J. Welsh", // J. Welsh
      "M. Woolford", // M. Woolford
      "C. Clements", // C. Clements
      "G. Holohan", // G. Holohan
      "H. Clifton", // H. Clifton
      "D. Rose", // D. Rose
    ],null],
    387: ["4-4-2", [
      "B. Jones", // B. Jones
      "C. Wood", // C. Wood
      "M. Kilgallon", // M. Kilgallon
      "A. O'Connor", // A. O'Connor
      "R. McGowan", // R. McGowan
      "N. Law", // N. Law
      "R. Vincelot", // R. Vincelot
      "M. Palmer", // M. Palmer
      "S. Scannell", // S. Scannell
      "J. Vaughan", // J. Vaughan
      "S. Davies", // S. Davies
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    388: ["4-2-3-1", [
      "S. Moore", // S. Moore
      "J. Bidwell", // J. Bidwell
      "S. Ricketts", // S. Ricketts
      "K. McFadzean", // K. McFadzean
      "M. van Ewijk", // M. van Ewijk
      "B. Sheaf", // B. Sheaf
      "G. Hamer", // G. Hamer
      "G. Kastaneer", // G. Kastaneer
      "C. O'Hare", // C. O'Hare
      "Ruben Lameiras", // Ruben Lameiras
      "H. Wright", // H. Wright
    ],null],
    389: ["4-4-2", [
      "J. Cumming", // J. Cumming
      "S. Malone", // S. Malone
      "J. Tucker", // J. Tucker
      "J. Egan", // J. Egan
      "S. Wagstaff", // S. Wagstaff
      "L. Martin", // L. Martin
      "O. Cisse", // O. Cisse
      "K. Dempsey", // K. Dempsey
      "C. Mahoney", // C. Mahoney
      "J. Emmanuel-Thomas", // J. Emmanuel-Thomas
      "V. Oliver", // V. Oliver
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    390: ["4-2-3-1", [
      "D. Martin", // D. Martin
      "S. Golbourne", // S. Golbourne
      "M. Upson", // M. Upson
      "R. Keogh", // R. Keogh
      "L. Hodson", // L. Hodson
      "B. Johnson", // B. Johnson
      "A. Gilbey", // A. Gilbey
      "G. Williams", // G. Williams
      "D. Bowditch", // D. Bowditch
      "G. Ariyibi", // G. Ariyibi
      "N. Maynard", // N. Maynard
    ],null],
    391: ["4-4-2", [
      "B. Bialkowski", // B. Bialkowski
      "S. Malone", // S. Malone
      "J. Cooper", // J. Cooper
      "S. Hutchinson", // S. Hutchinson
      "D. McNamara", // D. McNamara
      "M. Gueye", // M. Gueye
      "S. Williams", // S. Williams
      "G. Saville", // G. Saville
      "J. Wallace", // J. Wallace
      "A. Voglsammer", // A. Voglsammer
      "K. Nisbet", // K. Nisbet
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    392: ["4-2-3-1", [
      "James Beadle", // James Beadle
      "Cohen Bramall", // Cohen Bramall
      "Auston Trusty", // Auston Trusty
      "Teden Mengi", // Teden Mengi
      "Carl Jenkinson", // Carl Jenkinson
      "Tomoki Iwata", // Tomoki Iwata
      "Tommy Doyle", // Tommy Doyle
      "Jeremie Boga", // Jeremie Boga
      "Hannibal", // Hannibal
      "Patrick Roberts", // Patrick Roberts
      "Jay Stansfield", // Jay Stansfield
    ],null],
    393: ["4-2-3-1", [
      "Matz Sels", // Matz Sels
      "Neco Williams", // Neco Williams
      "Murillo", // Murillo
      "Morato", // Morato
      "Ola Aina", // Ola Aina
      "Ibrahim Sangare", // Ibrahim Sangare
      "Elliot Anderson", // Elliot Anderson
      "Callum Hudson-Odoi", // Callum Hudson-Odoi
      "Morgan Gibbs-White", // Morgan Gibbs-White
      "Anthony Elanga", // Anthony Elanga
      "Chris Wood", // Chris Wood
    ],null],
    394: ["4-4-2", [
      "Steve Simonsen", // Steve Simonsen
      "Alvaro Carreras", // Alvaro Carreras
      "Jayden Meghoma", // Jayden Meghoma
      "Andrija Vukcevic", // Andrija Vukcevic
      "Sepp van den Berg", // Sepp van den Berg
      "Paul Gallagher", // Paul Gallagher
      "Ali McCann", // Ali McCann
      "Jayson Molumby", // Jayson Molumby
      "Stefan Teitur Thordarson", // Stefan Teitur Thordarson
      "Callum Robinson", // Callum Robinson
      "Tom Cannon", // Tom Cannon
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    395: ["4-4-2", [
      "Heurelho Gomes", // Heurelho Gomes
      "Jose Cholevas", // Jose Cholevas
      "Craig Cathcart", // Craig Cathcart
      "Christian Kabasele", // Christian Kabasele
      "Kiko Femenia", // Kiko Femenia
      "Callum Hudson-Odoi", // Callum Hudson-Odoi
      "Etienne Capoue", // Etienne Capoue
      "Roberto Pereyra", // Roberto Pereyra
      "Ismaila Sarr", // Ismaila Sarr
      "Troy Deeney", // Troy Deeney
      "Richarlison", // Richarlison
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    396: ["4-4-2", [
      "A. Okonkwo", // A. Okonkwo
      "H. Pickering", // H. Pickering
      "B. Nugent", // B. Nugent
      "L. Offord", // L. Offord
      "P. Ng", // P. Ng
      "C. Kirk", // C. Kirk
      "R. Wintle", // R. Wintle
      "C. Grant", // C. Grant
      "D. Powell", // D. Powell
      "C. Dagnall", // C. Dagnall
      "S. Kashket", // S. Kashket
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    397: ["3-3-3-1", [
      "Gabriel Slonina", // Gabriel Slonina
      "John Stones", // John Stones
      "Peter Ramage", // Peter Ramage
      "Toby Sibbick", // Toby Sibbick
      "Jon Russell", // Jon Russell
      "Patrick Kelly", // Patrick Kelly
      "Rory Delap", // Rory Delap
      "Neil Farrugia", // Neil Farrugia
      "Amine Bassi", // Amine Bassi
      "Lloyd Isgrove", // Lloyd Isgrove
      "Sam Cosgrove", // Sam Cosgrove
    ],null],
    398: ["3-5-2", [
      "Aaron Ramsdale", // Aaron Ramsdale
      "John Egan", // John Egan
      "Chris Basham", // Chris Basham
      "Anel Ahmedhodzic", // Anel Ahmedhodzic
      "Enda Stevens", // Enda Stevens
      "Oliver Norwood", // Oliver Norwood
      "John Lundstram", // John Lundstram
      "John Fleck", // John Fleck
      "George Baldock", // George Baldock
      "Oli McBurnie", // Oli McBurnie
      "Cameron Archer", // Cameron Archer
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    399: ["4-4-2", [
      "Ethan Horvath", // Ethan Horvath
      "Joe Bennett", // Joe Bennett
      "Michael Hector", // Michael Hector
      "Frederico Venancio", // Frederico Venancio
      "Michael Turner", // Michael Turner
      "Adam Reach", // Adam Reach
      "Shea Charles", // Shea Charles
      "Jeff Hendrick", // Jeff Hendrick
      "David Jones", // David Jones
      "Gary Hooper", // Gary Hooper
      "Jacob Murphy", // Jacob Murphy
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    400: ["3-5-2", [
      "V. Jaros", // V. Jaros
      "F. Horsfall", // F. Horsfall
      "A. Wright", // A. Wright
      "N. Byrne", // N. Byrne
      "I. Touray", // I. Touray
      "W. Collar", // W. Collar
      "R. Croasdale", // R. Croasdale
      "C. Camps", // C. Camps
      "K. Knoyle", // K. Knoyle
      "K. Wootton", // K. Wootton
      "P. Madden", // P. Madden
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    401: ["3-5-2", [
      "L. Roberts", // L. Roberts
      "J. Wilson", // J. Wilson
      "J. O'Connor", // J. O'Connor
      "M. Sadler", // M. Sadler
      "A. Taylor", // A. Taylor
      "G. Dobson", // G. Dobson
      "I. Osbourne", // I. Osbourne
      "J. Edwards", // J. Edwards
      "N. Devlin", // N. Devlin
      "T. Bradshaw", // T. Bradshaw
      "C. Lavery", // C. Lavery
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    402: ["4-4-2", [
      "V. Johansson", // V. Johansson
      "J. Mattock", // J. Mattock
      "D. Ball", // D. Ball
      "M. Ihiekwe", // M. Ihiekwe
      "C. Ogbene", // C. Ogbene
      "F. Onyedinma", // F. Onyedinma
      "Cafu", // Cafu
      "V. Odjidja-Ofoe", // V. Odjidja-Ofoe
      "J. Taylor", // J. Taylor
      "L. Becchio", // L. Becchio
      "J. Hugill", // J. Hugill
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    403: ["3-4-3", [
      "Jamie MacDonald", // Jamie MacDonald
      "Liam Lindsay", // Liam Lindsay
      "Kyle Benedictus", // Kyle Benedictus
      "Jamie McCart", // Jamie McCart
      "Callum Crane", // Callum Crane
      "Calum Adamson", // Calum Adamson
      "Nicky Low", // Nicky Low
      "Michael Doyle", // Michael Doyle
      "Euan Henderson", // Euan Henderson
      "Robert Thomson", // Robert Thomson
      "Taylor Steven", // Taylor Steven
    ],["GK","CB","CB","CB","LB","CM","CM","RB","LW","ST","RW"]],
    406: ["3-5-2", [
      "Zander Clark", // Zander Clark
      "Jordan Marshall", // Jordan Marshall
      "Myles Beerman", // Myles Beerman
      "Max Johnston", // Max Johnston
      "Josh Todd", // Josh Todd
      "Barry Maguire", // Barry Maguire
      "Joe Thomson", // Joe Thomson
      "Gary Oliver", // Gary Oliver
      "Ciaran Dickson", // Ciaran Dickson
      "Lyndon Dykes", // Lyndon Dykes
      "John Baird", // John Baird
    ],["GK", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    408: ["4-4-2", [
      "Darren Hill", // Darren Hill
      "Jack MacKenzie", // Jack MacKenzie
      "Adam Eckersley", // Adam Eckersley
      "Luke Strachan", // Luke Strachan
      "Sam Fisher", // Sam Fisher
      "Lewis Moore", // Lewis Moore
      "Florent Hoti", // Florent Hoti
      "Willie Robertson", // Willie Robertson
      "Eoghan McCawl", // Eoghan McCawl
      "Dale Hilson", // Dale Hilson
      "Euan Mutale", // Euan Mutale
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    409: ["4-2-3-1", [
      "Gary Woods", // Gary Woods
      "Scott McMann", // Scott McMann
      "Ziggy Gordon", // Ziggy Gordon
      "Mikey Devlin", // Mikey Devlin
      "Aaron McGowan", // Aaron McGowan
      "Massimo Donati", // Massimo Donati
      "Darian Mackinnon", // Darian Mackinnon
      "Ali Crawford", // Ali Crawford
      "Gramoz Kurtaj", // Gramoz Kurtaj
      "Dougie Imrie", // Dougie Imrie
      "Carlton Morris", // Carlton Morris
    ],null],
    411: ["5-2-3", [
      "Brian Schwake", // Brian Schwake
      "Stephen Welsh", // Stephen Welsh
      "Kerr Waddell", // Kerr Waddell
      "Markus Fjortoft", // Markus Fjortoft
      "Tyler French", // Tyler French
      "Jack Baird", // Jack Baird
      "Jamie Lindsay", // Jamie Lindsay
      "Stephen McGinn", // Stephen McGinn
      "Frank Ross", // Frank Ross
      "Gavin Reilly", // Gavin Reilly
      "Jaze Kabia", // Jaze Kabia
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "FWD", "FWD", "FWD"]],
    415: ["4-3-3", [
      "Alan Martin", // Alan Martin
      "Frazer Wright", // Frazer Wright
      "Aidan Wilson", // Aidan Wilson
      "Carlo Pignatiello", // Carlo Pignatiello
      "Sam Wardrop", // Sam Wardrop
      "Tomas Brindley", // Tomas Brindley
      "Adam Frizzell", // Adam Frizzell
      "Mark Lamont", // Mark Lamont
      "Kevin Nisbet", // Kevin Nisbet
      "Christian Nade", // Christian Nade
      "Chris Kane", // Chris Kane
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    432: ["4-2-3-1", [
      "Fernando Muslera", // Fernando Muslera
      "Hakan Balta", // Hakan Balta
      "Davinson Sanchez", // Davinson Sanchez
      "Victor Nelsson", // Victor Nelsson
      "Sacha Boey", // Sacha Boey
      "Lucas Torreira", // Lucas Torreira
      "Selcuk Inan", // Selcuk Inan
      "Kerem Akturkoglu", // Kerem Akturkoglu
      "Wesley Sneijder", // Wesley Sneijder
      "Leroy Sane", // Leroy Sane
      "Mauro Icardi", // Mauro Icardi
    ],null],
    433: ["3-4-3", [
      "Peter Vindahl", // Peter Vindahl
      "Martin Vitik", // Martin Vitik
      "David Hancko", // David Hancko
      "Asger Sorensen", // Asger Sorensen
      "Alexandru Chipciu", // Alexandru Chipciu
      "Patrik Vydra", // Patrik Vydra
      "Kaan Kairinen", // Kaan Kairinen
      "Angelo Preciado", // Angelo Preciado
      "Veljko Birmancevic", // Veljko Birmancevic
      "Albion Rrahmani", // Albion Rrahmani
      "Pavel Kaderabek", // Pavel Kaderabek
    ],null],
    436: ["4-2-3-1", [
      "Volkan Demirel", // Volkan Demirel
      "Caner Erkin", // Caner Erkin
      "Milan Skriniar", // Milan Skriniar
      "Martin Skrtel", // Martin Skrtel
      "Gokhan Gonul", // Gokhan Gonul
      "Mehmet Topal", // Mehmet Topal
      "Fred", // Fred
      "Nani", // Nani
      "Marco Asensio", // Marco Asensio
      "Dirk Kuyt", // Dirk Kuyt
      "Moussa Sow", // Moussa Sow
    ],null],
    437: ["4-4-2", [
      "Iker Casillas", // Iker Casillas
      "Alex Telles", // Alex Telles
      "Danilo Pereira", // Danilo Pereira
      "Ivan Marcano", // Ivan Marcano
      "Maximiliano Pereira", // Maximiliano Pereira
      "Yacine Brahimi", // Yacine Brahimi
      "Matheus Uribe", // Matheus Uribe
      "Hector Herrera", // Hector Herrera
      "Pepe", // Pepe
      "Mehdi Taremi", // Mehdi Taremi
      "Evanilson", // Evanilson
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    438: ["3-5-2", [
      "A. Hansen", // A. Hansen
      "T. Reginiussen", // T. Reginiussen
      "H. Eyjolfsson", // H. Eyjolfsson
      "E. Hovland", // E. Hovland
      "B. Meling", // B. Meling
      "A. Konradsen", // A. Konradsen
      "P. Skjelbred", // P. Skjelbred
      "M. Jensen", // M. Jensen
      "J. Svensson", // J. Svensson
      "N. Bendtner", // N. Bendtner
      "A. Soderlund", // A. Soderlund
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    440: ["4-2-3-1", [
      "Georgiy Bushchan", // Georgiy Bushchan
      "Vitaliy Mykolenko", // Vitaliy Mykolenko
      "Ilya Zabarnyi", // Ilya Zabarnyi
      "Domagoj Vida", // Domagoj Vida
      "Oleksandr Karavaev", // Oleksandr Karavaev
      "Sergiy Sydorchuk", // Sergiy Sydorchuk
      "Mykola Shaparenko", // Mykola Shaparenko
      "Benjamin Verbic", // Benjamin Verbic
      "Vitaliy Buyalskyi", // Vitaliy Buyalskyi
      "Andriy Yarmolenko", // Andriy Yarmolenko
      "Vladyslav Vanat", // Vladyslav Vanat
    ],null],
    441: ["4-3-3", [
      "K. Schmeichel", // K. Schmeichel
      "L. Augustinsson", // L. Augustinsson
      "Josue Sa", // Josue Sa
      "V. Kompany", // V. Kompany
      "M. Murillo", // M. Murillo
      "A. Trebel", // A. Trebel
      "T. Delaney", // T. Delaney
      "Y. Tielemans", // Y. Tielemans
      "Diego Capel", // Diego Capel
      "Fabio Silva", // Fabio Silva
      "Sergio Gomez", // Sergio Gomez
    ],null],
    443: ["4-3-3", [
      "A. Brignoli", // A. Brignoli
      "Juankar", // Juankar
      "Rodrigo Moledo", // Rodrigo Moledo
      "Sergio Sanchez", // Sergio Sanchez
      "F. Sanchez", // F. Sanchez
      "T. Vilhena", // T. Vilhena
      "Ruben Perez", // Ruben Perez
      "Zeca", // Zeca
      "Bernard", // Bernard
      "M. Berg", // M. Berg
      "S. Palacios", // S. Palacios
    ],null],
    444: ["3-5-2", [
      "Karl Andre Vallner", // Karl Andre Vallner
      "Joonas Tamm", // Joonas Tamm
      "Karol Mets", // Karol Mets
      "Rasmus Peetson", // Rasmus Peetson
      "Joseph Saliste", // Joseph Saliste
      "Markus Poom", // Markus Poom
      "Konstantin Vassiljev", // Konstantin Vassiljev
      "Patrik Kristal", // Patrik Kristal
      "Taijo Teniste", // Taijo Teniste
      "Henri Anier", // Henri Anier
      "Rauno Sappinen", // Rauno Sappinen
    ],["GK","CB","CB","CB","LB","CM","AM","CM","RB","ST","ST"]],
    445: ["4-4-2", [
      "Dimitris Dimitriou", // Dimitris Dimitriou
      "Anderson Correia", // Anderson Correia
      "Konstantinos Laifis", // Konstantinos Laifis
      "Nikolas Panagiotou", // Nikolas Panagiotou
      "Andreas Siikkis", // Andreas Siikkis
      "Marinos Tzionis", // Marinos Tzionis
      "Kostakis Artymatas", // Kostakis Artymatas
      "Charalampos Charalampous", // Charalampos Charalampous
      "Loizos Loizou", // Loizos Loizou
      "Ioannis Pittas", // Ioannis Pittas
      "Pieros Sotiriou", // Pieros Sotiriou
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    447: ["4-3-3", [
      "Bardur a Reynatrod", // Bardur a Reynatrod
      "Viljormur Davidsen", // Viljormur Davidsen
      "Gunnar Vatnhamar", // Gunnar Vatnhamar
      "Odmar Fro", // Odmar Fro
      "Joannes Danielsen", // Joannes Danielsen
      "Hallur Hansson", // Hallur Hansson
      "Jakup Andreasen", // Jakup Andreasen
      "Rene Joensen", // Rene Joensen
      "Meinhard Olsen", // Meinhard Olsen
      "Joan Simun Edmundsson", // Joan Simun Edmundsson
      "Arni Frederiksberg", // Arni Frederiksberg
    ],null],
    450: ["3-5-2", [
      "Tomas Vaclik", // Tomas Vaclik
      "David Zima", // David Zima
      "Tomas Sivok", // Tomas Sivok
      "Michal Kadlec", // Michal Kadlec
      "David Jurasek", // David Jurasek
      "Michal Sadilek", // Michal Sadilek
      "Tomas Soucek", // Tomas Soucek
      "Lukas Cerv", // Lukas Cerv
      "Vladimir Coufal", // Vladimir Coufal
      "Adam Hlozek", // Adam Hlozek
      "Matej Vydra", // Matej Vydra
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    451: ["3-4-2-1", [
      "Seung-gyu Kim", // Seung-gyu Kim
      "Young-gwon Kim", // Young-gwon Kim
      "Kim Min-jae", // Kim Min-jae
      "Jeong-ho Hong", // Jeong-ho Hong
      "Chul Hong", // Chul Hong
      "Sung-yueng Ki", // Sung-yueng Ki
      "Ja-cheol Koo", // Ja-cheol Koo
      "Yong Lee", // Yong Lee
      "Ji-sung Park", // Ji-sung Park
      "Lee Kang-in", // Lee Kang-in
      "Hee-chan Hwang", // Hee-chan Hwang
    ],null],
    452: ["5-3-2", [
      "Asmir Begovic", // Asmir Begovic
      "Hrvoje Barisic", // Hrvoje Barisic
      "Ermin Bicakcic", // Ermin Bicakcic
      "Sead Kolasinac", // Sead Kolasinac
      "Nikola Katic", // Nikola Katic
      "Amar Dedic", // Amar Dedic
      "Senad Lulic", // Senad Lulic
      "Benjamin Tahirovic", // Benjamin Tahirovic
      "Miralem Pjanic", // Miralem Pjanic
      "Edin Dzeko", // Edin Dzeko
      "Edin Visca", // Edin Visca
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    453: ["4-3-3", [
      "Henry Bonello", // Henry Bonello
      "Myles Beerman", // Myles Beerman
      "Zach Muscat", // Zach Muscat
      "Steve Borg", // Steve Borg
      "Adam Magri Overend", // Adam Magri Overend
      "Stephen Pisani", // Stephen Pisani
      "Jake Grech", // Jake Grech
      "Brandon Paiber", // Brandon Paiber
      "Ryan Camenzuli", // Ryan Camenzuli
      "Alexander Satariano", // Alexander Satariano
      "Joseph Mbong", // Joseph Mbong
    ],["GK","LB","CB","CB","RB","CM","CM","CM","LW","ST","RW"]],
    454: ["4-4-1-1", [
      "Igor Akinfeev", // Igor Akinfeev
      "Elmir Nabiullin", // Elmir Nabiullin
      "Ilya Kutepov", // Ilya Kutepov
      "Roman Neustadter", // Roman Neustadter
      "Mario Fernandes", // Mario Fernandes
      "Denis Cheryshev", // Denis Cheryshev
      "Alan Dzagoev", // Alan Dzagoev
      "Roman Zobnin", // Roman Zobnin
      "Aleksandr Samedov", // Aleksandr Samedov
      "Aleksandr Golovin", // Aleksandr Golovin
      "Artem Dzyuba", // Artem Dzyuba
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","AM","ST"]],
    455: ["4-3-3", [
      "Orestis Karnezis", // Orestis Karnezis
      "Konstantinos Stafylidis", // Konstantinos Stafylidis
      "Sokratis Papastathopoulos", // Sokratis Papastathopoulos
      "Loukas Vyntra", // Loukas Vyntra
      "Georgios Vagiannidis", // Georgios Vagiannidis
      "Panagiotis Kone", // Panagiotis Kone
      "Andreas Samaris", // Andreas Samaris
      "Sotiris Alexandropoulos", // Sotiris Alexandropoulos
      "Georgios Masouras", // Georgios Masouras
      "Vangelis Pavlidis", // Vangelis Pavlidis
      "Giannis Fetfatzidis", // Giannis Fetfatzidis
    ],null],
    456: ["5-2-2-1", [
      "Rihards Matrevics", // Rihards Matrevics
      "Dennis Cirkin", // Dennis Cirkin
      "Antonijs Cernomordijs", // Antonijs Cernomordijs
      "Roberts Veips", // Roberts Veips
      "Deniss Melniks", // Deniss Melniks
      "Roberts Savalnieks", // Roberts Savalnieks
      "Eduards Emsis", // Eduards Emsis
      "Dmitrijs Zelenkovs", // Dmitrijs Zelenkovs
      "Kristaps Grabovskis", // Kristaps Grabovskis
      "Janis Ikaunieks", // Janis Ikaunieks
      "Vladislavs Gutkovskis", // Vladislavs Gutkovskis
    ],["GK","LB","CB","CB","CB","RB","DM","CM","AM","AM","ST"]],
    457: ["4-2-3-1", [
      "Anatoliy Trubin", // Anatoliy Trubin
      "Oleksandr Zinchenko", // Oleksandr Zinchenko
      "Valeriy Bondar", // Valeriy Bondar
      "Maksym Taloverov", // Maksym Taloverov
      "Oleksandr Karavaev", // Oleksandr Karavaev
      "Anatoliy Tymoshchuk", // Anatoliy Tymoshchuk
      "Ruslan Malinovskyi", // Ruslan Malinovskyi
      "Maksym Kalynychenko", // Maksym Kalynychenko
      "Georgiy Sudakov", // Georgiy Sudakov
      "Andriy Yarmolenko", // Andriy Yarmolenko
      "Artem Dovbyk", // Artem Dovbyk
    ],null],
    458: ["4-3-1-2", [
      "Lukas Hradecky", // Lukas Hradecky
      "Jere Uronen", // Jere Uronen
      "Daniel O'Shaughnessy", // Daniel O'Shaughnessy
      "Miro Tenho", // Miro Tenho
      "Boris Rotenberg", // Boris Rotenberg
      "Glen Kamara", // Glen Kamara
      "Rasmus Schuller", // Rasmus Schuller
      "Robin Lod", // Robin Lod
      "Leo Walta", // Leo Walta
      "Teemu Pukki", // Teemu Pukki
      "Joel Pohjanpalo", // Joel Pohjanpalo
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","ST","ST"]],
    460: ["4-3-3", [
      "Tomas Svedkauskas", // Tomas Svedkauskas
      "Vytautas Andriuskevicius", // Vytautas Andriuskevicius
      "Edvinas Girdvainis", // Edvinas Girdvainis
      "Artemijus Tutyskinas", // Artemijus Tutyskinas
      "Pijus Sirvys", // Pijus Sirvys
      "Vykintas Slivka", // Vykintas Slivka
      "Modestas Vorobjovas", // Modestas Vorobjovas
      "Gratas Sirgedas", // Gratas Sirgedas
      "Fedor Cernych", // Fedor Cernych
      "Armandas Kucys", // Armandas Kucys
      "Giedrius Matulevicius", // Giedrius Matulevicius
    ],null],
    461: ["4-4-2", [
      "Daniel Peretz", // Daniel Peretz
      "Roy Revivo", // Roy Revivo
      "Idan Nachmias", // Idan Nachmias
      "Raz Shlomo", // Raz Shlomo
      "Guy Mizrahi", // Guy Mizrahi
      "Manor Solomon", // Manor Solomon
      "Dor Peretz", // Dor Peretz
      "Mohammed Abu Fani", // Mohammed Abu Fani
      "Dan Biton", // Dan Biton
      "Eran Zahavi", // Eran Zahavi
      "Munas Dabbur", // Munas Dabbur
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    462: ["4-3-3", [
      "Plamen Iliev", // Plamen Iliev
      "Dimitar Velkovski", // Dimitar Velkovski
      "Valentin Antov", // Valentin Antov
      "Petko Hristov", // Petko Hristov
      "Ivan Turitsov", // Ivan Turitsov
      "Ivaylo Chochev", // Ivaylo Chochev
      "Ilia Gruev", // Ilia Gruev
      "Andrian Kraev", // Andrian Kraev
      "Radoslav Kirilov", // Radoslav Kirilov
      "Aleksandar Kolev", // Aleksandar Kolev
      "Georgi Rusev", // Georgi Rusev
    ],null],
    463: ["3-4-2-1", [
      "Stole Dimitrievski", // Stole Dimitrievski
      "Gjoko Zajkov", // Gjoko Zajkov
      "Darko Velkovski", // Darko Velkovski
      "Nikola Serafimov", // Nikola Serafimov
      "Ezgjan Alioski", // Ezgjan Alioski
      "Isnik Alimi", // Isnik Alimi
      "David Babunski", // David Babunski
      "Stefan Ristovski", // Stefan Ristovski
      "Eljif Elmas", // Eljif Elmas
      "Enis Bardhi", // Enis Bardhi
      "Elmin Rastoder", // Elmin Rastoder
    ],["GK","CB","CB","CB","LB","CM","CM","RB","AM","AM","ST"]],
    464: ["4-3-3", [
      "Orjan Nyland", // Orjan Nyland
      "David Moller Wolfe", // David Moller Wolfe
      "Kristoffer Ajer", // Kristoffer Ajer
      "Andreas Hanche-Olsen", // Andreas Hanche-Olsen
      "Julian Ryerson", // Julian Ryerson
      "Martin Odegaard", // Martin Odegaard
      "Sander Berge", // Sander Berge
      "Kristian Thorstvedt", // Kristian Thorstvedt
      "Antonio Nusa", // Antonio Nusa
      "Erling Haaland", // Erling Haaland
      "Oscar Bobb", // Oscar Bobb
    ],null],
    465: ["3-4-2-1", [
      "Volkan Babacan", // Volkan Babacan
      "Merih Demiral", // Merih Demiral
      "Caglar Soyuncu", // Caglar Soyuncu
      "Ozan Kabak", // Ozan Kabak
      "Caner Erkin", // Caner Erkin
      "Hakan Calhanoglu", // Hakan Calhanoglu
      "Orkun Kokcu", // Orkun Kokcu
      "Zeki Celik", // Zeki Celik
      "Arda Guler", // Arda Guler
      "Can Uzun", // Can Uzun
      "Burak Yilmaz", // Burak Yilmaz
    ],null],
    466: ["4-1-2-1-2", [
      "Robin Olsen", // Robin Olsen
      "Ludwig Augustinsson", // Ludwig Augustinsson
      "Victor Lindelof", // Victor Lindelof
      "Andreas Granqvist", // Andreas Granqvist
      "Mikael Lustig", // Mikael Lustig
      "Albin Ekdal", // Albin Ekdal
      "Emil Forsberg", // Emil Forsberg
      "Kim Kallstrom", // Kim Kallstrom
      "Ola Toivonen", // Ola Toivonen
      "Alexander Isak", // Alexander Isak
      "Zlatan Ibrahimovic", // Zlatan Ibrahimovic
    ],["GK","LB","CB","CB","RB","DM","LW","CM","AM","ST","ST"]],
    467: ["4-2-3-1", [
      "Ronwen Williams", // Ronwen Williams
      "Aubrey Modiba", // Aubrey Modiba
      "Ime Okon", // Ime Okon
      "Nkosinathi Sibisi", // Nkosinathi Sibisi
      "Khuliso Mudau", // Khuliso Mudau
      "Teboho Mokoena", // Teboho Mokoena
      "Thalente Mbatha", // Thalente Mbatha
      "Oswin Appollis", // Oswin Appollis
      "Themba Zwane", // Themba Zwane
      "Percy Tau", // Percy Tau
      "Evidence Makgopa", // Evidence Makgopa
    ],null],
    468: ["4-4-2", [
      "Jan Mucha", // Jan Mucha
      "Radoslav Zabavnik", // Radoslav Zabavnik
      "Martin Skrtel", // Martin Skrtel
      "David Hancko", // David Hancko
      "Peter Pekarik", // Peter Pekarik
      "Miroslav Stoch", // Miroslav Stoch
      "Matus Bero", // Matus Bero
      "Marek Hamsik", // Marek Hamsik
      "Filip Holosko", // Filip Holosko
      "Robert Bozenik", // Robert Bozenik
      "David Strelec", // David Strelec
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    469: ["4-2-3-1", [
      "Alireza Beiranvand", // Alireza Beiranvand
      "Ehsan Hajsafi", // Ehsan Hajsafi
      "Morteza Pouraliganji", // Morteza Pouraliganji
      "Hossein Kanaani", // Hossein Kanaani
      "Ramin Rezaeian", // Ramin Rezaeian
      "Saeed Ezatolahi", // Saeed Ezatolahi
      "Ali Karimi", // Ali Karimi
      "Mehdi Torabi", // Mehdi Torabi
      "Saman Ghoddos", // Saman Ghoddos
      "Alireza Jahanbakhsh", // Alireza Jahanbakhsh
      "Sardar Azmoun", // Sardar Azmoun
    ],null],
    470: ["3-3-3-1", [
      "Hannes or Halldorsson", // Hannes or Halldorsson
      "Victor Palsson", // Victor Palsson
      "Kari Arnason", // Kari Arnason
      "Hordur Magnusson", // Hordur Magnusson
      "Arnor Ingvi Traustason", // Arnor Ingvi Traustason
      "Aron Gunnarsson", // Aron Gunnarsson
      "Birkir Bjarnason", // Birkir Bjarnason
      "Jon Dagur Thorsteinsson", // Jon Dagur Thorsteinsson
      "Gylfi Sigurdsson", // Gylfi Sigurdsson
      "Johann Berg Gudmundsson", // Johann Berg Gudmundsson
      "Orri Oskarsson", // Orri Oskarsson
    ],null],
    471: ["3-4-1-2", [
      "Wojciech Szczesny", // Wojciech Szczesny
      "Kamil Glik", // Kamil Glik
      "Jakub Kiwior", // Jakub Kiwior
      "Jan Bednarek", // Jan Bednarek
      "Maciej Rybus", // Maciej Rybus
      "Grzegorz Krychowiak", // Grzegorz Krychowiak
      "Piotr Zielinski", // Piotr Zielinski
      "Bartosz Bereszynski", // Bartosz Bereszynski
      "Sebastian Szymanski", // Sebastian Szymanski
      "Robert Lewandowski", // Robert Lewandowski
      "Krzysztof Piatek", // Krzysztof Piatek
    ],["GK","CB","CB","CB","LB","DM","CM","RB","AM","ST","ST"]],
    472: ["5-3-2", [
      "Jan Oblak", // Jan Oblak
      "Bojan Jokic", // Bojan Jokic
      "Jaka Bijol", // Jaka Bijol
      "Bostjan Cesar", // Bostjan Cesar
      "Vanja Drkusic", // Vanja Drkusic
      "Zan Karnicnik", // Zan Karnicnik
      "Andraz Kirm", // Andraz Kirm
      "Aleksandar Radosavljevic", // Aleksandar Radosavljevic
      "Sandi Lovric", // Sandi Lovric
      "Zan Vipotnik", // Zan Vipotnik
      "Jan Mlakar", // Jan Mlakar
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    473: ["3-2-4-1", [
      "Florin Nita", // Florin Nita
      "Andrei Burca", // Andrei Burca
      "Radu Dragusin", // Radu Dragusin
      "Virgil Ghita", // Virgil Ghita
      "Vlad Chiriches", // Vlad Chiriches
      "Razvan Marin", // Razvan Marin
      "Alexandru Mitrita", // Alexandru Mitrita
      "Vlad Dragomir", // Vlad Dragomir
      "Nicolae Stanciu", // Nicolae Stanciu
      "Dennis Man", // Dennis Man
      "Claudiu Keseru", // Claudiu Keseru
    ],null],
    474: ["5-3-2", [
      "Patrick Pentz", // Patrick Pentz
      "Phillipp Mwene", // Phillipp Mwene
      "David Alaba", // David Alaba
      "Philipp Lienhart", // Philipp Lienhart
      "Stefan Posch", // Stefan Posch
      "Konrad Laimer", // Konrad Laimer
      "Marcel Sabitzer", // Marcel Sabitzer
      "Nicolas Seiwald", // Nicolas Seiwald
      "Xaver Schlager", // Xaver Schlager
      "Sasa Kalajdzic", // Sasa Kalajdzic
      "Michael Gregoritsch", // Michael Gregoritsch
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    475: ["3-4-2-1", [
      "Yann Sommer", // Yann Sommer
      "Manuel Akanji", // Manuel Akanji
      "Ricardo Rodriguez", // Ricardo Rodriguez
      "Fabian Schar", // Fabian Schar
      "Ulisses Garcia", // Ulisses Garcia
      "Denis Zakaria", // Denis Zakaria
      "Remo Freuler", // Remo Freuler
      "Silvan Widmer", // Silvan Widmer
      "Xherdan Shaqiri", // Xherdan Shaqiri
      "Tranquillo Barnetta", // Tranquillo Barnetta
      "Breel Embolo", // Breel Embolo
    ],null],
    476: ["5-3-2", [
      "Caoimhin Kelleher", // Caoimhin Kelleher
      "Enda Stevens", // Enda Stevens
      "Nathan Collins", // Nathan Collins
      "Dara O'Shea", // Dara O'Shea
      "John Egan", // John Egan
      "Seamus Coleman", // Seamus Coleman
      "Jason Knight", // Jason Knight
      "Jeff Hendrick", // Jeff Hendrick
      "James McCarthy", // James McCarthy
      "Troy Parrott", // Troy Parrott
      "Shane Long", // Shane Long
    ],["GK","LB","CB","CB","CB","RB","CM","CM","CM","ST","ST"]],
    477: ["4-1-3-2", [
      "Dominik Livakovic", // Dominik Livakovic
      "Borna Sosa", // Borna Sosa
      "Josko Gvardiol", // Josko Gvardiol
      "Dejan Lovren", // Dejan Lovren
      "Sime Vrsaljko", // Sime Vrsaljko
      "Marcelo Brozovic", // Marcelo Brozovic
      "Luka Modric", // Luka Modric
      "Mateo Kovacic", // Mateo Kovacic
      "Ivan Rakitic", // Ivan Rakitic
      "Andrej Kramaric", // Andrej Kramaric
      "Mario Mandzukic", // Mario Mandzukic
    ],null],
    479: ["3-2-4-1", [
      "Kasper Schmeichel", // Kasper Schmeichel
      "Andreas Christensen", // Andreas Christensen
      "Jannik Vestergaard", // Jannik Vestergaard
      "Joachim Andersen", // Joachim Andersen
      "Thomas Delaney", // Thomas Delaney
      "Victor Froholdt", // Victor Froholdt
      "Pione Sisto", // Pione Sisto
      "Christian Eriksen", // Christian Eriksen
      "Mikkel Damsgaard", // Mikkel Damsgaard
      "Andreas Skov Olsen", // Andreas Skov Olsen
      "Yussuf Poulsen", // Yussuf Poulsen
    ],["GK","CB","CB","CB","CM","CM","LW","AM","AM","RW","ST"]],
    480: ["3-4-2-1", [
      "Denes Dibusz", // Denes Dibusz
      "Willi Orban", // Willi Orban
      "Marton Dardai", // Marton Dardai
      "Attila Szalai", // Attila Szalai
      "Milos Kerkez", // Milos Kerkez
      "Milan Vitalis", // Milan Vitalis
      "Andras Schafer", // Andras Schafer
      "Attila Fiola", // Attila Fiola
      "Dominik Szoboszlai", // Dominik Szoboszlai
      "Balazs Dzsudzsak", // Balazs Dzsudzsak
      "Daniel Lukacs", // Daniel Lukacs
    ],["GK","CB","CB","CB","LB","CM","CM","RB","AM","AM","ST"]],
    483: ["4-3-1-2", [
      "Dumitru Celeadnic", // Dumitru Celeadnic
      "Sergiu Platica", // Sergiu Platica
      "Veaceslav Posmac", // Veaceslav Posmac
      "Artur Craciun", // Artur Craciun
      "Ioan-Calin Revenco", // Ioan-Calin Revenco
      "Artur Ionita", // Artur Ionita
      "Cristian Dros", // Cristian Dros
      "Victor Bogaciuc", // Victor Bogaciuc
      "Victor Stina", // Victor Stina
      "Ion Nicolaescu", // Ion Nicolaescu
      "Vitalie Damascan", // Vitalie Damascan
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","ST","ST"]],
    484: ["4-2-3-1", [
      "Stefan Tarnovanu", // Stefan Tarnovanu
      "Risto Radunovic", // Risto Radunovic
      "Siyabonga Ngezana", // Siyabonga Ngezana
      "Mihai Popescu", // Mihai Popescu
      "Valentin Cretu", // Valentin Cretu
      "Vlad Chiriches", // Vlad Chiriches
      "Juri Cisotti", // Juri Cisotti
      "Octavian Popescu", // Octavian Popescu
      "Darius Olaru", // Darius Olaru
      "David Miculescu", // David Miculescu
      "Daniel Birligea", // Daniel Birligea
    ],null],
    489: ["4-3-3", [
      "L. Kalinic", // L. Kalinic
      "I. Diallo", // I. Diallo
      "Ferro", // Ferro
      "F. Uremovic", // F. Uremovic
      "F. Moufi", // F. Moufi
      "V. Odjidja-Ofoe", // V. Odjidja-Ofoe
      "J. Vukovic", // J. Vukovic
      "M. Fossati", // M. Fossati
      "S. Biuk", // S. Biuk
      "N. Kalinic", // N. Kalinic
      "Jairo", // Jairo
    ],null],
    493: ["4-2-3-1", [
      "Andriy Pyatov", // Andriy Pyatov
      "Ismaily", // Ismaily
      "Mykola Matvienko", // Mykola Matvienko
      "Yaroslav Rakitskyi", // Yaroslav Rakitskyi
      "Darijo Srna", // Darijo Srna
      "Taras Stepanenko", // Taras Stepanenko
      "Fred", // Fred
      "Taison", // Taison
      "Georgiy Sudakov", // Georgiy Sudakov
      "Marlos", // Marlos
      "Luiz Adriano", // Luiz Adriano
    ],null],
    494: ["4-2-3-1", [
      "Antonin Kinsky", // Antonin Kinsky
      "El Hadji Malick Diouf", // El Hadji Malick Diouf
      "David Zima", // David Zima
      "Igoh Ogbu", // Igoh Ogbu
      "Alexander Bah", // Alexander Bah
      "Tomas Soucek", // Tomas Soucek
      "Christos Zafeiris", // Christos Zafeiris
      "Lukas Provod", // Lukas Provod
      "Ondrej Lingr", // Ondrej Lingr
      "David Doudera", // David Doudera
      "Tomas Chory", // Tomas Chory
    ],null],
    497: ["4-4-2", [
      "Andrey Kudravets", // Andrey Kudravets
      "Filip Mladenovic", // Filip Mladenovic
      "Marko Simic", // Marko Simic
      "Egor Filipenko", // Egor Filipenko
      "Anri Khagush", // Anri Khagush
      "Aleksandr Hleb", // Aleksandr Hleb
      "Renan Bressan", // Renan Bressan
      "Valeriy Bocherov", // Valeriy Bocherov
      "Sergey Krivets", // Sergey Krivets
      "Callum Hudson-Odoi", // Callum Hudson-Odoi
      "Artem Kontsevoy", // Artem Kontsevoy
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    510: ["4-3-3", [
      "I. Austbo", // I. Austbo
      "K. Haugen", // K. Haugen
      "D. Brekalo", // D. Brekalo
      "I. Sigurdsson", // I. Sigurdsson
      "A. Danielsen", // A. Danielsen
      "A. Ibrahim", // A. Ibrahim
      "J. Jorgensen", // J. Jorgensen
      "J. Bell", // J. Bell
      "S. Adegbenro", // S. Adegbenro
      "V. Berisha", // V. Berisha
      "Y. de Lanlay", // Y. de Lanlay
    ],null],
    519: ["4-2-3-1", [
      "Niklas Hedl", // Niklas Hedl
      "Maximilian Ullmann", // Maximilian Ullmann
      "Serge-Philippe Raux-Yao", // Serge-Philippe Raux-Yao
      "Nenad Cvetkovic", // Nenad Cvetkovic
      "Bendeguz Bolla", // Bendeguz Bolla
      "Lukas Grgic", // Lukas Grgic
      "Mamadou Sangare", // Mamadou Sangare
      "Petter Nosa Dahl", // Petter Nosa Dahl
      "Thomas Murg", // Thomas Murg
      "Nicolas Kuhn", // Nicolas Kuhn
      "Robert Beric", // Robert Beric
    ],null],
    521: ["5-2-3", [
      "Dominik Takac", // Dominik Takac
      "Lucas Lovat", // Lucas Lovat
      "Lorenzo Burnet", // Lorenzo Burnet
      "Guram Kashia", // Guram Kashia
      "Kenan Bajric", // Kenan Bajric
      "Cesar Blackman", // Cesar Blackman
      "Joeri de Kamps", // Joeri de Kamps
      "Alen Mustafic", // Alen Mustafic
      "Andraz Sporar", // Andraz Sporar
      "David Strelec", // David Strelec
      "Tigran Barseghyan", // Tigran Barseghyan
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "FWD", "FWD", "FWD"]],
    524: ["3-3-3-1", [
      "Daniel Peretz", // Daniel Peretz
      "Nemanja Stojic", // Nemanja Stojic
      "Luis Hernandez", // Luis Hernandez
      "Raz Shlomo", // Raz Shlomo
      "Nosa Igiebor", // Nosa Igiebor
      "Itamar Noy", // Itamar Noy
      "Dor Peretz", // Dor Peretz
      "Parfait Guiagon", // Parfait Guiagon
      "Kervin Andrade", // Kervin Andrade
      "Weslley Patati", // Weslley Patati
      "Dor Turgeman", // Dor Turgeman
    ],null],
    541: ["4-2-3-1", [
      "Aleksandar Jovanovic", // Aleksandar Jovanovic
      "Mario Jurcevic", // Mario Jurcevic
      "Svetozar Markovic", // Svetozar Markovic
      "Mihajlo Ilic", // Mihajlo Ilic
      "Nikola Aksentijevic", // Nikola Aksentijevic
      "Vanja Dragojevic", // Vanja Dragojevic
      "Ognjen Ugresic", // Ognjen Ugresic
      "Nemanja Tomic", // Nemanja Tomic
      "Bibars Natcho", // Bibars Natcho
      "Aldo Kalulu", // Aldo Kalulu
      "Aleksandar Mitrovic", // Aleksandar Mitrovic
    ],null],
    551: ["4-4-2", [
      "Adi Adilovic", // Adi Adilovic
      "Nidal Celik", // Nidal Celik
      "Nihad Mujakic", // Nihad Mujakic
      "Marko Mihojevic", // Marko Mihojevic
      "Filip Jovic", // Filip Jovic
      "Gojko Cimirot", // Gojko Cimirot
      "Ivan Sesar", // Ivan Sesar
      "Amar Rahmanovic", // Amar Rahmanovic
      "Dal Varesanovic", // Dal Varesanovic
      "Giorgi Guliashvili", // Giorgi Guliashvili
      "Mihael Mlinaric", // Mihael Mlinaric
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    552: ["4-2-3-1", [
      "Jose Sa", // Jose Sa
      "Luis Martins", // Luis Martins
      "Zainadine", // Zainadine
      "Jorge Saenz", // Jorge Saenz
      "Bebeto", // Bebeto
      "Danilo Pereira", // Danilo Pereira
      "Tiago Rodrigues", // Tiago Rodrigues
      "Ricardo Valente", // Ricardo Valente
      "Danny", // Danny
      "Geny Catamo", // Geny Catamo
      "Dyego Sousa", // Dyego Sousa
    ],null],
    557: ["3-5-2", [
      "L. Zigi", // L. Zigi
      "Y. Musavu-King", // Y. Musavu-King
      "K. Haggui", // K. Haggui
      "M. Vilotic", // M. Vilotic
      "C. Okoroji", // C. Okoroji
      "Jordi Quintilla", // Jordi Quintilla
      "Everton Luiz", // Everton Luiz
      "L. Gortler", // L. Gortler
      "A. Vallci", // A. Vallci
      "A. Bunjaku", // A. Bunjaku
      "C. Akolo", // C. Akolo
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    559: ["4-4-2", [
      "Arnaud Bodart", // Arnaud Bodart
      "Nicolas Gavory", // Nicolas Gavory
      "Konstantinos Laifis", // Konstantinos Laifis
      "Jelle Van Damme", // Jelle Van Damme
      "Collins Fai", // Collins Fai
      "Maxime Lestienne", // Maxime Lestienne
      "Gojko Cimirot", // Gojko Cimirot
      "Samuel Bastien", // Samuel Bastien
      "Mehdi Carcela-Gonzalez", // Mehdi Carcela-Gonzalez
      "Michy Batshuayi", // Michy Batshuayi
      "Renaud Emond", // Renaud Emond
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    562: ["4-3-3", [
      "P. Jehle", // P. Jehle
      "A. Borgmann", // A. Borgmann
      "P. Pergl", // P. Pergl
      "Y. Schmid", // Y. Schmid
      "P. Dorn", // P. Dorn
      "M. Costanzo", // M. Costanzo
      "D. Janjatovic", // D. Janjatovic
      "S. Kukuruzovic", // S. Kukuruzovic
      "S. Lang", // S. Lang
      "M. Caballero", // M. Caballero
      "G. Zarate", // G. Zarate
    ],null],
    570: ["3-4-3", [
      "S. Mignolet", // S. Mignolet
      "Luan Peres", // Luan Peres
      "S. Deli", // S. Deli
      "B. Mechele", // B. Mechele
      "F. Maouassa", // F. Maouassa
      "M. Rits", // M. Rits
      "Tomas Pina", // Tomas Pina
      "Clinton Mata", // Clinton Mata
      "N. Lang", // N. Lang
      "Igor Thiago", // Igor Thiago
      "Felipe Gedoz", // Felipe Gedoz
    ],null],
    572: ["4-1-4-1", [
      "Jonas Lossl", // Jonas Lossl
      "Filip Novak", // Filip Novak
      "Erik Sviatchenko", // Erik Sviatchenko
      "Kian Hansen", // Kian Hansen
      "Joel Andersson", // Joel Andersson
      "Tim Sparv", // Tim Sparv
      "Pione Sisto", // Pione Sisto
      "Jakob Poulsen", // Jakob Poulsen
      "Kristoffer Olsson", // Kristoffer Olsson
      "Gustav Isaksen", // Gustav Isaksen
      "Paul Onuachu", // Paul Onuachu
    ],null],
    575: ["4-3-1-2", [
      "Frederik Ronnow", // Frederik Ronnow
      "Riza Durmisi", // Riza Durmisi
      "Martin Albrechtsen", // Martin Albrechtsen
      "Anthony Jung", // Anthony Jung
      "Johan Larsson", // Johan Larsson
      "Daniel Wass", // Daniel Wass
      "Josip Radosevic", // Josip Radosevic
      "Lebogang Phiri", // Lebogang Phiri
      "Hany Mukhtar", // Hany Mukhtar
      "Teemu Pukki", // Teemu Pukki
      "Kamil Wilczek", // Kamil Wilczek
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","ST","ST"]],
    578: ["4-3-3", [
      "Danny Ward", // Danny Ward
      "Neco Williams", // Neco Williams
      "Chris Mepham", // Chris Mepham
      "Joe Rodon", // Joe Rodon
      "Connor Roberts", // Connor Roberts
      "Joe Allen", // Joe Allen
      "Ethan Ampadu", // Ethan Ampadu
      "Josh Sheehan", // Josh Sheehan
      "Sorba Thomas", // Sorba Thomas
      "Kieffer Moore", // Kieffer Moore
      "Gareth Bale", // Gareth Bale
    ],null],
    579: ["3-4-3", [
      "Arsen Beglaryan", // Arsen Beglaryan
      "Varazdat Haroyan", // Varazdat Haroyan
      "Georgiy Harutyunyan", // Georgiy Harutyunyan
      "Erik Piloyan", // Erik Piloyan
      "Edgar Grigoryan", // Edgar Grigoryan
      "Karen Muradyan", // Karen Muradyan
      "Henrikh Mkhitaryan", // Henrikh Mkhitaryan
      "Kamo Hovhannisyan", // Kamo Hovhannisyan
      "Zhirayr Shaghoyan", // Zhirayr Shaghoyan
      "Artur Miranyan", // Artur Miranyan
      "Tigran Barseghyan", // Tigran Barseghyan
    ],null],
    580: ["3-5-2", [
      "Craig Gordon", // Craig Gordon
      "Jack Hendry", // Jack Hendry
      "Scott McKenna", // Scott McKenna
      "Christophe Berra", // Christophe Berra
      "Kieran Tierney", // Kieran Tierney
      "Kenny McLean", // Kenny McLean
      "Scott McTominay", // Scott McTominay
      "Lewis Ferguson", // Lewis Ferguson
      "Aaron Hickey", // Aaron Hickey
      "Lyndon Dykes", // Lyndon Dykes
      "Che Adams", // Che Adams
    ],["GK","CB","CB","CB","LB","CM","CM","CM","RB","ST","ST"]],
    581: ["5-3-2", [
      "Shahrudin Mahammadaliyev", // Shahrudin Mahammadaliyev
      "Toral Bayramov", // Toral Bayramov
      "Badavi Huseynov", // Badavi Huseynov
      "Bahlul Mustafazada", // Bahlul Mustafazada
      "Rahil Mammadov", // Rahil Mammadov
      "Qismat Aliyev", // Qismat Aliyev
      "Emin Mahmudov", // Emin Mahmudov
      "Elvin Camalov", // Elvin Camalov
      "Aleksey Isayev", // Aleksey Isayev
      "Mahir Emreli", // Mahir Emreli
      "Musa Qurbanly", // Musa Qurbanly
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    582: ["4-2-3-1", [
      "Anthony Moris", // Anthony Moris
      "Dirk Carlson", // Dirk Carlson
      "Lars Gerson", // Lars Gerson
      "Seid Korac", // Seid Korac
      "Laurent Jans", // Laurent Jans
      "Mathias Olesen", // Mathias Olesen
      "Tomas Moreira", // Tomas Moreira
      "Yvandro Borges Sanches", // Yvandro Borges Sanches
      "Sebastien Thill", // Sebastien Thill
      "Vincent Thill", // Vincent Thill
      "Gerson Rodrigues", // Gerson Rodrigues
    ],null],
    583: ["4-4-2", [
      "Pavel Pavlyuchenko", // Pavel Pavlyuchenko
      "Vladislav Malkevich", // Vladislav Malkevich
      "Aleksandr Martynovich", // Aleksandr Martynovich
      "Zakhar Volkov", // Zakhar Volkov
      "Roman Begunov", // Roman Begunov
      "Artem Kontsevoy", // Artem Kontsevoy
      "Nikita Korzun", // Nikita Korzun
      "Maks Ebong", // Maks Ebong
      "Pavel Sedko", // Pavel Sedko
      "Vitaliy Lisakovich", // Vitaliy Lisakovich
      "Trofim Melnichenko", // Trofim Melnichenko
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    584: ["3-3-3-1", [
      "Giorgi Loria", // Giorgi Loria
      "Guram Kashia", // Guram Kashia
      "Lasha Dvali", // Lasha Dvali
      "Luka Lochoshvili", // Luka Lochoshvili
      "Giorgi Kochorashvili", // Giorgi Kochorashvili
      "Nika Kvekveskiri", // Nika Kvekveskiri
      "Sandro Altunashvili", // Sandro Altunashvili
      "Zuriko Davitashvili", // Zuriko Davitashvili
      "Giorgi Chakvetadze", // Giorgi Chakvetadze
      "Giorgi Chanturia", // Giorgi Chanturia
      "Davit Volkovi", // Davit Volkovi
    ],null],
    585: ["4-3-3", [
      "Thomas Strakosha", // Thomas Strakosha
      "Mario Mitaj", // Mario Mitaj
      "Arlind Ajeti", // Arlind Ajeti
      "Berat Djimsiti", // Berat Djimsiti
      "Elseid Hysaj", // Elseid Hysaj
      "Qazim Laci", // Qazim Laci
      "Kristjan Asllani", // Kristjan Asllani
      "Ledian Memushaj", // Ledian Memushaj
      "Myrto Uzuni", // Myrto Uzuni
      "Rey Manaj", // Rey Manaj
      "Jasir Asani", // Jasir Asani
    ],null],
    586: ["4-3-3", [
      "Bailey Peacock-Farrell", // Bailey Peacock-Farrell
      "Jamal Lewis", // Jamal Lewis
      "Paddy McNair", // Paddy McNair
      "Ciaron Brown", // Ciaron Brown
      "Brodie Spencer", // Brodie Spencer
      "George Saville", // George Saville
      "Shea Charles", // Shea Charles
      "Isaac Price", // Isaac Price
      "Shane Ferguson", // Shane Ferguson
      "Josh Magennis", // Josh Magennis
      "Paul Smyth", // Paul Smyth
    ],null],
    587: ["4-2-3-1", [
      "Iker Alvarez", // Iker Alvarez
      "Joan Cervos", // Joan Cervos
      "Moises San Nicolas", // Moises San Nicolas
      "Marc Vales", // Marc Vales
      "Jesus Rubio", // Jesus Rubio
      "Marc Rebes", // Marc Rebes
      "Ot Remolins", // Ot Remolins
      "Jordi Alaez", // Jordi Alaez
      "Marc Pujol", // Marc Pujol
      "Alex Martinez", // Alex Martinez
      "Cucu", // Cucu
    ],null],
    588: ["4-4-1-1", [
      "Edoardo Colombo", // Edoardo Colombo
      "Alessandro Tosi", // Alessandro Tosi
      "Filippo Fabbri", // Filippo Fabbri
      "Dante Rossi", // Dante Rossi
      "Giacomo Benvenuti", // Giacomo Benvenuti
      "Andrea Contadini", // Andrea Contadini
      "Marcello Mularoni", // Marcello Mularoni
      "Alessandro Golinucci", // Alessandro Golinucci
      "Filippo Berardi", // Filippo Berardi
      "Matteo Vitaioli", // Matteo Vitaioli
      "Nicola Nanni", // Nicola Nanni
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","AM","ST"]],
    589: ["5-3-2", [
      "Benjamin Buchel", // Benjamin Buchel
      "Maximilian Goppel", // Maximilian Goppel
      "Jens Hofer", // Jens Hofer
      "Niklas Beck", // Niklas Beck
      "Andreas Malin", // Andreas Malin
      "Nicolas Hasler", // Nicolas Hasler
      "Aron Sele", // Aron Sele
      "Sandro Wieser", // Sandro Wieser
      "Livio Meier", // Livio Meier
      "Ferhat Saglam", // Ferhat Saglam
      "Fabio Notaro", // Fabio Notaro
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    596: ["4-1-2-1-2", [
      "V. Gabulov", // V. Gabulov
      "A. Buttner", // A. Buttner
      "C. Samba", // C. Samba
      "T. Hubocan", // T. Hubocan
      "I. Tsallagov", // I. Tsallagov
      "I. Denisov", // I. Denisov
      "B. Dzsudzsak", // B. Dzsudzsak
      "A. Ionov", // A. Ionov
      "M. Valbuena", // M. Valbuena
      "A. Kokorin", // A. Kokorin
      "Wanderson", // Wanderson
    ],["GK","LB","CB","CB","RB","DM","LW","RW","AM","ST","ST"]],
    597: ["4-2-3-1", [
      "D. Livakovic", // D. Livakovic
      "B. Mykhailichenko", // B. Mykhailichenko
      "K. Theophile-Catherine", // K. Theophile-Catherine
      "J. Sutalo", // J. Sutalo
      "Ivo Pinto", // Ivo Pinto
      "A. Ademi", // A. Ademi
      "M. Baturina", // M. Baturina
      "M. Orsic", // M. Orsic
      "Dani Olmo", // Dani Olmo
      "D. Spikic", // D. Spikic
      "B. Petkovic", // B. Petkovic
    ],null],
    598: ["3-5-2", [
      "Frederik Ronnow", // Frederik Ronnow
      "Danilho Doekhi", // Danilho Doekhi
      "Robin Knoche", // Robin Knoche
      "Diogo Leite", // Diogo Leite
      "Robin Gosens", // Robin Gosens
      "Janik Haberer", // Janik Haberer
      "Rani Khedira", // Rani Khedira
      "Grischa Promel", // Grischa Promel
      "Christopher Trimmel", // Christopher Trimmel
      "Max Kruse", // Max Kruse
      "Taiwo Awoniyi", // Taiwo Awoniyi
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","FW","ST"]],
    605: ["4-3-3", [
      "A. Paschalakis", // A. Paschalakis
      "Sidcley", // Sidcley
      "Ricardo Costa", // Ricardo Costa
      "Miguel Vitor", // Miguel Vitor
      "Rodrigo", // Rodrigo
      "Filipe Soares", // Filipe Soares
      "P. Wernbloom", // P. Wernbloom
      "Tiago Dantas", // Tiago Dantas
      "Garry Rodrigues", // Garry Rodrigues
      "Nelson Oliveira", // Nelson Oliveira
      "Leo Jaba", // Leo Jaba
    ],null],
    606: ["4-2-3-1", [
      "Koen Van Langendonck", // Koen Van Langendonck
      "Maxim De Cuyper", // Maxim De Cuyper
      "Luka Vuskovic", // Luka Vuskovic
      "Roman Neustadter", // Roman Neustadter
      "Bryan Reynolds", // Bryan Reynolds
      "Dogucan Haspolat", // Dogucan Haspolat
      "Nicolas Madsen", // Nicolas Madsen
      "Nacer Chadli", // Nacer Chadli
      "Isa Sakamoto", // Isa Sakamoto
      "Allahyar Sayyadmanesh", // Allahyar Sayyadmanesh
      "Matija Frigan", // Matija Frigan
    ],null],
    607: ["4-3-3", [
      "Nicolai Larsen", // Nicolai Larsen
      "Andreas Poulsen", // Andreas Poulsen
      "Dennis Flinta", // Dennis Flinta
      "Tobias Salquist", // Tobias Salquist
      "Jens Martin Gammelby", // Jens Martin Gammelby
      "Anders Klynge", // Anders Klynge
      "Mark Brink", // Mark Brink
      "Pelle Mattsson", // Pelle Mattsson
      "Robert Skov", // Robert Skov
      "Tonni Adamsen", // Tonni Adamsen
      "Rasmus Carstensen", // Rasmus Carstensen
    ],null],
    614: ["3-3-3-1", [
      "Ivan Dyulgerov", // Ivan Dyulgerov
      "Munashe Garananga", // Munashe Garananga
      "Nana Kwame Boakye", // Nana Kwame Boakye
      "Ante Kulusic", // Ante Kulusic
      "Amine Talal", // Amine Talal
      "Fernando Costanza", // Fernando Costanza
      "Vyacheslav Sharpar", // Vyacheslav Sharpar
      "Papa Ndiaga Yade", // Papa Ndiaga Yade
      "Giannis-Fivos Botos", // Giannis-Fivos Botos
      "Artur Serobyan", // Artur Serobyan
      "David Ankeye", // David Ankeye
    ],null],
    615: ["4-4-2", [
      "J. Talbot", // J. Talbot
      "D. Leahy", // D. Leahy
      "R. Lopes", // R. Lopes
      "K. Nowak", // K. Nowak
      "A. Lyons", // A. Lyons
      "L. Burt", // L. Burt
      "J. Flores", // J. Flores
      "D. Devoy", // D. Devoy
      "J. O'Sullivan", // J. O'Sullivan
      "G. Kelly", // G. Kelly
      "D. Corcoran", // D. Corcoran
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    620: ["4-3-3", [
      "A. Ahamada", // A. Ahamada
      "R. Kristiansen", // R. Kristiansen
      "V. Wormgoor", // V. Wormgoor
      "B. Acosta", // B. Acosta
      "A. Nouri", // A. Nouri
      "F. Haugen", // F. Haugen
      "S. Nilsen", // S. Nilsen
      "R. Jenssen", // R. Jenssen
      "E. Huseklepp", // E. Huseklepp
      "B. Finne", // B. Finne
      "G. Koomson", // G. Koomson
    ],null],
    622: ["3-4-3", [
      "D. Dibusz", // D. Dibusz
      "R. Thelander", // R. Thelander
      "M. Blazic", // M. Blazic
      "S. Mmaee", // S. Mmaee
      "C. Ramirez", // C. Ramirez
      "A. Laidouni", // A. Laidouni
      "Somalia", // Somalia
      "E. Botka", // E. Botka
      "M. Uzuni", // M. Uzuni
      "A. Pesic", // A. Pesic
      "A. Traore", // A. Traore
    ],null],
    624: ["4-3-3", [
      "Rais M'Bolhi", // Rais M'Bolhi
      "Faouzi Ghoulam", // Faouzi Ghoulam
      "Aissa Mandi", // Aissa Mandi
      "Rafik Halliche", // Rafik Halliche
      "Youcef Atal", // Youcef Atal
      "Hassan Yebda", // Hassan Yebda
      "Nabil Bentaleb", // Nabil Bentaleb
      "Saphir Taider", // Saphir Taider
      "Yacine Brahimi", // Yacine Brahimi
      "Islam Slimani", // Islam Slimani
      "Riyad Mahrez", // Riyad Mahrez
    ],null],
    627: ["3-4-2-1", [
      "Eiji Kawashima", // Eiji Kawashima
      "Maya Yoshida", // Maya Yoshida
      "Hiroki Ito", // Hiroki Ito
      "Makoto Hasebe", // Makoto Hasebe
      "Yuto Nagatomo", // Yuto Nagatomo
      "Kaishu Sano", // Kaishu Sano
      "Ao Tanaka", // Ao Tanaka
      "Hiroki Sakai", // Hiroki Sakai
      "Daichi Kamada", // Daichi Kamada
      "Keisuke Honda", // Keisuke Honda
      "Shinji Okazaki", // Shinji Okazaki
    ],null],
    628: ["3-4-2-1", [
      "Mathew Ryan", // Mathew Ryan
      "Harry Souttar", // Harry Souttar
      "Trent Sainsbury", // Trent Sainsbury
      "Alessandro Circati", // Alessandro Circati
      "Aziz Behich", // Aziz Behich
      "Riley McGree", // Riley McGree
      "Aaron Mooy", // Aaron Mooy
      "Luke Wilkshire", // Luke Wilkshire
      "Tom Rogic", // Tom Rogic
      "Brett Holman", // Brett Holman
      "Mitchell Duke", // Mitchell Duke
    ],["GK","CB","CB","CB","LB","CM","CM","RB","AM","AM","ST"]],
    635: ["3-5-2", [
      "N. Townsend", // N. Townsend
      "M. Demetriou", // M. Demetriou
      "M. Dolan", // M. Dolan
      "M. O'Brien", // M. O'Brien
      "A. Lewis", // A. Lewis
      "A. Crofts", // A. Crofts
      "B. Morris", // B. Morris
      "A. Wildig", // A. Wildig
      "L. Shephard", // L. Shephard
      "R. Taylor", // R. Taylor
      "F. Nouble", // F. Nouble
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    642: ["4-4-2", [
      "P. Farman", // P. Farman
      "B. Burns", // B. Burns
      "J. Chester", // J. Chester
      "N. Canavan", // N. Canavan
      "D. Worrall", // D. Worrall
      "J. Kay", // J. Kay
      "T. White", // T. White
      "M. Jones", // M. Jones
      "B. Whitfield", // B. Whitfield
      "D. Telford", // D. Telford
      "G. Garner", // G. Garner
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    653: ["3-5-2", [
      "Neblu", // Neblu
      "Bastos", // Bastos
      "Buatu", // Buatu
      "Zuela", // Zuela
      "Dede", // Dede
      "Fredy", // Fredy
      "Maestro", // Maestro
      "Flavio", // Flavio
      "Bruno Gaspar", // Bruno Gaspar
      "Manucho", // Manucho
      "Igor Vetokele", // Igor Vetokele
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    654: ["4-3-3", [
      "Edouard Mendy", // Edouard Mendy
      "Ismail Jakobs", // Ismail Jakobs
      "Kalidou Koulibaly", // Kalidou Koulibaly
      "Abdou Diallo", // Abdou Diallo
      "Youssouf Sabaly", // Youssouf Sabaly
      "Lamine Camara", // Lamine Camara
      "Nampalys Mendy", // Nampalys Mendy
      "Pape Matar Sarr", // Pape Matar Sarr
      "Sadio Mane", // Sadio Mane
      "Boulaye Dia", // Boulaye Dia
      "Krepin Diatta", // Krepin Diatta
    ],null],
    655: ["4-3-3", [
      "Mohammed Al-Owais", // Mohammed Al-Owais
      "Yasser Al-Shahrani", // Yasser Al-Shahrani
      "Abdulelah Al-Amri", // Abdulelah Al-Amri
      "Osama Hawsawi", // Osama Hawsawi
      "Saud Abdulhamid", // Saud Abdulhamid
      "Mohamed Kanno", // Mohamed Kanno
      "Abdullah Otayf", // Abdullah Otayf
      "Salman Al-Faraj", // Salman Al-Faraj
      "Salem Al-Dawsari", // Salem Al-Dawsari
      "Firas Al-Buraikan", // Firas Al-Buraikan
      "Fahad Al-Muwallad", // Fahad Al-Muwallad
    ],null],
    656: ["4-3-3", [
      "Andre Onana", // Andre Onana
      "Benoit Assou-Ekotto", // Benoit Assou-Ekotto
      "Nicolas Nkoulou", // Nicolas Nkoulou
      "Joel Matip", // Joel Matip
      "Allan Nyom", // Allan Nyom
      "Pierre Kunde", // Pierre Kunde
      "Stephane Mbia", // Stephane Mbia
      "Frank Anguissa", // Frank Anguissa
      "Georges-Kevin Nkoudou", // Georges-Kevin Nkoudou
      "Eric Maxim Choupo-Moting", // Eric Maxim Choupo-Moting
      "Bryan Mbeumo", // Bryan Mbeumo
    ],null],
    657: ["4-3-3", [
      "Francis Uzoho", // Francis Uzoho
      "Juwon Oshaniwa", // Juwon Oshaniwa
      "Semi Ajayi", // Semi Ajayi
      "Joseph Yobo", // Joseph Yobo
      "Bright Osayi-Samuel", // Bright Osayi-Samuel
      "Joe Aribo", // Joe Aribo
      "Wilfred Ndidi", // Wilfred Ndidi
      "Lukman Haruna", // Lukman Haruna
      "Ahmed Musa", // Ahmed Musa
      "Victor Osimhen", // Victor Osimhen
      "Victor Moses", // Victor Moses
    ],null],
    658: ["4-3-3", [
      "Junling Yan", // Junling Yan
      "Lei Li", // Lei Li
      "Chenjie Zhu", // Chenjie Zhu
      "Tyias Browning", // Tyias Browning
      "Zexiang Yang", // Zexiang Yang
      "Xin Xu", // Xin Xu
      "Shangyuan Wang", // Shangyuan Wang
      "Tianyi Gao", // Tianyi Gao
      "Shihao Wei", // Shihao Wei
      "Yuning Zhang", // Yuning Zhang
      "Wenneng Xie", // Wenneng Xie
    ],null],
    659: ["4-2-3-1", [
      "Aymen Dahmen", // Aymen Dahmen
      "Ali Maaloul", // Ali Maaloul
      "Yassine Meriah", // Yassine Meriah
      "Montassar Talbi", // Montassar Talbi
      "Mohamed Drager", // Mohamed Drager
      "Ellyes Skhiri", // Ellyes Skhiri
      "Ferjani Sassi", // Ferjani Sassi
      "Naim Sliti", // Naim Sliti
      "Anis Ben Slimane", // Anis Ben Slimane
      "Anice Badri", // Anice Badri
      "Firas Chaouat", // Firas Chaouat
    ],null],
    660: ["4-2-3-1", [
      "Matt Turner", // Matt Turner
      "Antonee Robinson", // Antonee Robinson
      "Tim Ream", // Tim Ream
      "Chris Richards", // Chris Richards
      "Sergino Dest", // Sergino Dest
      "Tyler Adams", // Tyler Adams
      "Weston McKennie", // Weston McKennie
      "Fabian Johnson", // Fabian Johnson
      "Malik Tillman", // Malik Tillman
      "Christian Pulisic", // Christian Pulisic
      "Folarin Balogun", // Folarin Balogun
    ],null],
    789: ["4-2-3-1", [
      "Irfan Can Egribayat", // Irfan Can Egribayat
      "Berkan Emir", // Berkan Emir
      "Titi", // Titi
      "Malcom Bokele", // Malcom Bokele
      "Lamine Gassama", // Lamine Gassama
      "Anthony Dennis", // Anthony Dennis
      "Soner Aydogdu", // Soner Aydogdu
      "Serdar Gurler", // Serdar Gurler
      "David Tijanic", // David Tijanic
      "Halil Akbunar", // Halil Akbunar
      "Juan", // Juan
    ],null],
    793: ["3-4-3", [
      "G. Arlauskis", // G. Arlauskis
      "Iago", // Iago
      "R. Saiss", // R. Saiss
      "D. Benlamri", // D. Benlamri
      "Euller", // Euller
      "A. Al Khaibari", // A. Al Khaibari
      "A. Ateef", // A. Ateef
      "Somalia", // Somalia
      "Seba", // Seba
      "H. Diallo", // H. Diallo
      "Carlos Junior", // Carlos Junior
    ],null],
    817: ["4-2-3-1", [
      "D. Ospina", // D. Ospina
      "Alex Telles", // Alex Telles
      "A. Laporte", // A. Laporte
      "Bruno Uvini", // Bruno Uvini
      "A. Al Shammari", // A. Al Shammari
      "A. Al Khaibari", // A. Al Khaibari
      "Anselmo", // Anselmo
      "Leonardo", // Leonardo
      "Giuliano", // Giuliano
      "Otavio", // Otavio
      "Cristiano Ronaldo", // Cristiano Ronaldo
    ],null],
    819: ["3-4-2-1", [
      "Agustin Rossi", // Agustin Rossi
      "Leo Pereira", // Leo Pereira
      "Ronaldo Angelim", // Ronaldo Angelim
      "Wellinton Souza Da Silva", // Wellinton Souza Da Silva
      "Juan", // Juan
      "Willian Arao", // Willian Arao
      "Gerson", // Gerson
      "Leo Moura", // Leo Moura
      "Giorgian de Arrascaeta", // Giorgian de Arrascaeta
      "Everton Ribeiro", // Everton Ribeiro
      "Bruno Henrique", // Bruno Henrique
    ],null],
    841: ["5-3-2", [
      "Khaled Al Rashidi", // Khaled Al Rashidi
      "Khaled Sabah", // Khaled Sabah
      "Mahdi Dashti", // Mahdi Dashti
      "Rashed Al Dousari", // Rashed Al Dousari
      "Fahad Hammoud Al-Rashidi", // Fahad Hammoud Al-Rashidi
      "Abdulaziz Naji", // Abdulaziz Naji
      "Eid Al-Rasheedi", // Eid Al-Rasheedi
      "Nasser Falah Jazea", // Nasser Falah Jazea
      "Jasem Al Mutar", // Jasem Al Mutar
      "Bader Al-Mutawa", // Bader Al-Mutawa
      "Yousef Naser", // Yousef Naser
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    885: ["4-2-1-3", [
      "Cristopher Toselli", // Cristopher Toselli
      "Eugenio Mena", // Eugenio Mena
      "Cristian Alvarez", // Cristian Alvarez
      "Guillermo Maripan", // Guillermo Maripan
      "Mauricio Isla", // Mauricio Isla
      "Luciano Aued", // Luciano Aued
      "Tomas Costa", // Tomas Costa
      "Diego Buonanotte", // Diego Buonanotte
      "Edson Puch", // Edson Puch
      "Fernando Zampedri", // Fernando Zampedri
      "Jose Pedro Fuenzalida", // Jose Pedro Fuenzalida
    ],["GK","LB","CB","CB","RB","CM","CM","AM","LW","ST","RW"]],
    887: ["3-4-3", [
      "V. Barkas", // V. Barkas
      "D. Vida", // D. Vida
      "D. Chyhrynskyi", // D. Chyhrynskyi
      "H. Moukoudi", // H. Moukoudi
      "Helder Lopes", // Helder Lopes
      "Erik Moran", // Erik Moran
      "David Simao", // David Simao
      "Rodrigo Galo", // Rodrigo Galo
      "M. Gacinovic", // M. Gacinovic
      "Nelson Oliveira", // Nelson Oliveira
      "Paolo Fernandes", // Paolo Fernandes
    ],null],
    900: ["4-2-3-1", [
      "Rafael Bracali", // Rafael Bracali
      "Talocha", // Talocha
      "Rodrigo Abascal", // Rodrigo Abascal
      "Chidozie Awaziem", // Chidozie Awaziem
      "Pedro Malheiro", // Pedro Malheiro
      "Idris Mandiang", // Idris Mandiang
      "Miguel Reisinho", // Miguel Reisinho
      "Mateus", // Mateus
      "Angel Gomes", // Angel Gomes
      "Salvador Agra", // Salvador Agra
      "Yusupha Njie", // Yusupha Njie
    ],null],
    929: ["3-4-3", [
      "Y. Bounou", // Y. Bounou
      "K. Koulibaly", // K. Koulibaly
      "Digao", // Digao
      "Jang Hyeon Soo", // Jang Hyeon Soo
      "Y. Al Shahrani", // Y. Al Shahrani
      "Ruben Neves", // Ruben Neves
      "S. Milinkovic-Savic", // S. Milinkovic-Savic
      "S. Abdulhamid", // S. Abdulhamid
      "Neymar Jr", // Neymar Jr
      "M. Fallatah", // M. Fallatah
      "Malcom", // Malcom
    ],null],
    977: ["3-4-3", [
      "Zeng Cheng", // Zeng Cheng
      "M. Jonjic", // M. Jonjic
      "S. M'Bia", // S. M'Bia
      "Feng Xiaoting", // Feng Xiaoting
      "Aidi Fulangxisi", // Aidi Fulangxisi
      "F. Guarin", // F. Guarin
      "Wu Xi", // Wu Xi
      "Zhao Mingjian", // Zhao Mingjian
      "S. El Shaarawy", // S. El Shaarawy
      "O. Ighalo", // O. Ighalo
      "O. Romero", // O. Romero
    ],["GK","CB","CB","CB","LB","CM","CM","RB","LW","ST","RW"]],
    987: ["4-3-3", [
      "M. Christiansen", // M. Christiansen
      "V. Dragsnes", // V. Dragsnes
      "R. Gabrielsen", // R. Gabrielsen
      "I. Ogbu", // I. Ogbu
      "H. Skogseid", // H. Skogseid
      "I. Mathew", // I. Mathew
      "V. Hoff", // V. Hoff
      "M. Martin", // M. Martin
      "G. Asen", // G. Asen
      "T. Olsen", // T. Olsen
      "Y. Ibrahimaj", // Y. Ibrahimaj
    ],null],
    994: ["3-4-3", [
      "K. Nordfeldt", // K. Nordfeldt
      "P. Karlsson", // P. Karlsson
      "N. Johansson", // N. Johansson
      "A. Milosevic", // A. Milosevic
      "E. Otieno", // E. Otieno
      "D. Etuhu", // D. Etuhu
      "S. Larsson", // S. Larsson
      "M. Thychosen", // M. Thychosen
      "N. Bahoui", // N. Bahoui
      "H. Goitom", // H. Goitom
      "Rui Modesto", // Rui Modesto
    ],null],
    995: ["4-3-3", [
      "Aleksandar Jovanovic", // Aleksandar Jovanovic
      "Massadio Haidara", // Massadio Haidara
      "Hrvoje Smolcic", // Hrvoje Smolcic
      "Anfernee Dijksteel", // Anfernee Dijksteel
      "Ahmet Oguz", // Ahmet Oguz
      "Karol Linetty", // Karol Linetty
      "Show", // Show
      "Tayfur Bingol", // Tayfur Bingol
      "Darko Churlinov", // Darko Churlinov
      "Bruno Petkovic", // Bruno Petkovic
      "Dan Agyei", // Dan Agyei
    ],null],
    996: ["4-3-3", [
      "J. Hopf", // J. Hopf
      "I. Latovlevici", // I. Latovlevici
      "Diego Angelo", // Diego Angelo
      "Luccas Claro", // Luccas Claro
      "M. Johansson", // M. Johansson
      "A. Khalili", // A. Khalili
      "S. Sahin", // S. Sahin
      "D. Furman", // D. Furman
      "F. Ayite", // F. Ayite
      "G. Sio", // G. Sio
      "Daniel Candeias", // Daniel Candeias
    ],null],
    997: ["4-2-3-1", [
      "Onur Kivrak", // Onur Kivrak
      "Filip Novak", // Filip Novak
      "Mustafa Yumlu", // Mustafa Yumlu
      "Stefano Denswil", // Stefano Denswil
      "Bosingwa", // Bosingwa
      "Okay Yokuslu", // Okay Yokuslu
      "Marek Hamsik", // Marek Hamsik
      "Anthony Nwakaeme", // Anthony Nwakaeme
      "Anastasios Bakasetas", // Anastasios Bakasetas
      "Abdulkadir Omur", // Abdulkadir Omur
      "Paul Onuachu", // Paul Onuachu
    ],null],
    1011: ["3-4-3", [
      "M. Banguera", // M. Banguera
      "L. Caicedo", // L. Caicedo
      "C. Rodriguez", // C. Rodriguez
      "N. Bazzana", // N. Bazzana
      "G. Nazareno", // G. Nazareno
      "C. Garcia", // C. Garcia
      "C. Tejena", // C. Tejena
      "J. Cuero", // J. Cuero
      "M. Alaniz", // M. Alaniz
      "C. Garces", // C. Garces
      "J. Rojas", // J. Rojas
    ],null],
    1038: ["4-2-3-1", [
      "Jahmali Waite", // Jahmali Waite
      "Greg Leigh", // Greg Leigh
      "Damion Lowe", // Damion Lowe
      "Amari'i Bell", // Amari'i Bell
      "Dexter Lembikisa", // Dexter Lembikisa
      "Kevon Lambert", // Kevon Lambert
      "Jon Russell", // Jon Russell
      "Demarai Gray", // Demarai Gray
      "Bobby De Cordova-Reid", // Bobby De Cordova-Reid
      "Leon Bailey", // Leon Bailey
      "Michail Antonio", // Michail Antonio
    ],null],
    1382: ["3-4-2-1", [
      "Samuel Sahin-Radlinger", // Samuel Sahin-Radlinger
      "Aleksandar Dragovic", // Aleksandar Dragovic
      "Philipp Wiesinger", // Philipp Wiesinger
      "Tin Plavotic", // Tin Plavotic
      "Matteo Perez Vinlof", // Matteo Perez Vinlof
      "Kang-hee Lee", // Kang-hee Lee
      "Abubakr Barry", // Abubakr Barry
      "Jens Stryger", // Jens Stryger
      "Dominik Fitz", // Dominik Fitz
      "Manfred Fischer", // Manfred Fischer
      "Johannes Eggestein", // Johannes Eggestein
    ],null],
    1423: ["4-3-3", [
      "Rui Rego", // Rui Rego
      "Helder Lopes", // Helder Lopes
      "Vincent Sasso", // Vincent Sasso
      "Jaime Simoes", // Jaime Simoes
      "Pedro Moreira", // Pedro Moreira
      "David Fleurival", // David Fleurival
      "Ricardo Dias", // Ricardo Dias
      "Rui Sampaio", // Rui Sampaio
      "Nildo Petrolina", // Nildo Petrolina
      "Yazalde", // Yazalde
      "Javier Balboa", // Javier Balboa
    ],null],
    1538: ["4-4-2", [
      "Keylor Navas", // Keylor Navas
      "Juanfran", // Juanfran
      "Ruben Vezo", // Ruben Vezo
      "David Navarro", // David Navarro
      "Coke", // Coke
      "Moses Simon", // Moses Simon
      "Jefferson Lerma", // Jefferson Lerma
      "Jose Campana", // Jose Campana
      "Jorge de Frutos", // Jorge de Frutos
      "Jose Luis Morales", // Jose Luis Morales
      "Roger Marti", // Roger Marti
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    1895: ["5-3-2", [
      "T. Zengin", // T. Zengin
      "Pedro Rebocho", // Pedro Rebocho
      "Rhodolfo", // Rhodolfo
      "Pepe", // Pepe
      "Welinton", // Welinton
      "G. Gonul", // G. Gonul
      "Gedson Fernandes", // Gedson Fernandes
      "G. Medel", // G. Medel
      "M. Pjanic", // M. Pjanic
      "Vagner Love", // Vagner Love
      "D. Ba", // D. Ba
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    1928: ["4-2-3-1", [
      "Hung-Fai Yapp", // Hung-Fai Yapp
      "Ming-Him Sun", // Ming-Him Sun
      "Vas Nunez", // Vas Nunez
      "Oliver Gerbig", // Oliver Gerbig
      "Tze-Nam Yue", // Tze-Nam Yue
      "Chun-Lok Tan", // Chun-Lok Tan
      "Fernando", // Fernando
      "Juninho", // Juninho
      "Wai Wong", // Wai Wong
      "Everton Camargo", // Everton Camargo
      "Matt Orr", // Matt Orr
    ],null],
    1929: ["4-4-2", [
      "Odysseas Vlachodimos", // Odysseas Vlachodimos
      "Alejandro Grimaldo", // Alejandro Grimaldo
      "Nicolas Otamendi", // Nicolas Otamendi
      "Ruben Dias", // Ruben Dias
      "Andre Almeida", // Andre Almeida
      "Franco Cervi", // Franco Cervi
      "Joao Neves", // Joao Neves
      "Fredrik Aursnes", // Fredrik Aursnes
      "Eduardo Salvio", // Eduardo Salvio
      "Jonas", // Jonas
      "Darwin Nunez", // Darwin Nunez
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","FW","ST"]],
    2052: ["3-4-2-1", [
      "Yang Zhi", // Yang Zhi
      "M. Ngadeu", // M. Ngadeu
      "Kim Min Jae", // Kim Min Jae
      "S. Memisevic", // S. Memisevic
      "Kang Sang Woo", // Kang Sang Woo
      "Fernando", // Fernando
      "Renato Augusto", // Renato Augusto
      "Wang Gang", // Wang Gang
      "Jonathan Viera", // Jonathan Viera
      "Zhang Xizhe", // Zhang Xizhe
      "Fabio Abreu", // Fabio Abreu
    ],null],
    2250: ["3-4-3", [
      "Rui Patricio", // Rui Patricio
      "Sebastian Coates", // Sebastian Coates
      "Goncalo Inacio", // Goncalo Inacio
      "Ousmane Diomande", // Ousmane Diomande
      "Marcos Acuna", // Marcos Acuna
      "William Carvalho", // William Carvalho
      "Adrien Silva", // Adrien Silva
      "Pedro Porro", // Pedro Porro
      "Pedro Goncalves", // Pedro Goncalves
      "Viktor Gyokeres", // Viktor Gyokeres
      "Gelson Martins", // Gelson Martins
    ],null],
    2276: ["4-3-3", [
      "Marcelo Grohe", // Marcelo Grohe
      "Thiago Carleto", // Thiago Carleto
      "Manuel da Costa", // Manuel da Costa
      "Bruno Uvini", // Bruno Uvini
      "S. Abdulhamid", // S. Abdulhamid
      "L. Gil", // L. Gil
      "Jonas", // Jonas
      "E. Vecchio", // E. Vecchio
      "Marquinho", // Marquinho
      "A. Hamdallah", // A. Hamdallah
      "A. Al Bishi", // A. Al Bishi
    ],null],
    2290: ["4-2-3-1", [
      "Matheus", // Matheus
      "Nair Tiknizyan", // Nair Tiknizyan
      "Milos Veljkovic", // Milos Veljkovic
      "Nasser Djiga", // Nasser Djiga
      "Young-woo Seol", // Young-woo Seol
      "Rade Krunic", // Rade Krunic
      "Timi Max Elsnik", // Timi Max Elsnik
      "Nemanja Radonjic", // Nemanja Radonjic
      "Mirko Ivanic", // Mirko Ivanic
      "Jonathan Cafu", // Jonathan Cafu
      "Marko Arnautovic", // Marko Arnautovic
    ],null],
    2339: ["4-4-2", [
      "A. Isaksson", // A. Isaksson
      "E. Kack", // E. Kack
      "J. Olsson", // J. Olsson
      "M. Danielson", // M. Danielson
      "A. Witry", // A. Witry
      "M. Mayambela", // M. Mayambela
      "R. Schuller", // R. Schuller
      "K. Kallstrom", // K. Kallstrom
      "H. Radetinac", // H. Radetinac
      "V. Edvardsen", // V. Edvardsen
      "M. Turay", // M. Turay
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    2405: ["4-3-3", [
      "Syihan Hazmi", // Syihan Hazmi
      "La'Vere Corbin-Ong", // La'Vere Corbin-Ong
      "Dominic Tan", // Dominic Tan
      "Shahrul Saad", // Shahrul Saad
      "Matthew Davies", // Matthew Davies
      "Stuart Wilkin", // Stuart Wilkin
      "Syamer Kutty", // Syamer Kutty
      "Nazmi Faiz", // Nazmi Faiz
      "Akhyar Rashid", // Akhyar Rashid
      "Romel Morales", // Romel Morales
      "Safawi Rasid", // Safawi Rasid
    ],null],
    2428: ["4-4-2", [
      "Ron-Robert Zieler", // Ron-Robert Zieler
      "Miiko Albornoz", // Miiko Albornoz
      "Salif Sane", // Salif Sane
      "Waldemar Anton", // Waldemar Anton
      "Hiroki Sakai", // Hiroki Sakai
      "Szabolcs Huszti", // Szabolcs Huszti
      "Manuel Schmiedebach", // Manuel Schmiedebach
      "Leon Andreasen", // Leon Andreasen
      "Martin Harnik", // Martin Harnik
      "Mame Diouf", // Mame Diouf
      "Niclas Fullkrug", // Niclas Fullkrug
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    2491: ["4-3-3", [
      "Martin Dubravka", // Martin Dubravka
      "Robert Mazan", // Robert Mazan
      "Milan Skriniar", // Milan Skriniar
      "Jakub Kiwior", // Jakub Kiwior
      "Samuel Kopasek", // Samuel Kopasek
      "Samuel Gidi", // Samuel Gidi
      "Miroslav Kacer", // Miroslav Kacer
      "Xavier Mveng", // Xavier Mveng
      "David Duris", // David Duris
      "Marko Roginic", // Marko Roginic
      "Frantisek Kosa", // Frantisek Kosa
    ],null],
    2495: ["4-2-3-1", [
      "Warner Hahn", // Warner Hahn
      "Simon Strand", // Simon Strand
      "Victor Eriksson", // Victor Eriksson
      "Shaquille Pinas", // Shaquille Pinas
      "Hampus Skoglund", // Hampus Skoglund
      "Aziz Ouattara", // Aziz Ouattara
      "Markus Karlsson", // Markus Karlsson
      "Sebastian Tounekti", // Sebastian Tounekti
      "Nahir Besara", // Nahir Besara
      "Akinkunmi Amoo", // Akinkunmi Amoo
      "Jusef Erabi", // Jusef Erabi
    ],null],
    2502: ["4-3-3", [
      "K. Schmeichel", // K. Schmeichel
      "Dalbert", // Dalbert
      "Dante", // Dante
      "Robson Bambu", // Robson Bambu
      "Ricardo Pereira", // Ricardo Pereira
      "J. Seri", // J. Seri
      "M. Bodmer", // M. Bodmer
      "K. Thuram", // K. Thuram
      "Rony Lopes", // Rony Lopes
      "M. Balotelli", // M. Balotelli
      "N. Pepe", // N. Pepe
    ],null],
    2506: ["4-2-3-1", [
      "Stefan Ortega", // Stefan Ortega
      "Jacob Barrett Laursen", // Jacob Barrett Laursen
      "Amos Pieper", // Amos Pieper
      "Joakim Nilsson", // Joakim Nilsson
      "Cedric Brunner", // Cedric Brunner
      "Manuel Prietl", // Manuel Prietl
      "Arne Maier", // Arne Maier
      "Masaya Okugawa", // Masaya Okugawa
      "Michel Vlap", // Michel Vlap
      "Ritsu Doan", // Ritsu Doan
      "Fabian Klos", // Fabian Klos
    ],null],
    2528: ["4-1-2-1-2", [
      "Dmitriy Khomich", // Dmitriy Khomich
      "Lukas Tesak", // Lukas Tesak
      "Aleksandr Martynovich", // Aleksandr Martynovich
      "Nuraly Alip", // Nuraly Alip
      "Erkin Tapalov", // Erkin Tapalov
      "Ofri Arad", // Ofri Arad
      "Ivo Ilicevic", // Ivo Ilicevic
      "Jug Stanojev", // Jug Stanojev
      "Valeriy Gromyko", // Valeriy Gromyko
      "Vagner Love", // Vagner Love
      "Dastan Satpaev", // Dastan Satpaev
    ],["GK","LB","CB","CB","RB","DM","LW","RW","AM","ST","ST"]],
    2533: ["3-2-4-1", [
      "A. Lunev", // A. Lunev
      "Luis Neto", // Luis Neto
      "E. Garay", // E. Garay
      "B. Ivanovic", // B. Ivanovic
      "Javi Garcia", // Javi Garcia
      "A. Witsel", // A. Witsel
      "O. Shatov", // O. Shatov
      "Danny", // Danny
      "Giuliano", // Giuliano
      "Hulk", // Hulk
      "S. Rondon", // S. Rondon
    ],null],
    2543: ["4-3-3", [
      "Caio Secco", // Caio Secco
      "Anastasios Tsoumagas", // Anastasios Tsoumagas
      "Rafael Pontelo", // Rafael Pontelo
      "Ricardo Alves", // Ricardo Alves
      "Fernando Fonseca", // Fernando Fonseca
      "Stephen Eustaquio", // Stephen Eustaquio
      "Sunday Abalo", // Sunday Abalo
      "Bruno China", // Bruno China
      "Tiago Morais", // Tiago Morais
      "Ricardo Valente", // Ricardo Valente
      "Kiki", // Kiki
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    2556: ["4-4-2", [
      "J. Alvbage", // J. Alvbage
      "O. Wendt", // O. Wendt
      "T. Rogne", // T. Rogne
      "M. Bjarsmyr", // M. Bjarsmyr
      "S. Ohlsson", // S. Ohlsson
      "S. Rieks", // S. Rieks
      "G. Svensson", // G. Svensson
      "M. Albk", // M. Albk
      "H. Aiesh", // H. Aiesh
      "M. Berg", // M. Berg
      "T. Hysen", // T. Hysen
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    2564: ["3-5-2", [
      "A. Mannus", // A. Mannus
      "R. Lopes", // R. Lopes
      "L. Grace", // L. Grace
      "D. Cleary", // D. Cleary
      "S. Kavanagh", // S. Kavanagh
      "R. Towell", // R. Towell
      "G. Bolger", // G. Bolger
      "A. McEneff", // A. McEneff
      "N. Farrugia", // N. Farrugia
      "R. Gaffney", // R. Gaffney
      "G. Cummins", // G. Cummins
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    2565: ["4-3-3", [
      "Diederik Boer", // Diederik Boer
      "Bart van Hintum", // Bart van Hintum
      "Thomas Lam", // Thomas Lam
      "Dirk Marcellis", // Dirk Marcellis
      "Bram van Polen", // Bram van Polen
      "Mustafa Saymak", // Mustafa Saymak
      "Ryan Thomas", // Ryan Thomas
      "Gustavo Hamer", // Gustavo Hamer
      "Youness Mokhtar", // Youness Mokhtar
      "Lennart Thy", // Lennart Thy
      "Younes Namli", // Younes Namli
    ],null],
    2566: ["4-3-3", [
      "S. van Gassel", // S. van Gassel
      "B. Kuipers", // B. Kuipers
      "Arghus", // Arghus
      "J. Mattheij", // J. Mattheij
      "K. Karami", // K. Karami
      "H. Faik", // H. Faik
      "R. Koolwijk", // R. Koolwijk
      "Y. Ayoub", // Y. Ayoub
      "L. Bruins", // L. Bruins
      "T. van Weert", // T. van Weert
      "Fredy", // Fredy
    ],null],
    2567: ["4-2-3-1", [
      "C. Ripley", // C. Ripley
      "S. Warnock", // S. Warnock
      "B. Turner", // B. Turner
      "S. Barker", // S. Barker
      "J. Brayford", // J. Brayford
      "S. Quinn", // S. Quinn
      "L. Murphy", // L. Murphy
      "J. Ward", // J. Ward
      "J. Powell", // J. Powell
      "S. Scannell", // S. Scannell
      "L. Boyce", // L. Boyce
    ],null],
    2570: ["4-3-3", [
      "Utkir Yusupov", // Utkir Yusupov
      "Farrukh Sayfiev", // Farrukh Sayfiev
      "Rustam Ashurmatov", // Rustam Ashurmatov
      "Islom Tukhtakhuzhaev", // Islom Tukhtakhuzhaev
      "Khozhiakbar Alizhonov", // Khozhiakbar Alizhonov
      "Otabek Shukurov", // Otabek Shukurov
      "Odildzhon Khamrobekov", // Odildzhon Khamrobekov
      "Akmal Mozgovoy", // Akmal Mozgovoy
      "Jaloliddin Masharipov", // Jaloliddin Masharipov
      "Igor Sergeev", // Igor Sergeev
      "Dostonbek Khamdamov", // Dostonbek Khamdamov
    ],null],
    2573: ["4-3-1-2", [
      "R. Gagno", // R. Gagno
      "M. Cotali", // M. Cotali
      "Thiago Cionek", // Thiago Cionek
      "G. Zaro", // G. Zaro
      "M. Coppolaro", // M. Coppolaro
      "D. Galloppa", // D. Galloppa
      "L. Magnino", // L. Magnino
      "A. Palumbo", // A. Palumbo
      "L. Tremolada", // L. Tremolada
      "P. Granoche", // P. Granoche
      "D. Diaw", // D. Diaw
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","ST","ST"]],
    2574: ["4-3-1-2", [
      "Guglielmo Vicario", // Guglielmo Vicario
      "Mario Rui", // Mario Rui
      "Sebastiano Luperto", // Sebastiano Luperto
      "Ardian Ismajli", // Ardian Ismajli
      "Giovanni Di Lorenzo", // Giovanni Di Lorenzo
      "Piotr Zielinski", // Piotr Zielinski
      "Ismael Bennacer", // Ismael Bennacer
      "Razvan Marin", // Razvan Marin
      "Riccardo Saponara", // Riccardo Saponara
      "Manuel Pucciarelli", // Manuel Pucciarelli
      "Massimo Maccarone", // Massimo Maccarone
    ],null],
    2594: ["4-4-2", [
      "G. Morris", // G. Morris
      "C. Evina", // C. Evina
      "M. Connolly", // M. Connolly
      "D. Conroy", // D. Conroy
      "G. Francomb", // G. Francomb
      "D. Cox", // D. Cox
      "J. Hessenthaler", // J. Hessenthaler
      "J. Payne", // J. Payne
      "F. Morais", // F. Morais
      "J. Collins", // J. Collins
      "D. Telford", // D. Telford
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    2597: ["4-3-3", [
      "Vozinha", // Vozinha
      "Sidny Lopes Cabral", // Sidny Lopes Cabral
      "Logan Costa", // Logan Costa
      "Steven Fortes", // Steven Fortes
      "Wagner Pina", // Wagner Pina
      "Jamiro Monteiro", // Jamiro Monteiro
      "Kevin Pina", // Kevin Pina
      "Patrick Andrade", // Patrick Andrade
      "Ryan Mendes", // Ryan Mendes
      "Julio Tavares", // Julio Tavares
      "Garry Rodrigues", // Garry Rodrigues
    ],null],
    2619: ["3-4-2-1", [
      "Stas Pokatilov", // Stas Pokatilov
      "Sergey Maliy", // Sergey Maliy
      "Aleksandr Marochkin", // Aleksandr Marochkin
      "Alibek Kasym", // Alibek Kasym
      "Yan Vorogovskiy", // Yan Vorogovskiy
      "Islambek Kuat", // Islambek Kuat
      "Askhat Tagybergen", // Askhat Tagybergen
      "Erkin Tapalov", // Erkin Tapalov
      "Ramazan Orazov", // Ramazan Orazov
      "Serikzhan Muzhikov", // Serikzhan Muzhikov
      "Aybar Zhaksylykov", // Aybar Zhaksylykov
    ],null],
    2620: ["4-4-2", [
      "Mohamed El Shenawy", // Mohamed El Shenawy
      "Ahmed Fatouh", // Ahmed Fatouh
      "Ramy Rabia", // Ramy Rabia
      "Mahmoud El Wensh", // Mahmoud El Wensh
      "Mohamed Hany", // Mohamed Hany
      "Trezeguet", // Trezeguet
      "Mohamed Elneny", // Mohamed Elneny
      "Emam Ashour", // Emam Ashour
      "Mohamed Salah", // Mohamed Salah
      "Omar Marmoush", // Omar Marmoush
      "Kahraba", // Kahraba
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    2621: ["3-4-3", [
      "Murad Al-Wuheeshi", // Murad Al-Wuheeshi
      "Motasem Sabbou", // Motasem Sabbou
      "Majdi Erteiba", // Majdi Erteiba
      "Tahir Bin Amir", // Tahir Bin Amir
      "Subhi Al-Dhawi", // Subhi Al-Dhawi
      "Bader Hassan", // Bader Hassan
      "Faisal Al-Badri", // Faisal Al-Badri
      "Mohammed Al-Ajnaf", // Mohammed Al-Ajnaf
      "Muaid Ellafi", // Muaid Ellafi
      "Ahmed Kraouaa", // Ahmed Kraouaa
      "Mohammed Sawlah", // Mohammed Sawlah
    ],null],
    2627: ["4-3-3", [
      "Shaka Hislop", // Shaka Hislop
      "Brent Sancho", // Brent Sancho
      "Sheldon Bateau", // Sheldon Bateau
      "Kobi Henry", // Kobi Henry
      "Deron Payne", // Deron Payne
      "Khaleem Hyland", // Khaleem Hyland
      "Chris Birchall", // Chris Birchall
      "Carlos Edwards", // Carlos Edwards
      "Stern John", // Stern John
      "Kenwyne Jones", // Kenwyne Jones
      "Judah Garcia", // Judah Garcia
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    2637: ["4-3-3", [
      "Jamal Blackman", // Jamal Blackman
      "Mario Williams", // Mario Williams
      "Nicoli Brathwaite", // Nicoli Brathwaite
      "Andre Applewhaite", // Andre Applewhaite
      "Lemar Catlyn", // Lemar Catlyn
      "Ackeel Applewhaite", // Ackeel Applewhaite
      "Omani Leacock", // Omani Leacock
      "Darico King", // Darico King
      "Thierry Gale", // Thierry Gale
      "Nadre Butcher", // Nadre Butcher
      "Armando Lashley", // Armando Lashley
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    2640: ["5-3-2", [
      "Michael Butler", // Michael Butler
      "Jonathan Miller", // Jonathan Miller
      "Omar Chemaly", // Omar Chemaly
      "Happy Mcnair Hall", // Happy Mcnair Hall
      "Dylan Pritchard", // Dylan Pritchard
      "Ambry Moss", // Ambry Moss
      "Marcel Joseph", // Marcel Joseph
      "Nathan Wells", // Nathan Wells
      "Quinton Carey", // Quinton Carey
      "Peter Julmis", // Peter Julmis
      "Brandon Adderley", // Brandon Adderley
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    2641: ["4-1-2-1-2", [
      "Woodrow West", // Woodrow West
      "Deshawon Nembhard", // Deshawon Nembhard
      "Norman Anderson", // Norman Anderson
      "Eugene Martinez", // Eugene Martinez
      "Harlan Casanova", // Harlan Casanova
      "Darrel Myvett", // Darrel Myvett
      "Nahjib Guerra", // Nahjib Guerra
      "Horace Avila", // Horace Avila
      "Jordy Polanco", // Jordy Polanco
      "Krisean Lopez", // Krisean Lopez
      "Carlos Bernardez", // Carlos Bernardez
    ],["GK","LB","CB","CB","RB","DM","LW","RW","AM","ST","ST"]],
    2642: ["5-3-2", [
      "Matthew Lentink", // Matthew Lentink
      "Bradley Martis", // Bradley Martis
      "Diederick Luydens", // Diederick Luydens
      "Javier Jimenez", // Javier Jimenez
      "Nickenson Paul", // Nickenson Paul
      "Gladwin Curiel", // Gladwin Curiel
      "Walter Bennett", // Walter Bennett
      "Jose Bello", // Jose Bello
      "Rovien Ostiana", // Rovien Ostiana
      "Alljereau Mercera", // Alljereau Mercera
      "Carlito Fermina", // Carlito Fermina
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    2643: ["4-3-3", [
      "Jahquil Hill", // Jahquil Hill
      "Daniel Cook", // Daniel Cook
      "Harry Twite", // Harry Twite
      "Caleb Mcdowall", // Caleb Mcdowall
      "Julian Carpenter", // Julian Carpenter
      "Roger Lee", // Roger Lee
      "Willie Clemons", // Willie Clemons
      "Keziah Martin", // Keziah Martin
      "Djair Parfitt-Williams", // Djair Parfitt-Williams
      "Enrique Russell", // Enrique Russell
      "Zeiko Lewis", // Zeiko Lewis
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    2644: ["5-3-2", [
      "Frankie Beckles", // Frankie Beckles
      "Joshua Bertie", // Joshua Bertie
      "Jerry Wiltshire", // Jerry Wiltshire
      "Ikyjah Williams", // Ikyjah Williams
      "Jaden Abrams", // Jaden Abrams
      "T'Khoy Morton", // T'Khoy Morton
      "Kristian Javier", // Kristian Javier
      "Carson Price", // Carson Price
      "Luka Chalwell", // Luka Chalwell
      "Tyler Forbes", // Tyler Forbes
      "Javaun Splatt", // Javaun Splatt
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    2645: ["5-3-2", [
      "Terrence Jones Jr.", // Terrence Jones Jr.
      "Quinn Farrell", // Quinn Farrell
      "Zahmyre Harris", // Zahmyre Harris
      "Jett Blaschka", // Jett Blaschka
      "Joshua Ramos", // Joshua Ramos
      "Karson Kendall", // Karson Kendall
      "Axel Bartsch", // Axel Bartsch
      "Christopher Griffith", // Christopher Griffith
      "Aubin Atemazem", // Aubin Atemazem
      "Rakeem Joseph", // Rakeem Joseph
      "Ramesses Mcguiness", // Ramesses Mcguiness
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    2646: ["5-3-2", [
      "Kevin Matos", // Kevin Matos
      "Wesley Robinson", // Wesley Robinson
      "Cameron Gray", // Cameron Gray
      "Jabari Campbell", // Jabari Campbell
      "Joshwa Campbell", // Joshwa Campbell
      "Jah Dain Alexander", // Jah Dain Alexander
      "Trey Ebanks", // Trey Ebanks
      "Matthew Suberan", // Matthew Suberan
      "Christopher Reeves", // Christopher Reeves
      "Elijah Seymour", // Elijah Seymour
      "Dylan Hernandez", // Dylan Hernandez
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    2647: ["5-4-1", [
      "Ismael Morgado", // Ismael Morgado
      "Karel Espino", // Karel Espino
      "Alejandro Delgado", // Alejandro Delgado
      "Karel Perez", // Karel Perez
      "Leandro Mena", // Leandro Mena
      "Dayron David Reyes Garcia", // Dayron David Reyes Garcia
      "Dairon Reyes", // Dairon Reyes
      "Pedro Bravo", // Pedro Bravo
      "Yunior Perez", // Yunior Perez
      "Jose Perez", // Jose Perez
      "Jorge Aguirre", // Jorge Aguirre
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD"]],
    2649: ["4-1-4-1", [
      "Miguel Lloyd", // Miguel Lloyd
      "Michael Sambataro", // Michael Sambataro
      "Luiyi de Lucas", // Luiyi de Lucas
      "Noah Dollenmayer", // Noah Dollenmayer
      "Joao Urbaez", // Joao Urbaez
      "Pablo Rosario", // Pablo Rosario
      "Edarlyn Reyes", // Edarlyn Reyes
      "Jean Carlos Lopez", // Jean Carlos Lopez
      "Lucas Breton", // Lucas Breton
      "Erick Japa", // Erick Japa
      "Dorny Romero", // Dorny Romero
    ],null],
    2650: ["5-4-1", [
      "Mario Gonzalez", // Mario Gonzalez
      "Alexander Larin", // Alexander Larin
      "Roberto Dominguez", // Roberto Dominguez
      "Julio Sibrian", // Julio Sibrian
      "Jorge Cruz", // Jorge Cruz
      "Bryan Tamacas", // Bryan Tamacas
      "Elvin Alvarado", // Elvin Alvarado
      "Darwin Ceren", // Darwin Ceren
      "Bryan Landaverde", // Bryan Landaverde
      "Jairo Henriquez", // Jairo Henriquez
      "Styven Vasquez", // Styven Vasquez
    ],null],
    2651: ["5-3-2", [
      "Shaquille Charles", // Shaquille Charles
      "Josh Gabriel", // Josh Gabriel
      "Greg Sandiford", // Greg Sandiford
      "Jabari De Coteau", // Jabari De Coteau
      "Kimron Marshall", // Kimron Marshall
      "Benjamin Ettienne", // Benjamin Ettienne
      "Parish Muirhead", // Parish Muirhead
      "Myles Hippolyte", // Myles Hippolyte
      "Tony Bedeau", // Tony Bedeau
      "Lucas Akins", // Lucas Akins
      "Romar Frank", // Romar Frank
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    2652: ["4-4-2", [
      "Kenderson Navarro", // Kenderson Navarro
      "Jose Morales", // Jose Morales
      "Nicolas Samayoa", // Nicolas Samayoa
      "Jose Carlos Pinto", // Jose Carlos Pinto
      "Aaron Herrera", // Aaron Herrera
      "Rudy Munoz", // Rudy Munoz
      "Oscar Castellanos", // Oscar Castellanos
      "Stheven Robles", // Stheven Robles
      "Oscar Santis", // Oscar Santis
      "Darwin Lom", // Darwin Lom
      "Rubio Rubin", // Rubio Rubin
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    2653: ["4-4-2", [
      "Quillan Roberts", // Quillan Roberts
      "Terence Vancooten", // Terence Vancooten
      "Nathan Ferguson", // Nathan Ferguson
      "Curtez Kellman", // Curtez Kellman
      "Romaine Brackenridge", // Romaine Brackenridge
      "Elliott Bonds", // Elliott Bonds
      "Matt Briggs", // Matt Briggs
      "Sam Cox", // Sam Cox
      "Stephen Duke-McKenna", // Stephen Duke-McKenna
      "Deon Moore", // Deon Moore
      "Morgan Ferrier", // Morgan Ferrier
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    2654: ["3-4-1-2", [
      "Johny Placide", // Johny Placide
      "Jean-Kevin Duverne", // Jean-Kevin Duverne
      "Jean-Jacques Pierre", // Jean-Jacques Pierre
      "Ricardo Ade", // Ricardo Ade
      "Wilde-Donald Guerrier", // Wilde-Donald Guerrier
      "Danley Jean Jacques", // Danley Jean Jacques
      "Jean-Ricner Bellegarde", // Jean-Ricner Bellegarde
      "Carlens Arcus", // Carlens Arcus
      "Jeff Louis", // Jeff Louis
      "Wilson Isidor", // Wilson Isidor
      "Duckens Nazon", // Duckens Nazon
    ],["GK","CB","CB","CB","LB","DM","CM","RB","AM","ST","ST"]],
    2658: ["4-2-3-1", [
      "Miguel Rodriguez", // Miguel Rodriguez
      "Oscar Acevedo", // Oscar Acevedo
      "Christian Reyes", // Christian Reyes
      "Marvin Fletes", // Marvin Fletes
      "Josue Quijano", // Josue Quijano
      "Jason Coronel", // Jason Coronel
      "Matias Belli Moldskred", // Matias Belli Moldskred
      "Byron Bonilla", // Byron Bonilla
      "Juan Barrera", // Juan Barrera
      "Bancy Hernandez", // Bancy Hernandez
      "Ariagner Smith", // Ariagner Smith
    ],null],
    2659: ["5-4-1", [
      "Luis Mejia", // Luis Mejia
      "Eric Davis", // Eric Davis
      "Fidel Escobar", // Fidel Escobar
      "Jose Cordoba", // Jose Cordoba
      "Jiovany Ramos", // Jiovany Ramos
      "Cesar Blackman", // Cesar Blackman
      "Ismael Diaz", // Ismael Diaz
      "Cristian Martinez", // Cristian Martinez
      "Adalberto Carrasquilla", // Adalberto Carrasquilla
      "Alberto Quintero", // Alberto Quintero
      "Cecilio Waterman", // Cecilio Waterman
    ],null],
    2661: ["5-3-2", [
      "Vino Barclett", // Vino Barclett
      "Kurt Frederick", // Kurt Frederick
      "Janoi Donacien", // Janoi Donacien
      "Terell Thomas", // Terell Thomas
      "Christian Forino Joseph", // Christian Forino Joseph
      "Arkell Jude-Boyd", // Arkell Jude-Boyd
      "Recco Hackett-Fairchild", // Recco Hackett-Fairchild
      "Zaine Pierre", // Zaine Pierre
      "Gregson President", // Gregson President
      "Caniggia Elva", // Caniggia Elva
      "Kegan Caull", // Kegan Caull
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    2662: ["4-4-2", [
      "Julani Archibald", // Julani Archibald
      "Raheem Hanley", // Raheem Hanley
      "Malique Roberts", // Malique Roberts
      "Ethan Bristow", // Ethan Bristow
      "Jayden Richardson", // Jayden Richardson
      "Omari Sterling-James", // Omari Sterling-James
      "Kyle Kelly", // Kyle Kelly
      "Lois Maynard", // Lois Maynard
      "Romaine Sawyers", // Romaine Sawyers
      "Harry Panayiotou", // Harry Panayiotou
      "Tiquanny Williams", // Tiquanny Williams
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    2664: ["4-3-3", [
      "Warner Hahn", // Warner Hahn
      "Ridgeciano Haps", // Ridgeciano Haps
      "Shaquille Pinas", // Shaquille Pinas
      "Myenty Abena", // Myenty Abena
      "Kelvin Leerdam", // Kelvin Leerdam
      "Dhoraso Klas", // Dhoraso Klas
      "Justin Lonwijk", // Justin Lonwijk
      "Immanuel Pherai", // Immanuel Pherai
      "Sheraldo Becker", // Sheraldo Becker
      "Nigel Hasselbaink", // Nigel Hasselbaink
      "Gyrano Kerk", // Gyrano Kerk
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    2666: ["5-3-2", [
      "Max Crocombe", // Max Crocombe
      "Liberato Cacace", // Liberato Cacace
      "Tommy Smith", // Tommy Smith
      "Tyler Bindon", // Tyler Bindon
      "Winston Reid", // Winston Reid
      "Tim Payne", // Tim Payne
      "Matthew Garbett", // Matthew Garbett
      "Joe Bell", // Joe Bell
      "Marko Stamenic", // Marko Stamenic
      "Chris Wood", // Chris Wood
      "Ben Waine", // Ben Waine
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    2668: ["4-3-3", [
      "P. Ortiz", // P. Ortiz
      "B. Pitton", // B. Pitton
      "L. Leon", // L. Leon
      "D. Agron", // D. Agron
      "R. Caicedo", // R. Caicedo
      "M. Carcelen", // M. Carcelen
      "S. Rodriguez", // S. Rodriguez
      "J. Cevallos", // J. Cevallos
      "A. Zapata", // A. Zapata
      "M. Bolanos", // M. Bolanos
      "B. Carabali", // B. Carabali
    ],null],
    2670: ["4-3-3", [
      "M. Silva", // M. Silva
      "L. Vangioni", // L. Vangioni
      "A. Barboza", // A. Barboza
      "P. Aguilar", // P. Aguilar
      "I. Piris", // I. Piris
      "C. Riveros", // C. Riveros
      "M. Diaz", // M. Diaz
      "D. Gomez", // D. Gomez
      "B. Merlini", // B. Merlini
      "O. Cardozo", // O. Cardozo
      "H. Villalba", // H. Villalba
    ],null],
    2671: ["3-4-3", [
      "Jean", // Jean
      "A. Duarte", // A. Duarte
      "C. Rolon", // C. Rolon
      "W. Riveros", // W. Riveros
      "A. Rodriguez", // A. Rodriguez
      "R. Piris Da Motta", // R. Piris Da Motta
      "R. Carrascal", // R. Carrascal
      "A. Espinola", // A. Espinola
      "B. Samudio", // B. Samudio
      "M. Boselli", // M. Boselli
      "E. Gimenez", // E. Gimenez
    ],null],
    2672: ["4-2-3-1", [
      "C. Vargas", // C. Vargas
      "D. Andrade", // D. Andrade
      "G. Mera", // G. Mera
      "H. Menosse", // H. Menosse
      "J. Angulo", // J. Angulo
      "A. Perez", // A. Perez
      "E. Camargo", // E. Camargo
      "K. Velasco", // K. Velasco
      "J. Cardona", // J. Cardona
      "J. Vasquez", // J. Vasquez
      "J. Sand", // J. Sand
    ],null],
    2673: ["4-4-2", [
      "R. Solis", // R. Solis
      "N. Loyola", // N. Loyola
      "Ignacio", // Ignacio
      "O. Merlo", // O. Merlo
      "J. Lora", // J. Lora
      "A. Hohberg", // A. Hohberg
      "J. Castillo", // J. Castillo
      "Y. Yotun", // Y. Yotun
      "J. Grimaldo", // J. Grimaldo
      "I. Avila", // I. Avila
      "Brenner", // Brenner
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    2680: ["4-4-2", [
      "A. Campos", // A. Campos
      "R. Lagos", // R. Lagos
      "A. Rodriguez", // A. Rodriguez
      "C. Zambrano", // C. Zambrano
      "G. Peruzzi", // G. Peruzzi
      "B. Reyna", // B. Reyna
      "J. Ballon", // J. Ballon
      "J. Concha", // J. Concha
      "G. Costa", // G. Costa
      "P. Sabbag", // P. Sabbag
      "H. Barcos", // H. Barcos
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    2681: ["4-3-3", [
      "C. Lampe", // C. Lampe
      "J. Orellana", // J. Orellana
      "J. Sagredo", // J. Sagredo
      "Guitian", // Guitian
      "D. Bejarano", // D. Bejarano
      "F. Saucedo", // F. Saucedo
      "Granell", // Granell
      "H. Rodriguez", // H. Rodriguez
      "P. Rodriguez", // P. Rodriguez
      "R. Fernandez", // R. Fernandez
      "Alvaro Rey", // Alvaro Rey
    ],null],
    2682: ["3-4-3", [
      "W. Quinonez", // W. Quinonez
      "W. Soleto", // W. Soleto
      "S. Alvarez", // S. Alvarez
      "L. Gutierrez", // L. Gutierrez
      "C. Roca", // C. Roca
      "J. Mercado", // J. Mercado
      "J. Carreno", // J. Carreno
      "M. Caire", // M. Caire
      "R. Sanchez", // R. Sanchez
      "J. Cristaldo", // J. Cristaldo
      "M. Zoch", // M. Zoch
    ],null],
    2683: ["3-5-2", [
      "K. Dawson", // K. Dawson
      "Leo Coelho", // Leo Coelho
      "H. Menosse", // H. Menosse
      "F. Formiliano", // F. Formiliano
      "J. Trindade", // J. Trindade
      "S. Rodriguez", // S. Rodriguez
      "C. Rodriguez", // C. Rodriguez
      "C. Sanchez", // C. Sanchez
      "G. Gonzalez", // G. Gonzalez
      "Xisco", // Xisco
      "M. Arezo", // M. Arezo
    ],["GK","CB","CB","CB","LB","CM","AM","CM","RB","ST","ST"]],
    2684: ["4-3-3", [
      "Gottardi", // Gottardi
      "Sequeira", // Sequeira
      "Ali Ghazal", // Ali Ghazal
      "Mexer", // Mexer
      "Joao Aurelio", // Joao Aurelio
      "Vitor Goncalves", // Vitor Goncalves
      "Washington", // Washington
      "Luis Aurelio", // Luis Aurelio
      "Witi", // Witi
      "Mario Rondon", // Mario Rondon
      "Salvador Agra", // Salvador Agra
    ],null],
    2685: ["3-5-2", [
      "J. Carvallo", // J. Carvallo
      "W. Riveros", // W. Riveros
      "M. Di Benedetto", // M. Di Benedetto
      "F. Alonso", // F. Alonso
      "N. Cabanillas", // N. Cabanillas
      "M. Perez Guedes", // M. Perez Guedes
      "R. Urena", // R. Urena
      "H. Calcaterra", // H. Calcaterra
      "A. Corzo", // A. Corzo
      "A. Valera", // A. Valera
      "E. Herrera", // E. Herrera
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    2687: ["4-3-3", [
      "G. Viscarra", // G. Viscarra
      "J. Sagredo", // J. Sagredo
      "A. Jusino", // A. Jusino
      "G. Castillo", // G. Castillo
      "D. Wayar", // D. Wayar
      "F. Saucedo", // F. Saucedo
      "R. Castro", // R. Castro
      "L. Ursino", // L. Ursino
      "G. Esparza", // G. Esparza
      "E. Triverio", // E. Triverio
      "M. Zoch", // M. Zoch
    ],null],
    2688: ["4-4-2", [
      "Justo Villar", // Justo Villar
      "Sebastian Ignacio Vegas Orellana", // Sebastian Ignacio Vegas Orellana
      "Felipe Campos", // Felipe Campos
      "Julio Barroso", // Julio Barroso
      "Oscar Opazo", // Oscar Opazo
      "Pablo Mouche", // Pablo Mouche
      "Claudio Aquino", // Claudio Aquino
      "Jaime Valdes", // Jaime Valdes
      "Mauricio Anibal Isla Isla", // Mauricio Anibal Isla Isla
      "Jorge Valdivia", // Jorge Valdivia
      "Esteban Paredes", // Esteban Paredes
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","FW","ST"]],
    2690: ["3-4-3", [
      "D. Gonzalez", // D. Gonzalez
      "A. Mosquera", // A. Mosquera
      "C. Saiz", // C. Saiz
      "A. Cadavid", // A. Cadavid
      "L. Tipton", // L. Tipton
      "D. Moreno", // D. Moreno
      "D. Torres", // D. Torres
      "M. Piedrahita", // M. Piedrahita
      "A. Ibarguen", // A. Ibarguen
      "G. Cano", // G. Cano
      "F. Pardo", // F. Pardo
    ],null],
    2697: ["4-3-3", [
      "Y. Thuram", // Y. Thuram
      "D. Leveque", // D. Leveque
      "Y. Musavu-King", // Y. Musavu-King
      "P. Lemonnier", // P. Lemonnier
      "A. Vardin", // A. Vardin
      "R. Boissier", // R. Boissier
      "Y. Boe-Kane", // Y. Boe-Kane
      "H. Hafidi", // H. Hafidi
      "H. Manzala", // H. Manzala
      "B. Moussiti-Oko", // B. Moussiti-Oko
      "S. Diarra", // S. Diarra
    ],null],
    2712: ["4-2-3-1", [
      "B. Maher", // B. Maher
      "B. Doherty", // B. Doherty
      "M. Karner", // M. Karner
      "D. Seaborne", // D. Seaborne
      "C. Horgan", // C. Horgan
      "A. O'Reilly", // A. O'Reilly
      "A. McEneff", // A. McEneff
      "M. Duffy", // M. Duffy
      "P. McEleney", // P. McEleney
      "P. McMullan", // P. McMullan
      "R. Hale", // R. Hale
    ],null],
    2715: ["3-4-3", [
      "A. Linde", // A. Linde
      "V. Forren", // V. Forren
      "J. Toivio", // J. Toivio
      "M. Bjornbak", // M. Bjornbak
      "K. Haugen", // K. Haugen
      "F. Aursnes", // F. Aursnes
      "H. Singh", // H. Singh
      "M. Linnes", // M. Linnes
      "M. Elyounoussi", // M. Elyounoussi
      "B. Sigurarson", // B. Sigurarson
      "E. Hestad", // E. Hestad
    ],null],
    2720: ["4-4-2", [
      "J. Dahlin", // J. Dahlin
      "Busanello", // Busanello
      "P. Jansson", // P. Jansson
      "A. Ahmedhodzic", // A. Ahmedhodzic
      "A. Tinnerholm", // A. Tinnerholm
      "M. Eikrem", // M. Eikrem
      "F. Bachirou", // F. Bachirou
      "A. Christiansen", // A. Christiansen
      "S. Jorgensen", // S. Jorgensen
      "O. Toivonen", // O. Toivonen
      "M. Rosenberg", // M. Rosenberg
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    2726: ["4-3-3", [
      "Robert Zwinkels", // Robert Zwinkels
      "Aaron Meijers", // Aaron Meijers
      "Tom Beugelsdijk", // Tom Beugelsdijk
      "Dion Malone", // Dion Malone
      "Tyronne Ebuehi", // Tyronne Ebuehi
      "Kevin Jansen", // Kevin Jansen
      "John Goossens", // John Goossens
      "Danny Holla", // Danny Holla
      "Sheraldo Becker", // Sheraldo Becker
      "Mike van Duinen", // Mike van Duinen
      "Ruben Schaken", // Ruben Schaken
    ],null],
    2727: ["4-3-3", [
      "Mio Backhaus", // Mio Backhaus
      "Derry Murkin", // Derry Murkin
      "Damon Mirani", // Damon Mirani
      "Xavier Mbuyamba", // Xavier Mbuyamba
      "Oskar Buur", // Oskar Buur
      "Carel Eiting", // Carel Eiting
      "Calvin Twigt", // Calvin Twigt
      "Milan de Haan", // Milan de Haan
      "Zach Booth", // Zach Booth
      "Robert Muhren", // Robert Muhren
      "Bilal Ould-Chikh", // Bilal Ould-Chikh
    ],null],
    2728: ["4-4-2", [
      "Emmanuel Vermignon", // Emmanuel Vermignon
      "Joris Moutachy", // Joris Moutachy
      "Florent Poulolo", // Florent Poulolo
      "Samuel Camille", // Samuel Camille
      "Kenny Lala", // Kenny Lala
      "Cyril Mandouki", // Cyril Mandouki
      "Christof Jougon", // Christof Jougon
      "Jordy Delem", // Jordy Delem
      "Ludovic Blas", // Ludovic Blas
      "Johnny Marajo", // Johnny Marajo
      "Emmanuel Riviere", // Emmanuel Riviere
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    2731: ["4-3-3", [
      "C. Ripley", // C. Ripley
      "J. Maguire", // J. Maguire
      "M. Nottingham", // M. Nottingham
      "M. Hughes", // M. Hughes
      "J. Pritchard", // J. Pritchard
      "M. Butcher", // M. Butcher
      "S. Conneely", // S. Conneely
      "E. Hamilton", // E. Hamilton
      "S. McConville", // S. McConville
      "B. Kee", // B. Kee
      "C. Eagles", // C. Eagles
    ],null],
    2734: ["3-5-2", [
      "E. Viviano", // E. Viviano
      "J. Murillo", // J. Murillo
      "O. Colley", // O. Colley
      "L. Tonelli", // L. Tonelli
      "I. Strinic", // I. Strinic
      "Bruno Fernandes", // Bruno Fernandes
      "Adrien Silva", // Adrien Silva
      "Gonzalo Villar", // Gonzalo Villar
      "L. De Silvestri", // L. De Silvestri
      "F. Quagliarella", // F. Quagliarella
      "F. Caputo", // F. Caputo
    ],["GK","CB","CB","CB","LB","CM","CM","CM","RB","ST","ST"]],
    2737: ["4-3-3", [
      "Gabriel Brazao", // Gabriel Brazao
      "Fran Garcia", // Fran Garcia
      "Caro", // Caro
      "Alvaro Arroyo", // Alvaro Arroyo
      "Alvaro Rodriguez", // Alvaro Rodriguez
      "Portu", // Portu
      "Eddy Silvestre", // Eddy Silvestre
      "Riki", // Riki
      "Manu Fuster", // Manu Fuster
      "R. Zozulya", // R. Zozulya
      "Alvaro Jimenez", // Alvaro Jimenez
    ],null],
    2791: ["4-3-3", [
      "A. Kwarasey", // A. Kwarasey
      "S. Juklerod", // S. Juklerod
      "S. Strandberg", // S. Strandberg
      "P. Kanstrup", // P. Kanstrup
      "V. Hedenstad", // V. Hedenstad
      "M. Lekven", // M. Lekven
      "M. Abu", // M. Abu
      "H. Bjordal", // H. Bjordal
      "G. Zahid", // G. Zahid
      "M. Abdellaoue", // M. Abdellaoue
      "A. Donnum", // A. Donnum
    ],null],
    2841: ["4-3-3", [
      "Faiyz Al-Rusheidi", // Faiyz Al-Rusheidi
      "Ali Al-Busaidi", // Ali Al-Busaidi
      "Mohammed Al-Musalami", // Mohammed Al-Musalami
      "Ahmed Al-Khamisi", // Ahmed Al-Khamisi
      "Amjad Al-Harthi", // Amjad Al-Harthi
      "Abdullah Fawaz", // Abdullah Fawaz
      "Harib Al-Saadi", // Harib Al-Saadi
      "Arshad Al-Alawi", // Arshad Al-Alawi
      "Zahir Al-Aghbari", // Zahir Al-Aghbari
      "Muhsen Al-Ghassani", // Muhsen Al-Ghassani
      "Jameel Al-Yahmadi", // Jameel Al-Yahmadi
    ],null],
    2844: ["3-2-4-1", [
      "Marcel Dandjinou", // Marcel Dandjinou
      "Yohan Roche", // Yohan Roche
      "Cedric Hountondji", // Cedric Hountondji
      "Olivier Verdon", // Olivier Verdon
      "Sessi D'Almeida", // Sessi D'Almeida
      "Matteo Ahlinvi", // Matteo Ahlinvi
      "David Djigla", // David Djigla
      "Stephane Sessegnon", // Stephane Sessegnon
      "Junior Olaitan", // Junior Olaitan
      "Jodel Dossou", // Jodel Dossou
      "Steve Mounie", // Steve Mounie
    ],null],
    2845: ["4-3-3", [
      "Herve Koffi", // Herve Koffi
      "Arsene Kouassi", // Arsene Kouassi
      "Edmond Tapsoba", // Edmond Tapsoba
      "Aboubacar Camara", // Aboubacar Camara
      "Issa Kabore", // Issa Kabore
      "Bryan Dabo", // Bryan Dabo
      "Charles Kabore", // Charles Kabore
      "Adama Guira", // Adama Guira
      "Hassane Bande", // Hassane Bande
      "Abdoul Tapsoba", // Abdoul Tapsoba
      "Dango Ouattara", // Dango Ouattara
    ],null],
    2847: ["4-3-3", [
      "Mohamed Camara", // Mohamed Camara
      "Issiaga Sylla", // Issiaga Sylla
      "Mouctar Diakhaby", // Mouctar Diakhaby
      "Mohamed Soumah", // Mohamed Soumah
      "Aly Keita", // Aly Keita
      "Naby Keita", // Naby Keita
      "Amadou Diawara", // Amadou Diawara
      "Morlaye Sylla", // Morlaye Sylla
      "Francois Kamano", // Francois Kamano
      "Sory Kaba", // Sory Kaba
      "Ibrahima Traore", // Ibrahima Traore
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    2848: ["5-3-2", [
      "Faruk Shikalo", // Faruk Shikalo
      "Abud Omar", // Abud Omar
      "Joseph Okumu", // Joseph Okumu
      "Frank Odhiambo", // Frank Odhiambo
      "Collins Sichenje", // Collins Sichenje
      "Rooney Onyango", // Rooney Onyango
      "Will Wilson", // Will Wilson
      "Victor Wanyama", // Victor Wanyama
      "Stanley Wilson", // Stanley Wilson
      "Michael Olunga", // Michael Olunga
      "Ryan Ogam", // Ryan Ogam
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    2849: ["4-3-3", [
      "Djigui Diarra", // Djigui Diarra
      "Amadou Dante", // Amadou Dante
      "Ousmane Camara", // Ousmane Camara
      "Molla Wague", // Molla Wague
      "Hamari Traore", // Hamari Traore
      "Mamadou Sangare", // Mamadou Sangare
      "Yves Bissouma", // Yves Bissouma
      "Amadou Haidara", // Amadou Haidara
      "El Bilal Toure", // El Bilal Toure
      "Lassine Sinayoko", // Lassine Sinayoko
      "Kevin Zohi", // Kevin Zohi
    ],null],
    2850: ["4-1-4-1", [
      "Dimitry Bertaud", // Dimitry Bertaud
      "Arthur Masuaku", // Arthur Masuaku
      "Chancel Mbemba", // Chancel Mbemba
      "Axel Tuanzebe", // Axel Tuanzebe
      "Aaron Wan-Bissaka", // Aaron Wan-Bissaka
      "Ngal'ayel Mukau", // Ngal'ayel Mukau
      "Nathanael Mbuku", // Nathanael Mbuku
      "Samuel Moutoussamy", // Samuel Moutoussamy
      "Noah Sadiki", // Noah Sadiki
      "Jordan Botaka", // Jordan Botaka
      "Cedric Bakambu", // Cedric Bakambu
    ],null],
    2851: ["5-3-2", [
      "Adolphe Hakizimana", // Adolphe Hakizimana
      "Emmanuel Imanishimwe", // Emmanuel Imanishimwe
      "Darryl Nkulikiyimana", // Darryl Nkulikiyimana
      "Salomon Nirisarike", // Salomon Nirisarike
      "Clement Niyigena", // Clement Niyigena
      "Obed", // Obed
      "Leroy-Jacques Mickels", // Leroy-Jacques Mickels
      "Djihad Bizimana", // Djihad Bizimana
      "Elie Iradukunda", // Elie Iradukunda
      "Abeddy Biramahire", // Abeddy Biramahire
      "Innocent Nshuti", // Innocent Nshuti
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    2869: ["4-2-3-1", [
      "Yassine Bounou", // Yassine Bounou
      "Anass Salah-Eddine", // Anass Salah-Eddine
      "Romain Saiss", // Romain Saiss
      "Nayef Aguerd", // Nayef Aguerd
      "Achraf Hakimi", // Achraf Hakimi
      "Sofyan Amrabat", // Sofyan Amrabat
      "Azzedine Ounahi", // Azzedine Ounahi
      "Abde Ezzalzouli", // Abde Ezzalzouli
      "Bilal El Khannouss", // Bilal El Khannouss
      "Hakim Ziyech", // Hakim Ziyech
      "Youssef En-Nesyri", // Youssef En-Nesyri
    ],null],
    2917: ["4-3-3", [
      "Yazeed Abulaila", // Yazeed Abulaila
      "Mohammad Abu Hasheesh", // Mohammad Abu Hasheesh
      "Abdallah Nasib", // Abdallah Nasib
      "Mohammad Abualnadi", // Mohammad Abualnadi
      "Ehsan Haddad", // Ehsan Haddad
      "Noor Al-Rawabdeh", // Noor Al-Rawabdeh
      "Nizar Al-Rashdan", // Nizar Al-Rashdan
      "Rajaei Ayed", // Rajaei Ayed
      "Mahmoud Al-Mardi", // Mahmoud Al-Mardi
      "Yazan Al-Naimat", // Yazan Al-Naimat
      "Shararh", // Shararh
    ],null],
    2919: ["4-2-3-1", [
      "J. Cuadrado", // J. Cuadrado
      "L. Murillo", // L. Murillo
      "A. Correa", // A. Correa
      "J. De la Cuesta", // J. De la Cuesta
      "D. Gomez", // D. Gomez
      "D. Arias", // D. Arias
      "E. Soto", // E. Soto
      "J. Viveros", // J. Viveros
      "J. Arango", // J. Arango
      "C. Quintero", // C. Quintero
      "M. Garcia", // M. Garcia
    ],null],
    2922: ["4-4-2", [
      "David Soria", // David Soria
      "Marc Cucurella", // Marc Cucurella
      "Dakonam Djene", // Dakonam Djene
      "Domingos Duarte", // Domingos Duarte
      "Damian Suarez", // Damian Suarez
      "Diego Castro", // Diego Castro
      "Mauro Arambarri", // Mauro Arambarri
      "Nemanja Maksimovic", // Nemanja Maksimovic
      "Pedro Leon", // Pedro Leon
      "Jaime Mata", // Jaime Mata
      "Enes Unal", // Enes Unal
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    2923: ["3-5-2", [
      "Stefano Sorrentino", // Stefano Sorrentino
      "Giancarlo Gonzalez", // Giancarlo Gonzalez
      "Sinisa Andjelkovic", // Sinisa Andjelkovic
      "Ezequiel Munoz", // Ezequiel Munoz
      "Achraf Lazaar", // Achraf Lazaar
      "Edgar Barreto", // Edgar Barreto
      "Franco Vazquez", // Franco Vazquez
      "Ivaylo Chochev", // Ivaylo Chochev
      "Andrea Rispoli", // Andrea Rispoli
      "Paulo Dybala", // Paulo Dybala
      "Alberto Gilardino", // Alberto Gilardino
    ],["GK","CB","CB","CB","LB","CM","AM","CM","RB","FW","ST"]],
    2925: ["4-3-1-2", [
      "Alessio Cragno", // Alessio Cragno
      "Charalampos Lykogiannis", // Charalampos Lykogiannis
      "Luca Ceppitelli", // Luca Ceppitelli
      "Yerry Mina", // Yerry Mina
      "Gabriele Zappa", // Gabriele Zappa
      "Nicolo Barella", // Nicolo Barella
      "Radja Nainggolan", // Radja Nainggolan
      "Razvan Marin", // Razvan Marin
      "Andrea Cossu", // Andrea Cossu
      "Joao Pedro", // Joao Pedro
      "Leonardo Pavoletti", // Leonardo Pavoletti
    ],["GK","LB","CB","CB","RB","CM","CM","CM","AM","ST","ST"]],
    2927: ["5-3-2", [
      "R. Vercoutre", // R. Vercoutre
      "E. Imorou", // E. Imorou
      "D. Da Silva", // D. Da Silva
      "A. Djiku", // A. Djiku
      "P. Baysse", // P. Baysse
      "F. Guilbert", // F. Guilbert
      "F. Fajr", // F. Fajr
      "N. Seube", // N. Seube
      "J. Feret", // J. Feret
      "Nuno da Costa", // Nuno da Costa
      "E. Crivelli", // E. Crivelli
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    2980: ["4-3-3", [
      "N. Haikin", // N. Haikin
      "F. Bjorkan", // F. Bjorkan
      "B. Moe", // B. Moe
      "M. Lode", // M. Lode
      "O. Elabdellaoui", // O. Elabdellaoui
      "U. Saltnes", // U. Saltnes
      "P. Berg", // P. Berg
      "Jose Angel", // Jose Angel
      "A. Pellegrino", // A. Pellegrino
      "K. Junker", // K. Junker
      "P. Zinckernagel", // P. Zinckernagel
    ],null],
    2990: ["4-2-3-1", [
      "Bartosz Mrozek", // Bartosz Mrozek
      "Barry Douglas", // Barry Douglas
      "Wojciech Monka", // Wojciech Monka
      "Mateusz Skrzypczak", // Mateusz Skrzypczak
      "Robert Gumny", // Robert Gumny
      "Antoni Kozubal", // Antoni Kozubal
      "Jakub Moder", // Jakub Moder
      "Luis Palma", // Luis Palma
      "Pablo Rodriguez", // Pablo Rodriguez
      "Filip Szymczak", // Filip Szymczak
      "Mikael Ishak", // Mikael Ishak
    ],null],
    2994: ["4-4-2", [
      "Matheus", // Matheus
      "Sequeira", // Sequeira
      "Bruno Viana", // Bruno Viana
      "Paulo Oliveira", // Paulo Oliveira
      "Ricardo Esgaio", // Ricardo Esgaio
      "Ricardo Horta", // Ricardo Horta
      "Joao Palhinha", // Joao Palhinha
      "Andre Horta", // Andre Horta
      "Roger Fernandes", // Roger Fernandes
      "Abel Ruiz", // Abel Ruiz
      "Simon Banza", // Simon Banza
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    3024: ["4-4-2", [
      "G. Faivre", // G. Faivre
      "A. Wittwer", // A. Wittwer
      "R. Gelmi", // R. Gelmi
      "N. Schindelholz", // N. Schindelholz
      "S. Glarner", // S. Glarner
      "M. Rojas", // M. Rojas
      "S. Wieser", // S. Wieser
      "D. Hediger", // D. Hediger
      "M. Tosetti", // M. Tosetti
      "S. Rapp", // S. Rapp
      "R. Buess", // R. Buess
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    3070: ["4-3-1-2", [
      "Max Grun", // Max Grun
      "Abdul Rahman Baba", // Abdul Rahman Baba
      "Jetro Willems", // Jetro Willems
      "Mergim Mavraj", // Mergim Mavraj
      "Marco Meyerhofer", // Marco Meyerhofer
      "Edgar Prib", // Edgar Prib
      "Stephan Furstner", // Stephan Furstner
      "Paul Seguin", // Paul Seguin
      "Sercan Sararer", // Sercan Sararer
      "Branimir Hrgota", // Branimir Hrgota
      "Gerald Asamoah", // Gerald Asamoah
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","ST","ST"]],
    3076: ["4-2-3-1", [
      "H. Lindner", // H. Lindner
      "Marquinhos Cipriano", // Marquinhos Cipriano
      "Raphael Rossi", // Raphael Rossi
      "R. Ziegler", // R. Ziegler
      "N. Lavanchy", // N. Lavanchy
      "V. Behrami", // V. Behrami
      "S. Ucan", // S. Ucan
      "Adryan", // Adryan
      "P. Kasami", // P. Kasami
      "D. Christofi", // D. Christofi
      "G. Karlen", // G. Karlen
    ],null],
    3101: ["4-3-3", [
      "Andreas Hansen", // Andreas Hansen
      "Daniel Svensson", // Daniel Svensson
      "Victor Nelsson", // Victor Nelsson
      "Kian Hansen", // Kian Hansen
      "Oliver Villadsen", // Oliver Villadsen
      "Magnus Kofod Andersen", // Magnus Kofod Andersen
      "Stanislav Lobotka", // Stanislav Lobotka
      "Mohamed Diomande", // Mohamed Diomande
      "Andreas Schjelderup", // Andreas Schjelderup
      "Marcus Ingvartsen", // Marcus Ingvartsen
      "Mohammed Kudus", // Mohammed Kudus
    ],null],
    3132: ["4-4-2", [
      "Patrik Carlgren", // Patrik Carlgren
      "Adama Tamboura", // Adama Tamboura
      "Mads Fenger", // Mads Fenger
      "Erik Marxen", // Erik Marxen
      "Johnny Thomsen", // Johnny Thomsen
      "Saba Lobjanidze", // Saba Lobjanidze
      "Christian Keller", // Christian Keller
      "Nicolai Poulsen", // Nicolai Poulsen
      "Jonas Kamper", // Jonas Kamper
      "Mikael Ishak", // Mikael Ishak
      "Marvin Egho", // Marvin Egho
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    3153: ["4-3-3", [
      "Lucas Lund", // Lucas Lund
      "Srdjan Kuzmic", // Srdjan Kuzmic
      "Daniel Anyembe", // Daniel Anyembe
      "Mikkel Rask", // Mikkel Rask
      "Kristoffer Pallesen", // Kristoffer Pallesen
      "Jean Manuel Mbom", // Jean Manuel Mbom
      "Jeppe Gronning", // Jeppe Gronning
      "Jakob Bonde", // Jakob Bonde
      "Isak Jensen", // Isak Jensen
      "Anosike Ementa", // Anosike Ementa
      "Jonas Kamper", // Jonas Kamper
    ],null],
    3170: ["4-2-3-1", [
      "Baptiste Reynet", // Baptiste Reynet
      "Ngonda Muzinga", // Ngonda Muzinga
      "Nayef Aguerd", // Nayef Aguerd
      "Wesley Lautoa", // Wesley Lautoa
      "Fouad Chafik", // Fouad Chafik
      "Pierre Lees-Melou", // Pierre Lees-Melou
      "Romain Amalfitano", // Romain Amalfitano
      "Naim Sliti", // Naim Sliti
      "Frederic Sammaritano", // Frederic Sammaritano
      "Chang-hoon Kwon", // Chang-hoon Kwon
      "Julio Tavares", // Julio Tavares
    ],null],
    3231: ["4-4-2", [
      "D. Bouzanis", // D. Bouzanis
      "R. Milsom", // R. Milsom
      "B. Goodliffe", // B. Goodliffe
      "A. Pierre", // A. Pierre
      "R. Jackson", // R. Jackson
      "E. Boldewijn", // E. Boldewijn
      "C. Clay", // C. Clay
      "C. Eastmond", // C. Eastmond
      "D. Ajiboye", // D. Ajiboye
      "A. O'Brien", // A. O'Brien
      "O. Bugiel", // O. Bugiel
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    3236: ["4-2-3-1", [
      "Arthur Desmas", // Arthur Desmas
      "Christopher Operi", // Christopher Operi
      "Arouna Sangante", // Arouna Sangante
      "Gautier Lloris", // Gautier Lloris
      "Loic Nego", // Loic Nego
      "Oussama Targhalline", // Oussama Targhalline
      "Yassine Kechta", // Yassine Kechta
      "Issa Soumare", // Issa Soumare
      "Sofiane Boufal", // Sofiane Boufal
      "Josue Casimir", // Josue Casimir
      "Andre Ayew", // Andre Ayew
    ],null],
    3243: ["3-4-3", [
      "P. Rajkovic", // P. Rajkovic
      "Y. Abdelhamid", // Y. Abdelhamid
      "E. Agbadou", // E. Agbadou
      "A. Gravillon", // A. Gravillon
      "G. Konan", // G. Konan
      "Moreto Cassama", // Moreto Cassama
      "T. Teuma", // T. Teuma
      "A. Mandi", // A. Mandi
      "Diego Rigonato", // Diego Rigonato
      "Suk Hyun Jun", // Suk Hyun Jun
      "J. Ito", // J. Ito
    ],null],
    3257: ["4-4-2", [
      "A. Fulignati", // A. Fulignati
      "S. Scognamillo", // S. Scognamillo
      "N. Brighenti", // N. Brighenti
      "L. Krajnc", // L. Krajnc
      "D. Krastev", // D. Krastev
      "L. Verna", // L. Verna
      "A. Ghion", // A. Ghion
      "S. Pontisso", // S. Pontisso
      "D. Sounas", // D. Sounas
      "A. Donnarumma", // A. Donnarumma
      "P. Iemmello", // P. Iemmello
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    3258: ["4-3-3", [
      "Mariano Andujar", // Mariano Andujar
      "Giovanni Marchese", // Giovanni Marchese
      "Nicolas Spolli", // Nicolas Spolli
      "Nicola Legrottaglie", // Nicola Legrottaglie
      "Gino Peruzzi", // Gino Peruzzi
      "Mariano Izco", // Mariano Izco
      "Francesco Lodi", // Francesco Lodi
      "Sergio Almiron", // Sergio Almiron
      "Papu Gomez", // Papu Gomez
      "Gonzalo Bergessio", // Gonzalo Bergessio
      "Pablo Barrientos", // Pablo Barrientos
    ],null],
    3263: ["4-3-3", [
      "Josep Martinez", // Josep Martinez
      "D. Criscito", // D. Criscito
      "C. Zapata", // C. Zapata
      "S. Gentiletti", // S. Gentiletti
      "Diogo Figueiras", // Diogo Figueiras
      "L. Schone", // L. Schone
      "Miguel Veloso", // Miguel Veloso
      "A. Bertolacci", // A. Bertolacci
      "Diego Capel", // Diego Capel
      "M. Retegui", // M. Retegui
      "Junior Messias", // Junior Messias
    ],null],
    3267: ["3-5-2", [
      "Guy Ndy Assembe", // Guy Ndy Assembe
      "Clement Lenglet", // Clement Lenglet
      "Salif Sane", // Salif Sane
      "Sebastien Puygrenier", // Sebastien Puygrenier
      "Faitout Maouassa", // Faitout Maouassa
      "Lossemy Karaboue", // Lossemy Karaboue
      "Youssef Ait Bennasser", // Youssef Ait Bennasser
      "Thomas Mangani", // Thomas Mangani
      "Joffrey Cuffaut", // Joffrey Cuffaut
      "Benjamin Moukandjo", // Benjamin Moukandjo
      "Djamel Bakar", // Djamel Bakar
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    3278: ["4-3-3", [
      "S. Grytebust", // S. Grytebust
      "M. Kirkeskov", // M. Kirkeskov
      "V. Wormgoor", // V. Wormgoor
      "B. Serbecic", // B. Serbecic
      "B. Riise", // B. Riise
      "F. Ulvestad", // F. Ulvestad
      "D. Canadija", // D. Canadija
      "P. Larsen", // P. Larsen
      "S. Nordli", // S. Nordli
      "L. James", // L. James
      "E. Gyasi", // E. Gyasi
    ],null],
    3279: ["4-3-3", [
      "J. Storevik", // J. Storevik
      "S. Ringstad", // S. Ringstad
      "A. Seck", // A. Seck
      "Marc Vales", // Marc Vales
      "V. Jonsson", // V. Jonsson
      "C. Grossmuller", // C. Grossmuller
      "Bikoro", // Bikoro
      "Ze Eduardo", // Ze Eduardo
      "M. Njie", // M. Njie
      "Rufo", // Rufo
      "M. Ofkir", // M. Ofkir
    ],null],
    3307: ["4-4-2", [
      "Lukas Kruse", // Lukas Kruse
      "Jamilu Collins", // Jamilu Collins
      "Uwe Hunemeier", // Uwe Hunemeier
      "Christian Strohdiek", // Christian Strohdiek
      "Mohamed Drager", // Mohamed Drager
      "Christopher Antwi-Adjei", // Christopher Antwi-Adjei
      "Marvin Bakalorz", // Marvin Bakalorz
      "Sebastian Vasiliadis", // Sebastian Vasiliadis
      "Kai Proger", // Kai Proger
      "Elias Kachunga", // Elias Kachunga
      "Streli Mamba", // Streli Mamba
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    3308: ["4-4-2", [
      "L. Weinkauf", // L. Weinkauf
      "K. Wolze", // K. Wolze
      "S. Neumann", // S. Neumann
      "G. Nauber", // G. Nauber
      "R. Feltscher", // R. Feltscher
      "M. Stoppelkamp", // M. Stoppelkamp
      "L. Frode", // L. Frode
      "F. Schnellhardt", // F. Schnellhardt
      "C. Oliveira Souza", // C. Oliveira Souza
      "V. Obinna", // V. Obinna
      "B. Tashchy", // B. Tashchy
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    3335: ["4-2-3-1", [
      "Regis Gurtner", // Regis Gurtner
      "Danilo Avelar", // Danilo Avelar
      "Bakaye Dibassy", // Bakaye Dibassy
      "Prince Gouano", // Prince Gouano
      "Emil Krafth", // Emil Krafth
      "Thomas Monconduit", // Thomas Monconduit
      "Tanguy Ndombele", // Tanguy Ndombele
      "Stiven Mendoza", // Stiven Mendoza
      "Gael Kakuta", // Gael Kakuta
      "Juan Otero", // Juan Otero
      "Serhou Guirassy", // Serhou Guirassy
    ],null],
    3337: ["4-3-1-2", [
      "Federico Agliardi", // Federico Agliardi
      "Francesco Renzetti", // Francesco Renzetti
      "Stefano Lucchini", // Stefano Lucchini
      "Daniele Capelli", // Daniele Capelli
      "Gabriele Perico", // Gabriele Perico
      "Emmanuel Cascione", // Emmanuel Cascione
      "Giuseppe De Feudis", // Giuseppe De Feudis
      "Luigi Giorgi", // Luigi Giorgi
      "Franco Brienza", // Franco Brienza
      "Gregoire Defrel", // Gregoire Defrel
      "Milan Djuric", // Milan Djuric
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","ST","ST"]],
    3346: ["4-3-3", [
      "N. Leali", // N. Leali
      "N. Falasco", // N. Falasco
      "Eric Botteghin", // Eric Botteghin
      "G. Bellusci", // G. Bellusci
      "C. Adjapong", // C. Adjapong
      "M. Cavion", // M. Cavion
      "M. Collocolo", // M. Collocolo
      "F. Caligara", // F. Caligara
      "Raphael Martinho", // Raphael Martinho
      "D. Cacia", // D. Cacia
      "M. Falzerano", // M. Falzerano
    ],null],
    3384: ["4-3-3", [
      "A. Hayashi", // A. Hayashi
      "Y. Nagatomo", // Y. Nagatomo
      "Bruno Uvini", // Bruno Uvini
      "M. Morishige", // M. Morishige
      "S. Muroya", // S. Muroya
      "K. Hashimoto", // K. Hashimoto
      "H. Takahashi", // H. Takahashi
      "Y. Takahagi", // Y. Takahagi
      "K. Higashi", // K. Higashi
      "Diego Oliveira", // Diego Oliveira
      "H. Kawano", // H. Kawano
    ],null],
    3395: ["4-4-1-1", [
      "Renan", // Renan
      "Lima", // Lima
      "Andre Leone", // Andre Leone
      "Leonardo", // Leonardo
      "Vitor", // Vitor
      "Juliano", // Juliano
      "Amaral", // Amaral
      "Cleber", // Cleber
      "Paulo Baier", // Paulo Baier
      "Harison", // Harison
      "Fabricio Carvalho", // Fabricio Carvalho
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","AM","ST"]],
    3432: ["4-3-3", [
      "L. Michel", // L. Michel
      "W. Ayovi", // W. Ayovi
      "M. Romero", // M. Romero
      "J. Chavez", // J. Chavez
      "N. Vidrio", // N. Vidrio
      "F. Arce", // F. Arce
      "S. Castillo", // S. Castillo
      "G. Hernandez", // G. Hernandez
      "C. Suarez", // C. Suarez
      "M. Bravo", // M. Bravo
      "M. Caicedo", // M. Caicedo
    ],null],
    3457: ["4-2-3-1", [
      "Lucas Arcanjo", // Lucas Arcanjo
      "Lucas Esteves", // Lucas Esteves
      "Wagner Leonardo", // Wagner Leonardo
      "Aderlan Santos", // Aderlan Santos
      "Jeferson", // Jeferson
      "Luan", // Luan
      "Uillian Correia", // Uillian Correia
      "Osvaldo", // Osvaldo
      "Neilton", // Neilton
      "Matheus", // Matheus
      "Alerrandro", // Alerrandro
    ],["GK","LB","CB","CB","RB","DM","CM","LW","AM","RW","ST"]],
    3585: ["4-4-2", [
      "Matej Delac", // Matej Delac
      "Michael Lumb", // Michael Lumb
      "Alexander Ludwig", // Alexander Ludwig
      "Bubacarr Sanneh", // Bubacarr Sanneh
      "Peter Nymann", // Peter Nymann
      "Jonas Borring", // Jonas Borring
      "Bjarke Jacobsen", // Bjarke Jacobsen
      "Hallur Hansson", // Hallur Hansson
      "Louka Prip", // Louka Prip
      "Kjartan Finnbogason", // Kjartan Finnbogason
      "Andre Bjerregaard", // Andre Bjerregaard
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    3611: ["3-4-1-2", [
      "Davy Roef", // Davy Roef
      "Michael Ngadeu", // Michael Ngadeu
      "Jordan Torunarigha", // Jordan Torunarigha
      "Andreas Hanche-Olsen", // Andreas Hanche-Olsen
      "Nana Asare", // Nana Asare
      "Renato Neto", // Renato Neto
      "Sven Kums", // Sven Kums
      "Thomas Foket", // Thomas Foket
      "Danijel Milicevic", // Danijel Milicevic
      "Jonathan David", // Jonathan David
      "Laurent Depoitre", // Laurent Depoitre
    ],["GK","CB","CB","CB","LB","DM","CM","RB","AM","ST","ST"]],
    3695: ["4-2-3-1", [
      "Coelho", // Coelho
      "Nelson Lenho", // Nelson Lenho
      "Joao Pedro", // Joao Pedro
      "Bura", // Bura
      "Tony", // Tony
      "Rafa Sousa", // Rafa Sousa
      "Andre Fontes", // Andre Fontes
      "Vitor Bruno", // Vitor Bruno
      "Joao Martins", // Joao Martins
      "Aldair", // Aldair
      "Rabiola", // Rabiola
    ],null],
    3696: ["4-3-3", [
      "Mateus Pasinato", // Mateus Pasinato
      "Abdu Conte", // Abdu Conte
      "Maracas", // Maracas
      "Lazar Rosic", // Lazar Rosic
      "Pierre Sagna", // Pierre Sagna
      "Goncalo Franco", // Goncalo Franco
      "Joao Palhinha", // Joao Palhinha
      "Lawrence Ofori", // Lawrence Ofori
      "Arsenio", // Arsenio
      "Rafael Martins", // Rafael Martins
      "Iuri Medeiros", // Iuri Medeiros
    ],null],
    3699: ["4-3-3", [
      "Andrew", // Andrew
      "Talocha", // Talocha
      "Ruben Fernandes", // Ruben Fernandes
      "Tomas Araujo", // Tomas Araujo
      "Ze Carlos", // Ze Carlos
      "Joao Vilela", // Joao Vilela
      "Vitor Carvalho", // Vitor Carvalho
      "Pedro Tiba", // Pedro Tiba
      "Samuel Lino", // Samuel Lino
      "Fran Navarro", // Fran Navarro
      "Murilo", // Murilo
    ],null],
    3706: ["4-3-3", [
      "Jeffrey de Lange", // Jeffrey de Lange
      "Bas Kuipers", // Bas Kuipers
      "Joris Kramer", // Joris Kramer
      "Gerrit Nauber", // Gerrit Nauber
      "Mats Deijl", // Mats Deijl
      "Evert Linthorst", // Evert Linthorst
      "Enric Llansana", // Enric Llansana
      "Philippe Rommens", // Philippe Rommens
      "Oliver Edvardsen", // Oliver Edvardsen
      "Victor Edvardsen", // Victor Edvardsen
      "Deniz Turuc", // Deniz Turuc
    ],null],
    3707: ["4-2-3-1", [
      "Kjell Scherpen", // Kjell Scherpen
      "Caner Cavlan", // Caner Cavlan
      "Miguel Araujo", // Miguel Araujo
      "Nick Bakker", // Nick Bakker
      "Glenn Bijl", // Glenn Bijl
      "Keziah Veendorp", // Keziah Veendorp
      "Sergio Pena", // Sergio Pena
      "Kerim Frei", // Kerim Frei
      "Mark Diemers", // Mark Diemers
      "Nikolai Laursen", // Nikolai Laursen
      "Michael de Leeuw", // Michael de Leeuw
    ],null],
    3708: ["4-3-3", [
      "Janis Blaswich", // Janis Blaswich
      "Robin Gosens", // Robin Gosens
      "Mike te Wierik", // Mike te Wierik
      "Robin Propper", // Robin Propper
      "Tim Breukers", // Tim Breukers
      "Lerin Duarte", // Lerin Duarte
      "Joey Pelupessy", // Joey Pelupessy
      "Ben Rienstra", // Ben Rienstra
      "Kristoffer Peterson", // Kristoffer Peterson
      "Wout Weghorst", // Wout Weghorst
      "Brandley Kuwas", // Brandley Kuwas
    ],null],
    3712: ["4-3-3", [
      "Rafael Bracali", // Rafael Bracali
      "Jander", // Jander
      "Per Kroldrup", // Per Kroldrup
      "Andre Micael", // Andre Micael
      "Luis Filipe", // Luis Filipe
      "Lucas Souza", // Lucas Souza
      "Fernando Alexandre", // Fernando Alexandre
      "Babanco", // Babanco
      "Femi Balogun", // Femi Balogun
      "Federico Dionisi", // Federico Dionisi
      "Targino", // Targino
    ],null],
    3713: ["4-2-3-1", [
      "Rafael Defendi", // Rafael Defendi
      "Antunes", // Antunes
      "Marco Baixinho", // Marco Baixinho
      "Ricardo Silva", // Ricardo Silva
      "Bruno Santos", // Bruno Santos
      "Jean Michael Seri", // Jean Michael Seri
      "Luiz Carlos", // Luiz Carlos
      "Diogo Jota", // Diogo Jota
      "Nico Gaitan", // Nico Gaitan
      "Helder Ferreira", // Helder Ferreira
      "Bruno Moreira", // Bruno Moreira
    ],null],
    3717: ["4-2-3-1", [
      "Caio Secco", // Caio Secco
      "Vitor Bruno", // Vitor Bruno
      "Flavio Ramos", // Flavio Ramos
      "Antonio Briseno", // Antonio Briseno
      "Jean Sony Alcenat", // Jean Sony Alcenat
      "Peter Etebo", // Peter Etebo
      "Tiago Silva", // Tiago Silva
      "Luis Machado", // Luis Machado
      "Fabio Sturgeon", // Fabio Sturgeon
      "Edson Farias", // Edson Farias
      "Joao Silva", // Joao Silva
    ],null],
    3719: ["4-3-3", [
      "Samuel Portugal", // Samuel Portugal
      "Koki Anzai", // Koki Anzai
      "Willyan Rocha", // Willyan Rocha
      "Filipe Relvas", // Filipe Relvas
      "Fahd Moufi", // Fahd Moufi
      "Dener", // Dener
      "Pedro Sa", // Pedro Sa
      "Ewerton", // Ewerton
      "Helio Varela", // Helio Varela
      "Jackson Martinez", // Jackson Martinez
      "Bruno Tabata", // Bruno Tabata
    ],null],
    3731: ["4-3-3", [
      "Lars Unnerstall", // Lars Unnerstall
      "Jeffrey Leiwakabessy", // Jeffrey Leiwakabessy
      "Nils Roseler", // Nils Roseler
      "Roel Janssen", // Roel Janssen
      "Moreno Rutten", // Moreno Rutten
      "Evert Linthorst", // Evert Linthorst
      "Danny Post", // Danny Post
      "Clint Leemans", // Clint Leemans
      "Peter van Ooijen", // Peter van Ooijen
      "Georgios Giakoumakis", // Georgios Giakoumakis
      "Romeo Castelen", // Romeo Castelen
    ],null],
    3735: ["3-4-2-1", [
      "Ronald Koeman Jr.", // Ronald Koeman Jr.
      "Guus Offerhaus", // Guus Offerhaus
      "Danny Bakker", // Danny Bakker
      "Neville Ogidi Nwankwo", // Neville Ogidi Nwankwo
      "Paul Kok", // Paul Kok
      "Nils Rossen", // Nils Rossen
      "Tyrone Owusu", // Tyrone Owusu
      "Gerald Alders", // Gerald Alders
      "Patrick Brouwer", // Patrick Brouwer
      "Jochem Ritmeester van de Kamp", // Jochem Ritmeester van de Kamp
      "Soufiane Hetli", // Soufiane Hetli
    ],null],
    3736: ["3-5-2", [
      "Joao Virginia", // Joao Virginia
      "C. Mac-Intosch", // C. Mac-Intosch
      "M. van der Laan", // M. van der Laan
      "K. Heerings", // K. Heerings
      "A. Bangura", // A. Bangura
      "R. Maulun", // R. Maulun
      "M. Hoedemakers", // M. Hoedemakers
      "J. Jacobs", // J. Jacobs
      "D. Schmidt", // D. Schmidt
      "B. Ogbeche", // B. Ogbeche
      "M. Barto", // M. Barto
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    3746: ["3-4-3", [
      "J. Siebenhandl", // J. Siebenhandl
      "C. Schulz", // C. Schulz
      "G. Wuthrich", // G. Wuthrich
      "D. Maresic", // D. Maresic
      "D. Schnegg", // D. Schnegg
      "J. Gorenc Stankovic", // J. Gorenc Stankovic
      "A. Prass", // A. Prass
      "J. Gazibegovic", // J. Gazibegovic
      "A. Kuen", // A. Kuen
      "M. Sarkaria", // M. Sarkaria
      "P. Huspek", // P. Huspek
    ],null],
    3747: ["4-2-3-1", [
      "Luis Maximiano", // Luis Maximiano
      "Carlos Neva", // Carlos Neva
      "Domingos Duarte", // Domingos Duarte
      "Jeison Murillo", // Jeison Murillo
      "Dimitri Foulquier", // Dimitri Foulquier
      "Maxime Gonalons", // Maxime Gonalons
      "Yangel Herrera", // Yangel Herrera
      "Darwin Machis", // Darwin Machis
      "Piti", // Piti
      "Antonio Puertas", // Antonio Puertas
      "Youssef El Arabi", // Youssef El Arabi
    ],null],
    3751: ["4-2-3-1", [
      "Edgar Badia", // Edgar Badia
      "Johan Mojica", // Johan Mojica
      "Enzo Roco", // Enzo Roco
      "Pedro Bigas", // Pedro Bigas
      "Damian Suarez", // Damian Suarez
      "Omar Mascarell", // Omar Mascarell
      "Mario Pasalic", // Mario Pasalic
      "Fidel", // Fidel
      "Victor Rodriguez", // Victor Rodriguez
      "Josan", // Josan
      "Lucas Boye", // Lucas Boye
    ],null],
    3769: ["4-4-2", [
      "M. Kolke", // M. Kolke
      "D. Kempe", // D. Kempe
      "A. Vukotic", // A. Vukotic
      "S. Mockenhaupt", // S. Mockenhaupt
      "M. Kuhn", // M. Kuhn
      "S. Andrist", // S. Andrist
      "P. Chato", // P. Chato
      "M. Titsch Rivero", // M. Titsch Rivero
      "S. Aigner", // S. Aigner
      "M. Schaffler", // M. Schaffler
      "I. Prtajin", // I. Prtajin
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    3788: ["4-2-3-1", [
      "Ivan Cuellar", // Ivan Cuellar
      "Isma Lopez", // Isma Lopez
      "Jorge Mere", // Jorge Mere
      "Fernando Amorebieta", // Fernando Amorebieta
      "Lillo Castellano", // Lillo Castellano
      "Omar Mascarell", // Omar Mascarell
      "Nacho Cases", // Nacho Cases
      "Jony", // Jony
      "Alen Halilovic", // Alen Halilovic
      "Carlos Carmona", // Carlos Carmona
      "Antonio Sanabria", // Antonio Sanabria
    ],null],
    3802: ["4-4-2", [
      "G. Long", // G. Long
      "J. Currie", // J. Currie
      "P. Robinson", // P. Robinson
      "A. Pearce", // A. Pearce
      "B. Fuller", // B. Fuller
      "H. Forrester", // H. Forrester
      "G. Marsh", // G. Marsh
      "L. Trotter", // L. Trotter
      "S. Wagstaff", // S. Wagstaff
      "L. Taylor", // L. Taylor
      "J. Pigott", // J. Pigott
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    3812: ["4-2-3-1", [
      "Christian Mathenia", // Christian Mathenia
      "Fabian Holland", // Fabian Holland
      "Aytac Sulu", // Aytac Sulu
      "Luca Caldirola", // Luca Caldirola
      "Gyorgy Garics", // Gyorgy Garics
      "Peter Niemeyer", // Peter Niemeyer
      "Jerome Gondorf", // Jerome Gondorf
      "Fabian Nurnberger", // Fabian Nurnberger
      "Marvin Mehlem", // Marvin Mehlem
      "Marcel Heller", // Marcel Heller
      "Sandro Wagner", // Sandro Wagner
    ],null],
    3822: ["4-2-3-1", [
      "Jan Oblak", // Jan Oblak
      "Fabio Coentrao", // Fabio Coentrao
      "Aderllan Santos", // Aderllan Santos
      "Marcelo", // Marcelo
      "Lionn", // Lionn
      "Filipe Augusto", // Filipe Augusto
      "Tarantini", // Tarantini
      "Galeno", // Galeno
      "Diego Lopes", // Diego Lopes
      "Ukra", // Ukra
      "Mehdi Taremi", // Mehdi Taremi
    ],null],
    3841: ["4-2-3-1", [
      "Marwin Hitz", // Marwin Hitz
      "Philipp Max", // Philipp Max
      "Jeffrey Gouweleeuw", // Jeffrey Gouweleeuw
      "Felix Uduokhai", // Felix Uduokhai
      "Paul Verhaegh", // Paul Verhaegh
      "Daniel Baier", // Daniel Baier
      "Arne Maier", // Arne Maier
      "Ruben Vargas", // Ruben Vargas
      "Halil Altintop", // Halil Altintop
      "Andre Hahn", // Andre Hahn
      "Michael Gregoritsch", // Michael Gregoritsch
    ],null],
    3842: ["4-4-2", [
      "Conan Ledesma", // Conan Ledesma
      "Alfonso Espino", // Alfonso Espino
      "Fali", // Fali
      "Victor Chust", // Victor Chust
      "Iza Carcelen", // Iza Carcelen
      "Juanmi", // Juanmi
      "Alex Fernandez", // Alex Fernandez
      "Ruben Alcaraz", // Ruben Alcaraz
      "Ivan Alejo", // Ivan Alejo
      "Alvaro Negredo", // Alvaro Negredo
      "Ruben Sobrino", // Ruben Sobrino
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    3849: ["4-2-3-1", [
      "M. Mannel", // M. Mannel
      "G. Bussmann", // G. Bussmann
      "S. Breitkreuz", // S. Breitkreuz
      "C. Tiffert", // C. Tiffert
      "A. Barylla", // A. Barylla
      "P. Riese", // P. Riese
      "C. Fandrich", // C. Fandrich
      "J. Hochscheidt", // J. Hochscheidt
      "D. Nazarov", // D. Nazarov
      "J. Strau", // J. Strau
      "P. Testroet", // P. Testroet
    ],null],
    3851: ["4-2-3-1", [
      "Sergey Ryzhikov", // Sergey Ryzhikov
      "Elmir Nabiullin", // Elmir Nabiullin
      "Cesar Navas", // Cesar Navas
      "Solomon Kvirkvelia", // Solomon Kvirkvelia
      "Oleg Kuzmin", // Oleg Kuzmin
      "Yann M'Vila", // Yann M'Vila
      "Igor Konovalov", // Igor Konovalov
      "Khvicha Kvaratskhelia", // Khvicha Kvaratskhelia
      "Roman Eremenko", // Roman Eremenko
      "Denis Makarov", // Denis Makarov
      "Mirlind Daku", // Mirlind Daku
    ],null],
    3852: ["4-3-3", [
      "Sergey Pesjakov", // Sergey Pesjakov
      "Evgeniy Chernov", // Evgeniy Chernov
      "Maksim Osipenko", // Maksim Osipenko
      "Bastos", // Bastos
      "Ilya Vakhania", // Ilya Vakhania
      "Christian Noboa", // Christian Noboa
      "Danil Glebov", // Danil Glebov
      "Guelor Kanga", // Guelor Kanga
      "Dmitriy Poloz", // Dmitriy Poloz
      "Nikolay Komlichenko", // Nikolay Komlichenko
      "Timofey Kalachev", // Timofey Kalachev
    ],null],
    3891: ["3-5-2", [
      "J. Lynch", // J. Lynch
      "C. Morgan", // C. Morgan
      "T. Nsiala", // T. Nsiala
      "T. Clarke", // T. Clarke
      "J. Earl", // J. Earl
      "P. Coutts", // P. Coutts
      "G. Whelan", // G. Whelan
      "D. Marney", // D. Marney
      "S. Rooney", // S. Rooney
      "C. Evans", // C. Evans
      "J. Marriott", // J. Marriott
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    3952: ["3-5-2", [
      "D. Merelli", // D. Merelli
      "T. Trevisan", // T. Trevisan
      "D. Capelli", // D. Capelli
      "L. Ravanelli", // L. Ravanelli
      "S. Contessa", // S. Contessa
      "N. Pulzetti", // N. Pulzetti
      "G. Pinzi", // G. Pinzi
      "L. Belingheri", // L. Belingheri
      "N. Madonna", // N. Madonna
      "M. Guidone", // M. Guidone
      "F. Bonazzoli", // F. Bonazzoli
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    3956: ["4-4-2", [
      "S. Ujkani", // S. Ujkani
      "P. Beruatto", // P. Beruatto
      "F. Barba", // F. Barba
      "A. Caracciolo", // A. Caracciolo
      "Tomas Esteves", // Tomas Esteves
      "M. Tramoni", // M. Tramoni
      "A. Nagy", // A. Nagy
      "Miguel Veloso", // Miguel Veloso
      "O. Morutan", // O. Morutan
      "E. Torregrossa", // E. Torregrossa
      "S. Moreo", // S. Moreo
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    3997: ["3-4-3", [
      "A. Consigli", // A. Consigli
      "F. Acerbi", // F. Acerbi
      "P. Cannavaro", // P. Cannavaro
      "T. Letschert", // T. Letschert
      "F. Peluso", // F. Peluso
      "Pedro Obiang", // Pedro Obiang
      "Matheus Henrique", // Matheus Henrique
      "Pol Lirola", // Pol Lirola
      "A. Lauriente", // A. Lauriente
      "F. Caputo", // F. Caputo
      "Samu Castillejo", // Samu Castillejo
    ],null],
    4007: ["3-4-2-1", [
      "Michele Di Gregorio", // Michele Di Gregorio
      "Armando Izzo", // Armando Izzo
      "Pablo Mari", // Pablo Mari
      "Luca Caldirola", // Luca Caldirola
      "Carlos Augusto", // Carlos Augusto
      "Nicolo Rovella", // Nicolo Rovella
      "Matteo Pessina", // Matteo Pessina
      "Samuele Birindelli", // Samuele Birindelli
      "Andrea Colpani", // Andrea Colpani
      "Gianluca Caprari", // Gianluca Caprari
      "Dany Mota", // Dany Mota
    ],["GK","CB","CB","CB","LB","DM","CM","RB","AM","FW","ST"]],
    4050: ["3-5-2", [
      "M. Carnesecchi", // M. Carnesecchi
      "Claiton", // Claiton
      "Pol Garcia", // Pol Garcia
      "J. Hendry", // J. Hendry
      "E. Valeri", // E. Valeri
      "S. Meite", // S. Meite
      "G. Escalante", // G. Escalante
      "D. Croce", // D. Croce
      "L. Sernicola", // L. Sernicola
      "C. Dessers", // C. Dessers
      "D. Okereke", // D. Okereke
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    4057: ["3-5-2", [
      "Marco Sportiello", // Marco Sportiello
      "Caleb Okoli", // Caleb Okoli
      "Edoardo Goldaniga", // Edoardo Goldaniga
      "Simone Romagnoli", // Simone Romagnoli
      "Andrea Beghetto", // Andrea Beghetto
      "Marco Brescianini", // Marco Brescianini
      "Enzo Barrenechea", // Enzo Barrenechea
      "Paolo Sammarco", // Paolo Sammarco
      "Pol Lirola", // Pol Lirola
      "Andrea Pinamonti", // Andrea Pinamonti
      "Daniel Ciofani", // Daniel Ciofani
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    4059: ["4-3-3", [
      "Lorenzo Montipo", // Lorenzo Montipo
      "Daam Foulon", // Daam Foulon
      "Kamil Glik", // Kamil Glik
      "Berat Djimsiti", // Berat Djimsiti
      "Gaetano Letizia", // Gaetano Letizia
      "Artur Ionita", // Artur Ionita
      "Danilo Cataldi", // Danilo Cataldi
      "Perparim Hetemaj", // Perparim Hetemaj
      "Riccardo Improta", // Riccardo Improta
      "Gianluca Lapadula", // Gianluca Lapadula
      "Roberto Insigne", // Roberto Insigne
    ],null],
    4133: ["3-4-3", [
      "L. Requena", // L. Requena
      "F. Alarcon", // F. Alarcon
      "M. Escalona", // M. Escalona
      "D. Silva", // D. Silva
      "A. Lopez", // A. Lopez
      "A. Camargo", // A. Camargo
      "J. Fuentes", // J. Fuentes
      "P. Jerez", // P. Jerez
      "C. Munder", // C. Munder
      "C. Waterman", // C. Waterman
      "G. Lezcano", // G. Lezcano
    ],null],
    4134: ["4-4-1-1", [
      "Felipe Nunez", // Felipe Nunez
      "Cristian Cuevas", // Cristian Cuevas
      "Omar Merlo", // Omar Merlo
      "Valber Huerta", // Valber Huerta
      "Yerson Opazo", // Yerson Opazo
      "Angelo Sagal", // Angelo Sagal
      "Claudio Sepulveda", // Claudio Sepulveda
      "Sebastian Martinez", // Sebastian Martinez
      "Juan Ignacio Duma", // Juan Ignacio Duma
      "Cesar Valenzuela", // Cesar Valenzuela
      "Gabriel Torres", // Gabriel Torres
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","AM","ST"]],
    4138: ["4-4-2", [
      "Nicolas Peric", // Nicolas Peric
      "Juan Cornejo", // Juan Cornejo
      "Hans Martinez", // Hans Martinez
      "Carlos Labrin", // Carlos Labrin
      "Osvaldo Bosso", // Osvaldo Bosso
      "Rodrigo Tello", // Rodrigo Tello
      "Marcelo Diaz", // Marcelo Diaz
      "Marco Collao", // Marco Collao
      "Bryan Carrasco", // Bryan Carrasco
      "Gonzalo Ariel Sosa", // Gonzalo Ariel Sosa
      "Ignacio Jeraldino", // Ignacio Jeraldino
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    4139: ["4-3-3", [
      "Johnny Herrera", // Johnny Herrera
      "Jean Beausejour", // Jean Beausejour
      "Rafael Vaz", // Rafael Vaz
      "Gonzalo Jara", // Gonzalo Jara
      "Mathias Corujo", // Mathias Corujo
      "S. Rodriguez", // S. Rodriguez
      "Leandro Miguel Fernandez", // Leandro Miguel Fernandez
      "Charles Aranguiz", // Charles Aranguiz
      "Jonathan Zacaria", // Jonathan Zacaria
      "Gustavo Canales", // Gustavo Canales
      "Nicolas Maturana", // Nicolas Maturana
    ],["GK","LB","CB","CB","RB","CM","DM","CM","LW","ST","RW"]],
    4205: ["5-3-2", [
      "Ashley Williams", // Ashley Williams
      "Arago Jamal", // Arago Jamal
      "Sampson Dweh", // Sampson Dweh
      "Philip Tarnue", // Philip Tarnue
      "Sabastien Teclar", // Sabastien Teclar
      "Mark Pabai", // Mark Pabai
      "Divine Teah", // Divine Teah
      "Nohan Kenneh", // Nohan Kenneh
      "Mo Sangare", // Mo Sangare
      "William Gibson", // William Gibson
      "Kpah Sherman", // Kpah Sherman
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    4211: ["3-4-2-1", [
      "Denis Onyango", // Denis Onyango
      "Timothy Awany", // Timothy Awany
      "Gavin Kizito", // Gavin Kizito
      "Toby Sibbick", // Toby Sibbick
      "Isaac Muleme", // Isaac Muleme
      "Khalid Aucho", // Khalid Aucho
      "Bobosi Byaruhanga", // Bobosi Byaruhanga
      "Nicholas Wadada", // Nicholas Wadada
      "Travis Mutyaba", // Travis Mutyaba
      "Allan Okello", // Allan Okello
      "Yunus Sentamu", // Yunus Sentamu
    ],null],
    4214: ["4-4-2", [
      "Nelson Chadya", // Nelson Chadya
      "Jordan Zemura", // Jordan Zemura
      "Teenage Hadebe", // Teenage Hadebe
      "Shane Maroodza", // Shane Maroodza
      "Tendayi Darikwa", // Tendayi Darikwa
      "Marvelous Nakamba", // Marvelous Nakamba
      "Marshall Munetsi", // Marshall Munetsi
      "Knowledge Musona", // Knowledge Musona
      "Tawanda Chirewa", // Tawanda Chirewa
      "Tino Kadewere", // Tino Kadewere
      "Nyasha Mushekwi", // Nyasha Mushekwi
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    4231: ["4-3-3", [
      "Jean-Noel Amonome", // Jean-Noel Amonome
      "Johann Obiang", // Johann Obiang
      "Bruno Ecuele Manga", // Bruno Ecuele Manga
      "Urie-Michel Mboula", // Urie-Michel Mboula
      "Anthony Oyono", // Anthony Oyono
      "Didier N'Dong", // Didier N'Dong
      "Mario Lemina", // Mario Lemina
      "Guelor Kanga", // Guelor Kanga
      "Denis Bouanga", // Denis Bouanga
      "Pierre-Emerick Aubameyang", // Pierre-Emerick Aubameyang
      "Shavy Babicka", // Shavy Babicka
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    4245: ["5-3-2", [
      "Goitseone Phoko", // Goitseone Phoko
      "Mosha Gaolaolwe", // Mosha Gaolaolwe
      "Kitso Mangolo", // Kitso Mangolo
      "Alford Velaphi", // Alford Velaphi
      "Lebogang Ditsele", // Lebogang Ditsele
      "Tebogo Kopelang", // Tebogo Kopelang
      "Gape Mohutsiwa", // Gape Mohutsiwa
      "Gilbert Baruti", // Gilbert Baruti
      "Thatayaone Kgamanyane", // Thatayaone Kgamanyane
      "Thero Setsile", // Thero Setsile
      "Tumisang Orebonye", // Tumisang Orebonye
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    4277: ["5-3-2", [
      "Willard Mwanza", // Willard Mwanza
      "Lubambo Musonda", // Lubambo Musonda
      "Stoppila Sunzu", // Stoppila Sunzu
      "Dominic Chanda", // Dominic Chanda
      "Kabaso Chongo", // Kabaso Chongo
      "Adrian Chama", // Adrian Chama
      "Enock Mwepu", // Enock Mwepu
      "Nathan Sinkala", // Nathan Sinkala
      "Kings Kangwa", // Kings Kangwa
      "Patson Daka", // Patson Daka
      "Emmanuel Mayuka", // Emmanuel Mayuka
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    4319: ["5-3-2", [
      "Mohamed Mustafa", // Mohamed Mustafa
      "Mustafa Karshoum", // Mustafa Karshoum
      "Ahmed Yousif", // Ahmed Yousif
      "Mazin Mohamedein", // Mazin Mohamedein
      "Mohamed Hakeem", // Mohamed Hakeem
      "Sheddy Barglan", // Sheddy Barglan
      "Abu Aagla", // Abu Aagla
      "Yasir Mozamil", // Yasir Mozamil
      "Ahmed Al Tash", // Ahmed Al Tash
      "Mohamed Eisa", // Mohamed Eisa
      "Abobaker Eisa", // Abobaker Eisa
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    4325: ["5-3-2", [
      "Innocent Nyasulu", // Innocent Nyasulu
      "Gomezgani Chirwa", // Gomezgani Chirwa
      "Nickson Nyasulu", // Nickson Nyasulu
      "John Charles Petro", // John Charles Petro
      "Mcdonald Lameck", // Mcdonald Lameck
      "Emmanuel Nyirenda", // Emmanuel Nyirenda
      "Mwisho Mhango", // Mwisho Mhango
      "John Banda", // John Banda
      "Chikumbutso Salima", // Chikumbutso Salima
      "Richard Mbulu", // Richard Mbulu
      "Khuda Muyaba", // Khuda Muyaba
    ],["GK","DEF","DEF","DEF","DEF","DEF","MID","MID","MID","FWD","FWD"]],
    4356: ["3-4-3", [
      "Kossi Agassa", // Kossi Agassa
      "Kennedy Boateng", // Kennedy Boateng
      "Loic Bessile", // Loic Bessile
      "Hakim Ouro-Sama", // Hakim Ouro-Sama
      "Alaixys Romao", // Alaixys Romao
      "Cherif Toure Mamam", // Cherif Toure Mamam
      "Dermane Karim", // Dermane Karim
      "Gilles Sunu", // Gilles Sunu
      "Floyd Ayite", // Floyd Ayite
      "Emmanuel Adebayor", // Emmanuel Adebayor
      "Mathieu Dossevi", // Mathieu Dossevi
    ],["GK", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    4375: ["3-4-3", [
      "Jalal Hassan", // Jalal Hassan
      "Ali Faez", // Ali Faez
      "Rebin Sulaka", // Rebin Sulaka
      "Saad Natiq", // Saad Natiq
      "Ahmed Yahya", // Ahmed Yahya
      "Osama Rashid", // Osama Rashid
      "Amjad Attwan", // Amjad Attwan
      "Mustafa Saadoon", // Mustafa Saadoon
      "Hussein Ali", // Hussein Ali
      "Aymen Hussein", // Aymen Hussein
      "Hasan Abdulkareem", // Hasan Abdulkareem
    ],null],
    4380: ["4-4-2", [
      "Ibrahim Alma", // Ibrahim Alma
      "Khaled Kourdaghli", // Khaled Kourdaghli
      "Aiham Ousou", // Aiham Ousou
      "Ahmad Faqa", // Ahmad Faqa
      "Amro Jenyat", // Amro Jenyat
      "Mahmoud Dahoud", // Mahmoud Dahoud
      "Fahad Youssef", // Fahad Youssef
      "Ezequiel Ham", // Ezequiel Ham
      "Mohammed Osman", // Mohammed Osman
      "Omar Khribin", // Omar Khribin
      "Omar Al-Somah", // Omar Al-Somah
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    4381: ["5-3-2", [
      "Mohammad Al Gharably", // Mohammad Al Gharably
      "Waleed Al-Hayam", // Waleed Al-Hayam
      "Ahmed Bughammar", // Ahmed Bughammar
      "Mohammed Abdul Qayoom", // Mohammed Abdul Qayoom
      "Abdulla Al Khalasi", // Abdulla Al Khalasi
      "Hazaa Ali", // Hazaa Ali
      "Komail Al-Aswad", // Komail Al-Aswad
      "Mohamed Marhoon", // Mohamed Marhoon
      "Jasim Al-Salama", // Jasim Al-Salama
      "Ali Jaafar Madan", // Ali Jaafar Madan
      "Husain Abdulkarim", // Husain Abdulkarim
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    4384: ["4-1-4-1", [
      "Izwan Mahbud", // Izwan Mahbud
      "Christopher van Huizen", // Christopher van Huizen
      "Hariss Harun", // Hariss Harun
      "Safuwan Baharudin", // Safuwan Baharudin
      "Ryhan Stewart", // Ryhan Stewart
      "Jacob Mahler", // Jacob Mahler
      "Faris Ramli", // Faris Ramli
      "Shah Shahiran", // Shah Shahiran
      "Hami Syahin", // Hami Syahin
      "Glenn Kweh", // Glenn Kweh
      "Ikhsan Fandi", // Ikhsan Fandi
    ],null],
    4385: ["4-3-3", [
      "Gurpreet Singh Sandhu", // Gurpreet Singh Sandhu
      "Akash Mishra", // Akash Mishra
      "Sandesh Jhingan", // Sandesh Jhingan
      "Anwar Ali", // Anwar Ali
      "Rahul Bheke", // Rahul Bheke
      "Apuia", // Apuia
      "Suresh Singh", // Suresh Singh
      "Ryan Williams", // Ryan Williams
      "Ashique Kuruniyan", // Ashique Kuruniyan
      "Sunil Chhetri", // Sunil Chhetri
      "Manvir Singh", // Manvir Singh
    ],null],
    4388: ["4-2-3-1", [
      "Mehdi Khalil", // Mehdi Khalil
      "Mohammad Al-Hayek", // Mohammad Al-Hayek
      "Kassem El Zein", // Kassem El Zein
      "Khalil Khamis", // Khalil Khamis
      "Hussein Zein", // Hussein Zein
      "Walid Shour", // Walid Shour
      "Ali Tneich", // Ali Tneich
      "Majed Osman", // Majed Osman
      "Mohamad Haidar", // Mohamad Haidar
      "Daniel Lajud", // Daniel Lajud
      "Karim Darwiche", // Karim Darwiche
    ],null],
    4390: ["3-4-3", [
      "Hussain Shareef", // Hussain Shareef
      "Samooh Ali", // Samooh Ali
      "Ahmed Numaan", // Ahmed Numaan
      "Mohamed Irufaan", // Mohamed Irufaan
      "Haisham Hassan", // Haisham Hassan
      "Ibrahim Aisham", // Ibrahim Aisham
      "Ahmed Aiham", // Ahmed Aiham
      "Hussain Sifaau", // Hussain Sifaau
      "Ali Fasir", // Ali Fasir
      "Hamza Mohamed", // Hamza Mohamed
      "Hassan Raif", // Hassan Raif
    ],null],
    4396: ["4-3-3", [
      "Patiwat Khammai", // Patiwat Khammai
      "Nicholas Mickelson", // Nicholas Mickelson
      "Pansa Hemviboon", // Pansa Hemviboon
      "Elias Dolah", // Elias Dolah
      "Suphanan Bureerat", // Suphanan Bureerat
      "Thitiphan Puangchan", // Thitiphan Puangchan
      "Sarach Yooyen", // Sarach Yooyen
      "Peeradol Chamrasamee", // Peeradol Chamrasamee
      "Ekanit Panya", // Ekanit Panya
      "Supachai Chaided", // Supachai Chaided
      "Jaroensak Wonggorn", // Jaroensak Wonggorn
    ],null],
    4397: ["4-4-2", [
      "Khalid Eisa", // Khalid Eisa
      "Abdulla Idrees", // Abdulla Idrees
      "Khalifa Al-Hammadi", // Khalifa Al-Hammadi
      "Mohamed Omar Al-Attas", // Mohamed Omar Al-Attas
      "Marcus Meloni", // Marcus Meloni
      "Ali Saleh", // Ali Saleh
      "Majed Hassan", // Majed Hassan
      "Abdalla Ramadan", // Abdalla Ramadan
      "Harib Suhail", // Harib Suhail
      "Caio Canedo", // Caio Canedo
      "Bruno", // Bruno
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    4398: ["4-2-3-1", [
      "Meshaal Barsham", // Meshaal Barsham
      "Abdelkarim Hassan", // Abdelkarim Hassan
      "Boualem Khoukhi", // Boualem Khoukhi
      "Tarek Salman", // Tarek Salman
      "Bassam Al-Rawi", // Bassam Al-Rawi
      "Karim Boudiaf", // Karim Boudiaf
      "Abdulaziz Hatim", // Abdulaziz Hatim
      "Akram Afif", // Akram Afif
      "Hasan Al-Haydos", // Hasan Al-Haydos
      "Ismail Mohamad", // Ismail Mohamad
      "Almoez Ali", // Almoez Ali
    ],null],
    4405: ["4-3-3", [
      "A. Lukse", // A. Lukse
      "E. Karic", // E. Karic
      "P. Netzer", // P. Netzer
      "B. Zech", // B. Zech
      "A. Lienhart", // A. Lienhart
      "M. Bahre", // M. Bahre
      "S. Oum Gouet", // S. Oum Gouet
      "B. Prokopic", // B. Prokopic
      "Lucas Galvao", // Lucas Galvao
      "C. Obasi", // C. Obasi
      "C. Gebauer", // C. Gebauer
    ],null],
    4411: ["3-4-3", [
      "A. Schlager", // A. Schlager
      "G. Trauner", // G. Trauner
      "P. Wiesinger", // P. Wiesinger
      "P. Ziereis", // P. Ziereis
      "R. Renner", // R. Renner
      "E. Darboe", // E. Darboe
      "P. Michorl", // P. Michorl
      "F. Stojkovic", // F. Stojkovic
      "M. Potzmann", // M. Potzmann
      "M. Kone", // M. Kone
      "T. Goiginger", // T. Goiginger
    ],null],
    4422: ["3-4-3", [
      "Gaston Guruceaga", // Gaston Guruceaga
      "Ezequiel Luna", // Ezequiel Luna
      "Cristian Suarez", // Cristian Suarez
      "Fernando Meza", // Fernando Meza
      "Jason Leon", // Jason Leon
      "Agustin Farias", // Agustin Farias
      "Cristobal Jorquera", // Cristobal Jorquera
      "Dilan Zuniga", // Dilan Zuniga
      "Jonathan Benitez", // Jonathan Benitez
      "Roberto Gutierrez", // Roberto Gutierrez
      "Ruben Farfan", // Ruben Farfan
    ],["GK","CB","CB","CB","LB","DM","CM","RB","LW","ST","RW"]],
    4426: ["4-3-3", [
      "Filip Kurto", // Filip Kurto
      "Robin Gosens", // Robin Gosens
      "William Troost-Ekong", // William Troost-Ekong
      "Ilias Haddad", // Ilias Haddad
      "Jeffry Fortes", // Jeffry Fortes
      "Funso Ojo", // Funso Ojo
      "Joris van Overeem", // Joris van Overeem
      "Ricky van Haaren", // Ricky van Haaren
      "Everon Pisas", // Everon Pisas
      "Mart Lieder", // Mart Lieder
      "Giovanni Korte", // Giovanni Korte
    ],null],
    4438: ["4-2-3-1", [
      "Oscar Whalley", // Oscar Whalley
      "Victor Garcia", // Victor Garcia
      "Satrustegui", // Satrustegui
      "Delgado", // Delgado
      "Guillem Jaime", // Guillem Jaime
      "Gus Ledes", // Gus Ledes
      "Carles Salvador", // Carles Salvador
      "Jorge Fernandez", // Jorge Fernandez
      "Josep Sene", // Josep Sene
      "Paolo Fernandes", // Paolo Fernandes
      "Juanto Ortuno", // Juanto Ortuno
    ],null],
    4469: ["4-4-2", [
      "Lawrence Ati-Zigi", // Lawrence Ati-Zigi
      "Gideon Mensah", // Gideon Mensah
      "Mohammed Salisu", // Mohammed Salisu
      "John Mensah", // John Mensah
      "Tariq Lamptey", // Tariq Lamptey
      "Kwadwo Asamoah", // Kwadwo Asamoah
      "Thomas Partey", // Thomas Partey
      "Sulley Muntari", // Sulley Muntari
      "Mohammed Kudus", // Mohammed Kudus
      "Jordan Ayew", // Jordan Ayew
      "Andre Ayew", // Andre Ayew
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    4471: ["4-4-2", [
      "P. Drewes", // P. Drewes
      "P. Heise", // P. Heise
      "Jordi Figueras", // Jordi Figueras
      "D. Gordon", // D. Gordon
      "S. Jung", // S. Jung
      "M. Stoppelkamp", // M. Stoppelkamp
      "M. Mehlem", // M. Mehlem
      "M. Wanitzek", // M. Wanitzek
      "Manuel Torres", // Manuel Torres
      "D. Diamantakos", // D. Diamantakos
      "P. Hofmann", // P. Hofmann
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    4515: ["4-2-3-1", [
      "Raul Lizoain", // Raul Lizoain
      "Aurtenetxe", // Aurtenetxe
      "Raul Navas", // Raul Navas
      "Tachi", // Tachi
      "Carlos", // Carlos
      "Ruper", // Ruper
      "Benat Prados", // Benat Prados
      "Nico Serrano", // Nico Serrano
      "Cesar Gelabert", // Cesar Gelabert
      "Juanlu Sanchez", // Juanlu Sanchez
      "Sergio Camello", // Sergio Camello
    ],null],
    4691: ["4-3-3", [
      "Sammy Bossut", // Sammy Bossut
      "Bryan Verboom", // Bryan Verboom
      "Karel D'Haene", // Karel D'Haene
      "Abdou Diallo", // Abdou Diallo
      "Davy De fauw", // Davy De fauw
      "Christophe Lepoint", // Christophe Lepoint
      "Junior Malanda", // Junior Malanda
      "Sven Kums", // Sven Kums
      "Jean-Luc Dompe", // Jean-Luc Dompe
      "Jelle Vossen", // Jelle Vossen
      "Theo Bongonda", // Theo Bongonda
    ],null],
    4703: ["4-2-3-1", [
      "V. Hladky", // V. Hladky
      "L. Garbutt", // L. Garbutt
      "C. Tilt", // C. Tilt
      "T. Clarke", // T. Clarke
      "L. Shephard", // L. Shephard
      "E. Watt", // E. Watt
      "R. Towell", // R. Towell
      "C. McAleny", // C. McAleny
      "D. Hawkins", // D. Hawkins
      "O. Bailey", // O. Bailey
      "M. Smith", // M. Smith
    ],null],
    4771: ["4-3-3", [
      "N. Rimando", // N. Rimando
      "D. Phillips", // D. Phillips
      "M. Silva", // M. Silva
      "C. Schuler", // C. Schuler
      "A. Herrera", // A. Herrera
      "N. Palacio", // N. Palacio
      "Everton Luiz", // Everton Luiz
      "K. Rowe", // K. Rowe
      "J. Savarino", // J. Savarino
      "C. Arango", // C. Arango
      "J. Martinez", // J. Martinez
    ],null],
    4789: ["3-4-3", [
      "Boubacar Barry", // Boubacar Barry
      "Kolo Toure", // Kolo Toure
      "Ousmane Diomande", // Ousmane Diomande
      "Eric Bailly", // Eric Bailly
      "Arthur Boka", // Arthur Boka
      "Didier Zokora", // Didier Zokora
      "Yaya Toure", // Yaya Toure
      "Serge Aurier", // Serge Aurier
      "Gervinho", // Gervinho
      "Didier Drogba", // Didier Drogba
      "Nicolas Pepe", // Nicolas Pepe
    ],null],
    4811: ["4-3-3", [
      "A. Baroja", // A. Baroja
      "R. Manrique", // R. Manrique
      "R. Quijada", // R. Quijada
      "C. Rivero", // C. Rivero
      "A. Gonzalez", // A. Gonzalez
      "V. Rodriguez", // V. Rodriguez
      "L. Flores", // L. Flores
      "L. Ramirez", // L. Ramirez
      "R. Celis", // R. Celis
      "S. Guarirapa", // S. Guarirapa
      "O. Bonsu", // O. Bonsu
    ],null],
    4812: ["5-3-2", [
      "H. Piedra", // H. Piedra
      "B. Rivera", // B. Rivera
      "R. Biojo", // R. Biojo
      "L. Recalde", // L. Recalde
      "S. Mina", // S. Mina
      "A. Lopez", // A. Lopez
      "N. Rinaldi", // N. Rinaldi
      "R. Melo", // R. Melo
      "F. Mera", // F. Mera
      "E. Lopez", // E. Lopez
      "R. Becerra", // R. Becerra
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    4817: ["3-5-2", [
      "M. Goicoechea", // M. Goicoechea
      "Lucas Monzon", // Lucas Monzon
      "M. Rea", // M. Rea
      "L. Ferreira", // L. Ferreira
      "K. Lewis", // K. Lewis
      "S. Romero", // S. Romero
      "J. Millan", // J. Millan
      "L. Sosa", // L. Sosa
      "R. Haller", // R. Haller
      "S. Fernandez", // S. Fernandez
      "D. Vera", // D. Vera
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    4818: ["4-3-3", [
      "A. Araque", // A. Araque
      "G. Benitez", // G. Benitez
      "C. Vivas", // C. Vivas
      "J. Marrufo", // J. Marrufo
      "N. Hernandez", // N. Hernandez
      "M. Cova", // M. Cova
      "J. Figueroa", // J. Figueroa
      "R. Garces", // R. Garces
      "E. Garcia", // E. Garcia
      "A. Uribe", // A. Uribe
      "Y. Chacon", // Y. Chacon
    ],null],
    4861: ["5-3-2", [
      "Phillip Mango", // Phillip Mango
      "Junior David", // Junior David
      "Javin Wae", // Javin Wae
      "David Supa", // David Supa
      "William Komasi", // William Komasi
      "Gordon Iro", // Gordon Iro
      "Atkin Kaua", // Atkin Kaua
      "Rovu Boyers", // Rovu Boyers
      "Ben Fox", // Ben Fox
      "Raphael Le'ai", // Raphael Le'ai
      "Don Keana", // Don Keana
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    4862: ["3-4-2-1", [
      "Isikeli Sevanaia", // Isikeli Sevanaia
      "Sterling Vasconcellos", // Sterling Vasconcellos
      "Scott Wara", // Scott Wara
      "Gabriele Matanisiga", // Gabriele Matanisiga
      "Samuel Navoce", // Samuel Navoce
      "Patrick Joseph", // Patrick Joseph
      "Ivan Kumar", // Ivan Kumar
      "Filipe Baravilala", // Filipe Baravilala
      "Setareki Hughes", // Setareki Hughes
      "Ratu Waranaivalu", // Ratu Waranaivalu
      "Christopher Wasasala", // Christopher Wasasala
    ],null],
    4863: ["4-4-2", [
      "Teave Teamotuaitau", // Teave Teamotuaitau
      "Taumihau Tiatia", // Taumihau Tiatia
      "Matatia Paama", // Matatia Paama
      "Viritua Tiaiho", // Viritua Tiaiho
      "Mauri Heitaa", // Mauri Heitaa
      "Heimano Bourebare", // Heimano Bourebare
      "Alvin Tehau", // Alvin Tehau
      "Yann Pennequin-Le Bras", // Yann Pennequin-Le Bras
      "Jonathan Toro", // Jonathan Toro
      "Marama Vahirua", // Marama Vahirua
      "Teaonui Tehau", // Teaonui Tehau
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    4864: ["5-3-2", [
      "James Iamar", // James Iamar
      "Selwyn Vatu", // Selwyn Vatu
      "Tom Saksak", // Tom Saksak
      "Alphonse Lency", // Alphonse Lency
      "Jacques Wanemut", // Jacques Wanemut
      "Brian Kaltack", // Brian Kaltack
      "Jayson Bule", // Jayson Bule
      "Bill Kaltfer Kaltack", // Bill Kaltfer Kaltack
      "Mitch Cooper", // Mitch Cooper
      "Kensi Tangis", // Kensi Tangis
      "Jean Kaltack", // Jean Kaltack
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    4884: ["5-3-2", [
      "Tahiri Elikana", // Tahiri Elikana
      "Ishaq Nazeem", // Ishaq Nazeem
      "Tyrell Barringer-Tahiri", // Tyrell Barringer-Tahiri
      "Sunai Joseph", // Sunai Joseph
      "Benjamin Mata", // Benjamin Mata
      "Orin Ruaine-Prattley", // Orin Ruaine-Prattley
      "Grover Harmon", // Grover Harmon
      "Paavo Tariu Mustonen", // Paavo Tariu Mustonen
      "Kunda Tom", // Kunda Tom
      "Taylor Saghabi", // Taylor Saghabi
      "Emiel Marama-Burrow", // Emiel Marama-Burrow
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    4885: ["4-3-3", [
      "Russel Chris", // Russel Chris
      "Brad McDonald", // Brad McDonald
      "Joshua Talau", // Joshua Talau
      "Philip Steven", // Philip Steven
      "Daniel Joe", // Daniel Joe
      "David Muta", // David Muta
      "Michael Foster", // Michael Foster
      "Jacob Sabua", // Jacob Sabua
      "David Browne", // David Browne
      "Raymond Gunemba", // Raymond Gunemba
      "Matthew David", // Matthew David
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    4886: ["5-3-2", [
      "Nicky Salapu", // Nicky Salapu
      "Daru Taumua", // Daru Taumua
      "Rawlston Masaniai", // Rawlston Masaniai
      "Jaiyah Saelua", // Jaiyah Saelua
      "Tala Luvu", // Tala Luvu
      "Uasilaa Heleta", // Uasilaa Heleta
      "Justin Mana'o", // Justin Mana'o
      "Dylan Hardie-Jordan", // Dylan Hardie-Jordan
      "Liatama Jr. Amisone", // Liatama Jr. Amisone
      "Ramin Ott", // Ramin Ott
      "Shalom Luani", // Shalom Luani
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    4888: ["4-4-2", [
      "Rocky Nyikeine", // Rocky Nyikeine
      "Tuomotr Fonzy Ranchain", // Tuomotr Fonzy Ranchain
      "Bernard Iwa", // Bernard Iwa
      "William Rokuad", // William Rokuad
      "Henry Welepane", // Henry Welepane
      "Georges Gope-Fenepej", // Georges Gope-Fenepej
      "Joseph Athale", // Joseph Athale
      "Cesar Lolohea", // Cesar Lolohea
      "Angelo Fulgini", // Angelo Fulgini
      "Titouan Richard", // Titouan Richard
      "Pierre Wajoka", // Pierre Wajoka
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    4895: ["4-2-3-1", [
      "Nadeo Argawinata", // Nadeo Argawinata
      "Nathan Tjoe-A-On", // Nathan Tjoe-A-On
      "Rizky Ridho", // Rizky Ridho
      "Jordi Amat", // Jordi Amat
      "Sandy Walsh", // Sandy Walsh
      "Thom Haye", // Thom Haye
      "Ivar Jenner", // Ivar Jenner
      "Stefano Lilipaly", // Stefano Lilipaly
      "Ricky Kambuaya", // Ricky Kambuaya
      "Egy Maulana Vikri", // Egy Maulana Vikri
      "Ole Romeny", // Ole Romeny
    ],null],
    4928: ["3-4-2-1", [
      "N. Ramos", // N. Ramos
      "M. Canchila", // M. Canchila
      "M. Galain", // M. Galain
      "B. Bonilla", // B. Bonilla
      "A. Vacca", // A. Vacca
      "M. Gonzalez", // M. Gonzalez
      "G. Bedoya", // G. Bedoya
      "J. Palacios", // J. Palacios
      "C. Rodriguez", // C. Rodriguez
      "T. Moreno", // T. Moreno
      "J. Ramos", // J. Ramos
    ],null],
    5264: ["4-2-3-1", [
      "C. Vargas", // C. Vargas
      "D. Banguero", // D. Banguero
      "Elustondo", // Elustondo
      "D. Braghieri", // D. Braghieri
      "D. Bocanegra", // D. Bocanegra
      "A. Mejia", // A. Mejia
      "M. Torres", // M. Torres
      "A. Andrade", // A. Andrade
      "J. Barrera", // J. Barrera
      "D. Pabon", // D. Pabon
      "J. Duque", // J. Duque
    ],null],
    5270: ["3-5-2", [
      "J. Haugaard", // J. Haugaard
      "S. Wangberg", // S. Wangberg
      "J. Gundersen", // J. Gundersen
      "C. Psyche", // C. Psyche
      "L. Nilsen", // L. Nilsen
      "M. Pedersen", // M. Pedersen
      "C. Landu Landu", // C. Landu Landu
      "R. Johansen", // R. Johansen
      "N. Vesterlund", // N. Vesterlund
      "Z. Ondrasek", // Z. Ondrasek
      "M. Bakenga", // M. Bakenga
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    5291: ["4-3-3", [
      "Nordin Bakker", // Nordin Bakker
      "Vasilios Zagaritis", // Vasilios Zagaritis
      "Joey Jacobs", // Joey Jacobs
      "Theo Barbet", // Theo Barbet
      "Hamdi Akujobi", // Hamdi Akujobi
      "Anas Tahiri", // Anas Tahiri
      "Peer Koopmeiners", // Peer Koopmeiners
      "Alvaro Pena", // Alvaro Pena
      "Yoann Cathline", // Yoann Cathline
      "Thomas Robinet", // Thomas Robinet
      "Logan Delaurier-Chaubet", // Logan Delaurier-Chaubet
    ],null],
    5308: ["4-3-3", [
      "Pawel Kieszek", // Pawel Kieszek
      "Nuno Pinto", // Nuno Pinto
      "Frederico Venancio", // Frederico Venancio
      "Vasco Fernandes", // Vasco Fernandes
      "Pedro Queiros", // Pedro Queiros
      "Andre Horta", // Andre Horta
      "Dani", // Dani
      "Nuno Valente", // Nuno Valente
      "Ricardo Horta", // Ricardo Horta
      "Goncalo Paciencia", // Goncalo Paciencia
      "Arnold", // Arnold
    ],null],
    5321: ["4-2-3-1", [
      "E. Galekovic", // E. Galekovic
      "T. Elrich", // T. Elrich
      "E. Gulum", // E. Gulum
      "M. Jakobsen", // M. Jakobsen
      "Javi Lopez", // Javi Lopez
      "Isaias", // Isaias
      "M. Boland", // M. Boland
      "C. Goodwin", // C. Goodwin
      "Z. Clough", // Z. Clough
      "Pablo Sanchez", // Pablo Sanchez
      "Sergi Guardiola", // Sergi Guardiola
    ],null],
    5322: ["4-4-2", [
      "B. Jones", // B. Jones
      "J. Meredith", // J. Meredith
      "R. Williams", // R. Williams
      "M. Spiranovic", // M. Spiranovic
      "J. Risdon", // J. Risdon
      "Diego Castro", // Diego Castro
      "Xavi Torres", // Xavi Torres
      "N. Kilkenny", // N. Kilkenny
      "C. Ikonomidis", // C. Ikonomidis
      "B. Fornaroli", // B. Fornaroli
      "A. Keogh", // A. Keogh
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    5323: ["4-2-3-1", [
      "G. Moss", // G. Moss
      "D. Carney", // D. Carney
      "N. Boogaard", // N. Boogaard
      "M. Jurman", // M. Jurman
      "M. Millar", // M. Millar
      "S. Ugarkovic", // S. Ugarkovic
      "B. Dartsmelia", // B. Dartsmelia
      "R. Piscopo", // R. Piscopo
      "D. Petratos", // D. Petratos
      "O. Boumal", // O. Boumal
      "B. Mikeltadze", // B. Mikeltadze
    ],null],
    5325: ["4-4-2", [
      "D. Vukovic", // D. Vukovic
      "J. Rose", // J. Rose
      "Alan Baro", // Alan Baro
      "B. Kaltak", // B. Kaltak
      "S. Roux", // S. Roux
      "T. Oar", // T. Oar
      "W. Brama", // W. Brama
      "J. Nisbet", // J. Nisbet
      "M. Mane", // M. Mane
      "Marco Tulio", // Marco Tulio
      "J. Cummings", // J. Cummings
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    5326: ["4-4-2", [
      "J. Young", // J. Young
      "C. Brown", // C. Brown
      "A. Papadopoulos", // A. Papadopoulos
      "L. DeVere", // L. DeVere
      "J. Hingert", // J. Hingert
      "E. Bautheac", // E. Bautheac
      "T. Kristensen", // T. Kristensen
      "J. O'Shea", // J. O'Shea
      "R. Danzaki", // R. Danzaki
      "M. Maccarone", // M. Maccarone
      "C. Austin", // C. Austin
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    5327: ["4-2-3-1", [
      "A. Redmayne", // A. Redmayne
      "Diego Caballo", // Diego Caballo
      "A. Wilkinson", // A. Wilkinson
      "J. Buijs", // J. Buijs
      "R. Grant", // R. Grant
      "L. Brattan", // L. Brattan
      "B. O'Neill", // B. O'Neill
      "R. Mak", // R. Mak
      "M. Ninkovic", // M. Ninkovic
      "J. Lolley", // J. Lolley
      "Bobo", // Bobo
    ],null],
    5328: ["4-2-3-1", [
      "L. Thomas", // L. Thomas
      "A. Traore", // A. Traore
      "Roderick Miranda", // Roderick Miranda
      "M. Delpierre", // M. Delpierre
      "J. Geria", // J. Geria
      "M. Milligan", // M. Milligan
      "T. Antonis", // T. Antonis
      "Nani", // Nani
      "J. Troisi", // J. Troisi
      "K. Honda", // K. Honda
      "O. Toivonen", // O. Toivonen
    ],null],
    5362: ["4-3-2-1", [
      "Cristian Munoz", // Cristian Munoz
      "Fernando Cordero", // Fernando Cordero
      "Sergio Vittor", // Sergio Vittor
      "Alexis Machuca", // Alexis Machuca
      "Luis Pedro Figueroa", // Luis Pedro Figueroa
      "Pedro Morales", // Pedro Morales
      "Alejandro Camargo", // Alejandro Camargo
      "Fernando Manriquez", // Fernando Manriquez
      "Hugo Droguett", // Hugo Droguett
      "Renato Gonzalez", // Renato Gonzalez
      "Gabriel Vargas", // Gabriel Vargas
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","AM","ST"]],
    5413: ["4-3-3", [
      "Alex Remiro", // Alex Remiro
      "Javi Galan", // Javi Galan
      "Ruben Semedo", // Ruben Semedo
      "Ignasi Miquel", // Ignasi Miquel
      "Pablo Maffeo", // Pablo Maffeo
      "Mikel Rico", // Mikel Rico
      "Luso", // Luso
      "Jaime Seoane", // Jaime Seoane
      "David Ferreiro", // David Ferreiro
      "Cucho Hernandez", // Cucho Hernandez
      "Joaquin", // Joaquin
    ],null],
    5419: ["4-2-3-1", [
      "Raul Lizoain", // Raul Lizoain
      "Jose Fontan", // Jose Fontan
      "Kiko Olivas", // Kiko Olivas
      "Gonzalo Verdu", // Gonzalo Verdu
      "David Simon", // David Simon
      "Sergio Tejera", // Sergio Tejera
      "Mikel Rico", // Mikel Rico
      "Jony", // Jony
      "P. De Blasis", // P. De Blasis
      "Alex Gallar", // Alex Gallar
      "Ruben Castro", // Ruben Castro
    ],null],
    5463: ["4-3-3", [
      "G. Makaridze", // G. Makaridze
      "Moi Delgado", // Moi Delgado
      "Ignasi Miquel", // Ignasi Miquel
      "A. Pascanu", // A. Pascanu
      "Ivan Rodriguez", // Ivan Rodriguez
      "Jonathan Ruiz", // Jonathan Ruiz
      "Erik Moran", // Erik Moran
      "Cristian", // Cristian
      "Nacho Gil", // Nacho Gil
      "Edu Espiau", // Edu Espiau
      "Isi Palazon", // Isi Palazon
    ],null],
    5480: ["4-2-3-1", [
      "S. Avellaneda", // S. Avellaneda
      "A. Correa", // A. Correa
      "E. Avila", // E. Avila
      "J. Mostasilla", // J. Mostasilla
      "J. Monroy", // J. Monroy
      "D. Palacios", // D. Palacios
      "D. Chica", // D. Chica
      "J. Diaz", // J. Diaz
      "M. Caneo", // M. Caneo
      "J. Mahecha", // J. Mahecha
      "D. Valdes", // D. Valdes
    ],null],
    5484: ["4-2-3-1", [
      "A. Montero", // A. Montero
      "O. Bertel", // O. Bertel
      "J. Moreno", // J. Moreno
      "A. Llinas", // A. Llinas
      "E. Perlaza", // E. Perlaza
      "L. Vasquez", // L. Vasquez
      "R. Robayo", // R. Robayo
      "D. Godoy", // D. Godoy
      "D. Silva", // D. Silva
      "O. Barreto", // O. Barreto
      "J. Ortiz", // J. Ortiz
    ],null],
    5485: ["4-3-3", [
      "J. Escobar", // J. Escobar
      "M. Casierra", // M. Casierra
      "G. Perea", // G. Perea
      "D. Peralta", // D. Peralta
      "F. Cordoba", // F. Cordoba
      "C. Quintero", // C. Quintero
      "C. Ayala", // C. Ayala
      "H. Rojas", // H. Rojas
      "J. Arango", // J. Arango
      "J. Ramirez", // J. Ramirez
      "A. Estupinan", // A. Estupinan
    ],null],
    5486: ["4-2-3-1", [
      "A. Quintana", // A. Quintana
      "J. Fory", // J. Fory
      "C. Ramirez", // C. Ramirez
      "J. Quintero", // J. Quintero
      "J. Monroy", // J. Monroy
      "M. Medina", // M. Medina
      "J. Zuluaga", // J. Zuluaga
      "A. Piedrahita", // A. Piedrahita
      "D. Santacruz", // D. Santacruz
      "E. Moreno", // E. Moreno
      "A. Rodriguez", // A. Rodriguez
    ],null],
    5489: ["4-2-3-1", [
      "A. Montero", // A. Montero
      "J. Hernandez", // J. Hernandez
      "J. Quinones", // J. Quinones
      "F. Torijano", // F. Torijano
      "J. Angulo", // J. Angulo
      "Y. Gordillo", // Y. Gordillo
      "J. Nieto", // J. Nieto
      "A. Ibarguen", // A. Ibarguen
      "S. Montoya", // S. Montoya
      "A. Plata", // A. Plata
      "A. Rodriguez", // A. Rodriguez
    ],null],
    5518: ["4-4-2", [
      "Soksela Keo", // Soksela Keo
      "Nick Taylor", // Nick Taylor
      "Visal Soeuy", // Visal Soeuy
      "Takaki Ose", // Takaki Ose
      "Sovann Ouk", // Sovann Ouk
      "Chanthea Sieng", // Chanthea Sieng
      "Suhana Sos", // Suhana Sos
      "Yudai Ogawa", // Yudai Ogawa
      "Pisoth Lim", // Pisoth Lim
      "Ty Sa", // Ty Sa
      "Rotana Sor", // Rotana Sor
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    5533: ["5-4-1", [
      "Geordan Dupire", // Geordan Dupire
      "Hajatiana Ratsimbazafy", // Hajatiana Ratsimbazafy
      "Thomas Fontaine", // Thomas Fontaine
      "Jeremy Morel", // Jeremy Morel
      "Sandro Tremoulet", // Sandro Tremoulet
      "Mathieu Acapandie", // Mathieu Acapandie
      "Loic Lapoussin", // Loic Lapoussin
      "Rayan Raveloson", // Rayan Raveloson
      "Mamisoa Rakotoson", // Mamisoa Rakotoson
      "Lalaina Nomenjanahary", // Lalaina Nomenjanahary
      "Hakim Abdallah", // Hakim Abdallah
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD"]],
    5534: ["5-3-2", [
      "Kevin Jean-Louis", // Kevin Jean-Louis
      "Jordan Francois", // Jordan Francois
      "Lindsay Rose", // Lindsay Rose
      "Dylan Collard", // Dylan Collard
      "Rosario Latouchent", // Rosario Latouchent
      "Emmanuel Vincent", // Emmanuel Vincent
      "Adel Langue", // Adel Langue
      "Kevin Bru", // Kevin Bru
      "Adrien Botlar", // Adrien Botlar
      "Ashley Nazira", // Ashley Nazira
      "Jason Ferre", // Jason Ferre
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    5570: ["4-4-2", [
      "P. Alvarez", // P. Alvarez
      "J. Bolivar", // J. Bolivar
      "C. Florez", // C. Florez
      "R. Cuba", // R. Cuba
      "L. Garro", // L. Garro
      "L. Ramirez", // L. Ramirez
      "L. Nieto", // L. Nieto
      "T. Carranza", // T. Carranza
      "C. Torrejon", // C. Torrejon
      "D. Saffadi", // D. Saffadi
      "A. Blanco", // A. Blanco
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    5579: ["3-5-2", [
      "R. Riou", // R. Riou
      "S. Dewaest", // S. Dewaest
      "E. Pletinckx", // E. Pletinckx
      "S. Chakla", // S. Chakla
      "F. Ricca", // F. Ricca
      "S. Schrijvers", // S. Schrijvers
      "Joao Gamboa", // Joao Gamboa
      "A. De Sart", // A. De Sart
      "J. Dom", // J. Dom
      "Mario Gonzalez", // Mario Gonzalez
      "K. Rezaei", // K. Rezaei
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    5583: ["4-3-3", [
      "N. Campisi", // N. Campisi
      "W. Alonso", // W. Alonso
      "R. Cabrera", // R. Cabrera
      "P. Lima", // P. Lima
      "O. Noguera", // O. Noguera
      "M. Riveros", // M. Riveros
      "A. Schuarztman", // A. Schuarztman
      "W. Ortiz", // W. Ortiz
      "F. Benitez", // F. Benitez
      "L. Caballero", // L. Caballero
      "O. Gaona Lugo", // O. Gaona Lugo
    ],["GK","LB","CB","CB","RB","CM","CM","CM","LW","ST","RW"]],
    5584: ["4-3-3", [
      "S. Rojas", // S. Rojas
      "F. Diaz", // F. Diaz
      "R. Garcia Guerreno", // R. Garcia Guerreno
      "C. Nunez", // C. Nunez
      "C. Espinola", // C. Espinola
      "C. Riveros", // C. Riveros
      "R. Rios", // R. Rios
      "E. Zaracho", // E. Zaracho
      "J. Gonzalez", // J. Gonzalez
      "J. Benitez", // J. Benitez
      "O. Gaona Lugo", // O. Gaona Lugo
    ],["GK","LB","CB","CB","RB","CM","CM","CM","LW","ST","RW"]],
    5775: ["5-3-2", [
      "Mouktar Youssouf Said", // Mouktar Youssouf Said
      "Fahmi Moussa Mahamoud", // Fahmi Moussa Mahamoud
      "Ali Youssouf Farada", // Ali Youssouf Farada
      "Youssouf Batio Mohamed", // Youssouf Batio Mohamed
      "Warsama Ibrahim Aden", // Warsama Ibrahim Aden
      "Yabe Siad", // Yabe Siad
      "Ibrahim Mohamed", // Ibrahim Mohamed
      "Ahmed Omar", // Ahmed Omar
      "Warsama Hassan", // Warsama Hassan
      "Mouad Hassan", // Mouad Hassan
      "Mahdi Houssein Mahabeh", // Mahdi Houssein Mahabeh
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    5777: ["4-2-3-1", [
      "Seid Habtamu", // Seid Habtamu
      "Ramadan Yesuf", // Ramadan Yesuf
      "Aschalew Tamene", // Aschalew Tamene
      "Yared Baye", // Yared Baye
      "Suleiman Hamid", // Suleiman Hamid
      "Gathouch Panom", // Gathouch Panom
      "Amanuel Yohannis", // Amanuel Yohannis
      "Abubeker Nasir", // Abubeker Nasir
      "Kenean Markneh", // Kenean Markneh
      "Birhanu Bekele", // Birhanu Bekele
      "Abel Yalew", // Abel Yalew
    ],null],
    5778: ["5-3-2", [
      "Aishi Manula", // Aishi Manula
      "Nathaniel Chilambo", // Nathaniel Chilambo
      "Bakari Mwamnyeto", // Bakari Mwamnyeto
      "Haji Mnoga", // Haji Mnoga
      "Iddi Selemani", // Iddi Selemani
      "Nickson Kibabage", // Nickson Kibabage
      "Charles M'Mombwa", // Charles M'Mombwa
      "Novatus Miroshi", // Novatus Miroshi
      "Feisal Salum", // Feisal Salum
      "Selemani Mwalimu", // Selemani Mwalimu
      "Simon Msuva", // Simon Msuva
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    5779: ["4-4-2", [
      "Jonathan Nahimana", // Jonathan Nahimana
      "Marco Weymans", // Marco Weymans
      "Youssouf Ndayishimiye", // Youssouf Ndayishimiye
      "Frederic Nsabiyumva", // Frederic Nsabiyumva
      "Claus Niyukuri", // Claus Niyukuri
      "Pierre Kwizera", // Pierre Kwizera
      "Gael Bigirimana", // Gael Bigirimana
      "Cedric Amissi", // Cedric Amissi
      "Jordi Liongola", // Jordi Liongola
      "Mohamed Amissi", // Mohamed Amissi
      "Saido Berahino", // Saido Berahino
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    5780: ["4-4-2", [
      "Mohammad Jan Mohammadi", // Mohammad Jan Mohammadi
      "Mahboob Hanifi", // Mahboob Hanifi
      "Sharif Mukhammad", // Sharif Mukhammad
      "Ali Baset Nazari", // Ali Baset Nazari
      "Reza Gholami", // Reza Gholami
      "Farshad Noor", // Farshad Noor
      "Omid Popalzay", // Omid Popalzay
      "Noor Husin", // Noor Husin
      "Matias Rojas", // Matias Rojas
      "Omid Musawi", // Omid Musawi
      "Mosawer Ahadi", // Mosawer Ahadi
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    5781: ["4-4-2", [
      "Saqib Hanif", // Saqib Hanif
      "Mamoon Moosa Khan", // Mamoon Moosa Khan
      "Abdullah Iqbal", // Abdullah Iqbal
      "Easah Suliman", // Easah Suliman
      "Ali Khan Niazi", // Ali Khan Niazi
      "Umair Ali", // Umair Ali
      "Alamgir Ghazi", // Alamgir Ghazi
      "Ali Uzair Mahmood", // Ali Uzair Mahmood
      "Adil Nabi", // Adil Nabi
      "Zainul Abideen", // Zainul Abideen
      "Hassan Bashir", // Hassan Bashir
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    5782: ["4-2-3-1", [
      "Sujan Perera", // Sujan Perera
      "Nicholus Harsha Fernando", // Nicholus Harsha Fernando
      "Jason Thayaparan", // Jason Thayaparan
      "Chalana Chameera", // Chalana Chameera
      "William Thomason", // William Thomason
      "Steven Sacayaradjy", // Steven Sacayaradjy
      "Leon Perera", // Leon Perera
      "Mohamed Hasmeer", // Mohamed Hasmeer
      "Adhavan Rajamohan", // Adhavan Rajamohan
      "Ahmed Waseem Razeek", // Ahmed Waseem Razeek
      "Remiyan Muthuccumaru", // Remiyan Muthuccumaru
    ],null],
    5783: ["4-3-3", [
      "Mitul Marma", // Mitul Marma
      "Isa Faysal", // Isa Faysal
      "Topu Barman", // Topu Barman
      "Tariq Kazi", // Tariq Kazi
      "Saad Uddin", // Saad Uddin
      "Sohel Rana", // Sohel Rana
      "Jamal Bhuyan", // Jamal Bhuyan
      "Md Sohel Rana", // Md Sohel Rana
      "Foysal Ahmed Fahim", // Foysal Ahmed Fahim
      "Sumon Reza", // Sumon Reza
      "Rakib Hossain", // Rakib Hossain
    ],null],
    5784: ["4-4-1-1", [
      "Gyeltshen Zangpo", // Gyeltshen Zangpo
      "Sherub Dorji", // Sherub Dorji
      "Tenzin Norbu", // Tenzin Norbu
      "Tenzin Dorji", // Tenzin Dorji
      "Kezang Dorji", // Kezang Dorji
      "Dawa Tshering", // Dawa Tshering
      "Tshelthrim Namgyel", // Tshelthrim Namgyel
      "Yeshi Wangchuk", // Yeshi Wangchuk
      "Nima Wangdi", // Nima Wangdi
      "Orgyen Wangchuk Tshering", // Orgyen Wangchuk Tshering
      "Yeshi Dorji", // Yeshi Dorji
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","AM","ST"]],
    5786: ["4-3-3", [
      "Darren Keet", // Darren Keet
      "Kristof D'Haene", // Kristof D'Haene
      "Zarko Tomasevic", // Zarko Tomasevic
      "Samuel Gigot", // Samuel Gigot
      "Adam Marusic", // Adam Marusic
      "Nayel Mehssatou", // Nayel Mehssatou
      "Gertjan De Mets", // Gertjan De Mets
      "Brecht Dejaegere", // Brecht Dejaegere
      "Faiz Selemani", // Faiz Selemani
      "Teddy Chevalier", // Teddy Chevalier
      "Dylan Mbayo", // Dylan Mbayo
    ],null],
    6014: ["5-3-2", [
      "Mohammed Aman Fateh Khairalah", // Mohammed Aman Fateh Khairalah
      "Rami Al-Wasmani", // Rami Al-Wasmani
      "Nasser Al-Gahwashi", // Nasser Al-Gahwashi
      "Emad Al Godaimah", // Emad Al Godaimah
      "Harwan Al Zubaidi", // Harwan Al Zubaidi
      "Hamza Al Rimi", // Hamza Al Rimi
      "Abdulwasea Al-Matari", // Abdulwasea Al-Matari
      "Osama Anbar", // Osama Anbar
      "Tareq Shihab", // Tareq Shihab
      "Ahmed Maher", // Ahmed Maher
      "D'Mani Bughail-Mellor", // D'Mani Bughail-Mellor
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    6017: ["4-3-3", [
      "H. Galindez", // H. Galindez
      "C. Cuero", // C. Cuero
      "L. Canga", // L. Canga
      "A. Manchot", // A. Manchot
      "J. Espinoza", // J. Espinoza
      "A. Mina", // A. Mina
      "J. Quinonez", // J. Quinonez
      "F. Clavijo", // F. Clavijo
      "C. Arboleda", // C. Arboleda
      "J. Cifuente", // J. Cifuente
      "E. Castillo", // E. Castillo
    ],null],
    6041: ["4-3-3", [
      "J. Roa", // J. Roa
      "O. Gonzalez", // O. Gonzalez
      "C. Rodriguez", // C. Rodriguez
      "R. Ramirez", // R. Ramirez
      "I. Anderson", // I. Anderson
      "R. Iriarte", // R. Iriarte
      "C. Rivas", // C. Rivas
      "S. Natera", // S. Natera
      "E. Carrion", // E. Carrion
      "A. Blondell", // A. Blondell
      "E. Navas", // E. Navas
    ],null],
    6047: ["4-3-3", [
      "R. Cordano", // R. Cordano
      "Juninho", // Juninho
      "G. Valverde", // G. Valverde
      "G. Justiniano", // G. Justiniano
      "R. Cueto", // R. Cueto
      "J. Vargas", // J. Vargas
      "A. Figuera", // A. Figuera
      "H. Gutierrez", // H. Gutierrez
      "J. Sinisterra", // J. Sinisterra
      "G. Rodriguez", // G. Rodriguez
      "C. Menacho", // C. Menacho
    ],null],
    6072: ["3-2-4-1", [
      "Jorge Carranza", // Jorge Carranza
      "Albert Acevedo", // Albert Acevedo
      "Juan Fuentes", // Juan Fuentes
      "Fabricio Fontanini", // Fabricio Fontanini
      "Ramon Fernandez", // Ramon Fernandez
      "Braulio Leal", // Braulio Leal
      "Gaston Lezcano", // Gaston Lezcano
      "Pedro Pablo Hernandez", // Pedro Pablo Hernandez
      "Martin Rolle", // Martin Rolle
      "Pedro Munoz", // Pedro Munoz
      "Roberto Gutierrez", // Roberto Gutierrez
    ],["GK","CB","CB","CB","CM","CM","LW","AM","AM","RW","ST"]],
    6077: ["4-3-3", [
      "S. Clark", // S. Clark
      "D. Beasley", // D. Beasley
      "Raul Rodriguez", // Raul Rodriguez
      "E. Sviatchenko", // E. Sviatchenko
      "Z. Valentin", // Z. Valentin
      "H. Herrera", // H. Herrera
      "Artur", // Artur
      "A. Carrasquilla", // A. Carrasquilla
      "R. Quioto", // R. Quioto
      "E. Torres", // E. Torres
      "A. Elis", // A. Elis
    ],null],
    6101: ["3-4-3", [
      "L. Delgado", // L. Delgado
      "J. Lopez", // J. Lopez
      "G. Centurion", // G. Centurion
      "B. Garcia", // B. Garcia
      "M. Duarte", // M. Duarte
      "J. Hernandez", // J. Hernandez
      "F. Pacheco", // F. Pacheco
      "H. Obando", // H. Obando
      "E. Valencia", // E. Valencia
      "J. Agudelo", // J. Agudelo
      "W. Guisao", // W. Guisao
    ],null],
    6137: ["4-2-3-1", [
      "J. Bava", // J. Bava
      "F. Rodriguez", // F. Rodriguez
      "D. Peralta", // D. Peralta
      "L. Payares", // L. Payares
      "J. Palacios", // J. Palacios
      "E. Blanco", // E. Blanco
      "R. Robayo", // R. Robayo
      "J. Castrillon", // J. Castrillon
      "J. Aguirre", // J. Aguirre
      "C. Quintero", // C. Quintero
      "M. Rangel", // M. Rangel
    ],null],
    6167: ["5-3-2", [
      "Rami Hamadeh", // Rami Hamadeh
      "Musab Battat", // Musab Battat
      "Ameed Mahajna", // Ameed Mahajna
      "Khalid El Haija", // Khalid El Haija
      "Yaser Hamed", // Yaser Hamed
      "Michael Termanini", // Michael Termanini
      "Agustin Manzur", // Agustin Manzur
      "Ameed Sawafta", // Ameed Sawafta
      "Ahmad Al-Qaq", // Ahmad Al-Qaq
      "Assad Al-Hamlawi", // Assad Al-Hamlawi
      "Oday Dabbagh", // Oday Dabbagh
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    6318: ["4-2-3-1", [
      "S. Muller", // S. Muller
      "N. Landgraf", // N. Landgraf
      "L. Samson", // L. Samson
      "S. Kleineheismann", // S. Kleineheismann
      "N. Kreuzer", // N. Kreuzer
      "R. Fennell", // R. Fennell
      "A. Casar", // A. Casar
      "J. Derstroff", // J. Derstroff
      "B. Bahn", // B. Bahn
      "L. Damer", // L. Damer
      "T. Boyd", // T. Boyd
    ],null],
    6610: ["4-2-3-1", [
      "M. Behrens", // M. Behrens
      "J. Carls", // J. Carls
      "M. Seegert", // M. Seegert
      "J. Verlaat", // J. Verlaat
      "L. Jans", // L. Jans
      "M. Hoger", // M. Hoger
      "A. Malachowski", // A. Malachowski
      "M. Schnatterer", // M. Schnatterer
      "B. Bahn", // B. Bahn
      "K. Arase", // K. Arase
      "D. Keita-Ruel", // D. Keita-Ruel
    ],null],
    6640: ["5-3-2", [
      "Sekhoane Moerane", // Sekhoane Moerane
      "Thabo Makhele", // Thabo Makhele
      "Mohlomi Makhetha", // Mohlomi Makhetha
      "Katleho Koeana", // Katleho Koeana
      "Tlotliso Mapola", // Tlotliso Mapola
      "Fusi Matlabe", // Fusi Matlabe
      "Tsepo Toloane", // Tsepo Toloane
      "Neo Mokhachane", // Neo Mokhachane
      "Thabo Mafatle", // Thabo Mafatle
      "Sera Motebang", // Sera Motebang
      "Teboho Letsema", // Teboho Letsema
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    6672: ["4-3-3", [
      "S. McDermott", // S. McDermott
      "C. Aasbak", // C. Aasbak
      "D. Ulvestad", // D. Ulvestad
      "C. Psyche", // C. Psyche
      "B. Sormo", // B. Sormo
      "S. Aasmundsen", // S. Aasmundsen
      "A. Diop", // A. Diop
      "L. Kalludra", // L. Kalludra
      "A. Pellegrino", // A. Pellegrino
      "J. Mendy", // J. Mendy
      "B. Bye", // B. Bye
    ],null],
    6686: ["5-3-2", [
      "Sibusiso Dlamini", // Sibusiso Dlamini
      "Kwakhe Thwala", // Kwakhe Thwala
      "Simanga Masangane", // Simanga Masangane
      "Philiso Newman", // Philiso Newman
      "Gift Gamedze", // Gift Gamedze
      "Nkosingiphile Shongwe", // Nkosingiphile Shongwe
      "Neliswa Dlamini", // Neliswa Dlamini
      "Thubelihle Mavuso", // Thubelihle Mavuso
      "Philani Mkhontfo", // Philani Mkhontfo
      "Justice Figuareido", // Justice Figuareido
      "Joseph Kibonge", // Joseph Kibonge
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    6722: ["5-3-2", [
      "Wa Si Vaselie Lei", // Wa Si Vaselie Lei
      "Chon-Kit Leong", // Chon-Kit Leong
      "Amancio", // Amancio
      "Hou In Lei", // Hou In Lei
      "Cho Fong Huang", // Cho Fong Huang
      "Weng Kin Lam", // Weng Kin Lam
      "Cheong Hoi San", // Cheong Hoi San
      "Choi Dion Carlos", // Choi Dion Carlos
      "Ka Koi Lam", // Ka Koi Lam
      "Leung Chi Seng", // Leung Chi Seng
      "Hou In Si", // Hou In Si
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    6723: ["4-3-3", [
      "Rustam Yatimov", // Rustam Yatimov
      "Akhtam Nazarov", // Akhtam Nazarov
      "Zoir Dzhuraboev", // Zoir Dzhuraboev
      "Mekhrubon Karimov", // Mekhrubon Karimov
      "Manuchekhr Safarov", // Manuchekhr Safarov
      "Ekhson Pandzhshanbe", // Ekhson Pandzhshanbe
      "Amirbek Dzhuraboev", // Amirbek Dzhuraboev
      "Alisher Shukurov", // Alisher Shukurov
      "Shervoni Mabatshoev", // Shervoni Mabatshoev
      "Sheriddin Boboev", // Sheriddin Boboev
      "Mukhammadjon Rakhimov", // Mukhammadjon Rakhimov
    ],null],
    6724: ["5-3-2", [
      "Erzhan Tokotaev", // Erzhan Tokotaev
      "Arslan Bekberdinov", // Arslan Bekberdinov
      "Valeri Kichin", // Valeri Kichin
      "Aleksandr Mischenko", // Aleksandr Mischenko
      "Adil Bekbolotov", // Adil Bekbolotov
      "Said Datsiev", // Said Datsiev
      "Azim Azarov", // Azim Azarov
      "Kairat Zhyrgalbek", // Kairat Zhyrgalbek
      "Alimardon Sukurov", // Alimardon Sukurov
      "Nurdoolot Stalbekov", // Nurdoolot Stalbekov
      "Joel Kojo", // Joel Kojo
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    6725: ["5-3-2", [
      "Kamaijanda Ndisiro", // Kamaijanda Ndisiro
      "Riaan Hanamub", // Riaan Hanamub
      "Ivan Kamberipa", // Ivan Kamberipa
      "Aprocius Petrus", // Aprocius Petrus
      "Kennedy Eib", // Kennedy Eib
      "Sergio Damaseb", // Sergio Damaseb
      "Deon Hotto", // Deon Hotto
      "Ngero Katua", // Ngero Katua
      "Moses Shidolo", // Moses Shidolo
      "Peter Shalulile", // Peter Shalulile
      "Wendell Rudath", // Wendell Rudath
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    6726: ["5-3-2", [
      "Romeo Barra", // Romeo Barra
      "Warren Mellie", // Warren Mellie
      "Don Fanchette", // Don Fanchette
      "Charmaine Hausl", // Charmaine Hausl
      "Elie Sopha", // Elie Sopha
      "Imra Raheriniaina", // Imra Raheriniaina
      "Juninho Mathiot", // Juninho Mathiot
      "Josip Ravignia", // Josip Ravignia
      "Dean Mothe", // Dean Mothe
      "Brandon Labrosse", // Brandon Labrosse
      "Neil Confiance", // Neil Confiance
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    6732: ["4-3-3", [
      "Nicolas Penneteau", // Nicolas Penneteau
      "Arthur Masuaku", // Arthur Masuaku
      "Benjamin Angoua", // Benjamin Angoua
      "Nicolas Isimat-Mirin", // Nicolas Isimat-Mirin
      "David Ducourtioux", // David Ducourtioux
      "Younousse Sankhare", // Younousse Sankhare
      "Tongo Doumbia", // Tongo Doumbia
      "Jose Saez", // Jose Saez
      "Gael Danic", // Gael Danic
      "Gregory Pujol", // Gregory Pujol
      "Mathieu Dossevi", // Mathieu Dossevi
    ],null],
    6757: ["4-2-3-1", [
      "Vanja Milinkovic-Savic", // Vanja Milinkovic-Savic
      "Aleksandar Kolarov", // Aleksandar Kolarov
      "Strahinja Pavlovic", // Strahinja Pavlovic
      "Nikola Milenkovic", // Nikola Milenkovic
      "Branislav Ivanovic", // Branislav Ivanovic
      "Nemanja Matic", // Nemanja Matic
      "Sergej Milinkovic-Savic", // Sergej Milinkovic-Savic
      "Filip Kostic", // Filip Kostic
      "Adem Ljajic", // Adem Ljajic
      "Andrija Zivkovic", // Andrija Zivkovic
      "Aleksandar Mitrovic", // Aleksandar Mitrovic
    ],null],
    6770: ["4-1-2-1-2", [
      "San Sat Naing", // San Sat Naing
      "Nanda Kyaw", // Nanda Kyaw
      "Kyaw Min Oo", // Kyaw Min Oo
      "Soe Moe Kyaw", // Soe Moe Kyaw
      "Hein Phyo Win", // Hein Phyo Win
      "Wai Lin Aung", // Wai Lin Aung
      "Aung Naing Win", // Aung Naing Win
      "Maung Maung Lwin", // Maung Maung Lwin
      "Lwin Moe Aung", // Lwin Moe Aung
      "Than Paing", // Than Paing
      "Win Naing Tun", // Win Naing Tun
    ],["GK","LB","CB","CB","RB","DM","CM","RW","AM","ST","ST"]],
    6775: ["3-5-2", [
      "Danijel Petkovic", // Danijel Petkovic
      "Igor Vujacic", // Igor Vujacic
      "Marko Simic", // Marko Simic
      "Zarko Tomasevic", // Zarko Tomasevic
      "Andrija Vukcevic", // Andrija Vukcevic
      "Marko Jankovic", // Marko Jankovic
      "Nikola Vukcevic", // Nikola Vukcevic
      "Marko Bakic", // Marko Bakic
      "Marko Vukcevic", // Marko Vukcevic
      "Stevan Jovetic", // Stevan Jovetic
      "Milutin Osmajic", // Milutin Osmajic
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","FW","ST"]],
    6832: ["4-2-3-1", [
      "Luis Maximiano", // Luis Maximiano
      "Sergio Akieme", // Sergio Akieme
      "Marc Pubill", // Marc Pubill
      "Angel Trujillo", // Angel Trujillo
      "Nelson", // Nelson
      "Thomas Partey", // Thomas Partey
      "Lucas Robertone", // Lucas Robertone
      "Largie Ramazani", // Largie Ramazani
      "Suso", // Suso
      "Adrian Embarba", // Adrian Embarba
      "Leo Baptistao", // Leo Baptistao
    ],null],
    6851: ["4-3-3", [
      "Kevin Trapp", // Kevin Trapp
      "Nhoa Sangui", // Nhoa Sangui
      "Moustapha Mbow", // Moustapha Mbow
      "Diego Coppola", // Diego Coppola
      "Hamari Traore", // Hamari Traore
      "Marshall Munetsi", // Marshall Munetsi
      "Maxime Lopez", // Maxime Lopez
      "Rudy Matondo", // Rudy Matondo
      "Moses Simon", // Moses Simon
      "Ciro Immobile", // Ciro Immobile
      "Jonathan Ikone", // Jonathan Ikone
    ],null],
    6870: ["4-2-3-1", [
      "Ramazan Kose", // Ramazan Kose
      "Olivier Veigneau", // Olivier Veigneau
      "Ryan Donk", // Ryan Donk
      "Yasin Ozcan", // Yasin Ozcan
      "Strahil Popov", // Strahil Popov
      "Loret Sadiku", // Loret Sadiku
      "Aytac Kara", // Aytac Kara
      "Mortadha Ben Ouanes", // Mortadha Ben Ouanes
      "Haris Hajradinovic", // Haris Hajradinovic
      "Florent Hadergjonaj", // Florent Hadergjonaj
      "Adem Buyuk", // Adem Buyuk
    ],null],
    6972: ["3-4-3", [
      "Yang Han Been", // Yang Han Been
      "Kwak Tae Hwi", // Kwak Tae Hwi
      "Kim Jin Kyu", // Kim Jin Kyu
      "Yun Young Sun", // Yun Young Sun
      "Kim Chi Woo", // Kim Chi Woo
      "Osmar", // Osmar
      "Go Yo Han", // Go Yo Han
      "Cha Du Ri", // Cha Du Ri
      "Willyan", // Willyan
      "D. Damjanovic", // D. Damjanovic
      "Na Sang Ho", // Na Sang Ho
    ],null],
    6997: ["3-4-3", [
      "M. Bizot", // M. Bizot
      "B. Chardonnet", // B. Chardonnet
      "C. Herelle", // C. Herelle
      "L. Brassier", // L. Brassier
      "J. Uronen", // J. Uronen
      "H. Belkebla", // H. Belkebla
      "P. Lees-Melou", // P. Lees-Melou
      "J. Faussurier", // J. Faussurier
      "F. Honorat", // F. Honorat
      "I. Slimani", // I. Slimani
      "R. Del Castillo", // R. Del Castillo
    ],null],
    7013: ["4-3-3", [
      "P. Kuhn", // P. Kuhn
      "K. Wolze", // K. Wolze
      "T. Beermann", // T. Beermann
      "M. Trapp", // M. Trapp
      "B. Ajdini", // B. Ajdini
      "M. Cuisance", // M. Cuisance
      "M. Thalhammer", // M. Thalhammer
      "R. Tesche", // R. Tesche
      "C. Makridis", // C. Makridis
      "C. Santos", // C. Santos
      "N. Niemann", // N. Niemann
    ],null],
    7017: ["5-4-1", [
      "K. Broll", // K. Broll
      "C. Lowe", // C. Lowe
      "D. Dumic", // D. Dumic
      "F. Ballas", // F. Ballas
      "S. Mai", // S. Mai
      "L. Wahlqvist", // L. Wahlqvist
      "P. Ebert", // P. Ebert
      "M. Hartmann", // M. Hartmann
      "R. Klingenburg", // R. Klingenburg
      "A. Gogia", // A. Gogia
      "P. Mlapa", // P. Mlapa
    ],null],
    7081: ["3-4-3", [
      "B. Petersen", // B. Petersen
      "N. Ngcobo", // N. Ngcobo
      "E. Mathoho", // E. Mathoho
      "D. Cardoso", // D. Cardoso
      "T. Masilela", // T. Masilela
      "W. Katsande", // W. Katsande
      "R. Letsholonyane", // R. Letsholonyane
      "R. Mphahlele", // R. Mphahlele
      "S. Tshabalala", // S. Tshabalala
      "S. Nurkovic", // S. Nurkovic
      "K. Billiat", // K. Billiat
    ],null],
    7084: ["4-2-3-1", [
      "D. Onyango", // D. Onyango
      "A. Modiba", // A. Modiba
      "B. Onyango", // B. Onyango
      "M. Lebusa", // M. Lebusa
      "T. Morena", // T. Morena
      "R. Coetzee", // R. Coetzee
      "T. Mokoena", // T. Mokoena
      "A. Nassir", // A. Nassir
      "T. Zwane", // T. Zwane
      "G. Sirino", // G. Sirino
      "P. Shalulile", // P. Shalulile
    ],null],
    7085: ["4-3-3", [
      "R. Ofori", // R. Ofori
      "T. Matlaba", // T. Matlaba
      "T. Hlatshwayo", // T. Hlatshwayo
      "S. Sangweni", // S. Sangweni
      "A. Mobara", // A. Mobara
      "O. Manyisa", // O. Manyisa
      "I. Sarr", // I. Sarr
      "L. Masalesa", // L. Masalesa
      "D. Hotto", // D. Hotto
      "K. Erasmus", // K. Erasmus
      "T. Lorch", // T. Lorch
    ],null],
    7102: ["4-2-3-1", [
      "M. Higashiguchi", // M. Higashiguchi
      "K. Kurokawa", // K. Kurokawa
      "G. Shoji", // G. Shoji
      "Kim Young Gwon", // Kim Young Gwon
      "K. Yonekura", // K. Yonekura
      "Y. Ideguchi", // Y. Ideguchi
      "Ju Se Jong", // Ju Se Jong
      "Wellington Silva", // Wellington Silva
      "Y. Endo", // Y. Endo
      "David Concha", // David Concha
      "Patric", // Patric
    ],null],
    7104: ["4-3-3", [
      "Neto Volpi", // Neto Volpi
      "K. Matsubara", // K. Matsubara
      "Y. Suzuki", // Y. Suzuki
      "Valdo", // Valdo
      "Elsinho", // Elsinho
      "Y. Kawai", // Y. Kawai
      "Renato Augusto", // Renato Augusto
      "M. Musaka", // M. Musaka
      "B. Kololli", // B. Kololli
      "Carlinhos Junior", // Carlinhos Junior
      "S. Kaneko", // S. Kaneko
    ],null],
    7107: ["4-4-2", [
      "Lee Bum Young", // Lee Bum Young
      "N. Wako", // N. Wako
      "Douglas Grolli", // Douglas Grolli
      "Carlos Gutierrez", // Carlos Gutierrez
      "E. Salomonsson", // E. Salomonsson
      "S. Tanabe", // S. Tanabe
      "H. Mae", // H. Mae
      "T. Shigehiro", // T. Shigehiro
      "J. Croux", // J. Croux
      "Bruno Mendes", // Bruno Mendes
      "J. Mary", // J. Mary
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    7108: ["4-3-3", [
      "M. Langerak", // M. Langerak
      "Y. Yoshida", // Y. Yoshida
      "Kim Min Tae", // Kim Min Tae
      "Willian Rocha", // Willian Rocha
      "K. Miyahara", // K. Miyahara
      "Joao Schmidt", // Joao Schmidt
      "Eduardo Neto", // Eduardo Neto
      "Ha Dae Sung", // Ha Dae Sung
      "K. Nagai", // K. Nagai
      "Jo", // Jo
      "Gabriel Xavier", // Gabriel Xavier
    ],null],
    7109: ["4-2-3-1", [
      "Kim Jin Hyeon", // Kim Jin Hyeon
      "Y. Maruhashi", // Y. Maruhashi
      "M. Jonjic", // M. Jonjic
      "Tiago", // Tiago
      "R. Matsuda", // R. Matsuda
      "L. Desabato", // L. Desabato
      "Souza", // Souza
      "T. Inui", // T. Inui
      "H. Kiyotake", // H. Kiyotake
      "T. Sakamoto", // T. Sakamoto
      "Bruno Mendes", // Bruno Mendes
    ],null],
    7112: ["4-2-3-1", [
      "Jung Sung Ryong", // Jung Sung Ryong
      "K. Noborizato", // K. Noborizato
      "S. Taniguchi", // S. Taniguchi
      "Jesiel", // Jesiel
      "M. Yamane", // M. Yamane
      "Joao Schmidt", // Joao Schmidt
      "K. Nakamura", // K. Nakamura
      "T. Hasegawa", // T. Hasegawa
      "H. Abe", // H. Abe
      "A. Ienaga", // A. Ienaga
      "Leandro Damiao", // Leandro Damiao
    ],null],
    7114: ["3-4-2-1", [
      "T. Hayashi", // T. Hayashi
      "T. Shiotani", // T. Shiotani
      "S. Sasaki", // S. Sasaki
      "K. Chiba", // K. Chiba
      "S. Higashi", // S. Higashi
      "K. Morisaki", // K. Morisaki
      "T. Aoyama", // T. Aoyama
      "E. Salomonsson", // E. Salomonsson
      "Felipe Silva", // Felipe Silva
      "G. Notsuda", // G. Notsuda
      "Patric", // Patric
    ],null],
    7115: ["4-4-2", [
      "Kwoun Sun Tae", // Kwoun Sun Tae
      "K. Anzai", // K. Anzai
      "G. Shoji", // G. Shoji
      "Jeong Seung Hyun", // Jeong Seung Hyun
      "R. Nagaki", // R. Nagaki
      "Arthur Caike", // Arthur Caike
      "K. Misao", // K. Misao
      "Diego Pituca", // Diego Pituca
      "Juan Alano", // Juan Alano
      "Everaldo", // Everaldo
      "Serginho", // Serginho
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    7116: ["4-3-3", [
      "Y. Takaoka", // Y. Takaoka
      "T. Bunmathan", // T. Bunmathan
      "Thiago Martins", // Thiago Martins
      "T. Iwata", // T. Iwata
      "R. Koike", // R. Koike
      "J. Amano", // J. Amano
      "T. Kida", // T. Kida
      "K. Watanabe", // K. Watanabe
      "Elber", // Elber
      "Junior Santos", // Junior Santos
      "O. Boumal", // O. Boumal
    ],null],
    7128: ["4-5-1", [
      "K. Eissa", // K. Eissa
      "T. Shiotani", // T. Shiotani
      "D. Arboleda", // D. Arboleda
      "Y. Meriah", // Y. Meriah
      "B. Al Ahbabi", // B. Al Ahbabi
      "S. Rahimi", // S. Rahimi
      "M. Helal", // M. Helal
      "Y. Nader", // Y. Nader
      "M. Abbas", // M. Abbas
      "Wilson Eduardo", // Wilson Eduardo
      "K. Laba", // K. Laba
    ],null],
    7134: ["3-4-3", [
      "Munir", // Munir
      "J. El Yamiq", // J. El Yamiq
      "O. Duarte", // O. Duarte
      "K. Adenon", // K. Adenon
      "M. Al Amri", // M. Al Amri
      "Anselmo", // Anselmo
      "F. Fajr", // F. Fajr
      "K. Fallata", // K. Fallata
      "Gerson Rodrigues", // Gerson Rodrigues
      "Fernandao", // Fernandao
      "Marcos Guilherme", // Marcos Guilherme
    ],null],
    7206: ["4-2-3-1", [
      "Ruben Mino", // Ruben Mino
      "Andoni Lopez", // Andoni Lopez
      "Alex Perez", // Alex Perez
      "Bobadilla", // Bobadilla
      "Unai Medina", // Unai Medina
      "Errasti", // Errasti
      "Jaime Sierra", // Jaime Sierra
      "Ruben Martinez", // Ruben Martinez
      "Olaetxea", // Olaetxea
      "Zelu", // Zelu
      "L. Ruiz", // L. Ruiz
    ],null],
    7312: ["4-3-3", [
      "C. Caceda", // C. Caceda
      "P. Reyna", // P. Reyna
      "A. Deneumostier", // A. Deneumostier
      "F. Pereyra", // F. Pereyra
      "A. Ramos", // A. Ramos
      "A. Arias", // A. Arias
      "H. Orzan", // H. Orzan
      "T. Martinez", // T. Martinez
      "L. Iberico", // L. Iberico
      "B. Cuesta", // B. Cuesta
      "C. Bordacahar", // C. Bordacahar
    ],null],
    7318: ["4-3-3", [
      "S. Johnson", // S. Johnson
      "K. Lawrence", // K. Lawrence
      "D. Criscito", // D. Criscito
      "C. Mavinga", // C. Mavinga
      "G. van der Wiel", // G. van der Wiel
      "Victor Vazquez", // Victor Vazquez
      "M. Bradley", // M. Bradley
      "J. Osorio", // J. Osorio
      "L. Insigne", // L. Insigne
      "Jesus Jimenez", // Jesus Jimenez
      "F. Bernardeschi", // F. Bernardeschi
    ],null],
    7320: ["4-2-3-1", [
      "Zubiaurre", // Zubiaurre
      "Derick Poloni", // Derick Poloni
      "D. Dumic", // D. Dumic
      "Carlos Hernandez", // Carlos Hernandez
      "Miguelon", // Miguelon
      "M. Doue", // M. Doue
      "Timor", // Timor
      "Marc Mateu", // Marc Mateu
      "Chico Geraldes", // Chico Geraldes
      "Chapela", // Chapela
      "Juanto Ortuno", // Juanto Ortuno
    ],null],
    7347: ["5-4-1", [
      "Kevin Ray Mendoza", // Kevin Ray Mendoza
      "Scott Woods", // Scott Woods
      "Amani Aguinaldo", // Amani Aguinaldo
      "Jefferson Tabinas", // Jefferson Tabinas
      "Jesper Nyholm", // Jesper Nyholm
      "Jesse Curran", // Jesse Curran
      "Gerrit Holtmann", // Gerrit Holtmann
      "Zico Bailey", // Zico Bailey
      "Manuel Ott", // Manuel Ott
      "Andre Leipold", // Andre Leipold
      "Jarvey Gayoso", // Jarvey Gayoso
    ],null],
    7349: ["4-2-3-1", [
      "Van Lam Dang", // Van Lam Dang
      "Jason Pendant", // Jason Pendant
      "Duy Manh Do", // Duy Manh Do
      "Tien Dung Bui", // Tien Dung Bui
      "Van Thanh Vu", // Van Thanh Vu
      "Duc Chien Nguyen", // Duc Chien Nguyen
      "Ngoc Tan Doan", // Ngoc Tan Doan
      "Tuan Hai Pham", // Tuan Hai Pham
      "Quang Hai Nguyen", // Quang Hai Nguyen
      "Tien Anh Truong", // Tien Anh Truong
      "Tien Linh Nguyen", // Tien Linh Nguyen
    ],null],
    7368: ["5-3-2", [
      "Baboucarr Gaye", // Baboucarr Gaye
      "Omar Colley", // Omar Colley
      "Sheriff Sinyan", // Sheriff Sinyan
      "Bubacarr Sanneh", // Bubacarr Sanneh
      "Sainey Sanyang", // Sainey Sanyang
      "Dadi Dodou Gaye", // Dadi Dodou Gaye
      "Abubakr Barry", // Abubakr Barry
      "Mahmudu Bajo", // Mahmudu Bajo
      "Alasana Manneh", // Alasana Manneh
      "Adama Bojang", // Adama Bojang
      "Assan Ceesay", // Assan Ceesay
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    7427: ["3-5-2", [
      "N. Perez", // N. Perez
      "R. Caroca", // R. Caroca
      "N. Vargas", // N. Vargas
      "N. Zalazar", // N. Zalazar
      "F. Cordero", // F. Cordero
      "F. Mateos", // F. Mateos
      "L. Reyes", // L. Reyes
      "J. Leiva", // J. Leiva
      "R. Rebolledo", // R. Rebolledo
      "P. Rubio", // P. Rubio
      "I. Sosa", // I. Sosa
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    7476: ["3-4-3", [
      "K. Nakamura", // K. Nakamura
      "Nathan Otavio", // Nathan Otavio
      "S. Nakatani", // S. Nakatani
      "Emerson Santos", // Emerson Santos
      "Yun Suk Young", // Yun Suk Young
      "Richardson", // Richardson
      "Dodi", // Dodi
      "K. Kitazume", // K. Kitazume
      "H. Nakama", // H. Nakama
      "Pedro Raul", // Pedro Raul
      "J. Ito", // J. Ito
    ],null],
    7477: ["4-3-3", [
      "Kim Seung Gyu", // Kim Seung Gyu
      "R. Hatsuse", // R. Hatsuse
      "Dankler", // Dankler
      "T. Vermaelen", // T. Vermaelen
      "S. Takahashi", // S. Takahashi
      "Iniesta", // Iniesta
      "Sergi Samper", // Sergi Samper
      "M. Mihara", // M. Mihara
      "K. Furuhashi", // K. Furuhashi
      "David Villa", // David Villa
      "D. Nishi", // D. Nishi
    ],null],
    7507: ["5-3-2", [
      "Rasul Charyyev", // Rasul Charyyev
      "Annaguliyev Guychmyrat", // Annaguliyev Guychmyrat
      "Mekan Saparov", // Mekan Saparov
      "Yhlas Toyjanov", // Yhlas Toyjanov
      "Zafar Babajanov", // Zafar Babajanov
      "Ata Geldiyew", // Ata Geldiyew
      "Elman Tagayev", // Elman Tagayev
      "Myratberdiyev Rahman", // Myratberdiyev Rahman
      "Resul Hojayev", // Resul Hojayev
      "Didar Durdyyew", // Didar Durdyyew
      "Altymyrat Annadurdyyev", // Altymyrat Annadurdyyev
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    7521: ["3-4-3", [
      "Wang Dalei", // Wang Dalei
      "Gil", // Gil
      "Jadson", // Jadson
      "Dai Lin", // Dai Lin
      "T. Kadar", // T. Kadar
      "Son Jun Ho", // Son Jun Ho
      "M. Fellaini", // M. Fellaini
      "Ji Xiang", // Ji Xiang
      "Leonardo", // Leonardo
      "Cryzan", // Cryzan
      "Roger Guedes", // Roger Guedes
    ],null],
    7648: ["4-2-3-1", [
      "Serkan Kirintili", // Serkan Kirintili
      "Guilherme", // Guilherme
      "Ali Turan", // Ali Turan
      "Adil Demirbag", // Adil Demirbag
      "Omer Ali Sahiner", // Omer Ali Sahiner
      "Amir Hadziahmetovic", // Amir Hadziahmetovic
      "Soner Dikmen", // Soner Dikmen
      "Zymer Bytyqi", // Zymer Bytyqi
      "Deni Milosevic", // Deni Milosevic
      "Alassane Ndao", // Alassane Ndao
      "Sokol Cikalleshi", // Sokol Cikalleshi
    ],null],
    7656: ["4-2-3-1", [
      "Gokhan Akkan", // Gokhan Akkan
      "Dario Melnjak", // Dario Melnjak
      "Godfrey Oboabona", // Godfrey Oboabona
      "Ousmane Viera", // Ousmane Viera
      "Taha Sahin", // Taha Sahin
      "Giannis Papanikolaou", // Giannis Papanikolaou
      "Ibrahim Olawoyin", // Ibrahim Olawoyin
      "Aminu Umar", // Aminu Umar
      "Fernando Boldrin", // Fernando Boldrin
      "Mykola Morozyuk", // Mykola Morozyuk
      "Leonard Kweuke", // Leonard Kweuke
    ],null],
    7672: ["4-2-3-1", [
      "Amir Saipi", // Amir Saipi
      "Ezgjan Alioski", // Ezgjan Alioski
      "Albian Hajdari", // Albian Hajdari
      "Antonios Papadopoulos", // Antonios Papadopoulos
      "Mattia Zanotti", // Mattia Zanotti
      "Ousmane Doumbia", // Ousmane Doumbia
      "Uran Bislimi", // Uran Bislimi
      "Yanis Cimignani", // Yanis Cimignani
      "Mattia Bottani", // Mattia Bottani
      "Renato Steffen", // Renato Steffen
      "Georgios Koutsias", // Georgios Koutsias
    ],null],
    7718: ["4-3-3", [
      "E. Salles", // E. Salles
      "A. Wahib", // A. Wahib
      "I. Paro", // I. Paro
      "M. Sylla", // M. Sylla
      "J. Faussurier", // J. Faussurier
      "G. Bares", // G. Bares
      "G. Traore", // G. Traore
      "T. Lebeau", // T. Lebeau
      "N. Ndombasi", // N. Ndombasi
      "P. Ba", // P. Ba
      "B. Pele", // B. Pele
    ],null],
    7730: ["4-3-3", [
      "P. Bernardoni", // P. Bernardoni
      "L. Cadamuro", // L. Cadamuro
      "A. Briancon", // A. Briancon
      "P. Martinez", // P. Martinez
      "S. Alakouch", // S. Alakouch
      "A. Bobichon", // A. Bobichon
      "A. Cubas", // A. Cubas
      "T. Savanier", // T. Savanier
      "Z. Ferhat", // Z. Ferhat
      "M. Kone", // M. Kone
      "Y. Benrahou", // Y. Benrahou
    ],null],
    7732: ["3-4-3", [
      "A. Maraval", // A. Maraval
      "S. Yohou", // S. Yohou
      "A. Ba", // A. Ba
      "H. Gambor", // H. Gambor
      "H. Sy", // H. Sy
      "E. Dudouit", // E. Dudouit
      "R. Boissier", // R. Boissier
      "D. Thiam", // D. Thiam
      "K. Rocheteau", // K. Rocheteau
      "B. Ketkeophomphone", // B. Ketkeophomphone
      "R. Ghrieb", // R. Ghrieb
    ],null],
    7767: ["3-4-3", [
      "J. Garcia", // J. Garcia
      "I. Canuto", // I. Canuto
      "A. Luciatti", // A. Luciatti
      "M. Echeverria", // M. Echeverria
      "E. Papa", // E. Papa
      "J. Arzura", // J. Arzura
      "L. Menossi", // L. Menossi
      "R. Rojas", // R. Rojas
      "A. Castro", // A. Castro
      "D. Stracqualursi", // D. Stracqualursi
      "B. Armoa", // B. Armoa
    ],null],
    7834: ["3-3-3-1", [
      "Etrit Berisha", // Etrit Berisha
      "Aiham Ousou", // Aiham Ousou
      "Marius Lode", // Marius Lode
      "Olle Samuelsson", // Olle Samuelsson
      "Romeo Amane", // Romeo Amane
      "Silas Andersen", // Silas Andersen
      "Mikkel Rygaard", // Mikkel Rygaard
      "Momodou Sonko", // Momodou Sonko
      "Simon Gustafson", // Simon Gustafson
      "Ibrahim Sadiq", // Ibrahim Sadiq
      "Adrian Svanback", // Adrian Svanback
    ],null],
    7853: ["5-3-2", [
      "J. Hansen", // J. Hansen
      "C. Hojer", // C. Hojer
      "T. Molgaard", // T. Molgaard
      "P. Kanstrup", // P. Kanstrup
      "F. Tingager", // F. Tingager
      "F. Beijmo", // F. Beijmo
      "M. Duelund", // M. Duelund
      "N. Poulsen", // N. Poulsen
      "M. Madsen", // M. Madsen
      "P. Mortensen", // P. Mortensen
      "M. Rasmussen", // M. Rasmussen
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    7860: ["4-2-3-1", [
      "Mads Kikkenborg", // Mads Kikkenborg
      "Michael Lumb", // Michael Lumb
      "Pascal Gregor", // Pascal Gregor
      "Kevin Tshiembe", // Kevin Tshiembe
      "Lasse Fosgaard", // Lasse Fosgaard
      "Martin Ornskov", // Martin Ornskov
      "Marcel Romer", // Marcel Romer
      "Gustav Marcussen", // Gustav Marcussen
      "Gylfi Sigurdsson", // Gylfi Sigurdsson
      "Svar Atli Magnusson", // Svar Atli Magnusson
      "Frederik Gytkjaer", // Frederik Gytkjaer
    ],null],
    7879: ["4-2-3-1", [
      "Gaetan Coucke", // Gaetan Coucke
      "Lucas Bijker", // Lucas Bijker
      "Seth De Witte", // Seth De Witte
      "Jordi Vanlerberghe", // Jordi Vanlerberghe
      "Sandy Walsh", // Sandy Walsh
      "Mats Rits", // Mats Rits
      "Rob Schoofs", // Rob Schoofs
      "Nikola Storm", // Nikola Storm
      "Kerim Mrabti", // Kerim Mrabti
      "Geoffry Hairemans", // Geoffry Hairemans
      "Hugo Cuypers", // Hugo Cuypers
    ],null],
    7884: ["3-5-2", [
      "Timon Weiner", // Timon Weiner
      "Timo Becker", // Timo Becker
      "David Zec", // David Zec
      "Marko Ivezic", // Marko Ivezic
      "John Tolkin", // John Tolkin
      "Lewis Holtby", // Lewis Holtby
      "Nicolai Remberg", // Nicolai Remberg
      "Armin Gigovic", // Armin Gigovic
      "Lasse Rosenboom", // Lasse Rosenboom
      "Shuto Machino", // Shuto Machino
      "Steven Skrzybski", // Steven Skrzybski
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    7911: ["4-2-3-1", [
      "O. Baumann", // O. Baumann
      "Angelino", // Angelino
      "A. Szalai", // A. Szalai
      "Eduardo Quaresma", // Eduardo Quaresma
      "P. Kaderabek", // P. Kaderabek
      "D. Samassekou", // D. Samassekou
      "F. Grillitsch", // F. Grillitsch
      "L. Bittencourt", // L. Bittencourt
      "Roberto Firmino", // Roberto Firmino
      "K. Volland", // K. Volland
      "Joelinton", // Joelinton
    ],null],
    7914: ["4-3-3", [
      "V. Babacan", // V. Babacan
      "G. Clichy", // G. Clichy
      "Leo Duarte", // Leo Duarte
      "Edgar Ie", // Edgar Ie
      "Junior Caicara", // Junior Caicara
      "E. Belozoglu", // E. Belozoglu
      "G. Inler", // G. Inler
      "A. Turan", // A. Turan
      "N. Chadli", // N. Chadli
      "M. Demir", // M. Demir
      "E. Visca", // E. Visca
    ],null],
    8089: ["4-2-3-1", [
      "Pavlo Isenko", // Pavlo Isenko
      "Nicusor Bancu", // Nicusor Bancu
      "Vladimir Screciu", // Vladimir Screciu
      "Juraj Badelj", // Juraj Badelj
      "Stefan Vladoiu", // Stefan Vladoiu
      "Tudor Baluta", // Tudor Baluta
      "Samuel Teles", // Samuel Teles
      "Stefan Baiaram", // Stefan Baiaram
      "Alexandru Cicaldau", // Alexandru Cicaldau
      "Carlos Mora", // Carlos Mora
      "Assad Al-Hamlawi", // Assad Al-Hamlawi
    ],null],
    8091: ["4-2-3-1", [
      "P. Iliev", // P. Iliev
      "B. Vatajelu", // B. Vatajelu
      "F. Ilie", // F. Ilie
      "B. Mitrea", // B. Mitrea
      "S. Vladoiu", // S. Vladoiu
      "I. Filip", // I. Filip
      "K. Doukoure", // K. Doukoure
      "V. Gheorghe", // V. Gheorghe
      "D. Nistor", // D. Nistor
      "A. Chipciu", // A. Chipciu
      "D. Popa", // D. Popa
    ],null],
    8109: ["4-3-3", [
      "J. Graterol", // J. Graterol
      "P. Armero", // P. Armero
      "P. Franco", // P. Franco
      "M. Torres", // M. Torres
      "C. Arrieta", // C. Arrieta
      "C. Sierra", // C. Sierra
      "A. Rivas", // A. Rivas
      "R. Carrascal", // R. Carrascal
      "J. Perez", // J. Perez
      "A. Ramos", // A. Ramos
      "D. Quinones", // D. Quinones
    ],null],
    8118: ["4-1-4-1", [
      "Marin Skender", // Marin Skender
      "Daniel Christensen", // Daniel Christensen
      "Stefan Gartenmann", // Stefan Gartenmann
      "Pierre Kanstrup", // Pierre Kanstrup
      "Alexander Bah", // Alexander Bah
      "Rasmus Vinderslev", // Rasmus Vinderslev
      "Johan Absalonsen", // Johan Absalonsen
      "Nicolaj Madsen", // Nicolaj Madsen
      "Adama Guira", // Adama Guira
      "Rilwan Hassan", // Rilwan Hassan
      "Tommy Bechmann", // Tommy Bechmann
    ],null],
    8180: ["4-3-3", [
      "K. Broll", // K. Broll
      "E. Janza", // E. Janza
      "Dani Suarez", // Dani Suarez
      "K. Triantafyllopoulos", // K. Triantafyllopoulos
      "G. Masouras", // G. Masouras
      "S. Zurkowski", // S. Zurkowski
      "R. Prochazka", // R. Prochazka
      "A. Manneh", // A. Manneh
      "Jesus Jimenez", // Jesus Jimenez
      "Angulo", // Angulo
      "L. Madej", // L. Madej
    ],null],
    8186: ["4-3-3", [
      "M. Cano", // M. Cano
      "N. Berardo", // N. Berardo
      "S. Silva", // S. Silva
      "B. Vidal", // B. Vidal
      "J. Espinoza", // J. Espinoza
      "F. Manriquez", // F. Manriquez
      "M. Lugo", // M. Lugo
      "G. Iniguez", // G. Iniguez
      "J. Benitez", // J. Benitez
      "M. Pinilla", // M. Pinilla
      "R. Farfan", // R. Farfan
    ],["GK","LB","CB","CB","RB","CM","CM","CM","LW","ST","RW"]],
    8239: ["4-3-3", [
      "Xu Jiamin", // Xu Jiamin
      "Zhao Honglue", // Zhao Honglue
      "T. Kadar", // T. Kadar
      "F. Bastians", // F. Bastians
      "Ming Tian", // Ming Tian
      "Fran Merida", // Fran Merida
      "Tian Yinong", // Tian Yinong
      "O. Akhmedov", // O. Akhmedov
      "Ba Dun", // Ba Dun
      "Johnathan", // Johnathan
      "Farley", // Farley
    ],null],
    8240: ["3-4-3", [
      "Wu Yan", // Wu Yan
      "T. Sunjic", // T. Sunjic
      "Gu Cao", // Gu Cao
      "Sui Donglu", // Sui Donglu
      "Zhao Honglue", // Zhao Honglue
      "Ivo", // Ivo
      "Chow Tim", // Chow Tim
      "Yang Kuo", // Yang Kuo
      "Zhong Yihao", // Zhong Yihao
      "Henrique Dourado", // Henrique Dourado
      "Ricardo Vaz Te", // Ricardo Vaz Te
    ],["GK","CB","CB","CB","LB","CM","CM","RB","LW","ST","RW"]],
    8352: ["4-4-2", [
      "S. Marinovic", // S. Marinovic
      "L. Cacace", // L. Cacace
      "S. Taylor", // S. Taylor
      "M. Rossi", // M. Rossi
      "L. Fenton", // L. Fenton
      "R. Piscopo", // R. Piscopo
      "Albert Riera", // Albert Riera
      "Alex Gorrin", // Alex Gorrin
      "K. Barbarouses", // K. Barbarouses
      "R. Krishna", // R. Krishna
      "G. Hooper", // G. Hooper
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    8363: ["3-4-3", [
      "Paulo Victor", // Paulo Victor
      "M. Tisserand", // M. Tisserand
      "J. Hendry", // J. Hendry
      "C. Yambere", // C. Yambere
      "O. Haddadi", // O. Haddadi
      "G. Wijnaldum", // G. Wijnaldum
      "J. Henderson", // J. Henderson
      "S. Al Muwallad", // S. Al Muwallad
      "D. Gray", // D. Gray
      "M. Dembele", // M. Dembele
      "M. Al Kuwaykibi", // M. Al Kuwaykibi
    ],["GK","CB","CB","CB","LB","CM","CM","RB","LW","ST","RW"]],
    8447: ["4-2-3-1", [
      "Juan Carlos", // Juan Carlos
      "Edimar", // Edimar
      "Aleksandar Pantic", // Aleksandar Pantic
      "Jose Crespo", // Jose Crespo
      "Adrian Gunino", // Adrian Gunino
      "Fausto Rossi", // Fausto Rossi
      "Abel Gomez", // Abel Gomez
      "Fidel", // Fidel
      "Borja Garcia", // Borja Garcia
      "Fede Cartabia", // Fede Cartabia
      "Nabil Ghilas", // Nabil Ghilas
    ],null],
    8491: ["4-2-3-1", [
      "Guilherme", // Guilherme
      "Vitaliy Denisov", // Vitaliy Denisov
      "Vedran Corluka", // Vedran Corluka
      "Solomon Kvirkvelia", // Solomon Kvirkvelia
      "Vladislav Ignatjev", // Vladislav Ignatjev
      "Dmitriy Barinov", // Dmitriy Barinov
      "Aleksandr Kolomeytsev", // Aleksandr Kolomeytsev
      "Khvicha Kvaratskhelia", // Khvicha Kvaratskhelia
      "Aleksey Miranchuk", // Aleksey Miranchuk
      "Aleksandr Samedov", // Aleksandr Samedov
      "Fedor Smolov", // Fedor Smolov
    ],null],
    8600: ["4-3-3", [
      "Francis Koroma", // Francis Koroma
      "Sallieu Tarawallie", // Sallieu Tarawallie
      "Juma Bah", // Juma Bah
      "Alpha Turay", // Alpha Turay
      "Osman Kakay", // Osman Kakay
      "Rodney Strasser", // Rodney Strasser
      "Saidu Fofanah", // Saidu Fofanah
      "John Kamara", // John Kamara
      "Sullay Kaikai", // Sullay Kaikai
      "Idris Kanu", // Idris Kanu
      "Kei Kamara", // Kei Kamara
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    8601: ["4-4-2", [
      "Ali Ahamada", // Ali Ahamada
      "Akim Abdallah", // Akim Abdallah
      "Kassim M'Dahoma", // Kassim M'Dahoma
      "Ahmed Soilihi", // Ahmed Soilihi
      "Mohamed Youssouf", // Mohamed Youssouf
      "Faiz Selemani", // Faiz Selemani
      "Yacine Bourhane", // Yacine Bourhane
      "Youssouf M'Changama", // Youssouf M'Changama
      "Housseine Zakouani", // Housseine Zakouani
      "El Fardou Ben", // El Fardou Ben
      "Ibroihim Youssouf", // Ibroihim Youssouf
    ],null],
    8663: ["5-3-2", [
      "Tsenguun Khandaa", // Tsenguun Khandaa
      "Orkhon Munkh-Orgil", // Orkhon Munkh-Orgil
      "Uuganbat Bat-Erdene", // Uuganbat Bat-Erdene
      "Dulguun Amaraa", // Dulguun Amaraa
      "Filip Andersen", // Filip Andersen
      "Torbot Daginaa", // Torbot Daginaa
      "Tsend-Ayush Khurelbaatar", // Tsend-Ayush Khurelbaatar
      "Amgalanbat Batbaatar", // Amgalanbat Batbaatar
      "Tuguldur Munkh-Erdene", // Tuguldur Munkh-Erdene
      "Temuulen Zayat", // Temuulen Zayat
      "Usukh-Ireedui Baatar", // Usukh-Ireedui Baatar
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    8897: ["4-4-2", [
      "A. Bhattacharya", // A. Bhattacharya
      "M. Rao Dessai", // M. Rao Dessai
      "Ivan Gonzalez", // Ivan Gonzalez
      "T. Mrcela", // T. Mrcela
      "N. Kumar", // N. Kumar
      "VP Suhair", // VP Suhair
      "Saul Crespo", // Saul Crespo
      "A. Dervisevic", // A. Dervisevic
      "J. Singh", // J. Singh
      "Cleiton Silva", // Cleiton Silva
      "Javi Siverio", // Javi Siverio
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    8937: ["4-3-3", [
      "Mahamadou Tanja Djibo", // Mahamadou Tanja Djibo
      "Rahim Alhassane", // Rahim Alhassane
      "Oumar Sako", // Oumar Sako
      "Herve Lybohy", // Herve Lybohy
      "Yacouba Magagi", // Yacouba Magagi
      "Ousmane Diabate", // Ousmane Diabate
      "Ali Mohamed", // Ali Mohamed
      "Youssouf Alio Oumarou", // Youssouf Alio Oumarou
      "Amadou Moutari", // Amadou Moutari
      "Kairou Amoustapha", // Kairou Amoustapha
      "Daniel Sosah", // Daniel Sosah
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    8938: ["4-3-3", [
      "Marcos Ondo", // Marcos Ondo
      "Basilio Ndong", // Basilio Ndong
      "Saul Coco", // Saul Coco
      "Esteban Obiang", // Esteban Obiang
      "Carlos Akapo", // Carlos Akapo
      "Pablo Ganet", // Pablo Ganet
      "Pedro Obiang", // Pedro Obiang
      "Santiago Eneme", // Santiago Eneme
      "Josete Miranda", // Josete Miranda
      "Salomon Obama", // Salomon Obama
      "Iban Salvador", // Iban Salvador
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    8939: ["4-3-3", [
      "Jose Guirrugo", // Jose Guirrugo
      "Reinildo Mandava", // Reinildo Mandava
      "Mexer", // Mexer
      "Bruno Wilson", // Bruno Wilson
      "Edmilson Dove", // Edmilson Dove
      "Manuel Kambala", // Manuel Kambala
      "Keyns Abdala", // Keyns Abdala
      "Alcidio Raice", // Alcidio Raice
      "Witi", // Witi
      "Dayo Antonio", // Dayo Antonio
      "Gildo", // Gildo
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    8940: ["5-4-1", [
      "Mamadou Diop", // Mamadou Diop
      "Aly Abeid", // Aly Abeid
      "Jordan Lefort", // Jordan Lefort
      "Abdoulaye Ba", // Abdoulaye Ba
      "Abdoul Ba", // Abdoul Ba
      "Lamine Ba", // Lamine Ba
      "Abdallahi Mahmoud", // Abdallahi Mahmoud
      "Oumar Ngom", // Oumar Ngom
      "Ahmed Sidibe", // Ahmed Sidibe
      "Adama Ba", // Adama Ba
      "Ismael Diakite", // Ismael Diakite
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD"]],
    8942: ["5-3-2", [
      "Jelanie Lawrence", // Jelanie Lawrence
      "Sedu Bradshaw", // Sedu Bradshaw
      "Kieron Lake-Bryan", // Kieron Lake-Bryan
      "Nathaniel Owen", // Nathaniel Owen
      "Tjivari Leveret", // Tjivari Leveret
      "Malachi Gumbs", // Malachi Gumbs
      "Germain Hughes", // Germain Hughes
      "Aedan Scipio", // Aedan Scipio
      "Javis Jones", // Javis Jones
      "Jonathan Guishard", // Jonathan Guishard
      "Jauron Gayle", // Jauron Gayle
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    8950: ["4-3-3", [
      "E. Unsain", // E. Unsain
      "M. Duarte", // M. Duarte
      "J. Rodriguez", // J. Rodriguez
      "D. Martinez", // D. Martinez
      "A. Sant'Anna", // A. Sant'Anna
      "N. Cardozo", // N. Cardozo
      "D. Rodriguez", // D. Rodriguez
      "J. Gutierrez", // J. Gutierrez
      "G. Togni", // G. Togni
      "N. Fernandez", // N. Fernandez
      "C. Rius", // C. Rius
    ],null],
    9028: ["4-2-3-1", [
      "Basilio", // Basilio
      "Francisco Varela", // Francisco Varela
      "Rafa Lopez", // Rafa Lopez
      "Jorge Garcia", // Jorge Garcia
      "Iza Carcelen", // Iza Carcelen
      "Luso", // Luso
      "Oscar Valentin", // Oscar Valentin
      "Aitor Garcia", // Aitor Garcia
      "E. Zidane", // E. Zidane
      "Aitor Ruibal", // Aitor Ruibal
      "Toni Martinez", // Toni Martinez
    ],null],
    9078: ["4-2-3-1", [
      "Marafona", // Marafona
      "Fabrice N'Sakala", // Fabrice N'Sakala
      "Georgios Tzavellas", // Georgios Tzavellas
      "Fatih Aksoy", // Fatih Aksoy
      "Juanfran Moreno", // Juanfran Moreno
      "Leroy Fer", // Leroy Fer
      "Joao Novais", // Joao Novais
      "Junior Fernandes", // Junior Fernandes
      "Emre Akbaba", // Emre Akbaba
      "Efecan Karaca", // Efecan Karaca
      "Papiss Cisse", // Papiss Cisse
    ],null],
    9497: ["4-3-3", [
      "E. Arauz", // E. Arauz
      "H. Leanos", // H. Leanos
      "S. Echeverria", // S. Echeverria
      "D. Robles", // D. Robles
      "F. Supayabe", // F. Supayabe
      "A. Quiroga", // A. Quiroga
      "A. Melean", // A. Melean
      "D. Hoyos", // D. Hoyos
      "L. Hurtado", // L. Hurtado
      "Luis Leal", // Luis Leal
      "G. Peredo", // G. Peredo
    ],null],
    9693: ["4-3-3", [
      "Kang Hyeon Mu", // Kang Hyeon Mu
      "Kang Sang Woo", // Kang Sang Woo
      "A. Grant", // A. Grant
      "Ha Chang Rae", // Ha Chang Rae
      "Park Seung Wook", // Park Seung Wook
      "Kim Seung Dae", // Kim Seung Dae
      "Oberdan", // Oberdan
      "Jeong Jae Yong", // Jeong Jae Yong
      "Paik Sung Dong", // Paik Sung Dong
      "Leo Gamalho", // Leo Gamalho
      "Tiago Alves", // Tiago Alves
    ],null],
    9705: ["3-5-2", [
      "J. Golz", // J. Golz
      "J. Rios Alonso", // J. Rios Alonso
      "D. Heber", // D. Heber
      "F. Herzenbruch", // F. Herzenbruch
      "F. Bastians", // F. Bastians
      "C. Fandrich", // C. Fandrich
      "F. Gotze", // F. Gotze
      "V. Sapina", // V. Sapina
      "A. Wiegel", // A. Wiegel
      "R. Berlinski", // R. Berlinski
      "S. Engelmann", // S. Engelmann
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    9707: ["4-4-2", [
      "Michael Rensing", // Michael Rensing
      "Niko Gieelmann", // Niko Gieelmann
      "Andre Hoffmann", // Andre Hoffmann
      "Marcin Kaminski", // Marcin Kaminski
      "Matthias Zimmermann", // Matthias Zimmermann
      "Robbie Kruse", // Robbie Kruse
      "Kaan Ayhan", // Kaan Ayhan
      "Alfredo Morales", // Alfredo Morales
      "Dodi Lukebakio", // Dodi Lukebakio
      "Rouwen Hennings", // Rouwen Hennings
      "Benito Raman", // Benito Raman
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    9720: ["3-4-3", [
      "E. Bush", // E. Bush
      "L. Ciman", // L. Ciman
      "R. Fanni", // R. Fanni
      "K. Miller", // K. Miller
      "A. Oyongo", // A. Oyongo
      "V. Wanyama", // V. Wanyama
      "B. Dzemaili", // B. Dzemaili
      "B. Sagna", // B. Sagna
      "I. Piatti", // I. Piatti
      "D. Drogba", // D. Drogba
      "A. Silva", // A. Silva
    ],null],
    9723: ["4-3-3", [
      "S. Clark", // S. Clark
      "C. Bravo", // C. Bravo
      "S. Taylor", // S. Taylor
      "L. Mabiala", // L. Mabiala
      "J. Moreira", // J. Moreira
      "Evander", // Evander
      "D. Chara", // D. Chara
      "N. Grabavoy", // N. Grabavoy
      "S. Blanco", // S. Blanco
      "B. Fernandez", // B. Fernandez
      "Y. Chara", // Y. Chara
    ],null],
    9726: ["4-3-3", [
      "S. Frei", // S. Frei
      "Nouhou", // Nouhou
      "Y. Gomez Andrade", // Y. Gomez Andrade
      "C. Marshall", // C. Marshall
      "K. Leerdam", // K. Leerdam
      "Joao Paulo", // Joao Paulo
      "O. Alonso", // O. Alonso
      "G. Pineda", // G. Pineda
      "Victor Rodriguez", // Victor Rodriguez
      "C. Dempsey", // C. Dempsey
      "C. Roldan", // C. Roldan
    ],null],
    9727: ["4-3-3", [
      "D. Ousted", // D. Ousted
      "A. Adnan", // A. Adnan
      "K. Waston", // K. Waston
      "E. Godoy", // E. Godoy
      "Bruno Gaspar", // Bruno Gaspar
      "Caio Alexandre", // Caio Alexandre
      "Janio Bikel", // Janio Bikel
      "Nosa", // Nosa
      "A. Davies", // A. Davies
      "F. Montero", // F. Montero
      "J. Gressel", // J. Gressel
    ],null],
    9739: ["4-3-3", [
      "J. Devecchi", // J. Devecchi
      "E. Insua", // E. Insua
      "J. Carli", // J. Carli
      "L. Galeano", // L. Galeano
      "E. Iniguez", // E. Iniguez
      "R. Martinez", // R. Martinez
      "L. Maciel", // L. Maciel
      "E. Videla", // E. Videla
      "F. Rodriguez Valla", // F. Rodriguez Valla
      "M. Cauteruccio", // M. Cauteruccio
      "M. Pisano", // M. Pisano
    ],null],
    9785: ["3-5-2", [
      "C. Lampe", // C. Lampe
      "B. Bianchi", // B. Bianchi
      "Y. Cabral", // Y. Cabral
      "G. Ortiz", // G. Ortiz
      "C. Villagra", // C. Villagra
      "A. Sanchez", // A. Sanchez
      "B. Kociubinski", // B. Kociubinski
      "J. Pereyra", // J. Pereyra
      "G. Toledo", // G. Toledo
      "J. Toledo", // J. Toledo
      "M. Alustiza", // M. Alustiza
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    9812: ["4-2-3-1", [
      "Paulo Gazzaniga", // Paulo Gazzaniga
      "Miguel Gutierrez", // Miguel Gutierrez
      "Daley Blind", // Daley Blind
      "Juanpe", // Juanpe
      "Arnau Martinez", // Arnau Martinez
      "Axel Witsel", // Axel Witsel
      "Aleix Garcia", // Aleix Garcia
      "Savinho", // Savinho
      "Thomas Lemar", // Thomas Lemar
      "Viktor Tsygankov", // Viktor Tsygankov
      "Cristhian Stuani", // Cristhian Stuani
    ],null],
    9865: ["4-4-2", [
      "J. Coppens", // J. Coppens
      "G. Cros", // G. Cros
      "N. Hammann", // N. Hammann
      "M. Sarr", // M. Sarr
      "F. Brugmann", // F. Brugmann
      "F. Tchenkoua", // F. Tchenkoua
      "J. Lohmannsroben", // J. Lohmannsroben
      "E. Zejnullahu", // E. Zejnullahu
      "M. Wolfram", // M. Wolfram
      "J. Gunther-Schmidt", // J. Gunther-Schmidt
      "P. Tietz", // P. Tietz
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    9902: ["4-4-2", [
      "L. Alvarez", // L. Alvarez
      "R. Ergas", // R. Ergas
      "M. Gianoli", // M. Gianoli
      "L. Correa", // L. Correa
      "B. Bentaberry", // B. Bentaberry
      "L. Onetto", // L. Onetto
      "R. Garcia", // R. Garcia
      "M. Estol", // M. Estol
      "A. Lima", // A. Lima
      "J. Ramis", // J. Ramis
      "B. D'Altoe", // B. D'Altoe
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    9966: ["4-3-3", [
      "Vladimir", // Vladimir
      "Igor", // Igor
      "Betao", // Betao
      "Ricardo Thalheimer", // Ricardo Thalheimer
      "Leo", // Leo
      "Douglas", // Douglas
      "Julinho Godinho", // Julinho Godinho
      "Pedro Castro", // Pedro Castro
      "Gustavo Ferrareis", // Gustavo Ferrareis
      "Brenner", // Brenner
      "Lourenco", // Lourenco
    ],["GK","LB","CB","CB","RB","CM","CM","CM","LW","ST","RW"]],
    9971: ["4-3-2-1", [
      "Luiz", // Luiz
      "Bruno Cortez", // Bruno Cortez
      "Sergio Escudero", // Sergio Escudero
      "Fabio Ferreira", // Fabio Ferreira
      "Eduardo", // Eduardo
      "Maylson", // Maylson
      "Serginho", // Serginho
      "Joao Vitor", // Joao Vitor
      "Everton", // Everton
      "Paulo Baier", // Paulo Baier
      "Lulinha", // Lulinha
    ],["GK","LB","CB","CB","RB","CM","DM","CM","AM","AM","ST"]],
    10060: ["4-2-3-1", [
      "A. Desabato", // A. Desabato
      "J. Diaz", // J. Diaz
      "F. Alvarez", // F. Alvarez
      "N. Ferreyra", // N. Ferreyra
      "B. Blasi", // B. Blasi
      "C. Arce", // C. Arce
      "A. Juarez", // A. Juarez
      "L. Colitto", // L. Colitto
      "I. Tapia", // I. Tapia
      "F. Mater", // F. Mater
      "C. Colman", // C. Colman
    ],null],
    10125: ["3-4-3", [
      "J. Orozco", // J. Orozco
      "D. Braghieri", // D. Braghieri
      "L. Jimenez", // L. Jimenez
      "J. Gandolfi", // J. Gandolfi
      "B. Angulo", // B. Angulo
      "D. Rodriguez", // D. Rodriguez
      "L. Miranda", // L. Miranda
      "M. Aguirregaray", // M. Aguirregaray
      "A. Hurtado", // A. Hurtado
      "A. Moreno", // A. Moreno
      "J. Iturbe", // J. Iturbe
    ],null],
    10144: ["4-4-2", [
      "A. Martin Arias", // A. Martin Arias
      "E. Wiemberg", // E. Wiemberg
      "S. Garcia", // S. Garcia
      "C. Vilches", // C. Vilches
      "Y. Andia", // Y. Andia
      "M. Barbieri", // M. Barbieri
      "M. Laba", // M. Laba
      "J. Leiva", // J. Leiva
      "Y. Leiva", // Y. Leiva
      "O. Rivero", // O. Rivero
      "L. Benegas", // L. Benegas
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    10311: ["4-3-3", [
      "J. Roca", // J. Roca
      "D. Mancilla", // D. Mancilla
      "L. Torrico", // L. Torrico
      "M. Cuellar", // M. Cuellar
      "O. Anez", // O. Anez
      "D. Navarro", // D. Navarro
      "A. Hinestroza", // A. Hinestroza
      "M. Quiroga", // M. Quiroga
      "P. Jimenez", // P. Jimenez
      "H. Reina", // H. Reina
      "E. Perez", // E. Perez
    ],null],
    10318: ["3-4-3", [
      "A. Zamudio", // A. Zamudio
      "V. Balta", // V. Balta
      "H. Kambou", // H. Kambou
      "J. Valoyes", // J. Valoyes
      "J. Reyes", // J. Reyes
      "A. Rojas", // A. Rojas
      "M. Benitez", // M. Benitez
      "C. Caraza", // C. Caraza
      "J. Bazan", // J. Bazan
      "C. Neumann", // C. Neumann
      "O. Barreto", // O. Barreto
    ],null],
    10374: ["3-5-2", [
      "S. Bertoli", // S. Bertoli
      "C. Quintana", // C. Quintana
      "R. Garcia Guerreno", // R. Garcia Guerreno
      "F. Mancinelli", // F. Mancinelli
      "M. Abero", // M. Abero
      "G. Espinoza", // G. Espinoza
      "D. Lemos", // D. Lemos
      "D. Miloc", // D. Miloc
      "C. Chimino", // C. Chimino
      "G. Vargas", // G. Vargas
      "J. Herrera", // J. Herrera
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    10388: ["4-3-3", [
      "N. Kristof", // N. Kristof
      "M. Neubauer", // M. Neubauer
      "F. Jakel", // F. Jakel
      "M. Correia", // M. Correia
      "H. Vandermersch", // H. Vandermersch
      "L. Durholtz", // L. Durholtz
      "T. Jacobsen", // T. Jacobsen
      "E. Dacaj", // E. Dacaj
      "J. Rochelt", // J. Rochelt
      "Koffi", // Koffi
      "M. Feil", // M. Feil
    ],null],
    10414: ["4-4-1-1", [
      "Mateusz Kochalski", // Mateusz Kochalski
      "Elvin Cafarquliyev", // Elvin Cafarquliyev
      "Bahlul Mustafazada", // Bahlul Mustafazada
      "Badavi Huseynov", // Badavi Huseynov
      "Abbas Huseynov", // Abbas Huseynov
      "Hamidou Keyta", // Hamidou Keyta
      "Marko Jankovic", // Marko Jankovic
      "Chriso", // Chriso
      "Kady Borges", // Kady Borges
      "Chumbinho", // Chumbinho
      "Nariman Akhundzada", // Nariman Akhundzada
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","AM","ST"]],
    10528: ["5-3-2", [
      "Dominique Youfeigane", // Dominique Youfeigane
      "Flory Yangao", // Flory Yangao
      "Hugo Gambor", // Hugo Gambor
      "Cedric Yambere", // Cedric Yambere
      "Manasse Enza-Yamissi", // Manasse Enza-Yamissi
      "Junior Sambia", // Junior Sambia
      "Tresor Toropite", // Tresor Toropite
      "Geoffrey Kondogbia", // Geoffrey Kondogbia
      "Badara Diomande", // Badara Diomande
      "Louis Mafouta", // Louis Mafouta
      "Goduine Koyalipou", // Goduine Koyalipou
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    10529: ["4-3-3", [
      "Dallas Jaye", // Dallas Jaye
      "Isiah Lagutang", // Isiah Lagutang
      "Travis Nicklaw", // Travis Nicklaw
      "Kyle Halehale", // Kyle Halehale
      "Nataniel Lee", // Nataniel Lee
      "John Matkin", // John Matkin
      "Jason Cunliffe", // Jason Cunliffe
      "Jonahan Romero", // Jonahan Romero
      "Alex Lee", // Alex Lee
      "Marcus Lopez", // Marcus Lopez
      "Edward Na", // Edward Na
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    10596: ["4-3-3", [
      "Jordan Etienne", // Jordan Etienne
      "Belony Dumas", // Belony Dumas
      "Cyril Kali", // Cyril Kali
      "Stephan Varsovie", // Stephan Varsovie
      "Fabien Fonrose", // Fabien Fonrose
      "Andre Richardson", // Andre Richardson
      "David Chevalier", // David Chevalier
      "Matteo Makhabe", // Matteo Makhabe
      "Jordan Alexandre", // Jordan Alexandre
      "Stanley Segarel", // Stanley Segarel
      "Wilfried Dalmat", // Wilfried Dalmat
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    10629: ["4-2-3-1", [
      "Jesus Fernandez", // Jesus Fernandez
      "Victor Diaz", // Victor Diaz
      "Albizua", // Albizua
      "G. Zuiverloon", // G. Zuiverloon
      "Bastos", // Bastos
      "Antonio Martinez", // Antonio Martinez
      "A. Moein", // A. Moein
      "E. Buendia", // E. Buendia
      "Yelko Pino", // Yelko Pino
      "Josep Sene", // Josep Sene
      "Guarrotxena", // Guarrotxena
    ],null],
    10678: ["4-3-3", [
      "B. Kamara", // B. Kamara
      "K. Boto", // K. Boto
      "J. Ruiz", // J. Ruiz
      "O. Kante", // O. Kante
      "E. Koffi", // E. Koffi
      "S. Beusnard", // S. Beusnard
      "Q. Daubin", // Q. Daubin
      "S. D'Almeida", // S. D'Almeida
      "M. Chahiri", // M. Chahiri
      "H. Saivet", // H. Saivet
      "M. Sylla", // M. Sylla
    ],null],
    10739: ["4-4-2", [
      "A. Blake", // A. Blake
      "K. Wagner", // K. Wagner
      "Steven Vitoria", // Steven Vitoria
      "Anderson Conceicao", // Anderson Conceicao
      "R. Gaddis", // R. Gaddis
      "D. Accam", // D. Accam
      "J. Martinez", // J. Martinez
      "Jamiro Monteiro", // Jamiro Monteiro
      "Ilsinho", // Ilsinho
      "M. Uhre", // M. Uhre
      "Fafa Picault", // Fafa Picault
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    11124: ["3-4-3", [
      "M. Banguera", // M. Banguera
      "A. Aguirre", // A. Aguirre
      "J. Jimenez", // J. Jimenez
      "E. Cabezas", // E. Cabezas
      "B. Rivera", // B. Rivera
      "D. Noboa", // D. Noboa
      "B. Ruiz", // B. Ruiz
      "W. Vargas", // W. Vargas
      "M. Caicedo", // M. Caicedo
      "A. Quinonez", // A. Quinonez
      "A. Casquete", // A. Casquete
    ],null],
    11139: ["3-5-2", [
      "G. Poluzzi", // G. Poluzzi
      "A. Masiello", // A. Masiello
      "A. Barison", // A. Barison
      "K. Vinetot", // K. Vinetot
      "T. D'Orazio", // T. D'Orazio
      "F. Tait", // F. Tait
      "D. Peeters", // D. Peeters
      "N. Siega", // N. Siega
      "F. De Col", // F. De Col
      "R. Odogwu", // R. Odogwu
      "S. Mazzocchi", // S. Mazzocchi
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    11143: ["4-2-3-1", [
      "T. Sorensen", // T. Sorensen
      "S. Jamieson", // S. Jamieson
      "Nuno Reis", // Nuno Reis
      "R. Windbichler", // R. Windbichler
      "N. Atkinson", // N. Atkinson
      "R. Griffiths", // R. Griffiths
      "T. Arslan", // T. Arslan
      "M. Leckie", // M. Leckie
      "R. Koren", // R. Koren
      "D. Duff", // D. Duff
      "David Villa", // David Villa
    ],null],
    11336: ["4-2-3-1", [
      "Matvey Safonov", // Matvey Safonov
      "Cristian Ramirez", // Cristian Ramirez
      "Aleksandr Martynovich", // Aleksandr Martynovich
      "Andreas Granqvist", // Andreas Granqvist
      "Sergey Petrov", // Sergey Petrov
      "Aleksandr Chernikov", // Aleksandr Chernikov
      "Yuriy Gazinskiy", // Yuriy Gazinskiy
      "Joaozinho", // Joaozinho
      "Eduard Spertsyan", // Eduard Spertsyan
      "Joao Batxi", // Joao Batxi
      "Wanderson", // Wanderson
    ],null],
    11420: ["4-4-2", [
      "Peter Gulacsi", // Peter Gulacsi
      "Marcel Halstenberg", // Marcel Halstenberg
      "Willi Orban", // Willi Orban
      "Lukas Klostermann", // Lukas Klostermann
      "Konrad Laimer", // Konrad Laimer
      "Emil Forsberg", // Emil Forsberg
      "Marcel Sabitzer", // Marcel Sabitzer
      "Kevin Kampl", // Kevin Kampl
      "Johan Bakayoko", // Johan Bakayoko
      "Timo Werner", // Timo Werner
      "Christopher Nkunku", // Christopher Nkunku
    ],["GK","LB","CB","CB","RB","LW","CM","CM","RW","ST","ST"]],
    11429: ["4-2-3-1", [
      "Okan Kocuk", // Okan Kocuk
      "Marc Bola", // Marc Bola
      "Rick van Drongelen", // Rick van Drongelen
      "Lubomir Satka", // Lubomir Satka
      "Zeki Yavru", // Zeki Yavru
      "Youssef Ait Bennasser", // Youssef Ait Bennasser
      "Olivier Ntcham", // Olivier Ntcham
      "Emre Kilinc", // Emre Kilinc
      "Carlo Holse", // Carlo Holse
      "Kingsley Schindler", // Kingsley Schindler
      "Marius Mouandilmadji", // Marius Mouandilmadji
    ],null],
    11487: ["3-5-2", [
      "Mackay", // Mackay
      "Kiko Olivas", // Kiko Olivas
      "Aleix Coch", // Aleix Coch
      "Jaime", // Jaime
      "P. Cornud", // P. Cornud
      "Antonio Hidalgo", // Antonio Hidalgo
      "Javi Hervas", // Javi Hervas
      "Angel Martinez", // Angel Martinez
      "Oscar Rubio", // Oscar Rubio
      "Guruzeta", // Guruzeta
      "Tamudo", // Tamudo
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    11505: ["4-1-2-1-2", [
      "Slawomir Abramowicz", // Slawomir Abramowicz
      "Bartlomiej Wdowik", // Bartlomiej Wdowik
      "Bernardo Vital", // Bernardo Vital
      "Mateusz Skrzypczak", // Mateusz Skrzypczak
      "Norbert Wojtuszek", // Norbert Wojtuszek
      "Taras Romanczuk", // Taras Romanczuk
      "Oskar Pietuszewski", // Oskar Pietuszewski
      "Alex Pozo", // Alex Pozo
      "Jesus Imaz", // Jesus Imaz
      "Afimico Pululu", // Afimico Pululu
      "Patryk Tuszynski", // Patryk Tuszynski
    ],["GK","LB","CB","CB","RB","DM","LW","RW","AM","ST","ST"]],
    11550: ["4-4-2", [
      "Sten Grytebust", // Sten Grytebust
      "Jacob Barrett Laursen", // Jacob Barrett Laursen
      "Kasper Larsen", // Kasper Larsen
      "Anders Moller Christensen", // Anders Moller Christensen
      "Mikkel Desler", // Mikkel Desler
      "Emil Larsen", // Emil Larsen
      "Jeppe Tverskov", // Jeppe Tverskov
      "Rasmus Falk", // Rasmus Falk
      "Yankuba Minteh", // Yankuba Minteh
      "Bashkim Kadrii", // Bashkim Kadrii
      "Anders Jacobsen", // Anders Jacobsen
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    11678: ["3-4-3", [
      "Eloy Room", // Eloy Room
      "Jurien Gaari", // Jurien Gaari
      "Armando Obispo", // Armando Obispo
      "Roshon van Eijma", // Roshon van Eijma
      "Sherel Floranus", // Sherel Floranus
      "Juninho Bacuna", // Juninho Bacuna
      "Leandro Bacuna", // Leandro Bacuna
      "Joshua Brenet", // Joshua Brenet
      "Kenji Gorre", // Kenji Gorre
      "Jurgen Locadia", // Jurgen Locadia
      "Brandley Kuwas", // Brandley Kuwas
    ],["GK","CB","CB","CB","LB","CM","CM","RB","LW","ST","RW"]],
    11706: ["4-2-3-1", [
      "Martin Jedlicka", // Martin Jedlicka
      "Merchas Doski", // Merchas Doski
      "Sampson Dweh", // Sampson Dweh
      "Vaclav Jemelka", // Vaclav Jemelka
      "Frantisek Rajtoral", // Frantisek Rajtoral
      "Lukas Kalvach", // Lukas Kalvach
      "Lukas Cerv", // Lukas Cerv
      "Cheick Souare", // Cheick Souare
      "Pavel Sulc", // Pavel Sulc
      "Amar Memic", // Amar Memic
      "Matej Vydra", // Matej Vydra
    ],null],
    11766: ["4-3-3", [
      "Sebastian Cutler", // Sebastian Cutler
      "Nicolas Cardona", // Nicolas Cardona
      "Rodolfo Sulia", // Rodolfo Sulia
      "Beto Ydrach", // Beto Ydrach
      "Colby Quinones", // Colby Quinones
      "Gerald Diaz", // Gerald Diaz
      "Juan O'Neill", // Juan O'Neill
      "Isaac Angking", // Isaac Angking
      "Darren Rios", // Darren Rios
      "Ricardo Rivera", // Ricardo Rivera
      "Jaden Servania", // Jaden Servania
    ],["GK","LB","CB","CB","RB","CM","CM","CM","LW","ST","RW"]],
    11808: ["5-3-2", [
      "Pedro Mateus", // Pedro Mateus
      "Nilton", // Nilton
      "Vava Pequeno", // Vava Pequeno
      "Chidinho", // Chidinho
      "Ricardo Fernandes", // Ricardo Fernandes
      "Rogerio Fernandes", // Rogerio Fernandes
      "Joel Neves", // Joel Neves
      "Tinho", // Tinho
      "Mauro Vihete", // Mauro Vihete
      "Adjeil Neves", // Adjeil Neves
      "Luis Leal", // Luis Leal
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    11880: ["3-5-2", [
      "S. Pontdeme", // S. Pontdeme
      "T. Jaques", // T. Jaques
      "G. Dequaire", // G. Dequaire
      "M. Derrien", // M. Derrien
      "J. Crillon", // J. Crillon
      "M. Edjouma", // M. Edjouma
      "J. Beaulieu", // J. Beaulieu
      "R. Padovani", // R. Padovani
      "A. Soubervie", // A. Soubervie
      "J. Tallo", // J. Tallo
      "J. Correa", // J. Correa
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    12011: ["3-4-3", [
      "P. Gallese", // P. Gallese
      "Antonio Carlos", // Antonio Carlos
      "L. Sane", // L. Sane
      "J. Spector", // J. Spector
      "E. Mas", // E. Mas
      "Junior Urso", // Junior Urso
      "M. Pereyra", // M. Pereyra
      "Rafael Ramos", // Rafael Ramos
      "Nani", // Nani
      "Alexandre Pato", // Alexandre Pato
      "M. Ojeda", // M. Ojeda
    ],null],
    12124: ["3-3-3-1", [
      "Mukhammedzhan Seysen", // Mukhammedzhan Seysen
      "Kipras Kazukolovas", // Kipras Kazukolovas
      "Marin Anicic", // Marin Anicic
      "Danylo Beskorovaynyi", // Danylo Beskorovaynyi
      "Georgiy Zhukov", // Georgiy Zhukov
      "Dusan Jovancic", // Dusan Jovancic
      "Ivan Basic", // Ivan Basic
      "Driton Camaj", // Driton Camaj
      "Nazmi Gripshi", // Nazmi Gripshi
      "Pedro Henrique", // Pedro Henrique
      "Djordje Despotovic", // Djordje Despotovic
    ],null],
    12215: ["4-2-3-1", [
      "Marco Pereira", // Marco Pereira
      "Zaidu Sanusi", // Zaidu Sanusi
      "Fabio Cardoso", // Fabio Cardoso
      "Sidney Lima", // Sidney Lima
      "Pierre Sagna", // Pierre Sagna
      "Anderson Carvalho", // Anderson Carvalho
      "Hidemasa Morita", // Hidemasa Morita
      "Gabriel Silva", // Gabriel Silva
      "Lincoln", // Lincoln
      "Carlos Junior", // Carlos Junior
      "Thiago Santana", // Thiago Santana
    ],null],
    12216: ["3-4-3", [
      "Vagner", // Vagner
      "Diego Carlos", // Diego Carlos
      "Mexer", // Mexer
      "Yohan Tavares", // Yohan Tavares
      "Tiago Araujo", // Tiago Araujo
      "Mateus Fernandes", // Mateus Fernandes
      "Diogo Amado", // Diogo Amado
      "Goncalo Esteves", // Goncalo Esteves
      "Seba", // Seba
      "Kleber", // Kleber
      "Romario Baro", // Romario Baro
    ],["GK","CB","CB","CB","LB","CM","CM","RB","LW","ST","RW"]],
    12587: ["4-3-3", [
      "Santamaria", // Santamaria
      "Lasure", // Lasure
      "Etxeita", // Etxeita
      "Manu Hernando", // Manu Hernando
      "Alvaro Nunez", // Alvaro Nunez
      "Mikel San Jose", // Mikel San Jose
      "Erik Moran", // Erik Moran
      "Eraso", // Eraso
      "Jon Morcillo", // Jon Morcillo
      "Guruzeta", // Guruzeta
      "Josue Dorrio", // Josue Dorrio
    ],null],
    12597: ["4-2-3-1", [
      "Caro", // Caro
      "Fran Garcia", // Fran Garcia
      "Miguel Rubio", // Miguel Rubio
      "Cordoba", // Cordoba
      "Alvaro Rodriguez", // Alvaro Rodriguez
      "Elgezabal", // Elgezabal
      "Andy", // Andy
      "Saul Berjon", // Saul Berjon
      "Riki", // Riki
      "Curro Sanchez", // Curro Sanchez
      "Fer Nino", // Fer Nino
    ],null],
    12698: ["4-2-3-1", [
      "Luiz Junior", // Luiz Junior
      "Francisco Moura", // Francisco Moura
      "Riccieli", // Riccieli
      "Justin de Haas", // Justin de Haas
      "Rodrigo Pinheiro", // Rodrigo Pinheiro
      "Manuel Ugarte", // Manuel Ugarte
      "Zaydou Youssouf", // Zaydou Youssouf
      "Pedro Goncalves", // Pedro Goncalves
      "Gustavo Sa", // Gustavo Sa
      "Gil Dias", // Gil Dias
      "Simon Banza", // Simon Banza
    ],null],
    12705: ["4-3-3", [
      "Ricardo Nunes", // Ricardo Nunes
      "Djavan", // Djavan
      "Nikola Maras", // Nikola Maras
      "Steven Vitoria", // Steven Vitoria
      "Paulinho", // Paulinho
      "Pedro Tiba", // Pedro Tiba
      "Dario Essugo", // Dario Essugo
      "Stephen Eustaquio", // Stephen Eustaquio
      "Davidson", // Davidson
      "William", // William
      "Perdigao", // Perdigao
    ],null],
    12706: ["4-3-3", [
      "Claudio Ramos", // Claudio Ramos
      "Joaozinho", // Joaozinho
      "Ricardo Costa", // Ricardo Costa
      "Yohan Tavares", // Yohan Tavares
      "David Bruno", // David Bruno
      "Helder Tavares", // Helder Tavares
      "Pepelu", // Pepelu
      "Joao Pedro", // Joao Pedro
      "Miguel Cardoso", // Miguel Cardoso
      "Tomane", // Tomane
      "Jhon Murillo", // Jhon Murillo
    ],null],
    13033: ["4-3-3", [
      "J. Rinne", // J. Rinne
      "S. Al Dossari", // S. Al Dossari
      "Fran Velez", // Fran Velez
      "Joao Guilherme", // Joao Guilherme
      "M. Aguirregaray", // M. Aguirregaray
      "Petros", // Petros
      "Sandro Manoel", // Sandro Manoel
      "A. Al Hassan", // A. Al Hassan
      "Cristian Tello", // Cristian Tello
      "Djaniny", // Djaniny
      "Ukra", // Ukra
    ],null],
    13143: ["4-2-2-2", [
      "Agenor", // Agenor
      "Diego", // Diego
      "Douglas Silva", // Douglas Silva
      "Guti", // Guti
      "Mario Sergio", // Mario Sergio
      "Danrlei", // Danrlei
      "Anselmo", // Anselmo
      "Marcelinho Paraiba", // Marcelinho Paraiba
      "Willian Popp", // Willian Popp
      "Kempes", // Kempes
      "Giva", // Giva
    ],["GK","LB","CB","CB","RB","CM","CM","AM","AM","ST","ST"]],
    13294: ["3-4-1-2", [
      "Nikolas Polster", // Nikolas Polster
      "Chibuike Nwaiwu", // Chibuike Nwaiwu
      "Dominik Baumgartner", // Dominik Baumgartner
      "Nicolas Wimmer", // Nicolas Wimmer
      "Rene Renner", // Rene Renner
      "Simon Piesinger", // Simon Piesinger
      "Alessandro Schopf", // Alessandro Schopf
      "Boris Matic", // Boris Matic
      "Dejan Zukic", // Dejan Zukic
      "Anderson Niangbo", // Anderson Niangbo
      "Markus Pink", // Markus Pink
    ],["GK","CB","CB","CB","LB","DM","CM","RB","AM","ST","ST"]],
    13450: ["4-3-3", [
      "D. Roef", // D. Roef
      "E. Demir", // E. Demir
      "Buatu", // Buatu
      "Hugo Sousa", // Hugo Sousa
      "L. Jans", // L. Jans
      "J. Michel", // J. Michel
      "I. Seck", // I. Seck
      "D. Bizimana", // D. Bizimana
      "S. Langil", // S. Langil
      "Amido Balde", // Amido Balde
      "T. Dierckx", // T. Dierckx
    ],null],
    13481: ["4-2-3-1", [
      "G. Schiavone", // G. Schiavone
      "N. Cova", // N. Cova
      "A. Ferro", // A. Ferro
      "J. Fuentes", // J. Fuentes
      "J. Vargas", // J. Vargas
      "C. Larotonda", // C. Larotonda
      "L. Gonzalez", // L. Gonzalez
      "F. Vargas", // F. Vargas
      "J. Moreno", // J. Moreno
      "J. Mancin", // J. Mancin
      "J. Acevedo", // J. Acevedo
    ],null],
    13582: ["4-3-3", [
      "Shamal George", // Shamal George
      "Marcus Bredas", // Marcus Bredas
      "Eustace Marshall", // Eustace Marshall
      "Mosiah Bonney", // Mosiah Bonney
      "Nick Anthony", // Nick Anthony
      "Briel Thomas", // Briel Thomas
      "Fitz Jolly", // Fitz Jolly
      "Malachai Bonney", // Malachai Bonney
      "Troy Jules", // Troy Jules
      "Travist Joseph", // Travist Joseph
      "Audel Laville", // Audel Laville
    ],null],
    13584: ["4-4-2", [
      "Lemus Christopher", // Lemus Christopher
      "Tristan Marshall", // Tristan Marshall
      "Nigel Charles", // Nigel Charles
      "Kirtney Franklyn", // Kirtney Franklyn
      "Malcolm Stewart", // Malcolm Stewart
      "Kyle Edwards", // Kyle Edwards
      "Diel Spring", // Diel Spring
      "Jahva Audain", // Jahva Audain
      "Addeen Charles", // Addeen Charles
      "Cornelius Stewart", // Cornelius Stewart
      "Gavin James", // Gavin James
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    13696: ["4-4-2", [
      "L. Thomas", // L. Thomas
      "Raul Llorente", // Raul Llorente
      "Marcelo", // Marcelo
      "R. Williams", // R. Williams
      "J. Risdon", // J. Risdon
      "R. Majewski", // R. Majewski
      "K. Baccus", // K. Baccus
      "R. Bonevacia", // R. Bonevacia
      "Cejudo", // Cejudo
      "Oriol Riera", // Oriol Riera
      "F. Piovaccari", // F. Piovaccari
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    14561: ["4-3-3", [
      "Shuo-Che Tsai", // Shuo-Che Tsai
      "Christopher Tiao", // Christopher Tiao
      "Ting-Yang Chen", // Ting-Yang Chen
      "Ruei Wang", // Ruei Wang
      "Meng-Hsin Liang", // Meng-Hsin Liang
      "Po-Liang Chen", // Po-Liang Chen
      "Shao-Chieh Tu", // Shao-Chieh Tu
      "Chun-Ching Wu", // Chun-Ching Wu
      "Ming-Wei Lin", // Ming-Wei Lin
      "Ange Kouame", // Ange Kouame
      "Hao-Wei Chen", // Hao-Wei Chen
    ],null],
    15515: ["3-4-3", [
      "Yan Junling", // Yan Junling
      "Jiang Guangtai", // Jiang Guangtai
      "Zhang Linpeng", // Zhang Linpeng
      "Shi Ke", // Shi Ke
      "Yu Hai", // Yu Hai
      "Cai Huikang", // Cai Huikang
      "A. Mooy", // A. Mooy
      "Wang Shenchao", // Wang Shenchao
      "Lu Wenjun", // Lu Wenjun
      "Lucas Joao", // Lucas Joao
      "Hulk", // Hulk
    ],null],
    15784: ["4-3-3", [
      "Ignacio de Arruabarrena", // Ignacio de Arruabarrena
      "Quaresma", // Quaresma
      "Joao Basso", // Joao Basso
      "Hugo Basto", // Hugo Basto
      "Tiago Esgaio", // Tiago Esgaio
      "David Simao", // David Simao
      "Nuno Coelho", // Nuno Coelho
      "Morlaye Sylla", // Morlaye Sylla
      "Cristo", // Cristo
      "Rafa Mujica", // Rafa Mujica
      "Jason Remeseiro", // Jason Remeseiro
    ],null],
    16721: ["3-4-2-1", [
      "Bradley Banda", // Bradley Banda
      "Louie Annesley", // Louie Annesley
      "Bernardo Lopes", // Bernardo Lopes
      "Aymen Mouelhi", // Aymen Mouelhi
      "Ethan Britto", // Ethan Britto
      "Dan Bent", // Dan Bent
      "Graeme Torrilla", // Graeme Torrilla
      "Kian Ronan", // Kian Ronan
      "Liam Walker", // Liam Walker
      "Jamie Coombes", // Jamie Coombes
      "Tjay De Barr", // Tjay De Barr
    ],null],
    17086: ["3-4-3", [
      "M. Ramirez", // M. Ramirez
      "R. Schunke", // R. Schunke
      "M. Carabajal", // M. Carabajal
      "A. Garcia Basso", // A. Garcia Basso
      "B. Caicedo", // B. Caicedo
      "C. Pellerano", // C. Pellerano
      "L. Faravelli", // L. Faravelli
      "M. Fernandez", // M. Fernandez
      "F. Guerrero", // F. Guerrero
      "L. Diaz", // L. Diaz
      "A. Preciado", // A. Preciado
    ],null],
    17090: ["4-3-3", [
      "C. Olses", // C. Olses
      "Y. Cumana", // Y. Cumana
      "F. La Mantia", // F. La Mantia
      "H. Pernia", // H. Pernia
      "K. Silva", // K. Silva
      "F. Pol", // F. Pol
      "A. Flores", // A. Flores
      "R. Lucena", // R. Lucena
      "D. Gonzalez", // D. Gonzalez
      "A. Ocanto", // A. Ocanto
      "D. Cure", // D. Cure
    ],null],
    17176: ["4-3-3", [
      "A. Pabon", // A. Pabon
      "R. Zambrano", // R. Zambrano
      "D. Villalba", // D. Villalba
      "D. Quilumba", // D. Quilumba
      "F. Carabali", // F. Carabali
      "J. Nazareno", // J. Nazareno
      "J. Estacio", // J. Estacio
      "A. Zambrano", // A. Zambrano
      "B. Delgado", // B. Delgado
      "S. Giordana", // S. Giordana
      "M. Alonso", // M. Alonso
    ],null],
    17362: ["5-4-1", [
      "D. St. Clair", // D. St. Clair
      "K. Lawrence", // K. Lawrence
      "I. Opara", // I. Opara
      "B. Dibassy", // B. Dibassy
      "F. Calvo", // F. Calvo
      "R. Metanire", // R. Metanire
      "F. Fragapane", // F. Fragapane
      "Ibson", // Ibson
      "J. Gonzalez", // J. Gonzalez
      "R. Lod", // R. Lod
      "T. Pukki", // T. Pukki
    ],null],
    17491: ["4-2-3-1", [
      "F. Giefer", // F. Giefer
      "J. Diaz", // J. Diaz
      "S. Neumann", // S. Neumann
      "S. Schuppan", // S. Schuppan
      "S. Traut", // S. Traut
      "A. Lagos", // A. Lagos
      "D. Hagele", // D. Hagele
      "N. Daghfous", // N. Daghfous
      "D. Kopacz", // D. Kopacz
      "P. Gobel", // P. Gobel
      "E. Soriano", // E. Soriano
    ],null],
    17492: ["3-4-2-1", [
      "S. Mielitz", // S. Mielitz
      "L. Dietz", // L. Dietz
      "D. Buballa", // D. Buballa
      "M. Schultz", // M. Schultz
      "F. Holthaus", // F. Holthaus
      "J. Lorch", // J. Lorch
      "B. Henning", // B. Henning
      "P. Koronkiewicz", // P. Koronkiewicz
      "M. Wunderlich", // M. Wunderlich
      "F. Palacios Martinez", // F. Palacios Martinez
      "A. Bunjaku", // A. Bunjaku
    ],null],
    17530: ["3-5-2", [
      "Ionut Radu", // Ionut Radu
      "Mattia Caldara", // Mattia Caldara
      "Jay Idzes", // Jay Idzes
      "Pietro Ceccaroni", // Pietro Ceccaroni
      "Ridgeciano Haps", // Ridgeciano Haps
      "Gianluca Busio", // Gianluca Busio
      "Ethan Ampadu", // Ethan Ampadu
      "Mikael Egill Ellertsson", // Mikael Egill Ellertsson
      "Pasquale Mazzocchi", // Pasquale Mazzocchi
      "David Okereke", // David Okereke
      "Thomas Henry", // Thomas Henry
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    17534: ["4-2-3-1", [
      "Ivan Cuellar", // Ivan Cuellar
      "Diego Rico", // Diego Rico
      "Dimitrios Siovas", // Dimitrios Siovas
      "Unai Bustinza", // Unai Bustinza
      "Joseba Zaldua", // Joseba Zaldua
      "Ruben Perez", // Ruben Perez
      "Javi Eraso", // Javi Eraso
      "Yan Diomande", // Yan Diomande
      "Oscar Rodriguez", // Oscar Rodriguez
      "Nabil El Zhar", // Nabil El Zhar
      "Youssef En-Nesyri", // Youssef En-Nesyri
    ],null],
    17544: ["4-3-3", [
      "J. Butez", // J. Butez
      "O. Wijndal", // O. Wijndal
      "T. Alderweireld", // T. Alderweireld
      "J. Van Damme", // J. Van Damme
      "Aurelio Buta", // Aurelio Buta
      "A. De Sart", // A. De Sart
      "F. Haroun", // F. Haroun
      "P. Gerkens", // P. Gerkens
      "C. Ejuke", // C. Ejuke
      "D. Mbokani", // D. Mbokani
      "Ivo Rodrigues", // Ivo Rodrigues
    ],null],
    17606: ["3-4-3", [
      "S. Johnson", // S. Johnson
      "Thiago Martins", // Thiago Martins
      "A. Callens", // A. Callens
      "M. Chanot", // M. Chanot
      "Angelino", // Angelino
      "A. Ring", // A. Ring
      "A. Pirlo", // A. Pirlo
      "Iraola", // Iraola
      "Thiago Andrade", // Thiago Andrade
      "David Villa", // David Villa
      "I. Tajouri-Shradi", // I. Tajouri-Shradi
    ],null],
    17851: ["4-2-3-1", [
      "H. Gonzalez", // H. Gonzalez
      "M. Olivera", // M. Olivera
      "Pol Garcia", // Pol Garcia
      "G. Velazquez", // G. Velazquez
      "P. Aguilar", // P. Aguilar
      "J. Intriago", // J. Intriago
      "A. Iniestra", // A. Iniestra
      "Fernandinho", // Fernandinho
      "M. Fabian", // M. Fabian
      "M. Fernandez", // M. Fernandez
      "F. Castillo", // F. Castillo
    ],null],
    17997: ["4-3-3", [
      "P. Gill", // P. Gill
      "J. Carneiro", // J. Carneiro
      "M. Leskovic", // M. Leskovic
      "E. Sipovic", // E. Sipovic
      "S. Singh", // S. Singh
      "Puitea", // Puitea
      "I. Kaliuzhnyi", // I. Kaliuzhnyi
      "A. Adhikari", // A. Adhikari
      "A. Luna", // A. Luna
      "Alvaro Vazquez", // Alvaro Vazquez
      "J. Pereyra Diaz", // J. Pereyra Diaz
    ],null],
    17998: ["4-3-3", [
      "A. Singh", // A. Singh
      "J. Lalrinzuala", // J. Lalrinzuala
      "Hector Rodas", // Hector Rodas
      "M. Fall", // M. Fall
      "L. Renthlei", // L. Renthlei
      "Javi Hernandez", // Javi Hernandez
      "A. Jahouh", // A. Jahouh
      "Puitea", // Puitea
      "Victor Rodriguez", // Victor Rodriguez
      "Pedro Martin", // Pedro Martin
      "Aridai", // Aridai
    ],null],
    18000: ["3-5-2", [
      "V. Kaith", // V. Kaith
      "F. Diagne", // F. Diagne
      "S. Damjanovic", // S. Damjanovic
      "V. Hakhamaneshi", // V. Hakhamaneshi
      "N. Das", // N. Das
      "C. Battocchio", // C. Battocchio
      "G. Singh", // G. Singh
      "J. Duker", // J. Duker
      "M. Rafique", // M. Rafique
      "K. Karikari", // K. Karikari
      "P. Sliskovic", // P. Sliskovic
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    18002: ["4-2-3-1", [
      "P. Lachenpa", // P. Lachenpa
      "A. Mishra", // A. Mishra
      "M. Fall", // M. Fall
      "R. Griffiths", // R. Griffiths
      "R. Bheke", // R. Bheke
      "A. Jahouh", // A. Jahouh
      "Apuia", // Apuia
      "B. Inman", // B. Inman
      "G. Stewart", // G. Stewart
      "L. Chhangte", // L. Chhangte
      "Angulo", // Angulo
    ],null],
    18003: ["4-3-3", [
      "D. Singh Moirangthem", // D. Singh Moirangthem
      "S. Gama", // S. Gama
      "Marc Valiente", // Marc Valiente
      "Odei", // Odei
      "S. Fernandes", // S. Fernandes
      "Edu Bedia", // Edu Bedia
      "C. McHugh", // C. McHugh
      "R. Fernandes", // R. Fernandes
      "Victor Rodriguez", // Victor Rodriguez
      "Alvaro Vazquez", // Alvaro Vazquez
      "U. Singh", // U. Singh
    ],null],
    18004: ["4-1-2-1-2", [
      "A. Bhattacharya", // A. Bhattacharya
      "T. Singh", // T. Singh
      "Hernan", // Hernan
      "Y. Hamed", // Y. Hamed
      "P. Lakra", // P. Lakra
      "M. Bemammer", // M. Bemammer
      "R. Philippoteaux", // R. Philippoteaux
      "P. Gogoi", // P. Gogoi
      "Nestor Albiach", // Nestor Albiach
      "Ibson Melo", // Ibson Melo
      "D. Brown", // D. Brown
    ],["GK","LB","CB","CB","RB","DM","LW","RW","AM","ST","ST"]],
    18066: ["4-2-3-1", [
      "F. Escales", // F. Escales
      "M. Bastian", // M. Bastian
      "K. Mouanga", // K. Mouanga
      "G. Jean", // G. Jean
      "F. Lajugie", // F. Lajugie
      "A. Kashi", // A. Kashi
      "V. Pajot", // V. Pajot
      "S. Shamal", // S. Shamal
      "M. Adeline", // M. Adeline
      "K. Testud", // K. Testud
      "J. Kodjia", // J. Kodjia
    ],null],
    18243: ["4-3-3", [
      "Jariel Gabriel", // Jariel Gabriel
      "Jovani Anthony", // Jovani Anthony
      "Rick De Punder", // Rick De Punder
      "Djai Essed", // Djai Essed
      "Daniel Lange", // Daniel Lange
      "Raymond Wolff", // Raymond Wolff
      "Andre Knol", // Andre Knol
      "Brandon Potmis", // Brandon Potmis
      "Chovanie Amatkarijo", // Chovanie Amatkarijo
      "Stanlei Ferdinand", // Stanlei Ferdinand
      "Yannick Dinane", // Yannick Dinane
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    18267: ["3-4-3", [
      "P. Tyton", // P. Tyton
      "M. Miazga", // M. Miazga
      "K. Waston", // K. Waston
      "M. van der Werff", // M. van der Werff
      "R. Matarrita", // R. Matarrita
      "O. Nwobodo", // O. Nwobodo
      "K. Mokotjo", // K. Mokotjo
      "S. Arias", // S. Arias
      "A. Boupendza", // A. Boupendza
      "J. Locadia", // J. Locadia
      "F. Valot", // F. Valot
    ],null],
    18272: ["4-3-3", [
      "Arijanet Muric", // Arijanet Muric
      "Dion Gallapeni", // Dion Gallapeni
      "Amir Rrahmani", // Amir Rrahmani
      "Lumbardh Dellova", // Lumbardh Dellova
      "Mergim Vojvoda", // Mergim Vojvoda
      "Elvis Rexhbecaj", // Elvis Rexhbecaj
      "Leon Avdullahu", // Leon Avdullahu
      "Valon Berisha", // Valon Berisha
      "Florent Muslija", // Florent Muslija
      "Fisnik Asllani", // Fisnik Asllani
      "Milot Rashica", // Milot Rashica
    ],null],
    18418: ["4-2-3-1", [
      "R. Gudino", // R. Gudino
      "G. Garza", // G. Garza
      "L. Gonzalez Pirez", // L. Gonzalez Pirez
      "A. Franco", // A. Franco
      "B. Lennon", // B. Lennon
      "C. Carmona", // C. Carmona
      "D. Nagbe", // D. Nagbe
      "E. Barco", // E. Barco
      "M. Almiron", // M. Almiron
      "Luiz Araujo", // Luiz Araujo
      "J. Martinez", // J. Martinez
    ],null],
    18439: ["4-3-3", [
      "J. Pucheta", // J. Pucheta
      "F. Mora", // F. Mora
      "D. Schmidt", // D. Schmidt
      "M. Cortave", // M. Cortave
      "B. Hernandez", // B. Hernandez
      "R. Calderon", // R. Calderon
      "R. Garces", // R. Garces
      "F. Zambrano", // F. Zambrano
      "A. Rodriguez", // A. Rodriguez
      "J. Santacruz", // J. Santacruz
      "P. Mancilla", // P. Mancilla
    ],null],
    18741: ["4-4-2", [
      "D. Batz", // D. Batz
      "C. Rizzuto", // C. Rizzuto
      "B. Uaferro", // B. Uaferro
      "M. Zeitz", // M. Zeitz
      "D. Ernst", // D. Ernst
      "K. Rabihic", // K. Rabihic
      "D. Gnaase", // D. Gnaase
      "R. Neudecker", // R. Neudecker
      "R. Scheu", // R. Scheu
      "S. Jacob", // S. Jacob
      "P. Schmidt", // P. Schmidt
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    18851: ["4-2-3-1", [
      "G. Singh Sandhu", // G. Singh Sandhu
      "R. Singh", // R. Singh
      "Alan Costa", // Alan Costa
      "S. Damjanovic", // S. Damjanovic
      "P. Das", // P. Das
      "Bruno Ramires", // Bruno Ramires
      "S. Wangjam", // S. Wangjam
      "H. Narzary", // H. Narzary
      "Javi Hernandez", // Javi Hernandez
      "R. Williams", // R. Williams
      "R. Krishna", // R. Krishna
    ],null],
    18894: ["4-2-2-2", [
      "K. Limbu", // K. Limbu
      "M. Salah", // M. Salah
      "M. Assisi", // M. Assisi
      "N. Prabhu", // N. Prabhu
      "K. Lhungdim", // K. Lhungdim
      "S. Kynshi", // S. Kynshi
      "A. Singh Kiyam", // A. Singh Kiyam
      "Juan Mera", // Juan Mera
      "M. Talal", // M. Talal
      "L. Majcen", // L. Majcen
      "W. Jordan", // W. Jordan
    ],["GK","LB","CB","CB","RB","DM","CM","AM","AM","ST","ST"]],
    18986: ["4-4-2", [
      "J. Willis", // J. Willis
      "D. Lovitz", // D. Lovitz
      "W. Zimmerman", // W. Zimmerman
      "D. Romney", // D. Romney
      "S. Moore", // S. Moore
      "Fafa Picault", // Fafa Picault
      "S. Davis", // S. Davis
      "M. LaGrassa", // M. LaGrassa
      "A. Muyl", // A. Muyl
      "J. Cadiz", // J. Cadiz
      "S. Surridge", // S. Surridge
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    18995: ["4-3-3", [
      "L. Romero", // L. Romero
      "J. Granados", // J. Granados
      "C. Rivero", // C. Rivero
      "E. Peraza", // E. Peraza
      "K. Silva", // K. Silva
      "J. Cedeno", // J. Cedeno
      "G. Zuma", // G. Zuma
      "J. Meza", // J. Meza
      "D. Perez", // D. Perez
      "L. Hernandez", // L. Hernandez
      "A. Montero", // A. Montero
    ],null],
    19001: ["3-3-3-1", [
      "T. Masuda", // T. Masuda
      "J. Buijs", // J. Buijs
      "Choi Kyu Baek", // Choi Kyu Baek
      "R. Takasugi", // R. Takasugi
      "S. Nakahara", // S. Nakahara
      "Y. Shimada", // Y. Shimada
      "M. Kurogi", // M. Kurogi
      "H. Onaga", // H. Onaga
      "S. Kono", // S. Kono
      "R. Iio", // R. Iio
      "Jairo Morillas", // Jairo Morillas
    ],null],
    19246: ["4-1-2-1-2", [
      "Krisjanis Zviedris", // Krisjanis Zviedris
      "Joel Bopesu", // Joel Bopesu
      "Mouhamed El Bachir Ngom", // Mouhamed El Bachir Ngom
      "Antonijs Cernomordijs", // Antonijs Cernomordijs
      "Raivis Jurkovskis", // Raivis Jurkovskis
      "Orlando Galo", // Orlando Galo
      "Ousseynou Niang", // Ousseynou Niang
      "Pedrinho", // Pedrinho
      "Vladlen Yurchenko", // Vladlen Yurchenko
      "Oleksandr Filippov", // Oleksandr Filippov
      "Anthony Contreras", // Anthony Contreras
    ],["GK","LB","CB","CB","RB","DM","LW","CM","AM","ST","ST"]],
    19262: ["4-3-3", [
      "M. Oxley", // M. Oxley
      "L. Gibson", // L. Gibson
      "J. Mattock", // J. Mattock
      "R. McDonald", // R. McDonald
      "K. Ramsay", // K. Ramsay
      "A. Pattison", // A. Pattison
      "L. Sutton", // L. Sutton
      "J. Falkingham", // J. Falkingham
      "D. Grant", // D. Grant
      "L. Armstrong", // L. Armstrong
      "G. Thomson", // G. Thomson
    ],null],
    19314: ["5-3-2", [
      "Rugenio Josephia", // Rugenio Josephia
      "Rachid Trenidad", // Rachid Trenidad
      "Igmard Gijsbertha", // Igmard Gijsbertha
      "Keanu Hunt", // Keanu Hunt
      "Joelsten Koeks", // Joelsten Koeks
      "Robert Frans", // Robert Frans
      "Yurick Seinpaal", // Yurick Seinpaal
      "Marnix Eustachia", // Marnix Eustachia
      "Jermaine Windster", // Jermaine Windster
      "Guillermo Montero", // Guillermo Montero
      "Quincy Hoeve", // Quincy Hoeve
    ],["GK", "DEF", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD"]],
    19340: ["4-2-3-1", [
      "A. Federici", // A. Federici
      "J. Meredith", // J. Meredith
      "A. Jovanovic", // A. Jovanovic
      "A. Susnjar", // A. Susnjar
      "I. Franjic", // I. Franjic
      "L. Rose", // L. Rose
      "J. Hollman", // J. Hollman
      "D. De Silva", // D. De Silva
      "U. Davila", // U. Davila
      "C. Noone", // C. Noone
      "V. Germain", // V. Germain
    ],null],
    19425: ["4-3-3", [
      "P. Galindo", // P. Galindo
      "J. Flores", // J. Flores
      "M. Enoumba", // M. Enoumba
      "H. Cummings", // H. Cummings
      "D. Valda", // D. Valda
      "A. Chumacero", // A. Chumacero
      "C. Machado", // C. Machado
      "F. Saucedo", // F. Saucedo
      "R. Ramallo", // R. Ramallo
      "Rafael Silva", // Rafael Silva
      "G. Cristaldo", // G. Cristaldo
    ],null],
    20070: ["5-3-2", [
      "Gunay Guvenc", // Gunay Guvenc
      "Mustafa Eskihellac", // Mustafa Eskihellac
      "Papy Djilobodji", // Papy Djilobodji
      "Alin Tosca", // Alin Tosca
      "Nicolas N'Koulou", // Nicolas N'Koulou
      "Deian Sorescu", // Deian Sorescu
      "Furkan Soyalp", // Furkan Soyalp
      "Badou Ndiaye", // Badou Ndiaye
      "Drissa Camara", // Drissa Camara
      "Muhammet Demir", // Muhammet Demir
      "Mohamed Bayo", // Mohamed Bayo
    ],["GK","LB","CB","CB","CB","RB","CM","DM","CM","ST","ST"]],
    20179: ["4-3-3", [
      "Dani Martin", // Dani Martin
      "Diego Pampin", // Diego Pampin
      "Mika Marmol", // Mika Marmol
      "Jose Marsa", // Jose Marsa
      "Alex Petxa", // Alex Petxa
      "Ivan Gil", // Ivan Gil
      "Sergi Samper", // Sergi Samper
      "Sergio Molina", // Sergio Molina
      "C. Albanis", // C. Albanis
      "Pablo Moreno", // Pablo Moreno
      "Iker Benito", // Iker Benito
    ],null],
    20232: ["3-5-2", [
      "L. Robles", // L. Robles
      "L. Gonzalez Pirez", // L. Gonzalez Pirez
      "N. Figal", // N. Figal
      "S. Kryvtsov", // S. Kryvtsov
      "Jordi Alba", // Jordi Alba
      "Jean Mota", // Jean Mota
      "Sergio Busquets", // Sergio Busquets
      "D. Gomez", // D. Gomez
      "D. Yedlin", // D. Yedlin
      "G. Higuain", // G. Higuain
      "J. Martinez", // J. Martinez
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    20293: ["4-3-3", [
      "B. Medina", // B. Medina
      "R. Cespedes", // R. Cespedes
      "J. Avila", // J. Avila
      "J. Yglesias", // J. Yglesias
      "J. Acasiete", // J. Acasiete
      "J. Neira", // J. Neira
      "E. Paucar", // E. Paucar
      "D. Gonzales", // D. Gonzales
      "G. Correa", // G. Correa
      "J. Collazos", // J. Collazos
      "O. Takeuchi", // O. Takeuchi
    ],null],
    20297: ["4-3-3", [
      "C. Kearns", // C. Kearns
      "T. Wilson", // T. Wilson
      "P. Barrett", // P. Barrett
      "L. Byrne", // L. Byrne
      "Euclides Cabral", // Euclides Cabral
      "M. Byrne", // M. Byrne
      "M. Coyle", // M. Coyle
      "J. Lunney", // J. Lunney
      "M. Smith", // M. Smith
      "J. Moylan", // J. Moylan
      "K. Sheppard", // K. Sheppard
    ],null],
    20729: ["4-3-3", [
      "Berke Ozer", // Berke Ozer
      "Umut Meras", // Umut Meras
      "Luccas Claro", // Luccas Claro
      "Ruben Vezo", // Ruben Vezo
      "Leo Dubois", // Leo Dubois
      "Kerem Demirbay", // Kerem Demirbay
      "Melih Kabasakal", // Melih Kabasakal
      "Tayfur Bingol", // Tayfur Bingol
      "Ahmed Kutucu", // Ahmed Kutucu
      "Mame Thiam", // Mame Thiam
      "Halil Akbunar", // Halil Akbunar
    ],null],
    20740: ["4-2-3-1", [
      "Ricardo Velho", // Ricardo Velho
      "Talocha", // Talocha
      "Goncalo Silva", // Goncalo Silva
      "Artur Jorge", // Artur Jorge
      "Pastor", // Pastor
      "Claudio Falcao", // Claudio Falcao
      "Mattheus", // Mattheus
      "Marco Matias", // Marco Matias
      "Ryan Gauld", // Ryan Gauld
      "Rony Lopes", // Rony Lopes
      "Ze Luis", // Ze Luis
    ],null],
    20889: ["3-5-2", [
      "H. Ayala", // H. Ayala
      "T. Moriceau", // T. Moriceau
      "M. Chiatti", // M. Chiatti
      "E. Velasquez", // E. Velasquez
      "M. Aviles", // M. Aviles
      "J. Campos", // J. Campos
      "A. Bejarano", // A. Bejarano
      "J. Bejarano", // J. Bejarano
      "Y. Martinez", // Y. Martinez
      "J. Cristaldo", // J. Cristaldo
      "R. Ramirez", // R. Ramirez
    ],["GK", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    20906: ["4-4-2", [
      "B. Stuver", // B. Stuver
      "A. Lundqvist", // A. Lundqvist
      "M. Hedges", // M. Hedges
      "L. Vaisanen", // L. Vaisanen
      "N. Lima", // N. Lima
      "C. Dominguez", // C. Dominguez
      "A. Ring", // A. Ring
      "T. Pochettino", // T. Pochettino
      "E. Rigoni", // E. Rigoni
      "G. Zardes", // G. Zardes
      "M. Djitte", // M. Djitte
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    20983: ["4-2-3-1", [
      "Ayesa", // Ayesa
      "Cristo Romero", // Cristo Romero
      "Arambarri", // Arambarri
      "Urko Gonzalez", // Urko Gonzalez
      "J. Blasco", // J. Blasco
      "Olasagasti", // Olasagasti
      "Luca Sangalli", // Luca Sangalli
      "Alex Sola", // Alex Sola
      "Roberto Lopez", // Roberto Lopez
      "Ander Martin", // Ander Martin
      "Javi Marton", // Javi Marton
    ],null],
    20995: ["4-2-3-1", [
      "Fabijan Buntic", // Fabijan Buntic
      "Kiki", // Kiki
      "Bruno Wilson", // Bruno Wilson
      "Anderson", // Anderson
      "Igor Juliao", // Igor Juliao
      "Claudemir", // Claudemir
      "Raphael Guzzo", // Raphael Guzzo
      "Kiko Bondoso", // Kiko Bondoso
      "Samu", // Samu
      "Nuno Moreira", // Nuno Moreira
      "Samuel Essende", // Samuel Essende
    ],null],
    21005: ["4-4-2", [
      "Kacper Trelowski", // Kacper Trelowski
      "Stratos Svarnas", // Stratos Svarnas
      "Zoran Arsenic", // Zoran Arsenic
      "Bogdan Racovitan", // Bogdan Racovitan
      "Deian Sorescu", // Deian Sorescu
      "Oskar Repka", // Oskar Repka
      "Peter Barath", // Peter Barath
      "Lamine Diaby-Fadiga", // Lamine Diaby-Fadiga
      "Fran Tudor", // Fran Tudor
      "Jonatan Braut Brunes", // Jonatan Braut Brunes
      "Leonardo Rocha", // Leonardo Rocha
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "MID", "FWD", "FWD"]],
    21300: ["4-4-2", [
      "K. Kahlina", // K. Kahlina
      "J. Uronen", // J. Uronen
      "G. Corujo", // G. Corujo
      "C. Fuchs", // C. Fuchs
      "N. Byrne", // N. Byrne
      "J. Meram", // J. Meram
      "A. Westwood", // A. Westwood
      "B. Dejaegere", // B. Dejaegere
      "K. Jozwiak", // K. Jozwiak
      "K. Swiderski", // K. Swiderski
      "E. Copetti", // E. Copetti
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    21313: ["4-3-3", [
      "J. Papaleo", // J. Papaleo
      "M. Martinich", // M. Martinich
      "J. Gonzalez", // J. Gonzalez
      "F. Ortellado", // F. Ortellado
      "H. Benitez", // H. Benitez
      "S. Torales", // S. Torales
      "E. Zaracho", // E. Zaracho
      "L. Ortiz", // L. Ortiz
      "M. Estigarribia", // M. Estigarribia
      "S. Bareiro", // S. Bareiro
      "E. Vera", // E. Vera
    ],["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]],
    21355: ["3-5-2", [
      "Zhang Yan", // Zhang Yan
      "R. Windbichler", // R. Windbichler
      "Liu Tao", // Liu Tao
      "Hu Ruibao", // Hu Ruibao
      "Kim Min Woo", // Kim Min Woo
      "Chow Tim", // Chow Tim
      "Min Junlin", // Min Junlin
      "Romulo", // Romulo
      "Tang Miao", // Tang Miao
      "Felipe Silva", // Felipe Silva
      "M. Palacios", // M. Palacios
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    21506: ["4-3-3", [
      "Liu Dianzuo", // Liu Dianzuo
      "Gao Zhunyi", // Gao Zhunyi
      "Wallace", // Wallace
      "Park Ji Soo", // Park Ji Soo
      "Deng Hanwen", // Deng Hanwen
      "N. Stanciu", // N. Stanciu
      "Deng Zhuoxiang", // Deng Zhuoxiang
      "Yan Dinghao", // Yan Dinghao
      "Davidson", // Davidson
      "Marcao", // Marcao
      "Xie Pengfei", // Xie Pengfei
    ],["GK","LB","CB","CB","RB","CM","CM","CM","LW","ST","RW"]],
    21539: ["3-5-2", [
      "Aleksandr Belenov", // Aleksandr Belenov
      "Sergey Bozhin", // Sergey Bozhin
      "Evgeniy Morozov", // Evgeniy Morozov
      "Rayan Senhadji", // Rayan Senhadji
      "Igor Kalinin", // Igor Kalinin
      "Thabo Cele", // Thabo Cele
      "Irakliy Kvekveskiri", // Irakliy Kvekveskiri
      "Alikhan Shavaev", // Alikhan Shavaev
      "Vasiliy Cherov", // Vasiliy Cherov
      "Khyzyr Appaev", // Khyzyr Appaev
      "Evgeniy Markov", // Evgeniy Markov
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    21540: ["3-4-3", [
      "D. Schierl", // D. Schierl
      "D. Grujcic", // D. Grujcic
      "Anderson", // Anderson
      "M. Maak", // M. Maak
      "T. Berger", // T. Berger
      "D. Tiefenbach", // D. Tiefenbach
      "T. Rhein", // T. Rhein
      "J. Schmid", // J. Schmid
      "B. Teixeira", // B. Teixeira
      "L. Fridrikas", // L. Fridrikas
      "M. Cheukoua", // M. Cheukoua
    ],null],
    21581: ["3-4-3", [
      "Patrick Sequeira", // Patrick Sequeira
      "Fernando Varela", // Fernando Varela
      "Nermin Zolotic", // Nermin Zolotic
      "Jose Fonte", // Jose Fonte
      "Leonardo Lelo", // Leonardo Lelo
      "Rafael Brito", // Rafael Brito
      "Beni Mukendi", // Beni Mukendi
      "Gaizka Larrazabal", // Gaizka Larrazabal
      "Yuki Soma", // Yuki Soma
      "Cassiano", // Cassiano
      "Jeremy Livolant", // Jeremy Livolant
    ],null],
    21596: ["4-2-3-1", [
      "Hugo Ventura", // Hugo Ventura
      "Florent Hanin", // Florent Hanin
      "Goncalo Brandao", // Goncalo Brandao
      "Goncalo Silva", // Goncalo Silva
      "Andre Geraldes", // Andre Geraldes
      "Joao Palhinha", // Joao Palhinha
      "Miguel Rosa", // Miguel Rosa
      "Fabio Nunes", // Fabio Nunes
      "Fabio Sturgeon", // Fabio Sturgeon
      "Pereirinha", // Pereirinha
      "Abel Camara", // Abel Camara
    ],null],
    21613: ["3-4-3", [
      "Andre Gomes", // Andre Gomes
      "Sergi Gomez", // Sergi Gomez
      "Bastien Meupiyou", // Bastien Meupiyou
      "Naves", // Naves
      "Chissumba", // Chissumba
      "Sabit Abdulai", // Sabit Abdulai
      "Amorim", // Amorim
      "Goncalo Esteves", // Goncalo Esteves
      "Figueiredo", // Figueiredo
      "Marko Milovanovic", // Marko Milovanovic
      "Nabil Touaizi", // Nabil Touaizi
    ],null],
    21827: ["4-2-3-1", [
      "V. Stojkovic", // V. Stojkovic
      "G. Konan", // G. Konan
      "Gege", // Gege
      "J. Boye", // J. Boye
      "H. Muath", // H. Muath
      "Ricardo Ryller", // Ricardo Ryller
      "Paulinho", // Paulinho
      "Fernando Andrade", // Fernando Andrade
      "J. Gomez", // J. Gomez
      "Arsenio", // Arsenio
      "Ramon Lopes", // Ramon Lopes
    ],null],
    21828: ["3-5-2", [
      "M. Zeghba", // M. Zeghba
      "Jorge Fellipe", // Jorge Fellipe
      "F. Chafai", // F. Chafai
      "S. Vittor", // S. Vittor
      "A. Al Ammar", // A. Al Ammar
      "Filipe Augusto", // Filipe Augusto
      "T. Hamed", // T. Hamed
      "N. Stanciu", // N. Stanciu
      "A. Hawsawi", // A. Hawsawi
      "E. Zelaya", // E. Zelaya
      "A. Ceesay", // A. Ceesay
    ],["GK","CB","CB","CB","LB","CM","DM","CM","RB","ST","ST"]],
    21829: ["4-3-3", [
      "I. Sehic", // I. Sehic
      "Pedro Rebocho", // Pedro Rebocho
      "L. Lopez", // L. Lopez
      "D. Benlamri", // D. Benlamri
      "R. Al Raheeb", // R. Al Raheeb
      "A. Lopez", // A. Lopez
      "Lucas Souza", // Lucas Souza
      "K. Al Samiri", // K. Al Samiri
      "Fabio Martins", // Fabio Martins
      "M. Sherif", // M. Sherif
      "Morato", // Morato
    ],null],
    21831: ["4-2-3-1", [
      "Victor Braga", // Victor Braga
      "I. Al Zubaidi", // I. Al Zubaidi
      "Lucas", // Lucas
      "Marcelo", // Marcelo
      "C. Fai", // C. Fai
      "Alfa Semedo", // Alfa Semedo
      "Dener", // Dener
      "V. Misidjan", // V. Misidjan
      "A. Sayoud", // A. Sayoud
      "A. Cordea", // A. Cordea
      "M. Dugandzic", // M. Dugandzic
    ],null],
    21833: ["3-4-3", [
      "C. Tatarusanu", // C. Tatarusanu
      "F. Noguera", // F. Noguera
      "M. Tahrat", // M. Tahrat
      "Dani Suarez", // Dani Suarez
      "S. Amro", // S. Amro
      "G. Krychowiak", // G. Krychowiak
      "U. Matic", // U. Matic
      "S. Al Qumayzi", // S. Al Qumayzi
      "K. Toko Ekambi", // K. Toko Ekambi
      "F. Caicedo", // F. Caicedo
      "A. Al Shammari", // A. Al Shammari
    ],null],
    21834: ["4-3-3", [
      "Andre Moreira", // Andre Moreira
      "A. Khamis", // A. Khamis
      "Pablo Santos", // Pablo Santos
      "Rene Santos", // Rene Santos
      "A. Al Shammari", // A. Al Shammari
      "Eduardo Henrique", // Eduardo Henrique
      "M. Normann", // M. Normann
      "A. Djoum", // A. Djoum
      "Shikabala", // Shikabala
      "Julio Tavares", // Julio Tavares
      "A. Al Ghamdi", // A. Al Ghamdi
    ],null],
    21910: ["4-3-3", [
      "Mu Pengfei", // Mu Pengfei
      "Zou Zheng", // Zou Zheng
      "J. Vukovic", // J. Vukovic
      "A. Andrejevic", // A. Andrejevic
      "Feng Jin", // Feng Jin
      "J. Minala", // J. Minala
      "Wang Hao", // Wang Hao
      "E. Saric", // E. Saric
      "Zheng Long", // Zheng Long
      "F. Brown Forbes", // F. Brown Forbes
      "R. Alessandrini", // R. Alessandrini
    ],null],
    21964: ["3-2-4-1", [
      "M. Asselah", // M. Asselah
      "Bruno Viana", // Bruno Viana
      "A. Al Shammari", // A. Al Shammari
      "Neris", // Neris
      "C. Feraud", // C. Feraud
      "Toze", // Toze
      "Jonathan Cafu", // Jonathan Cafu
      "Rodolfo", // Rodolfo
      "Tiago Rodrigues", // Tiago Rodrigues
      "E. Asante", // E. Asante
      "C. Strandberg", // C. Strandberg
    ],null],
    21965: ["4-2-3-1", [
      "M. Campana", // M. Campana
      "A. Al Khaibari", // A. Al Khaibari
      "D. Arslanagic", // D. Arslanagic
      "A. Tosca", // A. Tosca
      "A. Kurdi", // A. Kurdi
      "B. Toure", // B. Toure
      "M. Al Aqeel", // M. Al Aqeel
      "Juanmi", // Juanmi
      "K. Musona", // K. Musona
      "A. Al Zaqan", // A. Al Zaqan
      "A. Gray", // A. Gray
    ],null],
    21966: ["4-3-3", [
      "Paulo Vitor", // Paulo Vitor
      "A. Khamis", // A. Khamis
      "S. Kverkvelia", // S. Kverkvelia
      "A. Burca", // A. Burca
      "H. Al Zabdani", // H. Al Zabdani
      "H. Al Habib", // H. Al Habib
      "S. Pedroza", // S. Pedroza
      "S. Salem", // S. Salem
      "S. Godwin", // S. Godwin
      "L. Tawamba", // L. Tawamba
      "Alex Collado", // Alex Collado
    ],null],
    22029: ["4-2-3-1", [
      "R. Al Ruwaili", // R. Al Ruwaili
      "M. Al Asaf", // M. Al Asaf
      "M. Nada", // M. Nada
      "F. Fallatah", // F. Fallatah
      "I. Hazzazi", // I. Hazzazi
      "M. Narry", // M. Narry
      "A. Ataif", // A. Ataif
      "A. Al Nassar", // A. Al Nassar
      "J. Campos", // J. Campos
      "M. Al Kuwaykibi", // M. Al Kuwaykibi
      "E. Banahene", // E. Banahene
    ],null],
    22430: ["4-4-2", [
      "Casto", // Casto
      "Bastos", // Bastos
      "Borja Garcia", // Borja Garcia
      "Jesus Rueda", // Jesus Rueda
      "Ale Diez", // Ale Diez
      "Diego Capel", // Diego Capel
      "G. Zarfino", // G. Zarfino
      "Alex Barrera", // Alex Barrera
      "Valverde", // Valverde
      "Enric Gallego", // Enric Gallego
      "Chuli", // Chuli
    ],["GK","LB","CB","CB","RB","LW","DM","CM","RW","ST","ST"]],
    131235: ["3-4-1-2", [
      "Marcos Peano", // Marcos Peano
      "Yllan Okou", // Yllan Okou
      "Djibril Lamego", // Djibril Lamego
      "Wagane Faye", // Wagane Faye
      "Thierry Lutonda", // Thierry Lutonda
      "Alexis Beka Beka", // Alexis Beka Beka
      "Sami Lahssaini", // Sami Lahssaini
      "Dario Benavides", // Dario Benavides
      "Joel Ito", // Joel Ito
      "Pape Moussa Fall", // Pape Moussa Fall
      "Jerry Afriyie", // Jerry Afriyie
    ],["GK","CB","CB","CB","LB","DM","CM","RB","AM","ST","ST"]],
    131373: ["4-3-3", [
      "Yu Sang Hun", // Yu Sang Hun
      "Jung Seung Yong", // Jung Seung Yong
      "Gerson", // Gerson
      "V. Sielis", // V. Sielis
      "Shin Se Gye", // Shin Se Gye
      "Han Kook Young", // Han Kook Young
      "Kim Dong Hyun", // Kim Dong Hyun
      "M. Ljujic", // M. Ljujic
      "Diego Mauricio", // Diego Mauricio
      "Welinton Junior", // Welinton Junior
      "Lim Chan Wool", // Lim Chan Wool
    ],null],
    131795: ["4-2-3-1", [
      "Yevgeniy Kucherenko", // Yevgeniy Kucherenko
      "Oleksandr Drambayev", // Oleksandr Drambayev
      "Nazariy Muravskyi", // Nazariy Muravskyi
      "Hajdin Salihu", // Hajdin Salihu
      "Ilya Putrya", // Ilya Putrya
      "Shota Nonikashvili", // Shota Nonikashvili
      "Artur Ryabov", // Artur Ryabov
      "Gennadiy Pasich", // Gennadiy Pasich
      "Muharrem Jashari", // Muharrem Jashari
      "Denys Kuzyk", // Denys Kuzyk
      "Mark Assinor", // Mark Assinor
    ],null],
    133251: ["3-4-3", [
      "Bruno Varela", // Bruno Varela
      "Ruben Dias", // Ruben Dias
      "Antonio Silva", // Antonio Silva
      "Tomas Araujo", // Tomas Araujo
      "Juan Bernat", // Juan Bernat
      "Joao Neves", // Joao Neves
      "Gabriel", // Gabriel
      "Nelson Semedo", // Nelson Semedo
      "Joao Felix", // Joao Felix
      "Goncalo Ramos", // Goncalo Ramos
      "David Neres", // David Neres
    ],["GK","CB","CB","CB","LB","CM","CM","RB","LW","ST","RW"]],
  });
  function bestXI(team){
    const [formation,names,roles]=bestSince2005[team.id];
    const roster=names.map((name,i)=>({id:team.id+'-best-'+i,name,short:name}));
    const players=Football.place(formation,roster,roles);
    return {players,formation,id:'espn-'+team.id,year:'all',era:'Since 2005',league:'best',competition:'Best XI',team:team.name,badge:''};
  }
  const entries=[...clubIds,'114','1068','367',...countryIds].map(id=>teamDirectory.get(id));
  const labels={382:'Man City',160:'PSG',83:'Barcelona',132:'Bayern',110:'Inter',360:'Man Utd',104:'Roma',114:'Napoli',1068:'Atletico',367:'Tottenham'};
  const fold=text=>Football.clean(text).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const index=[];
  function addNames(id,s,year){
    const seen=new Set();
    function add(name,pid,alias){
      if(!name||seen.has(pid)||(+year===2026&&leftClub(id,name)))return;
      const plate=playerLabel(name,pid);
      seen.add(pid);index.push({id,s,year,name,pid,plate,key:fold(name)+' '+fold(alias)+' '+fold(plate)});
    }
    for(const p of s.players)add(p[0],p[4],s.full?.find(r=>r[0]===p[4])?.[1]||p[5]);
    for(const p of s.full||[])add(p[1],p[0],p[2]);
  }
  for(const id of Object.keys(bestSince2005))addNames(id,bestXI(teamDirectory.get(id)),'');
  for(const s of new Set([...saved,...allSaved()]))if(dates.includes(yearOf(s))&&teamDirectory.has(s.id.slice(5)))addNames(s.id.slice(5),s,yearOf(s));
  const indexedSquads=new WeakSet(saved);
  // EA IDs span teams and seasons. Older feeds use separate ID spaces.
  const ratedIndex=[],ratedClubs=new Map(),uniqueNames=new Map(),namesakes=new Map();
  for(const [id,[roster]] of Object.entries(window.RATED_TEAMS||{})){
    if(!teamDirectory.has(id))continue;
    const club=roster.map(([pid,name,mask],i)=>{
      const full=fold(name),plate=fold(playerLabel(name,pid));
      if(!pid.startsWith('old-')){
        const prior=uniqueNames.get(full);
        if(prior===undefined)uniqueNames.set(full,pid);
        else if(prior!==pid){
          if(!namesakes.has(full))namesakes.set(full,new Set([prior]));
          namesakes.get(full).add(pid);
          uniqueNames.set(full,null);
        }
      }
      return {id,i,mask,pid,name,full,plate,key:full+' '+plate};
    });
    ratedClubs.set(id,club);
    ratedIndex.push(...club);
  }
  // Only link a name-based legacy record when the match is unambiguous.
  const fullId=(name,full)=>name.includes(' ')&&!/^\S\./.test(name)&&uniqueNames.get(full);
  for(const p of ratedIndex){
    p.person=p.pid.startsWith('old-')?fullId(p.name,p.full)||p.pid:p.pid;
  }
  function linkArchive(p){
    const club=ratedClubs.get(p.id)||[],full=fold(p.name);
    if(p.s.source==='FIFAIndex')return p.pid;
    const exact=club.filter(r=>r.full===full);
    if(exact.length===1)return exact[0].person;
    const known=fullId(p.name,full);
    if(known)return known;
    const first=fold(p.name.split(' ')[0]);
    const alias=club.filter(r=>r.plate===full||
      (r.full.startsWith(first)&&first+r.plate===full));
    if(alias.length===1)return alias[0].person;
    if(namesakes.has(full)){
      const profile=window.archiveProfile(p.s,p.pid,p.name);
      const nation=profile?.nation||(nationalIds.has(p.id)&&teamDirectory.get(p.id).name);
      if(nation){
        const same=[...namesakes.get(full)].filter(id=>window.footballSearchInfo(id)?.nation===nation);
        if(same.length===1)return same[0];
        if(profile?.position){
          const role=same.filter(id=>window.footballSearchInfo(id)?.position===profile.position);
          if(role.length===1)return role[0];
        }
      }
    }
    // The older match sheets and best XIs can use different keys for one full name.
    if(p.s.league==='best'||(p.name.includes(' ')&&!/^\S\./.test(p.name)&&!uniqueNames.has(full)))return 'old-'+full;
    return 'espn-'+p.pid;
  }
  // The short list controls the initial view only. Search and era selection use the full archive.
  const featuredNations=countryIds.map(id=>teamDirectory.get(id));
  const nations=groups.get('fifa.friendly').teams.map(([id])=>teamDirectory.get(id))
    .sort((a,b)=>a.name.localeCompare(b.name));
  const nationEras=new Map(nations.map(({id})=>{
    const roster=window.RATED_TEAMS[id]?.[0]||[],history=byTeam.get(id)||[];
    const available=quizEras.filter(period=>roster.some(p=>p[2]&seasonMask(period))||
      history.some(s=>matchesEra(yearOf(s),period)));
    return [id,new Set(['all',...available])];
  }));
  function nationSquad(team,period){
    const squad=nationSelection(team,period);
    const starters=new Set(squad.players.map(p=>p[4]));
    const identities=new Map((ratedClubs.get(team.id)||[]).map(p=>[p.pid,p.person]));
    const people=new Map();
    // Keep the starter's card when an older record and a rated ID identify the same person.
    // Namesakes remain distinct unless they also share a recorded date of birth.
    for(const row of squad.full){
      const [pid,name]=row,person=identities.get(pid)||pid;
      const dob=window.SquadDOB.ea(person);
      const key=dob?fold(name)+'|'+dob:person;
      if(!people.has(key)||starters.has(pid))people.set(key,row);
    }
    return {...squad,national:true,full:[...people.values()]};
  }
  function nationSelection(team,period){
    const id=team.id,ranked=ratedXI(team,period);
    if(ranked?.players.length===11)return ranked;
    const history=byTeam.get(id)||[],all=period==='all';
    const archive=all?null:fixedArchive(history.filter(s=>matchesEra(yearOf(s),period)));
    const source=all?bestXI(team):archive;
    // Keep dated rosters available even when there are no verified starters.
    const full=ranked?.full.slice()||(window.RATED_TEAMS[id]?.[0]||[])
      .filter(p=>p[2]&seasonMask(period)).map(([pid,name])=>[pid,name,name]);
    const base={id:'espn-'+id,team:team.name,era:all?'Since 2005':period,year:period,period,
      full,players:[],league:'ratings',competition:'Roster only',badge:''};
    if(!source)return ranked||base;

    // Prefer exact, national-team-local identities. Archive and ratings IDs use
    // different number spaces, so retain the prefix for archived players.
    const roster=new Map(),archived=new Map();
    for(const row of full){
      const key=fold(row[1]),prior=roster.get(key);
      if(prior===undefined)roster.set(key,row);
      else{
        const identity=fullId(row[1],key);
        roster.set(key,[prior,row].find(p=>p?.[0]===identity)||null);
      }
    }
    for(const s of history){
      if(s.source==='FIFAIndex')continue;
      for(const [name,,,,pid] of s.players){
        const key=fold(name);
        if(archived.has(key)&&archived.get(key)!==pid)archived.set(key,null);
        else archived.set(key,pid);
      }
    }
    const players=source.players.map(([name,role,x,y,pid,short])=>{
      const key=fold(name),member=roster.get(key);
      if(member)return [member[1],role,x,y,member[0],member[2]];
      const old=all?archived.get(key):source.source!=='FIFAIndex'&&pid;
      const playerId=old?'archive-'+old:pid;
      full.push([playerId,name,short,role]);
      return [name,role,x,y,playerId,short];
    });
    const grouped=!!source.grouped||players.some(p=>['DEF','MID','FWD'].includes(p[1]));
    return Football.arrange({...base,players,formation:source.formation,grouped,
      competition:grouped?'Position groups':all?'Best XI':'Archive XI'});
  }
  window.sportBrowser={
    trigger:'globe',second:'browseNow',years:quizEras,label:window.SquadBrowser.label,
    groups:{clubs:'Popular Clubs',nations:'Popular Nations'},
    list(y,g,q,showAllNations=false){
      const ok=id=>nationalIds.has(id)?g!=='clubs'&&nationEras.get(id)?.has(y||'all'):g!=='nations';
      const key=fold(q);
      if(!key){
        const directory=g==='nations'?(showAllNations?nations:featuredNations):entries;
        return directory.filter(t=>ok(t.id)).map(t=>[t.id,labels[t.id]||t.name]);
      }
      const results=[];
      for(const t of teamDirectory.values()){
        if(!ok(t.id)||![t.name,labels[t.id]||''].some(n=>fold(n).includes(key)))continue;
        const display=labels[t.id]||t.name;
        results.push([t.id,display+(nationalIds.has(t.id)||entries.includes(t)?'':' · '+t.groups[0].name)]);
      }
      const priority=([id])=>(fold(labels[id]||teamDirectory.get(id).name)===key?0:2)+(bestSince2005[id]?0:1);results.sort((a,b)=>priority(a)-priority(b)||Number(!entries.includes(teamDirectory.get(a[0])))-Number(!entries.includes(teamDirectory.get(b[0])))||a[1].localeCompare(b[1]));
      const people=new Map(),mask=seasonMask(y),period=y||'all';
      function matchesPlayer(p){
        if(!p.key.includes(key))return false;
        if(key.length<3||p.key.startsWith(key)||p.key.includes(' '+key))return true;
        // A partial match may start inside a word, but must not run into the next name.
        const words=Football.clean(p.name).toLowerCase().split(/\s+/);
        return words.some((word,i)=>fold(word).includes(key)||fold(words.slice(i).join('')).startsWith(key));
      }
      function add(p,target,score,era){
        let person=people.get(p.person);
        if(!person){
          person={id:p.person,name:p.name,rank:2,teams:[]};
          if(namesakes.has(p.full||fold(p.name))){
            const info=window.footballSearchInfo(p.person)||(p.s&&window.archiveProfile(p.s,p.pid,p.name));
            if(info)person.extra=Football.clean([info.nation,info.position].filter(Boolean).join(' · '));
          }
          people.set(p.person,person);
        }
        const termRank=p.key.split(' ').some(term=>term===key)?0:p.key.startsWith(key)?1:2;
        person.rank=Math.min(person.rank,termRank);
        if(person.teams.some(t=>t.id===p.id))return;
        const team=labels[p.id]||teamDirectory.get(p.id).name;
        person.teams.push({id:p.id,key:target,score,detail:team+' · '+(window.SquadBrowser.label(era)||'Since 2005')});
      }
      for(const p of ratedIndex){
        if(!ok(p.id)||!(p.mask&mask)||!matchesPlayer(p))continue;
        const squad=window.RATED_TEAMS[p.id][1][period];
        if(!squad&&!nationalIds.has(p.id))continue;
        const slot=squad?.[1].find(cell=>cell?.[0]===p.i);
        add(p,'rated:'+p.id+':'+p.i,slot?slot[2]+1:0,y);
      }
      for(const [idx,p] of index.entries()){
        if(!matchesPlayer(p)||!ok(p.id)||(y&&!matchesEra(p.year,y)))continue;
        p.person??=linkArchive(p);
        if(people.get(p.person)?.teams.some(t=>t.id===p.id))continue;
        const same=ratedClubs.get(p.id)?.find(r=>r.person===p.person&&(r.mask&mask));
        if(same&&window.RATED_TEAMS[p.id][1][period]){
          add(same,'rated:'+p.id+':'+same.i,0,y);
        }else add(p,'player-'+idx,-1,y||eraOf(p.year));
      }
      const matches=[...people.values()];
      for(const person of matches)person.teams.sort((a,b)=>b.score-a.score);
      matches.sort((a,b)=>a.rank-b.rank||b.teams[0].score-a.teams[0].score);
      for(const person of matches){
        const first=person.teams[0];
        results.push([first.key,person.name+' · '+first.detail,person]);
      }
      return results;
    },
    openPlayer(key,y){
      let squad,pid,name;
      if(key.startsWith('rated:')){
        const [,id,ix]=key.split(':');
        [pid,name]=window.RATED_TEAMS[id][0][ix];
        const team=teamDirectory.get(id);
        squad=nationalIds.has(id)?nationSquad(team,y||'all'):ratedXI(team,y||'all');
      }else{
        // Use the exact archived roster that produced the hit, including reserves.
        const hit=index[Number(key.slice(7))];
        if(!hit)return;
        ({pid,name}=hit);
        const era=hit.year?eraOf(hit.year):hit.s.era;
        squad={...hit.s,team:teamDirectory.get(hit.id).name,era,period:y||era};
      }
      if(!squad)return;
      if(!squad.national&&nationalIds.has(squad.id.slice(5)))squad={...squad,national:true};
      const starter=squad.players.find(p=>String(p[4])===String(pid));
      const role=starter?.[1]||squad.full?.find(p=>String(p[0])===String(pid))?.[3];
      window.openPlayerCard(squad,pid,name,role);
    },
    open(id,y){
      if(!teamDirectory.has(id)||(nationalIds.has(id)&&!nationEras.has(id)))return;
      selectedTeam=teamDirectory.get(id);selectedGroup='';

      const eras=nationEras.get(id);
      $('pitchYear').replaceChildren(new Option('Since 2005','all'),...quizEras.map(d=>{
        const option=new Option(this.label(d),d);
        option.disabled=!!eras&&!eras.has(d);
        return option;
      }));
      $('pitchYear').value=quizEras.includes(y)&&(!eras||eras.has(y))?y:'all';
      drawTeam();
    },
    isPreview:()=>!!selectedTeam,reset:()=>{$('pitchHome').click()}
  };
  let selectedGroup='';
  // For teams outside the offline archive, gather several dated rosters on demand.
  async function loadHistory(team,token){
    const people=new Map(),seasons=new Set();
    const leagues=team.groups.slice().sort((a,b)=>Number(!/\.[123]$/.test(a.slug))-Number(!/\.[123]$/.test(b.slug)));
    const remember=(year,rows)=>{
      if(rows.length<11||seasons.has(year))return;
      seasons.add(year);
      for(const p of rows){
        if(!p.id||!p.name||!['G','D','M','F'].includes(p.pos))continue;
        const prev=people.get(p.id);
        people.set(p.id,{...p,starts:undefined,appearances:(prev?.appearances||0)+3+Math.min(35,p.appearances||0)});
      }
    };
    for(const s of byTeam.get(team.id)||[]){
      const rows=(s.full||[]).map(([id,name,short,pos,appearances,detail])=>({id,name,short,pos,appearances,detail})).filter(p=>['G','D','M','F'].includes(p.pos));
      remember(yearOf(s),rows);
    }
    if(navigator.onLine)for(const g of leagues.slice(0,2)){
      for(const batch of [['2026','2024','2021'],['2018','2015','2012'],['2009','2005']]){
        if(token!==visit)return;
        const data=await Promise.all(batch.map(y=>seasons.has(y)?null:get(g.slug+'/teams/'+team.id+'/roster?season='+y).catch(()=>null)));
        if(token!==visit)return;
        data.forEach((r,i)=>{
          if(String(r?.team?.id)!==team.id||String(r?.season?.year)!==batch[i])return;
          remember(batch[i],Football.roster(r));
        });
        if(!seasons.size)break;
      }
      if(seasons.size>=2)break;
    }
    if(seasons.size<2||token!==visit)return;
    const unique=new Map();
    for(const p of [...people.values()].sort((a,b)=>b.appearances-a.appearances))if(!unique.has(fold(p.name)))unique.set(fold(p.name),p);
    const xi=Football.selectLineup([...unique.values()],'best');
    if(!validXI(xi))return;
    const roles=xi.grouped?xi.players.map(p=>p[1]):null;
    const shape=xi.formation||['DEF','MID','FWD'].map(r=>roles.filter(x=>x===r).length).join('-');
    if(!Football.formations[shape])return;
    bestSince2005[team.id]=[shape,xi.players.map(p=>p[0]),roles];
    addNames(team.id,bestXI(team),'');
  }
  async function drawTeam(){
    const request=visit+1;gameLoading(false);
    const wait=setTimeout(()=>{if(request===visit)gameLoading(true)},120);
    try{await renderSquad()}finally{clearTimeout(wait);if(request===visit)gameLoading(false)}
  }
  async function renderSquad(){
    const team=selectedTeam,token=++visit;
    const pool=(byTeam.get(team.id)||[]).filter(s=>!selectedGroup||s.league===selectedGroup);
    const choice=$('pitchYear').value;
    const national=nationalIds.has(team.id);
    const ranked=national?nationSquad(team,choice):ratedXI(team,choice);
    if(ranked){
      selectedSquad=ranked;
      $('pitchName').textContent=team.name;
      $('pitchInfo').textContent=ranked.competition+(ranked.players.length&&ranked.formation?' · '+ranked.formation:'');
      $('seeRoster').disabled=false;
      showPitch(ranked.players.length?selectedSquad:null);
      if(national&&!ranked.players.length)$('seeRoster').click();
      return;
    }
    if(choice==='all'){
      if(!bestSince2005[team.id]){
        selectedSquad=null;$('seeRoster').disabled=true;$('pitchName').textContent=team.name;
        $('pitchInfo').textContent='Checking seasons since 2005…';showPitch(null);
        await loadHistory(team,token);
        if(token!==visit)return;
        if(!bestSince2005[team.id]){
          $('pitchInfo').textContent='Not enough history. Select an era.';return;
        }
      }
      selectedSquad=rosterOnly(bestXI(team));
      $('pitchName').textContent=team.name;
      $('pitchInfo').textContent='Since 2005 · Roster only';
      $('seeRoster').disabled=false;showPitch(null);
      return;
    }
    const candidates=preferred(pool.filter(s=>matchesEra(yearOf(s),choice)));
    const chosen=fixedArchive(candidates);
    const period=chosen?[yearOf(chosen)]:dates.filter(y=>matchesEra(y,choice));
    selectedSquad=null;$('seeRoster').disabled=true;$('pitchName').textContent=team.name;
    $('pitchInfo').textContent='Loading '+window.SquadBrowser.label(choice)+'…';showPitch(null);
    const leagues=team.groups.filter(g=>!selectedGroup||g.slug===selectedGroup);
    for(const year of period)for(const g of leagues.sort((a,b)=>Number(b.slug===chosen?.league)-Number(a.slug===chosen?.league))){
      const s=currentArchive(chosen||await seasonData(g,team.id,year,()=>token===visit));
      if(token!==visit)return;
      if(!validXI(s))continue;
      if(!indexedSquads.has(s)){addNames(team.id,s,year);indexedSquads.add(s)}
      selectedSquad=recordedMatch({...s,year:yearOf(s),period:choice,era:eraOf(yearOf(s)),team:team.name,competition:g.name,badge:''});
      $('pitchInfo').textContent=window.SquadBrowser.label(selectedSquad.era)+' · '+(s.formation||'Position groups')+(s.source?' · FIFAIndex'+(s.selection?' roster':' XI'):'');
      $('seeRoster').disabled=false;showPitch(selectedSquad.players.length?selectedSquad:null);
      if(!selectedSquad.players.length)$('pitchInfo').textContent=window.SquadBrowser.label(selectedSquad.era)+' · Roster only';
      return;
    }
    if(visit===token)$('pitchInfo').textContent='No XI for this era. Try another era.';
  }
  $('pitchYear').onchange=drawTeam;
  $('seeRoster').onclick=()=>{
    const s=selectedSquad;if(!s)return;
    $('roster').hidden=false;$('directory').hidden=true;
    $('backToList').textContent='← Back to pitch';
    $('clubName').textContent=s.team;
    $('clubInfo').textContent=s.competition+' · '+window.SquadBrowser.label(s.era)+' · '+(s.full?.length||11)+' players';
    const list=$('squadList');list.replaceChildren();
    const roster=s.full||s.players.map(p=>[p[4],p[0]]);
    const labels=lineupLabels(roster.map(([id,name])=>[id,name]));
    if(!s.players.length)$('backToList').textContent='← Back to teams';
    // Retain source indices for nicknames and profile links.
    const starters=new Set(s.players.map(p=>String(p[4])));
    const ranked=roster.map(([id,name,,role],i)=>{
      const peak=window.footballTeamPeak(s,id,name);
      return {id,name,role,i,peak};
    }).sort((a,b)=>(b.peak?.ovr||0)-(a.peak?.ovr||0)||a.i-b.i);
    const rated=!!ranked[0]?.peak?.ovr;
    if(rated)$('clubInfo').textContent=(s.league==='ratings'?'':s.competition+' · ')+window.SquadBrowser.label(s.era)+' · '+ranked.length+' players · Peak OVR';
    ranked.forEach(({id,name,role,i,peak})=>{
      const text=labels[i];
      const available=hasPlayerCard(s,id,name);
      const member=node(available?'button':'div',text,'squadMember');
      member.dataset.ovr=peak?.ovr||'';
      member.dataset.season=peak?.ovr?peak.year:'';
      member.dataset.starter=String(starters.has(String(id)));
      if(rated){
        const score=node('strong',peak?.ovr?String(peak.ovr):'—','peakRating');
        const season=peak?.year?peak.year+'-'+String(+peak.year+1).slice(-2):'';
        member.title=peak?.ovr?'Peak OVR · '+season:'No recorded rating';
        score.setAttribute('aria-label',peak?.ovr?member.title+' '+peak.ovr:'Unrated');
        if(starters.has(String(id)))member.append(node('small','XI','starterMark'));
        member.append(score);
      }

      const slot=s.players.findIndex(p=>String(p[4])===String(id));
      const evidence=window.footballRoleNote(s,slot);
      if(evidence)member.title=[member.title,evidence].filter(Boolean).join(' · ');
      if(available){
        member.type='button';member.classList.add('hasProfile');
        member.setAttribute('aria-haspopup','dialog');
        member.onclick=()=>window.openPlayerCard(s,id,name,s.players.find(p=>String(p[4])===String(id)&&p[0]===name)?.[1]||role);
      }
      list.append(member);
    });
    $('world').showModal();list.scrollTop=0;list.querySelector('.searchHit')?.scrollIntoView({block:'center'});
  };
  $('backToList').onclick=()=>$('world').close();
  $('world').addEventListener('close',()=>{
    if(selectedTeam&&selectedSquad?.players.length===0){
      $('pitchHome').click();
      window.browseTeams();
    }
  });

  $('pitchBack').onclick=()=>window.browseTeams();
  $('pitchHome').onclick=()=>{visit++;gameLoading(false);selectedTeam=null;leavePitch()};
  $('closeWorld').onclick=()=>$('world').close();
  return {next};
}






