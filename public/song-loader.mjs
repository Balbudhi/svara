// One download/decoder per practice session, independent of verse selection.
export class SongLoader {
  constructor(context,request=fetch){
    this.context=context;
    this.request=request;
  }
  cancel(){
    this.pending?.abort();
    this.pending=this.promise=null;
  }
  load(duration){
    if(!this.promise){
      this.pending=new AbortController();
      this.promise=this.decode(duration,this.pending.signal);
    }
    return this.promise;
  }
  async decode(duration,signal,legacy=false){
    let bytes,audio;
    try{
      const request=this.request;
      const res=await request(legacy?'./ram.flac?v=10':'./ram.m4a?v=11',{signal});
      if(!res.ok)throw Error();
      bytes=await res.arrayBuffer();
    }catch{
      if(signal.aborted)return null;
      if(!legacy)return this.decode(duration,signal,true);
      throw Error('Song unavailable. Check your connection and tap Start.');
    }
    if(signal.aborted)return null;
    try{audio=await this.context.decodeAudioData(bytes)}
    catch{
      if(signal.aborted)return null;
      if(!legacy)return this.decode(duration,signal,true);
      throw Error('This browser couldn’t decode the recording. The other exercises are available.');
    }
    if(signal.aborted)return null;
    if(!Number.isFinite(audio.duration)||Math.abs(audio.duration-duration)>.002){
      if(!legacy)return this.decode(duration,signal,true);
      throw Error('Song timing mismatch. Reload the page.');
    }
    return audio;
  }
}
