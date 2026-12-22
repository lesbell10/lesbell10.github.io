'use strict';
// The reveal sequence is independent of lineup selection and field coordinates.
const RevealOrder = (() => {
  const season = year => year+'-'+String(+year+1).slice(-2);
  function rating(year, period, read) {
    const exact = read(year);
    if (Number.isFinite(exact) && exact > 0) return {ovr:exact,year};
    if (period==='2026-27' || !period || year==='all') return null;
    // A different edition qualifies only inside this period and on the same team.
    const [start,end] = period==='all' ? [2005,2027] : period.split('-').map(Number);
    let best = null;
    for(let y=start;y<end;y++) {
      if(y===year) continue;
      const score=read(y);
      if(Number.isFinite(score) && score>(best?.ovr||0)) best={ovr:score,year:y};
    }
    return best;
  }
  // Preserve the player and slot identity. Ratings only annotate the reveal.
  function sequence(players,lookup,compare) {
    const rows=players.map((player,slot)=>({player,slot,...lookup(player,slot)}));
    if(compare)rows.sort((a,b)=>compare(a.player,b.player)||a.slot-b.slot);
    return rows.map((entry,index)=>({...entry,index}));
  }
  function mark(card,entry,label,preview=false,animated=card) {
    const {ovr,year,index}=entry;
    card.dataset.revealOrder=index+1;
    const detail=ovr?' · '+ovr+' OVR'+(year==='all'?'': ' · '+season(year)):'';
    if(ovr)card.dataset.overall=ovr;
    card.title=label+detail;
    card.setAttribute('aria-label',card.title);
    // Filter previews use the game's normal card animation in quick succession.
    SportsFaces.present(animated,index,preview);
  }
  return {sequence,rating,season,mark};
})();
