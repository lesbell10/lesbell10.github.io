'use strict';
// An offline win cue. Use a single audio bus so the sound switch also
// silences an effect that's already ringing out.
const QuizSound=(()=>{
  let context,bus,muted=false;
  function setMuted(value){
    muted=!!value;
    if(bus)bus.gain.setTargetAtTime(muted?0:1,context.currentTime,.004);
  }
  function prepare(){
    if(muted||!window.AudioContext)return;
    try{
      if(!context||context.state==='closed'){
        context=new AudioContext();
        bus=context.createGain();
        bus.connect(context.destination);
      }
      if(context.state==='suspended'||context.state==='interrupted')context.resume().catch(()=>{});
      return context;
    }catch{return null}
  }
  function tone(at,hz,amplitude,length,type='sine',endHz){
    const voice=context.createOscillator(),level=context.createGain();
    voice.type=type;
    voice.frequency.setValueAtTime(hz,at);
    if(endHz)voice.frequency.exponentialRampToValueAtTime(endHz,at+.12);
    level.gain.setValueAtTime(0,at);
    level.gain.linearRampToValueAtTime(amplitude,at+.009);
    level.gain.exponentialRampToValueAtTime(.0001,at+length);
    level.gain.linearRampToValueAtTime(0,at+length+.012);
    voice.connect(level);level.connect(bus);
    voice.start(at);voice.stop(at+length+.014);
  }
  function win(){
    const audio=prepare();if(!audio)return;
    const start=audio.currentTime+.008;
    // Bright rising arpeggio with a lower harmony under the final note.
    for(const [delay,hz,duration] of [[0,523.25,.39],[.095,659.26,.39],[.19,783.99,.41],[.31,1046.5,.68]]){
      tone(start+delay,hz,.185,duration);
      tone(start+delay,hz*2,.038,duration*.46);
    }
    tone(start+.31,523.25,.10,.64);tone(start+.31,659.26,.072,.56);
  }
  return {setMuted,prepare,win,tone};
})();
