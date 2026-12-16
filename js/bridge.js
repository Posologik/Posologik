/* Pont vers Firebase : fournit claude.use('db') et claude.use('user') au code du site */
window.PK_EDITORS=['contact.posologik@gmail.com'];
window.PK_FB=new Promise(r=>{window.__pkfb=r;setTimeout(()=>r(null),12000)});
window.claude={use:n=>window.PK_FB.then(f=>f?f.use(n):null)};
