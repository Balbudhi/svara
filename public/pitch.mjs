// Centred YIN difference. The detector never receives the target frequency.
export function detect(input,sr){
  const stride=Math.max(1,Math.floor(sr/11000)),rate=sr/stride;
  const x=new Float32Array(Math.floor(input.length/stride));
  let e=0;
  for(let i=0;i<x.length;i++){
    let sum=0;
    for(let k=0;k<stride;k++)sum+=input[i*stride+k];
    x[i]=sum/stride;
    e+=x[i]*x[i];
  }
  if(e<x.length*0.000006)return null;
  const n=x.length>>1,end=Math.min(n-1,Math.ceil(rate/68)),start=Math.floor(rate/950);
  const score=new Float32Array(end+1);
  let total=0,best=0;
  for(let j=1;j<=end;j++){
    let d=0;
    for(let i=(x.length-n-j)>>1,limit=i+n;i<limit;i++){
      const delta=x[i]-x[i+j];
      d+=delta*delta;
    }
    total+=d;
    score[j]=total?j*d/total:1;
    const p=j-1;
    if(p>start&&score[p]<score[p-1]&&score[p]<=score[j]){
      if(!best||score[p]<score[best])best=p;
      if(score[best]<.13)break;
    }
  }
  if(!best||score[best]>.18)return null;
  const a=score[best-1],b=score[best],c=score[best+1];
  const hz=rate/(best+(a-c)/(2*(a-2*b+c)||1));
  return hz>=70&&hz<=950?hz:null;
}
