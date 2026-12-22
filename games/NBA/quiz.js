'use strict';

const quizEras=['2005-2010','2010-2015','2015-2020','2020-2027','2026-27'];
function matchesEra(value,era){const y=parseInt(value,10);return era==='2020-2027'?y>=2020&&y<2027:eraOf(value)===era;}
function eraOf(value){
 const start=parseInt(value,10);if(start===2026)return '2026-27';
 return quizEras.find(range=>{const [lo,hi]=range.split('-').map(Number);return start>=lo&&start<hi})||'';
}
window.Quiz = (() => {
  const pool = window.NBA_POOL.filter(row=>{const year=Number(row.era.slice(0,4));return year>=2005&&year<=2026});
  const teams = [...new Set(pool.map(row => row.team))].sort();
  const eras = quizEras;
  const east = new Set([
    'ATLANTA HAWKS', 'BOSTON CELTICS', 'BROOKLYN NETS', 'CHARLOTTE HORNETS',
    'CHICAGO BULLS', 'CLEVELAND CAVALIERS', 'DETROIT PISTONS', 'INDIANA PACERS',
    'MIAMI HEAT', 'MILWAUKEE BUCKS', 'NEW YORK KNICKS', 'ORLANDO MAGIC',
    'PHILADELPHIA 76ERS', 'TORONTO RAPTORS', 'WASHINGTON WIZARDS'
  ]);
  const recent = [];

  function shuffle(items) {
    const list = [...items];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // The roster pool uses today's franchise labels, including for relocated teams.
  // New Orleans played in the East in 2002-03 and 2003-04, when Charlotte was idle.
  function conference(team, year) {
    if (team === 'CHARLOTTE HORNETS' && (year === 2002 || year === 2003)) return null;
    if (team === 'NEW ORLEANS PELICANS') {
      if (year < 2002) return null;
      return year < 2004 ? 'East' : 'West';
    }
    return east.has(team) ? 'East' : 'West';
  }

  const roles = ['PG','SG','SF','PF','C'];
  const lineups = new Map(), groups = new Map();
  // A starting slot requires at least a quarter of the player's estimated
  // minutes for this exact team and season, even for a listed primary role.
  const minPositionShare=25;
  function better(a,b) {
    if(!b || a.ovr!==b.ovr)return !b || a.ovr>b.ovr;
    if(a.primary!==b.primary)return a.primary>b.primary;
    if(a.share!==b.share)return a.share>b.share;
    return a.minutes>b.minutes;
  }
  // Use the same archive as the club browser. A player counts once across all
  // seasons and transfers, but each appearance retains its original NBA team.
  const nationPools=new Map();
  let alphabetical,featured;
  function indexNations(){
    if(alphabetical)return;
    const aliases={'Great Britain':['UK','United Kingdom'],'Czech Republic':['Czechia'],
      'DR Congo':['Democratic Republic of the Congo'],'United States':['USA','US']};
    for(const row of pool){
      const byNation=new Map();
      for(const p of row.positions.flat()){
        const name=basketProfile({...p,season:row.era},row.team)?.nation;
        if(!name)continue;
        if(!byNation.has(name))byNation.set(name,[]);
        byNation.get(name).push(p);
      }
      for(const [name,players] of byNation){
        const team='nation:'+name;
        if(!nationPools.has(team)){
          const label=name==='United States'?'USA':name;
          nationPools.set(team,{team,name,label,aliases:[name,...(aliases[name]||[])],
            ids:new Set(),periods:new Set(['all']),rows:[]});
        }
        const nation=nationPools.get(team);
        for(const player of players)nation.ids.add(player.id);
        for(const period of eras)if(matchesEra(row.era,period))nation.periods.add(period);
        nation.rows.push({team:row.team,era:row.era,positions:[players]});
      }
    }
    alphabetical=[...nationPools.values()].sort((a,b)=>a.label.localeCompare(b.label));
    featured=alphabetical.slice().sort((a,b)=>b.ids.size-a.ids.size).slice(0,5);
  }
  function nations(period,all=false){
    indexNations();
    return (all?alphabetical:featured).filter(n=>n.periods.has(period||'all'));
  }
  function collect(team, period) {
    const key=team+'|'+period;
    if(groups.has(key))return groups.get(key);
    const byPlayer=new Map();
    if(team.startsWith('nation:'))indexNations();
    const nation=nationPools.get(team);
    for(const row of nation?.rows||pool){
      if((!nation&&row.team!==team) || (period!=='all' && !matchesEra(row.era,period)))continue;
      const ratings=window.NBA_OVR[row.team]?.[row.era];
      const records=window.NBA_POSITION_EVIDENCE?.[row.team]?.[row.era];
      for(const p of row.positions.flat()){
        const proof=records?.[p.id];
        const [sourceId,sourceTeam,listed,...shares]=proof||[];
        const base={id:p.id,fullName:p.fullName,season:row.era,number:p.worn.split('/')[0],
          minutes:p.minutes,ovr:ratings?.[p.fullName]||0};
        if(nation)base.team=row.team;
        if(!byPlayer.has(p.id))byPlayer.set(p.id,{peak:null,choices:[]});
        const saved=byPlayer.get(p.id);
        const strongest=shares.indexOf(Math.max(...shares));
        const primary=shares[roles.indexOf(listed)]>=minPositionShare || !shares[strongest]
          ? listed : roles[strongest];
        if(!saved.peak || base.ovr>saved.peak.ovr || (base.ovr===saved.peak.ovr && base.minutes>saved.peak.minutes)){
          saved.peak={...base,pos:primary};
        }
        // A nation may have a documented player at a position without an OVR.
        if(!proof || (!nation&&!base.ovr))continue;
        roles.forEach((pos,i)=>{
          const share=shares[i];
          if(!(share>=minPositionShare && share<=100))return;
          const positionEvidence={sourceId,sourceTeam,team:row.team,season:row.era,listed,position:pos,percent:share};
          const candidate={...base,pos,positionEvidence,primary:Number(pos===listed),share};
          if(better(candidate,saved.choices[i]))saved.choices[i]=candidate;
        });
      }
    }
    groups.set(key,byPlayer);
    return byPlayer;
  }
  function ranked(team, period) {
    const era=period||'all';
    const starters=new Map(bestFive(team,era).map(p=>[p.id,p]));
    return Array.from(collect(team,era).values(),({peak})=>{
      const selected=starters.get(peak.id);
      return selected && selected.ovr===peak.ovr?{...selected}:{...peak};
    }).sort((a,b)=>b.ovr-a.ovr || b.minutes-a.minutes || a.fullName.localeCompare(b.fullName) || a.id-b.id);
  }
  function bestFive(team,period){
    const key=team+'|'+period;
    if(lineups.has(key))return lineups.get(key);
    // Descending masks add a player only once, using the strongest season
    // that actually qualifies for the requested role.
    const best=[{ovr:0,minutes:0,primary:0,share:0,five:[]}];
    const full=(1<<roles.length)-1;
    for(const {choices} of collect(team,period).values()){
      for(let mask=full-1;mask>=0;mask--){
        const current=best[mask];
        if(!current)continue;
        choices.forEach((p,i)=>{
          const next=mask|(1<<i);
          if(next===mask)return;
          const total={ovr:current.ovr+p.ovr,minutes:current.minutes+p.minutes,
            primary:current.primary+p.primary,share:current.share+p.share};
          if(!better(total,best[next]))return;
          total.five=current.five.slice();
          total.five[i]=p;
          best[next]=total;
        });
      }
    }
    let selected=best[full];
    if(!selected&&nationPools.has(team)){
      // Keep only occupied court positions. Prefer coverage, then the normal rating tiebreaks.
      const count=entry=>entry.five.filter(Boolean).length;
      selected=best.reduce((a,b)=>count(b)>count(a)||(count(b)===count(a)&&better(b,a))?b:a);
    }
    if(!selected)throw new RangeError('No verified rated five for '+key);
    const lineup=selected.five.filter(Boolean).map(({primary,share,...player})=>player);
    lineups.set(key,lineup);
    return lineup;
  }

  function preview(team, period) {
    const era = period || 'all';
    const players=bestFive(team,era);
    return {team,era,season:era==='all'?'BEST SINCE 2005':era,players,label:nationPools.get(team)?.label};
  }
  function draw(era = '', team = '') {
    const available = pool.filter(row =>
      (!era || era === 'all' || matchesEra(row.era,era)) &&
      (team ? row.team === team : !recent.includes(row.team))
    );
    if (!available.length) throw new RangeError('No roster matches these filters.');
    // The question can vary. Its five players always match the team and era shown.
    const row = available[Math.floor(Math.random() * available.length)];
    const round = preview(row.team, era || (team ? 'all' : eraOf(row.era)));
    const year = parseInt(row.era,10);
    const side = conference(row.team, year);
    const rivals = teams.filter(t => t !== row.team && conference(t, year) === side);
    const options = shuffle([row.team, ...shuffle(rivals).slice(0, 3)]);
    recent.unshift(row.team);
    if (recent.length > 4) recent.pop();
    return { ...round, options, correct:options.indexOf(row.team) };
  }

  return { draw, preview, ranked, teams, eras, nations };
})();

