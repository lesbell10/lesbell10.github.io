// Optional offline build: node build-data.cjs [path to games]. No build is needed to play.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(process.argv[2] || path.join(__dirname,'..'));
const periods = ['2005-2010','2010-2015','2015-2020','2020-2027'];
const clean = s => s.normalize('NFD').replace(/\p{M}/gu,'').replace(/ł/g,'l').replace(/Ł/g,'L').replace(/ø/g,'o').replace(/Ø/g,'O').replace(/Đ/g,'D').trim();
for (const sport of ['FIFA','NHL','NBA']) {
  const env = vm.createContext({});
  env.window=env;
  const run = script => vm.runInContext(script,env);
  const source = file => fs.readFileSync(path.join(root,sport,file+'.js'),'utf8');
  run(source('portraits/catalog'));
  const catalog=env.PortraitIndex;
  const rows = new Map();
  function add(id,name,team,pos,ovr,era,season) {
    if (!name||!pos||!Number.isInteger(ovr)||ovr<60||ovr>99||!periods.includes(era)) return;
    const key=[id,team,era].join('|');
    const old=rows.get(key);
    if (old && old.ovr>=ovr) return;
    const idx=catalog.rejected?.[id]?null:catalog.index[id];
    const pic=idx==null?'':Math.floor(idx/catalog.group)+'/'+(idx%catalog.group);
    rows.set(key,{id:String(id),name:clean(name),team:clean(team),pos,ovr,era,pic,season:parseInt(season,10)});
  }
  if (sport==='FIFA'){
    run(source('catalog'));run(source('rated-teams'));
    const teams = new Map(run('WORLD.groups').flatMap(g=>g.teams));
    const clubs='382 86 160 83 132 363 110 359 111 364 103 360 104 114 1068 367 112 124 437 131 1929 94 102 174 139 148 2250 176 167 243 361 362'.split(' ');
    for (const code of clubs){
      const [roster,archive]=env.RATED_TEAMS[code];
      for (const era of periods) for (const slot of archive[era]?.[1]||[]){
        if(!slot)continue;
        const [index,pos,ovr,season]=slot;
        const [id,name]=roster[index];
        add(id,name,teams.get(code),pos,ovr,era,season);
      }
    }
  } else if(sport==='NBA') {
    for(const file of ['rosters','ratings','positions','quiz','player-data'])run(source(file));
    for(const code of env.Quiz.teams)for(const era of periods){
      const team=code.toLowerCase().replace(/(^| )[a-z]/g,c=>c.toUpperCase()).replace(/^La /,'LA ');
      for (const p of env.Quiz.ranked(code,era)){
        add(p.id,env.basketProfile(p,code)?.name||p.fullName,team,p.pos,p.ovr,era,p.season);
      }
    }
  } else {
    for(const file of ['data','ratings','player-data'])run(source(file));
    const patches=JSON.parse(source('fixtures').match(/const roleUpdates=(\{.*\});/)[1]);
    const teams=run('teams');
    for(const [code,season,...units] of run('rosters')){
      const era=periods.find(p=>season>=parseInt(p)&&season<Number(p.slice(-4)));
      if(!era)continue;
      for(const [id,label,raw,nation,stat] of units.flat()){
        const ovr=env.NHL_TEAM_OVR[code]?.[season]?.[id];
        if(!ovr||stat==null)continue;
        const role=patches[code+season]?.[id]||raw;
        const player=env.iceProfile([id,label,role,nation,season,ovr],code);
        if(player)add(id,player.name,teams[code],({L:'LW',R:'RW'})[role]||role,ovr,era,season);
      }
    }
  }
  const data=Array.from(rows.values());
  const counts={};
  for(const p of data){
    counts[p.pos]=(counts[p.pos]||0)+1;
    if(!p.id||!p.team||!Number.isInteger(p.season)||!p.name)throw Error(JSON.stringify(p));
  }
  const teams=[...new Set(data.map(p=>p.team))];
  console.log(sport,data.length,'rows',new Set(data.map(p=>p.id)).size,'players',teams.length,'teams',data.filter(p=>p.pic).length,'portraits',counts,teams.slice(0,4));
  fs.writeFileSync(path.join(__dirname,sport.toLowerCase()+'-pool.js'),
    '// Local archive snapshot. Rebuild with build-data.cjs.\nwindow.ArcadePool = [\n'+
    data.map(p=>'  '+JSON.stringify([p.id,p.name,p.team,p.pos,p.ovr,p.era,p.pic,p.season])).join(',\n')+'\n];\n');
}
