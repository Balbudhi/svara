import {chooseInput} from './input.mjs?v=5';

// Chrome on macOS reports the user's own name followed by “(Bluetooth)”.
// Resolve the system alias to a concrete output and never open its paired input.
const headphones=/\(bluetooth\)|earbuds?|ultra open|open ear|headphones?|quietcomfort|airpods|\bqc\d+/i;
export function headphonesSelected(devices){
  return devices.some(d=>d.kind==='audiooutput'&&d.deviceId==='default'&&headphones.test(d.label));
}
function musicOutput(d){
  return d.kind==='audiooutput'&&d.deviceId&&!/^(default|communications)$/i.test(d.deviceId)
    && headphones.test(d.label)
    && !/hands[ -]?free|\bhfp\b|\bhsp\b|\bag audio\b|\bmono\b|headset|speaker|communications|default/i.test(d.label);
}

export function chooseHeadphones(devices){
  const outputs=devices.filter(musicOutput);
  const system=devices.find(d=>d.kind==='audiooutput'&&d.deviceId==='default');
  if(!system)return outputs.length===1?outputs[0]:null;
  const name=system.label.replace(/^Default\s*[-–]\s*/i,'');
  const matches=outputs.filter(d=>d.label===name);
  return matches.length===1?matches[0]:null;
}

const lostMessage='Headphone output changed. Reconnect your Bluetooth headphones and tap Start.';
export async function bindHeadphones(ctx,md,active,lost){
  if(!ctx.setSinkId||!md?.enumerateDevices)throw Error('Open this link in Chrome on your Mac.');
  const list=await md.enumerateDevices();
  if(!active())throw Error('Stopped');
  if(!list.some(d=>d.kind==='audioinput'&&d.label)){
    throw Error('In Chrome’s site settings, allow Microphone, then reload this page.');
  }
  const input=chooseInput(list);
  if(!/^((macbook( air| pro)?)|imac( pro)?|mac studio|built[ -]?in|internal) mic/i.test(input?.label||'')){
    throw Error('Choose the built-in Mac microphone in Sound settings and tap Start.');
  }
  const output=chooseHeadphones(list);
  if(!output)throw Error('Connect your Bluetooth headphones to this Mac and select them in Control Center → Sound.');
  try{await ctx.setSinkId(output.deviceId)}
  catch{throw Error('Chrome couldn’t select your Bluetooth headphones. Check the output in Control Center.')}
  if(!active())throw Error('Stopped');

  let closed=false;
  const bound=()=>ctx.sinkId===output.deviceId&&ctx.destination.maxChannelCount!==1;
  async function check(){
    const now=await md.enumerateDevices();
    if(closed||!active()||!bound()||!now.some(d=>musicOutput(d)&&d.deviceId===output.deviceId)){
      throw Error(lostMessage);
    }
  }
  function close(){
    if(closed)return;
    closed=true;
    md.removeEventListener('devicechange',changed);
    ctx.removeEventListener('sinkchange',verifySink);
    ctx.removeEventListener('error',fail);
  }
  function fail(){
    if(closed||!active())return;
    close();lost(lostMessage);
  }
  function changed(){check().catch(fail)}
  function verifySink(){if(!bound())fail()}

  md.addEventListener('devicechange',changed);
  ctx.addEventListener('sinkchange',verifySink);
  ctx.addEventListener('error',fail);
  try{await check()}catch(error){close();throw error}
  return {input,output,check,close};
}
