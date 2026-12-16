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
// The bank contains nine intact sung attacks and two 15-second pairs
// of isolated strings and full acoustic tanpura, prepared in tools/guide.py.
const noteFrames=11200,stringFrames=15*rate,stringsStart=9*noteFrames;
const voiceHz=[154,168,193,205,230,254,285,309,165];
function sample(bank,start,position){
  const i=Math.floor(position),f=position-i;
  return (bank[start+i]*(1-f)+bank[start+i+1]*f)/4095;
}
function stringPlayer(bank,hz,position,drone=false){
  const high=hz>190;
  const base=stringsStart+((drone?2:0)+(high?1:0))*stringFrames;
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
function sing(bank,out,at,index,hz,level){
  const speed=hz/voiceHz[index];
  const n=Math.min(Math.ceil((noteFrames-1)/speed),Math.round(.76*rate));
  for(let j=0;j<n;j++){
    const x=sample(bank,index*noteFrames,j*speed);
    out[at+j]+=level*x*ease((n-j)/640);
  }
}
export function render(bank,p,root){
  if(bank.length!==stringsStart+4*stringFrames||!Number.isFinite(root)||root<80||root>380)throw Error('Invalid guide or Sa');
  // Let the plucks evolve over several repetitions of the same gesture.
  const period=Math.round(rate*p.duration),n=period*Math.ceil(9/p.duration);
  let loop=p.scale?12800:period;
  const audio=new Float32Array(n+loop);
  const middle=p.mode==='hold'?p.steps[p.index]:p.scale?600:p.delta/2;
  const lead=stringPlayer(bank,root*2**(middle/1200),.12);
  const tonic=stringPlayer(bank,root,.17,true);
  const held=p.mode==='hold';
  const bed=held&&p.index===0 ? .018 : held ? (root>190 ? .010 : .014) : p.scale ? .013 : .021;
  for(let i=0;i<audio.length;i++){
    const t=(i-(p.scale?loop:0))/rate;
    const hz=root*2**(cents(p,t)/1200);
    const string=lead(hz);
    audio[i]=string*(p.scale ? .079 : .104)+bed*tonic(root);
  }
  // Choose a gentle part of the waveform within 1 ms of the repeat point.
  const pickup=loop;
  for(let j=pickup-1;j>=pickup-16;j--){
    if(Math.abs(audio[j]-audio[j-1])<Math.abs(audio[loop]-audio[loop-1]))loop=j;
  }
  const samples=audio.subarray(0,loop+n);
  // Blend into the pickup that immediately precedes the first loop sample.
  // Only the instrument wraps. A held syllable is articulated just once.
  const fade=Math.round(rate*.48);
  for(let j=0;j<fade;j++){
    const k=samples.length-fade+j,angle=j/fade*Math.PI/2;
    samples[k]=samples[k]*Math.cos(angle)+samples[loop-fade+j]*Math.sin(angle);
  }
  if(p.scale){
    for(let j=0;j<14;j++){
      const step=Math.min(j,14-j);
      sing(bank,samples,loop+12800*j,p.mode==='south'&&step===1?8:step,root*2**(p.steps[step]/1200),.1);
    }
  }else{
    const step=p.mode==='hold'?p.index:0;
    sing(bank,samples,0,step,root*2**(p.steps[step]/1200),.099);
  }
  return {samples,loop,offset:p.scale?loop:0};
}
