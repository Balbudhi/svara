// After system echo cancellation, reject residual copies of the actual guide.
// Pitch equality alone is never evidence of echo. Use normalized correlation
// of the waveform (including its harmonic phases) over possible acoustic delays.
const rate=4000, size=200, before=640, after=100;
export function reference(samples,sr,offset=0,loop=0,origin=0){
  const mic=new Float32Array(size),guide=new Float32Array(before+after+size);
  const stride=sr/rate;
  let prior=-1;
  return (input,inputRate,end)=>{
    let energy=0;
    for(let i=0;i<size;i++){
      const k=Math.floor(i*inputRate/rate);
      const v=input[k];
      mic[i]=v;
      energy+=v*v;
    }
    if(energy<.000006*size)return true;
    const start=Math.round((end-origin)*rate)-size-before;
    if(start<-size-before||!samples.length)return true;
    const n=samples.length-loop;
    let power=0;
    for(let i=0;i<guide.length;i++){
      let k=offset+Math.floor((start+i)*stride);
      if(k>=samples.length)k=loop+(k-samples.length)%n;
      const v=start+i<0?0:samples[k];
      guide[i]=v;
      if(i<size)power+=v*v;
    }
    const matches=(j,p)=>{
      if(p<.000001*size)return false;
      let dot=0;
      for(let i=0;i<size;i++)dot+=mic[i]*guide[j+i];
      if(dot*dot>.80*energy*p){prior=j;return true}
      return false;
    };
    if(prior>=0){
      let p=0;
      for(let i=prior;i<prior+size;i++)p+=guide[i]*guide[i];
      if(matches(prior,p))return true;
    }
    for(let j=0;j<=before+after;j++){
      if(matches(j,power))return true;
      if(j<before+after)power+=guide[j+size]**2-guide[j]**2;
    }
    prior=-1;
    return false;
  };
}
