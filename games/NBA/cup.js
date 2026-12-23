'use strict';
(() => {
  const $=id=>document.getElementById(id), R=CupRules, hub=$('cupHub'), dialog=$('cupDialog');
  const key='sports-2000-ultimate-nba-v1';
  const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  const fmt=n=>n.toLocaleString('en-US');
  function node(tag,text,cls=''){
    const el=document.createElement(tag);
    el.className=cls;el.textContent=text;
    return el;
  }
  function button(label,action,cls='blueAction'){
    const b=node('button',label,cls);b.onclick=action;return b;
  }
  function text(id,val){$(id).textContent=val}
  const pro=R.tiers.indexOf('Pro');
  let data={level:pro,saves:{},book:{cups:0,played:0,wins:0,best:0,badges:[],high:{},history:[]}};
  try {
    const stored=JSON.parse(localStorage.getItem(key));
    if(stored?.book && stored.saves)data=stored;
  } catch {$('cupWarning').hidden=false}
  // Migrate the previous Rookie default without changing saved runs or later choices.
  if(data.level===0 && !data.levelChosen)data.level=pro;
  const {book,saves}=data;
  function save(){
    try{localStorage.setItem(key,JSON.stringify(data))}
    catch{$('cupWarning').hidden=false}
  }

  const navigation=performance.getEntriesByType('navigation')[0];
  const freshVisit=!navigation||navigation.type==='navigate';
  let focusCupOnPlay=freshVisit;
  let mode=freshVisit?'cup':'career',run=null,fixture=null,screen='home',timer=0,lastTick=0;
  const music=new Audio('kickoff.mp3');
  music.loop=true;music.volume=.24;
  function syncSound(){
    const muted=!!data.muted;
    QuizSound.setMuted(muted);
    music.muted=muted;
    const b=$('cupSound');
    b.setAttribute('aria-pressed',String(!muted));
    b.title=muted?'Enable sound':'Mute sound';
    b.setAttribute('aria-label',b.title);
    b.firstChild.firstChild.setAttribute('href',muted?'#sound-off':'#sound-on');
  }
  $('cupSound').onclick=()=>{data.muted=!data.muted;save();syncSound();if(timer)play();else if(screen==='career')career.syncAudio()};
  function play(){if(!music.muted)music.play().catch(()=>{})}
  function note(freq=520){
    const ctx=QuizSound.prepare();
    if(ctx)QuizSound.tone(ctx.currentTime+.006,freq,.13,.18,'sine',freq*1.18);
  }
  function selectNav(active,focus=false){
    for(const button of $('cupNav').children){
      if(button.id===active)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
    if(focus)focusNav(active);
  }
  function focusNav(active){
    let target=$(active);
    if(active==='cupPlay' && focusCupOnPlay){
      focusCupOnPlay=false;
      if(mode==='cup')target=document.querySelector('[data-mode="cup"]');
    }
    target.focus({preventScroll:true});
  }
  function view(name){
    screen=name;hub.dataset.view=name;
    $('cupHome').hidden=name!=='home';$('cupMatch').hidden=name!=='match';
    $('cupBook').hidden=!['records','end'].includes(name);
    $('career').hidden=name!=='career';
    const match=name==='match'||name==='career';
    $('cupStage').hidden=!match;$('cupNav').hidden=match;
    $('cupPause').hidden=!match;$('cupGuide').hidden=match;
    selectNav(name==='records'?'cupRecords':'cupPlay');
    hub.scrollTop=0;
  }
  const career=createCareer({modal,button,node,leave,note,play,stop:hold});
  const newCareer=button('New career',()=>{view('career');career.open(true)});
  newCareer.id='newCareer';
  $('kickCup').after(newCareer);
  const intros={
    career:['NBA manager career','Build a','Dynasty','Choose from 30 teams. Play 10 league games and finish in the top 16 to make the playoffs.','New career'],
    cup:['NBA playoffs','Road to','Glory','Guess the team or find the missing player. Win two of three qualifiers, then take four playoff games.','Start cup']
  };
  function home(selected=mode){
    run=fixture=null;
    mode=selected;
    view('home');syncSound();hub.dataset.selected=mode;
    const [tag,line,gold,copy,action]=intros[mode],resume=saves[mode];
    text('cupTag',tag);
    $('cupTitle').replaceChildren(node('span',line),node('strong',gold));
    text('cupSummary',resume?'Continue at '+R.label(resume)+' with '+fmt(resume.score)+' points.':copy);
    $('kickCup').firstChild.textContent=resume?'Resume':action;
    $('cupLevel').hidden=mode!=='cup';
    $('cupLevel').querySelector('span').textContent=resume?'Options':R.tiers[data.level];
    for(const b of document.querySelectorAll('[data-mode]')){
      const m=b.dataset.mode;
      b.setAttribute('aria-pressed',String(m===mode));
      b.querySelector('small').textContent=m==='career'?career.caption():saves.cup?'Resume · '+R.label(saves.cup):'7 games';
    }
    newCareer.hidden=mode!=='career'||!career.hasSave();
    if(mode==='career')career.home();
    $('cupImage').src=mode==='career'?'career.svg':'cup.svg';
  }
  for(let i=0;i<46;i++){
    const flake=node('i','');
    flake.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*93+'%;rotate:'+Math.random()*155+'deg;animation-delay:-'+Math.random()*6+'s';
    $('cupFlecks').append(flake);
  }
  for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>home(b.dataset.mode);
  function browseSquads(){
    const frame=document.createElement('iframe');
    frame.title='Browse all squads';
    frame.allow='autoplay';
    const flags=new URLSearchParams({view:'teams',muted:data.muted?'1':'0'});
    frame.src='classic.html#'+flags;
    $('original').hidden=false;
    hub.hidden=true;
    $('original').append(frame);
    frame.onload=()=>frame.focus();
  }
  $('cupBrowse').onclick=browseSquads;
  function exitSquads(tab){
    $('original').querySelector('iframe')?.remove();
    $('original').hidden=true;
    hub.hidden=false;home();
    if(tab)selectNav(tab,true);
  }
  $('menuBack').onclick=()=>exitSquads();
  $('menuPlay').onclick=()=>exitSquads('cupPlay');
  window.addEventListener('message',event=>{
    const frame=$('original').querySelector('iframe');
    if(!frame||event.source!==frame.contentWindow)return;
    if(event.data?.topic==='squads-home'){$('menuBack').click();return}
    if(event.data?.topic!=='quiz-state')return;
    const {muted}=event.data;
    if(typeof muted==='boolean')data.muted=muted;
    save();
  });
  $('cupPlay').onclick=()=>{home();focusNav('cupPlay')};
  $('cupRecords').onclick=records;

  function modal(title,...content){
    text('cupDialogTitle',title);
    $('cupBody').replaceChildren(...content);
    if(!dialog.open)dialog.showModal();
  }
  function guide(){
    const para=(label,detail)=>{
      const p=node('p','');p.append(node('b',label+' '),detail);return p;
    };
    return [
      para('Team','Start with the point guard. Tap a hidden jersey to reveal that player for 80 points off the possible score.'),
      para('Missing player','Look at the team, era and four teammates. Tap the gold jersey to reveal its number for 80 points when available. Choose A–D or tap an answer.'),
      para('Points','A correct pick earns 1,000 plus 5 per second left and 100 per previous consecutive win (up to 500), less reveals. A miss breaks the streak.'),
      para('Cup run','Win two of three qualifiers to advance. Sweep the qualifiers to earn a 15-second overtime game after a playoff miss. Win four playoff games for the title.'),
      para('Controls','Press P or Escape to pause. Save and exit to continue later on this browser.')
    ];
  }
  $('cupGuide').onclick=()=>mode==='career'&&['career','home'].includes(screen)?career.guide():modal('How to play',...guide(),button('Got it',()=>dialog.close(),'goldAction'));
  $('cupClose').onclick=()=>dialog.close();
  $('cupLevel').onclick=()=>{
    if(saves[mode]){
      modal('Saved run',node('p',R.label(saves[mode])+' · '+fmt(saves[mode].score)+' points'),
        button('Resume',()=>{dialog.close();launch()},'goldAction'),
        button('Discard this run',()=>modal('Discard run?',node('p','This removes your saved game. Earned badges stay in Records.'),
          button('Discard',()=>{delete saves[mode];save();dialog.close();home()}),button('Keep playing',()=>dialog.close(),'textAction')),'textAction'));
    }
    else modal('Cup difficulty',...R.tiers.map((level,i)=>{
      const b=button(level,()=>{data.level=i;data.levelChosen=true;save();dialog.close();home()},'tierChoice');
      b.append(node('small',['Featured teams · 45s opener','All 30 teams · 35s opener','Tougher rivals · 28s opener'][i]));
      b.autofocus=data.level===i;
      b.setAttribute('aria-pressed',String(data.level===i));return b;
    }));
  };
  function launch(){
    if(mode==='career'){view('career');career.open();return}
    const seed=mode+'-'+Date.now()+'-'+Math.random();
    run=saves[mode]||R.newRun(mode,data.level,seed,today());
    saves[mode]=run;
    music.currentTime=0;
    QuizSound.prepare();
    next();
  }
  $('kickCup').onclick=launch;
  function next(){
    if(run.finished){summary();return}
    const spec=R.spec(run);
    fixture=CupFixtures.draw(spec);
    if(!run.round)R.open(run);
    else {
      // Older saves may carry a longer timer. Keep the question and time left within its current limit.
      run.round.seconds=spec.seconds;
      run.round.remaining=Math.min(run.round.remaining,spec.seconds*1000);
    }
    view('match');save();
    const {squad,choices,target}=fixture;
    $('cupQuiz').hidden=false;$('cupResult').hidden=true;
    $('cupPause').hidden=false;
    text('cupStage',R.modes[mode]+'  /  '+R.label(run));
    text('cupQuestion',target===null?'Which team is this?':'Who is missing at '+squad.players[target].role+'?');
    text('cupEra',(target===null?'':squad.team+'  /  ')+squad.era+'  /  Starting five');
    $('cupAnswers').replaceChildren(...choices.map((choice,i)=>{
      const b=button('',()=>answer(i),'cupOption');
      b.append(node('b','ABCD'[i]),node('span',choice));b.setAttribute('aria-keyshortcuts','ABCD'[i]);return b;
    }));
    stats();pitch();clock();
    $('cupQuestion').focus({preventScroll:true});
    if(document.hidden)pause();else resume();
  }
  function stats(){
    text('cupScore',fmt(run.score));
    text('cupStreak',run.streak+' in a row');
    const group=run.log.length<3;
    text('cupMeter',group?'Qualifiers':'Overtime');
    text('cupStatus',group?run.wins+' / 2':run.shield?'Ready':run.shootout?'In play':'None');
    if(run.finished){
      text('cupMeter','Correct');
      text('cupStatus',run.wins+' / '+run.log.length);
    }
    const track=$('cupTrack');
    track.replaceChildren();
    const steps=['Q1','Q2','Q3','R1','CSF','CF','Final'];
    for(const [i,name] of steps.entries()){
      const row=run.log.filter(a=>a.stage.split(' / ')[0]===R.label({stage:i})).at(-1);
      const status=i===run.stage&&run.round?'current':row?(row.won?'hit':'miss'):'';
      const marker=node('b',name,status);
      marker.setAttribute('aria-label',name+' '+status);track.append(marker);
    }
  }
  function fitLabels(){
    for(const label of $('cupPlayers').querySelectorAll('.shirtName span')){
      const plate=label.parentElement,style=getComputedStyle(plate);
      const available=plate.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      label.style.transform='scaleX('+Math.min(1,Math.max(1,available)/Math.max(1,label.offsetWidth))+')';
    }
  }
  new ResizeObserver(fitLabels).observe($('cupPitch'));
  function pitch(turned=-1){
    const {squad,target}=fixture,r=run.round;
    const field=$('cupPlayers');
    const number=target===null?null:squad.players[target].number;
    const numberClue=number!=null && /^\d{1,3}$/.test(String(number));
    const profiles=squad.players.map(player=>basketProfile(player,squad.id));
    SportsFaces.prime(profiles);
    field.replaceChildren();
    squad.players.forEach((player,ix)=>{
      const {name,role}=player;
      const show=!r || (target===null?r.revealed.includes(ix):target!==ix);
      const b=button('',()=>{
        if(!run.round){CupFixtures.openCard(squad,ix);return}
        if(!timer||show||!tick())return;
        if(target===null)r.revealed.push(ix);
        else r.number=true;
        note(390+ix*28);pitch(ix);clock();save();
      },'pitchShirt');
      b.dataset.pos=role;
      b.disabled=!!r&&(show||target!==null&&(!numberClue||r.number));
      b.classList.toggle('concealed',!show);
      b.classList.toggle('turned',ix===turned);
      b.classList.toggle('goldKit',target===ix);
      const mark=show?player.number:(target===ix&&r.number?number:'?');
      b.setAttribute('aria-label',show?name+', '+role+', '+mark:target===null?'Reveal '+role:
        r.number?role+' number '+number:numberClue?'Show jersey number for '+role:'Missing '+role);
      b.innerHTML='<svg aria-hidden="true"><use href="#jersey"/></svg><b></b>';
      b.querySelector('b').textContent=mark;
      if(show)b.append(node('small',role));
      const label=node('div','','shirtName');
      label.append(node('span',show?player.label:role));
      b.append(label);
      field.append(b);
      if(show&&profiles[ix])SportsFaces.mount(b.querySelector('svg'),profiles[ix],player.number);
    });
    fitLabels();
    text('cupHint',!r?'Tap a player to open their card.':
      target!==null?(numberClue&&!r.number?'Tap the gold jersey for a number  /  −80 pts':'Identify the player in gold.'):
      r.revealed.length===squad.players.length?'Full lineup revealed':'Tap a jersey to reveal a name  /  −80 pts');
  }
  function clock(){
    const r=run.round,seconds=Math.ceil(r.remaining/1000);
    text('cupSeconds',seconds+'s');
    $('cupTime').style.transform='scaleX('+r.remaining/(r.seconds*1000)+')';
    $('cupQuiz').classList.toggle('late',seconds<=6);
    text('cupPoints','+'+fmt(R.value(run))+' pts');
  }
  function tick(){
    if(!timer||!run?.round)return false;
    const now=performance.now(),r=run.round,old=Math.ceil(r.remaining/1000);
    r.remaining=Math.max(0,r.remaining-(now-lastTick));lastTick=now;
    if(r.remaining===0){answer(-1);return false}
    if(Math.ceil(r.remaining/1000)!==old)save();
    clock();return true;
  }
  function resume(){
    if(timer||screen!=='match'||!run?.round||dialog.open||document.hidden)return;
    lastTick=performance.now();timer=setInterval(tick,90);play();
  }
  function hold(){
    clearInterval(timer);timer=0;music.pause();
  }
  function leave(){
    if(screen==='career')career.exit();
    if(timer)tick();
    hold();
    save();
    // Close both the player card and its underlying roster, if present.
    for(const panel of document.querySelectorAll('dialog[open]'))panel.close();
    home();
    $('kickCup').focus({preventScroll:true});
  }
  $('goHome').onclick=leave;
  // Each native modal makes the rest of the document inert.
  document.addEventListener('DOMContentLoaded',()=>{
    for(const panel of document.querySelectorAll('dialog')){
      const shortcut=$('goHome').cloneNode(true);
      shortcut.removeAttribute('id');
      shortcut.onclick=leave;
      panel.append(shortcut);
    }
  },{once:true});
  function pause(){
    if(screen==='career')return career.pause();
    if(screen!=='match'||dialog.open)return;
    if(!run.round){if(!document.hidden)leave();return}
    if(timer&&!tick())return;
    hold();save();
    modal('Game paused',node('p',R.label(run)+' · '+fmt(run.score)+' points'),
      button('Resume',()=>dialog.close(),'goldAction'),button('Save & exit',leave),
      button('How to play',()=>modal('How to play',...guide(),button('Resume',()=>dialog.close(),'goldAction')),'textAction'));
  }
  $('cupPause').onclick=pause;
  dialog.addEventListener('close',resume);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&timer)pause();
  });
  window.addEventListener('pagehide',()=>{if(timer){tick();hold();save()}});
  window.addEventListener('pageshow',()=>{if(run?.round&&!timer)pause()});
  function answer(pick){
    if(!run?.round||!timer||pick>=0&&!tick())return;
    hold();
    const row=R.settle(run,fixture,pick);
    R.record(book,run,row);
    if(run.finished)delete saves[mode];
    save();
    if(row.won)QuizSound.win();else note(140);
    stats();pitch();
    $('cupQuiz').hidden=true;$('cupResult').hidden=false;
    $('cupPause').hidden=true;
    $('cupResult').classList.toggle('loss',!row.won);
    text('cupResultTag',(row.won?'Correct':pick===-1?'Time up':'Missed')+'  /  '+(row.points>0?'+':'')+fmt(row.points)+' pts');
    text('cupAnswer',row.answer);
    const detail=[row.kind==='player'?row.team:'',row.era].filter(Boolean).join(' · ');
    text('cupReview',detail+(!row.won&&pick>=0?'  /  Your pick: '+row.pick:''));
    const notice=$('cupNotice');
    notice.replaceChildren(node('p',run.finished?run.title:row.note||'Next: '+R.label(run)));
    if(row.unlocked?.length)notice.append(node('b','Unlocked · '+row.unlocked.join(' + ')));
    $('cupNext').firstChild.textContent=run.finished?'See results':run.shootout?'Overtime':'Next game';
    text('saveQuit',run.finished?'Back to menu':'Save & exit');
    $('cupNext').focus({preventScroll:true});
  }
  $('saveQuit').onclick=leave;
  $('cupNext').onclick=next;
  document.addEventListener('keydown',event=>{
    if(!$('original').hidden||event.ctrlKey||event.altKey||event.metaKey||event.repeat)return;
    const key=event.key.toLowerCase();
    if(document.querySelector('dialog[open]')){
      if(dialog.open&&screen==='match'&&key==='p')dialog.close();
      return;
    }
    if(screen!=='match')return;
    if(key==='p'||key==='escape'){event.preventDefault();pause();return}
    const idx=['a','b','c','d'].indexOf(key);
    if(idx!==-1)answer(idx);
  });

  function line(...parts){
    const row=node('div','','recordLine');
    for(const part of parts)row.append(typeof part==='string'?node('span',part):part);
    return row;
  }
  function totals(items){
    const box=node('div','','cupTotals');
    for(const [label,value] of items){
      const part=node('div','');part.append(node('small',label),node('strong',value));box.append(part);
    }
    return box;
  }
  function records(){
    view('records');
    const el=$('cupBook');
    el.replaceChildren(node('div','Cup run','cupTag'),node('h2','Records'),
      totals([['Cups won',book.cups],['Games',book.played],['Accuracy',book.played?Math.round(100*book.wins/book.played)+'%':'—'],['Best streak',book.best]]),
      node('h3','Personal bests'));
    const earned=R.rewards.filter(([id])=>book.badges.includes(id)).length;
    el.append(totals(R.tiers.map(k=>[k,book.high[k]==null?'—':fmt(book.high[k])])),node('h3','Badges  /  '+earned+' of '+R.rewards.length));
    const grid=node('div','','badges');
    for(const [id,name,desc] of R.rewards){
      const badge=node('div','',book.badges.includes(id)?'earned':'');
      badge.append(node('b',(book.badges.includes(id)?'★ ':'☆ ')+name),node('small',desc));grid.append(badge);
    }
    el.append(grid,node('h3','Recent runs'));
    const history=book.history.filter(entry=>entry.mode==='cup');
    if(!history.length)el.append(node('p','Finish a run to see it here.'));
    for(const entry of history){
      el.append(line(entry.date,R.modes.cup+' · '+R.tiers[entry.level],entry.title,entry.wins+'/'+entry.total,node('b',fmt(entry.score)+' pts')));
    }
    career.records(el,totals);
    el.append(button('Back to play',()=>home(),'goldAction'));
  }
  function summary(){
    view('end');
    const el=$('cupBook');
    el.replaceChildren();
    if(run.title==='Cup champions'){
      const img=node('img','','winnerCup');img.alt='';img.src='cup.svg';el.append(img);
    }
    el.append(node('div',R.modes[mode]+'  /  '+R.tiers[run.level],'cupTag'),
      node('h2',run.title),totals([['Score',fmt(run.score)],['Correct',run.wins+' / '+run.log.length],['Best streak',run.best]]));
    const actions=node('div','','cupActions');
    actions.append(button('Play again',launch,'goldAction'),button('Main menu',()=>home()));
    el.append(actions,node('h3','Game report'));
    for(const row of run.log){
      const detail=node('div',row.answer);
      detail.append(node('small',(row.kind==='player'?row.team+' · ':'')+row.era+(!row.won?' · '+(row.pick==='Time up'?row.pick:'Picked '+row.pick):'')));
      el.append(line(row.stage,detail,node('b',(row.won?'+':'')+fmt(row.points)+' pts',row.won?'hit':'miss')));
    }
  }
  home();
  document.addEventListener('DOMContentLoaded',()=>{
    const sports=$('sportNav').cloneNode(true);
    sports.id='squadSports';
    sports.querySelector('[aria-current]').onclick=event=>event.preventDefault();
    document.querySelector('#original .squadActions').after(sports);

    // Carry the picker across sports only when switching inside it.
    for(const link of sports.querySelectorAll('a:not([aria-current])'))link.hash='squads';
    if(freshVisit && location.hash==='#squads')$('cupBrowse').click();
  },{once:true});
})();
