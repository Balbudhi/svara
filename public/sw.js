// Only the app shell is installed. Recordings enter the cache on first use.
// Increment the version when publishing a change to any fixed-name asset.
const name='svara-shell-11';
const shell=['/','/credits.html?v=11','/style.css?v=11','/manifest.webmanifest?v=3',
 '/fonts/cormorant-garamond-normal.woff2','/fonts/inter-normal.woff2',
 '/icons/svara.svg?v=3','/icons/32.png?v=3','/icons/180.png?v=3','/icons/192.png?v=3','/icons/512.png?v=3',
 '/songs.mjs?v=10','/pitch.mjs',...['app','assets','music','controls','echo','input','output','song-loader','trace'].map(id=>'/'+id+'.mjs?v=11')];
const media=['/ram.m4a?v=11','/ram.flac?v=10','/strings.flac?v=11','/sargam.flac?v=11','/sargam.pcm','/guide.pcm'];
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(shell))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('svara-shell-')&&key!==name)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url),path=u.pathname+u.search;
  if(r.method!=='GET'||u.origin!==self.location.origin||r.headers.has('range'))return;
  if(!shell.includes(path)&&!media.includes(path))return;
  e.respondWith((async()=>{
    const c=await caches.open(name).catch(()=>null);
    if(!c)return fetch(r);
    const stored=await c.match(r);
    if(stored)return stored;
    const res=await fetch(r);
    if(res.status===200)await c.put(r,res.clone()).catch(()=>{});
    return res;
  })());
});
