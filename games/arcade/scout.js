'use strict';
(() => {
  const year=p=>p.season+'-'+String(p.season+1).slice(-2);
  const getFields=c=>[
    ['team',c.sport==='FIFA'?'Club':'Team',2],
    ['pos','Position',2],
    ['season','Season',2],
    ['ovr','Rating',1]
  ];
  function shortlist(c,state){
    const limit=[8,12,16][c.difficulty];
    const seen=new Set(state.used);
    const top=c.players.filter(p=>p.pic&&p.ovr>=[84,81,78][c.difficulty]&&!seen.has(p.id));
    const clubs=c.shuffle([...new Set(top.map(p=>p.team))]);
    const deck=[],keys=new Set();
    for(const club of clubs){
      const pack=[];
      for(const p of c.shuffle(top.filter(p=>p.team===club))){
        const key=[p.team,p.pos,p.ovr,p.season].join('|');
        if(seen.has(p.id)||keys.has(key))continue;
        seen.add(p.id);keys.add(key);pack.push(p);
        if(pack.length===4)break;
      }
      if(pack.length===4)deck.push(...pack);
      if(deck.length===limit)break;
    }
    state.used.push(...deck.map(p=>p.id));
    const choice=c.pick(deck);
    // Give a starting clue that separates the board into two sizable groups.
    const sorted=[...deck].sort((a,b)=>a.ovr-b.ovr);
    const mid=sorted[Math.floor(deck.length/2)].ovr;
    let opener={key:'ovr',mark:mid,high:choice.ovr>=mid};
    const split=deck.filter(p=>p.ovr<mid).length;
    if(split<3||state.stage===1){
      const teams=clubs.filter(k=>deck.some(p=>p.team===k));
      const left=teams.slice(0,Math.ceil(teams.length/2));
      opener={key:'team',teams:teams.filter(t=>left.includes(t)===left.includes(choice.team))};
    }
    return {deck:c.shuffle(deck),target:choice.id,opener,known:[],guesses:[],outcome:'',gain:0,focus:'',hide:false};
  }
  function start(c){
    const s={stage:0,used:[],score:0,wins:0,credits:[7,5,3][c.difficulty],max:[4,3,3][c.difficulty]};
    s.file=shortlist(c,s);
    return s;
  }
  const target=file=>file.deck.find(p=>p.id===file.target);
  const value=(p,k)=>k==='season'?year(p):p[k];
  const compare=(p,q,k)=>p[k]===q[k]?'=':k==='team'||k==='pos'?'≠':p[k]<q[k]?'↑':'↓';
  function possible(file,p){
    const clue=file.opener,answer=target(file);
    if(clue.key==='team'?!clue.teams.includes(p.team):(p.ovr>=clue.mark)!==clue.high)return false;
    if(file.known.some(k=>answer[k]!==p[k]))return false;
    return file.guesses.every(id=>{
      const prev=file.deck.find(t=>t.id===id);
      return ['team','pos','ovr','season'].every(k=>compare(prev,p,k)===compare(prev,answer,k));
    });
  }
  function act(c,action,id){
    const s=c.state,f=s.file;
    if(f.outcome){
      if(action!=='next')return;
      if(s.stage===2){
        const goal=c.difficulty===2?3:2;
        c.finish(s.score+s.credits*35,s.wins>=goal,`${s.wins} of 3 files solved. ${s.credits*35} bonus points for unspent credits. You needed ${goal} correct.`);
      }else{s.stage++;s.file=shortlist(c,s)}
      return;
    }
    if(action==='filter')f.hide=!f.hide;
    if(action==='intel'){
      const cost=getFields(c).find(k=>k[0]===id)?.[2];
      if(!cost||s.credits<cost||f.known.includes(id))return;
      s.credits-=cost;f.known.push(id);f.focus='';
    }
    if(action==='inspect'){
      const p=f.deck.find(t=>t.id===id);
      if(p&&possible(f,p))f.focus=f.focus===id?'':id;
    }
    if(action==='guess'&&f.focus){
      const id=f.focus;
      if(f.guesses.includes(id))return;
      f.guesses.push(id);f.focus='';
      if(id===f.target){
        f.gain=(500+100*c.difficulty)-(f.guesses.length-1)*90-f.known.length*40;
        s.wins++;s.score+=f.gain;f.outcome='Identified';
      }else if(f.guesses.length>=s.max)f.outcome='File missed';
    }
  }
  function render(c){
    const s=c.state,f=s.file,a=target(f),fields=getFields(c);
    const focus=f.deck.find(p=>p.id===f.focus);
    const clue=f.opener;
    const suspects=f.deck.filter(p=>possible(f,p));
    const lead=clue.key==='team'?'The card belongs to '+clue.teams.join(' or ')+'.':
      'The rating is '+(clue.high?'at least ':'below ')+clue.mark+'.';
    const hints=fields.map(([key,title,cost])=>{
      const open=f.known.includes(key);
      return `<button data-act="intel" data-val="${key}" ${open||s.credits<cost?'disabled':''} class="${open?'known':''}">
      <span>${title}</span><b>${open?c.esc(value(a,key)):cost+' cr'}</b></button>`;
    }).join('');
    const feedback=f.guesses.map(id=>{
      const p=f.deck.find(t=>t.id===id);
      return `<div class="file-row"><b>${c.esc(p.name)}</b>${fields.map(([k,title])=>{
        const result=compare(p,a,k);
        return `<span class="${result==='='?'exact':'off'}" title="${title} ${c.esc(value(p,k))}">${result}</span>`;
      }).join('')}</div>`;
    }).join('');
    const cards=f.deck.map(p=>{
      const valid=suspects.includes(p);
      if(!valid&&f.hide&&!f.outcome)return '';
      return `<button data-act="inspect" data-val="${p.id}" class="file-card ${f.outcome&&p.id===a.id?'solved':''}" aria-pressed="${p.id===f.focus}" ${!valid||f.outcome?'disabled':''}>
      <span class="file-bio">${c.face(p)}<b>${p.ovr}<small>${p.pos}</small></b></span>
      <strong>${c.esc(p.name)}</strong><span>${c.esc(p.team)}</span><small>${year(p)}</small></button>`;
    }).join('');
    const reveal=`<div class="file-reveal">${c.face(a)}<strong>${c.esc(a.name)}</strong>
      <p>${c.esc(a.team)} · ${year(a)}</p><p>${a.pos} &nbsp; / &nbsp; ${a.ovr} OVR</p>
      <b>${f.outcome} · +${f.gain} pts</b></div>
      ${c.btn(s.stage===2?'See results':'Next file','next','','primary')}`;
    const tools=`<p class="file-lead">${c.esc(lead)}</p>
      <div class="file-top"><b>Unlock a clue</b><strong>${s.credits} credits left</strong></div><div class="file-tools">${hints}</div>
      <p class="file-info">Credits last all three files. Each clue costs 40 points if solved.</p>
      ${feedback?`<div class="file-history"><div class="file-row"><b>Your picks</b><span>Team</span><span>Pos</span><span>Year</span><span>OVR</span></div>${feedback}</div>
      <p class="file-info">↑ Higher or later &nbsp; ↓ Lower or earlier &nbsp; = Match</p>`:''}
      <div class="file-submit">${focus?c.btn('Pick '+focus.name,'guess','','primary'):'<b>Select a card to make a guess</b>'}</div>`;
    return `<div class="files">
      <aside class="panel file-side"><div class="file-top"><span class="eyebrow">File 0${s.stage+1} / 03</span><b>${s.score} pts</b></div>
      <h2>${f.outcome?'Case report':'Who is the player?'}</h2>
      <p class="file-info">${s.wins} solved · Target ${c.difficulty===2?3:2} · ${s.max-f.guesses.length} guesses left</p>
      ${f.outcome?reveal:tools}</aside>
      <section class="panel file-board"><div class="file-top"><h2>${f.outcome?'Shortlist':suspects.length+' remaining'}</h2>
      ${!f.outcome?c.btn(f.hide?'Show all':'Hide ruled out','filter','','ghost'):''}</div>
      <div class="file-deck">${cards}</div></section></div>`;
  }
  function after(c,root){
    const side=root.querySelector('.file-side');
    if(matchMedia('(max-width: 760px)').matches&&(c.state.file.focus||c.state.file.outcome||side.getBoundingClientRect().bottom<60)){
      const target=c.state.file.focus?side.querySelector('.file-submit'):side;
      target.scrollIntoView({block:'nearest'});
    }
  }
  window.Arcade.register('scout',{start,render,act,after,help:c=>[
    'Solve '+(c.difficulty===2?'all three files':'at least two of three files')+'. Each card shows a player, team, position, peak rating and season from this archive.',
    'Use the opening clue and select a card. Confirm your pick to spend a guess. Arrows point toward the target year and rating. An equal sign means a match.',
    'Ruled-out cards dim automatically. You can buy clues from a shared credit budget or save your credits for harder files.',
    'A first-try solve is worth '+(500+100*c.difficulty)+' points. Each miss costs 90 points, each bought clue costs 40. Save 35 bonus points per unused credit.'
  ]});
})();
