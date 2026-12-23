(()=>{
const cfg=window.sportBrowser;
const trigger=document.getElementById(cfg.trigger);
cfg.onlineSearch=true;
window.SquadBrowser.mount(cfg);
if(cfg.music){
 const music=new Audio('kickoff.mp3');music.volume=.42;music.loop=true;
 const b=document.createElement('button');b.className='sMusic';trigger.before(b);
 const sync=()=>{b.textContent=music.muted?'♫ ×':'♫';b.title=music.muted?'Enable music':'Mute music';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(!music.muted))};
 b.onclick=()=>{music.muted=!music.muted;sync();if(!music.muted&&cfg.playing())music.play().catch(()=>{})};sync();
 window.track=action=>{if(action==='start'||action==='stop')music.currentTime=0;if(action==='start'||action==='resume')music.play().catch(()=>{});else music.pause()};
}
})();


