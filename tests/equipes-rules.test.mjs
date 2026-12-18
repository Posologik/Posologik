// Tests des règles des équipes officinales (officines, codes, membres, concours, champ o du classement).
// Usage : voir FIREBASE.md (même commande que les autres tests, avec ce fichier).
import {initializeTestEnvironment, assertSucceeds as ok, assertFails as ko} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,deleteDoc,collection,getDocs,query,where,orderBy,limit} from 'firebase/firestore';
import fs from 'node:fs';
const RULES=fs.readFileSync(process.argv[2],'utf8').replace('timestamp.date(2026, 12, 13)','timestamp.date(2020, 1, 1)');
const e=await initializeTestEnvironment({projectId:'demo-equipes',firestore:{rules:RULES,host:'127.0.0.1',port:8080}});
const ed=e.authenticatedContext('ED',{email:'contact.posologik@gmail.com',email_verified:true}).firestore();
const V={email_verified:true},a=e.authenticatedContext('A',V).firestore(),b=e.authenticatedContext('B',V).firestore(),c=e.authenticatedContext('C',V).firestore();
const anon=e.unauthenticatedContext().firestore();
await e.withSecurityRulesDisabled(async x=>{const db=x.firestore();
 await setDoc(doc(db,'pseudos/potard'),{uid:'A',p:'Potard',t:'x'});await setDoc(doc(db,'pseudos/bob'),{uid:'B',p:'Bob',t:'x'});await setDoc(doc(db,'pseudos/cleo'),{uid:'C',p:'Cleo',t:'x'})});
let n=0,f=0;const t=async(name,p)=>{try{await p;n++}catch(err){f++;console.log('ÉCHEC',name,err.message.slice(0,200))}};
const fromN=x=>new Date(x*864e5),d=Math.floor(Date.now()/864e5);
const perKeys=j=>{const t=fromN(j),y=t.getUTCFullYear(),m=t.getUTCMonth()+1;return {w:'w'+(j-(j+3)%7),m:'m'+(y*100+m),q:'q'+(y*10+Math.ceil(m/3)),s:'s'+(y*10+(m>6?2:1)),y:'y'+y}};
const row=(o,p,k,jp,delta,team)=>{const r=Object.assign({},o,{p,k,j:d,jp});if(team)r.o=team;else delete r.o;Object.values(perKeys(d)).forEach(x=>r[x]=(o[x]||0)+delta);return r};
const T='2027-02-01T00:00:00Z';

// Officines et codes : réservés à l'éditeur
await t('éditeur crée une officine',ok(setDoc(doc(ed,'officines/offlac123'),{n:'Les Potards du Lac',on:true,t:T})));
await t('éditeur crée une 2e officine',ok(setDoc(doc(ed,'officines/offmer456'),{n:'Officine de la Mer',on:true,t:T})));
await t('éditeur crée une officine fermée',ok(setDoc(doc(ed,'officines/offzzz789'),{n:'Fermée',on:false,t:T})));
await t('membre crée une officine',ko(setDoc(doc(a,'officines/offpirate1'),{n:'Pirate',on:true,t:T})));
await t('officine champ inconnu',ko(setDoc(doc(ed,'officines/offlac999'),{n:'X y',on:true,t:T,mail:'x'})));
await t('éditeur crée un code',ok(setDoc(doc(ed,'codes/LAC2027A'),{o:'offlac123',t:T})));
await t('éditeur crée un code 2',ok(setDoc(doc(ed,'codes/MER2027B'),{o:'offmer456',t:T})));
await t('éditeur crée un code fermé',ok(setDoc(doc(ed,'codes/ZZZ2027C'),{o:'offzzz789',t:T})));
await t('code en minuscules refusé',ko(setDoc(doc(ed,'codes/lac2027a'),{o:'offlac123',t:T})));
await t('membre crée un code',ko(setDoc(doc(a,'codes/PIRATE12'),{o:'offlac123',t:T})));
await t('membre lit un code précis',ok(getDoc(doc(a,'codes/LAC2027A'))));
await t('anonyme lit un code',ko(getDoc(doc(anon,'codes/LAC2027A'))));
await t('membre liste les codes',ko(getDocs(collection(a,'codes'))));
await t('éditeur liste les codes',ok(getDocs(collection(ed,'codes'))));
await t('non-membre liste les officines',ko(getDocs(collection(a,'officines'))));

// Rejoindre une équipe
await t('rejoint avec un code valide',ok(setDoc(doc(a,'membres/A'),{o:'offlac123',c:'LAC2027A',t:T})));
await t('code d’une autre officine',ko(setDoc(doc(b,'membres/B'),{o:'offlac123',c:'MER2027B',t:T})));
await t('code inconnu',ko(setDoc(doc(b,'membres/B'),{o:'offlac123',c:'INCONNU1',t:T})));
await t('officine fermée',ko(setDoc(doc(b,'membres/B'),{o:'offzzz789',c:'ZZZ2027C',t:T})));
await t('inscrit quelqu’un d’autre',ko(setDoc(doc(b,'membres/C'),{o:'offmer456',c:'MER2027B',t:T})));
await t('B rejoint la Mer',ok(setDoc(doc(b,'membres/B'),{o:'offmer456',c:'MER2027B',t:T})));
await t('membre liste les officines',ko(getDocs(collection(a,'officines'))));
await t('éditeur liste les officines',ok(getDocs(collection(ed,'officines'))));
await t('lit sa propre adhésion',ok(getDoc(doc(a,'membres/A'))));
await t('lit l’adhésion d’un autre',ko(getDoc(doc(b,'membres/A'))));
await t('membre liste les adhésions',ko(getDocs(collection(a,'membres'))));
await t('éditeur liste les adhésions',ok(getDocs(collection(ed,'membres'))));

// Champ o du classement
const A1=row({},'Potard','potard',5,5,'offlac123');
await t('points avec son équipe',ok(setDoc(doc(a,'classement/A'),A1)));
await t('se met dans une autre équipe',ko(setDoc(doc(a,'classement/A'),row(A1,'Potard','potard',5,0,'offmer456'))));
await t('équipe sans adhésion',ko(setDoc(doc(c,'classement/C'),row({},'Cleo','cleo',3,3,'offlac123'))));
await t('sans équipe : inchangé',ok(setDoc(doc(c,'classement/C'),row({},'Cleo','cleo',3,3))));
await t('B avec la Mer',ok(setDoc(doc(b,'classement/B'),row({},'Bob','bob',4,4,'offmer456'))));
const qT=db=>query(collection(db,'classement'),where('o','==','offlac123'),limit(60));
await t('liste sa propre équipe',ok(getDocs(qT(a))));
await t('liste l’équipe d’une autre officine',ko(getDocs(qT(b))));
await t('non-membre liste une équipe',ko(getDocs(qT(c))));
await t('éditeur liste une équipe',ok(getDocs(qT(ed))));
await t('anonyme liste une équipe',ko(getDocs(qT(anon))));
await t('liste 100 membres refusée',ko(getDocs(query(collection(a,'classement'),where('o','==','offlac123'),limit(100)))));
await t('liste 60 sans filtre refusée',ko(getDocs(query(collection(a,'classement'),limit(60)))));
await t('top 5 général toujours ouvert',ok(getDocs(query(collection(anon,'classement'),orderBy(perKeys(d).y,'desc'),limit(5)))));
const r=(await getDocs(qT(a))).docs.map(x=>x.id);
await t('la requête d’équipe ne renvoie que l’équipe',r.length==1&&r[0]=='A'?Promise.resolve():Promise.reject(Error(JSON.stringify(r))));

// L'éditeur retire un membre
const {o:_,...A1sans}=A1;
await t('éditeur modifie des points',ko(setDoc(doc(ed,'classement/A'),{...A1,jp:6})));
await t('éditeur supprime l’adhésion',ok(deleteDoc(doc(ed,'membres/A'))));
await t('éditeur retire le champ o',ok(setDoc(doc(ed,'classement/A'),A1sans)));
await t('A ne peut plus jouer pour l’équipe',ko(setDoc(doc(a,'classement/A'),row(A1sans,'Potard','potard',6,1,'offlac123'))));
await t('A joue sans équipe',ok(setDoc(doc(a,'classement/A'),row(A1sans,'Potard','potard',6,1))));

// Quitter son équipe
await t('B quitte son équipe',ok(deleteDoc(doc(b,'membres/B'))));
const B0=(await getDoc(doc(b,'classement/B'))).data();
await t('garde l’équipe après départ',ko(setDoc(doc(b,'classement/B'),row(B0,'Bob','bob',5,1,'offmer456'))));
await t('retire l’équipe après départ',ok(setDoc(doc(b,'classement/B'),row(B0,'Bob','bob',4,0))));

// Concours
await setDoc(doc(a,'membres/A'),{o:'offlac123',c:'LAC2027A',t:T});
const C={t:'Le défi de février',k:'m202702',prix:'Le titre d’officine championne',on:true};
await t('éditeur crée un concours',ok(setDoc(doc(ed,'concours/c1'),C)));
await t('anonyme lit les concours',ko(getDocs(collection(anon,'concours'))));
await t('non-membre lit les concours',ko(getDocs(collection(c,'concours'))));
await t('membre lit les concours',ok(getDocs(collection(a,'concours'))));
await t('membre crée un concours',ko(setDoc(doc(a,'concours/c2'),C)));
await t('période invalide',ko(setDoc(doc(ed,'concours/c3'),{...C,k:'février'})));
await t('concours semaine',ok(setDoc(doc(ed,'concours/c4'),{...C,k:'w'+perKeys(d).w.slice(1)})));
await t('membre supprime un concours',ko(deleteDoc(doc(a,'concours/c1'))));

await e.cleanup();
console.log(`${n} cas réussis, ${f} échec(s)`);process.exit(f?1:0);
