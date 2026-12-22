'use strict';
// Standalone league and playoff mode. Each edition carries only its own clubs and questions.
window.createCareer = function({modal,button,node,leave,note,play,stop}){
  const league={"sport":"NHL","unit":1,"attack":"Attack","defense":"Defend","save":"Big save","extra":"Overtime","clubs":[["Montreal Canadiens","MTL","b41633","1a469d"],["Toronto Maple Leafs","TOR","053588","bfeaff"],["Edmonton Oilers","EDM","092762","ff6c21"],["Pittsburgh Penguins","PIT","23202d","ffcb36"],["Colorado Avalanche","COL","82273d","3792be"],["New York Rangers","NYR","134cab","eb3655"],["Detroit Red Wings","DET","cc062e","ffeee6"],["Boston Bruins","BOS","282426","ffc526"],["Anaheim Ducks","ANA","b54012","f8b347"],["Buffalo Sabres","BUF","003087","ffb81c"],["Calgary Flames","CGY","c8102e","f1be48"],["Carolina Hurricanes","CAR","19171c","da1732"],["Chicago Blackhawks","CHI","ba102a","f6e8cd"],["Columbus Blue Jackets","CBJ","002654","ce3349"],["Dallas Stars","DAL","006847","c3ced4"],["Florida Panthers","FLA","b51037","d2b579"],["Los Angeles Kings","LAK","16161a","b9bec3"],["Minnesota Wild","MIN","154734","e4c597"],["Nashville Predators","NSH","041e42","ffb81c"],["New Jersey Devils","NJD","c00b29","121214"],["New York Islanders","NYI","00539b","f47d30"],["Ottawa Senators","OTT","89132b","d6b579"],["Philadelphia Flyers","PHI","c44413","101010"],["San Jose Sharks","SJS","006d75","ea9b35"],["Seattle Kraken","SEA","001628","99d9d9"],["St. Louis Blues","STL","124ba5","ffcc41"],["Tampa Bay Lightning","TBL","002868","ffffff"],["Utah Mammoth","UTA","101519","71a8d2"],["Vancouver Canucks","VAN","00205b","00a266"],["Vegas Golden Knights","VGK","333f42","c9ad70"],["Washington Capitals","WSH","c81035","09274b"],["Winnipeg Jets","WPG","041e42","508bbc"]]}, {sport,clubs,unit,attack,defense,extra}=league;
  const $=id=>document.getElementById(id), root=$('career'), dialog=$('cupDialog');
  const bank=window.QUESTIONS, key='sports-2000-ultimate-'+sport.toLowerCase()+'-career-v1';
  const divisions=['Rookie','Pro','Elite'];
  const gamesPerSeason=10, playoffSize=sport==='FIFA'?4:16;
  const playoffNames=['Round of 16','Quarterfinal','Semifinal','Final'];
  const bracketOrder={4:[1,4,2,3],16:[1,16,8,9,4,13,5,12,2,15,7,10,3,14,6,11]};
  const staff=[
    ['Coach','Add two seconds to every question.',100],
    ['Sponsor','Earn 15 more credits per game.',80]
  ];
  // The original key stays in slot 1, including careers already in progress.
  const limit=3, slots=Array(limit).fill(null), snapshots=Array(limit).fill(null);
  const slotKey=i=>i===0?key:key+'-slot-'+(i+1);
  const count=()=>slots.filter(Boolean).length;
  let slot=0,pending=0,picker='',s=null,tab='game',active=false,timer=0,last=0,selected=0;
  const name=id=>clubs[id][0],code=id=>clubs[id][1],tier=()=>divisions[s.div];
  const sample=(items)=>items[Math.floor(Math.random()*items.length)];
  const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const shuffle=items=>{
    const a=[...items];
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  };
  const involves=(game,club)=>game.a===club||game.b===club;
  const belongs=g=>involves(g,s.club);
  // Ten circle rotations give each team ten opponents in an even-sized league.
  // With 13 clubs, ten different teams have played only nine games at this point.
  // A remaining round pairs those ten teams, leaving the three others at rest.
  function shortSchedule(rounds,club=s.club){
    const schedule=rounds.slice(0,gamesPerSeason);
    if(sport==='FIFA'){
      const played=Array(clubs.length).fill(0);
      for(const round of schedule)for(const g of round){played[g.a]++;played[g.b]++}
      const last=rounds.slice(gamesPerSeason)
        .map(round=>round.filter(g=>played[g.a]<gamesPerSeason&&played[g.b]<gamesPerSeason))
        .find(round=>round.length===gamesPerSeason/2);
      if(!last)throw new Error('Incomplete FIFA schedule');
      schedule.push(last);
    }
    return {schedule,leagueRounds:schedule.length,bye:schedule.findIndex(round=>!round.some(g=>involves(g,club)))};
  }
  function restore(career){
    // The retired Analyst cost 150, 300 and 450 credits. Return those upgrades once.
    if(career.staff.length===3){
      const level=career.staff.shift();
      career.credits+=150*level*(level+1)/2;
    }
    delete career.plan;
    if(career.match){
      for(const key of ['power','shield','spent','removed'])delete career.match[key];
    }
    // Keep all scores, in-progress opponents and playoff seeds from earlier versions.
    if(career.leagueRounds==null)Object.assign(career,{leagueSize:8,leagueRounds:7,bye:-1});
    if(career.playoffSize!=null)return;
    const played=career.round-Number(career.bye>=0&&career.bye<career.round);
    if(career.leagueSize===clubs.length&&played<gamesPerSeason){
      Object.assign(career,shortSchedule(career.schedule,career.club));
    }
    career.playoffSize=career.leagueSize>=playoffSize&&career.round<career.leagueRounds?playoffSize:4;
  }
  function loadSlots(){
    for(let i=0;i<limit;i++){
      try{
        const raw=localStorage.getItem(slotKey(i));
        if(raw===snapshots[i])continue;
        const stored=JSON.parse(raw);
        if(stored?.schedule&&clubs[stored.club]){
          restore(stored);
          slots[i]=stored;
        }else if(!stored)slots[i]=null;
        snapshots[i]=raw;
      }catch{$('cupWarning').hidden=false}
    }
    try{slot=Number(localStorage.getItem(key+'-active'))}catch{$('cupWarning').hidden=false}
    if(!slots[slot])slot=Math.max(0,slots.findIndex(Boolean));
    s=slots[slot];
  }
  loadSlots();
  function changed(i){
    try{return localStorage.getItem(slotKey(i))!==snapshots[i]}
    catch{return false}
  }
  function activate(i){
    slot=i;s=slots[i];picker='';tab='game';
    try{localStorage.setItem(key+'-active',String(slot))}
    catch{$('cupWarning').hidden=false}
  }
  function save(){
    // A second tab can play another slot, but cannot overwrite newer progress in this one.
    if(changed(slot)){
      if(!active){loadSlots();return}
      queueMicrotask(()=>{
        if(!active)return;
        hold();picker='resume';loadSlots();leave();
        modal('Career updated',node('p','This career changed in another tab. Resume it to load the latest progress.'),
          button('Got it',()=>dialog.close(),'goldAction'));
      });
      return;
    }
    try{
      const raw=JSON.stringify(s);
      localStorage.setItem(slotKey(slot),raw);
      snapshots[slot]=raw;
    }
    catch{$('cupWarning').hidden=false}
  }
  // Rotate every slot except the first. An empty slot gives each odd-sized league one bye per club.
  function season(){
    const ids=shuffle(clubs.map((_,i)=>i));
    if(ids.length%2)ids.push(null);
    const rotations=[], rounds=ids.length-1;
    for(let r=0;r<(sport==='FIFA'?rounds:gamesPerSeason);r++){
      const games=[];
      for(let i=0;i<ids.length/2;i++){
        const a=ids[i], b=ids[rounds-i];
        if(a!=null&&b!=null)games.push({a,b});
      }
      rotations.push(games);
      ids.splice(1,0,ids.pop());
    }
    Object.assign(s,shortSchedule(rotations),{leagueSize:clubs.length,playoffSize,round:0,ended:false,report:null,
      match:null,seasonWins:0,perfect:0});
    if(s.bye===0)advance();
    tab='game';save();
  }
  function sign(){
    // Another tab may have filled the chosen slot while the team picker was open.
    if(changed(pending)){
      const wasFree=!slots[pending];
      loadSlots();
      if(!wasFree||!slots.includes(null)){startNew();return}
      pending=slots.indexOf(null);
    }
    slots[pending]={club:selected,year:1,div:0,credits:60,staff:[0,0],played:0,wins:0,correct:0,total:0,
      titles:0,streak:0,best:0,recent:[],history:[]};
    activate(pending);
    season();render();
  }
  const rival=g=>g.a===s.club?g.b:g.a;
  const opponent=()=>rival(s.schedule[s.round].find(belongs));
  const regularGames=(i,career=s)=>Math.min(i,career.leagueRounds)-Number(career.bye>=0&&i>career.bye);
  function stage(i,career=s){
    if(i===career.bye)return 'Bye';
    if(i<career.leagueRounds)return 'Game '+(regularGames(i,career)+1);
    return playoffNames[playoffNames.length-Math.log2(career.playoffSize)+i-career.leagueRounds];
  }
  const result=g=>g.x>g.y?g.a:g.b;
  function standings(){
    const table=clubs.slice(0,s.leagueSize).map((_,id)=>({id,w:0,d:0,l:0,gf:0,gd:0,pts:0}));
    for(const round of s.schedule.slice(0,s.leagueRounds))for(const g of round){
      if(g.x==null)continue;
      for(const [a,x,y] of [[g.a,g.x,g.y],[g.b,g.y,g.x]]){
        const t=table[a];
        t.gf+=x;t.gd+=x-y;
        if(x>y){t.w++;t.pts+=3}
        else if(x===y){t.d++;t.pts++}
        else t.l++;
      }
    }
    const seed=id=>s.leagueSize===8?id:pickOrder.indexOf(id);
    return table.sort((a,b)=>b.pts-a.pts||b.gd-a.gd||b.gf-a.gf||seed(a.id)-seed(b.id));
  }
  function simulate(g){
    const goals=()=>Math.floor(Math.random()*4)*unit;
    g.x=goals();g.y=goals();
    if(g.x===g.y&&(sport!=='FIFA'||s.round>=s.leagueRounds)){
      g[sample(['x','y'])]+=unit;
    }
  }
  function pairTeams(ids){
    return Array.from({length:ids.length/2},(_,i)=>({a:ids[2*i],b:ids[2*i+1]}));
  }
  function advance(){
    // Finish the bracket even after elimination so every season has a champion.
    do{
      const current=s.schedule[s.round];
      for(const g of current)if(g.x==null)simulate(g);
      if(s.round===s.leagueRounds-1){
        const ranked=standings(), seeds=bracketOrder[s.playoffSize].map(n=>ranked[n-1].id);
        s.schedule.push(pairTeams(seeds));
      }else if(s.round>=s.leagueRounds&&current.length>1){
        s.schedule.push(pairTeams(current.map(result)));
      }
      s.round++;
    }while(s.round<s.schedule.length&&!s.schedule[s.round].some(belongs));
    if(s.round<s.schedule.length)return;
    const place=standings().findIndex(t=>t.id===s.club)+1, final=s.schedule.at(-1)[0];
    const winner=result(final);
    const next=belongs(final)?Math.min(2,s.div+1):place>s.leagueSize-2?Math.max(0,s.div-1):s.div;
    const bonus=winner===s.club?120:belongs(final)?60:0;
    if(winner===s.club)s.titles++;
    s.credits+=bonus;
    s.history.unshift({year:s.year,div:s.div,winner,place,next,bonus});
    s.ended=true;
  }
  function duration(){return 1000*(24-4*s.div+2*s.staff[0])}
  function draw(){
    // Vary subjects within a game and avoid recently seen questions across seasons.
    const used=new Set(s.recent), ids=[], kinds=new Set();
    for(let i=0;i<7;i++){
      const level=Math.min(2,s.div+((i===4||s.round>=s.leagueRounds&&i===5)?1:0));
      const all=bank.map((q,id)=>id).filter(id=>!used.has(id));
      const pool=all.filter(id=>bank[id].tier===level);
      const fresh=pool.filter(id=>!kinds.has(bank[id].kind));
      const id=sample(fresh.length?fresh:pool.length?pool:all);
      ids.push(id);used.add(id);kinds.add(bank[id].kind);
      if(kinds.size>=4)kinds.clear();
    }
    s.recent=s.recent.concat(ids).slice(-Math.min(160,Math.floor(bank.length/2)));
    return ids;
  }
  function start(){
    s.match={ids:draw(),log:[],x:0,y:0,op:opponent()};
    resetTurn();
  }
  function resetTurn(){
    Object.assign(s.match,{remaining:duration(),review:false,done:false});
    save();render();
  }
  function question(){
    const m=s.match;
    return bank[m.ids[m.log.length-(m.review?1:0)]];
  }
  function answer(pick){
    const m=s.match;
    if(!m||m.review||!timer)return;
    if(pick>=0&&!tick())return;
    hold();
    const q=question(), ok=q.correct===pick, i=m.log.length;
    const last=i===6, offense=i%2===0;
    let feedback;
    if(last){
      if(ok)m.x+=unit;else m.y+=unit;
      feedback=ok?extra+' won':extra+' lost';
    }else if(offense){
      const points=unit;
      if(ok)m.x+=points;
      feedback=ok?'Scored +'+points:'Missed chance';
    }else if(ok)feedback=league.save;
    else{m.y+=unit;feedback='Conceded '+unit}
    m.log.push({pick,ok,feedback});
    m.review=true;
    m.done=last||i===5&&(m.x!==m.y||sport==='FIFA'&&s.round<s.leagueRounds);
    s.total++;if(ok)s.correct++;
    s.streak=ok?s.streak+1:0;s.best=Math.max(s.best,s.streak);
    save();render();note(ok?740:155);
  }
  function finish(){
    const m=s.match, g=s.schedule[s.round].find(belongs);
    [g.x,g.y]=g.a===s.club?[m.x,m.y]:[m.y,m.x];
    const right=m.log.filter(r=>r.ok).length;
    const win=m.x>m.y,drawn=m.x===m.y;
    s.played++;
    if(win){s.wins++;s.seasonWins++}
    if(right===6)s.perfect++;
    const milestones=(win&&s.seasonWins===4?65:0)+(right===6&&s.perfect===1?45:0);
    const base=20+right*5+(win?25:drawn?10:0)+s.staff[1]*15;
    s.credits+=base+milestones;
    s.report={stage:stage(s.round),x:m.x,y:m.y,right,count:m.log.length,base,milestones,op:m.op};
    s.match=null;
    advance();save();render();
    if(win)QuizSound.win();
  }
  function crest(id){
    const [,abbr,primary,second]=clubs[id];
    return `<span class="cCrest" style="--club:#${primary};--trim:#${second}" aria-hidden="true"><b>${abbr}</b></span>`;
  }
  const btn=(action,copy,cls='cButton',attr='')=>`<button data-do="${action}" class="${cls}" ${attr}>${copy}</button>`;
  const mainBtn=(action,label)=>btn(action,`${label}<svg class="ci"><use href="#c-arrow"/></svg>`,'goldAction');
  const label=text=>`<div class="cLabel">${text}</div>`;
  const art=sport==='FIFA'?'assets/art/career.svg':'career.svg';
  const hero=()=>`<img class="cArt" src="${art}" alt="">`;
  // Saved IDs remain stable even though the picker uses a different display order.
  const pickOrder=sport==='FIFA'?
    'MCI RMA PSG BAR BAY CHE INT ARS JUV LIV MIL MUN ROM'.split(' ').map(tag=>clubs.findIndex(c=>c[1]===tag)):
    clubs.map((_,i)=>i).sort((a,b)=>name(a).localeCompare(name(b),'en'));
  const aliases={MCI:'Man City',MUN:'Man Utd Man United',BAR:'Barca Barcelona',PSG:'Paris',LAC:'Los Angeles Clippers'};
  const clean=text=>text.toLowerCase().replace(/[^a-z0-9]/g,'');
  function selection(){
    return `<div>${label('Season 1 &nbsp; / &nbsp; Rookie')}<strong>${name(selected)}</strong></div>${mainBtn('sign','Manage '+code(selected))}`;
  }
  function startNew(){
    loadSlots();
    pending=slots.indexOf(null);
    picker=pending<0?'replace':'teams';
    selected=0;render();
  }
  function slotNotice(){
    return `<p class="cSlotNotice">You can have up to <strong>${limit} careers per sport</strong>.</p>`;
  }
  function careerList(){
    const replace=picker==='replace';
    const options=slots.map((career,i)=>{
      if(!career)return '';
      const progress=career.report?'Last result':career.ended?'Season complete':stage(career.round,career);
      const status=career.match?' · In progress':'';
      return btn(picker+'-'+i,`${crest(career.club)}
        <span class="cSaveInfo"><span class="cLabel">Slot ${i+1}${i===slot?' &nbsp; / &nbsp; Last played':''}</span>
        <strong>${name(career.club)}</strong>
        <small>Season ${career.year} · ${divisions[career.div]} · ${progress}${status}</small></span>
        <span class="cSaveAction">${replace?'Replace':'Resume'}<svg class="ci"><use href="#c-arrow"/></svg></span>`,'cSave');
    });
    return `<section class="cSlots">
      ${label(sport+' &nbsp; / &nbsp; '+count()+' of '+limit+' slots used')}
      <h2>${replace?'All slots are full':'Choose a career'}</h2>
      ${replace?slotNotice()+'<p>Choose a career to replace. You’ll confirm after picking your new team.</p>':''}
      <div class="cSaveList">${options.join('')}</div>
      ${replace?btn('back','Cancel','textAction'):btn('reset','New career','textAction')}
    </section>`;
  }
  function choose(){
    const options=pickOrder.map(i=>btn('club-'+i,`${crest(i)} <strong>${name(i)}</strong>`,'cTeam',`aria-pressed="${selected===i}"`));
    return `<div class="cStart">
      <div>${label(sport+' &nbsp; / &nbsp; Slot '+(pending+1)+' of '+limit)}<h2>Pick your team</h2>
      ${slotNotice()}
      ${slots[pending]?'<p>Replacing '+name(slots[pending].club)+'. '+btn('change','Change slot','textAction')+'</p>':
        '<p>Play '+gamesPerSeason+' league games. The top '+playoffSize+' reach the playoffs.</p>'}</div>
      <label class="cSearch"><svg class="ci" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 6 6"/></svg>
        <input type="search" id="cSearch" placeholder="Find a team" aria-label="Find a team by name or abbreviation" autocomplete="off" spellcheck="false"></label>
      ${hero()}</div>
      <div class="cClubs">${options.join('')}</div>
      <p role="status" id="cNoTeam" hidden>No teams found. Try another name or abbreviation.</p>
      <div class="cConfirm" aria-live="polite">${selection()}</div>`;
  }
  function selectTeam(id){
    selected=id;
    for(const el of root.querySelectorAll('.cTeam'))el.setAttribute('aria-pressed',String(el.dataset.do==='club-'+id));
    root.querySelector('.cConfirm').innerHTML=selection();
  }
  root.addEventListener('input',event=>{
    if(event.target.id!=='cSearch')return;
    const term=clean(event.target.value);
    const shown=[];
    for(const el of root.querySelectorAll('.cTeam')){
      const id=Number(el.dataset.do.split('-')[1]);
      el.hidden=![name(id),code(id),aliases[code(id)]||''].some(value=>clean(value).includes(term));
      if(!el.hidden)shown.push(id);
    }
    $('cNoTeam').hidden=shown.length>0;
    root.querySelector('.cConfirm').hidden=!shown.length;
    if(shown.length&&!shown.includes(selected))selectTeam(shown[0]);
  });
  function table(){
    const ranks=standings(), myRank=ranks.findIndex(t=>t.id===s.club)+1;
    const rows=ranks.map(({id,w,d,l,gd,pts},index)=>`<tr class="${id===s.club?'cMine':''}" data-qualified="${index<s.playoffSize}"${index+1===s.playoffSize?' data-cutoff':''}>
      <td>${index+1}</td><th scope="row">${crest(id)}<span>${name(id)}</span></th>
      <td>${w}</td>${sport==='FIFA'?`<td>${d}</td>`:''}<td>${l}</td><td>${gd>0?'+':''}${gd}</td><td>${pts}</td></tr>`);
    return `<section class="cPanel cTable"><div class="cPair">${label('League table')}<small>Games &nbsp; ${regularGames(s.round)} / ${regularGames(s.leagueRounds)}</small></div>
      <div class="cStandings" tabindex="0" role="region" aria-label="League standings">
      <table><thead><tr><th>#</th><th>Team</th><th>W</th>${sport==='FIFA'?'<th>D</th>':''}<th>L</th><th>+/-</th><th>PTS</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>
      <div class="cLegend"><b>${code(s.club)} &nbsp; #${myRank}</b><span>Top ${s.playoffSize} &nbsp; Playoffs</span><span>${s.div?'Last 2 &nbsp; Relegation':'3 pts per win'}</span></div></section>`;
  }
  function score(op,x='VS',y=''){
    return `<div class="cScore"><div>${crest(s.club)}<strong>${name(s.club)}</strong></div>
      <b>${x==='VS'?x:x+' <i>–</i> '+y}</b><div>${crest(op)}<strong>${name(op)}</strong></div></div>`;
  }
  function fixture(){
    return `<section class="cPanel cFixture">${label('Next game &nbsp; / &nbsp; '+stage(s.round))}${score(opponent())}
      ${mainBtn('start','Play '+stage(s.round))}</section>`;
  }
  function calendar(){
    return `<div class="cRounds">${s.schedule.map((round,i)=>{
      const game=round.find(belongs),op=game?rival(game):null;
      const [x,y]=game&&game.a===s.club?[game.x,game.y]:[game?.y,game?.x];
      const status=!game?(i===s.bye?'No game this round':'Other teams'):x==null?'vs':x+' – '+y;
      const rows=round.map(g=>`<div class="cGame ${belongs(g)?'cMine':''}">
        <span title="${name(g.a)}">${code(g.a)}</span><b>${g.x==null?'vs':g.x+' – '+g.y}</b>
        <span title="${name(g.b)}">${code(g.b)}</span></div>`).join('');
      return `<details class="cPanel ${s.round===i?'cUpcoming':''}">
        <summary>${label(stage(i)+(s.round===i?' &nbsp; / &nbsp; Next':''))}
          <div>${game?crest(op)+'<strong>'+name(op)+'</strong>':'<strong>'+status+'</strong>'}
            <b>${game?status:''}</b><svg class="ci" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </div></summary>${rows}</details>`;
    }).join('')}</div>`;
  }
  function office(){
    return `<div class="cUpgrades">${staff.map(([job,benefit,price],i)=>{
      const level=s.staff[i],cost=price*(level+1);
      return `<section class="cPanel"><div class="cPair">${label('Level '+level+' / 3')}<div class="cPips">${'◆'.repeat(level)}<i>${'◇'.repeat(3-level)}</i></div></div>
        <h3>${job}</h3><p>${benefit}</p>
        ${btn('hire-'+i,level===3?'Fully trained':'Upgrade &nbsp; / &nbsp; '+cost+' CR','cButton',level===3||s.credits<cost?'disabled':'')}</section>`;
    }).join('')}</div>
    <section class="cPanel cGoals">${label('Season bonuses')}
      <div class="cPair"><span>Win four games &nbsp; · &nbsp; ${Math.min(s.seasonWins,4)} / 4</span><b>${s.seasonWins>=4?'Earned':' +65 CR'}</b></div>
      <div class="cPair"><span>Get all six answers right in a game</span><b>${s.perfect?'Earned':'+45 CR'}</b></div>
      <p>Earn 20 credits per game, 5 per correct answer, 25 per win and 10 per draw. Staff stay with you across seasons.</p>
    </section>`;
  }
  function endSeason(){
    const {place,winner,next}=s.history[0],won=winner===s.club;
    return `<section class="cPanel cFinish">${hero()}${label('Season '+s.year+' complete')}
      <h3>${won?'Champions!':next<s.div?'Relegated':next>s.div?'Promoted!':'Season complete'}</h3>
      <p>${name(winner)} won the title. You finished #${place} in the league.</p>
      <p>Next season &nbsp; / &nbsp; ${divisions[next]} division</p>
      ${mainBtn('next','Start season '+(s.year+1))}</section>`;
  }
  function dashboard(){
    const nav=[['game','Overview'],['calendar','Fixtures'],['staff','Staff'],['history','History']];
    return `<div class="cHeader">${crest(s.club)}<div>${label('Season '+s.year+' &nbsp; / &nbsp; '+tier())}
      <h2>${name(s.club)}</h2></div><div class="cMoney">${s.credits} <small>CR</small></div></div>
      ${regularGames(s.leagueRounds)!==gamesPerSeason?'<p class="cExpansion">This season keeps its saved schedule. Next season has '+gamesPerSeason+' games and '+playoffSize+' playoff spots.</p>':''}
      <nav class="cTabs">${nav.map(([id,title])=>btn(id,title,'cTab',`aria-pressed="${id===tab}"`)).join('')}</nav>
      ${tab==='game'?`<div class="cGrid">${s.ended?endSeason():fixture()}${table()}</div>`:
        tab==='staff'?office():tab==='calendar'?calendar():history()}`;
  }
  function history(){
    return `<section class="cPanel">${label('Career history')}
      <h3>${s.titles} titles &nbsp; / &nbsp; ${s.wins} wins</h3>
      ${s.history.length?s.history.map(h=>`<div class="cHistory"><span>S${h.year} &nbsp; ${divisions[h.div]}</span><b>#${h.place} in league</b><span>Winner &nbsp; ${name(h.winner)}</span></div>`).join(''):'<p>Finish a season to add it here.</p>'}
      ${btn('reset','New career','textAction')}</section>`;
  }
  function report(){
    const r=s.report,bonus=s.ended?s.history[0].bonus:0;
    return `<section class="cPanel cReport">
      ${label(r.stage.replace(/^Week /,'Game ')+' &nbsp; / &nbsp; Full time')}<h2>${r.x>r.y?'Victory':r.x===r.y?'Draw':'Defeat'}</h2>
      ${score(r.op,r.x,r.y)}<div class="cPair"><span>${r.right} of ${r.count} correct</span><b>+${r.base} CR</b></div>
      ${r.milestones?`<div class="cPair"><span>Season objectives</span><b>+${r.milestones} CR</b></div>`:''}
      ${bonus?`<div class="cPair"><span>Playoff bonus</span><b>+${bonus} CR</b></div>`:''}
      ${mainBtn('continue',s.ended?'Season results':'Continue')}</section>`;
  }
  function pitch(){
    const m=s.match,q=question(),i=m.log.length-Number(m.review),row=m.log[i];
    const phase=i===6?extra:i%2?defense:attack;
    const options=q.options.map((opt,n)=>{
      const state=m.review&&n===q.correct?' cRight':row?.pick===n?' cWrong':'';
      return btn('pick-'+n,`<b>${'ABCD'[n]}</b><span>${esc(opt)}</span>`,'cChoice'+state,m.review||state?'disabled':'');
    }).join('');
    const steps=Array.from({length:6},(_,j)=>`<i class="${m.log[j]?m.log[j].ok?'good':'bad':j===i?'now':''}"></i>`).join('');
    const review=m.review?`<div class="cFeedback ${row.ok?'good':'bad'}" role="status"><b>${row.pick===-1?'Time up':row.ok?'Correct':'Incorrect'} &nbsp; / &nbsp; ${row.feedback}</b>
      <p>${esc(q.team)} &nbsp; · &nbsp; ${esc(q.note)}</p></div>${mainBtn('step',m.done?'Full time':m.log.length===6?extra:'Next play')}`:'';
    return `<div class="cPitch">${score(m.op,m.x,m.y)}
      <div class="cPanel">
      <div class="cPair">${label(phase+(i<6?' &nbsp; / &nbsp; '+(i+1)+' of 6':''))}<div class="cSteps">${steps}</div>
        <b id="cTime">${Math.ceil(m.remaining/1000)}s</b></div>
      <div class="cMeter"><i id="cFill"></i></div>
      <div class="cEra">${esc(q.era)} &nbsp; / &nbsp; ${esc(q.kind)}</div>
      <h2>${esc(q.prompt)}</h2><div class="cOptions">${options}</div>
      ${m.review?review:`<p class="cTip">${i===6?'One question decides the game.':i%2?'Answer correctly to stop your opponent.':'Answer correctly to score '+unit+'.'}</p>`}
      </div></div>`;
  }
  function clock(){
    const m=s.match;
    $('cTime').textContent=Math.ceil(m.remaining/1000)+'s';
    $('cFill').style.width=Math.min(100,100*m.remaining/duration())+'%';
    $('cFill').classList.toggle('danger',m.remaining<=5000);
  }
  function tick(){
    const t=performance.now(),m=s.match,old=Math.ceil(m.remaining/1000);
    m.remaining=Math.max(0,m.remaining-(t-last));last=t;
    if(!m.remaining){answer(-1);return false}
    if(Math.ceil(m.remaining/1000)!==old)save();
    clock();return true;
  }
  function hold(){clearInterval(timer);timer=0;stop()}
  function resume(){
    if(active&&!picker&&s?.match&&!s.match.review&&!timer&&!dialog.open&&!document.hidden){
      last=performance.now();timer=setInterval(tick,100);play();
    }
  }
  function pause(){
    if(!active||!timer||dialog.open||!tick())return;
    hold();save();
    modal('Game paused',node('p',stage(s.round)+' · '+code(s.club)+' '+s.match.x+' – '+s.match.y+' '+code(s.match.op)),
      button('Resume',()=>dialog.close(),'goldAction'),button('Save & exit',leave),button('How to play',guide,'textAction'));
  }
  function guide(){
    const saved=s&&!picker;
    const games=saved?regularGames(s.leagueRounds):gamesPerSeason;
    const spots=saved?s.playoffSize:playoffSize;
    modal('Manager career',
      node('p','Play '+games+' league games for three points per win'+(sport==='FIFA'?' and one per draw':'')+'. The top '+spots+' enter a single-elimination playoff. Both finalists move up. The bottom two drop a division.'),
      node('p','Each game has three attacks and three defensive plays. Answer correctly to score or stop your opponent. '+(sport==='FIFA'?'A knockout draw goes to a shootout.':'One overtime question breaks a tie.')),
      node('p','Questions use the ratings and lineups in All Squads. Earn credits to upgrade your staff.'),
      node('p','You can have up to '+limit+' careers per sport. Choose Resume career to switch between saved teams.'),
      node('p','Use A to D to answer and P to pause. Home saves your progress.'),
      button('Got it',()=>dialog.close(),'goldAction'));
  }
  function render(scroll=true){
    const match=picker?null:s?.match, live=!!match&&!match.review;
    $('cupStage').textContent=picker==='resume'?'Resume career':picker?'New career':match?tier()+' / '+stage(s.round):'Manager career';
    $('cupPause').hidden=!live;$('cupGuide').hidden=live;
    root.innerHTML=picker==='teams'?choose():picker?careerList():match?pitch():s.report?report():dashboard();
    if(scroll)$('cupHub').scrollTop=0;
    const region=root.querySelector('.cStandings'),mine=region?.querySelector('.cMine');
    if(mine&&mine.offsetTop+mine.offsetHeight>region.clientHeight){
      const above=mine.parentElement.rows[Math.max(0,mine.sectionRowIndex-3)];
      region.scrollTop=above.offsetTop-region.querySelector('thead').offsetHeight;
    }
    if(match){clock();resume()}
    if(match?.review)root.querySelector('[data-do=step]').focus({preventScroll:true});
  }
  root.addEventListener('click',event=>{
    const target=event.target.closest('[data-do]');
    if(!target||target.disabled||!active)return;
    const [act,num]=target.dataset.do.split('-'),i=Number(num);
    if(act==='back'){leave();return}
    if(act==='resume'&&slots[i]){loadSlots();if(slots[i])activate(i);render();return}
    if(act==='replace'&&slots[i]){pending=i;picker='teams';selected=0;render();return}
    if(act==='change'){picker='replace';render();return}
    if(act==='club'){selectTeam(i);return}
    if(act==='sign'){
      const previous=slots[pending];
      if(!previous){sign();return}
      modal('Replace career?',node('p','Replace '+name(previous.club)+' in slot '+(pending+1)+' with '+name(selected)+'? '+
          'You will lose the season, upgrades and history in this slot. Your other careers will stay saved.'),
        button('Cancel',()=>dialog.close(),'goldAction'),
        button('Replace career',()=>{dialog.close();sign()}));
      return;
    }
    if(act==='start'){start();return}
    if(act==='pick'){answer(i);return}
    if(act==='step'){
      if(s.match.done)finish();else resetTurn();
      return;
    }
    if(act==='reset'){startNew();return}
    if(act==='hire'){
      const cost=staff[i][2]*(s.staff[i]+1);
      if(s.credits>=cost&&s.staff[i]<3){s.staff[i]++;s.credits-=cost;note(670)}
    }
    if(act==='continue'){s.report=null;tab='game'}
    if(act==='next'){s.year++;s.div=s.history[0].next;season()}
    if(['game','calendar','staff','history'].includes(act))tab=act;
    save();render(act!=='hire');
  });
  dialog.addEventListener('close',resume);
  document.addEventListener('keydown',e=>{
    if(!active||e.repeat||e.metaKey||e.altKey||e.ctrlKey)return;
    const k=e.key.toLowerCase();
    if(dialog.open){if(k==='p')dialog.close();return}
    if(!timer)return;
    if(k==='p'||k==='escape'){e.preventDefault();pause();return}
    const ix=['a','b','c','d'].indexOf(k);
    if(ix!==-1){e.preventDefault();answer(ix)}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&timer)pause();else resume()});
  window.addEventListener('pagehide',()=>{if(timer){tick();hold();save()}});
  window.addEventListener('pageshow',resume);
  return {
    guide,pause,
    syncAudio(){if(timer)play()},
    hasSave(){return !!s},
    open(fresh=false){
      active=true;tab='game';
      if(fresh||!s){startNew();return}
      loadSlots();
      if(!s){startNew();return}
      picker=count()>1?'resume':'';
      render();
    },
    exit(){if(timer)tick();active=false;hold();if(s&&!picker)save();picker=''},
    caption(){return count()>1?count()+' careers':s?code(s.club)+' / Season '+s.year:'League & playoffs'},
    home(){
      if(!s)return;
      $('kickCup').firstChild.textContent='Resume career';
      if(count()>1){
        $('cupSummary').textContent=count()+' of '+limit+' careers saved. Last played with '+name(s.club)+' in Season '+s.year+'.';
        return;
      }
      $('cupSummary').textContent=name(s.club)+' · Season '+s.year+' · '+tier()+'. '+
        (s.report?'See your last result.':s.ended?'Review the season and start the next one.':stage(s.round)+' against '+name(opponent())+'.');
    },
    records(el,totals){
      loadSlots();
      if(!s){el.append(node('h3','Manager career'),node('p','Choose a team in Career to start a season.'));return}
      slots.forEach((career,i)=>{
        if(!career)return;
        el.append(node('h3','Manager career '+(i+1)+' / '+name(career.club)));
        el.append(totals([['Titles',career.titles],['Wins',career.wins+' / '+career.played],
          ['Accuracy',career.total?Math.round(career.correct/career.total*100)+'%':'–'],['Best streak',career.best]]));
      });
    }
  };
};

