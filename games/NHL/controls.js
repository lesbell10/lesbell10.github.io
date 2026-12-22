(()=>{
const cfg=window.sportBrowser;
const trigger=document.getElementById(cfg.trigger);
const panel=document.createElement('dialog');panel.id='browseSports';
panel.innerHTML='<div class="sHead"><strong>Browse all squads</strong><button type="button" class="sReset">Reset filters</button><button class="sClose" aria-label="Close">×</button></div><p>Choose a club or nation, or search for a player.</p><input type="search" aria-label="Search teams or players" placeholder="Search clubs, nations or players"><div class="sPeriod"><div class="sPeriodTitle">Era or season</div><div class="sYears" role="group" aria-label="Era or season"></div></div><div class="sGroups" role="group" aria-label="Squad type"></div><select class="sBirthplace" aria-label="Filter clubs by player birthplace" hidden></select><div class="sTeams"></div>';
document.body.append(panel);
const find=s=>panel.querySelector(s),search=find('input');
let year='',group='',selected='',resume=false,showAllNations=false;
const nationToggle=document.createElement('button');
nationToggle.type='button';nationToggle.className='sNationToggle';
nationToggle.setAttribute('aria-controls','squadResults');
find('.sTeams').id='squadResults';
panel.append(nationToggle);
nationToggle.onclick=()=>{
 showAllNations=!showAllNations;
 render();find('.sTeams').scrollTop=0;
};
const birthplace=find('.sBirthplace');
birthplace.add(new Option('Player birthplace · Anywhere',''));
for(const option of cfg.birthplaces)if(option.value)birthplace.add(new Option('Born in '+option.text,option.value));
birthplace.onchange=()=>{selected='';render();find('.sTeams').scrollTop=0};
function chip(box,label,on,fn){
 const b=document.createElement('button');b.textContent=label;b.type='button';b.setAttribute('aria-pressed',String(on));b.onclick=fn;box.append(b);return b;
}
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
  p.extra=counts.get(p.terms[0])>1?[p.role,p.number!=null?'#'+p.number:'',p.season!==period?p.season:''].filter(Boolean).join(' · '):'';
 }
 index.set(key,people);
 return people;
}
cfg.list=(year,group,q,filter='',expanded=false)=>{
 const query=fold(q),period=year||'all',teams=[],hits=[];
 const clubs=group==='nations'?[]:cfg.clubs(year,filter);
 const nations=group==='clubs'?[]:cfg.nations(year,expanded||!!query).map(({key,name,label})=>({
  team:key,label,aliases:[name,cfg.nationCodes[name]]
 }));
 for(const {team,label,aliases,eligible} of [...clubs,...nations]){
  if(!query||[label,team,...aliases].some(term=>fold(term).includes(query)))teams.push([team,label]);
  if(!query||(!group&&team.startsWith('nation:')))continue;
  for(const p of roster(team,period)){
   if(eligible&&!eligible.has(p.id))continue;
   if(!p.terms.some(term=>term.includes(query)))continue;
   const rank=p.terms.includes(query)?0:p.terms.some(term=>term.startsWith(query))?1:2;
   const detail=label+' · '+(year||'Since 2005');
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
// The open lineup keeps its team and filter even if the search dialog is edited.
const teamEra=document.getElementById('pitchYear');
const teamTitle=document.getElementById('pitchName');
document.getElementById('pitchBack').onclick=open;
teamEra.addEventListener('keydown',event=>event.stopPropagation());
function showTeam(key,label){
 const filter=birthplace.value;
 const options=['',...cfg.years].map(period=>{
  const option=new Option(period?cfg.label(period):'Since 2005',period||'all');
  option.disabled=!cfg.available(key,period,filter);
  return option;
 });
 teamTitle.textContent=label;
 teamEra.replaceChildren(...options);
 teamEra.value=year||'all';
 teamEra.onchange=()=>{
  if(teamEra.selectedOptions[0]?.disabled)return;
  year=teamEra.value==='all'?'':teamEra.value;
  selected=key;
  birthplace.value=filter;
  cfg.open(key,year,filter);
 };
 cfg.open(key,year,filter);
}
function render(){
 const years=find('.sYears'),types=find('.sGroups'),list=find('.sTeams');
 years.replaceChildren();types.replaceChildren();list.replaceChildren();
 find('.sPeriodTitle').textContent=year?(year==='2026-27'?'Season':'Era')+' · '+cfg.label(year):'Era or season';
 chip(years,'Since 2005',!year,()=>{selected='';year='';render()});
 for(const y of cfg.years)chip(years,cfg.label(y),year===y,()=>{selected='';year=year===y?'':y;render()});
 for(const [id,name] of Object.entries({'':'All',...cfg.groups})){
  chip(types,name,group===id,()=>{
   selected='';group=id;showAllNations=false;birthplace.value='';
   render();list.scrollTop=0;
  });
 }
 birthplace.hidden=group!=='clubs';
 const q=search.value.trim().toLowerCase();
 nationToggle.hidden=group!=='nations'||!!q;
 nationToggle.textContent=showAllNations?'Show featured nations':'Show all nations';
 nationToggle.setAttribute('aria-expanded',String(showAllNations));
 const choices=cfg.list(year,group,q,birthplace.value,showAllNations);
 function choose(key,label){
  selected=key;resume=false;panel.close();showTeam(key,label);
 }
 // Keep search open behind the card so closing it restores focus and filters.
 function playerButton(box,label,key){
  const button=document.createElement('button');
  button.type='button';button.textContent=label;
  button.setAttribute('aria-haspopup','dialog');
  button.onclick=()=>cfg.openPlayer(key,year);
  box.append(button);
  return button;
 }
 let limit=0;
 function page(){
  const end=Math.min(choices.length,limit+100);
  for(const [key,name,player] of choices.slice(limit,end)){
   if(!player){chip(list,name,selected===key,()=>choose(key,name));continue}
   const entry=document.createElement('div');entry.className='sEntry';list.append(entry);
   const main=player.teams[0];
   const b=playerButton(entry,player.name,main.key);
   b.className='sPlayer';
   if(main.extra){
    const extra=document.createElement('small');extra.className='sFact';extra.textContent=main.extra;b.append(extra);
   }
   const detail=document.createElement('small');detail.textContent=main.detail;b.append(detail);
   if(player.teams.length>1){
    const others=document.createElement('details'),toggle=document.createElement('summary');
    const n=player.teams.length-1;
    toggle.textContent=n+(n===1?' more team':' more teams');
    others.append(toggle);entry.append(others);
    for(const team of player.teams){
     if(team!==main)playerButton(others,team.detail,team.key);
    }
   }
  }
  limit=end;
  if(limit<choices.length){
   const more=document.createElement('button');more.type='button';more.className='sMore';
   more.textContent='Show more results';more.onclick=()=>{more.remove();page()};list.append(more);
  }
 }
 page();
 if(!choices.length)list.textContent='No matches. Try another era or reset filters.';
}
function open(){
 resume=cfg.pause?.()||false;
 if(!cfg.isPreview()){selected='';showAllNations=false}
 render();panel.showModal();find('.sClose').focus();
}
trigger.onclick=open;trigger.setAttribute('aria-controls',panel.id);
if(cfg.second)document.getElementById(cfg.second).onclick=open;
find('.sClose').onclick=()=>panel.close();
find('.sReset').onclick=()=>{showAllNations=false;year=group=selected=search.value=birthplace.value='';if(cfg.isPreview())cfg.reset();render()};
search.oninput=()=>{selected='';render();find('.sTeams').scrollTop=0};
panel.addEventListener('click',event=>{
 if(event.target!==panel)return;
 const r=panel.getBoundingClientRect();
 if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)panel.close();
});
panel.addEventListener('close',()=>{if(resume)cfg.resume();resume=false});
panel.addEventListener('keydown',e=>e.stopPropagation());
window.browseTeams=open;
if(cfg.music){
 const music=new Audio('kickoff.mp3');music.volume=.42;music.loop=true;
 const b=document.createElement('button');b.className='sMusic';trigger.before(b);
 const sync=()=>{QuizSound.setMuted(music.muted);b.textContent=music.muted?'♫ ×':'♫';b.title=music.muted?'Enable sound':'Mute sound';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(!music.muted))};
 b.onclick=()=>{music.muted=!music.muted;sync();if(!music.muted&&cfg.playing())music.play().catch(()=>{})};sync();
 window.track=action=>{if(action==='start')QuizSound.prepare();if(action==='start'||action==='stop')music.currentTime=0;if(action==='start'||action==='resume')music.play().catch(()=>{});else music.pause()};
}
})();


(()=>{
 const key='sports-2000-ultimate-nhl-classic-v1';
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
 document.querySelector('header').prepend(record);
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


