'use strict';
// Player details are read from local records and never change the selected lineup.
window.PlayerCard=(()=>{
  const sport='NBA';
  document.body.insertAdjacentHTML('beforeend',"<dialog id=\"playerCard\" aria-labelledby=\"profileName\" aria-describedby=\"profileBio\">\n    <button type=\"button\" id=\"closePlayer\" aria-label=\"Close player card\">\n      <svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6 6l12 12M18 6 6 18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></svg>\n    </button>\n    <div class=\"profileArt\">\n      <div class=\"profileClub\"><b class=\"profileTeam\"></b><span class=\"profileSeason\"></span></div>\n      <svg class=\"profileShirt\" viewBox=\"0 0 260 212\" role=\"img\" ><title class=\"jerseyTitle\"></title>\n        <defs>\n          <linearGradient id=\"royalWeave\" x2=\"1\" y2=\".14\">\n            <stop stop-color=\"#093795\"/><stop offset=\".22\" stop-color=\"#1454db\"/><stop offset=\".48\" stop-color=\"#296cf3\"/><stop offset=\".75\" stop-color=\"#134ccd\"/><stop offset=\"1\" stop-color=\"#072d99\"/>\n          </linearGradient>\n          <linearGradient id=\"foldBlue\" x1=\".2\" y1=\".1\" x2=\".8\" y2=\"1\">\n            <stop stop-color=\"#bbfaff\" stop-opacity=\".35\"/><stop offset=\".36\" stop-color=\"#2e78ff\" stop-opacity=\"0\"/><stop offset=\"1\" stop-color=\"#00156b\" stop-opacity=\".65\"/>\n          </linearGradient>\n          <pattern id=\"knitBlue\" width=\"7\" height=\"7\" patternUnits=\"userSpaceOnUse\" patternTransform=\"rotate(35)\">\n            <path d=\"M1 0V7\" stroke=\"#bbecff\" stroke-opacity=\".09\" stroke-width=\"2\"/>\n          </pattern>\n          <path id=\"profileCut\" d=\"M100 12Q130 23 160 12L207 28Q215 31 218 38L249 85 207 107 189 82Q185 117 192 197Q130 207 68 197Q75 117 71 82L53 107 11 85 42 38Q45 31 53 28Z\"/>\n          <path id=\"profileSurname\" d=\"M75 62Q130 45 185 62\"/>\n        </defs>\n        <use href=\"#profileCut\" fill=\"url(#royalWeave)\" stroke=\"#8bceff\" stroke-width=\"1.7\" stroke-linejoin=\"round\"/>\n        <use href=\"#profileCut\" fill=\"url(#knitBlue)\"/>\n        <use href=\"#profileCut\" fill=\"url(#foldBlue)\"/>\n        <path d=\"M70 81 53 104 30 92 55 78 57 47 69 74 74 47 77 90 89 107 75 100 80 156 71 194ZM190 81l17 23 23-12-25-14-2-31-12 27-5-27-3 43-12 17 14-7-5 56 9 38Z\" fill=\"#00104e\" opacity=\".27\"/>\n        <path d=\"M68 195Q126 201 191 194M15 79 56 100M245 79 204 100\" fill=\"none\" stroke=\"#f5fbff\" stroke-width=\"5\"/>\n        <path d=\"M99 12Q128 25 161 12L167 14Q159 30 130 30T93 14Z\" fill=\"#f2f8ff\"/>\n        <path d=\"M100 12Q130 23 160 12Q154 24 130 24T100 12Z\" fill=\"#051d57\"/>\n        <path d=\"M96 20 51 36 29 68M165 20 210 36 231 68\" fill=\"none\" stroke=\"#a0d7ff\" stroke-width=\"2\" opacity=\".82\"/>\n        <g text-anchor=\"middle\" fill=\"#fff\" font-family=\"Anton, sans-serif\">\n          <text font-size=\"17\" letter-spacing=\"2\"><textPath href=\"#profileSurname\" startOffset=\"50%\"></textPath></text>\n          <text x=\"129\" y=\"167\" font-size=\"109\" stroke=\"#082d86\" stroke-width=\"4\" paint-order=\"stroke\"></text>\n        </g>\n      </svg>\n    </div>\n    <div class=\"profileDetails\">\n      <h2 id=\"profileName\"></h2>\n      <div class=\"profileMeta\"><span class=\"profileFlag\" hidden aria-hidden=\"true\"></span><span class=\"profileNation\"></span><span class=\"profileDot\"></span><span id=\"profileRole\"></span></div>\n      <div class=\"profileBirth\"><span>DOB</span> <time id=\"profileDob\"></time></div>\n      <div class=\"profileHonours\">\n        <div>\n          <svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><path d=\"M8 4h16v7c0 6-4 10-8 10s-8-4-8-10zM8 7H3q0 9 7 9M24 7h5q0 9-7 9M16 21v6M10 28h12\"/></svg>\n          <strong></strong><span></span>\n        </div>\n        <div>\n          <svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><circle cx=\"16\" cy=\"12\" r=\"9\"/><path d=\"m10 19-3 10 7-3 2 3 2-3 7 3-3-10\"/><path fill=\"currentColor\" stroke=\"none\" d=\"m16 6 1.8 3.7 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6z\"/></svg>\n          <strong></strong><span></span>\n        </div>\n      </div>\n      <p id=\"profileBio\"></p>\n    </div>\n  </dialog><dialog id=\"teamRoster\" aria-labelledby=\"rosterTitle\"><button id=\"closeRoster\" aria-label=\"Close full roster\">×</button><h2 id=\"rosterTitle\"></h2><div id=\"rosterPeriod\"></div><input type=\"search\" id=\"rosterSearch\" placeholder=\"Find a player\" aria-label=\"Find a player\" autocomplete=\"off\"><div id=\"rosterRows\"></div></dialog>");
  const byId=id=>document.getElementById(id),card=byId('playerCard'),root=card.querySelector.bind(card);
  function dismiss(dialog,button){
    button.onclick=()=>dialog.close();
    dialog.addEventListener('click',e=>{
      if(e.target!==dialog)return;
      const b=dialog.getBoundingClientRect();
      if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
    });
  }
  dismiss(card,byId('closePlayer'));
  const roster=byId('teamRoster');
  if(roster)dismiss(roster,byId('closeRoster'));
  const colours={
    NBA:{
      ATL:'c92436',BOS:'007a4e',BRO:'222631',CHA:'087689',CHI:'bc1237',CLE:'830038',DAL:'0053a2',DEN:'192c4b',DET:'125ab2',
      GOL:'1851b6',HOU:'ca1737',IND:'123561',LOS:'57268a',MEM:'466c9a',MIA:'a31235',MIL:'0c513d',MIN:'274565',NEW:'12325c',
      OKL:'037db3',ORL:'0176bd',PHI:'1363af',PHO:'492678',POR:'bf2536',SAC:'623696',SAN:'323642',TOR:'bd1435',UTA:'563897',WAS:'173964'
    },
    NHL:{
      ANA:'da5219',ARI:'8e283e',BOS:'232323',BUF:'073c8f',CAR:'bf1533',CBJ:'113359',CGY:'c82734',CHI:'c51d33',COL:'832444',DAL:'00744d',
      DET:'ce1732',EDM:'153975',FLA:'be1739',LAK:'25252f',MIN:'114a39',MTL:'b71738',NJD:'bf1836',NSH:'bb740a',NYI:'185298',NYR:'164ba9',
      OTT:'bd1c39',PHI:'d14815',PIT:'252630',SEA:'144457',SJS:'006572',STL:'004d9c',TBL:'16397d',TOR:'093f87',UTA:'366985',VAN:'133d71',VGK:'504d46',WPG:'12355c',WSH:'c51a36'
    }
  };
  function colour(team,code){
    if(sport==='NHL')return colours.NHL[code];
    if(sport==='NBA')return /KNICKS/.test(team)?'0059aa':/CLIPPERS/.test(team)?'163778':colours.NBA[team.slice(0,3)];
    if(/barcelona|crystal palace|aston villa|west ham|burnley/i.test(team))return '882548';
    if(/arsenal|bayern|benfica|manchester united|liverpool|atletico|milan$|roma|spain|portugal|belgium|canada|denmark|switzerland|turkey|wales|morocco|norway|poland|serbia|austria|croatia|south korea/i.test(team)&&!/^inter/i.test(team))return 'bb1635';
    if(/brazil|dortmund|colombia|sweden|australia|villarreal|ecuador/i.test(team))return 'c48312';
    if(/mexico|sporting cp|ireland|nigeria|saudi arabia|celtic|betis/i.test(team))return '058356';
    if(/netherlands|holland|wolves|shakhtar/i.test(team))return 'df5413';
    if(/manchester city|argentina|napoli|uruguay|lazio/i.test(team))return '2282ba';
    if(/real madrid|england|tottenham|germany|juventus|united states/i.test(team))return 'e4e9f8';
    return '134ccd';
  }
  const flagColours={Belgium:['#111','#ffda3e','#ed3145'],Italy:['#008c56','#fff','#e33'],France:['#083794','#fff','#ef3340'],Germany:['#111','#dc2436','#ffc400',0],Netherlands:['#c62b40','#fff','#1847a6',0],Argentina:['#66aeef','#fff','#66aeef',0],Russia:['#fff','#155bc4','#eb3636',0],Ireland:['#1b965c','#fff','#ff9628']};
  const shape=byId('profileCut');
  if(sport==='NBA')shape.setAttribute('d','M103 12Q130 32 157 12L183 21Q178 62 198 77L194 197Q130 208 66 197L62 77Q82 62 77 21Z');
  if(sport==='NHL')shape.setAttribute('d','M99 12Q130 25 161 12L213 29Q222 32 226 46L254 153 217 165 192 97 201 197Q130 207 59 197L68 97 43 165 6 153 34 46Q38 32 47 29Z');
  const svg=root('.profileShirt');
  if(sport!=='FIFA'){
    for(const p of svg.querySelectorAll(':scope > path'))p.remove();
    const stripes=sport==='NBA'?'M78 21Q84 63 64 77M182 21Q176 63 196 77M103 15Q130 40 157 15M68 80 72 194M192 80 188 194':'M14 132 50 142M246 132 210 142M64 176Q130 182 196 176M96 16Q130 35 164 16M47 31 74 58M213 31 186 58';
    const hem=sport==='NBA'?'M69 191Q130 200 191 191':'M11 143 46 154M249 143 214 154M62 188Q130 194 198 188';
    svg.querySelector('g').insertAdjacentHTML('beforebegin','<path d="'+stripes+'" fill="none" stroke="white" stroke-width="'+(sport==='NBA'?4:8)+'"/><path d="'+hem+'" fill="none" stroke="#f7cb64" stroke-width="4"/>');
  }
  const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\u00a0\s]+/g,' ').trim();
  const year=y=>Number.isInteger(+y)&&+y>1900?y+'–'+String(+y+1).slice(-2):String(y||'').replace(/(\d)-(\d)/,'$1–$2');
  const birthFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  function show(p,team,era,code,onClose){
    if(!p||card.open)return;
    const name=clean(p.name),number=String(p.number??'').trim(),nation=clean(p.nation)||'Nation unknown';
    const parts=name.split(' '),title=byId('profileName'),surname=document.createElement('span');
    surname.textContent=parts.length>1?parts.slice(1).join(' '):parts[0];
    title.replaceChildren(parts.length>1?parts[0]+' ':'',surname);
    root('.profileTeam').textContent=clean(team);
    root('.profileSeason').textContent=year(p.season||era);
    root('.profileNation').textContent=nation;
    const dob=byId('profileDob'),iso=window.PLAYER_DOB[p.portraitID];
    dob.parentElement.hidden=!iso;
    if(iso){
      dob.dateTime=iso;
      dob.textContent=birthFormat.format(new Date(iso+'T00:00:00Z'));
    }else{
      dob.removeAttribute('datetime');
      dob.textContent='';
    }
    byId('profileRole').textContent=p.position||'Position unknown';
    if(p.roleNote){const detail=document.createElement('small');detail.style.cssText='display:block;font:600 11px/1.35 Arial,sans-serif;letter-spacing:.025em;margin-top:3px';detail.textContent=p.roleNote;byId('profileRole').append(detail)}
    const flag=root('.profileFlag'),f=flagColours[nation];
    flag.hidden=!f;
    if(f)flag.style.background='linear-gradient('+(f[3]===0?180:90)+'deg,'+f[0]+' 33.33%,'+f[1]+' 33.33% 66.66%,'+f[2]+' 66.66%)';
    const plate=clean(p.plate||name.replace(/\s+(?:Jr\.?|Sr\.?|II|III|IV|V)$/i,'').split(' ').at(-1)).toUpperCase();
    const tag=root('.profileShirt textPath'),digits=root('.profileShirt g text:last-child');
    tag.textContent=plate;
    const letter=tag.parentElement;
    letter.setAttribute('font-size',plate.length>8?'14':'17');
    letter.setAttribute('letter-spacing',plate.length>8?'1':'2');
    tag.removeAttribute('textLength');
    tag.setAttribute('lengthAdjust','spacingAndGlyphs');
    digits.textContent=number||'—';
    digits.setAttribute('font-size',number.length>2?'75':number?'109':'58');
    digits.setAttribute('y',number.length>2?'148':number?'167':'135');
    const jerseyLabel=team+' · '+plate+' · '+(number?'Number '+number:'No recorded number');
    svg.setAttribute('aria-label',jerseyLabel);
    root('.jerseyTitle').textContent=jerseyLabel;
    const shade=colour(team,code)||'134ccd',rgb=[0,2,4].map(i=>parseInt(shade.slice(i,i+2),16));
    root('#royalWeave').querySelectorAll('stop').forEach((s,i)=>{
      const level=[.58,1,1.22,.96,.57][i];
      s.setAttribute('stop-color','rgb('+rgb.map(v=>Math.min(255,Math.round(v*level))).join(',')+')');
    });
    root('.profileShirt g').setAttribute('fill',shade==='e4e9f8'?'#142947':'#fff');
    digits.setAttribute('stroke',shade==='e4e9f8'?'#fff':'#081730');
    card.style.setProperty('--clubColour','#'+shade);
    card.querySelectorAll('.profileHonours div').forEach((row,i)=>{
      const item=clean(p.honours?.[i])||'No further achievement recorded';
      const match=item.match(/^(\d+(?:[.,]\d+)?(?:x|×|\+|%|st|nd|rd|th)?)(?:\s+)(.+)$/i);
      const key=row.querySelector('strong');
      key.textContent=match?match[1].replace(/x$/,'×'):'';
      key.hidden=!match;
      row.querySelector('span').textContent=match?match[2][0].toUpperCase()+match[2].slice(1):item;
    });
    byId('profileBio').textContent=clean(p.bio);
    if(onClose)card.addEventListener('close',onClose,{once:true});
    card.showModal();card.scrollTop=0;
    SportsFaces.showCard(p);
    const width=sport==='NBA'?85:103;
    if(letter.getComputedTextLength()>width||plate.length>10)tag.setAttribute('textLength',String(width));
    const fit=()=>{
      title.style.fontSize='';
      const max=parseFloat(getComputedStyle(title).fontSize);
      for(let n=max;n>23&&(title.scrollWidth>title.clientWidth+1||title.offsetHeight>n*1.3);n-=2)title.style.fontSize=(n-2)+'px';
    };
    fit();document.fonts.ready.then(()=>{if(card.open)fit()});
  }
  function bind(node,open){
    node.setAttribute('role','button');node.setAttribute('aria-haspopup','dialog');node.tabIndex=0;
    node.addEventListener('click',open);
    node.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();e.stopPropagation();if(!e.repeat)open()}});
  }
  function list(team,era,entries,code,targetId=null){
    byId('rosterTitle').textContent=team;
    byId('rosterPeriod').textContent=(era==='all'?'Since 2005':era==='2026-27'?'LIVE':year(era))+' · '+entries.length+(entries.length===1?' player':' players')+' · Peak OVR';
    const input=byId('rosterSearch'),body=byId('rosterRows');input.value='';
    const part=(tag,value,cls='')=>{
      const el=document.createElement(tag);el.textContent=value;el.className=cls;return el;
    };
    function draw(){
      body.replaceChildren();
      const query=clean(input.value).toLowerCase();
      for(const {id,info:p,season,ovr,starter,cardSeason=season,courtOvr,positionDetail,cardTeam=team} of entries){
        if(!p||!clean(p.name).toLowerCase().includes(query))continue;
        const b=document.createElement('button');b.type='button';b.setAttribute('aria-haspopup','dialog');
        b.dataset.ovr=ovr||'';b.dataset.season=season;b.dataset.starter=String(starter);
        if(id===targetId)b.classList.add('searchHit');
        b.title=ovr?'Peak OVR '+ovr+' · '+year(season):'No recorded rating';
        if(starter && courtOvr && (courtOvr!==ovr || cardSeason!==season)){
          b.title+='\nOn court · '+p.position+' · '+courtOvr+' OVR · '+year(cardSeason);
        }
        if(positionDetail)b.title+='\n'+positionDetail;
        b.dataset.cardSeason=cardSeason;
        const identity=part('span',clean(p.name),'rosterIdentity');
        const role=part('small',p.position);
        if(starter)role.append(part('em',sport==='NBA'?'On court':'On ice'));
        identity.append(role);
        const rating=part('strong',ovr||'—','peakRating');
        rating.setAttribute('aria-label',b.title.replaceAll('\n',', '));
        b.append(part('span',p.number||p.number===0?'#'+p.number:'—'),identity,rating,part('span','›'));
        b.onclick=()=>show(p,cardTeam,cardSeason,code);body.append(b);
      }
      if(!body.childElementCount)body.textContent='No players found.';
      body.scrollTop=0;
    }
    input.oninput=draw;draw();roster.showModal();body.scrollTop=0;
    const hit=body.querySelector('.searchHit');
    if(hit){
      hit.focus({preventScroll:true});
      hit.scrollIntoView({block:'center'});
    }
  }

  return {show,bind,list,get open(){return card.open||!!roster?.open}};
})();
