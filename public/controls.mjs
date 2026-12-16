import {plan,syllables,modes} from './music.mjs?v=10';

export {$,state,practice,controls,resetCue,cue,status};
const $=id=>document.getElementById(id);
const groups={hold:'Hold',slide:'Glide',turn:'Turn',scales:'Scales',song:'Song'};
const menu=ids=>Object.fromEntries(ids.map(id=>[id,modes[id]]));
const scales=menu(['fifth','grow','sargam','north','south','major']);
const sections=['Opening','Verse 1','Verse 2','Verse 3','Finale'];
const turns={turn:'Up',dip:'Down',wave:'Double',waves:'Waves',drops:'Drops',pairs:'Pairs'};
const state={group:'hold',hold:0,slide:1,turn:'turn',scales:'north',song:'ram',echo:false,position:0,root:150};
let practice=plan('hold',0);
let onChange=()=>{},isPlaying=()=>false;
function controls(change,running){
  onChange=change;isPlaying=running;
  update();
}
function resetCue(){clearTimeout(pitchTimer);cue()}
const status=text=>{$('status').textContent=text};
let pitchTimer;
function cue(text=''){
  const el=$('cue');
  if(el.textContent!==text)el.textContent=text;
}
function choices(id,entries,current,change){
  const nav=$(id);
  nav.replaceChildren(...Object.entries(entries).map(([value,label])=>{
    const btn=document.createElement('button');
    btn.type='button';btn.textContent=label;
    if(label==='Ṡa')btn.setAttribute('aria-label','High Sa');
    btn.setAttribute('aria-pressed',String(value===String(current)));
    btn.onclick=()=>{
      if(btn.getAttribute('aria-pressed')==='true')return;
      change(value);
      nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
      update();
    };
    return btn;
  }));
}
function noteChoices(){
  const g=state.group;
  $('notes').className=['turn','scales','song'].includes(g)?'options '+g:'';
  const items=g==='turn'?turns:g==='scales'?scales:{...syllables};
  if(g==='slide')delete items[0];
  $('trace').classList.toggle('hold',g==='hold');
  $('notes').setAttribute('aria-label',g==='slide'?'Glide from Sa to this note and back':g==='turn'?'Turn shape':g==='scales'?'Scale':g==='song'?'Song':'Hold this note');
  if(g==='song'){
    $('notes').replaceChildren();
    return;
  }
  choices('notes',items,state[g],v=>state[g]=['hold','slide'].includes(g)?Number(v):v);
}
choices('modes',groups,state.group,g=>{state.group=g;noteChoices()});
noteChoices();
const roots=Array.from({length:23},(_,i)=>150*2**((i-10)/12));
let key=10,section=0;
function hasVoice(){return practice.mode==='sargam'}
let lastLine,word=-1;
export function lyrics(time,running){
  const el=$('words');
  if(!practice.words){
    if(lastLine){el.replaceChildren();lastLine=null}
    return;
  }
  const t=time%practice.duration;
  if(practice.sections){
    section=practice.sections.findLastIndex(at=>at<=t);
    state.position=practice.sections[section];
    const title='Mere Ram Tum · '+sections[section];
    if($('notes').textContent!==title)$('notes').textContent=title;
  }
  const line=practice.words.findLast(row=>row[0]<=t);
  if(line!==lastLine){
    lastLine=line;word=-2;
    el.replaceChildren(...['hi','hi-Latn'].map((lang,k)=>{
      const row=document.createElement('div');
      row.lang=lang;
      for(const token of line[k+1].split(' ')){
        const span=document.createElement('span');
        span.textContent=token;
        if(row.childElementCount)row.append(' ');
        row.append(span);
      }
      return row;
    }));
  }
  const active=running?line[3].findLastIndex(at=>at<=t):-1;
  if(active===word)return;
  word=active;
  for(const row of el.children){
    Array.from(row.children).forEach((span,i)=>span.classList.toggle('lit',i===word));
  }
}
function update(){
  const g=state.group;
  practice=plan(['scales','turn','song'].includes(g)?state[g]:g,g==='turn'?1:state[g]);
  const fixed=hasVoice();
  state.position=practice.sections?.[section]??0;
  state.root=practice.root??roots[key];
  clearTimeout(pitchTimer);cue();
  $('trace').classList.toggle('song',!!practice.words);
  lyrics(state.position,false);
  for(const [id,upper] of [['down',false],['up',true]]){
    const btn=$(id);
    btn.textContent=practice.sections?(upper?'Next verse':'Previous'):fixed?(upper?'Echo':'Together'):(upper?'Higher pitch':'Lower pitch');
    btn.disabled=!practice.words&&key===(upper?roots.length-1:0);
    if(fixed)btn.setAttribute('aria-pressed',String(upper===state.echo));
    else btn.removeAttribute('aria-pressed');
  }
  onChange();
}
function shiftPitch(step){
  if(practice.sections){
    section=(section+step+sections.length)%sections.length;
    update();
    return;
  }
  if(hasVoice()){
    if(state.echo!==(step>0)){state.echo=step>0;update()}
    return;
  }
  const k=key+step;
  if(!roots[k])return;
  key=k;
  update();
  if(!isPlaying()){
    const distance=Math.abs(k-10);
    cue(!distance?'Starting pitch':distance+(distance===1?' step ':' steps ')+(k>10?'higher':'lower'));
    pitchTimer=setTimeout(()=>cue(),1400);
  }
}
$('down').onclick=()=>shiftPitch(-1);
$('up').onclick=()=>shiftPitch(1);
