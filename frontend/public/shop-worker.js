// Only the generic fallback is stored. Never intercept API, checkout or admin requests.
const cacheName='counter-fallback-v1';
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.add('/counter-offline.html'))));
self.addEventListener('fetch',event=>{
 if(event.request.mode!=='navigate'||new URL(event.request.url).pathname!=='/shop')return;
 event.respondWith(fetch(event.request).catch(()=>caches.match('/counter-offline.html')));
});