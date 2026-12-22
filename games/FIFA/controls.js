(()=>{
const cfg=window.sportBrowser;
const trigger=document.getElementById(cfg.trigger);
const panel=document.createElement('dialog');panel.id='browseSports';
panel.innerHTML='<div class="sHead"><strong>Browse all squads</strong><button type="button" class="sReset">Reset filters</button><button class="sClose" aria-label="Close">×</button></div><p>Choose a club or nation, or search for a player.</p><input type="search" aria-label="Search teams or players" placeholder="Search clubs, nations or players"><div class="sPeriod"><div class="sPeriodTitle">Era or season</div><div class="sYears" role="group" aria-label="Era or season"></div></div><div class="sGroups" role="group" aria-label="Squad type"></div><div class="sTeams"></div>';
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
document.getElementById('pitchYear').addEventListener('change',event=>{
 year=event.target.value==='all'?'':event.target.value;
});
function chip(box,label,on,fn){
 const b=document.createElement('button');b.textContent=label;b.type='button';b.setAttribute('aria-pressed',String(on));b.onclick=fn;box.append(b);return b;
}
function render(){
 const years=find('.sYears'),types=find('.sGroups'),list=find('.sTeams');
 years.replaceChildren();types.replaceChildren();list.replaceChildren();
 find('.sPeriodTitle').textContent=year?(year==='2026-27'?'Season':'Era')+' · '+cfg.label(year):'Era or season';
 chip(years,'Since 2005',!year,()=>{selected='';year='';render()});
 for(const y of cfg.years)chip(years,cfg.label(y),year===y,()=>{selected='';year=year===y?'':y;render()});
 for(const [id,name] of Object.entries({'':'All',...cfg.groups})){
  chip(types,name,group===id,()=>{
   selected='';group=id;showAllNations=false;
   render();list.scrollTop=0;
  });
 }
 const q=search.value.trim().toLowerCase();
 nationToggle.hidden=group!=='nations'||!!q;
 nationToggle.textContent=showAllNations?'Show featured nations':'Show all nations';
 nationToggle.setAttribute('aria-expanded',String(showAllNations));
 const choices=cfg.list(year,group,q,showAllNations);
 const online=document.createElement('a');
 online.href='https://www.espn.com/search/_/q/'+encodeURIComponent(q);
 online.textContent='Search ESPN online';online.target='_blank';online.rel='noopener noreferrer';
 panel.querySelector('.onlineSearch')?.remove();
 if(q){online.className='onlineSearch';panel.append(online)}
 function choose(key){
  selected=key;resume=false;panel.close();cfg.open(key,year,group);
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
  const end=group==='nations'&&!q?choices.length:Math.min(choices.length,limit+100);
  for(const [key,name,player] of choices.slice(limit,end)){
   if(!player){chip(list,name,selected===key,()=>choose(key));continue}
   const entry=document.createElement('div');entry.className='sEntry';list.append(entry);
   const main=player.teams[0];
   const b=playerButton(entry,player.name,main.key);
   b.className='sPlayer';
   if(player.extra){
    const extra=document.createElement('small');extra.className='sFact';extra.textContent=player.extra;b.append(extra);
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
find('.sReset').onclick=()=>{showAllNations=false;year=group=selected=search.value='';if(cfg.isPreview())cfg.reset();panel.querySelectorAll('details').forEach(d=>d.open=false);render()};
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
 const sync=()=>{b.textContent=music.muted?'♫ ×':'♫';b.title=music.muted?'Enable music':'Mute music';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(!music.muted))};
 b.onclick=()=>{music.muted=!music.muted;sync();if(!music.muted&&cfg.playing())music.play().catch(()=>{})};sync();
 window.track=action=>{if(action==='start'||action==='stop')music.currentTime=0;if(action==='start'||action==='resume')music.play().catch(()=>{});else music.pause()};
}
})();


