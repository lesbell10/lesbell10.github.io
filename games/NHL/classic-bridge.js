// The embedded document is a squad browser. All games start in the main menu.
(() => {
  if(window.parent===window){location.replace('index.html');return}
  const flags=new URLSearchParams(location.hash.slice(1));
  const music=document.querySelector('.sMusic');
  if(flags.get('muted')==='1')music.click();
  music.addEventListener('click',()=>{
    parent.postMessage({topic:'quiz-state',muted:music.getAttribute('aria-pressed')==='false'},'*');
  });

  document.querySelector('h1').textContent='NHL LINEUPS';
  document.querySelector('.eyebrow').textContent='TEAM ARCHIVE';
  for(const el of document.querySelectorAll('#show,#random,#pause,#stop,.record05')){
    el.inert=true;
    el.onclick=null;
    el.style.display='none';
  }
  document.getElementById('seeRoster').style.marginTop='4.1svh';

  const picker=document.getElementById('browseSports');
  picker.addEventListener('close',()=>{
    if(!window.sportBrowser.isPreview())parent.postMessage({topic:'squads-home'},'*');
  });
  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.target.id==='pitchYear'||document.querySelector('dialog[open]'))return;
    event.preventDefault();
    event.stopPropagation();
    window.browseTeams();
  },true);
  window.browseTeams();
})();
