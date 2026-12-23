'use strict';
(() => {
  const qs = window.QuizQuestions, prizes = window.QuizRewards, clubs = window.QuizClubs;
  const slots = prizes.slots, pool = window.ArcadePool;
  const $ = id => document.getElementById(id);
  const root = $('game'), pop = $('pop');
  const key = 'lineups10.quiz-xi.v1', limit = 20000;
  const paths = {
    right:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',close:'m6 6 12 12m0-12L6 18',
    play:'m8 5 11 7L8 19Z',pause:'M8 5v14m8-14v14',check:'m4 12 5 5L20 6',
    cup:'M6 4h12v5a6 6 0 0 1-12 0zM6 6H3q0 7 5 7m10-7h3q0 7-5 7m-4 2v5m-5 0h10',
    squad:'M3 3h18v18H3zM8 3v4h8V3M8 21v-4h8v4M3 12h18M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    clock:'M21 13a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 8v5l3 2M10 1h4',
    guide:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14m0 3h.01',
    sound:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14',mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m-6 0 6-6',
    chart:'M4 20V10h4v10zm6 0V4h4v16zm6 0v-7h4v7z',save:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
    spark:'M12 2l2.7 7.1L22 12l-7.3 2.9L12 22l-2.7-7.1L2 12l7.3-2.9Z',
    star:'M12 2l3 6.5 7 .9-5.2 5 .9 7L12 18l-5.7 3.4.9-7L2 9.4l7-.9Z',
    bulb:'M9 17c0-3-4-4-4-8a7 7 0 1 1 14 0c0 4-4 5-4 8ZM10 21h4',
    arrow:'M4 12a8 8 0 1 1 2 5.4M4 5v7h7', lock:'M6 11h12v10H6zm2 0V7a4 4 0 0 1 8 0v4'
  };
  const ico = k => `<svg class="i i-${k}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
  const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const btn = (id,html,cl='plain',extra='')=>`<button type="button" class="${cl}" data-go="${id}" ${extra}>${html}</button>`;
  const num = n => n.toLocaleString('en-US'), pct = (a,b) => b ? Math.round(100*a/b)+'%' : '—';
  const code = club=>clubs[club].code;
  const crest = (club,alt='')=>`<img class="crest" src="${clubs[club].crest}" alt="${esc(alt)}">`;
  const stars = n=>`<span class="stars" aria-label="${n} out of 3 stars">${[1,2,3].map(i=>`<span class="${i<=n?'gold':''}">${ico('star')}</span>`).join('')}</span>`;
  const mean = players => players.length ? Math.round(players.reduce((a,p)=>a+p.ovr,0)/players.length) : '—';
  const nameOf = p=>qs.name(p.id)||p.name;
  const face = pic=>`<span class="photo" data-ref="${esc(pic)}"></span>`;
  const newSeed = () => Math.floor(Math.random()*0x7ffffffe)+1;
  const notice = msg=>{ $('notice').hidden=!msg; $('notice').textContent=msg; };

  // Load the site's own portrait batches as classic scripts so file:// works too.
  const photos = new Map();
  window.PortraitRefs=(id,refs)=>{
    const batch = photos.get(+id);
    if(batch){ batch.resolve(refs); batch.loaded=true; }
    if(photos.size>25) for(const [k,entry] of photos){
      if(entry.loaded && k!==+id){ photos.delete(k); break; }
    }
  };
  function portrait(pic){
    if(!pic)return Promise.resolve('');
    const [id,ix]=pic.split('/').map(Number);
    if(!photos.has(id)){
      const script = document.createElement('script');
      const entry = {};
      entry.ready = new Promise(resolve=>{entry.resolve=resolve;});
      photos.set(id,entry);
      script.onload=script.onerror=()=>{
        if(!entry.loaded){ entry.resolve([]); photos.delete(id); }
        script.remove();
      };
      script.src='../portraits/ref-'+id+'.js';
      document.head.append(script);
    }
    return photos.get(id).ready.then(refs=>refs[ix]||'');
  }
  function loadPhotos(){
    root.querySelectorAll('[data-ref]').forEach(async node=>{
      const src=await portrait(node.dataset.ref);
      if(!node.isConnected)return;
      if(!src){node.textContent='?';return;}
      const img = new Image();
      img.alt='';
      img.src=src;
      node.replaceChildren(img);
    });
  }

  function fresh(timed=false) {
    const opponents=['AS Monaco','FC Porto','Ajax Amsterdam','AS Roma','Borussia Dortmund','Chelsea','Liverpool','AC Milan','Bayern Munich','FC Barcelona','Real Madrid'];
    return {seed:newSeed(),timed,opponents,xi:[],wins:[],losses:0,match:null};
  }
  const empty=()=>({run:fresh(),records:{played:0,won:0,goals:0,shots:0,best:0,champions:0,perfect:0,last:[]},audio:true});
  let state=empty(),stored=null,stale=false;
  try{
    stored=localStorage.getItem(key);
    if(stored){
      const s=JSON.parse(stored);
      if(s?.run?.xi?.length<=11 && s.run.wins.length===s.run.xi.length && s.records?.last)state=s;
    }
  }catch{ notice('Local storage unavailable. Keep this tab open to keep your progress.'); }
  let run=state.run, records=state.records;
  function save(){
    if(stale)return;
    try{
      if(localStorage.getItem(key)!==stored){conflict();return;}
      const data=JSON.stringify(state);
      localStorage.setItem(key,data);
      stored=data;
    }catch{ notice('Progress could not be saved. Keep this tab open to continue.'); }
  }
  function conflict(){
    stale=true;
    stopClock();
    modal('Game updated','<p>Another tab changed your season. Reload to play the latest save.</p>'+btn('reload','Reload game','primary'),true);
  }
  window.addEventListener('storage',e=>{if(e.key===key && e.newValue!==stored) conflict();});
  let view='play',deck=null,tick=null,stamp=0,context=null,roundSeed=null;
  const day = ()=>run.xi.length;
  const match = ()=>run.match;
  const points = ()=>run.wins.reduce((sum,w)=>sum+w.points,0);
  const totalStars=()=>run.wins.reduce((sum,w)=>sum+w.stars,0);
  const rival=()=>run.opponents[day()];
  const question=()=>match().questions[match().index];
  const matchStars=()=>Math.min(3,4-match().against);
  const done=()=>match().us===4||match().against===4;
  const startLabel=()=>!match()?(day()?'Next match':'Kick off'):match().phase==='result'?(match().us===4?'Pick your player':'Match report'):'Resume match';
  function start(retry=false){
    if(day()===11)return;
    if(!match()||retry){
      const seed=retry?newSeed():run.seed;
      if(seed!==roundSeed){deck=qs.create(seed);roundSeed=seed;}
      run.match={questions:deck[day()],index:0,phase:'ask',us:0,against:0,points:0,streak:0,hint:-1,half:-1,misses:[],history:[],left:limit};
    }
    view='match';
    save();render(true);
  }
  function answer(index){
    const m=match();
    if(view!=='match'||m?.phase!=='ask'||pop.open||m.misses.includes(index))return;
    stopClock();
    if(run.timed && m.left<=0)index=-1;
    const q=question(),correct=index===q.correct;
    const penalty=25*(Number(m.hint===m.index)+Number(m.half===m.index));
    const delta=correct?100+Math.min(3,m.streak)*25+(run.timed?50:0)-penalty:0;
    if(correct){m.us++;m.streak++;}else{m.against++;m.streak=0;}
    m.history.push({answer:index,correct,delta});
    m.points+=delta;
    m.phase='reveal';
    records.goals+=Number(correct);records.shots++;
    if(done()){
      records.played++;records.won+=Number(m.us===4);
      if(!m.against) records.perfect++;
      if(m.us<4)run.losses++;
      records.last.unshift({op:rival(),us:m.us,against:m.against,day:day()+1});
      records.last=records.last.slice(0,8);
    }
    tone(correct?'goal':'miss'); save();render(false);
  }
  function next(){
    const m=match();
    if(m?.phase!=='reveal')return;
    if(done()){
      m.phase='result';
      if(m.us===4) {
        m.offer=prizes.offer(run.seed,day(),run.xi,matchStars());
        tone('win');
      }
    }else{
      m.index++;m.misses=[];m.phase='ask';m.left=limit;
    }
    save();render(true);
  }
  function sign(i){
    const m=match();
    if(m?.phase!=='result'||!m.offer?.[i])return;
    run.xi.push(m.offer[i]);
    run.wins.push({stars:matchStars(),against:m.against,points:m.points});
    run.match=null;
    if(day()===11){ records.champions++;records.best=Math.max(records.best,points()); }
    tone('win'); view='squad';save();render(true);
  }
  function use(tool){
    const m=match();
    if(m?.phase!=='ask'||m[tool]!==-1)return;
    stopClock();
    m[tool]=m.index;
    if(tool==='half'){
      const wrong=[0,1,2,3].filter(i=>i!==question().correct);
      wrong.splice(Math.floor(Math.random()*3),1);
      m.misses=wrong;
    }
    save();render(false);
  }
  function tone(type){
    if(!state.audio)return;
    try{
      context ||=new AudioContext();
      if(context.state==='suspended')context.resume().catch(()=>{});
      const seq={goal:[494,740],miss:[247,165],win:[392,494,587,784],tap:[610]}[type];
      seq.forEach((freq,i)=>{
        const osc=context.createOscillator(),gain=context.createGain(),time=context.currentTime+i*.085;
        osc.type='sine';osc.frequency.value=freq;
        gain.gain.setValueAtTime(.001,time);
        gain.gain.exponentialRampToValueAtTime(.052,time+.01);
        gain.gain.exponentialRampToValueAtTime(.001,time+.24);
        osc.connect(gain).connect(context.destination);osc.start(time);osc.stop(time+.25);
      });
    }catch{}
  }
  function debitTime(){
    const m=match(), now=performance.now();
    if(tick!==null&&m)m.left=Math.max(0,m.left-(now-stamp));
    stamp=now;
  }
  function stopClock(){
    debitTime();
    clearInterval(tick);tick=null;
  }
  function startClock(){
    if(!run.timed||pop.open||view!=='match'||match()?.phase!=='ask'||document.hidden||tick!==null)return;
    stamp=performance.now();
    tick=setInterval(()=>{
      debitTime();
      if(match().left<=0){answer(-1);return;}
      $('seconds').textContent=Math.ceil(match().left/1000)+'s';
      $('timer').style.setProperty('--time',match().left/limit);
      $('timer').classList.toggle('urgent',match().left<5000);
      if(Math.ceil(match().left/1000)!==match().storedSec){
        match().storedSec=Math.ceil(match().left/1000); save();
      }
    },90);
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){stopClock();save();}
    else startClock();
  });
  window.addEventListener('pagehide',()=>{stopClock();save();});
  window.addEventListener('pageshow',startClock);


  function heading(a,b){ return `<h1 class="display">${a} <em>${b}</em></h1>`; }
  function primary(label,action='start'){return btn(action,label+' '+ico('right'),'primary');}
  function nav(){
    const active=view==='match'?'play':view;
    $('tabs').innerHTML=[['play','Play'],['squad','My XI'],['records','Records']].map(([target,label])=>
      btn(target,label+(target==='squad'?`<small>${day()}/11</small>`:''),'tab',target===active?'aria-current="page"':'')).join('');
    $('sound').innerHTML=ico(state.audio?'sound':'mute');
    $('sound').title=state.audio?'Mute':'Turn sound on';
    $('sound').setAttribute('aria-pressed',String(state.audio));
    $('guide').innerHTML=ico('guide');
  }
  function cover(){
    // Left, right and centre cards are static photographs from the local archive.
    const picks=[['20801','Real Madrid','Ronaldo'],['231747','Paris Saint-Germain','Mbappe'],['158023','FC Barcelona','Messi']];
    return `<div class="cover" aria-hidden="true"><div class="rays"></div><div class="fan">${picks.map(([id,team,name])=>{
      const p=pool.filter(x=>x[0]===id&&x[2]===team).sort((a,b)=>b[4]-a[4])[0];
      return `<div class="foil"><div class="print">${face(p[6])}<b>${p[4]}<small>${p[3]}</small></b><strong>${name}</strong></div></div>`;
    }).join('')}<img class="ball" src="../assets/art/ball.webp" alt=""></div></div>`;
  }
  function road(){
    return `<section class="road"><div class="line"><h2>Road to glory</h2><span>${day()} / 11 won</span></div>
      <ol>${run.opponents.map((team,i)=>`<li class="${i===day()?'current':i<day()?'cleared':''}" title="${esc(team)} • ${slots[i].label}">
        ${crest(team,team)}<span>${i<day()?ico('check'):slots[i].short}</span></li>`).join('')}</ol></section>`;
  }
  function home(){
    const ongoing=match()||day();
    if(day()===11)return squad();
    return `<div class="lobby"><section class="intro"><div class="lead">
      <div class="eyebrow"><i></i> FIFA &nbsp; / &nbsp; ${ongoing?'Matchday '+(day()+1)+' of 11':'The archive challenge'}</div>
      ${ongoing ? heading('Quiz','XI'):heading('Football','Quiz XI')}
      ${ongoing?`<div class="next-rival">${crest(rival())}<div><small>Opponent</small><h2>${rival()}</h2></div></div>
        <p>${match()?`Score <b>${match().us} – ${match().against}</b> &nbsp; · &nbsp; `:''}Playing for a <b>${slots[day()].label.toLowerCase()}</b>.</p>`:
        '<p>Win 11 quiz matches. Pick a player after every win and build your dream XI.</p>'}
      <div class="kick">${primary(startLabel())}
        ${ongoing?btn('reset','New run','secondary'):btn('timing',ico('clock')+(run.timed?'20s per question':'No timer'),'secondary','aria-pressed="'+run.timed+'" title="Toggle the 20-second timer"')}</div>
      <div class="subline">${ongoing?num(points())+' pts &nbsp; • &nbsp; '+(run.timed?'20s per question':'No timer'):'First to 4 goals &nbsp; • &nbsp; 8 question types'}</div>
    </div>${cover()}</section>${road()}</div>`;
  }
  function board(){
    const m=match();
    return `<div class="board"><div class="day"><span class="label">${day()===10?'Final':'Matchday '+(day()+1)+' / 11'}</span><strong>${slots[day()].label}</strong></div>
      <div class="score">
        <span class="team"><span>Your XI</span><b class="shield">XI</b></span>
        <div class="goals"><b>${m.us}</b><i>–</i><b>${m.against}</b></div>
        <span class="team away">${crest(rival())}<span>${rival()}</span><small>${code(rival())}</small></span>
      </div>
      <div class="side"><span><b>${num(m.points)}</b> pts</span>${btn('pause',ico('pause'),'icon','aria-label="Pause game"')}</div></div>`;
  }
  function graphic(q){
    let content='';
    if(q.visual==='face'){
      const hit=match().history[match().index]?.correct;
      content=`<div class="solo">${face(q.items[0].pic)}<span class="stamp ${hit===false?'wrong':''}">${hit===undefined?'?':ico(hit?'check':'close')}</span></div>`;
    }
    if(q.visual==='trio'||q.visual==='duel'){
      content=q.items.map((p,i)=>`<div class="player"><div>${face(p.pic)}${q.visual==='duel'?'<b>'+('ABCD'[i])+'</b>':''}</div><span>${esc(p.name)}</span></div>`).join('');
    }
    if(q.visual==='clubs'){
      content=q.items.map(p=>`<div class="badge">${crest(p.team)}<b>${esc(p.team)}</b></div>`).join('<strong>+</strong>');
    }
    if(q.visual==='kit'){
      const {team,tag}=q.items[0],club=clubs[team];
      content=`<div class="shirt"><svg viewBox="0 0 200 180" aria-hidden="true">
        <defs><linearGradient id="fold"><stop stop-opacity=".34"/><stop offset=".25" stop-opacity="0"/><stop offset=".53" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-opacity=".28"/></linearGradient></defs>
        <defs><path id="shape" d="M75 8q25 12 50 0l43 14 28 49-39 18-8-16 3 95q-52 10-104 0l3-95-8 16L4 71l28-49Z"/></defs>
        <use href="#shape" fill="${club.primary}" stroke="#ffffff88" stroke-width="2" stroke-linejoin="round"/>
        <path d="M70 10q30 53 60 0l-9-2q-21 28-42 0ZM8 63l37 18-4 8L4 71Zm184 0-37 18 4 8 37-18Z" fill="${club.secondary}"/>
        <use href="#shape" fill="url(#fold)"/>
        <text x="100" y="127" text-anchor="middle" font-family="Anton, sans-serif" font-size="83" stroke="#09191b" stroke-width="4" paint-order="stroke" fill="white">?</text></svg>
        <span>${crest(team)}${esc(tag)}</span></div>`;
    }
    return `<div class="visual ${q.visual}">${content}</div>`;
  }
  function questionView(){
    const m=match(),q=question(),show=m.phase==='reveal',picked=m.history[m.index],hint=m.hint===m.index;
    const options=q.options.map((o,i)=>{
      const right=show&&i===q.correct,wrong=show&&picked.answer===i&&!right,cut=m.misses.includes(i);
      return btn('answer',`<b>${right?ico('check'):wrong?ico('close'):'ABCD'[i]}</b><span>${esc(o)}</span>`,
        'choice'+(right?' hit':wrong?' error':cut?' cut':''),'data-id="'+i+'"'+(show||cut?' disabled':''));
    }).join('');
    const timer = run.timed?`<div id="timer" style="--time:${m.left/limit}"><span></span></div><b id="seconds">${Math.ceil(m.left/1000)}s</b>`:'';
    const helpers=btn('hint',ico('bulb')+'Hint','assist',m.hint!==-1?'disabled':'')+
      btn('half','50:50','assist',m.half!==-1?'disabled':'');
    const feedback=show?`<div role="status" class="feedback ${picked.correct?'positive':'negative'}"><div>
      <strong>${picked.correct?'Goal! +'+picked.delta+' pts':(picked.answer===-1?'Time up! ':'')+code(rival())+' score!'}</strong>
      <p>${esc(q.explain)}</p></div>${primary(done()?'Full time':'Next','next')}</div>`:
      `<div class="helpers">${helpers}<span>${hint?esc(q.hint):'Once per match · −25 pts each'}</span></div>`;
    return `<div class="match">${board()}<div class="match-card">
      <section class="scene"><div class="round-tag"><span>Question ${m.index+1}</span><div class="markers">${Array.from({length:7},(_,i)=>`<i class="${i<m.history.length?m.history[i].correct?'made':'lost':i===m.index?'live':''}"></i>`).join('')}</div></div>
        ${graphic(q)}
        <div class="caption">${esc(q.context)}</div>
      </section>
      <section class="challenge">
        <div class="kind"><span class="label">${esc(q.kind)}</span>${timer}</div>
        <h1>${esc(q.title)}</h1>
        <div class="options">${options}</div>
        ${feedback}
      </section></div>
      <div class="foot"><span>First to 4 goals</span><span>Lineups10 archive &nbsp; / &nbsp; 2005–2027</span></div></div>`;
  }
  function result(){
    const m=match(),won=m.us===4;
    const report=`<details class="report"><summary>Review answers</summary>${m.history.map((entry,i)=>{
      const q=m.questions[i];
      return `<section><div><b class="${entry.correct?'positive':'negative'}">${entry.correct?'Goal':'Miss'}</b> &nbsp; ${esc(q.kind)} &nbsp;·&nbsp; ${esc(q.context)}</div>
        <h3>${esc(q.title)}</h3><p>${!entry.correct?'Your answer was '+esc(q.options[entry.answer]||'out of time')+'. ':''}${esc(q.explain)}</p></section>`;
    }).join('')}</details>`;
    const offers=won?`<div class="offers">${m.offer.map((p,i)=>btn('pick',`
      <div class="collect">${face(p.pic)}<b>${p.ovr}<small>${p.pos}</small></b>${crest(p.team)}</div>
      <div class="player-copy"><h2>${esc(nameOf(p))}</h2><span>${esc(p.team)} · ${p.season}</span></div>
      <div class="choose">Sign <span>player</span>${ico('right')}</div>`,'offer','data-id="'+i+'"')).join('')}</div>`:'';
    return `<div class="result">${board()}<div class="recap">
      ${won?stars(matchStars()):'<div class="eyebrow">Full time</div>'}
      ${won?heading('Pick your',slots[day()].label):heading('Defeat','on matchday '+(day()+1))}
      <p>${won?'Choose one player for your XI. This pick is final.':'Your players are safe. Play this opponent again with a fresh set of questions.'}</p>
      ${won?offers:primary('Rematch','retry')}${report}</div></div>`;
  }

  const stat=(a,b)=>`<div class="stat"><strong>${a}</strong><span>${b}</span></div>`;
  function squad(){
    const full=day()===11;
    const lines=[[10],[7,8,9],[5,6],[1,2,3,4],[0]];
    const formation=lines.map(line=>`<div class="row">${line.map(i=>{
      const p=run.xi[i],pos=slots[i].short;
      return p?btn('card',face(p.pic)+`<b>${pos}</b><span>${esc(nameOf(p))}</span>`,'mini','data-id="'+i+'"'):
        `<div class="vacant ${i===day()?'needed':''}"><b>${pos}</b></div>`;
    }).join('')}</div>`).join('');
    return `<div class="squad">
      <section><div class="eyebrow"><i></i>${full?'Champion':'4-2-3-1'} &nbsp; / &nbsp; ${day()} of 11 players</div>
        ${heading('My','dream XI')}
        <div class="stats">${stat(mean(run.xi),'Overall')+stat(totalStars()+'/33','Stars')+stat(num(points()),'Points')}</div>
        ${full?`<p>You beat all 11 clubs in ${11+run.losses} matches. Save your squad as a poster.</p>`:
        `<div class="next-rival">${crest(rival())}<div><small>Up next · ${slots[day()].short}</small><h2>${rival()}</h2></div></div>`}
        <div class="kick">${full?btn('download',ico('save')+'Save poster','primary')+btn('reset','New run','secondary'):primary(startLabel())}</div>
      </section><section class="pitch" aria-label="Dream team formation"><div class="field"><i></i><i></i></div>${formation}</section></div>`;
  }
  function history(){
    const r=records;
    const rows=r.last.map(m=>`<li><span>MD ${m.day}</span>${crest(m.op)}<b>${esc(m.op)}</b><strong class="${m.us===4?'positive':'negative'}">${m.us} – ${m.against}</strong></li>`).join('');
    return `<div class="history"><section><div class="eyebrow"><i></i> All seasons</div>${heading('My','records')}
      <div class="stats">${stat(r.champions,'Titles')+stat(r.won+'/'+r.played,'Matches won')+stat(pct(r.goals,r.shots),'Accuracy')+
        stat(r.perfect,'Clean sheets')+stat(num(r.goals),'Goals')+stat(num(r.best),'Best finish')}</div>
      <div class="kick">${day()===11?primary('View my XI','squad'):primary(startLabel())}</div></section>
      <section class="recent"><h2>Recent matches</h2>${rows?'<ol>'+rows+'</ol>':'<p>Your match results will appear here after the final whistle.</p>'}</section></div>`;
  }
  function modal(title,inside,locked=false){
    stopClock();
    pop.innerHTML=`<div class="line"><h2 id="pop-title">${esc(title)}</h2>${locked?'':btn('close',ico('close'),'icon','aria-label="Close"')}</div>${inside}`;
    if(!pop.open)pop.showModal();
    pop.scrollTop=0;
  }
  function guide(){
    modal('How to play',`<h3>Score four goals first</h3><p>Each right answer is a goal for you. A miss or a timeout gives your opponent a goal. Lose a match and you can try it again without losing your team.</p>
    <h3>Build your XI</h3><p>Beat 11 clubs and pick a player after every win. Win 4–0 or 4–1 for three stars, 4–2 for two, or 4–3 for one. More stars improve your player choices.</p>
    <h3>Beat your best</h3><p>Score 100 points per goal, plus 25 for each previous goal in a streak, up to 75 extra. Timed play adds 50 per goal. Each assist costs 25 on that question. Only wins count toward your final score.</p>
    <h3>Questions and controls</h3><p>All answers use the Lineups10 club XIs and game ratings from 2005–2027. These are fantasy selections by era. Rival clubs set the fixture, and questions can cover any club.</p>
    <p>Use A–D or 1–4 to answer, Enter for the next question and Escape to pause. Switch the 20-second timer on or off before the first match.</p>${primary('Got it','close')}`);
  }
  function render(top=false){
    stopClock();
    nav();
    root.innerHTML=view==='match'?(match().phase==='result'?result():questionView()):
      view==='squad'?squad():view==='records'?history():home();
    document.body.dataset.view=view;
    loadPhotos();
    if(top){
      window.scrollTo(0,0);
      root.focus({preventScroll:true});
    }
    startClock();
  }
  pop.addEventListener('close',startClock);
  pop.addEventListener('cancel',e=>{if(stale)e.preventDefault();});
  pop.addEventListener('click',e=>{
    if(e.target===pop&&!stale){
      const box=pop.getBoundingClientRect();
      if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)pop.close();
    }
  });
  async function download(button){
    button.disabled=true;button.textContent='Preparing poster…';
    try{ await window.QuizPoster.download({xi:run.xi,points:points(),stars:totalStars(),portrait,nameOf}); }
    catch(e){modal('Poster unavailable','<p>Check that the local portraits are accessible, then try saving again.</p>');}
    finally{button.innerHTML=ico('save')+'Save poster';button.disabled=false;}
  }
  function action(id,i,button){
    if(stale&&id!=='reload')return;
    switch(id){
      case 'reload':location.reload();break;
      case 'sound':
        state.audio=!state.audio;tone('tap');save();
        $('sound').innerHTML=ico(state.audio?'sound':'mute');
        $('sound').title=state.audio?'Mute':'Turn sound on';
        $('sound').setAttribute('aria-pressed',String(state.audio));break;
      case 'play':case 'squad':case 'records':
        stopClock();pop.close();view=id;save();render(true);break;
      case 'guide':guide();break;
      case 'close':pop.close();break;
      case 'timing':if(!day()&&!match()){run.timed=!run.timed;save();render();root.querySelector('[data-go=timing]').focus({preventScroll:true});}break;
      case 'start':case 'retry':tone('tap');start(id==='retry');break;
      case 'answer':answer(i);break;
      case 'next':next();break;
      case 'hint':case 'half':use(id);break;
      case 'pick':sign(i);break;
      case 'pause':modal('Game paused','<p>Your progress is saved on this device.</p><div class="kick">'+primary('Resume','close')+btn('play','Main menu','secondary')+'</div>');save();break;
      case 'reset':
        modal('Start over?',`<p>Your current XI and match progress will be replaced. Your records will stay.</p><div class="kick">${btn('confirm','New run','primary')}${btn('close','Keep playing','secondary')}</div>`);break;
      case 'confirm':pop.close();state.run=run=fresh(run.timed);view='play';save();render(true);break;
      case 'card':{
        const p=run.xi[i];
        modal(nameOf(p),`<div class="next-rival">${crest(p.team)}<div><small>${slots[i].label} · ${p.ovr} OVR</small><h3>${esc(p.team)} · ${p.season}</h3></div></div><p>Signed after beating ${run.opponents[i]} 4–${run.wins[i].against}.</p>${stars(run.wins[i].stars)}`);break;
      }
      case 'download':download(button);break;
    }
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('button[data-go]');
    if(button&&!button.disabled)action(button.dataset.go,Number(button.dataset.id),button);
  });
  document.addEventListener('keydown',e=>{
    if(pop.open||e.altKey||e.ctrlKey||e.metaKey||view!=='match')return;
    const k=e.key.toLowerCase(),phase=match().phase;
    const i=Math.max('abcd'.indexOf(k),'1234'.indexOf(k));
    if(phase==='ask' && i>=0 && k.length===1){e.preventDefault();if(!e.repeat)answer(i);}
    else if(k==='escape'){e.preventDefault();if(!e.repeat)action('pause');}
    else if(k==='enter'&&phase==='reveal'&&!e.target.closest('button,a')){e.preventDefault();if(!e.repeat)next();}
  });
  render();
})();
