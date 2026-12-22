'use strict';
// The Editor supplies a common football name or the player's family name.
// Archive feeds with incomplete names use the spelling corrections in football-names.js.
function playerLabel(name, id, official='') {
  const display=Football.clean(name);
  if(official==='~'){
    if(display==='Vinicius Junior')return 'Vinicius Jr.';
    return display.split(' ').length>2?familyName(display):display;
  }
  if(official)return Football.clean(official);
  if(String(id).startsWith('fm-'))return display.split(' ').at(-1);
  const special=FOOTBALL_NAMES[id+'|'+display]||FOOTBALL_NAMES[display];
  if(typeof special==='string')return special;
  return familyName(display);
}
function familyName(display){
  const words=display.replace(/\s+(?:Jr\.?|Sr\.?|II|III|IV)$/i,'').split(' ');
  let start=words.length-1;
  while(start>0 && /^(?:d[eiao]|dos|das|du|la|las|lo|los|del|della|den|der|van|von|le|al|el|ben|bin|ter|te|ten|mac|st\.?)$/i.test(words[start-1]))start--;
  return words.slice(start).join(' ');
}
function lineupLabels(roster){
  const plates=roster.map(([id,name,official])=>playerLabel(name,id,official));
  const counts=new Map();
  plates.forEach(p=>counts.set(p,(counts.get(p)||0)+1));
  return plates.map((plate,i)=>{
    const [,name,official]=roster[i];
    if(counts.get(plate)===1 || official==='~' || name===plate || /^.\.\s/u.test(plate))return plate;
    return Football.clean(name).slice(0,1).toUpperCase()+'. '+plate;
  });
}

const FM27=(()=>{
  // Each row stores the key, team, alternative name, country, code, kind,
  // shape, occupied positions and roster. Unfilled positions use a dash.
  const rows=window.FM27_DATA||[],keys=new Map(),byName=new Map();
  const linked={382:'c679',86:'c1736',160:'c868',83:'c1708',132:'c915',363:'c630',110:'c1135',
    359:'c602',111:'c1139',364:'c676',103:'c1099',360:'c680',104:'c1100',114:'c1150',1068:'c1687',
    367:'c728',478:'n769',164:'n796',205:'n1651',448:'n765',202:'n1649',481:'n771',162:'n776',
    482:'n788',449:'n784',459:'n757'};
  const featured=new Set(Object.values(linked));
  const short={c679:'Man City',c868:'PSG',c1708:'Barca',c680:'Man Utd',c728:'Spurs',c1135:'Inter'};
  const fold=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const title=row=>Football.teamName(row[1])+(['women','wnation'].includes(row[5])?' Women':'');
  // Roster indexes are also the lookup keys for photos, editor abilities and cards.
  const publicRole=role=>({LWB:'LB',RWB:'RB',LM:'LW',RM:'RW'})[role]||role;
  const eligible=(shape,slot,role)=>{
    if(shape.startsWith('5-')&&(slot==='LB'||slot==='RB'))return role===slot[0]+'WB';
    if(['4-4-2','4-4-1-1','4-1-4-1','4-5-1','5-4-1'].includes(shape)&&(slot==='LW'||slot==='RW'))
      return role===slot[0]+'M';
    const choices={LCB:['CB'],RCB:['CB'],PIVOT:['DM','CM'],HOLD:['DM','CM'],CENTRE:['CM','DM'],
      LCM:['CM'],RCM:['CM'],LAM:['AM'],RAM:['AM'],SS:['AM'],FW:['ST']};
    return choices[slot]?.includes(role)??slot===role;
  };
  const qualifies=r=>{
    if(!r?.[6]||!r[7]||!Array.isArray(r[9])||!Array.isArray(r[10]))return false;
    const slots=Football.formations[r[6]]?.slots,roles=r[7].split(' '),ix=r[9],scores=r[10];
    if(!slots||roles.length!==11||ix.length!==scores.length||new Set(ix).size!==ix.length)return false;
    let n=0;
    for(let j=0;j<11;j++){
      if(roles[j]==='-')continue;
      if(!eligible(r[6],slots[j],roles[j])||!Number.isInteger(ix[n])||ix[n]<0||
         !Number.isInteger(scores[n])||scores[n]<15||scores[n]>20)return false;
      n++;
    }
    return n===ix.length;
  };
  const complete=r=>!!r?.[7]&&!r[7].includes('-')&&qualifies(r);
  const pools={nation:[],wnation:[],club:[],women:[]};
  for(const row of rows){
    const [key,name,alias,,,kind]=row;
    keys.set(key,row);
    row.teamKey=[name,alias,short[key]||''].filter(Boolean).map(fold);
    if(complete(row)){
      pools[kind].push(row);
      if(kind==='club'||kind==='nation')for(const n of new Set(row.teamKey)){
        const k=kind+n;
        byName.set(k,byName.has(k)?null:row);
      }
    }
  }
  function match(id,name,nation){
    return keys.get(linked[id])||byName.get((nation?'nation':'club')+fold(name));
  }
  function squad(row){
    const [key,,,,,,formation,occupied,text]=row;
    const full=text.split('\n').map((line,i)=>{
      const [name,plate,role]=line.split('|');
      return ['fm-'+key+'-'+i,name,plate,role];
    });
    const players=[],fmSlots=[],fmRoles=[],fmIndexes=[],fmScores=[];
    if(qualifies(row)&&row[9].every(i=>i<full.length)){
      const rawRoles=occupied.split(' '),roles=rawRoles.map(publicRole);
      let n=0;
      const ordered=roles.map((role,i)=>{
        if(role==='-')return {id:'empty-'+i,name:''};
        const ix=row[9][n],[id,name,short]=full[ix];
        full[ix][3]=role;
        fmIndexes.push(ix);fmRoles.push(rawRoles[i]);fmScores.push(row[10][n++]);
        return {id,name,short};
      });
      const placed=Football.place(formation,ordered,roles);
      placed.forEach((p,i)=>{
        if(roles[i]!=='-'){players.push(p);fmSlots.push(Football.formations[formation].slots[i])}
      });
    }
    return {id:'fm-'+key,team:title(row),competition:'FM27 Editor',source:'FM27',league:'fm27',
      year:'2026',era:'2026-27',formation,players,full,fmSlots,fmRoles,fmIndexes,fmScores,badge:''};
  }
  // Keep full names searchable without creating half a million player objects.
  // Each record corresponds to one line, including players outside the starting XI.
  function indexNames(row){
    const normalized=row[8].toLowerCase().replace(/\|[^|\n]*\|[a-z]*/g,'|')
      .replace(/vinicius junior\|/g,'vinicius junior|vini jr|vinicius jr|')
      .replace(/[^\p{L}\p{N}\n|]/gu,'');
    row.names=normalized;
  }
  function search(key,group){
    const main=[],exact=[],teams=[],players=[],others=[];
    for(const row of rows){
      const [id,,,,code,kind]=row;
      const national=kind==='nation'||kind==='wnation';
      if(group && (group==='nations')!==national)continue;
      const team=kind!=='free'&&row.teamKey.some(t=>t.includes(key));
      if(team){
        const entry=['fm:'+id,title(row)+' · FM27'+(code?' · '+code:'')];
        (row.teamKey.includes(key)?(featured.has(id)?main:exact):complete(row)?teams:others).push(entry);
      }
      if(key.length<2)continue;
      if(!row.names)indexNames(row);
      if(!row.names.includes(key))continue;
      const lines=row[8].split('\n');
      row.names.split('\n').forEach((line,i)=>{
        if(!line.includes(key))return;
        const [name,plate]=lines[i].split('|');
        const label=playerLabel(name,'fm-'+id+'-'+i,plate);
        const entry=['fm:'+id+':'+i,label+' · '+title(row)+' · FM27'+(code?' · '+code:'')];
        const matches=line.startsWith(key+'|')||line.endsWith('|'+key)||fold(label)===key;
        (matches?(featured.has(id)?main:exact):players).push(entry);
      });
    }
    return {exact:main.concat(exact),more:teams.concat(players,others)};
  }
  function random(nation,prev){
    // Compare teams of the same kind, so the answer cannot be inferred from the label.
    const pool=pools[nation?(Math.random()<.25?'wnation':'nation'):(Math.random()<.10?'women':'club')];
    if(pool.length<4)return;
    const options=new Map();
    for(let n=0;n<100 && options.size<4;n++){
      const r=pool[Math.floor(Math.random()*pool.length)];
      if('fm-'+r[0]!==prev)options.set(title(r),r);
    }
    if(options.size===4){
      const [answer,...rivals]=options.keys();
      return {...squad(options.get(answer)),rivals};
    }
  }
  return {match,complete,squad,search,random,get:key=>keys.get(key)};
})();
