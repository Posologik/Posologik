/* Pont vers Firebase : fournit claude.use('db') et claude.use('user') au code du site */
/* Anti-détournement de clics : Posologik refuse d'être affiché dans le cadre d'un autre site */
if(window.top!==window.self){try{window.top.location.replace(window.location.href)}catch(e){document.documentElement.style.display='none'}}
window.PK_EDITORS=['contact.posologik@gmail.com'];
window.PK_FB=new Promise(r=>{window.__pkfb=r;setTimeout(()=>r(null),12000)});
window.claude={use:n=>window.PK_FB.then(f=>f?f.use(n):null)};
/* Filet de sécurité : si la page n'a toujours rien affiché après 25 s (réseau très lent, script bloqué
   par le navigateur…), on le dit clairement avec un bouton pour réessayer, au lieu d'un chargement sans fin. */
setTimeout(function(){if(window.PK_LOADED)return;var a=document.getElementById('app');if(!a||!a.querySelector('.skel'))return;
 a.innerHTML='<h1>Le chargement est plus long que prévu</h1><p class="mut">Votre connexion semble lente. Réessayez ; si cela persiste, ouvrez posologik.fr dans Safari ou Chrome.</p><button class="btn" id="pkRetry">Réessayer</button>';
 var b=document.getElementById('pkRetry');if(b)b.addEventListener('click',function(){location.reload()})},25000);
