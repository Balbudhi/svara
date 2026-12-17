import {reference} from './echo.mjs?v=11';
import {decodeBank} from './assets.mjs?v=11';
import {SongLoader} from './song-loader.mjs?v=11';
import {guide} from './music.mjs?v=11';
import {dispose,microphone,setupMicrophone,watchInput,watchInterruption} from './input.mjs?v=11';
import {bindHeadphones,bindPlayer,headphonesSelected} from './output.mjs?v=11';
import {draw,sampleHistory} from './trace.mjs?v=11';

import {$,state,practice,controls,resetCue,status,lyrics} from './controls.mjs?v=11';

let active=null;
const assets=new Map();
function asset(name){
  if(!assets.has(name)){
    const scale=name==='sargam';
    const load=fetch('./'+name+'.flac?v=11').then(async r=>{
      if(!r.ok)throw Error('Missing guide');
      return decodeBank(await r.arrayBuffer(),scale?32000:16000,scale?230400:960000);
    }).catch(async()=>{
      // Compatibility for browsers without a FLAC decoder.
      const r=await fetch(scale?'./sargam.pcm':'./guide.pcm');
      if(!r.ok)throw Error('Missing guide');
      return new Int16Array(await r.arrayBuffer());
    }).catch(error=>{assets.delete(name);throw error});
    assets.set(name,load);
  }
  return assets.get(name);
}
function stop(message=''){
  resetCue();
  const old=active;
  active=null;
  if(old){
    cancelAnimationFrame(old.frame);
    old.wake?.release().catch(()=>{});
    old.route?.close();
    releaseMic(old);
    old.loader.cancel();
    old.source?.stop();
    old.ctx.close().catch(()=>{});
  }
  cancelSetup();
  $('notes').removeAttribute('aria-busy');
  $('start').classList.remove('active');$('start').firstElementChild.textContent='Start';
  status(message);lyrics(state.position,false);draw($('trace'),practice,state.position,[],false);
}
// Only Song loads the full recording. Cancel pending downloads
// on Stop or mode changes and ignore any late decode from a previous choice.
async function play(s){
  const {ctx}=s;
  const revision=s.revision=(s.revision||0)+1;
  let buffer,offset,loop;
  const position=state.position;
  const slow=practice.sections?!s.song:!assets.has('strings')||(practice.mode==='sargam'&&!assets.has('sargam'));
  if(slow){
    s.waiting=true;
    if(s.source){
      s.gain.gain.cancelScheduledValues(ctx.currentTime);
      s.gain.gain.setTargetAtTime(0,ctx.currentTime,.009);
      s.source.stop(ctx.currentTime+.05);
      s.source=null;
    }
    s.history=[];
    draw($('trace'),practice,position,[],false);
    $('notes').setAttribute('aria-busy','true');
  }
  if(practice.sections){
    if(!s.song){
      try{
        const song=await s.loader.load(practice.duration);
        if(!song||active!==s||revision!==s.revision)return;
        s.song=song;
      }catch(error){
        if(active===s&&revision===s.revision)stop(error.message);
        return;
      }
    }
    buffer=s.song;loop=0;offset=position;
  }else{
    if(s.waiting)s.loader.cancel();
    const [bank,scale]=await Promise.all([asset('strings'),practice.mode==='sargam'?asset('sargam'):null]);
    if(active!==s||revision!==s.revision)return;
    const ref=guide(bank,practice,state.root,scale,state.echo);
    buffer=ctx.createBuffer(1,ref.samples.length,ref.rate);
    buffer.copyToChannel(ref.samples,0);
    loop=ref.loop/ref.rate;offset=ref.offset/ref.rate;
  }
  $('notes').removeAttribute('aria-busy');
  const source=ctx.createBufferSource();
  source.buffer=buffer;source.loop=true;source.loopStart=loop;source.loopEnd=buffer.duration;
  const gain=ctx.createGain();
  source.connect(gain).connect(s.route?.destination||ctx.destination);
  const when=ctx.currentTime+.016;
  gain.gain.setValueAtTime(0,when);
  gain.gain.linearRampToValueAtTime(.78,when+.025);
  source.start(when,offset);
  if(s.source){
    s.gain.gain.cancelScheduledValues(when);
    s.gain.gain.setValueAtTime(s.gain.gain.value,when);
    s.gain.gain.linearRampToValueAtTime(0,when+.035);
    s.source.stop(when+.04);
  }
  const speaker=s.headphones?null:reference(buffer.getChannelData(0),buffer.sampleRate,
    Math.round(offset*buffer.sampleRate),Math.round(loop*buffer.sampleRate),position);
  Object.assign(s,{source,gain,speaker,when,position,waiting:false,history:[],last:position,drawn:null});
}
function switchGuide(s){
  const result=play(s),ticket=s.revision;
  result.catch(()=>{if(active===s&&ticket===s.revision)stop('Sound unavailable. Tap Start to retry.')});
}
function frame(s){
  if(active!==s)return;
  const {ctx}=s;
  if(s.waiting){s.frame=requestAnimationFrame(()=>frame(s));return}
  const stamp=ctx.getOutputTimestamp?.();
  const clock=stamp?.contextTime>0?stamp.contextTime:ctx.currentTime-(ctx.outputLatency||0);
  const time=s.position+Math.max(0,clock-s.when);
  if(s.analyser&&time-s.position>=.05&&time-s.last>=.012){
    s.analyser.getFloatTimeDomainData(s.data);
    sampleHistory(s,time,ctx.sampleRate,practice,state.root);
  }
  if(s.drawn==null||time-s.drawn>=.022){
    s.drawn=time;
    lyrics(time,true);
    draw($('trace'),practice,time,s.history,true);
  }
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
  resetCue();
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
  const interrupted=()=>stop('Audio paused. Check Sound and tap Start.');
  watchInterruption(s.ctx,null,valid,interrupted);
  status('Connecting microphone…');
  try{
    const md=navigator.mediaDevices;
    const info=await microphone(md,savedId,valid,stream=>s.stream=stream,s.route?.input?.deviceId,!s.headphones);
    if(!valid()){dispose(info.stream);return}
    const {ctx}=s;
    if(!s.headphones&&info.track.getSettings?.().echoCancellation===false){
      listenOnly(s,'Listening only. Echo cancellation unavailable.',false);
      return;
    }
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
    s=active={ctx,loader:new SongLoader(ctx),ticket:0,history:[]};
    $('start').classList.add('active');$('start').firstElementChild.textContent='Stop';
    status('Preparing sound…');
    const md=navigator.mediaDevices;
    const explicit=location.hash==='#headphones';
    const pick=explicit&&!ctx.setSinkId&&md?.selectAudioOutput&&typeof Audio.prototype.setSinkId==='function';
    if(explicit&&!ctx.setSinkId&&!pick){
      stop('Choose headphones in Sound settings, then use the main practice page.');
      return;
    }
    const resume=ctx.resume();
    navigator.wakeLock?.request('screen').then(w=>{if(active===s)s.wake=w;else w.release()}).catch(()=>{});
    let lastOutput;
    try{lastOutput=localStorage.getItem('svara.output')}catch{}
    const selecting=pick?md.selectAudioOutput(lastOutput?{deviceId:lastOutput}:{}):null;
    const [,selected]=await Promise.all([resume,selecting]);
    if(active!==s)return;

    const mac=navigator.platform==='MacIntel'&&navigator.maxTouchPoints===0;
    const devices=explicit?[]:await md?.enumerateDevices?.().catch(()=>[]);
    if(active!==s)return;
    s.headphones=explicit||headphonesSelected(devices||[]);
    const headphones=explicit||(s.headphones&&ctx.setSinkId&&mac);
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
    s.ready=true;s.waiting=true;
    switchGuide(s);frame(s);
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
new ResizeObserver(()=>{if(!active)draw($('trace'),practice,state.position,[],false)}).observe($('trace'));
document.fonts.ready.then(()=>{if(!active)draw($('trace'),practice,state.position,[],false)});
controls(()=>{
  if(active?.ready)switchGuide(active);
  else draw($('trace'),practice,state.position,[],false);
},()=>!!active);

// Keep playback independent of storage permission or an unavailable cache.
if('serviceWorker' in navigator&&location.protocol==='https:'){
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
