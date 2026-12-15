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
    const moving=Math.abs(cents(plan,t+.025)-cents(plan,t-.025))>15;
    historyPoint(history,t,hz,root,cents(plan,t),moving);
  }
  session.last=time;
}

export function historyPoint(history,t,hz,root,target,moving){
  const prev=history.at(-1);
  const raw=hz?1200*Math.log2(hz/root):null;
  const joined=prev?.value!=null&&raw!==null&&t-prev.t<.08&&Math.abs(prev.raw-raw)<140;
  const value=joined?raw*.72+prev.value*.28:raw;
  const near=value!==null&&Math.abs(value-target)<(moving?42:25)&&Math.abs(raw-target)<65;
  const since=joined&&near&&prev.near?prev.since:t;
  history.push({t,raw,value,near,since,locked:near&&t-since>=(moving?.05:.12)});
  while(history.length>1&&history[0].t<t-6)history.shift();
}

// Ignore short deviations and gaps. Moving exercises already have a changing target.
export function holdCue(history,target){
  const end=history.at(-1);
  if(end?.value==null)return '';
  const direction=Math.sign(end.value-target);
  for(let i=history.length-1;i>=0;i--){
    const pt=history[i];
    if(pt.value==null||direction*(pt.value-target)<25||direction*(pt.raw-target)<25)return '';
    if(i<history.length-1&&history[i+1].t-pt.t>.08)return '';
    if(end.t-pt.t>=.22)return direction>0?'Sing lower':'Sing higher';
  }
  return '';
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
  const guide=color('ink'),voice=color('voice'),match=color('match');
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
    const paint=pt.locked?match:voice;
    c.globalAlpha=Math.min(1,Math.max(0,(xx-left)/(now-left)*1.25));
    if(prev&&pt.t-prev.t<.085&&Math.abs(pt.value-prev.v)<230){
      line(prev.xx,prev.yy,xx,yy,paint,pt.locked?4.6:2.6);
    }
    prev={xx,yy,t:pt.t,v:pt.value};
  }
  c.globalAlpha=1;
  if(prev&&time-prev.t<.1){
    const pt=history.at(-1);
    if(pt.locked)dot(prev.xx,prev.yy,17,match+'33');
    dot(prev.xx,prev.yy,pt.locked?6.5:5,pt.locked?match:voice);
  }
}
