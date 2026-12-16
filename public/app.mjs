import {render,rate} from './music.mjs?v=7';
import {dispose,microphone,setupMicrophone,watchInput,watchInterruption} from './input.mjs?v=5';
import {bindHeadphones,bindPlayer,headphonesSelected} from './output.mjs?v=6';
import {draw,sampleHistory,holdCue} from './trace.mjs?v=3';

import {$,state,practice,controls,resetCue,cue,status} from './controls.mjs?v=6';

let active=null,bank;
function stop(message=''){
  resetCue();
  const old=active;
  active=null;
  if(old){
    cancelAnimationFrame(old.frame);
    old.wake?.release().catch(()=>{});
    old.route?.close();
    releaseMic(old);
    old.source?.stop();
    old.ctx.close().catch(()=>{});
  }
  cancelSetup();
  $('start').classList.remove('active');$('start').firstElementChild.textContent='Start';
  status(message);draw($('trace'),practice,0,[],false);
}
function play(s){
  const {ctx}=s;
  const {samples,loop,offset=0}=render(bank,practice,state.root);
  const buffer=ctx.createBuffer(1,samples.length,rate);
  buffer.copyToChannel(samples,0);
  const source=ctx.createBufferSource();
  source.buffer=buffer;source.loop=true;source.loopStart=loop/rate;source.loopEnd=buffer.duration;
  const gain=ctx.createGain();
  source.connect(gain).connect(s.route?.destination||ctx.destination);
  const when=ctx.currentTime+.016;
  gain.gain.setValueAtTime(0,when);
  gain.gain.linearRampToValueAtTime(.78,when+.025);
  source.start(when,offset/rate);
  if(s.source){
    s.gain.gain.cancelScheduledValues(when);
    s.gain.gain.setValueAtTime(s.gain.gain.value,when);
    s.gain.gain.linearRampToValueAtTime(0,when+.035);
    s.source.stop(when+.04);
  }
  Object.assign(s,{source,gain,when,history:[],last:-1});
}
function frame(s){
  if(active!==s)return;
  const {ctx}=s;
  const stamp=ctx.getOutputTimestamp?.();
  const clock=stamp?.contextTime>0?stamp.contextTime:ctx.currentTime-(ctx.outputLatency||0);
  const time=Math.max(0,clock-s.when);
  if(s.analyser&&time-s.last>=.012){
    s.analyser.getFloatTimeDomainData(s.data);
    sampleHistory(s,time,ctx.sampleRate,practice,state.root);
  }
  if(practice.mode==='hold')cue(holdCue(s.history,practice.lanes[0][0]));
  draw($('trace'),practice,time,s.history,true);
  s.frame=requestAnimationFrame(()=>frame(s));
}
// Keep the browser's opaque input ID on this origin only. Private browsing or
// blocked storage may limit this preference to the current page.
const preference='svara.builtInMic';
let savedId='',setup=null;
try{savedId=localStorage.getItem(preference)||''}catch{}
function remember(id){
  savedId=id;
  try{localStorage.setItem(preference,id)}catch{}
}
function releaseMic(s){
  s.unwatch?.();
  s.unwatch=null;
  s.mic?.disconnect();
  dispose(s.stream);
  s.stream=s.mic=s.analyser=null;
  s.history=[];
  cue();
}
function listenOnly(s,message,offerSetup=true){
  if(active!==s)return;
  if(s.route){stop('Mac microphone disconnected. Tap Start to reconnect.');return}
  s.ticket++;
  releaseMic(s);
  watchInterruption(s.ctx,null,()=>active===s,()=>stop('Audio paused. Tap Start.'));
  status(message);
  $('setup').hidden=!offerSetup;
}
function micError(error){
  if(error.name==='NotAllowedError')return 'Allow microphone access in your browser settings.';
  if(error.name==='NotSupportedError')return 'This browser can’t select the built-in mic.';
  return 'Built-in mic unavailable.';
}
async function connect(s){
  const ticket=++s.ticket;
  const valid=()=>active===s&&ticket===s.ticket;
  const interrupted=()=>stop('Audio paused. Check your headphones and tap Start.');
  watchInterruption(s.ctx,null,valid,interrupted);
  status('Connecting microphone…');
  try{
    const md=navigator.mediaDevices;
    const info=await microphone(md,savedId,valid,stream=>s.stream=stream,s.route?.input?.deviceId);
    if(!valid()){dispose(info.stream);return}
    const {ctx}=s;
    const mic=ctx.createMediaStreamSource(info.stream);
    const analyser=ctx.createAnalyser();
    analyser.fftSize=Math.min(32768,2**Math.ceil(Math.log2(ctx.sampleRate*.25)));
    mic.connect(analyser);
    Object.assign(s,{mic,analyser,last:-1,data:new Float32Array(analyser.fftSize)});
    remember(info.selected.deviceId);
    s.unwatch=watchInput(md,info.track,info.selected,()=>{
      if(valid())listenOnly(s,'Listening only. The built-in mic disconnected.');
    });
    watchInterruption(ctx,info.track,valid,interrupted);
    if(ctx.state!=='running')await ctx.resume();
    if(s.route)await s.route.check();
    if(valid())status(s.route?'Mic · '+info.selected.label+'     /     Sound · '+s.route.output.label:info.selected.label);
  }catch(error){
    if(!valid())return;
    if(s.route&&error.name==='NotFoundError'){
      stop('Set up the built-in microphone before starting.');
      $('setup').hidden=false;
    }else if(s.route)stop(error.name==='Error'?error.message:micError(error));
    else listenOnly(s,'Listening only. '+micError(error),error.name!=='NotSupportedError');
  }
}

function cancelSetup(){
  if(setup){
    dispose(setup.stream);
    clearTimeout(setup.timeout);
    setup=null;
  }
  $('start').disabled=false;
  $('setup').hidden=true;
  $('confirm').hidden=true;
}
$('setup').onclick=()=>{
  stop('Disconnect headphones and external mics before allowing access.');
  $('confirm').hidden=false;
  $('confirm').focus({preventScroll:true});
};
$('confirm').onclick=async()=>{
  if(active||setup)return;
  const task=setup={};
  const valid=()=>setup===task;
  $('confirm').hidden=true;
  $('start').disabled=true;
  status('Allow microphone access. Keep headphones disconnected.');
  task.timeout=setTimeout(()=>{
    if(valid())stop('Setup timed out. Tap Start to try again.');
  },30000);
  try{
    const id=await setupMicrophone(navigator.mediaDevices,valid,stream=>task.stream=stream);
    if(!valid())return;
    remember(id);
    stop('Reconnect your headphones, then tap Start.');
  }catch(error){
    if(!valid())return;
    stop(micError(error));
    $('setup').hidden=false;
  }
};
async function start(){
  if(active){stop();return}
  if(setup)return;
  cancelSetup();
  resetCue();
  let s;
  try{
    const ctx=new AudioContext({latencyHint:'interactive'});
    s=active={ctx,ticket:0,history:[]};
    $('start').classList.add('active');$('start').firstElementChild.textContent='Stop';
    status('Preparing voice…');
    const md=navigator.mediaDevices;
    const explicit=location.hash==='#headphones';
    const pick=explicit&&!ctx.setSinkId&&md?.selectAudioOutput&&typeof Audio.prototype.setSinkId==='function';
    if(explicit&&!ctx.setSinkId&&!pick){
      stop('Choose headphones in Sound settings, then use the main practice page.');
      return;
    }
    const resume=ctx.resume();
    const load=bank||fetch('./guide.pcm').then(async r=>{
      if(!r.ok)throw Error('Missing voice');
      return new Int16Array(await r.arrayBuffer());
    });
    navigator.wakeLock?.request('screen').then(w=>{if(active===s)s.wake=w;else w.release()}).catch(()=>{});
    let lastOutput;
    try{lastOutput=localStorage.getItem('svara.output')}catch{}
    const selecting=pick?md.selectAudioOutput(lastOutput?{deviceId:lastOutput}:{}):null;
    const [,data,selected]=await Promise.all([resume,load,selecting]);
    if(active!==s)return;
    bank=data;
    let headphones=explicit;
    if(!headphones&&ctx.setSinkId&&navigator.platform==='MacIntel'&&navigator.maxTouchPoints===0){
      const devices=await md?.enumerateDevices?.().catch(()=>[]);
      if(active!==s)return;
      headphones=headphonesSelected(devices||[]);
    }
    if(headphones){
      status('Connecting headphones…');
      try{
        const route=selected?await bindPlayer(ctx,md,selected,()=>active===s,stop)
          :await bindHeadphones(ctx,md,()=>active===s,stop);
        if(selected&&active===s)try{localStorage.setItem('svara.output',selected.deviceId)}catch{}
        if(active!==s){route.close();return}
        s.route=route;
        await connect(s);
        if(active!==s)return;
      }catch(error){
        if(active===s)stop(error.message);
        return;
      }
    }
    s.ready=true;
    play(s);frame(s);
    if(!headphones)connect(s);
  }catch(e){
    if(!s||active===s)stop(e.name==='NotAllowedError'?'Choose a playback device to start.':'Sound unavailable. Check your connection and tap Start.');
  }
}
$('start').onclick=start;
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&(active||setup||!$('confirm').hidden))stop();
  if(e.code==='Space'&&!e.repeat&&e.target===document.body){e.preventDefault();start()}
});
window.addEventListener('hashchange',()=>stop());
window.addEventListener('pagehide',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||setup))stop()});
new ResizeObserver(()=>{if(!active)draw($('trace'),practice,0,[],false)}).observe($('trace'));
document.fonts.ready.then(()=>{if(!active)draw($('trace'),practice,0,[],false)});
controls(()=>{
  if(active?.ready)play(active);
  else draw($('trace'),practice,0,[],false);
},()=>!!active);
