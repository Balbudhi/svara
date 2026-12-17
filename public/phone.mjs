// Output labels and Bluetooth profiles are frequently opaque on iOS.
// The user's choice controls processing, never the microphone identity.
export function routeFor(choice){
  return {capture:choice==='headphones'||choice==='speaker',headphones:choice!=='speaker'};
}
export function callRoute(ctx,devices){
  return ctx.destination.maxChannelCount===1 || ctx.sampleRate<32000 ||
    devices.some(d=>d.kind==='audiooutput'&&d.deviceId==='default'&&/hands[ -]?free|\bhfp\b|\bhsp\b|\bag audio\b/i.test(d.label));
}

// Use the platform media player directly on a user gesture. Only for
// unpinned playback without a speaker reference. Its clock owns the lyrics.
export function directSong(player,offset,duration,fallback,timeout=7500){
  let closed=false,ready=false,seeking=false,alarm;
  function close(){
    if(closed)return;
    closed=true;
    clearTimeout(alarm);
    player.onseeked=player.onerror=player.onloadedmetadata=player.onplaying=player.onwaiting=player.onpause=null;
    player.pause();
    player.removeAttribute('src');
    player.load();
  }
  function fail(){
    if(closed)return;
    close();
    fallback();
  }
  function watch(){
    clearTimeout(alarm);
    if(!closed)alarm=setTimeout(fail,timeout);
  }
  function seek(at){
    offset=at;
    if(ready&&!closed){
      if(!seeking&&Math.abs(player.currentTime-at)<.005)return;
      seeking=true;
      try{player.currentTime=at}catch{queueMicrotask(fail)}
    }
  }
  player.onseeked=()=>{
    if(!seeking||closed||player.seeking)return;
    if(Math.abs(player.currentTime-offset)>.35)return fail();
    seeking=false;
  };
  player.onerror=fail;
  player.onwaiting=player.onpause=watch;
  player.onloadedmetadata=()=>{
    if(!Number.isFinite(player.duration)||Math.abs(player.duration-duration)>.04)return fail();
    ready=true;seek(offset);
  };
  player.onplaying=()=>clearTimeout(alarm);
  player.loop=true;
  player.src='./ram.m4a?v=11';
  watch();
  try{player.play().catch(fail)}catch{queueMicrotask(fail)}
  return {seek,close,get time(){return ready&&!seeking?player.currentTime:offset}};
}
