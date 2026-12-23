'use strict';

function hasPlayerCard(squad,id,name){return !!squad && !!name}

(() => {
  const $ = id => document.getElementById(id);
  const game = $('game'), options = $('options'), players = $('players');
  const letters = ['A', 'B', 'C', 'D'];
  const PREVIEW = 4000, FOLD = 700, PASS = 2000, FADE = 650;
  const FIELD_AT = PREVIEW + FOLD, CLOCK_AT = FIELD_AT + 11 * PASS + FADE;
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
  const asset = path => window.SQUAD_BUNDLE?.[path] || path;
  const music = new Audio(asset('assets/audio/kickoff.mp3'));
  music.preload = 'auto';
  music.volume = .42;
  let frameId, heldAt = null;
  let round = null, stage = 'home';
  let losses=Number(read("losses","0"))||0;
  let wins = Number(read('wins', '0')) || 0, sound = read('sound', '1') === '1';

  function read(key, fallback) {
    try { return localStorage.getItem('sports-2000-ultimate-fifa-classic-' + key) ?? fallback; }
    catch { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem('sports-2000-ultimate-fifa-classic-' + key, String(value)); } catch { /* Private browsing. */ }
  }
  function updateScore() {
    $('wins').textContent = 'W '+wins;
    $('losses').textContent='L '+losses;
    $('wins').parentElement.setAttribute('aria-label',wins+' wins, '+losses+' losses');

  }
  function shuffle(list) {
    const items = [...list];
    for (let n = items.length - 1; n > 0; n--) {
      const i = Math.floor(Math.random() * (n + 1));
      [items[i], items[n]] = [items[n], items[i]];
    }
    return items;
  }
  const world = createWorld({read,write,shuffle,showPitch,leavePitch});
  const cardDialog=$('playerCard');
  // A native modal holds the clock without opening a second pause window.
  function holdRound(){
    if(!round||heldAt!==null||!['choices','fold','reveal','timed'].includes(stage))return;
    const current=round;
    heldAt=performance.now();cancelAnimationFrame(frameId);music.pause();
    return ()=>{
      if(round!==current||heldAt===null)return;
      round.start+=performance.now()-heldAt;
      heldAt=null;playMusic();tick();
    };
  }
  window.footballRoleNote=(s,i)=>{
    if(i<0)return '';
    const p=s.roleProof?.[i];if(!p)return '';
    const season=p.year+'-'+String(p.year+1).slice(-2);
    const source={FI:'FIFAIndex',EA:'EA',XI:'Recorded XI',match:'Match sheet',season:'Season roster',FM:'FM27'};
    const label=p.raw==='CM'&&p.role!=='CM'?p.role+' in lineup · CM':p.raw;
    return label+' · '+source[p.source]+' · '+season;
  };
  function squadProfile(squad,id,name,role){
    const info=footballProfile(squad,id,name,role);
    if(squad.national)info.nation=squad.team;
    return SportsFaces.football(squad,id,info);
  }
  window.openPlayerCard=(squad,id,name,role)=>{
    if(cardDialog.open)return;
    const info=squadProfile(squad,id,name,role);
    const i=squad.players.findIndex(p=>String(p[4])===String(id));
    PlayerCard.show({...info,roleNote:window.footballRoleNote(squad,i)},squad.team,squad.era,null,holdRound());
  };
  function nextTeam() { return world.next(); }

  // The score is cut from the first 18 seconds, before the video countdown.
  function syncSound() {
    const label = sound ? 'Mute sound' : 'Enable sound';
    $('audio').querySelector('use').setAttribute('href', sound ? '#sound-on' : '#sound-off');
    $('audio').title = label;
    $('audio').setAttribute('aria-label', label);
    $('audio').setAttribute('aria-pressed', String(sound));
    music.muted = !sound;
    QuizSound.setMuted(!sound);
  }
  function playMusic() {
    if (!round || stage === 'won' || stage === 'timeout' || heldAt !== null) return;
    const play = music.play();
    if (play) play.catch(() => {});
  }
  function setStage(next) {
    stage = next;
    game.dataset.stage = next;
    const canChoose = ['reveal','timed'].includes(stage);
    $('pause').hidden = !['choices','fold','reveal','timed'].includes(next);
    $('stopRound').hidden = $('pause').hidden;
    $('level').hidden = $('globe').hidden = !$('pause').hidden;
    $('review').disabled = !canChoose;
    for (const btn of options.children) btn.disabled = !canChoose || btn.classList.contains('wrong');
    $('again').hidden = true;
    $('result').hidden = !['timeout','won'].includes(next);
  }
  function review(on) {
    options.classList.toggle('reviewing', on);
    $('review').setAttribute('aria-expanded', String(on));
    $('review').title = on ? 'Hide choices' : 'Review choices';
  }
  function createChoices() {
    const { squad, choices } = round;
    options.replaceChildren();
    choices.forEach((text, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'option pending';
      button.disabled = true;
      button.setAttribute('aria-keyshortcuts', letters[i]);
      button.setAttribute('aria-label', letters[i] + ', ' + text + ', ' + squad.era);
      const letter = document.createElement('span'), name = document.createElement('span');
      letter.className = 'letter';
      letter.textContent = letters[i];
      name.className = 'name';
      if (text.length>20) name.classList.add('long-name');
      name.append(document.createTextNode(text));
      const era = document.createElement('small');
      era.textContent = squad.era;
      name.append(era);
      button.append(letter, name);
      button.addEventListener('click', () => guess(i));
      options.append(button);
    });
  }
  function pitchOrder(squad) {
    // Peak data is independent of the bottom-to-top reveal sequence.
    return RevealOrder.sequence(squad.players,([name,,,,pid],i)=>
      squad.roleProof?squad.peaks[i]:window.footballTeamPeak(squad,pid,name),
      (a,b)=>b[3]-a[3]||a[2]-b[2]);
  }

  function fitPitchNames(){
    const w=players.clientWidth,padding=10,gap=2;
    if(!w)return;
    // Keep the portraits at full size on narrow pitches. The tightest pair
    // in a back four has 246 pitch units and a 5px gap. The trio needs 3px.
    const minGap=Math.min(players.clientHeight*.18*.76+3,w*246/1045-2);
    const cards=Array.from(players.children,(el,index)=>{
      if(el.dataset.midfieldOffset){
        const offset=Number(el.dataset.midfieldOffset);
        const x=.5+Math.sign(offset)*Math.max(Math.abs(offset),minGap/w);
        el.style.left=x*100+'%';
        if(round?.points?.[index])round.points[index][0]=x;
      }
      const label=el.querySelector('.playerName'),text=label.firstElementChild;
      const x=parseFloat(el.style.left)*w/100,y=parseFloat(el.style.top);
      const natural=text.offsetWidth,limit=2*(Math.min(x,w-x)-gap)-padding;
      return {label,text,x,y,natural,width:Math.min(natural,limit)};
    }).sort((a,b)=>a.x-b.x);
    for(const [i,a] of cards.entries())for(const b of cards.slice(i+1)){
      if(Math.abs(a.y-b.y)>10)continue;
      // Keep each label on its own side of the midpoint, even when the
      // next player's photo extends past a short surname.
      const limit=b.x-a.x-padding-gap;
      a.width=Math.min(a.width,limit);
      b.width=Math.min(b.width,limit);
    }
    for(const c of cards){
      c.label.style.width=(c.width+padding)+'px';
      c.text.style.transform='scaleX('+Math.min(1,c.width/Math.max(c.natural,1))+')';
    }
    SportsFaces.fitPitch(players);
  }
  // Container units and the local font can settle after the pitch has resized.
  // Observe the natural text boxes, not the plates whose widths we set.
  const nameSizes=new ResizeObserver(fitPitchNames);
  function createSquad() {
    nameSizes.disconnect();
    nameSizes.observe(players);
    const squad = round.squad;
    const hasTrio=Football.formations[squad.formation]?.rows.some(Football.isMidfieldTrio);
    const names=lineupLabels(squad.players.map(([name,,,,id])=>[id,name]));
    round.reveals=pitchOrder(squad);
    const faces=squad.players.map(([name,role,,,id])=>squadProfile(squad,id,name,role));
    SportsFaces.prime(round.reveals.map(e=>faces[e.slot]));
    players.replaceChildren();
    $('progress').replaceChildren();
    squad.players.forEach(([name, role, x, y, pid], index) => {
      const spot = document.createElement('li');
      // Convert the video camera's pitch bounds to responsive pitch coordinates.
      const point = [(x - 540) / 1045 + .5, (y - 378) / 1405];
      round.points.push(point);
      spot.style.left = point[0] * 100 + '%';
      spot.style.top = point[1] * 100 + '%';
      spot.setAttribute('aria-hidden', 'true');
      spot.dataset.pid=pid;
      if(hasTrio&&role==='CM'&&x!==540)
        spot.dataset.midfieldOffset=point[0]-.5;
      if (squad.players.filter(p=>Math.abs(p[3]-y)<=90).length>=5) {
        spot.classList.add('compact');
      }
      // Leave room for the nearest kit above or below in the same column.
      const gaps = squad.players.filter(p=>Math.abs(p[2]-x)<228 && Math.abs(p[3]-y)>90)
        .map(p=>Math.abs(p[3]-y));
      const space = Math.min(300, 2*(y-378), 2*(1783-y), ...gaps) / 1405;
      spot.style.setProperty('--kit-space', 'calc(var(--fieldH) * '+space+' - 5px)');
      const kit = document.createElement('span');
      kit.className = 'playerKit';
      const shirt = document.createElementNS('http://www.w3.org/2000/svg','svg');
      shirt.setAttribute('class', role==='GK' ? 'shirt keeper' : 'shirt');
      shirt.setAttribute('viewBox','0 0 100 92');
      shirt.setAttribute('aria-hidden','true');
      const icon = document.createElementNS(shirt.namespaceURI,'use');
      icon.setAttribute('href','#football-shirt');
      shirt.append(icon);
      const mark=document.createElementNS(shirt.namespaceURI,'text');
      mark.setAttribute('x','50');mark.setAttribute('y','60');mark.setAttribute('text-anchor','middle');
      mark.style.cssText='font:700 '+(role.length>2?21:28)+'px Arial;fill:#0a2745;letter-spacing:-1px';
      const slot=squad.roleProof?.[index]?.slot||Football.formations[squad.formation]?.slots[index];
      const wingBack=slot==='LWB'||slot==='RWB'||squad.formation?.startsWith('5-');
      const raw=squad.roleProof?.[index]?.raw;
      const tag=raw==='CM'?role:raw||(wingBack&&role==='LB'?'LWB':wingBack&&role==='RB'?'RWB':role);
      mark.textContent=tag;
      if(tag.length>2)mark.style.fontSize='21px';
      shirt.append(mark);
      spot.dataset.role=role;spot.dataset.position=tag;spot.setAttribute('aria-label',names[index]+', '+tag);
      const label = document.createElement('span');
      label.className = 'playerName';
      const text=document.createElement('span');
      text.textContent=names[index];
      label.append(text);
      nameSizes.observe(text);
      kit.append(shirt,label);
      SportsFaces.mount(shirt,faces[index],tag);
      spot.append(kit);
      if(hasPlayerCard(squad,pid,name)){
        spot.classList.add('hasProfile');
        spot.setAttribute('role','button');
        spot.setAttribute('aria-haspopup','dialog');
        spot.onclick=()=>{if(spot.classList.contains('shown'))window.openPlayerCard(squad,pid,name,role)};
        spot.onkeydown=e=>{
          if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();spot.click()}
        };
      }
      players.append(spot);
      $('progress').append(document.createElement('i'));
    });
    fitPitchNames();
    const badge=$('badge');
    badge.hidden=true;
    badge.onload=()=>{badge.hidden=false;};
    badge.onerror=()=>{badge.hidden=true;};
    if (squad.league && !squad.badge) badge.removeAttribute('src');
    else badge.src=squad.league ? squad.badge : asset('assets/crests/' + squad.id + '.png');
    $('team').textContent = squad.team;
    $('era').textContent = squad.era + (squad.grouped ? ' · Position groups' : squad.selection ? ' · Roster XI' : '');
    $('result').title=squad.league ? [squad.competition,squad.date,squad.formation].filter(Boolean).join(' · ') : squad.formation;
    $('passBall').style.opacity = 0;
    $('trail').setAttribute('d','M0 0');
  }
  function showPitch(squad) {
    cancelAnimationFrame(frameId); music.pause(); heldAt=null;
    setStage('browse');
    document.querySelector('.hero').hidden=true;
    document.querySelector('.match').hidden=false;
    $('message').hidden=true; $('pitchBar').hidden=false; $('pitchButtons').hidden=false;
    $('passBall').style.opacity=0; $('trail').setAttribute('d','M0 0');
    options.replaceChildren(); players.replaceChildren(); $('progress').replaceChildren();
    round=null;
    if (!squad) return;
    round={squad,count:0,points:[]};createSquad();showPlayers(round.reveals.length,true);
    $('spoken').textContent=squad.team+' '+window.SquadBrowser.label(squad.era);
  }
  function leavePitch() {
    SportsFaces.prime([]);
    round=null;setStage('home');
    $('pitchBar').hidden=true; $('pitchButtons').hidden=true;
    document.querySelector('.hero').hidden=false;
    document.querySelector('.match').hidden=true;
  }
  function start() {
    if (!['home','timeout','won'].includes(stage)) return;
    cancelAnimationFrame(frameId);
    const squad = nextTeam();
    round = { squad, choices:shuffle([squad.team,...shuffle(squad.rivals).slice(0,3)]),
      start:performance.now(), count:0, points:[], lastSecond:null, misses:0, missUntil:0, returnAt:0, displayed:0 };
    $('outcome').textContent = '';
    game.dataset.team = squad.id;
    game.classList.remove('urgent');
    document.querySelector('.hero').hidden = true;
    document.querySelector('.match').hidden = false;
    $('message').hidden = true;
    $('spoken').textContent = 'Remember the four answers. You have four seconds.';
    createChoices(); createSquad(); review(false); setStage('choices');
    $('time').textContent = '';
    $('progress').style.setProperty('--remaining',1);
    QuizSound.prepare();
    music.currentTime = 0; music.volume = .42;
    playMusic();
    tick();
  }
  function timeText(seconds) { return Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0'); }
  function elapsed() { return (heldAt ?? performance.now()) - round.start; }
  function showPlayers(to,preview=false) {
    while (round.count < to) {
      const i = round.count++;
      const entry=round.reveals[i];
      const card = players.children[entry.slot];
      card.setAttribute('aria-hidden','false');
      card.classList.add('shown');
      if(card.classList.contains('hasProfile'))card.tabIndex=0;
      $('progress').children[i].classList.add('full');
      RevealOrder.mark(card,entry,card.getAttribute('aria-label'),preview,card.firstElementChild);
      const evidence=window.footballRoleNote(round.squad,entry.slot);
      if(evidence){
        card.dataset.positionSource=evidence;
        const [,source,year]=evidence.split(' · ');
        card.title+=' · '+source+(year&&!entry.ovr?' · '+year:'');
        card.setAttribute('aria-label',card.title);
      }
      $('spoken').textContent = (i+1) + ' of '+round.reveals.length+'. ' + card.title;
    }
  }
  function pass(ms) {
    const i = round.count, ball = $('passBall'), trail = $('trail');
    const duration = i === 0 ? 1150 : 610;
    const remaining = (i+1) * PASS - ms;
    if (i === 11 || remaining > duration || REDUCED.matches) {
      if (ball.style.opacity !== '0') { ball.style.opacity = 0; trail.setAttribute('d','M0 0'); }
      return;
    }
    const a = i ? round.points[round.reveals[i-1].slot] : [.5,.5], b = round.points[round.reveals[i].slot];
    const progress = 1 - remaining / duration;
    const t = progress * progress * (3 - 2 * progress);
    const point = u => [a[0]+(b[0]-a[0])*u + (i ? 0 : .145*Math.sin(u*Math.PI)),
      a[1]+(b[1]-a[1])*u - (i ? .077 : 0)*Math.sin(Math.PI*u)];
    const [x,y] = point(t);
    ball.style.left = x*100 + '%';
    ball.style.top = y*100 + '%';
    ball.style.opacity = 1;
    ball.style.transform = 'translate(-50%,-50%) rotate('+Math.round(t*350)+'deg)';
    let path = '';
    for (let s=0;s<=10;s++) {
      const [px,py] = point(Math.max(0,t-.29+.029*s));
      path += (s ? 'L' : 'M') + (px*1000).toFixed(1) + ' ' + (py*1400).toFixed(1);
    }
    trail.setAttribute('d',path);
  }
  function clearMiss() {
    round.missUntil = 0; $('message').hidden = true;
    for (const button of options.children) button.classList.remove('picked');
  }
  function bubble(success) {
    const msg = $('message');
    msg.classList.toggle('miss',!success);
    msg.textContent = success ? 'YES!' : 'TRY AGAIN!';
    msg.hidden = false;
  }
  function freeze() {
    review(false); clearMiss();
    game.classList.remove('urgent');
    $('passBall').style.opacity = 0;
    $('trail').setAttribute('d','M0 0');
    options.children[round.choices.indexOf(round.squad.team)].classList.add('correct','picked');
  }
  function guess(index) {
    if (!round || heldAt !== null || !['reveal','timed'].includes(stage) || options.children[index].disabled) return;
    const ms = elapsed();

    clearMiss();
    review(false);
    const button = options.children[index];
    if (round.choices[index] !== round.squad.team) {
      button.classList.add('wrong','picked'); button.disabled = true;
      if (++round.misses === 3) {
        losses++;write('losses',losses);updateScore();
        cancelAnimationFrame(frameId);
        music.pause(); freeze(); showPlayers(11); setStage('timeout');setTimeout(()=>{if(stage==='timeout')stopGame()},2000);
        $('outcome').textContent = 'OUT OF TRIES';
        $('spoken').textContent = 'Out of tries. The answer is ' + round.squad.team + ', ' + round.squad.era;
        return;
      }
      round.missUntil = ms + 1600;
      bubble(false);
      return;
    }
    freeze(); setStage('won');
    QuizSound.win();
    showPlayers(11); bubble(true);
    round.returnAt = ms + 2000;
    wins += 1; write('wins',wins); updateScore();
    $('spoken').textContent = 'Yes! ' + round.squad.team + ', ' + round.squad.era;
  }
  function tick() {
    if (!round || heldAt !== null) return;
    const ms = elapsed();
    const progress = $('progress');
    if (stage === 'won') {
      if(ms>=round.returnAt)return stopGame();
      music.volume = Math.max(0, Math.min(.42,(round.returnAt - ms)/2000));
    } else if (ms < PREVIEW) {
      while (round.displayed < 4 && ms >= 80 + 450 * round.displayed) {
        options.children[round.displayed++].classList.remove('pending');
      }

    } else if (ms < FIELD_AT) {
      if (stage !== 'fold') {
        for (const choice of options.children) choice.classList.remove('pending');
        setStage('fold');
        $('time').textContent = '0 / 11';
        progress.style.setProperty('--remaining',0);
      }
    } else {
      if (stage === 'choices' || stage === 'fold') {
        for (const choice of options.children) choice.classList.remove('pending');
        setStage('reveal');
        $('spoken').textContent = 'A, B, C and D are now enabled.';
      }
      if (round.missUntil && ms >= round.missUntil) clearMiss();
      const fieldTime = ms - FIELD_AT;
      showPlayers(Math.min(11, Math.floor(fieldTime/PASS)));
      $('time').textContent = round.count + ' / 11';
      if (ms < CLOCK_AT || stage !== 'timed') pass(fieldTime);
      if (ms >= CLOCK_AT && stage !== 'timed') setStage('timed');
    }
    frameId = requestAnimationFrame(tick);
  }
  function stopGame() {
    SportsFaces.prime([]);
    if (!round) return;
    cancelAnimationFrame(frameId);
    music.pause();
    music.currentTime = 0;
    heldAt = null;
    round = null;
    if ($('rules').open) $('rules').close();
    $('stopPaused').hidden = true;
    review(false);
    options.replaceChildren();
    players.replaceChildren();
    $('progress').replaceChildren();
    $('time').textContent = '';
    $('message').hidden = true;
    game.classList.remove('urgent');
    delete game.dataset.team;
    document.querySelector('.match').hidden = true;
    document.querySelector('.hero').hidden = false;
    setStage('home');
    $('spoken').textContent = 'Game stopped. Start a new round with Show Me.';
    $('start').focus({preventScroll:true});
  }
  function openHelp(paused = false) {
    if ($('rules').open) return;
    if (round && !['timeout','won'].includes(stage)) {
      heldAt = performance.now(); cancelAnimationFrame(frameId); music.pause();
    }
    $('stopPaused').hidden = !paused;
    $('rules').classList.toggle('paused',paused);
    $('rules-title').textContent = paused ? 'Game paused' : 'How to play';
    $('gotIt').textContent = paused ? 'RESUME' : 'GOT IT';
    $('rules').showModal();
    $('gotIt').focus();
  }
  function closeHelp() {
    if (!$('rules').open) return;
    $('rules').close();
    if (heldAt !== null && round) {
      round.start += performance.now() - heldAt;
      heldAt = null;
      playMusic(); tick();
    }
  }
  $('changeLevel').onclick=()=>{stopGame();$('rules').close();$('level').click()};
  $('start').onclick = start;
  $('again').onclick = start;
  $('review').onclick = () => review(!options.classList.contains('reviewing'));
  $('audio').onclick = () => {
    sound = !sound; syncSound(); write('sound', sound ? 1 : 0);
    if (sound && round) { playMusic(); }
  };
  $('help').onclick = () => openHelp(false);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&!$('pause').hidden&&!$('rules').open&&!cardDialog.open)openHelp(true)});   $('pause').onclick = () => openHelp(true);
  $('stopRound').onclick = $('stopPaused').onclick = stopGame;
  $('gotIt').onclick = $('close').onclick = closeHelp;
  $('rules').addEventListener('cancel', event => { event.preventDefault(); closeHelp(); });
  $('rules').addEventListener('click', event => {
    const rect = $('rules').getBoundingClientRect();
    if (event.target === $('rules') && (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom)) closeHelp();
  });
  document.addEventListener('keydown', event => {
    if(stage==='home')return;
    if (cardDialog.open || $('world').open || $('levels').open || stage==='browse') return;
    if (event.key.toLowerCase() === 'p' && !event.repeat && !event.ctrlKey && !event.metaKey && !$('pause').hidden) {
      if (!$('rules').open) openHelp(true);
      else if ($('rules').classList.contains('paused')) closeHelp();
      return;
    }
    if ($('rules').open || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    const i = letters.indexOf(event.key.toUpperCase());
    if (i >= 0) guess(i);
    if (event.key === 'Escape') review(false);
    if (['Enter',' '].includes(event.key) && ['home','timeout','won'].includes(stage) && document.activeElement?.tagName !== 'BUTTON') {
      event.preventDefault(); start();
    }
  });
  // Lightweight glints in the crowd and flecks of gold around the title.
  for (let i=0;i<42;i++) {
    const item = document.createElement('i'), x = Math.random();
    item.style.left = (i%2 === 0 ? (x*36+2) : (62+x*36))+'%';
    item.style.top = (9+Math.random()*56)+'%';
    item.style.color = ['#ffd52d','#a5efff','#41cfff','#f8fffa'][i%4];
    item.style.width = 1+Math.random()*2.7+'px';
    item.style.height = 2+Math.random()*7+'px';
    item.style.setProperty('--speed', (3+Math.random()*5)+'s');
    item.style.setProperty('--offset', (-Math.random()*7)+'s');
    item.style.setProperty('--angle', (Math.random()*150-75)+'deg');
    $('sparks').append(item);
  }
  updateScore(); syncSound();
})();



