const micOptions={echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1};
const external=/airpods|buds|bluetooth|headset|headphone|earphone|hands.free|wireless|usb|virtual|continuity|blackhole|external|earpiece|earpods|beats|default|communications/i;
const physical=id=>!!id&&!/^(default|communications)$/i.test(id);
export function builtIn(name){
  if(!name||external.test(name))return false;
  // A paired iPhone can appear as a Continuity microphone on a Mac.
  if(globalThis.navigator?.platform==='MacIntel'&&navigator.maxTouchPoints===0&&/iphone|ipad/i.test(name))return false;
  return /^(macbook( air| pro)?|imac( pro)?|mac studio|iphone|ipad)( microphone| mic)\b|^(built[ -]?in|internal|phone|bottom) mic(rophone)?\b|^microphone (front|bottom)\b|^microphone array \(realtek|\((built[ -]?in|internal)\)$|micro(phone)? (intégré|integriert|integrado)|内蔵マイク|内置麦克风/i.test(name.trim());
}
export function chooseInput(devices){
  const available=devices.filter(d=>d.kind==='audioinput'&&physical(d.deviceId)&&builtIn(d.label));
  return available.find(d=>/macbook|imac|mac studio/i.test(d.label))||available[0]||null;
}
export function verifyInput(track,desired){
  if(!track||track.readyState==='ended'||!physical(desired?.deviceId)||!builtIn(desired.label))return false;
  if(track.label&&(!builtIn(track.label)||track.label!==desired.label))return false;
  const id=track.getSettings?.().deviceId;
  return id?id===desired.deviceId:track.label===desired.label;
}
export function dispose(stream){stream?.getTracks().forEach(t=>t.stop())}

function ensureActive(active){
  if(!active())throw new DOMException('Stopped','AbortError');
}
function ensureSupport(md){
  if(!md?.getSupportedConstraints?.().deviceId)throw new DOMException('No device selection','NotSupportedError');
}
const hidden=list=>!list.some(d=>d.kind==='audioinput'&&d.label);
const unavailable=()=>new DOMException('Built-in microphone unavailable','NotFoundError');

// Practice never probes the default. A previously verified per-origin ID can
// survive a browser hiding all names again, but a visible list takes priority.
export async function microphone(md,savedId,active,own=()=>{},requiredId=null,speakers=false){
  ensureSupport(md);
  const list=await md.enumerateDevices();
  ensureActive(active);
  const known=chooseInput(list);
  if(requiredId&&known?.deviceId!==requiredId)throw unavailable();
  const id=known?.deviceId||(hidden(list)&&physical(savedId)?savedId:null);
  if(!id)throw unavailable();
  const stream=await md.getUserMedia({audio:{...micOptions,echoCancellation:speakers,deviceId:{exact:id}},video:false});
  try{
    ensureActive(active);
    const [track,...extra]=stream.getAudioTracks();
    if(extra.length||!verifyInput(track,known||{deviceId:id,label:track?.label}))throw unavailable();
    own(stream);
    const devices=await md.enumerateDevices();
    ensureActive(active);
    const selected=devices.find(d=>d.kind==='audioinput'&&d.deviceId===id);
    if(!verifyInput(track,selected))throw unavailable();
    return {stream,selected,track};
  }catch(error){dispose(stream);throw error}
}

// Only the explicit "Headphones disconnected" action calls this, with practice
// stopped. Browsers can hide every label until permission is granted. No setup
// stream reaches the pitch graph or remains open for headphone reconnection.
export async function setupMicrophone(md,active,own){
  ensureSupport(md);
  const list=await md.enumerateDevices();
  ensureActive(active);
  const known=chooseInput(list);
  if(known)return known.deviceId;
  if(!hidden(list)||list.some(d=>d.kind==='audiooutput'&&external.test(d.label)))throw unavailable();
  const stream=await md.getUserMedia({audio:micOptions,video:false});
  try{
    ensureActive(active);
    const [track,...extra]=stream.getAudioTracks();
    // Chrome may describe the temporary permission track as “Default - …”.
    // Only the separately enumerated physical device is eligible for practice.
    const label=track?.label?.replace(/^default\s*[-–]\s*/i,'');
    if(!track||extra.length||track.readyState==='ended'||(label&&!builtIn(label)))throw unavailable();
    own(stream);
    const devices=await md.enumerateDevices();
    ensureActive(active);
    const local=chooseInput(devices);
    if(!local)throw unavailable();
    return local.deviceId;
  }finally{dispose(stream)}
}

// Reject changed tracks before processing further audio. Some browsers signal
// only changes to the device list, others update the track's settings in place.
export function watchInput(md,track,selected,lost){
  let closed=false,revision=0;
  function remove(){
    closed=true;
    clearInterval(timer);
    md.removeEventListener?.('devicechange',changed);
    track.removeEventListener?.('ended',fail);
  }
  function fail(){
    if(closed)return;
    remove();lost();
  }
  function check(){
    if(!closed&&!verifyInput(track,selected))fail();
  }
  async function changed(){
    check();
    if(closed)return;
    const ticket=++revision;
    try{
      const list=await md.enumerateDevices();
      if(!closed&&ticket===revision&&!list.some(d=>d.kind==='audioinput'&&
        d.deviceId===selected.deviceId&&verifyInput(track,d)))fail();
    }catch{if(ticket===revision)fail()}
  }
  const timer=setInterval(check,250);
  md.addEventListener?.('devicechange',changed);
  track.addEventListener?.('ended',fail);
  return remove;
}

// Give mobile browsers a moment to reconfigure after a route or permission change.
export function watchInterruption(ctx,track,valid,stop,delay=1300){
  let timer;
  function check(){
    clearTimeout(timer);
    if(!valid())return;
    const blocked=()=>track?.muted||ctx.state!=='running';
    if(blocked())timer=setTimeout(()=>{if(valid()&&blocked())stop()},delay);
  }
  ctx.onstatechange=check;
  if(track){
    track.onmute=check;
    track.onunmute=check;
  }
  check();
}
