'use strict';
(() => {
  const games = new Map();
  window.Arcade = {register:(key,game)=>games.set(key,game)};
  const $ = id=>document.getElementById(id);
  const root=$('play'), dialog=$('modal');
  const sports=['FIFA','NHL','NBA'];
  const raw=new URLSearchParams(location.search).get('sport')?.toUpperCase();
  const sport=sports.includes(raw)?raw:'FIFA';
  const n=sports.indexOf(sport), pickSport=(...items)=>items[n];
  const slots=pickSport('GK LB CB CB RB DM CM LW AM RW ST','LW C RW D D G','PG SG SF PF C').split(' ');
  const modes={
    draft:[pickSport('Draft XI','Draft Six','Draft Five'),'Squad builder','Build a squad under budget, then coach it through three knockout rounds.'],
    tactics:[pickSport('Match Director','Bench Boss','Play Caller'),'Strategy',pickSport('Read the press, control possession and create chances.','Read the forecheck, manage your shifts and break through on goal.','Call the offense, anticipate screens and get a stop in the clutch.')],
    grid:['Roster Grid','Puzzle','Find nine different players who fit both their row and column.'],
    scout:['Scout Files','Deduction','Identify three mystery stars. Spend your scouting credits wisely.'],
    shots:[pickSport('Penalty Rush','Breakaway','Three-Point Tour'),'Skill',pickSport('Beat the keeper. Pick a top corner for a bonus.','Go high or slip the puck through the five-hole.','Shoot from five spots and sink the money balls.')]
  };
  const esc=text=>String(text??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const icons={
    FIFA:'<circle cx="12" cy="12" r="9.8"/><path d="m12 7 5 3-2 6H9l-2-6zM12 7V3m-5 7L3 9m14 1 4-1m-6 7 2 4m-8-4-2 4"/>',
    NHL:'<g transform="rotate(-20 12 12)"><ellipse cx="12" cy="9" rx="10" ry="4.5"/><path d="M2 9v6c0 6 20 6 20 0V9M6 13v3m4-2v3m4-3v3m4-4v3"/></g>',
    NBA:'<circle cx="12" cy="12" r="9.8"/><path d="M5 5l14 14M19 5 5 19M12 2a10 10 0 0 0 10 10M2 12a10 10 0 0 1 10 10"/>',
    arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',back:'<path d="M20 12H4m7-7-7 7 7 7"/>',
    x:'<path d="m6 6 12 12M18 6 6 18"/>',
    cup:'<path d="M6 3h12v5q0 7-6 8-6-1-6-8ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 4v5m-5 0h10"/>',
    music:'<path d="M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8m3-11q6 7 0 14"/>',
    mute:'<path d="M3 9h4l5-5v16l-5-5H3Zm13 0 6 6m-6 0 6-6"/>',
    help:'<circle cx="12" cy="12" r="10"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3v.2"/>',
    restart:'<path d="M4 10a8 8 0 1 1 0 5M4 4v6h6"/>'
  };
  const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${icons[k]}</svg>`;
  const btn=(label,action,value='',style='')=>`<button class="btn ${esc(style)}" data-act="${esc(action)}" data-val="${esc(value)}">${esc(label)}</button>`;
  const face=p=>{
    const parts=p.name.split(' ');
    const initials=parts[0][0]+(parts.length>1?parts.at(-1)[0]:'');
    return `<span class="face" aria-hidden="true" data-pic="${esc(p.pic)}"><span>${esc(initials)}</span></span>`;
  };
  // Use only packaged images. Load the original photo sheets for visible cards on demand.
  const batches=new Map(), pending=new Set();
  function fill(el){
    if(!el.isConnected||el.querySelector('img'))return;
    const [batch,offset]=el.dataset.pic.split('/').map(Number);
    if(!batches.has(batch)){
      if(pending.has(batch))return;
      pending.add(batch);
      const file=document.createElement('script');
      file.src='../'+sport+'/portraits/ref-'+batch+'.js';
      file.onload=file.onerror=()=>{file.remove();pending.delete(batch)};
      document.head.append(file);
      return;
    }
    const src=batches.get(batch)[offset];
    if(!src||!src.startsWith('data:image/'))return;
    const img=new Image();img.alt='';img.decoding='async';
    img.onerror=()=>img.remove();img.src=src;el.append(img);
  }
  window.PortraitRefs=(batch,refs)=>{
    batches.set(batch,refs);
    document.querySelectorAll('.face[data-pic^="'+batch+'/"]').forEach(fill);
    if(batches.size>30)batches.delete(batches.keys().next().value);
  };
  const observer=new IntersectionObserver(entries=>{
    for(const item of entries)if(item.isIntersecting){observer.unobserve(item.target);fill(item.target)}
  },{rootMargin:'100px'});
  function portraits(){
    observer.disconnect();
    root.querySelectorAll('.face[data-pic]:not([data-pic=""])').forEach(el=>{
      if(batches.has(Number(el.dataset.pic.split('/')[0])))fill(el);else observer.observe(el);
    });
  }
  new MutationObserver(changes=>{
    if(changes.some(change=>[...change.addedNodes].some(node=>node.nodeType===1&&node.tagName!=='IMG')))portraits();
  }).observe(root,{childList:true,subtree:true});
  const mem={};
  let storage=true;
  const key='lineups10.arcade.1.'+sport;
  function get(tag,initial=null){
    try{return JSON.parse(localStorage.getItem(tag)??'null')??mem[tag]??initial}
    catch{return mem[tag]??initial}
  }
  function set(tag,v){
    mem[tag]=v;
    try{localStorage.setItem(tag,JSON.stringify(v))}catch{storage=false}
  }
  const data=get(key,{saves:{},stats:{},difficulty:1});
  let players,teams,ctx,run,mode,ready=false,audio,dispose,noticeTimer;
  let sound=get('lineups10.arcade.sound',true);
  const levels=['Rookie','Pro','Elite'];
  function announce(message){
    $('status').textContent=message;
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>$('status').textContent='',3000);
  }
  function save(){
    set(key,data);
    if(!storage)announce('Storage unavailable. Progress lasts until you close this page.');
  }
  function updateSound(){
    $('sound').innerHTML=icon(sound?'music':'mute');
    $('sound').setAttribute('aria-pressed',sound);
    $('sound').title=sound?'Mute sound':'Enable sound';
  }
  function tone(freq=530,volume=.03){
    if(!sound||!window.AudioContext)return;
    try{
      audio??=new AudioContext();
      if(audio.state==='suspended')audio.resume();
      const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
      o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*1.25,t+.09);
      g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0001,t+.12);
      o.connect(g);g.connect(audio.destination);o.start();o.stop(t+.14);
    }catch{}
  }
  function pop(title,body){
    $('sheet').innerHTML=`<div class="sheet-head"><h2 id="modalName">${esc(title)}</h2><button class="icon" aria-label="Close" data-ui="dismiss">${icon('x')}</button></div>${body}`;
    if(!dialog.open)dialog.showModal();
  }
  function records(){
    const list=Object.entries(modes).map(([id,[title]])=>{
      const s=data.stats[id]||{};
      return `<tr><th scope="row">${title}</th><td>${s.wins||0} / ${s.played||0}</td><td>${s.played?s.best.toLocaleString():'—'}</td></tr>`;
    }).join('');
    pop(sport+' records',`<table><thead><tr><th>Game</th><th>Wins / Plays</th><th>Best</th></tr></thead><tbody>${list}</tbody></table><p>Scores are saved on this device. Only completed games count.</p>`);
  }
  function help(){
    pop(modes[mode][0],`<ol>${games.get(mode).help(ctx).map(line=>'<li>'+esc(line)+'</li>').join('')}</ol><button class="btn primary" data-ui="dismiss">Got it</button>`);
  }
  // A saved RNG cursor makes a resumed game identical to uninterrupted play.
  function context(session){
    const rng=()=>{
      let x=session.seed;x^=x<<13;x^=x>>>17;x^=x<<5;session.seed=x>>>0;
      return session.seed/4294967296;
    };
    const shuffle=input=>{
      const a=Array.from(input);
      for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
      return a;
    };
    return {sport,players,teams,slots,difficulty:session.difficulty,state:session.state,rng,shuffle,
      pick:list=>list[Math.floor(list.length*rng())],esc,btn,face,finish,dispatch,icon,tone,
      paused:()=>document.hidden||dialog.open||!!session.result};
  }
  function finish(score,won,summary){
    if(run.result)return;
    score=Math.max(0,Math.round(score)||0);
    const record=data.stats[mode]??={played:0,wins:0,best:0};
    run.result={score,won,summary,high:score>record.best};
    record.played++;if(won)record.wins++;
    record.best=Math.max(record.best,score);
    delete data.saves[mode];save();tone(won?920:255,.055);
  }
  function draw(){
    dispose?.();dispose=null;
    if(run.result){
      const r=run.result;
      root.innerHTML=`<section class="panel medal"><div class="medal-art">${icon(r.won?'cup':sport)}</div>
        <p class="eyebrow">${r.high?'Personal best':r.won?'Victory':'Game over'}</p>
        <h2>${r.score.toLocaleString()} <small>PTS</small></h2>
        <p>${esc(r.summary)}</p><div class="again"><button class="btn primary" data-ui="again">Play again ${icon('restart')}</button>
        <a class="btn" href="#lobby">More games</a></div></section>`;
      scrollTo(0,0);return;
    }
    const game=games.get(mode);
    const old=document.activeElement;
    const keep=old?.dataset?.act&&old.matches(':focus-visible')?[old.dataset.act,old.dataset.val]:null;
    root.innerHTML=game.render(ctx);
    if(keep)[...root.querySelectorAll('button[data-act]')].find(b=>b.dataset.act===keep[0]&&b.dataset.val===keep[1])?.focus({preventScroll:true});
    dispose=game.after?.(ctx,root);
    if(typeof dispose!=='function')dispose=null;
  }
  function dispatch(action,value=''){
    if(!run||run.result||dialog.open)return;
    games.get(mode).act(ctx,action,value);
    if(!run.result){run.state=ctx.state;save()}
    draw();
  }
  function launch(id,replace=false){
    const game=games.get(id);
    mode=id;
    run=(!replace&&data.saves[id])||{difficulty:data.difficulty,seed:crypto.getRandomValues(new Uint32Array(1))[0]||1};
    ctx=context(run);
    if(!run.state){run.state=ctx.state=game.start(ctx);data.saves[id]=run;save()}
    const title=modes[id][0];
    document.title=title+' | '+sport+' • Lineups10';
    $('intro').innerHTML=`<div class="game-head"><a href="#lobby" class="icon" aria-label="All five games" title="Save and return">${icon('back')}</a>
    <div><p class="eyebrow">${sport} &nbsp; / &nbsp; ${levels[run.difficulty]}</p><h1>${title}</h1></div>
    <button class="icon" data-ui="restart" aria-label="Restart" title="Restart">${icon('restart')}</button>
    <button class="btn" data-ui="rules" aria-label="How to play">${icon('help')}<span>How to play</span></button></div>`;
    draw();scrollTo(0,0);
  }
  function artwork(id,stars){
    if(id==='draft')return stars.map((p,i)=>`<span class="art-card art-${i}">${face(p)}<b>${p.ovr}</b><small>${p.pos}</small></span>`).join('');
    if(id==='scout')return `<div class="scan"><span>?</span><i></i></div><div class="print"></div>`;
    if(id==='grid')return `<div class="nine">${[1,0,1,0,1,0,1,1,0].map((v,i)=>'<i>'+(v?i===4?'?':icon(sport):'')+'</i>').join('')}</div>`;
    if(id==='shots')return `<div class="bull">${icon(sport)}</div>`;
    const marks=pickSport('<path d="M20 14h240v142H20zM140 14v142M20 48h38v74H20m240-74h-38v74h38"/><circle cx="140" cy="85" r="22"/>','<rect x="15" y="14" width="250" height="142" rx="48"/><path d="M140 14v142M97 14v142m86-142v142"/><circle cx="140" cy="85" r="20"/><circle cx="68" cy="50" r="20"/><circle cx="68" cy="120" r="20"/><circle cx="211" cy="50" r="20"/><circle cx="211" cy="120" r="20"/>','<path d="M20 14h240v142H20zM140 14v142M20 24h30a62 62 0 0 1 0 122H20m240 0h-30a62 62 0 0 1 0-122h30M20 62h52v46H20m240 0h-52V62h52"/><circle cx="140" cy="85" r="22"/>');
    return `<svg viewBox="0 0 280 170" aria-hidden="true" class="diagram"><g fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="2">${marks}</g>
    <path d="M65 102 121 57 182 114Q218 128 225 60" fill="none" stroke="#e7ff86" stroke-width="3.5" stroke-dasharray="6 5"/>
    <path d="m213 70 14-22 7 25" fill="#e7ff86"/>
    ${[[65,102],[121,57],[182,114],[103,119],[164,55],[210,90]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="10" stroke="white" stroke-width="2.5" fill="${i<3?'#3886fe':'#ff4756'}"/>`).join('')}</svg>`;
  }
  function lobby(){
    mode=null;run=null;ctx=null;document.title=sport+' Arcade | Lineups10';
    const featured=pickSport(
      ['Lionel Messi','Cristiano Ronaldo','Erling Haaland'],
      ['Connor McDavid','Sidney Crosby','Alex Ovechkin'],
      ['LeBron James','Stephen Curry','Kobe Bryant']
    );
    const ranked=players.filter(p=>p.pic).sort((a,b)=>b.ovr-a.ovr);
    const stars=featured.map(name=>ranked.find(p=>p.name===name)).filter(Boolean);
    for(const p of ranked){
      if(stars.length===3)break;
      if(!stars.some(other=>p.id===other.id))stars.push(p);
    }
    $('intro').innerHTML=`<div class="lobby-top"><div><a class="parent" href="../${sport}/index.html">${icon('back')} ${sport} home</a>
      <h1>${sport} <em>Arcade</em></h1></div><div class="setting"><p class="eyebrow">New game difficulty</p>
      <div class="switch" role="group" aria-label="New game difficulty">${levels.map((level,i)=>`<button aria-pressed="${data.difficulty===i}" data-ui="level" data-index="${i}">${level}</button>`).join('')}</div></div></div>`;
    root.innerHTML=`<div class="shelf">${Object.entries(modes).map(([id,[title,category,desc]],i)=>{
      const active=data.saves[id],stats=data.stats[id];
      return `<a class="tile tile-${id}" href="#${id}" aria-label="${active?'Resume':'Play'} ${title}">
        <span class="art" aria-hidden="true">${artwork(id,stars)}</span>
        <span class="tile-copy"><span class="genre">${category}</span><strong>${title}</strong><span class="description">${desc}</span>
        <span class="go">${active?'Resume · '+levels[active.difficulty]:'Play'} ${icon('arrow')}</span></span>
        ${stats?`<small class="best">${icon('cup')} ${stats.best.toLocaleString()}</small>`:''}</a>`;
    }).join('')}</div><div class="fine"><span>${new Set(players.map(p=>p.id)).size.toLocaleString('en-CA')} players · ${teams.length} teams · Since 2005</span><span>${storage?'Progress saves on this device':'Session only'}</span></div>`;
  }
  function route(){
    if(!ready)return;
    if(dialog.open)dialog.close();
    dispose?.();dispose=null;
    const dest=location.hash.slice(1);
    if(games.has(dest))launch(dest);else lobby();
    scrollTo(0,0);
  }
  function init(){
    document.body.dataset.sport=sport;
    $('sports').innerHTML=sports.map(k=>`<a href="?sport=${k}" ${k===sport?'aria-current="page"':''}>${icon(k)} ${k}</a>`).join('');
    $('records').innerHTML=icon('cup');$('records').onclick=records;
    updateSound();$('sound').onclick=()=>{sound=!sound;set('lineups10.arcade.sound',sound);updateSound();if(sound)tone()};
    document.addEventListener('click',event=>{
      const el=event.target.closest('[data-ui],[data-act]');
      if(!el||el.disabled)return;
      tone(420);
      const {ui,act,val,index}=el.dataset;
      if(act&&root.contains(el)){dispatch(act,val??'');return}
      if(ui==='rules')help();
      if(ui==='restart'){
        if(run.result)launch(mode,true);
        else pop('Restart '+modes[mode][0]+'?',`<p>This replaces the current run. Your records stay on this device.</p><div class="again"><button class="btn" data-ui="dismiss">Keep playing</button><button class="btn primary" data-ui="again">Restart</button></div>`);
      }
      if(ui==='again'){dialog.close();launch(mode,true)}
      if(ui==='dismiss')dialog.close();
      if(ui==='level'){
        data.difficulty=Number(index);save();
        document.querySelectorAll('.switch button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.index===index));
      }
    });
    window.addEventListener('hashchange',route);
    const file=document.createElement('script');
    file.src=sport.toLowerCase()+'-pool.js';
    file.onload=()=>{
      players=window.ArcadePool.map(([id,name,team,pos,ovr,era,pic,season])=>({id,name,team,pos,ovr,era,pic,season}));
      teams=[...new Set(players.map(p=>p.team))];
      ready=true;route();
    };
    file.onerror=()=>{$('intro').innerHTML='<h1>Roster unavailable</h1><a class="btn" href="../index.html">Back to games</a>'};
    document.head.append(file);
  }
  document.addEventListener('DOMContentLoaded',init,{once:true});
})();
