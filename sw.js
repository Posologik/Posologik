/* Posologik : fonctionnement hors connexion.
   Réseau d'abord (le site reste toujours à jour), copie locale si la connexion manque. */
const CACHE='posologik-v2';
const SHELL=['/','/css/style.css','/js/bridge.js','/js/firebase.js','/js/app.js','/questions.json','/flash.json','/icon-192.png','/favicon.png','/a-propos.html','/mentions-legales.html','/confidentialite.html','/css/page.css','/js/stats.js','/js/confidentialite.js','/fonts/fonts.css','/fonts/atkinson-hyperlegible-400-latin.woff2','/fonts/atkinson-hyperlegible-700-latin.woff2','/fonts/lexend-var-latin.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).catch(()=>{}).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith(fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open(CACHE).then(k=>k.put(r,c)).catch(()=>{})}return res})
  .catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==='navigate'?caches.match('/'):undefined)).then(m=>m||Response.error())))});
