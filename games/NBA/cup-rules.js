'use strict';
// Pure game rules. A stage can be played twice if a perfect group earns a save.
const CupRules = (() => {
  const stages = ['Qualifier 1','Qualifier 2','Qualifier 3','First round','Conference semis','Conference finals','NBA Finals'];
  const tiers = ['Rookie','Pro','Elite'];
  const modes = {cup:'Cup run'};
  const rewards = [
    ['debut','First whistle','Get one answer right.'],
    ['read','Eagle eye','Name the team from just the point guard.'],
    ['streak','On fire','Get five right in a row.'],
    ['perfect','Sweep','Win all three qualifiers.'],
    ['champion','Cup winner','Lift the cup on any difficulty.'],
    ['elite','World class','Lift the cup on Elite.']
  ];
  function newRun(mode, level, seed, date) {
    return {mode,level,seed,date,stage:0,score:0,streak:0,best:0,wins:0,
      shield:false,shootout:false,used:[],log:[],
      round:null,finished:false,title:''};
  }
  function label(run) {
    return stages[run.stage] + (run.shootout ? ' / Overtime' : '');
  }
  function spec(run) {
    const {seed,used,stage,level,shootout}=run;
    const index=used.length;
    const kind=(shootout || stage%2===1) ? 'player':'team';
    const seconds=shootout?15:[45,35,28][level]-stage*2;
    return {seed,index,used,difficulty:level,kind,seconds};
  }
  function open(run) {
    const {kind,seconds}=spec(run);
    run.round={kind,seconds,remaining:seconds*1000,revealed:[0]};
  }
  function value(run) {
    const {kind,revealed,remaining}=run.round;
    const base=1000-(kind==='team'?80*(revealed.length-1):run.round.number?80:0);
    return base+Math.ceil(remaining/1000)*5+Math.min(run.streak,5)*100;
  }
  function settle(run,fixture,pick) {
    const {squad,correct,choices}=fixture;
    const r=run.round, won=pick===correct;
    const points=won?value(run):0;
    const row={stage:label(run),kind:r.kind,team:squad.team,era:squad.era,answer:choices[correct],
      pick:pick<0?'Time up':choices[pick],won,points,solo:r.kind==='team' && r.revealed.length===1};
    run.log.push(row);
    run.used.push(squad.id);
    run.score+=points;
    run.streak=won?run.streak+1:0;
    run.best=Math.max(run.streak,run.best);
    if(won) run.wins++;
    run.round=null;
    const finish=title=>{run.finished=true;run.title=title};
    const i=run.stage;
    if(i<3){
      run.stage++;
      if(i===2){
        if(run.wins<2) finish('Missed playoffs');
        else if(run.wins===3){run.shield=true;row.note='Perfect qualifiers! One knockout miss now earns overtime.'}
        else row.note='Qualified! One miss now ends your run.';
      }else row.note=run.wins===2?'Qualified! Win once more to earn overtime.':run.wins===0&&i===1?'Eliminated. Play the last game for points.':(2-run.wins)+' more to qualify.';
    }else if(!won && run.shield){
      run.shield=false;run.shootout=true;
      row.note='Save used! Win a 15-second overtime game to advance.';
    }else if(!won) finish(['First round exit','Conference semis exit','Conference finals exit','Runner-up'][i-3]);
    else if(i===6) finish('Cup champions');
    else {run.stage++;run.shootout=false}
    return row;
  }
  function record(book,run,row) {
    book.played++;
    book.wins+=Number(row.won);
    book.best=Math.max(book.best,run.best);
    const badges=new Set(book.badges);
    if(row.won)badges.add('debut');
    if(row.won&&row.solo)badges.add('read');
    if(run.best>=5)badges.add('streak');
    if(run.shield)badges.add('perfect');
    if(run.title==='Cup champions'){
      book.cups++;
      badges.add('champion');
      if(run.level===2)badges.add('elite');
    }
    row.unlocked=rewards.filter(([id])=>badges.has(id)&&!book.badges.includes(id)).map(([,name])=>name);
    book.badges=[...badges];
    if(run.finished){
      const key=tiers[run.level];
      book.high[key]=Math.max(book.high[key]||0,run.score);
      const entry={mode:run.mode,date:run.date,level:run.level,score:run.score,title:run.title,wins:run.wins,total:run.log.length};
      book.history=[entry,...book.history].slice(0,8);
    }
  }
  return {newRun,label,spec,open,value,settle,record,tiers,modes,rewards};
})();
