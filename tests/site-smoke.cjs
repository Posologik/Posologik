// Test automatique du site Posologik (sans compte) : à lancer avant chaque publication.
// Usage : npm install --no-save playwright && npx playwright install chromium && node tests/site-smoke.cjs
// Il sert le dépôt sur un petit serveur local, puis vérifie les données et le parcours principal.
const http = require('http'), fs = require('fs'), path = require('path');
const {chromium} = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const TYPES = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json','.xml':'application/xml','.txt':'text/plain'};
let fails = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };

// 1. Données : JSON valides, questions complètes, identifiants uniques
const Q = JSON.parse(fs.readFileSync(path.join(ROOT, 'questions.json'), 'utf8'));
const F = JSON.parse(fs.readFileSync(path.join(ROOT, 'flash.json'), 'utf8'));
const qs = Q.questions || [];
ok(qs.length > 0, `questions.json : ${qs.length} questions`);
const bad = qs.filter(q => !q.id || !q.q || !q.c || (q.yn ? typeof q.ans != 'boolean' : (!Array.isArray(q.o) || q.o.length < 2 || q.o.some(o => !o || typeof o != 'string'))));
ok(bad.length == 0, 'questions complètes (id, catégorie, énoncé, au moins 2 réponses, ou oui/non)' + (bad.length ? ' : ' + bad.map(q => q.id).join(', ') : ''));
const ids = [...qs, ...(F.items || [])].map(q => q.id), dup = ids.filter((x, i) => ids.indexOf(x) != i);
ok(dup.length == 0, 'identifiants uniques' + (dup.length ? ' : ' + dup.join(', ') : ''));
const flashBad = (F.items || []).filter(x => !x.id || !x.date || !Array.isArray(x.o));
ok(flashBad.length == 0, `flash.json : ${(F.items || []).length} actus valides`);

// « Je délivre ? » : listes officielles lisibles, cas complets et parties équilibrées
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'delivrance.json'), 'utf8')), PK = require(path.join(ROOT, 'js/delivre.js'));
const cas = [...D.cas, ...D.l.flatMap(PK.casDe)];
ok(D.l.length > 400 && cas.length > 900, `delivrance.json : ${D.l.length} règles, ${cas.length} cas (relevé du ${D.date})`);
const casBad = cas.filter(c => !c.q || !c.faut || !c.w || !c.tip || !c.m || typeof c.ans != 'boolean' || !/^https:\/\/(www\.meddispar\.fr|base-donnees-publique\.medicaments\.gouv\.fr)\//.test(c.u) || /undefined|null|NaN/.test(JSON.stringify(c)));
ok(casBad.length == 0, 'cas « Je délivre ? » complets, avec leur source officielle' + (casBad.length ? ' : ' + casBad.slice(0, 3).map(c => c.q).join(' | ') : ''));
ok(PK.CATS.every(([k]) => { for (let i = 0; i < 50; i++) { const t = PK.tirer(D.l, D.cas, k); if (t.length != 10 || t.filter(c => c.ans).length != 5 || new Set(t.map(c => c.m)).size != 10) return false; } return true; }), 'parties de 10 cas : autant de oui que de non, jamais deux fois le même médicament');

// Soutien : jamais de lien de paiement de test, ni de mentions légales incomplètes en ligne
const sou = (fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8').match(/const SOUTIEN=(null|\{[^}]*\})/) || [])[1] || '', liens$ = sou.match(/https:[^']+/g) || [];
ok(sou == 'null' || (liens$.length == 5 && new Set(liens$).size == 5 && liens$.every(l => /^https:\/\/(buy|donate)\.stripe\.com\/(?!test_)\w+$/.test(l))), 'soutien : 5 liens de paiement réels, ou bouton masqué');
ok(!/\[[^\]]*(compléter|publication)\]/.test(['mentions-legales.html', 'confidentialite.html'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('')), 'pages légales : aucun champ à compléter');

// 2. Parcours dans un vrai navigateur
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(res);
}).listen(0, async () => {
  const URL = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  try {
    await p.goto(URL);
    await p.getByRole('button', {name: 'Commencer'}).waitFor({timeout: 10000});
    ok(true, 'accueil : le quiz du jour s’affiche');
    ok(await p.waitForFunction(() => document.querySelector('script[src="/js/firebase.js"]'), null, {timeout: 6000}).then(() => true, () => false) && !/firebase\.js/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')), 'vitesse : les comptes se chargent après l’accueil');
    await p.setViewportSize({width: 390, height: 664}); const go = await p.locator('[data-a="start"]').boundingBox();
    ok(go.y + go.height < 664 && await p.locator('#app .btn:visible').count() == 1, 'premier passage : un seul bouton, visible sans défiler sur téléphone');
    await p.locator('#bMenu').click(); await p.keyboard.press('Escape');
    ok(await p.locator('#menu').isHidden() && await p.evaluate(() => document.activeElement.id == 'bMenu'), 'clavier : Échap ferme le menu et rend le focus au bouton');
    await p.locator('#bMenu').click(); await p.locator('[data-m="s:acc-wk"]').click();
    ok(await p.locator('#acc-wk .week').isVisible(), 'menu : « Ma semaine » s’ouvre, même rangée dans un groupe');
    await p.setViewportSize({width: 1280, height: 720}); await p.goto(URL);
    await p.getByRole('button', {name: 'Commencer'}).click();
    let n = 0;
    for (let i = 0; i < 5; i++) {
      await p.locator('.opt').first().waitFor({timeout: 5000});
      if (i == 0) {
        await p.locator('.opt').first().click();
        await p.locator('[data-open]').first().click();
        ok(await p.getByText('Connecte-toi pour signaler une erreur').isVisible(), 'signalement sans compte : connexion demandée');
        await p.locator('.flag [data-x]').first().click();
      } else await p.locator('.opt').first().click();
      n++;
      const next = p.getByRole('button', {name: /Continuer|Question suivante|Suivante|Voir mon résultat|Résultat/});
      if (i < 4 && await next.count()) await next.first().click();
    }
    ok(n == 5, '5 questions du jour jouées');
    const saved = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('pharmaj') || '{}').days || {}; return Object.values(d).map(x => (x.res || []).length); });
    ok(saved.some(x => x >= 1), 'réponses enregistrées sur l’appareil');
    // Fin du quiz sans compte : la création de compte est proposée sous le score, jamais à un joueur connecté
    await p.evaluate(() => { window.PKAUTH = {current: () => null}; });
    await p.getByRole('button', {name: 'Voir mon résultat'}).click();
    ok(/classement/.test(await p.locator('.savec').innerText()), 'fin du quiz sans compte : création de compte proposée');
    await p.locator('[data-a="save"]').click();
    ok(await p.getByRole('heading', {name: 'Créer mon compte gratuit'}).isVisible() && await p.locator('#au:not(.alt)').count() == 1, 'le formulaire met la création de compte en premier');
    await p.locator('#ab').click(); await p.evaluate(() => { window.PKAUTH = {current: () => ({email: 'essai@exemple.fr', verified: true})}; });
    await p.locator('[data-a="review"]').click();
    ok(await p.locator('.savec').count() == 0, 'joueur connecté : pas de proposition de compte');
    // Même quiz pour tous : l'historique du joueur ne change pas le tirage, et la semaine suit le planning
    const flashDu = d => (F.items || []).some(x => x.date == d), toutes = qs.map(q => q.id);
    const historiques = [{seen: [], wrong: []}, {seen: toutes, wrong: []}, {seen: toutes.filter((_, i) => i % 2), wrong: toutes.filter((_, i) => i % 4 == 1)}];
    const tirage = async (jour, h) => {
      const c = await b.newContext(); await c.addInitScript(x => { if (!localStorage.getItem('pharmaj')) localStorage.setItem('pharmaj', x); }, JSON.stringify({days: {}, ...h}));
      const g = await c.newPage(); await g.clock.setFixedTime(new Date(jour + 'T12:00:00')); await g.goto(URL);
      await g.getByRole('button', {name: 'Commencer'}).click(); await g.locator('.opt').first().click();
      const r = await g.evaluate(() => (Object.values(JSON.parse(localStorage.getItem('pharmaj')).days)[0] || {}).ids || []); await c.close(); return r;
    };
    let pareil = true, cinq = true, suit = true;
    for (let i = 0; i < 8; i++) { // les 7 jours du planning, puis un jour hors planning
      const jour = new Date(Date.parse(Q.lundi) + i * 864e5).toISOString().slice(0, 10), t = [];
      for (const h of historiques) t.push(await tirage(jour, h));
      pareil = pareil && t.every(x => x.join() == t[0].join()); cinq = cinq && new Set(t[0]).size == 5;
      if (i < 7) suit = suit && Q.jours[i].filter(id => !t[0].includes(id)).length <= (flashDu(jour) ? 1 : 0);
    }
    ok(pareil, 'même quiz du jour quel que soit l’historique du joueur');
    ok(cinq, '5 questions différentes chaque jour, même hors planning');
    ok(suit, 'le quiz du jour suit le planning de la semaine');
    // Référencement : chaque page du plan du site porte ses balises, sans titre ni description en double
    const adresses = [...fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').matchAll(/<loc>https:\/\/posologik\.fr(.*?)<\/loc>/g)].map(m => m[1]), titres = new Set(), textes = new Set(), manque = [];
    for (const a of adresses) {
      const h = fs.readFileSync(path.join(ROOT, a.endsWith('/') ? a + 'index.html' : a), 'utf8'), lit = r => (h.match(r) || [])[1];
      titres.add(lit(/<title>(.+?)<\/title>/)); textes.add(lit(/<meta name="description" content="(.+?)">/));
      if (lit(/<link rel="canonical" href="(.+?)">/) != 'https://posologik.fr' + a) manque.push(a + ' canonique');
      for (const o of ['title', 'description', 'image', 'url']) if (!lit(new RegExp(`<meta property="og:${o}" content="(.+?)">`))) manque.push(a + ' og:' + o);
      if (!h.includes('href="/favicon.png"')) manque.push(a + ' favicon');
      if (/<img(?![^>]*\salt=)/.test(h)) manque.push(a + ' alt');
    }
    ok(!manque.length && ![...titres, ...textes].includes(undefined) && titres.size == adresses.length && textes.size == adresses.length, `référencement : ${adresses.length} pages avec titre et description uniques, adresse canonique, aperçu de partage et favicon ${manque.join(', ')}`);
    const accueil = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    ok(adresses.filter(a => /^\/(entrainement|listes)\//.test(a)).every(a => accueil.includes(`href="${a}"`)), 'accueil sans JavaScript : liens vers toutes les pages publiques');
    await p.goto(URL + 'a-propos.html'); ok((await p.title()).length > 0, 'page À propos');
    // S'entraîner : deux menus, et des pages par thème ouvertes à tous
    await p.goto(URL + '#themes'); await p.locator('#acc-th[open]').waitFor({timeout: 10000});
    ok(true, 'lien /#themes : le menu « Par thème » s’ouvre');
    ok(await p.locator('#acc-ct').count() == 1 && await p.locator('#acc-ct .cats button').count() > 5, 'menu « Par catégorie » : catégories présentes');
    const liens = await p.locator('#acc-th .cats a').evaluateAll(x => x.map(a => a.getAttribute('href'))), plan = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
    ok(liens.length > 0, `${liens.length} thèmes proposés`);
    for (const l of liens) {
      const r = await p.goto(URL + l.slice(1));
      ok(r.ok() && await p.locator('.qz').count() == 6 && plan.includes('https://posologik.fr' + l), `page ${l} : 6 QCM corrigés, présente dans le plan du site`);
    }
    await p.locator('.fin .cta').click();
    await p.getByRole('heading', {name: 'Réservé aux membres'}).waitFor({timeout: 10000});
    ok(!p.url().includes('#'), 'entraînement sur un thème sans compte : compte gratuit proposé');
    // Je délivre ? : réservé aux membres, puis une partie complète et les listes avec un compte simulé
    await p.goto(URL + 'a-propos.html'); await p.goto(URL); await p.locator('#acc-tr > summary').click(); await p.locator('#acc-dl summary').click(); await p.locator('[data-dl="securisee"]').click();
    ok(await p.getByRole('heading', {name: 'Réservé aux membres'}).waitFor({timeout: 10000}).then(() => true, () => false), '« Je délivre ? » sans compte : compte gratuit proposé');
    // Membre (compte simulé, pseudo déjà choisi) qui clique avant que son compte soit chargé : la partie s'ouvre, sans « Réservé aux membres »
    const pl = await b.newPage(); pl.on('pageerror', e => errs.push(e.message));
    await pl.addInitScript(() => localStorage.setItem('pharmaj', JSON.stringify({days: {}, wrong: [], seen: [], flags: [], pseudo: 'Essai', t: 1})));
    await pl.route('**/js/firebase.js', async r => { await new Promise(s => setTimeout(s, 1500)); await r.fulfill({contentType: 'text/javascript', body: `window.PKAUTH = {current: () => ({email: 'essai@exemple.fr', verified: true})}; window.__pkfb({use: () => null});`}); });
    await pl.goto(URL, {waitUntil: 'commit'}); await pl.locator('#acc-tr > summary').click(); await pl.locator('#acc-dl summary').click(); await pl.locator('[data-dl="exception"]').click();
    ok(!await pl.evaluate(() => !!window.PKAUTH) && await pl.locator('.opt').first().waitFor({timeout: 8000}).then(() => true, () => false), 'comptes lents : un membre qui clique tôt accède à sa partie');
    for (let i = 0; i < 10; i++) { await pl.locator('.opt').nth(i % 2).click(); await pl.locator('#nx').click(); }
    ok(await pl.locator('.dll li').count() == 10, '« Je délivre ? » : partie de 10 cas jouée, bilan affiché');
    await pl.locator('#dlL').click(); await pl.locator('#dlC').fill('pregabaline');
    ok(/Ordonnance sécurisée/.test(await pl.locator('#dlO').innerText()), 'listes complètes : recherche d’un médicament');
    await pl.close();
    // Classement : 10 places, même rang pour les ex æquo, y compris au-delà de la 10e ligne (base simulée)
    const pr = await b.newPage(); pr.on('pageerror', e => errs.push(e.message));
    await pr.route('**/js/firebase.js', async r => { await new Promise(s => setTimeout(s, 1500)); await r.fulfill({contentType: 'text/javascript', body: `
      const J = [['Zoe',30],['Ana',25],['Ben',25],['Cam',20],['Dan',18],['Eve',15],['Fay',12],['Gus',11],['Hal',10],['Ida',7],['Jo',7],['Kim',7],['Lou',2]].map(([p,n],i) => ({id:'u'+i,p,n}));
      const f = (x,k) => ({id:x.id,p:x.p,[k]:x.n});
      window.__pkfb({use: n => n=='db' ? {collection:()=>({onSnapshot(){}}), top:async(p,k,n)=>J.slice(0,n).map(x=>f(x,k)), same:async(p,k,v)=>J.filter(x=>x.n==v).map(x=>f(x,k))} : {id:async()=>{throw Error('signed-out')}}});`}); }); // base lente : le classement l'attend au lieu de s'afficher « indisponible »
    await pr.goto(URL, {waitUntil: 'commit'}); await pr.locator('#acc-pg > summary').click(); await pr.locator('[data-a="rank"]').first().click(); await pr.locator('.rank li').first().waitFor({timeout: 10000});
    const rg = await pr.locator('.rank li').evaluateAll(x => x.map(l => l.querySelector('.rpos').getAttribute('aria-label') + ' ' + l.querySelector('.rname b').textContent));
    ok(rg.join() == '1er Zoe,2e ex æquo Ana,2e ex æquo Ben,4e Cam,5e Dan,6e Eve,7e Fay,8e Gus,9e Hal,10e ex æquo Ida,10e ex æquo Jo,10e ex æquo Kim', 'classement : top 10, ex æquo au même rang et tous affichés');
    await pr.close();
    // Compte dont l'email n'est pas confirmé : prévenu dès l'accueil ; une fois confirmé, ses jours joués sont rattrapés
    for (const confirme of [false, true]) {
      const pv = await b.newPage(); pv.on('pageerror', e => errs.push(e.message));
      await pv.addInitScript(() => { const n = new Date(), d = Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5), j = (k, bonus) => ({done: true, res: [0,1,2,3,4].map(i => i < k), picks: [], bonus});
        localStorage.setItem('pharmaj', JSON.stringify({days: {[d-2]: j(3, false), [d-1]: j(4, true), [d]: j(4, true)}, wrong: [], seen: [], flags: [], pseudo: 'Essai', t: 1})); });
      await pv.route('**/js/firebase.js', r => r.fulfill({contentType: 'text/javascript', body: `
        const V = ${confirme}, B = {}; window.ECRITS = [];
        window.PKAUTH = {current: () => ({email: 'essai@exemple.fr', verified: V}), sendVerify: async () => { window.ENVOIS = (window.ENVOIS || 0) + 1; }, refreshVerified: async () => false};
        window.__pkfb({use: n => n=='db' ? {collection:()=>({onSnapshot(){}}), top:async()=>[], doc:p=>({get:async()=>B[p]?{data:()=>B[p]}:null, delete:async()=>{}, set:async v=>{if(!V&&/^(pseudos|classement)/.test(p))throw Error('refus');B[p]=v;if(p.startsWith('classement'))ECRITS.push(v.jp)}})} : {id:async()=>'moi',canEdit:async()=>false}});`}));
      await pv.goto(URL); await pv.getByText('Connecté :').waitFor({state: 'attached', timeout: 10000}); await pv.waitForTimeout(1000);
      const boite = await pv.locator('#app .vfy').count(), fenetre = await pv.locator('.psm .vfy').count(), ecrits = (await pv.evaluate(() => window.ECRITS)).join();
      ok(confirme ? boite == 0 && fenetre == 0 && ecrits == '3,5,5' : boite == 1 && fenetre == 1 && ecrits == '', confirme ? 'email confirmé : les jours déjà joués sont rattrapés au classement' : 'email non confirmé : fenêtre à la connexion et rappel sur l’accueil');
      if (!confirme) {
        if (process.env.APERCU) { await pv.setViewportSize({width: 390, height: 844}); await pv.waitForTimeout(6000); await pv.screenshot({path: process.env.APERCU}); }
        await pv.locator('.psm [data-v="send"]').click(); await pv.locator('.psm [data-v="msg"]', {hasText: 'Email envoyé'}).waitFor({timeout: 5000});
        await pv.locator('.psm [data-v="done"]').click(); await pv.locator('.psm [data-v="msg"]', {hasText: 'pas encore confirmée'}).waitFor({timeout: 5000});
        ok(await pv.evaluate(() => window.ENVOIS) == 1, 'fenêtre : le lien est envoyé une fois');
        await pv.locator('#vfLater').click(); await pv.reload(); await pv.getByText('Connecté :').waitFor({state: 'attached', timeout: 10000}); await pv.waitForTimeout(1000);
        ok(await pv.locator('.psm').count() == 0, 'fenêtre : « Plus tard » la ferme jusqu’à la prochaine visite');
      }
      await pv.close();
    }
  } catch (e) { ok(false, 'parcours : ' + e.message.split('\n')[0]); }
  ok(errs.length == 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close(); srv.close();
  console.log(fails ? `\n${fails} vérification(s) en échec` : '\nTout est bon'); process.exit(fails ? 1 : 0);
});
