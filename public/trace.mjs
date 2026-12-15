import {cents} from './music.mjs';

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
  const muted=color('muted'),ink=color('ink'),gold=color('gold'),teal=color('teal');
  const compact=width<540;
  const left=compact?(plan.scale?54:44):64,right=width-9;
  const now=left+(right-left)*.455;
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
  c.font='500 '+labelSize+'px SvaraSerif, Georgia, serif';
  c.textBaseline='middle';c.textAlign='right';
  for(const [v,name] of lanes){
    c.fillStyle=ink;c.fillText(name,left-(compact?10:15),y(v));
    line(left,y(v),right,y(v),color('rule'));
  }
  if(!span){
    // Quiet guide marks a semitone above and below Sa without adding a second scale.
    for(const d of [-100,100]){
      const yy=y(lanes[0][0]+d);
      line(left,yy,right,yy,color('faint'));
    }
  }
  const predicted=cents(plan,time),center=y(predicted);
  const fade=c.createLinearGradient(left,0,right,0);
  for(const [at,opacity] of [[0,'14'],[.32,'65'],[.45,'cc'],[.53,'ff'],[.88,'dc'],[1,'32']]){
    fade.addColorStop(at,gold+opacity);
  }
  c.strokeStyle=fade;c.lineWidth=2.3;c.beginPath();
  for(let i=left;i<=right;i+=1.2)c.lineTo(i,y(cents(plan,time+(i-now)/px)));
  c.stroke();
  if(running)line(now,top,now,height-top,color('rule'));
  c.strokeStyle=gold;c.lineWidth=1.8;
  dot(now,center,6,color('bg'));c.stroke();
  if(!running)dot(now,center,2.3,gold);
  let prev=null;
  for (const pt of history){
    const xx=x(pt.t);
    if(xx<left||pt.value===null){prev=null;continue}
    const yy=Math.min(height-4,Math.max(4,y(pt.value)));
    const paint=pt.locked?teal:ink;
    c.globalAlpha=Math.min(1,Math.max(0,(xx-left)/(now-left)*1.25));
    if(prev&&pt.t-prev.t<.085&&Math.abs(pt.value-prev.v)<230){
      line(prev.xx,prev.yy,xx,yy,paint,pt.locked?4.6:2.6);
    }
    prev={xx,yy,t:pt.t,v:pt.value};
  }
  c.globalAlpha=1;
  if(prev&&time-prev.t<.1){
    const pt=history.at(-1);
    if(pt.locked)dot(prev.xx,prev.yy,17,teal+'22');
    dot(prev.xx,prev.yy,pt.locked?6.5:5,pt.locked?teal:ink);
    if(prev.yy===4||prev.yy===height-4){
      c.fillStyle=muted;c.font='14px system-ui';c.textAlign='center';
      c.fillText(prev.yy===4?'Higher':'Lower',now,prev.yy===4?22:height-22);
    }
  }
}
