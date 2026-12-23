// Possessions alternate. Each defense stops the attack in its own column
// and is vulnerable to the attack one column to its left (wrapping around).
(() => {
  'use strict';
  const book = {
    FIFA: {
      attack: ['Central overload', 'Wing cross', 'Through ball'],
      defense: ['Pack the box', 'Press wide', 'Drop deep'],
      jobs: [['AM', 'LW', 'ST'], ['CB', 'RB', 'GK']],
      attackPaths: ['M328 191 L432 190 Q524 149 561 192 L677 207','M323 140 L480 57 Q610 34 578 189 L677 205','M330 222 Q508 309 601 238 L677 176'],
      defensePaths: ['M148 139 L117 173 M149 245 L117 211 M260 132 L208 170','M152 69 L213 61 M149 321 L215 327 M263 265 L275 313','M148 139 L91 145 M149 245 L91 239 M152 69 L92 110 M149 321 L92 274'],
      // Left and right are relative to a team attacking toward the right.
      ours: [[58,192,'GK'],[230,60,'LB'],[207,142,'CB'],[207,240,'CB'],[230,322,'RB'],[323,140,'DM'],[330,222,'CM'],[480,57,'LW'],[432,190,'AM'],[478,323,'RW'],[560,192,'ST']],
      theirs: [[662,192,'GK'],[568,315,'LB'],[572,245,'CB'],[571,139,'CB'],[571,63,'RB'],[460,252,'DM'],[457,119,'CM'],[324,319,'LW'],[379,183,'AM'],[324,66,'RW'],[283,184,'ST']],
      turn: i => Math.round((i+1)*7.5) + "'",
      stop:'Stopped', base: .40, intensity: 'Press'
    },
    NHL: {
      attack: ['Slot one-timer', 'Point blast', 'Wraparound'],
      defense: ['Guard the slot', 'Block the point', 'Seal the posts'],
      jobs: [['C','D','RW'],['D','D','G']],
      attackPaths: ['M482 75 Q493 159 533 191 L620 202','M482 75 L354 104 L628 186','M479 309 Q689 320 669 221 Q655 211 612 214 L632 195'],
      defensePaths: ['M190 134 L161 180 M187 249 L161 206 M372 194 L242 194','M190 134 L322 112 M187 249 L321 275','M190 134 L108 155 M187 249 L106 222 M95 192 L96 227'],
      ours: [[482,75,'LW'],[533,191,'C'],[479,309,'RW'],[354,104,'D'],[351,271,'D'],[95,192,'G']],
      theirs: [[350,320,'LW'],[348,194,'C'],[349,59,'RW'],[530,250,'D'],[533,134,'D'],[625,192,'G']],
      turn: i => 'P' + (1+Math.floor(i/4)) + ' · ' + ['15:00','10:00','5:00','0:00'][i%4],
      stop:'Save', base:.43, intensity:'Double shift'
    },
    NBA: {
      attack: ['Pick and roll', 'Corner three', 'Post isolation'],
      defense: ['Trap the ball', 'Chase shooters', 'Protect the rim'],
      jobs: [['PG','SG','C'],['PG','SF','C']],
      attackPaths: ['M383 192 Q443 156 506 156 L586 181 L640 192','M383 192 L475 94 L621 49 Q555 124 640 192','M383 192 L500 297 L581 221 Q619 245 640 192'],
      defensePaths: ['M294 192 L330 163 M205 117 L300 146','M149 324 L120 350 M205 117 L177 76','M118 208 L92 170 M208 272 L135 241 M205 117 L141 154'],
      ours: [[383,192,'PG'],[621,49,'SG'],[500,297,'SF'],[475,94,'PF'],[581,221,'C']],
      theirs: [[426,192,'PG'],[571,60,'SG'],[515,267,'SF'],[512,112,'PF'],[602,176,'C']],
      turn: i => 'Q4 · ' + Math.floor((132-i*12)/60) + ':' + String((132-i*12)%60).padStart(2,'0'),
      stop:'Stop', base:.55, intensity:'Extra effort'
    }
  };
  const turns = 12;
  const clamp = (v,lo,hi) => Math.min(hi, Math.max(lo,v));
  const possession = s => s.first === (s.turn % 2 === 0) ? 0 : 1;
  const percentage = p => Math.round(100*p) + '%';
  const fit = (side,i,j) => side === 0 ? (j===i ? -1 : j===(i+1)%3 ? 1 : 0) : (i===j ? 1 : i===(j+1)%3 ? -1 : 0);
  const pointValue = (sport,route) => sport==='NBA' ? (route===1 ? 3 : 2) : 1;

  function chooseTeams(c) {
    const groups = new Map();
    for(const p of c.players) {
      if(!groups.has(p.team)) groups.set(p.team,[]);
      groups.get(p.team).push(p);
    }
    // Use the same historic roster for both phases; the same player can
    // contribute to attack and defense, but never competes against himself.
    function build(team, excluded = new Set()) {
      const roster = groups.get(team).filter(p=>!excluded.has(p.id)).sort((a,b)=>b.ovr-a.ovr);
      const assigned=new Map();
      const people = book[c.sport].jobs.map(roles=>{
        const used=new Set();
        return roles.map(role=>{
          const p=roster.find(x=>x.pos===role&&!used.has(x.id)&&(!assigned.has(x.id)||assigned.get(x.id)===role));
          if(p){used.add(p.id);assigned.set(p.id,role)}
          return p || null;
        });
      });
      const six=people.flat().filter(Boolean);
      const mean=six.reduce((total,p)=>total+p.ovr,0)/(six.length||1);
      return {team,people,mean,complete:six.length};
    }
    const candidates=[...groups.keys()].map(t=>build(t)).sort((a,b)=>b.complete-a.complete||b.mean-a.mean);
    const strongest=candidates.filter(t=>t.complete===candidates[0].complete);
    const user=c.pick((strongest.length>1?strongest:candidates).slice(0,14));
    const omit=new Set(user.people.flat().filter(Boolean).map(p=>p.id));
    const strength=user.mean+[-3,0,2][c.difficulty];
    const rivals=candidates.filter(t=>t.team!==user.team).map(t=>build(t.team,omit))
      .sort((a,b)=>b.complete-a.complete||Math.abs(a.mean-strength)-Math.abs(b.mean-strength));
    return [user,c.pick(rivals.slice(0,Math.min(5,rivals.length)))];
  }

  function prepare(c,s) {
    s.choice=-1;
    s.boost=false;
    s.scouted=false;
    const side=possession(s);
    const order=c.shuffle([0,1,2]);
    const last=s.previous[side];
    // The other coach learns. A repeated play invites a counter on the next turn.
    if(last!==null && c.rng()<[.35,.56,.78][c.difficulty]) {
      const counter=order.find(i=>fit(side,last,i)===-1);
      order.splice(order.indexOf(counter),1);
      order.unshift(counter);
    }
    const weights=[[69,23,8],[57,28,15],[47,33,20]][c.difficulty];
    s.reads=[0,1,2].map(i=>weights[order.indexOf(i)]);
    const roll=c.rng()*100;
    s.hidden=roll<s.reads[0]?0:roll<s.reads[0]+s.reads[1]?1:2;
  }

  function start(c) {
    const initial=c.sport==='NBA'?96:0;
    const s={teams:chooseTeams(c),score:[initial,initial],first:c.rng()<.5,turn:0,
      previous:[null,null],energy:4,scouts:[3,2,1][c.difficulty],log:[],done:false};
    prepare(c,s);
    return s;
  }

  function odds(c,i,j) {
    const s=c.state, side=possession(s), b=book[c.sport];
    const shooter=side===0?i:j;
    const base=b.base-(c.sport==='NBA'&&shooter===1 ? .165 : 0);
    const us=s.teams[0].people[side][i]?.ovr||s.teams[0].mean;
    const them=s.teams[1].people[1-side][j]?.ovr||s.teams[1].mean;
    const delta=clamp((us-them)*.005,-.065,.065);
    return clamp((side===0?base:1-base)+delta+fit(side,i,j)*.245+(s.boost ? .18 : 0)
      -(s.previous[side]===i ? .14 : 0)+[.035,0,-.04][c.difficulty],.05,.95);
  }
  function expected(c,i) {
    const s=c.state;
    return s.scouted?odds(c,i,s.hidden):s.reads.reduce((n,r,j)=>n+r/100*odds(c,i,j),0);
  }
  function summary(s) {
    const stops=s.log.filter(r=>r.side===1&&r.success).length;
    const reads=s.log.filter(r=>r.fit===1).length;
    const line=s.teams[0].team+' '+s.score[0]+' - '+s.score[1]+' '+s.teams[1].team;
    return {stops,reads,line};
  }
  function act(c,action,val) {
    const s=c.state;
    if(s.done) {
      if(action!=='tactics-finish')return;
      const {stops,reads,line}=summary(s);
      const win=s.winner===0;
      const score=s.log.filter(r=>r.success).length*90+reads*40+stops*15+30*s.scouts+(win?400:0);
      c.finish(score,win,line+(s.breaker?' · Tactical tiebreak':'')+' · '+reads+' good reads · '+stops+' stops');
      return;
    }
    if(action==='tactics-pick'&&['0','1','2'].includes(String(val)))s.choice=Number(val);
    if(action==='tactics-scout'&&s.scouts>0&&!s.scouted){s.scouted=true;s.scouts--}
    if(action==='tactics-boost'&&s.energy>=2)s.boost=!s.boost;
    if(action!=='tactics-run'||s.choice<0)return;
    const i=s.choice, j=s.hidden, side=possession(s);
    const p=odds(c,i,j);
    const success=c.rng()<p;
    c.tone?.(success?775:240);
    const points=success===(side===0)?pointValue(c.sport,side===0?i:j):0;
    s.score[side]+=points;
    s.log.push({side,success,points,fit:fit(side,i,j),i,j,boost:s.boost,p,
      repeated:s.previous[side]===i,score:s.score.join(' - ')});
    s.previous[side]=i;
    s.energy=s.boost?s.energy-2:Math.min(4,s.energy+1);
    s.turn++;
    if(s.turn>=turns&&s.turn%2===0) {
      if(s.score[0]!==s.score[1]){
        s.done=true;
        s.winner=s.score[0]>s.score[1]?0:1;
        return;
      }
      if(s.turn===turns+6) {
        // After three tied extra pairs the stronger call sheet wins.
        s.breaker=s.log.reduce((sum,r)=>sum+r.fit,0)||s.log.reduce((sum,r)=>sum+r.p-.5,0)||1;
        s.winner=s.breaker>0?0:1;
        s.done=true;
        return;
      }
    }
    prepare(c,s);
  }

  function surface(sport) {
    const repeat=(a,b,shape)=>Array.from({length:a},(_,i)=>shape(i*b)).join('');
    const sides=part=>part+'<g transform="translate(720 0) scale(-1 1)">'+part+'</g>';
    if(sport==='FIFA')return '<rect x="0" y="0" width="720" height="384" fill="#086045"/>'+
      repeat(7,98,x=>'<rect x="'+(17+x)+'" width="49" height="384" fill="#91df8d" opacity=".08"/>')+
      '<g fill="none" stroke="#d5ffdb" stroke-opacity=".64" stroke-width="2"><rect x="33" y="18" width="654" height="348"/><path d="M360 18V366"/><circle cx="360" cy="192" r="53"/><circle cx="360" cy="192" r="3" fill="#fff"/>'+
      sides('<path d="M33 81H143V303H33 M33 142H74V242H33 M143 146Q193 192 143 238 M33 168H17V216H33 M33 32Q47 32 47 18 M33 352Q47 352 47 366"/><circle cx="108" cy="192" r="3" fill="#fff"/>')+'</g>';
    if(sport==='NHL')return '<rect x="5" y="7" width="710" height="370" rx="94" fill="#c9e7f8" stroke="#fff" stroke-width="5"/>'+
      '<path stroke="#c54c62" stroke-width="6" d="M360 8V377"/><path stroke="#fff" stroke-width="2" stroke-dasharray="6 7" d="M360 8V377"/><g stroke="#357ac0" fill="none" stroke-width="2"><circle cx="360" cy="192" r="55"/><circle cx="360" cy="192" r="6" fill="#357ac0"/></g>'+
      sides('<path d="M258 8V377" stroke="#347abb" stroke-width="7"/><g fill="none" stroke="#ca5664" stroke-width="2"><path d="M85 10V374"/><path d="M85 164Q154 192 85 220" fill="#7cbbe6"/><path d="M85 178H69V206H85" stroke-width="4"/><circle cx="161" cy="105" r="53"/><circle cx="161" cy="279" r="53"/><path d="M147 105H175M161 92V118M147 279H175M161 265V293"/><g fill="#ca5664"><circle cx="161" cy="105" r="5"/><circle cx="161" cy="279" r="5"/><circle cx="289" cy="105" r="5"/><circle cx="289" cy="279" r="5"/></g></g>');
    return '<rect width="720" height="384" fill="#a26b43"/>'+
      repeat(24,16,y=>'<path d="M0 '+y+'H720" stroke="#673526" stroke-width="1" opacity=".42"/><path stroke="#edb573" opacity=".25" stroke-width="14" stroke-dasharray="97 13 12 36" stroke-dashoffset="'+(y*1.9)+'" d="M0 '+(y+8)+'H720"/>')+
      '<g stroke="#fff4df" stroke-width="2.4" stroke-opacity=".84" fill="none"><rect x="24" y="16" width="672" height="352"/><path d="M360 16V368"/><circle cx="360" cy="192" r="43"/>'+
      sides('<path d="M24 136H162V248H24" fill="#133655" fill-opacity=".75"/><path d="M24 37H110C277 87 277 297 110 347H24"/><circle cx="162" cy="192" r="42"/><path d="M52 168V216M64 163Q123 192 64 221"/><circle cx="65" cy="192" r="9" stroke-width="4" stroke="#ff8463"/>')+'</g>';
  }
  function board(c,side,choice) {
    const b=book[c.sport], d=side===1, ice=c.sport==='NHL';
    const scheme=d?b.defensePaths:b.attackPaths;
    const focus=b.jobs[side][choice];
    const idx=d&&focus==='D'&&choice===1?4:b.ours.findIndex(p=>p[2]===focus);
    const tokens=(players,own)=>players.map(([x,y,role],index)=>{
      const active=own&&idx===index;
      const fill=own?'var(--accent)':'#ef516f';
      const tx=d?720-x:x;
      return `<g transform="translate(${tx} ${d?384-y:y})">
        ${active?'<circle class="tactics-beacon" r="26" stroke="'+(ice?'#163e6f':'#fff')+'" fill="none" stroke-width="3"/>':''}
        <circle cy="3" r="19" fill="#081426" opacity=".3"/>
        <circle r="18" fill="${fill}" stroke="#0a192f" stroke-width="3"/>
        <text y="6" fill="#071123" font-weight="900" text-anchor="middle" font-size="${role.length===1?19:16}">${role}</text>
      </g>`;
    }).join('');
    const path=choice<0?'':scheme[choice];
    const white=ice?'#122c53':'#fff';
    return `<svg class="tactics-field" viewBox="0 0 720 384" aria-label="${c.sport} tactical board. Your team is on the left${path?', showing '+(d?b.defense:b.attack)[choice]:''}" role="img">
      <defs>
        <marker id="tactics-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10L3 5Z" fill="${white}"/>
        </marker>
      </defs>
      ${surface(c.sport)}
      ${tokens(d?b.ours:b.theirs,false)}
      ${path?path.slice(1).split('M').map(p=>`<path d="M${p}" stroke="${ice?'#fff':'#071322'}" stroke-width="9" opacity=".47" fill="none"/><path d="M${p}" stroke="${white}" stroke-width="5" stroke-linecap="round" stroke-dasharray="10 10" fill="none" marker-end="url(#tactics-arrow)" class="tactics-route"/>`).join(''):''}
      ${tokens(d?b.theirs:b.ours,true)}
    </svg>`;
  }
  function time(c,i) {
    return i>=turns?'OT '+(1+Math.floor((i-turns)/2))+' · '+(i%2+1)+'/2':book[c.sport].turn(i);
  }
  function report(c,r,n) {
    const b=book[c.sport], labels=[b.attack,b.defense];
    const stat=r.points?c.sport==='NBA'?r.points+' PTS':'Goal':b.stop;
    const you=r.side===0?'You':'Rival';
    const name=c.state.teams[r.side].people[0][r.side?r.j:r.i]?.name;
    return `<div class="tactics-play" data-won="${r.success}">
      <div><b>${time(c,n)}</b><strong>${r.score}</strong></div>
      <div><b>${you} attacking · ${stat}${name?' · '+c.esc(name):''}</b>
      <small>${labels[r.side][r.i]} vs ${labels[1-r.side][r.j]} · ${['Countered','Even','Good read'][r.fit+1]} · ${percentage(r.p)} to ${r.side?'stop':'score'}${r.boost?' · Boost':''}${r.repeated?' · Repeat':''}</small></div>
    </div>`;
  }
  function toolbar(c) {
    const s=c.state;
    return `<div class="tactics-tools">
      <button data-act="tactics-boost" aria-pressed="${s.boost}" ${s.energy<2?'disabled':''}>
        <strong>${book[c.sport].intensity} ${s.boost?'ON':''}</strong>
        <small>${s.energy<2?'Need 2 energy':'+18% • 2 energy'}</small>
      </button>
      <button data-act="tactics-scout" ${s.scouted||!s.scouts?'disabled':''}>
        <strong>${s.scouted?'Revealed':'Scout play'} · ${s.scouts}</strong>
        <small>${s.scouted?'Call confirmed':s.scouts?'Reveal their call':'No reads left'}</small>
      </button>
    </div>`;
  }
  function render(c) {
    const s=c.state, b=book[c.sport], side=possession(s);
    const ourPlays=side===0?b.attack:b.defense;
    const rival=side===0?b.defense:b.attack;
    const chance=side===0?'score':'stop';
    const last=s.log.at(-1);
    const {reads,stops}=summary(s);
    const active=s.choice;
    const score=`<div class="tactics-score" role="status">
      <div><small>Your team</small><strong>${c.esc(s.teams[0].team)}</strong></div>
      <b>${s.score[0]}</b>
      <div><small>${s.done?'Final':s.turn>=turns?'Extra pair':'Play '+(s.turn+1)+' / '+turns}</small>
      <strong>${s.done?(s.winner?'Loss':'Win'):time(c,s.turn)}</strong></div>
      <b>${s.score[1]}</b>
      <div><small>Rival</small><strong>${c.esc(s.teams[1].team)}</strong></div>
    </div>`;
    const history=s.log.length>1?`<details class="tactics-feed"><summary>Earlier plays (${s.log.length-1})</summary>${s.log.slice(0,-1).map((r,n)=>report(c,r,n)).reverse().join('')}</details>`:'';
    if(s.done)return `<div class="tactics">${score}<div class="panel tactics-result">
      <p class="eyebrow">Full time · ${s.turn} plays</p>
      <h2>${s.winner?'Defeat':'Victory'}${s.breaker?' on the tactical tiebreak':''}</h2>
      <p>${reads} good reads · ${stops} stops · ${s.log.filter(r=>r.side===0&&r.success).length} scoring plays</p>
      ${s.breaker?'<p>Three extra pairs finished level. The team with the better net reads wins. Combined odds break a further tie.</p>':''}
      ${c.btn('Match results','tactics-finish','','primary')}
      </div>${report(c,last,s.turn-1)}${history}</div>`;
    const cards=ourPlays.map((title,i)=>{
      const p=s.teams[0].people[side][i], counters=rival.find((_,j)=>fit(side,i,j)===1);
      const repeated=s.previous[side]===i;
      return `<button class="tactics-move" data-act="tactics-pick" data-val="${i}" aria-pressed="${active===i}">
        ${p?c.face(p):'<span class="tactics-pos">'+b.jobs[side][i]+'</span>'}
        <span><b>${title}${c.sport==='NBA'&&!side?' · '+pointValue(c.sport,i)+' PT':''}</b>
        <small>${p?c.esc(p.name)+' · '+p.ovr+' OVR':b.jobs[side][i]}</small>
        <small>Beats ${counters.toLowerCase()}</small></span>
        <span><b>${percentage(expected(c,i))}</b><small>${repeated?'Repeat -14%':'to '+chance}</small></span>
      </button>`;
    }).join('');
    return `<div class="tactics">${score}
      <div class="tactics-layout">
        <div class="tactics-canvas">
          <div class="tactics-tag"><span>${side?'Defend':'Attack'} · ${s.teams[0].team===s.teams[1].team?'You':c.esc(s.teams[0].team)}</span>
          <span aria-label="${s.energy} energy of 4">Energy ${[0,1,2,3].map(n=>'<i class="'+(n<s.energy?'charged':'')+'"></i>').join('')}</span></div>
          ${board(c,side,active)}
          <div class="tactics-intel">
            <strong>Rival ${side?'attack':'defense'} · ${s.scouted?'confirmed':'forecast'}</strong>
            <div>${rival.map((call,i)=>{
              const percent=s.scouted?(s.hidden===i?100:0):s.reads[i];
              return `<div><span>${call}${side&&c.sport==='NBA'?' · '+pointValue(c.sport,i)+' PT':''}</span><strong>${percent}%</strong>
                <i style="--value:${percent}%"></i></div>`;
            }).join('')}</div>
          </div>
          ${last?report(c,last,s.turn-1):'<p class="tactics-note">Pick a play to preview its route. Read the opponent to improve your odds. Each team gets six attacks.</p>'}
        </div>
        <div class="tactics-calls">
          <div class="tactics-heading"><b>${side?'Call a defense':'Choose an attack'}</b><small>${reads} good reads</small></div>
          ${cards}
          ${toolbar(c)}
          <button class="btn primary tactics-run" data-act="tactics-run" ${active<0?'disabled':''}>${active<0?'Select a play':(side?'Defend':'Run play')+' · '+percentage(expected(c,active))+' to '+chance}</button>
          <small class="tactics-hint">Normal play restores 1 energy. Repeating a call costs 14%.</small>
        </div>
      </div>${history}</div>`;
  }
  function help(c) {
    const sport=c.sport;
    return [
      'Coach a lineup of past and present stars. The team on the left is yours. You alternate attacking and defending for 12 plays. '+(sport==='NBA'?'You start tied at 96 in the fourth. Corner threes earn 3 points and other buckets earn 2.':'A goal is worth one.'),
      'The forecast shows how likely each rival play is. Choose a counter, check your chance to score or stop, then commit. Good reads add 24.5 percentage points and bad ones cost the same. Ratings also affect the odds.',
      'A scout reveals their exact call for one play. Effort adds 18 percentage points and costs 2 energy. A normal play restores 1. Repeating the last attack or defense costs 14 points of probability.',
      'If tied, play up to three extra pairs. After that, good reads minus countered plays decide the match, then combined odds. Earn 90 per successful play, 40 per good read, 15 per stop, 30 per unused scout and 400 for winning.'
    ];
  }
  window.Arcade.register('tactics',{start,render,act,help});
})();
