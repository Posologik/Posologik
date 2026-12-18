/* Pont vers Firebase : fournit claude.use('db') et claude.use('user') au code du site */
/* Anti-détournement de clics : Posologik refuse d'être affiché dans le cadre d'un autre site */
if(window.top!==window.self){try{window.top.location.replace(window.location.href)}catch(e){document.documentElement.style.display='none'}}
window.PK_EDITORS=['contact.posologik@gmail.com'];
window.PK_FB=new Promise(r=>{window.__pkfb=r;setTimeout(()=>r(null),12000)});
window.claude={use:n=>window.PK_FB.then(f=>f?f.use(n):null)};
