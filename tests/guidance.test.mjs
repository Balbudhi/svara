import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,cents} from '../public/music.mjs';
import {historyPoint, sampleHistory} from '../public/trace.mjs';

function trace(error,guide=plan('hold',0),duration=1.2){
  const points=[];
  for(let i=0;i<=Math.round(duration*60);i++){
    const t=i/60,target=cents(guide,t);
    const hz=150*2**((target+error(t,i))/1200);
    historyPoint(points,t,hz,150,target,guide.mode!=='hold',guide.scale);
  }
  return points;
}

test('proximity is immediate and green takes a steady, centered hold',()=>{
  const held=trace(t=>5*Math.sin(2*Math.PI*4*t));
  assert.ok(held[0].near);
  assert.ok(held.filter(p=>p.t<.4).every(p=>!p.locked));
  assert.ok(held.filter(p=>p.t>.41).every(p=>p.locked));
  for(const offset of [-19,19])assert.ok(trace(()=>offset).every(p=>p.near&&!p.locked));
  for(const offset of [-35,35,1200])assert.ok(trace(()=>offset).every(p=>!p.near&&!p.locked));
});

test('crossing, drift and wobble cannot average into a match',()=>{
  for(const error of [
    t=>100*(t-.6), t=>60*(t-.6), t=>18*Math.sin(2*Math.PI*5*t),
    (_,i)=>i%2?16:-16
  ])assert.ok(trace(error).every(p=>!p.locked));
});

test('a steady match is lost on a deviation, silence or a missing interval',()=>{
  for(const [dt,hz] of [[.02,154],[.02,null],[.15,150]]){
    const h=trace(()=>0);
    assert.ok(h.at(-1).locked);
    const time=h.at(-1).t+dt;
    historyPoint(h,time,hz,150,0,false);
    assert.ok(!h.at(-1).locked);
    for(let i=1;i<=24;i++)historyPoint(h,time+i*.02,150,150,0,false);
    assert.ok(!h.at(-7).locked);
    assert.ok(h.at(-1).locked);
  }
});

test('follow the curve through a turn but restart on each scale step',()=>{
  for(const mode of ['slide','turn','wave','dip']){
    const p=plan(mode,1);
    const exact=trace(()=>0,p,4);
    assert.ok(exact.filter(pt=>pt.t<.26).every(pt=>!pt.locked));
    assert.ok(exact.filter(pt=>pt.t>.28).every(pt=>pt.locked));
    assert.ok(trace(t=>19*Math.sin(2*Math.PI*5*t),p).every(pt=>!pt.locked));
  }
  const scale=trace(()=>0,plan('south',0),2);
  assert.ok(scale[44].locked);
  assert.ok(!scale[50].locked);
  assert.ok(scale[68].locked);
});

test('slow redraws recover captured notes without painting through a silent gap',()=>{
  const rate=16000;
  const session={history:[],last:-1,data:new Float32Array(4096)};
  const guide=plan('hold',0);
  const sample=t=>t<0||(t>.38&&t<.55)?0:.14*Math.sin(2*Math.PI*150*t);
  for(const time of [.15,.30,.45,.60,.75,.90,1.05]){
    for(let i=0;i<session.data.length;i++)
      session.data[i]=sample(time-(session.data.length-i)/rate);
    sampleHistory(session,time,rate,guide,150);
    if(time===.30||time===.90)assert.ok(!session.history.at(-1).locked);
    if(time===1.05)assert.ok(session.history.at(-1).locked);
    if(time===.45)assert.equal(session.history.at(-1).value,null);
    if(time===.60)assert.equal(session.history.at(-1).locked,false);
  }
  const points=session.history;
  assert.ok(points.every((p,i)=>p.t>=0&&(!i||points[i-1].t<p.t)));
  assert.ok(points.some(p=>p.t>.43&&p.t<.51&&p.value===null));
  const beforeGap=points.length;
  sampleHistory(session,3,rate,guide,150);
  const resumed=points.slice(beforeGap);
  assert.ok(resumed.length>0&&resumed.every(p=>p.t>2.74&&!p.locked));
});

test('the full detector distinguishes a small natural variation from an unstable hold',()=>{
 const guide=plan('hold',0);
 for(const rate of [16000,44100,48000]){
  for(const wobble of [4,19]){
   const session={history:[],last:-1,data:new Float32Array(Math.round(.25*rate))};
   let phase=0;
   for(let k=1;k<=60;k++){
    const n=Math.round(k*rate/60)-Math.round((k-1)*rate/60);
    const data=session.data;
    data.copyWithin(0,n);
    for(let j=0;j<n;j++){
     const t=k/60-(n-j)/rate;
     const hz=150*2**((wobble*Math.sin(10*Math.PI*t))/1200);
     phase+=2*Math.PI*hz/rate;
     data[data.length-n+j]=.16*Math.sin(phase)+.07*Math.sin(2*phase);
    }
    sampleHistory(session,k/60,rate,guide,150);
   }
   const end=session.history.filter(pt=>pt.t>.55);
   assert.ok(end.length>20);
   assert.ok(end.every(pt=>pt.near&&pt.locked===(wobble===4)),rate+' / '+wobble);
  }
 }
});

test('a regular centered pulse can mark the target without earning straight-tone green',()=>{
 for(const rate of [4.5,5.6,6.5]){
  const h=trace(t=>45*Math.sin(2*Math.PI*rate*t),plan('hold',0),2);
  assert.ok(h.filter(pt=>pt.t<.8).every(pt=>!pt.centered));
  assert.ok(h.filter(pt=>pt.t>=1).every(pt=>pt.centered));
  assert.ok(h.every(pt=>!pt.locked));
  assert.ok(h.some(pt=>pt.value>40)&&h.some(pt=>pt.value< -40));
  historyPoint(h,2.02,null,150,0);
  assert.equal(h.at(-1).centered,false);
 }
});
test('drifting, offset, irregular or slow swings do not mark a stable center',()=>{
 for(const error of [
  t=>32+38*Math.sin(2*Math.PI*5*t),
  t=>40*Math.sin(2*Math.PI*2*t),
  t=>(t-.6)*80+36*Math.sin(2*Math.PI*5*t),
  t=>32*Math.sin(2*Math.PI*5*t)+32*Math.sin(2*Math.PI*7*t)
 ]){
  assert.ok(trace(error).every(pt=>!pt.centered&&!pt.locked));
 }
 const turn=trace(t=>38*Math.sin(2*Math.PI*5*t),plan('turn',1),2);
 assert.ok(turn.every(pt=>!pt.centered&&!pt.locked));
});
