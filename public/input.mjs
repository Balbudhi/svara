export const micOptions={echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1};
export function builtIn(name){
  return !!name && !/airpods|buds|bluetooth|headset|headphone|earphone|hands.free|wireless|usb|virtual|continuity|blackhole/i.test(name)
    && /macbook|imac|mac studio|built[ -]?in|internal mic|iphone (microphone|mic)|ipad (microphone|mic)|phone mic|bottom mic|microphone (front|bottom)|intégré|integriert|integrado|内蔵|内置/i.test(name);
}
export function chooseInput(devices){
  const available=devices.filter(d=>d.kind==='audioinput'&&d.deviceId&&!['default','communications'].includes(d.deviceId)&&builtIn(d.label));
  return available.find(d=>/macbook|imac|mac studio/i.test(d.label))||available[0]||null;
}
export function verifyInput(track,desired){
  const id=track.getSettings?.().deviceId;
  if (id && id!=='default')return id===desired.deviceId;
  return !!track.label && track.label===desired.label;
}
export function dispose(stream){stream?.getTracks().forEach(t=>t.stop())}

export async function microphone(md,requested,active,own=()=>{}){
  let stream;
  const open=id=>md.getUserMedia({audio:id?{...micOptions,deviceId:{exact:id}}:micOptions,video:false});
  function check(){if(!active())throw new DOMException('Stopped','AbortError')}
  try {
    // Already-authorized browsers can expose the phone input before capture.
    // Avoid opening the Bluetooth microphone even momentarily when possible.
    const known=requested?null:chooseInput(await md.enumerateDevices().catch(()=>[]));
    check();
    stream=await open(requested||known?.deviceId);
    check();own(stream);
    const devices=(await md.enumerateDevices()).filter(d=>d.kind==='audioinput'&&d.deviceId);
    check();
    const desired=requested?devices.find(d=>d.deviceId===requested):chooseInput(devices);
    if(requested&&!desired)throw Error('Unknown microphone');
    if(desired&&!verifyInput(stream.getAudioTracks()[0],desired)){
      if(requested)throw Error('Input mismatch');
      dispose(stream);
      stream=await open(desired.deviceId);
      check();own(stream);
      if(!verifyInput(stream.getAudioTracks()[0],desired))throw Error('Input mismatch');
    }
    const track=stream.getAudioTracks()[0];
    if(!track||track.readyState==='ended')throw Error('Input ended');
    const matches=devices.filter(d=>track.label&&d.label===track.label);
    const selected=devices.find(d=>d.deviceId===track.getSettings?.().deviceId)||desired||
      (matches.length===1?matches[0]:null);
    const confirmed=!!selected&&verifyInput(track,selected)&&builtIn(selected.label)&&
      (!track.label||builtIn(track.label));
    return {stream,devices,confirmed,selected,track};
  }catch(error){dispose(stream);throw error}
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
    track.onended=()=>{if(valid())stop()};
  }
  check();
}
