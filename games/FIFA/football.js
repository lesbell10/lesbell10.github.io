'use strict';

// Shared by the live game, season archive and offline sampler.
const Football = (() => {
  const clean = text => String(text || '').normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[ŁłØøĐđßÆæŒœıÞþ]/g, c => ({Ł:'L',ł:'l',Ø:'O',ø:'o',Đ:'D',đ:'d',ß:'ss',Æ:'AE',æ:'ae',Œ:'OE',œ:'oe',ı:'i',Þ:'Th',þ:'th'})[c])
    .replace(/\s+/g,' ').trim();
  const aliases = {Barcelona:'FC Barcelona', Internazionale:'Inter Milan', Napoli:'SSC Napoli',
    Benfica:'SL Benfica', Como:'Como 1909', 'Paris Saint Germain':'Paris Saint-Germain',
    'Bayern Munchen':'Bayern Munich','Sporting Lisbon':'Sporting CP', 'FC Internazionale Milano':'Inter Milan'};
  const teamName = text => Object.hasOwn(aliases,clean(text)) ? aliases[clean(text)] : clean(text);
  function directory(data) {
    const league = data?.sports?.[0]?.leagues?.[0];
    const ids = new Set(), names = new Set(), list = [];
    for (const {team} of league?.teams || []) {
      const id = String(team?.id), name = teamName(team?.displayName);
      if (!/^\d+$/.test(id) || team.isActive === false || team.isAllStar || !name ||
          /^(?:TBD|TBA|Winner |Loser |Group [A-Z] |To Be Determined|Playoff Winner)/i.test(name) ||
          ids.has(id) || names.has(name)) continue;
      const flag = team.logos?.[0]?.href?.match(/\/countries\/500\/([\w-]+)\.png/)?.[1];
      list.push(flag ? [id,name,flag] : [id,name]);
      ids.add(id); names.add(name);
    }
    return list;
  }
  function era(data, date) {
    const label = [data?.name,data?.displayName].find(s => /^\d{4}[-/]\d{2}/.test(s));
    if (label) return label.match(/^\d{4}[-/]\d{2,4}/)[0].replace(/[-/]/,'–');
    return String(date || data?.displayName || data?.year || '').match(/\b(?:19|20)\d{2}\b/)?.[0];
  }

  // Rows run from our goalkeeper to the other goal, always left to right.
  // The feed uses different names for the same space in different formations.
  const back={3:'CD-L CD CD-R',4:'LB CD-L CD-R RB',5:'LB CD-L CD CD-R RB'};
  const backSlots={3:'LCB CB RCB',4:'LB LCB RCB RB',5:'LB LCB CB RCB RB'};
  const four='LM CM-L CM-R RM', five='LM CM-L CM CM-R RM', pair='CF-L CF-R';
  const layouts={
    '4-2-3-1': [['LM RM','AM-L AM AM-R','F'], ['DM CM','LW AM RW','ST']],
    '4-2-1-3': [['CM-L CM-R','AM','LF F RF'], ['PIVOT CM','AM','LW ST RW']],
    '3-2-3-2': [['CM-L CM-R','LM AM RM',pair], ['PIVOT CM','LW AM RW','FW ST']],
    '4-3-3':   [['LM CM RM','LF F RF'], ['CM HOLD CM','LW ST RW']],
    '4-3-3 Flat': [['LM CM RM','LF F RF'], ['CM CM CM','LW ST RW']],
    '4-3-3 False 9': [['LM CM RM','LF F RF'], ['CM HOLD CM','LW FW RW']],
    '4-4-2':   [[four,pair], ['LW PIVOT CM RW','FW ST']],
    '4-2-4':   [['CM-L CM-R','LF CF-L CF-R RF'], ['PIVOT CM','LW ST ST RW']],
    '4-1-4-1': [['DM',four,'F'], ['DM','LW CM CM RW','ST']],
    '4-4-1-1': [[four,'RCF','F'], ['LW PIVOT CM RW','SS','ST']],
    '4-5-1':   [[five,'F'], ['LW CM HOLD CM RW','ST']],
    '4-1-3-2': [['SW','LM CM RM',pair], ['DM','CM CM CM','FW ST']],
    '4-3-1-2': [['LM CM RM','AM',pair], ['CM HOLD CM','AM','FW ST']],
    '4-1-2-1-2': [['DM','LM RM','AM',pair], ['DM','LCM RCM','AM','FW ST']],
    '4-3-2-1': [['LM CM RM','AM-L AM-R','F'], ['CM HOLD CM','LAM RAM','ST']],
    '4-2-2-2': [['CM-L CM-R','AM-L AM-R',pair], ['PIVOT CM','LAM RAM','FW ST']],
    '3-4-2-1': [[four,pair,'F'], ['LWB PIVOT CM RWB','LAM RAM','ST']],
    '3-4-3':   [[four,'CF-L F CF-R'], ['LWB PIVOT CM RWB','LW ST RW']],
    '3-4-1-2': [[four,'AM',pair], ['LWB PIVOT CM RWB','AM','FW ST']],
    '3-5-2':   [['LM CM-L AM CM-R RM',pair], ['LWB CM CENTRE CM RWB','FW ST']],
    '3-5-1-1': [['LM CM-L AM CM-R RM','RCF','F'], ['LWB CM CENTRE CM RWB','SS','ST']],
    '3-1-4-2': [['SW',four,pair], ['DM','LWB CM CM RWB','FW ST']],
    '3-2-4-1': [['CM-L CM-R','LM AM-L AM-R RM','F'], ['PIVOT CM','LW AM AM RW','ST']],
    '3-3-3-1': [['CM-L RCM CM-R','LM AM RM','F'], ['CM DM CM','LW AM RW','ST']],
    '5-3-2':   [['CM-L CM CM-R',pair], ['CM HOLD CM','FW ST']],
    '5-4-1':   [[four,'F'], ['LW PIVOT CM RW','ST']],
    '5-2-3':   [['CM-L CM-R','LF F RF'], ['PIVOT CM','LW ST RW']],
    '5-2-1-2': [['CM-L CM-R','AM',pair], ['PIVOT CM','AM','FW ST']],
    '5-3-1-1': [['CM-L CM CM-R','RCF','F'], ['CM HOLD CM','SS','ST']],
    '5-2-2-1': [['CM-L CM-R',pair,'F'], ['PIVOT CM','LAM RAM','ST']]
  };
  const splitRows=lines=>lines.map(line=>line.split(' '));
  const formations = Object.fromEntries(Object.entries(layouts).map(([shape,[feed,lines]])=>{
    const rows=splitRows(['GK',backSlots[shape[0]],...lines]);
    const codes=splitRows(['G',shape==='3-2-4-1'?'LB CD RB':back[shape[0]],...feed]).flat();
    const slots=rows.flat();
    if(slots.length!==11 || codes.length!==11 || new Set(codes).size!==11)throw Error('Bad formation '+shape);
    return [shape,{rows,codes,slots}];
  }));
  const roleDefaults={LCB:'CB',RCB:'CB',LWB:'LB',RWB:'RB',PIVOT:'DM',HOLD:'CM',CENTRE:'CM',LCM:'CM',RCM:'CM',LAM:'AM',RAM:'AM',SS:'FW'};
  const primary=slot=>roleDefaults[slot] || slot;
  const xs={1:[540],2:[372,708],3:[236,540,844],4:[170,417,663,910],5:[136,338,540,742,944]};
  const isMidfieldTrio=row=>row.length===3&&row[0]==='CM'&&row[2]==='CM';
  // One step from the centre of the 1045-unit pitch to either outside CM.
  const midfieldStep=232.43675;
  const midfieldX=[540-midfieldStep,540,540+midfieldStep];
  // The two attacking midfielders are halfway between a central pair and the wings.
  const isWideAMPair=(shape,row)=>shape==='4-2-2-2'&&row[0]==='LAM';
  const wideAMStep=540-(xs[2][0]+xs[4][0])/2;
  const wideAMX=[540-wideAMStep,540+wideAMStep];
  const ys={4:[1607,1235,881,524],5:[1607,1325,1054,782,511],6:[1623,1405,1186,966,746,526]};
  function place(shape,ordered,assigned) {
    const spec=formations[shape];
    if (!spec || ordered.length!==11 || ordered.some(p=>!p) || new Set(ordered.map(p=>p.id)).size!==11) return null;
    const rows=spec.rows;
    let index=0;
    return rows.flatMap((row,r)=>row.map((slot,i)=>{
      const k=index++, p=ordered[k];
      const role=assigned?.[k] || primary(slot);
      const outer=i===0 || i===row.length-1;
      const wing=(slot==='LW'||slot==='RW') && row.length===3;
      const front=r===rows.length-1;
      const diamond=shape==='4-1-2-1-2' && r===3;
      const positions=isWideAMPair(shape,row)?wideAMX:isMidfieldTrio(row)?midfieldX:xs[row.length];
      const x=wing||diamond ? (i===0?170:910) : positions[i];
      let y=ys[rows.length][r];
      if(wing && front)y+=shape==='4-3-3 False 9'?25:rows.length===4?134:82;
      else if(front && shape==='4-3-3 False 9')y+=110;
      else if(row.length>=4 && outer && rows.length<6)y-=35;
      else if(role==='DM' && row.length>1)y+=row.length>=3?48:23;
      else if(role==='AM' && row.length>=3 && row.some(s=>s==='CM'))y-=48;
      return [p.name,role,x,y,p.id,p.short];
    }));
  }
  // Use one pitch layout for saved XIs, live data and quiz rounds. A grouped
  // roster does not specify sides, so keep its original lines and broad labels.
  // Keep the position that was recorded, including the depth of each flank.
  function acceptsRole(shape,slot,role){
    if(!slot||!role)return false;
    if(shape.startsWith('5-')&&(slot==='LB'||slot==='RB'))return role===slot[0]+'WB';
    if((slot==='LW'||slot==='RW')&&['4-4-2','4-4-1-1','4-1-4-1','4-5-1','5-4-1'].includes(shape))return role===slot[0]+'M';
    const accepted={LCB:['CB'],RCB:['CB'],PIVOT:['DM','CM'],HOLD:['DM','CM'],CENTRE:['CM','DM','AM'],
      LCM:['CM'],RCM:['CM'],LAM:['AM','FW'],RAM:['AM','FW'],SS:['AM','FW'],FW:['FW','ST']};
    return accepted[slot]?.includes(role)??slot===role;
  }
  const displayRole=role=>({LWB:'LB',RWB:'RB',LM:'LW',RM:'RW',LCB:'CB',RCB:'CB'})[role]||role;

  // Swap only central defenders. In a back three, prefer taking a left-footer
  // from the right first so a second one can stay in the middle.
  function centreBackOrder(shape,isLeft){
    const slots=formations[shape].slots,order=slots.map((_,i)=>i);
    const left=slots.indexOf('LCB');
    if(left<0||isLeft(left))return order;
    for(const slot of ['RCB','CB']){
      const i=slots.indexOf(slot);
      if(i>=0&&isLeft(i)){
        [order[left],order[i]]=[i,left];
        break;
      }
    }
    return order;
  }
  function arrange(squad) {
    const shape=squad.formation, source=squad.players;
    if(!formations[shape] || squad.grouped || source.some(p=>p[1]==='DEF'))return squad;
    const order=centreBackOrder(shape,i=>{
      const p=source[i];
      return p?.[1]==='CB'&&globalThis.footballPreferredFoot?.(squad,p[4],p[0])==='left';
    });
    const ordered=order.map(i=>{
      const [name,role,,,id,short]=source[i];
      return {name,role,id:id??i,short};
    });
    if(shape==='4-2-3-1'){
      if(ordered[5].role==='CM' && ordered[6].role==='DM')
        [ordered[5],ordered[6]]=[ordered[6],ordered[5]];
    }
    const players=place(shape,ordered,ordered.map(p=>p.role));
    return players?{...squad,players}:squad;
  }
  function identity(person) {
    if (!person || !/^\d+$/.test(person.id)) return null;
    const name = clean(person.displayName || person.fullName || person.shortName);
    if (!name || /^(unknown|tbd|player \d+)$/i.test(name)) return null;
    const short = clean(person.shortName || person.lastName || name);
    return {id:String(person.id),name,short};
  }
  const details={
    G:'GK',GK:'GK',Goalkeeper:'GK',Goalie:'GK',
    'Left Back':'LB','Left-Back':'LB','Left Full Back':'LB','Left Wing Back':'LB',LWB:'LB',LB:'LB',
    'Right Back':'RB','Right-Back':'RB','Right Full Back':'RB','Right Wing Back':'RB',RWB:'RB',RB:'RB',
    'Centre Back':'CB','Centre-Back':'CB','Center Back':'CB','Central Defender':'CB',CB:'CB',CD:'CB',
    'CD-L':'LCB','CD-R':'RCB',LCB:'LCB',RCB:'RCB',
    'Defensive Midfielder':'DM','Defensive Midfield':'DM',DM:'DM',CDM:'DM',SW:'DM',
    'Central Midfielder':'CM','Central Midfield':'CM','Center Midfielder':'CM',CM:'CM','CM-L':'CM','CM-R':'CM',
    'Attacking Midfielder':'AM','Attacking Midfield':'AM',AM:'AM',CAM:'AM',RCF:'FW',
    'Left Winger':'LW','Left Midfield':'LW','Left Midfielder':'LW',LW:'LW',LF:'LW',LM:'LW','AM-L':'LW AM',
    'Right Winger':'RW','Right Midfield':'RW','Right Midfielder':'RW',RW:'RW',RF:'RW',RM:'RW','AM-R':'RW AM',
    Winger:'LW RW','Second Striker':'FW',FW:'FW',SS:'FW','Centre-Forward':'ST','Centre Forward':'ST',
    'Center Forward':'ST',Striker:'ST',CF:'ST',ST:'ST','CF-L':'ST','CF-R':'ST'
  };
  const groupOf=role=>role==='GK'?'G':/^(?:LB|L?CB|RCB|RB)$/.test(role)?'D':/^(?:ST|FW|LW|RW)$/.test(role)?'F':'M';
  // A slot may accept more than one natural role. The two sides are never interchangeable.
  const fits={
    GK:['GK'],LB:['LB'],RB:['RB'],CB:['CB','LCB','RCB'],LCB:['LCB','CB'],RCB:['RCB','CB'],
    LWB:['LB'],RWB:['RB'],DM:['DM'],CM:['CM'],HOLD:['DM','CM'],CENTRE:['DM','CM','AM'],
    PIVOT:['DM','CM'],LCM:['CM'],RCM:['CM'],LW:['LW'],RW:['RW'],
    AM:['AM'],SS:['FW','AM'],LAM:['AM','FW'],RAM:['AM','FW'],FW:['FW','ST'],ST:['ST']
  };
  const groups={G:['GK'],D:['CB','LB','RB'],M:['CM','DM','AM'],F:['ST','FW']};
  function naturalRoles(p,year) {
    if (p.pos==='G') return ['GK'];
    const history=typeof HISTORY==='undefined' ? null : HISTORY;
    const index=history?.positions;
    const exact=details[p.detail] || details[p.pos];
    const stored=index?.seasons?.[year]?.[p.id] || index?.base?.[p.id];
    // The historical data sometimes merges a wide role with a central one.
    const seasonRole=({
      '80002612':'RB RW', // Emmanuel Eboue
      '173896':year==2017?'RW':null, // Mohamed Salah
      '169797':year==2017?'LW':null, // Sadio Mane
      '145392':year==2017?'CM RW':null // Alex Oxlade-Chamberlain
    })[p.id];
    const roles=exact || seasonRole || stored;
    if (!roles) return [];
    return roles.split(' ').filter(r=>r!=='GK');
  }
  // Rectangular minimum-cost matching. Consider every player for each of the
  // eleven spaces together so a multi-position player cannot displace the only
  // available specialist elsewhere. A forbidden edge never completes an XI.
  function assign(costs,cols) {
    const rows=costs.length;
    if(cols<rows)return null;
    const u=new Int32Array(rows+1),v=new Int32Array(cols+1);
    const used=new Uint8Array(cols+1),min=new Int32Array(cols+1);
    const owner=new Int32Array(cols+1),from=new Int32Array(cols+1);
    for(let r=1;r<=rows;r++) {
      owner[0]=r; min.fill(1e8); used.fill(0);
      let a=0;
      do {
        used[a]=1;
        const i=owner[a],line=costs[i-1];
        let delta=1e8,b=0;
        for(let j=1;j<=cols;j++) if(!used[j]) {
          const value=line[j-1]-u[i]-v[j];
          if(value<min[j]){min[j]=value;from[j]=a;}
          if(min[j]<delta){delta=min[j];b=j;}
        }
        if(delta>=1e6)return null;
        for(let j=0;j<=cols;j++) {
          if(used[j]){u[owner[j]]+=delta;v[j]-=delta;}else min[j]-=delta;
        }
        a=b;
      } while(owner[a]);
      do {const b=from[a];owner[a]=owner[b];a=b;} while(a);
    }
    const selected=Array(rows);
    for(let j=1;j<=cols;j++)if(owner[j])selected[owner[j]-1]=j-1;
    return selected;
  }
  const normalShapes=Object.keys(formations).filter(s=>!['4-3-3 Flat','4-3-3 False 9','4-2-1-3','3-2-3-2'].includes(s));
  // Break close ties in favour of the most common shapes. For a match, the
  // provider's own formation always takes priority over these season choices.
  const shapeCost={'4-2-3-1':0,'4-3-3':0,'4-4-2':0,'4-4-1-1':12,'4-1-4-1':15,
    '3-4-3':18,'3-5-2':18,'3-4-2-1':18,'4-3-1-2':24,'5-3-2':25,'5-4-1':25};
  function preferredShape(pool) {
    const groups=['D','M','F'].map(g=>pool.filter(p=>p.pos===g));
    let best=-1,shape;
    for(const [name,...sizes] of [['4-4-2',4,4,2],['4-3-3',4,3,3],['4-2-3-1',4,5,1],
        ['3-5-2',3,5,2],['5-3-2',5,3,2],['3-4-3',3,4,3],['5-4-1',5,4,1]]) {
      if(sizes.some((n,i)=>groups[i].length<n))continue;
      const score=groups.flatMap((g,i)=>g.slice(0,sizes[i])).reduce((n,p)=>n+(p.appearances||0),0);
      if(score>best){shape=name;best=score;}
    }
    return best>0?shape:null;
  }
  function selectLineup(list,year,preferred) {
    const pool=[], ids=new Set();
    const active=list.filter(p=>p.appearances>0).length>=11;
    for(const p of list){
      if(!p || !p.id || ids.has(p.id) || !groups[p.pos])continue;
      ids.add(p.id);
      pool.push({...p,roles:naturalRoles(p,year)});
    }
    if(pool.length<11)return null;
    const costs={}, choices={};
    for(const [slot,accepted] of Object.entries(fits)) {
      const line=costs[slot]=new Int32Array(pool.length), chosen=choices[slot]=[];
      pool.forEach((p,i)=>{
        let price=1e7;
        const known=p.roles.length>0;
        const eligible=known?p.roles:groups[p.pos];
        for(let j=0;j<eligible.length;j++){
          const role=eligible[j],rank=accepted.indexOf(role);
          if(rank<0)continue;
          const cost=(known?0:20000)+rank*22+j*13
            +(active && !p.appearances?5000:0)-Math.min(p.starts??p.appearances??0,90)*5;
          if(cost<price){price=cost;chosen[i]=role;}
        }
        line[i]=price;
      });
    }
    const hint=preferred||preferredShape(pool);
    let best=null;
    for(const shape of (formations[preferred]?[preferred,...normalShapes.filter(s=>s!==preferred)]:normalShapes)){
      const slots=formations[shape].slots;
      const chosen=assign(slots.map(s=>costs[s]),pool.length);
      if(!chosen)continue;
      let value=(shapeCost[shape]??65)-(shape===hint?(preferred?1000:92):0);
      for(let i=0;i<11;i++)value+=costs[slots[i]][chosen[i]];
      if(best && best.value<=value) continue;
      const ordered=chosen.map(i=>pool[i]);
      const roles=slots.map((s,i)=>primary(choices[s][chosen[i]]));
      best={value,shape,ordered,roles,uncertain:ordered.filter(p=>!p.roles.length).length};
    }
    if(!best || best.uncertain)return byPositionGroup(pool,best?.ordered);
    const players=place(best.shape,best.ordered,best.roles);
    return {formation:best.shape,players,uncertain:best.uncertain};
  }
  // A broad G/D/M/F feed cannot tell us which fullback is on the left. For
  // those teams retain the XI in units, without inventing a tactical formation.
  function byPositionGroup(pool,selected) {
    const units=['G','D','M','F'];
    const sortSide=p=>({LB:-2,LCB:-1,LW:-2,RB:2,RCB:1,RW:2})[p.roles[0]]||0;
    const grouped=units.map(pos=>(selected||pool).filter(p=>p.pos===pos));
    let rows=grouped;
    if(!selected || rows.some(row=>row.length>5 || !row.length)){
      const candidates=units.map(pos=>pool.filter(p=>p.pos===pos));
      const sizes=[[1,4,4,2],[1,4,5,1],[1,4,3,3],[1,3,5,2],[1,3,4,3],[1,5,3,2],[1,5,4,1],[1,5,2,3]]
        .find(shape=>shape.every((n,i)=>candidates[i].length>=n));
      if(!sizes)return null;
      rows=candidates.map((line,i)=>line.slice(0,sizes[i]));
    }
    const players=rows.flatMap((row,r)=>row.sort((a,b)=>sortSide(a)-sortSide(b)).map((p,i)=>
      [p.name,['GK','DEF','MID','FWD'][r],xs[row.length][i],ys[4][r],p.id,p.short]));
    return {players,formation:'',grouped:true,uncertain:rows.flat().filter(p=>!p.roles.length).length};
  }
  // A reported formation takes precedence over a player's usual club role.
  function fromMatch(data,league,id) {
    const team=data?.rosters?.find(r=>String(r.team?.id)===String(id));
    const starters=team?.roster?.filter(p=>p.starter) || [];
    if(starters.length!==11)return null;
    const shape=team.formation, spec=formations[shape];
    const positions=starters.map(p=>{
      const pos=p.position?.abbreviation;
      return ({GK:'G',LCB:'CD-L',RCB:'CD-R',CB:'CD',LW:'LF',ST:'F',RW:'RF'})[pos] || pos;
    });
    const date=data.header?.competitions?.[0]?.date?.slice(0,10), year=era(data.header?.season,date);
    if(!year || !positions.includes('G'))return null;
    let result;
    if(spec && spec.codes.every(code=>positions.includes(code))) {
      const ordered=spec.codes.map(code=>identity(starters[positions.indexOf(code)].athlete));
      const players=place(shape,ordered);
      if(players) result={formation:shape,players};
    } else if(positions.every(pos=>groups[pos])){
      const list=starters.map((p,i)=>({...identity(p.athlete),pos:positions[i],detail:p.position?.displayName}));
      result=selectLineup(list,String(year).slice(0,4),shape);
      if(result)result.inferred=true;
    }
    return result ? {id:'espn-'+id,league,era:year,...result,event:String(data.header.id),date}:null;
  }
  function roster(data) {
    const seen=new Set(), list=[];
    for(const p of data?.athletes || []) {
      const player=identity(p), code=p.position?.abbreviation;
      const detail=[p.position?.positionInfo,p.positionInfo,p.position?.displayName,p.position?.name,code]
        .find(label=>typeof label==='string' && Object.hasOwn(details,label));
      const pos=Object.hasOwn(groups,code)?code:detail && groupOf(details[detail].split(' ')[0]);
      if(!player || !pos || seen.has(player.id))continue;
      seen.add(player.id);
      const stats=Object.fromEntries((p.statistics?.splits?.categories || []).flatMap(c=>
        (c.stats || []).map(s=>[s.name,Number(s.value)||0])));
      const appearances=stats.appearances||0, starts=Math.max(0,appearances-(stats.subIns||0));
      list.push({...player,pos,starts,appearances,detail});
    }
    return list.sort((a,b)=>b.starts-a.starts || b.appearances-a.appearances);
  }
  function fromRoster(data,league,id) {
    if(String(data?.team?.id)!==String(id))return null;
    const eraName=era(data.season);
    if(!eraName)return null;
    const result=selectLineup(roster(data),eraName.slice(0,4),data.team.formation);
    return result ? {id:'espn-'+id,league,era:eraName,...result,selection:true}:null;
  }
  return {place,arrange,isMidfieldTrio,midfieldStep,isWideAMPair,wideAMStep,centreBackOrder,acceptsRole,displayRole,formations,naturalRoles,selectLineup,clean,teamName,directory,fromMatch,roster,fromRoster,era};
})();
