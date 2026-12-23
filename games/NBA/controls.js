(()=>{
const cfg=window.sportBrowser;
const trigger=document.getElementById(cfg.trigger);
// Index the same players as the full roster, once per team and period.
const plain=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 .replace(/[Łł]/g,'l').replace(/[Øø]/g,'o').replace(/[Đđ]/g,'d').replace(/ß/g,'ss');
const fold=value=>plain(value).toLowerCase().replace(/[^a-z0-9]/g,'');
const index=new Map();
function roster(team,period){
 const key=team+'|'+period;
 if(index.has(key))return index.get(key);
 const people=cfg.people(team,period);
 const counts=new Map();
 for(const p of people){
  p.name=plain(p.name);
  const full=fold(p.name);
  counts.set(full,(counts.get(full)||0)+1);
  const words=p.name.split(/\s+/);
  const last=words.slice(1).join(' ');
  p.terms=[full,fold(p.alias),fold(last),fold(p.name[0]+last),...(cfg.nicknames[full]||[])].filter(Boolean);
 }
 for(const p of people){
  p.extra=counts.get(p.terms[0])>1?[p.role,p.number!=null?'#'+p.number:'',p.season!==period?cfg.label(p.season):''].filter(Boolean).join(' · '):'';
 }
 index.set(key,people);
 return people;
}
cfg.list=(year,group,q,expanded=false)=>{
 const query=fold(q),period=year||'all',teams=[],hits=[];
 const clubs=group==='nations'?[]:cfg.clubs(year);
 const nations=group==='clubs'?[]:cfg.nations(year,expanded||!!query);
 for(const {team,label,aliases,eligible} of [...clubs,...nations]){
  if(!query||[label,team,...aliases].some(term=>fold(term).includes(query)))teams.push([team,label]);
  if(!query)continue;
  for(const p of roster(team,period)){
   if(eligible&&!eligible.has(p.id))continue;
   if(!p.terms.some(term=>term.includes(query)))continue;
   const rank=p.terms.includes(query)?0:p.terms.some(term=>term.startsWith(query))?1:2;
   const detail=label+' · '+(cfg.label(year)||'Since 2005');
   const title=p.name+(p.extra?' · '+p.extra:'');
   hits.push({id:p.id,rank,ovr:p.ovr||0,key:team+'|'+p.id,label:title+' · '+detail,name:p.name,extra:p.extra,detail});
  }
 }
 hits.sort((a,b)=>a.rank-b.rank||b.ovr-a.ovr||a.label.localeCompare(b.label));
 const players=new Map();
 for(const hit of hits){
  let player=players.get(hit.id);
  if(!player){
   player={id:hit.id,name:hit.name,teams:[]};
   players.set(hit.id,player);
   teams.push([hit.key,hit.label,player]);
  }
  player.teams.push({key:hit.key,detail:hit.detail,extra:hit.extra});
 }
 return teams;
};
window.SquadBrowser.mount(cfg);
if(cfg.music){
 const music=new Audio('kickoff.mp3');music.volume=.68;music.preload="auto";music.loop=true;
 document.body.append(music);music.id="nbaMusic";
 const b=document.createElement("button");b.className="sMusic";trigger.before(b);
 const sync=()=>{QuizSound.setMuted(music.muted);b.textContent=music.muted?'♫ ×':'♫';b.title=music.muted?'Enable sound':'Mute sound';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(!music.muted))};
 b.onclick=()=>{music.muted=!music.muted;sync();if(!music.muted&&cfg.playing())music.play().catch(()=>{})};sync();
 window.courtSound=kind=>{
   const audio=QuizSound.prepare();if(!audio)return;
   const now=audio.currentTime;
   if(kind==='miss'){
     QuizSound.tone(now,247,.119,.21,'triangle');
     QuizSound.tone(now+.095,185,.119,.21,'triangle');
   }else if(kind==='reveal')QuizSound.tone(now,156,.119,.21,'sine',56);
 };
 window.track=action=>{
   QuizSound.setMuted(music.muted||action==='pause');
   if(action==='start'||action==='stop')music.currentTime=0;
   if(action==='start'||action==='resume'){
     QuizSound.prepare();music.play().catch(()=>{});
   }else music.pause();
 };
}
})();


(()=>{
 const key='sports-2000-ultimate-nba-classic-v1';
 let wins=0,losses=0;
 try{[wins,losses]=JSON.parse(localStorage.getItem(key)||'[0,0]')}catch{}
 // Local file frames may not have persistent storage. Recover the menu's last record.
 const previous=new URLSearchParams(location.hash.slice(1)).get('record');
 if(parent!==window&&previous&&/^\d+,\d+$/.test(previous)){
  const [w,l]=previous.split(',').map(Number);
  wins=Math.max(w,wins);losses=Math.max(l,losses);
 }
 const record=document.createElement('div');record.className='record05';record.setAttribute('aria-live','polite');
 record.innerHTML='<span class="win05"></span><span class="loss05"></span>';
 document.querySelector('nav').prepend(record);
 function paint(){
  record.firstChild.textContent='W '+wins;record.lastChild.textContent='L '+losses;
  record.title=wins+' wins, '+losses+' losses';record.setAttribute('aria-label',record.title);
 }
 window.recordQuizResult=won=>{
  if(won)wins++;else losses++;
  paint();try{localStorage.setItem(key,JSON.stringify([wins,losses]))}catch{}
 };
 paint();
})();


