import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('the offline shell covers all imports, caches guides on demand and never caches another origin',async()=>{
 const handlers={};
 const stored=new Map();
 const cache={addAll:async files=>files.forEach(x=>stored.set(new URL(x,'https://svara.eeshan.xyz/').href,x)),
   put:async(req,res)=>stored.set(req.url,res),match:async req=>stored.get(req.url)};
 const self={location:{origin:'https://svara.eeshan.xyz'},addEventListener:(type,fn)=>handlers[type]=fn,clients:{claim:async()=>{}}};
 const caches={open:async()=>cache,keys:async()=>[]};
 let calls=0;
 const response={ok:true,status:200,clone:()=>response};
 runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),{self,caches,URL,fetch:async()=>{calls++;return response}});
 let job;
 await handlers.install({waitUntil:x=>job=x});await job;
 assert.ok(stored.has('https://svara.eeshan.xyz/'));
 for(const url of stored.keys()){
  const path=new URL(url).pathname;
  assert.doesNotMatch(path,/flac|m4a|pcm/);
  const file=new URL('../public'+(path==='/'?'/index.html':path),import.meta.url);
  assert.ok(existsSync(file),path);
  if(/mjs|html/.test(file.pathname)){
    for(const m of readFileSync(file,'utf8').matchAll(/(?:src=|from )['"](\.\/[^'"]+\.mjs[^'"]*)/g))
       assert.ok(stored.has(new URL(m[1],url).href),m[1]);
  }
 }
 const event=url=>handlers.fetch({request:{method:'GET',url,headers:{has:()=>false}},respondWith:result=>job=result});
 event('https://example.org/ram.m4a?v=11');
 assert.equal(calls,0);
 for(let i=0;i<2;i++){event('https://svara.eeshan.xyz/ram.m4a?v=11');assert.equal(await job,response)}
 assert.equal(calls,1);
});

test('audio is delivered while an offline cache write is still pending',async()=>{
  let handle,response,done,release;
  const disk=new Promise(resolve=>release=resolve);
  const self={location:{origin:'https://svara.eeshan.xyz'},addEventListener:(name,fn)=>{if(name==='fetch')handle=fn}};
  const caches={open:async()=>({match:async()=>null,put:()=>disk})};
  const audio={status:200,clone:()=>audio};
  runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),{self,caches,URL,fetch:async()=>audio});
  handle({request:{url:self.location.origin+'/ram.m4a?v=11',method:'GET',headers:{has:()=>false}},
    respondWith:value=>response=value,waitUntil:value=>done=value});
  const early=await Promise.race([response,new Promise(resolve=>setImmediate(()=>resolve(null)))]);
  release();
  await done;
  assert.equal(early,audio);
});
