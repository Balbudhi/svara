import {plan,syllables} from './music.mjs';

export {$,state,practice,controls,resetCue,cue,status};
const $=id=>document.getElementById(id);
const groups={hold:'Hold',slide:'Glide',turn:'Turn',scales:'Scales'};
const scales={north:'Bilāval',south:'Māyāmāḷavagauḷa',major:'Major'};
const turns={turn:'Up',dip:'Down',wave:'Double'};
const state={group:'hold',hold:0,slide:1,turn:'turn',scales:'north',root:150};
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
  $('notes').className=['turn','scales'].includes(g)?'options':'';
  const items=g==='turn'?turns:g==='scales'?scales:{...syllables};
  if(g==='slide')delete items[0];
  $('trace').classList.toggle('hold',g==='hold');
  $('notes').setAttribute('aria-label',g==='slide'?'Glide from Sa to this note and back':g==='turn'?'Turn shape':g==='scales'?'Scale':'Hold this note');
  choices('notes',items,state[g],v=>state[g]=['hold','slide'].includes(g)?Number(v):v);
}
choices('modes',groups,state.group,g=>{state.group=g;noteChoices()});
noteChoices();
const roots=Array.from({length:23},(_,i)=>150*2**((i-10)/12));
let key=10;
function update(){
  const g=state.group;
  state.root=roots[key];
  practice=plan(g==='scales'?state.scales:g==='turn'?state.turn:g,g==='turn'?1:state[g]);
  clearTimeout(pitchTimer);cue();
  $('down').disabled=key===0;$('up').disabled=key===roots.length-1;
  onChange();
}
function shiftPitch(step){
  if(!roots[key+step])return;
  key+=step;
  update();
  if(!isPlaying()){
    const distance=Math.abs(key-10);
    cue(!distance?'Starting pitch':distance+(distance===1?' step ':' steps ')+(key>10?'higher':'lower'));
    pitchTimer=setTimeout(()=>cue(),1400);
  }
}
$('down').onclick=()=>shiftPitch(-1);
$('up').onclick=()=>shiftPitch(1);
