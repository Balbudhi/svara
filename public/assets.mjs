// Decode at the original rate. A hardware AudioContext would resample
// the bank and silently change string boundaries and the tonic.
export async function decodeBank(data,rate,frames){
  const context=new OfflineAudioContext(1,1,rate);
  const buffer=await context.decodeAudioData(data);
  if(buffer.sampleRate!==rate||buffer.length!==frames||buffer.numberOfChannels!==1)
    throw Error('Invalid practice recording');
  return Int16Array.from(buffer.getChannelData(0),v=>Math.round(v*32768));
}
