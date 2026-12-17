import {songs} from './songs.mjs?v=10';
export const syllables=['Sa','Re','Ga','Ma','Pa','Dha','Ni','Ṡa'];
export const southern=['Sa','Ri₁','Ga₃','Ma₁','Pa','Dha₁','Ni₃','Ṡa'];
const north=[0,200,400,500,700,900,1100,1200];
const south=[0,100,400,500,700,800,1100,1200];
export const modes={
  hold:'Hold',slide:'Glide',turn:'Turn',dip:'Dip',wave:'Double turn',
  waves:'Waves',drops:'Drops',grow:'Grow',pairs:'Pairs',fifth:'Sa Pa Ṡa',
  ram:'Mere Ram Tum',sargam:'Sargam',
  north:'Bilāval',south:'Māyāmāḷavagauḷa',major:'Major'
};
export const rate=16000;
const wrap=(t,d)=>((t%d)+d)%d;
const ease=x=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,x)));
export function plan(mode,index){
  if(Object.hasOwn(songs,mode))return {mode,...songs[mode]};
  if(mode==='waves')return {mode,duration:9.6,arcs:[100,-100,200,-200],lanes:[[-200,'Nị'],[0,'Sa'],[200,'Re']]};
  if(mode==='drops')return {mode,duration:24,arcs:Array.from({length:12},(_,i)=>-100*(i+1)),lanes:north.map((v,i)=>[v,syllables[i]])};
  if(mode==='fifth')return {mode,scale:true,duration:12,sequence:[0,700,1200,700],lanes:[[0,'Sa'],[700,'Pa'],[1200,'Ṡa']]};
  if(mode==='grow'||mode==='pairs'){
    const pattern=mode==='grow'?[0,0,1,0,0,1,2,1,0,0,1,2,3,2,1,0]:
      [0,1,0,1,2,1,2,3,2,3,4,3,4,5,4,5,6,5,4,3,2,1];
    const steps=north.slice(0,Math.max(...pattern)+1);
    return {mode,scale:true,sequence:pattern.map(i=>north[i]),duration:pattern.length*.7,
      lanes:steps.map((v,i)=>[v,syllables[i]])};
  }
  const scale=['north','south','major'].includes(mode);
  const steps=mode==='south'?south:north;
  const labels=mode==='south'?southern:mode==='major'?['Do','Re','Mi','Fa','Sol','La','Ti','Do′']:syllables;
  const duration=scale?11.2:mode==='turn'?1.65:mode==='wave'?2.8:4;
  const delta=mode==='dip'?-100:steps[index||1];
  const lanes=scale?steps.map((c,i)=>[c,labels[i]]):mode==='hold'?[[steps[index],labels[index]]]:
    mode==='dip'?[[-100,'Nị'],[0,'Sa']]:[[0,'Sa'],[delta,labels[index||1]]];
  const sequence=scale?steps.concat(steps.slice(1,7).reverse()):null;
  return {mode,index,scale,steps,labels,lanes,duration,delta,sequence};
}
export function cents(p,time){
  const u=wrap(time,p.duration)/p.duration;
  if(p.pitch){
    // Round only sample-time noise at exact frame boundaries.
    const x=Math.round(u*p.pitch.length*1e7)/1e7;
    const i=Math.floor(x),a=p.pitch[i],b=p.pitch[i+1];
    if(x===i)return a??null;
    return a==null||b==null?null:a+(b-a)*(x-i);
  }
  if(p.arcs){
    const x=u*p.arcs.length;
    const v=ease((.5-Math.abs(x%1-.5)-.06)/.41);
    return (p.mode==='drops'?1200:0)+p.arcs[Math.floor(x)]*v;
  }
  if(p.sequence){
    const seq=p.sequence;
    const x=u*seq.length,nearest=Math.round(x);
    // Link scale degrees over 84 ms instead of stepping the playback rate.
    const a=seq[(nearest+seq.length-1)%seq.length],b=seq[nearest%seq.length];
    return a+(b-a)*ease(.5+(x-nearest)*p.duration/seq.length/.084);
  }
  switch(p.mode){
    case 'hold':return p.steps[p.index];
    case 'slide':return p.delta*ease((Math.min(u,1-u)-.11)/.27);
    case 'wave':return p.delta*(.5-.5*Math.cos(4*Math.PI*u));
    case 'dip':return -100*ease((Math.min(u,1-u)-.13)/.37);
    default:return p.delta*(.5-.5*Math.cos(2*Math.PI*u));
  }
}
// The bank contains nine intact sung attacks and two 15-second pairs
// of isolated strings and full acoustic tanpura, prepared in tools/guide.py.
const stringFrames=15*rate,stringsStart=9*11200;

function sample(bank,start,position){
  const i=Math.floor(position),f=position-i;
  return (bank[start+i]*(1-f)+bank[start+i+1]*f)/4095;
}
function stringPlayer(bank,hz,position,drone=false){
  const high=hz>190;
  const base=bank.length-4*stringFrames+((drone?2:0)+(high?1:0))*stringFrames;
  const recorded=high?235.75:138.75;
  const overlap=rate*.48,period=stringFrames-overlap-2;
  let pos=position*rate;
  return target=>{
    let y=sample(bank,base,pos);
    if(pos>=period){
      const angle=(pos-period)/overlap*Math.PI/2;
      y=y*Math.cos(angle)+sample(bank,base,pos-period)*Math.sin(angle);
    }
    pos+=target/recorded;
    if(pos>=period+overlap)pos-=period;
    return y;
  };
}
// Keep one instrument throughout a drill. Settle the string on the next
// pitch during vocal gaps, leaving only the softer tonic sounding.
export function render(bank,p,root){
  if(p.sections)throw Error('Use the full vocal track');
  if(![stringsStart+4*stringFrames,4*stringFrames].includes(bank.length)||!Number.isFinite(root)||root<80||root>380)throw Error('Invalid guide or Sa');
  const period=Math.round(rate*p.duration);
  const n=period*Math.ceil(9/p.duration);
  const loop=12800;
  const samples=new Float32Array(n+loop);
  const middle=(p.lanes[0][0]+p.lanes.at(-1)[0])/2;
  const lead=stringPlayer(bank,root*2**(middle/1200),.12);
  const tonic=stringPlayer(bank,root,.17,true);
  const bed=p.pitch ? .016 : .010;
  const held=p.mode==='hold';
  const fixed=held?root*2**(middle/1200):0;
  const coeff=hz=>1-Math.exp(-2*Math.PI*(530+hz*2)/rate);
  const fixedA=coeff(fixed);
  let pitch=0,env=1,warm=0,body=0;
  for(let i=0;i<samples.length;i++){
    const t=(i-loop)/rate;
    const target=held?middle:cents(p,t);
    if(target!==null)pitch=target;
    const hz=fixed||root*2**(pitch/1200);
    env+=((target===null?0:1)-env)*.006;
    const input=lead(hz);
    // Soften the high buzz while retaining the natural pluck envelope.
    const a=held?fixedA:coeff(hz);
    warm+=(input-warm)*a;
    body+=(warm-body)*a;
    samples[i]=(.18*warm+.82*body)*.144*env+bed*tonic(root);
  }
  const fade=Math.round(rate*.48);
  for(let j=0;j<fade;j++){
    const k=samples.length-fade+j,angle=j/fade*Math.PI/2;
    samples[k]=samples[k]*Math.cos(angle)+samples[loop-fade+j]*Math.sin(angle);
  }
  return {samples,loop,offset:loop,rate};
}

export const voiceRate=32000;
// One intact performance, optionally followed by the same melody on strings.
// The singer never shares a syllable with a synthesized tail.
export function guide(bank,p,root,recording,echo=false){
  if(!recording)return render(bank,p,root);
  const n=Math.round(voiceRate*p.duration);
  if(!p.pitch||recording.length!==n||root!==p.root)throw Error('Recording and map disagree');
  const samples=new Float32Array(echo?2*n:n);
  for(let i=0;i<n;i++)samples[i]=recording[i]/32768;
  if(echo){
    const ref=render(bank,p,root);
    for(let i=0;i<n;i++){
      const j=ref.loop+(i>>1);
      samples[n+i]=i%2?(ref.samples[j]+(ref.samples[j+1]??ref.samples[ref.loop]))*.5:ref.samples[j];
    }
    // The artist and response have different room tone. Blend only in
    // the short rest either side of each boundary.
    for(let i=0;i<1280;i++){
      const gain=ease(i/1280);
      for(const k of [0,n]){samples[k+i]*=gain;samples[k+n-1-i]*=gain}
    }
  }
  return {samples,loop:0,offset:0,rate:voiceRate};
}
