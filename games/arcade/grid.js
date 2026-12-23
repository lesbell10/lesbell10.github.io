'use strict';
(() => {
  const cache = new WeakMap();
  const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const roles = {
    FIFA: [['Defenders','LB CB RB'],['Midfielders','DM CM AM'],['Attackers','LW RW FW ST']],
    NBA: [['Guards','PG SG'],['Forwards','SF PF'],['Centers','C']],
    NHL: [['Forwards','LW C RW'],['Defense','D'],['Goalies','G']]
  };
  const labels = {
    FIFA: {GK:'Goalkeepers',LB:'Left backs',CB:'Centre backs',RB:'Right backs',DM:'Holding mids',CM:'Central mids',AM:'Attacking mids',LW:'Left wings',RW:'Right wings',ST:'Strikers'},
    NBA: {PG:'Point guards',SG:'Shooting guards',SF:'Small forwards',PF:'Power forwards',C:'Centers'},
    NHL: {LW:'Left wings',C:'Centres',RW:'Right wings',D:'Defense',G:'Goalies'}
  };
  const plus = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h14M10 3v14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>';
  const lens = '<svg viewBox="0 0 20 20" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2"><circle cx="8.5" cy="8.5" r="5.7"/><path d="m13 13 4.5 4.5"/></g></svg>';
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8]];

  // One person can have several legitimate cards for the same team.
  function index(c) {
    if (cache.has(c.players)) return cache.get(c.players);
    const people = new Map(), rosters = new Map();
    for (const card of c.players) {
      const {id,team} = card;
      if (!people.has(id)) people.set(id, {best:card, teams:new Set(), terms:new Set()});
      const p = people.get(id);
      if (card.ovr > p.best.ovr) p.best = card;
      p.terms.add(normalize(card.name));
      p.teams.add(team);
      if (!rosters.has(team)) rosters.set(team, []);
      rosters.get(team).push(card);
    }
    const names = new Map();
    for (const p of people.values()) {
      const term = normalize(p.best.name);
      names.set(term, (names.get(term) || 0) + 1);
    }
    const entries = [...people.values()].sort((a,b) => b.best.ovr-a.best.ovr || a.best.name.localeCompare(b.best.name));
    const out = {people,rosters,entries,names};
    cache.set(c.players, out);
    return out;
  }

  function fits(card, col) {
    return (!col.roles || col.roles.includes(card.pos)) &&
      (!col.era || col.era === card.era) &&
      (!col.min || card.ovr >= col.min);
  }
  function pool(roster, col) {
    const choices = new Map();
    for (const card of roster) {
      if (fits(card,col) && (!choices.has(card.id) || choices.get(card.id).ovr < card.ovr)) choices.set(card.id,card);
    }
    return choices;
  }
  function poolsFor(c, state) {
    const archive = index(c);
    return state.rows.flatMap(team => state.cols.map(col => pool(archive.rosters.get(team),col)));
  }

  // Augmenting paths find a completion even if a versatile player must be
  // reserved for a later square. Apply this to the draw AND every legal move.
  function solve(pools, picks) {
    const fixed = new Set(picks.filter(Boolean));
    const assigned = new Map();
    const result = picks.slice();
    function place(cell, seen) {
      for (const id of pools[cell].keys()) {
        if (seen.has(id) || fixed.has(id)) continue;
        seen.add(id);
        if (!assigned.has(id) || place(assigned.get(id),seen)) {
          assigned.set(id,cell);
          result[cell] = id;
          return true;
        }
      }
      return false;
    }
    const todo = picks.map((_,i)=>i).filter(i=>!picks[i]).sort((a,b)=>pools[a].size-pools[b].size);
    return todo.every(cell => place(cell,new Set())) ? result : null;
  }
  function plan(c) {
    const {rosters} = index(c);
    const groups = roles[c.sport].map(([title,ps])=>({title,roles:ps.split(' ')}));
    const exact = Object.entries(labels[c.sport]).map(([code,title])=>({title,roles:[code]}));
    const periods = [...new Set(c.players.map(p=>p.era).filter(Boolean))].map(era=>({title:era,era}));
    const ratings = [80,82,84,86,88,90].map(min=>({title:min+'+ OVR',min}));
    const boards = [];
    for (let k=0;k<10;k++) {
      const [a,b] = c.shuffle(periods);
      const pos = c.shuffle(exact);
      const min = c.pick(ratings.slice(c.difficulty, c.difficulty+3));
      if (c.difficulty===2 && a && b) {
        const dual = {...pos[0], era:a.era, title:pos[0].title+' · '+a.era};
        boards.push([dual,pos[1],k%2?b:min]);
      }
      if (c.difficulty && a) boards.push([pos[0],min,a]);
      if (c.difficulty===0 && a && k%2===0) boards.push([c.pick(groups),a,min]);
    }
    boards.push(groups, c.shuffle(exact).slice(0,3), periods.slice(0,3));
    const empty = Array(9).fill(null);
    for (const candidate of boards) {
      if (candidate.length!==3) continue;
      const cols = c.shuffle(candidate);
      const rows = c.shuffle([...rosters.keys()].filter(team=>cols.every(col=>
        pool(rosters.get(team), col).size >= (c.difficulty===0 && candidate!==groups ? 3 : 1))));
      for (let i=0;i<rows.length-2;i++) {
        const board = {rows:rows.slice(i,i+3),cols};
        if (solve(poolsFor(c,board),empty)) return board;
      }
    }
    throw new Error('Roster Grid requires three complete rosters.');
  }

  const canPick = (s,pools,id) => {
    const test = s.picks.slice();
    test[s.active] = id;
    return solve(pools,test);
  };
  function shortlist(c,s,pools) {
    if (s.review || s.picks[s.active]) return;
    const i=s.active, options=pools[i], people=index(c).entries;
    const available = id=>!s.picks.includes(id) && !s.wrong[i].includes(id);
    const right = c.shuffle([...options.keys()].filter(available)).filter(id=>canPick(s,pools,id));
    const tier = c.difficulty, count=[6,8,10][tier];
    const goal = right.slice(0,tier===0?2:1);
    const rivals = people.filter(p=>available(p.best.id)&&!options.has(p.best.id));
    const team = s.rows[Math.floor(i/3)], col = s.cols[i%3];
    const close = rivals.filter(p=>p.teams.has(team)||fits(p.best,col));
    const distract = [...new Set([...c.shuffle(close), ...c.shuffle(rivals)])].slice(0,count-goal.length);
    s.lists[i] = c.shuffle([...goal,...distract.map(p=>p.best.id)]);
    // The hint removes decoys while retaining a valid choice.
    if (s.hinted[i]) s.lists[i] = c.shuffle([...goal,...distract.slice(0,3-goal.length).map(p=>p.best.id)]);
  }
  function start(c) {
    const s = {...plan(c), active:0, picks:Array(9).fill(null), lists:[], wrong:Array.from({length:9},()=>[]),
      hinted:[], hints:[4,3,2][c.difficulty], lives:[6,4,3][c.difficulty], score:0, notice:'', reveal:false};
    shortlist(c,s,poolsFor(c,s));
    return s;
  }
  const tally = s=>s.picks.filter(Boolean).length;
  const rowAt = s=>s.rows[Math.floor(s.active/3)];
  const colAt = s=>s.cols[s.active%3];
  const valueOf = person => [100,90,80][Math.min(person.teams.size,3)-1];
  const cardLabel = p=>p.pos+' · '+p.era+' · '+p.ovr+' OVR';
  const lineCount = s=>lines.filter(line=>line.every(i=>s.picks[i])).length;
  const summary = s=>tally(s)+'/9 players · '+lineCount(s)+' complete lines · '+s.wrong.flat().length+' misses';
  function end(s,pools) {
    s.reveal = false;
    s.review = solve(pools,s.picks);
    s.notice = '';
    s.lists = [];
  }
  function act(c,action,id) {
    const s = c.state, pools=poolsFor(c,s);
    if (action==='cell') {
      const i=Number(id);
      if (!Number.isInteger(i)||i<0||i>=9) return;
      s.active=i; s.reveal=false; s.notice='';
      if (!s.lists[i]) shortlist(c,s,pools);
      return;
    }
    if (s.review) {
      if (action==='finish') c.finish(s.score,tally(s)===9,summary(s));
      return;
    }
    if (action==='reveal' || action==='cancel') {
      s.reveal=action==='reveal';
      return;
    }
    if (s.reveal) {
      if (action==='confirm') end(s,pools);
      return;
    }
    const i=s.active, choices=pools[i];
    if (s.picks[i]) return;
    if (action==='hint' && s.hints>0 && !s.hinted[i]) {
      // Keep the original shortlist, otherwise comparing both lists gives away the answer.
      s.hints--; s.hinted[i]=true;
      const ids=s.lists[i].filter(pid=>!s.wrong[i].includes(pid));
      const valid=ids.filter(pid=>choices.has(pid));
      s.lists[i]=c.shuffle([...valid,...c.shuffle(ids.filter(pid=>!choices.has(pid))).slice(0,3-valid.length)]);
      s.notice='The shortlist now has at most three names.';
      return;
    }
    const person=index(c).people.get(id);
    if (action!=='guess' || !person || s.picks.includes(id) || s.wrong[i].includes(id)) return;
    if (!choices.has(id)) {
      s.wrong[i].push(id);
      s.lives--;
      s.notice=person.best.name+(person.teams.has(rowAt(s))?' has no matching '+colAt(s).title+' card here.':' has no '+rowAt(s)+' card in this archive.');
      if (!s.lives) end(s,pools);
      return;
    }
    if (!canPick(s,pools,id)) {
      s.notice='Valid match, but you need this player for another square. No miss charged.';
      return;
    }
    const before=lineCount(s);
    s.picks[i]=id;
    const points=valueOf(person)+(lineCount(s)-before)*20;
    s.score+=points;
    if (tally(s)===9) return end(s,pools);
    s.notice='+'+points+' · '+person.best.name+' · '+cardLabel(choices.get(id));
    s.active=s.picks.findIndex((p,j)=>!p&&j>i);
    if (s.active<0) s.active=s.picks.indexOf(null);
    // Remove used players, even in previous shortlists. A newly occupied
    // square may have changed which remaining choices allow a solution.
    s.lists=[];
    shortlist(c,s,pools);
  }

  function playerButton(c,pid) {
    const s=c.state,{people,names}=index(c);
    const {best:p}=people.get(pid);
    const status = s.picks.includes(pid)?'Used':s.wrong[s.active].includes(pid)?'Miss':'';
    const extra = status || (names.get(normalize(p.name))>1 ? p.pos+' · '+p.team : '');
    return '<button type="button" class="grid-player" data-act="guess" data-val="'+c.esc(pid)+'"'+(status?' disabled':'')+'>'+
      c.face(p)+'<span>'+c.esc(p.name)+(extra?'<small>'+c.esc(extra)+'</small>':'')+'</span></button>';
  }
  function board(c,pools) {
    const s=c.state;
    const labels=s.cols.map(col=>'<div class="grid-col">'+c.esc(col.title)+'</div>').join('');
    let html='<div class="grid-matrix" role="group" aria-label="Roster puzzle"><div class="grid-count"><b>'+tally(s)+'</b> / 9</div>'+labels;
    for (let i=0;i<9;i++) {
      const row=s.rows[Math.floor(i/3)], col=s.cols[i%3], chosen=s.picks[i];
      const p=pools[i].get(chosen || s.review?.[i]);
      if (i%3===0) html+='<div class="grid-team">'+c.esc(row)+'</div>';
      const cls = chosen?' grid-locked':p?' grid-example':'';
      html+='<button type="button" class="grid-square'+cls+'" data-act="cell" data-val="'+i+'" aria-pressed="'+(s.active===i)+'" aria-label="'+
        c.esc(row+' / '+col.title+' / '+(p?(chosen?'Your pick, ':'Solution, ')+p.name:'Choose a player'))+'">';
      if (p) {
        html+=c.face(p)+'<span class="grid-caption">'+c.esc(p.name)+'</span><small>'+(chosen?'✓':'?')+'</small>';
      } else html+=plus;
      html+='</button>';
    }
    return html+'</div>';
  }
  function details(c,pools) {
    const s=c.state, i=s.active, card=pools[i].get(s.picks[i]||s.review?.[i]);
    if (s.reveal) return '<div class="grid-proof"><h3>End this puzzle?</h3><p>Keep the points you earned. The remaining squares will show one possible solution.</p>'+
      c.btn('Reveal answers','confirm','','primary')+c.btn('Keep playing','cancel','','ghost')+'</div>';
    const title='<div class="grid-target"><div class="eyebrow">'+c.esc(colAt(s).title)+'</div><h3>'+c.esc(rowAt(s))+'</h3></div>';
    if (card) {
      const person=index(c).people.get(card.id);
      const remaining=s.picks.indexOf(null);
      const explain=s.picks[i]?'+'+valueOf(person)+' pts · '+person.teams.size+' archive team'+(person.teams.size===1?'':'s'):'Example answer';
      return (s.review?'<div class="grid-review"><h3>'+(tally(s)===9?'Perfect board':s.lives?'Answers revealed':'Out of misses')+'</h3><p>'+summary(s)+'</p></div>':'')+
        title+'<div class="grid-proof">'+c.face(card)+'<h3>'+c.esc(card.name)+'</h3><p>'+c.esc(cardLabel(card))+'</p><b>'+explain+'</b></div>'+
        (s.review?'<p>Tap any square to inspect its card.</p>'+c.btn('See results','finish','','primary'):c.btn('Next empty square','cell',String(remaining),'primary'));
    }
    const hint='<button type="button" data-act="hint" class="grid-hint"'+(s.hinted[i]||!s.hints?' disabled':'')+'>'+
      (s.hinted[i]?'Hint used':'Hint · '+s.hints)+'</button>';
    return '<div class="grid-tools">'+title+hint+'</div>'+
      '<label class="grid-search">'+lens+'<input type="search" aria-label="Search the player archive" placeholder="Search all '+index(c).people.size.toLocaleString('en-US')+' players" autocomplete="off" spellcheck="false"></label>'+
      '<div class="grid-source">Shortlist</div><div class="grid-options">'+s.lists[i].map(pid=>playerButton(c,pid)).join('')+'</div>'+
      '<p class="grid-feedback" role="status">'+c.esc(s.notice || 'Pick a player who fits both clues. Each player can only be used once.')+'</p>';
  }
  function render(c) {
    const s=c.state, pools=poolsFor(c,s);
    return '<div class="grid-game"><section class="panel grid-board"><div class="grid-stats">'+
      '<span><b>'+s.score+'</b> pts</span><span><b>'+lineCount(s)+'/6</b> lines</span><span><b>'+s.lives+'</b> '+(s.lives===1?'miss':'misses')+' left</span></div>'+
      board(c,pools)+'<div class="grid-foot"><span>80–100 pts per pick · +20 per line</span>'+
      (s.review?'<b>✓ Your pick · ? Example</b>':'<button type="button" data-act="reveal">Show solution</button>')+'</div></section>'+
      '<section class="panel grid-side" aria-label="Selected square">'+details(c,pools)+'</section></div>';
  }
  function after(c,root) {
    const input=root.querySelector('.grid-search input');
    if (!input) return;
    const box=root.querySelector('.grid-options'), title=root.querySelector('.grid-source');
    const {entries}=index(c);
    input.addEventListener('input',()=>{
      const q=normalize(input.value);
      let ids=c.state.lists[c.state.active];
      if (q) {
        const hits=entries.filter(p=>[...p.terms].some(name=>name.includes(q)));
        hits.sort((a,b)=>Number(b.terms.has(q))-Number(a.terms.has(q)));
        ids=hits.slice(0,24).map(p=>p.best.id);
        title.textContent=hits.length>24?'Top 24 of '+hits.length+' matches':hits.length+' match'+(hits.length===1?'':'es');
      } else title.textContent='Shortlist';
      box.innerHTML=ids.map(id=>playerButton(c,id)).join('') || '<p>No matches. Try a shorter name.</p>';
      box.scrollTop=0;
    });
    input.addEventListener('keydown',e=>{
      if (e.key==='ArrowDown' || e.key==='Enter') {
        e.preventDefault(); box.querySelector('button:enabled')?.focus();
      }
    });
    box.addEventListener('keydown',e=>{
      const step={ArrowDown:2,ArrowUp:-2,ArrowRight:1,ArrowLeft:-1}[e.key];
      if (!step) return;
      const buttons=[...box.querySelectorAll('button:enabled')], i=buttons.indexOf(e.target);
      if (i<0) return;
      e.preventDefault();
      if (i+step<0) input.focus();
      else buttons[i+step]?.focus();
    });
  }
  function help(c) {
    return [
      'Fill all nine squares with distinct '+c.sport+' players. One archive card must satisfy both the team and the column, including any era or rating.',
      'Pick from the shortlist or search by name. A hint narrows the shortlist to three. A wrong pick costs one miss. A pick that would block the puzzle is returned for free.',
      'A player with one team in this archive earns 100 points, two teams earn 90, and three or more earn 80. Each completed row or column adds 20.',
      'Select a filled square to inspect its card. Show solution ends the puzzle and reveals one valid way to complete your board.'
    ];
  }
  window.Arcade.register('grid',{start,render,act,after,help});
})();
