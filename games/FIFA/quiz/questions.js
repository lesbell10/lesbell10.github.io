'use strict';
// The answer key is the site's historical XI archive, including its era labels and ratings.
(() => {
  const positions = {
    GK:'Goalkeeper', LB:'Left Back', CB:'Centre Back', RB:'Right Back',
    DM:'Defensive Midfielder', CM:'Central Midfielder', AM:'Attacking Midfielder',
    LW:'Left Winger', RW:'Right Winger', FW:'Forward', ST:'Striker'
  };
  const roleHints = {
    GK:'Look for the last line of defence, with a clear view of both posts.',
    LB:'Follow the left touchline back towards the defensive line.',
    RB:'Look for the defender who can overlap the winger on the right.',
    CB:'Think of the defender marking the striker in front of goal.',
    DM:'Look for the midfield screen just in front of the defenders.',
    CM:'Think of the middle of the pitch, between the two boxes.',
    AM:'Look for the playmaker in the space just behind the striker.',
    LW:'Find the wide attacking role on the left of the front line.',
    RW:'Look for the wide attacking role on the right of the front line.',
    FW:'This attacking role can cover more than one spot across the front line.',
    ST:'Think of a target for crosses, leading the line in the middle.'
  };
  const families = [['GK'], ['LB','CB','RB'], ['DM','CM','AM'], ['LW','RW','FW','ST']];
  const family = key => families.find(group => group.includes(key));
  const distinct = arr => [...new Set(arr)];
  const groupBy = (arr, key) => {
    const result = new Map();
    for (const item of arr) {
      const k = key(item);
      if (!result.has(k)) result.set(k, []);
      result.get(k).push(item);
    }
    return result;
  };

  // Some players have several spellings across the XI sheets. Use the shortest
  // archive name except where the familiar football name is clearer.
  const aliases = {
    5479:'Iker Casillas',        // Casillas
    1025:'Rui Costa',            // Manuel Cesar Rui Costa
    23461:'Walter Samuel',       // Walter Adrian Samuel
    135507:'Fernandinho',        // Fernando Luiz Rosa
    146562:'Santi Cazorla',      // Santiago Cazorla Gonzalez
    152729:'Gerard Pique',       // Gerard Pique Bernabeu
    168542:'David Silva',        // David Josue Jimenez Silva
    179813:'Edinson Cavani',     // Edison Cavani
    180403:'Willian',            // Willian Borges da Silva
    184432:'Cesar Azpilicueta',  // Cesar Azpilicueta Tanco
    188567:'P. E. Aubameyang',   // Pierre-Emerick Aubameyang
    189332:'Jordi Alba',         // Jordi Alba Ramos
    189511:'Sergio Busquets',    // Sergio Busquets Burgos
    190871:'Neymar Jr.',         // Neymar da Silva Santos Jr.
    191043:'Alex Sandro',        // Alex Sandro Lobo Silva
    192638:'Marcos Alonso',      // Marcos Alonso Mendoza
    193080:'David de Gea',       // David De Gea Quintana
    200145:'Casemiro',           // Carlos Henrique Venancio Casimiro
    200949:'Lucas Moura',        // Lucas
    201942:'Roberto Firmino',    // Roberto Firmino Barbosa de Oliveira
    202811:'Emiliano Martinez',  // Damian Emiliano Martinez Romero
    207865:'Marquinhos',         // Marcos Aoas Correa
    212831:'Alisson Becker',     // Alisson Ramses Becker
    232488:'Cristian Romero',    // Cristian Gabriel Romero
    232656:'Theo Hernandez',     // Theo Bernard Francois Hernandez
    239231:'Marc Cucurella',     // Cucurella
    259583:'Destiny Udogie'      // Iyenoma Destiny Udogie
  };
  const names = new Map();
  for (const [id,label] of window.ArcadePool) {
    if (!names.has(id) || label.length < names.get(id).length) names.set(id, aliases[id] || label);
  }
  const name = id => names.get(String(id)) || '';
  const rows = window.ArcadePool.map(([id,,team,pos,ovr,era,pic,year]) =>
    ({id,name:name(id),team,pos,ovr,era,pic,year,key:team+'|'+era}));
  const eras = distinct(rows.map(p => p.era)).sort();
  const clubs = distinct(rows.map(p => p.team));
  const byPlayer = groupBy(rows,p => p.id);
  const byLabel = groupBy(rows,p => p.name);
  const byLineup = groupBy(rows,p => p.key);
  // Keep projected cards out of clues. Check distractors against the *entire*
  // archive, so even an unpictured card cannot be a second correct answer.
  const pool = rows.filter(p => p.pic && p.year < 2026 && byLabel.get(p.name).every(s => s.id === p.id));
  const lineups = [...groupBy(pool,p => p.key)].map(([key,players]) => {
    const {team,era} = players[0];
    const all = byLineup.get(key);
    const solo = players.filter(p => all.filter(x => x.pos === p.pos).length === 1);
    const anchor = players.find(p => byPlayer.get(p.id).filter(q => q.team === team).length === 1);
    const peak = Math.max(...players.map(p => p.ovr));
    return {key,team,era,players,solo,anchor,peak,all};
  }).filter(x => x.players.length >= 5);
  const links = [];
  for (const versions of groupBy(pool,p => p.id).values()) {
    const clubs = [...groupBy(versions,p => p.team).values()];
    for (let i = 0; i < clubs.length; i++) for (let j = 0; j < i; j++) {
      const peak = Math.max(...versions.map(p => p.ovr));
      links.push({a:clubs[i], b:clubs[j], peak});
    }
  }
  const has = (player,team) => byPlayer.get(player.id).some(x => x.team === team);
  const inXI = (player,xi) => xi.all.some(x => x.id === player.id);
  const portrait = p => ({name:p.name, pic:p.pic});
  const crest = team => ({name:team,team});
  const context = p => p.team+' · '+p.era;
  const role = p => positions[p.pos].toLowerCase();
  const famous = new Set([
    '158023', // Lionel Messi
    '20801',  // Cristiano Ronaldo
    '190871', // Neymar Jr.
    '231747', // Kylian Mbappe
    '209331', // Mohamed Salah
    '192985', // Kevin De Bruyne
    '188545', // Robert Lewandowski
    '252371', // Jude Bellingham
    '177003', // Luka Modric
    '41236',  // Zlatan Ibrahimovic
    '54050',  // Wayne Rooney
    '1625',   // Thierry Henry
    '1179',   // Gianluigi Buffon
    '167495', // Manuel Neuer
    '155862', // Sergio Ramos
    '176580', // Luis Suarez
    '203376'  // Virgil van Dijk
  ]);

  function create(seed) {
    let state = Number(seed) >>> 0;
    function random() {
      let x = state = (state + 0x6D2B79F5) >>> 0;
      x = Math.imul(x ^ x >>> 15, x | 1);
      x ^= x + Math.imul(x ^ x >>> 7, x | 61);
      return ((x ^ x >>> 14) >>> 0) / 4294967296;
    }
    const pick = arr => arr[Math.floor(random() * arr.length)];
    const shuffle = list => {
      const a = list.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [a[i],a[j]] = [a[j],a[i]];
      }
      return a;
    };
    const preferred = (items,filter) => {
      const match = items.filter(filter);
      return match.length ? match : items;
    };
    const usedXI = new Set(), usedAnswers = new Set(), usedFaceXI = new Set(), usedLinks = new Set();
    const trioLeads = new Set();
    const dayClubs = new Set(), dayPlayers = new Set();
    let day, level;
    function ask(kind, title, context, visual, items, answer, other, hint, explain) {
      const options = shuffle([answer,...other]);
      if (options.length !== 4 || distinct(options).length !== 4) throw Error('Invalid '+kind+' choices');
      if (visual === 'duel') items = options.map(label => items.find(item => item.name === label));
      return {kind,title,context,visual,items,options,correct:options.indexOf(answer),hint,explain};
    }
    function used(p) {
      usedAnswers.add(p.id);
      dayPlayers.add(p.id);
      dayClubs.add(p.team);
    }
    const fresh = arr => preferred(arr, x => !dayClubs.has(x.team));
    function chooseXI(type) {
      const available = lineups.filter(x => !usedXI.has(x.key) &&
        (type !== 'missing' || x.solo.some(p => !usedAnswers.has(p.id))) &&
        (type !== 'era' || (x.anchor && eras.every(e => byLineup.has(x.team+'|'+e)))) &&
        (type !== 'ratings' || x.players.some(p => !usedAnswers.has(p.id) &&
          x.players.filter(t => t.ovr <= p.ovr - [4,2,1][level]).length >= 3)));
      const unused = preferred(available,x => x.players.every(p => !dayPlayers.has(p.id)));
      const choices = preferred(fresh(unused),x => x.peak >= [90,86,0][level]);
      const xi = pick(choices);
      usedXI.add(xi.key);
      dayClubs.add(xi.team);
      return xi;
    }
    // Prefer players from the same period. Later rounds put players from
    // the same position group or one of the two named clubs in the mix.
    function namesFor(p, options, priority) {
      const names = [];
      const rest = shuffle(options.filter(q => q.id !== p.id));
      const priorityPool = priority ? rest.filter(priority) : [];
      for (const q of [...priorityPool,...rest]) {
        if (!names.includes(q.name)) names.push(q.name);
        if (names.length === 3) return names;
      }
      return names;
    }
    function starCard(isFace) {
      const open = isFace && day === 0;
      const cards = fresh(pool.filter(p => !usedAnswers.has(p.id) && !dayPlayers.has(p.id) &&
        (!isFace || !usedFaceXI.has(p.key)) && (!open || famous.has(p.id))));
      const p = pick(preferred(cards, x => x.ovr >= [88,85,82][level] && x.ovr <= [99,94,88][level]));
      used(p);
      if (isFace) {
        usedFaceXI.add(p.key);
        const others = namesFor(p, pool.filter(q => q.era === p.era && q.ovr >= [85,82,78][level]),
          q => level === 0 ? q.ovr >= 89 : level === 1 ? family(p.pos).includes(q.pos) : q.pos === p.pos);
        return ask('Face match','Who is this player?',context(p),'face',[portrait(p)],p.name,others,
          'The name starts with '+p.name[0]+'. This '+role(p)+' is rated '+p.ovr+'.',
          p.name+' plays at '+role(p)+' in this '+p.team+' XI, rated '+p.ovr+' overall.');
      }
      const group = family(p.pos);
      const rest = shuffle(Object.keys(positions).filter(pos => pos !== p.pos));
      const nearby = rest.filter(pos => group.includes(pos));
      const alternatives = distinct([...nearby.slice(0,level+1),...rest]).slice(0,3).map(pos => positions[pos]);
      return ask('Position','Where does '+p.name+' play in this XI?',context(p),'face',[portrait(p)],
        positions[p.pos],alternatives,roleHints[p.pos],
        p.name+' is listed at '+positions[p.pos]+' ('+p.pos+'), rated '+p.ovr+' overall.');
    }
    function triple(isEra) {
      const x = chooseXI(isEra ? 'era' : 'trio');
      const deck = shuffle(x.players);
      if (!level) deck.sort((a,b) => b.ovr - a.ovr);
      // Start era puzzles with a player who appears in only one of this club's XIs.
      const lead = isEra ? x.anchor : deck.find(p => !trioLeads.has(p.name+'|'+p.era)) || deck[0];
      trioLeads.add(lead.name+'|'+lead.era);
      const trio = [lead,...deck.filter(p => p !== lead).slice(0,2)];
      const matches = slots => trio.every(p => slots.some(q => q.id === p.id));
      for (const p of trio) dayPlayers.add(p.id);
      const extra = deck.find(p => !trio.includes(p));
      if (isEra) {
        const period = eras.indexOf(x.era) < 2 ? 'before 2015' : 'in 2015 or later';
        return ask('Name the era','Which era pairs '+trio[0].name+' with these two?',x.team,'trio',trio.map(portrait),
          x.era,eras.filter(era => era !== x.era),'The era starts '+period+'. Look for '+extra.name+' too.',
          x.team+' groups all three in its '+x.era+' XI alongside '+extra.name+'.');
      }
      const others = shuffle(clubs.filter(team => team !== x.team && byLineup.has(team+'|'+x.era) &&
        !matches(byLineup.get(team+'|'+x.era))));
      if (level) {
        const overlap = team => trio.filter(p => has(p,team)).length;
        others.sort((a,b) => overlap(b)-overlap(a));
      }
      return ask('Club trio','Which club picked '+lead.name+' and these two teammates?',x.era,'trio',trio.map(portrait),x.team,
        others.slice(0,3),extra.name+' also made this XI at '+role(extra)+'.',
        'All three made the '+x.era+' XI for '+x.team+', rated '+trio[0].ovr+', '+trio[1].ovr+' and '+trio[2].ovr+'.');
    }
    function missing() {
      const x = chooseXI('missing');
      const p = pick(preferred(x.solo.filter(p => !usedAnswers.has(p.id)),p => p.ovr >= [87,84,0][level]));
      const options = pool.filter(q => q.pos === p.pos && !inXI(q,x));
      const others = namesFor(p,options,q => level === 2 ? q.team === p.team : q.era === p.era);
      used(p);
      return ask('Missing piece','Who fills the '+role(p)+' slot?',context(p),'kit',[{...crest(p.team),tag:p.pos}],
        p.name,others,'The missing card is rated '+p.ovr+'. The name starts with '+p.name[0]+'.',
        p.name+' fills the '+role(p)+' slot in the '+p.era+' XI for '+p.team+'.');
    }
    function odd() {
      const x = chooseXI('odd');
      const chosen = shuffle(x.players);
      if (!level) chosen.sort((a,b) => b.ovr - a.ovr);
      const three = chosen.slice(0,3);
      const outsiders = pool.filter(p => !inXI(p,x) && !usedAnswers.has(p.id) && !dayPlayers.has(p.id));
      const p = pick(preferred(outsiders, p => level === 2 ? p.team === x.team :
        p.era === x.era && p.ovr >= [88,84][level] && !has(p,x.team)));
      used(p);
      three.forEach(t => dayPlayers.add(t.id));
      return ask('Odd one out','Who did not make this archive XI?',context(x),'duel',
        [...three,p].map(portrait),p.name,three.map(t => t.name),
        three[0].name+' and '+three[1].name+' both made the XI.',
        p.name+' appears for '+p.team+' in '+p.era+'. Only the other three made this XI.');
    }
    function rating() {
      const x = chooseXI('ratings');
      const gap = [4,2,1][level];
      const deck = shuffle(x.players).sort((a,b) => b.ovr-a.ovr);
      const p = deck.find(t => !usedAnswers.has(t.id) && deck.filter(q => q.ovr <= t.ovr-gap).length >= 3);
      const lower = deck.filter(t => t.ovr <= p.ovr-gap).slice(0,3);
      used(p);
      lower.forEach(t => dayPlayers.add(t.id));
      return ask('Rating race','Who has the highest overall of these four?',context(p),'duel',
        [p,...lower].map(portrait),p.name,lower.map(q => q.name),
        lower[1].name+' is rated '+lower[1].ovr+' and '+lower[2].name+' is rated '+lower[2].ovr+'. The leader beats both.',
        p.name+' leads with '+p.ovr+' overall. The next highest rating is '+lower[0].ovr+'.');
    }
    function link() {
      const remaining = links.filter(pair => !usedAnswers.has(pair.a[0].id) &&
        !usedLinks.has(pair.a[0].team+'|'+pair.b[0].team));
      const unused = preferred(remaining,p => !dayClubs.has(p.a[0].team) && !dayClubs.has(p.b[0].team) &&
        !dayPlayers.has(p.a[0].id));
      const pair = pick(preferred(unused,p => p.peak >= [90,86,0][level]));
      usedLinks.add(pair.a[0].team+'|'+pair.b[0].team);
      const [a,b] = shuffle([pick(pair.a),pick(pair.b)]);
      const options = pool.filter(q => !(has(q,a.team) && has(q,b.team)));
      const priority = q => level === 0 ? q.ovr >= 88 :
        (q.team === a.team || q.team === b.team) && (level < 2 || family(a.pos).includes(q.pos));
      const others = namesFor(a,options,priority);
      used(a);
      dayClubs.add(b.team);
      return ask('Club link','Who links '+a.team+' and '+b.team+'?','Archive XIs · All eras','clubs',[crest(a.team),crest(b.team)],
        a.name,others,'Find the '+role(a)+' in the '+a.era+' XI for '+a.team+'.',
        a.name+' features for '+a.team+' ('+a.era+') and '+b.team+' ('+b.era+').');
    }
    const face = () => starCard(true), position = () => starCard(false);
    const trio = () => triple(false), era = () => triple(true);
    const rotations = [rating,missing,link,era,position,odd,trio];
    return Array.from({length:11}, (_,i) => {
      day = i;
      level = i < 3 ? 0 : i < 7 ? 1 : 2;
      dayClubs.clear();
      dayPlayers.clear();
      const round = i === 0 ? [face,trio,position,link,odd,missing,rating] :
        shuffle([face,...rotations.filter((_,j) => j !== (i-1)%rotations.length)]);
      return round.map(fn => fn());
    });
  }
  window.QuizQuestions = Object.freeze({create,name});
})();
