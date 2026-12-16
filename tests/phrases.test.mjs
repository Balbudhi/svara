import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {render,plan,cents,rate} from '../public/music.mjs';
import {historyPoint} from '../public/trace.mjs';
const bank=new Int16Array(readFileSync(new URL('../public/guide.pcm',import.meta.url)).buffer);
test('never hand a clipped voice off to the instrument',()=>{
 const strings=bank.slice();strings.fill(0,0,11200*9);
 for(const [mode,i] of [['hold',0],['turn',1],['south',0]]){
  const p=plan(mode,i);
  const reference=render(strings,p,150).samples;
  assert.ok(render(bank,p,150).samples.every((s,j)=>s===reference[j]));
 }
});
test('successively wider, symmetric returns through an octave',()=>{
 const p=plan('drops',0);
 for(let i=0;i<12;i++){
  assert.ok(Math.abs(cents(p,i*p.duration/12)-1200)<1e-6);
  assert.ok(Math.abs(cents(p,(i+.5)*p.duration/12)-(1100-i*100))<1e-6);
 }
 const w=plan('waves',0);
 [100,-100,200,-200].forEach((x,i)=>assert.ok(Math.abs(cents(w,(i+.5)*w.duration/4)-x)<1e-6));
});
test('progressive returns to Sa start on the anchor and widen by one degree',()=>{
 const p=plan('grow',0);
 const seq=[0,0,200,0,0,200,400,200,0,0,200,400,500,400,200,0];
 seq.forEach((n,i)=>assert.equal(cents(p,(i+.5)*p.duration/16),n));
});
test('breathing space has no inferred Sa or inherited green',()=>{
 const h=[];
 for(let i=0;i<30;i++)historyPoint(h,i/60,150,150,0,true);
 assert.equal(h.at(-1).locked,true);
 historyPoint(h,.5,150,150,null,true);
 assert.equal(h.at(-1).error,null);
 assert.equal(h.at(-1).near,false);
 historyPoint(h,.52,150,150,0,true);
 assert.equal(h.at(-1).locked,false);
});
test('sung anchors match the source in Hz and have real gaps',()=>{
 for(const [name,points] of [ ['sargam',[[.02,null],[1.18,154],[3.16,230],[5.35,308]]]]){
  const p=plan(name,0);
  for(const [t,hz] of points){
   const c=cents(p,t);
   if(hz===null)assert.equal(c,null);
   else assert.ok(c!==null&&Math.abs(p.root*2**(c/1200)-hz)<6,name+' '+t);
  }
  assert.ok(p.words.length>0);
  for(let i=0;i<100;i++)assert.equal(cents(p,i*.02),cents(p,i*.02+p.duration*3));
 }
});
test('all new guides loop with a bounded signal and precise duration',()=>{
 for(const mode of ['sargam','grow','waves','drops']){
  const p=plan(mode,0);
  const {samples,loop,offset}=render(bank,p,p.root||150);
  assert.equal((samples.length-loop)%Math.round(rate*p.duration),0);
  assert.equal(loop,offset);
  assert.ok(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<1));
  assert.ok(Math.abs(samples.at(-1)-samples[loop])<.14);
 }
});

test('an intact voice pass and alternating reply have the same score clock',async()=>{
 const {guide,voiceRate}=await import('../public/music.mjs');
 const s=plan('sargam',0);
 const voice=new Int16Array(readFileSync(new URL('../public/sargam.pcm',import.meta.url)).buffer);
 const normal=guide(bank,s,s.root,voice);
 const reply=guide(bank,s,s.root,voice,true);
 assert.equal(normal.rate,32000);
 assert.equal(normal.samples.length,s.duration*voiceRate);
 assert.equal(reply.samples.length,normal.samples.length*2);
 assert.ok(normal.samples.every((x,i)=>x===voice[i]/32768));
 assert.ok(reply.samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));
 assert.ok(reply.samples.slice(voice.length).some(x=>Math.abs(x)>.05));
 assert.throws(()=>guide(bank,s,s.root,voice.slice(0,-5)));
 assert.throws(()=>guide(bank,s,s.root*2,voice));
});
test('return pairs and held fifths have explicit anchors',()=>{
 for(const [mode,sequence] of [['pairs',[0,200,0,200,400,200,400,500,400,500,700,500,700,900,700,900,1100,900,700,500,400,200]],
 ['fifth',[0,700,1200,700]]]){
   const p=plan(mode,0);
   sequence.forEach((n,i)=>assert.equal(cents(p,p.duration*(i+.5)/sequence.length),n));
 }
});

test('the complete bhajan includes every verse, refrain and the final resolution',()=>{
 const p=plan('ram',0);
 assert.ok(p.duration>240);
 assert.ok(p.words.length>=74);
 assert.equal(p.sections.length,5);
 assert.equal(p.sections[0],0);
 assert.equal(p.pitch.length,p.duration*50);
 const text=p.words.map(line=>line[1]).join(' ');
 assert.match(text,/मेरे राम तुम.*हे नाथ.*प्रेम ज्ञान.*इस तन.*रहमान.*साईं राम/);
 assert.equal(p.words.filter(row=>row[1]==='मेरे श्याम तुम').length,9);
 assert.equal(p.words.filter(row=>row[1]==='शिव नाम तुम').length,4);
 for(let i=0;i<p.words.length;i++){
   const [at,hi,roman,onsets]=p.words[i],end=p.words[i+1]?.[0]??p.duration;
   assert.ok(at>=0&&end>at&&end-at<8);
   assert.equal(hi.split(' ').length,onsets.length);
   assert.equal(roman.split(' ').length,onsets.length);
   assert.ok(onsets.every((t,k)=>t>=at&&t<end&&(!k||t>onsets[k-1])));
   assert.ok(p.pitch.slice(Math.ceil(at*50),Math.floor(end*50)).some(x=>x!==null),hi);
 }
 for(const t of p.sections)assert.ok(p.words.some(row=>row[0]===t));
 assert.ok(p.pitch.every(x=>x===null||Number.isFinite(x)&&x>=-850&&x<1650));
 assert.equal(cents(p,0),null);
 assert.equal(cents(p,p.duration-.1),null);
 const bytes=readFileSync(new URL('../public/ram.flac',import.meta.url));
 assert.equal(bytes.subarray(0,4).toString(),'fLaC');
 const header=bytes.readBigUInt64BE(18);
 assert.equal(Number(header>>44n),32000);
 assert.equal(Number((header>>41n)&7n),0);
 assert.equal(Number(header&0xfffffffffn),Math.round(p.duration*32000));
});

test('verse changes share a pending song load and Stop cancels it',async()=>{
 const {SongLoader}=await import('../public/song-loader.mjs');
 const duration=258.08;
 let opens=0,abort,finish;
 const response=new Promise(resolve=>finish=resolve);
 const loader=new SongLoader({decodeAudioData:async()=>({duration})},(_,req)=>{
   opens++;abort=req.signal;return response;
 });
 const first=loader.load(duration),next=loader.load(duration);
 assert.equal(opens,1);
 loader.cancel();
 assert.equal(abort.aborted,true);
 finish({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)});
 assert.equal(await first,null);
 assert.equal(await next,null);
 assert.equal((await loader.load(duration)).duration,duration);
 assert.equal(opens,2);
});
test('unsupported format, damaged audio and transport failure are distinct',async()=>{
 const {SongLoader}=await import('../public/song-loader.mjs');
 const ok=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)});
 await assert.rejects(new SongLoader({decodeAudioData:async()=>{throw Error()}},ok).load(258.08),/decode/);
 await assert.rejects(new SongLoader({decodeAudioData:async()=>({duration:2})},ok).load(258.08),/timing/);
 await assert.rejects(new SongLoader({},async()=>({ok:false})).load(258.08),/connection/);
});
