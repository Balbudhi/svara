import {test} from 'node:test';
import assert from 'node:assert/strict';
import {microphone,dispose} from '../public/input.mjs';
import {historyPoint} from '../public/trace.mjs';
function audio(id,label){
  let ended=false;
  const track={label,getSettings:()=>({deviceId:id}),stop(){ended=true}};
  return {getAudioTracks:()=>[track],getTracks:()=>[track],get ended(){return ended}};
}
const inputs=[{deviceId:'air',label:'AirPods',kind:'audioinput'},{deviceId:'local',label:'iPhone Microphone',kind:'audioinput'}];
test('permission reveals phone input, default headset released and requested input checked',async()=>{
  const first=audio('air','AirPods'),next=audio('local','iPhone Microphone');
  let unlocked=false;
  const md={enumerateDevices:async()=>unlocked?inputs:[],getUserMedia:async options=>{unlocked=true;return options.audio.deviceId?.exact==='local'?next:first}};
  const result=await microphone(md,'',()=>true);
  assert.equal(result.stream,next);assert.ok(first.ended);assert.ok(result.confirmed);
  dispose(result.stream);assert.ok(next.ended);
});
test('a browser that ignores a specific microphone cannot be reported as built-in',async()=>{
  const a=audio('air','AirPods');
  await assert.rejects(microphone({enumerateDevices:async()=>inputs,getUserMedia:async()=>a},'local',()=>true));
  assert.ok(a.ended);
});
test('a late grant cannot reopen the microphone after stop',async()=>{
  let valid=true;
  const a=audio('local','iPhone Microphone');
  await assert.rejects(microphone({getUserMedia:async()=>{valid=false;return a},enumerateDevices:async()=>inputs},'',()=>valid));
  assert.ok(a.ended);
});
test('a long session retains only visible samples, holes and octaves break the match',()=>{
  const a=[];
  for(let i=0;i<6000;i++)historyPoint(a,i*.02,150,150,0,false);
  assert.ok(a.length<310&&a.at(-1).locked);
  historyPoint(a,120,300,150,0,false);assert.equal(a.at(-1).value,1200);assert.equal(a.at(-1).locked,false);
  historyPoint(a,120.02,null,150,0,false);assert.equal(a.at(-1).value,null);
  historyPoint(a,120.04,150,150,0,false);assert.equal(a.at(-1).locked,false);
});
test('Stop releases the stream even when device enumeration hangs',async()=>{
  let resolve,held,active=true;
  const a=audio('local','iPhone Microphone');
  let unlocked=false;
  const md={getUserMedia:async()=>{unlocked=true;return a},enumerateDevices:()=>unlocked?new Promise(r=>resolve=r):Promise.resolve([])};
  const promise=microphone(md,'',()=>active,s=>held=s);
  await new Promise(r=>setImmediate(r));
  active=false;dispose(held);
  assert.ok(a.ended);
  resolve(inputs);await assert.rejects(promise);
});
test('no device identity is better than showing a guessed mic',async()=>{
  const stream=audio('','');
  const r=await microphone({getUserMedia:async()=>stream,enumerateDevices:async()=>[inputs[0]]},'',()=>true);
  assert.ok(!r.selected&&!r.confirmed);
  dispose(stream);
});
test('a disconnected input cannot start a session',async()=>{
  const stream=audio('local','iPhone Microphone');
  stream.getAudioTracks()[0].readyState='ended';
  await assert.rejects(microphone({getUserMedia:async()=>stream,enumerateDevices:async()=>inputs},'',()=>true));
  assert.ok(stream.ended);
});
import {watchInterruption} from '../public/input.mjs';
test('a recovered or stale interruption never stops the new session',async()=>{
  const ctx={state:'running'},track={muted:false};let valid=true,stops=0;
  const tick=()=>new Promise(r=>setTimeout(r,15));
  watchInterruption(ctx,track,()=>valid,()=>stops++,5);
  track.muted=true;track.onmute();track.muted=false;track.onunmute();
  await tick();assert.equal(stops,0);
  ctx.state='interrupted';ctx.onstatechange();await tick();assert.equal(stops,1);
  valid=false;track.onended();assert.equal(stops,1);
});
test('when labels are already visible, never open a headset before the built-in mic',async()=>{
 const requests=[];
 const local=audio('local','iPhone Microphone');
 const md={enumerateDevices:async()=>inputs,getUserMedia:async opts=>{requests.push(opts.audio.deviceId?.exact);return local}};
 const result=await microphone(md,'',()=>true);
 assert.deepEqual(requests,['local']);assert.ok(result.confirmed);dispose(result.stream);
});
