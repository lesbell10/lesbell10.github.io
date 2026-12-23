'use strict';
(() => {
  const hoops=c=>c.sport==='NBA', ice=c=>c.sport==='NHL';
  const total=c=>hoops(c)?15:10;
  const names=['Left corner','Left wing','Top of the arc','Right wing','Right corner'];
  const goal=c=>(hoops(c)?[7,10,13]:[5,7,9])[c.difficulty];
  const pickNames=c=>hoops(c)?['PG','SG','SF']:ice(c)?['LW','C','RW']:['LW','ST','RW','FW','AM'];
  function start(c){
    const pool=c.players.filter(p=>pickNames(c).includes(p.pos)&&p.pic).sort((a,b)=>b.ovr-a.ovr);
    const ids=new Set(),stars=c.shuffle(pool.filter(p=>!ids.has(p.id)&&ids.add(p.id)).slice(0,24)).slice(0,3);
    return {stars,phase:'pick',star:null,history:[],score:0,streak:0,best:0,made:0,focus:3,spot:0};
  }
  function prepare(c){
    const s=c.state;
    s.phase='aim';s.slow=false;s.spot=Math.floor(s.history.length/3);
    s.offset=c.rng()>.5?1:-1;s.drift=c.rng()>.5?1:-1;
    s.keeper=c.rng()*Math.PI*2;s.wind=hoops(c)?c.pick([-1,0,1])*[12,19,26][c.difficulty]:0;
    s.bonus=hoops(c)?(s.history.length%3===2):s.history.length>7;
    s.x=null;s.y=null;s.guard=null;
  }
  function act(c,action,val){
    const s=c.state,b=hoops(c),h=ice(c);
    if(s.phase==='pick'&&action==='shooter'&&s.stars[val]){
      s.star=s.stars[val];prepare(c);return;
    }
    if(s.phase==='aim'&&action==='slow'&&s.focus>0&&!s.slow){s.slow=true;s.focus--;return}
    if(action==='lock'&&s.phase==='aim'&&Number.isFinite(val.x)){
      s.x=val.x;s.keeper=val.phase;s.phase='power';return;
    }
    if(action==='fire'&&s.phase==='power'){
      const {y,guard}=val;
      if(!Number.isFinite(y)||!Number.isFinite(guard))return;
      s.y=y;s.guard=guard;
      const dx=Math.abs(s.x+s.wind-400),dy=Math.abs(s.y-215);
      const reach=[43,56,69][c.difficulty]+(h?9:0);
      const inside=b?dx<=34&&dy<=26:dx<=(h?178:224)&&s.y>=137&&s.y<=(h?289:280);
      const fiveHole=h&&Math.abs(s.x-guard)<18&&s.y>=257&&s.y<=289;
      const saved=!b&&!fiveHole&&Math.abs(s.x-guard)<=reach&&s.y>=(h?151:161);
      const hit=inside&&!saved;
      const perfect=hit&&(fiveHole||(b?dx<=13&&dy<=12:dx>(h?121:156)&&s.y<(h?195:188)));
      s.streak=hit?s.streak+1:0;s.best=Math.max(s.streak,s.best);
      if(hit)s.made++;
      const award=hit?(s.bonus?2:1):0;
      const points=award*100+(perfect?75:0)+Math.max(0,s.streak-1)*15;
      s.score+=points;
      const text=fiveHole?'Five-hole':perfect?(b?'Swish':'Top corner'):hit?(b?'Bucket':'Goal'):!inside?(b?(dx>34?'Off line':s.y<215?'Too strong':'Too short'):s.y<137?'Over the bar':s.y>(h?289:280)?'Too low':'Wide'):'Saved';
      s.history.push({award,points,text,perfect});
      s.phase='flight';return;
    }
    if(action==='land'&&s.phase==='flight'){
      s.phase='review';c.tone?.(s.history.at(-1).award?835:196);return;
    }
    if(s.phase==='review'&&action==='next'){
      if(s.history.length===total(c)){
        const count=s.history.reduce((a,x)=>a+x.award,0);
        c.finish(s.score,count>=goal(c),`${s.star.name} made ${s.made} of ${total(c)} shots. ${count} / ${goal(c)} target marks. Best streak of ${s.best}.`);
      }else prepare(c);
    }
  }
  const tips=(c,s)=>{
    if(s.phase==='review')return s.history.at(-1).award?'Keep the streak going for extra points.':'Adjust your timing on the next shot.';
    if(s.phase==='flight')return 'Shot in flight…';
    if(s.phase==='aim')return hoops(c)?'Lock the marker inside the green zone. The arrow shows drift.':ice(c)?'Avoid the pads or shoot through the green five-hole for a bonus.':'Aim inside either post. The striped keeper can save your shot.';
    return hoops(c)?'Release in the green zone. Aim for its center for a swish.':'Shoot inside the green band. Hit an upper corner for a bonus.';
  };
  function render(c){
    const s=c.state,b=hoops(c);
    if(s.phase==='pick')return `<div class="panel shot-pick"><p class="eyebrow">Choose your shooter</p>
      <h2>${b?'Five spots. Fifteen shots.':'Ten shots. One target.'}</h2>
      <p>Earn ${goal(c)} marks. ${b?'The last ball at each spot counts double.':'Your final two shots count double.'} A higher rating slows the timing meter.</p>
      <div class="shot-choices">${s.stars.map((p,i)=>`<button data-act="shooter" data-val="${i}">${c.face(p)}
      <span><small>${p.pos} &nbsp; / &nbsp; ${p.ovr} OVR</small><strong>${c.esc(p.name)}</strong><span>${c.esc(p.team)} · ${p.era}</span></span>${c.icon('arrow')}</button>`).join('')}</div></div>`;
    const ready=s.phase==='review',flight=s.phase==='flight',aim=s.phase==='aim',done=ready||flight;
    const last=s.history.at(-1),count=s.history.reduce((a,x)=>a+x.award,0);
    const button=ready?(s.history.length===total(c)?'See results':'Next shot'):flight?'In flight':aim?'Lock aim':'Shoot';
    return `<div class="shot-game">
    <section class="shot-court panel"><div class="shot-hud">
      <div><span>Shot</span><b>${s.history.length+(done?0:1)} / ${total(c)}</b></div>
      <div><span>Marks</span><b>${count} / ${goal(c)}</b></div>
      <div><span>Streak</span><b>${s.streak}</b></div><div><span>Score</span><b>${s.score}</b></div>
    </div><div class="shot-visual"><canvas aria-label="Aim and shot timing. Press Space or use the action button." width="1200" height="750"></canvas>
    ${ready?`<div class="shot-result ${last.award?'made':''}" role="status">${last.text} <b>+${last.points}</b></div>`:''}</div>
    <div class="shot-history" aria-label="Shot history">${Array.from({length:total(c)},(_,i)=>{
      const item=s.history[i],bonus=b?i%3===2:i>=8;
      return `<span class="${item&&!flight||i<s.history.length-1?item.award?'good':'bad':i===s.history.length-(flight?1:0)?'current':''}">${item&&(!flight||i<s.history.length-1)?item.award||'×':bonus?'2':'·'}</span>`;
    }).join('')}</div></section>
    <aside class="panel shot-console">
    <div class="shooter">${c.face(s.star)}<div><strong>${c.esc(s.star.name)}</strong><small>${s.star.pos} · ${s.star.ovr} OVR</small></div></div>
    <div class="shot-info"><span class="eyebrow">${b?names[s.spot]:ice(c)?'Breakaway':'Penalty spot'}${s.bonus?' · Double':''}</span>
    <h2>${ready?last.text:flight?'In flight':aim?'01 / Aim':'02 / Power'}</h2>
    <p>${tips(c,s)}</p></div>
    <div class="shot-controls"><button class="btn primary" id="release" ${flight?'disabled':''}>${button} ${c.icon('arrow')}</button>
    <button class="btn" data-act="slow" ${!aim||!s.focus||s.slow?'disabled':''}>${s.slow?'Focus active':'Slow motion · '+s.focus}</button></div>
    <small class="shot-keys">Space or tap the arena to play. ${b?'Last shot at every spot':'Last two shots'} = 2 marks.</small></aside>
    </div>`;
  }
  function after(c,root){
    const canvas=root.querySelector('canvas');
    if(!canvas)return;
    const g=canvas.getContext('2d'),s=c.state,b=hoops(c),h=ice(c),aim=s.phase==='aim',flight=s.phase==='flight',review=s.phase==='review';
    g.scale(1.5,1.5);
    const speed=[.78,1,1.25][c.difficulty]*(s.slow?.48:1)*(1+(92-s.star.ovr)*.016)*(1+.013*s.history.length);
    let t=0,raf,previous=performance.now(),x,y,guard,phase,closed=false;
    function line(x1,y1,x2,y2,color,w=2){
      g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.lineWidth=w;g.strokeStyle=color;g.stroke();
    }
    function rect(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h)}
    function oval(x,y,rx,ry,color,stroke=0){
      g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);
      if(stroke){g.strokeStyle=color;g.lineWidth=stroke;g.stroke()}else{g.fillStyle=color;g.fill()}
    }
    function text(label,x,y,size=20,color='#fff'){
      g.fillStyle=color;g.font='bold '+size+'px Arial';g.textAlign='center';g.fillText(label,x,y);
    }
    const ground=(x1,y1,x2,y2,a,z)=>{
      const grad=g.createLinearGradient(x1,y1,x2,y2);grad.addColorStop(0,a);grad.addColorStop(1,z);return grad;
    };
    function backdrop(){
      rect(0,0,800,500,ground(0,0,0,260,'#060e20','#29496c'));
      for(let side of [-1,1]){
        const lx=400+side*272;
        g.shadowBlur=23;g.shadowColor='#c0ebff';
        for(let i=-3;i<=3;i++)rect(lx+i*17,28+side*i*2,13,9,'#e3f9ff');
        g.shadowBlur=0;
      }
      for(let r=0;r<12;r++)for(let i=0;i<90;i++)rect(9*i+(r%2)*4,57+r*13,5,6,['#85cafa62','#e4c58282','#5278b85a','#070e225e','#f4faff57'][(r*15+i*13+r*i*7)%5]);
      rect(0,216,800,41,'#0d2444');
      for(let x=80;x<800;x+=160)text('LINEUPS10',x,242,17,'#aac5f4');
      rect(0,253,800,4,h?'#ec443a':b?'#ffae46':'#abf784');
      rect(0,257,800,243,ground(0,257,0,500,...(h?['#ade0f3','#e6f8ff']:b?['#c88b50','#804323']:['#267b56','#0d4238'])));
      for(let i=0;i<9;i++){
        const yy=257+243*(i/9)**1.7;
        rect(0,yy,800,243*(((i+1)/9)**1.7-(i/9)**1.7),i%2?'#ffffff09':'#00103009');
        if(b)line(0,yy,800,yy,'#703c2866',1);
      }
      if(b){
        for(let i=-11;i<=11;i++)line(400+i*34,257,400+i*69,500,'#45220f6b',1.5);
        line(314,257,210,450,'#ffe3be',4);line(486,257,590,450,'#ffe3be',4);
        oval(400,450,190,50,'#ffe3be',4);
        rect(386,98,28,171,'#142842');
        rect(274,61,252,152,'#d4f1ff');rect(282,69,236,136,'#456a87');
        rect(340,135,120,72,'#e3f4ff');rect(346,141,108,66,'#284564');
        for(let i=0;i<=10;i++){
          line(346+10.8*i,215,375+5*i,288,'#ffffffbe',2);
          if(i%2===0)line(346+10.8*i,215,425-5*i,288,'#ffffffa0',1.7);
        }
        oval(400,215,54,10,'#f56227',8);
      }else{
        const w=h?190:236;
        if(h){oval(400,299,240,65,'#48aad779');oval(400,299,240,65,'#3896c8',4);line(0,299,800,299,'#dd4656',4)}
        else{line(0,291,800,291,'#ffffffe0',3);line(131,291,22,479,'#ffffffe0',3);line(669,291,778,479,'#ffffffe0',3);line(22,479,778,479,'#ffffffe0',3)}
        rect(400-w,124,2*w,h?175:167,'#04162d99');
        for(let y=126;y<293;y+=14)line(400-w,y,400+w,y,'#eefbff55',1);
        for(let x=400-w;x<401+w;x+=14)line(x,124,x,h?299:291,'#eefbff55',1);
        for(let side of [-1,1]){
          const edge=400+w*side;
          line(edge,123,edge,h?300:292,h?'#eb3442':'white',10);
          rect(side<0?edge+9:edge-81,132,72,52,'#ffe7773b');
          text('+75',edge-45*side,164,20,'#ffeb86');
        }
        line(395-w,124,405+w,124,h?'#eb3442':'white',10);
      }
    }
    function drawBall(px,py,size){
      g.save();g.translate(px,py);g.rotate(h?0:-t*3);
      if(h){
        oval(0,5,size,size*.55,'#000815');oval(0,0,size,size*.53,'#2d4053');
        oval(0,0,size*.69,size*.37,'#91afcc',2);
      }else{
        const gradient=g.createRadialGradient(-size*.4,-size*.6,1,0,0,size);
        gradient.addColorStop(0,b?'#ffca67':'#fff');gradient.addColorStop(.7,b?'#ec7429':'#d9f0ff');gradient.addColorStop(1,b?'#882d09':'#667e9b');
        oval(0,0,size,size,gradient);
        if(b){
          line(0,-size,0,size,'#482010',2);line(-size,0,size,0,'#482010',2);
          for(const k of [-1,1]){
            g.beginPath();g.moveTo(-size*.72,k*size*.7);g.quadraticCurveTo(0,k*size*.08,size*.72,k*size*.7);g.stroke();
          }
        }else{
          for(let j=0;j<5;j++){
            const a=j*2*Math.PI/5;
            g.save();g.rotate(a);
            line(0,0,size*.82,0,'#192b41',Math.max(1,size*.048));
            g.fillStyle='#0e1b2e';g.beginPath();
            for(const [u,v] of [[.65,0],[.8,-.28],[.95,-.2],[.99,.08],[.82,.27]])g.lineTo(size*u,size*v);
            g.closePath();g.fill();g.restore();
          }
          g.beginPath();
          for(let j=0;j<5;j++)g.lineTo(size*.38*Math.cos(j*2*Math.PI/5),size*.38*Math.sin(j*2*Math.PI/5));
          g.closePath();g.fillStyle='#10213a';g.fill();
        }
      }
      g.restore();
    }
    // Draw the fixed arena once per phase. Only moving objects are painted each frame.
    backdrop();
    const still=document.createElement('canvas');
    still.width=canvas.width;still.height=canvas.height;still.getContext('2d').drawImage(canvas,0,0);
    const input=root.querySelector('#release');
    function tick(now){
      if(closed)return;
      const delta=Math.max(0,Math.min(60,now-previous))*.001;previous=now;
      if(c.paused()){raf=requestAnimationFrame(tick);return}
      t+=delta;
      const elapsed=t*speed;
      g.drawImage(still,0,0,800,500);
      x=aim?400+s.offset*(b?205:h?241:298)*Math.sin(elapsed*(h?2.05:1.69)-1.4):s.x;
      y=aim?215:s.phase==='power'?215+125*s.drift*Math.cos(elapsed*(b?2.1:2.38)):s.y;
      phase=s.keeper+elapsed*(h?2.75:2.2);
      guard=s.guard??400+(h?113:154)*Math.sin(phase);
      if(!b){
        const w=[43,56,69][c.difficulty]+(h?9:0),top=h?151:161;
        const base=h?296:287;
        oval(guard,base+3,w+8,7,'#07132744');
        rect(guard-w,top,w*2,base-top,ground(guard-w,top,guard+w,base,'#f54c56','#830f3f'));
        g.save();g.beginPath();g.rect(guard-w,top,w*2,base-top);g.clip();
        for(let i=-6;i<7;i++)line(guard+22*i,top,guard+22*i+65,base,'#ff87913b',8);
        g.restore();
        rect(guard-w,top,w*2,4,'#ffccc8');
        if(h){
          for(const side of [-1,1]){
            const x0=side<0?guard-w+4:guard+21;
            rect(x0,239,w-25,55,'#e8f1ff');
            for(let j=0;j<3;j++)rect(x0,245+12*j,w-25,5,'#aaadc5');
          }
          rect(guard-18,257,36,34,'#59fac3');
          text('+75',guard,280,15,'#082540');
          oval(guard,201,28,27,'#10243e');oval(guard,201,23,22,'#d2ebf8');
          for(const side of [-1,1])oval(guard+9*side,198,7,5,'#12243f');
          for(let j=-1;j<=1;j++)line(guard+j*7,207,guard+j*7,217,'#12243f',3);
        }else{
          for(const side of [-1,1]){
            const glove=guard+side*(w-15);
            rect(glove-9,218,18,9,'#132f50');rect(glove-11,194,22,24,'#e7faff');
            for(let j=0;j<4;j++)line(glove-8+j*5,196,glove-8+j*5,184+(j-1)**2,'#f6faff',4);
            line(glove-side*8,208,glove-side*15,198,'#fff',6);
          }
          text('1',guard,249,36);
        }
      }
      const sx=b?[112,245,400,555,688][s.spot]:400;
      const z=review?1:flight?Math.min(1,t/.64):0;
      const arc=b?115:h?12:52;
      const px=sx+((x+s.wind)-sx)*z,py=434+(y-434)*z-4*arc*z*(1-z);
      oval(px,466-166*z,39-22*z,9-4*z,'#020e245e');
      if(!flight&&!review){
        const left=b?366-s.wind:h?222:176,right=b?434-s.wind:h?578:624;
        rect(65,76,670,15,'#061627');
        rect(left,76,right-left,15,'#52efae');
        if(b)text(s.wind?'DRIFT  '+(s.wind>0?'→':'←'):'NO DRIFT',400,40,20);
        rect(x-4,68,8,31,'#fff');
        if(!aim){
          rect(735,90,18,250,'#061627');rect(735,b?189:137,18,b?52:h?152:143,'#52efae');
          rect(727,y-3,34,6,'white');
        }
        g.setLineDash([7,8]);line(sx,424,x+s.wind,y,'#ffffffc4',2);g.setLineDash([]);
        oval(x+s.wind,y,15,15,'#091128aa',6);oval(x+s.wind,y,15,15,'white',3);
        line(x+s.wind-22,y,x+s.wind+22,y,'white',2);line(x+s.wind,y-22,x+s.wind,y+22,'white',2);
      }
      drawBall(px,py,(b?35:h?33:31)*(1-z*.56));
      if(flight&&z===1){c.dispatch('land');return}
      if(!review)raf=requestAnimationFrame(tick);
    }
    function fire(){
      if(closed||c.paused()||flight)return;
      if(review)c.dispatch('next');
      else if(aim)c.dispatch('lock',{x,phase});
      else c.dispatch('fire',{y,guard});
    }
    function keyboard(event){
      if(event.code!=='Space'||event.altKey||event.ctrlKey||c.paused())return;
      if(event.target.closest('button,a,input')&&event.target!==input)return;
      event.preventDefault();if(!event.repeat)fire();
    }
    input.onclick=fire;canvas.onclick=fire;
    document.addEventListener('keydown',keyboard);
    tick(previous);
    return ()=>{closed=true;cancelAnimationFrame(raf);document.removeEventListener('keydown',keyboard)};
  }
  function help(c){
    return [
      'Pick a shooter. Aim and power move automatically. Use Space, tap the arena or press the action button once for each step. Opening Help pauses the action.',
      hoops(c)?'Follow the green band for horizontal aim. The wind shifts the crosshair. Release at rim height in the green section of the vertical meter.':
      'Lock your horizontal aim inside the posts, then shoot while the vertical meter is green. The striped blocker stops low shots. Shoot high or away from the blocker.',
      'Use slow motion before locking aim. You have three charges. Each new shot is slightly faster.',
      'Each hit adds one mark and 100 points. '+(hoops(c)?'Every third shot counts double. A swish':'The last two shots count double. A top corner'+(ice(c)?' or a shot through the green five-hole':''))+' earns 75 extra points. Each consecutive make adds a 15-point streak bonus.',
      'Collect '+goal(c)+' marks to win. The next shot is saved after each release.'
    ];
  }
  window.Arcade.register('shots',{start,render,act,after,help});
})();
