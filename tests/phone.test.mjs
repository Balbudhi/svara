import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detect} from '../public/pitch.mjs';
import {SongLoader} from '../public/song-loader.mjs';

test('a noisy steady vowel stays in its actual register even on a narrow mic feed',()=>{
  let seed=112;
  for(const sr of [16000,44100,48000]){
    for(const hz of [150,300]){
      let good=0;
      for(let i=0;i<90;i++){
        const a=Float32Array.from({length:Math.round(.05*sr)},(_,j)=>{
          const x=(i/60+j/sr)*2*Math.PI*hz;
          seed=(1664525*seed+1013904223)>>>0;
          return .13*Math.sin(x)+.04*Math.sin(2*x+.1)+.016*Math.sin(3*x)+.07*(2*seed/4294967296-1);
        });
        const estimate=detect(a,sr);
        if(estimate&&Math.abs(1200*Math.log2(estimate/hz))<25)good++;
      }
      assert.ok(good>=85,JSON.stringify({sr,hz,good}));
    }
  }
});
test('a failed compact song request can still use the cached lossless song',async()=>{
  const decoder={decodeAudioData:async()=>({duration:258.08})};
  const load=new SongLoader(decoder,async url=>({ok:url.includes('flac'),arrayBuffer:async()=>new ArrayBuffer(8)}));
  assert.equal((await load.load(258.08)).duration,258.08);
});

test('phone headphone mode skips speaker processing even when Safari hides outputs',async()=>{
  const {routeFor,callRoute}=await import('../public/phone.mjs');
  assert.deepEqual(routeFor('headphones'),{capture:true,headphones:true});
  assert.deepEqual(routeFor('speaker'),{capture:true,headphones:false});
  assert.deepEqual(routeFor('listen'),{capture:false,headphones:true});
  assert.equal(callRoute({destination:{maxChannelCount:2},sampleRate:48000},[]),false);
  assert.equal(callRoute({destination:{maxChannelCount:1},sampleRate:48000},[]),true);
  assert.equal(callRoute({destination:{maxChannelCount:2},sampleRate:16000},[]),true);
  const device={kind:'audiooutput',deviceId:'default',label:'Bose QC Hands-Free'};
  assert.equal(callRoute({destination:{}},[device]),true);
  assert.equal(callRoute({destination:{}},[{...device,deviceId:'another'}]),false);
});
test('direct song playback starts in the gesture, follows seeks and releases media',async()=>{
  const {directSong}=await import('../public/phone.mjs');
  let plays=0,retries=0;
  const player={duration:258.08,currentTime:0,readyState:0,
    play(){plays++;return Promise.resolve()},pause(){this.paused=true},
    removeAttribute(){this.src=''},load(){}};
  const song=directSong(player,36.52,258.08,()=>retries++);
  assert.equal(plays,1);assert.equal(player.loop,true);
  player.readyState=1;player.onloadedmetadata();
  assert.equal(player.currentTime,36.52);
  song.seek(99.52);assert.equal(player.currentTime,99.52);
  const late=player.onerror;
  song.close();late();
  assert.equal(retries,0);assert.equal(player.src,'');assert.equal(player.paused,true);
});
test('a stalled or mistimed media element falls back once and never uses a wrong clock',async()=>{
  const {directSong}=await import('../public/phone.mjs');
  for(const duration of [0,17]){
    let retries=0;
    const player={duration,play:()=>new Promise(()=>{}),pause(){},load(){},removeAttribute(){}};
    const song=directSong(player,0,258.08,()=>retries++,10);
    if(duration)player.onloadedmetadata();
    await new Promise(r=>setTimeout(r,25));
    assert.equal(retries,1);
    song.close();
  }
});

test('a seek silently reset to zero cannot relabel the requested verse',async()=>{
  const {directSong}=await import('../public/phone.mjs');
  let retries=0;
  const player={duration:258.08,currentTime:0,play:()=>Promise.resolve(),pause(){},load(){},removeAttribute(){}};
  const song=directSong(player,0,258.08,()=>retries++);
  player.onloadedmetadata();
  song.seek(36.52);
  player.currentTime=0;
  assert.equal(song.time,36.52);
  player.onseeked();
  assert.equal(retries,1);
  song.close();
});

test('the latest pitch marker fades across a dropout and confirms an octave without scoring either',async()=>{
  const {draw,historyPoint}=await import('../public/trace.mjs');
  const {plan}=await import('../public/music.mjs');
  const guide=plan('hold',0),points=[],dots=[];
  const noop=()=>{};
  const ctx=new Proxy({arc:(x,y,r)=>dots.push([x,y,r]),createLinearGradient:()=>({addColorStop:noop})},
    {get:(o,k)=>o[k]??noop});
  const canvas={clientWidth:375,clientHeight:350,getContext:()=>ctx};
  globalThis.window={devicePixelRatio:1};
  globalThis.getComputedStyle=()=>({getPropertyValue:()=>'#ffffff'});
  function add(t,hz){
    historyPoint(points,t,hz,150,0);
    dots.length=0;
    draw(canvas,guide,t+.025,points,true);
    return dots.at(-1);
  }
  try{
    for(let j=0;j<30;j++)add(j/60,150);
    assert.equal(points.at(-1).locked,true);
    assert.equal(add(.50,300)[1],175);
    assert.equal(points.at(-1).locked,false);
    assert.ok(add(.52,300)[1]<10);
    assert.equal(add(.54,null)[2],4);
    assert.equal(add(.70,null)[2],7);
  }finally{
    delete globalThis.window;
    delete globalThis.getComputedStyle;
  }
});
