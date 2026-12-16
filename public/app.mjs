import {render,plan,syllables,rate} from './music.mjs';
import {dispose,microphone,setupMicrophone,watchInput,watchInterruption} from './input.mjs?v=5';
import {bindHeadphones,headphonesSelected} from './output.mjs?v=5';
import {draw,sampleHistory,holdCue} from './trace.mjs?v=3';

const $=id=>document.getElementById(id);
const groups={hold:'Hold',slide:'Glide',turn:'Turn',scales:'Scales'};
const scales={north:'Bilāval',south:'Māyāmāḷavagauḷa',major:'Major'};
const turns={turn:'Up',dip:'Down',wave:'Double'};
const state={group:'hold',hold:0,slide:1,turn:'turn',scales:'north',root:150};
let practice=plan('hold',0),active=null,bank;
const status=text=>{$('status').textContent=text};
let pitchTimer;
function cue(text=''){
  const el=$('cue');
  if(el.textContent!==text)el.textContent=text;
}
function choices(id,entries,current,change){
  const nav=$(id);
  nav.replaceChildren(...Object.entries(entries).map(([value,label])=>{
    const btn=document.createElement('button');
    btn.type='button';btn.textContent=label;
    if(label==='Ṡa')btn.setAttribute('aria-label','High Sa');
    btn.setAttribute('aria-pressed',String(value===String(current)));
    btn.onclick=()=>{
      if(btn.getAttribute('aria-pressed')==='true')return;
      change(value);
      nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
      update();
    };
    return btn;
  }));
}
function noteChoices(){
  const g=state.group;
  $('notes').className=['turn','scales'].includes(g)?'options':'';
  const items=g==='turn'?turns:g==='scales'?scales:{...syllables};
  if(g==='slide')delete items[0];
  $('trace').classList.toggle('hold',g==='hold');
  $('notes').setAttribute('aria-label',g==='slide'?'Glide from Sa to this note and back':g==='turn'?'Turn shape':g==='scales'?'Scale':'Hold this note');
  choices('notes',items,state[g],v=>state[g]=['hold','slide'].includes(g)?Number(v):v);
}
choices('modes',groups,state.group,g=>{state.group=g;noteChoices()});
noteChoices();
const roots=Array.from({length:23},(_,i)=>150*2**((i-10)/12));
let key=10;
function update(){
  const g=state.group;
  state.root=roots[key];
  practice=plan(g==='scales'?state.scales:g==='turn'?state.turn:g,g==='turn'?1:state[g]);
  clearTimeout(pitchTimer);cue();
  $('down').disabled=key===0;$('up').disabled=key===roots.length-1;
  if(active?.ready)play(active);
  else draw($('trace'),practice,0,[],false);
}
function shiftPitch(step){
  if(!roots[key+step])return;
  key+=step;
  update();
  if(!active){
    const distance=Math.abs(key-10);
    cue(!distance?'Starting pitch':distance+(distance===1?' step ':' steps ')+(key>10?'higher':'lower'));
    pitchTimer=setTimeout(()=>cue(),1400);
  }
}
$('down').onclick=()=>shiftPitch(-1);
$('up').onclick=()=>shiftPitch(1);
function stop(message=''){
  clearTimeout(pitchTimer);cue();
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
  source.connect(gain).connect(ctx.destination);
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
    const info=await microphone(md,savedId,valid,stream=>s.stream=stream,s.route?.input.deviceId);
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
    if(s.route)stop(error.name==='Error'?error.message:micError(error));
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
  clearTimeout(pitchTimer);cue();
  let s;
  try{
    const ctx=new AudioContext({latencyHint:'interactive'});
    s=active={ctx,ticket:0,history:[]};
    $('start').classList.add('active');$('start').firstElementChild.textContent='Stop';
    status('Preparing voice…');
    const resume=ctx.resume();
    const load=bank||fetch('./voice.pcm').then(async r=>{
      if(!r.ok)throw Error('Missing voice');
      return new Int16Array(await r.arrayBuffer());
    });
    navigator.wakeLock?.request('screen').then(w=>{if(active===s)s.wake=w;else w.release()}).catch(()=>{});
    const [,data]=await Promise.all([resume,load]);
    if(active!==s)return;
    bank=data;
    const md=navigator.mediaDevices;
    let headphones=location.hash==='#headphones';
    if(!headphones&&ctx.setSinkId&&navigator.platform==='MacIntel'&&navigator.maxTouchPoints===0){
      const devices=await md?.enumerateDevices?.().catch(()=>[]);
      if(active!==s)return;
      headphones=headphonesSelected(devices||[]);
    }
    if(headphones){
      status('Connecting headphones…');
      try{
        const route=await bindHeadphones(ctx,md,()=>active===s,stop);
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
    if(!s||active===s)stop('Sound unavailable. Check your connection and tap Start.');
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
update();
