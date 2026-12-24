/* Posologik : fonctionnement hors connexion.
   Réseau d'abord (le site reste toujours à jour), copie locale si la connexion manque.
   Sur téléphone, un réseau faible peut ne jamais répondre : au bout de 6 s, si une copie locale
   existe, on l'affiche plutôt que de laisser la page charger dans le vide. */
const CACHE='posologik-v8';
const SHELL=['/','/css/style.css','/js/bridge.js','/js/firebase.js','/js/app.js','/js/delivre.js','/questions.json','/flash.json','/delivrance.json','/icon-192.png','/favicon.png','/a-propos.html','/mentions-legales.html','/confidentialite.html','/entrainement/','/entrainement/avk/','/entrainement/contraception/','/entrainement/stupefiants/','/entrainement/ains/','/entrainement/antibiotiques/','/entrainement/ipp/','/entrainement/insulines/','/entrainement/methotrexate/','/entrainement/lithium/','/listes/medicaments-exception/','/listes/ordonnance-securisee/','/listes/prescription-initiale-hospitaliere/','/css/page.css','/js/stats.js','/js/confidentialite.js','/fonts/fonts.css','/fonts/atkinson-hyperlegible-400-latin.woff2','/fonts/atkinson-hyperlegible-700-latin.woff2','/fonts/lexend-var-latin.woff2'];
const SLOW=6000;
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).catch(()=>{}).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin)return;
 const local=()=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==='navigate'?caches.match('/'):undefined));
 const net=fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open(CACHE).then(k=>k.put(r,c)).catch(()=>{})}return res});net.catch(()=>{});
 const slow=new Promise(ok=>setTimeout(ok,SLOW)).then(()=>local()).then(m=>m||net);
 e.respondWith(Promise.race([net,slow]).catch(()=>local().then(m=>m||Response.error())))});
