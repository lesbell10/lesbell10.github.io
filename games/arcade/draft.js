'use strict';
(() => {
  const games = {
    FIFA: {
      opponent:[2,3,4],
      spots: [[50,89.5],[14,67.5],[38,70],[62,70],[86,67.5],[36,51],[64,51],[18,27.5],[50,32],[82,27.5],[50,12]],
      calls: ['Counterattack','High press','Low block'],
      zones: [['ST','RW','LW'],['AM','CM','DM'],['LB','RB','CB','GK']],
      periods: ['Opening third','Middle third','Final third','Extra time']
    },
    NHL: {
      opponent:[0,1,2],
      spots: [[20,31],[50,20],[80,31],[28,58],[72,58],[50,82]],
      calls: ['Rush','Forecheck','Trap'],
      zones: [['LW','RW'],['C','D'],['D','G']],
      periods: ['1st period','2nd period','3rd period','Overtime']
    },
    NBA: {
      opponent:[-1,0,0],
      spots: [[50,80],[19,60],[81,60],[26,25],[57,30]],
      calls: ['Fast break','Full court press','Zone defense'],
      zones: [['SG','SF'],['PG','PF'],['PF','C']],
      periods: ['1st quarter','2nd quarter','3rd quarter','4th quarter','Overtime']
    }
  };
  const badges = ['Quarterfinal','Semifinal','Final'];
  const prices = [6,9,12,15];
  const average = values => values.reduce((a,b)=>a+b,0) / values.length;
  const signed = n => (n>0?'+':'')+n;
  const picked = s => s.roster.filter(Boolean);
  const left = s => s.cap - picked(s).reduce((sum,p)=>sum+p.price,0);
  const available = s => left(s) + (s.roster[s.active]?.price || 0) -
    6*s.roster.filter((p,i)=>!p && i!==s.active).length;
  const format = (n,sport) => sport==='NBA' ? '$'+n+'M' : n+' cr';
  const distinct = arr => [...new Set(arr)];
  const cost = (c,n) => format(n,c.sport);
  const eligible = (sport,slot,pos) => {
    if (sport==='NHL' && ['LW','RW'].includes(slot)) return ['LW','RW','C'].includes(pos);
    if (sport==='FIFA' && pos==='FW') return ['ST','LW','RW','AM'].includes(slot);
    return slot===pos;
  };

  // Build two independent markets per slot. Each identity can only be offered once.
  function market(c) {
    const used=new Set(), deck=c.slots.map(()=>[]);
    const pools=c.slots.map(slot=>{
      const people=new Map();
      for (const p of c.shuffle(c.players)) {
        if(!eligible(c.sport,slot,p.pos)||!p.ovr)continue;
        if(!people.has(p.id)||people.get(p.id).ovr<p.ovr)people.set(p.id,p);
      }
      return [...people.values()].sort((a,b)=>b.ovr-a.ovr);
    });
    const order=c.slots.map((_,i)=>i).sort((a,b)=>pools[a].length-pools[b].length);
    // Guarantee a centre first. Higher-rated centres move to the middle at lineup lock.
    if(c.sport==='NHL')order.unshift(...order.splice(order.indexOf(1),1));
    for(let batch=0;batch<2;batch++) {
      const group=deck.map(()=>[]);
      for(let turn=0;turn<4;turn++) {
        for (const i of order) {
          const options=pools[i].filter(p=>!used.has(p.id));
          if(!options.length)continue;
          const span=Math.min(options.length, c.sport==='FIFA'?25:35);
          const index=Math.min(span-1,Math.floor((turn+c.rng())*span/4));
          const p=options[index];
          group[i].push(p);
          used.add(p.id);
        }
      }
      group.forEach((list,i)=>{
        if(list.length===0)return;
        list.sort((a,b)=>a.ovr-b.ovr);
        deck[i].push(list.map((p,n)=>({...p,price:prices[n]})));
      });
    }
    return deck;
  }

  function start(c) {
    const deck=market(c);
    // Larger teams have more routes to chemistry bonuses. Scale rivals by sport.
    const benchmark=average(deck.map(cards=>average(cards[0].map(p=>p.ovr))));
    const strength=Math.round(benchmark)+games[c.sport].opponent[c.difficulty];
    const draws=c.shuffle(c.teams);
    return {
      deck, roster:c.slots.map(()=>null), active:0, cap:Math.ceil(c.slots.length*[12,10.5,9][c.difficulty]),
      scouts:[4,3,2][c.difficulty], boosts:[4,3,2][c.difficulty], boost:false,
      rivals:badges.map((_,i)=>({name:draws[i],level:strength+i})),
      step:'market', stage:0, results:[], points:0
    };
  }
  function links(players) {
    const clubs=players.length-distinct(players.map(p=>p.team)).length;
    const era=Math.max(0,...players.map(p=>players.filter(q=>p.era===q.era).length));
    return Math.min(4,clubs+Math.floor(era/3));
  }
  function lock(c,s) {
    if(c.sport==='NHL'){
      const forwards=s.roster.slice(0,3);
      const best=forwards.reduce((j,p,i)=>p.pos==='C'&&p.ovr>forwards[j].ovr?i:j,1);
      [s.roster[best],s.roster[1]]=[s.roster[1],s.roster[best]];
    }
    s.deck=[];
    s.active=-1;
    nextGame(c,s);
  }
  function nextGame(c,s) {
    s.step='play';
    s.score=[0,0];
    s.log=[];
    s.last=-1;
    nextMove(c,s);
  }
  function nextMove(c,s) {
    s.incoming=Math.floor(c.rng()*3);
    s.pressure=[-1,0,1,2][Math.floor(c.rng()*4)];
    s.boost=false;
  }
  // A call beats the next call in the cycle. The unit involved contributes a third of its rating.
  function forecast(c,s,i) {
    const game=games[c.sport];
    const unit=s.roster.filter((p,n)=>game.zones[i].includes(c.slots[n]));
    const power=Math.round((2*average(s.roster.map(p=>p.ovr))+average(unit.map(p=>p.ovr)))/3);
    const edge=[0,3,-3][(s.incoming-i+3)%3];
    const fatigue=s.last===i?4:0;
    const strength=power+edge+links(s.roster)-fatigue+(s.boost?5:0);
    return {strength,edge,fatigue};
  }
  function play(c,s,i) {
    const {calls,periods}=games[c.sport];
    const us=forecast(c,s,i).strength;
    const them=s.rivals[s.stage].level+s.pressure;
    const effort=us-them;
    const roll=Math.floor(c.rng()*9)-4;
    const margin=effort+roll;
    const overtime=s.log.length>=periods.length-1;
    const winner=margin===0 ? (effort===0?c.rng()>=0.5:effort>0) : margin>0;
    const points=Math.abs(margin);
    // Small margins can produce scoreless periods. Overtime is always decisive.
    let a=0,b=0;
    if(c.sport==='NBA') {
      const base=(overtime?7:24)+Math.floor(c.rng()*6);
      const diff=Math.min(points,overtime?5:11)||(overtime?1:0);
      a=base+(winner?diff:0);
      b=base+(winner?0:diff);
    } else {
      const base=!overtime&&c.sport==='NHL'?Math.floor(c.rng()*3):0;
      const diff=overtime?1:points<2?0:points>6?2:1;
      a=base+(winner?diff:0);
      b=base+(winner?0:diff);
    }
    s.score[0]+=a;
    s.score[1]+=b;
    s.log.push({phase:periods[s.log.length],call:calls[i],vs:calls[s.incoming],roll,effort,a,b,boost:s.boost});
    if(s.boost)s.boosts--;
    s.last=i;
    s.boost=false;
    s.points+=a>b?80:a===b?35:10;
    if(s.log.length>=periods.length-1&&s.score[0]!==s.score[1]) {
      const won=s.score[0]>s.score[1];
      if(won)s.points+=200*(s.stage+1);
      s.results.push({score:[...s.score],won,ot:overtime});
      s.step='review';
    } else nextMove(c,s);
  }
  function act(c,action,value) {
    const s=c.state,n=Number(value);
    if(s.step==='market'){
      if(action==='slot'&&c.slots[n])s.active=n;
      if(action==='lock'&&s.roster.every(Boolean))return lock(c,s);
      if(s.active<0)return;
      if(action==='clear')s.roster[s.active]=null;
      if(action==='scout'&&s.scouts>0&&!s.roster[s.active]&&s.deck[s.active][1]?.length>=3){
        s.deck[s.active].shift();
        s.scouts--;
      }
      if(action==='sign') {
        const [slot,k]=String(value).split('-').map(Number);
        if(slot!==s.active)return;
        const p=s.deck[slot][0][k];
        if(!p||p.price>available(s))return;
        s.roster[slot]=p;
        s.active=s.roster.findIndex(x=>!x);
      }
    } else if(s.step==='play') {
      if(action==='boost'&&s.boosts>0)s.boost=!s.boost;
      if(action==='call'&&[0,1,2].includes(n))play(c,s,n);
    } else if(action==='advance'&&s.step==='review'){
      const won=s.results.at(-1).won;
      if(won&&s.stage<2){
        s.stage++;
        nextGame(c,s);
      } else {
        const champion=won&&s.stage===2;
        const score=s.points+links(s.roster)*50+left(s)*5+s.boosts*25;
      const summary=s.results.map((r,i)=>badges[i]+' '+r.score.join('–')+(r.ot?' OT':'')).join(' · ');
      c.finish(score,champion,summary+'. '+cost(c,left(s))+' saved, +'+links(s.roster)+' chemistry.');
      }
    }
  }

  function surface(sport) {
    const lines={
      FIFA:'<rect x="18" y="16" width="364" height="448"/><path d="M18 240H382M89 16V94H311V16M89 464V386H311V464M149 16V44H251V16M149 464V436H251V464M164 94Q200 126 236 94M164 386Q200 354 236 386"/><circle cx="200" cy="240" r="48"/><circle cx="200" cy="240" r="3"/>',
      NHL:'<rect x="11" y="10" width="378" height="460" rx="74"/><path stroke-width="5" stroke="#3686ee" d="M11 173H389M11 307H389"/><g stroke="#c51b44"><path d="M12 240H388M18 54H382M18 426H382M159 54A41 27 0 0 0 241 54M159 426A41 27 0 0 1 241 426"/>'+[91,309].map(x=>[107,373].map(y=>'<circle cx="'+x+'" cy="'+y+'" r="40"/><circle cx="'+x+'" cy="'+y+'" r="4"/>').join('')).join('')+'</g><circle cx="200" cy="240" r="50"/>',
      NBA:'<rect x="13" y="10" width="374" height="460"/><path d="M13 240H387M141 10V117H259V10M141 470V363H259V470M31 10V68C39 249 361 249 369 68V10M31 470V412C39 231 361 231 369 412V470M170 31H230M170 449H230"/><circle cx="200" cy="117" r="32"/><circle cx="200" cy="363" r="32"/><circle cx="200" cy="240" r="42"/><circle cx="200" cy="42" r="10"/><circle cx="200" cy="438" r="10"/>'
    };
    return '<svg class="draft-lines" viewBox="0 0 400 480" aria-hidden="true" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="2">'+lines[sport]+'</svg>';
  }
  const short=name=>name.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/i,'').split(' ').at(-1);
  function field(c,s) {
    const slots=c.slots.map((pos,i)=>{
      const [x,y]=games[c.sport].spots[i],p=s.roster[i];
      const label=pos+(p?' · '+p.name+' · '+p.ovr+' OVR · '+p.team:' · Empty');
      const player=p?c.face(p)+'<em>'+p.ovr+'</em><b>'+c.esc(short(p.name))+'</b>':'<i>+</i><b>'+pos+'</b>';
      const zones=games[c.sport].zones.map((unit,id)=>unit.includes(pos)?' draft-unit-'+id:'').join('');
      const tag=s.step==='market'?'button':'div';
      return '<'+tag+' class="draft-spot '+(s.active===i?'is-current ':'')+(p?'is-filled':'')+zones+'" style="left:'+x+'%;top:'+y+'%" '+(tag==='button'?'data-act="slot" data-val="'+i+'"':'')+' title="'+c.esc(label)+'" aria-label="'+c.esc(label)+'">'+player+'</'+tag+'>';
    }).join('');
    return '<div class="draft-field draft-'+c.sport+'">'+surface(c.sport)+slots+'</div>';
  }
  function metrics(c,s) {
    const people=picked(s);
    const values=s.step==='market'?
      [['Signed',people.length+' / '+c.slots.length],['Cap left',cost(c,left(s))],['Avg OVR',people.length?average(people.map(p=>p.ovr)).toFixed(1):'—'],['Chemistry','+'+links(people)]]:
      [['Avg OVR',average(people.map(p=>p.ovr)).toFixed(1)],['Chemistry','+'+links(people)],['Boosts',s.boosts],['Points',s.points]];
    return '<div class="draft-metrics">'+values.map(([a,b])=>'<div><small>'+a+'</small><strong>'+b+'</strong></div>').join('')+'</div>';
  }
  function offers(c,s) {
    const active=s.active;
    const selected=s.roster[active];
    const pick=active>=0?s.deck[active][0]:[];
    const ready=s.roster.every(Boolean);
    const scout=s.scouts>0&&!selected&&s.deck[active]?.[1]?.length>=3;
    const others=s.roster.filter((p,i)=>p&&i!==active);
    const reserve=s.roster.filter((p,i)=>!p&&i!==active).length*6;
    const cards=pick.map((p,i)=>{
      const on=p.id===selected?.id;
      const delta=links([...others,p])-links(others);
      const affordable=p.price<=available(s);
      return '<button data-act="sign" data-val="'+active+'-'+i+'" class="draft-offer '+(on?'is-signed':'')+'" '+(!affordable||on?'disabled':'')+'>'+
        c.face(p)+'<span class="draft-quality">'+p.ovr+'<small>'+p.pos+'</small></span>'+
        '<span class="draft-bio"><b>'+c.esc(p.name)+'</b><small>'+c.esc(p.team)+' · '+c.esc(p.era)+'</small></span>'+
        '<span class="draft-price">'+(on?'Signed':cost(c,p.price))+'<small>'+(!affordable?'Over cap':delta?'+'+delta+' chem':'')+'</small></span></button>';
    }).join('');
    const confirm=ready?c.btn('Lock lineup & start playoffs','lock','','primary'):'';
    if(active<0) {
      const first=s.rivals[0];
      const start={FIFA:'kickoff',NHL:'puck drop',NBA:'tipoff'}[c.sport];
      const rows=s.roster.map((p,i)=>'<button data-act="slot" data-val="'+i+'"><span>'+c.slots[i]+'</span><b>'+c.esc(p.name)+'</b><span>'+p.ovr+'</span></button>');
      return '<h2>Ready for '+start+'?</h2><p>Quarterfinal against <b>'+c.esc(first.name)+' · '+first.level+'</b>. Change any pick below or lock your lineup for all three rounds.</p>'+
        confirm+'<div class="draft-list">'+rows.join('')+'</div>';
    }
    const heading='<div class="draft-head"><h2>'+(selected?'Change':'Draft')+' your '+c.slots[active]+'</h2>'+
      (selected?c.btn('Release','clear','','ghost'):scout?c.btn('Redraw · '+s.scouts,'scout','','ghost'):'')+'</div>';
    const context='<p>Spend up to <b>'+cost(c,available(s))+'</b> here.'+(reserve?' '+cost(c,reserve)+' reserved for the other positions.':'')+'</p>';
    const body=heading+context+'<div class="draft-offers">'+cards+'</div>'+
      '<p class="draft-note">Tap a player to sign. Earn +1 for each extra player from the same team and +1 per trio in your most common era. Chemistry caps at +4.</p>';
    return body+confirm;
  }
  function coach(c,s) {
    const game=games[c.sport],r=s.rivals[s.stage],done=s.step==='review';
    const last=s.log.at(-1);
    const win=done&&s.results.at(-1).won;
    const head='<div class="draft-bracket">'+badges.map((b,i)=>'<span class="'+(i===s.stage?'is-current':'')+'">'+(i<s.stage?'✓ ':'')+b+'</span>').join('')+'</div>'+
      '<div class="draft-score"><b>Your squad</b><strong>'+s.score.join(' – ')+'</strong><b>'+c.esc(r.name)+'</b></div>';
    const recap=log=>'<div class="draft-recap"><span><b>'+log.phase+'</b> · '+log.call+(log.boost?' + boost':'')+' vs '+log.vs+'<small>Edge '+signed(log.effort)+' · Roll '+signed(log.roll)+'</small></span><strong>'+log.a+' – '+log.b+'</strong></div>';
    if(done)return head+'<h2>'+(win?(s.stage===2?'Champions!':'Through to the next round'):'Knocked out')+'</h2>'+s.log.map(recap).join('')+c.btn(win&&s.stage<2?'Play '+badges[s.stage+1].toLowerCase():'Final results','advance','','primary');
    const calls=game.calls.map((name,i)=>{
      const {strength,edge,fatigue}=forecast(c,s,i);
      return '<button class="draft-call" data-act="call" data-val="'+i+'"><span><b>'+name+'</b><small>'+game.zones[i].join(' / ')+' · Matchup '+signed(edge)+(fatigue?' · Fatigue −4':'')+'</small></span><strong>'+strength+'</strong></button>';
    }).join('');
    const boost=s.boosts?'<button class="btn ghost" data-act="boost" aria-pressed="'+s.boost+'">'+(s.boost?'Boost on · +5':'Use boost · +5')+'</button>':'';
    return head+'<div class="draft-head"><h2>'+game.periods[s.log.length]+'</h2>'+boost+'</div>'+
      '<p>Beat <b>'+game.calls[s.incoming]+' · '+(r.level+s.pressure)+'</b>. Choose a play. A roll from −4 to +4 decides close calls.</p>'+
      '<div class="draft-offers">'+calls+'</div>'+(last?recap(last):'<p class="draft-note">Repeated plays cost 4 strength. Boosts last one play and are shared across all three matches.</p>');
  }
  function render(c) {
    const s=c.state;
    return '<div class="draft-wrap">'+field(c,s)+'<section class="draft-room panel">'+metrics(c,s)+(s.step==='market'?offers(c,s):coach(c,s))+'</section></div>';
  }
  function help(c) {
    return [
      'Select a position, then sign one player. The market holds back '+cost(c,6)+' per empty slot, so you can always finish. Release a signing to redraw that slot once.',
      'Each extra player from a club adds 1 chemistry. Every three from your largest era add 1 more, up to 4 chemistry in total.'+(c.sport==='NHL'?' The highest-rated centre starts in the middle.':''),
      'Lock the lineup to play three knockout games. Choose a play each '+({FIFA:'third',NHL:'period',NBA:'quarter'})[c.sport]+'. The numbers include team and unit ratings, chemistry, matchup and a 4-point penalty for repeating your last play.',
      'The stronger play has the edge. A −4 to +4 roll adjusts each margin. Level games go to sudden death. Each boost adds 5 for one play. Save boosts for the later rounds.',
      'Earn 80 points for winning a play, 35 for drawing and 10 for losing. Round wins are worth 200, 400 and 600. Earn 50 per chemistry, 25 per unused boost and 5 per spare credit.'
    ];
  }
  window.Arcade.register('draft',{start,render,act,help});
})();
