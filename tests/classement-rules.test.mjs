// Tests des règles du classement (classement/{uid}).
// Usage : voir FIREBASE.md (même commande que firestore-rules.test.mjs, avec ce fichier).
// Les règles réelles n'ouvrent le classement qu'à partir du 14/12/2026 0h (Paris) : on teste
// aussi une copie « ouverte » (date passée) et une copie sans contrainte de date du jour,
// pour vérifier le calcul des périodes sur plusieurs dates.
import {initializeTestEnvironment, assertSucceeds as ok, assertFails as ko} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,deleteDoc,collection,getDocs,query,orderBy,limit,where,documentId} from 'firebase/firestore';
import fs from 'node:fs';
const RULES=fs.readFileSync(process.argv[2],'utf8');
const OPEN=RULES.replace('timestamp.date(2026, 12, 13)','timestamp.date(2020, 1, 1)').replace('n.j >= 20801','n.j >= 0');
const ANYDAY=OPEN.replace('n.j >= day - 7 && n.j <= day + 1','true');
if(OPEN==RULES||ANYDAY==OPEN)throw Error('remplacements introuvables dans les règles');
// Même calcul que perKeys() de js/app.js
const fromN=n=>new Date(n*864e5);
const perKeys=j=>{const t=fromN(j),y=t.getUTCFullYear(),m=t.getUTCMonth()+1;return {w:'w'+(j-(j+3)%7),m:'m'+(y*100+m),q:'q'+(y*10+Math.ceil(m/3)),s:'s'+(y*10+(m>6?2:1)),y:'y'+y}};
const row=(o,p,k,j,jp,delta)=>{const n=Object.assign({},o,{p,k,j,jp});Object.values(perKeys(j)).forEach(x=>n[x]=(o[x]||0)+delta);return n};
let n=0,f=0;const t=async(name,p)=>{try{await p;n++}catch(e){f++;console.log('ÉCHEC',name,e.message.slice(0,200))}};
async function env(id,rules){const e=await initializeTestEnvironment({projectId:id,firestore:{rules,host:'127.0.0.1',port:8080}});
 await e.withSecurityRulesDisabled(async c=>{const db=c.firestore();
  await setDoc(doc(db,'pseudos/potard'),{uid:'A',p:'Potard',t:'x'});await setDoc(doc(db,'pseudos/bob'),{uid:'B',p:'Bob',t:'x'})});
 const V={email_verified:true};
 return {e,a:e.authenticatedContext('A',V).firestore(),b:e.authenticatedContext('B',V).firestore(),aNV:e.authenticatedContext('A',{email_verified:false}).firestore(),anon:e.unauthenticatedContext().firestore()}}
const d=Math.floor(Date.now()/864e5);

// 1. Règles réelles : tout est fermé avant le lancement (si on est avant le 13/12/2026 23h00 UTC)
if(Date.now()<Date.UTC(2026,11,13,23)){const {e,a,anon}=await env('demo-rank-real',RULES);
 await t('avant lancement : liste refusée',ko(getDocs(query(collection(anon,'classement'),orderBy('y2026','desc'),limit(5)))));
 await t('avant lancement : écriture refusée',ko(setDoc(doc(a,'classement/A'),row({},'Potard','potard',d,5,5))));
 await e.cleanup()}

// 1 bis. Règles réelles, après le lancement : un joueur peut enregistrer ses points du jour et le top est lisible
if(Date.now()>=Date.UTC(2026,11,13,23)){const {e,a,anon}=await env('demo-rank-live',RULES);
 await t('règles réelles : écrit ses points du jour',ok(setDoc(doc(a,'classement/A'),row({},'Potard','potard',d,5,5))));
 await t('règles réelles : top 10 lisible',ok(getDocs(query(collection(anon,'classement'),orderBy(perKeys(d).w,'desc'),limit(10)))));
 await t('règles réelles : ex æquo lisibles',ok(getDocs(query(collection(anon,'classement'),where(perKeys(d).w,'==',5),orderBy(documentId()),limit(10)))));
 await t('règles réelles : top 50 refusé',ko(getDocs(query(collection(anon,'classement'),orderBy(perKeys(d).w,'desc'),limit(50)))));
 await e.cleanup()}

// 2. Classement ouvert
{const {e,a,b,aNV,anon}=await env('demo-rank-open',OPEN);
 const A1=row({},'Potard','potard',d,5,5);
 await t('email non confirmé refusé',ko(setDoc(doc(aNV,'classement/A'),A1)));
 await t('crée ses points du jour',ok(setDoc(doc(a,'classement/A'),A1)));
 const A2=row(A1,'Potard','potard',d,6,1);
 await t('ajoute le bonus le même jour',ok(setDoc(doc(a,'classement/A'),A2)));
 await t('dépasse 6 points par jour',ko(setDoc(doc(a,'classement/A'),row(A2,'Potard','potard',d,7,1))));
 await t('baisse ses points',ko(setDoc(doc(a,'classement/A'),row(A2,'Potard','potard',d,5,-1))));
 await t('compteurs gonflés',ko(setDoc(doc(a,'classement/A'),{...A2,jp:6,[perKeys(d).y]:50})));
 await t('jour futur',ko(setDoc(doc(a,'classement/A'),row(A2,'Potard','potard',d+5,3,3))));
 await t('jour trop ancien',ko(setDoc(doc(b,'classement/B'),row({},'Bob','bob',d-9,3,3))));
 await t('rattrapage d’un jour de la semaine',ok(setDoc(doc(b,'classement/B'),row({},'Bob','bob',d-4,3,3))));
 await t('ancienne période modifiée',ko(setDoc(doc(a,'classement/A'),{...A2,w12:30})));
 await t('champ inconnu',ko(setDoc(doc(a,'classement/A'),{...A2,x:1})));
 await t('écrit le doc d’un autre',ko(setDoc(doc(b,'classement/A'),row(A2,'Bob','bob',d,6,0))));
 await t('usurpe le pseudo d’un autre',ko(setDoc(doc(b,'classement/B'),row({},'Potard','potard',d,5,5))));
 await t('pseudo différent de sa réservation',ko(setDoc(doc(b,'classement/B'),row({},'Le roi','bob',d,5,5))));
 await t('anonyme écrit',ko(setDoc(doc(anon,'classement/Z'),row({},'Bob','bob',d,5,5))));
 const A3=row(A2,'Potard','potard',d+1,3,3);
 await t('jour suivant',ok(setDoc(doc(a,'classement/A'),A3)));
 await t('revient à la veille',ko(setDoc(doc(a,'classement/A'),row(A3,'Potard','potard',d,6,0))));
 await t('top 10 lisible par tous',ok(getDocs(query(collection(anon,'classement'),orderBy(perKeys(d).y,'desc'),limit(10)))));
 await t('liste sans limite refusée',ko(getDocs(collection(anon,'classement'))));
 await t('liste de 50 refusée',ko(getDocs(query(collection(anon,'classement'),orderBy(perKeys(d).y,'desc'),limit(50)))));
 await t('lit son document',ok(getDoc(doc(a,'classement/A'))));
 await t('autre supprime',ko(deleteDoc(doc(b,'classement/A'))));
 await t('supprime ses points',ok(deleteDoc(doc(a,'classement/A'))));
 await e.cleanup()}

// 3. Calcul des périodes identique à js/app.js sur des dates charnières
{const {e,a}=await env('demo-rank-dates',ANYDAY);let o={};
 for(const s of ['2026-12-21','2026-12-31','2027-01-01','2027-03-31','2027-04-01','2027-06-30','2027-07-01','2027-09-30','2027-10-01','2028-02-29']){
  const j=Date.parse(s)/864e5;const nx=row(o,'Potard','potard',j,2,2);
  await t('périodes du '+s,ok(setDoc(doc(a,'classement/A'),nx)));o=nx}
 await e.cleanup()}
console.log(`${n} réussis, ${f} échoués`);process.exit(f?1:0);
