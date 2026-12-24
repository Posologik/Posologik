import {initializeTestEnvironment, assertSucceeds as ok, assertFails as ko} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,deleteDoc,collection,getDocs} from 'firebase/firestore';
import fs from 'node:fs';
const env=await initializeTestEnvironment({projectId:'demo-posologik',firestore:{rules:fs.readFileSync(process.argv[2],'utf8'),host:'127.0.0.1',port:8080}});
const ed=env.authenticatedContext('ED',{email:'contact.posologik@gmail.com',email_verified:true}).firestore();
const edNV=env.authenticatedContext('X',{email:'contact.posologik@gmail.com',email_verified:false}).firestore();
const a=env.authenticatedContext('A',{email:'a@x.fr',email_verified:true}).firestore();
const b=env.authenticatedContext('B',{email:'b@x.fr',email_verified:true}).firestore();
const c=env.authenticatedContext('C',{email:'c@x.fr',email_verified:false}).firestore();
const anon=env.unauthenticatedContext().firestore();
const robot=env.authenticatedContext('R',{email:'robot-errata@posologik.fr',firebase:{sign_in_provider:'password'}}).firestore();
const robotG=env.authenticatedContext('R2',{email:'robot-errata@posologik.fr',firebase:{sign_in_provider:'google.com'}}).firestore();
let n=0,f=0;const t=async(name,p)=>{try{await p;n++}catch(e){f++;console.log('ÉCHEC',name,e.message.slice(0,150))}};
const E={c:'Cat',th:'',dif:'1',q:'Q?',o:['a','b'],w:'',tip:'',s:'',u:''};
// edits
await t('editeur écrit edit',ok(setDoc(doc(ed,'edits/q1'),{...E,by:'ED',at:'x'})));
await t('editeur del:true',ok(setDoc(doc(ed,'edits/q2'),{del:true,by:'ED',at:'x'})));
await t('anon lit edits',ok(getDocs(collection(anon,'edits'))));
await t('membre écrit edit',ko(setDoc(doc(a,'edits/q1'),{...E,by:'A',at:'x'})));
await t('email non vérifié',ko(setDoc(doc(edNV,'edits/q1'),{...E,by:'X',at:'x'})));
await t('editeur by usurpé',ko(setDoc(doc(ed,'edits/q3'),{...E,by:'A',at:'x'})));
await t('membre supprime edit',ko(deleteDoc(doc(a,'edits/q1'))));
await t('editeur supprime edit',ok(deleteDoc(doc(ed,'edits/q2'))));
// errata
await t('membre écrit son errata',ok(setDoc(doc(a,'errata/A'),{items:[{qid:'q1'}],maj:'t'})));
await t('membre écrit errata autrui',ko(setDoc(doc(b,'errata/A'),{items:[],maj:'t'})));
await t('membre lit son errata',ok(getDoc(doc(a,'errata/A'))));
await t('membre lit errata autrui',ko(getDoc(doc(b,'errata/A'))));
await t('membre liste errata',ko(getDocs(collection(b,'errata'))));
await t('editeur liste errata',ok(getDocs(collection(ed,'errata'))));
await t('robot liste errata',ok(getDocs(collection(robot,'errata'))));
await t('robot liste avis',ok(getDocs(collection(robot,'avis'))));
await t('robot écrit errata autrui',ko(setDoc(doc(robot,'errata/A'),{items:[],maj:'t'})));
await t('robot supprime errata',ko(deleteDoc(doc(robot,'errata/A'))));
await t('robot lit progression',ko(getDoc(doc(robot,'data/users/A/progress'))));
await t('robot écrit edit',ko(setDoc(doc(robot,'edits/q9'),{...E,by:'R',at:'x'})));
await t('faux robot (Google)',ko(getDocs(collection(robotG,'errata'))));
await t('anon écrit errata',ko(setDoc(doc(anon,'errata/A'),{items:[],maj:'t'})));
// avis
await t('membre écrit son avis',ok(setDoc(doc(a,'avis/A'),{items:[{x:1}],maj:'t'})));
await t('membre liste avis',ko(getDocs(collection(a,'avis'))));
await t('editeur liste avis',ok(getDocs(collection(ed,'avis'))));
// progression
await t('membre écrit sa progression',ok(setDoc(doc(a,'data/users/A/progress'),{s:'{}',t:1})));
await t('membre lit sa progression',ok(getDoc(doc(a,'data/users/A/progress'))));
await t('autre lit progression',ko(getDoc(doc(b,'data/users/A/progress'))));
await t('editeur lit progression',ko(getDoc(doc(ed,'data/users/A/progress'))));
await t('autre écrit progression',ko(setDoc(doc(b,'data/users/A/progress'),{s:'{}',t:1})));
// pseudos
await t('lit pseudo libre',ok(getDoc(doc(a,'pseudos/potard'))));
await t('réserve pseudo',ok(setDoc(doc(a,'pseudos/potard'),{uid:'A',p:'Potard',t:'x'})));
await t('re-réserve son pseudo',ok(setDoc(doc(a,'pseudos/potard'),{uid:'A',p:'Potard',t:'y'})));
await t('vol de pseudo',ko(setDoc(doc(b,'pseudos/potard'),{uid:'B',p:'Potard',t:'x'})));
await t('supprime pseudo autrui',ko(deleteDoc(doc(b,'pseudos/potard'))));
await t('liste pseudos',ko(getDocs(collection(a,'pseudos'))));
await t('anon lit pseudo',ko(getDoc(doc(anon,'pseudos/potard'))));
await t('pseudo sans email confirmé',ko(setDoc(doc(c,'pseudos/cecile'),{uid:'C',p:'Cecile',t:'x'})));
await t('pseudo avec espace ou balise',ko(setDoc(doc(a,'pseudos/xx'),{uid:'A',p:'<b>x</b>',t:'x'})));
await t('pseudo trop court',ko(setDoc(doc(a,'pseudos/ab'),{uid:'A',p:'ab',t:'x'})));
await t('pseudo accentué',ok(setDoc(doc(a,'pseudos/elodie'),{uid:'A',p:'Élodie_74',t:'x'})));
await t('libère son pseudo',ok(deleteDoc(doc(a,'pseudos/potard'))));
// reste fermé
await t('collection inconnue',ko(setDoc(doc(a,'autre/x'),{a:1})));
console.log(`${n} réussis, ${f} échoués`);await env.cleanup();process.exit(f?1:0);
