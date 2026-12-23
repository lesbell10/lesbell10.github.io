'use strict';

const el = id => document.getElementById(id);
const app = el('app');
const keys = 'ABCD';
// The center sits above the power forward on this court.
const topDown=['PG','SG','SF','C','PF'];
function courtOrder(round) {
  return RevealOrder.sequence(round.players,
    player=>({ovr:player.ovr,year:parseInt(player.season,10)}),
    (a,b)=>topDown.indexOf(a.pos)-topDown.indexOf(b.pos));
}
let roundNumber = 0;
const state = { phase:'idle', round:null, correct:-1, guesses:new Set(), paused:false };
const previewMs = 4000;
const filters = {era:'',team:''};

// Each event belongs to this round. Pausing freezes all remaining delays, including feedback.
const clock = (() => {
  const pending = new Set();
  function arm(event) {
    event.start = performance.now();
    event.handle = setTimeout(() => {
      if (!pending.delete(event)) return;
      event.callback();
    },event.delay);
  }
  function after(delay,callback) {
    const event={delay,callback};
    pending.add(event);
    if (!state.paused) arm(event);
    return () => {
      clearTimeout(event.handle);
      pending.delete(event);
    };
  }
  function freeze() {
    const now=performance.now();
    for (const event of pending) {
      clearTimeout(event.handle);
      event.delay=Math.max(0,event.delay-(now-event.start));
    }
  }
  function clear() {
    for (const event of pending) clearTimeout(event.handle);
    pending.clear();
  }
  return {after, freeze, resume:()=>pending.forEach(arm), clear};
})();

function phase(next) {
  state.phase=app.dataset.phase=next;
  const finished=next==='answer';
  el('stop').disabled=next==='idle';
  el('pause').disabled=!['options','moving','playing'].includes(next);
  el('rules').hidden=next!=='idle';
  el('chances').hidden=next!=='playing';
  el('start').hidden=!(next==='idle'||next==='preview');
  el('start').querySelector('span').textContent='SHOW ME';
  el('result').hidden=!(finished||next==='preview'||next==='won');
  el('roundLabel').hidden=!el('result').hidden;
  el('instruction').textContent='';
}

function pause(value) {
  if(state.paused===value) return;
  state.paused=value;if(state.round)window.track?.(value?'pause':'resume');
  if(value) clock.freeze();
  else clock.resume();
  app.classList.toggle('paused',value);
  el('paused').hidden=!value;
  el('answers').inert=value;
  el('pause').title=value?'Resume':'Pause';
  el('pause').setAttribute('aria-label',el('pause').title);
  el('pause').querySelector('path').setAttribute('d',value?'M6 3L21 12L6 21Z':'M5 4h5v16H5zM14 4h5v16h-5z');
}

let cancelFeedback;
function feedback(text,delay) {
  cancelFeedback?.();
  el('feedback').hidden=false;
  el('feedback').textContent=text;
  el('feedback').classList.toggle('retry',text==='TRY AGAIN!');
  cancelFeedback=clock.after(delay,()=>el('feedback').hidden=true);
}
function chances() {
  const left=3-state.guesses.size;
  [...el('chances').querySelectorAll('i')].forEach((i,n)=>i.classList.toggle('used',n>=left));
  el('chances').querySelector('span').textContent=left+' chance'+(left===1?'':'s')+' left';
}
function reset() {
  SportsFaces.prime([]);
  clock.clear();
  pause(false);window.track?.('stop');
  state.round=null;
  state.correct=-1;
  state.guesses.clear();
  el('roundLabel').textContent='TEAM #'+(roundNumber+1);
  el('season').textContent='SINCE 2005';
  el('players').replaceChildren();
  el('answers').replaceChildren();
  el('result').replaceChildren();
  el('feedback').hidden=true;
  phase('idle');
}

// Keep the roster identity for ratings and accessibility. Only shorten the court label.
function courtName(fullName) {
  const clean=fullName.trim().replace(/\s+(?:Jr\.?|Sr\.?|II|III|IV)$/i,'');
  if(/^(?:Yao Ming|Yi Jianlian|Zhou Qi|Yang Hansen|Sun Yue|Ha Seung-Jin|Wang Zhizhi)$/.test(clean)){
    const [family,given]=clean.split(' ');
    return {family,initial:given[0]};
  }
  const parts=clean.split(/\s+/);
  if(parts.length===1)return {family:clean,initial:''};
  // James Michael McAdoo, Vitor Luiz Faverani and Juan Carlos Navarro have two given names.
  const start=/^(?:James Michael|Vitor Luiz|Juan Carlos) /.test(clean)?2:1;
  return {family:parts.slice(start).join(' '),initial:parts[0][0]};
}
function plateName(player,players) {
  const {family,initial}=courtName(player.fullName);
  const shared=players.some(p=>p!==player && courtName(p.fullName).family===family);
  return shared && initial ? initial+'. '+family : family;
}
function fit() {
  for (const name of document.querySelectorAll('.plate b span')) {
    name.style.fontSize='';
    name.style.scale='';
    const plate=name.parentElement,style=getComputedStyle(plate);
    const available=plate.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    const natural=name.offsetWidth;
    if(available && natural>available) {
      // Keep the same text height for long surnames.
      name.style.scale=Math.min(1,available/name.offsetWidth)+' 1';
    }
  }
}
new ResizeObserver(fit).observe(el('players'));
document.fonts.ready.then(fit);

function showBasketCard(player){
  const current=state.round,club=player.team||current.team,info=basketProfile(player,club);
  if(!info||PlayerCard.open||state.paused)return;
  const live=state.phase==='playing';
  if(live)window.track('pause');
  clock.freeze();
  PlayerCard.show({...info,roleNote:share(player)},club,player.season,null,()=>{
    if(state.round!==current||state.paused)return;
    if(live)window.track('resume');
    clock.resume();
  });
}
function share(player){
  const p=player.positionEvidence;
  return p?p.percent+'% of estimated minutes at '+player.pos:'';
}
function positionDetail(player) {
  const proof=player.positionEvidence;
  return proof?proof.percent+'% of estimated minutes at '+player.pos+' in '+player.season.replace('-','–'):'';
}
el('seeRoster').onclick=()=>{
  const {team,era,players,label}=state.round;
  const starters=new Map(players.map(p=>[p.id,p]));
  const entries=Quiz.ranked(team,era).map(peak=>{
    const starter=starters.get(peak.id);
    const shown=starter||peak,cardTeam=shown.team||team;
    return {
      id:peak.id,cardTeam,info:{...basketProfile(shown,cardTeam),roleNote:starter?share(starter):''},season:peak.season,ovr:peak.ovr,
      starter:!!starter,cardSeason:shown.season,courtOvr:starter?.ovr,
      positionDetail:starter?positionDetail(starter):''
    };
  });
  PlayerCard.list(label||team,era,entries,null);
};

function addPlayer(entry,preview=false) {
  const player=entry.player, pos=player.pos;
  if(el('players').querySelector('[data-pos="'+pos+'"]')) return;

  const slot=document.createElement('div');
  slot.className='plate';
  slot.dataset.pos=pos;
  const name=document.createElement('b'),role=document.createElement('small');
  const label=document.createElement('span');
  label.textContent=plateName(player,state.round.players);
  name.append(label);
  RevealOrder.mark(slot,entry,label.textContent+' #'+player.number,preview);
  const detail=positionDetail(player);
  if(detail){
    slot.title+=' · '+detail;
    slot.setAttribute('aria-label',slot.title);
  }
  name.title=slot.title;
  name.setAttribute('aria-label',name.title);
  role.textContent=pos;
  const shirt=el('jersey').content.cloneNode(true);
  shirt.querySelector('text').textContent=player.number;
  slot.append(shirt,name,role);
  SportsFaces.mount(slot.querySelector('.jersey'),basketProfile(player,player.team||state.round.team),player.number);
  PlayerCard.bind(slot,()=>showBasketCard(player));
  el('players').append(slot);
  fit();
}
function lineup() {
  for(const entry of state.round.reveals) addPlayer(entry,state.phase==='preview');
  el('result').textContent=state.round.label||state.round.team;
  el('season').textContent=window.SquadBrowser.label(state.round.season);
}
function makeChoice(team,index) {
  const button=document.createElement('button');
  button.className='answer';
  button.disabled=true;
  const key=document.createElement('b'),name=document.createElement('span'),season=document.createElement('small');
  key.textContent=keys[index];
  name.textContent=team;
  season.textContent=state.round.season;
  name.append(season);
  button.append(key,name);
  button.setAttribute('aria-label',keys[index]+' — '+team+' '+state.round.season);
  button.onclick=()=>guess(index);
  el('answers').append(button);
  clock.after(index*550,()=>button.classList.add('visible'));
}

function start() {
  reset();
  state.round=Quiz.draw();
  state.round.reveals=courtOrder(state.round);SportsFaces.prime(state.round.reveals.map(e=>basketProfile(e.player,state.round.team)));
  state.correct=state.round.correct;
  el('roundLabel').textContent='TEAM #'+(++roundNumber);
  el('season').textContent=window.SquadBrowser.label(state.round.season);
  window.track('start');phase('options');
  state.round.options.forEach(makeChoice);
  // The four-second preview includes the staggered A-D entrances.
  
  clock.after(previewMs,()=>{
    phase('playing');
    chances();
    for(const button of el('answers').children) button.disabled=false;
    function reveal(index) {
      addPlayer(state.round.reveals[index]);window.courtSound('reveal');
      if(index===1) el('instruction').textContent='SELECT A LETTER';
      if(index<state.round.reveals.length-1) clock.after(2000,()=>reveal(index+1));
    }
    reveal(0);
  });
}
function guess(index) {
  if(state.phase!=='playing'||state.paused||state.guesses.has(index)) return;
  state.guesses.add(index);
  if(index===state.correct) return finish('won');
  const button=el('answers').children[index];
  button.disabled=true;
  window.courtSound('miss');button.classList.add('wrong');
  if(state.guesses.size===3) return finish('missed');
  chances();
  feedback('TRY AGAIN!',1400);
}
function finish(reason) {
  window.recordQuizResult(reason==='won');
  clock.clear();
  el('feedback').hidden=true;
  window.track('stop');const won=reason==='won';
  if(won)QuizSound.win();
  phase(won?'won':'answer');
  [...el('answers').children].forEach((button,index)=>{
    button.disabled=true;
    button.classList.toggle('correct',index===state.correct);
  });
  lineup();
  if(!won)clock.after(2000,reset);
  if(won) {
    feedback('YES!',2000);
    clock.after(2000,reset);
  }
}


const modal=el('filters');
window.sportBrowser={
 trigger:'filterButton',music:true,playing:()=>!el('pause').disabled&&!state.paused,
 years:Quiz.eras,label:window.SquadBrowser.label,reset,isPreview:()=>state.phase==='preview',
 groups:{clubs:'NBA Teams',nations:'Popular Nations'},nations:Quiz.nations,
 available(team,period){
  const choices=team.startsWith('nation:')?this.nations(period,true):this.clubs(period);
  return choices.some(c=>c.team===team);
 },
 pause(){if(!el('pause').disabled&&!state.paused){pause(true);return true}},resume:()=>pause(false),
 nicknames:{
  stephencurry:['stephcurry','chef','chefcurry'],lebronjames:['kingjames','bron','lbj'],
  kobebryant:['blackmamba','mamba'],kevindurant:['kd'],shaquilleoneal:['shaq'],
  nikolajokic:['joker'],mettaworldpeace:['ronartest'],
  giannisantetokounmpo:['greekfreak'],shaigilgeousalexander:['sga'],anthonydavis:['ad'],
  dwaynewade:['dwade'],damianlillard:['dame'],alleniverson:['ai','theanswer']
 },
 clubs(y){
  const teams=new Set(NBA_POOL.filter(r=>!y||matchesEra(r.era,y)).map(r=>r.team));
  return Quiz.teams.filter(t=>teams.has(t)).map(team=>({
   team,label:team.toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase()).replace(/^La /,'LA '),
   aliases:team.includes('CLIPPERS')?['Los Angeles Clippers','LA Clippers']:[]
  }));
 },
 people(team,period){
  return Quiz.ranked(team,period).map(p=>{
   const info=basketProfile(p,p.team||team);
   return {id:p.id,ovr:p.ovr,name:info?.name||p.fullName,alias:p.fullName,number:p.number,role:p.pos,season:p.season};
  });
 },
 openPlayer(key,y){
  const [team,id]=key.split('|');
  const player=Quiz.ranked(team,y||'all').find(p=>p.id===Number(id));
  if(!player)return;
  const club=player.team||team,info=basketProfile(player,club);
  if(info)PlayerCard.show({...info,roleNote:share(player)},club,player.season,null);
 },
 open(team,y){
  if(!this.available(team,y))return;
  reset();state.round=Quiz.preview(team,y);
  state.round.reveals=courtOrder(state.round);
  SportsFaces.prime(state.round.reveals.map(e=>basketProfile(e.player,e.player.team||team)));
  phase('preview');lineup();
 }
};

el('start').onclick=start;
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!PlayerCard.open&&!el('pause').disabled)pause(true)}); el('pause').onclick=()=>pause(!state.paused);
el('resume').onclick=()=>pause(false);
el('stop').onclick=reset;
document.addEventListener('keydown',e=>{
  if(PlayerCard.open||e.repeat||e.metaKey||e.ctrlKey||e.altKey||modal.open) return;
  const k=e.key.toUpperCase();
  if(keys.includes(k)&&k.length===1) guess(keys.indexOf(k));
  if(k==='P'&&!el('pause').disabled) pause(!state.paused);
  if(e.key==='Escape'&&!el('stop').disabled) reset();
});
reset();
