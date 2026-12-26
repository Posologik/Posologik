{
const $=s=>document.querySelector(s),app=$('#app'),L='ABCD';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dayN=(dt=new Date())=>Math.floor(Date.UTC(dt.getFullYear(),dt.getMonth(),dt.getDate())/864e5);
const fromN=n=>new Date(n*864e5);
const fdate=s=>{const[y,m,d]=String(s).split('-');return new Date(Date.UTC(+y,m-1,+d)).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})};
const rng=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const shuffle=(a,r)=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const JOURS=['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'];

let S={days:{},wrong:[],flags:[],size:1,hc:0};
try{S=Object.assign(S,JSON.parse(localStorage.getItem('pharmaj')||'{}'))}catch(e){}
/* Reprise de l'expérience pour les joueurs déjà inscrits avant les niveaux */
if(S.xp===undefined&&Object.keys(S.days||{}).length){let x=0;Object.values(S.days).forEach(D=>{if(!D||!D.done)return;const s=(D.res||[]).filter(v=>v===true).length;x+=s+(D.bonus===true?1:0)+(s==5&&D.bonus===true?1:0);if(s==5&&D.bonus===true)D.perfect=true});S.xp=x;const w=new Set(S.wrong||[]);S.xpIds=(S.seen||[]).filter(id=>!w.has(id))}
let CLOUD='off',cloudT=null,tcT=null;
const save=()=>{S.t=Date.now();try{localStorage.setItem('pharmaj',JSON.stringify(S))}catch(e){}if(CLOUD!='off'){clearTimeout(cloudT);cloudT=setTimeout(pushCloud,1200)}clearTimeout(tcT);tcT=setTimeout(()=>tCheck(),0)};
/* Progression synchronisée sur le compte Posologik du joueur (document privé : data/users/<id>/progress) */
const progRef=()=>DB&&UID?DB.doc('data/users/'+UID+'/progress'):null;
function syncable(){const{size,hc,...rest}=S;return JSON.parse(JSON.stringify(rest))}
async function pushCloud(){const r=progRef();if(!r)return;try{await r.set({s:JSON.stringify(syncable()),t:S.t||Date.now()});CLOUD='ok'}catch(e){CLOUD='err'}showCloud()}
function mergeProg(R){if(!R||typeof R!='object')return;const newer=(R.t||0)>(S.t||0);const A=newer?R:S,B=newer?S:R;
 const days=Object.assign({},A.days||{});Object.entries(B.days||{}).forEach(([k,v])=>{const a=days[k];if(!a||(!a.done&&(v.done||((v.res||[]).length>(a.res||[]).length))))days[k]=v});
 const flags=[...(A.flags||[]),...(B.flags||[])].filter((f,i,arr)=>arr.findIndex(g=>g.t==f.t&&g.qid==f.qid)==i);
 S=Object.assign(S,{days,wrong:Array.isArray(A.wrong)?A.wrong:[],seen:[...new Set([...(A.seen||[]),...(B.seen||[])])],flags,t:Math.max(R.t||0,S.t||0),xp:Math.max(A.xp||0,B.xp||0),pseudo:A.pseudo||B.pseudo||'',xpIds:[...new Set([...(A.xpIds||[]),...(B.xpIds||[])])]});
 if(A.im||B.im){const a=A.im||{},b=B.im||{},won=(a.won||[]).slice();(b.won||[]).forEach(x=>{if(!won.some(y=>y.w==x.w))won.push(x)});S.im={n:Math.min(IM_MAX,a.n||0),saved:[...new Set([...(a.saved||[]),...(b.saved||[])])],won}}
 /* Trophées : on garde l'union, avec la date d'obtention la plus ancienne */
 const tr=Object.assign({},B.tr||{});Object.entries(A.tr||{}).forEach(([k,v])=>{tr[k]=tr[k]?Math.min(tr[k],v):v});S.tr=tr;S.wmax=Math.max(A.wmax||0,B.wmax||0);S.tlx=(A.tlx||0)|(B.tlx||0);S.vis=Object.assign({},B.vis||{},A.vis||{});if(A.don||B.don)S.don=A.don||B.don}
async function pullCloud(){const r=progRef();if(!r)return;try{const s=await r.get();const v=s&&(typeof s.data=='function'?s.data():s);if(v&&v.s){let R=null;try{R=JSON.parse(v.s)}catch(e){}if(R){R.t=v.t||R.t;mergeProg(R);imCheck()}}CLOUD='ok';try{localStorage.setItem('pharmaj',JSON.stringify(S))}catch(e){}await pushCloud()}catch(e){CLOUD='err'}showCloud()}
function showCloud(){const el=document.getElementById('cloud');if(el)el.innerHTML=cloudMsg()}
function cloudMsg(){return CLOUD=='ok'?'☁️ Progression sauvegardée sur votre compte Posologik : retrouvez-la sur tous vos appareils.':CLOUD=='err'?'⚠️ Sauvegarde en ligne indisponible pour le moment : votre progression reste enregistrée sur cet appareil.':'📱 Progression enregistrée sur cet appareil seulement.'}

let DATA=null,ALL=[],BYID={},CATS=[],run=null,DB=null,UID=null,RECEIVED=null,AVIS=null,BASE=[],EDITS={},CANEDIT=false;
const today=()=>dayN(),wIdx=n=>(fromN(n).getUTCDay()+6)%7;
const iso=n=>fromN(n).toISOString().slice(0,10);
/* L'Actu-Flash du jour (à défaut celle du lendemain). Les jours sans nouveauté, on garde la plus récente des 7 derniers jours pour que le bandeau ne disparaisse pas. */
const flashId=n=>{const f=DATA.flash||{};if(f[iso(n)]||f[iso(n+1)])return f[iso(n)]||f[iso(n+1)];for(let k=1;k<=7;k++)if(f[iso(n-k)])return f[iso(n-k)]};
/* Même quiz du jour pour tous les joueurs : le tirage ne dépend que de la date et du planning, jamais de l'historique (S). */
const pickDay=n=>{const R=rng(n*7919+13),planifie=iso(n-wIdx(n))==DATA.lundi,fl=(DATA.flash||{})[iso(n)];
 /* Semaine en cours : les 5 questions du planning. L'Actu-Flash datée du jour remplace la 2e actualité. */
 let ids=planifie?[...new Set(DATA.jours[wIdx(n)]||[])].filter(id=>BYID[id]):[];
 if(fl&&BYID[fl]&&!ids.includes(fl)){const act=ids.filter(id=>BYID[id].c=='Actualité');if(act.length>1)ids=ids.filter(id=>id!=act[act.length-1]);ids=[fl].concat(ids)}
 ids=ids.slice(0,5);
 /* Hors planning, ou question supprimée : on complète avec un tirage commun, sans piocher dans la semaine programmée. */
 const prevues=new Set((DATA.jours||[]).flat()),libres=shuffle(ALL.filter(q=>q.c!='Actualité'&&!q.flash&&!q.yn&&Array.isArray(q.o)&&!prevues.has(q.id)),R),cle=q=>q.th||q.c,themes=new Set(ids.map(id=>cle(BYID[id])));
 const ajoute=q=>{if(q&&ids.length<5&&!ids.includes(q.id)){ids.push(q.id);themes.add(cle(q))}};
 if(!ids.some(id=>BYID[id].c=='Posologie'))ajoute(libres.find(q=>q.c=='Posologie'));
 libres.forEach(q=>{if(!themes.has(cle(q)))ajoute(q)});libres.forEach(ajoute);
 return shuffle(ids,R)};
const dayQs=n=>{const X=S.days[n];const ids=(X&&X.ids)?X.ids:pickDay(n);return ids.map(id=>BYID[id]).filter(Boolean)};
const optsFor=(q,seed)=>q.yn?[{t:'✅ Oui, sans ordonnance',ok:q.ans},{t:'📝 Non, ordonnance obligatoire',ok:!q.ans}]:shuffle(q.o.map((t,i)=>({t,ok:i==0})),rng(seed));
const good=q=>q.yn?(q.ans?'Oui, délivrable sans ordonnance':'Non, ordonnance obligatoire'):q.o[0];
const bonusQ=n=>BYID[(DATA.bonus||[])[wIdx(n)]];
const score=r=>(r||[]).filter(Boolean).length;
const cls=r=>{const s=score(r);return s==5?'p5':s==0?'p0':'pp'};
/* Un jour « tenu » : quiz du jour terminé, ou jour manqué sauvé par une immunité */
const imSaved=d=>!!(S.im&&(S.im.saved||[]).includes(d));
const held=d=>!!(S.days[d]&&S.days[d].done)||imSaved(d);
function streak(){let n=0,d=today();if(!held(d))d--;while(held(d)){n++;d--}return n}

/* Récompense secrète : l'immunité protège la série d'un jour manqué.
   Elle se gagne avec une semaine parfaite (toutes les questions du quiz du jour réussies, du lundi au dimanche),
   une seule par mois, deux en réserve au maximum. Elle s'utilise toute seule. */
const IM_MAX=2;
const perfectDay=d=>{const X=S.days[d];return !!(X&&X.done&&(X.res||[]).length&&(X.res||[]).every(v=>v===true))};
function imEarn(){const d=today();if(wIdx(d)!=6)return false;const mon=d-6;for(let i=0;i<7;i++)if(!perfectDay(mon+i))return false;
 const im=S.im=S.im||{n:0,saved:[],won:[]};im.won=im.won||[];const m=iso(d).slice(0,7);
 if(im.won.some(w=>w.w==mon||w.m==m)||(im.n||0)>=IM_MAX)return false;
 im.n=(im.n||0)+1;im.won.push({w:mon,m});return true}
function imUse(){const im=S.im;if(!im||!im.n)return 0;const d=today();let last=d-1,gap=0;
 while(gap<=IM_MAX&&!held(last)){last--;gap++}
 if(!gap||gap>im.n||!held(last))return 0;
 im.saved=im.saved||[];for(let k=1;k<=gap;k++)im.saved.push(last+k);im.n-=gap;save();return gap}
function imCheck(){const g=imUse();if(g)alertMsg(g>1?'🛡️ '+g+' immunités ont protégé votre série.':'🛡️ Une immunité a protégé votre série.')}

/* Petits médicaments du pilulier : gélule, comprimé sécable, comprimé ovale, capsule molle, comprimé losange */
const MEDS=[
 '<g transform="rotate(-35 20 20)"><rect x="5" y="13" width="30" height="14" rx="7" fill="#1557b0"/><path d="M20 13h8a7 7 0 0 1 0 14h-8z" fill="#34d399"/><rect x="5" y="13" width="30" height="14" rx="7" fill="none" stroke="#0b2545" stroke-opacity=".25"/><path d="M10 17.5h6" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/></g>',
 '<circle cx="20" cy="21.5" r="13" fill="#c9d3df"/><circle cx="20" cy="20" r="13" fill="#fff" stroke="#b8c4d3"/><path d="M11 20h18" stroke="#b8c4d3" stroke-width="2" stroke-linecap="round"/><path d="M13 13.5a10 10 0 0 1 6-3" stroke="#e8eef6" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
 '<g transform="rotate(20 20 20)"><ellipse cx="20" cy="21.5" rx="15" ry="9" fill="#d9a400"/><ellipse cx="20" cy="20" rx="15" ry="9" fill="#fcd34d"/><path d="M10 17.5q4-4 11-4" stroke="#fff" stroke-opacity=".75" stroke-width="2.2" fill="none" stroke-linecap="round"/></g>',
 '<g transform="rotate(-20 20 20)"><ellipse cx="20" cy="20" rx="9.5" ry="15" fill="#f59e0b" fill-opacity=".9"/><ellipse cx="20" cy="20" rx="9.5" ry="15" fill="none" stroke="#b45309" stroke-opacity=".5"/><ellipse cx="16.5" cy="13" rx="2.6" ry="5" fill="#fff" fill-opacity=".65"/></g>',
 '<path d="M20 6.5l13 13.5-13 13.5L7 20z" fill="#e9a3c0" transform="translate(0 1.5)" opacity=".6"/><path d="M20 6l13 14-13 14L7 20z" fill="#f9c5da" stroke="#d97aa3" stroke-opacity=".6"/><path d="M14 18l6-6" stroke="#fff" stroke-opacity=".8" stroke-width="2" stroke-linecap="round"/>'
];
const OUT=['<g transform="rotate(-35 20 20)"><rect x="5" y="13" width="30" height="14" rx="7"/></g>','<circle cx="20" cy="20" r="13"/>','<g transform="rotate(20 20 20)"><ellipse cx="20" cy="20" rx="15" ry="9"/></g>','<g transform="rotate(-20 20 20)"><ellipse cx="20" cy="20" rx="9.5" ry="15"/></g>','<path d="M20 6l13 14-13 14L7 20z"/>'];
function pillSvg(i,x){
 if(x===true)return `<svg class="med" viewBox="0 0 40 40" aria-hidden="true"><g class="body">${MEDS[i]}</g></svg>`;
 if(x===false)return `<svg class="med" viewBox="0 0 40 40" aria-hidden="true"><g class="body">${MEDS[i]}</g><circle cx="31" cy="9" r="7" fill="var(--ko)"/><path d="M28.2 6.2l5.6 5.6M33.8 6.2l-5.6 5.6" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`;
 return `<svg class="med" viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="var(--bd)" stroke-width="2" stroke-dasharray="3 3">${OUT[i]}</g></svg>`;
}
function pill(state,cur,done){const s=score(state);
 const v=done?(s==5?'✓ Pilulier complet : 5/5':s==0?'0/5 : on reprend demain, vous allez progresser':'● Presque : '+s+'/5, revoyez les cases rouges'):'';
 return `<div class="pillbox ${done?cls(state):''}"><div class="pill" role="img" aria-label="Progression du jour : ${s} bonnes réponses">${[0,1,2,3,4].map(i=>{const x=state[i];return `<div class="cell ${x===true?'ok':x===false?'ko':''} ${i===cur?'cur':''}"><i>${i+1}</i>${pillSvg(i,x)}</div>`}).join('')}</div>${v?`<div class="verdict">${v}</div>`:''}</div>`}

function srcBox(q){const u=q.u&&/^https:\/\//.test(q.u)?q.u:'';return `<div class="src">Source : ${u?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(q.s)} ↗</a>`:esc(q.s)}</div>`}
function editLink(q){return CANEDIT&&Array.isArray(q.o)&&!q.flash?`<button class="lk" data-edit="${esc(q.id)}">✏️ Modifier cette question</button>`:''}
function flagBox(q){return `<div class="flag" data-f="${esc(q.id)}"><button class="lk" data-open>🚩 Signaler une erreur dans cette question</button></div>`}
function bindFlags(root){root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editView(b.dataset.edit,'quiz'));root.querySelectorAll('.flag').forEach(f=>{const b=f.querySelector('[data-open]');if(!b)return;b.onclick=()=>{const id=f.dataset.f;
 if(!isLog()){f.innerHTML=`<div class="lockn">🔒 <b>Connecte-toi pour signaler une erreur.</b><br><span class="sm">Ton signalement arrive ainsi à coup sûr à l’équipe (il est relié à ton compte et ne se perd pas si tu changes d’appareil), et nous évitons les signalements anonymes abusifs. Le compte est gratuit, et ta progression du jour est conservée.</span><div class="row" style="margin-top:8px"><button class="btn sm2" data-login>Me connecter</button><button class="btn alt sm2" data-x>Annuler</button></div></div>`;
  f.querySelector('[data-login]').onclick=()=>authView();f.querySelector('[data-x]').onclick=()=>{f.outerHTML=flagBox(BYID[id]);bindFlags(root)};return}
 f.innerHTML=`<label class="sm" for="ft${esc(id)}">Qu’est-ce qui vous semble faux ? (réponse, posologie, source…)</label><textarea id="ft${esc(id)}"></textarea><div class="row" style="margin-top:6px"><button class="btn sm2" data-send>Envoyer le signalement</button><button class="btn alt sm2" data-x>Annuler</button></div>`;
 f.querySelector('textarea').focus();
 f.querySelector('[data-x]').onclick=()=>{f.outerHTML=flagBox(BYID[id]);bindFlags(root)};
 f.querySelector('[data-send]').onclick=async()=>{const sb=f.querySelector('[data-send]');sb.disabled=true;sb.classList.add('busy');sb.setAttribute('aria-busy','true');const note=f.querySelector('textarea').value.trim();const it={qid:id,q:BYID[id]?BYID[id].q:'',note,t:new Date().toISOString(),semaine:DATA.lundi};
  S.flags.push(it);save();const ok=await sendFlag(it);
  f.innerHTML=`<p class="sm" style="color:var(--or);margin:6px 0">🚩 Merci ! ${ok?'Votre signalement a été transmis à l’équipe Posologik.':(isLog()?'Signalement gardé sur cet appareil : il sera envoyé automatiquement dès que la connexion reviendra.':'Signalement gardé sur cet appareil. Connecte-toi pour qu’il soit envoyé à l’équipe Posologik : il partira automatiquement.')} La question sera revérifiée.</p>`}}})}
/* Envoie à errata/<uid> tous les signalements gardés sur l'appareil qui n'y sont pas encore
   (signalés hors connexion, avant la fin du chargement ou pendant une coupure réseau). */
const flagKey=x=>x&&(x.qid+'|'+x.t);
async function sendFlags(){if(!DB||!UID)return null;const ref=DB.doc('errata/'+UID);const s=await ref.get(),cur=s&&(typeof s.data=='function'?s.data():s);/* lecture impossible : on n'écrase rien */
 const have=(cur&&Array.isArray(cur.items))?cur.items:[],keys=new Set(have.map(flagKey)),add=(S.flags||[]).filter(x=>x&&x.qid&&!keys.has(flagKey(x))).map(x=>S.pseudo&&!x.ps?Object.assign({},x,{ps:S.pseudo}):x);
 if(!add.length)return keys;const items=have.concat(add).sort((a,b)=>String(a.t).localeCompare(String(b.t))).slice(-200);
 await ref.set({items,maj:items[items.length-1].t});return new Set(items.map(flagKey))}
async function sendFlag(it){try{const k=await sendFlags();return !!(k&&k.has(flagKey(it)))}catch(e){return false}}

function hello(){const u=window.PKAUTH&&window.PKAUTH.current&&window.PKAUTH.current();if(!u)return'';if(S.pseudo)return`<p class="hey">Bonjour <b>${esc(S.pseudo)}</b> 👋</p>`;return`<p class="hey"><button class="lk" data-a="setps">😎 Choisis ton pseudo</button> pour personnaliser ton profil</p>`}
/* Actu médicament : chaque titre se déplie. Le résumé (explication de la question) s'affiche
   une fois la question jouée, pour ne pas dévoiler la réponse ; le lien vers la source est toujours là. */
const ORGURL={ANSM:'https://ansm.sante.fr/actualites/a-la-une',HAS:'https://www.has-sante.fr/jcms/fc_2874943/fr/actualites'};
function newsItem(a){const u=a.u&&/^https:\/\//.test(a.u)?a.u:'',org=String(a.org||''),seen=(S.seen||[]).includes(a.id),play=Array.isArray(a.o)&&a.o.length;
 const hub=ORGURL[org.split('-')[0]]||'';
 const link=u?`<a class="nwl" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Lire l’article complet sur le site ${org.startsWith('HAS')?'de la HAS':'de l’ANSM'} ↗</a>`:hub?`<a class="nwl" href="${esc(hub)}" target="_blank" rel="noopener noreferrer">Voir les actualités ${org.startsWith('HAS')?'de la HAS':'de l’ANSM'} ↗</a>`:'';
 const body=seen||!play?`${a.w?`<p>${esc(a.w)}</p>`:''}${a.tip?`<p class="sm"><b>💡 Au comptoir :</b> ${esc(a.tip)}</p>`:''}`
  :`<p class="mut sm">Le résumé s’affiche après votre réponse : testez-vous d’abord, c’est rapide.</p><button class="btn sm2" data-nq="${esc(a.id)}">🎯 Répondre à la question de cette actu</button>`;
 return `<li><details class="nwi" data-k="${esc(a.id)}"><summary><span class="nwh"><time>${fdate(a.d)}</time><span class="org">${esc(org)}</span></span><span class="nwt">${esc(a.t||a.q)}</span></summary><div class="nwb">${body}${a.s?`<p class="sm mut" style="margin:6px 0 0">Source : ${esc(a.s)}</p>`:''}${link}</div></details></li>`}
/* Navigateurs intégrés aux applis (Instagram, Facebook, TikTok…) : Google y bloque sa connexion. */
const IAB=(()=>{const u=navigator.userAgent||'';return /Instagram/i.test(u)?'d’Instagram':/FBAN|FBAV|FB_IAB/.test(u)?'de Facebook':/musical_ly|TikTok|BytedanceWebview/i.test(u)?'de TikTok':/Snapchat/i.test(u)?'de Snapchat':/\bLine\//.test(u)?'de Line':''})();
let REOPEN=null;
/* Thèmes qui ont leur page publique (écrite par scripts/themes.py) : s = adresse, n = nom affiché, f = questions du thème. */
const THEMES=[{s:'avk',n:'AVK',f:q=>q.th=='AVK'},{s:'contraception',n:'Contraception',f:q=>/^Contraception/.test(q.th||'')},{s:'stupefiants',n:'Stupéfiants (règles et molécules)',f:q=>/^Stupéfiants/.test(q.th||'')},{s:'ains',n:'AINS et aspirine',f:q=>/^AINS/.test(q.th||'')},{s:'antibiotiques',n:'Antibiotiques',f:q=>/^Antibiotiques/.test(q.th||'')},{s:'ipp',n:'IPP',f:q=>q.th=='IPP'},{s:'insulines',n:'Insulines',f:q=>q.th=='Insulines'},{s:'methotrexate',n:'Méthotrexate',f:q=>q.th=='Méthotrexate'},{s:'lithium',n:'Lithium',f:q=>q.th=='Lithium'}];
const ofTheme=c=>{const t=THEMES.find(t=>t.n==c);return ALL.filter(t?t.f:q=>q.c==c)};
function home(){try{acctBtn()}catch(e){}
 /* Le site se met à jour quand la connexion arrive (souvent quelques secondes après sur téléphone) :
    on garde les rubriques ouvertes et la position de lecture pour que rien ne se referme sous le doigt. */
 const wasHome=!!app.querySelector('.week'),keep=wasHome?[...app.querySelectorAll('details[open]')].map(x=>x.id||x.dataset.k).filter(Boolean):[],sy=window.scrollY;
 if(REOPEN){keep.push(...REOPEN)}const focusK=REOPEN&&REOPEN[1];REOPEN=null;const d=today(),T=S.days[d],qs=dayQs(d),st=T?T.res:[],done=!!(T&&T.done),sc=score(st);
 const tot=Object.values(S.days).filter(x=>x.done),good=tot.reduce((a,x)=>a+score(x.res),0),all=tot.length*5;
 const mon=d-wIdx(d);let wk='';for(let i=0;i<7;i++){const dd=mon+i,X=S.days[dd],dn=X&&X.done;wk+=`<button class="wd ${dn?cls(X.res):''} ${dd==d?'now':''}" data-day="${dd}" ${dn?`aria-label="Rejouer les questions du ${JOURS[i]}"`:'disabled'}>${JOURS[i].slice(0,3)}<div class="mini">${[0,1,2,3,4].map(k=>`<s class="${X&&X.res[k]===true?'k':X&&X.res[k]===false?'x':''}"></s>`).join('')}</div>${dn?score(X.res)+'/5':dd>d?'':'–'}<br>${X&&X.bonus===true?'⭐':X&&X.bonus===false?'☆':'&nbsp;'}</button>`}
 const bq=bonusQ(d),bd=T?T.bonus:undefined;
 const bonusCard=bq&&done?(bd===undefined?`<div class="card" style="margin-top:12px;border:2px dashed var(--or)"><b>⭐ Question bonus</b><p class="mut sm" style="margin:4px 0 0">Délivrable sans ordonnance : oui ou non ? Elle ne compte pas dans le pilulier.</p><button class="btn" data-a="bonus" style="background:var(--or)">Jouer la question bonus</button></div>`:`<p class="sm" style="margin:10px 0 0">${bd?'⭐ Bonus du jour réussi !':'☆ Bonus du jour manqué : vous ferez mieux demain.'}</p>`):'';
 const news=ALL.filter(q=>q.c=='Actualité').sort((a,b)=>b.d.localeCompare(a.d));
 /* Premier passage (aucune réponse sur l'appareil, pas de compte connecté) : une phrase, un seul bouton. Le reste est replié plus bas. */
 const neuf=!tot.length&&!st.length&&!isLog(),serie=streak();
 const date=fromN(d).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
 const flashB=`${(()=>{const fl=flashId(d),F=fl&&BYID[fl];if(!F||dayQs(d).some(q=>q.id==fl))return '';return `<div class="flashb"><span class="z" aria-hidden="true">⚡</span><div><b>L’Actu-Flash</b> <span class="sm mut">· ${esc(F.org||'')} · ${fdate(F.d)}</span><br>${esc(F.t||F.q)}</div><button class="btn sm2" data-a="flash">Jouer</button></div>`})()}`;
 const partage=`<div class="row shr">${tot.length?'<button class="btn alt" data-a="story">📸 Partager en story</button>':''}<button class="btn alt" data-a="invite">👋 Inviter un ami</button></div>`;
 app.innerHTML=`${neuf?`<section class="hero"><h1>5 questions par jour sur le médicament</h1>
 <p class="mut">Le quiz de 3 minutes des pharmaciens, préparateurs et étudiants.</p>
 <div class="pillbox" aria-hidden="true"><div class="pill">${[0,1,2,3,4].map(i=>`<div class="cell">${pillSvg(i,true)}</div>`).join('')}</div></div>
 <button class="btn go" data-a="start">Commencer le quiz du jour</button>
 <p class="mut sm">Gratuit, sans inscription. Chaque réponse est expliquée et sourcée.</p>${window.PKAUTH?'<p class="sm"><button class="lk" data-a="acct">J’ai déjà un compte</button></p>':''}</section>`
 :`${hello()}<h1>${done?(sc==5?'Sans faute aujourd’hui !':'C’est fait pour aujourd’hui'):'Vos 5 questions du '+JOURS[wIdx(d)]}</h1>
 <p class="mut">${done?'De nouvelles questions vous attendent demain.':date+' · environ 3 minutes'}${serie>1?`<br><b>🔥 ${serie} jours d’affilée</b>`:''}</p>
 ${pill(st,done?-1:st.length,done)}
 ${done?`<div class="row"><button class="btn" data-a="review">Revoir les réponses du jour</button>${S.wrong.length?`<button class="btn alt" data-a="errors">Mes erreurs (${S.wrong.length})</button>`:''}</div>${bonusCard}${partage}`
 :`<button class="btn go" data-a="start">${st.length?'Reprendre le quiz':'Commencer le quiz du jour'}</button>`}
 ${verifyBox()}${flashB}${done&&!S.newTr&&Date.now()<Date.UTC(2026,11,27,23)?`<div class="card newc"><button class="newx" data-a="newx" aria-label="Masquer la nouveauté">✕</button><b>✨ Nouveauté de la semaine : les trophées !</b><p class="sm" style="margin:4px 0 8px">${TR.length} trophées bronze, argent, or et platine à débloquer en jouant et en explorant Posologik. Certains sont bien cachés… à vous de les trouver !</p><button class="btn sm2" data-a="newgo">🎖️ Voir mes trophées</button></div>`:''}
 ${instCard(done)}`}
 ${CANEDIT?`<div class="card edcard"><b>✏️ Espace éditeurs</b><p class="mut sm" style="margin:4px 0 8px">${ALL.filter(q=>Array.isArray(q.o)&&!q.flash).length} questions · ${Object.keys(EDITS).length} modification(s) en ligne. Vos changements sont visibles aussitôt sur le site.</p><button class="btn" data-a="bank">Gérer les questions</button></div>`:''}
 <div class="plis"><details class="acc grp" id="acc-tr"><summary>🎯 S’entraîner</summary>
 <details class="acc" id="acc-th"><summary>💊 Par thème</summary><p class="mut sm" style="margin:0 0 12px">L’essentiel et des QCM corrigés, ouverts à tous.</p><div class="cats">${THEMES.map(t=>{const n=ofTheme(t.n).length;return `<a href="/entrainement/${t.s}/">${esc(t.n)}<span>${n} question${n>1?"s":""}</span></a>`}).join('')}</div></details>
 <details class="acc" id="acc-ct"><summary>🗂️ Par catégorie${isLog()?"":" 🔒"}</summary>${isLog()?"":`<p class="lockn">🔒 Réservé aux membres. <button class="lk" data-a="join">Crée ton compte gratuit</button> pour t’entraîner sans limite.</p>`}<div class="cats">${CATS.map(c=>{const qs=ALL.filter(f=>f.c==c),n=qs.length,sn=new Set(S.seen||[]),wr=new Set(S.wrong||[]),vu=qs.filter(f=>sn.has(f.id)).length,ok=qs.filter(f=>sn.has(f.id)&&!wr.has(f.id)).length,p=n?Math.round(ok*100/n):0;return `<button data-c="${esc(c)}" aria-label="${esc(c)} : ${p} % maîtrisé, ${vu} questions vues sur ${n}">${esc(c)}<span>${n} question${n>1?"s":""} · ${vu} vue${vu>1?"s":""}</span><span class="pbar" aria-hidden="true"><i style="width:${p}%"></i></span><span class="pct">${p} % maîtrisé</span></button>`}).join('')}${S.wrong.length?`<button data-c="__err">Mes erreurs<span>${S.wrong.length} à revoir</span></button>`:''}</div></details>
 <details class="acc" id="acc-dl"><summary>📋 Je délivre ?${isLog()?"":" 🔒"}</summary>${isLog()?"":`<p class="lockn">🔒 Réservé aux membres. <button class="lk" data-a="join3">Crée ton compte gratuit</button> pour t’entraîner sans limite.</p>`}<p class="mut sm" style="margin:0 0 12px">Une ordonnance arrive au comptoir : pouvez-vous délivrer ? Dix cas par partie.</p><div class="cats">${window.PKDELIVRE?PKDELIVRE.CATS.map(c=>`<button data-dl="${c[0]}">${esc(c[1])}<span>10 cas</span></button>`).join(''):''}<button data-dl="listes">🔎 Les listes complètes<span>Chercher un médicament</span></button></div><p class="mut sm" style="margin:12px 0 0">Ouvertes à tous : <a class="lk" href="/listes/medicaments-exception/">médicaments d’exception</a>, <a class="lk" href="/listes/ordonnance-securisee/">ordonnance sécurisée</a>, <a class="lk" href="/listes/prescription-initiale-hospitaliere/">prescription initiale hospitalière</a>.</p></details>
 <details class="acc" id="acc-rv"><summary>🔁 Réviser${isLog()?"":" 🔒"}</summary>${isLog()?"":`<p class="lockn">🔒 Réservé aux membres. <button class="lk" data-a="join2">Crée ton compte gratuit</button> pour refaire tes erreurs.</p>`}<div class="tiles"><button class="tile err" data-a="err2" ${S.wrong.length?"":"disabled"}><span class="ic">🔁</span><span><b>Refaire mes questions ratées</b><span class="s">${S.wrong.length?S.wrong.length+" question(s) à retravailler":"Aucune erreur pour le moment"}</span></span></button><button class="tile seen" data-a="seen" ${(S.seen||[]).filter(id=>BYID[id]).length?"":"disabled"}><span class="ic">📚</span><span><b>Rejouer les questions déjà vues</b><span class="s">${(S.seen||[]).filter(id=>BYID[id]).length} question(s) · 5 au hasard</span></span></button></div></details>
 </details>
 <details class="acc grp" id="acc-pg"><summary>🏆 Progression et classement</summary>
 ${rankOn()?`<button class="tile rk" data-a="rank"><span class="ic">🏆</span><span><b>Classement des meilleurs joueurs</b><span class="s">Top 10 de la semaine, du mois, du trimestre, du semestre et de l’année</span></span></button>`:''}
 ${xpCard()}
 ${tot.length?`<div class="stats"><div class="stat"><b>🔥 ${streak()}</b><span class="mut sm">jour(s) d’affilée</span></div><div class="stat"><b>${all?Math.round(good/all*100):0} %</b><span class="mut sm">de bonnes réponses</span></div><div class="stat"><b>${tot.length}</b><span class="mut sm">jour(s) joués</span></div></div>`:''}
 <details class="acc" id="acc-wk"><summary>📅 Ma semaine</summary><div class="card"><div class="week">${wk}</div><div class="legend"><span><i style="background:var(--ok)"></i>5/5</span><span><i style="background:var(--or)"></i>presque (1 à 4)</span><span><i style="background:var(--ko)"></i>0/5</span></div><p class="mut sm" style="margin:10px 0 0">Questions de la semaine ${esc(DATA.semaine)}, mises à jour le ${fdate(DATA.maj)}. Touchez un jour déjà joué pour refaire ses questions.</p></div></details>
 ${done?'':partage}
 <p class="sm mut" id="cloud" style="margin:6px 0 4px">${cloudMsg()}</p>${acctBar()}</details>
 <details class="acc" id="acc-nw"><summary>📰 L’actu médicament</summary><div class="card"><p class="mut sm" style="margin:0 0 4px">Touchez une actu pour la découvrir et ouvrir la source officielle.</p><ul class="news">${news.map(newsItem).join('')}</ul></div></details></div>
 ${RECEIVED&&RECEIVED.length?`<h2>🚩 Errata reçus (${RECEIVED.length})</h2><div class="card"><p class="mut sm" style="margin-top:0">Visible seulement par vous (propriétaire). Ils sont relus à chaque mise à jour hebdomadaire.</p>${RECEIVED.slice(-30).reverse().map(e=>`<div class="erl"><b>${esc(e.qid)}</b> · <span class="sm mut">${esc(String(e.t).slice(0,10))} · ${esc(e.ps||('membre '+String(e.uid||'').slice(0,6)))}</span><br><span class="sm">${esc(e.q)}</span>${e.note?`<br>« ${esc(e.note)} »`:''}</div>`).join('')}</div>`:''}
 ${AVIS&&AVIS.length?avisSummary():''}
 ${S.flags.length?`<p class="mut sm">Vous avez signalé ${S.flags.length} erreur(s) possible(s). Merci de faire progresser Posologik.</p>`:''}
 <div class="soc"><span class="sm mut">Suivez Posologik</span>
  <a href="https://www.instagram.com/posologik/" target="_blank" rel="noopener noreferrer" aria-label="Posologik sur Instagram"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"/></svg><span>Instagram</span></a>
  <a href="https://www.tiktok.com/@posologik" target="_blank" rel="noopener noreferrer" aria-label="Posologik sur TikTok"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 3c.4 2.2 1.8 3.7 4 3.9v3.2c-1.5 0-2.9-.4-4-1.2v6.3c0 3.4-2.6 5.8-5.8 5.8S5 18.6 5 15.3c0-3.4 2.8-5.9 6.3-5.6v3.3c-.3-.1-.6-.1-.9-.1-1.5 0-2.6 1.1-2.6 2.5s1.1 2.5 2.5 2.5c1.5 0 2.6-1.1 2.6-2.7V3h3.7z"/></svg><span>TikTok</span></a>
  <a href="https://www.linkedin.com/company/posologik/" target="_blank" rel="noopener noreferrer" aria-label="Posologik sur LinkedIn"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 11v5M8 7.8v.1M12 16v-5M12 13.2c0-1.4 1-2.2 2.1-2.2S16 11.8 16 13.2V16"/></svg><span>LinkedIn</span></a>
 </div>
 <p class="disc">Posologik est un quiz gratuit de pharmacie : 5 QCM par jour, corrigés et sourcés, pour les pharmaciens, les préparateurs et les étudiants. <a class="lk" href="/entrainement/">Voir tous les QCM corrigés et les listes de délivrance</a>.</p>
 <div data-nosnippet><p class="disc" style="margin-top:12px">Posologik est un outil de révision pour les équipes officinales. Il ne remplace ni le RCP, ni la notice, ni l’avis du pharmacien ou du médecin. Actualités issues de l’ANSM et de la HAS, valables pour la France métropolitaine ; dans les DROM-COM, certaines mesures (contingentements, remplacements) peuvent différer, ce qui est précisé quand l’ANSM l’indique. Une erreur ? Utilisez « Signaler une erreur » sous chaque question.</p></div>
 ${soutienLigne()}
 <p class="legal"><a class="lk" href="/a-propos.html" style="display:inline-flex;align-items:center;min-height:44px;font-weight:600;color:var(--g)">À propos de Posologik</a><br><a class="lk" href="/mentions-legales.html">Mentions légales</a> · <a class="lk" href="/confidentialite.html">Confidentialité et vos données</a></p>`;
 keep.forEach(k=>{const x=document.getElementById(k)||app.querySelector(`details[data-k="${CSS.escape(k)}"]`);if(x)x.open=true});
 if(wasHome)window.scrollTo(0,sy);else if(focusK){const x=app.querySelector(`details[data-k="${CSS.escape(focusK)}"]`);if(x)setTimeout(()=>x.scrollIntoView({block:'center'}),30)}
 app.querySelectorAll('[data-nq]').forEach(b=>b.onclick=()=>{const q=BYID[b.dataset.nq];if(!q)return;REOPEN=['acc-nw',q.id];run={mode:'train',cat:'L’actu médicament',qs:[q],res:[],picks:[],i:0};quiz()});
 app.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>b.dataset.c=='__err'?startErrors():startTrain(b.dataset.c));
 app.querySelectorAll('[data-dl]').forEach(b=>b.onclick=()=>startDelivre(b.dataset.dl));
 const a=k=>app.querySelector(`[data-a="${k}"]`);
 if($('#bMed'))$('#bMed').onclick=medalsView;if($('#bTro'))$('#bTro').onclick=trophiesView;
 if(a('start'))a('start').onclick=startDaily;
 if(a('review'))a('review').onclick=()=>{visit('revue');run={mode:'review',qs,res:T.res,picks:T.picks||[]};result()};
 if(a('errors'))a('errors').onclick=startErrors;
 if(a('bonus'))a('bonus').onclick=startBonus;
 if(a('avis'))a('avis').onclick=avisView;
 if(a('rank'))a('rank').onclick=()=>rankView();
 app.querySelectorAll('[data-a="acct"]').forEach(b=>b.onclick=authView);
 if(a('logout'))a('logout').onclick=async()=>{try{await window.PKAUTH.signOut()}catch(e){}location.reload()};
 if(a('err2'))a('err2').onclick=startErrors;
 if(a('join'))a('join').onclick=()=>authView();if(a('setps'))a('setps').onclick=()=>{authView();setTimeout(()=>{const i=$('#psIn');if(i){i.scrollIntoView({block:'center'});i.focus()}},60)};if(a('join2'))a('join2').onclick=()=>authView();if(a('join3'))a('join3').onclick=()=>authView();
 if(a('seen'))a('seen').onclick=startSeen;
 if(a('bank'))a('bank').onclick=bankView;
 if(a('newx'))a('newx').onclick=()=>{S.newTr=1;save();home()};if(a('newgo'))a('newgo').onclick=()=>{S.newTr=1;save();trophiesView()};
 if(a('flash'))a('flash').onclick=()=>{const F=BYID[flashId(d)];if(F){run={mode:'train',cat:'L’Actu-Flash',qs:[F],res:[],picks:[],i:0};quiz()}};
 app.querySelectorAll('.wd[data-day]:not([disabled])').forEach(b=>b.onclick=()=>startDay(+b.dataset.day));
 app.querySelectorAll('details.acc').forEach(D=>D.addEventListener('toggle',()=>{if(D.open&&(D.id=='acc-wk'||D.id=='acc-nw'))visit(D.id=='acc-wk'?'semaine':'actu')}));
 setTimeout(()=>tCheck(),0);
}

/* Donner mon avis */
const AQ=[
 {k:'facile',t:'Posologik est-elle facile à utiliser ?',o:['1','2','3','4','5'],h:'1 = pas du tout, 5 = très facile'},
 {k:'niveau',t:'Le niveau des questions vous paraît…',o:['Trop facile','Adapté','Trop difficile']},
 {k:'lisible',t:'Le texte et les couleurs sont-ils agréables à lire ?',o:['1','2','3','4','5'],h:'1 = difficile à lire, 5 = parfait'},
 {k:'quotidien',t:'L’utiliseriez-vous chaque jour ?',o:['Oui','Peut-être','Non']},
 {k:'profil',t:'Vous êtes…',o:['Pharmacien d’officine','Pharmacien hospitalier','Pharmacien industriel','Préparateur','Étudiant','Autre']}
];
function avisView(){window.scrollTo(0,0);const F={};
 app.innerHTML=`<p><button class="btn alt sm2" data-a="home">← Accueil</button></p><h1>Votre avis compte</h1><p class="mut">2 minutes pour nous aider à améliorer Posologik. Toutes les questions sont facultatives.</p>
 <div class="card">${AQ.map(q=>`<div class="fq"><b id="l_${q.k}">${esc(q.t)}</b>${q.h?`<span class="mut sm">${esc(q.h)}</span>`:''}<div class="chips" role="group" aria-labelledby="l_${q.k}" data-k="${q.k}">${q.o.map(o=>`<button aria-pressed="false" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`).join('')}
 <div class="fq"><label for="f_plus"><b>Ce que vous avez aimé</b></label><textarea class="fin" id="f_plus"></textarea></div>
 <div class="fq"><label for="f_moins"><b>Ce qui manque ou serait à améliorer</b></label><textarea class="fin" id="f_moins" placeholder="Thèmes, fonctionnalités, présentation…"></textarea></div>
 <div class="fq"><label for="f_nom"><b>Votre prénom</b> <span class="mut sm">(facultatif)</span></label><input class="fin" id="f_nom" autocomplete="given-name"></div>
 <button class="btn" id="f_send">Envoyer mon avis</button><p id="f_msg" class="sm" role="status"></p></div>`;
 app.querySelector('[data-a="home"]').onclick=home;
 app.querySelectorAll('.chips').forEach(g=>g.querySelectorAll('button').forEach(b=>b.onclick=()=>{g.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed','false'));if(F[g.dataset.k]===b.dataset.v){delete F[g.dataset.k]}else{b.setAttribute('aria-pressed','true');F[g.dataset.k]=b.dataset.v}}));
 $('#f_send').onclick=async()=>{const it=Object.assign({},F,{plus:$('#f_plus').value.trim(),moins:$('#f_moins').value.trim(),nom:$('#f_nom').value.trim(),t:new Date().toISOString()});
  if(Object.keys(F).length==0&&!it.plus&&!it.moins){$('#f_msg').textContent='Répondez à au moins une question avant d’envoyer.';return}
  $('#f_send').disabled=true;$('#f_send').classList.add('busy');$('#f_send').setAttribute('aria-busy','true');S.avis=(S.avis||[]).concat([it]);save();let ok=false;
  if(DB&&UID){try{const ref=DB.doc('avis/'+UID);let cur=null;try{const s=await ref.get();cur=s&&(typeof s.data=='function'?s.data():s)}catch(e){}await ref.set({items:((cur&&cur.items)||[]).concat([it]).slice(-50),maj:it.t});ok=true}catch(e){}}
  app.innerHTML=`<h1>Merci ! 💚</h1><p>${ok?'Votre avis a bien été envoyé.':'Votre avis est enregistré sur cet appareil (l’envoi n’est pas disponible ici).'} Il servira directement à améliorer Posologik.</p><button class="btn" id="h">Retour à l’accueil</button>`;$('#h').onclick=home}
}
function avisSummary(){const n=AVIS.length,avg=k=>{const v=AVIS.map(a=>+a[k]).filter(x=>x>0);return v.length?(v.reduce((s,x)=>s+x,0)/v.length).toFixed(1)+'/5':'–'},cnt=k=>{const c={};AVIS.forEach(a=>{if(a[k])c[a[k]]=(c[a[k]]||0)+1});return Object.entries(c).map(([v,x])=>esc(v)+' : '+x).join(' · ')||'–'};
 return `<h2>💬 Avis reçus (${n})</h2><div class="card"><p class="mut sm" style="margin-top:0">Visible seulement par vous (propriétaire).</p>
 <p style="margin:4px 0"><b>Facilité :</b> ${avg('facile')} · <b>Lisibilité :</b> ${avg('lisible')}</p><p style="margin:4px 0"><b>Niveau :</b> ${cnt('niveau')}</p><p style="margin:4px 0"><b>Chaque jour :</b> ${cnt('quotidien')}</p><p style="margin:4px 0"><b>Profils :</b> ${cnt('profil')}</p>
 ${AVIS.slice(-20).reverse().filter(a=>a.plus||a.moins).map(a=>`<div class="erl" style="border-color:var(--g);background:var(--okb)"><b>${esc(a.nom||'Anonyme')}</b> <span class="sm mut">${esc(String(a.t).slice(0,10))}</span>${a.plus?`<br>👍 ${esc(a.plus)}`:''}${a.moins?`<br>🔧 ${esc(a.moins)}`:''}</div>`).join('')}</div>`}
function startBonus(){const q=bonusQ(today());if(!q)return home();run={mode:'bonus',qs:[q],res:[],picks:[],i:0};quiz()}

function startDaily(){const d=today();S.days[d]=S.days[d]||{res:[],picks:[]};const T=S.days[d];if(!T.ids)T.ids=dayQs(d).map(q=>q.id);run={mode:'daily',qs:dayQs(d),res:T.res,picks:T.picks,i:T.res.length};quiz()}
/* Ouvre une rubrique de l'accueil, et le groupe replié qui la contient. */
function showAcc(id){const d=document.getElementById(id);if(!d)return;const g=d.parentElement.closest('details');if(g)g.open=true;d.open=true;setTimeout(()=>d.scrollIntoView({behavior:'smooth',block:'start'}),30)}
function openAcc(id){home();showAcc(id)}
/* Liens venant des pages par thème : /#themes ouvre le menu, /#entrainer-avk lance l'entraînement, /#je-delivre ouvre « Je délivre ? ».
   Sans compte, le thème est gardé le temps de l'inscription (la page se recharge juste après). */
function goLink(){if(location.hash=='#je-delivre'&&!run){history.replaceState(null,'',location.pathname);openAcc('acc-dl');return}
 let s=(location.hash.match(/^#entrainer-([a-z-]+)$/)||[])[1];const ss=window.sessionStorage;
 try{if(isLog()){s=s||ss.getItem('pkTheme');ss.removeItem('pkTheme')}}catch(e){}
 const t=THEMES.find(t=>t.s==s);if(!t||run)return;
 history.replaceState(null,'',location.pathname);if(!isLog())try{ss.setItem('pkTheme',s)}catch(e){}
 startTrain(t.n)}
function _startTrain(c,ex,rep){ex=ex||[];const sn=new Set(S.seen||[]),all=ofTheme(c),fresh=all.filter(q=>!ex.includes(q.id)&&(rep||!sn.has(q.id)));
 if(!fresh.length){window.scrollTo(0,0);const wr=all.filter(q=>(S.wrong||[]).includes(q.id)).length;app.innerHTML=`<p><button class="btn alt sm2" data-a="home">← Accueil</button></p><div class="lockv"><div class="lic" aria-hidden="true">🎉</div><h1>Thème terminé</h1><p class="mut">Tu as déjà répondu à toutes les questions « ${esc(c)} » (${all.length}). De nouvelles questions arrivent chaque semaine.</p>${wr?`<button class="btn" id="tdErr">Refaire mes erreurs (${S.wrong.length})</button>`:''}<button class="btn alt" id="tdRep">Revoir ce thème (questions déjà faites)</button><button class="btn alt" id="tdHome">Choisir un autre thème</button></div>`;
  app.querySelectorAll('[data-a="home"]').forEach(b=>b.onclick=home);const e=$('#tdErr');if(e)e.onclick=startErrors;$('#tdRep').onclick=()=>startTrain(c,[],true);$('#tdHome').onclick=()=>{openAcc(THEMES.some(t=>t.n==c)?'acc-th':'acc-ct')};return}
 visit('theme');run={mode:'train',cat:c,qs:shuffle(fresh,rng(Date.now())).slice(0,5),res:[],picks:[],i:0,ex};run.again=()=>startTrain(c,ex.concat(run.qs.map(q=>q.id)),rep);quiz()}
function _startErrors(){const qs=S.wrong.map(id=>BYID[id]).filter(Boolean);if(!qs.length){app.innerHTML=`<h1>Aucune erreur à revoir</h1><p class="mut">Tout est acquis pour l’instant.</p><button class="btn" id="h">Retour à l’accueil</button>`;$('#h').onclick=home;return}run={mode:'train',cat:'Mes erreurs',qs:qs.slice(0,5),res:[],picks:[],i:0};quiz()}
function _startSeen(){const pool=(S.seen||[]).map(id=>BYID[id]).filter(Boolean);if(!pool.length)return home();run={mode:'train',cat:'Questions déjà vues',qs:shuffle(pool,rng(Date.now())).slice(0,5),res:[],picks:[],i:0};quiz()}
const isLog=()=>!!(window.PKAUTH&&window.PKAUTH.current());
/* Comptes pas encore chargés (réseau lent) : on attend jusqu'à 5 s avant de dire « Réservé aux membres »,
   pour ne pas fermer la porte à un membre déjà connecté. Sans effet si la page a changé entre-temps. */
let FBOK=!window.PK_FB;if(window.PK_FB)PK_FB.then(()=>{FBOK=true});
let ATT=0;const gate=fn=>(...x)=>{const go=()=>isLog()?fn(...x):lockView();if(isLog()||FBOK)return go();
 const n=++ATT,r=run,home0=!!app.querySelector('.week');Promise.race([PK_FB,new Promise(k=>setTimeout(k,5000))]).then(()=>{if(n==ATT&&run===r&&!!app.querySelector('.week')==home0)go()})};
const startTrain=gate(_startTrain),startErrors=gate((...x)=>{_startErrors(...x);if(run&&run.mode=='train')run.again=()=>S.wrong.length?startErrors():home()}),startSeen=gate((...x)=>{_startSeen(...x);if(run&&run.mode=='train')run.again=()=>startSeen()});
const startDelivre=gate(k=>{if(!window.PKDELIVRE)return location.reload();run={mode:'delivre'};PKDELIVRE.ouvrir(app,k,()=>openAcc('acc-dl'))});
function lockView(){window.scrollTo(0,0);app.innerHTML=`<div class="lockv"><div class="lic" aria-hidden="true">🔒</div><h1>Réservé aux membres</h1><p class="mut">L’entraînement est inclus avec ton compte gratuit. Le quiz du jour reste ouvert à tous.</p><ul class="lkl"><li>🎯 S’entraîner par thème et par catégorie, sans limite</li><li>🔁 Refaire tes questions ratées et déjà vues</li><li>🎖️ Garder tes XP, tes grades et tes trophées</li><li>📱 Retrouver ta progression sur tous tes appareils</li></ul><button class="btn" id="lkJoin">Créer mon compte gratuit</button><button class="btn alt" id="lkBack">Retour à l’accueil</button></div>`;$('#lkJoin').onclick=()=>authView();$('#lkBack').onclick=home}
function startDay(dd){visit('rejoue');const X=S.days[dd];const ids=(X&&X.ids)||(DATA.jours[wIdx(dd)]||[]);const qs=ids.map(id=>BYID[id]).filter(Boolean);if(!qs.length)return home();run={mode:'train',cat:'Journée du '+JOURS[wIdx(dd)]+' (rejouée)',qs,res:[],picks:[],i:0};quiz()}

function quiz(){window.scrollTo(0,0);const q=run.qs[run.i],opts=optsFor(q,today()*31+run.i+q.id.length),isA=q.c=='Actualité',n=run.qs.length;
 app.innerHTML=`<p><button class="btn alt sm2" data-a="home">← Accueil</button></p>
 ${run.mode=='daily'?pill(run.res,run.i,false):run.mode=='bonus'?`<p style="color:var(--or);font-weight:700;margin:12px 0 0">⭐ Question bonus du jour</p>`:`<p class="mut">Entraînement · ${esc(run.cat)} · ${run.i+1}/${n}</p><div class="prog"><i style="width:${run.i/n*100}%"></i></div>`}
 <div style="margin-top:14px"><span class="tag ${q.flash?'flash':isA?'actu':''}">${q.flash?'⚡ L’Actu-Flash · '+esc(q.org||'')+' · '+fdate(q.d):isA?'Actualité '+esc(q.org||'')+' · '+fdate(q.d):esc(q.c)}</span>${q.th&&!isA&&!q.flash?`<span class="tag">${esc(q.th)}</span>`:''}${q.dif?`<span class="tag dif d-${esc(q.dif.normalize('NFD').replace(/[^a-z]/gi,'').toLowerCase())}">${esc(q.dif)}</span>`:''}</div>
 <div class="q" id="qt" tabindex="-1">${esc(q.q)}</div>
 <div role="group" aria-labelledby="qt">${opts.map((o,k)=>`<button class="opt" data-k="${k}"><span class="l">${L[k]}</span><span>${esc(o.t)}</span></button>`).join('')}</div>
 <div id="fb"></div>`;
 app.querySelector('[data-a="home"]').onclick=home;
 app.querySelectorAll('.opt').forEach(b=>b.onclick=()=>answer(+b.dataset.k,opts,q));
 try{$('#qt').focus({preventScroll:true})}catch(e){}
}
/* Niveaux et points d'expérience */
const LV=[[0,'Moldu'],[30,'Bizut'],[90,'Potard'],[180,'Alchimiste'],[320,'Herboriste'],[500,'Apothicaire'],[750,'Maître apothicaire'],[1100,'Gardien des poisons'],[1700,'Sage de l’officine'],[2500,'Maître du comptoir']];
const MD=['🌱','🎒','💊','⚗️','🌿','🏺','📜','🐍','🦉','👑'];
const MT=i=>i<3?['#e7a56b','#b8692f','Bronze']:i<6?['#e9eef3','#9aa7b4','Argent']:i<9?['#ffe07a','#d4a017','Or']:['#86efac','#16a34a','Émeraude'];
function medal(i,on,sz){sz=sz||64;const [a,b]=MT(i),g='mg'+i+(on?'o':'f')+sz;
 return `<svg class="mdl${on?'':' off'}" width="${sz}" height="${Math.round(sz*1.25)}" viewBox="0 0 64 80" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><path d="M18 0h12l6 22H24z" fill="#0b2545"/><path d="M34 0h12l-6 22H28z" fill="#4ade80"/><circle cx="32" cy="48" r="26" fill="url(#${g})" stroke="${b}" stroke-width="3"/><circle cx="32" cy="48" r="19" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/><text x="32" y="57" text-anchor="middle" font-size="24">${on?MD[i]:'🔒'}</text></svg>`}
function medalGrid(){const i=lvl(S.xp||0);return `<div class="mdg">${LV.map((l,k)=>`<div class="mdi">${medal(k,k<=i,56)}<b>${esc(l[1])}</b><span class="mut sm">${k<=i?MT(k)[2]+' · obtenue':l[0]+' XP'}</span></div>`).join('')}</div>`}

/* Mentions légales et confidentialité : pages statiques, lisibles sans JavaScript et partageables. */
function legalView(){visit('legal');location.href='/mentions-legales.html'}
function medalsView(){trophiesView()}
const lvl=x=>{let i=0;LV.forEach((l,k)=>{if(x>=l[0])i=k});return i};
function xpCard(){const x=S.xp||0,i=lvl(x),nx=LV[i+1],cur=LV[i][0],p=nx?Math.round((x-cur)*100/(nx[0]-cur)):100;
 return `<div class="card xpc"><div class="xph"><span class="xmd">${medal(i,true,40)}</span><span class="xpb">Niv. ${i+1}</span><b>${esc(LV[i][1])}</b><span class="mut sm" style="margin-left:auto">${x} XP</span></div><span class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" aria-label="Progression vers le niveau suivant"><i style="width:${p}%"></i></span><p class="mut sm" style="margin:6px 0 0">${nx?`Encore ${nx[0]-x} XP pour devenir <b>${esc(nx[1])}</b>`:'Niveau maximum atteint : bravo !'}</p><div class="xpl"><button class="lk" id="bTro">🎖️ Trophées et grades · ${tCount()}/${TR.length} trophées</button></div></div>`}
function gainXP(n){if(!n)return '';const before=lvl(S.xp||0);S.xp=(S.xp||0)+n;const after=lvl(S.xp);
 return `<span class="xpg">+${n} XP</span>${after>before?`<div class="lvup">${medal(after,true,48)}<br>🎉 Nouvelle médaille ! Niveau ${after+1} atteint : vous êtes maintenant <b>${esc(LV[after][1])}</b> !</div>`:''}`}
function answer(k,opts,q){const ok=opts[k].ok;
 app.querySelectorAll('.opt').forEach((b,i)=>{b.disabled=true;if(opts[i].ok)b.classList.add('good');else if(i==k)b.classList.add('bad')});
 run.res.push(ok);run.picks.push(opts[k].t);
 S.seen=[...new Set([...(S.seen||[]),q.id])];
 const w=new Set(S.wrong),wasW=w.has(q.id);ok?w.delete(q.id):w.add(q.id);S.wrong=[...w];
 const last=run.res.length>=run.qs.length;
 if(run.mode=='daily'&&last){S.days[today()].done=true;if(imEarn())run.imNew=true}
 let xg=0;const xi=new Set(S.xpIds||[]);if(ok&&!xi.has(q.id)&&run.mode!='review'){xg+=1;xi.add(q.id);S.xpIds=[...xi]}
 {const D=S.days[today()],dayOk=D&&D.done&&(D.res||[]).filter(v=>v===true).length==5,hasB=!!bonusQ(today());
  if(D&&!D.perfect&&dayOk&&((run.mode=='bonus'&&ok)||(run.mode=='daily'&&last&&!hasB))){D.perfect=true;xg+=1}}
 const xpHtml=gainXP(xg);try{acctBtn()}catch(e){}
 if(run.mode=='bonus'){const d=today();S.days[d]=S.days[d]||{res:[],picks:[]};S.days[d].bonus=ok}
 save();
 if((run.mode=='daily'&&last)||run.mode=='bonus')pushRank();
 if(ok&&wasW)tGot('second');if(run.mode=='daily'&&last){const h=new Date().getHours();if(h<5)tGot('nuit');else if(h<7)tGot('tot')}
 const fb=$('#fb');fb.innerHTML=`<div class="fb ${ok?'ok':'ko'}" tabindex="-1"><h3>${ok?'✓ Bonne réponse':'✗ Pas tout à fait'} ${xpHtml}</h3>${ok?'':`<p style="margin:0 0 6px">Réponse : <b>${esc(good(q))}</b></p>`}<p style="margin:0">${esc(q.w)}</p>
 ${q.tip?`<div class="tip"><b>Au comptoir :</b> ${esc(q.tip)}</div>`:''}${srcBox(q)}${editLink(q)}${flagBox(q)}</div>
 <button class="btn" id="nx">${run.mode=='bonus'?'Retour à l’accueil':last?'Voir mon résultat':'Question suivante →'}</button>`;
 bindFlags(fb);fb.querySelector('.fb').focus({preventScroll:true});fb.scrollIntoView({behavior:'smooth',block:'nearest'});
 $('#nx').onclick=()=>{run.i++;run.mode=='bonus'?home():last?result():quiz()};
}

/* Fin du quiz du jour, joueur sans compte : proposition placée juste sous le score.
   Les points des 7 derniers jours sont repris au classement une fois le compte créé (pushRank). */
function compteCard(){if(isLog()||!window.PKAUTH)return '';const p=dayPts(S.days[today()]);
 return `<div class="card savec"><b class="svt">🏆 Créez votre compte gratuit</b><p>Suivez votre progression et entrez dans le classement.${p?` ${p>1?`Vos ${p} points`:'Votre point'} d’aujourd’hui ${p>1?'compteront':'comptera'}.`:''}</p><button class="btn" data-a="save">Créer mon compte</button><p class="mut sm">Sans compte, votre progression reste sur cet appareil.</p></div>`}
function result(){window.scrollTo(0,0);const sc=score(run.res),n=run.qs.length,daily=run.mode!='train',canAg=run.mode=='train'&&run.again&&!(run.cat=='Mes erreurs'&&!S.wrong.length);
 app.innerHTML=`<p style="display:flex;gap:8px;justify-content:space-between;align-items:center"><button class="btn alt sm2" data-a="home">← Accueil</button>${canAg?`<button class="btn sm2" data-a="again" style="margin-left:auto">Continuer →</button>`:''}</p>
 <h1 tabindex="-1">${run.mode=='review'?'Réponses du jour':sc==n?'Bravo : '+sc+'/'+n:'Résultat : '+sc+'/'+n}</h1>
 ${daily?pill(run.res,-1,true):''}${run.mode=='daily'?compteCard():''}
 ${shareOk()?`<button class="btn share" data-a="share">📤 Partager mon score</button><div class="row shr"><button class="btn alt" data-a="story">📸 Partager en story</button><button class="btn alt" data-a="invite">👋 Inviter un ami</button></div>`:''}
 ${run.mode=='daily'?`<p class="mut">${streak()>1?'🔥 '+streak()+' jours d’affilée, continuez !':'Revenez demain pour 5 nouvelles questions.'}</p>${run.imNew?imReveal():''}${bonusQ(today())&&S.days[today()].bonus===undefined?`<button class="btn" id="bb" style="background:var(--or)">⭐ Question bonus : délivrable sans ordonnance ?</button>`:''}`:''}
 ${run.qs.map((q,i)=>`<div class="card" style="margin:12px 0;border-left:6px solid var(--${run.res[i]?'ok':'ko'})"><span class="tag ${q.c=='Actualité'?'actu':''}">${esc(q.c)}${q.org?' '+esc(q.org):''}</span>
 <p style="font-weight:700;margin:8px 0">${run.res[i]?'✓':'✗'} ${esc(q.q)}</p>${run.res[i]?'':`<p class="sm" style="margin:0 0 6px;color:var(--ko)">Votre réponse : ${esc(run.picks[i]||'')}</p>`}<p style="margin:0 0 6px"><b>Bonne réponse :</b> ${esc(good(q))}</p><p class="mut sm" style="margin:0">${esc(q.w)}</p>${q.tip?`<div class="tip sm"><b>Au comptoir :</b> ${esc(q.tip)}</div>`:''}${srcBox(q)}${editLink(q)}${flagBox(q)}</div>`).join('')}
 ${canAg?`<button class="btn" data-a="again" style="width:100%;margin:6px 0 4px">Continuer → 5 nouvelles questions</button>`:''}<div class="row">${S.wrong.length?`<button class="btn" data-a="errors">Retravailler mes erreurs (${S.wrong.length})</button>`:''}<button class="btn alt" data-a="home">Retour à l’accueil</button></div>`;
 app.querySelectorAll('[data-a="home"]').forEach(b=>b.onclick=home);
 const e=app.querySelector('[data-a="errors"]');if(e)e.onclick=startErrors;
 app.querySelectorAll('[data-a="again"]').forEach(b=>b.onclick=()=>run.again());
 const bb=$('#bb');if(bb)bb.onclick=startBonus;
 const sh=app.querySelector('[data-a="share"]');if(sh)sh.onclick=shareScore;
 const sv=app.querySelector('[data-a="save"]');if(sv)sv.onclick=()=>authView(true);
 run.imNew=false;bindFlags(app);try{app.querySelector('h1').focus({preventScroll:true})}catch(e){}
}


/* Édition collaborative : chaque modification est enregistrée en ligne (edits/<id>) et remplace la question d'origine */
function cleanQ(v,id){if(!v||typeof v!='object')return null;const s=x=>typeof x=='string'?x.slice(0,2000):'';const o=(Array.isArray(v.o)?v.o:[]).map(s).filter(Boolean).slice(0,4);if(!s(v.q)||o.length<2)return null;
 const q={id,c:s(v.c)||'Divers',q:s(v.q),o,w:s(v.w),s:s(v.s)};if(s(v.tip))q.tip=s(v.tip);if(s(v.th))q.th=s(v.th);if(s(v.dif))q.dif=s(v.dif);if(/^https:\/\//.test(s(v.u)))q.u=s(v.u);q.ed=s(v.at);return q}
function rebuild(){const out=[];const seen=new Set();BASE.forEach(b=>{seen.add(b.id);const e=EDITS[b.id];if(e&&e.del)return;const q=e?cleanQ(e,b.id):null;out.push(q?Object.assign({},b.yn||b.flash||b.org?b:{},q):b)});
 Object.keys(EDITS).forEach(id=>{if(seen.has(id))return;const e=EDITS[id];if(e.del)return;const q=cleanQ(e,id);if(q)out.push(q)});
 ALL=out;BYID={};ALL.forEach(q=>BYID[q.id]=q);CATS=[...new Set(ALL.map(q=>q.c))]}
function refreshView(){const f=document.activeElement;if(f&&/INPUT|TEXTAREA|SELECT/.test(f.tagName))return;if(app.querySelector('.week'))home();else if(app.querySelector('#bankList'))bankList()}
const editable=()=>ALL.filter(q=>Array.isArray(q.o)&&!q.flash);
let BF={t:'',c:''};
function bankView(){window.scrollTo(0,0);app.innerHTML=`<p><button class="btn alt sm2" id="bk">← Accueil</button></p><h1>Gérer les questions</h1>
 <p class="mut sm">Tout ce que vous modifiez ici est enregistré en ligne et visible aussitôt par les autres éditeurs et les joueurs connectés.</p>
 <div class="row" style="flex-wrap:wrap"><button class="btn" id="bn">＋ Nouvelle question</button></div>
 <div class="row" style="flex-wrap:wrap;margin-top:10px"><input id="bt" type="search" placeholder="Rechercher (mot, médicament…)" value="${esc(BF.t)}" style="flex:1;min-width:180px"><select id="bc"><option value="">Toutes les catégories</option>${CATS.filter(c=>c!='Actualité').map(c=>`<option ${c==BF.c?'selected':''}>${esc(c)}</option>`).join('')}</select></div>
 <div id="bankList"></div>`;
 $('#bk').onclick=home;$('#bn').onclick=()=>editView(null,'bank');
 $('#bt').oninput=e=>{BF.t=e.target.value;bankList()};$('#bc').onchange=e=>{BF.c=e.target.value;bankList()};bankList()}
function bankList(){const L=$('#bankList');if(!L)return;const t=BF.t.trim().toLowerCase();
 const qs=editable().filter(q=>(!BF.c||q.c==BF.c)&&(!t||[q.q,q.th,q.c,q.w,...q.o].join(' ').toLowerCase().includes(t)));
 const del=Object.keys(EDITS).filter(id=>EDITS[id].del&&BASE.some(b=>b.id==id));
 L.innerHTML=`<p class="mut sm">${qs.length} question(s)</p>`+qs.slice(0,200).map(q=>`<div class="card bq"><div class="sm mut">${esc(q.c)}${q.th?' · '+esc(q.th):''}${q.dif?' · '+esc(q.dif):''}${EDITS[q.id]?' · <b style="color:var(--or)">modifiée</b>':''}</div><div style="margin:4px 0 6px;font-weight:600">${esc(q.q)}</div><div class="sm">✓ ${esc(q.o[0])}</div><button class="btn alt sm2" data-e="${esc(q.id)}" style="margin-top:8px">✏️ Modifier</button></div>`).join('')
 +(del.length?`<h2>Questions supprimées (${del.length})</h2>`+del.map(id=>{const b=BASE.find(x=>x.id==id);return `<div class="card bq"><div class="mut" style="text-decoration:line-through">${esc(b.q)}</div><button class="btn alt sm2" data-r="${esc(id)}" style="margin-top:8px">↩︎ Restaurer</button></div>`}).join(''):'');
 L.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>editView(b.dataset.e,'bank'));
 L.querySelectorAll('[data-r]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await DB.doc('edits/'+b.dataset.r).delete()}catch(e){b.disabled=false;alertBox('La restauration a échoué. Réessayez.')}})}
function alertBox(m){const p=document.createElement('p');p.className='sm';p.style.color='var(--ko)';p.textContent=m;app.prepend(p)}
function editView(id,back){window.scrollTo(0,0);const q=id?BYID[id]:null;const isBase=id&&BASE.some(b=>b.id==id);const v=q||{c:BF.c||'',o:['','','',''],q:'',w:'',s:'',dif:'Moyen'};const o=v.o.concat(['','','','']).slice(0,4);
 const goBack=()=>back=='bank'?bankView():home();
 app.innerHTML=`<p><button class="btn alt sm2" id="eb">← Retour</button></p><h1>${q?'Modifier la question':'Nouvelle question'}</h1>
 <div class="card edf">
 <label>Catégorie<input id="e_c" list="e_cl" value="${esc(v.c)}"><datalist id="e_cl">${CATS.filter(c=>c!='Actualité').map(c=>`<option value="${esc(c)}">`).join('')}</datalist></label>
 <div class="row" style="gap:10px"><label style="flex:1">Sous-thème<input id="e_th" value="${esc(v.th||'')}" placeholder="ex. Clozapine"></label><label style="flex:1">Difficulté<select id="e_dif">${['','Facile','Moyen','Difficile'].map(x=>`<option ${x==(v.dif||'')?'selected':''} value="${x}">${x||'—'}</option>`).join('')}</select></label></div>
 <label>Question<textarea id="e_q" rows="3">${esc(v.q)}</textarea></label>
 <label>✓ Bonne réponse<input id="e_o0" value="${esc(o[0])}"></label>
 <label>✗ Mauvaise réponse 1<input id="e_o1" value="${esc(o[1])}"></label>
 <label>✗ Mauvaise réponse 2 <span class="mut sm">(facultatif)</span><input id="e_o2" value="${esc(o[2])}"></label>
 <label>✗ Mauvaise réponse 3 <span class="mut sm">(facultatif)</span><input id="e_o3" value="${esc(o[3])}"></label>
 <label>Explication<textarea id="e_w" rows="3">${esc(v.w)}</textarea></label>
 <label>Au comptoir <span class="mut sm">(facultatif)</span><textarea id="e_tip" rows="2">${esc(v.tip||'')}</textarea></label>
 <label>Source<input id="e_s" value="${esc(v.s)}" placeholder="ex. ANSM, 8 sept. 2025"></label>
 <label>Lien vers la source <span class="mut sm">(https://…)</span><input id="e_u" value="${esc(v.u||'')}"></label>
 <p id="e_msg" class="sm" style="color:var(--ko)"></p>
 <div class="row" style="flex-wrap:wrap"><button class="btn" id="e_ok">Enregistrer</button>${q?`<button class="btn alt" id="e_del" style="color:var(--ko)">Supprimer</button>`:''}${q&&isBase&&EDITS[id]?`<button class="btn alt" id="e_rst">Revenir à l’original</button>`:''}</div>
 </div>`;
 $('#eb').onclick=goBack;
 const val=k=>$('#e_'+k).value.trim();const msg=m=>$('#e_msg').textContent=m;
 const put=async(data)=>{const nid=id||('u'+Date.now().toString(36)+Math.random().toString(36).slice(2,6));try{await DB.doc('edits/'+nid).set(Object.assign(data,{by:UID,at:new Date().toISOString()}));return true}catch(e){msg('Enregistrement refusé : vous n’avez peut-être pas les droits de modification sur ce site.');return false}};
 $('#e_ok').onclick=async()=>{const os=[0,1,2,3].map(i=>val('o'+i)).filter(Boolean);
  if(!val('q'))return msg('Écrivez la question.');if(!val('o0'))return msg('Indiquez la bonne réponse.');if(os.length<2)return msg('Ajoutez au moins une mauvaise réponse.');if(!val('c'))return msg('Choisissez une catégorie.');
  if(val('u')&&!/^https:\/\//.test(val('u')))return msg('Le lien doit commencer par https://');
  $('#e_ok').disabled=true;const ok=await put({c:val('c'),th:val('th'),dif:$('#e_dif').value,q:val('q'),o:os,w:val('w'),tip:val('tip'),s:val('s'),u:val('u')});
  if(ok){goBack()}else $('#e_ok').disabled=false};
 if($('#e_del')){const db=$('#e_del');const doDel=async()=>{db.disabled=true;if(isBase){if(await put({del:true}))goBack();else db.disabled=false}else{try{await DB.doc('edits/'+id).delete();goBack()}catch(e){db.disabled=false;msg('Suppression refusée.')}}};
  /* Maintenir appuyé pour supprimer (souris, doigt) ; au clavier, deux appuis comme avant. */
  db.classList.add('hold');db.innerHTML='<span>Maintenir pour supprimer</span>';let ht=null;const stop=()=>{clearTimeout(ht);db.classList.remove('holding')};
  db.onpointerdown=e=>{if(e.button)return;db.setPointerCapture&&db.setPointerCapture(e.pointerId);db.classList.add('holding');ht=setTimeout(()=>{stop();doDel()},matchMedia('(prefers-reduced-motion:reduce)').matches?600:1200)};
  db.onpointerup=db.onpointercancel=db.onpointerleave=stop;db.oncontextmenu=e=>e.preventDefault();
  db.onclick=e=>{if(e.detail!==0)return;if(db.dataset.c!='1'){db.dataset.c='1';db.innerHTML='<span>Confirmer la suppression</span>';return}doDel()}}
 if($('#e_rst'))$('#e_rst').onclick=async()=>{try{await DB.doc('edits/'+id).delete();goBack()}catch(e){msg('Échec, réessayez.')}};
}


/* Classement des meilleurs joueurs (top 10 semaine, mois, trimestre, semestre, année).
   Les ex æquo ont le même rang (1, 2, 2, 4…) ; ceux de la 10e place sont tous affichés.
   Points : 1 par bonne réponse aux 5 questions du jour, +1 pour la question bonus (6 max par jour).
   Document public classement/<uid> : pseudo + un compteur par période (w<lundi>, m<aaaamm>, q<aaaat>, s<aaaas>, y<aaaa>).
   Les règles Firestore plafonnent les points à 6 par jour et vérifient le pseudo. */
const RANK_AT=Date.UTC(2026,11,13,23),RANK_DAY=Math.floor(Date.UTC(2026,11,14)/864e5);/* points comptés depuis le lundi 14 décembre 2026, 0h heure de Paris */
const rankOn=()=>Date.now()>=RANK_AT;
if(rankOn()&&$('#miRank'))$('#miRank').hidden=false;
const MOIS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const perKeys=j=>{const t=fromN(j),y=t.getUTCFullYear(),m=t.getUTCMonth()+1;return {w:'w'+(j-(j+3)%7),m:'m'+(y*100+m),q:'q'+(y*10+Math.ceil(m/3)),s:'s'+(y*10+(m>6?2:1)),y:'y'+y}};
const RK=[['w','de la semaine'],['m','du mois'],['q','du trimestre'],['s','du semestre'],['y','de l’année']];
function perLabel(k,j){const t=fromN(j),y=t.getUTCFullYear(),m=t.getUTCMonth();
 if(k=='w'){const mon=j-(j+3)%7;return 'Semaine du '+fromN(mon).toLocaleDateString('fr-FR',{day:'numeric',month:'long',timeZone:'UTC'})}
 if(k=='m')return MOIS[m]+' '+y;if(k=='q'){const q=Math.ceil((m+1)/3);return (q==1?'1er':q+'e')+' trimestre '+y}
 if(k=='s')return (m<6?'1er':'2e')+' semestre '+y;return 'Année '+y}
const dayPts=D=>D?Math.min(6,score(D.res)+(D.bonus===true?1:0)):0;
let rankBusy=false,RANKC={};
async function pushRank(){if(!DB||!UID||!S.pseudo||rankBusy)return;const t=today();if(t<RANK_DAY)return;rankBusy=true;
 try{const ref=DB.doc('classement/'+UID);let o=null;try{const s=await ref.get();o=s&&(typeof s.data=='function'?s.data():s)}catch(e){return}
  o=o||{};if((o.j||0)>t)return;
  /* Rattrapage des jours déjà joués de la semaine écoulée (7 jours max), dans l'ordre */
  for(let d=Math.max(RANK_DAY,o.j||0,t-6);d<=t;d++){const prev=o.j===d?(o.jp||0):0,delta=dayPts(S.days[d])-prev;
   if(delta<0||(delta==0&&(d<t||!o.j||o.p===S.pseudo)))continue;
   const n=Object.assign({},o,{p:S.pseudo,k:psKey(S.pseudo),j:d,jp:prev+delta});Object.values(perKeys(d)).forEach(x=>n[x]=(o[x]||0)+delta);
   await ref.set(n);o=n}
  RANKC={}}catch(e){}finally{rankBusy=false}}
async function rankTop(f){const c=RANKC[f];if(c&&Date.now()-c.t<60000)return c.v;const db=DB||(window.claude&&claude.use?await claude.use('db'):null);if(!db||!db.top)throw Error('hors');let v=(await db.top('classement',f,10)).filter(x=>x.p&&x[f]>0);
 if(v.length==10&&db.same)try{const e=await db.same('classement',f,v[9][f]);v=v.concat(e.filter(x=>x.p&&!v.some(y=>y.id===x.id)))}catch(e){}
 v.sort((a,b)=>b[f]-a[f]||a.p.localeCompare(b.p,'fr'));v.forEach(x=>{x.r=1+v.filter(y=>y[f]>x[f]).length;x.ex=v.some(y=>y!==x&&y[f]===x[f])});RANKC[f]={t:Date.now(),v};return v}
function rankView(per){window.scrollTo(0,0);visit('rank');per=per||'w';const d=today(),K=perKeys(d),f=K[per],log=isLog();
 app.innerHTML=`<p><button class="btn alt sm2" data-a="home">← Accueil</button></p><h1 class="rh">🏆 Top 10 <select id="rsel" class="rsel" aria-label="Période du classement">${RK.map(([k,l])=>`<option value="${k}"${k==per?' selected':''}>${l}</option>`).join('')}</select></h1>
 <p class="mut">Les 10 meilleurs joueurs de Posologik, ex æquo compris. 1 point par bonne réponse aux questions du jour, +1 point pour la question bonus.</p>
 <div class="card rcard"><h2 class="rper">${esc(perLabel(per,d))}</h2><div id="rlist"><p class="mut sm">Chargement du classement…</p><div class="skel sk-rk" aria-hidden="true"><i></i><i></i><i></i></div></div><div id="rme"></div></div>
 ${log&&unverified()?verifyBox():''}${!log?`<p class="sm mut">Pour participer, <button class="lk" data-a="acct">connecte-toi ou crée ton compte gratuit</button>, puis choisis un pseudo.</p>`:!S.pseudo?`<p class="sm mut"><button class="lk" data-a="setps">😎 Choisis ton pseudo</button> pour apparaître dans le classement.</p>`:''}`;
 app.querySelector('[data-a="home"]').onclick=home;
 $('#rsel').onchange=e=>rankView(e.target.value);
 if(app.querySelector('[data-a="acct"]'))app.querySelector('[data-a="acct"]').onclick=authView;
 if(app.querySelector('[data-a="setps"]'))app.querySelector('[data-a="setps"]').onclick=()=>{try{sessionStorage.removeItem('psLater')}catch(e){}askPseudo()};
 const M=['🥇','🥈','🥉'],nth=r=>r==1?'1er':r+'e';
 rankTop(f).then(v=>{if(UID&&v.some(x=>x.id===UID&&x.r<=5))tGot('podium');const L=$('#rlist');if(!L)return;L.innerHTML=v.length?`<ol class="rank">${v.map(x=>`<li class="${x.id===UID?'me':''}"><span class="rpos" aria-label="${nth(x.r)}${x.ex?' ex æquo':''}">${M[x.r-1]||x.r}</span><span class="rname"><b>${esc(x.p)}</b>${x.ex?' <span class="rex">ex æquo</span>':''}</span><span class="rpts">${x[f]} pt${x[f]>1?'s':''}</span></li>`).join('')}</ol>`:'<p class="mut">Personne n’a encore marqué de points sur cette période. Joue le quiz du jour pour prendre la tête !</p>'}).catch(()=>{const L=$('#rlist');if(L)L.innerHTML='<p class="mut">Classement indisponible pour le moment. Réessayez dans un instant.</p>'});
 if(log&&UID&&DB)DB.doc('classement/'+UID).get().then(s=>{const o=s&&(typeof s.data=='function'?s.data():s),E=$('#rme');if(!E)return;const n=o&&o[f]||0;E.innerHTML=`<p class="sm rmine">Vous : <b>${n} point${n>1?'s':''}</b> sur cette période.</p>`}).catch(()=>{})}

/* Compte Posologik (connexion facultative, via Firebase) */
function acctBar(){if(!window.PKAUTH)return '';const u=window.PKAUTH.current();
 return u?`<p class="sm mut" style="margin:0 0 12px">Connecté : <b>${esc(u.email)}</b> · <button class="lk" data-a="logout">Se déconnecter</button></p>`:`<p style="margin:0 0 12px"><button class="btn alt sm2" data-a="acct">👤 Se connecter ou créer mon compte Posologik</button></p>`}
function authErr(e){const c=(e&&e.code)||'';return c.includes('invalid-credential')||c.includes('wrong-password')||c.includes('user-not-found')?'Adresse ou mot de passe incorrect.':c.includes('email-already-in-use')?'Un compte existe déjà avec cette adresse : connectez-vous.':c.includes('weak-password')||c.includes('password-does-not-meet-requirements')?'Mot de passe trop faible : 8 caractères minimum, avec des lettres et des chiffres.':c.includes('invalid-email')?'Adresse email invalide.':c.includes('popup-closed')?'Fenêtre de connexion fermée.':c.includes('too-many-requests')?'Trop de tentatives : réessayez dans quelques minutes.':'La connexion a échoué. Réessayez.'}
const BADW=['con','conne','connard','connasse','pute','putain','salope','encule','enculé','merde','bite','couille','nique','niquer','pd','pede','pédé','batard','bâtard','fdp','ntm','nazi','hitler','negro','nègre','sexe','porn','admin','posologik','moderateur','modérateur'];
function pseudoErr(v){if(v.length<3)return'3 caractères minimum.';if(v.length>16)return'16 caractères maximum.';if(!/^[A-Za-zÀ-ÖØ-öø-ÿ0-9_.-]+$/.test(v))return'Lettres, chiffres, point, tiret et _ uniquement (pas d’espace).';const n=v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[0-9_.-]/g,'');if(BADW.some(w=>{const x=w.normalize('NFD').replace(/[\u0300-\u036f]/g,'');return n==x||(x.length>3&&n.includes(x))}))return'Ce pseudo n’est pas autorisé.';return''}
function pseudoBox(){return`<div class="card" id="psBox"><h2 style="margin-top:0">😎 Mon pseudo</h2><p class="mut sm" style="margin-top:0">Il s’affiche à côté de ta médaille. Évite ton nom complet.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><input id="psIn" maxlength="16" autocomplete="nickname" placeholder="ex. Potard_du_74" value="${esc(S.pseudo||'')}" style="flex:1;min-width:160px;min-height:44px;border-radius:12px;border:1px solid var(--bd);padding:0 12px;font:inherit;background:var(--card);color:inherit" aria-label="Pseudo"><button class="btn" id="psOk" style="margin:0">Enregistrer</button></div><p class="sm" id="psMsg" role="status" style="margin:8px 0 0"></p></div>`}
function askPseudo(){const u=window.PKAUTH&&window.PKAUTH.current&&window.PKAUTH.current();if(u&&askVerify(u))return;if(!u||S.pseudo||document.querySelector('.psm'))return;try{if(sessionStorage.getItem('psLater'))return}catch(e){}
 const w=document.createElement('div');w.className='psm';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Choisis ton pseudo');
 w.innerHTML=`<div class="card"><h2 style="margin-top:0">😎 Nouveau : choisis ton pseudo</h2><p class="mut sm" style="margin-top:0">Il personnalise ton profil Posologik. Évite ton nom complet.</p><input id="psIn" maxlength="16" autocomplete="nickname" placeholder="ex. Potard_du_74" style="width:100%;box-sizing:border-box;min-height:44px;border-radius:12px;border:1px solid var(--bd);padding:0 12px;font:inherit;background:var(--card);color:inherit" aria-label="Pseudo"><p class="sm" id="psMsg" role="status" style="margin:8px 0"></p><div style="display:flex;gap:8px"><button class="btn alt" id="psLater" style="margin:0;flex:1">Plus tard</button><button class="btn" id="psOk" style="margin:0;flex:1">Valider</button></div></div>`;
 document.body.appendChild(w);bindPseudo(()=>{w.remove();try{home()}catch(e){}});$('#psLater').onclick=()=>{try{sessionStorage.setItem('psLater','1')}catch(e){}w.remove()};setTimeout(()=>{const i=$('#psIn');if(i)i.focus()},50)}
/* Compte créé avec email + mot de passe dont l'adresse n'est pas encore confirmée */
const unverified=()=>{const u=window.PKAUTH&&window.PKAUTH.current&&window.PKAUTH.current();return !!(u&&u.verified===false)};
/* Fenêtre à la connexion tant que l'adresse n'est pas confirmée : une fois par visite, jamais pendant un quiz */
function askVerify(u){if(!unverified()||run||document.querySelector('.psm'))return false;try{if(sessionStorage.getItem('vfLater'))return false}catch(e){}
 const w=document.createElement('div'),shut=()=>{try{sessionStorage.setItem('vfLater','1')}catch(e){}w.remove()};w.className='psm';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-labelledby','vfT');
 w.innerHTML=`<div class="card vfy"><h2 id="vfT" style="margin-top:0">📧 Confirmez votre email</h2><p class="sm" style="margin-top:0">Sans cette étape, vos points <b>ne comptent pas au classement</b>.</p><ol class="sm" style="margin:0 0 12px;padding-left:20px"><li>Touchez « Recevoir le lien ».</li><li>Ouvrez l’email envoyé à <b style="overflow-wrap:anywhere">${esc(u.email)}</b> (regardez aussi dans les spams) et cliquez sur le lien.</li><li>Revenez ici et touchez « J’ai cliqué sur le lien ».</li></ol><p class="sm mut" style="margin:0 0 12px">Vos points des 7 derniers jours seront ajoutés.</p><button class="btn" data-v="send" style="margin:0 0 8px;width:100%">Recevoir le lien</button><button class="btn alt" data-v="done" style="margin:0 0 8px;width:100%">J’ai cliqué sur le lien</button><p class="sm" data-v="msg" role="status" style="margin:0 0 4px"></p><button id="vfLater" style="display:block;margin:0 auto;min-height:44px;padding:0 16px;border:0;background:none;color:var(--mut);font:inherit;text-decoration:underline;cursor:pointer">Plus tard</button></div>`;
 document.body.appendChild(w);$('#vfLater').onclick=shut;w.onkeydown=e=>{if(e.key=='Escape')shut()};setTimeout(()=>{const b=w.querySelector('[data-v="send"]');if(b)b.focus()},50);return true}
function verifyBox(){return unverified()?`<div class="card vfy"><b>📧 Vos points ne comptent pas encore au classement</b><p class="sm" style="margin:6px 0">Il reste à confirmer votre adresse email : touchez « Recevoir le lien », puis ouvrez l’email reçu et cliquez dessus (pensez à regarder dans les spams). Vos points des 7 derniers jours seront alors ajoutés.</p><div class="row" style="flex-wrap:wrap"><button class="btn sm2" data-v="done">J’ai cliqué sur le lien</button><button class="btn alt sm2" data-v="send">Recevoir le lien</button></div><p class="sm" data-v="msg" role="status"></p></div>`:''}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-v]');if(!b||!window.PKAUTH)return;const box=b.closest('.vfy'),m=box&&box.querySelector('[data-v="msg"]'),say=(t,ok)=>{if(m){m.style.color=ok?'var(--ok)':'var(--ko)';m.textContent=t}};
 if(b.dataset.v=='done'){b.disabled=true;const ok=await window.PKAUTH.refreshVerified();b.disabled=false;if(ok)location.reload();else say('Adresse pas encore confirmée : ouvrez le lien reçu par email, puis réessayez.')}
 else if(b.dataset.v=='send'){b.disabled=true;try{await window.PKAUTH.sendVerify();say('Email envoyé. Il peut mettre quelques minutes à arriver.',true)}catch(x){say((x&&x.code||'').includes('too-many')?'Trop de demandes : réessayez dans quelques minutes.':'Envoi impossible pour le moment, réessayez plus tard.')}}});
const psKey=v=>String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
/* Réserve le pseudo pour ce compte. 'pris' = déjà utilisé par un autre ; 'ok' = réservé ; 'hors' = vérification impossible (règles Firebase absentes) */
async function claimPseudo(v,old){if(!DB||!UID)return'hors';const k=psKey(v);if(!k)return'pris';try{const d=await DB.doc('pseudos/'+k).get();const x=d&&(typeof d.data=='function'?d.data():d);if(x&&x.uid&&x.uid!==UID)return'pris';await DB.doc('pseudos/'+k).set({uid:UID,p:v,t:new Date().toISOString()});if(old&&psKey(old)!==k){try{await DB.doc('pseudos/'+psKey(old)).delete()}catch(e){}}return'ok'}catch(e){return'hors'}}
function bindPseudo(done){const i=$('#psIn'),b=$('#psOk'),m=$('#psMsg');if(!i)return;const go=()=>{const v=i.value.trim();const e=pseudoErr(v);if(e){m.style.color='var(--ko)';m.textContent=e;return}b.disabled=true;m.style.color='var(--mut)';m.textContent='Vérification…';claimPseudo(v,S.pseudo).then(r=>{b.disabled=false;if(r=='pris'){m.style.color='var(--ko)';m.textContent='Ce pseudo est déjà pris. Essaie une variante, par exemple en ajoutant un chiffre.';return}S.pseudo=v;save();pushRank();try{acctBtn()}catch(x){}m.style.color='var(--ok)';m.textContent='✅ Pseudo enregistré : '+v+(r=='hors'&&unverified()?'. Confirmez votre adresse email pour apparaître au classement.':'');if(done)setTimeout(done,600)})};b.onclick=go;i.onkeydown=e=>{if(e.key=='Enter')go()}}
/* Vos données (RGPD) : télécharger tout ce qui est enregistré, ou supprimer définitivement le compte. */
function dataBox(){const pw=window.PKAUTH.usesPassword&&window.PKAUTH.usesPassword();
 return`<div class="card" id="dataBox"><h2 style="margin-top:0">🔒 Mes données</h2><p class="mut sm" style="margin-top:0">Ce que Posologik enregistre et pourquoi : <a href="/confidentialite.html">politique de confidentialité</a>.</p>
 <div class="row" style="flex-wrap:wrap"><button class="btn alt sm2" id="dExp">📥 Télécharger mes données</button><button class="btn alt sm2" id="dDel">🗑️ Supprimer mon compte</button></div>
 <div id="dZone" hidden><p class="sm" style="margin:12px 0 6px"><b>Suppression définitive.</b> Seront effacés : votre compte, votre progression en ligne, votre pseudo, votre place au classement, vos signalements d’erreurs et vos avis, ainsi que la progression enregistrée sur cet appareil. Rien ne pourra être récupéré.</p>
 ${pw?`<label class="sm">Votre mot de passe, pour confirmer<input id="dPw" type="password" autocomplete="current-password" style="display:block;width:100%;box-sizing:border-box;min-height:44px;border-radius:12px;border:1px solid var(--bd);padding:0 12px;font:inherit;background:var(--card);color:inherit;margin-top:4px"></label>`:`<p class="sm mut" style="margin:0 0 6px">Une fenêtre Google va s’ouvrir pour confirmer qu’il s’agit bien de vous.</p>`}
 <label class="sm" style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" id="dOk" style="width:22px;height:22px"> Je comprends que la suppression est définitive.</label>
 <div class="row" style="flex-wrap:wrap"><button class="btn sm2" id="dGo" style="background:var(--ko)">Supprimer définitivement</button><button class="btn alt sm2" id="dNo">Annuler</button></div></div>
 <p class="sm" id="dMsg" role="status" style="margin:8px 0 0"></p></div>`}
const docVal=s=>s&&(typeof s.data=='function'?s.data():s);
async function myCloudData(){const out={};if(!DB||!UID)return out;
 for(const [k,p] of [['progression','data/users/'+UID+'/progress'],['classement','classement/'+UID],['signalements','errata/'+UID],['avis','avis/'+UID]]){try{const v=docVal(await DB.doc(p).get());if(v)out[k]=k=='progression'&&v.s?Object.assign({},v,{s:JSON.parse(v.s)}):v}catch(e){}}
 const k=S.pseudo&&psKey(S.pseudo);if(k)try{const v=docVal(await DB.doc('pseudos/'+k).get());if(v&&v.uid==UID)out.pseudo=v}catch(e){}
 return out}
async function exportData(){const m=$('#dMsg');m.style.color='var(--mut)';m.textContent='Préparation du fichier…';
 const d={site:'posologik.fr',exporteLe:new Date().toISOString(),compte:window.PKAUTH.info?window.PKAUTH.info():null,surCetAppareil:JSON.parse(JSON.stringify(S)),enLigne:await myCloudData()};
 const url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='posologik-mes-donnees-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
 m.style.color='var(--ok)';m.textContent='✅ Fichier téléchargé (format JSON, lisible par un éditeur de texte).'}
async function wipeCloud(){if(!DB||!UID)return;const keys=new Set();if(S.pseudo)keys.add(psKey(S.pseudo));
 try{const c=docVal(await DB.doc('classement/'+UID).get());if(c&&c.k)keys.add(c.k)}catch(e){}
 for(const k of keys)if(k)try{const v=docVal(await DB.doc('pseudos/'+k).get());if(v&&v.uid==UID)await DB.doc('pseudos/'+k).delete()}catch(e){}
 for(const p of ['classement/'+UID,'errata/'+UID,'avis/'+UID,'data/users/'+UID+'/progress'])try{await DB.doc(p).delete()}catch(e){}}
function bindData(){if(!$('#dataBox'))return;const m=$('#dMsg'),z=$('#dZone'),say=(t,ok)=>{m.style.color=ok?'var(--ok)':'var(--ko)';m.textContent=t};
 $('#dExp').onclick=()=>exportData().catch(()=>say('Export impossible pour le moment, réessayez ou écrivez à contact.posologik@gmail.com.'));
 $('#dDel').onclick=()=>{z.hidden=false;m.textContent=''};$('#dNo').onclick=()=>{z.hidden=true;m.textContent=''};
 $('#dGo').onclick=async()=>{const pw=$('#dPw')?$('#dPw').value:'';if($('#dPw')&&!pw)return say('Indiquez votre mot de passe.');if(!$('#dOk').checked)return say('Cochez la case pour confirmer.');
  const b=$('#dGo');b.disabled=true;say('Suppression en cours…',true);m.style.color='var(--mut)';
  try{CLOUD='off';clearTimeout(cloudT);await window.PKAUTH.deleteAccount(pw,wipeCloud);try{localStorage.removeItem('pharmaj');sessionStorage.removeItem('psLater')}catch(e){}
   app.innerHTML=`<h1>Compte supprimé</h1><p>Votre compte et vos données Posologik ont été effacés. Merci d’avoir joué avec nous 💚</p><button class="btn" id="h">Retour à l’accueil</button>`;$('#h').onclick=()=>location.reload()}
  catch(x){b.disabled=false;const c=(x&&x.code)||'';say(c.includes('wrong-password')||c.includes('invalid-credential')?'Mot de passe incorrect.':c.includes('popup')?'La fenêtre de confirmation a été fermée : rien n’a été supprimé.':c.includes('too-many')?'Trop de tentatives : réessayez dans quelques minutes.':'Suppression impossible pour le moment. Réessayez, ou écrivez à contact.posologik@gmail.com.')}}}
/* neuf : on arrive pour créer un compte (fin du quiz), la création passe devant la connexion. */
function authView(neuf){neuf=neuf===true;window.scrollTo(0,0);if(!window.PKAUTH){home();return}
 const cu=window.PKAUTH.current();
 if(cu){app.innerHTML=`<p><button class="btn alt sm2" id="ab">← Accueil</button></p><h1>Mon compte Posologik</h1>
 <div class="card"><p style="margin-top:0">Connecté avec <b>${esc(cu.email)}</b>.</p><p class="mut sm">${CLOUD=='ok'?'☁️ Votre progression est sauvegardée sur votre compte et vous suit sur tous vos appareils.':'Votre progression se synchronise avec votre compte.'}</p>
 <button class="btn alt" id="alo">Se déconnecter</button></div>${verifyBox()}${pseudoBox()}${dataBox()}<button class="btn alt" id="atr">🎖️ Mes trophées et grades (${tCount()}/${TR.length} trophées)</button>`;bindPseudo();bindData();$('#atr').onclick=trophiesView;
 $('#ab').onclick=home;$('#alo').onclick=async()=>{try{await window.PKAUTH.signOut()}catch(e){}location.reload()};return}
 app.innerHTML=`<p><button class="btn alt sm2" id="ab">← Accueil</button></p><h1>${neuf?'Créer mon compte gratuit':'Mon compte Posologik'}</h1>
 <p class="mut">${neuf?'Votre série, vos points et vos erreurs vous suivent sur tous vos appareils. Choisissez ensuite un pseudo pour apparaître au classement.':'Facultatif : il sert à retrouver votre progression (série, semaine, erreurs) sur votre téléphone et votre ordinateur.'}</p>
 <div class="card edf">
 ${IAB?`<p class="iab">📱 Vous êtes dans le navigateur ${esc(IAB)} : Google y refuse la connexion. Utilisez votre adresse email ci-dessous, ou ouvrez posologik.fr dans Safari ou Chrome (menu ••• puis « Ouvrir dans le navigateur »).</p>`:''}
 <button class="btn" id="ag" style="width:100%">Continuer avec Google</button>
 <p class="sm mut" style="text-align:center;margin:6px 0 0">🔒 Connexion sécurisée par Google : aucun mot de passe à retenir, votre compte est vérifié d’office.</p>
 <p class="mut sm" style="text-align:center;margin:14px 0 4px">ou avec votre adresse email</p>
 <label>Adresse email<input id="ae" type="email" autocomplete="email"></label>
 <label>Mot de passe${neuf?' <span class="mut sm">(8 caractères minimum)</span>':''}<input id="ap" type="password" autocomplete="${neuf?'new-password':'current-password'}" minlength="${neuf?8:6}"></label>
 <p class="mut sm" style="margin:10px 0 6px">📧 En créant un compte par email, vous recevrez un lien pour confirmer votre adresse : il protège votre compte et limite les faux comptes dans le classement.</p>
 <p id="am" class="sm" role="status" style="color:var(--ko)"></p>
 <div class="row" style="flex-wrap:wrap">${neuf?'<button class="btn" id="au">Créer mon compte</button><button class="btn alt" id="ai">J’ai déjà un compte</button>':'<button class="btn" id="ai">Se connecter</button><button class="btn alt" id="au">Créer mon compte</button>'}</div>
 <p style="margin-top:10px"><button class="lk" id="ar">Mot de passe oublié ?</button></p>
 </div>
 <p class="sm mut">Nous enregistrons votre adresse email et votre progression dans le quiz, pour synchroniser vos appareils. Aucune donnée de santé, aucune publicité. En créant un compte, vous acceptez les <a href="/mentions-legales.html#cgu">conditions d’utilisation</a> ; détails et droits dans la <a href="/confidentialite.html">politique de confidentialité</a>. Moins de 15 ans : demandez l’accord d’un parent.</p>`;
 const m=t=>$('#am').textContent=t,ok=()=>location.reload();
 $('#ab').onclick=home;
 $('#ag').onclick=async()=>{if(IAB)return m('Google bloque la connexion dans le navigateur '+IAB+'. Ouvrez posologik.fr dans Safari ou Chrome, ou utilisez votre email ci-dessous.');try{await window.PKAUTH.google();ok()}catch(e){m(authErr(e))}};
 const ev=()=>[$('#ae').value.trim(),$('#ap').value];
 $('#ai').onclick=async()=>{const[e,p]=ev();if(!e||!p)return m('Indiquez votre email et votre mot de passe.');try{await window.PKAUTH.signIn(e,p);ok()}catch(x){m(authErr(x))}};
 $('#au').onclick=async()=>{const[e,p]=ev();if(!e||p.length<8)return m('Indiquez votre email et un mot de passe de 8 caractères minimum.');try{await window.PKAUTH.signUp(e,p);ok()}catch(x){m(authErr(x))}};
 $('#ar').onclick=async()=>{const[e]=ev();if(!e)return m('Indiquez d’abord votre adresse email.');try{await window.PKAUTH.reset(e);$('#am').style.color='var(--ok)';m('Un email pour choisir un nouveau mot de passe vient de vous être envoyé.')}catch(x){m(authErr(x))}};
}

/* Accessibilité */
const root=document.documentElement;
const applyA=()=>{S.tlx=(S.tlx||0)|(1<<(S.size-1))|(S.hc?8:0);root.dataset.size=S.size;root.dataset.hc=S.hc;const sg=$('#segSize');sg.style.setProperty('--i',S.size-1);sg.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.s==S.size?'true':'false'));$('#bHc').setAttribute('aria-pressed',S.hc?'true':'false')};
function acctBtn(){const b=$('#bAcct');if(!b||!window.PKAUTH)return;const u=window.PKAUTH.current();b.hidden=false;b.classList.add('ico');b.setAttribute('aria-label',u?'Mon compte':'Se connecter');b.title=u?'Mon compte':'Se connecter';b.innerHTML=u?`<span class="amd">${medal(lvl(S.xp||0),true,22)}</span>`:`<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>`;b.setAttribute('aria-label',u?'Mon compte Posologik ('+u.email+')':'Se connecter ou créer mon compte Posologik');if(u)setTimeout(askPseudo,400)}
$('#bAcct').onclick=()=>authView();
document.querySelectorAll('.gohome').forEach(el=>{el.onclick=()=>{$('#menu').hidden=true;home()};el.onkeydown=e=>{if(e.key=='Enter'||e.key==' '){e.preventDefault();home()}}});
$('#bMenu').onclick=()=>{const m=$('#menu'),o=m.hidden;m.hidden=!o;$('#bMenu').setAttribute('aria-expanded',o)};
/* Clavier : Échap ferme le menu ou la fenêtre ouverte, Tab reste dans la fenêtre */
document.addEventListener('keydown',e=>{if(e.defaultPrevented||e.key!='Escape'&&e.key!='Tab')return;const w=[...document.querySelectorAll('.psm')].pop();
 if(!w){const m=$('#menu');if(e.key=='Escape'&&!m.hidden){m.hidden=true;$('#bMenu').setAttribute('aria-expanded',false);$('#bMenu').focus()}return}
 if(e.key=='Escape'){const l=w.querySelector('#psLater');if(l)l.click();return}
 const f=[...w.querySelectorAll('a[href],button,input,textarea')].filter(x=>!x.disabled&&x.offsetParent),a=f[0],z=f[f.length-1],c=document.activeElement;if(!a)return;
 if(!w.contains(c)||(e.shiftKey?c==a:c==z)){e.preventDefault();(e.shiftKey?z:a).focus()}});
document.addEventListener('click',ev=>{const m=$('#menu');if(!m.hidden&&!m.contains(ev.target)&&ev.target.id!='bMenu'){m.hidden=true;$('#bMenu').setAttribute('aria-expanded',false)}});
document.querySelectorAll('#menu [data-m]').forEach(b=>b.onclick=()=>{$('#menu').hidden=true;const k=b.dataset.m;if(k.startsWith('s:')){if(!document.getElementById(k.slice(2)))home();showAcc(k.slice(2))}else if(k=='med')medalsView();else if(k=='tro')trophiesView();else if(k=='err'){if(S.wrong.length)startErrors();else alertMsg('Aucune erreur pour le moment')}else if(k=='seen'){if((S.seen||[]).length)startSeen();else alertMsg('Aucune question vue pour le moment')}else if(k=='avis')avisView();else if(k=='legal')legalView();else if(k=='priv')location.href='/confidentialite.html';else if(k=='rank')rankView()});
/* Partager son score du jour */
const shareOk=()=>{const X=S.days[today()];return (run.mode=='daily'||run.mode=='review')&&!!(X&&X.done)};
function shareTxt(){const d=today(),X=S.days[d],st=streak();
 return `Posologik · ${fromN(d).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})}\n${(X.res||[]).map(v=>v?'🟩':'🟥').join('')} ${score(X.res)}/${(X.res||[]).length}${st>1?`\n🔥 ${st} jours d’affilée`:''}\nhttps://posologik.fr`}
async function shareScore(){const t=shareTxt();
 if(navigator.share){try{await navigator.share({text:t});tGot('share');return}catch(e){if(e&&e.name=='AbortError')return}}
 try{await navigator.clipboard.writeText(t);tGot('share');alertMsg('Score copié : collez-le dans un message.');return}catch(e){}
 const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();let ok=false;try{ok=document.execCommand('copy')}catch(e){}ta.remove();if(ok)tGot('share');alertMsg(ok?'Score copié : collez-le dans un message.':'Copie impossible sur cet appareil.')}

/* Inviter un ami : partage natif du lien du site (rien d'autre n'est envoyé) */
const SITE='https://posologik.fr';
async function copyOr(t,ok){try{await navigator.clipboard.writeText(t);alertMsg(ok);return}catch(e){}
 const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();let r=false;try{r=document.execCommand('copy')}catch(e){}ta.remove();alertMsg(r?ok:'Copie impossible sur cet appareil.')}
async function inviteFriend(){const text='Je révise le médicament avec Posologik : 5 questions par jour, gratuit, en 3 minutes. Viens me défier !';
 if(navigator.share){try{await navigator.share({title:'Posologik',text,url:SITE});return}catch(e){if(e&&e.name=='AbortError')return}}
 copyOr(text+'\n'+SITE,'Lien copié : collez-le dans un message.')}

/* Partager en story : image 1080x1920 dessinée dans le navigateur, rien n'est envoyé à un serveur */
function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
function capsule(c,x,y,len,ang,a,col){const h=len*.42;c.save();c.globalAlpha=a;c.translate(x,y);c.rotate(ang);rr(c,-len/2,-h/2,len,h,h/2);c.fillStyle='#fff';c.fill();
 c.save();rr(c,-len/2,-h/2,len,h,h/2);c.clip();c.fillStyle=col;c.fillRect(0,-h/2,len/2,h);c.restore();c.restore()}
function storyLogo(c,x,y,s){c.save();c.translate(x,y);c.scale(s/48,s/48);
 c.fillStyle='#fff';c.fill(new Path2D('M10 2h28a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8H18l-9 7v-7.3A8 8 0 0 1 2 32V10a8 8 0 0 1 8-8z'));
 c.translate(24,21);c.rotate(-40*Math.PI/180);c.translate(-24,-21);rr(c,10,15,28,12,6);c.fillStyle='#1557b0';c.fill();
 c.fillStyle='#34d399';c.fill(new Path2D('M24 15h8a6 6 0 0 1 0 12h-8z'));c.strokeStyle='#cfe0f7';c.lineWidth=2;c.lineCap='round';c.beginPath();c.moveTo(15,19.5);c.lineTo(20,19.5);c.stroke();c.restore()}
function wrapTxt(c,t,x,y,maxW,lh){const w=t.split(' ');let l='';for(const m of w){const tt=l?l+' '+m:m;if(c.measureText(tt).width>maxW&&l){c.fillText(l,x,y);y+=lh;l=m}else l=tt}if(l)c.fillText(l,x,y);return y+lh}
async function storyCanvas(){
 try{await Promise.all(['700 118px Lexend','600 40px Lexend','400 40px "Atkinson Hyperlegible"','700 40px "Atkinson Hyperlegible"'].map(f=>document.fonts.load(f)))}catch(e){}
 const W=1080,H=1920,cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');
 const LX='Lexend,system-ui,sans-serif',AT='"Atkinson Hyperlegible",system-ui,sans-serif',GR='#4ade80',NV='#0b2545';
 c.fillStyle=NV;c.fillRect(0,0,W,H);
 let g=c.createRadialGradient(918,154,0,918,154,900);g.addColorStop(0,'#1557b0');g.addColorStop(.6,'rgba(21,87,176,0)');c.fillStyle=g;c.fillRect(0,0,W,H);
 g=c.createRadialGradient(0,H,0,0,H,800);g.addColorStop(0,'rgba(14,159,110,.4)');g.addColorStop(.6,'rgba(14,159,110,0)');c.fillStyle=g;c.fillRect(0,0,W,H);
 [[950,520,150,.6,.16],[110,1840,130,-.5,.14],[1040,1690,90,-.9,.12],[860,80,80,.3,.1]].forEach(p=>capsule(c,p[0],p[1],p[2],p[3],p[4],'#34d399'));
 storyLogo(c,90,120,110);
 c.textBaseline='alphabetic';c.fillStyle='#fff';c.font=`700 64px ${LX}`;c.fillText('Poso',230,180);const pw=c.measureText('Poso').width;c.fillStyle=GR;c.fillText('logik',230+pw,180);
 c.fillStyle='#b9cbe4';c.font=`400 30px ${AT}`;c.fillText('Le bon conseil, à la bonne dose',232,226);
 const d=today(),X=S.days[d],done=!!(X&&X.done),res=done?(X.res||[]):[],st=streak(),tot=Object.values(S.days).filter(x=>x.done),
  good=tot.reduce((a,x)=>a+score(x.res),0),pct=tot.length?Math.round(good/(tot.length*5)*100):0,lv=lvl(S.xp||0);
 const tag=done?'DÉFI DU JOUR':'DÉFI POSOLOGIK';c.font=`700 46px ${LX}`;const tw=c.measureText(tag).width+80;rr(c,90,290,tw,82,41);c.fillStyle=GR;c.fill();c.fillStyle=NV;c.fillText(tag,130,348);
 c.fillStyle='#fff';c.font=`700 118px ${LX}`;c.fillText('Viens me',86,500);c.fillText('défier sur',86,622);c.fillStyle=GR;c.fillText('Posologik !',86,744);
 c.fillStyle='#dbe7f7';c.font=`400 44px ${AT}`;c.fillText(done?'Tu fais mieux que moi ?':'Tu tiens la cadence ?',90,830);
 /* carte blanche */
 const cy=894,ch=done?586:470;c.save();c.shadowColor='rgba(0,0,0,.45)';c.shadowBlur=70;c.shadowOffsetY=28;rr(c,90,cy,900,ch,40);c.fillStyle='#fff';c.fill();c.restore();
 c.fillStyle=NV;c.font=`700 42px ${LX}`;c.fillText(done?'Mon score du jour':'Ma progression',134,cy+80);
 const chip=done?fromN(d).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}):(tot.length+' jour'+(tot.length>1?'s':'')+' joué'+(tot.length>1?'s':''));
 c.font=`700 26px ${AT}`;const cw=c.measureText(chip).width+44;rr(c,946-cw,cy+40,cw,54,27);c.fillStyle='#e8f0fb';c.fill();c.fillStyle='#4a5d78';c.fillText(chip,968-cw,cy+76);
 let y=cy+130;
 if(done){const n=Math.max(res.length,5),sz=118,gap=24,x0=134;
  for(let i=0;i<n;i++){const v=res[i],x=x0+i*(sz+gap);rr(c,x,y,sz,sz,26);c.fillStyle=v===true?'#0e9f6e':v===false?'#c0262d':'#dbe3ee';c.fill();
   c.strokeStyle='#fff';c.lineWidth=12;c.lineCap='round';c.lineJoin='round';c.beginPath();
   if(v===true){c.moveTo(x+32,y+62);c.lineTo(x+52,y+82);c.lineTo(x+88,y+40)}else if(v===false){c.moveTo(x+38,y+38);c.lineTo(x+80,y+80);c.moveTo(x+80,y+38);c.lineTo(x+38,y+80)}c.stroke()}
  y+=sz+40;const sc=score(res),big=sc+'/'+res.length;c.fillStyle=sc==5?'#0e9f6e':NV;c.font=`700 110px ${LX}`;c.fillText(big,134,y+92);const bw=c.measureText(big).width;
  c.fillStyle='#4a5d78';c.font=`700 34px ${AT}`;c.fillText(sc==5?'Sans faute !':'À toi de faire mieux !',134+bw+36,y+64);y+=126}
 else{c.fillStyle=NV;c.font=`700 92px ${LX}`;c.fillText(pct+' %',134,y+90);c.fillStyle='#4a5d78';c.font=`400 34px ${AT}`;c.fillText('de bonnes réponses',134,y+140);y+=180}
 c.strokeStyle='#dbe3ee';c.lineWidth=3;c.beginPath();c.moveTo(134,y);c.lineTo(946,y);c.stroke();y+=30;
 const stat=(x,big,small,col)=>{c.fillStyle=col;c.font=`700 52px ${LX}`;c.fillText(big,x,y+58);c.fillStyle='#4a5d78';c.font=`400 30px ${AT}`;c.fillText(small,x,y+100)};
 stat(134,'🔥 '+st,st>1?'jours d’affilée':'jour d’affilée','#c2410c');stat(560,'🏅 Niv. '+(lv+1),LV[lv][1],'#1557b0');
 /* bas */
 const by=cy+ch+86;c.fillStyle='#fff';c.font=`700 44px ${AT}`;
 const who=S.pseudo&&String(S.pseudo).slice(0,16);c.fillText(who?'Défi lancé par '+who:'5 questions par jour sur le médicament',90,by);
 c.fillStyle='#dbe7f7';c.font=`400 38px ${AT}`;const ey=wrapTxt(c,'Gratuit, sans pub, 3 minutes par jour.',90,by+62,900,50),uy=Math.max(1640,ey+20);
 c.font=`700 64px ${LX}`;const uw=c.measureText('posologik.fr').width+110;rr(c,(W-uw)/2,uy,uw,112,56);c.fillStyle=GR;c.fill();c.fillStyle=NV;c.textAlign='center';c.fillText('posologik.fr',W/2,uy+78);c.textAlign='left';
 return cv}
async function shareStory(){const btns=document.querySelectorAll('[data-a="story"]');btns.forEach(b=>b.disabled=true);
 let blob,url;try{const cv=await storyCanvas();blob=await new Promise(r=>cv.toBlob(r,'image/png'));url=cv.toDataURL('image/png')}catch(e){alertMsg('Image impossible à créer sur cet appareil.');btns.forEach(b=>b.disabled=false);return}
 btns.forEach(b=>b.disabled=false);
 const file=new File([blob],'posologik-defi.png',{type:'image/png'}),canF=!!(navigator.canShare&&navigator.canShare({files:[file]}));
 const w=document.createElement('div');w.className='psm stm';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Ta story est prête');
 w.innerHTML=`<div class="card"><h2 style="margin:0 0 4px">📸 Ta story est prête</h2><p class="mut sm" style="margin:0 0 10px">${canF?'Touchez « Partager l’image » puis choisissez Instagram, Snapchat, WhatsApp…':'Enregistrez l’image, puis ajoutez-la à votre story depuis votre galerie.'}</p><img class="stimg" alt="Aperçu de la story : Viens me défier sur Posologik" src="${url}"><div class="row">${canF?'<button class="btn" id="stSh">📤 Partager l’image</button>':''}<a class="btn${canF?' alt':''}" id="stDl" href="${url}" download="posologik-defi.png">⬇️ Enregistrer l’image</a></div><button class="btn alt" id="stX">Fermer</button></div>`;
 document.body.appendChild(w);const close=()=>w.remove();
 $('#stX').onclick=close;w.onclick=e=>{if(e.target===w)close()};w.onkeydown=e=>{if(e.key=='Escape')close()};
 const sb=$('#stSh');if(sb)sb.onclick=async()=>{try{await navigator.share({files:[file],title:'Posologik',text:'Viens me défier sur Posologik ! '+SITE})}catch(e){}};
 setTimeout(()=>{const f=sb||$('#stDl');if(f)f.focus()},50)}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-a="invite"],[data-a="story"],[data-m="invite"]');if(!b)return;
 if(b.dataset.m=='invite'){$('#menu').hidden=true;$('#bMenu').setAttribute('aria-expanded',false)}
 if(b.dataset.a=='story')shareStory();else inviteFriend()});

/* Installer Posologik sur l'écran d'accueil */
let INST=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();INST=e;if(document.getElementById('acc-wk'))try{home()}catch(x){}});
window.addEventListener('appinstalled',()=>{INST=null;S.noInst=1;save()});
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const iosSafari=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)&&!/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
function instCard(done){if(!done||S.noInst||standalone()||!(INST||iosSafari()))return '';
 return `<div class="card instc"><b>📲 Posologik sur votre écran d’accueil</b><p class="mut sm" style="margin:4px 0 8px">${INST?'Retrouvez votre quiz du jour en un geste, comme une application, même sans réseau.':'Dans Safari, touchez <b>Partager</b> puis <b>Sur l’écran d’accueil</b> : votre quiz du jour sera à portée de doigt, même sans réseau.'}</p><div class="row">${INST?'<button class="btn" data-i="go">Ajouter à l’écran d’accueil</button>':''}<button class="btn alt" data-i="no">${INST?'Plus tard':'Compris'}</button></div></div>`}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-i]');if(!b)return;
 if(b.dataset.i=='go'&&INST){INST.prompt();try{const r=await INST.userChoice;if(r&&r.outcome=='accepted')S.noInst=1}catch(x){}INST=null}else S.noInst=1;save();home()});
if('serviceWorker' in navigator&&location.protocol=='https:')window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));

/* Immunité : affichage */
function imShields(n){return [0,1].map(i=>`<span class="ims${i<n?' on':''}" aria-hidden="true">🛡️</span>`).join('')}
function imReveal(){return `<div class="card imc imnew"><b>🤫 Récompense secrète débloquée !</b><p style="margin:6px 0">${imShields((S.im&&S.im.n)||0)}</p><p class="sm" style="margin:0">Une semaine parfaite vous offre une <b>immunité</b> : si vous manquez un jour, elle protégera votre 🔥 série. Retrouvez-la dans <b>Trophées et grades</b>.</p></div>`}
function imSection(){const im=S.im;if(!im||!(im.won||[]).length)return '';const n=im.n||0,sv=(im.saved||[]).length;
 return `<h2>🤫 Récompense secrète</h2><div class="card imc"><p style="margin:0 0 6px">${imShields(n)}</p><b>${n} immunité${n>1?'s':''} en réserve sur ${IM_MAX}</b>
 <p class="mut sm" style="margin:6px 0">Une immunité protège votre 🔥 série si vous manquez un jour : elle s’utilise toute seule. Elle se gagne en réussissant toutes les questions du quiz du jour, chaque jour du lundi au dimanche. Une seule par mois, deux en réserve au maximum.</p>
 <p class="sm" style="margin:0">${im.won.length} gagnée${im.won.length>1?'s':''}${sv?` · ${sv} jour${sv>1?'s':''} de série sauvé${sv>1?'s':''}`:''}</p></div>`}
function alertMsg(t){const p=document.createElement('div');p.className='toast';p.textContent=t;document.body.appendChild(p);setTimeout(()=>p.remove(),2200)}
document.querySelectorAll('#segSize button').forEach(b=>b.onclick=()=>{S.size=+b.dataset.s;save();applyA()});
$('#bHc').onclick=()=>{S.hc=S.hc?0:1;save();applyA()};
applyA();

/* Trophées : succès à débloquer (bronze, argent, or, platine) et trophées cachés (easter eggs).
   S.tr = {id: date de déblocage}. La rareté affichée est une estimation (r = % de joueurs). */
const TCOND_X={};
const TR=[
 ['premier','b','💊','Première dose','Terminer son premier quiz du jour.',92],
 ['p5','b','✅','Sans faute','Obtenir 5/5 au quiz du jour.',55],
 ['bonus','b','⭐','Étoile filante','Réussir une question bonus.',70],
 ['flash','b','⚡','Flash info','Réussir une question de l’Actu-Flash.',48],
 ['compte','b','👤','Bienvenue au comptoir','Créer son compte Posologik et s’y connecter.',35],
 ['pseudo','b','😎','Qui suis-je ?','Choisir son pseudo.',28],
 ['signal','b','🚩','Lanceur d’alerte','Signaler une erreur dans une question.',6],
 ['avis','b','💬','Votre avis compte','Donner son avis sur Posologik.',9],
 ['share','b','📤','Bouche-à-oreille','Partager son score du jour.',14],
 ['s3','b','🔥','Trois jours de suite','Tenir une série de 3 jours.',40],
 ['second','b','🔁','Deuxième chance','Réussir une question ratée auparavant.',33],
 ['s7','a','🔥','Une semaine au comptoir','Tenir une série de 7 jours.',18],
 ['semc','a','📅','Semaine complète','Jouer le quiz du jour du lundi au dimanche.',15],
 ['p10','a','🎯','Dix sans faute','Obtenir 5/5 au quiz du jour 10 fois.',9],
 ['b10','a','🌟','Collectionneur de bonus','Réussir 10 questions bonus.',16],
 ['tout','a','🧭','Touche-à-tout','Répondre à au moins une question de chaque thème.',12],
 ['alch','a','⚗️','Alchimiste','Atteindre le niveau 4.',21],
 ['v100','a','📚','Centurion','Voir 100 questions différentes.',17],
 ['rase','a','🧹','Table rase','Vider sa liste d’erreurs après en avoir accumulé 10.',4],
 ['s30','o','🔥','Pilier de l’officine','Tenir une série de 30 jours.',3.5],
 ['s365','o','☀️','Une année au comptoir','Tenir une série de 365 jours.',.1],
 ['quid','o','📖','Vous êtes le Quid ?','Répondre à toutes les questions de Posologik.',.05],
 ['sempar','o','💯','Semaine parfaite','Réussir toutes les questions du quiz du jour, du lundi au dimanche.',2.1],
 ['spec','o','🎓','Spécialiste','Maîtriser à 100 % un thème d’au moins 10 questions.',3],
 ['gard','o','🐍','Gardien des poisons','Atteindre le niveau 8.',1.8],
 ['v300','o','🦉','Encyclopédie vivante','Voir 300 questions différentes.',1.2],
 ['podium','o','🏆','Sur le podium','Apparaître dans le top 5 du classement.',2.5],
 ['plat','p','👑','Maître du comptoir','Obtenir tous les trophées bronze, argent, or et exploration, dont la série de 365 jours et le Quid.',.3],
 ['x_semaine','b','📅','Coup d’œil','Ouvrir « Ma semaine ».',60,0,1],
 ['x_revue','b','🧐','Correction','Revoir les réponses du quiz du jour.',45,0,1],
 ['x_actu','b','📰','Revue de presse','Ouvrir « L’actu médicament ».',38,0,1],
 ['x_theme','b','🎯','Entraînement libre','S’entraîner sur un thème.',30,0,1],
 ['x_rejoue','b','⏪','Retour vers le passé','Rejouer un jour déjà joué de la semaine.',18,0,1],
 ['x_rank','b','👀','Spectateur','Consulter le classement.',42,0,1],
 ['x_med','b','🎖️','Vitrine','Ouvrir la page Trophées et grades.',50,0,1],
 ['x_social','b','📱','Abonné ?','Passer voir Posologik sur Instagram ou TikTok.',12,0,1],
 ['x_apropos','b','💡','Curieux','Lire la page « À propos de Posologik ».',10,0,1],
 ['x_legal','b','⚖️','Petits caractères','Lire les mentions légales.',5,0,1],
 ['explo','a','🧭','Explorateur','Débloquer tous les trophées d’exploration.',3,0,1],
 ['logo','b','🌀','Pilule magique','Toucher 7 fois de suite le logo Posologik.',4,1],
 ['konami','o','🕹️','Rétro-pharmacien','Taper le code Konami : ↑ ↑ ↓ ↓ ← → ← → B A.',.8,1],
 ['placebo','b','🍬','Placebo','Obtenir 0/5 au quiz du jour. Ça arrive aux meilleurs !',7,1],
 ['nuit','a','🦇','Oiseau de nuit','Finir le quiz du jour entre minuit et 5 h.',5,1],
 ['tot','a','🐓','Lève-tôt','Finir le quiz du jour entre 5 h et 7 h.',6,1],
 ['garde','o','🎄','Pharmacie de garde','Finir le quiz du jour un 25 décembre ou un 1er janvier.',3,1],
 ['gong','a','🛡️','Sauvé par le gong','Voir une immunité protéger sa série.',2,1],
 ['retour','b','🧳','Le retour du patient','Revenir jouer après 7 jours d’absence ou plus.',11,1],
 ['loupe','a','🔎','Loupe du pharmacien','Essayer les 3 tailles de texte et le contraste élevé.',1.5,1]
].map(([id,t,ic,n,d,r,h,e])=>({id,t,ic,n,d,r,h:!!h,e:!!e}));
const XK=TR.filter(x=>x.e&&x.id.startsWith('x_')).map(x=>x.id.slice(2));
function visit(k){S.vis=S.vis||{};if(!S.vis[k]){S.vis[k]=1;save()}}
XK.forEach(k=>TCOND_X['x_'+k]=()=>!!(S.vis&&S.vis[k]));
const TRB={};TR.forEach(x=>TRB[x.id]=x);
const TT={b:['Bronze','#f0b27a','#a85a24'],a:['Argent','#f4f7fa','#8f9cab'],o:['Or','#ffe07a','#c99412'],p:['Platine','#eaf6ff','#6f9fc4']};
const rarL=r=>r>=50?'Commun':r>=20?'Peu commun':r>=5?'Rare':r>=1?'Très rare':'Ultra rare';
const rarP=r=>(r<1?String(r).replace('.',','):Math.round(r))+' %';
function cup(x,on,sz){sz=sz||48;const [,a,b]=TT[x.t],g='tg'+x.t+(on?'':'f');
 return `<svg class="cup${on?'':' off'}" width="${sz}" height="${sz}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${on?a:'#d5dbe3'}"/><stop offset="1" stop-color="${on?b:'#8b97a6'}"/></linearGradient></defs><path d="M17 12H8v5c0 7 5 12 12 12M47 12h9v5c0 7-5 12-12 12" fill="none" stroke="url(#${g})" stroke-width="4"/><path d="M15 6h34v13c0 11-7 19-17 19S15 30 15 19z" fill="url(#${g})" stroke="${on?b:'#8b97a6'}" stroke-width="2"/><rect x="28" y="37" width="8" height="10" fill="${on?b:'#8b97a6'}"/><rect x="18" y="47" width="28" height="10" rx="3" fill="url(#${g})" stroke="${on?b:'#8b97a6'}" stroke-width="2"/><text x="32" y="27" text-anchor="middle" font-size="15">${on?x.ic:x.h?'❔':'🔒'}</text></svg>`}
/* Calculs sur la progression */
const doneDays=()=>Object.keys(S.days||{}).map(Number).filter(d=>S.days[d]&&S.days[d].done).sort((a,b)=>a-b);
function bestStreak(){const ds=[...new Set(doneDays().concat((S.im&&S.im.saved)||[]))].sort((a,b)=>a-b);let best=0,cur=0,prev=null;ds.forEach(d=>{cur=prev!==null&&d==prev+1?cur+1:1;best=Math.max(best,cur);prev=d});return best}
const weekAll=f=>doneDays().some(d=>wIdx(d)==0&&[0,1,2,3,4,5,6].every(i=>f(d+i)));
function themeStats(){const sn=new Set(S.seen||[]),wr=new Set(S.wrong||[]);return CATS.map(c=>{const qs=ALL.filter(q=>q.c==c);return {n:qs.length,vu:qs.filter(q=>sn.has(q.id)).length,ok:qs.filter(q=>sn.has(q.id)&&!wr.has(q.id)).length}})}
const TCOND={
 premier:()=>doneDays().length>0,
 p5:()=>doneDays().some(perfectDay),
 bonus:()=>Object.values(S.days||{}).some(D=>D&&D.bonus===true),
 flash:()=>{const sn=new Set(S.seen||[]),wr=new Set(S.wrong||[]);return Object.values((DATA&&DATA.flash)||{}).some(id=>sn.has(id)&&!wr.has(id))},
 compte:()=>isLog(),
 pseudo:()=>!!S.pseudo,
 signal:()=>(S.flags||[]).length>0,
 avis:()=>(S.avis||[]).length>0,
 s3:()=>bestStreak()>=3,s7:()=>bestStreak()>=7,s30:()=>bestStreak()>=30,s365:()=>bestStreak()>=365,
 semc:()=>weekAll(d=>S.days[d]&&S.days[d].done),
 sempar:()=>weekAll(perfectDay),
 p10:()=>doneDays().filter(perfectDay).length>=10,
 b10:()=>Object.values(S.days||{}).filter(D=>D&&D.bonus===true).length>=10,
 tout:()=>CATS.length>0&&themeStats().every(t=>t.vu>0),
 spec:()=>themeStats().some(t=>t.n>=10&&t.ok==t.n),
 alch:()=>lvl(S.xp||0)>=3,gard:()=>lvl(S.xp||0)>=7,
 v100:()=>(S.seen||[]).length>=100,quid:()=>{const sn=new Set(S.seen||[]);return ALL.length>0&&ALL.every(q=>sn.has(q.id))},v300:()=>(S.seen||[]).length>=300,
 rase:()=>(S.wmax||0)>=10&&!(S.wrong||[]).length,
 placebo:()=>doneDays().some(d=>(S.days[d].res||[]).length&&!score(S.days[d].res)),
 garde:()=>doneDays().some(d=>{const s=iso(d).slice(5);return s=='12-25'||s=='01-01'}),
 gong:()=>!!(S.im&&(S.im.saved||[]).length),
 retour:()=>{const ds=doneDays();return ds.some((d,i)=>i&&d-ds[i-1]>=8)},
 loupe:()=>((S.tlx||0)&15)==15,
explo:()=>XK.every(k=>S.vis&&S.vis[k]),
 plat:()=>TR.every(x=>x.h||x.t=='p'||(S.tr&&S.tr[x.id]))
};
let TQ=[],TBUSY=false;
function tWin(id){if(!TRB[id]||(S.tr&&S.tr[id]))return false;S.tr=S.tr||{};S.tr[id]=Date.now();TQ.push(id);return true}
function tCheck(){if(!DATA||TBUSY)return;TBUSY=true;try{
 S.wmax=Math.max(S.wmax||0,(S.wrong||[]).length);S.tr=S.tr||{};
 const n0=TQ.length;TR.forEach(x=>{const C=TCOND[x.id]||TCOND_X[x.id];if(x.id!='plat'&&C&&!S.tr[x.id]){try{if(C())tWin(x.id)}catch(e){}}});
 if(!S.tr.plat&&TCOND.plat())tWin('plat');
 if(TQ.length>n0){save();const bt=$('#bTro');if(bt)bt.textContent='🎖️ Trophées et grades · '+tCount()+'/'+TR.length+' trophées'}}finally{TBUSY=false}tShow()}
const tGot=id=>{const r=tWin(id);if(r){if(TRB.plat&&!S.tr.plat&&TCOND.plat())tWin('plat');save();tShow()}return r};
/* Bandeau « Trophée débloqué » : un par trophée, ou un résumé s'il y en a beaucoup d'un coup */
let TSHOW=false;
function tShow(){if(TSHOW||!TQ.length)return;let html,len=3600;
 if(TQ.length>3){const n=TQ.length,best=TQ.map(i=>TRB[i]).sort((a,b)=>'poab'.indexOf(a.t)-'poab'.indexOf(b.t))[0];TQ=[];html=`${cup(best,true,40)}<span><small>🏆 ${n} trophées débloqués</small><b>Dont « ${esc(best.n)} »</b><span>Retrouvez-les dans Trophées et grades</span></span>`;len=4600}
 else{const x=TRB[TQ.shift()];html=`${cup(x,true,40)}<span><small>🏆 Trophée débloqué${x.h?' · caché':''}</small><b>${esc(x.n)}</b><span>${TT[x.t][0]} · ${rarL(x.r)}</span></span>`;if(x.t=='p')pillRain()}
 TSHOW=true;const el=document.createElement('button');el.className='trt';el.setAttribute('aria-live','polite');el.innerHTML=html;el.onclick=()=>{el.remove();trophiesView()};document.body.appendChild(el);
 setTimeout(()=>{el.classList.add('out');setTimeout(()=>{el.remove();TSHOW=false;tShow()},350)},len)}
function pillRain(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const box=document.createElement('div');box.className='prain';box.setAttribute('aria-hidden','true');
 for(let i=0;i<28;i++){const s=document.createElement('span');s.textContent=['💊','💊','🏆','⭐','💚'][i%5];s.style.left=Math.random()*100+'%';s.style.animationDelay=(Math.random()*1.2)+'s';s.style.fontSize=(18+Math.random()*18)+'px';box.appendChild(s)}
 document.body.appendChild(box);setTimeout(()=>box.remove(),3600)}
const tCount=()=>TR.filter(x=>S.tr&&S.tr[x.id]).length;
function trophiesView(){window.scrollTo(0,0);S.vis=S.vis||{};if(!S.vis.med){S.vis.med=1;save()}tCheck();const got=x=>!!(S.tr&&S.tr[x.id]),n=tCount(),p=Math.round(n*100/TR.length);
 const item=x=>{const on=got(x),sec=x.h&&!on;return `<div class="tri${on?' on':''} t-${x.t}">${cup(x,on,52)}<div><b>${sec?'Trophée caché':esc(x.n)}</b><p class="sm">${sec?'??? Continuez à explorer Posologik pour le découvrir.':esc(x.d)}</p><p class="sm mut">${TT[x.t][0]} · ${rarL(x.r)} · ${rarP(x.r)} des joueurs (estimation)${on?' · obtenu le '+new Date(S.tr[x.id]).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}):''}</p></div></div>`};
 const sect=(ti,xs)=>xs.length?`<details class="acc tra"><summary><span>${ti} <span class="mut sm">${xs.filter(got).length}/${xs.length}</span></span></summary><div class="trl">${xs.map(item).join('')}</div></details>`:'';
 const vis=t=>TR.filter(x=>!x.h&&!x.e&&x.t==t),hid=TR.filter(x=>x.h),exp=TR.filter(x=>x.e),lv=lvl(S.xp||0),nx=LV[lv+1];
 app.innerHTML=`<p><button class="btn alt sm2" id="tb">← Accueil</button></p><h1>🎖️ Trophées et grades</h1>
 <div class="card trs"><div class="xph"><span class="xmd">${medal(lv,true,40)}</span><span class="xpb">Niv. ${lv+1}</span><b>${esc(LV[lv][1])}</b><span class="mut sm" style="margin-left:auto">${S.xp||0} XP</span></div><p class="mut sm" style="margin:8px 0 0">${nx?`Encore ${nx[0]-(S.xp||0)} XP pour devenir <b>${esc(nx[1])}</b>.`:'Grade maximum atteint : bravo !'} 1 XP par nouvelle bonne réponse.</p></div>
 <div class="card trs"><b>${n} trophée${n>1?'s':''} sur ${TR.length}</b><span class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" aria-label="Trophées obtenus"><i style="width:${p}%"></i></span>
 <p class="sm" style="margin:8px 0 0">${['p','o','a','b'].map(t=>{const xs=TR.filter(x=>x.t==t);return `<span class="trc t-${t}">${TT[t][0]} ${xs.filter(got).length}/${xs.length}</span>`}).join(' ')}</p>
 <p class="mut sm" style="margin:8px 0 0">Certains trophées sont cachés : à vous de trouver comment les débloquer. ${isLog()?'Vos trophées vous suivent sur tous vos appareils.':'Créez un compte gratuit pour les garder sur tous vos appareils.'}</p></div>
 ${sect('👑 Platine',vis('p'))}${sect('🥇 Or',vis('o'))}${sect('🥈 Argent',vis('a'))}${sect('🥉 Bronze',vis('b'))}${sect('🧭 Explorer le site',exp)}${sect('🤫 Trophées cachés',hid)}
 <details class="acc tra"><summary><span>🏅 Mes grades <span class="mut sm">${lv+1}/${LV.length}</span></span></summary><p class="mut sm" style="margin:10px 0 0">Chaque grade se gagne avec l’XP des bonnes réponses.</p>${medalGrid()}</details>${imSection()}${soutienTrophee()}`;
 $('#tb').onclick=home}
document.addEventListener('click',e=>{const l=e.target.closest&&e.target.closest('a[href]');if(!l)return;const h=l.getAttribute('href')||'';if(/instagram\.com|tiktok\.com/.test(h))visit('social');else if(/a-propos\.html/.test(h))visit('apropos');else if(/mentions-legales\.html/.test(h))visit('legal')},true);
/* Easter eggs : 7 touches sur le logo, code Konami */
{let taps=0,last=0;const lg=$('.top .logo');if(lg)lg.addEventListener('click',()=>{const t=Date.now();taps=t-last<1200?taps+1:1;last=t;if(taps>=7){taps=0;lg.classList.remove('spin');void lg.getBBox();lg.classList.add('spin');if(DATA)tGot('logo')}})}
{const K=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];let k=0;
 document.addEventListener('keydown',e=>{const t=e.target;if(t&&/INPUT|TEXTAREA|SELECT/.test(t.tagName))return;const key=e.key.length==1?e.key.toLowerCase():e.key;k=key==K[k]?k+1:key==K[0]?1:0;if(k==K.length){k=0;pillRain();if(DATA)tGot('konami')}})}

/* Chargement des questions de la semaine, puis connexion (facultative) pour les errata */
/* Sur téléphone, le réseau peut rester bloqué sans jamais répondre : on abandonne au bout de 15 s,
   on réessaie une fois, puis on propose un bouton plutôt que de laisser la page charger dans le vide. */
const getJSON=(u,ms)=>{const c=typeof AbortController=='function'?new AbortController():null,t=setTimeout(()=>{if(c)c.abort()},ms);
 return fetch(u,{cache:'no-cache',signal:c?c.signal:undefined}).then(r=>{clearTimeout(t);if(!r.ok)throw Error(r.status);return r.json()},e=>{clearTimeout(t);throw e})};
const loadFail=(title,msg)=>{window.PK_LOADED=true;app.innerHTML=`<h1>${title}</h1><p class="mut">${msg}</p><button class="btn" id="reload">Réessayer</button>`;$('#reload').onclick=()=>location.reload()};
const loadQ=()=>getJSON('questions.json',15000).catch(()=>getJSON('questions.json',20000));
Promise.all([loadQ(),getJSON('flash.json',10000).catch(()=>({items:[]}))]).then(([j,fj])=>{
 window.PK_LOADED=true;DATA=j;ALL=j.questions||[];DATA.flash={};(fj&&fj.items||[]).forEach(x=>{if(!x||!x.id||!x.date||!Array.isArray(x.o))return;x.c='Actualité';x.flash=true;if(!ALL.some(q=>q.id==x.id))ALL.push(x);DATA.flash[x.date]=x.id});BASE=ALL.slice();rebuild();imCheck();home();if(location.hash=='#themes'){history.replaceState(null,'',location.pathname);openAcc('acc-th')}
 /* Connexion lente ou bloquée : on n'attend pas plus de 4 s pour répondre à un lien d'entraînement. */
 if(location.hash)setTimeout(goLink,4000);
 /* Comptes : seulement une fois l'accueil réellement à l'écran */
 if(window.pkLoadFB)requestAnimationFrame(()=>setTimeout(()=>pkLoadFB(),100));
 if(window.claude&&claude.use)Promise.all([claude.use('db'),claude.use('user')]).then(async([db,us])=>{acctBtn();if(!db||!us)return;DB=db;try{db.collection('edits').onSnapshot(snap=>{const docs=(snap&&snap.docs)||(Array.isArray(snap)?snap:[]);const E={};docs.forEach(d=>{const v=typeof d.data=='function'?d.data():d;const id=d.id||(v&&v.id);if(id&&v)E[id]=v});EDITS=E;rebuild();refreshView()},()=>{})}catch(e){}
  try{UID=await us.id()}catch(e){refreshView();return}
  try{CANEDIT=!!(await us.canEdit())}catch(e){}
  await pullCloud();
  try{await sendFlags()}catch(e){}
  if(S.pseudo){claimPseudo(S.pseudo).then(r=>{if(r=='ok')pushRank();if(r=='pris'){S.pseudo='';save();try{sessionStorage.removeItem('psLater')}catch(e){}try{refreshView();askPseudo()}catch(e){}}})}
  if(CANEDIT)try{const snap=await db.collection('errata').get();const docs=(snap&&snap.docs)||(Array.isArray(snap)?snap:[]);const out=[];docs.forEach(d=>{const v=typeof d.data=='function'?d.data():d;(v&&v.items||[]).forEach(x=>out.push(Object.assign({uid:d.id},x)))});out.sort((a,b)=>String(a.t).localeCompare(String(b.t)));RECEIVED=out.filter((x,i)=>i==0||flagKey(x)!==flagKey(out[i-1]))}catch(e){}
  if(CANEDIT)try{const snap=await db.collection('avis').get();const docs=(snap&&snap.docs)||(Array.isArray(snap)?snap:[]);const out=[];docs.forEach(d=>{const v=typeof d.data=='function'?d.data():d;(v&&v.items||[]).forEach(x=>out.push(x))});out.sort((a,b)=>String(a.t).localeCompare(String(b.t)));AVIS=out}catch(e){}
  if($('#rsel'))rankView($('#rsel').value);else if(!run&&!$('#f_send'))home();
 }).catch(()=>{}).then(goLink);else goLink();
}).catch(e=>{if(window.PK_LOADED&&DATA){try{console.error(e)}catch(x){}loadFail('Oups, un souci d’affichage','Posologik n’a pas réussi à afficher la page. Réessayez : votre progression est conservée.')}
 else loadFail('Questions indisponibles','Le fichier des questions de la semaine n’a pas pu être chargé, la connexion semble lente ou coupée. Vérifiez votre réseau puis réessayez.')});

/* Soutien volontaire « Offrir un placebo » : un lien de paiement Stripe par nombre de boîtes, plus un montant libre.
   Sans liens, rien ne s'affiche. Après le paiement, Stripe renvoie vers /?merci=1 : simple remerciement, sans vérification. */
const SOUTIEN={1:'https://buy.stripe.com/bJe14n1uWbBoaxJdUw97G0e',2:'https://buy.stripe.com/9B63cv6PgfRE21ddUw97G02',3:'https://buy.stripe.com/3cIeVd4H8fRE8pB6s497G01',5:'https://buy.stripe.com/6oU00jflMcFsgW7aIk97G03',libre:'https://buy.stripe.com/7sY28r6PggVI35h2bO97G00'};
function soutienLigne(){return SOUTIEN?'<p class="soul">Le quiz du jour est gratuit et sans publicité.<br><button class="lk" data-soutien>💊 Offrir un placebo</button></p>':''}
function soutienTrophee(){return S.don?'<h2>💊 Trophée des soutiens</h2><div class="tri on t-o"><span style="font-size:36px;flex:none" aria-hidden="true">🏆</span><div><b>« Il est bien bon ! »</b><p class="sm">Merci d’avoir offert un placebo à Posologik : il va déjà mieux. Ce trophée est là pour la gloire : il ne compte ni dans l’XP, ni dans le classement.</p></div></div>':''}
function soutienBoite(html,label){const av=document.activeElement,w=document.createElement('div');w.className='psm';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label',label);w.innerHTML=`<div class="card sou">${html}</div>`;
 const close=()=>{w.remove();if(av&&av.isConnected)av.focus()};w.onclick=e=>{if(e.target===w||e.target.closest('[data-x]'))close()};
 w.onkeydown=e=>{if(e.key=='Escape')close();if(e.key=='Tab'){const f=[...w.querySelectorAll('a,button')],a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}};
 document.body.appendChild(w);const f=w.querySelector('a,button');if(f)f.focus()}
function soutienView(){const L=(k,ic,t,p)=>`<a href="${esc(SOUTIEN[k])}" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">${ic}</span><b>${t}</b><small>${p}</small></a>`;
 soutienBoite(`<div class="soi" aria-hidden="true">💊</div><h2>Offrir un placebo</h2>
 <p>Le quiz du jour est gratuit et sans publicité. S’il vous aide au comptoir, offrez-lui un placebo : aucun effet sur votre score, mais Posologik se sent tout de suite mieux. Merci !</p>
 <div class="sog">${L(1,'💊','1 boîte','2,18 €')}${L(2,'💊💊','2 boîtes','4,36 €')}${L(3,'💊💊💊','3 boîtes','6,54 €')}${L(5,'💊×5','La pharmacie','5 boîtes · 10,90 €')}</div>
 <a class="btn alt" href="${esc(SOUTIEN.libre)}" target="_blank" rel="noopener noreferrer">💊 × ? Montant de votre choix</a><button class="lk" data-x>Plus tard</button>
 <p class="mut sm">Clin d’œil seulement : ni médicament ni placebo n’est vendu. Paiement sécurisé par Stripe. Soutien volontaire, qui ne débloque aucun contenu, à part un trophée pour la gloire, et n’ouvre pas droit à une réduction d’impôt. <a href="/mentions-legales.html#soutien">En savoir plus</a></p>`,'Offrir un placebo')}
function soutienMerci(){S.don=S.don||new Date().toISOString();save();
 soutienBoite('<div class="soi" aria-hidden="true">🏆</div><h2>« Il est bien bon ! »</h2><p>Merci pour votre soutien. Votre trophée vous attend tout en bas de « Trophées et grades ».</p><button class="btn" data-x>Retour au quiz</button>','Merci pour votre soutien')}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-soutien]');if(!b)return;$('#menu').hidden=true;$('#bMenu').setAttribute('aria-expanded',false);soutienView()});
if(SOUTIEN){$('#miSoutien').hidden=false;if(new URLSearchParams(location.search).has('merci')){history.replaceState(null,'',location.pathname);soutienMerci()}}
}
