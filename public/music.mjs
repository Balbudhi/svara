export const syllables=['Sa','Re','Ga','Ma','Pa','Dha','Ni','Ṡa'];
export const southern=['Sa','Ri₁','Ga₃','Ma₁','Pa','Dha₁','Ni₃','Ṡa'];
const north=[0,200,400,500,700,900,1100,1200];
const south=[0,100,400,500,700,800,1100,1200];
export const modes={
  hold:'Hold',slide:'Glide',turn:'Turn',dip:'Dip',wave:'Double turn',
  north:'Bilāval',south:'Māyāmāḷavagauḷa',major:'Major'
};
export const rate=16000;
const wrap=(t,d)=>((t%d)+d)%d;
const ease=x=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,x)));
export function plan(mode,index){
  const scale=['north','south','major'].includes(mode);
  const steps=mode==='south'?south:north;
  const labels=mode==='south'?southern:mode==='major'?['Do','Re','Mi','Fa','Sol','La','Ti','Do′']:syllables;
  const duration=scale?11.2:mode==='turn'?1.65:mode==='wave'?2.8:4;
  const delta=mode==='dip'?-100:steps[index||1];
  const lanes=scale?steps.map((c,i)=>[c,labels[i]]):mode==='hold'?[[steps[index],labels[index]]]:
    mode==='dip'?[[-100,'Nị'],[0,'Sa']]:[[0,'Sa'],[delta,labels[index||1]]];
  return {mode,index,scale,steps,labels,lanes,duration,delta};
}
export function cents(p,time){
  const u=wrap(time,p.duration)/p.duration;
  if(p.scale){
    const i=Math.floor(u*14);
    return p.steps[Math.min(i,14-i)];
  }
  switch(p.mode){
    case 'hold':return p.steps[p.index];
    case 'slide':return p.delta*ease((Math.min(u,1-u)-.11)/.27);
    case 'wave':return p.delta*(.5-.5*Math.cos(4*Math.PI*u));
    case 'dip':return -100*ease((Math.min(u,1-u)-.13)/.37);
    default:return p.delta*(.5-.5*Math.cos(2*Math.PI*u));
  }
}
// Read adjacent pitch-synchronous vowel cycles and interpolate both timbre and phase.
function vowel(bank,base,pos,phase){
  const f=Math.floor(pos),r=pos-f;
  const i=Math.floor(phase),q=phase-i;
  const a=base+6200+128*f+i,b=i===127?a-127:a+1;
  return ((1-r)*(bank[a]*(1-q)+bank[b]*q)+r*(bank[a+128]*(1-q)+bank[b+128]*q))/32768;
}
const size=6200+32*128;
export function render(bank,p,root){
  if(bank.length!==9*size||!Number.isFinite(root)||root<80||root>380)throw Error('Invalid voice or Sa');
  const n=Math.round(rate*p.duration),loop=p.scale?12800:n;
  const samples=new Float32Array(n+loop);
  const block=p.scale?12800:n;
  let phase=0,head=0;
  let cycles=0;
  if(!p.scale){
    for(let i=0;i<n;i++)cycles+=root*2**(cents(p,i/rate)/1200)/rate;
  }
  const tuning=cycles?Math.round(cycles)/cycles:1;
  const first=p.scale?0:p.mode==='hold'?p.index:0;
  const start=p.scale?0:-loop;
  // First traversal includes the onset. Subsequent traversals sustain the vowel.
  const pitch=[154,168,193,205,230,254,285,309,168];
  const length=[4730,1580,2380,3600,2380,2770,2270,3410,2640];
  const attackBase=first*size;
  let best=Infinity;
  // Enter the repeating waveform at a low slope to avoid an audible join.
  for(let j=1;j<126;j++){
    const slope=Math.abs(vowel(bank,attackBase,.01,j+1)-vowel(bank,attackBase,.01,j-1));
    if(slope<best){best=slope;phase=j;}
  }
  for(let i=start;i<n;i++){
    const t=i/rate;
    const part=Math.floor(i/block);
    const step=p.scale?Math.min(part,14-part):first;
    const idx=p.mode==='south'&&step===1?8:step;
    const base=idx*size;
    const local=p.scale?i%block:i+loop;
    const level=p.scale?Math.min(1,(block-local)/380):1;
    const breath=3.2*Math.sin(2*Math.PI*t/p.duration*3)+1.8*Math.sin(2*Math.PI*t/p.duration*5);
    const hz=root*2**((cents(p,t)+breath)/1200)*tuning;
    const pos=15.5-15.49*Math.cos(2*Math.PI*(p.scale?local/block:t/p.duration));
    const wave=vowel(bank,base,pos,phase);
    if(local===0)head=0;
    const blend=ease((head/length[idx]-.66)/.34);
    const j=Math.floor(head),f=head-j;
    const onset=head<length[idx]?((1-f)*bank[base+j]+f*bank[base+j+1])/32768:0;
    const sound=onset*(1-blend)+wave*blend;
    head+=hz/pitch[idx];
    const attack=p.scale?Math.min(1,local/140):Math.min(1,local/180);
    samples[i+loop]=sound*attack*level*.76*(1-.032*Math.sin(2*Math.PI*t/p.duration*2));
    phase=(phase+128*hz/rate)%128;
  }
  if(p.scale){
    // Loop over the scale itself, including the sung syllables.
    samples.set(samples.subarray(loop,loop+block),0);
    return {samples,loop,offset:loop};
  }
  return {samples,loop,offset:0};
}
