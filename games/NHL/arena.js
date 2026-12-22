function paintArena(){
 const c=document.getElementById('arena'),ctx=c.getContext('2d');
 const w=c.width=innerWidth,h=c.height=innerHeight;
 let seed=1257;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 function glow(x,y,r,color){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)}
 ctx.fillStyle='#020a18';ctx.fillRect(0,0,w,h);
 glow(w/2,h*.48,Math.max(w*.66,h*.75),'#104f86');
 const curve=x=>h*(.29-.49*(x/w-.5)**2);
 for(let i=0;i<4;i++){
  for(let x=0;x<w;x+=2){
   let y=curve(x)+h*.117*i;
   ctx.fillStyle=['#0a2547','#103d69','#116196','#224973'][i];ctx.fillRect(x,y,2,6);
   ctx.fillStyle='#6bd5ff99';ctx.fillRect(x,y+1,2,1);
   for(let j=0;j<13;j++){
    ctx.fillStyle=rnd()>.97?'#bbecff99':'rgba(66,143,219,'+rnd()*.33+')';
    ctx.fillRect(x+rnd()*3,y+8+rnd()*h*.093,1+rnd()*2,1+rnd()*2)
   }
  }
 }
 for(let t of [.035,.125,.215,.785,.875,.965]){
  const x=t*w,y=curve(x)-15;
  glow(x,y,w*.112,'#036cff94');glow(x,y,w*.056,'#55ceff');
  ctx.save();ctx.translate(x,y);ctx.rotate((.5-t)*.5);
  ctx.shadowColor='#78eaff';ctx.shadowBlur=11;ctx.fillStyle='white';
  for(let i=-4;i<=4;i++)for(let j=0;j<2;j++)ctx.fillRect(i*w*.007,j*6,w*.005,4);ctx.restore();
  const g=ctx.createLinearGradient(x,y,x,h*.85);g.addColorStop(0,'#56beff33');g.addColorStop(1,'#298efe00');
  ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(w*.5,h*.85);ctx.lineTo(x,h*.85);ctx.fill();
 }
 let g=ctx.createLinearGradient(0,h*.27,0,h*.89);g.addColorStop(0,'#00102a26');g.addColorStop(1,'#020918');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 for(let i=0;i<w*.55;i++){ctx.fillStyle='rgba(197,237,255,'+rnd()*.47+')';ctx.beginPath();ctx.arc(rnd()*w,rnd()*h,rnd()*1.4,0,Math.PI*2);ctx.fill()}
}
paintArena();window.addEventListener('resize',paintArena);
