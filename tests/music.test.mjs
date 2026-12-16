import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {render,plan,cents,syllables} from '../public/music.mjs';
import {detect} from '../public/pitch.mjs';
import {chooseInput,verifyInput} from '../public/input.mjs';
const bank=new Int16Array(readFileSync(new URL('../public/guide.pcm',import.meta.url)).buffer);
test('one continuous hold, movement boundaries, two scale orders',()=>{
 for (let i=0;i<8;i++){
  const p=plan('hold',i);
  for(const t of [-2,0,2,99])assert.equal(cents(p,t),[0,200,400,500,700,900,1100,1200][i]);
 }
 for(const [name,steps] of [['north',[0,200,400,500,700,900,1100,1200]],['south',[0,100,400,500,700,800,1100,1200]]]){
  const p=plan(name,0);
  const seq=steps.concat(steps.slice(1,7).reverse());
  seq.forEach((v,i)=>assert.equal(cents(p,(i+.5)*p.duration/14),v));
 }
 const p=plan('turn',1);
 assert.ok(cents(p,p.duration/2)>195);
 assert.equal(cents(p,0),0);
 assert.ok(Math.abs(cents(p,-0.05)-cents(p,p.duration-0.05))<1e-6);
});
test('independent pitch, including actual octave and silence',()=>{
 for(const sr of [16000,44100,48000]){
  const sample=(hz)=>Float32Array.from({length:Math.round(sr*.05)},(_,i)=>.18*Math.sin(2*Math.PI*i*hz/sr));
  assert.equal(detect(sample(0),sr),null);
  for (const f of [82,113,150,164.8,300,522,697]){
    assert.ok(Math.abs(1200*Math.log2(detect(sample(f),sr)/f))<7,String(f));
  }
  assert.equal(detect(Float32Array.from(sample(0),(_,i)=>.04*Math.cos(i*i)),sr),null);
 }
});
test('audible strings, pitch in the chosen key, continuous across complete phrase repeats',()=>{
 for(const name of ['hold','turn','slide','north','south','dip','wave']){
  for(const step of name==='hold'?[0,1,2,3,4,5,6,7]:[1]){
   const p=plan(name,step);
   for(const root of [110,150,220]){
    const {samples,loop}=render(bank,p,root);
    assert.ok(loop>0 && (samples.length-loop)%Math.round(p.duration*16000)===0 && samples.length-loop>=9*16000);
    assert.ok(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));
    let good=0,total=0;
    for(let i=loop+400;i<samples.length-400;i+=480){
      const frame=samples.subarray(i-400,i+400);
      const hz=detect(frame,16000);
      const t=(i-loop)/16000;
      if(Math.abs(cents(p,t-.04)-cents(p,t+.04))>70)continue;
      if (hz && Math.abs(1200*Math.log2(hz/root)-cents(p,t))<27)good++;
      total++;
    }
    const id=name+' '+step+' '+root;
    assert.ok(good/total>(name==='hold'?.97:.82),id+' '+good+'/'+total);
    assert.ok(Math.abs(samples.at(-1)-samples[loop])<.14,id+' seam');
    if(process.env.DEMO && root===150)writeFileSync('../.work/web-'+name+step+'.raw',samples);
   }
  }
 }
});
test('choose a physical built-in input, verify what was granted',()=>{
 const air={label:'AirPods Pro',deviceId:'a',kind:'audioinput'};
 const builtin={label:'MacBook Pro Microphone (Built-in)',deviceId:'b',kind:'audioinput'};
 const phone={...builtin,label:'iPhone Microphone',deviceId:'c'};
 const unknown={...air,label:''};
 assert.equal(chooseInput([air,builtin]).deviceId,'b');
 assert.equal(chooseInput([air,phone]).deviceId,'c');
 assert.equal(chooseInput([air,{...builtin,label:'Default - MacBook Pro Microphone',deviceId:'default'},builtin]).deviceId,'b');
 assert.equal(chooseInput([air,unknown]),null);
 assert.equal(chooseInput([air,builtin,phone]).deviceId,'b');
 assert.equal(verifyInput({label:air.label,getSettings:()=>({deviceId:'a'})},builtin),false);
 assert.equal(verifyInput({label:'',getSettings:()=>({})},builtin),false);
 assert.equal(verifyInput({label:builtin.label,getSettings:()=>({deviceId:'b'})},builtin),true);
});

test('the sustained guide has evolving strokes and keeps ringing between syllables',()=>{
 const rms=x=>Math.sqrt(x.reduce((sum,y)=>sum+y*y,0)/x.length);
 const held=render(bank,plan('hold',0),150);
 const tail=held.samples.subarray(held.loop);
 const levels=[];
 for(let i=0;i+1600<=tail.length;i+=1600)levels.push(rms(tail.subarray(i,i+1600)));
 levels.sort((a,b)=>a-b);
 assert.ok(levels[Math.floor(levels.length*.9)]>levels[Math.floor(levels.length*.1)]*1.35,'the recorded dynamics survive');
 assert.ok(levels[0]>.017,'no holes in the ringing note');
 for(const mode of ['north','south','major']){
  const {samples,loop}=render(bank,plan(mode,0),150);
  for(let j=1;j<14;j++){
   const at=loop+j*12800;
   assert.ok(rms(samples.subarray(at-100,at+100))>.02,mode+' transition '+j);
  }
 }
});
