// Draw the full court and header ornaments in local, resolution-independent coordinates.
(() => {
  const seed = n => () => ((n = Math.imul(1664525,n)+1013904223 >>> 0) / 4294967296);
  const get = id => document.getElementById(id);
  const gold=['#9b5122','#ec983d','#ffedb1','#fff6dc','#f6be6a','#a9561c'];
  function gradient(c,x,y,X,Y,colors){
    const paint=c.createLinearGradient(x,y,X,Y);
    colors.forEach((col,i)=>paint.addColorStop(i/(colors.length-1),col));
    return paint;
  }
  function line(c,d,color,size) {
    c.strokeStyle=color;c.lineWidth=size;c.stroke(new Path2D(d));
  }
  function ball(c) {
    c.scale(1/100,1/100);
    const fill=c.createRadialGradient(32,23,2,42,34,58);
    fill.addColorStop(0,'#ffbc4c');fill.addColorStop(.48,'#ff8817');fill.addColorStop(1,'#9e3007');
    c.beginPath();c.arc(50,50,47,0,2*Math.PI);c.fillStyle=fill;c.fill();
    c.save();c.clip();c.translate(50,50);c.rotate(.47);
    line(c,'M-48 0H48M0 -48V48M-32 -40C-16 -21 -16 21 -32 40M32 -40C16 -21 16 21 32 40','#21101a',3.2);
    line(c,'M-41 -14Q-35 -35 -13 -41','#ffd886b0',1.4);c.restore();
  }
  function hardwood(c,w,h){
    const ratio=(h/1000)/(w/720);
    c.scale(1/720,1/1000);
    const random=seed(90212);
    const path=new Path2D('M92 9H628Q649 9 651 31L709 951Q711 977 689 977H31Q9 977 11 951L69 31Q71 9 92 9Z');
    const foil=gradient(c,0,0,720,0,gold);
    c.lineJoin='round';
    for(const [offset,edge,size] of [[15,'#ad4713',5],[11,'#1a2638',9],[6,'#f79033',8],[2,'#25130a',12],[0,foil,9],[0,'#ffedbc',3]]){
      c.save();c.translate(0,offset);c.fillStyle='#352319';c.fill(path);
      c.strokeStyle=edge;c.lineWidth=size;c.stroke(path);c.restore();
    }
    // The sidelines converge gently toward the far basket.
    const p=(x,y)=>[360+(x-.5)*(540+114*y),22+930*y];
    const shape=(pts,fill,outline,size=2.8)=>{
      c.beginPath();
      for(const [x,y] of pts)c.lineTo(...p(x,y));
      if(fill){c.closePath();c.fillStyle=fill;c.fill()}
      if(outline){c.lineWidth=size;c.strokeStyle=outline;c.stroke()}
    };
    const rect=(x,y,X,Y,color,stroke,size)=>shape([[x,y],[X,y],[X,Y],[x,Y],[x,y]],color,stroke,size);
    c.save();c.clip(path);
    const woods=['#d99f5f','#cb9353','#d29b5c','#dba462','#d69a58','#ce9453','#d9a365','#d8a05f'];
    c.fillStyle=woods[0];c.fill(path);
    for(let col=-3;col<27;col++){
      let y=-.5+random()*.35;
      const x=col/24;
      while(y<1.08){
        const stop=y+.18+random()*.36;
        rect(x,y,x+1/24,stop,woods[Math.floor(random()*woods.length)],'#874e2015',.85);
        for(let m=0;m<49;m++){
          const grain=x+random()/24,sy=y+random()*(stop-y);
          shape([[grain,sy],[grain+.00045,Math.min(stop,sy+random()*.18)]],null,m%3?'#8d54210e':'#fff1cc21',.4+random());
        }
        y=stop;
      }
    }
    c.fillStyle=gradient(c,0,0,0,980,['#ffce8130','#ffddb11a','#81522236']);
    c.fillRect(0,0,720,1000);
    const white='#fff5d3',navy='#0c243b';
    const arc=(x,y,rx,ry,a,b)=>Array.from({length:101},(_,i)=>{
      const t=a+(b-a)*i/100;
      return [x+Math.cos(t)*rx,y+Math.sin(t)*ry];
    });
    rect(0,0,1,1,null,white,3.3);
    shape([[0,.453],[1,.453]],null,white,2.9);
    for(const lower of [false,true]){
      const orient=arr=>arr.map(([x,y])=>[x,lower?1-y:y]);
      const mark=(points,size=2.7)=>shape(orient(points),null,white,size);
      shape(orient([[.35,0],[.65,0],[.65,.185],[.35,.185],[.35,0]]),navy,white,2.3);
      mark([[.064,0],...arc(.5,.081,.436,lower?.329:.245,Math.PI,0),[.936,0]],3);
      mark([[.436,.03],[.564,.03]],3.8);
      mark(arc(.5,.045,.089,.052,0,Math.PI),2.6);
      c.save();c.setLineDash([10,9]);mark(arc(.5,.185,.112,.068,Math.PI,Math.PI*2));c.restore();
      mark(arc(.5,.185,.11,.068,0,Math.PI),1.6);
      const [x,y]=p(.5,lower?.94:.06);
      c.beginPath();c.ellipse(x,y,10.6*ratio,11.4,0,0,Math.PI*2);
      c.strokeStyle='#ff9837';c.lineWidth=4.2;c.stroke();
    }
    c.restore();
    const [cx,cy]=p(.5,.453);
    c.beginPath();c.ellipse(cx,cy,Math.min(78,64*ratio),66,0,0,2*Math.PI);
    c.fillStyle='#0d2039';c.fill();c.strokeStyle='#fff7e6';c.lineWidth=2.4;c.stroke();
    c.save();c.translate(cx,cy);c.scale(Math.min(1.22,ratio),1);
    c.textAlign='center';c.textBaseline='middle';c.fillStyle='#ffe8a8';
    c.font='400 43px Anton,Impact,sans-serif';c.fillText('NBA',0,3);c.restore();
    // Gold reflections along the outside rails.
    for(const [x,y] of [[56,215],[692,657],[28,722],[652,94],[695,923]]){
      const light=c.createRadialGradient(x,y,0,x,y,22);
      light.addColorStop(0,'#ffefc5');light.addColorStop(.24,'#ff8a2778');light.addColorStop(1,'#ff6d0000');
      c.fillStyle=light;c.fillRect(x-22,y-22,44,44);
      c.fillStyle='#fffbddbc';c.fillRect(x-10,y,20,1);c.fillRect(x,y-11,1,22);
    }
  }
  function paint(canvas) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const scale=Math.max(2,Math.min(3,devicePixelRatio));
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    const c=canvas.getContext('2d');
    c.scale(canvas.width,canvas.height);
    if(canvas.id==='court')hardwood(c,w,h);
    else ball(c);
  }
  const observer=new ResizeObserver(entries=>entries.forEach(entry=>paint(entry.target)));
  for(const canvas of document.querySelectorAll('#court,#leftBall,#rightBall')) observer.observe(canvas);
  document.fonts.ready.then(()=>paint(get('court')));
})();
