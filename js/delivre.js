/* « Je délivre ? » : cas oui/non sur les ordonnances (sécurisée, exception, hospitalière, spécialistes) et listes complètes.
   Les cas sont fabriqués à partir des règles officielles de delivrance.json, écrit par scripts/delivrance.py.
   app.js ouvre l'écran avec PKDELIVRE.ouvrir(app, liste, retour). */
const PKDELIVRE=(()=>{
const min=s=>s.charAt(0).toLowerCase()+s.slice(1),maj=s=>s.charAt(0).toUpperCase()+s.slice(1);
const et=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' ou '+l[l.length-1];
const tri=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
/* La règle complète d'un médicament, en phrases. */
function regle(e){const t=e.t,o=[],sp=e.spe?` (${et(e.spe)})`:'',v=e.valide?`, valable ${e.valide} mois`:'';
if(t.includes('exception'))o.push('Ordonnance d’exception à 4 volets pour être remboursé');
if(t.includes('stupefiant'))o.push('Stupéfiant : ordonnance sécurisée ou numérique');else if(t.includes('securisee'))o.push('Ordonnance sécurisée ou numérique');
if(t.includes('pih'))o.push('Prescription initiale hospitalière'+v+sp);
if(t.includes('ph'))o.push('Prescription hospitalière'+sp);
if(t.includes('pis'))o.push('Prescription initiale réservée '+(e.csapa?'aux médecins de CSAPA ou hospitaliers':'à certains spécialistes')+v+sp);
if(t.includes('ps'))o.push('Prescription réservée à certains spécialistes'+sp);
if(e.ren)o.push('Renouvellement réservé aux spécialistes ('+et(e.ren)+')');
if(e.duree)o.push('Durée maximale de prescription : '+e.duree);
if(e.frac)o.push(`Délivrance par ${e.frac} jours, sauf mention contraire du prescripteur`);
if(e.docs)o.push('À vérifier : '+e.docs.join(', '));
if(t.includes('surveillance'))o.push('Surveillance particulière pendant le traitement');
return o.length?o:['Aucune condition particulière']}
/* Tous les cas possibles pour un médicament. */
function casDe(e){if(e.hop||e.doute)return[];
const t=e.t,S=t.includes('securisee'),E=t.includes('exception'),I=t.includes('pih')||t.includes('pis'),H=t.includes('pih')||t.includes('ph'),R=I||t.includes('ph')||t.includes('ps');
if(!S&&!E&&!R&&t.length)return[];
const court=e.ex.replace(/,\s*(solution|poudre|suspension).*injectable.*/,' injectable').replace(/, (?=\S)/,' en ').replace('Methadone Ap-hp','Méthadone AP-HP');
const x0=court+(tri(court).includes(tri(e.m).slice(0,6))?'':` (${e.m})`),x=(/^[aeiouyh]/.test(tri(x0))?'d’':'de ')+x0;
const pour=e.femme?' pour une femme de 28 ans':'',tp=E?' Le tiers payant est demandé.':'';
const sp=(e.spe||[]).filter(s=>s!=='médecine interne')[0]||(e.spe||[])[0],bon=H?'un médecin hospitalier'+(sp?` (${sp})`:''):e.csapa?'un médecin de CSAPA':R?(sp?`un spécialiste (${sp})`:'un médecin spécialiste'):'un médecin généraliste';
const gen='un médecin généraliste de ville'+(e.geronto?', sans capacité de gérontologie':''),sup=S?'sécurisée':E?'d’exception (4 volets)':'classique',faut=S?'une ordonnance sécurisée ou numérique':'une ordonnance d’exception à 4 volets';
const dd=(e.docs||[]).join(' et '),docs=dd?` Vous avez aussi ${dd}.`:'',par=H?'à l’hôpital':e.csapa?'en CSAPA ou à l’hôpital':'par un spécialiste',o=[];
const add=(ordo,q,ans,f,w,tip)=>o.push({m:e.m,t,ordo,q,ans,faut:f,w,tip,s:e.u.includes('meddispar')?'Meddispar':'Base de données publique des médicaments',u:e.u,r:regle(e)});
const dit=(ordo,qui)=>`On vous présente une ordonnance ${ordo} ${x}${pour}, signée par ${qui}.`;
if(!S&&!E&&!R){add('classique',dit('classique',bon),true,'une ordonnance classique','Ce médicament n’est ni un médicament d’exception, ni soumis à l’ordonnance sécurisée. Aucun spécialiste n’est imposé.','Contrôlez comme toujours la dose, la durée et les interactions.');return o}
const ok=S?'L’ordonnance sécurisée est bien là':E?'Les 4 volets sont bien là':'';
if(S||E)add('classique',dit('classique',bon)+docs+tp,false,faut,S?(t.includes('stupefiant')?'C’est un stupéfiant : une ordonnance classique ne suffit pas.':'Ce médicament suit une partie des règles des stupéfiants : une ordonnance classique ne suffit pas.'):'C’est un médicament d’exception. Sans les 4 volets, l’Assurance maladie ne le rembourse pas.',S?'Appelez le prescripteur pour obtenir la bonne ordonnance.':'Appelez le prescripteur. La règle porte sur le remboursement : expliquez-le au patient.');
if(R)add(sup,dit(sup,gen)+(I?` C’est un premier traitement, jamais prescrit ${par}.`:'')+docs+tp,false,I?`une première ordonnance faite ${par}`:H?'une ordonnance faite à l’hôpital':'une ordonnance d’un spécialiste autorisé',I?`La première prescription doit être faite ${par}. Un généraliste de ville ne peut pas commencer ce traitement.`:H?'Un médecin de ville ne peut pas prescrire ce médicament.':'Un généraliste ne peut pas prescrire ce médicament.','Appelez le prescripteur et orientez le patient vers le bon service ou le bon spécialiste.');
if(dd)add(sup,dit(sup,bon)+` On ne vous présente rien d’autre.`+tp,false,'l’ordonnance, avec '+dd,'Le prescripteur est le bon, mais il manque un élément obligatoire : '+dd+'.','Appelez le prescripteur avant toute délivrance.');
add(sup,dit(sup,bon)+docs+tp,true,S||E?faut+(R?`, faite ${par}`:''):H?'une ordonnance faite à l’hôpital':'une ordonnance d’un spécialiste',[ok,R?'le prescripteur est autorisé':''].filter(Boolean).map((a,i)=>i?a:maj(a)).join(' et ')+'. La délivrance est possible.',dd?'Vérifiez '+dd+' avant chaque délivrance.':'Contrôlez aussi la durée, la dose et la date de l’ordonnance.');
if(I&&(e.ren||e.rl||!e.spe)){const re=n=>`On vous présente un renouvellement ${x}${pour}, sur ordonnance ${sup}, signé par ${gen}. La première ordonnance, faite ${par} il y a ${n} mois, est jointe.${docs}${tp}`,an=e.valide===12?'1 an':e.valide+' mois';
if(e.ren)add(sup,re(e.valide===3?1:2),false,'un renouvellement signé par un spécialiste','Ici, même le renouvellement est réservé aux spécialistes : '+et(e.ren)+'.','Contactez le service ou le spécialiste qui suit le patient.');
else{add(sup,re(e.valide===3?1:e.valide===6?3:4),true,`la première ordonnance faite ${par}, puis un renouvellement possible en ville`,'Un médecin de ville peut renouveler'+(e.valide?` tant que la première ordonnance a moins de ${an}.`:' ce traitement.'),'Demandez à voir la première ordonnance à chaque renouvellement.');
if(e.valide)add(sup,re(e.valide+2),false,`une nouvelle ordonnance faite ${par}`,`La première ordonnance n’est valable que ${an}. Il faut retourner consulter ${par}.`,'Anticipez : rappelez au patient la date du prochain rendez-vous.')}}
return o}
const CATS=[['tout','Tout mélanger',()=>1],['securisee','Ordonnance sécurisée',e=>e.t.includes('securisee')],['exception','Ordonnance d’exception',e=>e.t.includes('exception')],['pih','Prescription initiale hospitalière',e=>e.t.includes('pih')],['ph','Prescription hospitalière',e=>e.t.includes('ph')],['spe','Réservé aux spécialistes',e=>e.t.includes('pis')||e.t.includes('ps')]];
/* Les médicaments les plus courants, sécurisés et d’exception sortent plus souvent. Dix cas : cinq oui et cinq non, jamais deux fois le même médicament, au plus deux ordonnances classiques suffisantes. */
function tirer(L,ecrits,cat,hasard=Math.random){const f=CATS.find(c=>c[0]===cat)[2],par={};
const ajoute=(e,l,n)=>{if(!f(e)||!l.length)return;const p=par[e.m]=par[e.m]||{k:0,l:[]};p.k=Math.max(p.k,n);p.l.push(...l)};
L.forEach(e=>ajoute(e,casDe(e),(1+Math.min(e.n,19))*(e.t.includes('securisee')?4:e.t.includes('exception')?2:1)));ecrits.forEach(c=>{if(par[c.m])par[c.m].l.push(c)});
const ms=Object.keys(par).map(m=>[Math.pow(hasard(),1/par[m].k),m]).sort((a,b)=>b[0]-a[0]).map(a=>a[1]),r=[],n={true:0,false:0};let pieges=0;
for(const m of ms){if(r.length===10)break;const p=par[m].l.filter(c=>n[c.ans]<5&&(c.t.length||pieges<2));if(!p.length)continue;const c=p[Math.floor(hasard()*p.length)];if(!c.t.length)pieges++;n[c.ans]++;r.push(c)}
return r.map(c=>[hasard(),c]).sort((a,b)=>a[0]-b[0]).map(a=>a[1])}

const e=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),nom=k=>CATS.find(c=>c[0]===k)[1];
let D=null,app=null,retour=null,C=[],i=0,r=[],cat='tout';
const $=s=>app.querySelector(s),juste=()=>r.filter(x=>x).length,jour=()=>D.date.split('-').reverse().join('/');
const nb=k=>new Set(D.l.filter(CATS.find(c=>c[0]===k)[2]).filter(x=>x.t.length).map(x=>x.m)).size;
const lien=(u,t)=>/^https:\/\//.test(u)?`<a href="${e(u)}" target="_blank" rel="noopener noreferrer">${e(t)} ↗</a>`:e(t);
/* Chaque écran commence en haut, avec le retour à l'accueil. */
function ecran(h){window.scrollTo(0,0);app.innerHTML=`<p><button class="btn alt sm2" data-dh>← Accueil</button></p>${h}`;$('[data-dh]').onclick=retour}
function ouvrir(el,k,fin){app=el;retour=fin;ecran('<p class="mut" role="status">Chargement des listes…</p>');const ici=app.firstChild;
 const suite=()=>{if(app.firstChild!==ici)return;k==='listes'?listes():partie(k)};
 if(D)return suite();
 fetch('/delivrance.json').then(x=>{if(!x.ok)throw 0;return x.json()}).then(j=>{D=j;suite()}).catch(()=>{if(app.firstChild!==ici)return;ecran('<h1>Listes indisponibles</h1><p>La connexion semble lente ou coupée. Vérifiez votre réseau puis réessayez.</p><button class="btn" id="dlR">Réessayer</button>');$('#dlR').onclick=()=>ouvrir(el,k,fin)})}
function partie(k){cat=k;C=tirer(D.l,D.cas||[],k);i=0;r=[];question()}
function question(){const c=C[i];
 ecran(`<p class="mut">Je délivre ? · ${e(nom(cat))} · ${i+1}/${C.length}</p><div class="prog"><i style="width:${i/C.length*100}%"></i></div><div class="card dlo"><b class="dlt">Ordonnance ${e(c.ordo)}</b><p id="dlq" tabindex="-1">${e(c.q)}</p></div><div role="group" aria-labelledby="dlq"><button class="opt" data-r="1"><span class="l" aria-hidden="true">✓</span><span>Oui, je délivre</span></button><button class="opt" data-r="0"><span class="l" aria-hidden="true">✗</span><span>Non, pas en l’état</span></button></div><div id="fb"></div>`);
 app.querySelectorAll('.opt').forEach(b=>b.onclick=()=>repondre(b,c));$('#dlq').focus({preventScroll:true})}
function repondre(b,c){const ok=(b.dataset.r==='1')===c.ans;r.push(ok);
 app.querySelectorAll('.opt').forEach(x=>{x.disabled=true;if((x.dataset.r==='1')===c.ans)x.classList.add('good');else if(x===b)x.classList.add('bad')});
 $('#fb').innerHTML=`<div class="fb ${ok?'ok':'ko'}" tabindex="-1"><h3>${ok?'✓ Bonne réponse':'✗ Pas tout à fait'}</h3><p style="margin:0 0 6px">Il faut <b>${e(min(c.faut))}</b>.</p><p style="margin:0">${e(c.w)}</p><div class="tip"><b>Au comptoir :</b> ${e(c.tip)}</div>${c.r?`<p style="margin:12px 0 0"><b>La règle complète</b></p><ul class="dlr">${c.r.map(x=>`<li>${e(x)}</li>`).join('')}</ul>`:''}<div class="src">Source : ${lien(c.u,c.s)}</div></div><button class="btn" id="nx">${i<C.length-1?'Cas suivant →':'Voir mon bilan'}</button>`;
 $('.fb').focus({preventScroll:true});$('.fb').scrollIntoView({behavior:'smooth',block:'nearest'});$('#nx').onclick=()=>{i++;i<C.length?question():bilan()}}
function bilan(){ecran(`<h1>${juste()} sur ${C.length}</h1><p class="mut">Je délivre ? · ${e(nom(cat))}</p><h2>À retenir</h2><div class="card"><ul class="dll">${C.map((c,k)=>`<li><span role="img" aria-label="${r[k]?'Juste':'À revoir'}">${r[k]?'✅':'❌'}</span> <b>${e(maj(c.m))}</b><span class="mut sm">Il faut ${e(min(c.faut))}</span></li>`).join('')}</ul></div><button class="btn" id="dlE">Dix nouveaux cas</button><button class="btn alt" id="dlL">🔎 Voir les listes complètes</button>`);
 $('#dlE').onclick=()=>partie(cat);$('#dlL').onclick=listes}
function listes(){ecran(`<h1>Les listes complètes</h1><p class="mut">Médicaments délivrés en ville. Relevé du ${jour()} : Meddispar et base publique des médicaments.</p><input id="dlC" class="fin" type="search" aria-label="Chercher un médicament ou une marque" placeholder="Médicament ou marque"><select id="dlF" class="fin" aria-label="Choisir une liste">${CATS.map(c=>`<option value="${c[0]}">${c[0]==='tout'?'Toutes les listes':c[1]} (${nb(c[0])})</option>`).join('')}<option value="doute">À contrôler : sources en désaccord</option></select><p id="dlN" class="mut" role="status"></p><div id="dlO"></div>`);
 const Q=$('#dlC'),F=$('#dlF'),w=()=>{const t=tri(Q.value.trim()),f=F.value,l=D.l.filter(x=>(f==='doute'?x.doute:CATS.find(c=>c[0]===f)[2](x))&&(x.t.length||t)&&(!t||tri(x.m+' '+x.ex+' '+x.marques.join(' ')).includes(t)));
 $('#dlN').textContent=l.length?l.length+' règle'+(l.length>1?'s':''):'Aucun résultat dans ces listes. Vérifiez l’orthographe ou cherchez sur Meddispar.';
 $('#dlO').innerHTML=l.map(x=>{const a=x.marques.filter(b=>!x.ex.startsWith(b));return `<div class="card dlm"><b>${e(maj(x.m))}</b><span class="mut sm">${e(x.ex)}${a.length?' ; aussi '+e(a.join(', ')):''}</span><ul class="dlr">${regle(x).map(y=>`<li>${e(y)}</li>`).join('')}${x.doute?'<li><b>À contrôler :</b> les sources officielles ne concordent pas.</li>':''}</ul><div class="src">${lien(x.u,'Fiche officielle')}</div></div>`}).join('')};
 Q.oninput=F.onchange=w;w()}
return {ouvrir,CATS,casDe,tirer,regle}})();
if(typeof module!=='undefined')module.exports=PKDELIVRE;else window.PKDELIVRE=PKDELIVRE;
