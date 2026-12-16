import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseHeadphones,bindHeadphones} from '../public/output.mjs';

const earbuds={kind:'audiooutput',label:'Bose Ultra Open Earbuds',deviceId:'stereo'};
const speakers={kind:'audiooutput',label:'MacBook Pro Speakers',deviceId:'mac'};
const phone={kind:'audioinput',label:'iPhone Microphone',deviceId:'continuity'};
const input={kind:'audioinput',label:'MacBook Pro Microphone (Built-in)',deviceId:'internal'};
const headset={...earbuds,kind:'audioinput',deviceId:'bose-mic'};
const handsFree={...earbuds,label:earbuds.label+' Hands-Free AG Audio',deviceId:'hfp'};
const alias={...earbuds,label:'Default - '+earbuds.label,deviceId:'default'};
const all=[headset,handsFree,alias,speakers,phone,input,earbuds];

test('Bose music output is distinct from either microphone, speakers and the call profile',()=>{
  assert.equal(chooseHeadphones(all),earbuds);
  for(const d of [speakers,headset,handsFree,alias,{...earbuds,label:'Bose SoundLink speaker'},
    {...earbuds,label:'Bose Ultra Open Earbuds (HFP)'},{...earbuds,label:'Bose Ultra Open Earbuds Mono'}]){
    assert.ok(!chooseHeadphones([d]));
  }
  const second={...earbuds,label:'Bose QC Earbuds',deviceId:'another'};
  assert.ok(!chooseHeadphones([second,earbuds]));
  assert.equal(chooseHeadphones([second,...all]),earbuds);
});

function fixture(devices=all){
  const ctx=new EventTarget(),md=new EventTarget(),calls=[];
  ctx.sinkId='';
  ctx.destination={maxChannelCount:2};
  ctx.setSinkId=async id=>{calls.push(id);ctx.sinkId=id};
  md.enumerateDevices=async()=>devices;
  return {ctx,md,calls};
}

test('hidden labels, absent output, continuity-only input and unsupported browsers cannot start',async()=>{
  for(const devices of [[],[input],[input,handsFree],[phone,earbuds],[input,alias]]){
    const {ctx,md,calls}=fixture(devices);
    await assert.rejects(bindHeadphones(ctx,md,()=>true,()=>{}));
    assert.equal(calls.length,0);
  }
  const {ctx,md}=fixture();
  delete ctx.setSinkId;
  await assert.rejects(bindHeadphones(ctx,md,()=>true,()=>{}));
});
test('a refused, ignored or mono sink is never accepted',async()=>{
  for(const bad of ['refused','ignored','mono']){
    const {ctx,md}=fixture();
    if(bad==='mono')ctx.destination.maxChannelCount=1;
    else ctx.setSinkId=async()=>{if(bad==='refused')throw Error('denied')};
    await assert.rejects(bindHeadphones(ctx,md,()=>true,()=>{}));
  }
});
test('stop during output switch prevents a late start',async()=>{
  const {ctx,md}=fixture();
  let valid=true;
  ctx.setSinkId=async id=>{ctx.sinkId=id;valid=false};
  await assert.rejects(bindHeadphones(ctx,md,()=>valid,()=>{}));
});
test('watch the bound output across device changes, sink loss and cleanup',async()=>{
  for(const kind of ['removed','switched','renamed','stopped']){
    const {ctx,md,calls}=fixture();
    let losses=0;
    const route=await bindHeadphones(ctx,md,()=>true,()=>losses++);
    assert.equal(route.input.deviceId,'internal');
    assert.equal(route.output.deviceId,'stereo');
    assert.deepEqual(calls,['stereo']);
    await route.check();
    if(kind==='stopped')route.close();
    if(kind==='removed')md.enumerateDevices=async()=>[input,speakers];
    if(kind==='renamed')md.enumerateDevices=async()=>[input,{...handsFree,deviceId:'stereo'}];
    if(kind==='switched')ctx.sinkId='';
    md.dispatchEvent(new Event('devicechange'));
    ctx.dispatchEvent(new Event('sinkchange'));
    await new Promise(r=>setImmediate(r));
    assert.equal(losses,kind==='stopped'?0:1);
    route.close();
  }
});

test('a renamed Bluetooth default binds to its physical output, never its paired mic',()=>{
  const renamed={kind:'audiooutput',deviceId:'music',label:'Personal pair (Bluetooth)'};
  const system={...renamed,deviceId:'default',label:'Default - '+renamed.label};
  const mic={...renamed,kind:'audioinput',deviceId:'same-name-mic'};
  const list=[mic,system,input,renamed,earbuds];
  assert.equal(chooseHeadphones(list),renamed);
  assert.ok(!chooseHeadphones([system,mic,speakers,input]));
});

import {bindPlayer} from '../public/output.mjs';
test('Zen player sends the guide to the chosen renamed output, releases it on removal',async()=>{
  const device={kind:'audiooutput',deviceId:'selected',label:'My pair'};
  const md=new EventTarget(),player=new EventTarget();
  let devices=[device],loss=0;
  md.enumerateDevices=async()=>devices;
  const stream={getTracks:()=>[]};
  const ctx={createMediaStreamDestination:()=>({stream})};
  player.setSinkId=async id=>{player.sinkId=id};
  player.play=async()=>{assert.equal(player.sinkId,'selected');assert.equal(player.srcObject,stream)};
  player.pause=()=>{player.paused=true};
  const route=await bindPlayer(ctx,md,device,()=>true,()=>loss++,player);
  assert.equal(route.destination.stream,stream);
  await route.check();
  devices=[];
  md.dispatchEvent(new Event('devicechange'));
  await new Promise(r=>setImmediate(r));
  assert.equal(loss,1);assert.equal(player.srcObject,null);assert.ok(player.paused);
  route.close();
});
test('player never starts a refused, default, speaker or hands-free route',async()=>{
  for(const device of [speakers,alias,handsFree,headset,earbuds]){
    let plays=0;
    const player={setSinkId:async()=>{},pause(){},play(){plays++}};
    await assert.rejects(bindPlayer({createMediaStreamDestination:()=>({stream:{getTracks:()=>[]}})},new EventTarget(),device,()=>true,()=>{},player));
    assert.equal(plays,0);
  }
});
