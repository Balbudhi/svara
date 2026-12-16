import {cents} from './music.mjs';
import {detect} from './pitch.mjs';

// The analyser buffer ends at this redraw. Read actual windows from the last
// 200 ms, never join across missing audio or sample the previous exercise.
export function sampleHistory(session,time,rate,plan,root){
  const {history,data,last}=session;
  const size=Math.round(rate*.05);
  const start=Math.max(last,.05-1/60,time-.2,time-(data.length-size)/rate);
  if(time<.05||time<=last)return;
  const count=Math.max(1,Math.round((time-start)*60));
  for(let i=count-1;i>=0;i--){
    const lag=i*(time-start)/count;
    const end=data.length-Math.round(lag*rate);
    const hz=detect(data.subarray(end-size,end),rate);
    const t=time-lag-.025;
    historyPoint(history,t,hz,root,cents(plan,t),plan.mode!=='hold',plan.scale);
  }
  session.last=time;
}

// Measure raw error against the guide at each instant. Smoothing is only
// for drawing. A straight hold and a correctly followed bend both have
// small errors, even though the pitches of the bend vary considerably.
function steady(history,phrase,retaining){
  const end=history.at(-1);
  const duration=phrase ? .26 : .40;
  const slack=retaining?2:0;
  if(Math.abs(end.error)>18+slack)return false;
  let sum=0,squares=0,recent=0,count=0,recentCount=0;
  for(let i=history.length-1;i>=0;i--){
    const {t,error,connected}=history[i];
    if(error===null||Math.abs(error)>22)return false;
    count++;
    sum+=error;
    squares+=error*error;
    const age=end.t-t;
    if(age<duration/2){recent+=error;recentCount++}
    if(age>=duration-1e-6){
      const mean=sum/count;
      const variance=squares/count-mean*mean;
      const drift=recent/recentCount-(sum-recent)/(count-recentCount);
      return Math.abs(mean)<=12+slack && variance<=(8+slack/2)**2 && Math.abs(drift)<=10+slack;
    }
    if(!connected)return false;
  }
  return false;
}

export function historyPoint(history,t,hz,root,target,phrase=false,scale=false){
  const prev=history.at(-1);
  const raw=hz?1200*Math.log2(hz/root):null;
  const joined=prev?.value!=null&&raw!==null&&t>prev.t&&t-prev.t<.08&&Math.abs(prev.raw-raw)<140;
  const value=joined?raw*.72+prev.value*.28:raw;
  const error=raw===null?null:raw-target;
  const connected=joined&&(!scale||prev.target===target);
  const slack=connected&&prev.near?3:0;
  const near=error!==null&&Math.abs(error)<=(phrase?30:25)+slack;
  const point={t,raw,value,target,error,connected,near,locked:false};
  history.push(point);
  point.locked=near&&steady(history,phrase,connected&&prev.locked);
  while(history.length>1&&history[0].t<t-6)history.shift();
}

export function draw(canvas,plan,time,history,running){
  const width=canvas.clientWidth,height=canvas.clientHeight;
  const ratio=Math.min(window.devicePixelRatio||1,3);
  if(!width||!height)return;
  if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  }
  const c=canvas.getContext('2d');
  c.setTransform(ratio,0,0,ratio,0,0);
  c.clearRect(0,0,width,height);
  const colors=getComputedStyle(canvas);
  const color=name=>colors.getPropertyValue('--'+name).trim();
  const guide=color('ink'),voice=color('voice'),near=color('near'),match=color('match');
  const paint=pt=>pt.locked?match:pt.near?near:voice;
  const compact=width<540;
  const idleNote=plan.mode==='hold'&&!running;
  const left=idleNote?9:compact?(plan.scale?54:44):64,right=width-9;
  const now=width/2;
  const seconds=plan.scale?(compact?4.5:7.4):compact?3.2:5.3;
  const px=(right-left)/seconds;
  const lanes=plan.lanes,span=lanes.at(-1)[0]-lanes[0][0];
  const padding=plan.scale?70:span===0?165:125;
  const top=17,usable=height-34;
  const y=v=>top+(padding+lanes.at(-1)[0]-v)*usable/(span+2*padding);
  const x=t=>now+(t-time)*px;
  function line(x1,y1,x2,y2,stroke,w=1){
    c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=stroke;c.lineWidth=w;c.stroke();
  }
  function dot(x,y,r,fill){
    c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
  }
  c.lineCap='round';c.lineJoin='round';
  const labelSize=plan.scale?Math.max(12,Math.min(compact?16:20,usable/14)):compact?20:24;
  c.textBaseline='middle';
  if(idleNote){
    c.font='500 '+Math.min(compact?56:76,height*.25)+'px Cormorant, Georgia, serif';
    c.textAlign='center';c.fillStyle=guide;
    c.fillText(lanes[0][1],now,height/2-Math.min(height*.25,compact?53:67));
  }else{
    c.font='500 '+labelSize+'px Cormorant, Georgia, serif';
    c.textAlign='right';
    let previousY=Infinity;
    for(const [v,name] of lanes){
      const yy=y(v);
      // On short landscape displays separate the closest scale labels.
      const crowded=previousY-yy<labelSize*1.1;
      c.fillStyle=guide;c.fillText(name,left-(compact?9:14),yy-(crowded?3:0));
      previousY=yy;
      if(span)line(left,yy,right,yy,color('rule'));
    }
  }
  const predicted=cents(plan,time),center=y(predicted);
  const fade=c.createLinearGradient(left,0,right,0);
  for(const [at,opacity] of [[0,'12'],[.25,'88'],[.5,'ff'],[.75,'c0'],[1,'12']]){
    fade.addColorStop(at,guide+opacity);
  }
  c.strokeStyle=fade;c.lineWidth=span?2.2:1.65;c.beginPath();
  for(let i=left;i<=right;i+=1.2)c.lineTo(i,y(cents(plan,time+(i-now)/px)));
  c.stroke();
  if(running)line(now,top,now,height-top,color('rule'));
  c.strokeStyle=guide;c.lineWidth=1.8;
  dot(now,center,7,color('bg'));c.stroke();
  if(!running)dot(now,center,2.6,guide);
  let prev=null;
  for (const pt of history){
    const xx=x(pt.t);
    if(xx<left||pt.value===null){prev=null;continue}
    const yy=Math.min(height-4,Math.max(4,y(pt.value)));
    c.globalAlpha=Math.min(1,Math.max(0,(xx-left)/(now-left)*1.25));
    if(prev&&pt.t-prev.t<.085&&Math.abs(pt.value-prev.v)<230){
      line(prev.xx,prev.yy,xx,yy,paint(pt),pt.locked?5.2:pt.near?3.6:2.6);
    }
    prev={xx,yy,t:pt.t,v:pt.value};
  }
  c.globalAlpha=1;
  if(prev&&time-prev.t<.1){
    const pt=history.at(-1);
    if(pt.locked){
      dot(prev.xx,prev.yy,12,match);
      dot(prev.xx,prev.yy,9.5,color('bg'));
    }
    dot(prev.xx,prev.yy,pt.locked?6.5:pt.near?5.6:5,paint(pt));
  }
}
