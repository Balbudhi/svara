import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {render,plan} from '../public/music.mjs';
import {sampleHistory} from '../public/trace.mjs';
import {microphone} from '../public/input.mjs';
const bank=new Int16Array(readFileSync(new URL('../public/guide.pcm',import.meta.url)).buffer);
const p=plan('hold',0),ref=render(bank,p,150);
const note=t=>.1*(Math.sin(t*2*Math.PI*150)+.37*Math.sin(t*2*Math.PI*300+.6)+.25*Math.sin(t*2*Math.PI*750));
function run(speaker,signal,sr=48000,guide=ref,exercise=p){
 const s={history:[],last:-1,data:new Float32Array(Math.round(sr*.05)),speaker};
 const sample=t=>t<0?0:guide.samples[guide.offset+Math.floor(t*guide.rate)];
 for(let j=3;j<=120;j++){
   const t=j/60;
   for(let i=0;i<s.data.length;i++){
     const u=t+(i-s.data.length)/sr;
     const echo=.23*sample(u-.0394)+.063*sample(u-.047);
     s.data[i]=signal(u,echo);
   }
   sampleHistory(s,t,sr,exercise,150);
 }
 return s.history;
}
test('a delayed guide with a reflection cannot earn green alone',async()=>{
 const {reference}=await import('../public/echo.mjs');
 for(const id of ['hold','slide','north','turn']){
  const exercise=plan(id,id==='hold'?0:1);
  const g=render(bank,exercise,150);
  for(const sr of [12000,44100,48000]){
   const trace=run(reference(g.samples,g.rate,g.offset,g.loop),(_,x)=>x,sr,g,exercise);
   assert.ok(trace.every(x=>!x.locked),id+' '+sr);
   assert.ok(trace.filter(x=>x.raw!==null).length<10,id+' '+sr);
  }
 }
});
test('keep a separate voice on the guide pitch and draw out-of-tune singing honestly',async()=>{
 const {reference}=await import('../public/echo.mjs');
 const mic=()=>reference(ref.samples,ref.rate,ref.offset,ref.loop);
 const on=run(mic(),(t,e)=>note(t)+.3*e);
 assert.ok(on.filter(pt=>pt.locked).length>75);
 const away=run(mic(),(t,e)=>note(1.06*t)+.3*e);
 assert.ok(away.filter(pt=>pt.raw>88&&pt.raw<112).length>100);
 assert.ok(away.every(pt=>!pt.locked));
 assert.ok(run(null,(_,x)=>x).some(pt=>pt.locked),'control demonstrates leakage before rejection');
});
test('speaker cancellation and direct headphone input both insist on the built-in device',async()=>{
 const mic={deviceId:'mic',kind:'audioinput',label:'MacBook Pro Microphone'};
 for(const speakers of [true,false]){
   let opts;
   const md={getSupportedConstraints:()=>({deviceId:true}),enumerateDevices:async()=>[mic],
     getUserMedia:async({audio})=>{opts=audio;return {getAudioTracks:()=>[{...mic,getSettings:()=>mic}]}}};
   await microphone(md,null,()=>true,undefined,null,speakers);
   assert.equal(opts.echoCancellation,speakers);
   assert.deepEqual(opts.deviceId,{exact:'mic'});
   assert.equal(opts.autoGainControl,false);
 }
});
test('smaller bank without unused attacks renders bit-identical guides',()=>{
 const reduced=bank.slice(9*11200);
 for(const mode of ['hold','north','drops']){
   const exercise=plan(mode,1);
   assert.deepEqual(render(reduced,exercise,150).samples,render(bank,exercise,150).samples);
 }
});

test('the small AAC is the first download and decoder fallback is aligned',async()=>{
 const {SongLoader}=await import('../public/song-loader.mjs');
 let count=0;
 const requests=[];
 const loader=new SongLoader({decodeAudioData:async()=>{
  if(count++===0)throw Error('unsupported');
  return {duration:258.08};
 }},async url=>{requests.push(url);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)}});
 assert.equal((await loader.load(258.08)).duration,258.08);
 assert.deepEqual(requests,['./ram.m4a?v=11','./ram.flac?v=10']);
});

test('the speaker guard keeps a matching human timbre and rejects a copied voice',async()=>{
 const {reference}=await import('../public/echo.mjs');
 const voice=new Int16Array(readFileSync(new URL('../public/sargam.pcm',import.meta.url)).buffer);
 const singer=Float32Array.from(voice,v=>v/32768);
 const copy=reference(singer,32000);
 const instrument=reference(ref.samples,ref.rate,ref.offset,ref.loop);
 let kept=0;
 for(let i=0;i<80;i++){
   const at=1.15+i*.003;
   const end=Math.round(at*32000);
   const frame=singer.subarray(end-1600,end);
   assert.ok(copy(frame,32000,at+.052));
   if(!instrument(frame,32000,at))kept++;
 }
 assert.ok(kept>70);
});
