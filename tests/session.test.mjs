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
function media(list,open){
  return {getSupportedConstraints:()=>({deviceId:true}),enumerateDevices:async()=>list,getUserMedia:open};
}
test('hidden labels, headset-only lists, aliases and unknown devices never trigger capture',async()=>{
  for(const list of [[],[inputs[0]],[{...inputs[1],label:''}],
    [{...inputs[1],deviceId:'default'}],[{...inputs[1],label:'Headset with Built-in Microphone'}],
    [{...inputs[1],label:'Unknown microphone'}],[{...inputs[1],label:'Default - MacBook Pro Microphone'}]]){
    let opens=0;
    await assert.rejects(microphone(media(list,async()=>{opens++;return audio('air','AirPods')}),'',()=>true));
    assert.equal(opens,0);
  }
});
test('a remembered ID never overrides contrary devices or unsupported constraints',async()=>{
  let opens=0;
  const open=async()=>{opens++;return audio('air','AirPods')};
  await assert.rejects(microphone(media([inputs[0]],open),'air',()=>true));
  await assert.rejects(microphone({...media(inputs,open),getSupportedConstraints:()=>({})},'',()=>true));
  assert.equal(opens,0);
});
test('only the exact local input is requested, even with a headset default or stale preference',async()=>{
  for(const saved of ['', 'air', 'default']){
    const requests=[];
    const local=audio('local','iPhone Microphone');
    const md=media(inputs,async opts=>{requests.push(opts.audio.deviceId);return local});
    const result=await microphone(md,saved,()=>true);
    assert.deepEqual(requests,[{exact:'local'}]);
    assert.equal(result.selected.deviceId,'local');
    dispose(result.stream);assert.ok(local.ended);
  }
});
test('an ignored constraint, conflicting label, missing identity or ended track is released',async()=>{
  for(const a of [audio('air','AirPods'),audio('local','AirPods'),audio('default','iPhone Microphone'),audio('',''),audio('local','iPhone Microphone')]){
    if(a.getAudioTracks()[0].getSettings().deviceId==='local'&&a.getAudioTracks()[0].label==='iPhone Microphone')a.getAudioTracks()[0].readyState='ended';
    let opens=0;
    await assert.rejects(microphone(media(inputs,async()=>{opens++;return a}),'',()=>true));
    assert.equal(opens,1);assert.ok(a.ended);
  }
});
test('a late grant cannot reopen the microphone after stop',async()=>{
  let valid=true;
  const a=audio('local','iPhone Microphone');
  await assert.rejects(microphone(media(inputs,async()=>{valid=false;return a}),'',()=>valid));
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
  const md={...media(inputs,async()=>{unlocked=true;return a}),enumerateDevices:()=>unlocked?new Promise(r=>resolve=r):Promise.resolve(inputs)};
  const promise=microphone(md,'',()=>active,s=>held=s);
  await new Promise(r=>setImmediate(r));
  active=false;dispose(held);
  assert.ok(a.ended);
  resolve(inputs);await assert.rejects(promise);
});
test('a remembered device can be requested exactly when names are hidden and must be verified again',async()=>{
  const local=audio('local','iPhone Microphone');
  const requests=[];
  const md=media([],async opts=>{requests.push(opts.audio.deviceId);return local});
  md.enumerateDevices=async()=>requests.length?inputs:[];
  const result=await microphone(md,'local',()=>true);
  assert.equal(result.selected.deviceId,'local');
  assert.deepEqual(requests,[{exact:'local'}]);
  dispose(result.stream);
});
test('a failed exact request never retries a fallback',async()=>{
  const requests=[];
  await assert.rejects(microphone(media(inputs,async opts=>{
    requests.push(opts.audio.deviceId);throw new DOMException('missing','OverconstrainedError');
  }),'',()=>true));
  assert.deepEqual(requests,[{exact:'local'}]);
});
import {watchInterruption} from '../public/input.mjs';
test('a recovered or stale interruption never stops the new session',async()=>{
  const ctx={state:'running'},track={muted:false};let valid=true,stops=0;
  const tick=()=>new Promise(r=>setTimeout(r,15));
  watchInterruption(ctx,track,()=>valid,()=>stops++,5);
  track.muted=true;track.onmute();track.muted=false;track.onunmute();
  await tick();assert.equal(stops,0);
  ctx.state='interrupted';ctx.onstatechange();await tick();assert.equal(stops,1);
  valid=false;track.onmute();await tick();assert.equal(stops,1);
});

import {setupMicrophone,watchInput} from '../public/input.mjs';
test('disconnected setup closes its permission stream and returns only the local ID',async()=>{
  let unlocked=false;
  const local=audio('local','iPhone Microphone');
  const md=media([],async()=>{unlocked=true;return local});
  md.enumerateDevices=async()=>unlocked?[inputs[1]]:[];
  const id=await setupMicrophone(md,()=>true,()=>{});
  assert.equal(id,'local');assert.ok(local.ended);
});
test('setup rejects a visible headset before permission and disposes an unexpected one immediately',async()=>{
  let calls=0;
  const air=audio('air','AirPods');
  const open=async()=>{calls++;return air};
  for(const kind of ['audioinput','audiooutput']){
    await assert.rejects(setupMicrophone(media([{...inputs[0],kind}],open),()=>true,()=>{}));
    assert.equal(calls,0);
  }
  await assert.rejects(setupMicrophone(media([],open),()=>true,()=>{}));
  assert.ok(air.ended);
});
test('device removal disconnects the mic, a stale listener cannot affect a new practice',async()=>{
  const md=new EventTarget();
  let list=inputs,losses=0;
  md.enumerateDevices=async()=>list;
  const a=audio('local','iPhone Microphone');
  const remove=watchInput(md,a.getAudioTracks()[0],inputs[1],()=>{losses++;dispose(a)});
  const change=async()=>{md.dispatchEvent(new Event('devicechange'));await new Promise(r=>setImmediate(r))};
  await change();assert.equal(losses,0);
  list=[inputs[0]];
  await change();assert.equal(losses,1);assert.ok(a.ended);
  remove();
  await change();assert.equal(losses,1);
});

test('setup resolves a default Mac label to a separate physical ID and never saves the alias',async()=>{
  const device={kind:'audioinput',deviceId:'mac',label:'MacBook Pro Microphone (Built-in)'};
  const alias={...device,deviceId:'default',label:'Default - '+device.label};
  const local=audio('default',alias.label);
  let permission=false;
  const md=media([],async()=>{permission=true;return local});
  md.enumerateDevices=async()=>permission?[alias,device]:[];
  assert.equal(await setupMicrophone(md,()=>true,()=>{}),'mac');
  assert.ok(local.ended);
});

test('loss of the matched Mac input before capture never opens a replacement',async()=>{
  let opens=0;
  const md=media(inputs,async()=>{opens++;return audio('local','iPhone Microphone')});
  await assert.rejects(microphone(md,'',()=>true,()=>{},'mac'));
  assert.equal(opens,0);
});
