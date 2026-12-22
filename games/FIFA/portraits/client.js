// Generate a consistent, high-resolution roster headshot in a local worker.
function portraitWorker(){
  let generator,segmenter;
  const decode=s=>Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const clamp=x=>Math.max(0,Math.min(1,x));
  async function init(opts){
    const url=URL.createObjectURL(new Blob([decode(opts.wasm)],{type:'application/wasm'}));
    try{
      ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.simd=true;
      ort.env.wasm.wasmPaths={'ort-wasm-simd.wasm':url};ort.env.logLevel='error';
      const session=b=>ort.InferenceSession.create(decode(b),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
      generator=await session(opts.model);
      segmenter=await session(opts.matte);
    }finally{URL.revokeObjectURL(url)}
  }
  function canvas(w,h){
    const c=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});
    c.imageSmoothingQuality='high';return c;
  }
  async function run(net,rgba,w,h){
    const area=w*h,input=new Float32Array(3*area);
    for(let k=0;k<3;k++)for(let i=0;i<area;i++)input[area*k+i]=rgba[4*i+k]/255;
    const out=await net.run({[net.inputNames[0]]:new ort.Tensor('float32',input,[1,3,h,w])});
    return out[net.outputNames[0]];
  }
  async function composite(job){
    const bitmap=job.crop?await createImageBitmap(job.blob,...job.crop):await createImageBitmap(job.blob);
    const w=bitmap.width,h=bitmap.height;
    if(w<40||h<40||w*h>12000000){bitmap.close();throw Error('Bad photo dimensions')}
    const n=256,c=canvas(n,n);
    c.drawImage(bitmap,0,0,n,n);bitmap.close();
    const frame=c.getImageData(0,0,n,n),data=frame.data;
    let clear=0;
    for(let i=3;i<data.length;i+=4)if(data[i]<60)clear++;
    const hasAlpha=clear>n*n*.025;
    const alpha=hasAlpha?null:(await run(segmenter,data,n,n)).data;
    const mask=new Float32Array(n*n);
    let first=n, hits=0,faceHits=0;
    for(let y=0;y<n;y++){
      let row=0;
      for(let x=0;x<n;x++){
        const i=y*n+x;
        const a=hasAlpha?data[i*4+3]/255:clamp((alpha[i]-.065)/.82);
        mask[i]=a;
        if(a>.40){
          if(x>48&&x<208)row++;
          hits++;if(x>=106&&x<=150&&y>=70&&y<135)faceHits++;
        }
      }
      if(row>=5&&first===n)first=y;
    }
    // Discard unreliable masks instead of cutting into the face.
    const usable=faceHits>2080&&hits>n*n*.105&&first<n*.39;
    if(!usable)first=0;
    for(let i=0;i<mask.length;i++){
      const a=usable?mask[i]:data[i*4+3]/255;
      for(let k=0;k<3;k++)data[i*4+k]=255-(255-data[i*4+k])*a;
      data[i*4+3]=255;
    }
    c.putImageData(frame,0,0);
    // Match the photographic framing of the Chelsea lineup. A league photo
    // can include broad shoulders and empty space on both sides of the head.
    const W=96,H=128,small=canvas(W,H);
    const top=first/n;
    let span=1-top;
    if(w/h>1.12||hasAlpha||job.sport!=='FIFA'){
      let left=n,right=0;
      for(let y=Math.round(first+(n-first)*.20);y<first+(n-first)*.49;y++){
        for(let x=0;x<n;x++)if(mask[y*n+x]>.60){left=Math.min(left,x);right=Math.max(right,x)}
      }
      const head=(right-left+1)*w/(n*h);
      if(usable&&head>.24)span=Math.min(span,Math.max(.60,head*1.57));
      if(job.sport!=='FIFA'&&w/h<1.12)span=Math.max((1-top)*.83,span);
    }
    const targetH=span*1.038,targetW=targetH*(W/H)/(w/h);
    small.fillStyle='#fff';small.fillRect(0,0,W,H);
    small.drawImage(c.canvas,(1-1/targetW)*W/2,(.023-top/targetH)*H,W/targetW,H/targetH);
    return small;
  }
  async function render(job){
    const small=await composite(job),w=small.canvas.width,h=small.canvas.height;
    const output=await run(generator,small.getImageData(0,0,w,h).data,w,h);
    const [,channels,H,W]=output.dims,pixels=output.data,area=W*H;
    if(channels!==3||W!==w*4||H!==h*4||!Number.isFinite(pixels[0]))throw Error('Invalid GAN output');
    const out=canvas(W,H),raw=out.createImageData(W,H);
    for(let i=0;i<area;i++){
      for(let k=0;k<3;k++)raw.data[4*i+k]=255*clamp(pixels[i+area*k]);
      raw.data[4*i+3]=255;
    }
    out.putImageData(raw,0,0);
    const blob=await out.canvas.convertToBlob({type:'image/webp',quality:.93});
    return {image:new FileReaderSync().readAsDataURL(blob)};
  }
  self.onmessage=async({data})=>{
    try{
      if(data.model){await init(data);postMessage({ready:true})}
      else postMessage({id:data.id,...await render(data)});
    }catch(e){postMessage({id:data.id,error:String(e?.message||e).slice(0,360)})}
  };
}

'use strict';
// Starting lineups enter the queue when a team is chosen. Opening the roster
// alone does not request portraits. Card clicks move that player to the front.
const SportsFaces=(()=>{
  const catalog=window.PortraitIndex,sport=catalog.sport,version='studio-v4';
  const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
  const store=new Map(),jobs=new Map(),chunks=new Map(),loading=new Map();
  let lineup=new Set(),activeCard='',dbPromise,modelPromise,serial=0,release,preview;
  // At most two concurrent player jobs, each outside the rendering thread.
  const pool=Array.from({length:(navigator.hardwareConcurrency||2)>=4?2:1},()=>({}));
  const base=new URL('portraits/',document.baseURI);
  function script(name){
    return new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src=name==='model'?new URL('../portraits/model.js',document.baseURI):new URL(name+'.js',base);
      s.onload=()=>{s.remove();resolve()};
      s.onerror=()=>{s.remove();reject(Error('Could not load '+name))};
      document.head.append(s);
    });
  }
  function db(){
    if(!dbPromise)dbPromise=new Promise(resolve=>{
      try{
        const request=indexedDB.open('sports-2000-ultimate-fifa-portraits',1);
        request.onupgradeneeded=()=>request.result.createObjectStore('faces');
        request.onsuccess=()=>resolve(request.result);
        request.onerror=request.onblocked=()=>resolve(null);
      }catch{resolve(null)}
    });
    return dbPromise;
  }
  async function disk(key,value){
    const conn=await db();if(!conn)return;
    return new Promise(resolve=>{
      try{
        const table=conn.transaction('faces',value?'readwrite':'readonly').objectStore('faces');
        const req=value?table.put(value,key):table.get(key);
        req.onerror=()=>resolve();req.onsuccess=()=>resolve(req.result);
      }catch{resolve()}
    });
  }
  function keep(map,key,value,max){
    map.delete(key);map.set(key,value);
    if(map.size>max)map.delete(map.keys().next().value);
  }
  window.PortraitRefs=(index,refs)=>keep(chunks,index,refs,14);
  async function local(id){
    const batch=Math.floor(id/catalog.group);
    let rows=chunks.get(batch);
    if(!rows){
      if(!loading.has(batch))loading.set(batch,script('ref-'+batch).then(()=>chunks.get(batch)).finally(()=>loading.delete(batch)));
      rows=await loading.get(batch);
    }
    const encoded=rows?.[id%catalog.group];
    if(!encoded)return null;
    const comma=encoded.indexOf(',');
    return new Blob([Uint8Array.from(atob(encoded.slice(comma+1)),c=>c.charCodeAt(0))],{type:encoded.slice(5,encoded.indexOf(';'))});
  }
  // Chelsea's rated Since 2005 XI. These EA IDs are used only for this team and period.
  const chelseaPortraits={
    48940:0,    // Petr Cech
    34079:1,    // Ashley Cole
    13732:2,    // John Terry
    179944:3,   // David Luiz
    184432:4,   // Cesar Azpilicueta
    215914:5,   // N'Golo Kante
    45674:6,    // Michael Essien
    5471:7,     // Frank Lampard
    183277:'hazard',  // Eden Hazard
    257534:'palmer',  // Cole Palmer
    31432:'drogba'    // Didier Drogba
  };
  const chelseaImages=new Map();
  function chelseaRequest(tile){
    const path='assets/art/chelsea-xi-'+(typeof tile==='number'?'sheet':tile)+'.png';
    if(!chelseaImages.has(path)){
      const image=new Image();
      image.src=new URL(path,document.baseURI).href;
      chelseaImages.set(path,image.decode().then(()=>image.src).catch(()=>{chelseaImages.delete(path);return null}));
    }
    return chelseaImages.get(path).then(image=>image?{image,tile}:null);
  }
  function placePortrait(img,result){
    img.style.removeProperty('--tile-x');img.style.removeProperty('--tile-y');
    img.classList.toggle('chelseaSheet',typeof result.tile==='number');
    if(typeof result.tile==='number'){
      img.style.setProperty('--tile-x',(-25*(result.tile%4))+'%');
      img.style.setProperty('--tile-y',(-50*Math.floor(result.tile/4))+'%');
    }
    img.referrerPolicy='no-referrer';
    img.src=result.image;
  }

  // Use player initials when a verified photo is unavailable.
  function crest(p){
    const words=String(p.name||p.plate||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().split(/[\s-]+/u)
      .filter(v=>!/^((jr|sr)\.?|II|III|IV)$/i.test(v)).map(v=>v.replace(/[^\p{L}\p{N}]/gu,'')).filter(Boolean);
    const monogram=(words.length>1?words[0][0]+words.at(-1)[0]:words[0]?.slice(0,2)||sport.slice(0,2)).toUpperCase();
    const seed=Array.from(String(p.portraitID??p.identity??p.name??'')).reduce((v,c)=>(v*31+c.codePointAt(0))>>>0,0);
    const [accent,deep]=[['#3ec1a9','#0d4d51'],['#669eff','#142c63'],['#80c8ff','#123760'],['#9b97ff','#2c295c'],['#f69861','#632b34']][seed%5];
    const art='<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400" viewBox="0 0 300 400">'+
      '<defs><linearGradient id="base" x2="0.3" y2="1"><stop stop-color="'+deep+'"/><stop offset="1" stop-color="#06162d"/></linearGradient>'+
      '<radialGradient id="glow"><stop stop-color="'+accent+'" stop-opacity=".88"/><stop offset="1" stop-color="'+accent+'" stop-opacity="0"/></radialGradient>'+
      '<linearGradient id="kit" x2="0.85" y2=".9"><stop stop-color="'+deep+'"/><stop offset="1" stop-color="#071a31"/></linearGradient>'+
      '<pattern id="lines" patternUnits="userSpaceOnUse" width="19" height="19" patternTransform="rotate(34)"><path d="M0 0V19" stroke="white" stroke-opacity=".07" stroke-width="3"/></pattern></defs>'+
      '<path fill="url(#base)" d="M0 0H300V400H0Z"/><path fill="url(#lines)" d="M0 0H300V400H0Z"/>'+
      '<circle cx="150" cy="157" r="177" fill="url(#glow)"/><circle cx="150" cy="157" r="126" fill="none" stroke="#ffde95" stroke-width="2" opacity=".84"/>'+
      '<path d="M105 241L105 207Q90 190 86 166Q73 164 72 133Q72 124 81 126L80 104C78 34 216 21 220 103L219 126Q228 124 228 133Q227 164 214 166Q210 190 195 207V241" fill="#081a32" stroke="'+accent+'" stroke-width="4"/>'+
      '<path d="M-18 400L-3 309Q2 280 46 265L101 240Q150 282 199 240L254 265Q298 280 303 309L318 400" fill="url(#kit)" stroke="'+accent+'" stroke-width="4"/>'+
      '<path d="M91 245Q150 302 209 245M5 301L73 268M295 301L227 268" fill="none" stroke="#ffe2a3" stroke-width="5"/>'+
      '<rect x="72" y="103" width="156" height="109" rx="21" fill="#07192f" fill-opacity=".68"/>'+
      '<text x="150" y="187" font-family="Arial, sans-serif" font-size="83" font-weight="900" letter-spacing="-4" text-anchor="middle" fill="#fff2ca">'+monogram+'</text></svg>';
    return {image:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(art),initials:true,source:'Player initials'};
  }

  // If the model is unavailable, keep the actual original from this player's ID.
  function original(blob,source){
    return new Promise(resolve=>{
      const reader=new FileReader();
      reader.onload=()=>resolve({image:reader.result,plain:true,source:source||'Player photo'});
      reader.onerror=reader.onabort=()=>resolve(null);
      reader.readAsDataURL(blob);
    });
  }
  function linkedPhoto(url,source){
    return new Promise(resolve=>{
      const img=new Image();
      img.referrerPolicy='no-referrer';
      const timer=setTimeout(()=>{img.onload=img.onerror=null;img.removeAttribute('src');resolve(null)},2100);
      img.onerror=()=>{clearTimeout(timer);resolve(null)};
      img.onload=()=>{
        clearTimeout(timer);
        const w=img.naturalWidth,h=img.naturalHeight;
        resolve(w>=55&&h>=55&&w/h>.4&&w/h<1.85?{image:url,plain:true,source}:null);
      };
      img.src=url;
    });
  }

  function identify(p){
    const name=norm(p.name),person=name+'|'+norm(p.nation);
    const id=p.portraitID??catalog.fm?.[person],espn=p.espnID??catalog.espn[id];
    if(sport==='FIFA'&&Object.hasOwn(chelseaPortraits,id)){
      const tile=chelseaPortraits[id];
      return {key:'chelsea-xi-'+tile,tile};
    }
    const fm=!!p.fmKey;
    const file=catalog.sources[id]||((fm||id==null)&&!catalog.rejected?.[id]?catalog.sourceNames?.[person]:null);
    const asset=catalog.index[id]??(file?catalog.fileAssets?.[file]:null)??
      (sport==='FIFA'&&name.length>5&&!catalog.rejected?.[id]?catalog.names[name]:undefined);
    const identity=id!=null?'id-'+id:espn?'espn-'+espn:file?'file-'+file:asset!=null?'ref-'+asset:'player-'+(p.identity||'')+'-'+person;
    return {key:version+'-'+sport+'-'+identity+(catalog.rejected?.[id]?'-verified':''),id,espn,asset,url:file?catalog.host+file:null};
  }
  function football(s,id,p){
    const key=String(id);
    p.identity=s.id+'-'+key;
    if(key.startsWith('fm-')){
      p.fmKey=key;
      if(catalog.aliases?.[key]!=null)p.portraitID=catalog.aliases[key];
    }
    if(/^\d+$/.test(key)){
      if(s.peaks||s.league==='ratings'||s.source==='FIFAIndex')p.portraitID=key;
      else if(/^espn-/.test(s.id)&&s.league!=='best'&&s.source!=='FM27')p.espnID=key;
    }else if(/^archive-\d+$/.test(key))p.espnID=key.slice(8);
    else if(/^roster-\d+$/.test(key))p.espnID=key.slice(7);
    if(p.portraitID==='215914')p.name="N'Golo Kante";
    return p;
  }
  async function fetchImage(url,ms){
    const deadline=new AbortController(),timer=setTimeout(()=>deadline.abort(),ms);
    try{
      const r=await fetch(url,{signal:deadline.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(r.ok&&/^image\/(png|jpeg|webp|avif)/i.test(r.headers.get('content-type')||'')&&Number(r.headers.get('content-length'))<3500000){
        const blob=await r.blob();
        if(blob.size>=800&&blob.size<3500000)return blob;
      }
    }catch{}finally{clearTimeout(timer)}
    return null;
  }
  async function reference(info){
    const {id,asset,espn,url,key}=info;
    const localPhoto=async()=>{
      if(asset==null)return null;
      try{return await local(asset)}catch{return null}
    };
    // A saved reference still works offline or when an external site is unavailable.
    const archived=await localPhoto();
    if(archived)return {blob:archived,source:'Saved player photo',crop:catalog.crops?.[id]};
    if(!navigator.onLine||!wanted(key))return {};
    if(url){
      const blob=await fetchImage(url,2300);
      if(blob)return {blob,source:catalog.provider};
      if(!wanted(key))return {};
      // Some public photo hosts allow display only. Do not read their pixels.
      const direct=sport==='NHL'?null:await linkedPhoto(url,catalog.provider);
      if(direct)return {direct};
    }
    if(!wanted(key))return {};
    const more=[];
    if(sport==='NBA'&&Number(catalog.league?.[id]))more.push('https://cdn.nba.com/headshots/nba/latest/260x190/'+catalog.league[id]+'.png');

    if(sport==='FIFA'&&/^\d+$/.test(id)){
      const edition=Number(catalog.editions[id]);
      if(edition>=10&&edition<=27)more.push('https://cdn.futwiz.com/assets/img/'+(edition>=24?'fc':'fifa')+edition+'/faces/'+id+'.png');
      more.push('https://ratings-images-prod.pulse.ea.com/FC25/full/player-portraits/p'+id+'.png?padding=0.7');
    }
    if(espn&&/^\d+$/.test(espn))more.push('https://a.espncdn.com/i/headshots/'+(sport==='FIFA'?'soccer':sport.toLowerCase())+'/players/full/'+espn+'.png');
    for(const path of more){
      if(!wanted(key))break;
      const blob=await fetchImage(path,1800);
      if(blob)return {blob,source:new URL(path,document.baseURI).hostname};
      if(sport!=='NHL'&&path.startsWith('https://a.espncdn.com/')&&wanted(key)){
        const direct=await linkedPhoto(path,'ESPN');if(direct)return {direct};
      }
    }
    return {};
  }

  function getEngine(slot){
    clearTimeout(release);
    if(slot.engine)return slot.engine;
    slot.engine=(async()=>{
      modelPromise??=script('model').then(()=>{
        const data=window.PortraitWeights;delete window.PortraitWeights;
        const blob=new Blob([data.ort,'\n;(',portraitWorker.toString(),')()'],{type:'text/javascript'});
        delete data.ort;
        return {data,blob};
      });
      const {data,blob}=await modelPromise;
      const url=URL.createObjectURL(blob);
      const worker=slot.worker=new Worker(url);
      try{
        await new Promise((resolve,reject)=>{
          const limit=setTimeout(()=>reject(Error('Portrait model timed out')),35000);
          worker.onmessage=e=>{clearTimeout(limit);if(e.data.ready)resolve();else reject(Error(e.data.error))};
          worker.onerror=e=>{clearTimeout(limit);reject(Error(e.message))};
          worker.postMessage(data);
        });
      }finally{URL.revokeObjectURL(url)}
      return worker;
    })();
    return slot.engine;
  }
  function unload(slot){slot.worker?.terminate();slot.worker=null;slot.engine=null}
  function infer(engine,job){
    return new Promise((resolve,reject)=>{
      const id=++serial,timer=setTimeout(()=>reject(Error('Portrait generation timed out')),25000);
      engine.onmessage=({data})=>{
        if(data.id!==id)return;
        clearTimeout(timer);
        if(data.error)reject(Error(data.error));else resolve({image:data.image,time:Date.now()});
      };
      engine.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};
      engine.postMessage({id,sport,key:job.info.key,...job.input});
    });
  }
  const wanted=key=>lineup.has(key)||activeCard===key;
  function pump(){
    for(const slot of pool){
      if(slot.busy)continue;
      const available=j=>j?.input&&!j.started&&wanted(j.info.key);
      let next=jobs.get(activeCard);
      if(!available(next))next=[...jobs.values()].find(available);
      if(!next)break;
      next.started=slot.busy=true;
      process(slot,next);
    }
  }
  async function process(slot,next){
    const key=next.info.key;
    try{
      const w=await getEngine(slot);
      if(!wanted(key)){next.finish(null);return}
      const result=await infer(w,next);
      keep(store,key,result,150);
      await disk(key,result);
      next.finish(result);
    }catch(e){
      console.warn('Portrait unavailable:',e.message);
      unload(slot);
      const raw=wanted(key)?await original(next.input.blob,next.input.source):null;
      if(raw)keep(store,key,raw,150);
      next.finish(raw);
    }finally{
      slot.busy=false;pump();
      if(!pool.some(s=>s.busy)){
        clearTimeout(release);
        release=setTimeout(()=>{pool.forEach(unload);modelPromise=null},60000);
      }
    }
  }
  function request(info){
    if(info.tile!=null)return chelseaRequest(info.tile);
    const {key}=info;
    if(store.has(key))return Promise.resolve(store.get(key));
    if(jobs.has(key))return jobs.get(key).promise;
    const job={info};
    job.promise=new Promise(resolve=>job.finish=result=>{if(jobs.get(key)===job)jobs.delete(key);resolve(result)});
    jobs.set(key,job);
    (async()=>{
      const saved=await disk(key);
      if(saved?.image){
        keep(store,key,saved,150);job.finish(saved);return;
      }
      if(!wanted(key)){job.finish(null);return}
      job.input=await reference(info);
      if(job.input.direct){keep(store,key,job.input.direct,150);job.finish(job.input.direct);return}
      if(!job.input.blob){job.finish(null);return}
      if(!wanted(key)){job.finish(null);return}
      pump();
    })().catch(e=>{console.warn('Portrait lookup failed:',e.message);job.finish(null)});
    return job.promise;
  }
  function prime(profiles){
    const infos=profiles.filter(Boolean).map(identify);
    lineup=new Set(infos.map(i=>i.key));
    for(const job of jobs.values())if(!wanted(job.info.key)&&job.input&&!job.started)job.finish(null);
    const players=document.getElementById('players');
    players.classList.remove('preparingFaces');
    preview={start:performance.now(),list:infos.map(request),gate:Promise.resolve(0)};
  }
  // Show the face and name together. In a live round the existing game
  // clock already provides the delays between players.
  function present(element,index,isPreview){
    if(index===0)fitPitch();
    const view=preview;
    if(!view?.list[index])return;
    const players=document.getElementById('players');
    if(index===0)players.classList.add('preparingFaces');
    element.classList.add('waitingForFace');
    view.gate=Promise.all([view.gate,view.list[index]]).then(([prior])=>{
      if(view!==preview||!element.isConnected)return 0;
      if(index===0)players.classList.remove('preparingFaces');
      const now=performance.now(),start=isPreview?Math.max(now,view.start+260*index,prior?prior+165:0):now;
      element.style.animationDelay=Math.max(0,start-now)+'ms';
      element.classList.remove('waitingForFace');
      return start;
    });
  }

  const players=document.getElementById('players');
  function fitPitch(){
    if(!players.children.length)return;
    const w=players.clientWidth,h=players.clientHeight;
    if(!w||!h)return;
    const slots=Array.from(players.children,el=>{
      const label=el.querySelector('.playerName');
      return {el,x:parseFloat(el.style.left)*w/100,y:parseFloat(el.style.top)*h/100,
        labelWidth:label.offsetWidth,labelHeight:label.offsetHeight,above:[],flanks:[],depth:1};
    }).sort((a,b)=>a.y-b.y);

    // Size photos from the actual pitch and the space between teammates.
    const aspect=.76,edge=3,gap=5,overlap=.12;
    let maxWidth=h*.18*aspect;
    for(const [i,a] of slots.entries()){
      maxWidth=Math.min(maxWidth,2*(Math.min(a.x,w-a.x)-edge));
      for(const b of slots.slice(0,i)){
        if(a.y-b.y<h*.095){
          const clearance=a.el.dataset.midfieldOffset||b.el.dataset.midfieldOffset?3:gap;
          maxWidth=Math.min(maxWidth,Math.abs(a.x-b.x)-clearance);
        }
      }
    }
    // A flat trio shares the space needed by both wingers and the back line.
    // Otherwise the middle CM can look like an attacking midfielder.
    const cms=slots.filter(a=>a.el.dataset.role==='CM');
    const flat=cms.length===3&&cms.every(a=>a.y===cms[0].y)&&!slots.some(a=>a.el.dataset.role==='DM');
    // Keep the holding player behind both CMs even when a winger pushes one down.
    let drop=0;
    for(const [i,a] of slots.entries()){
      for(const b of slots.slice(0,i)){
        if(a.y-b.y<h*.095){
          if(a.el.dataset.role==='DM'&&Math.abs(a.x-w/2)<1&&b.el.dataset.role==='CM'){
            a.flanks.push(b);
            a.depth=Math.max(a.depth,b.depth);
            drop=Math.max(drop,a.y-b.y);
          }
          continue;
        }
        const reach=(Math.max(maxWidth,a.labelWidth)+Math.max(maxWidth,b.labelWidth))/2;
        const sharedRow=flat&&(cms.includes(a)||cms.includes(b));
        if(!sharedRow&&Math.abs(a.x-b.x)>reach+gap)continue;
        a.above.push(b);
        a.depth=Math.max(a.depth,b.depth+1);
      }
    }
    const rows=Math.max(...slots.map(a=>a.depth));
    const available=(h-2*edge+gap-drop)/rows-gap-Math.max(...slots.map(a=>a.labelHeight));
    const height=Math.max(1,Math.min(maxWidth/aspect,available/(1-overlap)));
    players.style.setProperty('--photo-w',height*aspect+'px');
    players.style.setProperty('--photo-h',height+'px');
    players.style.setProperty('--photo-overlap',height*overlap+'px');

    // Leave the formation anchors in place wherever the larger portraits fit.
    for(const a of slots){
      a.half=(height*(1-overlap)+a.labelHeight)/2;
      a.center=Math.max(a.y,a.half+edge);
      for(const b of a.above)a.center=Math.max(a.center,b.center+b.half+a.half+gap);
      for(const b of a.flanks)a.center=Math.max(a.center,b.center+drop);
    }
    for(const a of slots.reverse()){
      a.center=Math.min(a.center,h-a.half-edge);
      for(const b of a.above)b.center=Math.min(b.center,a.center-b.half-a.half-gap);
      for(const b of a.flanks)b.center=Math.min(b.center,a.center-drop);
      a.el.style.setProperty('--photo-offset',(a.center-a.y)+'px');
    }
  }
  window.addEventListener('resize',fitPitch);
  function mount(svg,p,label){
    if(!svg)return;
    if(!p)p={name:svg.closest('[aria-label]')?.getAttribute('aria-label')||sport};
    const info=identify(p),holder=svg.parentElement;
    request(info).then(photo=>{
      if(!svg.isConnected)return;
      const frame=document.createElement('span'),image=new Image(),badge=document.createElement('span');
      frame.className='lineupPhoto';frame.dataset.player=info.key;
      // One frame size and one badge for both the lineup and the card view.
      function fill(result){
        const pic=result||crest(p);
        frame.dataset.source=pic.initials?'Player initials':pic.plain?pic.source:pic.tile!=null?'generated':'enhanced';
        image.alt=pic.initials?'Initials for '+p.name:'';image.draggable=false;
        image.onerror=pic.initials?null:()=>{store.delete(info.key);fill(null)};
        placePortrait(image,pic);
      }
      fill(photo);frame.append(image);
      if(label!=null&&label!==''){
        badge.className='photoTag';badge.textContent=label;frame.append(badge);
      }
      svg.before(frame);holder.classList.add('hasPortrait');
    });
  }

  function showCard(p){
    const card=document.getElementById('playerCard'),shirt=card.querySelector('.profileShirt');
    let box=card.querySelector('.portraitPair');
    if(!box){
      box=document.createElement('div');box.className='portraitPair';shirt.before(box);
      box.innerHTML='<figure class="portraitPhoto"><span><img alt="" hidden></span><figcaption aria-live="polite">Drawing…</figcaption></figure>';
      box.append(shirt);
      card.addEventListener('close',()=>{if(!card.open)activeCard=''});
    }
    const info=identify(p),img=box.querySelector('img'),caption=box.querySelector('figcaption');
    activeCard=info.key;img.hidden=true;img.onerror=null;img.removeAttribute('src');
    box.dataset.status='working';caption.hidden=false;caption.textContent='Loading…';caption.title='';
    request(info).then(result=>{
      if(info.key!==activeCard||!card.open)return;
      function fill(value){
        if(info.key!==activeCard||!card.open)return;
        const pic=value||crest(p);
        img.alt=(pic.initials?'Initials for ':'Portrait of ')+p.name;
        img.onerror=pic.initials?null:()=>{store.delete(info.key);fill(null)};
        placePortrait(img,pic);img.hidden=false;
        box.dataset.status=pic.initials?'initials':pic.plain?'photo':'generated';
        caption.textContent=pic.initials?'Initials':pic.plain?'Photo':'';
        caption.hidden=!caption.textContent;
        caption.title=caption.hidden?'':pic.source||'';
      }
      fill(result);
    });
  }
  return {prime,present,mount,showCard,football,fitPitch};
})();
