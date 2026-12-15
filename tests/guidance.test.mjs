import test from 'node:test';
import assert from 'node:assert/strict';
import {plan} from '../public/music.mjs';
import {historyPoint, holdCue, sampleHistory} from '../public/trace.mjs';

function sing(notes, target=0) {
  const history=[];
  notes.forEach((hz,i)=>historyPoint(history,i*.02,hz,150,target,false));
  return history;
}

test('sustained errors point back to the actual held note, even off the plot',()=>{
  const low=sing(Array(20).fill(135));
  const high=sing(Array(20).fill(185));
  assert.equal(holdCue(low,0),'Sing higher');
  assert.equal(holdCue(high,0),'Sing lower');
  assert.equal(holdCue(sing(Array(20).fill(150),700),700),'Sing higher');
});

test('stable matches, silence, brief errors and a change of direction need no correction',()=>{
  assert.equal(holdCue([],0),'');
  for(const notes of [
    Array(14).fill(150), [170,170], [...Array(16).fill(165),null],
    [...Array(16).fill(165),135], [...Array(16).fill(165),150]
  ]) assert.equal(holdCue(sing(notes),0),'');
});

test('slow redraws recover captured notes without painting through a silent gap',()=>{
  const rate=16000;
  const session={history:[],last:-1,data:new Float32Array(4096)};
  const guide=plan('hold',0);
  const sample=t=>t<0||(t>.38&&t<.55)?0:.14*Math.sin(2*Math.PI*150*t);
  for(const time of [.15,.30,.45,.60,.75,.90]){
    for(let i=0;i<session.data.length;i++)
      session.data[i]=sample(time-(session.data.length-i)/rate);
    sampleHistory(session,time,rate,guide,150);
    if(time===.30||time===.90)assert.ok(session.history.at(-1).locked);
    if(time===.45)assert.equal(session.history.at(-1).value,null);
    if(time===.60)assert.equal(session.history.at(-1).locked,false);
  }
  const points=session.history;
  assert.ok(points.every((p,i)=>p.t>=0&&(!i||points[i-1].t<p.t)));
  assert.ok(points.some(p=>p.t>.43&&p.t<.51&&p.value===null));
  sampleHistory(session,3,rate,guide,150);
  assert.ok(points.every(p=>p.t<1||p.t>2.74));
});
