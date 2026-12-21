// PWA-UI-004. Список файлов привязан к конкретному выпуску.
'use strict';
const inventory = {"./":"f8bdd104a0ddaf526dc1416f2cc22e094b8b933324b13da730226a6460e14010","./geo/index.html":"b50c4e9878fd995ef84c33ee5a2f7e6e1307673a6164cba49694057dddbd4a43","./geo/leaflet.css":"337bfca5cabd03b39815b2700febe2b3b7edf55921c59cd49f88ecb328212303","./geo/leaflet.js":"db49d009c841f5ca34a888c96511ae936fd9f5533e90d8b2c4d57596f4e5641a","./geo/map.css":"a52feaf538c6cb147a554be86439f99fb221e48fdaeb1d598b1b909b96c52194","./geo/map.js":"7840b93a21c527211f0806142d28d033a1420ebdd372baaa9f3d8a26bbb0f6c4","./icon.svg":"2ea9e509fdb0df54660b5cd65ea97d0eb71840a902f6df0454cba46918564543","./index.html":"f8bdd104a0ddaf526dc1416f2cc22e094b8b933324b13da730226a6460e14010","./manifest.json":"beb40fbddb0b07f85cfc21a3deb51f1187518cf1eb54c0193457e7c27a595e90"};
const scope = self.registration.scope;
const prefix = 'cruze-hud-gr2:' + scope + '#';
const name = prefix + 'ui004-745a2029356d1e51bac3';
const known = new Map(Object.entries(inventory).map(([key,sum])=>[new URL(key,scope).href,sum]));
async function checked(url) {
  const r=await fetch(url,{cache:'no-store',redirect:'error',credentials:'omit'});
  if(!r.ok || r.status!==200) throw new Error('Incomplete release');
  const bytes=await r.clone().arrayBuffer();
  const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes).replace(/\r\n/g,'\n');
  const digest=await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hex=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  if(hex!==known.get(url)) throw new Error('Release file mismatch');
  return r;
}
self.addEventListener('install', event=>event.waitUntil((async()=>{
  const files=await Promise.all([...known.keys()].map(async url=>[url,await checked(url)]));
  const cache=await caches.open(name);
  for(const [url,r] of files) await cache.put(url,r);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event=>event.waitUntil((async()=>{
  await self.clients.claim();
  for(const k of await caches.keys()){
    if(k.startsWith(prefix) && k!==name) await caches.delete(k);
    if(k==='cruze-hud-v490-2'||k==='cruze-hud-geo-pwa-004a'){
      const c=await caches.open(k), entries=await c.keys();
      if(entries.length && entries.every(q=>q.url.startsWith(scope))) await caches.delete(k);
    }
  }
})()));
self.addEventListener('fetch', event=>{
  const r=event.request;
  if(r.method!=='GET' || r.headers.has('range') || !known.has(r.url)) return;
  event.respondWith((async()=>{
    const c=await caches.open(name);
    const saved=await c.match(r.url);
    if(saved) return saved;
    const fresh=await checked(r.url);
    await c.put(r.url,fresh.clone());
    return fresh;
  })());
});
