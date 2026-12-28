// Offline support. The build replaces the two placeholders, so every release gets its own cache.
const VERSION='__VERSION__',FILES=__FILES__;
self.addEventListener('install',e=>e.waitUntil(caches.open('budgetto-'+VERSION).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('budgetto-')&&k!=='budgetto-'+VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.includes('/api/'))return;
  e.respondWith(caches.open('budgetto-'+VERSION).then(async c=>(await c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true}))||fetch(e.request)));
});
